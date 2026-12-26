/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WeatherSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import DrawerFooter from '@Components/DrawerFooter'
import WaDrawer from '@Components/WaDrawerNonModal'
import { WEATHER_SETTINGS_DRAWER } from '@Core/constants'
import {
    APP_FOG_BLEND_STEP, APP_FOG_FADE_HEIGHT_RANGE_M, APP_FOG_FADE_HEIGHT_STEP_M, APP_FOG_HEIGHT_RANGE_M,
    APP_FOG_HEIGHT_STEP_M, APP_FOG_MIN_BAND_HEIGHT, getAppFogFadeLimits,
    APP_SNOW_DEPTH_RANGE_CM, APP_SNOW_DEPTH_STEP_CM, APP_SNOW_LINE_RANGE_M, APP_SNOW_LINE_STEP_M,
    APP_SNOW_MAX_SLOPE_RANGE_DEG, APP_SNOW_MAX_SLOPE_STEP_DEG, normalizeAppWeatherSettings,
} from '@Core/ui/AppWeatherSettings'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaCard, WaDivider, WaIcon, WaNumberInput, WaSlider, WaSwitch, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { createPortal } from 'react-dom'
import { useSnapshot } from 'valtio'

import './WeatherSettings.css'

/** Format a weather slider value with its visible unit. */
const formatWeatherValue = (value, unit) => {
    const formatted = new Intl.NumberFormat('en-US').format(Number(value) || 0)
    return unit === '°' ? `${formatted}${unit}` : `${formatted} ${unit}`
}

/** Render and persist the application-wide weather controls. */
export const WeatherControls = () => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const settings = normalizeAppWeatherSettings(weather)

    /** Normalize and store one weather section through the application settings proxy. */
    const updateSettings = (kind, patch) => {
        const currentSettings = normalizeAppWeatherSettings(lgs.settings.ui.weather)
        lgs.settings.ui.weather[kind] = normalizeAppWeatherSettings({
            [kind]: {...currentSettings[kind], ...patch},
        })[kind]
    }

    /** Persist the switch state for one weather effect. */
    const setEnabled = kind => event => updateSettings(kind, {enabled: event?.target?.checked === true})

    /** Persist one finite numeric weather value. */
    const setNumber = (kind, key, scale = 1) => event => {
        const rawValue = event?.detail?.value ?? event?.target?.value
        if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
            return
        }

        updateSettings(kind, {[key]: Number(rawValue) / scale})
    }

    const snow = settings.snow
    const fog = settings.fog
    const fogFadeLimits = getAppFogFadeLimits(fog)

    return (
        <div className="weather-settings-content">
            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <WaSwitch
                        size="xs"
                        label-at-start
                        width-auto
                        checked={snow.enabled}
                        onChange={setEnabled('snow')}
                    >
                        {UI_ACTIONS.enableSnow.label}
                    </WaSwitch>
                    {snow.enabled && (
                        <>
                            <WaSlider
                                className="weather-settings-slider"
                                label-at-start
                                size="s"
                                min={APP_SNOW_DEPTH_RANGE_CM[0]}
                                max={APP_SNOW_DEPTH_RANGE_CM[1]}
                                step={APP_SNOW_DEPTH_STEP_CM}
                                value={snow.depthCm}
                                withTooltip
                                tooltipPlacement="top"
                                valueFormatter={value => formatWeatherValue(value, 'cm')}
                                onChange={setNumber('snow', 'depthCm')}
                            >
                                <span slot="label" className="wa-split wa-align-items-center">
                                    <span>Reference snow depth</span>
                                    <output>{formatWeatherValue(snow.depthCm, 'cm')}</output>
                                </span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_DEPTH_RANGE_CM[0], 'cm')}</span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_DEPTH_RANGE_CM[1], 'cm')}</span>
                            </WaSlider>
                            <WaSlider
                                className="weather-settings-slider"
                                label-at-start
                                size="s"
                                min={APP_SNOW_LINE_RANGE_M[0]}
                                max={APP_SNOW_LINE_RANGE_M[1]}
                                step={APP_SNOW_LINE_STEP_M}
                                value={snow.snowLineM}
                                withTooltip
                                tooltipPlacement="top"
                                valueFormatter={value => formatWeatherValue(value, 'm')}
                                onChange={setNumber('snow', 'snowLineM')}
                            >
                                <span slot="label" className="wa-split wa-align-items-center">
                                    <span>Snow line</span>
                                    <output>{formatWeatherValue(snow.snowLineM, 'm')}</output>
                                </span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_LINE_RANGE_M[0], 'm')}</span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_LINE_RANGE_M[1], 'm')}</span>
                            </WaSlider>
                            <WaSlider
                                className="weather-settings-slider"
                                label-at-start
                                size="s"
                                min={APP_SNOW_MAX_SLOPE_RANGE_DEG[0]}
                                max={APP_SNOW_MAX_SLOPE_RANGE_DEG[1]}
                                step={APP_SNOW_MAX_SLOPE_STEP_DEG}
                                value={snow.maxSlopeDeg}
                                withTooltip
                                tooltipPlacement="top"
                                valueFormatter={value => formatWeatherValue(value, '°')}
                                onChange={setNumber('snow', 'maxSlopeDeg')}
                            >
                                <span slot="label" className="wa-split wa-align-items-center">
                                    <span>Maximum slope</span>
                                    <output>{formatWeatherValue(snow.maxSlopeDeg, '°')}</output>
                                </span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_MAX_SLOPE_RANGE_DEG[0], '°')}</span>
                                <span slot="reference">{formatWeatherValue(APP_SNOW_MAX_SLOPE_RANGE_DEG[1], '°')}</span>
                            </WaSlider>
                        </>
                    )}
                </div>
            </WaCard>

            <WaDivider className="weather-settings-divider"/>

            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <WaSwitch
                        size="xs"
                        label-at-start
                        width-auto
                        checked={fog.enabled}
                        onChange={setEnabled('fog')}
                    >
                        {UI_ACTIONS.enableFog.label}
                    </WaSwitch>
                    {fog.enabled && (
                        <>
                            <WaNumberInput
                                appearance="filled"
                                className="weather-settings-input"
                                label="Minimum fog altitude"
                                label-at-start
                                min={APP_FOG_HEIGHT_RANGE_M[0]}
                                max={fog.maxHeight - APP_FOG_MIN_BAND_HEIGHT}
                                step={APP_FOG_HEIGHT_STEP_M}
                                value={fog.minHeight}
                                hint="Fog fades in over 30 m."
                                onChange={setNumber('fog', 'minHeight')}
                            />
                            <WaNumberInput
                                appearance="filled"
                                className="weather-settings-input"
                                label="Maximum fog altitude"
                                label-at-start
                                min={fog.minHeight + APP_FOG_MIN_BAND_HEIGHT}
                                max={APP_FOG_HEIGHT_RANGE_M[1]}
                                step={APP_FOG_HEIGHT_STEP_M}
                                value={fog.maxHeight}
                                hint="Fog fades out over 30 m with a cloud-shaped upper edge."
                                onChange={setNumber('fog', 'maxHeight')}
                            />
                            {fog.minHeight > 100 && (
                                <WaSlider
                                    className="weather-settings-slider"
                                    label="Bottom fade length"
                                    label-at-start
                                    size="s"
                                    min={APP_FOG_FADE_HEIGHT_RANGE_M[0]}
                                    max={fogFadeLimits.bottomFadeHeight}
                                    step={APP_FOG_FADE_HEIGHT_STEP_M}
                                    value={fog.bottomFadeHeight}
                                    disabled={fogFadeLimits.bottomFadeHeight === 0}
                                    withTooltip
                                    tooltipPlacement="top"
                                    valueFormatter={value => formatWeatherValue(value, 'm')}
                                    hint="Controls the lower edge when the minimum altitude is above 100 m."
                                    onChange={setNumber('fog', 'bottomFadeHeight')}
                                />
                            )}
                            <WaSlider
                                className="weather-settings-slider"
                                label="Top fade length"
                                label-at-start
                                size="s"
                                min={APP_FOG_FADE_HEIGHT_RANGE_M[0]}
                                max={fogFadeLimits.topFadeHeight}
                                step={APP_FOG_FADE_HEIGHT_STEP_M}
                                value={fog.topFadeHeight}
                                disabled={fogFadeLimits.topFadeHeight === 0}
                                withTooltip
                                tooltipPlacement="top"
                                valueFormatter={value => formatWeatherValue(value, 'm')}
                                hint="Controls the upper edge fade. Set to 0 m for a sharp edge."
                                onChange={setNumber('fog', 'topFadeHeight')}
                            />
                            <WaSlider
                                className="weather-settings-slider"
                                label="Intensity"
                                label-at-start
                                size="s"
                                min={0}
                                max={100}
                                step={APP_FOG_BLEND_STEP * 100}
                                value={fog.intensity * 100}
                                withTooltip
                                hint="Lower intensity opens gaps in the cloud layer."
                                onChange={setNumber('fog', 'intensity', 100)}
                            />
                            <WaSlider
                                className="weather-settings-slider"
                                label="Cloud continuity"
                                label-at-start
                                size="s"
                                min={0}
                                max={100}
                                step={APP_FOG_BLEND_STEP * 100}
                                value={fog.continuity * 100}
                                withTooltip
                                hint="At 100%, the fog volume has no holes."
                                onChange={setNumber('fog', 'continuity', 100)}
                            />
                            <WaSlider
                                className="weather-settings-slider"
                                label="Tint (white to gray)"
                                label-at-start
                                size="s"
                                min={0}
                                max={100}
                                step={APP_FOG_BLEND_STEP * 100}
                                value={fog.shade * 100}
                                withTooltip
                                onChange={setNumber('fog', 'shade', 100)}
                            />
                        </>
                    )}
                </div>
            </WaCard>
        </div>
    )
}

/** Add the Main UI weather trigger and its dedicated settings drawer. */
export const WeatherSettings = ({tooltip}) => {
    const drawers = useSnapshot(lgs.stores.ui.drawers)
    const drawerPlacement = useSnapshot(lgs.editorSettingsProxy.menu).drawer
    const drawerRoot = __.ui.drawerManager.drawerRoot

    /** Close the drawer through the shared drawer manager after its animation. */
    const handleAfterHide = event => {
        if (event.target !== event.currentTarget) {
            return
        }

        if (__.ui.drawerManager.isCurrent(WEATHER_SETTINGS_DRAWER)) {
            __.ui.drawerManager.close()
        }
    }

    const isOpen = drawers.open === WEATHER_SETTINGS_DRAWER
    const drawer = isOpen && (
        <WaDrawer
            id={WEATHER_SETTINGS_DRAWER}
            open
            modal="false"
            placement={drawerPlacement}
            className="lgs-theme weather-settings-drawer"
            onWaAfterHide={handleAfterHide}
        >
            <span slot="label"><WaIcon {...UI_ACTIONS.openWeatherSettings.icon}/>{UI_ACTIONS.openWeatherSettings.label}</span>
            <WeatherControls/>
            <DrawerFooter/>
        </WaDrawer>
    )

    return (
        <>
            <WaTooltip for="open-weather-settings" placement={tooltip}>{UI_ACTIONS.openWeatherSettings.label}</WaTooltip>
            <WaButton
                id="open-weather-settings"
                className="square-button"
                variant="brand"
                appearance="filled"
                aria-label={UI_ACTIONS.openWeatherSettings.label}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                onClick={() => __.ui.drawerManager.toggle(WEATHER_SETTINGS_DRAWER)}
            >
                <WaIcon {...UI_ACTIONS.openWeatherSettings.icon}/>
            </WaButton>
            {drawer && drawerRoot ? createPortal(drawer, drawerRoot) : drawer}
        </>
    )
}
