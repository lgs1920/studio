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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { makeCloudScene, normalizeCloudState, solarSettings } from './clouds/CloudState'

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
    daylightEnabled: defaultCloudState.daylightEnabled,
    sunEffectMode: defaultCloudState.sunEffectMode,
    nightViewEnabled: defaultCloudState.nightViewEnabled,
    auroraEnabled: defaultCloudState.auroraEnabled,
    ...solarSettings(defaultCloudState),
    sunsetTone: defaultCloudState.sunsetTone,
    iridescence: defaultCloudState.iridescence,
    auroraColor: defaultCloudState.auroraColor,
    auroraIntensity: defaultCloudState.auroraIntensity,
    auroraLayerCount: defaultCloudState.auroraLayerCount,
    moonIntensity: defaultCloudState.moonIntensity,
    moonPhase: defaultCloudState.moonPhase,
    sceneBrightness: defaultCloudState.sceneBrightness,
})

/** Normalize app-level cloud settings and omit simulator-only camera metadata. */
export const normalizeAppCloudSettings = settings => {
    const source = settings && typeof settings === 'object' ? settings : {}
    const normalized = normalizeCloudState({
        ...source,
        scene: source.scene ?? DEFAULT_APP_CLOUD_SETTINGS.scene,
    })
    const nightViewEnabled = normalized.nightViewEnabled
    const daylightEnabled = normalized.daylightEnabled && !nightViewEnabled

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
        daylightEnabled,
        sunEffectMode: normalized.sunEffectMode,
        nightViewEnabled,
        auroraEnabled: normalized.auroraEnabled,
        ...solarSettings(normalized),
        sunsetTone: normalized.sunsetTone,
        iridescence: normalized.iridescence,
        auroraColor: normalized.auroraColor,
        auroraIntensity: normalized.auroraIntensity,
        auroraLayerCount: normalized.auroraLayerCount,
        moonIntensity: normalized.moonIntensity,
        moonPhase: normalized.moonPhase,
        sceneBrightness: normalized.sceneBrightness,
    }
}
