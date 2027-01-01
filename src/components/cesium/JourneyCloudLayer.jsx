/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyCloudLayer.jsx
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

import { CesiumClouds } from '@Core/ui/clouds/CesiumClouds'
import { normalizeAppWeatherSettings } from '@Core/ui/AppWeatherSettings'
import { normalizeJourneyReplayNightSettings } from '@Core/ui/replay/JourneyReplayProgressionStyle'
import { subscribeJourneyCloudPreview } from '@Core/ui/JourneyCloudPreview'
import { makeCloudScene, resolveCloudRenderState } from '@Core/ui/clouds/CloudState'
import { resolveJourneySolarPosition } from '@Core/ui/clouds/SolarPosition'
import { useProxyValue } from '@Utils/ValtioUtils'
import * as Cesium from 'cesium'
import { useEffect, useMemo, useRef } from 'react'
import { useSnapshot } from 'valtio'

/** Read the active camera location for the cloud simulator's solar reference. */
const getCloudSunAnchor = viewer => {
    const position = viewer?.camera?.positionCartographic
    if (!Number.isFinite(position?.longitude) || !Number.isFinite(position?.latitude)) {
        return [0, 0]
    }

    return [Cesium.Math.toDegrees(position.longitude), Cesium.Math.toDegrees(position.latitude)]
}

/** Resolve the solar position using the latest Journey time and camera location. */
const getCloudSolarPosition = (viewer, inputs) => {
    const [longitude, latitude] = getCloudSunAnchor(viewer)
    return resolveJourneySolarPosition({...inputs, longitude, latitude})
}

/** Read the active Cesium clock time, falling back to the application clock. */
const getSceneTimestamp = viewer => {
    const currentTime = viewer?.clock?.currentTime
    if (!currentTime) {
        return Date.now()
    }

    const timestamp = Cesium.JulianDate.toDate(currentTime).getTime()
    return Number.isFinite(timestamp) ? timestamp : Date.now()
}

/** Apply app-level volumetric cloud settings to the active Cesium Viewer. */
export const JourneyCloudLayer = () => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const replay = useSnapshot(lgs.stores.replay)
    const solarPreview = useProxyValue(lgs.stores?.ui, ui => ui.weatherSolarPreview, null)
    const lightTestMode = useProxyValue(lgs.stores?.ui, ui => ui.weatherLightTestMode, null)
    const weatherSolarMode = useProxyValue(lgs.stores?.ui, ui => ui.weatherSolarMode, null)
    const storedSceneTimestamp = useProxyValue(lgs.stores?.ui, ui => ui.weatherSceneTimestamp, null)
    const journey = globalThis.lgs?.theJourney ?? null
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const journeyMetrics = useSnapshot(journey?.metrics ?? lgs.stores.main.components.journeyStats)
    const journeyDate = useMemo(() => journeySlug && journeyMetrics?.points
        ? journey?.getDate?.() ?? {}
        : {}, [journey, journeyMetrics?.points, journeySlug])
    const demo = new URLSearchParams(window.location.search).get('cloud-atlas')
    const scene = demo === '1' ? 'all' : demo === 'stratocumulus' ? demo : null
    const configuredCloud = scene
        ? {...makeCloudScene(scene), enabled: true}
        : normalizeAppWeatherSettings(weather).cloud
    const replayFrame = replay.dynamicFrameState
    const replayActive = Boolean(
        replayFrame?.active || replay.active || replay.playing || replay.paused || replay.clipSequenceActive,
    )
    const replaySample = replayFrame?.sample ?? replay.sample ?? replay.liveSample ?? null
    const replayProgress = replayFrame?.progress ?? replay.progress ?? null
    const nightReplay = normalizeJourneyReplayNightSettings(replay.nightReplay)
    const replayLightingMode = replayActive ? nightReplay.lightingMode : null
    const usesWeatherPreviewProfile = (
        solarPreview !== null && solarPreview?.mode !== 'none' && !replayActive
    ) || lightTestMode !== null
    const weatherTimePreview = solarPreview !== null && solarPreview?.mode !== 'none' && !replayActive
    const cloud = usesWeatherPreviewProfile
        && (weatherSolarMode === 'sunrise' || weatherSolarMode === 'sunset')
        ? {...configuredCloud, sunEffectMode: weatherSolarMode}
        : configuredCloud
    const enabled = cloud.enabled || cloud.lightEffectEnabled || lightTestMode !== null
    const usesSceneClock = solarPreview?.mode === 'none'
    const hasStoredSceneTimestamp = storedSceneTimestamp !== null && Number.isFinite(Number(storedSceneTimestamp))
    const sceneTimestamp = usesSceneClock && !replayActive
        ? (hasStoredSceneTimestamp ? Number(storedSceneTimestamp) : getSceneTimestamp(lgs.viewer))
        : null
    const previewTimestamp = usesSceneClock ? sceneTimestamp : solarPreview?.timestamp ?? null
    const solarInputs = useMemo(() => ({
        sample: replaySample,
        journeyDate: usesSceneClock && !replayActive ? null : journeyDate,
        replayActive,
        progress: replayProgress,
        departureTimestamp: nightReplay.departureTimestamp,
        previewTimestamp,
        previewOverridesReplay: lightTestMode !== null,
    }), [
        journeyDate,
        nightReplay.departureTimestamp,
        replayProgress,
        replayActive,
        replaySample,
        lightTestMode,
        previewTimestamp,
        usesSceneClock,
    ])
    const [longitude, latitude] = getCloudSunAnchor(lgs.viewer)
    const solarPosition = resolveJourneySolarPosition({...solarInputs, longitude, latitude})
    const solarSignature = JSON.stringify(solarPosition)
    const settingsSignature = JSON.stringify(cloud)
    const _cloudEngine = useRef(null)
    const _solarInputs = useRef(solarInputs)
    const _applySolarPosition = useRef(null)

    useEffect(() => {
        _solarInputs.current = solarInputs
    }, [solarInputs])

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const viewer = lgs.viewer
        if (!viewer || viewer.isDestroyed?.() === true || !viewer.scene?.postProcessStages) {
            return undefined
        }

        const settings = scene
            ? {...makeCloudScene(scene), enabled: true}
            : normalizeAppWeatherSettings(globalThis.lgs?.settings?.ui?.weather).cloud
        const engine = new CesiumClouds(Cesium, viewer, {
            state: resolveCloudRenderState(
                settings,
                getCloudSolarPosition(viewer, _solarInputs.current),
                replayLightingMode,
                lightTestMode,
                weatherTimePreview,
            ),
            sunAnchor: getCloudSunAnchor(viewer),
        })
        const removeCloudPreviewListener = subscribeJourneyCloudPreview(preview => {
            const nextCloud = preview ?? (scene ? settings : normalizeAppWeatherSettings(globalThis.lgs?.settings?.ui?.weather).cloud)
            engine.setState(resolveCloudRenderState(
                nextCloud,
                getCloudSolarPosition(viewer, _solarInputs.current),
                replayLightingMode,
                lightTestMode,
                weatherTimePreview,
            ))
        })
        _cloudEngine.current = engine

        return () => {
            removeCloudPreviewListener()
            if (_cloudEngine.current === engine) {
                _cloudEngine.current = null
            }
            engine.destroy()
        }
    }, [enabled, lightTestMode, replayLightingMode, scene, weatherTimePreview])

    useEffect(() => {
        const viewer = lgs.viewer
        if (!viewer || viewer.isDestroyed?.() === true || !viewer.clock) {
            return undefined
        }

        const clock = viewer.clock
        const originalTime = Cesium.JulianDate.clone(clock.currentTime)
        const originalTimestamp = Cesium.JulianDate.toDate(originalTime).getTime()
        const originalShouldAnimate = clock.shouldAnimate
        const originalClockStep = clock.clockStep
        if (lgs.stores?.ui) {
            lgs.stores.ui.weatherSceneTimestamp = originalTimestamp
        }

        /** Apply one Journey solar timestamp to Cesium and the active cloud renderer. */
        const applySolarPosition = () => {
            if (viewer.isDestroyed?.() === true) {
                return
            }

            const position = getCloudSolarPosition(viewer, _solarInputs.current)
            clock.currentTime = Cesium.JulianDate.fromDate(new Date(position.timestamp))
            clock.shouldAnimate = false

            const engine = _cloudEngine.current
            if (engine) {
                engine.setSunAnchor(...getCloudSunAnchor(viewer))
                const state = engine.getState()
                engine.setState(resolveCloudRenderState(
                    state,
                    position,
                    replayLightingMode,
                    lightTestMode,
                    weatherTimePreview,
                ))
            }

            viewer.scene.requestRender()
        }

        _applySolarPosition.current = applySolarPosition
        applySolarPosition()
        const removeCameraMoveEnd = viewer.camera.moveEnd?.addEventListener?.(applySolarPosition)

        return () => {
            removeCameraMoveEnd?.()
            if (_applySolarPosition.current === applySolarPosition) {
                _applySolarPosition.current = null
            }
            if (viewer.isDestroyed?.() !== true) {
                clock.currentTime = originalTime
                clock.shouldAnimate = originalShouldAnimate
                clock.clockStep = originalClockStep
                viewer.scene.requestRender()
            }
            if (lgs.stores?.ui?.weatherSceneTimestamp === originalTimestamp) {
                lgs.stores.ui.weatherSceneTimestamp = null
            }
        }
    }, [lightTestMode, replayLightingMode, scene, weatherTimePreview])

    useEffect(() => {
        _applySolarPosition.current?.()
    }, [settingsSignature, solarSignature])

    useEffect(() => {
        if (!_cloudEngine.current) {
            return
        }

        const settings = JSON.parse(settingsSignature)
        const nextSolarPosition = getCloudSolarPosition(lgs.viewer, _solarInputs.current)
        _cloudEngine.current.setState(resolveCloudRenderState(
            settings,
            nextSolarPosition,
            replayLightingMode,
            lightTestMode,
            weatherTimePreview,
        ))
    }, [lightTestMode, replayLightingMode, settingsSignature, weatherTimePreview])

    return null
}
