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
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    ARROW_WIDGET,
    COMPASS_WIDGET,
    CREDITS_WIDGET,
    DYNAMIC_TIME_WIDGET,
    JOURNEY_STATS_WIDGET,
    LOGO_WIDGET,
    PROFILE_WIDGET,
    TEXT_WIDGET,
} from '@Core/constants'

const REPLAY_VIDEO_TIMELINE_VERSION = 1
const REPLAY_TRACK_ID = 'replay'
const REPLAY_CLIP_SLOT_PRE_REPLAY = 'pre-replay'
const REPLAY_CLIP_SLOT_POST_REPLAY = 'post-replay'
const REPLAY_PARENT_BOUND_WIDGET_TYPES = new Set([
    'dynamic-stats-widget',
    DYNAMIC_TIME_WIDGET,
    PROFILE_WIDGET,
])
const FIXED_FULL_DURATION_WIDGET_TYPES = new Set([CREDITS_WIDGET, LOGO_WIDGET])
const REPLAY_INDEPENDENT_WIDGET_TYPES = new Set([
    ARROW_WIDGET,
    COMPASS_WIDGET,
    JOURNEY_STATS_WIDGET,
    TEXT_WIDGET,
])
const GENERATED_TIMELINE_TRACK_ID = /^track-\d+(?:-\d+)?$/
const GENERATED_REPLAY_TRACK_LABEL = /^Track \d+$/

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
 * Resolve the Logo or Credits widget type represented by a track.
 *
 * @param {Object} track - Public timeline track.
 * @returns {string|null} Fixed widget type or null for other tracks.
 */
const resolveFixedFullDurationWidgetType = (track, clip = null) => [
    track?.kind,
    track?.id,
    track?.widgetId,
    clip?.kind,
    clip?.widgetId,
    clip?.metadata?.widgetId,
]
    .map(value => String(value ?? '').split('#')[0])
    .find(widgetType => FIXED_FULL_DURATION_WIDGET_TYPES.has(widgetType)) ?? null

/**
 * Resolve the canonical title for a fixed Logo or Credits track.
 *
 * @param {string} widgetType - Fixed video widget type.
 * @returns {string} Canonical display name.
 */
const resolveFixedFullDurationWidgetLabel = widgetType => widgetType === LOGO_WIDGET ? 'Logo' : 'Credits'

/**
 * Normalize a track label for duplicate detection.
 *
 * @param {string} label - Candidate track label.
 * @returns {string} Trimmed, case-insensitive comparison key.
 */
const normalizeReplayTrackLabel = label => String(label ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase()

/**
 * Restore projection-owned title capabilities while preserving custom names.
 *
 * @param {Object} projectedTrack - Current projection track.
 * @param {Object} savedTrack - Journey-owned track snapshot.
 * @returns {Object} Restored title and editing properties.
 */
const resolveReplayTimelineTrackTitle = (projectedTrack, savedTrack) => {
    const fixedWidgetType = resolveFixedFullDurationWidgetType(projectedTrack)
    if (fixedWidgetType) {
        const label = resolveFixedFullDurationWidgetLabel(fixedWidgetType)
        return {label, defaultLabel: label, legacyLabel: label, labelEditable: false}
    }

    const defaultLabel = savedTrack.defaultLabel ?? projectedTrack.defaultLabel ?? projectedTrack.label
    const isLegacyDefaultLabel = !Object.hasOwn(savedTrack, 'defaultLabel')
        && typeof projectedTrack.legacyLabel === 'string'
        && savedTrack.label === projectedTrack.legacyLabel
    return {
        label: isLegacyDefaultLabel
            ? projectedTrack.label
            : savedTrack.label ?? projectedTrack.label,
        defaultLabel: isLegacyDefaultLabel
            ? projectedTrack.defaultLabel ?? projectedTrack.label
            : defaultLabel,
        legacyLabel: projectedTrack.legacyLabel ?? savedTrack.legacyLabel,
        labelEditable: projectedTrack.labelEditable === true,
    }
}

/**
 * Restore current projected track titles while retaining saved clip edits.
 *
 * @param {Array} tracks - Saved or restored track definitions.
 * @param {Array} baseTracks - Current projection tracks.
 * @returns {Array} Tracks with current title capabilities.
 */
const restoreReplayTimelineTrackTitles = (tracks, baseTracks) => (tracks ?? []).map(track => {
    const projectedTrack = (baseTracks ?? []).find(candidate => String(candidate.id) === String(track.id))
        ?? findSavedTrack(track, baseTracks ?? [])
    if (projectedTrack) {
        return {
            ...projectedTrack,
            ...track,
            ...resolveReplayTimelineTrackTitle(projectedTrack, track),
        }
    }

    const fixedWidgetType = resolveFixedFullDurationWidgetType(track)
    if (!fixedWidgetType) {
        return track
    }
    const label = resolveFixedFullDurationWidgetLabel(fixedWidgetType)
    return {...track, label, defaultLabel: label, legacyLabel: label, labelEditable: false, editable: false}
})

/**
 * Keep persisted names stable while resolving duplicate track titles.
 *
 * Existing unique names are never recalculated when row order changes. A
 * duplicate generated `Track N` title gets the next available number, while a
 * duplicate custom title gets a numeric suffix.
 *
 * @param {Array} tracks - Timeline tracks to normalize.
 * @returns {Array} Tracks with unique display labels.
 */
export const ensureUniqueReplayTimelineTrackLabels = tracks => {
    const sourceTracks = Array.isArray(tracks) ? tracks : []
    const updatedTracks = new Map()
    const usedLabels = new Set()
    /**
     * Reserve a title, adding a suffix when another track already uses it.
     *
     * @param {Object} track - Timeline row owning the title.
     * @param {string} label - Candidate title to reserve.
     * @returns {void}
     */
    const reserveUniqueLabel = (track, label) => {
        const key = normalizeReplayTrackLabel(label)
        if (!key || !usedLabels.has(key)) {
            if (key) {
                usedLabels.add(key)
            }
            updatedTracks.set(track, label === track.label ? track : {...track, label})
            return
        }

        let suffix = 2
        let uniqueLabel = `${label} (${suffix})`
        while (usedLabels.has(normalizeReplayTrackLabel(uniqueLabel))) {
            suffix += 1
            uniqueLabel = `${label} (${suffix})`
        }
        usedLabels.add(normalizeReplayTrackLabel(uniqueLabel))
        updatedTracks.set(track, {...track, label: uniqueLabel})
    }

    for (const track of sourceTracks.filter(candidate => resolveFixedFullDurationWidgetType(candidate))) {
        const widgetType = resolveFixedFullDurationWidgetType(track)
        const label = resolveFixedFullDurationWidgetLabel(widgetType)
        usedLabels.add(normalizeReplayTrackLabel(label))
        updatedTracks.set(track, {
            ...track,
            label,
            defaultLabel: label,
            legacyLabel: label,
            editable: false,
            labelEditable: false,
        })
    }

    const replayTracks = sourceTracks.filter(track => (
        !updatedTracks.has(track)
        && (track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID)
    ))
    for (const track of replayTracks) {
        reserveUniqueLabel(track, String(track?.label ?? 'Replay').trim())
    }

    /**
     * Identify an untouched numbered title generated by the projection.
     *
     * @param {Object} track - Timeline row to inspect.
     * @returns {boolean} Whether the current title is an automatic default.
     */
    const isGeneratedLabel = track => typeof track?.label === 'string'
        && GENERATED_REPLAY_TRACK_LABEL.test(track.label)
        && (track?.defaultLabel == null || track.defaultLabel === track.label)
    const customTracks = sourceTracks.filter(track => !updatedTracks.has(track) && !isGeneratedLabel(track))
    for (const track of customTracks) {
        reserveUniqueLabel(track, String(track?.label ?? '').trim())
    }

    let nextTrackNumber = 1
    const generatedTracks = sourceTracks.filter(track => !updatedTracks.has(track) && isGeneratedLabel(track))
    for (const track of generatedTracks) {
        if (!usedLabels.has(normalizeReplayTrackLabel(track.label))) {
            usedLabels.add(normalizeReplayTrackLabel(track.label))
            updatedTracks.set(track, track)
            continue
        }

        let label = `Track ${nextTrackNumber}`
        while (usedLabels.has(normalizeReplayTrackLabel(label))) {
            nextTrackNumber += 1
            label = `Track ${nextTrackNumber}`
        }
        usedLabels.add(normalizeReplayTrackLabel(label))
        updatedTracks.set(track, {...track, label, defaultLabel: label})
        nextTrackNumber += 1
    }

    return sourceTracks.map(track => updatedTracks.get(track) ?? track)
}

/**
 * Resolve the text widget instance associated with one projected clip.
 *
 * @param {Object} track - Timeline track containing the clip.
 * @param {Object} clip - Timeline clip to inspect.
 * @returns {string|null} Text widget instance identifier.
 */
const resolveTextWidgetId = (track, clip) => [
    clip?.widgetId,
    clip?.metadata?.widgetId,
    track?.widgetId,
    ...(Array.isArray(track?.widgetIds) ? track.widgetIds : []),
    normalizeReplayTimelineWidgetIds([track?.id]).find(widgetId => widgetId.split('#')[0] === TEXT_WIDGET),
].find(widgetId => typeof widgetId === 'string' && widgetId.split('#')[0] === TEXT_WIDGET) ?? null

/**
 * Refresh saved text clip names from their current displayed widget text.
 *
 * @param {Array} tracks - Restored tracks and clips.
 * @param {Array} baseTracks - Current projection tracks.
 * @returns {Array} Tracks with current text clip names.
 */
const refreshReplayTextClipLabels = (tracks, baseTracks) => {
    const labelsByWidgetId = new Map()
    for (const track of baseTracks ?? []) {
        for (const clip of track?.clips ?? []) {
            const widgetId = resolveTextWidgetId(track, clip)
            if (widgetId && typeof clip?.label === 'string') {
                labelsByWidgetId.set(widgetId, clip.label)
            }
        }
    }

    return (tracks ?? []).map(track => {
        let changed = false
        const clips = (track?.clips ?? []).map(clip => {
            const widgetId = resolveTextWidgetId(track, clip)
            if (!widgetId || !labelsByWidgetId.has(widgetId)) {
                return clip
            }
            const label = labelsByWidgetId.get(widgetId)
            if (clip.label === label) {
                return clip
            }
            changed = true
            return {...clip, label}
        })
        return changed ? {...track, clips} : track
    })
}

/**
 * Finalize restored tracks with current labels and fixed-widget ranges.
 *
 * @param {Object} options - Restoration inputs.
 * @param {Array} options.tracks - Saved or restored tracks.
 * @param {Array} options.baseTracks - Current projection tracks.
 * @param {number} [options.durationMillis] - Current preparation duration.
 * @returns {Array} Final restored tracks.
 */
const finalizeReplayTimelineTracks = ({tracks, baseTracks, durationMillis} = {}) => {
    const titledTracks = restoreReplayTimelineTrackTitles(tracks, baseTracks)
    const fixedWidgetTracks = synchronizeReplayFixedWidgetTracks({
        tracks: titledTracks,
        baseTracks,
        durationMillis,
    })
    return ensureUniqueReplayTimelineTrackLabels(
        refreshReplayTextClipLabels(fixedWidgetTracks, baseTracks),
    )
}

/**
 * Resolve the effective edit duration without letting Logo or Credits pin it.
 *
 * Timeline's extend policy retains its previous duration after clips are
 * shortened. Recompute the end from the canonical Replay duration and current
 * non-fixed clip bounds so that this stale local duration can contract again.
 *
 * @param {Object} options - Timeline tracks and canonical minimum duration.
 * @param {Array} options.tracks - Current public Timeline tracks.
 * @param {number} [options.minimumDurationMillis=0] - Canonical Replay duration.
 * @returns {number} Effective timeline duration in milliseconds.
 */
export const resolveReplayTimelineDurationMillis = ({tracks, minimumDurationMillis = 0} = {}) => {
    const minimum = finiteNumber(minimumDurationMillis) ?? 0
    const maximumClipEnd = (Array.isArray(tracks) ? tracks : []).reduce((trackEnd, track) => {
        const clips = Array.isArray(track?.clips) ? track.clips : Array.isArray(track?.actions) ? track.actions : []
        const latestEnd = clips.reduce((clipEnd, clip) => {
            if (resolveFixedFullDurationWidgetType(track, clip)) {
                return clipEnd
            }

            const endSeconds = finiteNumber(clip?.end)
            const endMillis = finiteNumber(clip?.endMillis)
                ?? (endSeconds === null ? null : endSeconds * 1000)
            return endMillis === null ? clipEnd : Math.max(clipEnd, endMillis)
        }, 0)
        return Math.max(trackEnd, latestEnd)
    }, 0)

    return Math.max(0, minimum, maximumClipEnd)
}

/**
 * Keep fixed widget clips aligned with the full preparation duration.
 *
 * @param {Object} options - Timeline tracks, source tracks, and total duration.
 * @param {Array} options.tracks - Current or saved timeline tracks.
 * @param {Array} options.baseTracks - Fresh tracks from the canonical projection.
 * @param {number} [options.durationMillis] - Current total timeline duration.
 * @returns {Array} Tracks with full-duration Logo and Credits clips.
 */
export const synchronizeReplayFixedWidgetTracks = ({tracks, baseTracks, durationMillis} = {}) => {
    const currentTracks = Array.isArray(tracks) ? tracks : []
    const projectedTracks = Array.isArray(baseTracks) ? baseTracks : []
    const requestedDurationMillis = finiteNumber(durationMillis)

    return currentTracks.map(track => {
        const fixedWidgetType = resolveFixedFullDurationWidgetType(track)
        if (!fixedWidgetType) {
            return track
        }
        const label = resolveFixedFullDurationWidgetLabel(fixedWidgetType)

        const projectedTrack = projectedTracks.find(candidate => String(candidate.id) === String(track.id))
            ?? projectedTracks.find(candidate => resolveFixedFullDurationWidgetType(candidate) === fixedWidgetType)
        const projectedClips = Array.isArray(projectedTrack?.clips) ? projectedTrack.clips : []
        const savedClips = Array.isArray(track.clips) ? track.clips : []
        if (projectedTrack && projectedClips.length === 0) {
            return {
                ...projectedTrack,
                ...track,
                label,
                defaultLabel: label,
                legacyLabel: label,
                editable: false,
                labelEditable: false,
                clips: [],
            }
        }

        const clipTemplates = projectedClips.length > 0 ? projectedClips : savedClips
        if (clipTemplates.length === 0) {
            return {
                ...track,
                label,
                defaultLabel: label,
                legacyLabel: label,
                editable: false,
                labelEditable: false,
            }
        }

        const projectedEndSeconds = finiteNumber(projectedClips[0]?.end)
        const currentEndSeconds = finiteNumber(clipTemplates[0]?.end)
        const endMillis = requestedDurationMillis
            ?? (projectedEndSeconds === null ? null : projectedEndSeconds * 1000)
            ?? (currentEndSeconds === null ? null : currentEndSeconds * 1000)
            ?? 0
        const endSeconds = Math.max(0, endMillis) / 1000
        const savedClipsById = new Map(savedClips.map(clip => [String(clip.id), clip]))
        const clips = clipTemplates.slice(0, 1).map((clip, index) => {
            const savedClip = savedClipsById.get(String(clip.id)) ?? savedClips[index] ?? {}
            const hasMillisecondRange = Object.hasOwn(clip, 'startMillis')
                || Object.hasOwn(clip, 'endMillis')
                || Object.hasOwn(savedClip, 'startMillis')
                || Object.hasOwn(savedClip, 'endMillis')

            return {
                ...clip,
                ...savedClip,
                id: clip.id ?? savedClip.id,
                start: 0,
                end: endSeconds,
                duration: endSeconds,
                editable: false,
                resizable: false,
                ...(hasMillisecondRange ? {
                    startMillis: 0,
                    endMillis: Math.max(0, endMillis),
                    durationMillis: Math.max(0, endMillis),
                } : {}),
            }
        })

        return {
            ...projectedTrack,
            ...track,
            label,
            defaultLabel: label,
            legacyLabel: label,
            editable: false,
            labelEditable: false,
            clips,
        }
    })
}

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
 * Collect widget instances that still own at least one clip in a saved timeline.
 *
 * The manifest also records widgets that used to exist, so it cannot establish
 * that a widget clip is still present. Only clips on widget tracks count here;
 * stale clip bindings whose clip was removed are ignored.
 *
 * @param {Object|null} value - Timeline snapshot or raw track array.
 * @returns {string[]} Widget IDs referenced by current widget clips.
 */
export const resolveReplayTimelineWidgetClipIds = value => {
    const timeline = Array.isArray(value) ? {tracks: value} : value ?? {}
    const tracks = Array.isArray(timeline.tracks) ? timeline.tracks : []
    const widgetClipBindings = normalizeWidgetClipBindings(timeline.widgetClipBindings)
    const ids = []

    for (const track of tracks) {
        if (track?.id === REPLAY_TRACK_ID || track?.kind === REPLAY_TRACK_ID) {
            continue
        }

        const trackIds = normalizeReplayTimelineWidgetIds([
            track?.widgetId,
            ...(Array.isArray(track?.widgetIds) ? track.widgetIds : []),
            ...(Array.isArray(track?.members) ? track.members.map(member => member?.id) : []),
            ...(!track?.widgetId
                && !(Array.isArray(track?.widgetIds) && track.widgetIds.length > 0)
                && !(Array.isArray(track?.members) && track.members.length > 0)
                && !track?.widgetGroup
                && track?.isGroup !== true
                && track?.kind !== 'track'
                && track?.kind !== 'widget-group'
                    ? [track?.id]
                    : []),
        ])

        for (const clip of Array.isArray(track?.clips) ? track.clips : []) {
            const boundWidgetId = widgetClipBindings[String(clip?.id ?? '')]
            const clipIds = normalizeReplayTimelineWidgetIds([
                clip?.widgetId,
                clip?.metadata?.widgetId,
                boundWidgetId,
            ])
            ids.push(...(clipIds.length > 0 ? clipIds : trackIds))
        }
    }

    return normalizeReplayTimelineWidgetIds(ids)
}

/**
 * Build the complete widget manifest from current rows and an earlier snapshot.
 *
 * The manifest retains known widget IDs so Replay can keep those widgets
 * mounted and resolve their absence as hidden until the widget itself is deleted.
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
 * This operation removes both the manifest identity and saved row references
 * when the associated widget is deleted from the composition.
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
 * Discard clip undo history when Expert preparation closes or recording starts.
 *
 * Widget clip bindings are needed while Timeline can still redo a removed
 * clip. Once the editor is left, bindings to clips that no longer exist and
 * widget IDs with no active clips can be removed safely.
 *
 * @param {Object|null} value - Journey-owned timeline snapshot.
 * @returns {Object|null} Timeline without orphaned widget history.
 */
export const finalizeReplayTimelineWidgetHistory = value => {
    const timeline = normalizeJourneyReplayVideoTimeline(value)
    if (!timeline) {
        return null
    }

    const widgetClipIds = new Set(timeline.tracks
        .filter(track => track?.id !== REPLAY_TRACK_ID && track?.kind !== REPLAY_TRACK_ID)
        .flatMap(track => (track?.clips ?? []).map(clip => String(clip?.id ?? '')))
        .filter(Boolean))
    const activeWidgetIds = new Set(resolveReplayTimelineWidgetClipIds(timeline))
    const allWidgetIds = new Set([
        ...timeline.widgetManifest,
        ...resolveReplayTimelineWidgetIds(timeline.tracks),
        ...Object.values(timeline.widgetClipBindings),
    ])
    const cleanedTimeline = [...allWidgetIds].filter(widgetId => (
        ![CREDITS_WIDGET, LOGO_WIDGET].includes(widgetId.split('#')[0])
        && !activeWidgetIds.has(widgetId)
    )).reduce((current, widgetId) => removeReplayTimelineWidget(current, widgetId) ?? current, timeline)

    return {
        ...cleanedTimeline,
        widgetClipBindings: Object.fromEntries(Object.entries(cleanedTimeline.widgetClipBindings)
            .filter(([clipId]) => widgetClipIds.has(clipId))),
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
 * Resolve a persisted Timeline clip's absolute range in milliseconds.
 *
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
 * Clamp a saved clip into the current timeline or linked Replay interval.
 *
 * @param {Object} clip - Saved clip range.
 * @param {Object|null} bounds - Millisecond interval available to the clip.
 * @returns {{startMillis: number, endMillis: number}|null} Bounded range or null.
 */
const clampSavedTimelineClipRange = (clip, bounds) => {
    const range = resolveTimelineClipRange(clip)
    if (!range || !bounds || bounds.endMillis <= bounds.startMillis) {
        return null
    }

    const availableMillis = bounds.endMillis - bounds.startMillis
    const durationMillis = Math.min(Math.max(0, range.endMillis - range.startMillis), availableMillis)
    const latestStartMillis = bounds.endMillis - durationMillis
    const startMillis = Math.max(bounds.startMillis, Math.min(range.startMillis, latestStartMillis))
    return {startMillis, endMillis: startMillis + durationMillis}
}

/**
 * Determine whether a saved clip belongs to a widget with independent video timing.
 *
 * @param {Object} options - Saved and projected widget rows and clips.
 * @returns {boolean} Whether the clip uses the full video timeline bounds.
 */
const isReplayIndependentWidgetClip = ({savedTrack, baseTrack, savedClip, baseClip} = {}) => (
    [savedClip, baseClip, savedTrack, baseTrack].some(item => [
        item?.widgetId,
        item?.metadata?.widgetId,
        item?.kind,
        item?.type,
        item?.id,
    ].some(value => REPLAY_INDEPENDENT_WIDGET_TYPES.has(String(value ?? '').split('#')[0])))
)

/**
 * Preserve one saved clip while refreshing its projection metadata and bounds.
 *
 * @param {Object} options - Saved and projected clip data.
 * @param {Object} options.savedClip - Persisted clip edit.
 * @param {Object|null} options.baseClip - Current projected clip with metadata.
 * @param {number|null} options.durationMillis - Current full timeline duration.
 * @param {Object|null} options.replayClip - Current Replay parent clip.
 * @param {boolean} options.replayBound - Whether the projected row is Replay-bound.
 * @param {boolean} options.independent - Whether the clip uses full video bounds.
 * @returns {Object} Saved clip with current bounds and parent reference.
 */
const preserveTimelineWidgetClip = ({
    savedClip,
    baseClip,
    durationMillis,
    replayClip,
    replayBound,
    independent,
}) => {
    const clip = Object.assign({}, baseClip ?? {}, savedClip)
    const isReplayBound = independent !== true && (replayBound === true || Boolean(baseClip?.relativeTo
        || baseClip?.bounds === 'parent'
        || savedClip.relativeTo
        || savedClip.bounds === 'parent'))
    const replayBounds = resolveTimelineClipRange(replayClip)
    const timelineEndMillis = finiteNumber(durationMillis)
    const timelineBounds = timelineEndMillis === null
        ? null
        : {startMillis: 0, endMillis: Math.max(0, timelineEndMillis)}
    const bounds = isReplayBound && replayBounds ? replayBounds : timelineBounds
    const range = clampSavedTimelineClipRange(savedClip, bounds)

    if (range) {
        clip.start = range.startMillis / 1000
        clip.end = range.endMillis / 1000
        if (Object.hasOwn(clip, 'startMillis')) {
            clip.startMillis = range.startMillis
        }
        if (Object.hasOwn(clip, 'endMillis')) {
            clip.endMillis = range.endMillis
        }
    }

    if (independent) {
        delete clip.relativeTo
        delete clip.bounds
    }
    else if (isReplayBound) {
        if (replayClip?.id !== null && replayClip?.id !== undefined) {
            clip.relativeTo = replayClip.id
            clip.bounds = 'parent'
        }
        else {
            delete clip.relativeTo
            delete clip.bounds
        }
    }

    return clip
}

/**
 * Preserve saved widget clips and removals on a freshly projected source row.
 *
 * @param {Object} baseTrack - Current source row.
 * @param {Object|null} savedTrack - Saved row with user clip edits.
 * @param {Object} options - Current timeline bounds.
 * @param {number|null} options.durationMillis - Current full timeline duration.
 * @param {Object|null} options.replayClip - Current Replay parent clip.
 * @returns {Object} Current row with saved visibility and clip edits.
 */
const preserveTimelineWidgetState = (baseTrack, savedTrack, {durationMillis, replayClip} = {}) => {
    if (!savedTrack) {
        return baseTrack
    }

    const baseClipsById = new Map((baseTrack.clips ?? []).map(clip => [String(clip.id), clip]))
    const savedClips = Array.isArray(savedTrack.clips) ? savedTrack.clips : baseTrack.clips ?? []
    const replayBound = (baseTrack.clips ?? []).some(clip => clip?.relativeTo || clip?.bounds === 'parent')
        || savedClips.some(clip => clip?.relativeTo || clip?.bounds === 'parent')
    return Object.assign({}, baseTrack, {
        ...resolveReplayTimelineTrackTitle(baseTrack, savedTrack),
        visible: savedTrack.visible,
        ...(savedTrack.enabled !== undefined ? {enabled: savedTrack.enabled} : {}),
        clips: savedClips.map(savedClip => {
            const baseClip = baseClipsById.get(String(savedClip.id)) ?? null
            const independent = isReplayIndependentWidgetClip({
                savedTrack,
                baseTrack,
                savedClip,
                baseClip,
            })
            return preserveTimelineWidgetClip({
                savedClip,
                baseClip,
                durationMillis,
                replayClip,
                replayBound: independent ? false : replayBound,
                independent,
            })
        }),
    })
}

/**
 * Attach Replay parent bounds without replacing saved Replay-bound clip ranges.
 * @param {Object} options - Saved track, fresh track, and current bounds.
 * @returns {Object} Saved or migrated widget track.
 */
const migrateLegacyReplayBoundWidgetTrack = ({savedTrack, baseTrack, durationMillis, replayClip}) => {
    const savedClips = savedTrack?.clips ?? []
    const baseClips = baseTrack?.clips ?? []
    if (savedClips.length === 0 || baseClips.length === 0) {
        return savedTrack
    }

    const baseClipsById = new Map(baseClips.map(clip => [String(clip.id), clip]))
    const fallbackReplayParent = baseClips.find(clip => {
        const widgetType = String(clip.kind ?? clip.type ?? clip.metadata?.widgetId ?? clip.widgetId ?? '')
            .split('#')[0]
        return REPLAY_PARENT_BOUND_WIDGET_TYPES.has(widgetType) && clip.relativeTo
    })
    let changed = false
    const clips = savedClips.map(savedClip => {
        const widgetType = String(savedClip.kind
            ?? savedClip.type
            ?? savedClip.metadata?.widgetId
            ?? savedClip.widgetId
            ?? '').split('#')[0]
        if (!REPLAY_PARENT_BOUND_WIDGET_TYPES.has(widgetType)) {
            return savedClip
        }

        const baseClip = baseClipsById.get(String(savedClip.id))
        const replayParent = baseClip?.relativeTo ? baseClip : fallbackReplayParent
        if (!replayParent?.relativeTo) {
            return savedClip
        }

        changed = true
        return preserveTimelineWidgetClip({
            savedClip,
            baseClip: baseClip ?? replayParent,
            durationMillis,
            replayClip,
            replayBound: true,
        })
    })
    if (!changed) {
        return savedTrack
    }

    return {...savedTrack, clips}
}

/**
 * Remove stale Replay parent bounds from independent widget clips on saved timelines.
 *
 * @param {Object} options - Saved rows and current projection bounds.
 * @param {Array} options.savedTracks - Persisted timeline rows.
 * @param {Array} options.baseTracks - Current projected timeline rows.
 * @param {number|null} options.durationMillis - Current full video duration.
 * @returns {Array} Rows with independent widget clips restored against video bounds.
 */
const restoreIndependentWidgetClipBounds = ({savedTracks, baseTracks, durationMillis} = {}) => {
    const baseWidgetTracks = (baseTracks ?? []).filter(track => track?.id !== REPLAY_TRACK_ID
        && track?.kind !== REPLAY_TRACK_ID)
    return (savedTracks ?? []).map(savedTrack => {
        if (!Array.isArray(savedTrack?.clips)) {
            return savedTrack
        }

        const baseTrack = findSavedTrack(savedTrack, baseWidgetTracks)
        const baseClipsById = new Map((baseTrack?.clips ?? []).map(clip => [String(clip.id), clip]))
        let changed = false
        const clips = savedTrack.clips.map(savedClip => {
            const baseClip = baseClipsById.get(String(savedClip.id)) ?? null
            if (!isReplayIndependentWidgetClip({savedTrack, baseTrack, savedClip, baseClip})) {
                return savedClip
            }

            changed = true
            return preserveTimelineWidgetClip({
                savedClip,
                baseClip,
                durationMillis,
                replayClip: null,
                replayBound: false,
                independent: true,
            })
        })
        return changed ? {...savedTrack, clips} : savedTrack
    })
}

/**
 * Restore saved widget rows against the current source projection.
 *
 * Exact projections restore their complete editor state. A changed projection
 * keeps saved widget clips and removals while refreshing current bounds and
 * appending newly registered widgets.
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
    const durationMillis = finiteNumber(projection?.durationMillis)
        ?? finiteNumber(projection?.timeline?.durationMillis)
    if (saved.sourceSignature === projection?.signature) {
        const restoredTracks = restoreIndependentWidgetClipBounds({
            savedTracks: saved.tracks,
            baseTracks: currentBaseTracks,
            durationMillis,
        })
        return finalizeReplayTimelineTracks({
            tracks: restoredTracks,
            baseTracks: currentBaseTracks,
            durationMillis,
        })
    }

    const sameSource = isReplayTimelineSourceUnchanged(saved, projection)
    const savedWidgetTracks = saved.tracks.filter(track => track?.id !== REPLAY_TRACK_ID
        && track?.kind !== REPLAY_TRACK_ID)
    const manifest = new Set(saved.widgetManifest)
    const baseWidgetTracks = currentBaseTracks.filter(track => track?.id !== REPLAY_TRACK_ID
        && track?.kind !== REPLAY_TRACK_ID)
    const baseReplayTrack = currentBaseTracks.find(track => track?.id === REPLAY_TRACK_ID
        || track?.kind === REPLAY_TRACK_ID)
    const replayClip = baseReplayTrack?.clips?.find(clip => (
        clip?.kind === REPLAY_TRACK_ID
        || clip?.id === REPLAY_TRACK_ID
        || String(clip?.id ?? '').startsWith(`${REPLAY_TRACK_ID}-`)
    )) ?? null
    if (!sameSource) {
        const restoredWidgetTracks = savedWidgetTracks.map(savedTrack => {
            const currentTrack = findSavedTrack(savedTrack, baseWidgetTracks)
            return preserveTimelineWidgetState(currentTrack ?? savedTrack, savedTrack, {
                durationMillis,
                replayClip,
            })
        })
        const restoredWidgetIds = new Set(resolveReplayTimelineWidgetIds(restoredWidgetTracks))
        const newlyRegisteredTracks = baseWidgetTracks.filter(track => {
            const ids = timelineWidgetIds(track)
            return ids.some(id => !manifest.has(id) && !restoredWidgetIds.has(id))
        })
        const restoredTracks = baseReplayTrack
            ? [...restoredWidgetTracks, ...newlyRegisteredTracks, baseReplayTrack]
            : [...restoredWidgetTracks, ...newlyRegisteredTracks]
        return finalizeReplayTimelineTracks({
            tracks: restoredTracks,
            baseTracks: currentBaseTracks,
            durationMillis,
        })
    }

    const migratedWidgetTracks = savedWidgetTracks.map(savedTrack => {
        const currentTrack = findSavedTrack(savedTrack, baseWidgetTracks)
        return currentTrack
            ? migrateLegacyReplayBoundWidgetTrack({
                savedTrack,
                baseTrack: currentTrack,
                durationMillis,
                replayClip,
            })
            : savedTrack
    })
    const restoredWidgetTracks = restoreIndependentWidgetClipBounds({
        savedTracks: migratedWidgetTracks,
        baseTracks: baseWidgetTracks,
        durationMillis,
    })
    const knownSavedIds = new Set(resolveReplayTimelineWidgetIds(restoredWidgetTracks))
    const newlyRegisteredTracks = baseWidgetTracks.filter(track => {
        const ids = timelineWidgetIds(track)
        return ids.some(id => !manifest.has(id) && !knownSavedIds.has(id))
    })
    const savedReplayTrack = saved.tracks.find(track => track?.id === REPLAY_TRACK_ID
        || track?.kind === REPLAY_TRACK_ID)

    const restoredTracks = [
        ...restoredWidgetTracks,
        ...newlyRegisteredTracks,
        savedReplayTrack ?? baseReplayTrack,
    ].filter(Boolean)
    return finalizeReplayTimelineTracks({
        tracks: restoredTracks,
        baseTracks: currentBaseTracks,
        durationMillis,
    })
}
