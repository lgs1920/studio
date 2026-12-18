/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayPreparationTimeline.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-29
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Read-only normalized timeline projection for linked video preparation.
 */

import {ReplayFrameTimeline} from './ReplayFrameTimeline'
import {
    CREDITS_WIDGET,
    DYNAMIC_TIME_WIDGET,
    LOGO_WIDGET,
    POI_CATEGORY_ICONS,
    POI_STANDARD_TYPE,
    PROFILE_WIDGET,
} from '@Core/constants'
import {
    buildReplayVideoTimeline,
    resolveReplayVideoFramePhase,
} from './ReplayVideoTimeline'
import {
    resolveReplayVideoProfileWidgetVisibility,
    resolveReplayVideoStatsWidgetVisibility,
} from './ReplayOverlayResolver'
import {REPLAY_CLIP_SLOT_POST_REPLAY, REPLAY_CLIP_SLOT_PRE_REPLAY} from './JourneyReplayClips'
import {
    normalizeJourneyReplayPOISettings,
    normalizeReplayPOIBehavior,
    shouldAnimateReplayPOI,
} from './JourneyReplayPOISettings'
import {isJourneyReplayBasicMode} from './ReplayUserModeConstants'
import {replayPlaybackTimeAtRouteTime} from './ReplayPOISpeedProfile'
import {groupWidgetEntries} from '../widget-manager/WidgetGroupUtils'

export const REPLAY_PREPARATION_TIMELINE_VERSION = 7
export const REPLAY_PREPARATION_TRACK_REPLAY = 'replay'
export const REPLAY_PREPARATION_ACTION_DYNAMIC_STATS = 'dynamic-stats-widget'
export const REPLAY_PREPARATION_ACTION_JOURNEY_STATS = 'journey-stats-widget'

const WEB_AWESOME_PALETTE_COLORS = new Set([
    'red',
    'orange',
    'yellow',
    'green',
    'cyan',
    'blue',
    'indigo',
    'purple',
    'pink',
    'gray',
])
const DEFAULT_TIMELINE_COLOR = 'blue'
const REPLAY_COLOR_CLASSES = Object.freeze(['wa-neutral', 'wa-neutral-blue'])

/** Build the identifier shared by the Replay phase and its linked widget clips. */
const replayPhaseActionId = actionIndex => `${REPLAY_PREPARATION_TRACK_REPLAY}-${actionIndex}`

/** Resolve the generated clip identifier for the main Replay phase. */
const resolveReplayPhaseActionId = timeline => {
    const visiblePhases = timeline?.phases?.filter(phase => (
        phase.endMillis > phase.startMillis || phase.kind === REPLAY_PREPARATION_TRACK_REPLAY
    )) ?? []
    const actionIndex = visiblePhases.findIndex(phase => phase.kind === REPLAY_PREPARATION_TRACK_REPLAY)
    return actionIndex < 0 ? null : replayPhaseActionId(actionIndex)
}

/** Convert a finite numeric value or return null for invalid input. */
const finiteNumber = value => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/** Clamp a numeric value to the normalized Replay progress range. */
const clampProgress = value => Math.max(0, Math.min(1, value))

/** Resolve whether the configured Replay POI policy can display a POI. */
const isReplayPreparationPOIVisible = (poi, {replaySettings = {}, replay = {}} = {}) => {
    if (!poi?.id || (poi.tooClose === true && poi.type !== 'start')) {
        return false
    }

    const basicMode = isJourneyReplayBasicMode({settings: replaySettings, replay})
    const basicBehavior = normalizeReplayPOIBehavior(replaySettings.basic)
    const poiSettings = normalizeJourneyReplayPOISettings(poi.replay)
    const visibilityMode = basicMode
        ? basicBehavior.poiVisibilityMode
        : replaySettings.hideAllPoisDuringJourneyReplay === true
            || replay.hideAllPoisDuringJourneyReplay === true
            ? 'no'
            : 'user'
    const animationEnabled = shouldAnimateReplayPOI({
        basicMode,
        animatePoisDuringJourneyReplay: basicBehavior.animatePoisDuringJourneyReplay,
        animateAllPoisDuringJourneyReplay: replaySettings.animateAllPoisDuringJourneyReplay === true
            || replay.animateAllPoisDuringJourneyReplay === true,
    }, poiSettings)
    const isEndpoint = ['start', 'stop', 'starter'].includes(poi.type)

    if (isEndpoint) {
        return poiSettings.visible && (poi.visible !== false || animationEnabled)
    }
    if (basicMode && visibilityMode === 'yes') {
        return true
    }
    if (visibilityMode === 'no') {
        return animationEnabled
    }

    return poiSettings.visible && (poi.visible !== false || animationEnabled)
}

/**
 * Project visible Replay POI passages onto the canonical preparation clock.
 *
 * @param {Object} options - Marker projection inputs.
 * @param {Array} options.entries - Selected POIs and their route projections.
 * @param {number} options.routeDistanceMeters - Total logical Replay route distance.
 * @param {string} options.defaultPOIBackgroundColor - Shared map POI background fallback.
 * @param {string} options.defaultPOITextColor - Shared map POI text color fallback.
 * @param {Object} options.timeline - Canonical start, Replay, and stop timeline.
 * @param {Object} options.replaySettings - Replay POI settings.
 * @param {Object} options.replay - Replay runtime state.
 * @returns {Array} Read-only timeline marker definitions.
 */
const buildReplayPOIMarkers = ({
    entries = [],
    routeDistanceMeters = 0,
    defaultPOIBackgroundColor,
    defaultPOITextColor,
    timeline,
    replaySettings = {},
    replay = {},
} = {}) => {
    const replayPhase = timeline?.replayPhase
    const routeDistance = finiteNumber(routeDistanceMeters)
        ?? finiteNumber(timeline?.replayProgressProfile?.routeDistanceMeters)
        ?? 0
    const routeDurationMillis = finiteNumber(replayPhase?.routeDurationMillis)
        ?? finiteNumber(timeline?.replayDurationMillis)
        ?? 0
    if (!Array.isArray(entries) || !replayPhase || routeDistance <= 0 || routeDurationMillis <= 0) {
        return []
    }

    const speedProfile = timeline.replayProgressProfile
    const profileMatchesTimeline = speedProfile
        && Math.abs((finiteNumber(speedProfile.playbackDurationMillis) ?? -1) - routeDurationMillis) <= 0.5
    const profileRouteDurationMillis = profileMatchesTimeline
        ? finiteNumber(speedProfile.routeDurationMillis) ?? routeDurationMillis
        : routeDurationMillis
    const uniqueEntries = new Map()
    entries.forEach(entry => {
        const poi = entry?.poi ?? entry
        if (isReplayPreparationPOIVisible(poi, {replaySettings, replay}) && !uniqueEntries.has(poi.id)) {
            uniqueEntries.set(poi.id, entry)
        }
    })

    const markers = []
    uniqueEntries.forEach((entry, poiId) => {
        const poi = entry?.poi ?? entry
        const passageDistances = Array.isArray(entry?.projectedPassages) && entry.projectedPassages.length > 0
            ? entry.projectedPassages.map(passage => finiteNumber(passage?.projectedAbscissa))
            : [finiteNumber(entry?.projectedAbscissa)]
        const seenDistances = new Set()
        passageDistances.forEach((distance, passageIndex) => {
            if (distance === null || distance < -0.5 || distance > routeDistance + 0.5) {
                return
            }

            const routeProgress = clampProgress(distance / routeDistance)
            const traversalProgress = timeline.direction < 0 ? 1 - routeProgress : routeProgress
            const routeMillis = traversalProgress * profileRouteDurationMillis
            const playbackMillis = profileMatchesTimeline
                ? replayPlaybackTimeAtRouteTime(speedProfile, routeMillis)
                : routeMillis
            const departurePauseMillis = finiteNumber(replayPhase.startPOIPauseMillis) ?? 0
            const relativeMillis = routeMillis <= 0.5 ? 0 : departurePauseMillis + playbackMillis
            const timeMillis = Math.round(Math.max(
                replayPhase.startMillis,
                Math.min(replayPhase.endMillis, replayPhase.startMillis + relativeMillis),
            ))
            const normalizedDistance = Math.round(distance * 100) / 100
            if (seenDistances.has(normalizedDistance)) {
                return
            }
            seenDistances.add(normalizedDistance)

            const label = String(poi.title ?? poi.name ?? poi.id)
            markers.push({
                id: `replay-poi-${encodeURIComponent(String(poiId))}-${passageIndex + 1}`,
                poiId: String(poiId),
                timeMillis,
                label,
                title: label,
                icon: POI_CATEGORY_ICONS.get(poi.category ?? POI_STANDARD_TYPE),
                color: poi.background === false ? 'transparent' : poi.bgColor ?? defaultPOIBackgroundColor,
                iconColor: poi.color ?? defaultPOITextColor,
                borderColor: poi.borderColor ?? poi.color ?? defaultPOITextColor,
                editable: false,
                movable: false,
                removable: false,
                expanded: false,
            })
        })
    })

    return markers.sort((left, right) => left.timeMillis - right.timeMillis || left.id.localeCompare(right.id))
}

const DEFAULT_WIDGET_MODES = Object.freeze([
    {
        id: REPLAY_PREPARATION_ACTION_DYNAMIC_STATS,
        mode: 'dynamic',
        label: 'Dynamic Stats',
        icon: 'route',
        timelineColor: 'blue',
    },
    {
        id: REPLAY_PREPARATION_ACTION_JOURNEY_STATS,
        mode: 'journey',
        label: 'Journey Stats',
        icon: 'route',
        timelineColor: 'green',
    },
])

const WIDGET_MODES = Object.freeze([
    ...DEFAULT_WIDGET_MODES,
    {
        id: DYNAMIC_TIME_WIDGET,
        mode: 'replay',
        label: 'Dynamic Time',
        icon: 'clock',
        timelineColor: 'cyan',
    },
    {
        id: PROFILE_WIDGET,
        mode: 'profile',
        label: 'Elevation Profile',
        icon: 'chart-fft',
        timelineColor: 'indigo',
    },
])

const normalizeWidgetType = widgetId => String(widgetId ?? '').split('#')[0]

/**
 * Resolve the fixed video widget type represented by one timeline track.
 *
 * @param {Object} widget - Projected widget track.
 * @returns {string|null} Logo or Credits widget type, or null for editable rows.
 */
const resolveFixedWidgetTrackType = widget => [
    widget?.type,
    ...(widget?.members ?? []).map(member => member?.type),
].find(type => type === LOGO_WIDGET || type === CREDITS_WIDGET) ?? null

/**
 * Normalize a Web Awesome palette color name.
 *
 * @param {string} color - Requested palette color.
 * @returns {string} Supported Web Awesome palette color.
 */
const normalizeTimelineColor = color => {
    const normalized = String(color ?? '').trim().toLowerCase()
    return WEB_AWESOME_PALETTE_COLORS.has(normalized) ? normalized : DEFAULT_TIMELINE_COLOR
}

/**
 * Build Web Awesome neutral palette classes for a timeline element.
 *
 * @param {string} color - Web Awesome palette color name.
 * @returns {Array} CSS classes exposing fill, text, and border tokens.
 */
const timelineColorClasses = color => {
    const normalized = normalizeTimelineColor(color)
    return ['wa-neutral', `wa-neutral-${normalized}`]
}

/**
 * Resolve widget track definitions in stacking order.
 *
 * The widget manager exposes the stack from bottom to top. Keep that order in
 * the canonical projection so the editor adapter can reverse it for the
 * package's top-to-bottom row layout.
 *
 * @param {Array|undefined} widgetOrder - Widget instances ordered bottom to top.
 * @returns {Array} Widget track definitions.
 */
const resolveWidgetTrackDefinitions = widgetOrder => {
    if (!Array.isArray(widgetOrder)) {
        return DEFAULT_WIDGET_MODES.map(mode => ({
            id: mode.id,
            type: mode.id,
            mode: mode.mode,
            label: mode.label,
            icon: mode.icon,
            colorClasses: timelineColorClasses(mode.timelineColor),
            timelineColor: normalizeTimelineColor(mode.timelineColor),
            canHide: true,
            visible: true,
            editable: true,
            resizable: true,
        }))
    }

    const modeByType = new Map(WIDGET_MODES.map(mode => [mode.id, mode]))
    const definitions = widgetOrder.map((widget, index) => {
        const id = typeof widget === 'string' ? widget : widget?.id
        const type = normalizeWidgetType(id)
        const mode = modeByType.get(type)
        const fixedFullDuration = type === CREDITS_WIDGET || type === LOGO_WIDGET
        if (!id || type === REPLAY_PREPARATION_TRACK_REPLAY) {
            return null
        }

        return {
            id,
            type,
            mode: mode?.mode ?? null,
            label: typeof widget === 'object' && widget?.label
                ? widget.label
                : (mode?.label ?? type ?? `Widget ${index + 1}`),
            icon: typeof widget === 'object' && widget?.icon
                ? widget.icon
                : mode?.icon ?? 'puzzle-piece',
            colorClasses: timelineColorClasses(
                typeof widget === 'object' ? widget?.timelineColor : mode?.timelineColor,
            ),
            timelineColor: normalizeTimelineColor(
                typeof widget === 'object' ? widget?.timelineColor : mode?.timelineColor,
            ),
            canHide: typeof widget === 'object' && widget?.canHide === true,
            visible: !(typeof widget === 'object' && widget?.visible === false),
            widgetGroup: fixedFullDuration ? null : typeof widget === 'object' ? widget?.widgetGroup ?? null : null,
            widgetGroupLabel: fixedFullDuration ? null : typeof widget === 'object' ? widget?.widgetGroupLabel ?? null : null,
            editable: fixedFullDuration ? false : typeof widget === 'object' ? widget?.editable !== false : true,
            resizable: fixedFullDuration ? false : typeof widget === 'object' ? widget?.resizable !== false : true,
        }
    }).filter(Boolean)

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
            timelineColor: firstMember?.timelineColor ?? DEFAULT_TIMELINE_COLOR,
            canHide: widget.members.some(member => member.canHide),
            visible: widget.members.every(member => member.visible !== false),
            editable: widget.members.every(member => member.editable !== false),
        }
    })
}

/**
 * Convert canonical milliseconds to timeline-editor seconds.
 *
 * @param {number} millis - Millisecond value.
 * @returns {number} Seconds value.
 */
const toSeconds = millis => millis / 1000

/**
 * Resolve the canonical source timeline from caller inputs.
 *
 * @param {Object} options - Timeline inputs.
 * @returns {Object} Canonical video timeline.
 */
const normalizeTimelineOptions = options => {
    if (options?.videoTimeline?.phases) {
        const hasReplayDurationOverride = options.replayDurationMillis !== undefined
                                          || options.replayDuration !== undefined
        const hasFpsOverride = options.fps !== undefined || options.captureFps !== undefined
        const hasDirectionOverride = options.direction !== undefined
        const hasClipOverride = options.clips !== undefined
        const hasEndpointPauseOverride = options.endpointPOIPauseMillis !== undefined
        if (!hasReplayDurationOverride && !hasFpsOverride && !hasDirectionOverride && !hasClipOverride
            && !hasEndpointPauseOverride) {
            return options.videoTimeline
        }

        const refreshedTimeline = buildReplayVideoTimeline({
            replayDurationMillis: options.replayDurationMillis
                                  ?? options.videoTimeline.replayDurationMillis
                                  ?? options.videoTimeline.durationMillis
                                  ?? 0,
            fps:                options.fps ?? options.videoTimeline.fps ?? 30,
            direction:          options.direction ?? options.videoTimeline.direction ?? 1,
            clips:              options.clips ?? options.videoTimeline.clips,
            endpointPOIPauseMillis: options.endpointPOIPauseMillis
                ?? options.videoTimeline.endpointPOIPauseMillis,
            replayProgressProfile: options.replayProgressProfile
                ?? options.videoTimeline.replayProgressProfile
                ?? null,
        })

        return refreshedTimeline.clipSignature === options.videoTimeline.clipSignature
            && refreshedTimeline.replayDurationMillis === options.videoTimeline.replayDurationMillis
            && refreshedTimeline.fps === options.videoTimeline.fps
            && refreshedTimeline.direction === options.videoTimeline.direction
            && refreshedTimeline.endpointPOIPauseMillis?.start === options.videoTimeline.endpointPOIPauseMillis?.start
            && refreshedTimeline.endpointPOIPauseMillis?.end === options.videoTimeline.endpointPOIPauseMillis?.end
            ? options.videoTimeline
            : refreshedTimeline
    }

    return buildReplayVideoTimeline({
        replayDurationMillis: options?.replayDurationMillis ?? options?.replayDuration ?? 0,
        fps: options?.fps ?? options?.captureFps ?? 30,
        direction: options?.direction ?? 1,
        clips: options?.clips ?? null,
        endpointPOIPauseMillis: options?.endpointPOIPauseMillis ?? null,
    })
}

/**
 * Build one timeline action from a canonical millisecond range.
 *
 * @param {Object} options - Action inputs.
 * @returns {Object} Controlled timeline action.
 */
const actionFromRange = ({
    id,
    kind,
    widgetId = null,
    label,
    startMillis,
    endMillis,
    clip = null,
    icon = null,
    editable = true,
    selectable = true,
    resizable = true,
    relativeTo = null,
    bounds = null,
    timelineColor = DEFAULT_TIMELINE_COLOR,
    visible = true,
}) => ({
    id,
    kind,
    widgetId,
    type: kind,
    effectId: kind,
    label,
    start: toSeconds(startMillis),
    end: toSeconds(endMillis),
    duration: toSeconds(Math.max(0, endMillis - startMillis)),
    startMillis,
    endMillis,
    durationMillis: Math.max(0, endMillis - startMillis),
    clip,
    icon,
    editable,
    selectable,
    colorClasses: timelineColorClasses(timelineColor),
    visible,
    resizable,
    ...(relativeTo ? {relativeTo} : {}),
    ...(bounds ? {bounds} : {}),
    flexible: false,
})

/**
 * Resolve a user-facing label for a replay phase.
 *
 * @param {Object} phase - Canonical phase.
 * @param {string} [journeyTitle] - Current journey title.
 * @returns {string} Phase label.
 */
const phaseLabel = (phase, journeyTitle = '') => phase.kind === REPLAY_CLIP_SLOT_PRE_REPLAY
    ? 'Intro'
    : phase.kind === REPLAY_CLIP_SLOT_POST_REPLAY
      ? 'Outro'
      : String(journeyTitle).trim() || 'Replay'

/**
 * Convert canonical phases into the Replay row actions.
 *
 * @param {Object} timeline - Canonical video timeline.
 * @param {string} [journeyTitle] - Current journey title.
 * @returns {Array} Replay row actions.
 */
const buildReplayActions = (timeline, journeyTitle = '') => timeline.phases
    .filter(phase => phase.endMillis > phase.startMillis || phase.kind === 'replay')
    .map((phase, index) => actionFromRange({
        id: phase.kind === REPLAY_PREPARATION_TRACK_REPLAY
            ? replayPhaseActionId(index)
            : `${phase.kind}-${phase.clip?.clipId ?? phase.clip?.id ?? index}`,
        kind: phase.kind,
        label: timeline.clips?.catalog?.[phase.clip?.clipId]?.label
            ?? phase.clip?.label
            ?? phaseLabel(phase, journeyTitle),
        startMillis: phase.startMillis,
        endMillis: phase.endMillis,
        clip: phase.clip,
        editable: phase.kind !== 'replay',
        selectable: phase.kind !== 'replay',
        resizable: phase.kind !== 'replay' && phase.clip?.resizable !== false,
        icon: phase.kind === 'replay'
            ? 'route'
            : timeline.clips?.catalog?.[phase.clip?.clipId]?.icon
              ?? phase.clip?.icon
              ?? null,
        timelineColor: phase.kind === REPLAY_CLIP_SLOT_PRE_REPLAY
            ? 'purple'
            : phase.kind === REPLAY_CLIP_SLOT_POST_REPLAY ? 'orange' : DEFAULT_TIMELINE_COLOR,
    }))

/**
 * Resolve the first of the terminal replay frames.
 *
 * @param {Object} timeline - Canonical video timeline.
 * @param {ReplayFrameTimeline} frameTimeline - Canonical frame clock.
 * @returns {number|null} Terminal window start in milliseconds.
 */
const resolveTerminalReplayStartMillis = (timeline, frameTimeline) => {
    const replayPhase = timeline.replayPhase
    if (!replayPhase || replayPhase.durationMillis <= 0) {
        return null
    }

    const phaseAtStart = resolveReplayVideoFramePhase({
        timeline,
        frameTimeline,
        frameTimeMs: replayPhase.startMillis,
    })
    const replayFrameCount = Math.max(1, Number(phaseAtStart.replayFrameCount) || 1)
    const terminalFrameIndex = Math.max(0, replayFrameCount - 2)
    const terminalMillis = replayPhase.startMillis
        + (Number(replayPhase.startPOIPauseMillis) || 0)
        + (terminalFrameIndex * timeline.frameIntervalMs)
    return Math.max(
        replayPhase.startMillis,
        Math.min(replayPhase.endMillis, terminalMillis),
    )
}

/**
 * Build the synthetic state consumed by the shared overlay resolver.
 *
 * @param {Object} options - Frame state inputs.
 * @returns {Object} Replay frame state.
 */
const createFrameState = ({timeline, phase, frame}) => ({
    active: true,
    paused: true,
    playing: false,
    clipSequenceActive: phase.kind !== 'replay',
    recordingSync: true,
    progress: phase.progress,
    direction: timeline.direction,
    durationMillis: timeline.replayDurationMillis,
    elapsedMillis: phase.kind === 'replay'
        ? (phase.routeLocalMillis ?? (phase.endpointPause === 'start' ? 0 : timeline.replayDurationMillis))
        : phase.anchorProgress <= 0 ? 0 : timeline.replayDurationMillis,
    frameIndex: frame.index,
    frameCount: frame.frameCount,
    replayFrameIndex: phase.replayFrameIndex,
    replayFrameCount: phase.replayFrameCount,
    framePhase: phase,
    replayFramePhase: phase,
})

/**
 * Resolve one widget visibility value through the shared overlay authority.
 *
 * @param {Object} options - Resolution inputs.
 * @returns {boolean} Whether the widget is visible.
 */
const resolveWidgetVisibility = ({timeline, frameTimeline, timeMillis, mode}) => {
    const frame = frameTimeline.frameAtTimeMs(timeMillis)
    const phase = resolveReplayVideoFramePhase({
        timeline,
        frame,
        frameTimeMs: frame.frameTimeMs,
        isFinalSceneFrame: frame.isLast,
    })

    if (mode === 'replay') {
        return phase.kind === REPLAY_PREPARATION_TRACK_REPLAY
    }

    const replayState = createFrameState({timeline, phase, frame})
    if (mode === 'profile') {
        return resolveReplayVideoProfileWidgetVisibility({replay: replayState, linked: true})
    }

    return resolveReplayVideoStatsWidgetVisibility({
        mode,
        replay: replayState,
        includeEditorPhase: false,
        linked: true,
    })
}

/**
 * Merge adjacent ranges belonging to one widget action.
 *
 * @param {Array} ranges - Ranges to merge.
 * @returns {Array} Merged ranges.
 */
const mergeWidgetRanges = ranges => ranges.reduce((merged, range) => {
    const previous = merged.at(-1)
    if (previous && previous.endMillis === range.startMillis) {
        previous.endMillis = range.endMillis
        previous.durationMillis = range.endMillis - previous.startMillis
        previous.end = toSeconds(previous.endMillis)
        previous.duration = toSeconds(previous.durationMillis)
        return merged
    }

    merged.push({...range})
    return merged
}, [])

/**
 * Build one widget visibility action set from canonical frame boundaries.
 *
 * @param {Object} timeline - Canonical video timeline.
 * @param {ReplayFrameTimeline} frameTimeline - Canonical frame clock.
 * @param {Object} modeDefinition - Widget mode metadata.
 * @returns {Array} Widget actions.
 */
const buildWidgetActions = (timeline, frameTimeline, modeDefinition) => {
    const terminalStartMillis = resolveTerminalReplayStartMillis(timeline, frameTimeline)
    const replayPhaseActionId = resolveReplayPhaseActionId(timeline)
    const boundaries = new Set([0, timeline.durationMillis])

    timeline.phases.forEach(phase => {
        boundaries.add(phase.startMillis)
        boundaries.add(phase.endMillis)
    })
    if (terminalStartMillis !== null) {
        boundaries.add(terminalStartMillis)
    }

    const sortedBoundaries = [...boundaries].sort((left, right) => left - right)
    const ranges = []
    for (let index = 0; index < sortedBoundaries.length - 1; index += 1) {
        const startMillis = sortedBoundaries[index]
        const endMillis = sortedBoundaries[index + 1]
        if (endMillis <= startMillis || !resolveWidgetVisibility({
            timeline,
            frameTimeline,
            timeMillis: startMillis,
            mode: modeDefinition.mode,
        })) {
            continue
        }

        ranges.push(actionFromRange({
            id: `${modeDefinition.actionId ?? modeDefinition.id}-${startMillis}`,
            kind: modeDefinition.id,
            widgetId: modeDefinition.widgetId,
            label: modeDefinition.label,
            startMillis,
            endMillis,
            icon: modeDefinition.icon,
            resizable: modeDefinition.resizable !== false,
            relativeTo: modeDefinition.id === REPLAY_PREPARATION_ACTION_JOURNEY_STATS
                ? null
                : replayPhaseActionId,
            bounds: replayPhaseActionId
                && modeDefinition.id !== REPLAY_PREPARATION_ACTION_JOURNEY_STATS
                ? 'parent'
                : null,
            timelineColor: modeDefinition.timelineColor,
            visible: true,
        }))
    }

    return mergeWidgetRanges(ranges).map((range, index) => ({
        ...range,
        id: `${modeDefinition.actionId ?? modeDefinition.id}-${index}`,
    }))
}

/**
 * Build a full-duration action for a static video widget.
 *
 * @param {Object} timeline - Canonical video timeline.
 * @param {Object} widgetDefinition - Widget track definition.
 * @returns {Array} Widget actions.
 */
const buildStaticWidgetActions = (timeline, widgetDefinition) => {
    if (timeline.durationMillis <= 0) {
        return []
    }

    return [actionFromRange({
        id: `${widgetDefinition.id}-0`,
        kind: widgetDefinition.type,
        widgetId: widgetDefinition.id,
        label: widgetDefinition.label,
        startMillis: 0,
        endMillis: timeline.durationMillis,
        icon: widgetDefinition.icon,
        editable: widgetDefinition.editable !== false,
        timelineColor: widgetDefinition.timelineColor,
        resizable: widgetDefinition.resizable !== false,
        visible: true,
    })]
}

/**
 * Build all actions represented by one widget track definition.
 *
 * @param {Object} timeline - Canonical video timeline.
 * @param {ReplayFrameTimeline} frameTimeline - Canonical frame clock.
 * @param {Object} widgetDefinition - Widget or widget group definition.
 * @returns {Array} Widget actions.
 */
const buildTrackWidgetActions = (timeline, frameTimeline, widgetDefinition) => {
    const members = widgetDefinition.isGroup ? widgetDefinition.members : [widgetDefinition]
    return members.flatMap(member => member.mode
        ? buildWidgetActions(timeline, frameTimeline, {
            id: member.type,
            actionId: member.id,
            widgetId: member.id,
            mode: member.mode,
            label: member.label,
            icon: member.icon,
            timelineColor: member.timelineColor,
            visible: member.visible,
            resizable: member.resizable !== false,
        })
        : buildStaticWidgetActions(timeline, member))
}

/**
 * Build a stable projection signature.
 *
 * @param {Object} options - Signature inputs.
 * @returns {string} Stable signature.
 */
const timelineSignature = ({timeline, tracks}) => JSON.stringify({
    version: REPLAY_PREPARATION_TIMELINE_VERSION,
    direction: timeline.direction,
    fps: timeline.fps,
    durationMillis: timeline.durationMillis,
    clipSignature: timeline.clipSignature,
    tracks: tracks.map(track => ({
        id: track.id,
        defaultLabel: track.defaultLabel ?? null,
        labelEditable: track.labelEditable === true,
        editable: track.editable,
        clipResizable: track.clipResizable,
        visible: track.visible !== false,
        canHide: track.canHide === true,
        widgetGroup: track.widgetGroup ?? null,
        widgetIds: track.widgetIds ?? null,
        actions: track.actions.map(action => [
            action.id,
            action.widgetId,
            action.label,
            action.startMillis,
            action.endMillis,
            action.editable,
            action.selectable,
            action.resizable,
            action.relativeTo ?? null,
            action.bounds ?? null,
            action.visible !== false,
        ]),
    })),
})

/**
 * Build the controlled normalized Timeline projection used by linked video preparation.
 *
 * @param {Object} options - Replay timeline inputs.
 * @param {Object|null} options.videoTimeline - Existing canonical video timeline.
 * @param {number} options.replayDurationMillis - Replay-only duration when no timeline is supplied.
 * @param {number} options.fps - Capture frame rate when no timeline is supplied.
 * @param {number} options.direction - Replay direction when no timeline is supplied.
 * @param {Object|null} options.clips - Replay clip configuration when no timeline is supplied.
 * @param {string} [options.journeyTitle] - Current journey title for the Replay clip label.
 * @param {Array} [options.widgetOrder] - Video widget instances ordered bottom to top.
 * @param {Array} [options.poiEntries] - Selected POIs and their route projections.
 * @param {number} [options.poiRouteDistanceMeters] - Total logical Replay route distance.
 * @param {string} [options.defaultPOIBackgroundColor] - Shared map POI background fallback.
 * @param {string} [options.defaultPOITextColor] - Shared map POI text color fallback.
 * @param {Object} [options.replaySettings] - Replay POI display settings.
 * @param {Object} [options.replay] - Replay runtime POI state.
 * @returns {Object} Normalized preparation timeline projection.
 */
export const buildReplayPreparationTimeline = (options = {}) => {
    const timeline = normalizeTimelineOptions(options)
    const frameTimeline = new ReplayFrameTimeline({
        durationMillis: timeline.durationMillis,
        fps: timeline.fps,
        direction: timeline.direction,
    })
    const replayTrack = {
        id: REPLAY_PREPARATION_TRACK_REPLAY,
        kind: REPLAY_PREPARATION_TRACK_REPLAY,
        label: 'Replay',
        defaultLabel: 'Replay',
        legacyLabel: 'Replay',
        editable: false,
        labelEditable: true,
        clipResizable: true,
        actions: buildReplayActions(timeline, options.journeyTitle),
        colorClasses: REPLAY_COLOR_CLASSES,
        timelineColor: DEFAULT_TIMELINE_COLOR,
    }
    const projectedWidgetTracks = resolveWidgetTrackDefinitions(options.widgetOrder).map(widget => ({
        id: widget.id,
        kind: widget.type,
        label: widget.label,
        editable: widget.editable,
        actions: buildTrackWidgetActions(timeline, frameTimeline, widget),
        canHide: widget.canHide,
        visible: widget.visible,
        colorClasses: timelineColorClasses(widget.timelineColor),
        timelineColor: widget.timelineColor,
        widgetGroup: widget.widgetGroup ?? null,
    })).filter(track => track.actions.length > 0)
    const trackNumbers = new Map()
    let nextTrackNumber = 0
    for (const track of [...projectedWidgetTracks].reverse()) {
        if (!resolveFixedWidgetTrackType(track)) {
            trackNumbers.set(track, ++nextTrackNumber)
        }
    }
    const widgetTracks = projectedWidgetTracks.map(track => {
        const fixedWidgetType = resolveFixedWidgetTrackType(track)
        const legacyLabel = track.label
        const label = fixedWidgetType === LOGO_WIDGET
            ? 'Logo'
            : fixedWidgetType === CREDITS_WIDGET
                ? 'Credits'
                : `Track ${trackNumbers.get(track)}`
        return {
            ...track,
            label,
            defaultLabel: label,
            legacyLabel: fixedWidgetType ? label : legacyLabel,
            labelEditable: fixedWidgetType === null,
        }
    })
    const tracks = [replayTrack, ...widgetTracks]
    const signature = timelineSignature({timeline, tracks})
    const editorData = tracks.map(track => ({
        id: track.id,
        label: track.label,
        defaultLabel: track.defaultLabel,
        legacyLabel: track.legacyLabel,
        kind: track.kind,
        editable: track.editable !== false,
        labelEditable: track.labelEditable === true,
        clipResizable: track.clipResizable === true,
        canHide: track.canHide,
        visible: track.visible,
        widgetGroup: track.widgetGroup ?? null,
        colorClasses: track.colorClasses,
        classNames: [
            `replay-timeline-row-${track.kind}`,
            ...(track.colorClasses ?? REPLAY_COLOR_CLASSES),
            ...(track.editable === false ? ['replay-timeline-row-read-only'] : []),
        ],
        actions: track.actions.map(action => ({...action})),
    }))

    return {
        version: REPLAY_PREPARATION_TIMELINE_VERSION,
        signature,
        timeline,
        direction: timeline.direction,
        fps: timeline.fps,
        durationMillis: timeline.durationMillis,
        totalDurationMillis: timeline.durationMillis,
        durationSeconds: toSeconds(timeline.durationMillis),
        range: {
            startMillis: 0,
            endMillis: timeline.durationMillis,
            start: 0,
            end: toSeconds(timeline.durationMillis),
        },
        playhead: {
            startMillis: 0,
            endMillis: timeline.durationMillis,
            start: 0,
            end: toSeconds(timeline.durationMillis),
        },
        source: {
            clipSignature: timeline.clipSignature,
            replayDurationMillis: timeline.replayDurationMillis,
            frameCount: frameTimeline.frameCount,
            frameIntervalMs: frameTimeline.frameIntervalMs,
        },
        markers: buildReplayPOIMarkers({
            entries: options.poiEntries,
            routeDistanceMeters: options.poiRouteDistanceMeters,
            defaultPOIBackgroundColor: options.defaultPOIBackgroundColor,
            defaultPOITextColor: options.defaultPOITextColor,
            timeline,
            replaySettings: options.replaySettings,
            replay: options.replay,
        }),
        tracks,
        editorData,
    }
}

/**
 * Convert a preparation projection to the package-facing controlled rows.
 *
 * The product numbers tracks from the bottom of the editor: Track 1 is the
 * main Replay track. Keep the canonical projection order unchanged and adapt
 * only the visual row order for the Timeline package.
 *
 * @param {Object|null} projection - Normalized preparation projection.
 * @returns {Array} Timeline editor rows.
 */
export const toReplayTimelineEditorData = projection => [...(projection?.editorData ?? [])].reverse().map(row => ({
    ...row,
    actions: row.actions.map(action => ({...action})),
}))
