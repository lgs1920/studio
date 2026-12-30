/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: AppCloudSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { makeCloudScene, normalizeCloudState } from './clouds/CloudState'

/** Default cloud preset used to seed app-level weather preferences. */
const defaultCloudState = makeCloudScene()

/** Default app-level cloud settings, with rendering disabled until enabled. */
export const DEFAULT_APP_CLOUD_SETTINGS = Object.freeze({
    enabled: false,
    lightEffectEnabled: false,
    scene: defaultCloudState.scene,
    layers: Object.freeze(defaultCloudState.layers.map(layer => Object.freeze(layer))),
    quality: defaultCloudState.quality,
    shadows: defaultCloudState.shadows,
    playing: defaultCloudState.playing,
    speed: defaultCloudState.speed,
    sunAzimuth: defaultCloudState.sunAzimuth,
    sunElevation: defaultCloudState.sunElevation,
    sunsetWarmth: defaultCloudState.sunsetWarmth,
    sunsetTone: defaultCloudState.sunsetTone,
    iridescence: defaultCloudState.iridescence,
    auroraIntensity: defaultCloudState.auroraIntensity,
    auroraColor: defaultCloudState.auroraColor,
    auroraLayerCount: defaultCloudState.auroraLayerCount,
})

/** Normalize app-level cloud settings and omit simulator-only camera metadata. */
export const normalizeAppCloudSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const normalized = normalizeCloudState({
        ...source,
        scene: source.scene ?? DEFAULT_APP_CLOUD_SETTINGS.scene,
    })

    return {
        enabled: source.enabled === true,
        lightEffectEnabled: typeof source.lightEffectEnabled === 'boolean'
            ? source.lightEffectEnabled
            : source.enabled === true,
        scene: normalized.scene,
        layers: normalized.layers,
        quality: normalized.quality,
        shadows: normalized.shadows,
        playing: normalized.playing,
        speed: normalized.speed,
        sunAzimuth: normalized.sunAzimuth,
        sunElevation: normalized.sunElevation,
        sunsetWarmth: normalized.sunsetWarmth,
        sunsetTone: normalized.sunsetTone,
        iridescence: normalized.iridescence,
        auroraIntensity: normalized.auroraIntensity,
        auroraColor: normalized.auroraColor,
        auroraLayerCount: normalized.auroraLayerCount,
    }
}
