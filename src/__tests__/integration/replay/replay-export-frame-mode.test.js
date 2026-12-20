/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-export-frame-mode.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-16
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {captureCameraState} from '@Core/ui/replay/JourneyReplaySessionSceneController'
import {releaseReplayCameraOwnership} from '@Core/ui/replay/ReplayCameraOwnership'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from '@Core/ui/replay/JourneyReplayInternal'
import {renderReplayExportClipFrame} from '@Core/ui/replay/JourneyReplayClipController'
import { JourneyReplayMode }          from '@Core/ui/replay/JourneyReplayMode'
import { JourneyReplayPlaybackController } from '@Core/ui/replay/JourneyReplayPlaybackController'
import { REPLAY_CLIP_SLOT_START, REPLAY_CLIP_SLOT_STOP } from '@Core/ui/replay/JourneyReplayClips'
import {replayRendererFor} from '@Core/ui/replay/ReplayRenderTarget'
import {
    defaultJourneyReplaySettings as defaultJourneyReplaySettingsBase,
    REPLAY_MARKER_MODE_HYSTERESIS,
    REPLAY_MARKER_MODE_NAVIGATION,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {REPLAY_USER_MODE_EXPERT} from '@Core/ui/replay/ReplayUserModeConstants'
import { Cartesian3, Cartographic } from 'cesium'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@Utils/cesium/TrackUtils', () => ({
    TrackUtils: {
        getTrackRenderStyle: vi.fn(() => null),
        createTrackMaterial: vi.fn(() => null),
        getDataSourcesByName: vi.fn(() => []),
    },
}))

vi.mock('@Components/Toast', () => ({
    LGS_ERROR_TOAST:       'danger',
    LGS_INFORMATION_TOAST: 'primary',
    LGS_SUCCESS_TOAST:     'success',
    LGS_TOAST_DURATION:    5000,
    LGS_WARNING_TOAST:     'warning',
    showToast:             vi.fn(),
}))

const makeTrack = ({slug, coordinates}) => ({
    slug,
    visible: true,
    metrics: {},
    content: {
        type:       'Feature',
        properties: {},
        geometry:   {
            type: 'LineString',
            coordinates,
        },
    },
})

const makeJourney = tracks => ({
    slug:   'journey#gpx',
    tracks: new Map(tracks.map(track => [track.slug, track])),
})

const makeDataSources = () => ({
    items: [],
    add(source) {
        this.items.push(source)
        return Promise.resolve(source)
    },
    contains(source) {
        return this.items.includes(source)
    },
    getByName(name) {
        return this.items.filter(source => source.name === name)
    },
    raiseToTop: vi.fn(),
})

const replaySource = dataSources => dataSources.getByName('replay#journey#gpx')[0]

/**
 * Build legacy integration settings with the Expert replay camera contract.
 *
 * @returns {Object} Expert replay settings.
 */
const defaultJourneyReplaySettings = () => ({
    ...defaultJourneyReplaySettingsBase(),
    userMode: REPLAY_USER_MODE_EXPERT,
})

const visibleTraceEntities = dataSources => replaySource(dataSources)
    ?.entities
    ?.values
    ?.filter(entity => entity.polyline && entity.show !== false) ?? []

const installReplayGlobals = (journey, {dataSources = null} = {}) => {
    const replay = defaultJourneyReplaySettings()
    globalThis.lgs = {
        theJourney: journey,
        theTrack:   null,
        settings:   {
            ui: {
                replay,
                journeyToolbar: {show: true},
            },
        },
        stores:     {
            replay: {
                progress: 0,
                camera:   replay.camera,
                marker:   replay.marker,
                trace:    replay.trace,
            },
        },
        viewer:     {
            trackedEntity: null,
            dataSources,
            canvas: {
                clientWidth:  1000,
                clientHeight: 1000,
                addEventListener:    () => {},
                removeEventListener: () => {},
            },
            camera: {
                heading: 0,
                pitch:   -0.8,
                roll:    0,
                position: Cartesian3.fromDegrees(2, 48, 1500),
                frustum:  {fovy: Math.PI / 3},
                positionCartographic: {longitude: 2, latitude: 48, height: 1000},
                moveStart: {addEventListener: () => {}, removeEventListener: () => {}},
                moveEnd:   {addEventListener: () => {}, removeEventListener: () => {}},
                cancelFlight:    () => {},
                lookAtTransform: () => {},
            },
        },
        scene:      {
            canvas: {height: 1000},
            requestRender: vi.fn(),
            globe: {getHeight: () => 120},
        },
    }
    globalThis.__ = {
        ui: {
            cameraManager: {
                stopRotate: vi.fn(),
            },
        },
    }
}

describe('JourneyReplayMode Replay export frames', () => {
    const cameraOwners = []

afterEach(() => {
    cameraOwners.splice(0).forEach(owner => releaseReplayCameraOwnership(owner))
        delete globalThis.lgs
        delete globalThis.__
    })

    it('hides the replay marker before and during export start clips', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })

        mode.configure({duration: 1})

        await mode.preparePlaybackSceneForExport({
            journey,
            progress: 0,
            hideReplayMarker: true,
        })

        expect(renderer.hideCursor).toHaveBeenCalledTimes(1)

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_START,
                slot: REPLAY_CLIP_SLOT_START,
                clip: {clipId: 'zoom-in', params: {duration: 1}},
                anchorProgress: 0,
                localProgress: 0,
                localMillis: 0,
            },
        })

        expect(renderer.update).toHaveBeenCalledWith(expect.objectContaining({
            forceGeometry: true,
            hideCursor:    true,
            freezeDynamic: false,
        }))
    })

    it('keeps speculative tile-prewarm frames off the interactive renderer and playback clock', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const controller = new JourneyReplayPlaybackController({
            requestFrame: () => 1,
            cancelFrame:  () => {},
            now:          () => 0,
        })
        const mode = new JourneyReplayMode({controller, renderer})
        mode.configure({duration: 1, progress: 0.2})
        const originalProgress = controller.progress
        const target = {
            viewer: {camera: {}, dataSources: {values: []}},
            scene: {requestRender: vi.fn()},
            canvas: {width: 1000, height: 1000},
        }
        mode.setRenderTarget(target)

        const exportRenderer = replayRendererFor(mode)
        const exportRendererUpdate = vi.spyOn(exportRenderer, 'update').mockImplementation(() => {})
        const seek = vi.spyOn(controller, 'seek')
        const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const replayState = mode[JOURNEY_REPLAY_INTERNAL_STATE]
        const previousLogicalFrame = {source: 'interactive'}
        replayState.lastReplayLogicalFrame = previousLogicalFrame
        replayState.cameraAutoTrackingIgnoreUntil = 123
        const updateCamera = vi.spyOn(call, 'updateCamera').mockImplementation(({logicalFrame}) => {
            replayState.lastReplayLogicalFrame = logicalFrame
        })
        const recordAltitude = vi.spyOn(call, 'recordReplayCameraAltitude')
        const syncNearbyPOIs = vi.spyOn(call, 'syncNearbyPOIsForSample')

        try {
            const sample = await mode.renderReplayExportFrame({
                phase: {kind: 'replay', progress: 0.75},
                frame: {frameTimeMs: 750},
                tilePrewarm: true,
            })

            expect(sample?.progress).toBeCloseTo(0.75)
            expect(controller.progress).toBe(originalProgress)
            expect(seek).not.toHaveBeenCalled()
            expect(exportRendererUpdate).toHaveBeenCalledOnce()
            expect(renderer.update).not.toHaveBeenCalled()
            expect(updateCamera).toHaveBeenCalledWith(expect.objectContaining({
                progress: 0.75,
                exportMode: true,
            }))
            expect(replayState.lastReplayLogicalFrame).toBe(previousLogicalFrame)
            expect(replayState.cameraAutoTrackingIgnoreUntil).toBe(123)
            expect(recordAltitude).not.toHaveBeenCalled()
            expect(syncNearbyPOIs).not.toHaveBeenCalled()
        }
        finally {
            mode.clearRenderTarget(target)
        }
    })

    it('does not commit speculative clip continuity at a tile-prewarm boundary', async () => {
        const clip = {id: 'zoom-in', clipId: 'zoom-in'}
        const phase = {
            kind: REPLAY_CLIP_SLOT_START,
            slot: REPLAY_CLIP_SLOT_START,
            startMillis: 0,
            endMillis: 1000,
            clip,
            localProgress: 1,
            localMillis: 1000,
        }
        const entrySample = {longitude: 2, latitude: 48, altitude: 100}
        const endSample = {longitude: 2.001, latitude: 48.001, altitude: 200}
        const plan = {
            kind: 'zoom',
            startView: {sample: entrySample, heading: 0, pitch: -0.8, roll: 0, height: 1000},
            endView: {sample: endSample, heading: 1, pitch: -0.6, roll: 0, height: 1500},
        }
        const clipCameraContinuity = {sample: entrySample, heading: 0}
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: {
                controller: {videoTimeline: {phases: []}},
                clipCameraContinuity,
            },
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                cesiumViewer: () => ({camera: {}}),
                resolveJourneyReplayClipCameraPlan: vi.fn(async () => plan),
                interpolateReplayExportSample: (start, end, ratio) => ({
                    ...start,
                    longitude: start.longitude + (end.longitude - start.longitude) * ratio,
                    latitude: start.latitude + (end.latitude - start.latitude) * ratio,
                    altitude: start.altitude + (end.altitude - start.altitude) * ratio,
                }),
                recenterCameraToSample: vi.fn(),
                currentCameraFrame: () => ({heading: 1}),
            },
        }

        await renderReplayExportClipFrame(mode, {
            phase,
            clip,
            slot: REPLAY_CLIP_SLOT_START,
            sample: entrySample,
            localProgress: 1,
            localMillis: 1000,
            logicalFrame: {frameTimeMs: 1000},
            tilePrewarm: true,
        })

        expect(mode[JOURNEY_REPLAY_INTERNAL_STATE].clipCameraContinuity).toBe(clipCameraContinuity)
        expect(mode[JOURNEY_REPLAY_INTERNAL_CALL].recenterCameraToSample).toHaveBeenCalledOnce()
    })

    it('renders stop clip frames with the existing dynamic terrain trace and without the remaining trace layer', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })

        mode.configure({duration: 1})

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'landing', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 0,
                localMillis: 0,
            },
        })

        expect(renderer.update).toHaveBeenLastCalledWith(expect.objectContaining({
            forceGeometry:        true,
            hideCursor:           true,
            freezeDynamic:        false,
            hideRemainingTrace:   true,
            staticCompletedTrace: false,
            completedTraceMode:   'stop-dynamic',
        }))
    })

    it('descends progressively during export landing clips', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const setView = vi.fn(options => {
            globalThis.lgs.viewer.camera.position = options.destination
            globalThis.lgs.viewer.camera.positionCartographic = Cartographic.fromCartesian(options.destination)
        })
        globalThis.lgs.viewer.camera.setView = setView

        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
        })

        mode.configure({duration: 1})

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'landing', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 0,
                localMillis: 0,
            },
        })
        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'landing', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 0.5,
                localMillis: 500,
            },
        })

        expect(setView).toHaveBeenCalledTimes(2)
        expect(Cartesian3.distance(
            setView.mock.calls[0][0].destination,
            setView.mock.calls[1][0].destination,
        )).toBeGreaterThan(1)
    })

    it('uses the route-relative camera angle for export zoom clip frames', async () => {
        const destinationForCameraAngle = async cameraAngle => {
            const journey = makeJourney([
                makeTrack({
                    slug:        'track#journey#gpx#main',
                    coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
                }),
            ])
            installReplayGlobals(journey)
            journey.replay = {
                ...(journey.replay ?? {}),
                expert: {
                    ...(journey.replay?.expert ?? {}),
                    camera: {cameraAngle},
                },
            }

            const setView = vi.fn(options => {
                globalThis.lgs.viewer.camera.position = options.destination
                globalThis.lgs.viewer.camera.positionCartographic = Cartographic.fromCartesian(options.destination)
            })
            globalThis.lgs.viewer.camera.setView = setView

            const mode = new JourneyReplayMode({
                controller: new JourneyReplayPlaybackController({
                    requestFrame: () => 1,
                    cancelFrame:  () => {},
                    now:          () => 0,
                }),
            })

            mode.configure({duration: 1})

            await mode.renderReplayExportFrame({
                phase: {
                    kind: REPLAY_CLIP_SLOT_START,
                    slot: REPLAY_CLIP_SLOT_START,
                    clip: {clipId: 'zoom-in', params: {duration: 1}},
                    anchorProgress: 0,
                    localProgress: 1,
                    localMillis: 1000,
                },
            })

            return setView.mock.calls[0][0].destination
        }

        const defaultAngleDestination = await destinationForCameraAngle(180)
        const rightSideDestination = await destinationForCameraAngle(90)

        expect(Cartesian3.distance(defaultAngleDestination, rightSideDestination)).toBeGreaterThan(100)
    })

    it('uses the route-relative camera angle for export zoom clip headings', async () => {
        const destinationForCameraAngle = async cameraAngle => {
            const journey = makeJourney([
                makeTrack({
                    slug:        'track#journey#gpx#main',
                    coordinates: [[2, 48, 120], [2.001, 48.001, 130], [2.002, 48.002, 140]],
                }),
            ])
            installReplayGlobals(journey)
            journey.replay = {
                ...(journey.replay ?? {}),
                expert: {
                    ...(journey.replay?.expert ?? {}),
                    camera: {cameraAngle},
                },
            }

            const setView = vi.fn(options => {
                globalThis.lgs.viewer.camera.position = options.destination
                globalThis.lgs.viewer.camera.positionCartographic = Cartographic.fromCartesian(options.destination)
            })
            globalThis.lgs.viewer.camera.setView = setView

            const mode = new JourneyReplayMode({
                controller: new JourneyReplayPlaybackController({
                    requestFrame: () => 1,
                    cancelFrame:  () => {},
                    now:          () => 0,
                }),
            })

            mode.configure({duration: 1})

            await mode.renderReplayExportFrame({
                phase: {
                    kind: REPLAY_CLIP_SLOT_START,
                    slot: REPLAY_CLIP_SLOT_START,
                    clip: {clipId: 'zoom-in', params: {duration: 1}},
                    anchorProgress: 0,
                    localProgress: 1,
                    localMillis: 1000,
                },
            })

            return setView.mock.calls[0][0].destination
        }

        const behindDestination = await destinationForCameraAngle(180)
        const alongTraceDestination = await destinationForCameraAngle(0)
        const rightSideDestination = await destinationForCameraAngle(90)

        expect(Cartesian3.distance(behindDestination, alongTraceDestination)).toBeGreaterThan(100)
        expect(Cartesian3.distance(behindDestination, rightSideDestination)).toBeGreaterThan(100)
        expect(Cartesian3.distance(alongTraceDestination, rightSideDestination)).toBeGreaterThan(100)
    })

    it('renders Replay export frames from the export controller sample', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })
        const exportSample = {
            longitude: 9,
            latitude:  43,
            altitude:  220,
            height:    220,
            progress:  0.75,
        }
        const exportController = {
            progress: 0.75,
            seek:     vi.fn(() => exportSample),
        }

        mode.configure({duration: 1})
        renderer.update.mockClear()

        await mode.renderReplayExportFrame({
            controller: exportController,
            phase: {
                kind: 'replay',
                slot: 'replay',
                progress: 0.75,
                localMillis: 750,
            },
        })

        expect(exportController.seek).toHaveBeenCalledWith(0.75, undefined, {publish: false})
        expect(renderer.update).toHaveBeenCalledWith(expect.objectContaining({
            sample: exportSample,
            forceGeometry: true,
            syncCursorToTrace: true,
        }))
    })

    it('keeps dry-run trace geometry on the interactive cadence and forces record frames', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })
        const exportSample = {
            longitude: 2,
            latitude:  48,
            altitude:  125,
            height:    125,
            progress:  0.75,
        }
        const exportController = {
            progress: 0.75,
            seek: vi.fn(() => exportSample),
        }
        const phase = {
            kind: 'replay',
            slot: 'replay',
            progress: 0.75,
            localMillis: 750,
        }

        mode.configure({duration: 1})
        renderer.update.mockClear()

        await mode.renderReplayExportFrame({
            dryRun: true,
            controller: exportController,
            phase,
            frame: {index: 4, isFirst: false, isLast: false, frameTimeMs: 400},
        })

        expect(renderer.update).toHaveBeenLastCalledWith(expect.objectContaining({
            forceGeometry: false,
            allowPlaybackGeometryUpdate: true,
            syncCursorToTrace: true,
            hideTrace: false,
            showTrace: true,
        }))

        await mode.renderReplayExportFrame({
            dryRun: true,
            controller: exportController,
            phase,
            frame: {index: 9, isFirst: false, isLast: true, frameTimeMs: 900},
        })

        expect(renderer.update).toHaveBeenLastCalledWith(expect.objectContaining({
            forceGeometry: true,
            allowPlaybackGeometryUpdate: true,
        }))

        await mode.renderReplayExportFrame({
            controller: exportController,
            phase,
            frame: {index: 4, isFirst: false, isLast: false, frameTimeMs: 400},
        })

        expect(renderer.update).toHaveBeenLastCalledWith(expect.objectContaining({
            forceGeometry: true,
            allowPlaybackGeometryUpdate: false,
        }))
    })

    it('updates the camera only through the deterministic export frame path', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)
        const renderer = {clear: vi.fn(), show: vi.fn(), update: vi.fn(), hideCursor: vi.fn()}
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })

        mode.configure({duration: 1})
        renderer.update.mockClear()
        await mode.renderReplayExportFrame({
            phase: {kind: 'replay', slot: 'replay', progress: 0.5, localMillis: 500},
        })

        expect(renderer.update).toHaveBeenCalledTimes(1)
    })

    it('uses the corrected up vector for deterministic export navigation following', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)
        globalThis.lgs.settings.ui.replay.marker.mode = REPLAY_MARKER_MODE_NAVIGATION
        globalThis.lgs.stores.replay.marker = globalThis.lgs.settings.ui.replay.marker
        globalThis.lgs.viewer.camera.setView = vi.fn()

        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
        })

        mode.configure({duration: 1})
        captureCameraState(mode)
        cameraOwners.push(mode)

        await expect(mode.renderReplayExportFrame({
            frame: {
                frameTimeMs: 500,
            },
            phase: {
                kind:        'replay',
                slot:        'replay',
                progress:    0.5,
                localMillis: 500,
            },
        })).resolves.toBeTruthy()

        await expect(mode.renderReplayExportFrame({
            frame: {
                frameTimeMs: 750,
            },
            phase: {
                kind:        'replay',
                slot:        'replay',
                progress:    0.75,
                localMillis: 750,
            },
        })).resolves.toBeTruthy()

        expect(globalThis.lgs.viewer.camera.setView).toHaveBeenCalledTimes(2)
        expect(globalThis.lgs.viewer.camera.setView).toHaveBeenLastCalledWith(expect.objectContaining({
            orientation: expect.objectContaining({
                up: expect.objectContaining({
                    x: expect.any(Number),
                    y: expect.any(Number),
                    z: expect.any(Number),
                }),
            }),
        }))
    })

    it('uses the corrected up vector for deterministic export dynamic following', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)
        globalThis.lgs.settings.ui.replay.marker.mode = REPLAY_MARKER_MODE_HYSTERESIS
        globalThis.lgs.stores.replay.marker = globalThis.lgs.settings.ui.replay.marker
        globalThis.lgs.viewer.camera.setView = vi.fn()

        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
        })

        mode.configure({duration: 1})
        captureCameraState(mode)
        cameraOwners.push(mode)

        await expect(mode.renderReplayExportFrame({
            frame: {
                frameTimeMs: 500,
            },
            phase: {
                kind:        'replay',
                slot:        'replay',
                progress:    0.5,
                localMillis: 500,
            },
        })).resolves.toBeTruthy()

        expect(globalThis.lgs.viewer.camera.setView).toHaveBeenCalledWith(expect.objectContaining({
            orientation: expect.objectContaining({
                up: expect.objectContaining({
                    x: expect.any(Number),
                    y: expect.any(Number),
                    z: expect.any(Number),
                }),
            }),
        }))
    })

    it('keeps the replay trace visible on the final export scene frame after stop clips', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        journey.visible = false
        journey.updateVisibility = vi.fn(visible => {
            journey.visible = visible
        })
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })

        mode.configure({duration: 1})
        renderer.update.mockClear()
        renderer.clear.mockClear()

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'zoom-out', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 1,
                localMillis: 1000,
                isFinalSceneFrame: true,
            },
        })

        expect(renderer.update.mock.calls).toEqual(expect.arrayContaining([
            [expect.objectContaining({
            hideCursor:           true,
            hideRemainingTrace:   true,
            completedTraceMode:   'stop-dynamic',
            })],
        ]))
        expect(renderer.clear).not.toHaveBeenCalled()
        expect(journey.visible).toBe(false)
        expect(journey.updateVisibility).not.toHaveBeenCalled()
    })


    it('prepares the replay renderer for Replay export even when playback is not already configured', async () => {
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130]],
            }),
        ])
        installReplayGlobals(journey)

        const renderer = {
            clear:      vi.fn(),
            show:       vi.fn(),
            update:     vi.fn(),
            hideCursor: vi.fn(),
        }
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
            renderer,
        })

        await mode.preparePlaybackSceneForExport({
            journey,
            progress: 0,
        })

        expect(renderer.show).toHaveBeenCalledWith(expect.objectContaining({
            sampler: expect.objectContaining({
                hasSamples: true,
            }),
        }))

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'landing', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 0,
                localMillis: 0,
            },
        })

        expect(renderer.update).toHaveBeenLastCalledWith(expect.objectContaining({
            forceGeometry:        true,
            freezeDynamic:        false,
            hideRemainingTrace:   true,
            staticCompletedTrace: false,
            completedTraceMode:   'stop-dynamic',
        }))
    })

    it('renders a visible completed trace on export stop clips after export preparation', async () => {
        const dataSources = makeDataSources()
        const journey = makeJourney([
            makeTrack({
                slug:        'track#journey#gpx#main',
                coordinates: [[2, 48, 120], [2.001, 48.001, 130], [2.002, 48.002, 140]],
            }),
        ])
        installReplayGlobals(journey, {dataSources})
        const mode = new JourneyReplayMode({
            controller: new JourneyReplayPlaybackController({
                requestFrame: () => 1,
                cancelFrame:  () => {},
                now:          () => 0,
            }),
        })

        await mode.preparePlaybackSceneForExport({
            journey,
            progress: 0,
        })
        await Promise.resolve()

        await mode.renderReplayExportFrame({
            phase: {
                kind: REPLAY_CLIP_SLOT_STOP,
                slot: REPLAY_CLIP_SLOT_STOP,
                clip: {clipId: 'landing', params: {duration: 1}},
                anchorProgress: 1,
                localProgress: 0,
                localMillis: 0,
            },
        })

        expect(visibleTraceEntities(dataSources)
            .some(entity => String(entity.id).includes('#completed#'))).toBe(true)
        expect(visibleTraceEntities(dataSources)
            .some(entity => String(entity.id).includes('#remaining#'))).toBe(false)
    })
})
