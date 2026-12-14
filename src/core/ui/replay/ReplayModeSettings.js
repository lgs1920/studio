/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayModeSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-17
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Check whether a value can contain Replay settings. */
const isSettingsObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Default to the Basic route-rendering sample budget. */
export const DEFAULT_REPLAY_SAMPLE_COUNT = 1024

/** Named sample budgets and their toolbar glyphs for Basic Replay. */
export const REPLAY_SAMPLE_COUNT_OPTIONS = Object.freeze([
    {value: 512, label: 'Low', icon: 'square-l'},
    {value: 1024, label: 'Basic', icon: 'square-b'},
    {value: 2048, label: 'Medium', icon: 'square-m'},
    {value: 4096, label: 'High', icon: 'square-h'},
])

/** Fixed point budgets and time-based rates available in Basic Replay. */
export const REPLAY_SAMPLE_OPTIONS = Object.freeze([
    ...REPLAY_SAMPLE_COUNT_OPTIONS.map(option => ({
        ...option,
        value: String(option.value),
        sampleCount: option.value,
        sampleIntervalSeconds: null,
        tooltip: `${option.value} pts`,
        description: option.value < DEFAULT_REPLAY_SAMPLE_COUNT
            ? 'Lighter rendering, less route detail.'
            : option.value === DEFAULT_REPLAY_SAMPLE_COUNT
                ? 'Balanced detail and rendering cost.'
                : 'More route detail, more rendering work.',
    })),
    {
        value: 'interval-60',
        label: '1/min',
        icon: 'square-1',
        sampleCount: DEFAULT_REPLAY_SAMPLE_COUNT,
        sampleIntervalSeconds: 60,
        tooltip: '1 point / min',
        description: 'Very long routes may use a wider interval to stay within the renderer limit.',
    },
    {
        value: 'interval-30',
        label: '2/min',
        icon: 'square-2',
        sampleCount: DEFAULT_REPLAY_SAMPLE_COUNT,
        sampleIntervalSeconds: 30,
        tooltip: '1 point / 30 s',
        description: 'Very long routes may use a wider interval to stay within the renderer limit.',
    },
])

/** Default Basic Replay end-focus settings. */
export const DEFAULT_BASIC_REPLAY_END_FOCUS = Object.freeze({
    enabled: true,
    duration: 3,
})

/**
 * Normalize the optional Basic Replay end focus and its duration in seconds.
 * @param {Object|null} settings - Candidate switch and duration settings.
 * @returns {{enabled: boolean, duration: number}} Normalized end-focus settings.
 */
export const normalizeBasicReplayEndFocus = settings => {
    const requestedDuration = Number(settings?.duration)
    const duration = Number.isFinite(requestedDuration)
        ? Math.min(5, Math.max(1, Math.round(requestedDuration)))
        : DEFAULT_BASIC_REPLAY_END_FOCUS.duration

    return {
        enabled: settings?.enabled !== false,
        duration,
    }
}

/**
 * Normalize a requested Replay render sample budget to one supported level.
 * @param {number|string} value - Requested number of sampled route points.
 * @returns {number} Supported point count, defaulting to Basic.
 */
export const normalizeReplaySampleCount = value => {
    const numericValue = Number(value)
    const option = REPLAY_SAMPLE_COUNT_OPTIONS.find(item => item.value === numericValue)
    return option?.value ?? DEFAULT_REPLAY_SAMPLE_COUNT
}

/**
 * Normalize an optional time-based trace sampling interval.
 * @param {number|string|null} value - Candidate interval in seconds.
 * @returns {number|null} Supported interval, or null for point-budget sampling.
 */
export const normalizeReplaySampleIntervalSeconds = value => {
    const numericValue = Number(value)
    return numericValue === 30 || numericValue === 60 ? numericValue : null
}

/**
 * Resolve one sampling preference using Journey, user, then product precedence.
 *
 * @param {Object} options - Candidate sampling preferences.
 * @param {Object|null} [options.journey] - Journey-level Replay settings.
 * @param {Object|null} [options.user] - Application-level Replay settings.
 * @param {Object|null} [options.product] - Product Replay defaults.
 * @returns {{sampleCount: number, sampleIntervalSeconds: number|null}} Effective sampling preference.
 */
export const resolveReplaySampleSelection = ({journey, user, product} = {}) => {
    const source = [journey, user, product].find(settings => settings
        && (Object.prototype.hasOwnProperty.call(settings, 'sampleIntervalSeconds')
            || Object.prototype.hasOwnProperty.call(settings, 'sampleCount')))
    const sampleIntervalSeconds = normalizeReplaySampleIntervalSeconds(source?.sampleIntervalSeconds)

    return {
        sampleCount: sampleIntervalSeconds === null
            ? normalizeReplaySampleCount(source?.sampleCount ?? DEFAULT_REPLAY_SAMPLE_COUNT)
            : DEFAULT_REPLAY_SAMPLE_COUNT,
        sampleIntervalSeconds,
    }
}

/**
 * Resolve the trace point budget for a time-based setting, falling back when no route duration exists.
 *
 * @param {Object} options - Resolved trace sampling inputs.
 * @param {number|null} options.durationMillis - Source Journey duration.
 * @param {number} options.sampleCount - Existing fixed point budget.
 * @param {number|null} options.sampleIntervalSeconds - Requested time interval.
 * @returns {number} Point budget for the rendered trace.
 */
export const resolveReplayTraceSampleCount = ({durationMillis, sampleCount, sampleIntervalSeconds} = {}) => {
    const intervalSeconds = normalizeReplaySampleIntervalSeconds(sampleIntervalSeconds)
    const duration = Number(durationMillis)
    if (intervalSeconds === null || !Number.isFinite(duration) || duration <= 0) {
        return normalizeReplaySampleCount(sampleCount)
    }

    return Math.max(2, Math.ceil(duration / (intervalSeconds * 1000)) + 1)
}

/**
 * Read the `basic` key first and use the legacy `simple` key only when `basic` is absent.
 *
 * @param {Object|null} replaySettings - Replay settings from storage or runtime.
 * @returns {Object|null} Basic Replay settings, or null when none are stored.
 */
export const getBasicReplaySettings = replaySettings => {
    if (isSettingsObject(replaySettings) && Object.prototype.hasOwnProperty.call(replaySettings, 'basic')) {
        return isSettingsObject(replaySettings.basic) ? replaySettings.basic : null
    }
    if (isSettingsObject(replaySettings?.simple)) {
        return replaySettings.simple
    }
    return null
}

/**
 * Store Basic Replay settings in place and remove the legacy `simple` key.
 *
 * @param {Object|null} replaySettings - Existing Replay settings.
 * @param {Object|null} basicSettings - Basic Replay settings to store.
 * @returns {Object} Replay settings containing only the current Basic key.
 */
export const writeBasicReplaySettings = (replaySettings, basicSettings) => {
    const nextSettings = isSettingsObject(replaySettings) ? replaySettings : {}
    delete nextSettings.simple
    nextSettings.basic = basicSettings
    return nextSettings
}

/**
 * Migrate stored Replay settings to the Basic key, preferring it when both keys exist.
 *
 * @param {Object|null} replaySettings - Persisted or runtime Replay settings.
 * @returns {{settings: Object|null, migrated: boolean}} Migrated settings and whether the legacy key was removed.
 */
export const migrateLegacyBasicReplaySettings = replaySettings => {
    if (!isSettingsObject(replaySettings) || !Object.prototype.hasOwnProperty.call(replaySettings, 'simple')) {
        return {settings: replaySettings, migrated: false}
    }

    return {
        settings: writeBasicReplaySettings(replaySettings, getBasicReplaySettings(replaySettings)),
        migrated: true,
    }
}
