/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: AppFogSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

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
/** Default width of each app fog altitude fade in metres. */
export const APP_FOG_TRANSITION_HEIGHT = 30
/** Minimum distance between the app fog altitude edges in metres. */
export const APP_FOG_MIN_BAND_HEIGHT = APP_FOG_TRANSITION_HEIGHT * 2
/** Supported fog altitude range in metres. */
export const APP_FOG_HEIGHT_RANGE_M = Object.freeze([0, 9000])
/** Fog altitude adjustment step in metres. */
export const APP_FOG_HEIGHT_STEP_M = 10
/** Fog blend and cloud continuity adjustment step. */
export const APP_FOG_BLEND_STEP = 0.05
/** Supported length of the app fog edge fades in metres. */
export const APP_FOG_FADE_HEIGHT_RANGE_M = Object.freeze([0, 500])
/** Step size for app fog edge fade lengths in metres. */
export const APP_FOG_FADE_HEIGHT_STEP_M = 5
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

/** Clamp a persisted numeric value and fall back when it is missing or invalid. */
const normalizeFogNumber = (value, fallback, minimum, maximum) => {
    const number = value !== null && value !== undefined && value !== '' ? Number(value) : fallback
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback
}

/** Normalize app-wide fog altitude, intensity, tint, continuity, and fade settings. */
export const normalizeAppFogSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const [minimumHeight, maximumHeight] = APP_FOG_HEIGHT_RANGE_M
    const minHeight = Math.min(
        maximumHeight - APP_FOG_MIN_BAND_HEIGHT,
        Math.max(
            minimumHeight,
            normalizeFogNumber(source.minHeight, DEFAULT_APP_FOG_MIN_HEIGHT, minimumHeight, maximumHeight),
        ),
    )
    const maxHeight = Math.min(
        maximumHeight,
        Math.max(
            minHeight + APP_FOG_MIN_BAND_HEIGHT,
            normalizeFogNumber(
                source.maxHeight,
                Math.max(DEFAULT_APP_FOG_MAX_HEIGHT, minHeight + APP_FOG_MIN_BAND_HEIGHT),
                minimumHeight,
                maximumHeight,
            ),
        ),
    )
    const bandHeight = maxHeight - minHeight
    const bottomFadeHeight = normalizeFogNumber(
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
        intensity: normalizeFogNumber(source.intensity, DEFAULT_APP_FOG_INTENSITY, 0, 1),
        shade: normalizeFogNumber(source.shade, DEFAULT_APP_FOG_SHADE, 0, 1),
        continuity: normalizeFogNumber(source.continuity, DEFAULT_APP_FOG_CONTINUITY, 0, 1),
        bottomFadeHeight,
        topFadeHeight: normalizeFogNumber(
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
