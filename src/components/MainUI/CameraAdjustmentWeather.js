/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentWeather.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import * as Cesium from 'cesium'
import {DEFAULT_APP_WEATHER_SETTINGS, normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
import {createJourneyFogStage, updateJourneyFogStage} from '@Core/ui/JourneyFogRenderer'
import {subscribeJourneyFogPreview} from '@Core/ui/JourneyFogPreview'
import {createJourneySnowFilterController, subscribeJourneySnowPreview} from '@Core/ui/JourneySnowFilter'

/** Create the snow controller with the Cesium module used by this preview. */
const createCameraAdjustmentSnowController = options => createJourneySnowFilterController({Cesium, ...options})

/** Resolve the stable snow-detail origin used by the interactive scene. */
const resolveCameraAdjustmentSnowOrigin = source => {
    const position = source?.camera?.positionCartographic
    if (!Number.isFinite(position?.longitude) || !Number.isFinite(position?.latitude)) {
        return {longitude: 0, latitude: 0}
    }

    return {
        longitude: Cesium.Math.toDegrees(position.longitude),
        latitude: Cesium.Math.toDegrees(position.latitude),
    }
}

/**
 * Own the snow and fog effects for one isolated camera-adjustment preview scene.
 *
 * @param {Object} options - Preview weather dependencies.
 * @param {Object} options.scene - The isolated Cesium scene receiving the effects.
 * @param {Object} [options.source] - The interactive scene used for the snow-detail origin.
 * @param {Object} [options.initialSettings] - Initial application weather settings.
 * @param {Function} [options.createSnowController] - Factory for a scene-owned snow controller.
 * @param {Function} [options.createFogStage] - Factory for the custom fog post-process stage.
 * @param {Function} [options.updateFogStage] - Updater for an existing fog post-process stage.
 * @returns {{setSettings: Function, destroy: Function}} Weather update and teardown methods.
 */
export const createCameraAdjustmentWeather = ({
    scene,
    source,
    initialSettings,
    createSnowController = createCameraAdjustmentSnowController,
    createFogStage = createJourneyFogStage,
    updateFogStage = updateJourneyFogStage,
} = {}) => {
    const stageCollection = scene?.postProcessStages
    const snowOrigin = resolveCameraAdjustmentSnowOrigin(source)
    let snowController = null
    let fogStage = null
    let destroyed = false
    let committedSettings = normalizeAppWeatherSettings(
        initialSettings ?? globalThis.lgs?.settings?.ui?.weather ?? DEFAULT_APP_WEATHER_SETTINGS,
    )
    let snowPreview = null
    let fogPreview = null

    /** Clear a temporary value after its normalized value reaches persisted settings. */
    const matchesSettings = (preview, settings) => Boolean(
        preview
        && Object.keys(settings).every(key => preview[key] === settings[key]),
    )

    /** Apply the latest committed values plus any live settings gesture. */
    const applySettings = () => {
        if (destroyed || scene?.isDestroyed?.() === true) {
            return false
        }

        const normalized = normalizeAppWeatherSettings({
            ...committedSettings,
            snow: snowPreview ?? committedSettings.snow,
            fog: fogPreview ?? committedSettings.fog,
        })
        if (normalized.snow.enabled && !snowController && scene?.globe && scene?.primitives) {
            snowController = createSnowController({scene, origin: snowOrigin})
        }
        snowController?.setSettings(normalized.snow)

        if (normalized.fog.enabled && typeof stageCollection?.add === 'function') {
            if (!fogStage) {
                fogStage = createFogStage(normalized.fog)
                stageCollection.add(fogStage)
            }
            else {
                updateFogStage(fogStage, normalized.fog)
            }
        }
        else if (fogStage) {
            const stage = fogStage
            fogStage = null
            stageCollection?.remove?.(stage)
        }

        scene?.requestRender?.()
        return true
    }

    /** Apply normalized application weather to resources owned by this scene. */
    const setSettings = settings => {
        if (destroyed) {
            return false
        }

        committedSettings = normalizeAppWeatherSettings(settings)
        if (matchesSettings(snowPreview, committedSettings.snow)) {
            snowPreview = null
        }
        if (matchesSettings(fogPreview, committedSettings.fog)) {
            fogPreview = null
        }
        return applySettings()
    }

    const removeSnowPreviewListener = subscribeJourneySnowPreview?.(preview => {
        snowPreview = preview ? normalizeAppWeatherSettings({snow: preview}).snow : null
        applySettings()
    }) ?? (() => {})
    const removeFogPreviewListener = subscribeJourneyFogPreview?.(preview => {
        fogPreview = preview ? normalizeAppWeatherSettings({fog: preview}).fog : null
        applySettings()
    }) ?? (() => {})

    /** Remove preview-owned GPU effects and release their scene listeners. */
    const destroy = () => {
        if (destroyed) {
            return
        }
        destroyed = true
        removeSnowPreviewListener()
        removeFogPreviewListener()

        const stage = fogStage
        fogStage = null
        if (stage && scene?.isDestroyed?.() !== true) {
            stageCollection?.remove?.(stage)
        }

        const controller = snowController
        snowController = null
        controller?.destroy?.()

        if (scene?.isDestroyed?.() !== true) {
            scene?.requestRender?.()
        }
    }

    applySettings()

    return {setSettings, destroy}
}
