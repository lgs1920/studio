/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-widget-capture.browser.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-02
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, expect, test, vi} from 'vitest'
import {createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Cartesian3, CesiumWidget, Color, EllipsoidTerrainProvider, SceneMode} from 'cesium'
import {snapdom} from '@zumer/snapdom'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {DYNAMIC_WIDGET_PART, STATIC_WIDGET_PART} from '@Core/constants'
import {Widget2Canvas} from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'
import {CanvasOverlayComposer} from '@Core/ui/screen-media-recorder/composer/CanvasOverlayComposer'
import {IsolatedReplayRenderHost} from '@Core/ui/replay/IsolatedReplayRenderHost'
import {prepareReplaySceneTilesForCapture} from '@Core/ui/replay/ReplaySceneTileReadiness'
import {ReplayDeferredExporter} from '@Core/ui/replay/ReplayDeferredExporter'
import {CompassFlat} from '@Components/MainUI/compass/CompassFlat'
import {CompassFull} from '@Components/MainUI/compass/CompassFull'
import {CompassLight} from '@Components/MainUI/compass/CompassLight'
import {CompassModern} from '@Components/MainUI/compass/CompassModern'

const resources = []
const snapdomCaptureCalls = vi.hoisted(() => ({elements: []}))

vi.mock('@zumer/snapdom', async importOriginal => {
    const original = await importOriginal()
    const trackedSnapdom = (...args) => {
        snapdomCaptureCalls.elements.push(args[0])
        return original.snapdom(...args)
    }
    Object.assign(trackedSnapdom, original.snapdom)

    return {...original, snapdom: trackedSnapdom}
})

/** Build a real DOM stats fixture with the same capture effects as a scene widget. */
const createWidgetFixture = () => {
    const element = document.createElement('div')
    element.style.cssText = 'width:240px;padding:12px;font:24px sans-serif;color:white;background:rgba(0,0,0,0.7);border:2px solid white;border-radius:12px'
    element.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-label="Distance icon"><path fill="currentColor" d="M12 2 2 22h20L12 2Zm0 5 5.6 11.2H6.4L12 7Z"/></svg><div>Distance</div><strong>120 m</strong>'
    document.body.append(element)
    resources.push(() => element.remove())
    return element
}

/** Build a stats-shaped widget whose marked children can be cached independently. */
const createMarkedStatsFixture = () => {
    const element = document.createElement('div')
    element.style.cssText = 'box-sizing:border-box;width:320px;padding:12px;display:flex;flex-direction:column;gap:8px;font:24px sans-serif;color:white;background:rgba(0,0,0,0.7);border:2px solid white;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.35);backdrop-filter:blur(2px)'

    const summary = document.createElement('div')
    summary.style.cssText = 'height:34px;display:flex;align-items:center;justify-content:space-between'
    const label = document.createElement('span')
    label.className = STATIC_WIDGET_PART
    label.style.cssText = 'font:12px sans-serif;text-transform:uppercase'
    label.textContent = 'Distance (km)'
    const value = document.createElement('strong')
    value.className = DYNAMIC_WIDGET_PART
    value.style.cssText = 'font:24px sans-serif;letter-spacing:-0.04em'
    value.textContent = '120.4'
    summary.append(label, value)

    const detail = document.createElement('div')
    detail.style.cssText = 'height:22px;display:flex;align-items:center;justify-content:space-between'
    const detailLabel = document.createElement('span')
    detailLabel.className = STATIC_WIDGET_PART
    detailLabel.style.cssText = 'font:12px sans-serif;text-transform:uppercase'
    detailLabel.textContent = 'Elevation (m)'
    const detailValue = document.createElement('span')
    detailValue.className = DYNAMIC_WIDGET_PART
    detailValue.style.cssText = 'font:16px sans-serif'
    detailValue.textContent = '835'
    detail.append(detailLabel, detailValue)

    element.append(summary, detail)
    document.body.append(element)
    resources.push(() => element.remove())
    return element
}

/** Build a canvas-backed widget whose chart bitmap updates without DOM mutations. */
const createMarkedCanvasFixture = () => {
    const element = document.createElement('div')
    element.style.cssText = 'box-sizing:border-box;width:280px;padding:12px;display:flex;flex-direction:column;gap:8px;color:white;background:rgba(0,0,0,0.7);border:2px solid white;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.35)'

    const label = document.createElement('div')
    label.className = STATIC_WIDGET_PART
    label.style.cssText = 'font:14px sans-serif'
    label.textContent = 'Elevation profile'

    const chart = document.createElement('div')
    chart.className = DYNAMIC_WIDGET_PART
    chart.style.cssText = 'width:240px;height:60px'
    const canvas = document.createElement('canvas')
    canvas.width = 240
    canvas.height = 60
    canvas.style.cssText = 'width:240px;height:60px'
    chart.append(canvas)
    element.append(label, chart)
    document.body.append(element)
    resources.push(() => element.remove())
    return {element, canvas}
}

/** Mount a production Compass SVG in a capture-sized widget host. */
const createCompassCaptureFixture = CompassComponent => {
    const element = document.createElement('div')
    element.style.cssText = 'width:180px;height:180px;overflow:visible'
    const compass = document.createElement('div')
    compass.className = `lgs-compass ${DYNAMIC_WIDGET_PART}`
    compass.style.cssText = [
        'width:180px', 'height:180px', 'overflow:visible',
        '--lgs-compass-background:#1e293b', '--lgs-compass-overBackground:#334155',
        '--lgs-compass-poles:#f8fafc', '--lgs-compass-text:#f8fafc',
        '--lgs-compass-needle-north:#ef4444', '--lgs-compass-needle-south:#f8fafc',
        '--lgs-compass-needle-center:#facc15',
    ].join(';')
    element.append(compass)
    document.body.append(element)
    const root = createRoot(compass)
    flushSync(() => root.render(createElement(CompassComponent)))
    resources.push(() => {
        root.unmount()
        element.remove()
    })
    return element
}

/** Read pixels to include completed raster work in the measured composition workload. */
const readPixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data

/** Summarize visible pixel coverage when comparing independently captured widget layers. */
const summarizePixelCoverage = (pixels, width) => {
    let visiblePixels = 0
    let left = width
    let top = pixels.length / 4 / width
    let right = -1
    let bottom = -1

    for (let index = 3; index < pixels.length; index += 4) {
        if (pixels[index] === 0) {
            continue
        }
        const pixelIndex = (index - 3) / 4
        const x = pixelIndex % width
        const y = Math.floor(pixelIndex / width)
        visiblePixels += 1
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
    }

    return {visiblePixels, left, top, right, bottom}
}

/** Compare buffers without expanding every channel into assertion diagnostics. */
const samePixels = (left, right) => left.length === right.length && left.every((channel, index) => channel === right[index])

/** Summarize raster differences without returning large canvas buffers in failures. */
const measurePixelDifferences = (left, right) => {
    let differingPixels = 0
    let maximumChannelDifference = 0
    let totalChannelDifference = 0

    for (let pixelIndex = 0; pixelIndex < Math.min(left.length, right.length); pixelIndex += 4) {
        let pixelDiffers = false
        for (let channelIndex = pixelIndex; channelIndex < pixelIndex + 4; channelIndex++) {
            const difference = Math.abs(left[channelIndex] - right[channelIndex])
            pixelDiffers ||= difference > 0
            maximumChannelDifference = Math.max(maximumChannelDifference, difference)
            totalChannelDifference += difference
        }
        differingPixels += Number(pixelDiffers)
    }

    return {
        differingPixels,
        maximumChannelDifference,
        totalChannelDifference,
        normalizedDifference: totalChannelDifference / (Math.max(left.length, right.length, 1) * 255),
    }
}

afterEach(() => {
    resources.splice(0).reverse().forEach(dispose => dispose())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

test('captures real widget changes and reuses unchanged or hidden frames', async () => {
    const element = createWidgetFixture()
    let visible = true
    const mirror = new Widget2Canvas(element, {refreshMode: 'manual', captureWholeWidget: true, scale: 1, dpr: 1, isVisible: () => visible})
    resources.push(() => mirror.destroy())
    await mirror.init()
    const draw = vi.spyOn(mirror.getContext(), 'drawImage')
    const originalPixels = readPixels(mirror.getCanvas())
    for (let frame = 0; frame < 30; frame++) {
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
    }
    expect(draw).not.toHaveBeenCalled()
    visible = false
    element.querySelector('strong').textContent = '222 m'
    expect(await mirror.flush({onlyIfDirty: true})).toBe(false)
    expect(samePixels(readPixels(mirror.getCanvas()), originalPixels)).toBe(true)
    visible = true
    expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
    expect(draw).toHaveBeenCalledOnce()
    expect(samePixels(readPixels(mirror.getCanvas()), originalPixels)).toBe(false)

    // Timing is informational: correctness never depends on a machine's speed.
    if (import.meta.env.VITE_REPLAY_CAPTURE_BENCHMARK === 'true') {
        const samples = {forced: [], reused: []}
        for (let round = 0; round < 6; round++) {
            for (const mode of round % 2 ? ['reused', 'forced'] : ['forced', 'reused']) {
                const start = performance.now()
                for (let frame = 0; frame < 30; frame++) {
                    if (mode === 'forced') {
                        const capture = await snapdom(element, {scale: 1, dpr: 1, embedFonts: true})
                        await capture.toCanvas()
                    }
                    else {
                        await mirror.flush({onlyIfDirty: true})
                    }
                }
                samples[mode].push(performance.now() - start)
            }
        }
        console.info('Replay widget benchmark (30 unchanged frames, warm SnapDOM)', JSON.stringify(samples))
    }
}, 60000)

test('matches whole-widget rendering while reusing unchanged stats parts', async () => {
    snapdomCaptureCalls.elements.length = 0
    const wholeWidget = createMarkedStatsFixture()
    const perPartWidget = wholeWidget.cloneNode(true)
    document.body.append(perPartWidget)
    resources.push(() => perPartWidget.remove())

    const wholeMirror = new Widget2Canvas(wholeWidget, {
        refreshMode: 'manual', captureMode: 'whole', scale: 1, dpr: 1,
    })
    const perPartMirror = new Widget2Canvas(perPartWidget, {
        refreshMode: 'manual', captureMode: 'parts', scale: 1, dpr: 1,
    })
    resources.push(() => wholeMirror.destroy(), () => perPartMirror.destroy())
    await wholeMirror.init()
    await perPartMirror.init()

    const initialWholePixels = readPixels(wholeMirror.getCanvas())
    const initialPerPartPixels = readPixels(perPartMirror.getCanvas())
    expect({width: perPartMirror.getCanvas().width, height: perPartMirror.getCanvas().height}).toEqual({
        width: wholeMirror.getCanvas().width,
        height: wholeMirror.getCanvas().height,
    })
    expect({width: perPartMirror.getCaptureGeometry().width, height: perPartMirror.getCaptureGeometry().height}).toEqual({
        width: wholeMirror.getCaptureGeometry().width,
        height: wholeMirror.getCaptureGeometry().height,
    })
    const initialDifference = measurePixelDifferences(initialPerPartPixels, initialWholePixels)
    // Firefox and WebKit shift text and rounded-edge antialiasing in SnapDOM's offscreen part raster.
    expect(initialDifference.normalizedDifference).toBeLessThan(0.012)

    const staticParts = Array.from(perPartWidget.querySelectorAll(`.${STATIC_WIDGET_PART}`))
    const dynamicParts = Array.from(perPartWidget.querySelectorAll(`.${DYNAMIC_WIDGET_PART}`))
    const capturedPartsBeforeUpdate = snapdomCaptureCalls.elements.length
    wholeWidget.querySelector(`.${DYNAMIC_WIDGET_PART}`).textContent = '121.0'
    perPartWidget.querySelector(`.${DYNAMIC_WIDGET_PART}`).textContent = '121.0'
    await Promise.all([
        wholeMirror.flush({onlyIfDirty: true}),
        perPartMirror.flush({onlyIfDirty: true}),
    ])

    const updatedWholePixels = readPixels(wholeMirror.getCanvas())
    const updatedPerPartPixels = readPixels(perPartMirror.getCanvas())
    const updatedDifference = measurePixelDifferences(updatedPerPartPixels, updatedWholePixels)
    expect(updatedDifference.normalizedDifference).toBeLessThan(0.012)
    expect(samePixels(updatedPerPartPixels, initialPerPartPixels)).toBe(false)
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).toContain(wholeWidget)
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).toContain(dynamicParts[0])
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).not.toContain(staticParts[0])
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).not.toContain(staticParts[1])

    if (import.meta.env.VITE_REPLAY_CAPTURE_BENCHMARK === 'true') {
        wholeMirror.setCapturePixelRatio(4)
        perPartMirror.setCapturePixelRatio(4)
        await Promise.all([wholeMirror.flush({onlyIfDirty: true}), perPartMirror.flush({onlyIfDirty: true})])

        const samples = {whole: [], parts: []}
        for (let round = 0; round < 6; round++) {
            const modes = round % 2 ? ['parts', 'whole'] : ['whole', 'parts']
            for (const mode of modes) {
                const widget = mode === 'whole' ? wholeWidget : perPartWidget
                const mirror = mode === 'whole' ? wholeMirror : perPartMirror
                const value = widget.querySelector(`.${DYNAMIC_WIDGET_PART}`)
                const startedAt = performance.now()
                for (let frame = 0; frame < 30; frame++) {
                    value.textContent = `121.${(frame + round + 1) % 10}`
                    await mirror.flush({onlyIfDirty: true})
                }
                samples[mode].push(performance.now() - startedAt)
            }
        }

        const frameTimes = Object.fromEntries(Object.entries(samples).map(([mode, durations]) => {
            const values = durations.map(duration => duration / 30).sort((left, right) => left - right)
            return [mode, {
                meanMsPerFrame: values.reduce((total, value) => total + value, 0) / values.length,
                p50MsPerFrame: (values[2] + values[3]) / 2,
                samplesMsPer30Frames: durations,
            }]
        }))
        console.info('Replay widget benchmark (dynamic text changes, 4x capture)', JSON.stringify(frameTimes))
    }
}, 60000)

test('refreshes only the canvas-backed dynamic part when its pixels change', async () => {
    snapdomCaptureCalls.elements.length = 0
    const wholeFixture = createMarkedCanvasFixture()
    const perPartFixture = createMarkedCanvasFixture()
    /** Paint a deterministic chart frame with a visible trace. */
    const paint = (canvas, color) => {
        const context = canvas.getContext('2d')
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = color
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = 'white'
        context.fillRect(12, 12, 160, 4)
    }
    paint(wholeFixture.canvas, 'royalblue')
    paint(perPartFixture.canvas, 'royalblue')

    const wholeMirror = new Widget2Canvas(wholeFixture.element, {
        refreshMode: 'manual', captureMode: 'whole', scale: 1, dpr: 1,
    })
    const perPartMirror = new Widget2Canvas(perPartFixture.element, {
        refreshMode: 'manual', captureMode: 'parts', scale: 1, dpr: 1,
    })
    resources.push(() => wholeMirror.destroy(), () => perPartMirror.destroy())
    await wholeMirror.init()
    await perPartMirror.init()

    const initialPixels = readPixels(perPartMirror.getCanvas())
    const wholePixels = readPixels(wholeMirror.getCanvas())
    expect(measurePixelDifferences(initialPixels, wholePixels).normalizedDifference).toBeLessThan(0.005)

    const staticPart = perPartFixture.element.querySelector(`.${STATIC_WIDGET_PART}`)
    const dynamicPart = perPartFixture.element.querySelector(`.${DYNAMIC_WIDGET_PART}`)
    const capturedPartsBeforeUpdate = snapdomCaptureCalls.elements.length
    paint(wholeFixture.canvas, 'tomato')
    paint(perPartFixture.canvas, 'tomato')
    await Promise.all([
        wholeMirror.flush({onlyIfDirty: true}),
        perPartMirror.flush({onlyIfDirty: true}),
    ])

    const updatedPixels = readPixels(perPartMirror.getCanvas())
    const updatedWholePixels = readPixels(wholeMirror.getCanvas())
    expect(measurePixelDifferences(updatedPixels, updatedWholePixels).normalizedDifference).toBeLessThan(0.005)
    expect(samePixels(updatedPixels, initialPixels)).toBe(false)
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).toContain(wholeFixture.element)
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).toContain(dynamicPart)
    expect(snapdomCaptureCalls.elements.slice(capturedPartsBeforeUpdate)).not.toContain(staticPart)

    if (import.meta.env.VITE_REPLAY_CAPTURE_BENCHMARK === 'true') {
        wholeMirror.setCapturePixelRatio(4)
        perPartMirror.setCapturePixelRatio(4)
        await Promise.all([wholeMirror.flush({onlyIfDirty: true}), perPartMirror.flush({onlyIfDirty: true})])

        const samples = {whole: [], parts: []}
        for (let round = 0; round < 6; round++) {
            const modes = round % 2 ? ['parts', 'whole'] : ['whole', 'parts']
            for (const mode of modes) {
                const fixture = mode === 'whole' ? wholeFixture : perPartFixture
                const mirror = mode === 'whole' ? wholeMirror : perPartMirror
                const startedAt = performance.now()
                for (let frame = 0; frame < 30; frame++) {
                    paint(fixture.canvas, frame % 2 ? 'tomato' : 'royalblue')
                    await mirror.flush({onlyIfDirty: true})
                }
                samples[mode].push(performance.now() - startedAt)
            }
        }

        const frameTimes = Object.fromEntries(Object.entries(samples).map(([mode, durations]) => {
            const values = durations.map(duration => duration / 30).sort((left, right) => left - right)
            return [mode, {
                meanMsPerFrame: values.reduce((total, value) => total + value, 0) / values.length,
                p50MsPerFrame: (values[2] + values[3]) / 2,
                samplesMsPer30Frames: durations,
            }]
        }))
        console.info('Replay widget canvas benchmark (canvas pixels change, 4x capture)', JSON.stringify(frameTimes))
    }
}, 60000)

test('preserves production Compass SVG rendering with part capture enabled', async () => {
    for (const CompassComponent of [CompassFull, CompassLight, CompassModern, CompassFlat]) {
        const wholeWidget = createCompassCaptureFixture(CompassComponent)
        const perPartWidget = createCompassCaptureFixture(CompassComponent)
        const wholeMirror = new Widget2Canvas(wholeWidget, {
            refreshMode: 'manual', captureMode: 'whole', type: 'svg', scale: 1, dpr: 1,
        })
        const perPartMirror = new Widget2Canvas(perPartWidget, {
            refreshMode: 'manual', captureMode: 'parts', type: 'svg', scale: 1, dpr: 1,
        })
        resources.push(() => wholeMirror.destroy(), () => perPartMirror.destroy())
        await wholeMirror.init()
        await perPartMirror.init()

        const perPartPixels = readPixels(perPartMirror.getCanvas())
        const wholePixels = readPixels(wholeMirror.getCanvas())
        const difference = measurePixelDifferences(perPartPixels, wholePixels)
        const details = JSON.stringify({
            difference,
            perPart: summarizePixelCoverage(perPartPixels, perPartMirror.getCanvas().width),
            whole: summarizePixelCoverage(wholePixels, wholeMirror.getCanvas().width),
            perPartSize: [perPartMirror.getCanvas().width, perPartMirror.getCanvas().height],
            wholeSize: [wholeMirror.getCanvas().width, wholeMirror.getCanvas().height],
        })
        expect(difference.normalizedDifference, `${CompassComponent.name} ${details}`).toBeLessThan(0.005)

        const rotatingPart = perPartWidget.querySelector('[data-replay-capture-transform="true"]')
        rotatingPart.dataset.replayCaptureRotation = '45'
        expect(perPartMirror.getReplayFrameRotationDelta()).toBe(45)
    }
}, 60000)

test('captures vector and text at the requested recording density and restores the base bitmap', async () => {
    const element = createWidgetFixture()
    const mirror = new Widget2Canvas(element, {
        refreshMode: 'manual',
        captureMode: 'whole',
        scale: 1,
        dpr: 1,
        embedFonts: true,
    })
    resources.push(() => mirror.destroy())
    await mirror.init()
    const baseDimensions = {width: mirror.getCanvas().width, height: mirror.getCanvas().height}
    const logicalDimensions = mirror.getCaptureGeometry()

    mirror.setFrameDriven(true)
    expect(mirror.setCapturePixelRatio(2)).toBe(true)
    expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
    const recordingCanvas = mirror.getCanvas()
    expect(recordingCanvas.width).toBe(Math.ceil(logicalDimensions.width * 2))
    expect(recordingCanvas.height).toBe(Math.ceil(logicalDimensions.height * 2))
    expect(readPixels(recordingCanvas).some((channel, index) => index % 4 === 3 && channel > 0)).toBe(true)

    mirror.setFrameDriven(false)
    expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
    expect(mirror.getCanvas()).toMatchObject(baseDimensions)
}, 60000)

test('preserves Cesium crop pixels with direct composition', async ({skip}) => {
    vi.stubGlobal('CESIUM_BASE_URL', new URL('/node_modules/cesium/Build/Cesium/', location.href).href)
    const host = document.createElement('div')
    host.style.cssText = 'width:640px;height:360px'
    document.body.append(host)
    resources.push(() => host.remove())
    let viewer
    try {
        viewer = new CesiumWidget(host, {
            baseLayer: false, terrainProvider: new EllipsoidTerrainProvider(),
            useDefaultRenderLoop: false, skyBox: false, skyAtmosphere: false,
            contextOptions: {webgl: {preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false}},
        })
    }
    catch (error) {
        skip(`WebGL context is unavailable: ${error.message}`)
    }
    resources.push(() => viewer.destroy())
    viewer.scene.globe.baseColor = Color.ROYALBLUE
    viewer.camera.setView({destination: Cartesian3.fromDegrees(2, 46, 9000000)})
    await prepareReplaySceneTilesForCapture({scene: viewer.scene, maxMillis: 5000})
    const widget = createWidgetFixture()
    const mirror = new Widget2Canvas(widget, {refreshMode: 'manual', captureMode: 'whole', scale: 1, dpr: 1})
    resources.push(() => mirror.destroy())
    await mirror.init()
    const options = {
        clip: {x: 80, y: 40, width: 480, height: 280}, width: 320, height: 180, outputDpr: 1,
        continuousRendering: false, flushWebGLBuffer: () => viewer.render(),
    }
    const reference = new CanvasOverlayComposer(viewer.canvas, options)
    resources.push(() => reference.dispose())
    reference.beginUpdate()
    reference.addOverlay(mirror.getCanvas(), {x: 8, y: 8, w: 120, h: 50})
    await reference.renderFrame()
    const referencePixels = readPixels(reference.getCanvas())
    expect(referencePixels.some((channel, index) => index % 4 === 2 && channel > 100)).toBe(true)
    const outputCanvas = document.createElement('canvas')
    document.body.append(outputCanvas)
    resources.push(() => outputCanvas.remove())
    const direct = new CanvasOverlayComposer(viewer.canvas, {...options, outputCanvas})
    resources.push(() => direct.dispose())
    direct.beginUpdate()
    direct.addOverlay(mirror.getCanvas(), {x: 8, y: 8, w: 120, h: 50})
    expect(await direct.renderFrame()).toBe(outputCanvas)
    expect(samePixels(readPixels(outputCanvas), referencePixels)).toBe(true)
}, 60000)

test('composes a high-density widget over the isolated Native HQ Cesium buffer', async () => {
    vi.stubGlobal('CESIUM_BASE_URL', new URL('/node_modules/cesium/Build/Cesium/', location.href).href)
    const host = new IsolatedReplayRenderHost({
        dimensions: {width: 320, height: 180},
        viewportDimensions: {width: 160, height: 90},
        descriptor: {
            sceneMode: SceneMode.SCENE3D,
            mapProjection: null,
            terrainProvider: new EllipsoidTerrainProvider(),
            imageryLayers: [],
            base3dDefinition: null,
            compatibilityLimitations: [],
            environment: {
                shadows: false,
                backgroundColor: Color.BLACK,
                globe: {show: true, baseColor: Color.ROYALBLUE},
                fog: {enabled: false},
                skyAtmosphere: {show: false},
            },
        },
        readiness: {enabled: false, policy: 'adaptive'},
        createReadinessCoordinator: () => ({
            prepareForCapture: async () => true,
            dispose: () => {},
            getMetrics: () => ({}),
        }),
    })
    resources.push(() => host.destroy())
    await host.initialize()

    const nativeCanvas = host.canvas()
    const nativeViewer = host.viewer()
    expect(nativeCanvas).toMatchObject({width: 320, height: 180})
    nativeViewer.scene.globe.baseColor = Color.ROYALBLUE
    nativeViewer.camera.setView({destination: Cartesian3.fromDegrees(2, 46, 9000000)})
    expect(await host.prepareForCapture({maxMillis: 1000})).toBe(true)

    const sourceSnapshot = document.createElement('canvas')
    sourceSnapshot.width = 320
    sourceSnapshot.height = 180
    sourceSnapshot.getContext('2d').drawImage(nativeCanvas, 0, 0)
    const widget = createWidgetFixture()
    widget.style.backgroundColor = 'rgb(255, 0, 0)'
    const mirror = new Widget2Canvas(widget, {
        refreshMode: 'manual',
        captureMode: 'whole',
        scale: 1,
        dpr: 1,
        embedFonts: true,
    })
    resources.push(() => mirror.destroy())
    await mirror.init()
    const logicalWidgetSize = mirror.getCaptureGeometry()
    mirror.setFrameDriven(true)
    expect(mirror.setCapturePixelRatio(2)).toBe(true)
    expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
    expect(mirror.getCanvas().width).toBe(Math.ceil(logicalWidgetSize.width * 2))

    const outputCanvas = document.createElement('canvas')
    document.body.append(outputCanvas)
    resources.push(() => outputCanvas.remove())
    const composer = new CanvasOverlayComposer(nativeCanvas, {
        clip: {x: 0, y: 0, width: 160, height: 90},
        width: 160,
        height: 90,
        outputDpr: 2,
        continuousRendering: false,
        outputCanvas,
    })
    resources.push(() => composer.dispose())
    composer.beginUpdate()
    composer.addOverlay(mirror.getCanvas(), {
        x: 8,
        y: 8,
        w: 120,
        h: 50,
        blur: 2,
        radius: 8,
        border: 1,
        shadowMargins: {top: 4, right: 4, bottom: 4, left: 4},
    })
    expect(await composer.renderFrame()).toBe(outputCanvas)

    const nativePixels = readPixels(sourceSnapshot)
    const composedPixels = readPixels(outputCanvas)
    const pixelAt = (pixels, x, y, width) => pixels.slice(((y * width) + x) * 4, ((y * width) + x + 1) * 4)
    expect(outputCanvas).toMatchObject({width: 320, height: 180})
    expect(Array.from(pixelAt(composedPixels, 30, 30, 320))).not.toEqual(Array.from(pixelAt(nativePixels, 30, 30, 320)))
    expect(Array.from(pixelAt(composedPixels, 310, 170, 320))).toEqual(Array.from(pixelAt(nativePixels, 310, 170, 320)))

    mirror.setFrameDriven(false)
    expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
}, 60000)

test('encodes dynamic widget updates and disappearance into a real MP4', async ({skip}) => {
    if (typeof VideoEncoder === 'undefined') {
        skip('This browser has no WebCodecs video encoder')
    }
    const widget = createWidgetFixture()
    const mirror = new Widget2Canvas(widget, {refreshMode: 'manual', captureMode: 'whole', scale: 1, dpr: 1})
    resources.push(() => mirror.destroy())
    await mirror.init()
    const sourceCanvas = document.createElement('canvas')
    sourceCanvas.width = 320
    sourceCanvas.height = 180
    const sourceContext = sourceCanvas.getContext('2d')
    sourceContext.fillStyle = 'royalblue'
    sourceContext.fillRect(0, 0, sourceCanvas.width, sourceCanvas.height)
    const direct = new CanvasOverlayComposer(sourceCanvas, {width: 320, height: 180, outputDpr: 1, continuousRendering: false})
    resources.push(() => direct.dispose())
    const outputCanvas = direct.getCanvas()
    const exporter = new ReplayDeferredExporter({
        timeline: {durationMillis: 500, fps: 10},
        controller: {sampler: {atProgress: progress => ({progress})}, currentSample: () => null},
    })
    const framePixels = []
    const result = await exporter.exportMp4({
        dimensions: {width: 320, height: 180}, buildCanvas: () => outputCanvas,
        renderFrame: async ({frame}) => {
            widget.querySelector('strong').textContent = `${120 + frame.index} m`
            await mirror.flush({onlyIfDirty: true})
            direct.beginUpdate()
            if (frame.index < 3) {
                direct.addOverlay(mirror.getCanvas(), {x: 8, y: 8, w: 120, h: 50})
            }
            await direct.renderFrame()
            framePixels.push(readPixels(outputCanvas))
        },
    })
    expect(result.blob.size).toBeGreaterThan(0)
    expect(result.mimeType).toBe('video/mp4')
    expect(framePixels).toHaveLength(6)
    expect(samePixels(framePixels[0], framePixels[1])).toBe(false)
    expect(samePixels(framePixels[2], framePixels[3])).toBe(false)
    expect(samePixels(framePixels[3], framePixels[4])).toBe(true)
}, 60000)
