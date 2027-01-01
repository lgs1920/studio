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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    formatMapResolutionScale,
    formatTerrainQuality,
    normalizeGpuRenderingSettings,
    terrainQualityFromSliderPosition,
    terrainQualityToSliderPosition,
} from '@Core/ui/GpuRenderingSettings'
import { UI_ICONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaDivider, WaIcon, WaSlider, WaSwitch } from '@awesome.me/webawesome/dist/react'
import { useSnapshot } from 'valtio'

/** Render and persist GPU preferences for the visible Cesium map. */
export const GpuSettings = () => {
    const $gpu = lgs.settings.app.gpu
    const gpu = normalizeGpuRenderingSettings(useSnapshot($gpu))

    /** Apply changed preferences to the active main map. */
    const applyGpuSettings = () => globalThis.__?.ui?.cameraManager?.applyGpuSettings?.()

    /** Persist the selected sharpness level and apply it immediately. */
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

    /** Persist the orbit sharpness preference and update the active map. */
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
                {'GPU Load Settings'}
            </span>
            <WaDivider/>
            <div className="wa-stack">
                <div>
                    <WaSlider label="Map background sharpness" label-at-start size="s"
                              min={1} max={2} step={1} value={gpu.mapResolutionScale}
                              withMarkers withTooltip valueFormatter={formatMapResolutionScale}
                              onChange={changeMapResolution}/>
                    <div aria-hidden="true" style={{display: 'flex', justifyContent: 'space-between'}}>
                        <span>{'Low'}</span>
                        <span>{'Standard'}</span>
                    </div>
                </div>
                <WaSwitch size="s" label-at-start width-auto
                          checked={gpu.reduceMapResolutionDuringOrbit}
                          onChange={changeOrbitResolution}>
                    {'Use Low sharpness during orbit'}
                </WaSwitch>
                <WaSlider label="Terrain quality" label-at-start size="s"
                          hint="This is the terrain quality outside continuous camera movement."
                          min={0} max={2} step={1}
                          value={terrainQualityToSliderPosition(gpu.terrainQuality)}
                          withMarkers withTooltip valueFormatter={formatTerrainQuality}
                          onChange={changeTerrainQuality}/>
                <WaSlider label="Terrain quality during camera movement" label-at-start size="s"
                          hint="Applies during rotation and panorama."
                          min={0} max={2} step={1}
                          value={terrainQualityToSliderPosition(gpu.terrainQualityDuringContinuousCameraMotion)}
                          withMarkers withTooltip valueFormatter={formatTerrainQuality}
                          onChange={changeContinuousCameraTerrainQuality}/>
                <WaSwitch size="s" label-at-start width-auto
                          hint="Applies during rotation and panorama."
                          checked={gpu.reduceMsaaDuringContinuousCameraMotion}
                          onChange={changeContinuousCameraMsaa}>
                    {'Reduce MSAA during continuous movement'}
                </WaSwitch>
                <WaSwitch size="s" label-at-start width-auto
                          hint="Applies during rotation and panorama."
                          checked={gpu.disableShadowsDuringContinuousCameraMotion}
                          onChange={changeContinuousCameraShadows}>
                    {'Disable shadows during continuous movement'}
                </WaSwitch>
            </div>
        </>
    )
}
