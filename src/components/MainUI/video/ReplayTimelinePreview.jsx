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
 * Last modified: 2026-12-22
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
    ICONS_PATH,
    LOGO_WIDGET,
    POI_REDUCED_PIN_SHAPE_PATH,
    REPLAY_DRAWER,
    REPLAY_DRAWER_CLIP_DETAILS_ID_PREFIX,
    REPLAY_DRAWER_EMBEDDED_NAVIGATION_EVENT,
    REPLAY_DRAWER_POI_DETAILS_ID_PREFIX,
    REPLAY_DRAWER_TAB_CLIPS,
    REPLAY_DRAWER_TAB_POIS,
    REPLAY_RECORDING_MONITOR_WIDGET_ID,
    REPLAY_TIMELINE_WIDGET,
    TEXT_WIDGET,
    VIDEO_WIDGETS_BOARD,
    WIDGET_REMOVED_EVENT,
} from '@Core/constants'
import {
    buildReplayClipBackgroundZones,
    REPLAY_TIMELINE_COLOR_SWATCHES,
    REPLAY_TIMELINE_UI,
    REPLAY_TIMELINE_ZOOM,
    clampReplayTimelineZoom,
} from './replayTimelineUtils'
import {VideoRecordingSettingsToolbar} from './toolbox/VideoRecordingSettingsToolbar'
import {
    buildReplayPreparationTimeline,
} from '@Core/ui/replay/ReplayPreparationTimeline'
import {replayClipSignature, resolveReplayVideoFramePhase} from '@Core/ui/replay/ReplayVideoTimeline'
import {
    REPLAY_CLIP_SLOT_POST_REPLAY,
    REPLAY_CLIP_SLOT_PRE_REPLAY,
} from '@Core/ui/replay/JourneyReplayClips'
import {resolveReplayTimelineWidgetVisibility} from '@Core/ui/replay/ReplayOverlayResolver'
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
    applyReplayTimelineWidgetClipBindings,
    finalizeReplayTimelineWidgetHistory,
    removeReplayTimelineWidget,
    resolveReplayTimelineClips,
    resolveReplayTimelineWidgetClipIds,
    resolveReplayTimelineWidgetIds,
    resolveReplayTimelineWidgetManifest,
    restoreReplayTimelineTracks,
    ensureUniqueReplayTimelineTrackLabels,
    synchronizeReplayFixedWidgetTracks,
    resolveReplayTimelineDurationMillis,
} from '@Core/ui/replay/ReplayTimelinePersistence'
import {
    cloneReplayTimelineWidgetInstance,
    prepareReplayTimelineWidgetClone,
} from './replayTimelineWidgetInstances'
import {createReplayScrubScheduler} from '@Core/ui/replay/ReplayScrubScheduler'
import {scheduleReplayPreparationEntry} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {publishReplayTimelineTime} from '@Core/ui/replay/ReplayFramePublisher'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import '@lgs1920/timeline'
import './replay-timeline-preview.css'

const DEFAULT_REPLAY_DURATION_MILLIS = 60_000
const DEFAULT_EXPERT_REPLAY_TIMELINE_ZOOM_PERCENT = 90
const CREDITS_LOGO_TRACKS_VISIBILITY_THRESHOLD = 6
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
    'undo',
    'redo',
]

const useTimelineMountEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Navigate to a specific Replay drawer tab and its detail row.
 *
 * @param {string} tab - Replay drawer tab identifier.
 * @param {string} id - ID of the detail row to open.
 * @returns {void}
 */
const openReplayDrawerTarget = (tab, id) => {
    const drawerManager = globalThis.__?.ui?.drawerManager
    const options = {
        navigation: {
            tab,
            target: {type: 'details', id},
        },
    }

    if (globalThis.lgs?.stores?.ui?.video?.replayExpertEditorActive === true
        && typeof window !== 'undefined') {
        // Expert Replay owns an embedded tools panel instead of mounting the global drawer.
        window.dispatchEvent(new CustomEvent(REPLAY_DRAWER_EMBEDDED_NAVIGATION_EVENT, {
            detail: options.navigation,
        }))
        return
    }

    const currentNavigation = drawerManager?.drawers?.navigation
    const targetAlreadyActive = drawerManager?.isCurrent?.(REPLAY_DRAWER) === true
        && currentNavigation?.tab === tab
        && currentNavigation?.target?.type === 'details'
        && currentNavigation?.target?.id === id

    if (targetAlreadyActive) {
        // Reapply an active target so repeated selection does not toggle the drawer closed.
        drawerManager.open?.(REPLAY_DRAWER, options)
        return
    }

    drawerManager?.toggleNavigation?.(REPLAY_DRAWER, options)
}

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
 * Build the compact map POI pin and its category glyph from projected data.
 *
 * @param {Object} marker - Projected POI marker styling and category data.
 * @returns {Node|string} Fresh marker DOM node, or the category icon name without a document.
 */
const createReplayPOITimelineMarkerIcon = marker => {
    if (typeof document === 'undefined') {
        return marker.icon
    }

    const markerIcon = document.createElement('span')
    markerIcon.setAttribute('aria-hidden', 'true')
    markerIcon.style.display = 'block'
    markerIcon.style.position = 'relative'
    markerIcon.style.flex = '0 0 auto'
    markerIcon.style.width = '1.5rem'
    markerIcon.style.height = '1.8rem'
    markerIcon.style.pointerEvents = 'none'

    const pinShape = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    pinShape.setAttribute('viewBox', '0 0 100 120')
    pinShape.setAttribute('preserveAspectRatio', 'xMidYMid meet')
    pinShape.setAttribute('aria-hidden', 'true')
    pinShape.style.position = 'absolute'
    pinShape.style.inset = '0'
    pinShape.style.display = 'block'
    pinShape.style.width = '100%'
    pinShape.style.height = '100%'
    pinShape.style.overflow = 'visible'

    const pinBody = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    pinBody.setAttribute('d', POI_REDUCED_PIN_SHAPE_PATH)
    pinBody.setAttribute('fill', marker.color ?? 'transparent')
    pinBody.setAttribute('stroke', marker.borderColor ?? marker.iconColor ?? '')
    pinBody.setAttribute('stroke-width', '8')
    pinBody.setAttribute('stroke-linejoin', 'round')
    pinShape.append(pinBody)

    const pinHead = document.createElement('span')
    pinHead.style.position = 'absolute'
    pinHead.style.top = '0'
    pinHead.style.left = '0'
    pinHead.style.display = 'flex'
    pinHead.style.alignItems = 'center'
    pinHead.style.justifyContent = 'center'
    pinHead.style.width = '100%'
    pinHead.style.height = '83.333333%'

    const isSvgIcon = typeof marker.icon === 'string' && marker.icon.endsWith('.svg')
    const icon = document.createElement('wa-icon')
    icon.setAttribute('name', isSvgIcon ? '' : marker.icon ?? '')
    icon.setAttribute('src', isSvgIcon ? `${ICONS_PATH}${marker.icon}` : '')
    icon.setAttribute('variant', 'regular')
    icon.setAttribute('family', 'duotone')
    icon.classList.add('replay-timeline-poi-marker__glyph')

    icon.setAttribute('aria-hidden', 'true')
    icon.style.color = marker.iconColor ?? ''
    icon.style.fontSize = '0.675rem'
    icon.style.width = '0.675rem'
    icon.style.height = '0.675rem'
    icon.style.setProperty('--lgs-poi-color', marker.iconColor ?? '')
    icon.style.setProperty('--lgs-poi-background-color', marker.color ?? '')
    icon.style.setProperty('--fa-primary-color', marker.iconColor ?? '')
    icon.style.setProperty('--fa-secondary-color', marker.color ?? '')
    icon.style.setProperty('--fa-primary-opacity', '1')
    icon.style.setProperty('--fa-secondary-opacity', '1')
    icon.style.setProperty('--primary-color', marker.iconColor ?? '')
    icon.style.setProperty('--secondary-color', marker.color ?? '')
    icon.style.setProperty('--primary-opacity', '1')
    icon.style.setProperty('--secondary-opacity', '1')

    pinHead.append(icon)
    markerIcon.append(pinShape, pinHead)
    return markerIcon
}

/**
 * Resolve the clip configuration used by the Replay runtime before playback.
 *
 * Reactive runtime clip instances take precedence when tagged for this Journey;
 * persisted Journey clips remain the source when that tag does not match.
 * The settings catalogue remains the source of clip definitions.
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
    const replayClipsBelongToJourney = typeof journey?.slug === 'string'
        && replay?.clipsJourneySlug === journey.slug
    const start = replayClipsBelongToJourney && Array.isArray(replayClips.start)
        ? replayClips.start
        : Array.isArray(journey?.replay?.start)
        ? journey.replay.start
        : (replayClips.start ?? settingsClips.start ?? [])
    const stop = replayClipsBelongToJourney && Array.isArray(replayClips.stop)
        ? replayClips.stop
        : Array.isArray(journey?.replay?.stop)
        ? journey.replay.stop
        : (replayClips.stop ?? settingsClips.stop ?? [])

    return {catalog, start, stop}
}

/**
 * Resolve the current Journey's POIs through the canonical POI manager query.
 *
 * @param {Object|null} journey - Current Replay journey.
 * @param {Array} nearbyPois - Cached Replay POI selection.
 * @param {Object} replaySettings - Replay selection settings.
 * @param {Object} replay - Replay runtime route data.
 * @returns {Array} Selected Replay POI entries.
 */
const resolvePreparationPOIEntries = (journey, nearbyPois, replaySettings = {}, replay = {}) => {
    const poiManager = globalThis.__?.ui?.poiManager
    const selectedEntries = journey?.slug && typeof poiManager?.getJourneyReplayPOIsForJourney === 'function'
        ? poiManager.getJourneyReplayPOIsForJourney(journey, replaySettings.poiDistance, {
            includeHidden: false,
            includeGlobalPois: true,
            globalPoiDistanceMeters: replaySettings.poiDistance,
        })
        : Array.isArray(nearbyPois) ? nearbyPois : []
    const entries = Array.isArray(selectedEntries) ? selectedEntries : []
    const journeyTracks = Array.from(journey?.tracks?.values?.() ?? [])
    const startReference = journeyTracks[0]?.flags?.start
    const stopReference = journeyTracks.at(-1)?.flags?.stop
    const poiList = globalThis.lgs?.stores?.main?.components?.pois?.list
    /** Resolve an endpoint reference from the current POI store. */
    const resolveEndpointPOI = reference => {
        const poiId = typeof reference === 'object' ? reference?.id : reference
        return poiList?.get?.(poiId) ?? (typeof reference === 'object' ? reference : null)
    }
    const startPOI = resolveEndpointPOI(startReference)
    if (!startPOI?.id) {
        return entries
    }

    const routeDistanceMeters = Number(replay.totalDistance) > 0
        ? Number(replay.totalDistance)
        : Number(replay.poiPlaybackProfile?.routeDistanceMeters) > 0
            ? Number(replay.poiPlaybackProfile.routeDistanceMeters)
            : Number(replay.sample?.distanceFromStart) + Number(replay.sample?.remainingDistance) || 0
    const existingIndex = entries.findIndex(entry => String(entry?.poi?.id ?? entry?.id) === String(startPOI.id))
    const existingEntry = existingIndex >= 0 ? entries[existingIndex] : null
    const projectedPassages = Array.isArray(existingEntry?.projectedPassages)
        ? existingEntry.projectedPassages
        : []
    const startPassages = [
        {projectedAbscissa: 0},
        ...projectedPassages.filter(passage => Number(passage?.projectedAbscissa) > 0.5),
    ]
    if (resolveEndpointPOI(stopReference)?.tooClose === true && routeDistanceMeters > 0) {
        startPassages.push({projectedAbscissa: routeDistanceMeters})
    }

    const startEntry = {
        ...(existingEntry ?? {}),
        poi: startPOI,
        projectedAbscissa: 0,
        projectedPassages: startPassages,
        source: existingEntry?.source ?? 'journey-endpoint',
    }
    if (existingIndex >= 0) {
        return entries.map((entry, index) => index === existingIndex ? startEntry : entry)
    }

    return [...entries, startEntry]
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
 * @param {Object} options.widgetClipBindings - Split clip to widget instance mapping.
 * @returns {Object|null} Shared preparation state or null when no tracks exist.
 */
const buildReplayTimelineEditState = (event, element, projection, {
    journeySlug,
    widgetManifest,
    widgetClipBindings,
} = {}) => {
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
        widgetClipBindings: {...(widgetClipBindings ?? {})},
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
 * Recompute timeline bounds after edits instead of retaining Timeline's prior
 * extend-only duration and range end.
 *
 * @param {Object} state - Edited preparation snapshot.
 * @param {number} minimumDurationMillis - Canonical Replay projection length.
 * @returns {Object} Preparation snapshot with aligned duration and range.
 */
const alignReplayTimelineEditDuration = (state, minimumDurationMillis) => {
    const timeline = state?.timeline ?? {}
    const durationMillis = resolveReplayTimelineDurationMillis({
        tracks: state?.tracks,
        minimumDurationMillis,
    })
    const previousDuration = Number(timeline.durationMillis)
    const previousRangeEnd = Number(timeline.rangeEndMillis)
    const hasRangeEnd = Number.isFinite(previousRangeEnd)
    const rangeEndFollowsDuration = !hasRangeEnd
        || !Number.isFinite(previousDuration)
        || previousRangeEnd >= previousDuration
    const rangeStartMillis = Math.max(0, Math.min(durationMillis, Number(timeline.rangeStartMillis) || 0))
    const rangeEndMillis = rangeEndFollowsDuration
        ? durationMillis
        : Math.max(rangeStartMillis, Math.min(durationMillis, previousRangeEnd))
    const currentTimeMillis = Math.max(rangeStartMillis, Math.min(rangeEndMillis, Number(timeline.currentTimeMillis) || 0))

    return {
        ...state,
        timeline: {
            ...timeline,
            durationMillis,
            rangeStartMillis,
            rangeEndMillis,
            currentTimeMillis,
        },
    }
}

/**
 * Find the closest playhead position where a widget's timeline clip can render.
 *
 * @param {Object} track - Timeline row containing the widget.
 * @param {string} widgetId - Widget instance identifier.
 * @param {number} currentTimeMillis - Current timeline position in milliseconds.
 * @returns {number|null} Closest renderable time, or null when no clip can render.
 */
const resolveTimelineWidgetActivationTime = (track, widgetId, currentTimeMillis) => {
    if (track?.visible === false || track?.enabled === false) {
        return null
    }

    const trackWidgetIds = resolveReplayTimelineWidgetIds([track])
    const currentTime = Number.isFinite(Number(currentTimeMillis)) ? Number(currentTimeMillis) : 0
    let closestMatch = null

    for (const clip of track?.clips ?? []) {
        const clipWidgetId = clip?.metadata?.widgetId ?? clip?.widgetId
        const matchesWidget = clipWidgetId
            ? String(clipWidgetId) === widgetId
            : trackWidgetIds.length === 1 && trackWidgetIds[0] === widgetId
        if (!matchesWidget || clip.visible === false || clip.enabled === false) {
            continue
        }

        const startMillis = clip.startMillis != null && Number.isFinite(Number(clip.startMillis))
            ? Number(clip.startMillis)
            : clip.start != null && Number.isFinite(Number(clip.start)) ? Number(clip.start) * 1000 : null
        const endMillis = clip.endMillis != null && Number.isFinite(Number(clip.endMillis))
            ? Number(clip.endMillis)
            : clip.end != null && Number.isFinite(Number(clip.end)) ? Number(clip.end) * 1000 : null
        if (startMillis === null || endMillis === null || endMillis <= startMillis) {
            continue
        }

        const targetTimeMillis = currentTime < startMillis
            ? startMillis
            : currentTime >= endMillis ? Math.max(startMillis, endMillis - 1) : currentTime
        const distance = Math.abs(targetTimeMillis - currentTime)
        if (closestMatch === null || distance < closestMatch.distance) {
            closestMatch = {distance, timeMillis: targetTimeMillis}
        }
    }

    return closestMatch?.timeMillis ?? null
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
        widgetClipBindings: timeline.widgetClipBindings,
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
    if (type === TEXT_WIDGET) {
        const text = String(element?.text?.content ?? '')
        return text || definition?.name || type
    }
    return definition?.name ?? type
}

/**
 * Normalize a track title before comparing it with another row.
 *
 * @param {string} label - Candidate timeline track title.
 * @returns {string} Trimmed, case-insensitive comparison key.
 */
const normalizeReplayTrackTitle = label => String(label ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase()

/**
 * Resolve runtime Replay ownership metadata for a widget referenced by a timeline.
 * @param {string} widgetId - Concrete widget instance identifier.
 * @returns {Object|null} Runtime registration metadata.
 */
const resolveReplayWidgetEntry = widgetId => globalThis.lgs?.stores?.ui?.widget?.list?.get?.(widgetId)
    ?? globalThis.__?.ui?.widgetCache?.get?.(widgetId)

/**
 * Resolve Expert widget instances owned by a user-removed widget clip or track.
 * @param {CustomEvent} event - Timeline removal event.
 * @param {Object|null} timelineState - Previous preparation timeline state.
 * @returns {string[]} Widget instances to remove from the video composition.
 */
const resolveRemovedExpertWidgetIds = (event, timelineState) => {
    const detail = event?.detail ?? {}

    if (event?.type === 'lgs1920-timeline-remove-clip') {
        if (String(detail.trackId ?? '') === 'replay') {
            return []
        }

        const clip = detail.clip
        const clipId = String(clip?.id ?? detail.clipId ?? '')
        const trackId = String(detail.trackId ?? clip?.trackId ?? '')
        const track = timelineState?.tracks?.find(candidate => String(candidate?.id) === trackId)
            ?? detail.previousTracks?.find(candidate => String(candidate?.id) === trackId)
        const trackWidgetIds = resolveReplayTimelineWidgetIds(track ? [track] : [])
        const widgetId = timelineState?.widgetClipBindings?.[clipId]
            ?? clip?.widgetId
            ?? clip?.metadata?.widgetId
            ?? (trackWidgetIds.length === 1 ? trackWidgetIds[0] : null)

        return typeof widgetId === 'string' && widgetId.trim() !== '' ? [widgetId] : []
    }

    if (event?.type === 'lgs1920-timeline-remove-track') {
        const trackId = String(detail.trackId ?? detail.track?.id ?? '')
        const track = detail.track
            ?? timelineState?.tracks?.find(candidate => String(candidate?.id) === trackId)
        if (trackId === 'replay' || track?.kind === 'replay') {
            return []
        }

        return resolveReplayTimelineWidgetIds(track ? [track] : [])
    }

    return []
}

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

    return definitions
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

/** Return saved widget IDs that still have clips or are mandatory in Expert Replay. */
const resolveExpertTimelineWidgetIdsForRehydration = timeline => {
    const activeClipWidgetIds = new Set(resolveReplayTimelineWidgetClipIds(timeline))
    return [...new Set([
        ...(timeline?.widgetManifest ?? []),
        ...resolveReplayTimelineWidgetIds(timeline?.tracks),
        ...Object.values(timeline?.widgetClipBindings ?? {}),
    ])].filter(widgetId => (
        [CREDITS_WIDGET, LOGO_WIDGET].includes(widgetId.split('#')[0])
        || activeClipWidgetIds.has(widgetId)
    ))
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
const toDisplayTracks = rows => [...(rows ?? [])].reverse().map(row => {
    const isWidgetGroup = row.isGroup === true || row.kind === 'widget-group'
    const widgetIds = row.widgetIds ?? (isWidgetGroup
        ? [...(row.members?.map(member => member.id)
            ?? (row.actions ?? []).map(action => action.widgetId).filter(Boolean))].reverse()
        : [row.id])

    return {
        id: row.id,
        kind: row.kind,
        label: row.label,
        defaultLabel: row.defaultLabel,
        legacyLabel: row.legacyLabel,
        labelEditable: row.labelEditable === true,
        widgetGroup: row.widgetGroup ?? null,
        clipResizable: row.clipResizable === true,
        widgetId: row.widgetId ?? (isWidgetGroup ? null : row.id),
        widgetIds,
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
            ...(action.relativeTo ? {relativeTo: action.relativeTo} : {}),
            ...(action.bounds ? {bounds: action.bounds} : {}),
            metadata: {
                clip: action.clip,
                widgetId: action.widgetId,
            },
        })),
    }
})

/**
 * Check whether a timeline row contains Credits or Logo.
 *
 * @param {Object} track - Timeline row to inspect.
 * @returns {boolean} Whether the row represents a fixed branding widget.
 */
const isCreditsOrLogoTimelineTrack = track => [
    track?.kind,
    track?.id,
    ...resolveReplayTimelineWidgetIds([track]),
].some(widgetId => {
    const widgetType = String(widgetId ?? '').split('#')[0]
    return widgetType === CREDITS_WIDGET || widgetType === LOGO_WIDGET
})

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
    const projectedTracks = toDisplayTracks(nextProjection.tracks)
    const nextReplayTrack = projectedTracks.find(track => track.id === 'replay')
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
            tracks: synchronizeReplayFixedWidgetTracks({
                tracks,
                baseTracks: projectedTracks,
                durationMillis: nextDuration,
            }),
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
 * @param {Function|null} [props.onSeekRangeChange=null] - Reports Scene seek bounds and Intro / Outro availability.
 * @param {boolean} [props.includeIntroOutroInSeek=false] - Includes configured intro/outro clips in Scene seek.
 * @param {boolean} [props.playbackOnly=false] - Shows only the native Timeline playback row.
 * @param {React.ReactNode} [props.playbackControls=null] - Content assigned to playback Timeline slots.
 * @returns {JSX.Element|null} Preview surface or null outside linked preparation.
 */
export const ReplayTimelinePreview = forwardRef(({
    keyboardZoomActive = false,
    detached = false,
    previewOnly = false,
    headerActions = null,
    onSeekRangeChange = null,
    includeIntroOutroInSeek = false,
    playbackOnly = false,
    playbackControls = null,
}, ref) => {
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const widgetList = useSnapshot(lgs.stores.ui.widget.list)
    const widgetSettings = useOptionalSnapshot(lgs.settings?.widgets, {})
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {})
    const poiRecords = useOptionalSnapshot(lgs.stores.main?.components?.pois)
    const _timeline = useRef(null)
    const _pendingResizeClick = useRef(null)
    const _pendingWidgetCutClones = useRef(new Map())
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
        clipsJourneySlug: replay.clipsJourneySlug,
        nearbyPois: replay.nearbyPois,
        totalDistance: replay.totalDistance,
        poiPlaybackProfile: replay.poiPlaybackProfile,
        userMode: replay.userMode,
        basicPreparationActive: replay.basicPreparationActive,
        hideAllPoisDuringJourneyReplay: replay.hideAllPoisDuringJourneyReplay,
        animateAllPoisDuringJourneyReplay: replay.animateAllPoisDuringJourneyReplay,
    }), [replay.deferredExportPlan, replay.duration, replay.captureFps, replay.direction, replay.clips, replay.clipsJourneySlug, replay.nearbyPois, replay.totalDistance, replay.poiPlaybackProfile, replay.userMode, replay.basicPreparationActive, replay.hideAllPoisDuringJourneyReplay, replay.animateAllPoisDuringJourneyReplay])
    const projectionReplaySettings = useMemo(() => ({
        clips: replaySettings.clips,
        duration: replaySettings.duration,
        poiDistance: replaySettings.poiDistance,
        userMode: replaySettings.userMode,
        basic: replaySettings.basic,
        hideAllPoisDuringJourneyReplay: replaySettings.hideAllPoisDuringJourneyReplay,
        animateAllPoisDuringJourneyReplay: replaySettings.animateAllPoisDuringJourneyReplay,
    }), [replaySettings.clips, replaySettings.duration, replaySettings.poiDistance, replaySettings.userMode, replaySettings.basic, replaySettings.hideAllPoisDuringJourneyReplay, replaySettings.animateAllPoisDuringJourneyReplay])
    const preparationPOIEntries = useMemo(
        () => resolvePreparationPOIEntries(journey, projectionReplay.nearbyPois, projectionReplaySettings, projectionReplay),
        [journey, poiRecords.list, projectionReplay.nearbyPois, projectionReplaySettings, projectionReplay],
    )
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
            poiEntries: preparationPOIEntries,
            defaultPOIBackgroundColor: lgs.colors.poiDefaultBackground,
            defaultPOITextColor: lgs.colors.poiDefault,
            poiRouteDistanceMeters: Number(projectionReplay.totalDistance) > 0
                ? projectionReplay.totalDistance
                : projectionReplay.poiPlaybackProfile?.routeDistanceMeters,
            replaySettings: projectionReplaySettings,
            replay: projectionReplay,
        })
        return nextProjection
    }, [projectionJourney, projectionReplay, projectionReplaySettings, preparationPOIEntries, video.fps, widgetOrder, lgs.colors.poiDefaultBackground, lgs.colors.poiDefault])
    const replayPhase = projection.timeline?.replayPhase
        ?? projection.timeline?.phases?.find(phase => phase.kind === 'replay')
    const replayPhaseStartMillis = Number(replayPhase?.startMillis)
    const replayPhaseEndMillis = Number(replayPhase?.endMillis)
    const timelineMarkers = useMemo(() => {
        return projection.markers.map(marker => {
            const timelineMarker = {...marker}
            delete timelineMarker.poiId
            delete timelineMarker.iconColor
            delete timelineMarker.borderColor

            return {
                ...timelineMarker,
                metadata: {poiId: marker.poiId},
                color: 'transparent',
                icon: createReplayPOITimelineMarkerIcon(marker),
            }
        })
    }, [projection.markers])
    const preparationTimeline = replay.preparationTimeline
    const journeyTimeline = useMemo(
        () => filterExpertReplayTimeline(projectionJourney.replay.videoTimeline),
        [projectionJourney.replay.videoTimeline],
    )
    const currentTimelineBelongsToJourney = projectionJourney.slug
        ? preparationTimeline?.journeySlug === projectionJourney.slug
        : preparationTimeline?.journeySlug == null
    const preparationWidgetsCompatible = preparationTimeline != null
        && currentTimelineBelongsToJourney
        && !hasExpertReplayWidgetLeak(preparationTimeline)
    const hasCurrentPreparationTimeline = preparationWidgetsCompatible
        && preparationTimeline.sourceSignature === projection.signature
    const journeyTimelineBelongsToJourney = journeyTimeline != null
        && (!projectionJourney.slug || journeyTimeline.journeySlug === projectionJourney.slug)
    const canPreserveJourneyTimelineWidgets = journeyTimelineBelongsToJourney
        && typeof journeyTimeline.source?.clipSignature === 'string'
    const canPreservePreparationTimeline = preparationWidgetsCompatible
        && typeof preparationTimeline.source?.clipSignature === 'string'
        && isReplayTimelineSourceUnchanged(preparationTimeline, projection)
    const timelineForTrackRestoration = canPreserveJourneyTimelineWidgets
        ? journeyTimeline
        : canPreservePreparationTimeline ? preparationTimeline : null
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
        widgetClipBindings: journeyTimeline.widgetClipBindings,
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

    const timelineDurationMillis = Number(preparedTimeline?.durationMillis) > 0
        ? Number(preparedTimeline.durationMillis)
        : projection.durationMillis
    const hasIntroOutroPhases = projection.timeline?.phases?.some(phase => (
        phase?.kind === REPLAY_CLIP_SLOT_PRE_REPLAY || phase?.kind === REPLAY_CLIP_SLOT_POST_REPLAY
    )) === true
    const hasReplayPhaseSeekBounds = Number.isFinite(replayPhaseStartMillis)
        && Number.isFinite(replayPhaseEndMillis)
        && replayPhaseEndMillis >= replayPhaseStartMillis
    const lastSequenceMillis = Math.max(0, timelineDurationMillis - 1)
    const replaySeekStartMillis = hasReplayPhaseSeekBounds
        ? Math.max(0, Math.min(lastSequenceMillis, replayPhaseStartMillis))
        : 0
    const replaySeekEndMillis = hasReplayPhaseSeekBounds
        ? Math.max(replaySeekStartMillis, Math.min(lastSequenceMillis, replayPhaseEndMillis - 1))
        : 0
    const sequenceSeekStartMillis = 0
    const sequenceSeekEndMillis = lastSequenceMillis
    const playbackSeekStartMillis = includeIntroOutroInSeek
        ? sequenceSeekStartMillis
        : replaySeekStartMillis
    const playbackSeekEndMillis = includeIntroOutroInSeek
        ? sequenceSeekEndMillis
        : replaySeekEndMillis
    const editorRangeStartMillis = Number.isFinite(Number(preparedTimeline?.rangeStartMillis))
        ? Number(preparedTimeline.rangeStartMillis)
        : 0
    const editorRangeEndMillis = Number.isFinite(Number(preparedTimeline?.rangeEndMillis))
        ? Number(preparedTimeline.rangeEndMillis)
        : projection.durationMillis
    const timeline = useMemo(() => ({
        projectionRevision: projection.signature,
        durationMillis: timelineDurationMillis,
        fps: projection.fps,
        frameCount: projection.source.frameCount,
        frameIntervalMillis: projection.source.frameIntervalMs,
        visible: true,
        horizontalFit: !hasEffectiveZoom,
        zoomPercent: hasEffectiveZoom ? horizontalZoomPercent : undefined,
        showTimeSlider: !playbackOnly,
        showZoomSlider: true,
        showClipMenu: false,
        legendMinWidth: REPLAY_TIMELINE_UI.legendMinWidth,
        legendWidth: REPLAY_TIMELINE_UI.legendWidth,
        legendMaxWidth: REPLAY_TIMELINE_UI.legendMaxWidth,
        rangeStartMillis: playbackOnly
            ? playbackSeekStartMillis
            : editorRangeStartMillis,
        rangeEndMillis: playbackOnly
            ? playbackSeekEndMillis
            : editorRangeEndMillis,
        editable: linkedPreparation && !playbackOnly,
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
    }), [editorRangeEndMillis, editorRangeStartMillis, hasEffectiveZoom, horizontalZoomPercent, keyboardZoomActive, linkedPreparation, playbackOnly, playbackSeekEndMillis, playbackSeekStartMillis, projection.signature, projection.fps, projection.source.frameCount, projection.source.frameIntervalMs, timelineDurationMillis])

    useEffect(() => {
        if (typeof onSeekRangeChange !== 'function' || !playbackOnly) {
            return
        }

        if (!includeIntroOutroInSeek && !hasReplayPhaseSeekBounds) {
            onSeekRangeChange(null)
            return
        }

        onSeekRangeChange({
            startMillis: playbackSeekStartMillis,
            endMillis: playbackSeekEndMillis,
            hasIntroOutro: hasIntroOutroPhases,
        })
    }, [hasIntroOutroPhases, hasReplayPhaseSeekBounds, includeIntroOutroInSeek, onSeekRangeChange, playbackOnly, playbackSeekEndMillis, playbackSeekStartMillis])

    const projectedBaseTracks = useMemo(() => toDisplayTracks(projection.tracks), [projection])
    const baseTracks = useMemo(() => restoreReplayTimelineTracks({
        baseTracks: projectedBaseTracks,
        savedTimeline: timelineForTrackRestoration,
        projection,
    }), [projectedBaseTracks, projection, timelineForTrackRestoration])
    const widgetManifest = useMemo(() => resolveReplayTimelineWidgetManifest(
        widgetOrder,
        resolveExpertTimelineWidgetIdsForRehydration(journeyTimeline),
    ), [journeyTimeline, widgetOrder])
    const preparationTracks = effectivePreparationTimeline?.tracks
    const trackSource = Array.isArray(preparationTracks) ? preparationTracks : baseTracks
    // Detach nested Valtio read proxies before the component snapshots edits for undo/redo.
    const tracks = useMemo(() => cloneReplayTimelineTracks(trackSource), [trackSource])
    // Keep the full track set for persistence while reducing only the displayed rows.
    const displayTracks = useMemo(() => {
        const otherTracks = tracks.filter(track => !isCreditsOrLogoTimelineTrack(track))
        return otherTracks.length > CREDITS_LOGO_TRACKS_VISIBILITY_THRESHOLD ? otherTracks : tracks
    }, [tracks])
    const backgroundZones = useMemo(() => buildReplayClipBackgroundZones({
        tracks: displayTracks,
    }), [displayTracks])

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
            widgetManifest: resolveReplayTimelineWidgetManifest(widgetOrder, [
                ...widgetManifest,
                ...(timelineState.widgetManifest ?? []),
                ...resolveReplayTimelineWidgetIds(rebased.timeline.tracks),
                ...Object.values(timelineState.widgetClipBindings ?? {}),
            ]),
        }
        lgs.stores.replay.clips = rebased.clips
        lgs.stores.replay.clipsJourneySlug = projectionJourney.slug ?? null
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
        if (!linkedPreparation
            || video.replayExpertEditorActive !== true
            || replay.basicPreparationActive === true) {
            return undefined
        }

        return () => {
            const currentVideo = lgs.stores.ui.video
            const currentReplay = lgs.stores.replay
            const recordingStarted = currentVideo.preRecording === true
                || currentVideo.exporting === true
                || currentVideo.snapshot === true
                || currentVideo.finalizing === true
            const expertPreparationExited = currentVideo.editing !== true
                || currentVideo.timelinePreviewActive !== true
                || currentReplay.recordingSync !== true
                || currentVideo.replayExpertEditorActive !== true
                || currentReplay.basicPreparationActive === true
            if (!recordingStarted && !expertPreparationExited) {
                return
            }

            const preparationTimeline = currentReplay.preparationTimeline
            const preparationBelongsToJourney = projectionJourney.slug
                ? preparationTimeline?.journeySlug === projectionJourney.slug
                : preparationTimeline?.journeySlug == null
            const timelineToFinalize = preparationBelongsToJourney
                ? preparationTimeline
                : journey?.replay?.videoTimeline
            const finalizedTimeline = finalizeReplayTimelineWidgetHistory(timelineToFinalize)
            if (!finalizedTimeline) {
                return
            }

            if (preparationBelongsToJourney) {
                currentReplay.preparationTimeline = finalizedTimeline
            }
            persistJourneyReplayVideoTimeline(journey, finalizedTimeline)
        }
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
            currentWidgetIds.add(widgetId)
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
    const activeSliderMinMillis = sliderMinMillis
    const activeSliderMaxMillis = sliderMaxMillis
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
        ? Math.max(activeSliderMinMillis, Math.min(activeSliderMaxMillis, preferredInitialTimelineTimeMillis))
        : activeSliderMinMillis
    const _pendingPlayhead = useRef(null)
    const _preservedPlayheadTimeMillis = useRef(null)
    const _lastControlledTimeline = useRef(null)
    const normalizeTimelineTime = useCallback(value => {
        const requestedTime = Number(value)
        const safeTime = Number.isFinite(requestedTime) ? requestedTime : activeSliderMinMillis
        return Math.max(activeSliderMinMillis, Math.min(activeSliderMaxMillis, safeTime))
    }, [activeSliderMaxMillis, activeSliderMinMillis])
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

    /**
     * Select a widget clip and bring its timeline row into the visible viewport.
     *
     * @param {string} trackId - Timeline row identifier.
     * @param {string} widgetId - Widget instance to select within the row.
     * @returns {void} Nothing.
     */
    const focusTimelineWidgetTrack = useCallback((trackId, widgetId) => {
        const element = _timeline.current
        const track = element?.tracks?.find(row => String(row.id) === String(trackId))
        if (!element || !track) return

        const widgetClipBindings = lgs.stores.replay.preparationTimeline?.widgetClipBindings ?? {}
        const clip = (track.clips ?? []).find(item => (
            item.widgetId === widgetId
            || item.metadata?.widgetId === widgetId
            || widgetClipBindings[String(item.id)] === widgetId
        ))
            ?? track.clips?.[0]
        if (clip?.selectable !== false && clip?.id != null) {
            element.selectedClipId = clip.id
        }

        /**
         * Bring the selected row into the visible viewport after its layout settles.
         *
         * @returns {void} Nothing.
         */
        const focus = () => {
            const currentElement = _timeline.current
            if (!currentElement) return

            const root = currentElement.shadowRoot
            const viewport = root?.querySelector('[data-tracks-viewport]')
            const row = [...(root?.querySelectorAll('[part="track"][data-row-id]') ?? [])]
                .find(item => item.getAttribute('data-row-id') === String(trackId))
            if (!viewport || !row) return

            const viewportBounds = viewport.getBoundingClientRect()
            const rowBounds = row.getBoundingClientRect()
            const scrollDelta = rowBounds.top < viewportBounds.top
                ? rowBounds.top - viewportBounds.top
                : rowBounds.bottom > viewportBounds.bottom
                    ? rowBounds.bottom - viewportBounds.bottom
                    : 0
            if (scrollDelta === 0) return

            const nextScrollTop = Math.max(0, Number(currentElement.verticalScrollTop) + scrollDelta)
            currentElement.verticalScrollTop = nextScrollTop
            persistVerticalScrollTop(nextScrollTop)
        }

        if (typeof globalThis.requestAnimationFrame === 'function') {
            globalThis.requestAnimationFrame(focus)
        }
        else {
            globalThis.setTimeout(focus, 0)
        }
    }, [persistVerticalScrollTop])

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

    /**
     * Seek to a Replay time through the canonical scrub scheduler.
     *
     * @param {number} value - Requested timeline time in milliseconds.
     * @param {boolean} [settled=false] - Whether the user finished the seek gesture.
     * @returns {boolean} Whether the linked Replay accepted the request.
     */
    const seekToTime = useCallback((value, settled = false) => {
        if (!linkedPreparation || !Number.isFinite(Number(value))) {
            return false
        }

        updateTimelineTime(Number(value), settled)
        return true
    }, [linkedPreparation, updateTimelineTime])

    /**
     * Restore or focus a widget row and seek to its nearest renderable clip time.
     *
     * @param {string} widgetId - Widget instance to activate.
     * @returns {boolean} Whether the widget is visible at the resulting playhead.
     */
    const activateTimelineWidgetTrack = useCallback(widgetId => {
        if (!linkedPreparation
            || video.replayExpertEditorActive !== true
            || replay.basicPreparationActive === true
            || typeof widgetId !== 'string') {
            return false
        }

        const projectedTrackIndex = projectedBaseTracks.findIndex(track => (
            resolveReplayTimelineWidgetIds([track]).includes(widgetId)
        ))
        if (projectedTrackIndex < 0) return false

        const currentState = lgs.stores.replay.preparationTimeline
        const currentStateMatchesProjection = currentState?.journeySlug === (projectionJourney.slug ?? null)
            && currentState?.sourceSignature === projection.signature
            && !hasExpertReplayWidgetLeak(currentState)
        const baseState = currentStateMatchesProjection
            ? currentState
            : effectivePreparationTimeline
        const nextTracks = cloneReplayTimelineTracks(baseState?.tracks ?? baseTracks)
        let targetTrack = nextTracks.find(track => resolveReplayTimelineWidgetIds([track]).includes(widgetId))

        if (!targetTrack) {
            const sourceTrack = projectedBaseTracks[projectedTrackIndex]
            /**
             * Match an edited row to its original position in the projected stack.
             *
             * @param {Object} track - Current timeline row.
             * @returns {number} Matching base row index, or -1.
             */
            const findProjectedTrackIndex = track => {
                const trackIds = new Set(resolveReplayTimelineWidgetIds([track]))
                return projectedBaseTracks.findIndex(candidate => candidate.id === track.id
                    || resolveReplayTimelineWidgetIds([candidate]).some(id => trackIds.has(id)))
            }
            const nextTrackIndex = nextTracks.findIndex(track => (
                findProjectedTrackIndex(track) > projectedTrackIndex
            ))
            const replayTrackIndex = nextTracks.findIndex(track => track.id === 'replay' || track.kind === 'replay')
            const insertionIndex = nextTrackIndex >= 0
                ? nextTrackIndex
                : replayTrackIndex >= 0 ? replayTrackIndex : nextTracks.length
            nextTracks.splice(insertionIndex, 0, JSON.parse(JSON.stringify(sourceTrack)))
            targetTrack = nextTracks[insertionIndex]

            const nextWidgetManifest = resolveReplayTimelineWidgetManifest(widgetOrder, [
                ...(baseState?.widgetManifest ?? []),
                ...resolveReplayTimelineWidgetIds(nextTracks),
                widgetId,
            ])
            const nextTimelineState = {
                ...(baseState ?? {
                    version: 1,
                    timeline: {
                        durationMillis: Number(timeline.durationMillis),
                        rangeStartMillis: Number(timeline.rangeStartMillis),
                        rangeEndMillis: Number(timeline.rangeEndMillis),
                        currentTimeMillis: Number(_timeline.current?.currentTimeMillis) || 0,
                    },
                }),
                journeySlug: projectionJourney.slug ?? null,
                sourceSignature: projection.signature,
                source: {...projection.source},
                direction: projection.direction,
                fps: projection.fps,
                widgetManifest: nextWidgetManifest,
                tracks: nextTracks,
            }
            lgs.stores.replay.preparationTimeline = nextTimelineState
            persistJourneyReplayVideoTimeline(journey, nextTimelineState)
            if (_timeline.current) {
                _timeline.current.tracks = nextTracks
            }
        }

        focusTimelineWidgetTrack(targetTrack.id, widgetId)
        const currentTimeMillis = Number(
            lgs.stores.replay.timeline?.currentTimeMillis
            ?? _timeline.current?.currentTimeMillis
            ?? lgs.stores.replay.preparationTimeline?.timeline?.currentTimeMillis
            ?? 0,
        )
        const activationTimeMillis = resolveTimelineWidgetActivationTime(targetTrack, widgetId, currentTimeMillis)
        if (activationTimeMillis !== null && activationTimeMillis !== currentTimeMillis) {
            updateTimelineTime(activationTimeMillis, true)
        }

        return resolveReplayTimelineWidgetVisibility({widgetId, replay: lgs.stores.replay}) === true
    }, [baseTracks, effectivePreparationTimeline, focusTimelineWidgetTrack, journey, linkedPreparation, projection, projectionJourney.slug, projectedBaseTracks, replay.basicPreparationActive, timeline.durationMillis, timeline.rangeEndMillis, timeline.rangeStartMillis, updateTimelineTime, video.replayExpertEditorActive, widgetOrder])

    const handleTimelineSeek = useCallback(event => {
        const detail = event?.detail ?? {}
        updateTimelineTime(detail.timeMillis, detail.settled === true)
    }, [updateTimelineTime])

    /**
     * Select a clicked clip and its widget, seek to its start, and open intro or outro details.
     *
     * @param {CustomEvent} event - Timeline clip click event.
     * @returns {void}
     */
    const handleTimelineClipClick = useCallback(event => {
        const detail = event?.detail ?? {}
        const clip = detail.clip ?? {}
        const clipId = detail.clipId ?? clip.id
        if (_timeline.current && clipId !== null && clipId !== undefined && clip.selectable !== false) {
            _timeline.current.selectedClipId = clipId
        }

        const isResizeReleaseClick = clipId !== null
            && clipId !== undefined
            && _pendingResizeClick.current === String(clipId)
        if (isResizeReleaseClick) {
            _pendingResizeClick.current = null
        }

        const startSeconds = Number(clip.start)
        if (!isResizeReleaseClick
            && clip.start !== null
            && clip.start !== undefined
            && Number.isFinite(startSeconds)) {
            updateTimelineTime(startSeconds * 1000, true)
        }

        if (String(detail.trackId) !== 'replay') {
            const track = _timeline.current?.tracks?.find(row => String(row.id) === String(detail.trackId))
            const clipWidgetId = clip.metadata?.widgetId ?? clip.widgetId
            const trackWidgetIds = resolveReplayTimelineWidgetIds(track ? [track] : [])
            const widgetId = typeof clipWidgetId === 'string'
                ? clipWidgetId
                : trackWidgetIds.length === 1 ? trackWidgetIds[0] : null
            const widgetEntry = widgetId ? lgs.stores.ui.widget.list.get(widgetId) : null

            if (widgetEntry?.widgetsBoard === VIDEO_WIDGETS_BOARD) {
                const widgetStore = lgs.stores.ui.widget
                const currentWidget = widgetStore.current ?? {}
                const currentRotation = currentWidget.id === widgetId
                    ? Number(currentWidget.rotate)
                    : Number.NaN
                const widgetConfig = globalThis.__?.ui?.widgetManager?.getWidgetConfig?.(widgetId)
                const configRotation = Number(widgetConfig?.rotate)
                widgetStore.current = {
                    ...currentWidget,
                    id: widgetId,
                    rotate: Number.isFinite(currentRotation)
                        ? currentRotation
                        : Number.isFinite(configRotation) ? configRotation : 0,
                }
            }
        }

        const sourceClip = clip.metadata?.clip ?? clip.clip ?? null
        const sourceClipId = sourceClip?.id

        if (detail.trackId !== 'replay'
            || ![REPLAY_CLIP_SLOT_PRE_REPLAY, REPLAY_CLIP_SLOT_POST_REPLAY].includes(clip.kind)
            || sourceClipId === null
            || sourceClipId === undefined
            || String(sourceClipId).trim() === '') {
            return
        }

        openReplayDrawerTarget(
            REPLAY_DRAWER_TAB_CLIPS,
            `${REPLAY_DRAWER_CLIP_DETAILS_ID_PREFIX}${sourceClipId}`,
        )
    }, [updateTimelineTime])

    /**
     * Open a clicked POI marker in the Replay POI list.
     *
     * @param {CustomEvent} event - Timeline marker click event.
     * @returns {void}
     */
    const handleTimelineMarkerClick = useCallback(event => {
        const detail = event?.detail ?? {}
        const marker = detail.marker ?? {}
        const poiId = marker.metadata?.poiId ?? marker.poiId
        if (poiId === null || poiId === undefined || String(poiId).trim() === '') {
            return
        }

        const timeMillis = Number(detail.timeMillis)
        if (detail.timeMillis !== null && detail.timeMillis !== undefined && Number.isFinite(timeMillis)) {
            updateTimelineTime(timeMillis, true)
        }

        openReplayDrawerTarget(
            REPLAY_DRAWER_TAB_POIS,
            `${REPLAY_DRAWER_POI_DETAILS_ID_PREFIX}${encodeURIComponent(String(poiId))}`,
        )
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
        activateWidgetTrack: activateTimelineWidgetTrack,
        seekToTime,
    }), [activateTimelineWidgetTrack, seekToTime])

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
                    ? displayTracks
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
                element.markers = []
                element.backgroundZones = []
                element.currentTimeMillis = 0
                return
            }

            const replayStore = lgs.stores.replay
            const localTimeMillis = element.currentTimeMillis
            const pendingPlayhead = _pendingPlayhead.current
            const preservedPlayheadTimeMillis = _preservedPlayheadTimeMillis.current
            const currentJourneySlug = projectionJourney.slug ?? null
            const currentTimelineDurationMillis = Number(timeline.durationMillis)
            const previousControlledTimeline = _lastControlledTimeline.current
            const hasSameTimelineOwner = previousControlledTimeline?.journeySlug === currentJourneySlug
                && previousControlledTimeline.linkedPreparation === linkedPreparation
                && previousControlledTimeline.previewOnly === previewOnly
            const controlledTracksChanged = previousControlledTimeline?.displayTracks !== displayTracks
            // Keep the absolute seek time when a clip edit changes the controlled timeline.
            const timelineProjectionChanged = hasSameTimelineOwner && (
                previousControlledTimeline.signature !== projection.signature
                || previousControlledTimeline.durationMillis !== currentTimelineDurationMillis
                || controlledTracksChanged
            )
            const hasLocalPlayheadTime = localTimeMillis !== null
                && localTimeMillis !== undefined
                && Number.isFinite(Number(localTimeMillis))
            let currentTimeMillis
            if (timelineProjectionChanged && hasLocalPlayheadTime) {
                currentTimeMillis = normalizeTimelineTime(Number(localTimeMillis))
            } else if (pendingPlayhead !== null) {
                currentTimeMillis = pendingPlayhead.timeMillis
            } else if (Number.isFinite(preservedPlayheadTimeMillis)) {
                currentTimeMillis = normalizeTimelineTime(preservedPlayheadTimeMillis)
            } else if (hasPublishedReplayFrame(replayStore)) {
                currentTimeMillis = resolveCurrentTimeMillis(replayStore, {
                    durationMillis: timeline.durationMillis,
                })
            } else if (Number.isFinite(journeyTimelineTimeMillis) || Number.isFinite(persistedTimelineTimeMillis)) {
                currentTimeMillis = initialTimelineTimeMillis
            } else {
                currentTimeMillis = localTimeMillis
            }
            const controlledState = {
                currentTimeMillis,
                playing: linkedPreparation && replayStore.playing === true,
                timeline,
                tracks: displayTracks,
                markers: timelineMarkers,
                backgroundZones,
            }
            if (linkedPreparation) {
                publishReplayTimelineTime({replay: replayStore, timeMillis: currentTimeMillis})
            }
            if (typeof element.applyControlledState === 'function') {
                element.applyControlledState(controlledState)
            }
            else {
                element.timeline = timeline
                element.tracks = displayTracks
                element.markers = timelineMarkers
                element.backgroundZones = backgroundZones
                element.playing = controlledState.playing
                element.currentTimeMillis = currentTimeMillis
            }
            element.ensureCurrentTimeVisible?.()
            element.verticalScrollTop = _verticalScrollTop.current
            _lastControlledTimeline.current = {
                journeySlug: currentJourneySlug,
                linkedPreparation,
                previewOnly,
                signature: projection.signature,
                durationMillis: currentTimelineDurationMillis,
                displayTracks,
            }
            _preservedPlayheadTimeMillis.current = null
        }

        void applyControlledState()
        return () => {
            cancelled = true
        }
    }, [backgroundZones, detached, displayTracks, initialTimelineTimeMillis, linkedPreparation, persistedTimelineTimeMillis, previewOnly, projection, timeline])

    useEffect(() => {
        const element = _timeline.current
        if (!linkedPreparation || !element || getReplayTimelineDebugStage() !== 'full') return undefined

        /**
         * Prepare a clone for an editable widget clip before the cut commits.
         *
         * @param {Object} detail - Timeline cut event details.
         * @returns {Object|null} Widget clone request, or null for non-widget clips.
         */
        const prepareWidgetCutClone = detail => {
            if (detail?.type !== 'cut' || String(detail.trackId) === 'replay') {
                return null
            }

            const rightClip = detail.newClip ?? detail.rightClip
            const sourceWidgetId = rightClip?.metadata?.widgetId ?? rightClip?.widgetId
            if (typeof sourceWidgetId !== 'string' || sourceWidgetId.trim() === '') {
                return null
            }

            const sourceEntry = resolveReplayWidgetEntry(sourceWidgetId)
            const group = sourceEntry?.group
                ?? resolveWidgetCatalogGroup(sourceWidgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD})
            return prepareReplayTimelineWidgetClone({
                sourceWidgetId,
                sourceEntry,
                group,
                renderer: WidgetDynamicRenderer.instance,
            })
        }

        /** Cancel widget cuts that cannot allocate an independent instance. */
        const guardWidgetCut = event => {
            const detail = event?.detail ?? {}
            if (detail.type !== 'cut' || String(detail.trackId) === 'replay') {
                return
            }

            const rightClip = detail.newClip ?? detail.rightClip
            const sourceWidgetId = rightClip?.metadata?.widgetId ?? rightClip?.widgetId
            if (typeof sourceWidgetId !== 'string' || sourceWidgetId.trim() === '') {
                return
            }

            const cloneRequest = prepareWidgetCutClone(detail)
            if (!cloneRequest) {
                event.preventDefault()
                return
            }

            const rightClipId = String(detail.rightClipId ?? rightClip?.id ?? '')
            if (!rightClipId) {
                event.preventDefault()
                return
            }

            const pendingClone = {request: cloneRequest}
            _pendingWidgetCutClones.current.set(rightClipId, pendingClone)
            Promise.resolve().then(() => {
                if (_pendingWidgetCutClones.current.get(rightClipId) === pendingClone) {
                    _pendingWidgetCutClones.current.delete(rightClipId)
                }
            })
        }

        /**
         * Prevent a track rename from duplicating another visible track title.
         *
         * @param {CustomEvent} event - Before-change event from the Timeline component.
         * @returns {void}
         */
        const guardDuplicateTrackLabel = event => {
            const detail = event?.detail ?? {}
            const requestedLabel = normalizeReplayTrackTitle(detail.label)
            if (!requestedLabel) {
                return
            }

            const duplicate = (detail.previousTracks ?? element.tracks ?? []).some(track => (
                String(track?.id) !== String(detail.trackId)
                && normalizeReplayTrackTitle(track?.label) === requestedLabel
            ))
            if (duplicate) {
                event.preventDefault()
            }
        }

        const persistTimelineEdit = event => {
            const localTimeMillis = Number(element.currentTimeMillis)
            if (Number.isFinite(localTimeMillis)) {
                _preservedPlayheadTimeMillis.current = localTimeMillis
            }
            const detail = event?.detail ?? {}
            if (detail.type === 'resize'
                && detail.event?.type === 'pointerup'
                && detail.clipId !== null
                && detail.clipId !== undefined) {
                _pendingResizeClick.current = String(detail.clipId)
            }

            const currentTimelineState = lgs.stores.replay.preparationTimeline
            const currentStateBelongsToJourney = projectionJourney.slug
                ? currentTimelineState?.journeySlug === projectionJourney.slug
                : currentTimelineState?.journeySlug == null
            const savedTimelineState = journey?.replay?.videoTimeline
            const savedStateBelongsToJourney = savedTimelineState
                && (!projectionJourney.slug || savedTimelineState.journeySlug === projectionJourney.slug)
            const previousTimelineState = currentStateBelongsToJourney
                ? currentTimelineState
                : savedStateBelongsToJourney ? savedTimelineState : null
            const widgetClipBindings = {...(previousTimelineState?.widgetClipBindings ?? {})}
            const removedWidgetIds = video.replayExpertEditorActive === true
                && replay.basicPreparationActive !== true
                ? resolveRemovedExpertWidgetIds(event, previousTimelineState)
                : []
            const editState = buildReplayTimelineEditState(event, element, projection, {
                journeySlug: projectionJourney.slug,
                widgetManifest: resolveReplayTimelineWidgetManifest(widgetOrder, [
                    ...widgetManifest,
                    ...(previousTimelineState?.widgetManifest ?? []),
                ]),
                widgetClipBindings,
            })
            if (!editState) {
                return
            }

            const rightClipId = String(detail.rightClipId ?? detail.newClip?.id ?? detail.rightClip?.id ?? '')
            let cloneRequest = null
            if (detail.type === 'cut' && rightClipId) {
                const pendingClone = _pendingWidgetCutClones.current.get(rightClipId)
                cloneRequest = pendingClone?.request ?? prepareWidgetCutClone(detail)
                _pendingWidgetCutClones.current.delete(rightClipId)
                if (cloneRequest) {
                    widgetClipBindings[rightClipId] = cloneRequest.widgetId
                }
            }

            const editedTracks = applyReplayTimelineWidgetClipBindings(editState.tracks, widgetClipBindings)
            const alignedEditState = alignReplayTimelineEditDuration({
                ...editState,
                tracks: editedTracks,
            }, projection.durationMillis)
            const projectedTracks = toDisplayTracks(projection.tracks)
            const editedTrackIds = new Set(editedTracks.map(track => String(track.id)))
            // Reattach fixed rows omitted from the visible list before saving the edit.
            const missingFixedTracks = projectedTracks.filter(track => (
                isCreditsOrLogoTimelineTrack(track)
                && !editedTrackIds.has(String(track.id))
            ))
            const nextTracks = synchronizeReplayFixedWidgetTracks({
                tracks: [...missingFixedTracks, ...editedTracks],
                baseTracks: projectedTracks,
                durationMillis: alignedEditState.timeline.durationMillis,
            })
            const uniquelyNamedTracks = ensureUniqueReplayTimelineTrackLabels(nextTracks)
            const cloneWidgetOrder = cloneRequest
                ? [...widgetOrder, {id: cloneRequest.widgetId, widgetId: cloneRequest.widgetId}]
                : widgetOrder
            const nextTimelineState = {
                ...alignedEditState,
                tracks: uniquelyNamedTracks,
                widgetClipBindings,
                widgetManifest: resolveReplayTimelineWidgetManifest(cloneWidgetOrder, [
                    ...editState.widgetManifest,
                    ...resolveReplayTimelineWidgetIds(uniquelyNamedTracks),
                    ...Object.values(widgetClipBindings),
                ]),
            }
            const appliedEditState = applyReplayTimelineClipEdits(nextTimelineState) ?? nextTimelineState
            const rebasedEditState = removedWidgetIds
                .filter(widgetId => ![CREDITS_WIDGET, LOGO_WIDGET].includes(widgetId.split('#')[0]))
                .reduce((currentTimeline, widgetId) => (
                    removeReplayTimelineWidget(currentTimeline, widgetId) ?? currentTimeline
                ), appliedEditState)
            lgs.stores.replay.preparationTimeline = rebasedEditState
            persistJourneyReplayVideoTimeline(journey, rebasedEditState)

            // Commit the timeline edit before the canonical widget removal event updates saved references.
            const widgetManager = globalThis.__?.ui?.widgetManager
            if (typeof widgetManager?.removeWidget === 'function') {
                for (const widgetId of removedWidgetIds) {
                    const entry = resolveReplayWidgetEntry(widgetId)
                    if (entry?.widgetsBoard !== VIDEO_WIDGETS_BOARD
                        || !isReplayVideoWidgetAllowed(widgetId, {basicReplay: false, entry})) {
                        continue
                    }

                    Promise.resolve(widgetManager.removeWidget(widgetId)).catch(error => {
                        console.error(`[LGS1920][ReplayTimeline] Failed to remove ${widgetId}.`, error)
                    })
                }
            }

            if (cloneRequest) {
                void cloneReplayTimelineWidgetInstance({
                    request: cloneRequest,
                    widgetSettings: lgs.settings?.widgets,
                    widgetManager: globalThis.__?.ui?.widgetManager,
                    renderer: WidgetDynamicRenderer.instance,
                }).catch(error => {
                    console.error(`[LGS1920][ReplayTimeline] Failed to duplicate ${cloneRequest.sourceWidgetId}.`, error)
                })
            }
        }

        const eventNames = REPLAY_TIMELINE_EDIT_EVENTS.map(name => `lgs1920-timeline-${name}`)
        eventNames.forEach(name => element.addEventListener(name, persistTimelineEdit))
        const removeWidgetCutGuard = element.on('clip-change', {before: guardWidgetCut})
        const removeDuplicateTrackLabelGuard = element.on('track-label-change', {
            before: guardDuplicateTrackLabel,
        })
        // POI markers are derived from Replay data and cannot become local Timeline edits.
        const removeMarkerAdditionGuard = element.on('add-marker', {
            before: event => event.preventDefault(),
        })

        return () => {
            eventNames.forEach(name => element.removeEventListener(name, persistTimelineEdit))
            removeWidgetCutGuard()
            removeDuplicateTrackLabelGuard()
            removeMarkerAdditionGuard()
            _pendingWidgetCutClones.current.clear()
        }
    }, [applyReplayTimelineClipEdits, journey, linkedPreparation, projection, projectionJourney.slug, replay.basicPreparationActive, video.replayExpertEditorActive, widgetManifest, widgetOrder])

    useEffect(() => {
        if (!linkedPreparation) {
            _pendingResizeClick.current = null
            return undefined
        }

        const element = _timeline.current
        if (!element || getReplayTimelineDebugStage() !== 'full') {
            _pendingResizeClick.current = null
            return undefined
        }

        /** Clear a pending resize click guard when a new pointer interaction begins. */
        const clearPendingResizeClick = () => {
            _pendingResizeClick.current = null
        }

        element.addEventListener('pointerdown', clearPendingResizeClick, true)
        return () => element.removeEventListener('pointerdown', clearPendingResizeClick, true)
    }, [linkedPreparation])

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

        element.addEventListener('lgs1920-timeline-clip-click', handleTimelineClipClick)
        element.addEventListener('lgs1920-timeline-marker-click', handleTimelineMarkerClick)
        return () => {
            element.removeEventListener('lgs1920-timeline-clip-click', handleTimelineClipClick)
            element.removeEventListener('lgs1920-timeline-marker-click', handleTimelineMarkerClick)
        }
    }, [handleTimelineClipClick, handleTimelineMarkerClick, linkedPreparation])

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
            }
            const shouldPlay = replayStore.playing === true
            if (element.playing !== shouldPlay) {
                element.playing = shouldPlay
            }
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
            source: 'timeline-projection',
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
                 aria-label={playbackOnly ? 'Replay playback controls' : 'Replay tracks'}
                 data-playback-only={playbackOnly ? '' : undefined}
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
                                  aria-label={playbackOnly ? 'Replay playback controls' : 'Replay tracks'}>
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
                    {playbackOnly && playbackControls}
                </lgs1920-timeline>
            )}
        </section>
    )
})

ReplayTimelinePreview.displayName = 'ReplayTimelinePreview'
