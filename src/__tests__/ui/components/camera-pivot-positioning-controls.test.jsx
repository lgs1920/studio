/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-pivot-positioning-controls.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, waitFor} from '@testing-library/react'
import {CameraPivotPositioningControls} from '@Components/MainUI/CameraPivotPositioningControls'
import {CameraPositioningSettings} from '@Components/Settings/application/style/CameraPositioningSettings'
import {cameraPivotMovementStep} from '@Core/ui/CameraPivotMovementStep'
import {
    clearMainSceneCameraPivot,
    getMainSceneCameraPivot,
    getMainSceneCameraPivotScreenPosition,
    setMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'
import {Camera, Cartesian2, Cartesian3, Ellipsoid, GeographicProjection, HeadingPitchRange, Matrix4, SceneMode} from 'cesium'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

vi.mock('@Components/JourneyReplay/ReplayCameraCamBall', () => ({
    getReplayCameraViewerBounds: () => ({left: 0, top: 0, right: 800, bottom: 600}),
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({
        children,
        className,
        disabled,
        onClick,
        onPointerDown,
        onPointerUp,
        onPointerCancel,
        onLostPointerCapture,
        'aria-label': ariaLabel,
    }) => (
        <button
            className={className}
            disabled={disabled}
            aria-label={ariaLabel}
            onClick={onClick}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onLostPointerCapture={onLostPointerCapture}
        >
            {children}
        </button>
    ),
    WaDivider: () => <hr/>,
    WaIcon: ({name}) => <span data-icon={name}/>,
    WaSwitch: ({children, checked, onChange}) => (
        <label><input type="checkbox" checked={checked} onChange={onChange}/>{children}</label>
    ),
}))

const initialLgs = globalThis.lgs
const initialCodex = globalThis.__

/** Install a real Cesium camera and the normal or Replay persistence boundary. */
const installCameraContext = ({editing = false, journey = false, replaySettings = {}, visible = true} = {}) => {
    const canvas = {
        clientWidth: 800,
        clientHeight: 600,
        getBoundingClientRect: () => ({left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600}),
    }
    const scene = {
        canvas,
        drawingBufferHeight: 600,
        drawingBufferWidth: 800,
        ellipsoid: Ellipsoid.WGS84,
        frameState: {mode: SceneMode.SCENE3D},
        mapProjection: new GeographicProjection(),
        mode: SceneMode.SCENE3D,
        pixelRatio: 1,
        pickPositionSupported: false,
        requestRender: vi.fn(),
        cartesianToCanvasCoordinates: vi.fn(() => new Cartesian2(400, 300)),
    }
    const camera = new Camera(scene)
    scene.camera = camera
    camera.update(SceneMode.SCENE3D)
    camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
    camera.lookAtTransform(Matrix4.IDENTITY)
    const pivot = Cartesian3.fromDegrees(7.3, 46.75, 500)
    setMainSceneCameraPivot(scene, camera, pivot)

    const persistMainSceneCameraPivot = vi.fn()
    const syncPreparationCameraComposition = vi.fn()
    const theJourney = journey ? {slug: 'journey-a'} : null
    globalThis.lgs = {
        canvas,
        camera,
        scene,
        settings: {
            ui: proxy({
                cameraPositioning: {visible},
                replay: proxy(replaySettings),
            }),
        },
        stores: {
            main: proxy({theJourney}),
            replay: proxy({}),
            ui: {video: proxy({editing})},
        },
        viewer: {camera, scene},
    }
    globalThis.__ = {
        ui: {
            cameraManager: {persistMainSceneCameraPivot},
            replay: {syncPreparationCameraComposition},
        },
    }
    return {scene, camera, pivot, persistMainSceneCameraPivot, syncPreparationCameraComposition}
}

afterEach(() => {
    cleanup()
    globalThis.lgs = initialLgs
    globalThis.__ = initialCodex
    vi.restoreAllMocks()
})

describe('camera pivot positioning controls', () => {
    it('uses the default, Shift, and Ctrl pixel steps with Ctrl taking precedence', () => {
        expect(cameraPivotMovementStep()).toBe(10)
        expect(cameraPivotMovementStep({shiftKey: true})).toBe(50)
        expect(cameraPivotMovementStep({ctrlKey: true})).toBe(1)
        expect(cameraPivotMovementStep({ctrlKey: true, shiftKey: true})).toBe(1)
    })

    it('shows on the normal map and persists a Shift-sized pivot move through CameraManager', async () => {
        const {scene, camera, pivot, persistMainSceneCameraPivot, syncPreparationCameraComposition} =
            installCameraContext()
        const view = render(<CameraPivotPositioningControls/>)
        const upButton = view.getByRole('button', {name: 'Move map pivot up'})

        await act(async () => fireEvent.click(upButton, {shiftKey: true}))

        expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(400, 250))
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), pivot)).toBe(true)
        expect(persistMainSceneCameraPivot).toHaveBeenCalledOnce()
        expect(syncPreparationCameraComposition).not.toHaveBeenCalled()
    })

    it.each([
        ['Move map pivot up', new Cartesian2(400, 290)],
        ['Move map pivot down', new Cartesian2(400, 310)],
        ['Move map pivot left', new Cartesian2(390, 300)],
        ['Move map pivot right', new Cartesian2(410, 300)],
    ])('moves the pivot in the requested screen direction: %s', async (label, expectedPosition) => {
        const {scene, camera} = installCameraContext()
        const view = render(<CameraPivotPositioningControls/>)

        await act(async () => fireEvent.click(view.getByRole('button', {name: label})))

        expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(expectedPosition)
    })

    it('drags from an empty grid cell and clamps the pad to the viewer', () => {
        installCameraContext()
        const view = render(<CameraPivotPositioningControls/>)
        const pad = view.getByRole('group', {name: 'Pivot positioning'})
        const layer = pad.parentElement
        pad.setPointerCapture = vi.fn()
        pad.hasPointerCapture = vi.fn(() => false)

        fireEvent.pointerDown(pad.querySelector('span'), {pointerId: 1, button: 0, clientX: 20, clientY: 280})
        fireEvent.pointerMove(document.body, {pointerId: 1, clientX: 120, clientY: 380})
        expect(layer.style.left).toBe('112px')
        expect(layer.style.top).toBe('374px')

        fireEvent.pointerMove(document.body, {pointerId: 1, clientX: 2000, clientY: 2000})
        expect(layer.style.left).toBe('676px')
        expect(layer.style.top).toBe('476px')
        fireEvent.pointerUp(document.body, {pointerId: 1})
        fireEvent.pointerMove(document.body, {pointerId: 1, clientX: 80, clientY: 340})
        expect(layer.style.left).toBe('676px')
        expect(layer.style.top).toBe('476px')
    })

    it('does not drag when pointer input begins on an arrow button', () => {
        installCameraContext()
        const view = render(<CameraPivotPositioningControls/>)
        const pad = view.getByRole('group', {name: 'Pivot positioning'})
        const button = view.getByRole('button', {name: 'Move map pivot up'})
        const layer = pad.parentElement
        const originalPosition = {left: layer.style.left, top: layer.style.top}

        fireEvent.pointerDown(button, {pointerId: 1, button: 0, clientX: 20, clientY: 280})
        fireEvent.pointerMove(document.body, {pointerId: 1, clientX: 120, clientY: 380})

        expect({left: layer.style.left, top: layer.style.top}).toEqual(originalPosition)
        fireEvent.pointerUp(document.body, {pointerId: 1})
    })

    it('repeats arrow movement while its pointer remains pressed and stops on release', async () => {
        const repeatDelay = 350
        const repeatInterval = 90
        vi.useFakeTimers()
        try {
            const {scene, camera} = installCameraContext()
            scene.cartesianToCanvasCoordinates = () =>
                getMainSceneCameraPivotScreenPosition(scene, camera) ?? new Cartesian2(400, 300)
            const view = render(<CameraPivotPositioningControls/>)
            const rightButton = view.getByRole('button', {name: 'Move map pivot right'})
            rightButton.setPointerCapture = vi.fn()
            rightButton.hasPointerCapture = vi.fn(() => false)

            fireEvent.pointerDown(rightButton, {
                pointerId: 2,
                button: 0,
                ctrlKey: true,
                clientX: 24,
                clientY: 24,
            })
            expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(401, 300))

            await act(async () => vi.advanceTimersByTimeAsync(repeatDelay))
            await act(async () => vi.advanceTimersByTimeAsync(repeatInterval * 2))
            expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(403, 300))

            fireEvent.pointerUp(rightButton, {pointerId: 2})
            fireEvent.click(rightButton, {detail: 1})
            await act(async () => vi.advanceTimersByTimeAsync(repeatInterval * 3))
            expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(403, 300))
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('creates and saves a missing normal-map pivot when Focus is activated', async () => {
        const {scene, camera, persistMainSceneCameraPivot} = installCameraContext()
        clearMainSceneCameraPivot(scene, camera)
        const view = render(<CameraPivotPositioningControls/>)

        await act(async () => fireEvent.click(view.getByRole('button', {name: 'Focus'})))

        expect(getMainSceneCameraPivot(scene, camera)).not.toBeNull()
        expect(persistMainSceneCameraPivot).toHaveBeenCalledOnce()
    })

    it('shows during Replay preparation and saves pivot moves through the Replay composition boundary', async () => {
        const {scene, camera, syncPreparationCameraComposition, persistMainSceneCameraPivot} = installCameraContext({
            editing: true,
            journey: true,
            replaySettings: {userMode: 'basic', cameraPositioningVisibility: {basic: true}},
        })
        const view = render(<CameraPivotPositioningControls mainScene={false}/>)
        const rightButton = view.getByRole('button', {name: 'Move map pivot right'})

        await act(async () => fireEvent.click(rightButton))

        expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(410, 300))
        expect(syncPreparationCameraComposition).toHaveBeenCalledOnce()
        expect(persistMainSceneCameraPivot).not.toHaveBeenCalled()
    })

    it('keeps global and Replay visibility preferences independent', () => {
        installCameraContext({visible: false})
        expect(render(<CameraPivotPositioningControls/>).container.firstChild).toBeNull()
        cleanup()

        installCameraContext({
            editing: true,
            journey: true,
            replaySettings: {userMode: 'basic', cameraPositioningVisibility: {basic: false, expert: true}},
        })
        expect(render(<CameraPivotPositioningControls mainScene={false}/>).container.firstChild).toBeNull()
    })

    it('hides during capture and disables camera moves outside 3D mode', async () => {
        installCameraContext()
        lgs.stores.ui.video.exporting = true
        expect(render(<CameraPivotPositioningControls/>).container.firstChild).toBeNull()
        cleanup()

        const context = installCameraContext()
        context.scene.mode = SceneMode.SCENE2D
        const view = render(<CameraPivotPositioningControls/>)
        await waitFor(() => expect(view.getByRole('button', {name: 'Move map pivot up'}).disabled).toBe(true))
    })

    it('persists global visibility through Style settings', async () => {
        installCameraContext()
        const view = render(<CameraPositioningSettings/>)
        const toggle = view.getByRole('checkbox', {name: 'Show camera positioning controls'})

        expect(toggle.checked).toBe(true)
        await act(async () => fireEvent.click(toggle))
        expect(lgs.settings.ui.cameraPositioning.visible).toBe(false)
    })
})
