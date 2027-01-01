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
import { subscribeJourneyCloudPreview } from '@Core/ui/JourneyCloudPreview'
import { makeCloudScene } from '@Core/ui/clouds/CloudState'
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

/** Prepare app weather settings and automatic solar direction for the render passes. */
const getCloudRenderState = (settings, solarPosition = null) => ({
    ...settings,
    sunAzimuth: settings.lightEffectEnabled ? settings.sunAzimuth : solarPosition?.azimuth ?? settings.sunAzimuth,
    sunElevation: settings.lightEffectEnabled ? settings.sunElevation : solarPosition?.elevation ?? settings.sunElevation,
    layers: settings.enabled ? settings.layers : [],
    visible: settings.enabled || settings.lightEffectEnabled,
})

/** Resolve the solar position using the latest Journey time and camera location. */
const getCloudSolarPosition = (viewer, inputs) => {
    const [longitude, latitude] = getCloudSunAnchor(viewer)
    return resolveJourneySolarPosition({...inputs, longitude, latitude})
}

/** Apply app-level volumetric cloud settings to the active Cesium Viewer. */
export const JourneyCloudLayer = () => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const replay = useSnapshot(lgs.stores.replay)
    const solarPreview = useProxyValue(lgs.stores?.ui, ui => ui.weatherSolarPreview, null)
    const journey = globalThis.lgs?.theJourney ?? null
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const journeyMetrics = useSnapshot(journey?.metrics ?? lgs.stores.main.components.journeyStats)
    const journeyDate = useMemo(() => journeySlug && journeyMetrics?.points
        ? journey?.getDate?.() ?? {}
        : {}, [journey, journeyMetrics?.points, journeySlug])
    const demo = new URLSearchParams(window.location.search).get('cloud-atlas')
    const scene = demo === '1' ? 'all' : demo === 'stratocumulus' ? demo : null
    const cloud = scene ? {...makeCloudScene(scene), enabled: true} : normalizeAppWeatherSettings(weather).cloud
    const enabled = cloud.enabled || cloud.lightEffectEnabled
    const replayFrame = replay.dynamicFrameState
    const replayActive = Boolean(
        replayFrame?.active || replay.active || replay.playing || replay.paused || replay.clipSequenceActive,
    )
    const replaySample = replayFrame?.sample ?? replay.sample ?? replay.liveSample ?? null
    const replayProgress = replayFrame?.progress ?? replay.progress ?? null
    const solarInputs = useMemo(() => ({
        sample: replaySample,
        journeyDate,
        replayActive,
        progress: replayProgress,
        previewTimestamp: solarPreview?.timestamp ?? null,
    }), [
        journeyDate,
        replayProgress,
        replayActive,
        replaySample,
        solarPreview,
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
            state: getCloudRenderState(settings, getCloudSolarPosition(viewer, _solarInputs.current)),
            sunAnchor: getCloudSunAnchor(viewer),
        })
        const removeCloudPreviewListener = subscribeJourneyCloudPreview(preview => {
            const nextCloud = preview ?? (scene ? settings : normalizeAppWeatherSettings(globalThis.lgs?.settings?.ui?.weather).cloud)
            engine.setState(getCloudRenderState(nextCloud, getCloudSolarPosition(viewer, _solarInputs.current)))
        })
        _cloudEngine.current = engine

        return () => {
            removeCloudPreviewListener()
            if (_cloudEngine.current === engine) {
                _cloudEngine.current = null
            }
            engine.destroy()
        }
    }, [enabled, scene])

    useEffect(() => {
        const viewer = lgs.viewer
        if (!viewer || viewer.isDestroyed?.() === true || !viewer.clock) {
            return undefined
        }

        const clock = viewer.clock
        const originalTime = Cesium.JulianDate.clone(clock.currentTime)
        const originalShouldAnimate = clock.shouldAnimate
        const originalClockStep = clock.clockStep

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
                engine.setState(state.lightEffectEnabled
                    ? state
                    : {...state, sunAzimuth: position.azimuth, sunElevation: position.elevation})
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
        }
    }, [scene])

    useEffect(() => {
        _applySolarPosition.current?.()
    }, [settingsSignature, solarSignature])

    useEffect(() => {
        if (!_cloudEngine.current) {
            return
        }

        const settings = JSON.parse(settingsSignature)
        const nextSolarPosition = getCloudSolarPosition(lgs.viewer, _solarInputs.current)
        _cloudEngine.current.setState(getCloudRenderState(settings, nextSolarPosition))
    }, [settingsSignature])

    return null
}
