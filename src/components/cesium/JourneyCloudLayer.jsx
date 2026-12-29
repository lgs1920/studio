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
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { CesiumClouds } from '@Core/ui/clouds/CesiumClouds'
import { normalizeAppWeatherSettings } from '@Core/ui/AppWeatherSettings'
import { subscribeJourneyCloudPreview } from '@Core/ui/JourneyCloudPreview'
import { makeCloudScene } from '@Core/ui/clouds/CloudState'
import * as Cesium from 'cesium'
import { useEffect, useRef } from 'react'
import { useSnapshot } from 'valtio'

/** Read the active camera location for the cloud simulator's solar reference. */
const getCloudSunAnchor = viewer => {
    const position = viewer?.camera?.positionCartographic
    if (!Number.isFinite(position?.longitude) || !Number.isFinite(position?.latitude)) {
        return [0, 0]
    }

    return [Cesium.Math.toDegrees(position.longitude), Cesium.Math.toDegrees(position.latitude)]
}

/** Apply app-level volumetric cloud settings to the active Cesium Viewer. */
export const JourneyCloudLayer = () => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const demo = new URLSearchParams(window.location.search).get('cloud-atlas')
    const scene = demo === '1' ? 'all' : demo === 'stratocumulus' ? demo : null
    const cloud = scene ? {...makeCloudScene(scene), enabled: true} : normalizeAppWeatherSettings(weather).cloud
    const enabled = cloud.enabled
    const settingsSignature = JSON.stringify(cloud)
    const _cloudEngine = useRef(null)

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const viewer = lgs.viewer
        if (!viewer || viewer.isDestroyed?.() === true || !viewer.scene?.postProcessStages) {
            return undefined
        }

        const settings = cloud
        const engine = new CesiumClouds(Cesium, viewer, {
            state: {...settings, visible: true},
            sunAnchor: getCloudSunAnchor(viewer),
        })
        const removeCameraMoveEnd = viewer.camera.moveEnd?.addEventListener?.(() => {
            engine.setSunAnchor(...getCloudSunAnchor(viewer))
        })
        const removeCloudPreviewListener = subscribeJourneyCloudPreview(preview => {
            const nextCloud = preview ?? (scene ? settings : normalizeAppWeatherSettings(globalThis.lgs?.settings?.ui?.weather).cloud)
            engine.setState({...nextCloud, visible: nextCloud.enabled})
        })
        _cloudEngine.current = engine

        return () => {
            removeCloudPreviewListener()
            removeCameraMoveEnd?.()
            if (_cloudEngine.current === engine) {
                _cloudEngine.current = null
            }
            engine.destroy()
        }
    }, [enabled, scene])

    useEffect(() => {
        if (!_cloudEngine.current) {
            return
        }

        const settings = JSON.parse(settingsSignature)
        _cloudEngine.current.setState({...settings, visible: settings.enabled})
    }, [settingsSignature])

    return null
}
