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
    APP_FOG_HEIGHT_STEP_M, APP_FOG_MIN_BAND_HEIGHT, getAppFogFadeLimits, normalizeAppFogSettings,
} from '@Core/ui/AppFogSettings'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaCard, WaIcon, WaNumberInput, WaSlider as WaSliderBase, WaSwitch, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { createPortal } from 'react-dom'
import { useLayoutEffect, useRef } from 'react'
import { useSnapshot } from 'valtio'

import './WeatherSettings.css'

/** Stop an event from activating the surrounding weather drawer. */
const stopWeatherEventPropagation = event => event.stopPropagation()

/** Attach propagation guards to a Web Awesome slider and forward its value events. */
const WeatherSlider = ({children, onChange, onInput, ...sliderProps}) => {
    const sliderElement = useRef(null)
    const onChangeHandler = useRef(onChange)
    const onInputHandler = useRef(onInput)
    onChangeHandler.current = onChange
    onInputHandler.current = onInput

    /** Stop a slider event once before forwarding it to the weather settings handler. */
    const handleValueChange = event => {
        stopWeatherEventPropagation(event)
        onChangeHandler.current?.(event)
    }

    useLayoutEffect(() => {
        const element = sliderElement.current
        if (!element) {
            return undefined
        }

        const eventTypes = ['pointerdown', 'touchstart', 'click', 'dblclick']
        eventTypes.forEach(eventType => element.addEventListener(eventType, stopWeatherEventPropagation))

        /** Stop the native input event and forward its current slider value. */
        const handleInput = event => {
            stopWeatherEventPropagation(event)
            onInputHandler.current?.(event)
        }
        /** Stop the native change event and forward its current slider value. */
        const handleChange = event => handleValueChange(event)
        element.addEventListener('input', handleInput)
        element.addEventListener('change', handleChange)

        return () => {
            eventTypes.forEach(eventType => element.removeEventListener(eventType, stopWeatherEventPropagation))
            element.removeEventListener('input', handleInput)
            element.removeEventListener('change', handleChange)
        }
    }, [])

    return (
        <WaSliderBase {...sliderProps} ref={sliderElement} onChange={handleValueChange}>
            {children}
        </WaSliderBase>
    )
}

/** Format a weather slider value with its visible unit. */
const formatWeatherValue = (value, unit) => {
    const formatted = new Intl.NumberFormat('en-US').format(Number(value) || 0)
    return unit === '°' ? `${formatted}${unit}` : `${formatted} ${unit}`
}

/** Render and persist the application-wide fog controls. */
export const WeatherControls = () => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const fog = normalizeAppFogSettings(weather?.fog)
    const fogFadeLimits = getAppFogFadeLimits(fog)

    /** Persist one fog setting through the application settings proxy. */
    const updateFog = patch => {
        const currentFog = normalizeAppFogSettings(lgs.settings.ui.weather?.fog)
        lgs.settings.ui.weather.fog = normalizeAppFogSettings({...currentFog, ...patch})
    }

    /** Persist the fog switch state. */
    const setFogEnabled = event => updateFog({enabled: event?.target?.checked === true})

    /** Persist one finite numeric fog setting from a Web Awesome change event. */
    const setFogNumber = (key, scale = 1) => event => {
        const value = event?.detail?.value ?? event?.target?.value
        if (value === '' || value === null || value === undefined || !Number.isFinite(Number(value))) {
            return
        }
        updateFog({[key]: Number(value) / scale})
    }

    return (
        <div className="weather-settings-content">
            <WaCard className="weather-settings-card" appearance="plain">
                <div className="weather-settings-controls">
                    <WaSwitch
                        size="xs"
                        label-at-start
                        width-auto
                        checked={fog.enabled}
                        onChange={setFogEnabled}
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
                                hint="Fog fades in over the configured lower fade length."
                                onChange={setFogNumber('minHeight')}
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
                                hint="Fog fades out with a cloud-shaped upper edge."
                                onChange={setFogNumber('maxHeight')}
                            />
                            {fog.minHeight > 100 && (
                                <WeatherSlider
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
                                    onChange={setFogNumber('bottomFadeHeight')}
                                />
                            )}
                            <WeatherSlider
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
                                onChange={setFogNumber('topFadeHeight')}
                            />
                            <WeatherSlider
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
                                onChange={setFogNumber('intensity', 100)}
                            />
                            <WeatherSlider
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
                                onChange={setFogNumber('continuity', 100)}
                            />
                            <WeatherSlider
                                className="weather-settings-slider"
                                label="Tint (white to gray)"
                                label-at-start
                                size="s"
                                min={0}
                                max={100}
                                step={APP_FOG_BLEND_STEP * 100}
                                value={fog.shade * 100}
                                withTooltip
                                onChange={setFogNumber('shade', 100)}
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

    /** Close the drawer through the shared manager after its animation. */
    const handleAfterHide = () => {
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
