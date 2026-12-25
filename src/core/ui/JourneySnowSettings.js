/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

export const DEFAULT_JOURNEY_SNOW_HEIGHT = 1000
export const JOURNEY_SNOW_TRANSITION_HEIGHT = 100
export const JOURNEY_SNOW_MIN_DETAIL_LUMINANCE = 0.72
export const JOURNEY_SNOW_DETAIL_TINT_STRENGTH = 0.22
export const JOURNEY_SNOW_MIN_HEIGHT = 0
export const JOURNEY_SNOW_MAX_HEIGHT = 9000
export const JOURNEY_SNOW_HEIGHT_STEP = 50

/**
 * Normalize the per-Journey snow switch and its snowline altitude.
 *
 * @param {Object|null|undefined} settings - Raw Journey snow settings.
 * @returns {{enabled: boolean, height: number}} Safe settings for the UI and renderer.
 */
export const normalizeJourneySnowSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const rawHeight = source.height
    const numericHeight = rawHeight !== null && rawHeight !== undefined && rawHeight !== ''
        ? Number(rawHeight)
        : DEFAULT_JOURNEY_SNOW_HEIGHT

    return {
        enabled: source.enabled === true,
        height: Number.isFinite(numericHeight)
            ? Math.min(JOURNEY_SNOW_MAX_HEIGHT, Math.max(JOURNEY_SNOW_MIN_HEIGHT, numericHeight))
            : DEFAULT_JOURNEY_SNOW_HEIGHT,
    }
}
