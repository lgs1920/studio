/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-adjustment-cube-layout.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {CameraAdjustmentCube} from '@Components/MainUI/CameraAdjustmentCube'
import {resolveDroneCameraOrientation} from '@Components/MainUI/CameraAdjustmentDrone'
import {
    cameraAdjustmentSideProfile,
    createCameraAdjustmentMapSideLabels,
    resolveCameraAdjustmentPlaceLabels,
    resolveCameraAdjustmentProviderLabels,
} from '@Components/MainUI/CameraAdjustmentFrame'
import {createCameraAdjustmentMap} from '@Components/MainUI/CameraAdjustmentMap'
import mainUIStyles from '@Components/MainUI/style.css?raw'
import widgetTheme from '@Assets/css/theme.css?raw'
import {DEFAULT_APP_WEATHER_SETTINGS} from '@Core/ui/AppWeatherSettings'
import {resolveJourneyReplayCameraAngleGuide} from '@Core/ui/replay/JourneyReplayCameraAngleGuide'
import {WidgetManager} from '@Core/ui/widget-manager/WidgetManager'
import {IonLayerUtils} from '@Utils/cesium/IonLayerUtils'
import {TerrainUtils} from '@Utils/cesium/TerrainUtils'
import {
    Cartesian3, Cartographic, Ellipsoid, Event, GeographicTilingScheme, ImageryLayer, ImageryLayerCollection, Matrix4,
    SceneTransforms, Transforms,
} from 'cesium'
import {act, cleanup, fireEvent, render, waitFor} from '@testing-library/react'
import {useImperativeHandle} from 'react'
import {Box3, Color, Vector3} from 'three'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {afterEach, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
    moveableProps: null,
    readPixels: vi.fn(),
    renderer: null,
    renderScene: vi.fn(),
    previewWidget: null,
    resizeObserverCallback: null,
    weatherControllers: [],
}))

vi.mock('cesium', async importOriginal => {
    const cesium = await importOriginal()
    return {
        ...cesium,
        CesiumWidget: class {
            /** Expose the scene lifecycle without a WebGL context. */
            constructor(container, options = {}) {
                this.container = container
                this.options = options
                this.scene = {
                    canvas: Object.assign(document.createElement('canvas'), {width: 512, height: 512}),
                    camera: {setView: vi.fn()},
                    screenSpaceCameraController: {},
                    globe: {
                        terrainProvider: options.terrainProvider,
                        tilesLoaded: false,
                        tileLoadProgressEvent: new cesium.Event(),
                    },
                    imageryLayers: new cesium.ImageryLayerCollection(),
                    primitives: {add: vi.fn(), remove: vi.fn()},
                    postRender: new cesium.Event(),
                    renderError: new cesium.Event(),
                    requestRender: vi.fn(),
                }
                this.destroy = vi.fn(() => this.scene.imageryLayers.destroy())
                mocks.previewWidget = this
            }
        },
    }
})

vi.mock('@Components/MainUI/CameraAdjustmentWeather', () => ({
    createCameraAdjustmentWeather: vi.fn(({initialSettings}) => {
        const weatherController = {
            initialSettings,
            setSettings: vi.fn(),
            destroy: vi.fn(),
        }
        mocks.weatherControllers.push(weatherController)
        return weatherController
    }),
}))

vi.mock('react-moveable', () => {
    /** Expose the resize callbacks without browser hit testing. */
    const MoveableStub = ({ref, ...props}) => {
        useImperativeHandle(ref, () => ({updateRect: vi.fn()}), [])
        mocks.moveableProps = props
        return null
    }
    return {default: MoveableStub}
})

vi.mock('three', async importOriginal => ({
    ...await importOriginal(),
    WebGLRenderer: class {
        /** Track the renderer instance so visibility tests can detect disposal. */
        constructor() {
            mocks.renderer = this
        }
        shadowMap = {enabled: false, type: null}
        context = {
            RGBA: 0x1908,
            UNSIGNED_BYTE: 0x1401,
            drawingBufferWidth: 1200,
            drawingBufferHeight: 800,
            readPixels: mocks.readPixels,
            isContextLost: vi.fn(() => false),
        }
        getContext = vi.fn(() => this.context)
        setPixelRatio = vi.fn()
        setClearColor = vi.fn()
        setSize = vi.fn()
        capabilities = {getMaxAnisotropy: vi.fn(() => 1)}
        render = mocks.renderScene
        dispose = vi.fn()
    },
}))

const widgetId = 'camera-adjustment-cube-widget'
let mountedWidget

/**
 * Read the terrain mesh elevation at a local east-north position.
 * @param {BufferGeometry} geometry - Terrain mesh geometry.
 * @param {number} x - Local east-west coordinate.
 * @param {number} z - Local north-south coordinate.
 * @returns {number} Interpolated terrain elevation.
 */
const sampleGroundHeight = (geometry, x, z) => {
    const {heights, segments, size, centerX, centerZ} = geometry.userData.reliefGrid
    const stride = segments + 1
    const gridX = Math.max(0, Math.min(segments, ((x - centerX) / size + 0.5) * segments))
    const gridY = Math.max(0, Math.min(segments, ((z - centerZ) / size + 0.5) * segments))
    const left = Math.floor(gridX)
    const top = Math.floor(gridY)
    const right = Math.min(segments, left + 1)
    const bottom = Math.min(segments, top + 1)
    const horizontalFraction = gridX - left
    const verticalFraction = gridY - top
    const topLeft = heights[top * stride + left]
    const topRight = heights[top * stride + right]
    const bottomLeft = heights[bottom * stride + left]
    const bottomRight = heights[bottom * stride + right]

    return horizontalFraction + verticalFraction <= 1
        ? topLeft + horizontalFraction * (topRight - topLeft) + verticalFraction * (bottomLeft - topLeft)
        : bottomRight + (1 - horizontalFraction) * (bottomLeft - bottomRight)
            + (1 - verticalFraction) * (topRight - bottomRight)
}

afterEach(async () => {
    cleanup()
    if (mountedWidget) {
        const {manager, element, mapElement, elementFromPointDescriptor, sourceScene} = mountedWidget
        await manager.disposeElement(element)
        sourceScene?.imageryLayers?.destroy?.()
        mapElement.remove()
        if (elementFromPointDescriptor) {
            Object.defineProperty(document, 'elementFromPoint', elementFromPointDescriptor)
        }
        else {
            Reflect.deleteProperty(document, 'elementFromPoint')
        }
        mountedWidget = undefined
    }
    mocks.moveableProps = null
    mocks.renderScene.mockClear()
    mocks.readPixels.mockReset()
    mocks.previewWidget = null
    mocks.renderer = null
    mocks.resizeObserverCallback = null
    mocks.weatherControllers.length = 0
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

it('resolves active map providers and distinct commune and locality labels', () => {
    expect(resolveCameraAdjustmentProviderLabels({
        base: 'map-layer',
        terrain: 'terrain-layer',
        providers: [
            {name: 'OpenStreetMap', layers: [{id: 'map-layer'}]},
            {name: 'Re:Earth', layers: [{id: 'terrain-layer'}]},
        ],
    })).toEqual({map: 'OpenStreetMap'})
    expect(resolveCameraAdjustmentPlaceLabels({
        properties: {address: {city: 'Annecy', locality: 'Veyrier-du-Lac'}},
    })).toEqual({commune: 'Annecy', locality: 'Veyrier-du-Lac', country: ''})
    expect(resolveCameraAdjustmentPlaceLabels({
        properties: {city: 'Annecy', name: 'Annecy'},
    })).toEqual({commune: 'Annecy', locality: '', country: ''})
})

it('rounds the map edge before the uniform vertical wall', () => {
    const profile = cameraAdjustmentSideProfile(0.2, 0)

    expect(profile.bevel).toHaveLength(13)
    expect(profile.bevel[0]).toEqual([0, 0.2])
    expect(profile.bevel[1][0]).toBeGreaterThan(0)
    expect(profile.bevel.at(-1)[0]).toBeCloseTo(0.025)
    expect(profile.bevel.at(-1)[1]).toBeCloseTo(0.175)
    expect(profile.wall[0]).toEqual(profile.bevel.at(-1))
    expect(profile.wall.at(-1)[0]).toBeCloseTo(0.025)
    expect(profile.wall.at(-1)[1]).toBeCloseTo(0)
})

it('marks all four map faces with the pictogram, provider and right-aligned location', () => {
    const textCalls = []
    const context = {
        clearRect: vi.fn(),
        createImageData: vi.fn((width, height) => ({data: new Uint8ClampedArray(width * height * 4)})),
        drawImage: vi.fn(),
        fillText: vi.fn((text, x, y) => textCalls.push({text, x, y, align: context.textAlign})),
        getImageData: vi.fn((x, y, width, height) => ({data: new Uint8ClampedArray(width * height * 4)})),
        measureText: vi.fn(() => ({width: 100})),
        putImageData: vi.fn(),
        textAlign: 'left',
        textBaseline: 'middle',
    }
    const logoImage = {
        complete: true,
        naturalHeight: 414.804,
        naturalWidth: 414.246,
        src: '',
    }
    vi.spyOn(document.defaultView, 'Image').mockImplementation(class {
        /** Return the immediately available SVG image used by this test. */
        constructor() {
            return logoImage
        }
    })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)

    const labels = createCameraAdjustmentMapSideLabels(
        document,
        {map: 'OpenStreetMap'},
        {commune: 'Annecy', locality: 'Veyrier-du-Lac', country: 'France'},
        vi.fn(),
    )
    const terrainHeights = new Array(9).fill(0)
    terrainHeights.splice(6, 3, 0.3, 0.3, 0.3)
    labels.setSideBaseHeight(-0.14, {
        userData: {reliefGrid: {heights: terrainHeights, segments: 2}},
    })

    expect(logoImage.src).toBe('/assets/logo/logo.svg')
    expect(getContext.mock.calls.map(([, options]) => options)).toEqual([
        {willReadFrequently: true},
        undefined,
        {willReadFrequently: true},
        undefined,
        {willReadFrequently: true},
        undefined,
        {willReadFrequently: true},
        undefined,
    ])
    expect(labels.group.children.map(label => label.name)).toEqual([
        'replay-map-side-north-inscription',
        'replay-map-side-south-inscription',
        'replay-map-side-east-inscription',
        'replay-map-side-west-inscription',
    ])
    expect(context.drawImage).toHaveBeenCalledTimes(4)
    expect(context.drawImage.mock.calls.every(([, , , width, height]) => width > 83 && width < 85 && height === 84))
        .toBe(true)
    expect(textCalls.filter(({text}) => text === 'Map Layer : OpenStreetMap')).toHaveLength(4)
    const placeCalls = textCalls.filter(({text}) => text === 'Veyrier-du-Lac  ·  Annecy  ·  France')
    expect(placeCalls).toHaveLength(4)
    expect(placeCalls.every(({x, y, align}) => x > 4070 && y === 64 && align === 'right')).toBe(true)
    expect(labels.group.children.map(label => label.userData.inscriptionRows)).toEqual([1, 1, 1, 1])
    expect(labels.group.children.map(label => label.material.map.repeat.y)).toEqual([1, 1, 1, 1])
    expect(labels.group.children.every(label => label.position.z === labels.group.children[0].position.z)).toBe(true)

    labels.dispose()
})

/** Mount the real widget and renderer-independent scene on a bounded test board. */
const renderCube = (yawDegrees = 0, {
    journey,
    scene,
    weather = DEFAULT_APP_WEATHER_SETTINGS,
    savedPosition,
    boardSize = {width: 1200, height: 800},
    swatchPixels,
    reverseGeocode = vi.fn(async () => null),
    measureText = () => ({width: 75}),
} = {}) => {
    const mapElement = document.createElement('div')
    mapElement.style.setProperty('--wa-color-brand-fill-loud', '#eac675')
    mapElement.style.setProperty('--wa-color-success', '#9acd32')
    document.body.append(mapElement)
    vi.spyOn(mapElement, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, boardSize.width, boardSize.height))
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 0, boardSize.width, boardSize.height),
    )
    mocks.readPixels.mockImplementation((x, y, width, height, format, type, pixel) => {
        pixel[3] = 255
    })
    const squareRatio = {value: '1x1', aspectRatio: 1, locked: true}
    const unitSystem = proxy({current: 0})
    const putWidget = vi.fn(async () => undefined)
    vi.stubGlobal('lgs', {
        canvas: mapElement,
        db: {lgs1920: {put: putWidget}},
        scene,
        theJourney: journey,
        gutter: {xs: 5},
        configuration: {
            widgetRatio: squareRatio,
            videoFormats: [squareRatio, {value: '0x0', aspectRatio: 0, locked: false}],
        },
        settings: {
            ui: {toolbars: proxy({}), weather},
            unitSystem,
            layers: proxy({
                base: 'map-layer',
                terrain: 'terrain-layer',
                providers: [
                    {id: 'map-provider', name: 'OpenStreetMap', layers: [{id: 'map-layer'}]},
                    {id: 'terrain-provider', name: 'Re:Earth', layers: [{id: 'terrain-layer'}]},
                ],
            }),
        },
        stores: {
            replay: proxy({}),
            ui: {
                drawers: proxy({}),
                video: proxy({editing: true}),
                widget: proxy({current: {id: null}, list: proxyMap()}),
            },
        },
    })
    vi.stubGlobal('ResizeObserver', class {
        constructor(callback) {
            mocks.resizeObserverCallback = callback
        }
        observe = vi.fn()
        unobserve = vi.fn()
        disconnect = vi.fn()
    })
    const canvasMethods = [
        'arc', 'beginPath', 'bezierCurveTo', 'clearRect', 'closePath', 'fill', 'fillRect',
        'createImageData', 'drawImage', 'fillText', 'lineTo', 'moveTo', 'putImageData', 'roundRect', 'stroke', 'strokeText',
    ]
    const canvasContext = {
        ...Object.fromEntries(canvasMethods.map(method => [method, vi.fn()])),
        getImageData: vi.fn((x, y, width = 1, height = 1) => ({
            data: swatchPixels?.get(canvasContext.fillStyle) ?? new Uint8ClampedArray(width * height * 4),
        })),
        measureText: vi.fn(measureText),
    }
    canvasContext.createImageData.mockImplementation((width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
    }))
    canvasContext.createRadialGradient = vi.fn(() => ({addColorStop: vi.fn()}))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        canvasContext,
    )

    const manager = new WidgetManager()
    vi.spyOn(manager, 'getWidgetPosition').mockResolvedValue({
        leftRatio: 50, topRatio: 25, width: 98, height: 260, ratio: squareRatio,
        ...savedPosition,
    })
    const savePosition = vi.spyOn(manager, 'saveWidgetPosition')
    vi.spyOn(manager, 'deleteWidgetPosition').mockResolvedValue(undefined)
    vi.stubGlobal('__', {
        app: {parsePx: Number.parseFloat},
        widgets: new Map(),
        ui: {
            geocoder: {getReverseGeocodingFeature: reverseGeocode},
            widgetManager: manager,
            widgetCache: {mount: vi.fn()},
        },
    })

    /** Keep the same widget instance while applying camera edits. */
    const widget = overrides => (
        <div style={{
            color: '#444',
        }}>
            <style>{widgetTheme}</style>
            <style>{mainUIStyles}</style>
            <CameraAdjustmentCube
                isVisible
                heightAboveGround={72}
                formattedHeight="72 m"
                pitchDegrees={-30}
                yawDegrees={yawDegrees}
                routeFillColor="#67a50d"
                {...overrides}
            />
        </div>
    )
    const view = render(widget({}))
    const panel = view.getByLabelText('3D camera orientation')
    const element = panel.parentElement
    const previewCanvas = view.getByLabelText(/^Drone view/)
    const elementFromPointDescriptor = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
    const findTopElement = vi.fn(() => previewCanvas)
    Object.defineProperty(document, 'elementFromPoint', {configurable: true, value: findTopElement})
    mountedWidget = {manager, element, mapElement, elementFromPointDescriptor, sourceScene: scene}
    vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => new DOMRect(
        Number.parseFloat(element.style.left) || 0,
        Number.parseFloat(element.style.top) || 0,
        Number.parseFloat(element.style.width) || 0,
        Number.parseFloat(element.style.height) || 0,
    ))
    return {
        canvasContext,
        element,
        findTopElement,
        mapElement,
        panel,
        previewCanvas,
        putWidget,
        reverseGeocode,
        savePosition,
        unitSystem,
        updatePose: overrides => view.rerender(widget(overrides)),
    }
}

/** Dispatch a primary pointer event to the map through the browser capture and bubble phases. */
const dispatchMapPointer = (element, type, {clientX, clientY = 250, shiftKey = false, pointerId = 1}) =>
    fireEvent(element, Object.assign(new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
        clientX,
        clientY,
        shiftKey,
    }), {pointerId, pointerType: 'mouse', isPrimary: true}))

/** Give input tests a deterministic boundary between painted and transparent pixels. */
const mockPreviewTransparency = () => {
    mocks.readPixels.mockImplementation((x, y, width, height, format, type, pixel) => {
        pixel[3] = x < 150 ? 0 : 255
    })
}

it('keeps the cube panel transparent and removes the lower angle readouts', () => {
    const {panel} = renderCube()

    expect(panel.style.backgroundColor).toBe('transparent')
    expect(panel.style.borderColor).toBe('transparent')
    expect(panel.style.boxShadow).toBe('none')
    expect(panel.classList.contains('lgs-card')).toBe(false)
    expect(panel.classList.contains('wa-theme-lgs1920-on-map')).toBe(false)
    expect(panel.querySelector('.camera-adjustment-cube-readouts')).toBeNull()
})

it('keeps the drone renderer mounted while Replay View hides and restores its preview', () => {
    const {element, previewCanvas, updatePose} = renderCube()
    const container = element.parentElement
    const renderer = mocks.renderer
    expect(renderer).not.toBeNull()

    updatePose({previewVisible: false})

    expect(container.classList.contains('is-preview-hidden')).toBe(true)
    expect(previewCanvas.style.visibility).toBe('hidden')
    expect(renderer.dispose).not.toHaveBeenCalled()

    updatePose({previewVisible: true})

    expect(container.classList.contains('is-preview-hidden')).toBe(false)
    expect(previewCanvas.style.visibility).toBe('visible')
    expect(mocks.renderer).toBe(renderer)
    expect(renderer.dispose).not.toHaveBeenCalled()
})

it('keeps the canvas ref valid after the WebGL preview becomes unavailable', async () => {
    const {panel, previewCanvas, updatePose} = renderCube()

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    fireEvent(previewCanvas, new window.Event('webglcontextlost', {cancelable: true}))

    await waitFor(() => expect(panel.querySelector('.camera-adjustment-cube-fallback')).not.toBeNull())
    expect(previewCanvas.isConnected).toBe(true)
    expect(previewCanvas.style.visibility).toBe('hidden')
    expect(() => updatePose({yawDegrees: 1})).not.toThrow()
})

it('projects map color onto the upper rounded edges and keeps the relief shaded', async () => {
    const {canvasContext} = renderCube()
    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())

    const [scene] = mocks.renderScene.mock.lastCall
    const surface = scene.getObjectByName('replay-map-surface')
    const sides = scene.getObjectByName('replay-map-vertical-edges')
    const bevel = scene.getObjectByName('replay-map-rounded-edge')
    const drone = scene.getObjectByName('replay-drone')
    const keyLight = scene.children.find(element => element.isDirectionalLight && element.castShadow)
    const frameLogo = scene.getObjectByName('replay-map-side-north-inscription')
    const framePlaces = scene.getObjectByName('replay-map-side-south-inscription')
    const inscriptions = canvasContext.fillText.mock.calls.map(([text]) => text)

    expect(surface.material.isMeshStandardMaterial).toBe(true)
    expect(surface.material.color.getHex()).toBe(0xffffff)
    expect(surface.material.map).not.toBeNull()
    expect(bevel.material.map).toBe(surface.material.map)
    expect(sides.material.color.getHex()).toBe(0xfaf3e1)
    expect(sides.material.map).toBeNull()
    expect(surface.geometry.boundingBox).toBeNull()
    surface.geometry.computeBoundingBox()
    expect(surface.geometry.boundingBox.min.x).toBeCloseTo(-1.95)
    expect(surface.geometry.boundingBox.max.x).toBeCloseTo(1.95)
    expect(surface.geometry.boundingBox.min.y).toBeCloseTo(-1.95)
    expect(surface.geometry.boundingBox.max.y).toBeCloseTo(1.95)
    expect(surface.receiveShadow).toBe(true)
    expect(bevel.castShadow).toBe(true)
    expect(bevel.receiveShadow).toBe(true)
    expect(sides.castShadow).toBe(true)
    expect(sides.receiveShadow).toBe(true)
    expect(keyLight.shadow.radius).toBeGreaterThan(0)
    const droneMeshes = []
    drone.traverse(element => {
        if (element.isMesh) {
            droneMeshes.push(element)
        }
    })
    expect(droneMeshes.length).toBeGreaterThan(0)
    expect(droneMeshes.every(element => element.castShadow)).toBe(true)
    expect(frameLogo.material.transparent).toBe(true)
    expect(framePlaces.material.transparent).toBe(true)
    for (const side of ['north', 'south', 'east', 'west']) {
        expect(scene.getObjectByName(`replay-map-side-${side}-inscription`)).not.toBeNull()
    }
    expect(inscriptions.filter(text => text === 'Map Layer : OpenStreetMap')).toHaveLength(4)
})

it('keeps camera guide lines fixed and renders filled labels without outlines', async () => {
    const {canvasContext, previewCanvas, updatePose} = renderCube()
    const guideLineNames = [
        'replay-departure-direction-axis',
        'replay-yaw-arc',
        'replay-pitch-arc',
        'replay-horizontal-reference',
        'replay-ground-distance',
        'replay-height-axis',
        'replay-sight-axis',
    ]
    previewCanvas.style.setProperty('--wa-color-brand-fill-loud', '#eac675')
    previewCanvas.style.color = '#eac675'
    updatePose({yawDegrees: 1})

    await waitFor(() => {
        expect(mocks.renderScene).toHaveBeenCalled()
        const [scene] = mocks.renderScene.mock.lastCall
        for (const name of guideLineNames) {
            expect(scene.getObjectByName(name).material.color.getHex()).toBe(0xeac673)
        }
    })

    const [scene] = mocks.renderScene.mock.lastCall
    const label = scene.getObjectByName('replay-height-value')
    const fillStyles = []
    canvasContext.fill.mockImplementation(() => fillStyles.push(canvasContext.fillStyle))
    label.userData.value = null
    canvasContext.stroke.mockClear()
    label.userData.updateValue('test')
    expect(fillStyles.at(-1)).toBe('#4c2a14')
    expect(canvasContext.stroke).not.toHaveBeenCalled()
    expect(canvasContext.fillStyle).toBe('#eac673')

    previewCanvas.style.setProperty('--wa-color-brand-fill-loud', '#68aa60')
    previewCanvas.style.color = '#68aa60'
    updatePose({yawDegrees: 2})

    await waitFor(() => {
        const [scene] = mocks.renderScene.mock.lastCall
        for (const name of guideLineNames) {
            expect(scene.getObjectByName(name).material.color.getHex()).toBe(0xeac673)
        }
    })

    label.userData.value = null
    canvasContext.stroke.mockClear()
    label.userData.updateValue('theme change')
    expect(fillStyles.at(-1)).toBe('#4c2a14')
    expect(canvasContext.stroke).not.toHaveBeenCalled()
    expect(canvasContext.fillStyle).toBe('#eac673')
})

it('removes gesture arrows while keeping camera controls and route arrows active', async () => {
    const {element, mapElement, updatePose} = renderCube()
    const onCameraChange = vi.fn()
    updatePose({onCameraChange})

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    const [scene] = mocks.renderScene.mock.lastCall
    for (const name of [
        'replay-yaw-interaction-indicator',
        'replay-pitch-interaction-indicator',
        'replay-zoom-interaction-indicator',
    ]) {
        expect(scene.getObjectByName(name)).toBeUndefined()
    }
    expect(scene.getObjectByName('replay-route-direction-arrows')).not.toBeNull()

    const {left, top, width, height} = element.getBoundingClientRect()
    fireEvent.wheel(mapElement, {
        clientX: left + width / 2,
        clientY: top + height / 2,
        ctrlKey: true,
        deltaY: -120,
    })

    expect(onCameraChange).toHaveBeenCalledOnce()
    expect(onCameraChange.mock.calls[0][0].cameraAngle).not.toBe(0)
})

it('adds reverse-geocoded commune and locality only when the journey has a map anchor', async () => {
    const journey = {
        tracks: new Map([['northbound', {
            content: {geometry: {type: 'LineString', coordinates: [[2, 48], [2, 48.02]]}},
        }]]),
    }
    const reverseGeocode = vi.fn(async () => ({
        properties: {address: {city: 'Annecy', locality: 'Veyrier-du-Lac'}},
    }))
    const {canvasContext} = renderCube(0, {journey, reverseGeocode})

    await waitFor(() => {
        expect(reverseGeocode).toHaveBeenCalledWith({longitude: 2, latitude: 48})
        expect(canvasContext.fillText.mock.calls.map(([text]) => text)).toContain('Veyrier-du-Lac  ·  Annecy')
    })
})

it('omits side inscriptions that do not fit the available width', async () => {
    const {canvasContext} = renderCube(0, {measureText: () => ({width: 5000})})

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    expect(canvasContext.fillText.mock.calls.map(([text]) => text))
        .not.toContain('Map Layer : OpenStreetMap')
})

it('provides a dedicated drag handle over the preparation view', () => {
    const {panel} = renderCube()
    const handle = panel.querySelector('.camera-adjustment-cube-drag-handle')

    expect(handle).not.toBeNull()
    expect(handle.classList.contains('lgs-widget-no-drag')).toBe(false)
    expect(mocks.moveableProps.draggable).toBe(true)
    expect(mocks.moveableProps.dragTarget()).toBe(handle)
})

it('keeps the full diagram in frame and enforces widget size constraints', async () => {
    const {element, panel, savePosition} = renderCube()

    await waitFor(() => {
        expect(getComputedStyle(element).width).toBe('380px')
        expect(getComputedStyle(element).height).toBe('360px')
        expect(mocks.renderScene).toHaveBeenCalled()
    })
    const [, camera] = mocks.renderScene.mock.lastCall
    expect(camera.position.distanceTo(new Vector3(0, 0.45, 0))).toBeGreaterThan(7)
    expect(mocks.moveableProps.resizable).toBe(true)
    vi.spyOn(panel, 'scrollWidth', 'get').mockImplementation(() => Number.parseFloat(getComputedStyle(element).width))
    await act(async () => mocks.resizeObserverCallback?.([{target: element}]))
    await waitFor(() => expect(camera.view).toMatchObject({
        fullWidth: 380,
        fullHeight: 360,
        width: 1200,
        height: 800,
    }))
    expect(mocks.moveableProps.maxWidth).toBe(380)
    expect(mocks.moveableProps.maxHeight).toBe(360)

    for (const [width, height, expectedWidth, expectedHeight] of [
        [432, 380, 380, 360],
        [320, 340, 380, 360],
    ]) {
        const event = {target: element, direction: [1, 1], width, height}
        await act(async () => {
            mocks.moveableProps.onResizeStart(event)
            mocks.moveableProps.onResize(event)
            mocks.moveableProps.onResizeEnd(event)
        })
        expect(getComputedStyle(element).width).toBe(expectedWidth + 'px')
        expect(getComputedStyle(element).height).toBe(expectedHeight + 'px')
        expect(savePosition).toHaveBeenLastCalledWith(widgetId, expect.objectContaining({
            dimensions: {width: expectedWidth, height: expectedHeight},
        }))
    }
})

it('lets the map own a Shift drag that starts on a transparent pixel and crosses the rendered preview', async () => {
    const {element, mapElement, savePosition, updatePose} = renderCube()
    const mapInput = vi.fn()
    const previewStart = vi.fn()
    updatePose({onInteractionStart: previewStart})
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'click']) {
        mapElement.addEventListener(type, mapInput)
    }

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    const bounds = element.getBoundingClientRect()
    const transparentBoundary = Math.floor(bounds.left + bounds.width / 2)
    const transparentX = Math.floor(bounds.left + bounds.width / 4)
    const visibleX = Math.floor(bounds.left + bounds.width * 3 / 4)
    const y = Math.floor(bounds.top + bounds.height / 2)
    mocks.readPixels.mockImplementation((x, pixelY, width, height, format, type, pixel) => {
        pixel[3] = x < transparentBoundary ? 0 : 255
    })
    dispatchMapPointer(mapElement, 'pointerdown', {clientX: transparentX, clientY: y, shiftKey: true})
    dispatchMapPointer(mapElement, 'pointermove', {clientX: visibleX, clientY: y, shiftKey: true})
    dispatchMapPointer(mapElement, 'pointerup', {clientX: visibleX, clientY: y, shiftKey: true})
    fireEvent.wheel(mapElement, {clientX: transparentX, clientY: y, deltaY: 100})
    fireEvent.click(mapElement, {clientX: transparentX, clientY: y})

    expect(mapInput.mock.calls.map(([event]) => event.type)).toEqual([
        'pointerdown', 'pointermove', 'pointerup', 'wheel', 'click',
    ])
    expect(mocks.readPixels.mock.calls.map(([x]) => x)).toContain(transparentX)
    expect(previewStart).not.toHaveBeenCalled()
    expect(savePosition).not.toHaveBeenCalled()
})

it('routes overlapping widget input through transparent preview pixels only', async () => {
    const {element, updatePose} = renderCube()
    const previewStart = vi.fn()
    const previewEnd = vi.fn()
    updatePose({onInteractionStart: previewStart, onInteractionEnd: previewEnd})

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    const {left, top, width, height} = element.getBoundingClientRect()
    const boundary = Math.floor(left + width / 2)
    mocks.readPixels.mockImplementation((x, y, width, height, format, type, pixel) => {
        pixel[3] = x < boundary ? 0 : 255
    })

    const otherWidget = document.createElement('div')
    otherWidget.className = 'lgs-widget-container'
    otherWidget.dataset.widget = 'camera-adjustment-test-control'
    const button = document.createElement('button')
    otherWidget.append(button)
    document.body.append(otherWidget)
    const onPointerDown = vi.fn()
    const onPointerMove = vi.fn()
    const onPointerUp = vi.fn()
    const onClick = vi.fn()
    button.addEventListener('pointerdown', onPointerDown)
    button.addEventListener('pointermove', onPointerMove)
    button.addEventListener('pointerup', onPointerUp)
    button.addEventListener('click', onClick)

    try {
        dispatchMapPointer(button, 'pointerdown', {
            clientX: boundary - 4,
            clientY: top + height / 2,
            pointerId: 1,
        })
        dispatchMapPointer(button, 'pointermove', {
            clientX: boundary - 3,
            clientY: top + height / 2,
            pointerId: 1,
        })
        dispatchMapPointer(button, 'pointerup', {
            clientX: boundary - 3,
            clientY: top + height / 2,
            pointerId: 1,
        })
        dispatchMapPointer(button, 'click', {
            clientX: boundary - 3,
            clientY: top + height / 2,
            pointerId: 1,
        })

        expect(onPointerDown).toHaveBeenCalledOnce()
        expect(onPointerMove).toHaveBeenCalledOnce()
        expect(onPointerUp).toHaveBeenCalledOnce()
        expect(onClick).toHaveBeenCalledOnce()
        expect(previewStart).not.toHaveBeenCalled()

        dispatchMapPointer(button, 'pointerdown', {
            clientX: boundary + 4,
            clientY: top + height / 2,
            pointerId: 2,
        })
        dispatchMapPointer(button, 'pointermove', {
            clientX: boundary + 5,
            clientY: top + height / 2,
            pointerId: 2,
        })
        dispatchMapPointer(button, 'pointerup', {
            clientX: boundary + 5,
            clientY: top + height / 2,
            pointerId: 2,
        })
        dispatchMapPointer(button, 'click', {
            clientX: boundary + 5,
            clientY: top + height / 2,
            pointerId: 2,
        })

        expect(onPointerDown).toHaveBeenCalledOnce()
        expect(onPointerMove).toHaveBeenCalledOnce()
        expect(onPointerUp).toHaveBeenCalledOnce()
        expect(onClick).toHaveBeenCalledOnce()
        expect(previewStart).toHaveBeenCalledOnce()
        expect(previewEnd).toHaveBeenCalledOnce()
    }
    finally {
        otherWidget.remove()
    }
})

it('rotates on a visible pixel and releases ownership on pointer cancellation', async () => {
    const {element, findTopElement, mapElement, updatePose} = renderCube()
    const previewStart = vi.fn()
    const previewEnd = vi.fn()
    const mapInput = vi.fn()
    updatePose({onInteractionStart: previewStart, onInteractionEnd: previewEnd})
    for (const type of ['pointerdown', 'pointermove', 'pointercancel']) {
        mapElement.addEventListener(type, mapInput)
    }

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    mockPreviewTransparency()
    const [scene] = mocks.renderScene.mock.lastCall
    const inspectionGroup = scene.children.find(child => child.isGroup)
    const initialYaw = inspectionGroup.rotation.y
    const bounds = element.getBoundingClientRect()
    const visibleX = Math.floor(bounds.left + bounds.width * 3 / 4)
    const visibleY = Math.floor(bounds.top + bounds.height / 2)

    dispatchMapPointer(mapElement, 'pointerdown', {clientX: visibleX, clientY: visibleY})
    dispatchMapPointer(mapElement, 'pointermove', {clientX: visibleX - 100, clientY: visibleY})
    dispatchMapPointer(mapElement, 'pointercancel', {clientX: visibleX - 100, clientY: visibleY})

    expect(inspectionGroup.rotation.y).not.toBe(initialYaw)
    expect(previewStart).toHaveBeenCalledOnce()
    expect(previewEnd).toHaveBeenCalledOnce()
    expect(mapInput).not.toHaveBeenCalled()

    dispatchMapPointer(mapElement, 'pointerdown', {clientX: 100})
    expect(mapInput).toHaveBeenCalledOnce()

    findTopElement.mockReturnValue(mapElement)
    dispatchMapPointer(mapElement, 'pointerdown', {clientX: visibleX, clientY: visibleY})
    expect(mapInput).toHaveBeenCalledTimes(2)
    expect(previewStart).toHaveBeenCalledOnce()
})

it('moves the preview from a visible pixel with Shift and writes its relative position once on release', async () => {
    const {element, mapElement, putWidget} = renderCube(0, {
        savedPosition: {width: 620, height: 480, leftRatio: 50, topRatio: 50},
    })
    const mapInput = vi.fn()
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click']) {
        mapElement.addEventListener(type, mapInput)
    }

    await waitFor(() => {
        expect(element.style.width).toBe('380px')
        expect(element.style.height).toBe('360px')
        expect(mocks.renderScene).toHaveBeenCalled()
    })
    mockPreviewTransparency()
    const bounds = element.getBoundingClientRect()
    const originalLeft = Number.parseFloat(element.style.left)
    const originalTop = Number.parseFloat(element.style.top)
    const startX = Math.floor(bounds.left + bounds.width * 3 / 4)
    const startY = Math.floor(bounds.top + bounds.height / 2)
    dispatchMapPointer(mapElement, 'pointerdown', {clientX: startX, clientY: startY, shiftKey: true})
    dispatchMapPointer(mapElement, 'pointermove', {clientX: startX - 100, clientY: startY + 30})

    expect(Number.parseFloat(element.style.left)).toBe(originalLeft - 100)
    expect(Number.parseFloat(element.style.top)).toBe(originalTop + 30)
    expect(putWidget).not.toHaveBeenCalled()

    dispatchMapPointer(mapElement, 'pointerup', {clientX: startX - 100, clientY: startY + 30})
    dispatchMapPointer(mapElement, 'click', {clientX: startX - 100, clientY: startY + 30})

    await waitFor(() => expect(putWidget).toHaveBeenCalledOnce())
    expect(putWidget.mock.calls[0][0]).toBe(widgetId)
    expect(putWidget.mock.calls[0][1]).toMatchObject({width: 380, height: 360})
    expect(putWidget.mock.calls[0][1].leftRatio).toBeCloseTo((originalLeft - 100 + 190) / 12)
    expect(putWidget.mock.calls[0][1].topRatio).toBeCloseTo((originalTop + 30 + 180) / 8)
    expect(mapInput).not.toHaveBeenCalled()
})

it('consumes Shift gestures while the drone widget is locked', async () => {
    const {element, mapElement, savePosition, updatePose} = renderCube()
    const mapInput = vi.fn()
    const previewStart = vi.fn()
    const previewEnd = vi.fn()
    updatePose({onInteractionStart: previewStart, onInteractionEnd: previewEnd})
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click']) {
        mapElement.addEventListener(type, mapInput)
    }

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    const bounds = element.getBoundingClientRect()
    const x = Math.floor(bounds.left + bounds.width / 2)
    const y = Math.floor(bounds.top + bounds.height / 2)
    const initialPosition = {left: element.style.left, top: element.style.top}
    __.ui.widgetManager.getWidgetConfig(widgetId).locked = true

    dispatchMapPointer(mapElement, 'pointerdown', {clientX: x, clientY: y, shiftKey: true})
    dispatchMapPointer(mapElement, 'pointermove', {clientX: x + 80, clientY: y + 40, shiftKey: true})
    dispatchMapPointer(mapElement, 'pointerup', {clientX: x + 80, clientY: y + 40, shiftKey: true})
    dispatchMapPointer(mapElement, 'click', {clientX: x + 80, clientY: y + 40, shiftKey: true})

    expect(mapInput).not.toHaveBeenCalled()
    expect(element.style.left).toBe(initialPosition.left)
    expect(element.style.top).toBe(initialPosition.top)
    expect(savePosition).not.toHaveBeenCalled()
    expect(previewStart).not.toHaveBeenCalled()
    expect(previewEnd).not.toHaveBeenCalled()
})

it('keeps the reduced preview inside smaller windows and restores its position when space returns', async () => {
    const boardSize = {width: 1200, height: 800}
    const {element, putWidget} = renderCube(0, {
        boardSize,
        savedPosition: {width: 620, height: 480, leftRatio: 65, topRatio: 65},
    })
    await waitFor(() => {
        expect(element.style.width).toBe('380px')
        expect(element.style.height).toBe('360px')
    })
    const original = element.getBoundingClientRect()
    Object.assign(boardSize, {width: 300, height: 250})
    fireEvent.resize(window)
    const fitted = element.getBoundingClientRect()

    expect(fitted.width).toBeGreaterThan(0)
    expect(fitted.height).toBeGreaterThan(0)
    expect(fitted.left).toBeGreaterThanOrEqual(0)
    expect(fitted.top).toBeGreaterThanOrEqual(0)
    expect(fitted.right).toBeLessThanOrEqual(boardSize.width)
    expect(fitted.bottom).toBeLessThanOrEqual(boardSize.height)
    expect(putWidget).not.toHaveBeenCalled()

    Object.assign(boardSize, {width: 1200, height: 800})
    fireEvent.resize(window)

    expect(element.getBoundingClientRect().toJSON()).toEqual(original.toJSON())
    expect(putWidget).not.toHaveBeenCalled()
})

it('updates the molded frame, measurements and complementary drone accents with the active brand', async () => {
    const brandToken = '--wa-color-brand-fill-loud'
    let brandColor = 'oklab(0.78 0.14 -0.07)'
    const updatedBrandColor = 'oklab(0.68 -0.11 0.08)'
    const swatchPixels = new Map([
        [brandColor, [245, 153, 216, 255]],
        [updatedBrandColor, [104, 170, 96, 255]],
    ])
    const originalGetComputedStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
        const computedStyle = originalGetComputedStyle(element)
        const probeToken = element.dataset?.themeColorProbe
        if (probeToken === brandToken) {
            return {color: brandColor}
        }
        if (!element.matches?.('.camera-adjustment-cube-canvas')) {
            return computedStyle
        }
        return {
            color: computedStyle.color,
            getPropertyValue: token => token === brandToken ? brandColor : computedStyle.getPropertyValue(token),
        }
    })

    const {canvasContext} = renderCube(0, {swatchPixels})
    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())

    const [scene] = mocks.renderScene.mock.lastCall
    const inspectionGroup = scene.children.find(child => child.isGroup)
    const ground = inspectionGroup.children.find(child => child.geometry?.type === 'PlaneGeometry')
    const frame = inspectionGroup.getObjectByName('replay-map-frame')
    const moldedBody = frame.getObjectByName('replay-map-frame-molded-body')
    const moldings = frame.children.filter(child => child.name.endsWith('-molding'))
    const sideMaterial = ground.getObjectByName('replay-map-vertical-edges').material
    const drone = inspectionGroup.getObjectByName('replay-drone')
    const droneVisual = drone.getObjectByName('drone-visual-model')
    const arms = droneVisual.children.filter(child => child.name === 'drone-frame-arm')
    const motors = droneVisual.children.filter(child => child.name === 'drone-motor')
    const accentParts = droneVisual.children.filter(child => ['drone-landing-skid', 'drone-rotor-hub',
        'drone-body-side-stripe'].includes(child.name))

    /** Check complementary colors in sRGB, where the theme colors are defined. */
    const expectDroneColors = brand => {
        const {h: brandHue} = brand.getHSL({}, 'srgb')
        const accentColor = arms[0].material[0].color
        const {h: accentHue, s: accentSaturation, l: accentLightness} = accentColor.getHSL({}, 'srgb')
        expect(Math.abs(accentHue - brandHue)).toBeCloseTo(0.5, 2)
        expect(accentSaturation).toBeCloseTo(0.29, 2)
        expect(accentLightness).toBeCloseTo(0.437, 2)
        for (const arm of arms) {
            expect(arm.material[0].color.getHex()).toBe(accentColor.getHex())
            expect(arm.material[1].color.getHex()).toBe(brand.getHex())
        }
        for (const part of accentParts) {
            expect(part.material.color.getHex()).toBe(accentColor.getHex())
        }
        for (const motor of motors) {
            const {h: motorHue, l: motorLightness} = motor.material.color.getHSL({}, 'srgb')
            expect(motorHue).toBeCloseTo(accentHue, 2)
            expect(motorLightness).toBeLessThan(accentLightness)
        }
        expect(drone.getObjectByName('drone-body').material.color.getHex()).toBe(brand.getHex())
        expect(drone.getObjectByName('drone-canopy').material.color.getHex()).toBe(brand.getHex())
    }

    expect(frame.rotation.x).toBeCloseTo(-Math.PI / 2)
    expect(frame.parent).toBe(inspectionGroup)
    expect(ground.parent).toBe(inspectionGroup)
    expect(frame.children).toHaveLength(3)
    expect(moldedBody.geometry.type).toBe('ExtrudeGeometry')
    expect(moldings.map(molding => molding.name)).toEqual([
        'replay-map-frame-inner-molding',
        'replay-map-frame-outer-molding',
    ])
    expect(frame.children.every(part => part.material === sideMaterial)).toBe(true)
    expect(sideMaterial.roughness).toBeGreaterThanOrEqual(0.8)
    expect(sideMaterial.map).toBeNull()
    const expectedBrand = new Color(0xf599d8)
    expectDroneColors(expectedBrand)
    expect(sideMaterial.color.getHex()).toBe(0xfaf3e1)
    expect(canvasContext.getImageData).toHaveBeenCalled()
    expect(ground.material.color.getHex()).toBe(0xffffff)
    expect(sideMaterial.color.getHex()).toBe(0xfaf3e1)
    expect(sideMaterial.isMeshStandardMaterial).toBe(true)
    for (const name of [
        'replay-departure-direction-axis',
        'replay-yaw-arc',
        'replay-pitch-arc',
        'replay-horizontal-reference',
        'replay-ground-distance',
        'replay-height-axis',
        'replay-sight-axis',
    ]) {
        expect(scene.getObjectByName(name).material.color.getHex()).toBe(0xeac673)
    }

    ground.updateMatrixWorld(true)
    frame.updateMatrixWorld(true)
    const groundBounds = new Box3().setFromObject(ground)
    const frameBounds = new Box3().setFromObject(frame)
    expect(frameBounds.min.x).toBeLessThan(groundBounds.min.x)
    expect(frameBounds.max.x).toBeGreaterThan(groundBounds.max.x)
    expect(frameBounds.min.z).toBeLessThan(groundBounds.min.z)
    expect(frameBounds.max.z).toBeGreaterThan(groundBounds.max.z)

    const themeClass = 'test-camera-brand'
    try {
        brandColor = updatedBrandColor
        document.documentElement.classList.add(themeClass)
        const updatedBrand = new Color(0x68aa60)
        await waitFor(() => {
            for (const name of [
                'replay-departure-direction-axis',
                'replay-yaw-arc',
                'replay-pitch-arc',
                'replay-horizontal-reference',
                'replay-ground-distance',
                'replay-height-axis',
                'replay-sight-axis',
            ]) {
                expect(scene.getObjectByName(name).material.color.getHex()).toBe(0xeac673)
            }
            expect(ground.material.color.getHex()).toBe(0xffffff)
            expect(sideMaterial.color.getHex()).toBe(0xfaf3e1)
            expect(sideMaterial.color.getHex()).toBe(0xfaf3e1)
            expectDroneColors(updatedBrand)
        })
    }
    finally {
        document.documentElement.classList.remove(themeClass)
    }
})

it('scales and caps camera height while keeping local graph zoom smooth', async () => {
    vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame']})
    const {mapElement, updatePose} = renderCube()

    await act(async () => vi.advanceTimersByTime(1600))
    const [scene, camera] = mocks.renderScene.mock.lastCall
    const inspectionGroup = scene.children.find(child => child.isGroup)
    const cameraLens = inspectionGroup.getObjectByName('drone-camera-lens')
    const departureMarker = inspectionGroup.getObjectByName('replay-departure-pivot-marker')
    const readCameraClearance = () => cameraLens.getWorldPosition(new Vector3()).y
    const initialHeight = readCameraClearance()
    const initialZoom = camera.zoom

    updatePose({heightAboveGround: 288, formattedHeight: '288 m'})
    await act(async () => vi.advanceTimersByTime(1600))
    expect(readCameraClearance()).toBeGreaterThan(initialHeight)
    expect(readCameraClearance()).toBeLessThanOrEqual(1.05)

    updatePose({heightAboveGround: 100000, formattedHeight: '100000 m', pitchDegrees: -89})
    await act(async () => vi.advanceTimersByTime(1600))
    expect(readCameraClearance()).toBeCloseTo(1.05)

    fireEvent.wheel(mapElement, {clientX: 200, clientY: 250, deltaY: -120})
    await act(async () => vi.advanceTimersByTime(1600))
    expect(camera.zoom).toBeGreaterThan(initialZoom)
})

it.each([0, 30, -30, 45, -45, 60, -60, 90, -90, 180])('keeps the drone camera on target with a ±45° gimbal at yaw %s°', async yawDegrees => {
    vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame']})
    const journey = {
        tracks: new Map([['northbound', {
            content: {geometry: {type: 'LineString', coordinates: [[2, 48, 100], [2, 48.02, 100]]}},
        }]]),
    }
    const guide = resolveJourneyReplayCameraAngleGuide({journey, camera: {cameraAngle: yawDegrees}})
    const coneBearing = guide.coneHeading - guide.axisHeading
    const sightBearing = guide.cameraHeading - guide.axisHeading
    renderCube(yawDegrees)

    await act(async () => vi.advanceTimersByTime(1600))
    await waitFor(() => {
        expect(mocks.renderScene).toHaveBeenCalled()
        const [scene] = mocks.renderScene.mock.lastCall
        const inspectionGroup = scene.children.find(child => child.isGroup)
        const drone = inspectionGroup.getObjectByName('replay-drone')
        const cameraLens = inspectionGroup.getObjectByName('drone-camera-lens')
        const cameraGimbal = cameraLens.parent
        const arc = inspectionGroup.getObjectByName('replay-yaw-arc')
        const arcPoints = arc.geometry.attributes.position
        const arcStart = new Vector3().fromBufferAttribute(arcPoints, 0).setY(0).normalize()
        const arcEnd = new Vector3().fromBufferAttribute(arcPoints, arcPoints.count - 1).setY(0).normalize()
        const droneFootprintDirection = drone.position.clone().setY(0).normalize()
        const droneNose = new Vector3(0, 0, 1).applyEuler(drone.rotation).setY(0).normalize()
        const cameraDirection = cameraGimbal.getWorldDirection(new Vector3()).setY(0).normalize()
        const yawRadians = yawDegrees * Math.PI / 180
        const gimbalYaw = -Math.sign(yawDegrees) * Math.min(Math.abs(yawDegrees), 45) * Math.PI / 180
        const bodyYaw = -Math.PI / 2
            - Math.sign(yawDegrees) * Math.max(0, Math.abs(yawDegrees) - 45) * Math.PI / 180

        expect(arcStart.dot(new Vector3(1, 0, 0))).toBeCloseTo(1)
        expect(arcEnd.dot(droneFootprintDirection)).toBeCloseTo(1)
        expect(Math.atan2(Math.sin(cameraGimbal.rotation.y - gimbalYaw),
            Math.cos(cameraGimbal.rotation.y - gimbalYaw))).toBeCloseTo(0)
        expect(Math.atan2(Math.sin(drone.rotation.y - bodyYaw),
            Math.cos(drone.rotation.y - bodyYaw))).toBeCloseTo(0)
        expect(cameraDirection.x).toBeCloseTo(Math.cos(sightBearing))
        expect(cameraDirection.z).toBeCloseTo(Math.sin(sightBearing))
        if (Math.abs(yawDegrees) <= 90) {
            expect(droneNose.dot(new Vector3(1, 0, 0))).toBeLessThan(0)
        }
        expect(Math.cos(coneBearing)).toBeCloseTo(Math.cos(yawRadians))
        expect(Math.sin(coneBearing)).toBeCloseTo(Math.sin(yawRadians))
    })
})

it.each([[0, 60], [90, 150], [-90, -150]])(
    'keeps the route camera aimed while the route heading is %s°',
    (routeHeadingDegrees, cameraBearingDegrees) => {
        const cameraBearing = cameraBearingDegrees * Math.PI / 180
        const routeHeading = routeHeadingDegrees * Math.PI / 180
        const relativeSightAngle = Math.atan2(
            Math.sin(cameraBearing - routeHeading),
            Math.cos(cameraBearing - routeHeading),
        )
        const {bodyYaw, cameraGimbalYaw} = resolveDroneCameraOrientation(cameraBearing, routeHeading)
        const targetYaw = Math.atan2(-Math.cos(cameraBearing), -Math.sin(cameraBearing))
        const droneNose = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), bodyYaw)
        const routeDirection = new Vector3(Math.cos(routeHeading), 0, Math.sin(routeHeading))
        const routeRight = new Vector3(-Math.sin(routeHeading), 0, Math.cos(routeHeading))

        expect(Math.abs(cameraGimbalYaw)).toBeLessThanOrEqual(Math.PI / 4)
        expect(Math.sin(bodyYaw + cameraGimbalYaw - targetYaw)).toBeCloseTo(0)
        expect(Math.cos(bodyYaw + cameraGimbalYaw - targetYaw)).toBeCloseTo(1)
        expect(droneNose.dot(routeDirection)).toBeLessThan(0)
        expect(Math.abs(droneNose.dot(routeRight))).toBeGreaterThan(0)
        expect(Math.abs(relativeSightAngle)).toBeGreaterThan(Math.PI / 4)
    },
)

it('gives the drone striped arms and front feet, rounded hubs, open skids and an inlaid canopy logo', async () => {
    const pendingImages = []
    vi.stubGlobal('Image', class {
        /** Keep the canopy and frame image requests separate in the test. */
        constructor() {
            const image = document.createElement('img')
            pendingImages.push(image)
            return image
        }
    })
    const {canvasContext, previewCanvas, updatePose} = renderCube()

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())
    previewCanvas.style.setProperty('--wa-color-brand-fill-loud', '#eac675')
    previewCanvas.style.color = '#eac675'
    updatePose({yawDegrees: 1})
    await waitFor(() => {
        const [scene] = mocks.renderScene.mock.lastCall
        expect(scene.getObjectByName('drone-body').material.color.getHex()).toBe(0xeac675)
    })

    const [scene] = mocks.renderScene.mock.lastCall
    const drone = scene.getObjectByName('replay-drone')
    const droneVisual = drone.getObjectByName('drone-visual-model')
    const body = drone.getObjectByName('drone-body')
    const canopy = drone.getObjectByName('drone-canopy')
    const arms = droneVisual.children.filter(child => child.name === 'drone-frame-arm')
    const motors = droneVisual.children.filter(child => child.name === 'drone-motor')
    const rings = droneVisual.children.filter(child => child.name === 'drone-rotor-ring')
    const hubs = droneVisual.children.filter(child => child.name === 'drone-rotor-hub')
    const skids = droneVisual.children.filter(child => child.name === 'drone-landing-skid')
    const landingBands = droneVisual.children.filter(child => child.name === 'drone-landing-foot-band')
    const pads = droneVisual.children.filter(child => child.name === 'drone-landing-pad')
    const propeller = drone.getObjectByName('drone-propeller')
    const brandColor = body.material.color.getHex()

    expect(body.geometry.type).toBe('RoundedBoxGeometry')
    expect(drone.scale.x).toBeCloseTo(0.7)
    expect(drone.scale.y).toBeCloseTo(0.7)
    expect(drone.scale.z).toBeCloseTo(0.7)
    expect(brandColor).toBe(0xeac675)
    expect(body.material.roughness).toBeLessThan(0.35)
    expect(body.material.metalness).toBeGreaterThan(0.4)
    expect(propeller.material.roughness).toBeLessThan(0.35)
    expect(propeller.material.metalness).toBeGreaterThan(0.4)

    expect(canopy.material.color.getHex()).toBe(brandColor)
    expect(canopy.material.map.isCanvasTexture).toBe(true)
    expect(canopy.material.emissiveMap).toBe(canopy.material.map)
    expect(canopy.material.bumpMap.isCanvasTexture).toBe(true)
    expect(canopy.material.bumpScale).toBeGreaterThan(0)
    expect(canopy.material.bumpScale).toBeLessThan(0.01)
    expect(drone.getObjectByName('drone-body-logo')).toBeUndefined()
    const canopyLogo = canopy.getObjectByName('drone-canopy-logo')
    expect(canopyLogo).toBeDefined()
    expect(canopyLogo.material.map.isCanvasTexture).toBe(true)
    const logoImage = pendingImages.find(image => image.getAttribute('src') === '/assets/logo/logo.svg')
    expect(logoImage).toBeDefined()
    Object.defineProperties(logoImage, {
        naturalWidth: {value: 414.246},
        naturalHeight: {value: 414.804},
    })
    const textureVersion = canopyLogo.material.map.version
    fireEvent.load(logoImage)
    expect(canvasContext.drawImage.mock.calls.some(([source]) => source === logoImage)).toBe(true)
    expect(canopyLogo.material.map.version).toBeGreaterThan(textureVersion)

    expect(arms).toHaveLength(4)
    expect(motors).toHaveLength(4)
    expect(rings).toHaveLength(4)
    expect(hubs).toHaveLength(4)
    expect(skids).toHaveLength(2)
    expect(landingBands).toHaveLength(4)
    expect(pads).toHaveLength(4)

    /** Measure the mesh or its lower section in drone coordinates. */
    const readBounds = (mesh, maxHeight = Infinity) => {
        mesh.updateMatrix()
        const bounds = new Box3()
        const positions = mesh.geometry.getAttribute('position')
        const point = new Vector3()
        let index = 0
        while (index < positions.count) {
            point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrix)
            if (point.y <= maxHeight) {
                bounds.expandByPoint(point)
            }
            index += 1
        }
        return bounds
    }

    const armProfiles = arms.map(arm => {
        expect(arm.geometry.type).toBe('BufferGeometry')
        return {arm, bounds: readBounds(arm)}
    })
    const hubColor = hubs[0].material.color.getHex()
    expect(hubColor).toBe(0x4f8190)
    expect(hubs.every(hub => hub.material.color.getHex() === hubColor)).toBe(true)
    expect(hubs.every(hub => hub.geometry.type === 'SphereGeometry')).toBe(true)
    expect(landingBands.every(band => band.material === body.material)).toBe(true)
    expect(landingBands.every(band => band.material.color.getHex() === brandColor)).toBe(true)
    expect(landingBands.every(band => band.position.z > 0)).toBe(true)
    expect([-1, 1].every(side => landingBands.filter(band => Math.sign(band.position.x) === side).length === 2))
        .toBe(true)

    /** Read the two gold band ranges in the arm surface's index buffer. */
    const readBandRanges = arm => arm.geometry.groups
        .filter(group => group.materialIndex === 1)
        .map(({start, count}) => ({start, count}))
    const bandRanges = readBandRanges(arms[0])
    expect(bandRanges).toHaveLength(2)
    expect(bandRanges.every(({count}) => count > 0)).toBe(true)
    expect(bandRanges[0].start + bandRanges[0].count).toBeLessThan(bandRanges[1].start)

    motors.forEach(({position}) => {
        const matchingArms = armProfiles.filter(({bounds}) => {
            const center = bounds.getCenter(new Vector3())
            return Math.sign(center.x) === Math.sign(position.x) && Math.sign(center.z) === Math.sign(position.z)
        })
        expect(matchingArms).toHaveLength(1)
        const {arm, bounds} = matchingArms[0]
        expect(bounds.max.y - bounds.min.y).toBeLessThan(0.084)
        expect(bounds.clone().expandByScalar(0.025).containsPoint(position)).toBe(true)
        expect(arm.material.map(material => material.color.getHex())).toEqual([hubColor, brandColor])
        expect(readBandRanges(arm)).toEqual(bandRanges)

        const ring = rings.find(ring => ring.position.x === position.x && ring.position.z === position.z)
        expect(ring.geometry.type).toBe('TorusGeometry')
        expect(ring.material.color.getHex()).toBe(brandColor)
    })

    const padBounds = pads.map(pad => readBounds(pad))
    expect(padBounds.every(bounds => bounds.max.y - bounds.min.y < 0.012)).toBe(true)
    const skidBounds = skids.map(skid => {
        expect(skid.geometry.type).toBe('ExtrudeGeometry')
        expect(skid.geometry.parameters.shapes.holes).toHaveLength(1)
        const bounds = readBounds(skid)
        expect(bounds.min.y).toBeLessThan(-0.19)
        expect(bounds.max.y).toBeGreaterThan(-0.08)
        expect(bounds.max.z - bounds.min.z).toBeGreaterThan(0.20)
        const runner = readBounds(skid, -0.18)
        expect(runner.isEmpty()).toBe(false)
        expect(runner.max.x - runner.min.x).toBeLessThan(0.038)
        const skidPads = padBounds.filter(pad => Math.sign(pad.min.x) === Math.sign(bounds.min.x))
        expect(skidPads).toHaveLength(2)
        expect(skidPads.every(pad => pad.min.y <= bounds.min.y + 0.015)).toBe(true)
        return bounds
    })
    expect(skidBounds.some(bounds => bounds.max.x < 0)).toBe(true)
    expect(skidBounds.some(bounds => bounds.min.x > 0)).toBe(true)
})

it('uses curved propeller blades joined to each motor by a shaft and hub', async () => {
    renderCube()

    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())

    const [scene] = mocks.renderScene.mock.lastCall
    const drone = scene.getObjectByName('replay-drone')
    const droneVisual = drone.getObjectByName('drone-visual-model')
    const motors = droneVisual.children.filter(child => child.name === 'drone-motor')
    const shafts = droneVisual.children.filter(child => child.name === 'drone-motor-shaft')
    const hubs = droneVisual.children.filter(child => child.name === 'drone-rotor-hub')
    const blades = droneVisual.children.filter(child => child.name === 'drone-propeller')

    expect(motors).toHaveLength(4)
    expect(shafts).toHaveLength(4)
    expect(hubs).toHaveLength(4)
    expect(blades).toHaveLength(8)

    motors.forEach((motor, index) => {
        const shaft = shafts[index]
        const hub = hubs[index]
        const motorTop = motor.position.y + motor.geometry.parameters.height / 2
        const shaftBottom = shaft.position.y - shaft.geometry.parameters.height / 2
        const shaftTop = shaft.position.y + shaft.geometry.parameters.height / 2
        const hubBottom = hub.position.y - hub.geometry.parameters.radius
        const hubTop = hub.position.y + hub.geometry.parameters.radius
        const nearbyBlades = blades.filter(blade => (
            blade.position.x === motor.position.x && blade.position.z === motor.position.z
        ))

        expect(shaft.position.x).toBe(motor.position.x)
        expect(shaft.position.z).toBe(motor.position.z)
        expect(hub.position.x).toBe(motor.position.x)
        expect(hub.position.z).toBe(motor.position.z)
        expect(hub.geometry.type).toBe('SphereGeometry')
        expect(shaftBottom).toBeLessThan(motorTop)
        expect(hubBottom).toBeLessThan(shaftTop)
        expect(nearbyBlades).toHaveLength(2)
        nearbyBlades.forEach(blade => {
            blade.geometry.computeBoundingBox()
            const size = blade.geometry.boundingBox.getSize(new Vector3())
            const bladeBottom = blade.position.y - size.y / 2
            const bladeTop = blade.position.y + size.y / 2
            const vertices = blade.geometry.getAttribute('position')
            /** Measure the blade chord near a radial station from its generated vertices. */
            const measureChordWidth = radialPosition => {
                const chordPositions = []
                for (let vertex = 0; vertex < vertices.count; vertex += 1) {
                    if (Math.abs(vertices.getZ(vertex) - radialPosition) < 0.012) {
                        chordPositions.push(vertices.getX(vertex))
                    }
                }
                return Math.max(...chordPositions) - Math.min(...chordPositions)
            }

            expect(blade.geometry.type).toBe('ExtrudeGeometry')
            expect(size.z).toBeGreaterThan(size.x * 2)
            expect(measureChordWidth(0.08)).toBeGreaterThan(measureChordWidth(0.025) * 1.05)
            expect(measureChordWidth(0.15)).toBeLessThan(measureChordWidth(0.08) * 0.9)
            expect(bladeBottom).toBeLessThan(hubTop)
            expect(bladeTop).toBeGreaterThan(hubBottom)
        })
    })
})

it('simulates the wagon-wheel drift on counter-rotating propellers while visible', async () => {
    vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame']})
    renderCube()
    await act(async () => vi.advanceTimersByTime(100))

    const [scene] = mocks.renderScene.mock.lastCall
    const propellers = scene.getObjectByName('drone-visual-model').children
        .filter(child => child.name === 'drone-propeller')
    const initialAngles = propellers.map(propeller => propeller.rotation.y)

    expect(propellers).toHaveLength(8)
    await act(async () => vi.advanceTimersByTime(1000))

    const rotationDeltas = propellers.map((propeller, index) => {
        const delta = propeller.rotation.y - initialAngles[index]
        return Math.atan2(Math.sin(delta * 2), Math.cos(delta * 2)) / 2
    })
    expect(rotationDeltas[0]).toBeCloseTo(-0.6, 1)
    expect(rotationDeltas[2]).toBeCloseTo(0.6, 1)
})

it('centers terrain on departure and preserves a northbound slope at the ground scale', async () => {
    const journey = {
        tracks: new Map([['northbound', {
            content: {geometry: {type: 'LineString', coordinates: [[2, 0, 100], [2, 0.02, 100]]}},
        }]]),
    }
    const terrainProvider = {}
    const sample = vi.spyOn(TerrainUtils, 'sampleTerrainHeights').mockImplementation(async positions => {
        for (const position of positions) {
            position.height = 100 + position.latitude * Ellipsoid.WGS84.minimumRadius * 0.2
        }
        return positions
    })
    renderCube(0, {journey, scene: {
        globe: {ellipsoid: Ellipsoid.WGS84, getHeight: vi.fn(), terrainProvider},
    }})

    await waitFor(() => {
        expect(sample).toHaveBeenCalledWith(expect.any(Array), {provider: terrainProvider, mostDetailed: true})
        const mesh = mocks.renderScene.mock.lastCall?.[0].children.find(child => child.isGroup)
            ?.children.find(child => child.geometry?.type === 'PlaneGeometry')
        expect(mesh?.geometry.userData.reliefGrid).toBeDefined()
        const elevations = mesh.geometry.getAttribute('position')
        const {segments} = mesh.geometry.userData.reliefGrid
        const middleRow = Math.floor(segments / 2)
        const stride = segments + 1
        expect(elevations.getZ(middleRow * stride + middleRow)).toBeCloseTo(0)
        expect(elevations.getZ(middleRow * stride + segments)).toBeCloseTo(0.39)
        expect(elevations.getZ(middleRow * stride)).toBeCloseTo(-0.39)
        const [diagram] = mocks.renderScene.mock.lastCall
        const departureMarker = diagram.getObjectByName('replay-departure-pivot-marker')
        expect(departureMarker.position.y).toBeGreaterThan(sampleGroundHeight(mesh.geometry, 0, 0))
    })
})

it('connects camera guides to the departure pulse and centers diagram labels', async () => {
    const {updatePose} = renderCube(45)
    updatePose({routeFillColor: '#c34040'})
    await waitFor(() => expect(mocks.renderScene).toHaveBeenCalled())

    const [scene] = mocks.renderScene.mock.lastCall
    const heightAxis = scene.getObjectByName('replay-height-axis')
    const sightAxis = scene.getObjectByName('replay-sight-axis')
    const groundDistance = scene.getObjectByName('replay-ground-distance')
    const horizontalReference = scene.getObjectByName('replay-horizontal-reference')
    const pitchArc = scene.getObjectByName('replay-pitch-arc')
    const yawArc = scene.getObjectByName('replay-yaw-arc')
    const departureMarker = scene.getObjectByName('replay-departure-pivot-marker')
    const cameraLens = scene.getObjectByName('drone-camera-lens')
    const routeAxis = scene.getObjectByName('replay-route-axis')
    const routeOverlay = scene.getObjectByName('replay-route-direction-arrows')
    const routeTrace = routeOverlay.getObjectByName('replay-route-trace')
    const routeArrowhead = routeOverlay.getObjectByName('replay-route-arrowhead')
    const pointAt = (line, index) => new Vector3().fromBufferAttribute(line.geometry.attributes.position, index)
    const ground = pointAt(heightAxis, 0)
    const drone = pointAt(heightAxis, 1)
    const markerCenter = departureMarker.position
    const cameraPosition = cameraLens.getWorldPosition(new Vector3())
    const lastGroundDistancePoint = pointAt(groundDistance, groundDistance.geometry.attributes.position.count - 1)

    expect(departureMarker.isGroup).toBe(true)
    expect(departureMarker.children).toHaveLength(1)
    expect(departureMarker.children[0].geometry.type).toBe('PlaneGeometry')
    expect(departureMarker.children[0].material.isMeshBasicMaterial).toBe(true)
    expect(departureMarker.children[0].material.map.isCanvasTexture).toBe(true)
    expect(departureMarker.children[0].material.opacity).toBeGreaterThanOrEqual(0.2)
    expect(departureMarker.children[0].material.opacity).toBeLessThanOrEqual(0.32)
    expect(departureMarker.rotation.x).toBeCloseTo(-Math.PI / 2)
    expect(markerCenter.y).toBeGreaterThan(0)
    expect(markerCenter.y).toBeLessThan(0.02)
    expect(pointAt(sightAxis, 0).distanceTo(cameraPosition)).toBeCloseTo(0)
    expect(pointAt(sightAxis, 1).distanceTo(markerCenter)).toBeCloseTo(0)
    expect(drone.distanceTo(cameraPosition)).toBeCloseTo(0)
    expect(pointAt(groundDistance, 0).setY(0).distanceTo(ground.clone().setY(0))).toBeCloseTo(0)
    expect(lastGroundDistancePoint.clone().setY(0).distanceTo(markerCenter.clone().setY(0))).toBeCloseTo(0)
    expect(heightAxis.material.isLineBasicMaterial).toBe(true)
    expect(groundDistance.material.isLineDashedMaterial).toBe(true)
    expect(sightAxis.material.isLineBasicMaterial).toBe(true)
    expect(horizontalReference.material.isLineBasicMaterial).toBe(true)
    expect(pitchArc.material.isLineDashedMaterial).toBe(true)
    for (const line of [groundDistance, heightAxis, sightAxis, horizontalReference, pitchArc, yawArc]) {
        expect(line.material.color.getHex()).toBe(horizontalReference.material.color.getHex())
    }
    expect(routeAxis.visible).toBe(false)
    expect(routeAxis.children).toHaveLength(0)
    expect(routeOverlay.visible).toBe(false)
    expect(routeTrace.visible).toBe(false)
    expect(routeArrowhead.visible).toBe(false)
    expect(pointAt(horizontalReference, 0).distanceTo(cameraPosition)).toBeCloseTo(0)
    expect(pointAt(horizontalReference, 1).y).toBeCloseTo(cameraPosition.y)
    expect(scene.getObjectByName('replay-height-value').position.distanceTo(ground.clone().lerp(drone, 0.5)))
        .toBeCloseTo(0)
    expect(scene.getObjectByName('replay-distance-value').position.distanceTo(
        cameraPosition.clone().lerp(markerCenter, 0.5),
    )).toBeCloseTo(0)

    const horizontalPitchLength = pointAt(horizontalReference, 0).distanceTo(pointAt(horizontalReference, 1))
    const sightDistance = cameraPosition.distanceTo(markerCenter)
    const pitchArcRadius = Math.max(0.12, Math.min(0.52, sightDistance * 0.25))
    expect(horizontalPitchLength).toBeCloseTo(
        Math.hypot(cameraPosition.x - markerCenter.x, cameraPosition.z - markerCenter.z) / 2,
    )
    expect(horizontalPitchLength).toBeGreaterThan(pitchArcRadius)
    const horizontalPitchDirection = pointAt(horizontalReference, 1)
        .sub(pointAt(horizontalReference, 0)).normalize()
    expect(pointAt(pitchArc, 0).sub(cameraPosition).normalize().dot(horizontalPitchDirection)).toBeCloseTo(1)
    expect(pointAt(pitchArc, 12).sub(cameraPosition).normalize()
        .dot(markerCenter.clone().sub(cameraPosition).normalize())).toBeCloseTo(1)
    expect(scene.getObjectByName('replay-pitch-value').position.distanceTo(pointAt(pitchArc, 6))).toBeCloseTo(0)

    const yawStart = pointAt(yawArc, 0).setY(0).normalize()
    const yawEnd = pointAt(yawArc, yawArc.geometry.attributes.position.count - 1).setY(0).normalize()
    const yawLabel = scene.getObjectByName('replay-yaw-value')
    const yawMiddle = pointAt(yawArc, Math.floor(yawArc.geometry.attributes.position.count / 2))
    expect(yawStart.dot(new Vector3(1, 0, 0))).toBeCloseTo(1)
    expect(yawEnd.dot(ground.clone().setY(0).normalize())).toBeCloseTo(1)
    expect(yawLabel.isSprite).toBe(true)
    expect(yawLabel.position.x).toBeCloseTo(yawMiddle.x)
    expect(yawLabel.position.z).toBeCloseTo(yawMiddle.z)
    expect(yawLabel.position.y - yawMiddle.y).toBeCloseTo(0.025)
    expect(yawLabel.material.isSpriteMaterial).toBe(true)
})

it('formats drone-to-target distance and hides colliding or unreadable labels', async () => {
    vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame']})
    const {canvasContext, mapElement, unitSystem} = renderCube()
    await act(async () => vi.advanceTimersByTime(100))

    const [scene, camera] = mocks.renderScene.mock.lastCall
    const labels = ['replay-height-value', 'replay-pitch-value', 'replay-yaw-value', 'replay-distance-value']
        .map(name => scene.getObjectByName(name))
    const heightLabel = scene.getObjectByName('replay-height-value')
    const distanceLabel = scene.getObjectByName('replay-distance-value')
    expect(heightLabel.userData.value).toBe('72 m')
    expect(distanceLabel.userData.value).toBe('143 m')
    expect(canvasContext.font).toBe('400 28px system-ui, sans-serif')
    expect(labels.map(label => label.visible)).toEqual([true, false, false, false])

    await act(async () => {
        unitSystem.current = 1
    })
    expect(heightLabel.userData.value).toBe('236 ft')
    expect(distanceLabel.userData.value).toBe('0.09 mi')

    fireEvent.wheel(mapElement, {clientX: 200, clientY: 250, deltaY: 1000})
    await act(async () => vi.advanceTimersByTime(1600))

    expect(camera.zoom).toBeLessThan(0.7)
    expect(labels.every(label => !label.visible)).toBe(true)
})

it('follows the departure route through a turn in the projected terrain frame', async () => {
    const journey = {
        tracks: new Map([['turn', {
            content: {geometry: {type: 'LineString', coordinates: [[2, 0, 0], [2, 0.00026, 0], [2.002, 0.00026, 0]]}},
        }]]),
    }
    const scene = {
        globe: {ellipsoid: Ellipsoid.WGS84, getHeight: vi.fn(() => 0)},
        imageryLayers: new ImageryLayerCollection(),
    }
    renderCube(0, {journey, scene})

    await waitFor(() => {
        const [diagram] = mocks.renderScene.mock.lastCall
        const route = diagram.getObjectByName('replay-route-direction-arrows')
        const trace = route.getObjectByName('replay-route-trace')
        const arrowhead = route.getObjectByName('replay-route-arrowhead')
        const positions = trace.geometry.getAttribute('position')
        const routeXs = Array.from({length: positions.count}, (_, index) => positions.getX(index))
        const routeZs = Array.from({length: positions.count}, (_, index) => positions.getZ(index))
        expect(route.visible).toBe(true)
        expect(trace.visible).toBe(true)
        expect(trace.geometry.index.count).toBeGreaterThan(0)
        expect(Math.max(...routeXs) - Math.min(...routeXs)).toBeGreaterThan(0.05)
        expect(Math.max(...routeZs) - Math.min(...routeZs)).toBeGreaterThan(0.05)
        expect(arrowhead.visible).toBe(false)
        const frame = diagram.getObjectByName('replay-map-frame')
        const relief = frame.parent.children.find(child => child.geometry?.type === 'PlaneGeometry')
        expect(frame.position.x).toBeCloseTo(relief.position.x)
        expect(frame.position.z).toBeCloseTo(relief.position.z)
    })
})

it('captures a footprint-wide overhead map from independent imagery layers', () => {
    const imageryLayers = new ImageryLayerCollection()
    const tilingScheme = new GeographicTilingScheme()
    const provider = {rectangle: tilingScheme.rectangle, tilingScheme}
    const originalLayer = new ImageryLayer(provider, {alpha: 0.65})
    imageryLayers.add(originalLayer)
    const onFrame = vi.fn()
    const onUnavailable = vi.fn()
    const preview = createCameraAdjustmentMap(document, {imageryLayers}, onFrame, onUnavailable)
    const {scene} = mocks.previewWidget
    try {
        const ground = {positions: [Cartographic.fromDegrees(2, 0)], heights: [75], ellipsoid: Ellipsoid.WGS84}
        expect(preview.update(ground, 300, 0, 7)).toBe(true)
        const cloned = scene.imageryLayers.get(0)
        expect(cloned).not.toBe(originalLayer)
        expect(cloned.imageryProvider).toBe(provider)
        expect(cloned.alpha).toBe(0.65)
        expect(scene.camera.frustum.width).toBeCloseTo(300)
        expect(mocks.previewWidget.container.style.width).toBe('512px')
        expect(scene.globe.maximumScreenSpaceError).toBe(1.5)
        expect(scene.camera.setView).toHaveBeenCalledWith(expect.objectContaining({
            orientation: {heading: -Math.PI / 2, pitch: -Math.PI / 2, roll: 0},
        }))
        scene.postRender.raiseEvent()
        expect(onFrame).not.toHaveBeenCalled()
        scene.globe.tileLoadProgressEvent.raiseEvent(2)
        scene.postRender.raiseEvent()
        expect(onFrame).not.toHaveBeenCalled()
        expect(mocks.previewWidget.useDefaultRenderLoop).toBe(true)
        scene.globe.tilesLoaded = true
        scene.globe.tileLoadProgressEvent.raiseEvent(0)
        scene.postRender.raiseEvent()
        expect(onFrame).toHaveBeenCalledExactlyOnceWith(scene, 7)
        expect(mocks.previewWidget.useDefaultRenderLoop).toBe(false)
        imageryLayers.remove(originalLayer)
        expect(onUnavailable).toHaveBeenCalledOnce()
        expect(preview.hasImagery()).toBe(false)
    }
    finally {
        preview.dispose()
        imageryLayers.destroy()
    }
    expect(document.body.contains(mocks.previewWidget.container)).toBe(false)
    expect(mocks.previewWidget.destroy).toHaveBeenCalledOnce()
})

it('keeps preview tile detail at the source thresholds as the camera zooms', async () => {
    const imageryLayers = new ImageryLayerCollection()
    const terrainProvider = {hasVertexNormals: true}
    const terrainProviderChanged = new Event()
    let metersPerPixel = 0.2
    const globe = {
        maximumScreenSpaceError: 2,
        ellipsoid: Ellipsoid.WGS84,
        terrainProvider,
        terrainProviderChanged,
        pick: vi.fn(position => new Cartesian3(position.x, position.y * metersPerPixel, 0)),
    }
    const camera = {
        changed: new Event(),
        frustum: {fov: Math.PI / 2, aspectRatio: 2},
        positionCartographic: {height: 300},
        getPickRay: vi.fn(position => position),
        pickEllipsoid: vi.fn(),
    }
    const source = {
        imageryLayers,
        globe,
        camera,
        canvas: {width: 1536, height: 768, clientWidth: 768, clientHeight: 384},
    }
    const tileset = {maximumScreenSpaceError: 32, tilesLoaded: true}
    vi.spyOn(IonLayerUtils, 'createTileset').mockResolvedValue(tileset)
    const preview = createCameraAdjustmentMap(document, source, vi.fn(), vi.fn())
    const {scene} = mocks.previewWidget

    try {
        expect(mocks.previewWidget.options.terrainProvider).toBe(terrainProvider)
        expect(scene.globe.terrainProvider).toBe(terrainProvider)
        const ground = {positions: [Cartographic.fromDegrees(2, 0)], heights: [0], ellipsoid: Ellipsoid.WGS84}
        expect(preview.update(ground, 300, 0, 7, [{id: 'base-3d'}], {maximumScreenSpaceError: 16})).toBe(true)
        await waitFor(() => expect(scene.primitives.add).toHaveBeenCalledWith(tileset))
        expect(scene.camera.frustum.width).toBeCloseTo(300)
        expect(scene.globe.maximumScreenSpaceError).toBeCloseTo(2)
        expect(tileset.maximumScreenSpaceError).toBeCloseTo(16)

        const replacementTerrainProvider = {hasVertexNormals: false}
        globe.terrainProvider = replacementTerrainProvider
        terrainProviderChanged.raiseEvent(replacementTerrainProvider)
        expect(scene.globe.terrainProvider).toBe(replacementTerrainProvider)

        metersPerPixel = 0.1
        camera.positionCartographic.height = 75
        camera.changed.raiseEvent()
        expect(scene.camera.frustum.width).toBeCloseTo(300)
        expect(scene.globe.maximumScreenSpaceError).toBeCloseTo(2)
        expect(tileset.maximumScreenSpaceError).toBeCloseTo(16)

        const cameraUpdates = scene.camera.setView.mock.calls.length
        metersPerPixel = 0.05
        camera.positionCartographic.height = 37.5
        camera.changed.raiseEvent()
        expect(scene.camera.frustum.width).toBeCloseTo(300)
        expect(scene.camera.setView).toHaveBeenCalledTimes(cameraUpdates)
        expect(scene.globe.maximumScreenSpaceError).toBeCloseTo(2)
        expect(tileset.maximumScreenSpaceError).toBeCloseTo(16)

        metersPerPixel = 0.2
        camera.frustum.aspectRatio = 0.5
        camera.positionCartographic.height = 75
        Object.assign(source.canvas, {width: 768, height: 1536, clientWidth: 384, clientHeight: 768})
        camera.changed.raiseEvent()
        expect(scene.camera.setView).toHaveBeenCalledTimes(cameraUpdates)
        expect(scene.globe.maximumScreenSpaceError).toBeCloseTo(2)
        expect(tileset.maximumScreenSpaceError).toBeCloseTo(16)
    }
    finally {
        preview.dispose()
        imageryLayers.destroy()
    }
})

it('copies imagery overlays from the active 3D tileset into its preview clone', async () => {
    const imageryLayers = new ImageryLayerCollection()
    const sourceLayers = new ImageryLayerCollection()
    const targetLayers = new ImageryLayerCollection()
    const tilingScheme = new GeographicTilingScheme()
    const firstProvider = {rectangle: tilingScheme.rectangle, tilingScheme}
    const firstLayer = new ImageryLayer(firstProvider, {alpha: 0.7})
    sourceLayers.add(firstLayer)
    const targetTileset = {
        imageryLayers: targetLayers,
        tilesLoaded: true,
        loadProgress: new Event(),
        initialTilesLoaded: new Event(),
        allTilesLoaded: new Event(),
        tileFailed: new Event(),
    }
    vi.spyOn(IonLayerUtils, 'createTileset').mockResolvedValue(targetTileset)
    const preview = createCameraAdjustmentMap(
        document,
        {imageryLayers, globe: {show: false}},
        vi.fn(),
        vi.fn(),
    )

    try {
        const ground = {positions: [Cartographic.fromDegrees(2, 0)], heights: [75], ellipsoid: Ellipsoid.WGS84}
        expect(preview.update(ground, 300, 0, 3, [{id: 'base-3d'}], {imageryLayers: sourceLayers})).toBe(true)
        await waitFor(() => expect(targetLayers.length).toBe(1))
        expect(targetLayers.get(0)).not.toBe(firstLayer)
        expect(targetLayers.get(0).imageryProvider).toBe(firstProvider)
        expect(targetLayers.get(0).alpha).toBe(0.7)

        const secondProvider = {rectangle: tilingScheme.rectangle, tilingScheme}
        sourceLayers.add(new ImageryLayer(secondProvider, {alpha: 0.4}))
        await waitFor(() => expect(targetLayers.length).toBe(2))
        expect(targetLayers.get(1).imageryProvider).toBe(secondProvider)
        expect(targetLayers.get(1).alpha).toBe(0.4)
    }
    finally {
        preview.dispose()
        imageryLayers.destroy()
        sourceLayers.destroy()
        targetLayers.destroy()
    }
})

it('resamples and projects the map after pose changes and terrain tiles finish loading', async () => {
    const tilingScheme = new GeographicTilingScheme()
    const imageryLayers = new ImageryLayerCollection()
    imageryLayers.add(new ImageryLayer({rectangle: tilingScheme.rectangle, tilingScheme}))
    const journey = {
        tracks: new Map([['northbound', {
            content: {geometry: {type: 'LineString', coordinates: [[2, 0, 100], [2, 0.02, 100]]}},
        }]]),
    }
    const weather = proxy({
        snow: {enabled: false, depthCm: 55, snowLineM: 1000, transitionHeightM: 100, maxSlopeDeg: 38},
        fog: {
            enabled: false,
            minHeight: 0,
            maxHeight: 1000,
            intensity: 0.55,
            shade: 0.5,
            continuity: 0,
            bottomFadeHeight: 30,
            topFadeHeight: 30,
        },
        cloud: {enabled: false},
    })
    const scene = {
        canvas: document.createElement('canvas'),
        camera: {
            getPickRay: vi.fn(() => null),
            pickEllipsoid: vi.fn(() => null),
            viewMatrix: Matrix4.inverse(
                Transforms.eastNorthUpToFixedFrame(
                    Cartesian3.fromDegrees(2, 0, 0, Ellipsoid.WGS84),
                    Ellipsoid.WGS84,
                ),
                new Matrix4(),
            ),
            frustum: {
                projectionMatrix: new Matrix4(
                    1 / 1000, 0, 0, 0,
                    0, 1 / 1000, 0, 0,
                    0, 0, 0, 0,
                    0, 0, 0, 1,
                ),
            },
        },
        globe: {
            ellipsoid: Ellipsoid.WGS84,
            getHeight: vi.fn(() => 100),
            pick: vi.fn(() => null),
            tileLoadProgressEvent: new Event(),
        },
        imageryLayers,
        postRender: new Event(),
    }
    const {canvasContext, updatePose} = renderCube(0, {journey, scene, weather})
    await waitFor(() => expect(scene.globe.getHeight).toHaveBeenCalled())
    const mesh = mocks.renderScene.mock.lastCall[0].children.find(child => child.isGroup)
        .children.find(child => child.geometry?.type === 'PlaneGeometry')
    const frame = mesh.parent.getObjectByName('replay-map-frame')
    const initialFrameY = frame.position.y
    const {segments} = mesh.geometry.userData.reliefGrid
    const fullGridSampleCount = (segments + 1) ** 2
    const interactiveSampleCount = scene.globe.getHeight.mock.calls.length
    expect(interactiveSampleCount).toBeGreaterThan(0)
    expect(interactiveSampleCount).toBeLessThan(fullGridSampleCount)
    const sampleCenter = scene.globe.getHeight.mock.calls[Math.floor((interactiveSampleCount - 1) / 2)][0]
    for (const [index, pose] of [
        {yawDegrees: 90},
        {yawDegrees: 90, pitchDegrees: -55},
        {yawDegrees: 90, pitchDegrees: -55, heightAboveGround: 160},
    ].entries()) {
        updatePose(pose)
        await waitFor(() => expect(scene.globe.getHeight)
            .toHaveBeenCalledTimes((index + 2) * interactiveSampleCount))
    }
    expect(scene.globe.getHeight.mock.calls[interactiveSampleCount
        + Math.floor((interactiveSampleCount - 1) / 2)][0].longitude).not.toBe(sampleCenter.longitude)
    const groundPositions = mesh.geometry.getAttribute('position')
    const initialTexture = mesh.material.map
    const disposeInitialTexture = vi.spyOn(initialTexture, 'dispose')
    expect(groundPositions.getZ(0)).toBe(0)
    const initialTextureVersion = initialTexture.version
    scene.globe.getHeight.mockImplementation(position => 100 + position.latitude * 1e6)
    act(() => {
        scene.globe.tileLoadProgressEvent.raiseEvent(0)
        scene.postRender.raiseEvent()
    })
    await waitFor(() => expect(scene.globe.getHeight)
        .toHaveBeenCalledTimes(5 * interactiveSampleCount))
    expect(groundPositions.getZ(0)).not.toBe(0)
    const verticalEdges = mesh.getObjectByName('replay-map-vertical-edges').geometry.attributes.position
    const roundedEdges = mesh.getObjectByName('replay-map-rounded-edge')
    const roundedPositions = roundedEdges.geometry.attributes.position
    const roundedRows = roundedEdges.geometry.userData.profileRows
    const baseHeight = Math.min(...mesh.geometry.userData.reliefGrid.heights)
    frame.updateWorldMatrix(true, true)
    expect(frame.position.y).not.toBe(initialFrameY)
    expect(frame.position.y).toBeLessThan(baseHeight)
    expect(frame.getObjectByName('replay-map-frame-molded-body').geometry.type).toBe('ExtrudeGeometry')
    const verticalWallBase = Math.min(...verticalEdges.array.filter((_, index) => index % 3 === 2))
    expect(verticalWallBase).toBeLessThan(baseHeight)
    expect(verticalWallBase).toBeGreaterThan(frame.position.y)
    expect(Array.from({length: roundedPositions.count / roundedRows}, (_, sample) => {
        const start = sample * roundedRows
        return roundedPositions.getZ(start + 1) < roundedPositions.getZ(start)
    }).some(Boolean)).toBe(true)
    await waitFor(() => expect(mocks.previewWidget).not.toBeNull())
    expect(mocks.weatherControllers).toHaveLength(1)
    const previewWeather = mocks.weatherControllers[0]
    expect(previewWeather.initialSettings.snow.enabled).toBe(false)
    weather.snow.enabled = true
    weather.fog.enabled = true
    weather.fog.intensity = 0.75
    await waitFor(() => expect(previewWeather.setSettings).toHaveBeenLastCalledWith(expect.objectContaining({
        snow: expect.objectContaining({enabled: true}),
        fog: expect.objectContaining({enabled: true, intensity: 0.75}),
    })))
    vi.spyOn(SceneTransforms, 'worldToDrawingBufferCoordinates')
        .mockImplementation((previewScene, _position, result) => {
            result.x = previewScene.canvas.width / 2
            result.y = previewScene.canvas.height / 2
            return result
        })
    const previewScene = mocks.previewWidget.scene
    previewScene.globe.tilesLoaded = true
    act(() => {
        previewScene.globe.tileLoadProgressEvent.raiseEvent(0)
        previewScene.postRender.raiseEvent()
    })
    await waitFor(() => expect(mesh.material.map.version).toBeGreaterThan(initialTextureVersion))
    expect(mesh.material.map).toBe(initialTexture)
    expect(disposeInitialTexture).not.toHaveBeenCalled()
    expect(canvasContext.drawImage).toHaveBeenCalledWith(
        previewScene.canvas,
        0,
        0,
        512,
        512,
        0,
        0,
        512,
        512,
    )
    const mapProjection = mesh.geometry.getAttribute('mapProjection')
    const surfaceUv = mesh.geometry.getAttribute('uv')
    expect(surfaceUv.count).toBe(mapProjection.count)
    for (let index = 0; index < mapProjection.count; index += 1) {
        expect(mapProjection.getW(index)).toBe(1)
        expect(mapProjection.getX(index) / mapProjection.getZ(index)).toBeGreaterThanOrEqual(0)
        expect(mapProjection.getX(index) / mapProjection.getZ(index)).toBeLessThanOrEqual(1)
        expect(mapProjection.getY(index) / mapProjection.getZ(index)).toBeGreaterThanOrEqual(0)
        expect(mapProjection.getY(index) / mapProjection.getZ(index)).toBeLessThanOrEqual(1)
        expect(surfaceUv.getX(index)).toBeCloseTo(mapProjection.getX(index) / mapProjection.getZ(index))
        expect(surfaceUv.getY(index)).toBeCloseTo(mapProjection.getY(index) / mapProjection.getZ(index))
    }
    const sideMesh = mesh.getObjectByName('replay-map-vertical-edges')
    expect(roundedEdges.material.map).toBe(mesh.material.map)
    const bevelProjection = roundedEdges.geometry.getAttribute('mapProjection')
    expect(bevelProjection.count).toBe(roundedPositions.count)
    for (let sample = 0; sample < bevelProjection.count / roundedRows; sample += 1) {
        const first = sample * roundedRows
        expect(bevelProjection.getW(first)).toBe(1)
        expect(bevelProjection.getW(first + 1)).toBeLessThan(bevelProjection.getW(first))
        expect(bevelProjection.getW(first + roundedRows - 1)).toBe(0)
        for (let row = 1; row < roundedRows; row += 1) {
            expect(bevelProjection.getX(first + row)).toBe(bevelProjection.getX(first))
            expect(bevelProjection.getY(first + row)).toBe(bevelProjection.getY(first))
            expect(bevelProjection.getZ(first + row)).toBe(bevelProjection.getZ(first))
        }
    }
    expect(roundedEdges.material.isMeshStandardMaterial).toBe(true)
    expect(mesh.material.map.image.width).toBe(previewScene.canvas.width)
    expect(mesh.material.isMeshStandardMaterial).toBe(true)
    expect(mesh.material.toneMapped).toBe(true)
    expect(mesh.material.map.colorSpace).toBe('srgb')
    expect(mesh.material.map.anisotropy).toBe(1)
    expect(sideMesh.material.map).toBeNull()
    const bevelShader = {
        vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
        fragmentShader: '#include <common>\nvoid main() {\n#include <map_fragment>\n}',
    }
    roundedEdges.material.onBeforeCompile(bevelShader)
    expect(bevelShader.fragmentShader).toContain('vec2 mapUv = projectedMap.xy / projectedMap.z;')

    expect(surfaceUv.count).toBe(mesh.geometry.getAttribute('position').count)

})
