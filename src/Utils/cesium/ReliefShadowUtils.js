/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReliefShadowUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-31
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {ShadowMode} from 'cesium'
import {normalizeAppReliefShadowSettings} from '@Core/ui/AppWeatherSettings'

/** Maximum shadow-map darkness exposed by the relief-shadow intensity slider. */
const MAX_RELIEF_SHADOW_DARKNESS = 0.7
/** Maximum native terrain-lighting contrast exposed by the relief-shadow slider. */
const MAX_RELIEF_TERRAIN_LIGHTING_STRENGTH = 0.35
/** Default Cesium terrain Lambert multiplier used at full lighting strength. */
const DEFAULT_TERRAIN_LAMBERT_DIFFUSE_MULTIPLIER = 0.9
/** Default Cesium minimum terrain illumination used at full lighting strength. */
const DEFAULT_TERRAIN_VERTEX_SHADOW_DARKNESS = 0.3

/** Apply app-wide terrain shadow visibility, terrain lighting, and strength to one Cesium scene. */
export const applyAppReliefShadowSettings = (scene, settings) => {
    if (!scene?.globe) {
        return false
    }

    const normalized = normalizeAppReliefShadowSettings(settings)
    const intensity = normalized.intensityPercent / 100
    const lightingStrength = normalized.enabled ? intensity * MAX_RELIEF_TERRAIN_LIGHTING_STRENGTH : 0
    const reliefShadowsEnabled = normalized.enabled && intensity > 0
    const hasTerrainNormals = scene.globe.terrainProvider?.hasVertexNormals !== false
    scene.globe.shadows = reliefShadowsEnabled ? ShadowMode.ENABLED : ShadowMode.DISABLED
    // Cesium's boolean lighting switch needs scaled shader values to avoid a full-strength jump at 1%.
    scene.globe.enableLighting = normalized.enabled && hasTerrainNormals
    scene.globe.lambertDiffuseMultiplier = DEFAULT_TERRAIN_LAMBERT_DIFFUSE_MULTIPLIER * lightingStrength
    scene.globe.vertexShadowDarkness = 1 - (1 - DEFAULT_TERRAIN_VERTEX_SHADOW_DARKNESS) * lightingStrength
    if (scene.shadowMap) {
        const map = scene.shadowMap
        // Cesium uses darkness as the minimum visibility retained inside a shadow.
        map.darkness = 1 - normalized.intensityPercent / 100 * MAX_RELIEF_SHADOW_DARKNESS
        map.enabled = reliefShadowsEnabled
        // Preserve the selected contrast at grazing solar angles.
        map.fadingEnabled = !map.enabled
        if (map.enabled) {
            // Include distant ridgelines beyond Cesium's default 5 km cutoff.
            map.maximumDistance = Math.max(map.maximumDistance ?? 0, 30000)
        }
    }
    scene.requestRender?.()
    return true
}
