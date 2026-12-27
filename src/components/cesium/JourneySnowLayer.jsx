/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowLayer.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    DEFAULT_APP_SNOW_DEPTH_CM, DEFAULT_APP_SNOW_LINE_M, DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
    DEFAULT_APP_SNOW_LIGHT_PERCENT, DEFAULT_APP_SNOW_SHADOW_PERCENT,
    DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M, normalizeAppSnowSettings,
} from '@Core/ui/AppWeatherSettings'
import {
    createJourneySnowFilterController, subscribeJourneySnowPreview,
} from '@Core/ui/JourneySnowFilter'
import { useProxyValue } from '@Utils/ValtioUtils'
import * as Cesium from 'cesium'
import { useEffect, useRef } from 'react'

/** Use the active camera location as the stable local origin for snow detail. */
const getSnowOrigin = scene => {
    const position = scene?.camera?.positionCartographic
    if (!Number.isFinite(position?.longitude) || !Number.isFinite(position?.latitude)) {
        return {longitude: 0, latitude: 0}
    }

    return {
        longitude: Cesium.Math.toDegrees(position.longitude),
        latitude: Cesium.Math.toDegrees(position.latitude),
    }
}

/** Apply application-wide snow settings to globe terrain and model-backed 3D tiles. */
export const JourneySnowLayer = () => {
    const weatherStore = lgs.settings.ui.weather
    const enabled = useProxyValue(weatherStore, weather => weather?.snow?.enabled === true, false)
    const depthCm = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).depthCm,
        DEFAULT_APP_SNOW_DEPTH_CM,
    )
    const snowLineM = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).snowLineM,
        DEFAULT_APP_SNOW_LINE_M,
    )
    const transitionHeightM = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).transitionHeightM,
        DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
    )
    const maxSlopeDeg = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).maxSlopeDeg,
        DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
    )
    const lightPercent = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).lightPercent,
        DEFAULT_APP_SNOW_LIGHT_PERCENT,
    )
    const shadowPercent = useProxyValue(
        weatherStore,
        weather => normalizeAppSnowSettings(weather?.snow).shadowPercent,
        DEFAULT_APP_SNOW_SHADOW_PERCENT,
    )
    const controller = useRef(null)

    useEffect(() => {
        const scene = lgs.scene
        if (!scene || scene.isDestroyed?.() === true || !scene.globe || !scene.primitives) {
            return undefined
        }

        const nextController = createJourneySnowFilterController({
            Cesium,
            scene,
            origin: getSnowOrigin(scene),
        })
        controller.current = nextController
        const removeSnowPreviewListener = subscribeJourneySnowPreview(preview => {
            nextController.setSettings(preview ?? normalizeAppSnowSettings(globalThis.lgs?.settings?.ui?.weather?.snow))
        })

        return () => {
            removeSnowPreviewListener()
            if (controller.current === nextController) {
                controller.current = null
            }
            nextController.destroy()
        }
    }, [])

    useEffect(() => {
        controller.current?.setSettings({
            enabled,
            depthCm,
            snowLineM,
            transitionHeightM,
            maxSlopeDeg,
            lightPercent,
            shadowPercent,
        })
    }, [depthCm, enabled, lightPercent, maxSlopeDeg, shadowPercent, snowLineM, transitionHeightM])

    return null
}
