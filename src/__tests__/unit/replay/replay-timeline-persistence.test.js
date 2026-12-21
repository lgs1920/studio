/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-timeline-persistence.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-18
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Journey} from '@Core/Journey'
import {buildReplayPreparationTimeline} from '@Core/ui/replay/ReplayPreparationTimeline'
import {
    applyReplayTimelineWidgetClipBindings,
    finalizeReplayTimelineWidgetHistory,
    normalizeJourneyReplayVideoTimeline,
    removeReplayTimelineWidget,
    resolveReplayTimelineClips,
    resolveReplayTimelineWidgetClipIds,
    resolveReplayTimelineWidgetIds,
    resolveReplayTimelineWidgetManifest,
    resolveReplayTimelineDurationMillis,
    restoreReplayTimelineTracks,
} from '@Core/ui/replay/ReplayTimelinePersistence'
import {describe, expect, it} from 'vitest'

const projection = {
    signature: 'source-with-new-widget',
    durationMillis: 4000,
    direction: 1,
    fps: 30,
    source: {
        clipSignature: 'clip-source',
        replayDurationMillis: 4000,
        frameCount: 120,
        frameIntervalMs: 1000 / 30,
    },
}

const savedTimeline = {
    version: 1,
    journeySlug: 'journey-a',
    sourceSignature: 'source-before-widget-addition',
    source: {...projection.source},
    direction: 1,
    fps: 30,
    timeline: {
        durationMillis: 4000,
        rangeStartMillis: 0,
        rangeEndMillis: 4000,
        currentTimeMillis: 1750,
    },
    widgetManifest: ['text-widget#title', 'logo-widget'],
    tracks: [
        {
            id: 'text-widget#title',
            kind: 'text-widget',
            widgetId: 'text-widget#title',
            visible: false,
            clips: [{id: 'title-clip', start: 0, end: 4, visible: true}],
        },
        {
            id: 'replay',
            kind: 'replay',
            visible: true,
            clips: [{id: 'replay-clip', start: 0, end: 4, visible: true}],
        },
    ],
}

/**
 * Build a Replay projection with fixed Logo and Credits widget rows.
 *
 * @param {Object} options - Replay source settings.
 * @returns {Object} Canonical preparation projection.
 */
const buildFixedWidgetProjection = ({replayDurationMillis, clips = null} = {}) => buildReplayPreparationTimeline({
    replayDurationMillis,
    fps: 30,
    clips,
    widgetOrder: [
        {id: 'logo-widget', label: 'Logo', editable: false},
        {id: 'credits-widget', label: 'Credits', editable: false},
    ],
})

/**
 * Convert canonical projection tracks to the public Timeline track shape.
 *
 * @param {Object} timelineProjection - Canonical preparation projection.
 * @returns {Array} Public timeline tracks.
 */
const toPublicTracks = timelineProjection => timelineProjection.tracks.map(track => ({
    id: track.id,
    kind: track.kind,
    widgetId: track.kind === 'replay' ? null : track.id,
    editable: track.editable,
    clips: track.actions.map(action => ({
        id: action.id,
        kind: action.kind,
        widgetId: action.widgetId,
        start: action.start,
        end: action.end,
        editable: action.editable,
        resizable: action.resizable,
    })),
}))

describe('resolveReplayTimelineDurationMillis', () => {
    it('recomputes the end from editable clips while ignoring full-duration overlays', () => {
        const tracks = [
            {id: 'replay', clips: [{id: 'replay-phase', end: 7}]},
            {id: 'text-widget#title', clips: [{id: 'title', end: 8}]},
            {id: 'logo-widget#video', clips: [{id: 'logo', end: 8}]},
            {id: 'credits-widget#video', clips: [{id: 'credits', end: 8}]},
            {
                id: 'group-row',
                kind: 'widget-group',
                clips: [{id: 'group-logo', endMillis: 12_000, metadata: {widgetId: 'logo-widget#saved'}}],
            },
        ]

        expect(resolveReplayTimelineDurationMillis({tracks, minimumDurationMillis: 7000})).toBe(8000)

        tracks[1].clips[0].end = 7.5
        expect(resolveReplayTimelineDurationMillis({tracks, minimumDurationMillis: 7000})).toBe(7500)
        expect(resolveReplayTimelineDurationMillis({tracks, minimumDurationMillis: 6000})).toBe(7500)
    })
})

/**
 * Build a saved preparation snapshot for a canonical Replay projection.
 *
 * @param {Object} timelineProjection - Canonical preparation projection.
 * @param {Array} tracks - Timeline track snapshot.
 * @returns {Object} Journey-owned timeline snapshot.
 */
const createTimelineSnapshot = (timelineProjection, tracks) => ({
    version: 1,
    journeySlug: 'journey-a',
    sourceSignature: timelineProjection.signature,
    source: {...timelineProjection.source},
    direction: timelineProjection.direction,
    fps: timelineProjection.fps,
    timeline: {
        durationMillis: timelineProjection.durationMillis,
        rangeStartMillis: 0,
        rangeEndMillis: timelineProjection.durationMillis,
        currentTimeMillis: 0,
    },
    widgetManifest: ['logo-widget', 'credits-widget'],
    tracks,
})

describe('Replay timeline persistence', () => {
    it('normalizes a detached Journey timeline snapshot and retains its widget manifest', () => {
        const normalized = normalizeJourneyReplayVideoTimeline(savedTimeline)

        expect(normalized).toMatchObject({
            version: 1,
            journeySlug: 'journey-a',
            sourceSignature: 'source-before-widget-addition',
            timeline: {currentTimeMillis: 1750},
            widgetManifest: ['text-widget#title', 'logo-widget'],
        })
        expect(normalized.tracks).not.toBe(savedTimeline.tracks)
        expect(resolveReplayTimelineWidgetIds(normalized.tracks)).toEqual(['text-widget#title'])
    })

    it('does not infer widget IDs from empty generic tracks', () => {
        expect(resolveReplayTimelineWidgetIds([
            {id: 'track-1', kind: 'track', clips: []},
            {id: 'widget-group#empty', kind: 'widget-group', clips: []},
        ])).toEqual([])
    })

    it('only resolves manifest widget IDs that still own a widget clip', () => {
        const timeline = {
            widgetManifest: ['text-widget#deleted', 'text-widget#bound', 'text-widget#track'],
            widgetClipBindings: {
                'bound-clip': 'text-widget#bound',
                'deleted-clip': 'text-widget#deleted',
            },
            tracks: [
                {id: 'text-widget#deleted', kind: 'text-widget', widgetId: 'text-widget#deleted', clips: []},
                {id: 'track-1', kind: 'track', clips: [{id: 'bound-clip', start: 0, end: 1}]},
                {id: 'text-widget#track', kind: 'text-widget', clips: [{id: 'unbound-clip', start: 1, end: 2}]},
            ],
        }

        expect(resolveReplayTimelineWidgetClipIds(timeline)).toEqual([
            'text-widget#bound',
            'text-widget#track',
        ])
    })

    it('restores independent widget IDs for split clips and retains them in the manifest', () => {
        const bindings = {'right-clip': 'text-widget#right'}
        const tracks = [
            {
                id: 'text-widget#left',
                kind: 'text-widget',
                widgetIds: ['text-widget#left'],
                clips: [
                    {id: 'left-clip', widgetId: 'text-widget#left', start: 0, end: 2},
                    {id: 'right-clip', widgetId: 'text-widget#left', start: 2, end: 4},
                ],
            },
            {id: 'replay', kind: 'replay', clips: []},
        ]

        const boundTracks = applyReplayTimelineWidgetClipBindings(tracks, bindings)
        const normalized = normalizeJourneyReplayVideoTimeline({
            ...savedTimeline,
            tracks: boundTracks,
            widgetClipBindings: bindings,
        })

        expect(boundTracks[0].clips.map(clip => clip.widgetId)).toEqual([
            'text-widget#left',
            'text-widget#right',
        ])
        expect(boundTracks[0].widgetIds).toEqual(['text-widget#left', 'text-widget#right'])
        expect(normalized.widgetClipBindings).toEqual(bindings)
        expect(normalized.widgetManifest).toContain('text-widget#right')
    })

    it('removes a split clip binding when its widget instance is deleted', () => {
        const timeline = {
            ...savedTimeline,
            widgetManifest: ['text-widget#title', 'text-widget#right'],
            widgetClipBindings: {'right-clip': 'text-widget#right'},
            tracks: [
                {
                    id: 'text-widget#title',
                    kind: 'text-widget',
                    clips: [
                        {id: 'title-clip', widgetId: 'text-widget#title', start: 0, end: 2},
                        {id: 'right-clip', widgetId: 'text-widget#right', start: 2, end: 4},
                    ],
                },
                savedTimeline.tracks[1],
            ],
        }

        const updated = removeReplayTimelineWidget(timeline, 'text-widget#right')

        expect(updated.widgetClipBindings).toEqual({})
        expect(updated.widgetManifest).not.toContain('text-widget#right')
        expect(resolveReplayTimelineWidgetIds(updated.tracks)).not.toContain('text-widget#right')
    })

    it('discards orphaned widget history after Expert preparation ends', () => {
        const timeline = {
            ...savedTimeline,
            widgetManifest: [
                'text-widget#title',
                'text-widget#cut-clone',
                'date-widget#deleted',
                'credits-widget',
                'logo-widget',
            ],
            widgetClipBindings: {
                'title-clip': 'text-widget#title',
                'right-clip': 'text-widget#cut-clone',
                'deleted-clip': 'date-widget#deleted',
            },
            tracks: [
                {
                    id: 'text-widget#title',
                    kind: 'text-widget',
                    widgetId: 'text-widget#title',
                    widgetIds: ['text-widget#title', 'text-widget#cut-clone', 'date-widget#deleted'],
                    clips: [
                        {id: 'title-clip', widgetId: 'text-widget#title', start: 0, end: 2},
                        {id: 'right-clip', widgetId: 'text-widget#title', start: 2, end: 4},
                    ],
                },
                savedTimeline.tracks.find(track => track.id === 'replay'),
            ],
        }

        const finalized = finalizeReplayTimelineWidgetHistory(timeline)

        expect(finalized.widgetManifest).toEqual([
            'text-widget#title',
            'text-widget#cut-clone',
            'credits-widget',
            'logo-widget',
        ])
        expect(finalized.widgetClipBindings).toEqual({
            'title-clip': 'text-widget#title',
            'right-clip': 'text-widget#cut-clone',
        })
        expect(resolveReplayTimelineWidgetIds(finalized.tracks)).not.toContain('date-widget#deleted')
    })

    it('removes a deleted clip binding when finalizing edit history', () => {
        const finalized = finalizeReplayTimelineWidgetHistory({
            ...savedTimeline,
            widgetClipBindings: {'removed-clip': 'text-widget#undo-only'},
            widgetManifest: [...savedTimeline.widgetManifest, 'text-widget#undo-only'],
        })

        expect(finalized.widgetManifest).not.toContain('text-widget#undo-only')
        expect(finalized.widgetClipBindings).toEqual({})
    })

    it('collects every widget referenced by a shared track', () => {
        expect(resolveReplayTimelineWidgetIds([{
            id: 'track-1',
            kind: 'track',
            members: [{id: 'text-widget#title'}, {id: 'date-widget#date'}],
            clips: [
                {id: 'title-clip', metadata: {widgetId: 'text-widget#title'}},
                {id: 'date-clip', widgetId: 'date-widget#date'},
            ],
        }])).toEqual(['text-widget#title', 'date-widget#date'])
    })

    it('preserves the timeline when a Journey is deserialized', () => {
        const journey = Journey.deserialize({
            object: {
                replay: {
                    start: [],
                    stop: [],
                    videoTimeline: savedTimeline,
                },
            },
            reset: true,
        })

        expect(journey.replay.videoTimeline).toMatchObject({
            journeySlug: 'journey-a',
            sourceSignature: 'source-before-widget-addition',
            widgetManifest: ['text-widget#title', 'logo-widget'],
        })
        expect(journey.replay.videoTimeline.tracks).toEqual(savedTimeline.tracks)
    })

    it('keeps saved row order and appends newly registered widgets when the Replay source is unchanged', () => {
        const baseTracks = [
            {id: 'new-widget#1', kind: 'new-widget', widgetId: 'new-widget#1', clips: []},
            {id: 'text-widget#title', kind: 'text-widget', widgetId: 'text-widget#title', clips: []},
            {id: 'logo-widget', kind: 'logo-widget', widgetId: 'logo-widget', clips: []},
            {id: 'replay', kind: 'replay', clips: []},
        ]

        const restored = restoreReplayTimelineTracks({
            baseTracks,
            savedTimeline,
            projection,
        })

        expect(restored.map(track => track.id)).toEqual([
            'text-widget#title',
            'new-widget#1',
            'replay',
        ])
        expect(restored[0].visible).toBe(false)
    })

    it('restores Logo and Credits to the full duration when saved clips have stale ranges', () => {
        const timelineProjection = buildFixedWidgetProjection({replayDurationMillis: 5000})
        const baseTracks = toPublicTracks(timelineProjection)
        const savedTracks = baseTracks.map(track => ['logo-widget', 'credits-widget'].includes(track.id)
            ? {
                ...track,
                editable: true,
                clips: track.clips.map(clip => ({...clip, start: 0.5, end: 2, resizable: true})),
            }
            : track)

        const restored = restoreReplayTimelineTracks({
            baseTracks,
            savedTimeline: createTimelineSnapshot(timelineProjection, savedTracks),
            projection: timelineProjection,
        })

        for (const widgetId of ['logo-widget', 'credits-widget']) {
            const track = restored.find(item => item.id === widgetId)
            expect(track).toMatchObject({editable: false})
            expect(track.clips).toHaveLength(1)
            expect(track.clips[0]).toMatchObject({
                start: 0,
                end: 5,
                editable: false,
                resizable: false,
            })
        }
    })

    it('updates Logo and Credits when inserted Replay clips grow or shrink the source timeline', () => {
        const originalProjection = buildFixedWidgetProjection({replayDurationMillis: 4000})
        const originalTracks = toPublicTracks(originalProjection)
        const savedTimeline = createTimelineSnapshot(originalProjection, originalTracks)
        const insertedProjection = buildFixedWidgetProjection({
            replayDurationMillis: 4000,
            clips: {
                catalog: {intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 1}}},
                start: [
                    {id: 'intro-one', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 1}},
                    {id: 'intro-two', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 1}},
                ],
                stop: [],
            },
        })
        const shortenedProjection = buildFixedWidgetProjection({replayDurationMillis: 2500})

        for (const timelineProjection of [insertedProjection, shortenedProjection]) {
            const restored = restoreReplayTimelineTracks({
                baseTracks: toPublicTracks(timelineProjection),
                savedTimeline,
                projection: timelineProjection,
            })
            const expectedEnd = timelineProjection.durationMillis / 1000

            for (const widgetId of ['logo-widget', 'credits-widget']) {
                expect(restored.find(track => track.id === widgetId).clips[0])
                    .toMatchObject({start: 0, end: expectedEnd})
            }
        }
    })

    it('keeps Dynamic Stats and Dynamic Time Replay bound while detaching Journey Stats clips on source refresh', () => {
        const statsProjection = buildReplayPreparationTimeline({
            replayDurationMillis: 4000,
            fps: 10,
            clips: {
                catalog: {
                    intro: {id: 'intro', slots: ['start'], defaults: {duration: 2}},
                    outro: {id: 'outro', slots: ['stop'], defaults: {duration: 1}},
                },
                start: [{clipId: 'intro'}],
                stop: [{clipId: 'outro'}],
            },
            widgetOrder: [
                {id: 'dynamic-stats-widget', label: 'Dynamic Stats'},
                {id: 'journey-stats-widget', label: 'Journey Stats'},
                {id: 'dynamic-time-widget', label: 'Dynamic Time'},
            ],
        })
        const baseTracks = statsProjection.tracks.map(track => ({
            id: track.id,
            kind: track.kind,
            widgetId: track.kind === 'replay' ? null : track.id,
            widgetIds: track.kind === 'replay' ? [] : [track.id],
            visible: true,
            clips: track.actions.map(action => ({
                id: action.id,
                widgetId: action.widgetId ?? track.id,
                start: action.start,
                end: action.end,
                ...(action.relativeTo ? {relativeTo: action.relativeTo} : {}),
                ...(action.bounds ? {bounds: action.bounds} : {}),
                visible: true,
                metadata: {widgetId: action.widgetId ?? track.id},
            })),
        }))
        const savedTimeline = {
            ...projection,
            signature: undefined,
            sourceSignature: 'legacy-stats-split',
            source: {...statsProjection.source},
            direction: statsProjection.direction,
            fps: statsProjection.fps,
            timeline: {durationMillis: statsProjection.durationMillis},
            widgetManifest: ['dynamic-stats-widget', 'journey-stats-widget', 'dynamic-time-widget'],
            tracks: [
                {
                    id: 'dynamic-stats-widget',
                    kind: 'dynamic-stats-widget',
                    widgetId: 'dynamic-stats-widget',
                    widgetIds: ['dynamic-stats-widget'],
                    visible: false,
                    clips: [{
                        id: 'dynamic-stats-widget-0',
                        widgetId: 'dynamic-stats-widget',
                        start: 2,
                        end: 5.8,
                        visible: false,
                        metadata: {widgetId: 'dynamic-stats-widget'},
                    }],
                },
                {
                    id: 'journey-stats-widget',
                    kind: 'journey-stats-widget',
                    widgetId: 'journey-stats-widget',
                    widgetIds: ['journey-stats-widget'],
                    visible: true,
                    clips: [{
                        id: 'journey-stats-widget-0',
                        widgetId: 'journey-stats-widget',
                        start: 5.8,
                        end: 7,
                        relativeTo: 'replay-1',
                        bounds: 'parent',
                        visible: true,
                        metadata: {widgetId: 'journey-stats-widget'},
                    }],
                },
                {
                    id: 'dynamic-time-widget',
                    kind: 'dynamic-time-widget',
                    widgetId: 'dynamic-time-widget',
                    widgetIds: ['dynamic-time-widget'],
                    visible: true,
                    clips: [{
                        id: 'dynamic-time-widget-0',
                        widgetId: 'dynamic-time-widget',
                        start: 0,
                        end: 7,
                        visible: true,
                        metadata: {widgetId: 'dynamic-time-widget'},
                    }],
                },
                {id: 'replay', kind: 'replay', clips: []},
            ],
        }
        const changedProjection = {
            signature: 'full-journey-stats',
            durationMillis: statsProjection.durationMillis,
            direction: statsProjection.direction,
            fps: statsProjection.fps,
            source: statsProjection.source,
            timeline: statsProjection.timeline,
        }

        const migrated = restoreReplayTimelineTracks({
            baseTracks,
            savedTimeline,
            projection: changedProjection,
        })
        const dynamicTrack = migrated.find(track => track.id === 'dynamic-stats-widget')
        const journeyTrack = migrated.find(track => track.id === 'journey-stats-widget')
        const dynamicTimeTrack = migrated.find(track => track.id === 'dynamic-time-widget')

        expect(dynamicTrack.visible).toBe(false)
        expect(dynamicTrack.clips[0]).toMatchObject({start: 2, end: 5.8, visible: false})
        expect(journeyTrack.clips[0]).toMatchObject({start: 5.8, end: 7})
        expect(journeyTrack.clips[0]).not.toHaveProperty('relativeTo')
        expect(journeyTrack.clips[0]).not.toHaveProperty('bounds')
        expect(dynamicTimeTrack.clips[0]).toMatchObject({
            start: 2,
            end: 6,
            relativeTo: 'replay-1',
            bounds: 'parent',
        })

        const manuallyTrimmedTimeline = {
            ...savedTimeline,
            tracks: savedTimeline.tracks.map(track => track.id === 'dynamic-stats-widget'
                ? {...track, clips: [{...track.clips[0], end: 5.5}]} : track),
        }
        const restoredManualEdit = restoreReplayTimelineTracks({
            baseTracks,
            savedTimeline: manuallyTrimmedTimeline,
            projection: changedProjection,
        })

        expect(restoredManualEdit.find(track => track.id === 'dynamic-stats-widget').clips[0])
            .toMatchObject({start: 2, end: 5.5})
        expect(restoredManualEdit.find(track => track.id === 'journey-stats-widget').clips[0])
            .toMatchObject({start: 5.8, end: 7})
    })

    it('removes stale Replay bounds from independent widget clips during timeline restoration', () => {
        const independentIds = [
            'compass-widget#video',
            'journey-stats-widget',
            'text-widget#title',
            'arrow-widget#route',
        ]
        const makeClip = (id, widgetId, kind) => ({
            id,
            widgetId,
            kind,
            start: 0.5,
            end: 6.5,
            relativeTo: 'replay-1',
            bounds: 'parent',
            metadata: {widgetId},
        })
        const baseTracks = [
            {id: 'replay', kind: 'replay', clips: [{id: 'replay-1', start: 2, end: 6}]},
            {
                id: 'video-widgets',
                kind: 'widget-group',
                widgetIds: ['compass-widget#video', 'profile-widget#video'],
                clips: [
                    makeClip('compass-clip', 'compass-widget#video', 'compass-widget'),
                    makeClip('profile-clip', 'profile-widget#video', 'profile-widget'),
                ],
            },
            ...independentIds.slice(1).map(widgetId => ({
                id: widgetId,
                kind: widgetId.split('#')[0],
                widgetId,
                widgetIds: [widgetId],
                clips: [makeClip(`${widgetId}-clip`, widgetId, widgetId.split('#')[0])],
            })),
            {
                id: 'dynamic-stats-widget',
                kind: 'dynamic-stats-widget',
                widgetId: 'dynamic-stats-widget',
                widgetIds: ['dynamic-stats-widget'],
                clips: [makeClip('dynamic-stats-clip', 'dynamic-stats-widget', 'dynamic-stats-widget')],
            },
        ]
        const exactProjection = {
            signature: 'exact-projection',
            durationMillis: 7000,
            source: {
                clipSignature: 'exact-clips',
                replayDurationMillis: 4000,
                frameCount: 211,
                frameIntervalMs: 1000 / 30,
            },
            direction: 1,
            fps: 30,
        }
        const savedTimeline = {
            version: 1,
            sourceSignature: exactProjection.signature,
            source: exactProjection.source,
            direction: exactProjection.direction,
            fps: exactProjection.fps,
            timeline: {durationMillis: exactProjection.durationMillis},
            widgetManifest: [...independentIds, 'profile-widget#video', 'dynamic-stats-widget'],
            tracks: baseTracks,
        }
        const restored = restoreReplayTimelineTracks({baseTracks, projection: exactProjection, savedTimeline})
        const changedProjection = {
            ...exactProjection,
            signature: 'changed-projection',
            durationMillis: 8000,
            source: {
                ...exactProjection.source,
                clipSignature: 'changed-clips',
                replayDurationMillis: 5000,
            },
        }
        const restoredAfterSourceChange = restoreReplayTimelineTracks({
            baseTracks,
            projection: changedProjection,
            savedTimeline,
        })
        const independentClipIds = new Set([
            'compass-clip',
            'journey-stats-widget-clip',
            'text-widget#title-clip',
            'arrow-widget#route-clip',
        ])

        for (const tracks of [restored, restoredAfterSourceChange]) {
            for (const track of tracks) {
                for (const clip of track.clips ?? []) {
                    if (!independentClipIds.has(clip.id)) {
                        continue
                    }

                    expect(clip).toMatchObject({start: 0.5, end: 6.5})
                    expect(clip).not.toHaveProperty('relativeTo')
                    expect(clip).not.toHaveProperty('bounds')
                }
            }

            const groupedWidgetTrack = tracks.find(track => track.id === 'video-widgets')
            expect(groupedWidgetTrack.clips.find(clip => clip.id === 'profile-clip'))
                .toMatchObject({relativeTo: 'replay-1', bounds: 'parent'})
            expect(tracks.find(track => track.id === 'dynamic-stats-widget').clips[0])
                .toMatchObject({relativeTo: 'replay-1', bounds: 'parent'})
        }
    })

    it('preserves disabled track and clip state when the Replay source changes', () => {
        const saved = {
            ...savedTimeline,
            tracks: [
                {
                    ...savedTimeline.tracks[0],
                    visible: true,
                    enabled: false,
                    clips: [{id: 'title-clip', start: 0, end: 4, visible: true, enabled: false}],
                },
                savedTimeline.tracks[1],
            ],
        }
        const baseTracks = [
            {
                id: 'text-widget#title',
                kind: 'text-widget',
                widgetId: 'text-widget#title',
                visible: true,
                enabled: true,
                clips: [{id: 'title-clip', start: 0, end: 5, visible: true, enabled: true}],
            },
            {id: 'replay', kind: 'replay', clips: []},
        ]
        const changedProjection = {
            ...projection,
            signature: 'source-after-duration-change',
            source: {...projection.source, replayDurationMillis: 5000},
        }

        const restored = restoreReplayTimelineTracks({
            baseTracks,
            savedTimeline: saved,
            projection: changedProjection,
        })

        expect(restored[0].enabled).toBe(false)
        expect(restored[0].clips[0].enabled).toBe(false)
    })

    it('builds a unique manifest from grouped timeline rows and earlier widget IDs', () => {
        expect(resolveReplayTimelineWidgetManifest([
            {id: 'group-title', type: 'widget-group', widgetIds: ['text-widget#title', 'date-widget#date']},
        ], ['logo-widget'])).toEqual([
            'logo-widget',
            'text-widget#title',
            'date-widget#date',
        ])
    })

    it('removes an explicitly deleted widget from its saved manifest and track', () => {
        const updated = removeReplayTimelineWidget(savedTimeline, 'text-widget#title')

        expect(updated.widgetManifest).toEqual(['logo-widget'])
        expect(updated.tracks.map(track => track.id)).toEqual(['replay'])
        expect(resolveReplayTimelineWidgetIds(updated.tracks)).toEqual([])
    })

    it('keeps other widgets in a saved group when one member is deleted', () => {
        const groupedTimeline = {
            ...savedTimeline,
            widgetManifest: ['profile-widget#one', 'stats-widget#one'],
            tracks: [
                {
                    id: 'group-one',
                    kind: 'widget-group',
                    widgetIds: ['profile-widget#one', 'stats-widget#one'],
                    clips: [],
                },
                savedTimeline.tracks[1],
            ],
        }

        const updated = removeReplayTimelineWidget(groupedTimeline, 'profile-widget#one')

        expect(updated.widgetManifest).toEqual(['stats-widget#one'])
        expect(updated.tracks[0].widgetIds).toEqual(['stats-widget#one'])
        expect(resolveReplayTimelineWidgetIds(updated.tracks)).toEqual(['stats-widget#one'])
    })

    it('removes a widget-group track when its last widget is deleted', () => {
        const groupId = 'widget-group#legacy'
        const groupedTimeline = {
            ...savedTimeline,
            widgetManifest: ['profile-widget#one'],
            tracks: [
                {
                    id: groupId,
                    kind: 'widget-group',
                    widgetGroup: groupId,
                    widgetId: null,
                    widgetIds: [],
                    clips: [],
                },
                savedTimeline.tracks[1],
            ],
        }

        const updated = removeReplayTimelineWidget(groupedTimeline, 'profile-widget#one', {
            widgetGroup: groupId,
            widgetGroupWidgetIds: [],
        })

        expect(updated.tracks.map(track => track.id)).toEqual(['replay'])
        expect(updated.widgetManifest).toEqual([])
    })

    it('keeps the surviving widget when its ID is also the legacy group ID', () => {
        const groupId = 'profile-widget#one'
        const groupedTimeline = {
            ...savedTimeline,
            widgetManifest: [groupId, 'stats-widget#one'],
            tracks: [
                {
                    id: groupId,
                    kind: 'widget-group',
                    widgetGroup: groupId,
                    widgetIds: [groupId, 'stats-widget#one'],
                    clips: [],
                },
                savedTimeline.tracks[1],
            ],
        }

        const updated = removeReplayTimelineWidget(groupedTimeline, 'stats-widget#one', {
            widgetGroup: groupId,
            widgetGroupWidgetIds: [groupId],
        })

        expect(updated.tracks[0]).toMatchObject({
            id: groupId,
            kind: 'profile-widget',
            widgetGroup: null,
            widgetId: groupId,
            widgetIds: [groupId],
        })
    })

    it('removes a deleted clip from a serialized widget-group row and keeps its remaining widget', () => {
        const groupId = 'widget-group#one'
        const groupedTimeline = {
            ...savedTimeline,
            widgetManifest: ['profile-widget#one', 'stats-widget#one'],
            tracks: [
                {
                    id: groupId,
                    kind: 'widget-group',
                    widgetGroup: groupId,
                    widgetId: groupId,
                    widgetIds: [groupId],
                    clips: [
                        {id: 'profile-clip', metadata: {widgetId: 'profile-widget#one'}},
                        {id: 'stats-clip', metadata: {widgetId: 'stats-widget#one'}},
                    ],
                },
                savedTimeline.tracks[1],
            ],
        }

        const updated = removeReplayTimelineWidget(groupedTimeline, 'profile-widget#one')

        expect(updated.tracks[0]).toMatchObject({
            id: 'stats-widget#one',
            kind: 'stats-widget',
            widgetGroup: null,
            widgetId: 'stats-widget#one',
            widgetIds: ['stats-widget#one'],
        })
        expect(resolveReplayTimelineWidgetIds(updated.tracks)).toEqual(['stats-widget#one'])
    })

    it('converts edited Replay phase events back to ordered clip durations', () => {
        const clips = {
            catalog: {
                intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['post-replay'], defaults: {duration: 1}},
            },
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 2}}],
            stop: [{id: 'outro-instance', clipId: 'outro', slot: 'post-replay', enabled: true, params: {duration: 1}}],
        }
        const tracks = [{
            id: 'replay',
            kind: 'replay',
            clips: [
                {
                    id: 'post-replay-outro-instance',
                    kind: 'post-replay',
                    start: 8,
                    end: 9.5,
                    enabled: false,
                    metadata: {clip: clips.stop[0]},
                },
                {
                    id: 'pre-replay-intro-instance',
                    kind: 'pre-replay',
                    start: 0,
                    end: 3.25,
                    metadata: {clip: clips.start[0]},
                },
            ],
        }]

        expect(resolveReplayTimelineClips({tracks, clips})).toEqual({
            catalog: clips.catalog,
            start: [{...clips.start[0], params: {duration: 3.25}}],
            stop: [{...clips.stop[0], enabled: false, params: {duration: 1.5}}],
        })
    })

    it('returns empty clip slots when all configured phase events have been removed', () => {
        const clips = {
            catalog: {intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 2}}},
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', params: {duration: 2}}],
            stop: [],
        }

        expect(resolveReplayTimelineClips({
            clips,
            tracks: [{id: 'replay', kind: 'replay', clips: [{id: 'replay', kind: 'replay', start: 0, end: 4}]}],
        })).toEqual({catalog: clips.catalog, start: [], stop: []})
    })
})
