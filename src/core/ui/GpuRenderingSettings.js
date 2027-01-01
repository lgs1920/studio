/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: GpuRenderingSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

/** Default persistent map rendering preferences. */
export const GPU_RENDERING_DEFAULTS = Object.freeze({
    mapResolutionScale: 2,
    reduceMapResolutionDuringOrbit: false,
    terrainQuality: 'medium',
    terrainQualityDuringContinuousCameraMotion: 'low',
    reduceMsaaDuringContinuousCameraMotion: true,
    disableShadowsDuringContinuousCameraMotion: true,
})

/** Supported terrain quality levels ordered from least to most detail. */
export const TERRAIN_QUALITY_LEVELS = Object.freeze([
    Object.freeze({value: 'low', label: 'Low', maximumScreenSpaceError: 8}),
    Object.freeze({value: 'medium', label: 'Medium', maximumScreenSpaceError: 2}),
    Object.freeze({value: 'high', label: 'High', maximumScreenSpaceError: 1}),
])

/** Normalize the persisted GPU preferences and fall back safely for old or invalid data. */
export const normalizeGpuRenderingSettings = settings => {
    const rawScale = settings?.mapResolutionScale
    const numericScale = rawScale === null || rawScale === undefined ? NaN : Number(rawScale)
    const mapResolutionScale = Number.isFinite(numericScale)
        ? Math.max(1, Math.min(2, Math.round(numericScale)))
        : GPU_RENDERING_DEFAULTS.mapResolutionScale
    const terrainQuality = TERRAIN_QUALITY_LEVELS.some(level => level.value === settings?.terrainQuality)
        ? settings.terrainQuality
        : GPU_RENDERING_DEFAULTS.terrainQuality
    const terrainQualityDuringContinuousCameraMotion = TERRAIN_QUALITY_LEVELS.some(
        level => level.value === settings?.terrainQualityDuringContinuousCameraMotion,
    )
        ? settings.terrainQualityDuringContinuousCameraMotion
        : GPU_RENDERING_DEFAULTS.terrainQualityDuringContinuousCameraMotion

    return {
        mapResolutionScale,
        reduceMapResolutionDuringOrbit: settings?.reduceMapResolutionDuringOrbit === true,
        terrainQuality,
        terrainQualityDuringContinuousCameraMotion,
        reduceMsaaDuringContinuousCameraMotion: typeof settings?.reduceMsaaDuringContinuousCameraMotion === 'boolean'
            ? settings.reduceMsaaDuringContinuousCameraMotion
            : GPU_RENDERING_DEFAULTS.reduceMsaaDuringContinuousCameraMotion,
        disableShadowsDuringContinuousCameraMotion: typeof settings?.disableShadowsDuringContinuousCameraMotion === 'boolean'
            ? settings.disableShadowsDuringContinuousCameraMotion
            : GPU_RENDERING_DEFAULTS.disableShadowsDuringContinuousCameraMotion,
    }
}

/** Normalize and format the map render scale for slider tooltips and screen readers. */
export const formatMapResolutionScale = value => {
    const mapResolutionScale = normalizeGpuRenderingSettings({mapResolutionScale: value}).mapResolutionScale
    return mapResolutionScale === 1 ? 'Low' : 'Standard'
}

/** Convert a terrain quality value to its slider position. */
export const terrainQualityToSliderPosition = quality => {
    const index = TERRAIN_QUALITY_LEVELS.findIndex(level => level.value === quality)
    return index < 0 ? 1 : index
}

/** Convert a slider position to a supported terrain quality value. */
export const terrainQualityFromSliderPosition = position => {
    const numericPosition = Number(position)
    if (!Number.isFinite(numericPosition)) {
        return GPU_RENDERING_DEFAULTS.terrainQuality
    }
    const index = Math.max(0, Math.min(TERRAIN_QUALITY_LEVELS.length - 1, Math.round(numericPosition)))
    return TERRAIN_QUALITY_LEVELS[index].value
}

/** Format a terrain quality slider position for its tooltip and accessible value. */
export const formatTerrainQuality = position => {
    const quality = terrainQualityFromSliderPosition(position)
    return TERRAIN_QUALITY_LEVELS.find(level => level.value === quality)?.label ?? 'Medium'
}

/** Return the Cesium terrain error threshold for a supported quality level. */
export const terrainMaximumScreenSpaceError = quality => {
    const normalizedQuality = normalizeGpuRenderingSettings({terrainQuality: quality}).terrainQuality
    return TERRAIN_QUALITY_LEVELS.find(level => level.value === normalizedQuality).maximumScreenSpaceError
}
