/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-editor-mockup.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-29
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertEditorMockup} from '@Components/JourneyReplay/ReplayExpertEditorMockup'
import {CesiumInputGate} from '@Core/events/CesiumInputGate'
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
import {Camera, Cartesian2, Cartesian3, ControllerHost, Ellipsoid, GeographicProjection, Matrix4, SceneMode} from 'cesium'
import {proxy} from 'valtio'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/MainUI/widgets/list/ReplayTimelineContent', () => ({
    ReplayTimelineContent: () => null,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, onClick, disabled}) => <button disabled={disabled} onClick={onClick}>{children}</button>,
    WaIcon: () => null,
    WaOption: ({children, value}) => <option value={value}>{children}</option>,
    WaSelect: ({children, value, onChange, label}) => <select aria-label={label} value={value} onChange={onChange}>{children}</select>,
    WaSplitPanel: ({children}) => <div>{children}</div>,
}))

describe('Replay Expert editor preview', () => {
    let root
    let container
    let observerCallbacks
    let gate
    let camera
    let viewer
    let bounds
    let cropMask

    beforeEach(() => {
        root = document.createElement('div')
        root.id = 'lgs1920-container'
        container = document.createElement('div')
        container.id = 'cesium-viewer'
        const canvas = document.createElement('canvas')
        container.append(canvas)
        document.body.append(container, root)
        Object.defineProperties(canvas, {
            clientWidth: {value: 1280},
            clientHeight: {value: 720},
        })

        const scene = {
            canvas,
            controllerHost: new ControllerHost(),
            drawingBufferWidth: 1280,
            drawingBufferHeight: 720,
            ellipsoid: Ellipsoid.WGS84,
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            requestRender: vi.fn(),
            screenSpaceCameraController: {
                enableInputs: true,
                enableLook: true,
                enableRotate: true,
                enableTilt: true,
                enableTranslate: true,
                enableZoom: true,
            },
        }
        camera = new Camera(scene)
        camera.setView({
            destination: Cartesian3.fromDegrees(5.8, 45.8, 2662),
            orientation: {heading: 0.7, pitch: -0.8, roll: 0.2},
        })
        scene.camera = camera
        viewer = {camera, container, scene, forceResize: vi.fn()}

        cropMask = vi.fn(() => 'inset(0)')
        vi.stubGlobal('lgs', {
            viewer,
            configuration: {
                videoFormats: [
                    {label: 'Free', value: '0x0', locked: false},
                    {label: 'Story', value: '9x16', aspectRatio: 9 / 16, locked: true},
                ],
            },
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({}),
                ui: {
                    mainUI: {cameraFlight: proxy({running: false})},
                    video: proxy({ratio: '0x0', replayExpertMockupActive: false}),
                },
            },
        })
        vi.stubGlobal('__', {
            ui: {
                cameraManager: {stopRotate: vi.fn(async () => undefined)},
                widgetManager: {openWindowInOverlay: cropMask},
            },
        })
        gate = new CesiumInputGate(viewer)

        bounds = new DOMRect(220, 60, 720, 480)
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => bounds)
        observerCallbacks = new Set()
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) {
                this.callback = callback
            }

            /** Register one callback for the lifetime of this preview node. */
            observe = () => observerCallbacks.add(this.callback)

            /** Release the callback when the panel or mockup unmounts. */
            disconnect = () => observerCallbacks.delete(this.callback)
        })
    })

    afterEach(() => {
        cleanup()
        gate?.destroy()
        root?.remove()
        container?.remove()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    /** Map the displayed crop corners back to the actual Cesium camera rays. */
    const readCrop = () => {
        const [crop] = cropMask.mock.lastCall
        const transform = container.style.getPropertyValue('--replay-expert-preview-surface-transform')
        const [, left, top, zoom] = transform.match(/^translate\((.+)px, (.+)px\) scale\((.+)\)$/)
        const scale = Number(zoom)
        const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => camera.pickEllipsoid(new Cartesian2(
            (bounds.left + crop.left + crop.width * x - Number(left)) / scale,
            (bounds.top + crop.top + crop.height * y - Number(top)) / scale,
        ), Ellipsoid.WGS84))
        expect(corners.every(Boolean)).toBe(true)
        return {corners, scale}
    }

    /** Resize the monitor through the same observer used by the split panels. */
    const resize = nextBounds => {
        bounds = nextBounds
        act(() => observerCallbacks.forEach(callback => callback()))
    }

    it.each([
        ['Free', '0x0', new DOMRect(220, 60, 720, 245), new DOMRect(420, 60, 370, 480)],
        ['Story', '9x16', new DOMRect(220, 60, 720, 245), new DOMRect(450, 60, 210, 480)],
    ])('preserves all four ground points as the %s preview shrinks and expands', (_format, ratio, shorter, narrower) => {
        lgs.stores.ui.video.ratio = ratio
        render(<ReplayExpertEditorMockup/>, {container: root})
        const original = readCrop()
        const pose = Matrix4.clone(camera.viewMatrix)
        const projection = Matrix4.clone(camera.frustum.projectionMatrix)

        for (const nextBounds of [shorter, narrower]) {
            resize(nextBounds)
            const resized = readCrop()
            expect(resized.scale).toBeLessThan(original.scale)
            resized.corners.forEach((corner, index) => {
                expect(Cartesian3.distance(corner, original.corners[index])).toBeLessThan(1e-7)
            })
        }

        bounds = new DOMRect(0, 60, 1280, 660)
        fireEvent.click(screen.getByRole('button', {name: 'Expand'}))
        const expanded = readCrop()
        expect(expanded.scale).toBeGreaterThan(original.scale)
        expanded.corners.forEach((corner, index) => {
            expect(Cartesian3.distance(corner, original.corners[index])).toBeLessThan(1e-7)
        })
        expect(Matrix4.equals(camera.viewMatrix, pose)).toBe(true)
        expect(Matrix4.equals(camera.frustum.projectionMatrix, projection)).toBe(true)
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-width')).toBe('1280px')
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-height')).toBe('720px')
        expect(viewer.forceResize).not.toHaveBeenCalled()
    })

    it('uses the existing journey focus when the startup flight has finished', async () => {
        const focus = vi.fn(async () => undefined)
        lgs.stores.main.theJourney = {slug: 'journey-a', tracksLoaded: true, focus}
        const $flight = lgs.stores.ui.mainUI.cameraFlight
        $flight.running = true
        const {unmount} = render(<ReplayExpertEditorMockup/>, {container: root})
        expect(focus).not.toHaveBeenCalled()

        await act(async () => {
            $flight.running = false
        })
        expect(focus).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({rotate: false, flyingTime: 0}))
        const {shouldApply} = focus.mock.lastCall[0]
        expect(shouldApply()).toBe(true)

        resize(new DOMRect(220, 60, 720, 245))
        expect(focus).toHaveBeenCalledOnce()
        unmount()
        expect(shouldApply()).toBe(false)
    })

    it('translates the preview camera when dragging while keeping its orientation', () => {
        const {unmount} = render(<ReplayExpertEditorMockup/>, {container: root})
        const {scene} = viewer
        const preview = screen.getByRole('main', {name: 'Video preview'})
        preview.setPointerCapture = vi.fn()
        vi.spyOn(scene.canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(220, 97.5, 720, 405))
        scene.controllerHost.update(scene)
        const position = Cartesian3.clone(camera.positionWC)
        const direction = Cartesian3.clone(camera.directionWC)
        const up = Cartesian3.clone(camera.upWC)

        const pointer = {pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1}
        fireEvent.pointerDown(preview, {...pointer, clientX: 530, clientY: 290})
        fireEvent.pointerMove(preview, {...pointer, clientX: 590, clientY: 290})
        scene.controllerHost.update(scene)
        fireEvent.pointerUp(preview, {...pointer, clientX: 590, clientY: 290, buttons: 0})

        expect(Cartesian3.distance(camera.positionWC, position)).toBeGreaterThan(1)
        expect(Cartesian3.equalsEpsilon(camera.directionWC, direction, 1e-10)).toBe(true)
        expect(Cartesian3.equalsEpsilon(camera.upWC, up, 1e-10)).toBe(true)
        unmount()
        expect(scene.controllerHost.controllerCount).toBe(0)
    })

    it('stops the map orbit and restores input and layout on exit', () => {
        const {unmount} = render(<ReplayExpertEditorMockup/>, {container: root})
        const controller = viewer.scene.screenSpaceCameraController
        expect(__.ui.cameraManager.stopRotate).toHaveBeenCalledOnce()
        expect(controller.enableRotate).toBe(false)
        expect(controller.enableTilt).toBe(false)
        expect(controller.enableLook).toBe(false)
        expect(controller.enableInputs).toBe(false)

        unmount()

        expect(controller.enableInputs).toBe(true)
        expect(controller.enableRotate).toBe(true)
        expect(container.classList.contains('replay-expert-editor-preview-surface')).toBe(false)
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-transform')).toBe('')
        expect(observerCallbacks.size).toBe(0)
        expect(viewer.forceResize).toHaveBeenCalledOnce()
    })
})
