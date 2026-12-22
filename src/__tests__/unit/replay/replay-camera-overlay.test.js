/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-camera-overlay.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-28
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultJourneyReplaySettings } from '@Core/ui/replay/JourneyReplayProgressionStyle'
import { REPLAY_BASIC_CAMERA_MIN_EASING } from '@Core/ui/replay/JourneyReplayCameraMotionSmoothing'
import { JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE } from '@Core/ui/replay/JourneyReplayInternal'
import { updateToleranceZoneOverlay } from '@Core/ui/replay/JourneyReplayCameraOverlay'
import { isReplayVideoLinked } from '@Core/ui/replay/JourneyReplayClipController'
import { JourneyReplaySessionController } from '@Core/ui/replay/JourneyReplaySessionController'
import { preparePlaybackSceneForExport } from '@Core/ui/replay/JourneyReplaySessionPlaybackController'

vi.hoisted(() => {
    if (!Object.getOwnPropertyDescriptor(document, 'adoptedStyleSheets')) {
        Object.defineProperty(document, 'adoptedStyleSheets', {
            configurable: true,
            get: () => [],
            set: () => {},
        })
    }
})

const createDrawingContext = () => ({
    arcTo:      vi.fn(),
    beginPath:  vi.fn(),
    clearRect:  vi.fn(),
    closePath:  vi.fn(),
    fill:       vi.fn(),
    fillText:   vi.fn(),
    measureText: vi.fn(() => ({width: 100})),
    moveTo:     vi.fn(),
    restore:    vi.fn(),
    save:       vi.fn(),
    setLineDash: vi.fn(),
    setTransform: vi.fn(),
    stroke:     vi.fn(),
})

afterEach(() => {
    document.querySelectorAll('[data-replay-video-overlay-canvas="true"], .replay-tolerance-zone-overlay').forEach(element => element.remove())
    globalThis.lgs = undefined
})

describe('replay camera diagnostics overlay', () => {
    it('starts hidden until Replay explicitly enables diagnostics', () => {
        const controller = {on: vi.fn(() => () => {})}
        const mode = new JourneyReplaySessionController({controller, renderer: {}})
        const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]

        expect(state.toleranceZoneOverlayVisible).toBe(false)

        state.unbind.forEach(unbind => unbind())
    })

    it('does not create diagnostic overlays while they are hidden', () => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const cameraChanged = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }
        const settings = defaultJourneyReplaySettings()
        const state = {
            lastToleranceZoneHysteresis: null,
            toleranceZoneOverlay: null,
            toleranceZoneOverlayCanvas: null,
            toleranceZoneOverlayVisible: false,
            toleranceZoneOverlayCameraChangedRemove: null,
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                viewportRectForCesiumSurface: () => ({left: 0, top: 0, width: 1000, height: 800}),
            },
        }
        globalThis.lgs = {
            settings: {ui: {replay: settings}},
            stores: {replay: {recordingSync: false}},
            viewer: {camera: {changed: cameraChanged}, container},
        }

        updateToleranceZoneOverlay(mode, settings.camera.hysteresis)

        expect(state.lastToleranceZoneHysteresis).toEqual(settings.camera.hysteresis)
        expect(state.toleranceZoneOverlay).toBeNull()
        expect(state.toleranceZoneOverlayCanvas).toBeNull()
        expect(container.querySelector('.replay-tolerance-zone-overlay')).toBeNull()
        expect(cameraChanged.addEventListener).not.toHaveBeenCalled()
    })

    it('reports a video link only when replay-video sync is enabled', () => {
        globalThis.lgs = {
            settings: {ui: {replay: {recordingSync: false}}},
            stores:   {replay: {recordingSync: false}},
        }

        expect(isReplayVideoLinked()).toBe(false)

        globalThis.lgs.stores.replay.recordingSync = true

        expect(isReplayVideoLinked()).toBe(true)
    })

    it.each([['basic', 'constant'], ['expert', 'constant'], ['basic', 'ground-offset']])('keeps visible %s %s diagnostics while camera updates redraw it', (userMode, altitudeMode) => {
        const settings = defaultJourneyReplaySettings()
        settings.userMode = userMode
        settings.camera.debug = userMode === 'expert'
        settings.camera.altitudeMode = altitudeMode
        settings.camera.altitude = altitudeMode === 'ground-offset' ? 485 : 1200
        settings.basic = {camera: {...settings.camera, debug: false}}
        const container = document.createElement('div')
        document.body.appendChild(container)
        const drawingContext = createDrawingContext()
        const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(drawingContext)
        const cameraChanged = {
            addEventListener:    vi.fn(),
            removeEventListener: vi.fn(),
        }
        const camera = {
            changed:              cameraChanged,
            heading:              0.4,
            pitch:                -0.7,
            roll:                 0,
            positionCartographic: {height: 2400},
        }
        const state = {
            lastToleranceZoneHysteresis:   null,
            toleranceZoneOverlay:          null,
            toleranceZoneOverlayCanvas:    null,
            toleranceZoneOverlayVisible:   true,
            toleranceZoneOverlayCameraChangedRemove: null,
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                viewportRectForCesiumSurface: () => ({left: 0, top: 0, width: 1000, height: 800}),
            },
        }
        globalThis.lgs = {
            settings: {ui: {replay: settings}},
            theJourney: userMode === 'basic'
                ? {replay: {basic: {camera: {...settings.basic.camera}}}}
                : null,
            stores:   {
                replay: {
                    recordingSync:     true,
                    dynamicFrameState: {phase: {kind: 'pre-replay', clip: {clipId: 'zoom-in'}}},
                },
            },
            viewer:   {
                camera,
                container,
                scene: {canvas: {clientWidth: 1000}},
            },
        }

        updateToleranceZoneOverlay(mode, settings.camera.hysteresis)
        const canvas = state.toleranceZoneOverlayCanvas

        updateToleranceZoneOverlay(mode, settings.camera.hysteresis)

        expect(state.toleranceZoneOverlayCanvas).toBe(canvas)
        expect(canvas.isConnected).toBe(true)
        expect(canvas.hidden).toBe(false)
        expect(canvas.style.display).toBe('')
        expect(canvas.style.visibility).toBe('visible')
        expect(cameraChanged.addEventListener).toHaveBeenCalledOnce()
        expect(drawingContext.clearRect).toHaveBeenCalledTimes(2)
        expect(drawingContext.fillText.mock.calls.map(([label]) => label)).toContain('Phase  Clip: zoom-in')
        expect(drawingContext.fillText.mock.calls.map(([label]) => label)).toContain(altitudeMode === 'ground-offset' ? 'Replay P -65°  Offset 485 m' : 'Replay P -65°  H 1200 m')
        expect(drawingContext.fillText.mock.calls.map(([label]) => label)).toContain('Cesium H 2400 m')

        globalThis.lgs.stores.replay.dynamicFrameState.phase = {kind: 'replay', clip: null}
        updateToleranceZoneOverlay(mode, settings.camera.hysteresis)

        expect(drawingContext.fillText.mock.calls.map(([label]) => label)).toContain('Phase  Replay')

        cameraChanged.addEventListener.mock.calls[0][0]()

        expect(drawingContext.clearRect).toHaveBeenCalledTimes(4)

        getContext.mockRestore()
    })

    it('does not mount Expert linked diagnostics when camera debug is disabled', () => {
        const settings = defaultJourneyReplaySettings()
        settings.userMode = 'expert'
        settings.camera.debug = false
        settings.basic = {camera: {debug: false}}
        const container = document.createElement('div')
        document.body.appendChild(container)
        const state = {
            lastToleranceZoneHysteresis:   null,
            toleranceZoneOverlay:          null,
            toleranceZoneOverlayCanvas:    null,
            toleranceZoneOverlayVisible:   true,
            toleranceZoneOverlayCameraChangedRemove: null,
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                viewportRectForCesiumSurface: () => ({left: 0, top: 0, width: 1000, height: 800}),
            },
        }
        globalThis.lgs = {
            settings: {ui: {replay: settings}},
            stores:   {replay: {recordingSync: true}},
            viewer:   {container},
        }

        updateToleranceZoneOverlay(mode, settings.camera.hysteresis)

        expect(state.toleranceZoneOverlayVisible).toBe(false)
        expect(state.toleranceZoneOverlayCanvas).toBeNull()
        expect(container.querySelector('.replay-tolerance-zone-overlay')).toBeNull()
    })

    it.each([
        {userMode: 'basic', hideOtherJourneys: false, expectedHideCalls: 0},
        {userMode: 'expert', hideOtherJourneys: false, expectedHideCalls: 0},
        {userMode: 'basic', hideOtherJourneys: undefined, expectedHideCalls: 1},
    ])('restores $userMode diagnostics visibility with hideOtherJourneys=$hideOtherJourneys', async ({
        userMode,
        hideOtherJourneys,
        expectedHideCalls,
    }) => {
        const settings = defaultJourneyReplaySettings()
        settings.userMode = userMode
        settings.camera.debug = userMode === 'expert'
        settings.basic = {camera: {debug: false}}
        const setVisible = vi.fn()
        const updateOverlay = vi.fn()
        const sample = {progress: 0}
        const journey = {
            visible: false,
            updateVisibility: vi.fn(),
        }
        const worldPose = {
            position: {x: 1, y: 2, z: 3},
            direction: {x: -1, y: -2, z: -3},
            up: {x: 0, y: 0, z: 1},
            transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        }
        const cameraState = {
            destination: {longitude: 2, latitude: 48, height: 900},
            orientation: {heading: 0.8, pitch: -0.5, roll: 0},
            altitude: 900,
            worldPose,
        }
        const state = {
            controller: {progress: 0},
            renderer: {
                show: vi.fn(),
            },
            sampler: null,
            savedCameraState: null,
            replayEntryCameraState: null,
        }
        const call = {
            bindCesiumCameraBridge: vi.fn(),
            configure: vi.fn(() => ({
                atProgress: vi.fn(() => sample),
                hasSamples: true,
            })),
            resetCameraInterpolationState: vi.fn(),
            clipListForSlot: vi.fn(() => []),
            captureCameraState: vi.fn(),
            restoreCameraState: vi.fn(),
            captureJourneyReplayDrawerStateBeforePlayback: vi.fn(),
            capturePlaybackCameraSettings: vi.fn(),
            placeCameraAtPlaybackStart: vi.fn(),
            smoothedGuide: vi.fn(() => null),
            setJourneyReplayOrbitAllowed: vi.fn(),
            restoreOtherJourneysVisibility: vi.fn(),
            hideCurrentJourneyVisibility: vi.fn(),
            hideOtherJourneysVisibility: vi.fn(),
            prepareNearbyPOIsForPlayback: vi.fn(),
            hideMainUI: vi.fn(),
            isReplayVideoLinked: vi.fn(() => true),
            startReplayCameraAltitudeTracking: vi.fn(),
            setToleranceZoneOverlayVisible: setVisible,
            updateToleranceZoneOverlay: updateOverlay,
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: call,
        }
        globalThis.lgs = {
            settings: {ui: {replay: settings}},
            stores: {replay: {recordingSync: true}},
            scene: {requestRender: vi.fn()},
        }

        const exportOptions = {
            journey,
            cameraState,
            ...(hideOtherJourneys === undefined ? {} : {hideOtherJourneys}),
        }
        await preparePlaybackSceneForExport(mode, exportOptions)

        expect(call.hideOtherJourneysVisibility).toHaveBeenCalledTimes(expectedHideCalls)
        expect(setVisible).toHaveBeenCalledWith(true)
        expect(call.restoreCameraState).toHaveBeenCalledWith(expect.objectContaining({
            clear: false,
            cameraState: expect.objectContaining({worldPose}),
        }))
        expect(call.placeCameraAtPlaybackStart).not.toHaveBeenCalled()
        expect(state.replayEntryCameraState).toMatchObject(cameraState)
        expect(updateOverlay).toHaveBeenCalledWith(expect.objectContaining({
            ...settings.camera.hysteresis,
            easing: userMode === 'basic' ? REPLAY_BASIC_CAMERA_MIN_EASING : settings.camera.hysteresis.easing,
        }))
    })
})
