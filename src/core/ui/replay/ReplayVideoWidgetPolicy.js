/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayVideoWidgetPolicy.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-25
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    COMPASS_WIDGET,
    CREDITS_WIDGET,
    DYNAMIC_STATS_WIDGET,
    LOGO_WIDGET,
    PROFILE_WIDGET,
    REPLAY_RECORDING_MONITOR_WIDGET_ID,
    REPLAY_TIMELINE_WIDGET,
    VIDEO_CROP_ZONE,
    VIDEO_WIDGETS_BOARD,
} from '@Core/constants'
import {getBasicReplaySettings} from './ReplayModeSettings'
import {currentReplayJourney, isJourneyReplayBasicMode} from './ReplayUserModeConstants'

/**
 * Widget types that must be registered automatically on every Replay video
 * surface. Expert Replay accepts other content widgets already registered on
 * the video board and does not force the compass into the composition.
 *
 * These structural widgets belong to the capture/editor infrastructure and
 * must never be projected into the recorded image.
 */
export const REPLAY_VIDEO_WIDGET_TYPES = Object.freeze([
    CREDITS_WIDGET,
    LOGO_WIDGET,
])

/**
 * Widget types available in Basic Replay video composition.
 */
export const REPLAY_VIDEO_BASIC_WIDGET_TYPES = Object.freeze([
    COMPASS_WIDGET,
    CREDITS_WIDGET,
    DYNAMIC_STATS_WIDGET,
    LOGO_WIDGET,
    PROFILE_WIDGET,
])

export const REPLAY_VIDEO_MODE_BASIC = 'basic'
export const REPLAY_VIDEO_MODE_EXPERT = 'expert'

/** Stable instance ID for the profile widget automatically added to Basic Replay. */
export const BASIC_REPLAY_PROFILE_WIDGET_ID = `${PROFILE_WIDGET}#basic-replay`
/** Stable instance ID for Dynamic Stats automatically added to Basic Replay. */
export const BASIC_REPLAY_DYNAMIC_STATS_WIDGET_ID = `${DYNAMIC_STATS_WIDGET}#basic-replay`

const REPLAY_VIDEO_BASIC_WIDGET_TYPE_SET = new Set(REPLAY_VIDEO_BASIC_WIDGET_TYPES)
const REPLAY_VIDEO_WIDGET_TYPE_SET = new Set(REPLAY_VIDEO_WIDGET_TYPES)
const BASIC_REPLAY_STABLE_WIDGET_TYPE_SET = new Set([DYNAMIC_STATS_WIDGET, PROFILE_WIDGET])

const REPLAY_VIDEO_NON_CONTENT_TYPES = new Set([
    VIDEO_CROP_ZONE,
    REPLAY_RECORDING_MONITOR_WIDGET_ID,
    REPLAY_TIMELINE_WIDGET,
])

export const getReplayVideoWidgetType = widgetId => typeof widgetId === 'string'
    ? widgetId.split('#')[0]
    : ''

const isBasicReplayActive = () => getActiveReplayVideoMode() === REPLAY_VIDEO_MODE_BASIC

const REPLAY_MODE_MARKER = /^(basic|expert)-replay$/

export const normalizeReplayVideoMode = replayMode => replayMode === REPLAY_VIDEO_MODE_BASIC
    ? REPLAY_VIDEO_MODE_BASIC
    : replayMode === REPLAY_VIDEO_MODE_EXPERT ? REPLAY_VIDEO_MODE_EXPERT : null

/** Read the owning Replay mode encoded into a video widget instance ID. */
export const getReplayVideoWidgetModeFromId = widgetId => {
    if (typeof widgetId !== 'string') {
        return null
    }
    const marker = widgetId.split('#')[1]
    return REPLAY_MODE_MARKER.test(marker ?? '') ? marker.replace(/-replay$/, '') : null
}

/** Resolve a video widget's owner; untagged legacy instances stay Expert-owned. */
export const resolveReplayVideoWidgetMode = (widgetId, entry = null) => (
    getReplayVideoWidgetModeFromId(widgetId)
    ?? normalizeReplayVideoMode(entry?.replayMode)
    ?? REPLAY_VIDEO_MODE_EXPERT
)

/** Ensure a concrete video widget ID belongs to exactly one Replay mode. */
export const scopeReplayVideoWidgetId = (widgetId, replayMode) => {
    const normalizedMode = normalizeReplayVideoMode(replayMode)
    if (typeof widgetId !== 'string' || !widgetId || !normalizedMode) {
        return widgetId
    }

    const [widgetType, ...instanceParts] = widgetId.split('#')
    if (instanceParts[0] === `${normalizedMode}-replay`) {
        return widgetId
    }
    if (REPLAY_MODE_MARKER.test(instanceParts[0] ?? '')) {
        instanceParts.shift()
    }
    else if (normalizedMode === REPLAY_VIDEO_MODE_EXPERT && instanceParts.length > 0) {
        // Existing untagged video IDs are the legacy Expert namespace.
        return widgetId
    }
    return [widgetType, `${normalizedMode}-replay`, ...instanceParts].join('#')
}

/** Resolve the currently active Replay mode for video board operations. */
export const getActiveReplayVideoMode = () => (
    globalThis.lgs?.stores?.ui?.video?.replayExpertEditorActive === true
        ? REPLAY_VIDEO_MODE_EXPERT
        : isJourneyReplayBasicMode() ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT
)

export const isReplayVideoWidgetOwnedByMode = (widgetId, replayMode, entry = null) => {
    if (REPLAY_VIDEO_NON_CONTENT_TYPES.has(getReplayVideoWidgetType(widgetId))) {
        return true
    }
    const normalizedMode = normalizeReplayVideoMode(replayMode)
    return normalizedMode === null || resolveReplayVideoWidgetMode(widgetId, entry) === normalizedMode
}

/**
 * Resolve the per-Journey visibility preferences for Basic Replay widgets.
 * @param {Object|null} [journey=currentReplayJourney()] - Journey supplying Replay settings.
 * @returns {{showCompass: boolean, showDynamicStats: boolean, showProfile: boolean}} Basic widget visibility.
 */
export const getBasicReplayWidgetVisibility = (journey = currentReplayJourney()) => {
    const basic = getBasicReplaySettings(journey?.replay)
    return {
        showCompass: basic?.showCompass !== false,
        showDynamicStats: basic?.showDynamicStats !== false,
        showProfile: basic?.showProfile !== false,
    }
}

/**
 * Resolve the instance ID used when Replay automatically registers a widget type.
 *
 * @param {string} widgetType - Widget type requested by Replay.
 * @param {Object} options - Registration options.
 * @param {boolean} [options.basicReplay] - Whether Basic Replay is active.
 * @returns {string} Widget type or mode-specific instance ID.
 */
export const getReplayVideoWidgetRegistrationId = (widgetType, {basicReplay = isBasicReplayActive()} = {}) => (
    basicReplay && BASIC_REPLAY_STABLE_WIDGET_TYPE_SET.has(widgetType)
        ? (widgetType === DYNAMIC_STATS_WIDGET ? BASIC_REPLAY_DYNAMIC_STATS_WIDGET_ID : BASIC_REPLAY_PROFILE_WIDGET_ID)
        : scopeReplayVideoWidgetId(widgetType, basicReplay ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT)
)

/**
 * Return the widget types Replay must register for the active mode and visibility settings.
 *
 * @param {Object} options - Replay widget policy options.
 * @param {boolean} [options.basicReplay] - Whether Basic Replay is active.
 * @param {{showCompass: boolean, showDynamicStats: boolean, showProfile: boolean}} [options.widgetVisibility] - Per-Journey widget visibility.
 * @returns {string[]} Widget type identifiers to register.
 */
export const getReplayVideoWidgetTypes = ({
    basicReplay = isBasicReplayActive(),
    widgetVisibility = getBasicReplayWidgetVisibility(),
} = {}) => basicReplay
    ? REPLAY_VIDEO_BASIC_WIDGET_TYPES.filter(widgetType => (
        (widgetType !== COMPASS_WIDGET || widgetVisibility.showCompass)
        && (widgetType !== DYNAMIC_STATS_WIDGET || widgetVisibility.showDynamicStats)
        && (widgetType !== PROFILE_WIDGET || widgetVisibility.showProfile)
    ))
    : REPLAY_VIDEO_WIDGET_TYPES

/**
 * Determine whether a widget instance may appear in the current Replay composition.
 * @param {string} widgetId - Widget type or instance identifier.
 * @param {Object} options - Replay mode and widget visibility options.
 * @param {boolean} [options.basicReplay] - Whether Basic Replay restrictions apply.
 * @param {{showCompass: boolean, showDynamicStats: boolean, showProfile: boolean}} [options.widgetVisibility] - Per-Journey widget visibility.
 * @returns {boolean} Whether the widget is included in Replay.
 */
export const isReplayVideoWidgetAllowed = (widgetId, {
    basicReplay = isBasicReplayActive(),
    widgetVisibility = getBasicReplayWidgetVisibility(),
    entry = null,
} = {}) => {
    const widgetType = getReplayVideoWidgetType(widgetId)
    if (!widgetType || REPLAY_VIDEO_NON_CONTENT_TYPES.has(widgetType)
        || !isReplayVideoWidgetOwnedByMode(
            widgetId,
            basicReplay ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT,
            entry,
        )
        || (basicReplay && widgetType === COMPASS_WIDGET && !widgetVisibility.showCompass)
        || (basicReplay && widgetType === DYNAMIC_STATS_WIDGET && !widgetVisibility.showDynamicStats)
        || (basicReplay && widgetType === PROFILE_WIDGET && !widgetVisibility.showProfile)) {
        return false
    }

    return basicReplay
        ? REPLAY_VIDEO_BASIC_WIDGET_TYPE_SET.has(widgetType)
        : true
}

/**
 * Filter and de-duplicate registered widget IDs for Replay composition.
 * @param {string[]} widgetKeys - Registered widget identifiers.
 * @param {Object} options - Replay mode and widget visibility options.
 * @param {boolean} [options.basicReplay] - Whether Basic Replay restrictions apply.
 * @param {{showCompass: boolean, showDynamicStats: boolean, showProfile: boolean}} [options.widgetVisibility] - Per-Journey widget visibility.
 * @returns {string[]} Widget identifiers allowed for Replay.
 */
export const filterReplayVideoWidgetKeys = (widgetKeys, options = {}) => {
    const basicReplay = options.basicReplay ?? isBasicReplayActive()
    const widgetVisibility = options.widgetVisibility ?? getBasicReplayWidgetVisibility()
    const widgetEntries = options.widgetEntries
    const singletons = basicReplay ? REPLAY_VIDEO_BASIC_WIDGET_TYPE_SET : REPLAY_VIDEO_WIDGET_TYPE_SET
    const seenSingletons = new Set()
    return [...new Set(widgetKeys ?? [])].filter(widgetId => {
        const entry = widgetEntries?.get?.(widgetId) ?? null
        if (!isReplayVideoWidgetAllowed(widgetId, {basicReplay, widgetVisibility, entry})) {
            return false
        }

        const type = getReplayVideoWidgetType(widgetId)
        if (singletons.has(type)) {
            if (seenSingletons.has(type)) {
                return false
            }
            seenSingletons.add(type)
        }

        return true
    })
}

/**
 * Put required Replay composition widgets last so later overlays paint above content.
 * @param {string[]} widgetKeys - Allowed widgets in their current painter order.
 * @returns {string[]} Widgets ordered from the lowest to the highest composition layer.
 */
const orderReplayVideoWidgetKeysForComposition = widgetKeys => {
    const contentWidgetIds = []
    const requiredWidgetIds = []

    for (const widgetId of widgetKeys) {
        const widgetType = getReplayVideoWidgetType(widgetId)
        if (REPLAY_VIDEO_WIDGET_TYPE_SET.has(widgetType)) {
            requiredWidgetIds.push(widgetId)
        }
        else {
            contentWidgetIds.push(widgetId)
        }
    }

    return [...contentWidgetIds, ...requiredWidgetIds]
}

/**
 * Return the currently registered video widget instances allowed in Replay.
 *
 * @param {Object} options - Widget lookup options.
 * @param {string[]|null} [options.widgetKeys=null] - Optional explicit IDs.
 * @param {string} [options.widgetsBoard=VIDEO_WIDGETS_BOARD] - Widget board.
 * @param {boolean|undefined} [options.basicReplay] - Restrict to Basic Replay widgets.
 * @returns {string[]} Allowed widget IDs in bottom-to-top composition order.
 */
export const getReplayVideoWidgetKeys = ({
    widgetKeys = null,
    widgetsBoard = VIDEO_WIDGETS_BOARD,
    basicReplay = isBasicReplayActive(),
} = {}) => {
    const widgetVisibility = getBasicReplayWidgetVisibility()
    const entries = new Map(
        globalThis.lgs?.stores?.ui?.widget?.list?.entries?.()
        ?? [],
    )
    for (const [widgetId, entry] of globalThis.__?.ui?.widgetCache?.getAll?.({widgetsBoard})?.entries?.() ?? []) {
        entries.set(widgetId, {...entry, ...entries.get(widgetId)})
    }
    if (Array.isArray(widgetKeys)) {
        return orderReplayVideoWidgetKeysForComposition(
            filterReplayVideoWidgetKeys(widgetKeys, {basicReplay, widgetVisibility, widgetEntries: entries}),
        )
    }

    const orderedWidgetIds = [...entries.entries()]
        .filter(([widgetId, entry]) => entry?.widgetsBoard === widgetsBoard
            && isReplayVideoWidgetAllowed(widgetId, {basicReplay, widgetVisibility, entry}))
        .sort(([, left], [, right]) => (left?.zIndex || 0) - (right?.zIndex || 0))
        .map(([widgetId]) => widgetId)
    return orderReplayVideoWidgetKeysForComposition(
        filterReplayVideoWidgetKeys(orderedWidgetIds, {basicReplay, widgetVisibility, widgetEntries: entries}),
    )
}
