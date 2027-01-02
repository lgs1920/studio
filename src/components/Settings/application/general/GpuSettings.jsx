/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: GpuSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2027-01-02
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    formatTerrainQuality,
    normalizeGpuRenderingSettings,
    terrainQualityFromSliderPosition,
    terrainQualityToSliderPosition,
} from '@Core/ui/GpuRenderingSettings'
import { UI_ICONS } from '@Core/ui/metadata/uiActionCatalog'
import {
    WaDivider,
    WaIcon,
    WaRadio,
    WaRadioGroup,
    WaSlider,
    WaSwitch,
    WaTooltip,
} from '@awesome.me/webawesome/dist/react'
import { useSnapshot } from 'valtio'
import './GpuSettings.css'

/** Render and persist GPU preferences for the visible Cesium map. */
export const GpuSettings = () => {
    const $gpu = lgs.settings.app.gpu
    const gpu = normalizeGpuRenderingSettings(useSnapshot($gpu))

    /** Apply changed preferences to the active main map. */
    const applyGpuSettings = () => globalThis.__?.ui?.cameraManager?.applyGpuSettings?.()

    /** Persist the selected map render scale and apply it immediately. */
    const changeMapResolution = event => {
        $gpu.mapResolutionScale = Number(event.target.value)
        applyGpuSettings()
    }

    /** Persist the selected terrain quality and apply it immediately. */
    const changeTerrainQuality = event => {
        $gpu.terrainQuality = terrainQualityFromSliderPosition(event.target.value)
        applyGpuSettings()
    }

    /** Persist the selected terrain quality for continuous camera movement and apply it immediately. */
    const changeContinuousCameraTerrainQuality = event => {
        $gpu.terrainQualityDuringContinuousCameraMotion = terrainQualityFromSliderPosition(event.target.value)
        applyGpuSettings()
    }

    /** Persist whether map resolution is reduced during orbit and apply it immediately. */
    const changeOrbitResolution = event => {
        $gpu.reduceMapResolutionDuringOrbit = event.target.checked
        applyGpuSettings()
    }

    /** Persist whether continuous camera movement should reduce MSAA and apply it immediately. */
    const changeContinuousCameraMsaa = event => {
        $gpu.reduceMsaaDuringContinuousCameraMotion = event.target.checked
        applyGpuSettings()
    }

    /** Persist whether continuous camera movement should disable shadows and apply it immediately. */
    const changeContinuousCameraShadows = event => {
        $gpu.disableShadowsDuringContinuousCameraMotion = event.target.checked
        applyGpuSettings()
    }

    return (
        <>
            <span slot="summary">
                <WaIcon {...UI_ICONS.gpuLoad}/>
                {' '}
                {'GPU rendering settings'}
            </span>
            <WaDivider/>
            <div className="wa-stack">
                <WaRadioGroup id="gpu-map-resolution" className="gpu-map-resolution-control"
                              label="Map resolution" label-at-start
                              orientation="horizontal" size="s" value={String(gpu.mapResolutionScale)}
                              onChange={changeMapResolution}>
                    <WaRadio appearance="button" value="1">{'Low'}</WaRadio>
                    <WaRadio appearance="button" value="2">{'Standard'}</WaRadio>
                </WaRadioGroup>
                <WaTooltip for="gpu-map-resolution" placement="top">
                    {'Sets the Cesium map render scale. Low renders at 1×; Standard renders at 2× and uses more GPU resources.'}
                </WaTooltip>
                <WaSlider id="gpu-terrain-detail" label="Terrain detail" label-at-start size="s"
                          min={0} max={2} step={1}
                          value={terrainQualityToSliderPosition(gpu.terrainQuality)}
                          withMarkers withTooltip valueFormatter={formatTerrainQuality}
                          onChange={changeTerrainQuality}/>
                <WaTooltip for="gpu-terrain-detail" placement="top">
                    {'Sets terrain detail outside continuous camera movement. Higher detail displays smaller terrain features and uses more GPU resources.'}
                </WaTooltip>
                <WaDivider/>
                <h3 className="wa-heading-s">{'During camera movement'}</h3>
                <WaSwitch id="gpu-reduce-map-resolution-during-orbit" size="xs" label-at-start
                          checked={gpu.reduceMapResolutionDuringOrbit}
                          onChange={changeOrbitResolution}>
                    {'Reduce resolution'}
                </WaSwitch>
                <WaTooltip for="gpu-reduce-map-resolution-during-orbit" placement="top">
                    {'Temporarily uses the Low map resolution while the map rotates to reduce GPU load.'}
                </WaTooltip>
                <WaSlider id="gpu-terrain-detail-during-camera-movement"
                          label="Terrain detail" label-at-start size="s"
                          min={0} max={2} step={1}
                          value={terrainQualityToSliderPosition(gpu.terrainQualityDuringContinuousCameraMotion)}
                          withMarkers withTooltip valueFormatter={formatTerrainQuality}
                          onChange={changeContinuousCameraTerrainQuality}/>
                <WaTooltip for="gpu-terrain-detail-during-camera-movement" placement="top">
                    {'Sets terrain detail while the camera moves continuously. Lower detail can reduce GPU work during movement.'}
                </WaTooltip>
                <WaSwitch id="gpu-reduce-msaa-during-camera-movement" size="xs" label-at-start
                          checked={gpu.reduceMsaaDuringContinuousCameraMotion}
                          onChange={changeContinuousCameraMsaa}>
                    {'Reduce antialiasing'}
                </WaSwitch>
                <WaTooltip for="gpu-reduce-msaa-during-camera-movement" placement="top">
                    {'Temporarily reduces multisample antialiasing (MSAA) during continuous camera movement to lower GPU load.'}
                </WaTooltip>
                <WaSwitch id="gpu-disable-shadows-during-camera-movement" size="xs" label-at-start
                          checked={gpu.disableShadowsDuringContinuousCameraMotion}
                          onChange={changeContinuousCameraShadows}>
                    {'Disable shadows'}
                </WaSwitch>
                <WaTooltip for="gpu-disable-shadows-during-camera-movement" placement="top">
                    {'Temporarily turns off scene shadows during continuous camera movement to lower GPU load.'}
                </WaTooltip>
            </div>
        </>
    )
}
