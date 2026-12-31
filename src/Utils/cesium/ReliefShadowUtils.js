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
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ShadowMode} from 'cesium'
import {normalizeAppReliefShadowSettings} from '@Core/ui/AppWeatherSettings'

/** Maximum shadow-map darkness exposed by the relief-shadow intensity slider. */
const MAX_RELIEF_SHADOW_DARKNESS = 0.2

/** Apply app-wide terrain shadow visibility, terrain lighting, and strength to one Cesium scene. */
export const applyAppReliefShadowSettings = (scene, settings) => {
    if (!scene?.globe) {
        return false
    }

    const normalized = normalizeAppReliefShadowSettings(settings)
    scene.globe.shadows = normalized.enabled ? ShadowMode.ENABLED : ShadowMode.DISABLED
    scene.globe.enableLighting = normalized.enabled
    if (scene.shadowMap) {
        const map = scene.shadowMap
        // Cesium uses darkness as the minimum remaining light in shadow.
        map.darkness = 1 - normalized.intensityPercent / 100 * MAX_RELIEF_SHADOW_DARKNESS
        map.enabled = normalized.enabled && normalized.intensityPercent > 0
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
