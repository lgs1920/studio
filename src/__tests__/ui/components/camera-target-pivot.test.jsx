/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-target-pivot.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render} from '@testing-library/react'
import {
    Camera,
    Cartesian2,
    Cartesian3,
    Cartographic,
    Ellipsoid,
    GeographicProjection,
    HeadingPitchRange,
    Matrix4,
    SceneMode,
} from 'cesium'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {CURRENT_MAP_POINT, CURRENT_POI} from '@Core/constants'
import {proxy} from 'valtio'
import {CameraTarget} from '@Components/MainUI/CameraTarget'
import {
    clearMainSceneCameraPivot,
    getMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaIcon: ({name, ...props}) => <span data-icon={name} {...props}/>,
}))

vi.mock('@zumer/snapdom', () => ({
    snapdom: vi.fn(async () => ({toCanvas: async () => ({width: 96, height: 96})})),
}))

/** Dispatch a synthetic pointer event with configurable modifier and timing state. */
const pointer = (target, type, x, y, {pointerId = 1, shiftKey = false, timeStamp = performance.now()} = {}) => {
    const event = new Event(type, {bubbles: true, cancelable: true})
    Object.defineProperties(event, {
        pointerId: {value: pointerId},
        pointerType: {value: 'mouse'},
        button: {value: 0},
        shiftKey: {value: shiftKey},
        timeStamp: {value: timeStamp},
        clientX: {value: x},
        clientY: {value: y},
    })
    fireEvent(target, event)
    return event
}

afterEach(() => {
    cleanup()
    document.body.replaceChildren()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('Cesium camera pivot marker', () => {
    it('moves the map pivot by Shift-dragging the center reticle, independently of the CamBall', async () => {
        const canvas = document.createElement('canvas')
        canvas.setPointerCapture = vi.fn()
        canvas.hasPointerCapture = vi.fn(() => false)
        canvas.releasePointerCapture = vi.fn()
        Object.defineProperties(canvas, {
            clientWidth: {value: 800},
            clientHeight: {value: 600},
        })
        const mapSurface = document.createElement('div')
        Object.defineProperties(mapSurface, {
            clientWidth: {value: 800},
            clientHeight: {value: 600},
        })
        mapSurface.append(canvas)
        document.body.append(mapSurface)
        mapSurface.getBoundingClientRect = () => ({left: 100, top: 50, right: 900, bottom: 650, width: 800, height: 600})
        canvas.getBoundingClientRect = () => ({left: 100, top: 50, right: 900, bottom: 650, width: 800, height: 600})

        const mainUI = document.createElement('div')
        Object.defineProperties(mainUI, {
            clientWidth: {value: 1000},
            clientHeight: {value: 800},
        })
        mainUI.getBoundingClientRect = () => ({left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800})
        document.body.append(mainUI)

        const scene = {
            mode: SceneMode.SCENE3D,
            frameState: {mode: SceneMode.SCENE3D},
            canvas,
            drawingBufferWidth: 800,
            drawingBufferHeight: 600,
            pixelRatio: 1,
            mapProjection: new GeographicProjection(),
            ellipsoid: Ellipsoid.WGS84,
            screenSpaceCameraController: {enableInputs: true},
            pickPositionSupported: true,
            requestRender: vi.fn(),
            globe: {getHeight: vi.fn(() => 80)},
        }
        const camera = new Camera(scene)
        scene.camera = camera
        camera.update(SceneMode.SCENE3D)
        camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
        camera.lookAtTransform(Matrix4.IDENTITY)
        const selectedPosition = Cartesian3.fromDegrees(7.3, 46.75, 500)
        let projectedWorldPosition = null
        let projectedPivot = new Cartesian2(430, 330)
        scene.pickPosition = vi.fn(() => selectedPosition)
        scene.cartesianToCanvasCoordinates = vi.fn(position => {
            projectedWorldPosition = Cartesian3.clone(position)
            return projectedPivot
        })
        const entities = {
            add: vi.fn(entity => entity),
            remove: vi.fn(),
        }
        let refreshMarker
        scene.postRender = {addEventListener: vi.fn(callback => {
            refreshMarker = callback
            return vi.fn()
        })}
        vi.stubGlobal('lgs', {
            scene,
            camera,
            viewer: {scene, camera, entities},
            stores: {
                ui: {video: {}, mainUI: {rotate: proxy({running: false, target: null})}, replay: {}},
                replay: {},
            },
            settings: {ui: proxy({camera: {targetIcon: {show: true, size: '3rem', color: 'white', background: 'black'}}})},
        })
        const retargetActiveRotationToMapPivot = vi.fn()
        const persistMainSceneCameraPivot = vi.fn()
        const syncPreparationCameraComposition = vi.fn()
        vi.stubGlobal('__', {
            ui: {
                cameraManager: {persistMainSceneCameraPivot, retargetActiveRotationToMapPivot},
                replay: {syncPreparationCameraComposition},
            },
        })

        const view = render(<CameraTarget/>, {container: mainUI})
        const marker = view.container.querySelector('#camera-target')
        Object.defineProperties(marker, {
            offsetWidth: {value: 48},
            offsetHeight: {value: 48},
        })
        marker.getBoundingClientRect = () => ({left: 476, top: 326, right: 524, bottom: 374, width: 48, height: 48})
        await act(async () => refreshMarker?.())
        scene.requestRender.mockClear()
        scene.pickPosition.mockClear()

        const mapPointerDown = vi.fn()
        canvas.addEventListener('pointerdown', mapPointerDown)
        pointer(canvas, 'pointerdown', 530, 350, {pointerId: 7, shiftKey: true})
        expect(marker.classList.contains('is-pivot-grabbed')).toBe(true)
        expect(marker.classList.contains('is-pivot-pulse')).toBe(true)
        expect(marker.classList.contains('is-pivot-dragging')).toBe(false)
        expect(mapPointerDown).not.toHaveBeenCalled()

        pointer(canvas, 'pointermove', 560, 380, {pointerId: 7, shiftKey: false})
        expect(marker.classList.contains('is-pivot-grabbed')).toBe(false)
        expect(marker.classList.contains('is-pivot-dragging')).toBe(true)
        pointer(canvas, 'pointerup', 560, 380, {pointerId: 7, shiftKey: false})

        expect(scene.pickPosition).toHaveBeenCalledTimes(4)
        expect(scene.pickPosition.mock.calls.at(-1)[0].x).toBeCloseTo(460)
        expect(scene.pickPosition.mock.calls.at(-1)[0].y).toBeCloseTo(330)
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), selectedPosition)).toBe(true)
        expect(persistMainSceneCameraPivot).toHaveBeenCalledWith(scene, camera)
        expect(marker.classList.contains('is-pivot-dragging')).toBe(false)
        expect(scene.requestRender).toHaveBeenCalledOnce()

        expect(marker.style.left).toBe('506px')
        expect(marker.style.top).toBe('356px')
        expect(marker.style.background).toBe('none')
        projectedPivot = new Cartesian2(510, 360)
        await act(async () => refreshMarker?.())

        expect(marker.style.left).toBe('586px')
        expect(marker.style.top).toBe('386px')
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), selectedPosition)).toBe(true)

        marker.getBoundingClientRect = () => ({left: 100, top: 100, right: 148, bottom: 148, width: 48, height: 48})
        pointer(canvas, 'pointerdown', 610, 410, {pointerId: 8, shiftKey: true})
        expect(marker.classList.contains('is-pivot-grabbed')).toBe(true)
        pointer(canvas, 'pointercancel', 610, 410, {pointerId: 8, shiftKey: true})

        pointer(canvas, 'pointerdown', 610, 410, {pointerId: 9, shiftKey: true, timeStamp: 100})
        pointer(canvas, 'pointerup', 610, 410, {pointerId: 9, shiftKey: true, timeStamp: 105})
        marker.classList.remove('is-pivot-pulse')
        pointer(canvas, 'pointerdown', 610, 410, {pointerId: 10, shiftKey: true, timeStamp: 110})
        expect(marker.classList.contains('is-pivot-pulse')).toBe(true)
        const cameraPositionBeforeSecondClick = Cartesian3.clone(camera.positionWC)
        pointer(canvas, 'pointerup', 610, 410, {pointerId: 10, shiftKey: false, timeStamp: 115})
        expect(Cartesian3.equals(camera.positionWC, cameraPositionBeforeSecondClick)).toBe(false)

        const rotate = lgs.stores.ui.mainUI.rotate
        rotate.running = true
        rotate.target = {element: CURRENT_MAP_POINT}
        retargetActiveRotationToMapPivot.mockClear()
        scene.pickPosition.mockClear()
        mapPointerDown.mockClear()
        const plainPointerDown = pointer(canvas, 'pointerdown', 800, 600, {
            pointerId: 11, shiftKey: false, timeStamp: 130,
        })
        const plainPointerUp = pointer(canvas, 'pointerup', 800, 600, {
            pointerId: 11, shiftKey: false, timeStamp: 135,
        })
        expect(plainPointerDown.defaultPrevented).toBe(false)
        expect(plainPointerUp.defaultPrevented).toBe(false)
        expect(mapPointerDown).toHaveBeenCalledOnce()
        expect(retargetActiveRotationToMapPivot).not.toHaveBeenCalled()

        const outsideShiftPointerDown = pointer(canvas, 'pointerdown', 800, 600, {
            pointerId: 12, shiftKey: true, timeStamp: 137,
        })
        const outsideShiftPointerUp = pointer(canvas, 'pointerup', 800, 600, {
            pointerId: 12, shiftKey: true, timeStamp: 138,
        })
        expect(outsideShiftPointerDown.defaultPrevented).toBe(false)
        expect(outsideShiftPointerUp.defaultPrevented).toBe(false)
        expect(scene.pickPosition).not.toHaveBeenCalled()
        expect(retargetActiveRotationToMapPivot).not.toHaveBeenCalled()

        const cesiumPointerCancel = vi.fn()
        canvas.addEventListener('pointercancel', cesiumPointerCancel)
        mapPointerDown.mockClear()
        const pendingShiftPointerDown = pointer(canvas, 'pointerdown', 610, 410, {
            pointerId: 13, shiftKey: false, timeStamp: 140,
        })
        expect(pendingShiftPointerDown.defaultPrevented).toBe(false)
        window.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'Shift', shiftKey: true}))
        expect(cesiumPointerCancel).toHaveBeenCalledOnce()
        expect(marker.classList.contains('is-pivot-pulse')).toBe(true)
        pointer(canvas, 'pointermove', 650, 420, {pointerId: 13, shiftKey: false, timeStamp: 143})
        const pendingShiftPointerUp = pointer(canvas, 'pointerup', 650, 420, {
            pointerId: 13, shiftKey: false, timeStamp: 145,
        })
        expect(pendingShiftPointerUp.defaultPrevented).toBe(true)
        expect(scene.pickPosition.mock.calls.at(-1)[0].x).toBeCloseTo(550)
        expect(scene.pickPosition.mock.calls.at(-1)[0].y).toBeCloseTo(370)
        expect(retargetActiveRotationToMapPivot).toHaveBeenCalledOnce()
        expect(Cartesian3.equals(retargetActiveRotationToMapPivot.mock.calls[0][0], selectedPosition)).toBe(true)
        canvas.removeEventListener('pointercancel', cesiumPointerCancel)

        retargetActiveRotationToMapPivot.mockClear()
        scene.pickPosition.mockClear()
        const pivotMarkerLeftBeforeOrbitDrag = marker.style.left
        pointer(canvas, 'pointerdown', 630, 410, {pointerId: 14, shiftKey: true, timeStamp: 150})
        expect(marker.classList.contains('is-pivot-grabbed')).toBe(true)
        expect(marker.style.left).toBe(pivotMarkerLeftBeforeOrbitDrag)
        pointer(canvas, 'pointermove', 650, 420, {pointerId: 14, shiftKey: true, timeStamp: 155})
        expect(marker.classList.contains('is-pivot-dragging')).toBe(true)
        pointer(canvas, 'pointerup', 650, 420, {pointerId: 14, shiftKey: true, timeStamp: 160})
        expect(scene.pickPosition.mock.calls.at(-1)[0].x).toBeCloseTo(530)
        expect(scene.pickPosition.mock.calls.at(-1)[0].y).toBeCloseTo(370)
        expect(retargetActiveRotationToMapPivot).toHaveBeenCalledOnce()

        rotate.target = {element: CURRENT_POI}
        retargetActiveRotationToMapPivot.mockClear()
        const poiOrbitPointerDown = pointer(canvas, 'pointerdown', 800, 600, {
            pointerId: 15, shiftKey: true, timeStamp: 165,
        })
        expect(poiOrbitPointerDown.defaultPrevented).toBe(false)
        expect(retargetActiveRotationToMapPivot).not.toHaveBeenCalled()

        cleanup()
        lgs.stores.ui.video.editing = true
        lgs.stores.replay.basicPreparationActive = true
        lgs.stores.replay.replayStartSample = {longitude: 7.3, latitude: 46.75, altitude: 900}
        scene.screenSpaceCameraController.enableInputs = false
        projectedPivot = new Cartesian2(430, 330)
        const preparationView = render(<CameraTarget forceVisible/>, {container: mainUI})
        const preparationMarker = preparationView.container.querySelector('#camera-target')
        expect(preparationMarker.getAttribute('show')).toBe('true')
        expect(preparationMarker.style.visibility).toBe('')
        expect(preparationMarker.querySelector('.camera-target__marker-core')).not.toBeNull()
        expect(entities.add).toHaveBeenCalledTimes(2)
        Object.defineProperties(preparationMarker, {
            offsetWidth: {value: 48},
            offsetHeight: {value: 48},
        })
        preparationMarker.getBoundingClientRect = () => ({
            left: 100, top: 100, right: 148, bottom: 148, width: 48, height: 48,
        })
        await act(async () => refreshMarker?.())
        expect(Cartesian3.equals(projectedWorldPosition, selectedPosition)).toBe(true)
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), selectedPosition)).toBe(true)

        const pivotBeforeReplayDrag = getMainSceneCameraPivot(scene, camera)
        const cameraPositionBeforeReplayDrag = Cartesian3.clone(camera.positionWC)
        const normalPivotPersistCount = persistMainSceneCameraPivot.mock.calls.length
        retargetActiveRotationToMapPivot.mockClear()
        syncPreparationCameraComposition.mockClear()
        pointer(canvas, 'pointerdown', 530, 380, {pointerId: 9, shiftKey: true})
        expect(preparationMarker.classList.contains('is-pivot-grabbed')).toBe(true)
        pointer(canvas, 'pointermove', 560, 400, {pointerId: 9, shiftKey: true})
        expect(preparationMarker.classList.contains('is-pivot-dragging')).toBe(true)
        pointer(canvas, 'pointerup', 560, 400, {pointerId: 9, shiftKey: true})

        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), pivotBeforeReplayDrag)).toBe(true)
        expect(Cartesian3.equals(camera.positionWC, cameraPositionBeforeReplayDrag)).toBe(false)
        expect(retargetActiveRotationToMapPivot).not.toHaveBeenCalled()
        expect(persistMainSceneCameraPivot).toHaveBeenCalledTimes(normalPivotPersistCount)
        expect(syncPreparationCameraComposition).toHaveBeenCalledOnce()

        clearMainSceneCameraPivot(scene, camera)
        scene.globe.getHeight.mockReturnValueOnce(undefined)
        await act(async () => refreshMarker?.())
        const ellipsoidFallback = scene.cartesianToCanvasCoordinates.mock.calls.at(-1)[0]
        expect(Cartographic.fromCartesian(ellipsoidFallback).height).toBeCloseTo(0)

        scene.globe.getHeight.mockReturnValue(80)
        await act(async () => refreshMarker?.())
        const replayPivot = scene.cartesianToCanvasCoordinates.mock.calls.at(-1)[0]
        expect(Cartographic.fromCartesian(replayPivot).height).toBeCloseTo(80)
        expect(preparationMarker.style.left).toBe('506px')
        expect(preparationMarker.style.top).toBe('356px')
        expect(scene.globe.getHeight).toHaveBeenCalled()
        expect(scene.postRender.addEventListener).toHaveBeenCalledTimes(2)

        cleanup()
        expect(entities.remove).toHaveBeenCalledTimes(2)
        canvas.removeEventListener('pointerdown', mapPointerDown)
    })
})
