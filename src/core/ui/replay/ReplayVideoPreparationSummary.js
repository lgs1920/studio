/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayVideoPreparationSummary.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    getBasicReplaySettings,
    REPLAY_SAMPLE_COUNT_OPTIONS,
    REPLAY_SAMPLE_OPTIONS,
    resolveReplayTraceSampleCount,
} from './ReplayModeSettings'
import {
    DEFAULT_REPLAY_VIDEO_FPS_INDEX,
    REPLAY_DRY_RUN_PROFILE,
    REPLAY_VIDEO_FPS,
    REPLAY_VIDEO_QUALITY,
} from './ReplayVideoSettings'
import {REPLAY_VIDEO_RESOLUTION_PROFILES} from './ReplayVideoRenderSpec'
import {createReplayPOISpeedProfile} from './ReplayPOISpeedProfile'
import {getBasicReplayWidgetVisibility} from './ReplayVideoWidgetPolicy'
import {resolveBasicReplaySettings} from './ReplayUserModes'
import {MAX_RENDER_POINTS} from '@Utils/cesium/trackRenderSmoothing'

/**
 * Format a Replay duration for a compact preparation summary.
 * @param {number} durationMillis - Duration in milliseconds.
 * @returns {string} Formatted hours, minutes, and seconds.
 */
export const formatReplayVideoSummaryDuration = durationMillis => {
    const totalSeconds = Math.max(0, Math.round(Number(durationMillis) / 1000))
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    if (hours > 0) {
        return `${hours}h ${minutes}m`
    }
    if (minutes > 0) {
        return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`
    }
    return `${seconds} s`
}

/**
 * Resolve Basic Replay video summary values from the same settings and timing inputs as its toolbar.
 * @param {Object} options - Active Basic Replay summary inputs.
 * @param {Object|null} [options.journey] - Journey that owns Basic Replay settings.
 * @param {Object} [options.replay] - Basic Replay runtime state.
 * @param {Object} [options.video] - Active video settings.
 * @param {Object} [options.videoSettings] - Persisted video resolution settings.
 * @param {Object} [options.replaySettings] - Persisted Replay settings.
 * @param {Array} [options.videoFormats] - Supported video format choices.
 * @returns {Object} Basic Replay summary items and settings shared with its toolbar.
 */
export const resolveBasicReplayPreparationVideoSummary = ({
    journey = null,
    replay = {},
    video = {},
    videoSettings = {},
    replaySettings = {},
    videoFormats = [],
} = {}) => {
    const basicPreparation = replay.basicPreparationActive === true
    const resolvedBasicSettings = resolveBasicReplaySettings({
        user: getBasicReplaySettings(replaySettings),
        journey: getBasicReplaySettings(journey?.replay),
    })
    const basicWidgetVisibility = getBasicReplayWidgetVisibility(journey)
    const basicDuration = resolvedBasicSettings.duration
    const basicEndFocus = resolvedBasicSettings.endFocus
    const runtimePOISpeedProfile = replay.poiPlaybackProfile
    const dryRunEnabled = basicPreparation
        && (video.dryRunSelection ?? getBasicReplaySettings(replaySettings)?.dryRun) === true
    const basicSamplingValue = resolvedBasicSettings.sampleIntervalSeconds === null
        ? String(resolvedBasicSettings.sampleCount)
        : `interval-${resolvedBasicSettings.sampleIntervalSeconds}`
    const hasCurrentRuntimePOISpeedProfile = Boolean(runtimePOISpeedProfile)
        && runtimePOISpeedProfile.journeySlug === journey?.slug
        && runtimePOISpeedProfile.routeDurationMillis === basicDuration * 1000
        && runtimePOISpeedProfile.direction === (Number(replay.direction) < 0 ? -1 : 1)
        && runtimePOISpeedProfile.shouldSlowdown === (
            basicPreparation && resolvedBasicSettings.animatePoisDuringJourneyReplay
        )
    const basicPOISpeedProfile = hasCurrentRuntimePOISpeedProfile
        ? runtimePOISpeedProfile
        : createReplayPOISpeedProfile({
            entries: replay.nearbyPois ?? [],
            totalDistance: replay.totalDistance,
            replayDurationMillis: basicDuration * 1000,
            direction: replay.direction,
            basicSettings: resolvedBasicSettings,
            enabled: basicPreparation,
        })
    const basicTotalDuration = basicPOISpeedProfile.playbackDurationMillis / 1000
        + (basicEndFocus.enabled ? basicEndFocus.duration : 0)
    const basicSampleOption = dryRunEnabled
        ? REPLAY_SAMPLE_COUNT_OPTIONS.find(option => option.value === REPLAY_DRY_RUN_PROFILE.sampleCount)
            ?? REPLAY_SAMPLE_COUNT_OPTIONS[0]
        : REPLAY_SAMPLE_OPTIONS.find(option => option.value === basicSamplingValue)
            ?? REPLAY_SAMPLE_OPTIONS[0]
    const journeyDurationMillis = Number(journey?.metrics?.global?.duration) * 1000
    const samplingPointCount = Math.min(MAX_RENDER_POINTS, resolveReplayTraceSampleCount({
        durationMillis: journeyDurationMillis,
        sampleCount: basicSampleOption.sampleCount ?? basicSampleOption.value,
        sampleIntervalSeconds: basicSampleOption.sampleIntervalSeconds,
    }))
    const samplingTooltip = basicSampleOption.sampleIntervalSeconds === null
        || basicSampleOption.sampleIntervalSeconds === undefined
        ? `${basicSampleOption.label} · ${samplingPointCount.toLocaleString('en-US')} pts`
        : `${basicSampleOption.tooltip} · ${samplingPointCount.toLocaleString('en-US')} pts`
    const quality = dryRunEnabled
        ? 'Dry run'
        : ['Med', 'High', 'Ultra'][video.quality]
            ?? REPLAY_VIDEO_QUALITY[video.quality]?.name?.replace(/\s+Quality$/, '')
            ?? 'Med'
    const fps = dryRunEnabled
        ? REPLAY_DRY_RUN_PROFILE.fps
        : REPLAY_VIDEO_FPS[video.fps] ?? REPLAY_VIDEO_FPS[DEFAULT_REPLAY_VIDEO_FPS_INDEX]
    const resolutionProfile = videoSettings.resolutionProfile
        ?? video.resolutionProfile
        ?? REPLAY_VIDEO_RESOLUTION_PROFILES.AUTOMATIC
    const customDimensions = videoSettings.customDimensions ?? video.customDimensions
    const videoSize = resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.CUSTOM
        ? `${customDimensions?.width ?? 1920}×${customDimensions?.height ?? 1080}`
        : resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.UHD_4K
            ? '4K'
            : resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.AUTOMATIC
                ? 'Auto'
                : resolutionProfile
    const selectedFormat = videoFormats.find(format => format.value === video.ratio)
    const summaryItems = [
        {key: 'ratio', icon: 'crop-simple', label: 'Format', value: selectedFormat?.label ?? video.ratio ?? '--'},
        {key: 'size', icon: 'expand', label: 'Output size', value: videoSize},
        {key: 'quality', icon: dryRunEnabled ? 'bolt' : 'ranking-star', label: 'Quality', value: quality},
        {key: 'fps', label: 'Frame rate', value: `${fps} FPS`},
        {key: 'sampling', icon: basicSampleOption.icon, label: 'Sampling', tooltip: samplingTooltip},
        {
            key: 'duration',
            icon: 'clock',
            label: 'Total duration',
            value: formatReplayVideoSummaryDuration(basicTotalDuration * 1000),
        },
    ]

    return {
        basicDuration,
        basicEndFocus,
        basicSampleOption,
        basicTotalDuration,
        basicWidgetVisibility,
        dryRunEnabled,
        resolvedBasicSettings,
        summaryItems,
    }
}
