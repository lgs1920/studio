/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-settings.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { REPLAY_DRAWER }                                           from '@Core/constants'
import { createJourneyReplayClipInstance }                                from '@Core/ui/replay/JourneyReplayClips'
import {
    replayAngularDelta, replayCameraFrameLeadSeconds, replayCameraHeadingWithHysteresis,
    replayCameraRangeFromPitch, replayCameraRecenterDuration, replayFrameLeadSeconds, replayCameraRecenterHeight,
    replayCameraRecenterHorizontalDistance, replayHeadingEasingFactor, replayHeadingFromLocalAxisAngle,
    replayIsWindowPointOutsideToleranceZone, replayPitchLookaheadFactor, JourneyReplayMode, replayTargetSampleForClip,
    replayToleranceZoneBounds, replayCenteredZone, replayRuntimeTrackingSettings, replayAdaptiveTrackingTiming,
    replayDynamicTargetPointInZone,
}                                                                      from '@Core/ui/replay/JourneyReplayMode'
import {replayCameraHeadingForAngle} from '@Core/ui/replay/JourneyReplayCameraMath'
import {
    REPLAY_SCOPE_ALL_TRACKS, REPLAY_SCOPE_CURRENT_TRACK, REPLAY_SCOPE_VISIBLE_TRACKS, JourneyReplayPathSampler,
}                                                                      from '@Core/ui/replay/JourneyReplayPathSampler'
import {
    REPLAY_EVENT_END, REPLAY_EVENT_START, REPLAY_EVENT_STOP, REPLAY_EVENT_UPDATE,
    JourneyReplayPlaybackController,
}                                                                      from '@Core/ui/replay/JourneyReplayPlaybackController'
import {
    defaultJourneyReplaySettings, REPLAY_CAMERA_ALTITUDE_CONSTANT, REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET,
    REPLAY_CAMERA_PRESET_DEFAULT, REPLAY_CAMERA_PRESET_ULTRA_SMOOTH,
    REPLAY_READINESS_POLICY_ADAPTIVE, REPLAY_READINESS_POLICY_OFF,
    REPLAY_EFFECT_GLOW, REPLAY_EFFECT_NEON, REPLAY_EFFECT_NONE,
    REPLAY_MARKER_MODE_HYSTERESIS, REPLAY_MARKER_MODE_NAVIGATION, REPLAY_MARKER_MODE_TRACE,
    ensureJourneyReplaySettings, getJourneyReplayCameraPresetKey, getJourneyReplaySettings,
    normalizeJourneyReplayCamera, normalizeJourneyReplayMarker, normalizeJourneyReplayNightSettings,
    normalizeJourneyReplayReadiness, normalizeJourneyReplaySettings,
}                                                                      from '@Core/ui/replay/JourneyReplayProgressionStyle'
import { gpx }                                                         from '@tmcw/togeojson'
import { applyGpxStyleExtensionProperties, extractLgsTrackProperties } from '@Utils/JourneyGpxUtils'
import { Cartesian3, Cartographic, Matrix4, Math as CesiumMath, Transforms } from 'cesium'
import { proxy }                                                       from 'valtio'
import { describe, expect, it, vi }                                    from 'vitest'

vi.mock('@Components/Toast', () => ({
    LGS_ERROR_TOAST:       'danger',
    LGS_INFORMATION_TOAST: 'primary',
    LGS_SUCCESS_TOAST:     'success',
    LGS_TOAST_DURATION:    5000,
    LGS_WARNING_TOAST:     'warning',
    showToast:             vi.fn(),
}))


import {makeJourney, makeTrack} from './replay-phase1-fixtures'

describe('replay settings normalization', () => {
    it('normalizes Journey-owned Night Replay intensity and diameter settings', () => {
        expect(normalizeJourneyReplayNightSettings()).toEqual({
            lightingMode: 'auto',
            departureTimestamp: null,
            intensity: 60,
            beamIntensity: 100,
            beamDiameterMeters: 300,
            traceBrightness: 60,
            moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
        })
        expect(normalizeJourneyReplayNightSettings({
            enabled: true,
            intensity: -5,
            beamIntensity: 124,
            beamDiameterMeters: 8,
        })).toEqual({
            lightingMode: 'auto',
            departureTimestamp: null,
            intensity: 0,
            beamIntensity: 100,
            beamDiameterMeters: 10,
            traceBrightness: 60,
            moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
        })
        expect(normalizeJourneyReplayNightSettings({
            enabled: true,
            intensity: 44.6,
            beamIntensity: 72.2,
            beamDiameterMeters: 253,
        })).toEqual({
            lightingMode: 'auto',
            departureTimestamp: null,
            intensity: 45,
            beamIntensity: 72,
            beamDiameterMeters: 250,
            traceBrightness: 60,
            moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
        })
        expect(normalizeJourneyReplayNightSettings({beamDiameterMeters: 540}).beamDiameterMeters).toBe(500)
    })

    it('normalizes the Fixed mode and Replay departure override on the Journey', () => {
        const departureTimestamp = Date.parse('2026-03-29T00:30:00.000Z')

        expect(normalizeJourneyReplayNightSettings({
            lightingMode: 'fixed',
            departureTimestamp,
        })).toEqual({
            lightingMode: 'fixed',
            departureTimestamp,
            intensity: 60,
            beamIntensity: 100,
            beamDiameterMeters: 300,
            traceBrightness: 60,
            moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
        })
    })

    it('normalizes persisted timeline view settings', () => {
        expect(defaultJourneyReplaySettings().timeline).toBeUndefined()
        expect(normalizeJourneyReplaySettings({
            timeline: {
                zoomPercent: 180,
                verticalScrollTop: 96,
                currentTimeMillis: -1,
            },
        }).timeline).toEqual({
            zoomPercent: 180,
            verticalScrollTop: 96,
            currentTimeMillis: 0,
        })
    })

    it('normalizes per-mode camera-positioning visibility preferences', () => {
        expect(normalizeJourneyReplaySettings({
            cameraPositioningVisibility: {basic: false, expert: true, invalid: 'false'},
        }).cameraPositioningVisibility).toEqual({basic: false, expert: true})
        expect(normalizeJourneyReplaySettings({cameraPositioningVisibility: {basic: 'false'}}))
            .not.toHaveProperty('cameraPositioningVisibility')
    })

    it('normalizes the shared replay effect mode without a separate effect opacity', () => {
        expect(defaultJourneyReplaySettings().progression.effect).toEqual({
            mode: REPLAY_EFFECT_NONE,
        })

        expect(normalizeJourneyReplaySettings({
            progression: {
                effect: {
                    mode: REPLAY_EFFECT_GLOW,
                    opacity: 2,
                },
            },
        }).progression.effect).toEqual({
                                           mode: REPLAY_EFFECT_GLOW,
                                       })

        expect(normalizeJourneyReplaySettings({
            progression: {
                effect: {
                    mode:    REPLAY_EFFECT_NEON,
                    opacity: -1,
                },
            },
        }).progression.effect).toEqual({
                                           mode: REPLAY_EFFECT_NEON,
                                       })

        expect(normalizeJourneyReplaySettings({
            progression: {
                effect: {
                    mode:    'invalid',
                    opacity: 0.4,
                },
            },
        }).progression.effect).toEqual({
                                           mode: REPLAY_EFFECT_NONE,
                                       })
    })

    it('maps the legacy centered marker mode to hysteresis', () => {
        expect(normalizeJourneyReplayMarker({mode: 'centered'}).mode).toBe(REPLAY_MARKER_MODE_HYSTERESIS)
    })

    it('keeps supported marker tracking modes', () => {
        expect(normalizeJourneyReplayMarker({mode: REPLAY_MARKER_MODE_TRACE}).mode).toBe(REPLAY_MARKER_MODE_TRACE)
        expect(normalizeJourneyReplayMarker({mode: REPLAY_MARKER_MODE_NAVIGATION}).mode).toBe(REPLAY_MARKER_MODE_NAVIGATION)
        expect(normalizeJourneyReplayMarker({mode: REPLAY_MARKER_MODE_HYSTERESIS}).mode).toBe(REPLAY_MARKER_MODE_HYSTERESIS)
    })

    it('preserves an editable marker position when normalizing marker settings', () => {
        const marker = normalizeJourneyReplayMarker({
            mode: REPLAY_MARKER_MODE_NAVIGATION,
            position: {
                longitude: '2.123456',
                latitude:  48.765432,
                altitude:  321,
            },
        })

        expect(marker.position).toEqual({
            longitude: 2.123456,
            latitude:  48.765432,
            altitude:  321,
        })
    })

    it('normalizes a single route-relative camera angle and migrates legacy positions', () => {
        expect(normalizeJourneyReplayCamera({}).cameraAngle).toBe(180)
        expect(normalizeJourneyReplayCamera({positionMode: 'behind', headingOffset: 0}).cameraAngle).toBe(180)
        expect(normalizeJourneyReplayCamera({positionMode: 'ahead', headingOffset: 0}).cameraAngle).toBe(0)
        expect(normalizeJourneyReplayCamera({positionMode: 'behind', headingOffset: 15}).cameraAngle).toBe(-165)
        expect(normalizeJourneyReplayCamera({cameraAngle: 90, positionMode: 'behind'}).cameraAngle).toBe(90)
    })

    it('normalizes pitch, altitude, and a complete camera-angle rotation', () => {
        const camera = normalizeJourneyReplayCamera({
            altitudeMode: 'constant',
            altitude:     1500,
            cameraAngle: 240,
            pitch:        -50,
        })

        expect(camera.altitude).toBe(1500)
        expect(camera.cameraAngle).toBe(-120)
        expect(camera.pitch).toBe(-50)
        expect(camera.positionMode).toBeUndefined()
    })

    it('normalizes camera altitude as a single persisted value', () => {
        const camera = normalizeJourneyReplayCamera({
            altitudeMode: 'ground-offset',
            altitude:     1500,
            groundOffset: 800,
        })

        expect(camera.altitude).toBe(1500)
        expect(camera.altitudeMode).toBe('ground-offset')
        expect(camera.groundOffset).toBeUndefined()
    })

    it('keeps Replay pose values Journey-owned while retaining other global camera settings', () => {
        vi.stubGlobal('lgs', {
            settings: {
                ui: {
                    replay: {
                        duration: 42,
                        preparationHeaderPosition: 'bottom',
                        camera: {altitude: 900, pitch: -25, cameraAngle: 70, driftSensitivity: 0.4},
                        basic: {
                            duration: 20,
                            camera: {altitude: 800, pitch: -35, cameraAngle: -45, canRoll: false},
                        },
                    },
                },
            },
        })

        try {
            const settings = ensureJourneyReplaySettings()
            expect(settings.duration).toBe(42)
            expect(settings.preparationHeaderPosition).toBe('bottom')
            expect(settings.basic.duration).toBe(20)
            expect(settings.camera).not.toHaveProperty('altitude')
            expect(settings.camera).not.toHaveProperty('pitch')
            expect(settings.camera).toMatchObject({cameraAngle: 0, driftSensitivity: 0.4})
            expect(settings.basic.camera).not.toHaveProperty('altitude')
            expect(settings.basic.camera).not.toHaveProperty('pitch')
            expect(settings.basic.camera).toMatchObject({cameraAngle: 0, canRoll: false})
            expect(defaultJourneyReplaySettings().camera.cameraAngle).toBe(0)
        }
        finally {
            vi.unstubAllGlobals()
        }
    })

    it('normalizes camera motion sensitivities and preserves the current default response', () => {
        const defaults = normalizeJourneyReplayCamera({})
        const camera = normalizeJourneyReplayCamera({
            driftSensitivity:           -1,
            rollSensitivity:            0.35,
            pitchCorrectionSensitivity: 2,
        })

        expect(defaults.driftSensitivity).toBe(1)
        expect(defaults.rollSensitivity).toBe(1)
        expect(defaults.pitchCorrectionSensitivity).toBe(1)
        expect(camera.driftSensitivity).toBe(0)
        expect(camera.rollSensitivity).toBe(0.35)
        expect(camera.pitchCorrectionSensitivity).toBe(1)
    })

    it('normalizes tile readiness policy and camera preloading settings', () => {
        expect(defaultJourneyReplaySettings().readiness).toMatchObject({
                                                                       enabled: true,
                                                                       policy: REPLAY_READINESS_POLICY_ADAPTIVE,
                                                                       prewarmEnabled: true,
                                                                   })
        expect(normalizeJourneyReplayReadiness({
                                                   enabled: false,
                                                   policy: 'invalid',
                                                   movingTimeoutMs: 99999,
                                               })).toMatchObject({
                                                                        enabled: false,
                                                                        policy: REPLAY_READINESS_POLICY_ADAPTIVE,
                                                                        movingTimeoutMs: 5000,
                                                                    })
        expect(normalizeJourneyReplayReadiness({policy: REPLAY_READINESS_POLICY_OFF}).policy)
            .toBe(REPLAY_READINESS_POLICY_OFF)
        expect(normalizeJourneyReplayCamera({
                                               playback: {
                                                   tilePreloadHorizonMs: 99999,
                                               },
                                           }).playback.tilePreloadHorizonMs).toBe(3000)
    })

    it('forces Basic Replay camera, hidden-track, and tile-readiness settings', () => {
        const previousLgs = globalThis.lgs
        globalThis.lgs = {
            settings: {
                ui: {
                    replay: {
                        userMode: 'basic',
                        basic: {
                            includeHiddenTracks: true,
                            readiness: {enabled: true, prewarmEnabled: true},
                            camera: {canDrift: true, canRoll: true},
                        },
                    },
                },
            },
        }

        try {
            expect(getJourneyReplaySettings()).toMatchObject({
                includeHiddenTracks: false,
                readiness: {enabled: false, prewarmEnabled: false},
                camera: {canDrift: false, canRoll: false},
            })
        } finally {
            if (previousLgs === undefined) {
                delete globalThis.lgs
            } else {
                globalThis.lgs = previousLgs
            }
        }
    })

    it('resolves the same Journey-owned Night Replay settings in Basic and Expert modes', () => {
        const previousLgs = globalThis.lgs
        const journey = {
            replay: {
                nightReplay: {
                    intensity: 72,
                    beamIntensity: 88,
                    beamDiameterMeters: 420,
                },
            },
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'basic'}}},
            stores: {replay: {}},
        }

        try {
            expect(getJourneyReplaySettings({journey}).nightReplay).toEqual({
                lightingMode: 'auto',
                departureTimestamp: null,
                intensity: 72,
                beamIntensity: 88,
                beamDiameterMeters: 420,
                traceBrightness: 60,
                moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
            })

            globalThis.lgs.settings.ui.replay.userMode = 'expert'

            expect(getJourneyReplaySettings({journey}).nightReplay).toEqual({
                lightingMode: 'auto',
                departureTimestamp: null,
                intensity: 72,
                beamIntensity: 88,
                beamDiameterMeters: 420,
                traceBrightness: 60,
                moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
            })
        }
        finally {
            if (previousLgs === undefined) {
                delete globalThis.lgs
            }
            else {
                globalThis.lgs = previousLgs
            }
        }
    })

    it('keeps a default tolerance zone aligned to the window and clamps custom rectangles', () => {
        const camera = normalizeJourneyReplayCamera({})
        expect(camera.hysteresis.zone).toEqual({
                                                   top:    0,
                                                   left:   0,
                                                   width:  1,
                                                   height: 1,
                                               })
        expect(camera.hysteresis.marginRatio).toBeCloseTo(0.12, 6)
        expect(camera.hysteresis.easing).toBeCloseTo(0.18, 6)
        expect(getJourneyReplayCameraPresetKey(camera)).toBe(REPLAY_CAMERA_PRESET_DEFAULT)

        const bounds = replayToleranceZoneBounds({
                                                         top:    0.15,
                                                         left:   0.1,
                                                         width:  0.5,
                                                         height: 0.3,
                                                     })
        expect(bounds.top).toBeCloseTo(0.15, 6)
        expect(bounds.left).toBeCloseTo(0.1, 6)
        expect(bounds.right).toBeCloseTo(0.6, 6)
        expect(bounds.bottom).toBeCloseTo(0.45, 6)
    })

    it('normalizes the hide other journeys switch as a boolean', () => {
        expect(defaultJourneyReplaySettings().hideOtherJourneys).toBe(true)
        expect(normalizeJourneyReplaySettings({hideOtherJourneys: true}).hideOtherJourneys).toBe(true)
        expect(normalizeJourneyReplaySettings({hideOtherJourneys: 0}).hideOtherJourneys).toBe(false)
    })

    it('normalizes the nearby poi distance and keeps a sane default', () => {
        expect(defaultJourneyReplaySettings().poiDistance).toBe(10000)
        expect(normalizeJourneyReplaySettings({poiDistance: 2500}).poiDistance).toBe(2500)
        expect(normalizeJourneyReplaySettings({poiDistance: 0}).poiDistance).toBe(1)
    })

    it('recognizes the ultra smooth camera preset and increases recenter duration with easing', () => {
        expect(getJourneyReplayCameraPresetKey({
            hysteresis: {
                marginRatio:   0.2,
                easing:        0.3,
            },
        })).toBe(REPLAY_CAMERA_PRESET_ULTRA_SMOOTH)

        expect(getJourneyReplayCameraPresetKey({
            hysteresis: {
                marginRatio:   0.2,
                easing:        0.31,
            },
        })).not.toBe(REPLAY_CAMERA_PRESET_ULTRA_SMOOTH)

        expect(replayCameraRecenterDuration(0.3)).toBeGreaterThan(replayCameraRecenterDuration(0.18))
    })

    it('detects tolerance exits from Cesium window coordinates', () => {
        const zone = {
            top:    0.25,
            left:   0.25,
            width:  0.5,
            height: 0.5,
        }
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  {x: 500, y: 500},
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(false)
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  {x: 750, y: 500},
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(true)
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  {x: 760, y: 500},
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(true)
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  null,
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(true)
    })

    it('builds runtime-only centered tracking zones for navigation and dynamic camera modes', () => {
        expect(replayCenteredZone(0.3, 0.3)).toEqual({
                                                         top:    0.35,
                                                         left:   0.35,
                                                         width:  0.3,
                                                         height: 0.3,
                                                     })

        const tracking = replayRuntimeTrackingSettings()
        expect(tracking.navigation.triggerZone).toEqual({
                                                            top:    0.35,
                                                            left:   0.35,
                                                            width:  0.3,
                                                            height: 0.3,
                                                        })
        expect(tracking.dynamic.triggerZone.top).toBeCloseTo(0.125, 6)
        expect(tracking.dynamic.triggerZone.left).toBeCloseTo(0.125, 6)
        expect(tracking.dynamic.triggerZone.width).toBeCloseTo(0.75, 6)
        expect(tracking.dynamic.triggerZone.height).toBeCloseTo(0.75, 6)
        expect(tracking.dynamic.targetZone).toEqual({
                                                       top:    0.35,
                                                       left:   0.35,
                                                       width:  0.3,
                                                       height: 0.3,
                                                   })
    })

    it('reduces the navigation ratio from 30 to 22 percent on narrow crops', () => {
        const horizontalZone = replayRuntimeTrackingSettings({}, {width: 1920, height: 1080}).navigation.triggerZone
        expect(horizontalZone.width).toBeCloseTo(0.22, 6)
        expect(horizontalZone.height).toBeCloseTo(0.22, 6)

        const verticalZone = replayRuntimeTrackingSettings({}, {width: 1080, height: 1920}).navigation.triggerZone
        expect(verticalZone.width).toBeCloseTo(0.22, 6)
        expect(verticalZone.height).toBeCloseTo(0.22, 6)
        expect(verticalZone.width * 1080).toBeCloseTo(237.6, 6)
        expect(verticalZone.height * 1920).toBeCloseTo(422.4, 6)
    })

    it('keeps dynamic Z2 proportional to both viewport dimensions', () => {
        const targetZone = replayRuntimeTrackingSettings({}, {width: 1920, height: 1080}).dynamic.targetZone

        expect(targetZone.width).toBeCloseTo(0.3, 6)
        expect(targetZone.height).toBeCloseTo(0.3, 6)
        expect(targetZone.width * 1080).toBeCloseTo(324, 6)
        expect(targetZone.height * 1920).toBeCloseTo(576, 6)
    })

    it('adapts short replay zones with explicit renderer-independent floors', () => {
        const viewport = {width: 1920, height: 1080}
        const longTracking = replayRuntimeTrackingSettings({}, viewport, {
            durationSeconds: 60,
            elapsedSeconds: 0,
            transitionSeconds: 2,
            frameIntervalMs: 1000 / 30,
        })
        const shortTracking = replayRuntimeTrackingSettings({}, viewport, {
            durationSeconds: 1,
            elapsedSeconds: 0,
            transitionSeconds: 2,
            frameIntervalMs: 1000 / 15,
        })
        const shortNavigationBounds = replayToleranceZoneBounds(shortTracking.navigation.triggerZone)
        const shortDynamicBounds = replayToleranceZoneBounds(shortTracking.dynamic.triggerZone)
        const shortTargetBounds = replayToleranceZoneBounds(shortTracking.dynamic.targetZone)

        expect(longTracking.timing.adaptationRatio).toBe(0)
        expect(shortTracking.timing.adaptationRatio).toBe(1)
        expect(shortNavigationBounds.right - shortNavigationBounds.left).toBeCloseTo(0.05, 6)
        expect(shortDynamicBounds.right - shortDynamicBounds.left).toBeCloseTo(0.3, 6)
        expect(shortTargetBounds.right - shortTargetBounds.left).toBeCloseTo(0.3, 6)
        expect(shortTargetBounds.left).toBeGreaterThanOrEqual(shortDynamicBounds.left)
        expect(shortTargetBounds.right).toBeLessThanOrEqual(shortDynamicBounds.right)
        expect(shortTargetBounds.top).toBeGreaterThanOrEqual(shortDynamicBounds.top)
        expect(shortTargetBounds.bottom).toBeLessThanOrEqual(shortDynamicBounds.bottom)
        expect(shortTracking.timing.minimumZoneRatios).toEqual({
                                                                      navigationZ1: 0.05,
                                                                      dynamicZ1:     0.3,
                                                                      dynamicZ2:     0.3,
                                                                  })
    })

    it('accounts for remaining time, output cadence and playback rate', () => {
        const start = replayAdaptiveTrackingTiming({
                                                        durationSeconds: 20,
                                                        elapsedSeconds: 0,
                                                        transitionSeconds: 2,
                                                        frameIntervalMs: 1000 / 60,
                                                    })
        const late = replayAdaptiveTrackingTiming({
                                                       durationSeconds: 20,
                                                       elapsedSeconds: 19,
                                                       transitionSeconds: 2,
                                                       frameIntervalMs: 1000 / 15,
                                                       playbackRate:    2,
                                                   })

        expect(late.adaptationRatio).toBeGreaterThan(start.adaptationRatio)
        expect(late.minimumTransitionSeconds).toBeLessThan(start.minimumTransitionSeconds)
        expect(late.frameLeadSeconds).toBeGreaterThan(start.frameLeadSeconds)
        expect(late.effectiveTransitionSeconds).toBeGreaterThan(start.effectiveTransitionSeconds)
    })

    it('adds one frame of temporal lead according to the capture FPS', () => {
        expect(replayFrameLeadSeconds({fps: 15})).toBeCloseTo(1 / 15, 6)
        expect(replayFrameLeadSeconds({fps: 60})).toBeCloseTo(1 / 60, 6)
        expect(replayFrameLeadSeconds({fps: 15, frameIntervalMs: 1000 / 60})).toBeCloseTo(1 / 60, 6)
    })

    it('uses interactive playback and export cadence defaults when no output interval is available', () => {
        expect(replayCameraFrameLeadSeconds({renderMode: 'interactive'})).toBeCloseTo(1 / 15, 6)
        expect(replayCameraFrameLeadSeconds({renderMode: 'export'})).toBeCloseTo(1 / 60, 6)
        expect(replayCameraFrameLeadSeconds({renderMode: 'interactive', frameIntervalMs: 1000 / 60}))
            .toBeCloseTo(1 / 60, 6)
    })

    it('increases look-ahead for grazing camera pitches', () => {
        expect(replayPitchLookaheadFactor(CesiumMath.toRadians(-5))).toBeCloseTo(2.2, 6)
        expect(replayPitchLookaheadFactor(CesiumMath.toRadians(-35))).toBeCloseTo(1, 6)
        expect(replayPitchLookaheadFactor(CesiumMath.toRadians(-65))).toBeCloseTo(1, 6)
    })

    it('places dynamic target inside Z2 opposite to screen movement direction', () => {
        const target = replayDynamicTargetPointInZone({
                                                          currentPoint:   {x: 500, y: 500},
                                                          predictedPoint: {x: 700, y: 500},
                                                          viewportWidth:  1000,
                                                          viewportHeight: 1000,
                                                          zone:           replayCenteredZone(0.3, 0.3),
                                                      })

        expect(target.x).toBeLessThan(500)
        expect(target.x).toBeGreaterThanOrEqual(350)
        expect(target.y).toBeCloseTo(500, 6)
    })

    it('treats dynamic Z1 as the hard trigger zone instead of the inner safe zone', () => {
        const zone = replayCenteredZone(0.5, 0.5)
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  {x: 400, y: 500},
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(false)
        expect(replayIsWindowPointOutsideToleranceZone({
                                                               point:  {x: 100, y: 500},
                                                               width:  1000,
                                                               height: 1000,
                                                               zone,
                                                           })).toBe(true)
    })

    it('keeps the camera farther from the anchor when pitch is not top-down', () => {
        expect(replayCameraRangeFromPitch(1200, -Math.PI / 2)).toBeCloseTo(1200, 6)
        expect(replayCameraRangeFromPitch(1200, -Math.PI / 4)).toBeCloseTo(1697.056, 3)
    })

    it('keeps the current camera height when recentering', () => {
        expect(replayCameraRecenterHeight(840, 1200)).toBe(840)
        expect(replayCameraRecenterHeight(null, 1200)).toBe(1200)
    })

    it('keeps the recentering pitch by moving horizontally instead of changing height', () => {
        expect(replayCameraRecenterHorizontalDistance({
                                                              cameraHeight: 1000,
                                                              targetHeight: 0,
                                                              pitchRadians: -Math.PI / 4,
                                                          })).toBeCloseTo(1000, 6)
        expect(replayCameraRecenterHorizontalDistance({
                                                              cameraHeight: 1000,
                                                              targetHeight: 500,
                                                              pitchRadians: -Math.PI / 4,
                                                          })).toBeCloseTo(500, 6)
        expect(replayCameraRecenterHorizontalDistance({
                                                              cameraHeight:  1000,
                                                              targetHeight:  0,
                                                              pitchRadians:  0,
                                                              fallbackRange: 750,
                                                          })).toBe(750)
    })

    it('converts local trace axis angles to Cesium headings', () => {
        expect(replayHeadingFromLocalAxisAngle(0)).toBeCloseTo(Math.PI / 2, 6)
        expect(replayHeadingFromLocalAxisAngle(Math.PI / 2)).toBeCloseTo(0, 6)
    })

    it('points the camera back toward the trace from its configured azimuth', () => {
        expect(replayCameraHeadingForAngle({axisHeading: 0.75, cameraAngle: 180}))
            .toBeCloseTo(0.75, 6)
        expect(replayCameraHeadingForAngle({axisHeading: 0.75, cameraAngle: 90}))
            .toBeCloseTo(0.75 + (Math.PI * 1.5), 6)
        expect(replayCameraHeadingForAngle({axisHeading: 0.75, cameraAngle: 0}))
            .toBeCloseTo(0.75 + Math.PI, 6)
    })

    it('keeps the last heading when the requested change stays within hysteresis', () => {
        expect(replayAngularDelta(0, 0.01)).toBeCloseTo(0.01, 6)
        expect(replayAngularDelta(Math.PI - 0.01, -Math.PI + 0.01)).toBeCloseTo(0.02, 6)
        expect(replayCameraHeadingWithHysteresis({
            previousHeading: 0,
            nextHeading:     0.05,
            threshold:       0.1,
        })).toBeCloseTo(0, 6)
        expect(replayCameraHeadingWithHysteresis({
            previousHeading: 0,
            nextHeading:     0.2,
            threshold:       0.1,
        })).toBeCloseTo(0.2, 6)
    })

    it('eases large heading changes more than small ones', () => {
        const smallTurn = replayHeadingEasingFactor({
            previousHeading: 0,
            nextHeading:     0.08,
            easing:          0.14,
        })
        const largeTurn = replayHeadingEasingFactor({
            previousHeading: 0,
            nextHeading:     Math.PI * 0.75,
            easing:          0.14,
        })

        expect(smallTurn).toBeGreaterThan(largeTurn)
        expect(largeTurn).toBeGreaterThanOrEqual(0.04)
        expect(smallTurn).toBeLessThanOrEqual(0.22)
    })

    it('reduces the heading response when easing increases', () => {
        const lowEasing = replayHeadingEasingFactor({
            previousHeading: 0,
            nextHeading:     Math.PI / 2,
            easing:          0.05,
        })
        const highEasing = replayHeadingEasingFactor({
            previousHeading: 0,
            nextHeading:     Math.PI / 2,
            easing:          0.45,
        })

        expect(highEasing).toBeLessThan(lowEasing)
    })
})
