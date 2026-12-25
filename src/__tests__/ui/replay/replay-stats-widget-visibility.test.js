/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-stats-widget-visibility.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-02
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    isVideoWidgetEditorPhase,
    resolveReplayExportFrameState,
    resolveReplayTimelineWidgetVisibility,
    resolveReplayVisibilityState,
    resolveReplayVideoProfileWidgetVisibility,
    resolveReplayVideoStatsWidgetVisibility,
    resolveVideoOverlayVisibility,
    shouldRenderVideoBoardWidget,
    shouldShowDynamicStatsWidget,
    shouldShowJourneyStatsWidget,
    shouldShowVideoStatsWidget,
} from '@Core/ui/replay/ReplayOverlayResolver'
import { buildDynamicJourneyReplayStatsMetrics } from '@Components/Stats/replayStatsWidgetUtils'
import { VIDEO_WIDGETS_BOARD } from '@Core/constants'
import { isWidgetAvailable } from '@Core/ui/widget-manager/widgetAvailability'
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { proxy } from 'valtio'

describe('replay stats widget visibility', () => {
    beforeEach(() => {
        globalThis.lgs = {
            theJourney: {
                slug: 'journey-a',
                hasElevation: true,
            },
            stores: {
                ui: {
                    video: proxy({
                        editing: true,
                        preRecording: false,
                        recording: false,
                        finalizing: false,
                        snapshot: false,
                    }),
                },
                replay: proxy({
                    recordingSync: true,
                    playing:       true,
                    paused:        false,
                    progress:      0.4,
                    durationMillis: 10000,
                    elapsedMillis:  4000,
                    direction:     1,
                    clipSequenceActive: false,
                    sample: {
                        distanceFromStart: 120,
                        remainingDistance:  80,
                        altitude:           1337,
                        height:             1337,
                        cumulativeElevationGain: 87,
                    },
                }),
            },
            settings: {
                ui: {
                    replay: {
                        clips: {
                            start: [],
                            stop:  [],
                        },
                    },
                },
            },
        }
    })

    afterEach(() => {
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('shows the dynamic stats widget while the replay is active and not near the end', () => {
        expect(shouldShowDynamicStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
    })

    it('uses the replay setting when the runtime store has not synced yet', () => {
        globalThis.lgs.stores.replay.recordingSync = false
        globalThis.lgs.settings.ui.replay.recordingSync = true

        expect(shouldShowDynamicStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
    })

    it('shows Basic Dynamic Stats without a timeline like Profile', () => {
        const widgetId = 'dynamic-stats-widget#basic-replay'
        const replay = {
            recordingSync: false,
            basicPreparationActive: true,
            dynamicFrameState: {
                active: true,
                frameTimeMs: 2000,
                phase: {kind: 'replay', slot: 'replay'},
            },
        }
        Object.assign(globalThis.lgs.stores.ui.video, {
            editing: false,
            exporting: true,
            preRecording: false,
        })

        expect(resolveReplayVideoStatsWidgetVisibility({mode: 'dynamic', widgetId, replay})).toBe(true)
        expect(resolveReplayVideoProfileWidgetVisibility({replay})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId, replay})).toBe(true)
    })

    it('keeps Basic Dynamic Stats visible through the Record end phase like Profile', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        const replay = {
            recordingSync: false,
            basicPreparationActive: true,
            active: true,
            clipSequenceActive: true,
            replayFramePhase: {kind: 'post-replay', slot: 'post-replay'},
        }
        const widgetId = 'dynamic-stats-widget#basic-replay'

        expect(resolveReplayVideoStatsWidgetVisibility({mode: 'dynamic', widgetId, replay})).toBe(true)
        expect(resolveReplayTimelineWidgetVisibility({widgetId: 'profile-widget#basic-replay', replay})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId, replay})).toBe(true)
    })

    it('ignores a saved Expert timeline when resolving Basic widget visibility during Record', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        const replay = {
            recordingSync: false,
            basicPreparationActive: true,
            preparationTimeline: {
                widgetManifest: ['dynamic-stats-widget#expert-replay'],
                tracks: [],
            },
            dynamicFrameState: {
                active: true,
                frameTimeMs: 2000,
                phase: {kind: 'post-replay', slot: 'post-replay'},
            },
            clipSequenceActive: true,
        }
        const widgetId = 'dynamic-stats-widget#basic-replay'

        expect(resolveReplayTimelineWidgetVisibility({widgetId, replay})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId, replay})).toBe(true)
    })

    it('does not use a sibling widget row for a removed concrete instance', () => {
        globalThis.lgs.stores.replay.preparationTimeline = {
            tracks: [{
                id: 'dynamic-stats-widget#visible',
                widgetId: 'dynamic-stats-widget#visible',
                visible: true,
                clips: [{start: 0, end: 10, visible: true}],
            }],
            widgetManifest: ['dynamic-stats-widget#removed', 'dynamic-stats-widget#visible'],
            timeline: {durationMillis: 10_000, currentTimeMillis: 4_000},
        }

        expect(resolveReplayTimelineWidgetVisibility({
            widgetId: 'dynamic-stats-widget#removed',
            replay: globalThis.lgs.stores.replay,
        })).toBe(false)
    })

    it('shows both stats widgets through the final replay frames', () => {
        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'replay',
            slot: 'replay',
            replayFrameIndex: 8,
            replayFrameCount: 10,
            isLastTwoReplayFrames: true,
        }

        expect(shouldShowDynamicStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
        expect(shouldShowJourneyStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
    })

    it('shows journey stats throughout the replay phase', () => {
        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'replay',
            slot: 'replay',
            replayFrameIndex: 8,
            replayFrameCount: 10,
            isLastTwoReplayFrames: true,
        }
        expect(shouldShowJourneyStatsWidget(globalThis.lgs.stores.replay)).toBe(true)

        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'replay',
            slot: 'replay',
            replayFrameIndex: 7,
            replayFrameCount: 10,
            isLastTwoReplayFrames: false,
        }
        expect(shouldShowJourneyStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
    })

    it('keeps the journey stats widget visible on the final replay frame', () => {
        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'replay',
            slot: 'replay',
            replayFrameIndex: 9,
            replayFrameCount: 10,
            isLastTwoReplayFrames: true,
        }

        expect(shouldShowJourneyStatsWidget(globalThis.lgs.stores.replay)).toBe(true)
    })

    it('builds live metrics from the replay sample', () => {
        const metrics = buildDynamicJourneyReplayStatsMetrics(globalThis.lgs.stores.replay)
        expect(metrics.distance).toBe(120)
        expect(metrics.positive.elevation).toBe(87)
        expect(metrics.hasElevation).toBe(true)
        expect(metrics.duration).toBe(4)
    })

    it('prefers an explicit live sample override for dynamic metrics', () => {
        const metrics = buildDynamicJourneyReplayStatsMetrics(
            globalThis.lgs.stores.replay,
            globalThis.lgs.theJourney,
            {
                distanceFromStart: 123,
                remainingDistance:  77,
                cumulativeElevationGain: 99,
                journeyElapsedMillis: 9876,
            },
        )

        expect(metrics.distance).toBe(123)
        expect(metrics.positive.elevation).toBe(99)
        expect(metrics.duration).toBeCloseTo(9.876)
    })

    it('keeps elevation visible at zero when the journey has elevation data', () => {
        globalThis.lgs.stores.replay.sample.cumulativeElevationGain = 0

        const metrics = buildDynamicJourneyReplayStatsMetrics(globalThis.lgs.stores.replay)
        expect(metrics.positive.elevation).toBe(0)
        expect(metrics.hasElevation).toBe(true)
    })

    it('hides elevation when the journey has no elevation data', () => {
        globalThis.lgs.theJourney.hasElevation = false

        const metrics = buildDynamicJourneyReplayStatsMetrics(globalThis.lgs.stores.replay)
        expect(metrics.hasElevation).toBe(false)
    })

    it('treats the video editor phase as mountable before recording starts', () => {
        expect(isVideoWidgetEditorPhase()).toBe(true)
        globalThis.lgs.stores.ui.video.preRecording = true
        expect(isVideoWidgetEditorPhase()).toBe(true)
        globalThis.lgs.stores.ui.video.exporting = true
        expect(isVideoWidgetEditorPhase()).toBe(false)
    })

    it('shows video widget content during Expert preview without entering recording preparation', () => {
        const video = lgs.stores.ui.video
        Object.assign(video, {editing: false, preRecording: false, replayExpertEditorActive: true})

        expect(isVideoWidgetEditorPhase()).toBe(true)
        expect(resolveReplayVideoStatsWidgetVisibility({mode: 'dynamic'})).toBe(true)
        expect(shouldRenderVideoBoardWidget({widgetsBoard: VIDEO_WIDGETS_BOARD, video})).toBe(true)
        video.exporting = true
        expect(isVideoWidgetEditorPhase()).toBe(false)
    })

    it('keeps mandatory video widgets mounted during Replay export', () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.preRecording = false
        globalThis.lgs.stores.ui.video.exporting = false
        globalThis.lgs.stores.replay.deferredExportPlan = {
            runtime: {
                status: 'exporting',
            },
        }

        expect(shouldRenderVideoBoardWidget({
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            video:        globalThis.lgs.stores.ui.video,
            replay:       globalThis.lgs.stores.replay,
        })).toBe(true)
    })

    it('keeps video widgets mountable from the exporting state before the export plan is published', () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.deferredExportPlan = null

        expect(shouldRenderVideoBoardWidget({
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            video:        globalThis.lgs.stores.ui.video,
            replay:       globalThis.lgs.stores.replay,
        })).toBe(true)
    })

    it('shows stats widgets during the video editor phase for placement', () => {
        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(true)
    })

    it('keeps dynamic stats visible while a Replay export frame is being rendered', () => {
        globalThis.lgs.stores.ui.video.finalizing = true
        globalThis.lgs.stores.replay.playing = false
        globalThis.lgs.stores.replay.deferredExportPlan = {
            runtime: {
                status: 'exporting',
                frameState: {
                    active: true,
                    playing: true,
                    paused: false,
                    progress: 0.4,
                    direction: 1,
                    durationMillis: 10000,
                    elapsedMillis: 4000,
                    sample: {
                        distanceFromStart: 333,
                        remainingDistance:  667,
                        cumulativeElevationGain: 44,
                        journeyElapsedMillis: 4000,
                        journeyDurationMillis: 10000,
                    },
                },
            },
        }

        expect(resolveReplayExportFrameState(globalThis.lgs.stores.replay)?.progress).toBe(0.4)
        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)

        const resolvedReplayState = resolveReplayVisibilityState({replay: globalThis.lgs.stores.replay})
        expect(resolvedReplayState.progress).toBe(0.4)
        expect(resolvedReplayState.sample.distanceFromStart).toBe(333)

        const metrics = buildDynamicJourneyReplayStatsMetrics(globalThis.lgs.stores.replay)
        expect(metrics.distance).toBe(333)
        expect(metrics.positive.elevation).toBe(44)
        expect(metrics.duration).toBe(4)
    })

    it('uses the shared dynamic replay frame state for live widget metrics', () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.playing = false
        globalThis.lgs.stores.replay.dynamicFrameState = {
            active: true,
            playing: true,
            paused: false,
            progress: 0.25,
            direction: 1,
            durationMillis: 10000,
            elapsedMillis: 2500,
            frameId: 10,
            source: 'controller',
            sample: {
                distanceFromStart: 222,
                remainingDistance:  778,
                cumulativeElevationGain: 66,
                journeyElapsedMillis: 2500,
                journeyDurationMillis: 10000,
            },
        }

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)

        const resolvedReplayState = resolveReplayVisibilityState({replay: globalThis.lgs.stores.replay})
        expect(resolvedReplayState.progress).toBe(0.25)
        expect(resolvedReplayState.sample.distanceFromStart).toBe(222)

        const metrics = buildDynamicJourneyReplayStatsMetrics(globalThis.lgs.stores.replay)
        expect(metrics.distance).toBe(222)
        expect(metrics.positive.elevation).toBe(66)
        expect(metrics.duration).toBe(2.5)
    })

    it('keeps both stats widgets visible on the final replay frame outside the editor phase', () => {
        globalThis.lgs.stores.ui.video.exporting = true

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)

        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'replay',
            slot: 'replay',
            replayFrameIndex: 9,
            replayFrameCount: 10,
            isLastTwoReplayFrames: true,
        }
        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(true)
    })

    it('applies clip-phase visibility only to dynamic and journey stats', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.clipSequenceActive = true
        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'pre-replay',
            slot: 'pre-replay',
        }

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(false)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(false)
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1'})).toBe(true)

        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'post-replay',
            slot: 'post-replay',
        }

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(false)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(false)
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1'})).toBe(true)
    })

    it('does not leak stale stop-phase visibility after replay completion', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.active = false
        globalThis.lgs.stores.replay.playing = false
        globalThis.lgs.stores.replay.paused = false
        globalThis.lgs.stores.replay.clipSequenceActive = false
        globalThis.lgs.stores.replay.replayFramePhase = {
            kind: 'post-replay',
            slot: 'post-replay',
        }

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(false)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(false)
    })

    it('prefers the live replay controller over a throttled store snapshot for visibility', () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.progress = 0.1
        globalThis.__ = {
            ui: {
                replay: {
                    controller: {
                        progress: 0.998,
                        direction: 1,
                        duration: 10,
                        playing: true,
                        paused: false,
                        running: true,
                        currentSample: () => ({
                            distanceFromStart:  180,
                            remainingDistance:  20,
                            cumulativeElevationGain: 95,
                            journeyElapsedMillis: 9980,
                            journeyDurationMillis: 10000,
                        }),
                    },
                },
            },
        }

        expect(shouldShowVideoStatsWidget({mode: 'dynamic'})).toBe(true)
        expect(shouldShowVideoStatsWidget({mode: 'journey'})).toBe(true)
    })

    it('resolves video overlay visibility for stats widgets from the live replay state', () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.progress = 0.1
        globalThis.__ = {
            ui: {
                replay: {
                    controller: {
                        progress: 0.998,
                        direction: 1,
                        duration: 10,
                        playing: true,
                        paused: false,
                        running: true,
                        currentSample: () => ({
                            journeyElapsedMillis: 9980,
                            journeyDurationMillis: 10000,
                        }),
                    },
                },
            },
        }

        expect(resolveVideoOverlayVisibility({widgetId: 'dynamic-stats-widget#1'})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId: 'journey-stats-widget#1'})).toBe(true)
    })

    it('uses the active timeline track and clip visibility for each Replay frame', () => {
        const replay = {
            recordingSync: true,
            dynamicFrameState: {
                active: true,
                frameTimeMs: 2000,
            },
            preparationTimeline: {
                timeline: {durationMillis: 5000},
                tracks: [{
                    id: 'text-widget#1',
                    widgetId: 'text-widget#1',
                    widgetIds: ['text-widget#1'],
                    visible: true,
                    clips: [{
                        start: 1,
                        end: 3,
                        visible: true,
                        metadata: {widgetId: 'text-widget#1'},
                    }],
                }],
            },
        }
        globalThis.lgs.stores.ui.widget = {
            list: new Map([['text-widget#1', {visible: false}]]),
        }

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', replay})).toBe(true)

        replay.preparationTimeline.tracks[0].clips[0].visible = false
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', replay})).toBe(false)

        replay.preparationTimeline.tracks[0].clips[0].visible = true
        replay.dynamicFrameState.frameTimeMs = 3000
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', replay})).toBe(false)

        replay.dynamicFrameState.frameTimeMs = 5000
        replay.dynamicFrameState.phase = {isFinalSceneFrame: true}
        replay.preparationTimeline.tracks[0].clips[0].end = 5
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', replay})).toBe(true)

        replay.preparationTimeline.tracks[0].visible = false
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', replay})).toBe(false)
    })

    it('keeps a widget absent when its Journey timeline row was removed', () => {
        const replay = {
            recordingSync: true,
            dynamicFrameState: {active: true, frameTimeMs: 1000},
            preparationTimeline: {
                widgetManifest: ['text-widget#removed'],
                timeline: {durationMillis: 5000},
                tracks: [],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId: 'text-widget#removed', replay})).toBe(false)
        expect(resolveReplayTimelineWidgetVisibility({widgetId: 'other-widget#1', replay})).toBe(null)
    })

    it.each(['logo-widget', 'credits-widget'])('keeps mandatory %s visible when its saved manifest has no timeline row', widgetId => {
        const replay = {
            recordingSync: true,
            preparationTimeline: {
                widgetManifest: [widgetId],
                timeline: {durationMillis: 5000},
                tracks: [],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId, replay})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId, replay})).toBe(true)
    })

    it.each(['logo-widget', 'credits-widget'])('keeps mandatory %s visible when a saved track hides it', widgetId => {
        const replay = {
            recordingSync: true,
            dynamicFrameState: {active: true, frameTimeMs: 1000},
            preparationTimeline: {
                widgetManifest: [widgetId],
                timeline: {durationMillis: 5000},
                tracks: [{
                    id: widgetId,
                    widgetId,
                    visible: false,
                    clips: [{
                        start: 0,
                        end: 5,
                        visible: false,
                        metadata: {widgetId},
                    }],
                }],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId, replay})).toBe(true)
        expect(resolveVideoOverlayVisibility({widgetId, replay})).toBe(true)
    })

    it('keeps Basic Profile visible when an Expert timeline is still saved', () => {
        const replay = {
            recordingSync: true,
            basicPreparationActive: true,
            preparationTimeline: {
                widgetManifest: ['profile-widget#expert-replay'],
                timeline: {durationMillis: 5000},
                tracks: [{
                    id: 'profile-widget#expert-replay',
                    widgetId: 'profile-widget#expert-replay',
                    visible: false,
                    clips: [{start: 0, end: 5, visible: false}],
                }],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId: 'profile-widget#basic-replay', replay})).toBe(true)
    })

    it.each(['credits-widget', 'logo-widget'])('keeps Basic %s visible when an Expert timeline is still saved', widgetType => {
        const replay = {
            recordingSync: true,
            basicPreparationActive: true,
            preparationTimeline: {
                widgetManifest: [`${widgetType}#expert-replay`],
                tracks: [{
                    id: `${widgetType}#expert-replay`,
                    widgetId: `${widgetType}#expert-replay`,
                    visible: false,
                    clips: [{start: 0, end: 5, visible: false}],
                }],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({
            widgetId: `${widgetType}#basic-replay`,
            replay,
        })).toBe(true)
    })

    it('keeps the Basic Profile visible when its own timeline row is hidden', () => {
        const replay = {
            recordingSync: true,
            basicPreparationActive: true,
            preparationTimeline: {
                widgetManifest: ['profile-widget#basic-replay'],
                timeline: {durationMillis: 5000},
                tracks: [{
                    id: 'profile-widget#basic-replay',
                    widgetId: 'profile-widget#basic-replay',
                    visible: false,
                    clips: [{start: 0, end: 5, visible: false}],
                }],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId: 'profile-widget#basic-replay', replay})).toBe(true)
    })

    it('uses the canonical timeline playhead over stale preparation and active-frame times', () => {
        const replay = {
            recordingSync: true,
            timeline: {currentTimeMillis: 1000},
            dynamicFrameState: {active: true, frameTimeMs: 2500},
            preparationTimeline: {
                timeline: {durationMillis: 5000, currentTimeMillis: 4000},
                tracks: [{
                    id: 'text-widget#manual',
                    widgetId: 'text-widget#manual',
                    visible: true,
                    clips: [{
                        start: 0.5,
                        end: 1.5,
                        visible: true,
                        metadata: {widgetId: 'text-widget#manual'},
                    }],
                }],
            },
        }

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#manual', replay})).toBe(true)

        replay.playing = true
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#manual', replay})).toBe(false)
        replay.playing = false
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#manual', replay})).toBe(true)

        replay.timeline.currentTimeMillis = 2000
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#manual', replay})).toBe(false)
    })

    it.each([
        ['a disabled track', {enabled: false}, {}],
        ['a disabled clip', {}, {enabled: false}],
    ])('hides a widget when %s even while its clip covers the playhead', (_, trackOverrides, clipOverrides) => {
        const widgetId = 'text-widget#disabled'
        const replay = {
            recordingSync: true,
            timeline: {currentTimeMillis: 1_000},
            preparationTimeline: {
                timeline: {durationMillis: 5_000},
                tracks: [{
                    id: widgetId,
                    widgetId,
                    visible: true,
                    ...trackOverrides,
                    clips: [{
                        start: 0,
                        end: 5,
                        visible: true,
                        ...clipOverrides,
                        metadata: {widgetId},
                    }],
                }],
            },
        }

        expect(resolveReplayTimelineWidgetVisibility({widgetId, replay})).toBe(false)
    })

    it('uses the prepared playhead for timeline visibility before Replay starts', () => {
        const replay = {
            recordingSync: true,
            dynamicFrameState: {active: false, frameTimeMs: 9000},
            preparationTimeline: {
                timeline: {durationMillis: 10000, currentTimeMillis: 0},
                tracks: [{
                    id: 'text-widget#prepared',
                    widgetId: 'text-widget#prepared',
                    visible: true,
                    clips: [{
                        start: 2,
                        end: 8,
                        visible: true,
                        metadata: {widgetId: 'text-widget#prepared'},
                    }],
                }],
            },
        }

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#prepared', replay})).toBe(false)

        replay.preparationTimeline.timeline.currentTimeMillis = 5000
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#prepared', replay})).toBe(true)
    })

    it('matches widget members through clips on a grouped timeline track', () => {
        const replay = {
            recordingSync: true,
            dynamicFrameState: {active: true, frameTimeMs: 4000},
            preparationTimeline: {
                timeline: {durationMillis: 10000},
                tracks: [{
                    id: 'widget-group#one',
                    widgetGroup: 'widget-group#one',
                    visible: true,
                    clips: [{
                        start: 2,
                        end: 8,
                        visible: true,
                        metadata: {widgetId: 'text-widget#member'},
                    }],
                }],
            },
        }

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#member', replay})).toBe(true)

        replay.dynamicFrameState.frameTimeMs = 1000
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#member', replay})).toBe(false)
    })

    it('lets the timeline override stats editor visibility during active Replay', () => {
        const replay = {
            recordingSync: true,
            active: true,
            dynamicFrameState: {
                active: true,
                frameTimeMs: 4000,
            },
            preparationTimeline: {
                timeline: {durationMillis: 10000},
                tracks: [{
                    id: 'dynamic-stats-widget',
                    widgetId: 'dynamic-stats-widget',
                    visible: true,
                    clips: [{start: 0, end: 2, visible: true}],
                }],
            },
        }

        expect(resolveReplayVideoStatsWidgetVisibility({mode: 'dynamic', replay})).toBe(false)
    })

    it('resolves widget visibility against the exact deferred export frame', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.preparationTimeline = {
            timeline: {durationMillis: 5000},
            tracks: [{
                id: 'text-widget#export',
                widgetId: 'text-widget#export',
                visible: true,
                clips: [{
                    start: 1,
                    end: 3,
                    visible: true,
                    metadata: {widgetId: 'text-widget#export'},
                }],
            }],
        }
        globalThis.lgs.stores.replay.deferredExportPlan = {
            runtime: {
                status: 'exporting',
                frameState: {active: true, frameTimeMs: 2000},
            },
        }
        globalThis.lgs.stores.replay.timeline = {currentTimeMillis: 4000}

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#export'})).toBe(true)

        globalThis.lgs.stores.replay.deferredExportPlan.runtime.frameState.frameTimeMs = 4000
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#export'})).toBe(false)
    })

    it('respects explicit dataset visibility for non-replay overlays', () => {
        const widgetEl = document.createElement('div')
        const overlay = document.createElement('div')
        overlay.dataset.videoOverlayVisible = 'false'
        widgetEl.appendChild(overlay)

        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', widgetEl})).toBe(false)

        overlay.dataset.videoOverlayVisible = 'true'
        expect(resolveVideoOverlayVisibility({widgetId: 'text-widget#1', widgetEl})).toBe(true)
    })

    it('filters widget availability through the generic availability gate', () => {
        const widgetDef = {
            availability: {
                boards: ['video'],
                requires: ['hasJourney'],
            },
        }

        expect(isWidgetAvailable(widgetDef, {widgetsBoard: VIDEO_WIDGETS_BOARD})).toBe(true)
        globalThis.lgs.theJourney = null
        expect(isWidgetAvailable(widgetDef, {widgetsBoard: VIDEO_WIDGETS_BOARD})).toBe(false)
    })

})
