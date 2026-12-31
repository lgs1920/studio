/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: AppWeatherSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { DEFAULT_APP_CLOUD_SETTINGS, normalizeAppCloudSettings } from './AppCloudSettings'

/** Default app snowline altitude in metres. */
export const DEFAULT_APP_SNOW_LINE_M = 1000
/** Default distance over which snow fades in above the snowline, in metres. */
export const DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M = 100
/** Default reference snow depth in centimetres. */
export const DEFAULT_APP_SNOW_DEPTH_CM = 55
/** Default maximum terrain slope that retains snow in degrees. */
export const DEFAULT_APP_SNOW_MAX_SLOPE_DEG = 38
/** Default brightness adjustment for the rendered snow surface. */
export const DEFAULT_APP_SNOW_LIGHT_PERCENT = 100
/** Default terrain-relief shadow strength applied to rendered snow. */
export const DEFAULT_APP_SNOW_SHADOW_PERCENT = 150
/** Default strength of Cesium terrain relief shadows in percent. */
export const DEFAULT_APP_RELIEF_SHADOW_INTENSITY_PERCENT = 30
/** Supported Cesium terrain relief shadow strength range in percent. */
export const APP_RELIEF_SHADOW_INTENSITY_RANGE_PERCENT = Object.freeze([0, 100])
/** Step size for Cesium terrain relief shadow strength in percent. */
export const APP_RELIEF_SHADOW_INTENSITY_STEP_PERCENT = 1
/** Supported reference snow depth range in centimetres. */
export const APP_SNOW_DEPTH_RANGE_CM = Object.freeze([0, 180])
/** Supported user-facing visual snow coverage range in percent. */
export const APP_SNOW_COVERAGE_RANGE_PERCENT = Object.freeze([0, 100])
/** Supported snowline altitude range in metres. */
export const APP_SNOW_LINE_RANGE_M = Object.freeze([0, 9000])
/** Supported snowline transition height range in metres. */
export const APP_SNOW_TRANSITION_HEIGHT_RANGE_M = Object.freeze([0, 300])
/** Supported maximum terrain slope range in degrees. */
export const APP_SNOW_MAX_SLOPE_RANGE_DEG = Object.freeze([5, 75])
/** Supported snow brightness range in percent of the neutral appearance. */
export const APP_SNOW_LIGHT_RANGE_PERCENT = Object.freeze([50, 250])
/** Supported snow relief-shadow strength range in percent of the neutral appearance. */
export const APP_SNOW_SHADOW_RANGE_PERCENT = Object.freeze([0, 500])
/** Snow depth adjustment step in centimetres. */
export const APP_SNOW_DEPTH_STEP_CM = 1
/** Visual snow coverage adjustment step in percent. */
export const APP_SNOW_COVERAGE_STEP_PERCENT = 1
/** Snowline altitude adjustment step in metres. */
export const APP_SNOW_LINE_STEP_M = 50
/** Snowline transition height adjustment step in metres. */
export const APP_SNOW_TRANSITION_HEIGHT_STEP_M = 10
/** Maximum slope adjustment step in degrees. */
export const APP_SNOW_MAX_SLOPE_STEP_DEG = 1
/** Snow brightness adjustment step in percent. */
export const APP_SNOW_LIGHT_STEP_PERCENT = 1
/** Snow relief-shadow adjustment step in percent. */
export const APP_SNOW_SHADOW_STEP_PERCENT = 1

/** Default lower edge of the app fog band in metres. */
export const DEFAULT_APP_FOG_MIN_HEIGHT = 0
/** Default upper edge of the app fog band in metres. */
export const DEFAULT_APP_FOG_MAX_HEIGHT = 1000
/** Default opacity multiplier for the app fog effect. */
export const DEFAULT_APP_FOG_INTENSITY = 0.55
/** Default blend from white toward grey for the app fog tint. */
export const DEFAULT_APP_FOG_SHADE = 0.5
/** Default amount of procedural fog gaps closed by the cloud continuity control. */
export const DEFAULT_APP_FOG_CONTINUITY = 0
/** Width of each app fog altitude fade in metres. */
export const APP_FOG_TRANSITION_HEIGHT = 30
/** Supported length of the app fog edge fades in metres. */
export const APP_FOG_FADE_HEIGHT_RANGE_M = Object.freeze([0, 500])
/** Step size for app fog edge fade lengths in metres. */
export const APP_FOG_FADE_HEIGHT_STEP_M = 5
/** Minimum distance between the app fog altitude edges in metres. */
export const APP_FOG_MIN_BAND_HEIGHT = APP_FOG_TRANSITION_HEIGHT * 2
/** Supported fog altitude range in metres. */
export const APP_FOG_HEIGHT_RANGE_M = Object.freeze([0, 9000])
/** Fog altitude adjustment step in metres. */
export const APP_FOG_HEIGHT_STEP_M = 10
/** Fog blend and cloud continuity adjustment step. */
export const APP_FOG_BLEND_STEP = 0.05
/** Darkest neutral grey value used by the app fog tint. */
export const APP_FOG_GREY_LEVEL = 0.68
/** Maximum screen-space blur strength applied near the lower fog edge. */
export const APP_FOG_LOWER_BLUR_STRENGTH = 0.16
/** Minimum altitude variation in metres along the procedural cloud edge. */
export const APP_FOG_CLOUD_EDGE_MIN_AMPLITUDE = 18
/** Maximum altitude variation in metres along the procedural cloud edge. */
export const APP_FOG_CLOUD_EDGE_MAX_AMPLITUDE = 90
/** Cloud edge movement as a fraction of the fog band height. */
export const APP_FOG_CLOUD_EDGE_HEIGHT_RATIO = 0.12

/** Default application-wide weather settings. */
export const DEFAULT_APP_WEATHER_SETTINGS = Object.freeze({
    snow: Object.freeze({
        enabled: false,
        depthCm: DEFAULT_APP_SNOW_DEPTH_CM,
        snowLineM: DEFAULT_APP_SNOW_LINE_M,
        transitionHeightM: DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
        maxSlopeDeg: DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
        lightPercent: DEFAULT_APP_SNOW_LIGHT_PERCENT,
        shadowPercent: DEFAULT_APP_SNOW_SHADOW_PERCENT,
    }),
    fog: Object.freeze({
        enabled: false,
        minHeight: DEFAULT_APP_FOG_MIN_HEIGHT,
        maxHeight: DEFAULT_APP_FOG_MAX_HEIGHT,
        intensity: DEFAULT_APP_FOG_INTENSITY,
        shade: DEFAULT_APP_FOG_SHADE,
        continuity: DEFAULT_APP_FOG_CONTINUITY,
        bottomFadeHeight: APP_FOG_TRANSITION_HEIGHT,
        topFadeHeight: APP_FOG_TRANSITION_HEIGHT,
    }),
    reliefShadows: Object.freeze({
        enabled: true,
        intensityPercent: DEFAULT_APP_RELIEF_SHADOW_INTENSITY_PERCENT,
    }),
    cloud: DEFAULT_APP_CLOUD_SETTINGS,
})

/** Clamp a persisted numeric value and fall back when it is missing or invalid. */
const normalizeWeatherNumber = (value, fallback, minimum, maximum) => {
    const number = value !== null && value !== undefined && value !== '' ? Number(value) : fallback
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback
}

/** Normalize app-wide terrain relief shadow controls and their stored values. */
export const normalizeAppReliefShadowSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const [minimum, maximum] = APP_RELIEF_SHADOW_INTENSITY_RANGE_PERCENT

    return {
        enabled: source.enabled !== false,
        intensityPercent: Math.round(normalizeWeatherNumber(
            source.intensityPercent,
            DEFAULT_APP_RELIEF_SHADOW_INTENSITY_PERCENT,
            minimum,
            maximum,
        )),
    }
}

/** Convert the internal coverage attenuation value to the visible coverage percentage. */
export const snowDepthCmToCoveragePercent = depthCm => {
    const depth = normalizeWeatherNumber(depthCm, DEFAULT_APP_SNOW_DEPTH_CM, ...APP_SNOW_DEPTH_RANGE_CM)
    return Math.round((1 - Math.exp(-depth / 8)) * 100)
}

/** Convert a visible coverage percentage to the legacy shader attenuation value. */
export const snowCoveragePercentToDepthCm = coveragePercent => {
    const coverage = normalizeWeatherNumber(coveragePercent, 100, 0, 100)
    if (coverage >= 100) {
        return APP_SNOW_DEPTH_RANGE_CM[1]
    }
    if (coverage <= 0) {
        return APP_SNOW_DEPTH_RANGE_CM[0]
    }

    return Math.min(APP_SNOW_DEPTH_RANGE_CM[1], -8 * Math.log1p(-coverage / 100))
}

/** Normalize app-wide snow controls and their stored values. */
export const normalizeAppSnowSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const [minimumDepth, maximumDepth] = APP_SNOW_DEPTH_RANGE_CM
    const [minimumHeight, maximumHeight] = APP_SNOW_LINE_RANGE_M
    const [minimumTransitionHeight, maximumTransitionHeight] = APP_SNOW_TRANSITION_HEIGHT_RANGE_M
    const [minimumSlope, maximumSlope] = APP_SNOW_MAX_SLOPE_RANGE_DEG
    const [minimumLight, maximumLight] = APP_SNOW_LIGHT_RANGE_PERCENT
    const [minimumShadow, maximumShadow] = APP_SNOW_SHADOW_RANGE_PERCENT

    return {
        enabled: source.enabled === true,
        depthCm: normalizeWeatherNumber(source.depthCm, DEFAULT_APP_SNOW_DEPTH_CM, minimumDepth, maximumDepth),
        snowLineM: normalizeWeatherNumber(
            source.snowLineM ?? source.height,
            DEFAULT_APP_SNOW_LINE_M,
            minimumHeight,
            maximumHeight,
        ),
        transitionHeightM: normalizeWeatherNumber(
            source.transitionHeightM,
            DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
            minimumTransitionHeight,
            maximumTransitionHeight,
        ),
        maxSlopeDeg: normalizeWeatherNumber(
            source.maxSlopeDeg,
            DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
            minimumSlope,
            maximumSlope,
        ),
        lightPercent: normalizeWeatherNumber(
            source.lightPercent,
            DEFAULT_APP_SNOW_LIGHT_PERCENT,
            minimumLight,
            maximumLight,
        ),
        shadowPercent: normalizeWeatherNumber(
            source.shadowPercent,
            DEFAULT_APP_SNOW_SHADOW_PERCENT,
            minimumShadow,
            maximumShadow,
        ),
    }
}

/** Normalize app-wide fog altitude, intensity, tint, and continuity settings. */
export const normalizeAppFogSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const [minimumHeight, maximumHeight] = APP_FOG_HEIGHT_RANGE_M
    const minHeight = Math.min(
        maximumHeight - APP_FOG_MIN_BAND_HEIGHT,
        Math.max(
            minimumHeight,
            normalizeWeatherNumber(source.minHeight, DEFAULT_APP_FOG_MIN_HEIGHT, minimumHeight, maximumHeight),
        ),
    )
    const maxHeight = Math.min(
        maximumHeight,
        Math.max(
            minHeight + APP_FOG_MIN_BAND_HEIGHT,
            normalizeWeatherNumber(
                source.maxHeight,
                Math.max(DEFAULT_APP_FOG_MAX_HEIGHT, minHeight + APP_FOG_MIN_BAND_HEIGHT),
                minimumHeight,
                maximumHeight,
            ),
        ),
    )
    const bandHeight = maxHeight - minHeight
    const bottomFadeHeight = normalizeWeatherNumber(
        source.bottomFadeHeight,
        APP_FOG_TRANSITION_HEIGHT,
        APP_FOG_FADE_HEIGHT_RANGE_M[0],
        Math.min(APP_FOG_FADE_HEIGHT_RANGE_M[1], bandHeight),
    )
    const effectiveBottomFadeHeight = minHeight > 100 ? bottomFadeHeight : 0
    const maximumTopFadeHeight = Math.min(
        APP_FOG_FADE_HEIGHT_RANGE_M[1],
        Math.max(0, bandHeight - effectiveBottomFadeHeight),
    )

    return {
        enabled: source.enabled === true,
        minHeight,
        maxHeight,
        intensity: normalizeWeatherNumber(source.intensity, DEFAULT_APP_FOG_INTENSITY, 0, 1),
        shade: normalizeWeatherNumber(source.shade, DEFAULT_APP_FOG_SHADE, 0, 1),
        continuity: normalizeWeatherNumber(source.continuity, DEFAULT_APP_FOG_CONTINUITY, 0, 1),
        bottomFadeHeight,
        topFadeHeight: normalizeWeatherNumber(
            source.topFadeHeight,
            APP_FOG_TRANSITION_HEIGHT,
            APP_FOG_FADE_HEIGHT_RANGE_M[0],
            maximumTopFadeHeight,
        ),
    }
}

/** Return fade slider limits that keep both transitions inside the current fog band. */
export const getAppFogFadeLimits = settings => {
    const fog = normalizeAppFogSettings(settings)
    const bandHeight = fog.maxHeight - fog.minHeight
    const effectiveBottomFadeHeight = fog.minHeight > 100 ? fog.bottomFadeHeight : 0

    return {
        bottomFadeHeight: Math.min(
            APP_FOG_FADE_HEIGHT_RANGE_M[1],
            Math.max(0, bandHeight - fog.topFadeHeight),
        ),
        topFadeHeight: Math.min(
            APP_FOG_FADE_HEIGHT_RANGE_M[1],
            Math.max(0, bandHeight - effectiveBottomFadeHeight),
        ),
    }
}

/** Normalize the complete application weather preference tree and cloud exclusivity. */
export const normalizeAppWeatherSettings = settings => {
    const cloud = normalizeAppCloudSettings(settings?.cloud)
    const fog = normalizeAppFogSettings(settings?.fog)

    return {
        snow: normalizeAppSnowSettings(settings?.snow),
        fog: {...fog, enabled: fog.enabled && !cloud.enabled},
        reliefShadows: normalizeAppReliefShadowSettings(settings?.reliefShadows),
        cloud,
    }
}
