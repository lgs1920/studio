/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyFogLayer.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { createJourneyFogStage, updateJourneyFogStage } from '@Core/ui/JourneyFogRenderer'
import { createJourneyFogLightingStateProvider } from '@Core/ui/JourneyFogLighting'
import {
    APP_FOG_TRANSITION_HEIGHT, DEFAULT_APP_FOG_CONTINUITY, DEFAULT_APP_FOG_INTENSITY, DEFAULT_APP_FOG_MAX_HEIGHT,
    DEFAULT_APP_FOG_MIN_HEIGHT, DEFAULT_APP_FOG_SHADE,
    normalizeAppFogSettings,
} from '@Core/ui/AppFogSettings'
import { subscribeJourneyFogPreview } from '@Core/ui/JourneyFogPreview'
import { useProxyValue } from '@Utils/ValtioUtils'
import { useEffect, useRef } from 'react'

/** Apply application-wide altitude-bounded fog and lower-band blur. */
export const JourneyFogLayer = () => {
    const weatherStore = lgs.settings.ui.weather
    const enabled = useProxyValue(
        weatherStore,
        weather => weather?.fog?.enabled === true && weather?.cloud?.enabled !== true,
        false,
    )
    const minHeight = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).minHeight,
        DEFAULT_APP_FOG_MIN_HEIGHT,
    )
    const maxHeight = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).maxHeight,
        DEFAULT_APP_FOG_MAX_HEIGHT,
    )
    const intensity = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).intensity,
        DEFAULT_APP_FOG_INTENSITY,
    )
    const shade = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).shade,
        DEFAULT_APP_FOG_SHADE,
    )
    const continuity = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).continuity,
        DEFAULT_APP_FOG_CONTINUITY,
    )
    const bottomFadeHeight = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).bottomFadeHeight,
        APP_FOG_TRANSITION_HEIGHT,
    )
    const topFadeHeight = useProxyValue(
        weatherStore,
        weather => normalizeAppFogSettings(weather?.fog).topFadeHeight,
        APP_FOG_TRANSITION_HEIGHT,
    )
    const fogStage = useRef(null)
    const fogLightingState = useRef(null)
    if (!fogLightingState.current) {
        fogLightingState.current = createJourneyFogLightingStateProvider()
    }

    useEffect(() => {
        const scene = lgs.scene
        const stageCollection = scene?.postProcessStages
        if (!enabled || !stageCollection || scene?.isDestroyed?.() === true) {
            return undefined
        }

        const settings = normalizeAppFogSettings(lgs.settings.ui.weather?.fog)
        const stage = createJourneyFogStage(settings, fogLightingState.current)
        stageCollection.add(stage)
        fogStage.current = stage
        const removeFogPreviewListener = subscribeJourneyFogPreview(preview => {
            const nextSettings = preview ?? normalizeAppFogSettings(globalThis.lgs?.settings?.ui?.weather?.fog)
            if (updateJourneyFogStage(stage, nextSettings)) {
                scene.requestRender()
            }
        })
        scene.requestRender()

        return () => {
            removeFogPreviewListener()
            if (scene.isDestroyed?.() !== true) {
                stageCollection.remove(stage)
                scene.requestRender()
            }
            if (fogStage.current === stage) {
                fogStage.current = null
            }
        }
    }, [enabled])

    useEffect(() => {
        const settings = normalizeAppFogSettings(lgs.settings.ui.weather?.fog)
        updateJourneyFogStage(fogStage.current, settings)
        lgs.scene?.requestRender()
    }, [bottomFadeHeight, continuity, enabled, intensity, maxHeight, minHeight, shade, topFadeHeight])

    return null
}
