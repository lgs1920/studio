/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayTimelinePersistence.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-18
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {resolveReplayVideoFramePhase} from '@Core/ui/replay/ReplayVideoTimeline'

const REPLAY_VIDEO_TIMELINE_VERSION = 1
const REPLAY_TRACK_ID = 'replay'
const REPLAY_CLIP_SLOT_PRE_REPLAY = 'pre-replay'
const REPLAY_CLIP_SLOT_POST_REPLAY = 'post-replay'
const REPLAY_STATS_WIDGET_TYPES = new Set(['dynamic-stats-widget', 'journey-stats-widget'])
const GENERATED_TIMELINE_TRACK_ID = /^track-\d+(?:-\d+)?$/

/**
 * Read a finite number without treating null and empty values as zero.
 *
 * @param {*} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
const finiteNumber = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/**
 * Return a detached serializable copy of a Replay clip configuration.
 *
 * @param {Object|null} clips - Candidate Replay clip configuration.
 * @returns {Object} Detached configuration or an empty object when cloning fails.
 */
const cloneReplayClips = clips => {
    try {
        return JSON.parse(JSON.stringify(clips ?? {}))
    }
    catch {
        return {}
    }
}

/**
 * Return trimmed, non-empty string values without duplicates.
 *
 * @param {Array} values - Candidate string values.
 * @returns {string[]} Unique string values.
 */
const uniqueStrings = values => [...new Set((values ?? [])
    .filter(value => typeof value === 'string' && value.trim() !== '')
    .map(value => value.trim()))]

/**
 * Remove auto-numbered Timeline track IDs from a widget ID collection.
 *
 * @param {Array} values - Candidate widget identifiers.
 * @returns {string[]} Unique widget identifiers without generic track IDs.
 */
export const normalizeReplayTimelineWidgetIds = values => uniqueStrings(values)
    .filter(widgetId => !GENERATED_TIMELINE_TRACK_ID.test(widgetId))

/**
 * Normalize the instance assigned to each timeline clip after a widget split.
 *
 * @param {Object} value - Clip ID to widget instance ID mapping.
 * @returns {Object} Detached mapping with non-empty string keys and values.
 */
const normalizeWidgetClipBindings = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return {}
    }

    return Object.fromEntries(Object.entries(value)
        .filter(([clipId, widgetId]) => typeof clipId === 'string'
            && clipId.trim() !== ''
            && typeof widgetId === 'string'
            && widgetId.trim() !== ''))
}

/**
 * Apply persisted widget instance assignments to public timeline clip data.
 *
 * @param {Array} tracks - Public timeline tracks.
 * @param {Object} bindings - Clip ID to widget instance ID mapping.
 * @returns {Array} Tracks with bound clips detached from their input values.
 */
export const applyReplayTimelineWidgetClipBindings = (tracks, bindings = {}) => {
    const clipBindings = normalizeWidgetClipBindings(bindings)
    return (Array.isArray(tracks) ? tracks : []).map(track => {
        if (track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID) {
            return track
        }

        let changed = false
        const clips = (track?.clips ?? []).map(clip => {
            const widgetId = clipBindings[String(clip?.id ?? '')]
            if (!widgetId) {
                return clip
            }

            changed = true
            return {
                ...clip,
                widgetId,
                metadata: {
                    ...(clip.metadata ?? {}),
                    widgetId,
                },
            }
        })
        if (!changed) {
            return track
        }

        return {
            ...track,
            widgetIds: uniqueStrings([
                ...(track.widgetIds ?? []),
                ...clips.map(clip => clip?.widgetId),
            ]),
            clips,
        }
    })
}

/**
 * Collect widget instance IDs referenced by serialized timeline tracks.
 *
 * @param {Array} tracks - Public timeline tracks.
 * @returns {string[]} Widget instance identifiers.
 */
export const resolveReplayTimelineWidgetIds = tracks => {
    const ids = []
    for (const track of Array.isArray(tracks) ? tracks : []) {
        if (track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID) {
            continue
        }

        const trackIds = [
            track?.widgetId,
            ...(Array.isArray(track?.widgetIds) ? track.widgetIds : []),
            ...(Array.isArray(track?.members) ? track.members.map(member => member?.id) : []),
        ]
        for (const clip of track?.clips ?? []) {
            trackIds.push(clip?.metadata?.widgetId, clip?.widgetId)
        }

        const isGenericTrack = track?.kind === 'track' || track?.kind === 'widget-group'
        if (!trackIds.some(Boolean) && !track?.widgetGroup && !isGenericTrack && track?.id) {
            trackIds.push(track.id)
        }
        ids.push(...trackIds)
    }

    return normalizeReplayTimelineWidgetIds(ids)
}

/**
 * Build the complete widget manifest from current rows and an earlier snapshot.
 *
 * The manifest retains IDs for rows removed from the timeline so Replay can
 * keep those widgets mounted and resolve their absence as hidden.
 *
 * @param {Array} widgetOrder - Current timeline widget rows.
 * @param {Array} previousIds - IDs retained by an earlier timeline snapshot.
 * @returns {string[]} Unique widget instance identifiers.
 */
export const resolveReplayTimelineWidgetManifest = (widgetOrder = [], previousIds = []) => {
    const ids = [...(previousIds ?? [])]
    for (const widget of Array.isArray(widgetOrder) ? widgetOrder : []) {
        if (typeof widget === 'string') {
            ids.push(widget)
            continue
        }

        const isGroup = widget?.isGroup === true
            || widget?.type === 'widget-group'
            || Array.isArray(widget?.members)
        if (!isGroup) {
            ids.push(widget?.widgetId, widget?.id)
        }
        ids.push(...(Array.isArray(widget?.widgetIds) ? widget.widgetIds : []))
        ids.push(...(Array.isArray(widget?.members) ? widget.members.map(member => member?.id) : []))
    }

    return normalizeReplayTimelineWidgetIds(ids)
}

/**
 * Remove an explicitly deleted widget from a saved Replay timeline snapshot.
 *
 * Manifest IDs intentionally keep rows mounted when a user removes a row from
 * the timeline. This operation is for deleting the widget from the composition
 * itself, so it removes both its manifest identity and its saved row references.
 *
 * @param {Object|null} value - Journey-owned timeline snapshot.
 * @param {string} widgetId - Deleted widget instance ID.
 * @param {Object} [options] - Runtime group membership for older snapshots.
 * @param {string|null} [options.widgetGroup] - Group containing the deleted widget.
 * @param {string[]} [options.widgetGroupWidgetIds] - Remaining group members.
 * @returns {Object|null} Updated detached timeline or null when no reference exists.
 */
export const removeReplayTimelineWidget = (value, widgetId, {
    widgetGroup = null,
    widgetGroupWidgetIds = [],
} = {}) => {
    const timeline = normalizeJourneyReplayVideoTimeline(value)
    if (!timeline || typeof widgetId !== 'string' || widgetId.trim() === '') {
        return null
    }

    const hasManifestReference = timeline.widgetManifest.includes(widgetId)
    const hasTrackReference = resolveReplayTimelineWidgetIds(timeline.tracks).includes(widgetId)
        || (Boolean(widgetGroup) && timeline.tracks.some(track => (
            track?.widgetGroup === widgetGroup || track?.id === widgetGroup
        )))
    if (!hasManifestReference && !hasTrackReference) {
        return null
    }

    const tracks = timeline.tracks.flatMap(track => {
        if (track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID) {
            return [track]
        }

        const clipWidgetIds = uniqueStrings((track?.clips ?? []).flatMap(clip => [
            clip?.widgetId,
            clip?.metadata?.widgetId,
        ]))
        const trackMatchesRemovedGroup = Boolean(widgetGroup)
            && (track?.widgetGroup === widgetGroup || track?.id === widgetGroup)
        const trackHasReference = resolveReplayTimelineWidgetIds([track]).includes(widgetId)
            || trackMatchesRemovedGroup
        if (!trackHasReference) {
            return [track]
        }

        const hasGroupedMembers = Boolean(track?.widgetGroup)
            || track?.kind === 'widget-group'
            || track?.type === 'widget-group'
            || track?.isGroup === true
            || (Array.isArray(track?.widgetIds) && track.widgetIds.length > 1)
            || Array.isArray(track?.members)
            || clipWidgetIds.length > 1
        const members = (track?.members ?? []).filter(member => member?.id !== widgetId)
        const clips = (track?.clips ?? []).filter(clip => (
            clip?.widgetId !== widgetId && clip?.metadata?.widgetId !== widgetId
        ))
        const ownWidgetIdMatches = track?.widgetId === widgetId || track?.id === widgetId
        const remainingMemberIds = new Set([
            ...members.map(member => member?.id),
            ...clipWidgetIds.filter(id => id !== widgetId),
            ...(trackMatchesRemovedGroup ? widgetGroupWidgetIds : []),
        ])
        const groupIdentityIds = new Set([
            ...(track?.kind === 'widget-group' || track?.type === 'widget-group' || track?.isGroup === true
                ? [track?.id]
                : []),
            track?.widgetGroup,
        ].filter(groupId => groupId && !remainingMemberIds.has(groupId)))

        if (hasGroupedMembers) {
            const remainingWidgetIds = uniqueStrings([
                ...(track?.widgetIds ?? []),
                ...members.map(member => member?.id),
                ...clips.flatMap(clip => [clip?.widgetId, clip?.metadata?.widgetId]),
                ...(trackMatchesRemovedGroup ? widgetGroupWidgetIds : []),
                track?.widgetId,
            ]).filter(id => id !== widgetId && !groupIdentityIds.has(id))
            if (remainingWidgetIds.length === 0 && (ownWidgetIdMatches || trackHasReference)) {
                return []
            }

            const nextId = remainingWidgetIds.length === 1
                ? remainingWidgetIds[0]
                : (track?.id === widgetId
                    ? track.widgetGroup ?? remainingWidgetIds[0] ?? track.id
                    : track.id)
            const nextKind = track?.kind === 'widget-group' && remainingWidgetIds.length === 1
                ? remainingWidgetIds[0].split('#')[0]
                : track.kind
            return [{
                ...track,
                id: nextId,
                kind: nextKind,
                widgetGroup: remainingWidgetIds.length > 1 ? track.widgetGroup ?? null : null,
                widgetId: remainingWidgetIds.length === 1 ? remainingWidgetIds[0] : null,
                widgetIds: remainingWidgetIds,
                ...(Array.isArray(track.members) ? {members} : {}),
                ...(Array.isArray(track.clips) ? {clips} : {}),
            }]
        }

        if (ownWidgetIdMatches || trackHasReference) {
            return []
        }
        return [track]
    })

    return {
        version: timeline.version,
        journeySlug: timeline.journeySlug,
        sourceSignature: timeline.sourceSignature,
        source: timeline.source,
        direction: timeline.direction,
        fps: timeline.fps,
        timeline: timeline.timeline,
        widgetManifest: timeline.widgetManifest.filter(id => id !== widgetId),
        widgetClipBindings: Object.fromEntries(Object.entries(timeline.widgetClipBindings)
            .filter(([, boundWidgetId]) => boundWidgetId !== widgetId)),
        tracks,
    }
}

/**
 * Convert edited Replay phase events back into the clip configuration consumed
 * by interactive playback and deferred video export.
 *
 * Timeline clip bounds use seconds, while Replay clip instances store duration
 * in `params.duration`. The timeline row remains the source of ordering and
 * duration edits; widget rows are deliberately ignored here.
 *
 * @param {Object} options - Replay timeline and source clip configuration.
 * @param {Array} options.tracks - Public timeline track state.
 * @param {Object|null} options.clips - Current normalized Replay clips.
 * @returns {Object|null} Updated clip configuration, or null when no Replay row exists.
 */
export const resolveReplayTimelineClips = ({tracks, clips} = {}) => {
    const replayTrack = (Array.isArray(tracks) ? tracks : []).find(track => (
        track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID
    ))
    if (!replayTrack || !Array.isArray(replayTrack.clips)) {
        return null
    }

    const source = cloneReplayClips(clips)
    const sourceCatalog = source.catalog ?? source.definitions ?? {}
    const hasConfiguredClips = (source.start?.length ?? 0) > 0 || (source.stop?.length ?? 0) > 0
    const phaseEvents = replayTrack.clips.filter(clip => (
        clip?.kind === REPLAY_CLIP_SLOT_PRE_REPLAY || clip?.kind === REPLAY_CLIP_SLOT_POST_REPLAY
    ))
    if (phaseEvents.length === 0 && !hasConfiguredClips) {
        return null
    }

    const resolveSlot = slot => replayTrack.clips
        .map((event, index) => ({event, index}))
        .filter(({event}) => event?.kind === slot)
        .sort((left, right) => {
            const leftStart = finiteNumber(left.event.start) ?? left.index
            const rightStart = finiteNumber(right.event.start) ?? right.index
            return leftStart - rightStart || left.index - right.index
        })
        .map(({event}) => {
            const instance = event?.metadata?.clip ?? event?.clip
            const start = finiteNumber(event?.start)
            const end = finiteNumber(event?.end)
            if (!instance || typeof instance !== 'object' || start === null || end === null) {
                return null
            }

            return {
                ...instance,
                slot,
                enabled: instance.enabled !== false && event.enabled !== false,
                params: {
                    ...(instance.params ?? {}),
                    duration: Math.max(0, end - start),
                },
            }
        })
        .filter(Boolean)

    return {
        catalog: sourceCatalog,
        start: resolveSlot(REPLAY_CLIP_SLOT_PRE_REPLAY),
        stop: resolveSlot(REPLAY_CLIP_SLOT_POST_REPLAY),
    }
}

/**
 * Normalize the Journey-owned Replay video timeline snapshot.
 *
 * @param {Object|null} value - Persisted timeline data.
 * @returns {Object|null} Serializable snapshot or null when invalid.
 */
export const normalizeJourneyReplayVideoTimeline = value => {
    if (!value || typeof value !== 'object' || !Array.isArray(value.tracks)) {
        return null
    }

    let tracks
    try {
        tracks = JSON.parse(JSON.stringify(value.tracks))
    }
    catch {
        return null
    }

    const source = value.source && typeof value.source === 'object' ? value.source : {}
    const timeline = value.timeline && typeof value.timeline === 'object' ? value.timeline : {}
    const widgetManifest = normalizeReplayTimelineWidgetIds(value.widgetManifest)
    const widgetClipBindings = normalizeWidgetClipBindings(value.widgetClipBindings)
    const resolvedManifest = widgetManifest.length > 0
        ? normalizeReplayTimelineWidgetIds([...widgetManifest, ...Object.values(widgetClipBindings)])
        : normalizeReplayTimelineWidgetIds([
            ...resolveReplayTimelineWidgetIds(tracks),
            ...Object.values(widgetClipBindings),
        ])

    return {
        version: REPLAY_VIDEO_TIMELINE_VERSION,
        journeySlug: typeof value.journeySlug === 'string' ? value.journeySlug : null,
        sourceSignature: typeof value.sourceSignature === 'string' ? value.sourceSignature : null,
        source: {
            clipSignature: typeof source.clipSignature === 'string' ? source.clipSignature : null,
            replayDurationMillis: finiteNumber(source.replayDurationMillis),
            frameCount: finiteNumber(source.frameCount),
            frameIntervalMs: finiteNumber(source.frameIntervalMs),
        },
        direction: finiteNumber(value.direction),
        fps: finiteNumber(value.fps),
        timeline: {
            durationMillis: finiteNumber(timeline.durationMillis),
            rangeStartMillis: finiteNumber(timeline.rangeStartMillis),
            rangeEndMillis: finiteNumber(timeline.rangeEndMillis),
            currentTimeMillis: finiteNumber(timeline.currentTimeMillis),
        },
        widgetManifest: resolvedManifest,
        widgetClipBindings,
        tracks,
    }
}

/**
 * Check whether a saved timeline still describes the current Replay source.
 *
 * @param {Object|null} savedTimeline - Journey-owned snapshot.
 * @param {Object|null} projection - Current normalized Replay projection.
 * @returns {boolean} Whether its source ranges remain valid.
 */
export const isReplayTimelineSourceUnchanged = (savedTimeline, projection) => {
    const saved = normalizeJourneyReplayVideoTimeline(savedTimeline)
    if (!saved || !projection) {
        return false
    }

    return saved.source.clipSignature === (projection.source?.clipSignature ?? null)
        && saved.source.replayDurationMillis === finiteNumber(projection.source?.replayDurationMillis)
        && saved.direction === finiteNumber(projection.direction)
        && saved.fps === finiteNumber(projection.fps)
        && saved.timeline.durationMillis === finiteNumber(projection.durationMillis)
}

/**
 * Resolve the widget instances represented by one display row.
 *
 * @param {Object} track - Public timeline row.
 * @returns {string[]} Widget instance identifiers.
 */
const timelineWidgetIds = track => resolveReplayTimelineWidgetIds([track])

/**
 * Find the saved row that represents one or more current widget instances.
 *
 * @param {Object} track - Current or saved timeline row.
 * @param {Array} savedTracks - Candidate saved rows.
 * @returns {Object|null} Matching row or null.
 */
const findSavedTrack = (track, savedTracks) => {
    const widgetIds = new Set(timelineWidgetIds(track))
    if (widgetIds.size === 0) {
        return null
    }

    return savedTracks.find(savedTrack => timelineWidgetIds(savedTrack).some(id => widgetIds.has(id))) ?? null
}

/**
 * Carry saved track and clip state onto a freshly projected source row.
 *
 * @param {Object} baseTrack - Current source row.
 * @param {Object|null} savedTrack - Saved row with user visibility state.
 * @returns {Object} Current row with saved visibility and enablement.
 */
const preserveTimelineWidgetState = (baseTrack, savedTrack) => {
    if (!savedTrack) {
        return baseTrack
    }

    const clipsById = new Map((savedTrack.clips ?? []).map(clip => [String(clip.id), clip]))
    return Object.assign({}, baseTrack, {
        visible: savedTrack.visible,
        ...(savedTrack.enabled !== undefined ? {enabled: savedTrack.enabled} : {}),
        clips: (baseTrack.clips ?? []).map(clip => {
            const savedClip = clipsById.get(String(clip.id))
            return savedClip ? {
                ...clip,
                visible: savedClip.visible,
                ...(savedClip.enabled !== undefined ? {enabled: savedClip.enabled} : {}),
            } : clip
        }),
    })
}

/**
 * Resolve previous autogenerated ranges used by the two Replay stats widgets.
 * @param {Object|null} projection - Fresh canonical Replay projection.
 * @returns {Object|null} Legacy ranges by widget type.
 */
const resolveLegacyReplayStatsRanges = projection => {
    const timeline = projection?.timeline
    const replayPhase = timeline?.replayPhase
    const frameIntervalMillis = finiteNumber(timeline?.frameIntervalMs)
    const replayStartMillis = finiteNumber(replayPhase?.startMillis)
    const replayEndMillis = finiteNumber(replayPhase?.endMillis)
    const timelineEndMillis = finiteNumber(timeline?.durationMillis)
    if (!timeline || !replayPhase || frameIntervalMillis === null || frameIntervalMillis <= 0
        || replayStartMillis === null || replayEndMillis === null || timelineEndMillis === null) {
        return null
    }

    const replayStartFrame = resolveReplayVideoFramePhase({
        timeline,
        frameTimeMs: replayStartMillis,
    })
    const replayFrameCount = finiteNumber(replayStartFrame?.replayFrameCount)
    if (replayFrameCount === null) {
        return null
    }

    const terminalFrameIndex = Math.max(0, replayFrameCount - 2)
    const terminalStartMillis = Math.max(
        replayStartMillis,
        Math.min(
            replayEndMillis,
            replayStartMillis
                + Math.max(0, finiteNumber(replayPhase.startPOIPauseMillis) ?? 0)
                + (terminalFrameIndex * frameIntervalMillis),
        ),
    )

    return {
        'dynamic-stats-widget': [{
            startMillis: replayStartMillis,
            endMillis: terminalStartMillis,
        }, {
            startMillis: replayStartMillis,
            endMillis: replayEndMillis,
        }],
        'journey-stats-widget': [{
            startMillis: terminalStartMillis,
            endMillis: timelineEndMillis,
        }, {
            startMillis: replayStartMillis,
            endMillis: timelineEndMillis,
        }, {
            startMillis: replayStartMillis,
            endMillis: replayEndMillis,
        }],
    }
}

/**
 * Resolve a persisted Timeline clip's absolute range in milliseconds.
 * @param {Object} clip - Persisted Timeline clip.
 * @returns {{startMillis: number, endMillis: number}|null} Clip range or null.
 */
const resolveTimelineClipRange = clip => {
    const startMillis = finiteNumber(clip?.startMillis)
        ?? (finiteNumber(clip?.start) === null ? null : Number(clip.start) * 1000)
    const endMillis = finiteNumber(clip?.endMillis)
        ?? (finiteNumber(clip?.end) === null ? null : Number(clip.end) * 1000)
    return startMillis === null || endMillis === null
        ? null
        : {startMillis, endMillis}
}

/**
 * Migrate autogenerated stats ranges and attach the Replay parent link.
 * @param {Object} options - Saved track, fresh track, and legacy range map.
 * @returns {Object} Saved or migrated widget track.
 */
const migrateLegacyReplayStatsTrack = ({savedTrack, baseTrack, legacyRanges}) => {
    const savedClips = savedTrack?.clips ?? []
    const baseClips = baseTrack?.clips ?? []
    if (savedClips.length === 0 || baseClips.length === 0) {
        return savedTrack
    }

    const baseClipsById = new Map(baseClips.map(clip => [String(clip.id), clip]))
    const fallbackStatsParent = baseClips.find(clip => {
        const widgetType = String(clip.kind ?? clip.type ?? clip.metadata?.widgetId ?? clip.widgetId ?? '')
            .split('#')[0]
        return REPLAY_STATS_WIDGET_TYPES.has(widgetType) && clip.relativeTo
    })
    let changed = false
    const clips = savedClips.map(savedClip => {
        const widgetType = String(savedClip.kind
            ?? savedClip.type
            ?? savedClip.metadata?.widgetId
            ?? savedClip.widgetId
            ?? '').split('#')[0]
        if (!REPLAY_STATS_WIDGET_TYPES.has(widgetType)) {
            return savedClip
        }

        const baseClip = baseClipsById.get(String(savedClip.id))
        const statsParent = baseClip?.relativeTo ? baseClip : fallbackStatsParent
        if (!statsParent?.relativeTo) {
            return savedClip
        }

        const savedRange = resolveTimelineClipRange(savedClip)
        const matchesLegacyRange = (legacyRanges?.[widgetType] ?? []).some(legacyRange => (
            savedRange
            && Math.abs(savedRange.startMillis - legacyRange.startMillis) <= 1
            && Math.abs(savedRange.endMillis - legacyRange.endMillis) <= 1
        ))
        changed = true
        if (matchesLegacyRange && baseClip) {
            return {
                ...baseClip,
                ...(savedClip.visible !== undefined ? {visible: savedClip.visible} : {}),
                ...(savedClip.enabled !== undefined ? {enabled: savedClip.enabled} : {}),
            }
        }

        return {
            ...savedClip,
            relativeTo: statsParent.relativeTo,
            bounds: statsParent.bounds ?? 'parent',
        }
    })
    if (!changed) {
        return savedTrack
    }

    return {...savedTrack, clips}
}

/**
 * Restore saved widget rows against the current source projection.
 *
 * Exact projections restore their complete editor state. A changed widget
 * catalogue with an unchanged Replay source keeps saved row order, visibility,
 * and removals while appending newly registered widgets. Changed Replay source
 * ranges use the fresh projection.
 *
 * @param {Object} options - Restoration inputs.
 * @param {Array} options.baseTracks - Fresh display rows.
 * @param {Object|null} options.savedTimeline - Persisted Journey snapshot.
 * @param {Object} options.projection - Current Replay projection.
 * @returns {Array} Restored display rows.
 */
export const restoreReplayTimelineTracks = ({baseTracks, savedTimeline, projection} = {}) => {
    const currentBaseTracks = Array.isArray(baseTracks) ? baseTracks : []
    const saved = normalizeJourneyReplayVideoTimeline(savedTimeline)
    if (!saved) {
        return currentBaseTracks
    }
    if (saved.sourceSignature === projection?.signature) {
        return saved.tracks
    }

    const sameSource = isReplayTimelineSourceUnchanged(saved, projection)
    const savedWidgetTracks = saved.tracks.filter(track => track?.id !== REPLAY_TRACK_ID
        && track?.kind !== REPLAY_TRACK_ID)
    const manifest = new Set(saved.widgetManifest)
    const baseWidgetTracks = currentBaseTracks.filter(track => track?.id !== REPLAY_TRACK_ID
        && track?.kind !== REPLAY_TRACK_ID)
    const baseReplayTrack = currentBaseTracks.find(track => track?.id === REPLAY_TRACK_ID
        || track?.kind === REPLAY_TRACK_ID)

    if (!sameSource) {
        const restoredWidgetTracks = savedWidgetTracks.map(savedTrack => {
            const currentTrack = findSavedTrack(savedTrack, baseWidgetTracks)
            return currentTrack ? preserveTimelineWidgetState(currentTrack, savedTrack) : savedTrack
        })
        const restoredWidgetIds = new Set(resolveReplayTimelineWidgetIds(restoredWidgetTracks))
        const newlyRegisteredTracks = baseWidgetTracks.filter(track => {
            const ids = timelineWidgetIds(track)
            return ids.some(id => !manifest.has(id) && !restoredWidgetIds.has(id))
        })
        return baseReplayTrack
            ? [...restoredWidgetTracks, ...newlyRegisteredTracks, baseReplayTrack]
            : [...restoredWidgetTracks, ...newlyRegisteredTracks]
    }

    const legacyStatsRanges = resolveLegacyReplayStatsRanges(projection)
    const restoredWidgetTracks = savedWidgetTracks.map(savedTrack => {
        const currentTrack = findSavedTrack(savedTrack, baseWidgetTracks)
        return currentTrack
            ? migrateLegacyReplayStatsTrack({savedTrack, baseTrack: currentTrack, legacyRanges: legacyStatsRanges})
            : savedTrack
    })
    const knownSavedIds = new Set(resolveReplayTimelineWidgetIds(restoredWidgetTracks))
    const newlyRegisteredTracks = baseWidgetTracks.filter(track => {
        const ids = timelineWidgetIds(track)
        return ids.some(id => !manifest.has(id) && !knownSavedIds.has(id))
    })
    const savedReplayTrack = saved.tracks.find(track => track?.id === REPLAY_TRACK_ID
        || track?.kind === REPLAY_TRACK_ID)

    return [
        ...restoredWidgetTracks,
        ...newlyRegisteredTracks,
        savedReplayTrack ?? baseReplayTrack,
    ].filter(Boolean)
}
