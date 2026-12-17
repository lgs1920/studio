/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayTimelinePreview.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-29
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Replay Timeline preview for linked video preparation.
 *
 * The application provides the initial widget and clip projection. Timeline
 * edits are saved on the current Journey and replayed through the canonical
 * Replay visibility resolver.
 */

import {forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {useSnapshot} from 'valtio'
import {subscribeKey} from 'valtio/utils'
import {
    CREDITS_WIDGET,
    LOGO_WIDGET,
    REPLAY_RECORDING_MONITOR_WIDGET_ID,
    REPLAY_TIMELINE_WIDGET,
    VIDEO_WIDGETS_BOARD,
    WIDGET_REMOVED_EVENT,
} from '@Core/constants'
import {REPLAY_TIMELINE_COLOR_SWATCHES, REPLAY_TIMELINE_UI, REPLAY_TIMELINE_ZOOM, clampReplayTimelineZoom} from './replayTimelineUtils'
import {VideoRecordingSettingsToolbar} from './toolbox/VideoRecordingSettingsToolbar'
import {
    buildReplayPreparationTimeline,
} from '@Core/ui/replay/ReplayPreparationTimeline'
import {replayClipSignature, resolveReplayVideoFramePhase} from '@Core/ui/replay/ReplayVideoTimeline'
import {REPLAY_CLIP_SLOT_PRE_REPLAY} from '@Core/ui/replay/JourneyReplayClips'
import {
    groupWidgetEntries,
} from '@Core/ui/widget-manager/WidgetGroupUtils'
import {
    isReplayExpertEditorOpen,
    resolveJourneyReplayUserMode,
    REPLAY_USER_MODE_EXPERT,
} from '@Core/ui/replay/ReplayUserModeConstants'
import {syncJourneyExpertReplayTimelineZoom} from '@Core/ui/replay/ReplayUserModes'
import {WidgetDynamicRenderer} from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'
import {resolveWidgetCatalogGroup} from '@Core/ui/widget-manager/resolveWidgetCatalogGroup'
import {
    filterReplayVideoWidgetKeys,
    REPLAY_VIDEO_MODE_BASIC,
    REPLAY_VIDEO_MODE_EXPERT,
    getReplayVideoWidgetRegistrationId,
    getReplayVideoWidgetTypes,
    isReplayVideoWidgetAllowed,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {
    isReplayTimelineSourceUnchanged,
    normalizeJourneyReplayVideoTimeline,
    removeReplayTimelineWidget,
    resolveReplayTimelineClips,
    resolveReplayTimelineWidgetIds,
    resolveReplayTimelineWidgetManifest,
    restoreReplayTimelineTracks,
} from '@Core/ui/replay/ReplayTimelinePersistence'
import {createReplayScrubScheduler} from '@Core/ui/replay/ReplayScrubScheduler'
import {scheduleReplayPreparationEntry} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {publishReplayTimelineTime} from '@Core/ui/replay/ReplayFramePublisher'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import '@lgs1920/timeline'
import './replay-timeline-preview.css'

const DEFAULT_REPLAY_DURATION_MILLIS = 60_000
const DEFAULT_EXPERT_REPLAY_TIMELINE_ZOOM_PERCENT = 90
const REPLAY_CAPTURE_FPS = [30, 45, 60, 15]
const REPLAY_TIMELINE_EDIT_EVENTS = [
    'add-track',
    'remove-track',
    'track-label-change',
    'add-clip',
    'remove-clip',
    'clip-change',
    'clip-visibility-change',
    'clip-enabled-change',
    'clip-extend',
    'clip-color-change',
    'track-visibility-change',
    'reorder',
    'range-change',
]

const useTimelineMountEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const getReplayTimelineDebugStage = () => {
    if (typeof window !== 'undefined') {
        const parameters = new URLSearchParams(window.location.search)
        if (parameters.get('lgs-empty-timeline') === '1') return 'widget'
        const requestedStage = parameters.get('lgs-timeline-stage')
        if (['host', 'surface', 'track', 'clip', 'data', 'full'].includes(requestedStage)) return requestedStage
    }
    return 'full'
}

/**
 * Resolve the clip configuration used by the Replay runtime before playback.
 *
 * Journey-specific clip instances take precedence over the transient store,
 * while the settings catalogue remains the source of clip definitions.
 *
 * @param {Object} replay - Replay store snapshot.
 * @param {Object|null} journey - Current journey snapshot.
 * @param {Object} settingsClips - Reactive Replay clip settings snapshot.
 * @returns {Object} Clip configuration accepted by the shared timeline builder.
 */
const resolvePreparationClips = (replay, journey, settingsClips = {}) => {
    const replayClips = replay?.clips ?? {}
    const catalog = Object.keys(replayClips.catalog ?? {}).length > 0
        ? replayClips.catalog
        : settingsClips.catalog ?? {}
    const start = Array.isArray(journey?.replay?.start)
        ? journey.replay.start
        : (replayClips.start ?? settingsClips.start ?? [])
    const stop = Array.isArray(journey?.replay?.stop)
        ? journey.replay.stop
        : (replayClips.stop ?? settingsClips.stop ?? [])

    return {catalog, start, stop}
}

/**
 * Keep only journey fields that can change the preparation projection.
 *
 * @param {Object|null} journey - Reactive journey snapshot.
 * @returns {Object} Projection-specific journey inputs.
 */
const resolvePreparationJourney = journey => ({
    slug: journey?.slug ?? null,
    title: journey?.title ?? journey?.name ?? '',
    replay: {
        start: journey?.replay?.start,
        stop: journey?.replay?.stop,
        videoTimeline: journey?.replay?.videoTimeline ?? null,
    },
})

/**
 * Build a stable signature for the widget order consumed by the projection.
 *
 * @param {Array} widgetOrder - Resolved video widget order.
 * @returns {string} Stable widget order signature.
 */
const widgetOrderSignature = widgetOrder => JSON.stringify((widgetOrder ?? []).map(widget => ({
    id: widget.id,
    type: widget.type,
    label: widget.label,
    icon: widget.icon,
    timelineColor: widget.timelineColor,
    canHide: widget.canHide,
    visible: widget.visible,
    widgetGroup: widget.widgetGroup,
    widgetGroupLabel: widget.widgetGroupLabel,
    editable: widget.editable,
    widgetId: widget.widgetId,
    widgetIds: widget.widgetIds,
    members: widget.members?.map(member => ({
        id: member.id,
        type: member.type,
        label: member.label,
        icon: member.icon,
        timelineColor: member.timelineColor,
        canHide: member.canHide,
        visible: member.visible,
        editable: member.editable,
        widgetId: member.widgetId,
    })),
})))

/**
 * Resolve the capture frame rate used to build the preparation projection.
 *
 * @param {Object} video - Video store snapshot.
 * @param {Object} replay - Replay store snapshot.
 * @returns {number} Positive capture frame rate.
 */
const resolveCaptureFps = (video, replay) => {
    const candidates = [
        replay?.captureFps,
        REPLAY_CAPTURE_FPS[video?.fps],
        30,
    ]
    return candidates.find(candidate => Number.isFinite(Number(candidate)) && Number(candidate) > 0) ?? 30
}

/**
 * Resolve the replay-only duration for preparation.
 *
 * @param {Object} replay - Replay store snapshot.
 * @param {Object} replaySettings - Reactive Replay settings snapshot.
 * @returns {number} Replay duration in milliseconds.
 */
const resolveReplayDurationMillis = (replay, replaySettings = {}) => {
    const candidates = [
        Number(replay?.duration) * 1000,
        Number(replaySettings?.duration) * 1000,
        replay?.deferredExportPlan?.videoTimeline?.replayDurationMillis,
        DEFAULT_REPLAY_DURATION_MILLIS,
    ]
    return candidates.find(candidate => Number.isFinite(Number(candidate)) && Number(candidate) > 0)
           ?? DEFAULT_REPLAY_DURATION_MILLIS
}

/**
 * Resolve the current logical timeline time from the canonical published frame.
 *
 * @param {Object} replay - Replay store snapshot.
 * @param {Object} projection - Timeline projection.
 * @returns {number} Current logical time in milliseconds.
 */
const resolveCurrentTimeMillis = (replay, projection) => {
    const frame = replay?.dynamicFrameState ?? replay?.resolvedFrameState ?? null
    if (replay?.playing === true || replay?.clipSequenceActive === true) {
        const frameTimeMillis = Number(frame?.frameTimeMs ?? frame?.phase?.frameTimeMs)
        if (Number.isFinite(frameTimeMillis)) {
            return Math.max(0, Math.min(projection.durationMillis, frameTimeMillis))
        }
    }

    const timelineTimeMillis = Number(replay?.timeline?.currentTimeMillis)
    if (Number.isFinite(timelineTimeMillis)) {
        return Math.max(0, Math.min(projection.durationMillis, timelineTimeMillis))
    }

    const timeMillis = Number(frame?.frameTimeMs ?? frame?.phase?.frameTimeMs ?? 0)
    return Math.max(0, Math.min(projection.durationMillis, Number.isFinite(timeMillis) ? timeMillis : 0))
}

/**
 * Resolve the Replay controller position represented by an absolute timeline time.
 *
 * @param {Object|null} videoTimeline - Canonical start, Replay, and stop timeline.
 * @param {number} timeMillis - Absolute timeline time in milliseconds.
 * @returns {Object} Replay progress and whether preceding start clips should be skipped.
 */
const resolveReplayPositionAtTime = (videoTimeline, timeMillis) => {
    const phase = resolveReplayVideoFramePhase({timeline: videoTimeline, frameTimeMs: timeMillis})
    const hasStartClips = videoTimeline?.phases?.some(item => item.kind === REPLAY_CLIP_SLOT_PRE_REPLAY) === true

    return {
        progress: phase.progress,
        skipStartClips: hasStartClips && phase.kind !== REPLAY_CLIP_SLOT_PRE_REPLAY,
    }
}

/**
 * Check whether Replay has a published frame that can replace the local time.
 *
 * @param {Object} replay - Replay store.
 * @returns {boolean} Whether a canonical frame is available.
 */
const hasPublishedReplayFrame = replay => replay?.dynamicFrameState != null
    || replay?.resolvedFrameState != null

/**
 * Clone the serializable track state emitted by the timeline custom element.
 *
 * @param {Array} tracks - Public timeline tracks.
 * @returns {Array} Detached track snapshot.
 */
const cloneReplayTimelineTracks = tracks => JSON.parse(JSON.stringify(Array.isArray(tracks) ? tracks : []))

/**
 * Build the shared Replay edit state from a Timeline event.
 *
 * The Web Component remains unaware of Replay, widgets, drawers, and PiP
 * windows. This adapter stores only the public serializable state required to
 * rehydrate another Timeline host.
 *
 * @param {CustomEvent} event - Timeline edit event.
 * @param {HTMLElement} element - Timeline custom element.
 * @param {Object} projection - Current normalized Replay projection.
 * @param {Object} options - Journey and registered-widget metadata.
 * @param {string|null} options.journeySlug - Journey owning the timeline.
 * @param {string[]} options.widgetManifest - Known widget instances.
 * @returns {Object|null} Shared preparation state or null when no tracks exist.
 */
const buildReplayTimelineEditState = (event, element, projection, {journeySlug, widgetManifest} = {}) => {
    const detail = event?.detail ?? {}
    const dataTimeline = detail.data?.timeline ?? {}
    const currentTimeline = element?.timeline ?? {}
    const tracks = detail.tracks ?? detail.data?.tracks ?? element?.tracks
    if (!Array.isArray(tracks)) return null

    const durationMillis = Number(detail.durationMillis
        ?? dataTimeline.durationMillis
        ?? currentTimeline.durationMillis)
    const rangeStartMillis = Number(detail.rangeStartMillis
        ?? dataTimeline.rangeStartMillis
        ?? currentTimeline.rangeStartMillis)
    const rangeEndMillis = Number(detail.rangeEndMillis
        ?? dataTimeline.rangeEndMillis
        ?? currentTimeline.rangeEndMillis)

    return {
        version: 1,
        journeySlug: journeySlug ?? null,
        sourceSignature: projection.signature,
        source: {...projection.source},
        direction: projection.direction,
        fps: projection.fps,
        widgetManifest: [...(widgetManifest ?? [])],
        timeline: {
            durationMillis: Number.isFinite(durationMillis) ? durationMillis : currentTimeline.durationMillis,
            rangeStartMillis: Number.isFinite(rangeStartMillis) ? rangeStartMillis : 0,
            rangeEndMillis: Number.isFinite(rangeEndMillis) ? rangeEndMillis : currentTimeline.rangeEndMillis,
            currentTimeMillis: Number(element?.currentTimeMillis) || 0,
        },
        tracks: cloneReplayTimelineTracks(tracks),
    }
}

/**
 * Save a Replay video timeline snapshot on its owning Journey.
 *
 * @param {Object|null} journey - Journey receiving the snapshot.
 * @param {Object} timeline - Serializable timeline state.
 * @returns {Object|null} Normalized persisted state.
 */
const persistJourneyReplayVideoTimeline = (journey, timeline) => {
    if (!journey || typeof journey.slug !== 'string' || journey.slug.trim() === '') {
        return null
    }

    const normalized = normalizeJourneyReplayVideoTimeline({
        version: timeline.version,
        journeySlug: journey.slug,
        sourceSignature: timeline.sourceSignature,
        source: timeline.source,
        direction: timeline.direction,
        fps: timeline.fps,
        timeline: timeline.timeline,
        widgetManifest: timeline.widgetManifest,
        tracks: timeline.tracks,
    })
    if (!normalized) {
        return null
    }

    journey.replay = {
        ...(journey.replay ?? {}),
        videoTimeline: normalized,
    }

    if (typeof journey.persistToDatabase === 'function') {
        try {
            void Promise.resolve(journey.persistToDatabase()).catch(error => {
                console.error(`[LGS1920][ReplayTimeline] Failed to save the timeline for ${journey.slug}.`, error)
            })
        }
        catch (error) {
            console.error(`[LGS1920][ReplayTimeline] Failed to save the timeline for ${journey.slug}.`, error)
        }
    }

    return normalized
}

/**
 * Wait until a timeline element created in an external document has upgraded.
 *
 * React renders the PiP portal before the external window bootstrap module can
 * register the custom element. The element therefore needs one registry and
 * one animation frame from its owning document before controlled properties
 * are assigned.
 *
 * @param {HTMLElement} element - Timeline host to await.
 * @returns {Promise<void>} Promise resolved after the element is ready.
 */
const waitForTimelineElementReady = async element => {
    const view = element?.ownerDocument?.defaultView
    const registry = view?.customElements
    if (typeof registry?.whenDefined === 'function') {
        await registry.whenDefined('lgs1920-timeline')
    }
    await new Promise(resolve => {
        if (typeof view?.requestAnimationFrame === 'function') {
            view.requestAnimationFrame(resolve)
            return
        }
        resolve()
    })
}

/**
 * Resolve a widget definition from the loaded settings or registry.
 *
 * @param {string} type - Widget base type.
 * @param {Object} widgetSettings - Snapshot of widget catalogue settings.
 * @returns {Object|null} Widget definition.
 */
const resolveWidgetDefinition = (type, widgetSettings) => widgetSettings?.[type]
    ?? globalThis.__?.widgets?.get?.(type)
    ?? null

/**
 * Resolve the visible label for a widget instance.
 *
 * @param {string} id - Widget instance identifier.
 * @param {string} type - Widget base type.
 * @param {Object} definition - Widget catalog definition.
 * @returns {string} Widget label.
 */
const resolveWidgetLabel = (id, type, definition) => {
    const element = definition?.configuration?.elements?.[id]
        ?? definition?.configuration?.user
        ?? definition?.configuration?.default
    if (type === 'text-widget') {
        return String(element?.text?.content ?? '').trim() || definition?.name || type
    }
    return definition?.name ?? type
}

/**
 * Resolve runtime Replay ownership metadata for a widget referenced by a timeline.
 * @param {string} widgetId - Concrete widget instance identifier.
 * @returns {Object|null} Runtime registration metadata.
 */
const resolveReplayWidgetEntry = widgetId => globalThis.lgs?.stores?.ui?.widget?.list?.get?.(widgetId)
    ?? globalThis.__?.ui?.widgetCache?.get?.(widgetId)

/**
 * Convert the video widget store into canonical bottom-to-top track order.
 *
 * @param {Map} widgetList - Reactive widget list snapshot.
 * @param {Object} widgetSettings - Snapshot of widget catalogue settings.
 * @returns {Array} Video widget track definitions.
 */
const resolveVideoWidgetOrder = (widgetList, widgetSettings) => {
    const definitions = Array.from(widgetList ?? [])
    .filter(([id, entry]) => {
        const widgetType = id.split('#')[0]
        return entry?.widgetsBoard === VIDEO_WIDGETS_BOARD
            && isReplayVideoWidgetAllowed(id, {basicReplay: false, entry})
            && widgetType !== REPLAY_TIMELINE_WIDGET
            && widgetType !== REPLAY_RECORDING_MONITOR_WIDGET_ID
            && Boolean(resolveWidgetDefinition(widgetType, widgetSettings))
    })
    .sort(([leftId, left], [rightId, right]) => {
        const leftType = leftId.split('#')[0]
        const rightType = rightId.split('#')[0]
        const leftFixed = leftType === CREDITS_WIDGET || leftType === LOGO_WIDGET
        const rightFixed = rightType === CREDITS_WIDGET || rightType === LOGO_WIDGET
        if (leftFixed !== rightFixed) {
            return leftFixed ? 1 : -1
        }
        const leftZ = Number(left?.zIndex)
        const rightZ = Number(right?.zIndex)
        if (Number.isFinite(leftZ) && Number.isFinite(rightZ) && leftZ !== rightZ) {
            return leftZ - rightZ
        }
        if (Number.isFinite(leftZ) !== Number.isFinite(rightZ)) {
            return Number.isFinite(leftZ) ? -1 : 1
        }
        return leftId.localeCompare(rightId)
    })
    .map(([id, entry]) => {
        const widgetType = id.split('#')[0]
        const definition = resolveWidgetDefinition(widgetType, widgetSettings)
        const runtimeConfig = globalThis.__?.ui?.widgetManager?.getWidgetConfig?.(id)
        return {
            id,
            type: widgetType,
            label: resolveWidgetLabel(id, widgetType, definition),
            icon: definition?.icon ?? 'puzzle-piece',
            timelineColor: definition?.timelineColor,
            canHide: (definition?.canHide === true || runtimeConfig?.canHide === true)
                     && definition?.mandatory !== true
                     && runtimeConfig?.mandatory !== true,
            visible: entry?.visible !== false && runtimeConfig?.visible !== false,
            widgetGroup: entry?.widgetGroup ?? null,
            widgetGroupLabel: entry?.widgetGroupLabel ?? null,
            editable: widgetType !== CREDITS_WIDGET
                && widgetType !== LOGO_WIDGET
                && entry?.editable !== false
                && runtimeConfig?.editable !== false,
            widgetId: id,
        }
    })

    return groupWidgetEntries(definitions).map(widget => {
        if (!widget.isGroup) {
            return widget
        }

        const firstMember = widget.members[0]
        return {
            ...widget,
            type: 'widget-group',
            label: widget.label ?? firstMember?.label ?? 'Widget',
            icon: 'layer-group',
            timelineColor: firstMember?.timelineColor,
            canHide: widget.members.some(member => member.canHide),
            visible: widget.members.every(member => member.visible !== false),
            editable: widget.members.every(member => member.editable !== false),
            widgetIds: widget.members.map(member => member.id),
        }
    })
}

/** Remove widgets owned by another Replay mode from a saved Expert timeline. */
const filterExpertReplayTimeline = timeline => {
    const normalized = normalizeJourneyReplayVideoTimeline(timeline)
    if (!normalized) {
        return null
    }

    const widgetIds = new Set([
        ...normalized.widgetManifest,
        ...resolveReplayTimelineWidgetIds(normalized.tracks),
    ])
    return [...widgetIds].filter(widgetId => !isReplayVideoWidgetAllowed(widgetId, {
        basicReplay: false,
        entry: resolveReplayWidgetEntry(widgetId),
    }))
        .reduce((current, widgetId) => removeReplayTimelineWidget(current, widgetId) ?? current, normalized)
}

/** Check whether a timeline still contains IDs owned by another Replay mode. */
const hasExpertReplayWidgetLeak = timeline => {
    const widgetIds = [
        ...(timeline?.widgetManifest ?? []),
        ...resolveReplayTimelineWidgetIds(timeline?.tracks),
    ]
    return widgetIds.some(widgetId => !isReplayVideoWidgetAllowed(widgetId, {
        basicReplay: false,
        entry: resolveReplayWidgetEntry(widgetId),
    }))
}

/**
 * Convert existing Replay editor rows to the public Web Component model.
 *
 * The source projection remains owned by Replay. Replay's mandatory track
 * remains the controlled source for the projected widget tracks.
 *
 * @param {Array} rows - Existing Replay timeline rows.
 * @returns {Array} Public Web Component track definitions.
 */
const toDisplayTracks = rows => [...(rows ?? [])].reverse().map(row => ({
    id: row.id,
    kind: row.kind,
    label: row.label,
    widgetGroup: row.widgetGroup ?? null,
    clipResizable: row.clipResizable === true,
    widgetId: row.widgetId ?? (row.isGroup ? null : row.id),
    widgetIds: row.widgetIds ?? (row.isGroup ? row.members?.map(member => member.id) ?? [] : [row.id]),
    colorClasses: row.colorClasses,
    visible: row.visible,
    editable: row.editable !== false,
    canHide: row.canHide === true,
    droppable: row.droppable !== false,
    clips: (row.actions ?? []).map(action => ({
        id: action.id,
        kind: action.kind,
        widgetId: action.widgetId ?? null,
        label: action.label,
        icon: action.icon,
        colorClasses: action.colorClasses,
        visible: action.visible,
        editable: action.editable !== false,
        selectable: action.selectable !== false,
        start: action.start,
        end: action.end,
        resizable: action.resizable !== false,
        metadata: {
            clip: action.clip,
            widgetId: action.widgetId,
        },
    })),
}))

/**
 * Rebase persisted Timeline clip edits onto the Replay source projection.
 *
 * The Replay row is an editable view of pre- and post-Replay clips. Convert its
 * edited event bounds back to clip durations, then regenerate only that row so
 * the rest of the user's widget-track edits remain intact.
 *
 * @param {Object} options - Edited timeline and current source projection.
 * @returns {{clips: Object, timeline: Object}|null} Updated clips and timeline state.
 */
const rebaseReplayTimelineClipEdits = ({
    timelineState,
    baseClips,
    projection,
    journeyTitle,
    widgetOrder,
} = {}) => {
    if (!Array.isArray(timelineState?.tracks)) {
        return null
    }

    const clips = resolveReplayTimelineClips({tracks: timelineState.tracks, clips: baseClips})
    if (!clips || replayClipSignature(clips) === replayClipSignature(baseClips)) {
        return null
    }

    const nextProjection = buildReplayPreparationTimeline({
        replayDurationMillis: projection?.source?.replayDurationMillis ?? projection?.timeline?.replayDurationMillis ?? 0,
        fps: projection?.fps ?? 30,
        direction: projection?.direction ?? 1,
        clips,
        journeyTitle,
        widgetOrder,
    })
    const nextReplayTrack = toDisplayTracks(nextProjection.tracks).find(track => track.id === 'replay')
    const tracks = timelineState.tracks.map(track => (
        track.id === 'replay' || track.kind === 'replay' ? nextReplayTrack : track
    )).filter(Boolean)
    if (!tracks.some(track => track.id === 'replay')) {
        tracks.push(nextReplayTrack)
    }

    const previousDuration = Number(timelineState.timeline?.durationMillis)
    const previousRangeEnd = Number(timelineState.timeline?.rangeEndMillis)
    const nextDuration = nextProjection.durationMillis
    const rangeStartMillis = Math.max(0, Math.min(nextDuration,
        Number(timelineState.timeline?.rangeStartMillis) || 0))
    const rangeEndMillis = Number.isFinite(previousRangeEnd)
        ? previousRangeEnd === previousDuration
            ? nextDuration
            : Math.max(rangeStartMillis, Math.min(nextDuration, previousRangeEnd))
        : nextDuration

    return {
        clips,
        timeline: {
            ...timelineState,
            sourceSignature: nextProjection.signature,
            source: {...nextProjection.source},
            direction: nextProjection.direction,
            fps: nextProjection.fps,
            timeline: {
                ...timelineState.timeline,
                durationMillis: nextDuration,
                rangeStartMillis,
                rangeEndMillis,
                currentTimeMillis: Math.max(rangeStartMillis, Math.min(rangeEndMillis,
                    Number(timelineState.timeline?.currentTimeMillis) || 0)),
            },
            tracks,
        },
    }
}

/**
 * Replay Timeline preview component.
 *
 * Replay remains the owner of preparation state and playback. The Web
 * Component exposes timeline interactions; this adapter persists those edits
 * and feeds Replay phase clip changes into the shared playback configuration.
 *
 * @param {Object} props - Preview properties.
 * @param {boolean} [props.keyboardZoomActive=false] - Enables selected-widget keyboard zoom.
 * @param {boolean} [props.detached=false] - Waits for the external custom-element registry before applying state.
 * @param {React.ReactNode} [props.headerActions=null] - Application actions assigned to the timeline header.
 * @returns {JSX.Element|null} Preview surface or null outside linked preparation.
 */
export const ReplayTimelinePreview = forwardRef(({
    keyboardZoomActive = false,
    detached = false,
    previewOnly = false,
    headerActions = null,
}, ref) => {
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const widgetList = useSnapshot(lgs.stores.ui.widget.list)
    const widgetSettings = useOptionalSnapshot(lgs.settings?.widgets, {})
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {})
    const _timeline = useRef(null)
    const journeyProjectionSignature = useProxyValue(lgs.stores.main, main => {
        const currentJourney = main?.theJourney
        return JSON.stringify({
            slug: currentJourney?.slug ?? null,
            title: currentJourney?.title ?? '',
            name: currentJourney?.name ?? '',
            start: currentJourney?.replay?.start ?? [],
            stop: currentJourney?.replay?.stop ?? [],
            videoTimeline: currentJourney?.replay?.videoTimeline ?? null,
            expertTimeline: currentJourney?.replay?.expert?.timeline ?? null,
        })
    }, '{"slug":null,"title":"","name":"","start":[],"stop":[],"videoTimeline":null,"expertTimeline":null}')
    const journeyProjectionInputs = useMemo(() => {
        try {
            return JSON.parse(journeyProjectionSignature)
        } catch {
            return {slug: null, title: '', name: '', start: [], stop: [], videoTimeline: null, expertTimeline: null}
        }
    }, [journeyProjectionSignature])
    const journey = journeyProjectionInputs.slug
        ? lgs.getJourneyBySlug?.(journeyProjectionInputs.slug) ?? lgs.theJourney
        : lgs.theJourney
    const resolvedWidgetOrder = useMemo(() => resolveVideoWidgetOrder(widgetList, widgetSettings), [widgetList, widgetSettings])
    const widgetOrderRevision = useMemo(() => widgetOrderSignature(resolvedWidgetOrder), [resolvedWidgetOrder])
    // The revision intentionally controls when the projection input reference changes.
    // oxlint-disable-next-line react/exhaustive-deps
    const widgetOrder = useMemo(() => resolvedWidgetOrder, [widgetOrderRevision])

    const linkedPreparation = video.editing === true
                               && video.timelinePreviewActive === true
                               && replay.recordingSync === true
                               && !video.preRecording
                               && !video.exporting
                               && !video.finalizing
    const expertTimelineActive = isReplayExpertEditorOpen(video, replay)
        && resolveJourneyReplayUserMode({settings: replaySettings, replay}) === REPLAY_USER_MODE_EXPERT

    const projectionReplay = useMemo(() => ({
        deferredExportPlan: replay.deferredExportPlan,
        duration: replay.duration,
        captureFps: replay.captureFps,
        direction: replay.direction,
        clips: replay.clips,
    }), [replay.deferredExportPlan, replay.duration, replay.captureFps, replay.direction, replay.clips])
    const projectionReplaySettings = useMemo(() => ({
        clips: replaySettings.clips,
        duration: replaySettings.duration,
    }), [replaySettings.clips, replaySettings.duration])
    const journeyTitle = journeyProjectionInputs.slug ? journeyProjectionInputs.title || journey?.title : journey?.title
    const journeyName = journeyProjectionInputs.slug ? journeyProjectionInputs.name || journey?.name : journey?.name
    const journeyReplayStart = journeyProjectionInputs.slug ? journeyProjectionInputs.start : journey?.replay?.start
    const journeyReplayStop = journeyProjectionInputs.slug ? journeyProjectionInputs.stop : journey?.replay?.stop
    const journeyReplayVideoTimeline = journeyProjectionInputs.slug
        ? journeyProjectionInputs.videoTimeline
        : journey?.replay?.videoTimeline
    const projectionJourney = useMemo(() => resolvePreparationJourney({
        slug: journeyProjectionInputs.slug,
        title: journeyTitle,
        name: journeyName,
        replay: {
            start: journeyReplayStart,
            stop: journeyReplayStop,
            videoTimeline: journeyReplayVideoTimeline,
        },
    }), [journeyProjectionInputs.slug, journeyTitle, journeyName, journeyReplayStart, journeyReplayStop, journeyReplayVideoTimeline])
    const projection = useMemo(() => {
        const nextProjection = buildReplayPreparationTimeline({
            videoTimeline: projectionReplay.deferredExportPlan?.videoTimeline ?? null,
            replayDurationMillis: resolveReplayDurationMillis(projectionReplay, projectionReplaySettings),
            fps: resolveCaptureFps({fps: video.fps}, projectionReplay),
            direction: projectionReplay.direction,
            clips: resolvePreparationClips(projectionReplay, projectionJourney, projectionReplaySettings.clips),
            journeyTitle: projectionJourney.title,
            widgetOrder,
        })
        return nextProjection
    }, [projectionJourney, projectionReplay, projectionReplaySettings, video.fps, widgetOrder])
    const preparationTimeline = replay.preparationTimeline
    const journeyTimeline = useMemo(
        () => filterExpertReplayTimeline(projectionJourney.replay.videoTimeline),
        [projectionJourney.replay.videoTimeline],
    )
    const currentTimelineBelongsToJourney = projectionJourney.slug
        ? preparationTimeline?.journeySlug === projectionJourney.slug
        : preparationTimeline?.journeySlug == null
    const hasCurrentPreparationTimeline = preparationTimeline != null
        && currentTimelineBelongsToJourney
        && preparationTimeline.sourceSignature === projection.signature
        && !hasExpertReplayWidgetLeak(preparationTimeline)
    const journeyTimelineBelongsToJourney = journeyTimeline != null
        && (!projectionJourney.slug || journeyTimeline.journeySlug === projectionJourney.slug)
    const canRestoreJourneyTimeline = journeyTimelineBelongsToJourney
        && (journeyTimeline.sourceSignature === projection.signature
            || isReplayTimelineSourceUnchanged(journeyTimeline, projection))
    const restoredTimelineState = useMemo(() => canRestoreJourneyTimeline ? {
        version: journeyTimeline.version,
        journeySlug: projectionJourney.slug ?? journeyTimeline.journeySlug,
        sourceSignature: projection.signature,
        source: {...projection.source},
        direction: projection.direction,
        fps: projection.fps,
        widgetManifest: journeyTimeline.widgetManifest,
        timeline: journeyTimeline.timeline,
        tracks: journeyTimeline.tracks,
    } : null, [canRestoreJourneyTimeline, journeyTimeline, projection, projectionJourney.slug])
    const effectivePreparationTimeline = hasCurrentPreparationTimeline
        ? preparationTimeline
        : restoredTimelineState
    const preparedTimeline = effectivePreparationTimeline?.timeline ?? null
    const persistedTimelineView = replaySettings?.timeline ?? {}
    const journeyZoomValue = journeyProjectionInputs.expertTimeline?.zoomPercent
    const persistedJourneyZoomPercent = Number(journeyZoomValue)
    const hasJourneyZoom = journeyZoomValue !== null
        && journeyZoomValue !== undefined
        && journeyZoomValue !== ''
        && Number.isFinite(persistedJourneyZoomPercent)
    const persistedZoomPercent = Number(persistedTimelineView.zoomPercent)
    const hasSharedZoom = Number.isFinite(persistedZoomPercent)
    const journeyOwnsExpertZoom = expertTimelineActive && Boolean(projectionJourney.slug)
    const hasEffectiveZoom = journeyOwnsExpertZoom || hasSharedZoom
    const resolvedHorizontalZoomPercent = clampReplayTimelineZoom(
        journeyOwnsExpertZoom
            ? hasJourneyZoom ? persistedJourneyZoomPercent : DEFAULT_EXPERT_REPLAY_TIMELINE_ZOOM_PERCENT
            : hasSharedZoom ? persistedZoomPercent : REPLAY_TIMELINE_ZOOM.defaultPercent,
    )
    const persistedVerticalScrollTop = Number(persistedTimelineView.verticalScrollTop)
    const initialVerticalScrollTop = Number.isFinite(persistedVerticalScrollTop)
        ? Math.max(0, persistedVerticalScrollTop)
        : 0
    const _verticalScrollTop = useRef(initialVerticalScrollTop)
    const [timelineZoomState, setTimelineZoomState] = useState(() => ({
        journeySlug: projectionJourney.slug ?? null,
        zoomPercent: resolvedHorizontalZoomPercent,
    }))
    const activeJourneySlug = projectionJourney.slug ?? null
    const horizontalZoomPercent = timelineZoomState.journeySlug === activeJourneySlug
        ? timelineZoomState.zoomPercent
        : resolvedHorizontalZoomPercent

    useEffect(() => {
        setTimelineZoomState(current => current.journeySlug === activeJourneySlug
            && current.zoomPercent === resolvedHorizontalZoomPercent
            ? current
            : {journeySlug: activeJourneySlug, zoomPercent: resolvedHorizontalZoomPercent})
    }, [activeJourneySlug, resolvedHorizontalZoomPercent])

    useEffect(() => {
        if (!journeyOwnsExpertZoom || hasJourneyZoom) {
            return
        }

        syncJourneyExpertReplayTimelineZoom(DEFAULT_EXPERT_REPLAY_TIMELINE_ZOOM_PERCENT, journey)
    }, [hasJourneyZoom, journey, journeyOwnsExpertZoom])

    const timeline = useMemo(() => ({
        projectionRevision: projection.signature,
        durationMillis: Number(preparedTimeline?.durationMillis) > 0
            ? Number(preparedTimeline.durationMillis)
            : projection.durationMillis,
        fps: projection.fps,
        frameCount: projection.source.frameCount,
        frameIntervalMillis: projection.source.frameIntervalMs,
        visible: true,
        horizontalFit: !hasEffectiveZoom,
        zoomPercent: hasEffectiveZoom ? horizontalZoomPercent : undefined,
        showTimeSlider: true,
        showZoomSlider: true,
        showClipMenu: false,
        legendMinWidth: REPLAY_TIMELINE_UI.legendMinWidth,
        legendWidth: REPLAY_TIMELINE_UI.legendWidth,
        legendMaxWidth: REPLAY_TIMELINE_UI.legendMaxWidth,
        rangeStartMillis: Number.isFinite(Number(preparedTimeline?.rangeStartMillis))
            ? Number(preparedTimeline.rangeStartMillis)
            : 0,
        rangeEndMillis: Number.isFinite(Number(preparedTimeline?.rangeEndMillis))
            ? Number(preparedTimeline.rangeEndMillis)
            : projection.durationMillis,
        editable: linkedPreparation,
        interactive: linkedPreparation,
        collisionPolicy: 'prevent',
        resizeCollisionPolicy: 'ripple',
        snapThresholdPixels: 8,
        resizeExtendsDuration: true,
        durationPolicy: 'extend',
        keyboardZoomActive,
        showBuildingOverlay: false,
        swatches: REPLAY_TIMELINE_COLOR_SWATCHES,
        hostInteraction: 'selectable',
        hostNoDragClass: 'lgs-widget-no-drag',
    }), [hasEffectiveZoom, horizontalZoomPercent, keyboardZoomActive, linkedPreparation, preparedTimeline, projection.signature, projection.durationMillis, projection.fps, projection.source.frameCount, projection.source.frameIntervalMs])
    const projectedBaseTracks = useMemo(() => toDisplayTracks(projection.tracks), [projection])
    const baseTracks = useMemo(() => canRestoreJourneyTimeline
        ? restoreReplayTimelineTracks({
            baseTracks: projectedBaseTracks,
            savedTimeline: journeyTimeline,
            projection,
        })
        : projectedBaseTracks, [canRestoreJourneyTimeline, journeyTimeline, projectedBaseTracks, projection])
    const widgetManifest = useMemo(() => resolveReplayTimelineWidgetManifest(
        widgetOrder,
        [
            ...(journeyTimeline?.widgetManifest ?? []),
            ...resolveReplayTimelineWidgetIds(journeyTimeline?.tracks),
        ],
    ), [journeyTimeline, widgetOrder])
    const preparationTracks = effectivePreparationTimeline?.tracks
    // Detach nested Valtio read proxies before the component snapshots edits for undo/redo.
    const tracks = useMemo(() => cloneReplayTimelineTracks(
        Array.isArray(preparationTracks) ? preparationTracks : baseTracks,
    ), [preparationTracks, baseTracks])

    /**
     * Apply Replay-row clip edits to the active Journey and runtime store.
     *
     * @param {Object|null} timelineState - Edited timeline snapshot.
     * @returns {Object|null} Rebased timeline state when clip settings changed.
     */
    const applyReplayTimelineClipEdits = useCallback(timelineState => {
        if (!linkedPreparation || replay.basicPreparationActive === true
            || (projectionJourney.slug && timelineState?.journeySlug !== projectionJourney.slug)) {
            return null
        }

        const rebased = rebaseReplayTimelineClipEdits({
            timelineState,
            baseClips: lgs.stores.replay.clips ?? projection.timeline?.clips,
            projection,
            journeyTitle: projectionJourney.title,
            widgetOrder,
        })
        if (!rebased) {
            return null
        }

        const nextTimelineState = {
            ...rebased.timeline,
            widgetManifest,
        }
        lgs.stores.replay.clips = rebased.clips
        if (journey && projectionJourney.slug) {
            journey.replay = {
                ...(journey.replay ?? {}),
                start: rebased.clips.start,
                stop: rebased.clips.stop,
            }
        }
        lgs.stores.replay.preparationTimeline = nextTimelineState
        return nextTimelineState
    }, [journey, linkedPreparation, projection, projectionJourney.slug, projectionJourney.title, replay.basicPreparationActive, widgetManifest, widgetOrder])

    useEffect(() => {
        if (!linkedPreparation
            || video.replayExpertEditorActive !== true
            || replay.basicPreparationActive === true
            || typeof window === 'undefined') {
            return undefined
        }

        /** Remove deleted widget IDs from the active and Journey-owned timelines. */
        const handleExpertWidgetRemoval = event => {
            const {
                widgetId,
                widgetsBoard,
                expertReplay: removalWasInExpert,
                widgetGroup,
                widgetGroupWidgetIds = [],
            } = event.detail ?? {}
            if (typeof widgetId !== 'string'
                || widgetsBoard !== VIDEO_WIDGETS_BOARD
                || !isReplayVideoWidgetAllowed(widgetId, {basicReplay: false})
                || removalWasInExpert !== true) {
                return
            }

            const preparationTimeline = lgs.stores.replay.preparationTimeline
            const removalContext = {widgetGroup, widgetGroupWidgetIds}
            const preparationBelongsToJourney = projectionJourney.slug
                ? preparationTimeline?.journeySlug === projectionJourney.slug
                : preparationTimeline?.journeySlug == null
            const nextPreparationTimeline = preparationBelongsToJourney
                ? removeReplayTimelineWidget(preparationTimeline, widgetId, removalContext)
                : null
            const nextJourneyTimeline = journey
                ? removeReplayTimelineWidget(journey.replay?.videoTimeline, widgetId, removalContext)
                : null
            const nextTimeline = nextPreparationTimeline ?? nextJourneyTimeline
            if (!nextTimeline) {
                return
            }

            if (nextPreparationTimeline) {
                lgs.stores.replay.preparationTimeline = nextPreparationTimeline
            }
            persistJourneyReplayVideoTimeline(journey, nextTimeline)
        }

        window.addEventListener(WIDGET_REMOVED_EVENT, handleExpertWidgetRemoval)
        return () => window.removeEventListener(WIDGET_REMOVED_EVENT, handleExpertWidgetRemoval)
    }, [journey, linkedPreparation, projectionJourney.slug, replay.basicPreparationActive, video.replayExpertEditorActive])

    useEffect(() => {
        if (!linkedPreparation || !globalThis.__?.widgets?.get || !globalThis.__?.ui?.widgetManager) {
            return
        }

        const renderer = WidgetDynamicRenderer.instance
        const basicReplay = replay.basicPreparationActive === true
        const replayMode = basicReplay ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT
        const currentWidgetIds = new Set(Array.from(widgetList.entries())
            .filter(([id, entry]) => entry?.widgetsBoard === VIDEO_WIDGETS_BOARD
                && isReplayVideoWidgetAllowed(id, {basicReplay, entry}))
            .map(([id]) => id))
        const currentWidgetTypes = new Set([...currentWidgetIds].map(id => id.split('#')[0]))
        for (const widgetType of getReplayVideoWidgetTypes({basicReplay})) {
            if (currentWidgetTypes.has(widgetType)) {
                continue
            }

            const widgetId = widgetManifest.find(id => id.split('#')[0] === widgetType)
                ?? getReplayVideoWidgetRegistrationId(widgetType, {basicReplay})
            const group = resolveWidgetCatalogGroup(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD})
            if (!group) {
                console.error(`[LGS1920][ReplayWidgets] No catalogue group found for ${widgetId}`)
                continue
            }
            void renderer.renderWidget(group, widgetId, {
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                replayMode,
                forceRefresh: true,
            }).catch(error => {
                console.error(`[LGS1920][ReplayWidgets] Failed to register ${widgetType}`, error)
            })
        }

        for (const widgetId of filterReplayVideoWidgetKeys(widgetManifest, {basicReplay})) {
            if (currentWidgetIds.has(widgetId)
                || (widgetId === widgetId.split('#')[0] && currentWidgetTypes.has(widgetId))) {
                continue
            }

            const group = resolveWidgetCatalogGroup(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD})
            if (!group) {
                console.error(`[LGS1920][ReplayWidgets] No catalogue group found for ${widgetId}`)
                continue
            }
            void renderer.renderWidget(group, widgetId, {
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                replayMode,
                forceRefresh: true,
            }).catch(error => {
                console.error(`[LGS1920][ReplayWidgets] Failed to restore ${widgetId}`, error)
            })
        }
    }, [journeyTimeline, linkedPreparation, replay.basicPreparationActive, widgetList, widgetManifest])

    useEffect(() => {
        const currentPreparationTimeline = lgs.stores.replay.preparationTimeline
        const currentStateBelongsToJourney = projectionJourney.slug
            ? currentPreparationTimeline?.journeySlug === projectionJourney.slug
            : currentPreparationTimeline?.journeySlug == null
        const hasCompatiblePreparationTimeline = currentStateBelongsToJourney
            && currentPreparationTimeline?.sourceSignature === projection.signature
            && !hasExpertReplayWidgetLeak(currentPreparationTimeline)
        if (!linkedPreparation || hasCompatiblePreparationTimeline) {
            return
        }

        // Restore this Journey's edit state, or publish its first projection, before playback.
        const nextTimeline = restoredTimelineState ? {
            ...restoredTimelineState,
            widgetManifest,
            timeline: {
                ...restoredTimelineState.timeline,
                durationMillis: timeline.durationMillis,
                rangeStartMillis: timeline.rangeStartMillis,
                rangeEndMillis: timeline.rangeEndMillis,
            },
            tracks: cloneReplayTimelineTracks(baseTracks),
        } : {
            version: 1,
            journeySlug: projectionJourney.slug ?? null,
            sourceSignature: projection.signature,
            source: {...projection.source},
            direction: projection.direction,
            fps: projection.fps,
            widgetManifest,
            timeline: {
                durationMillis: timeline.durationMillis,
                rangeStartMillis: timeline.rangeStartMillis,
                rangeEndMillis: timeline.rangeEndMillis,
            },
            tracks: cloneReplayTimelineTracks(baseTracks),
        }
        lgs.stores.replay.preparationTimeline = nextTimeline
        if (projectionJourney.slug) {
            persistJourneyReplayVideoTimeline(journey, nextTimeline)
        }
    }, [baseTracks, journey, linkedPreparation, projection.direction, projection.fps, projection.signature, projection.source, projectionJourney.slug, restoredTimelineState, timeline.durationMillis, timeline.rangeEndMillis, timeline.rangeStartMillis, widgetManifest])

    useEffect(() => {
        if (!linkedPreparation || replay.basicPreparationActive === true) {
            return
        }

        const timelineState = effectivePreparationTimeline
            ?? lgs.stores.replay.preparationTimeline
        const nextTimelineState = applyReplayTimelineClipEdits(timelineState)
        if (nextTimelineState && projectionJourney.slug) {
            persistJourneyReplayVideoTimeline(journey, nextTimelineState)
        }
    }, [applyReplayTimelineClipEdits, effectivePreparationTimeline, journey, linkedPreparation, projectionJourney.slug, replay.basicPreparationActive])

    const sliderMinMillis = Number.isFinite(Number(timeline.rangeStartMillis))
        ? Number(timeline.rangeStartMillis)
        : 0
    const sliderMaxMillis = Number.isFinite(Number(timeline.rangeEndMillis))
        ? Math.max(sliderMinMillis, Number(timeline.rangeEndMillis))
        : timeline.durationMillis
    // Keep the live frame out of render-time snapshot tracking. Playback updates
    // the slider imperatively through the subscription effect below.
    const journeyTimelineTimeMillis = Number(preparedTimeline?.currentTimeMillis)
    const persistedTimelineTimeMillis = Number(persistedTimelineView.currentTimeMillis)
    const preferredInitialTimelineTimeMillis = projectionJourney.slug
        ? journeyTimelineTimeMillis
        : Number.isFinite(journeyTimelineTimeMillis)
            ? journeyTimelineTimeMillis
            : persistedTimelineTimeMillis
    const initialTimelineTimeMillis = Number.isFinite(preferredInitialTimelineTimeMillis)
        ? Math.max(sliderMinMillis, Math.min(sliderMaxMillis, preferredInitialTimelineTimeMillis))
        : sliderMinMillis
    const _pendingPlayhead = useRef(null)
    const _preservedPlayheadTimeMillis = useRef(null)
    const normalizeTimelineTime = useCallback(value => {
        const requestedTime = Number(value)
        const safeTime = Number.isFinite(requestedTime) ? requestedTime : sliderMinMillis
        return Math.max(sliderMinMillis, Math.min(sliderMaxMillis, safeTime))
    }, [sliderMaxMillis, sliderMinMillis])
    const persistJourneyTimelinePlayhead = useCallback(timeMillis => {
        if (!journey || !projectionJourney.slug) {
            return
        }

        const currentState = lgs.stores.replay.preparationTimeline
        const sameJourneyState = currentState?.journeySlug === projectionJourney.slug
        const baseState = sameJourneyState ? currentState : {
            version: 1,
            journeySlug: projectionJourney.slug,
            sourceSignature: projection.signature,
            source: {...projection.source},
            direction: projection.direction,
            fps: projection.fps,
            timeline: {
                durationMillis: timeline.durationMillis,
                rangeStartMillis: timeline.rangeStartMillis,
                rangeEndMillis: timeline.rangeEndMillis,
            },
            widgetManifest,
            tracks,
        }
        persistJourneyReplayVideoTimeline(journey, {
            ...baseState,
            timeline: {
                ...baseState.timeline,
                currentTimeMillis: timeMillis,
            },
            widgetManifest,
            tracks: cloneReplayTimelineTracks(baseState.tracks ?? tracks),
        })
    }, [journey, projection.direction, projection.fps, projection.signature, projection.source, projectionJourney.slug, timeline.durationMillis, timeline.rangeEndMillis, timeline.rangeStartMillis, tracks, widgetManifest])

    const persistTimelineView = useCallback((updates, {persistJourneyPlayhead = true} = {}) => {
        const settings = lgs.settings?.ui?.replay
        if (settings) {
            settings.timeline ??= {}
            Object.assign(settings.timeline, updates)
        }
        if (persistJourneyPlayhead && Number.isFinite(Number(updates.currentTimeMillis))) {
            persistJourneyTimelinePlayhead(Number(updates.currentTimeMillis))
        }
    }, [persistJourneyTimelinePlayhead])

    const persistVerticalScrollTop = useCallback(value => {
        const scrollTop = Number(value)
        if (!Number.isFinite(scrollTop)) return
        const normalizedScrollTop = Math.max(0, scrollTop)
        _verticalScrollTop.current = normalizedScrollTop
        persistTimelineView({verticalScrollTop: normalizedScrollTop})
    }, [persistTimelineView])

    const applyReplayScrub = useCallback(({progress, settled, signal, requestId}) => {
        const timeMillis = _pendingPlayhead.current?.timeMillis
        const result = __.ui.replay?.seek?.(progress, {
            qualifyScene: true,
            settled,
            signal,
            requestId,
            source: 'timeline-scrub',
        })
        publishReplayTimelineTime({replay: lgs.stores.replay, timeMillis})
        return result
    }, [])
    const _scrubScheduler = useRef(null)
    /**
     * Apply a time to the timeline's lightweight playhead path.
     *
     * @param {HTMLElement} element - Timeline custom element.
     * @param {number} timeMillis - Requested time in milliseconds.
     * @returns {void}
     */
    const applyTimelinePlayheadTime = useCallback((element, timeMillis) => {
        if (typeof element?.setPlayheadTimeMillis === 'function') {
            element.setPlayheadTimeMillis(timeMillis)
            return
        }
        if (element) element.currentTimeMillis = timeMillis
    }, [])

    useEffect(() => {
        const scheduler = createReplayScrubScheduler({apply: applyReplayScrub})
        _scrubScheduler.current = scheduler

        return () => {
            scheduler.dispose()
            if (_scrubScheduler.current === scheduler) {
                _scrubScheduler.current = null
            }
        }
    }, [applyReplayScrub])

    const updateTimelineTime = useCallback((value, settled = false) => {
        const timeMillis = normalizeTimelineTime(value)
        const durationMillis = Number(timeline.durationMillis)
        const {progress} = resolveReplayPositionAtTime(projection.timeline, timeMillis)
        const pendingPlayhead = {timeMillis, source: 'timeline-scrub'}
        _pendingPlayhead.current = pendingPlayhead
        persistTimelineView({currentTimeMillis: timeMillis}, {persistJourneyPlayhead: settled})
        publishReplayTimelineTime({replay: lgs.stores.replay, timeMillis})
        if (_timeline.current) {
            applyTimelinePlayheadTime(_timeline.current, timeMillis)
            if (_timeline.current.isCurrentTimeNearViewportEdge?.()) {
                _timeline.current.ensureCurrentTimeVisible?.()
            }
        }
        if (settled) {
            const settlePromise = _scrubScheduler.current?.settle(progress)
            if (settlePromise && typeof settlePromise.then === 'function') {
                void settlePromise.then(() => {
                    if (_pendingPlayhead.current !== pendingPlayhead) return
                    const replayStore = lgs.stores.replay
                    if (!hasPublishedReplayFrame(replayStore)
                        || resolveCurrentTimeMillis(replayStore, {durationMillis}) !== pendingPlayhead.timeMillis) return
                    _pendingPlayhead.current = null
                })
            }
        }
        else {
            _scrubScheduler.current?.request(progress)
        }
    }, [applyTimelinePlayheadTime, normalizeTimelineTime, persistTimelineView, projection.timeline, timeline.durationMillis])

    const handleTimelineSeek = useCallback(event => {
        const detail = event?.detail ?? {}
        updateTimelineTime(detail.timeMillis, detail.settled === true)
    }, [updateTimelineTime])

    /**
     * Start or resume interactive Replay from the timeline's requested time.
     *
     * @param {CustomEvent} event - Timeline playback request.
     * @returns {*} Replay start or resume result.
     */
    const handleTimelinePlay = useCallback(event => {
        const replayMode = __.ui.replay
        const detail = event?.detail ?? {}
        const eventTimeMillis = Number(detail.timeMillis)
        const requestedTimeMillis = normalizeTimelineTime(Number.isFinite(eventTimeMillis)
            ? eventTimeMillis
            : _timeline.current?.currentTimeMillis)
        const isAtTimelineEnd = requestedTimeMillis >= sliderMaxMillis
        const {progress, skipStartClips} = resolveReplayPositionAtTime(projection.timeline, requestedTimeMillis)
        const requestedPhase = resolveReplayVideoFramePhase(projection.timeline, requestedTimeMillis)
        if (requestedPhase?.kind !== REPLAY_CLIP_SLOT_PRE_REPLAY) {
            _pendingPlayhead.current = {timeMillis: requestedTimeMillis, source: 'timeline-play'}
        }

        persistTimelineView({currentTimeMillis: requestedTimeMillis})
        publishReplayTimelineTime({replay: lgs.stores.replay, timeMillis: requestedTimeMillis})
        lgs.stores.replay.toolbarVisible = true
        if (lgs.stores.replay.paused === true && !isAtTimelineEnd) {
            return replayMode?.resume?.()
        }

        return replayMode?.start?.({
            progress,
            ...(skipStartClips ? {skipStartClips: true} : {}),
        })
    }, [normalizeTimelineTime, persistTimelineView, projection.timeline, sliderMaxMillis])

    /**
     * Pause the canonical interactive Replay clock.
     *
     * @returns {*} Replay pause result.
     */
    const handleTimelinePause = useCallback(() => __.ui.replay?.pause?.(), [])

    /**
     * Stop interactive Replay and hide its transport toolbar.
     *
     * @returns {*} Replay stop result.
     */
    const handleTimelineStop = useCallback(() => {
        const result = __.ui.replay?.stop?.()
        lgs.stores.replay.toolbarVisible = false
        return result
    }, [])

    /**
     * Seek Replay to the start position requested by the timeline.
     *
     * @param {CustomEvent} event - Timeline restart request.
     * @returns {void} Nothing.
     */
    const handleTimelineRestart = useCallback(event => {
        const detail = event?.detail ?? {}
        updateTimelineTime(detail.timeMillis, true)
    }, [updateTimelineTime])

    const handleTimelineZoomChange = useCallback(event => {
        persistVerticalScrollTop(_timeline.current?.verticalScrollTop)
        const zoomPercent = clampReplayTimelineZoom(event?.detail?.zoomPercent)
        setTimelineZoomState({journeySlug: activeJourneySlug, zoomPercent})
        if (journeyOwnsExpertZoom) {
            syncJourneyExpertReplayTimelineZoom(zoomPercent, journey)
        }
        else {
            persistTimelineView({zoomPercent})
        }
    }, [activeJourneySlug, journey, journeyOwnsExpertZoom, persistTimelineView, persistVerticalScrollTop])

    useImperativeHandle(ref, () => ({
        handleResize: () => {
            _timeline.current?.setExternalInteractionActive?.(true)
            _timeline.current?.handleResize?.()
        },
        onDragStart: () => _timeline.current?.setExternalInteractionActive?.(true),
        handleDrag: () => _timeline.current?.setExternalInteractionActive?.(true),
        onDragEnd: () => _timeline.current?.setExternalInteractionActive?.(false),
        onResizeStart: () => _timeline.current?.setExternalInteractionActive?.(true),
        onResize: () => _timeline.current?.setExternalInteractionActive?.(true),
        onResizeEnd: () => _timeline.current?.setExternalInteractionActive?.(false),
    }), [])

    useTimelineMountEffect(() => {
        const debugStage = getReplayTimelineDebugStage()
        if ((!linkedPreparation && !previewOnly)
            || !['surface', 'track', 'clip', 'data', 'full'].includes(debugStage)) return undefined
        let cancelled = false

        /**
         * Apply the controlled projection after the host custom element is ready.
         *
         * @returns {Promise<void>} Promise resolved after state application.
         */
        const applyControlledState = async () => {
            const initialElement = _timeline.current
            if (!initialElement) return
            if (detached && !initialElement.hasAttribute('data-ready')) {
                await waitForTimelineElementReady(initialElement)
            }
            if (cancelled) return
            const element = _timeline.current
            if (!element || !element.isConnected) return

            if (['surface', 'track', 'clip', 'data'].includes(debugStage)) {
                element.timeline = {...timeline, showBuildingOverlay: true}
                element.tracks = debugStage === 'data'
                    ? tracks
                    : debugStage === 'surface'
                        ? []
                        : [{
                            id:       'debug-track',
                            label:    'Debug track',
                            editable: true,
                            clips:    debugStage === 'clip'
                                ? [{id: 'debug-clip', kind: 'video', label: 'Debug clip', start: 0, end: 2}]
                                : [],
                        }]
                element.currentTimeMillis = 0
                return
            }

            const replayStore = lgs.stores.replay
            const localTimeMillis = element.currentTimeMillis
            const pendingPlayhead = _pendingPlayhead.current
            const preservedPlayheadTimeMillis = _preservedPlayheadTimeMillis.current
            const currentTimeMillis = pendingPlayhead !== null
                ? pendingPlayhead.timeMillis
                : Number.isFinite(preservedPlayheadTimeMillis)
                    ? normalizeTimelineTime(preservedPlayheadTimeMillis)
                : hasPublishedReplayFrame(replayStore)
                    ? resolveCurrentTimeMillis(replayStore, {
                        durationMillis: timeline.durationMillis,
                    })
                    : Number.isFinite(journeyTimelineTimeMillis) || Number.isFinite(persistedTimelineTimeMillis)
                        ? initialTimelineTimeMillis
                        : localTimeMillis
            const controlledState = {
                currentTimeMillis,
                playing: linkedPreparation && replayStore.playing === true,
                timeline,
                tracks,
            }
            if (linkedPreparation) {
                publishReplayTimelineTime({replay: replayStore, timeMillis: currentTimeMillis})
            }
            if (typeof element.applyControlledState === 'function') {
                element.applyControlledState(controlledState)
            }
            else {
                element.timeline = timeline
                element.tracks = tracks
                element.playing = controlledState.playing
                element.currentTimeMillis = currentTimeMillis
            }
            element.ensureCurrentTimeVisible?.()
            element.verticalScrollTop = _verticalScrollTop.current
            _preservedPlayheadTimeMillis.current = null
        }

        void applyControlledState()
        return () => {
            cancelled = true
        }
    }, [detached, initialTimelineTimeMillis, linkedPreparation, persistedTimelineTimeMillis, previewOnly, projection, timeline, tracks])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        const persistTimelineEdit = event => {
            const localTimeMillis = Number(element.currentTimeMillis)
            if (Number.isFinite(localTimeMillis)) {
                _preservedPlayheadTimeMillis.current = localTimeMillis
            }
            const editState = buildReplayTimelineEditState(event, element, projection, {
                journeySlug: projectionJourney.slug,
                widgetManifest,
            })
            if (editState) {
                const rebasedEditState = applyReplayTimelineClipEdits(editState) ?? editState
                lgs.stores.replay.preparationTimeline = rebasedEditState
                persistJourneyReplayVideoTimeline(journey, rebasedEditState)
            }
        }
        const eventNames = REPLAY_TIMELINE_EDIT_EVENTS.map(name => `lgs1920-timeline-${name}`)
        eventNames.forEach(name => element.addEventListener(name, persistTimelineEdit))

        return () => {
            eventNames.forEach(name => element.removeEventListener(name, persistTimelineEdit))
        }
    }, [applyReplayTimelineClipEdits, journey, linkedPreparation, projection, projectionJourney.slug, widgetManifest])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        const persistVerticalScroll = event => {
            persistVerticalScrollTop(event?.detail?.scrollTop)
        }

        element.addEventListener('lgs1920-timeline-vertical-scroll', persistVerticalScroll)
        return () => element.removeEventListener('lgs1920-timeline-vertical-scroll', persistVerticalScroll)
    }, [linkedPreparation, persistVerticalScrollTop])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        element.addEventListener('lgs1920-timeline-seek', handleTimelineSeek)
        return () => element.removeEventListener('lgs1920-timeline-seek', handleTimelineSeek)
    }, [handleTimelineSeek, linkedPreparation])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        const transportEvents = [
            ['lgs1920-timeline-play', handleTimelinePlay],
            ['lgs1920-timeline-pause', handleTimelinePause],
            ['lgs1920-timeline-stop', handleTimelineStop],
            ['lgs1920-timeline-restart', handleTimelineRestart],
        ]
        transportEvents.forEach(([name, handler]) => {
            element.addEventListener(name, handler)
        })

        return () => {
            transportEvents.forEach(([name, handler]) => {
                element.removeEventListener(name, handler)
            })
        }
    }, [handleTimelinePause, handleTimelinePlay, handleTimelineRestart, handleTimelineStop, linkedPreparation])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        element.addEventListener('lgs1920-timeline-zoom-change', handleTimelineZoomChange)
        return () => element.removeEventListener('lgs1920-timeline-zoom-change', handleTimelineZoomChange)
    }, [handleTimelineZoomChange, linkedPreparation])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined
        const projectionDurationMillis = projection.durationMillis
        let playbackSyncScheduled = false
        let scheduledFrameId = null
        let scheduledWithAnimationFrame = false

        const syncPlayback = () => {
            const replayStore = lgs.stores.replay
            const hasTimelinePlayhead = Number.isFinite(Number(replayStore.timeline?.currentTimeMillis))
            if (hasPublishedReplayFrame(replayStore) || hasTimelinePlayhead) {
                const publishedTimeMillis = resolveCurrentTimeMillis(replayStore, {
                    durationMillis: projectionDurationMillis,
                })
                const pendingPlayhead = _pendingPlayhead.current
                if (pendingPlayhead !== null
                    && publishedTimeMillis === pendingPlayhead.timeMillis) {
                    _pendingPlayhead.current = null
                }
                const currentTimeMillis = _pendingPlayhead.current?.timeMillis ?? publishedTimeMillis
                applyTimelinePlayheadTime(element, currentTimeMillis)
                if (element.isCurrentTimeNearViewportEdge?.()) {
                    element.ensureCurrentTimeVisible?.()
                }
            }
            element.playing = replayStore.playing === true
        }
        const runScheduledPlaybackSync = () => {
            playbackSyncScheduled = false
            scheduledFrameId = null
            syncPlayback()
        }
        const schedulePlaybackSync = () => {
            if (playbackSyncScheduled) return
            playbackSyncScheduled = true
            if (typeof globalThis.requestAnimationFrame === 'function') {
                scheduledWithAnimationFrame = true
                scheduledFrameId = globalThis.requestAnimationFrame(runScheduledPlaybackSync)
            }
            else {
                scheduledWithAnimationFrame = false
                scheduledFrameId = globalThis.setTimeout(runScheduledPlaybackSync, 0)
            }
        }

        const replayStore = lgs.stores.replay
        const captureReplayTimelinePlayhead = () => {
            const timelineTime = replayStore.timeline?.currentTimeMillis
            const timeMillis = timelineTime === null || timelineTime === undefined || timelineTime === ''
                ? NaN
                : Number(timelineTime)
            const pendingPlayhead = _pendingPlayhead.current
            if (Number.isFinite(timeMillis)
                && (!pendingPlayhead || pendingPlayhead.source === 'replay-store')) {
                _pendingPlayhead.current = {timeMillis, source: 'replay-store'}
            }
        }
        let unsubscribeTimelinePlayhead = null
        const bindReplayTimelinePlayhead = timelineState => {
            unsubscribeTimelinePlayhead?.()
            unsubscribeTimelinePlayhead = timelineState && typeof timelineState === 'object'
                ? subscribeKey(timelineState, 'currentTimeMillis', () => {
                    captureReplayTimelinePlayhead()
                    schedulePlaybackSync()
                })
                : null
        }
        const unsubscribers = [
            subscribeKey(replayStore, 'timeline', () => {
                bindReplayTimelinePlayhead(replayStore.timeline)
                captureReplayTimelinePlayhead()
                schedulePlaybackSync()
            }),
            subscribeKey(replayStore, 'dynamicFrameState', schedulePlaybackSync),
            subscribeKey(replayStore, 'resolvedFrameState', schedulePlaybackSync),
            subscribeKey(replayStore, 'playing', schedulePlaybackSync),
        ]
        bindReplayTimelinePlayhead(replayStore.timeline)
        captureReplayTimelinePlayhead()
        syncPlayback()
        return () => {
            unsubscribers.forEach(unsubscribe => unsubscribe())
            unsubscribeTimelinePlayhead?.()
            if (scheduledFrameId !== null) {
                if (scheduledWithAnimationFrame) {
                    globalThis.cancelAnimationFrame?.(scheduledFrameId)
                }
                else {
                    globalThis.clearTimeout(scheduledFrameId)
                }
            }
            playbackSyncScheduled = false
            scheduledFrameId = null
        }
    }, [applyTimelinePlayheadTime, linkedPreparation, projection.durationMillis])

    useEffect(() => {
        if (linkedPreparation) return undefined
        _verticalScrollTop.current = initialVerticalScrollTop
        _pendingPlayhead.current = null
        return undefined
    }, [initialVerticalScrollTop, linkedPreparation])

    useEffect(() => {
        if (!linkedPreparation || getReplayTimelineDebugStage() !== 'full') {
            return
        }

        let current = true
        const selectedJourney = lgs.stores.main?.theJourney ?? lgs.theJourney
        scheduleReplayPreparationEntry({
            journey: selectedJourney,
            waitForCubeMapStart: true,
            shouldApply: () => current
                           && (lgs.stores.main?.theJourney ?? lgs.theJourney) === selectedJourney
                           && lgs.stores.ui.video.editing === true
                           && lgs.stores.ui.video.timelinePreviewActive === true
                           && lgs.stores.replay.recordingSync === true
                           && !lgs.stores.ui.video.preRecording
                           && !lgs.stores.ui.video.exporting
                           && !lgs.stores.ui.video.snapshot
                           && !lgs.stores.ui.video.finalizing,
        })
        return () => {
            current = false
        }
    }, [linkedPreparation, projection.signature])

    if (!linkedPreparation && !previewOnly) {
        return null
    }

    return (
        <section className="replay-timeline-preview wa-theme-lgs1920"
                 data-testid="replay-timeline-preview"
                 data-widget-capture="exclude"
                 aria-label="Replay tracks"
                 style={{
                     '--lgs-replay-timeline-min-width':        `${REPLAY_TIMELINE_UI.minWidth}px`,
                     '--lgs-replay-timeline-min-height':       `${REPLAY_TIMELINE_UI.minHeight}px`,
                     '--lgs-replay-timeline-layout-min-height': `${REPLAY_TIMELINE_UI.layoutMinHeight}px`,
                 }}>
            {getReplayTimelineDebugStage() === 'widget' ? (
                <div className="replay-timeline-preview__empty-debug"
                     data-testid="replay-timeline-empty-debug"
                     aria-hidden="true"/>
            ) : (
                <lgs1920-timeline data-capture-exclude="true"
                                  data-replay-timeline-debug={getReplayTimelineDebugStage()}
                                  ref={_timeline}
                                  aria-label="Replay tracks">
                    {headerActions && (
                        <span slot="header-actions"
                              className="replay-timeline-preview__header-actions lgs-widget-no-drag"
                              data-widget-capture="exclude">
                            {headerActions}
                        </span>
                    )}
                    <span slot="custom-menu"
                          className="replay-timeline-preview__custom-menu lgs-widget-no-drag">
                        {!video.replayExpertEditorActive && (
                            <VideoRecordingSettingsToolbar mainTheme mode="actions" timelineSettings/>
                        )}
                    </span>
                </lgs1920-timeline>
            )}
        </section>
    )
})

ReplayTimelinePreview.displayName = 'ReplayTimelinePreview'
