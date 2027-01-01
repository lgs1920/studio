/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: weather-settings.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { WeatherControls, WeatherSettingsDrawer } from '@Components/MainUI/WeatherSettings'
import { JourneyFogLayer } from '@Components/cesium/JourneyFogLayer'
import {WEATHER_SETTINGS_DRAWER} from '@Core/constants'
import { cancelJourneyFogPreview } from '@Core/ui/JourneyFogPreview'
import { cancelJourneySnowPreview, subscribeJourneySnowPreview } from '@Core/ui/JourneySnowFilter'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { proxy, subscribe } from 'valtio'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/MainUI/CloudControls', () => ({
    CloudControls: () => null,
    CloudSunControls: () => null,
}))
vi.mock('@Components/WaDrawerNonModal', () => ({default: () => null}))

vi.mock('@awesome.me/webawesome/dist/react', () => {
    /** Render the weather section content without Web Awesome shadow DOM. */
    const WaCard = ({children}) => <section>{children}</section>
    /** Render a native checkbox for the weather toggle. */
    const WaSwitch = ({checked, children, onChange, id, disabled}) => (
        <span>
            <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={onChange}/>
            {children}
        </span>
    )
    /** Render a labeled numeric input for altitude controls. */
    const WaNumberInput = ({children, label, value, onInput, onChange, onBlur, onPointerCancel, onKeyDown, min, max, step}) => (
        <label>
            {label}
            <input
                type="number"
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                onInput={onInput}
                onChange={event => event.nativeEvent.type === 'change' && onChange?.(event)}
                onBlur={onBlur}
                onPointerCancel={onPointerCancel}
                onKeyDown={onKeyDown}
            />
            {children}
        </label>
    )
    /** Render a labeled range input for weather blend controls. */
    const WaSlider = ({label, value, onInput, onChange, onBlur, onPointerCancel, onKeyDown, min, max, step}) => (
        <label>
            {label}
            <input
                type="range"
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                onInput={onInput}
                onChange={event => event.nativeEvent.type === 'change' && onChange?.(event)}
                onBlur={onBlur}
                onPointerCancel={onPointerCancel}
                onKeyDown={onKeyDown}
            />
        </label>
    )
    /** Render tab primitives without Web Awesome shadow DOM. */
    const WaTabGroup = ({children, active, className, onWaTabShow}) => (
        <div
            className={className}
            data-active={active}
            onClick={event => {
                const tab = event.target.closest('[data-panel]')
                if (tab) onWaTabShow?.({detail: {name: tab.dataset.panel}})
            }}
        >{children}</div>
    )
    const WaTab = ({children, disabled, panel}) => <button type="button" data-panel={panel} disabled={disabled}>{children}</button>
    const WaTabPanel = ({children}) => <section>{children}</section>
    /** Render an inline date and time field without Web Awesome shadow DOM. */
    const WaInput = ({type, label, value, onInput, onChange}) => (
        <label>
            {label}
            <input type={type} aria-label={label} value={value} onInput={onInput} onChange={onChange}/>
        </label>
    )

    return {
        WaButton: ({children, onClick, disabled, 'aria-label': ariaLabel}) => (
            <button type="button" aria-label={ariaLabel} onClick={onClick} disabled={disabled}>{children}</button>
        ),
        WaCallout: ({children}) => <aside>{children}</aside>,
        WaCard,
        WaDivider: () => null,
        WaIcon: () => null,
        WaInput,
        WaNumberInput,
        WaOption: ({children, value, disabled}) => <option value={value} disabled={disabled}>{children}</option>,
        WaSelect: ({children, label, value, onChange}) => (
            <label>
                {label}
                <select aria-label={label} value={value} onChange={onChange}>{children}</select>
            </label>
        ),
        WaSlider,
        WaSwitch,
        WaTab,
        WaTabGroup,
        WaTabPanel,
        WaTooltip: () => null,
    }
})

describe('application weather settings', () => {
    const previousLgs = globalThis.lgs
    const previousNamespace = globalThis.__
    const previousRequestAnimationFrame = window.requestAnimationFrame
    const previousCancelAnimationFrame = window.cancelAnimationFrame
    const externalSubscriptions = []

    afterEach(() => {
        cleanup()
        externalSubscriptions.splice(0).forEach(unsubscribe => unsubscribe())
        cancelJourneyFogPreview()
        cancelJourneySnowPreview()
        vi.unstubAllGlobals()
        window.requestAnimationFrame = previousRequestAnimationFrame
        window.cancelAnimationFrame = previousCancelAnimationFrame
        globalThis.lgs = previousLgs
        globalThis.__ = previousNamespace
    })

    it('lets the cloud settings scroll area use the available viewport height', () => {
        const weather = proxy({
            snow: {enabled: false},
            fog: {enabled: false},
            cloud: {enabled: true},
        })
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}

        const {container} = render(<WeatherControls/>)

        expect(container.querySelector('.weather-settings-tab-scroll--cloud')).toBeTruthy()
    })

    it('disables the global lighting tabs when Light effects are off and returns to Replay', () => {
        const weather = proxy({cloud: {enabled: false, lightEffectEnabled: false}})
        const closeDrawer = vi.fn()
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}
        globalThis.__ = {ui: {drawerManager: {close: closeDrawer}}}

        render(<WeatherControls returnToReplay={true}/>)

        expect(screen.getByRole('button', {name: 'Back to Replay'})).not.toBeNull()
        expect(document.querySelector('[data-panel="sun"]').disabled).toBe(true)
        expect(document.querySelector('[data-panel="night"]').disabled).toBe(true)
        expect(screen.queryByRole('checkbox', {name: 'Enable day mode'})).toBeNull()
        expect(screen.queryByRole('checkbox', {name: 'Enable night mode'})).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Back to Replay'}))
        expect(closeDrawer).toHaveBeenCalledOnce()
    })

    it('opens Daylight for Replay even when fog is enabled', () => {
        const weather = proxy({
            snow: {enabled: false},
            fog: {enabled: true, minHeight: 0, maxHeight: 1000},
            cloud: {enabled: false, lightEffectEnabled: true},
        })
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}

        const {container} = render(<WeatherControls returnToReplay={true}/>)

        expect(screen.getByRole('button', {name: 'Daylight'})).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Night time'})).not.toBeNull()
        expect(container.querySelector('.weather-settings-tabs')?.dataset.active).toBe('sun')
    })

    it('shows only Now and Define without a Journey and keeps custom time inline', () => {
        const weather = proxy({cloud: {enabled: false, lightEffectEnabled: false}})
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}
        const {container} = render(<WeatherControls/>)

        const dateSelect = screen.getByRole('combobox', {name: 'Date'})
        expect(Array.from(dateSelect.options).map(option => option.textContent)).toEqual(['Now', 'Define'])
        expect(screen.queryByRole('spinbutton')).toBeNull()

        fireEvent.change(dateSelect, {target: {value: 'custom'}})
        expect(container.querySelector('.weather-settings-date-preview span')?.textContent).toBe('Define')
        const dateInput = screen.getByLabelText('Date and time')
        expect(dateInput.type).toBe('datetime-local')
        expect(dateInput.value).not.toBe('')
        fireEvent.input(dateInput, {target: {value: '2025-03-20T17:45'}})
        expect(dateInput.value).toBe('2025-03-20T17:45')
        expect(container.querySelector('.weather-settings-date-preview time')?.textContent).toBe(dateInput.value)
    })

    it('uses Journey date presets for the solar preview without changing Replay settings', () => {
        const weather = proxy({cloud: {enabled: false, lightEffectEnabled: false}})
        const start = '2024-06-01T08:00:00Z'
        const stop = '2024-06-01T12:00:00Z'
        const journey = {
            slug: 'journey-solar-preview',
            metrics: {points: [{}]},
            replay: {nightReplay: {departureTimestamp: 1234567890000}},
            getDate: () => ({start, stop}),
        }
        const ui = proxy({weatherSolarPreview: null})
        const main = proxy({theJourney: journey})
        globalThis.lgs = {
            settings: {ui: {weather}, unitSystem: proxy({current: 0})},
            stores: {main, ui},
        }
        render(<WeatherControls/>)

        const dateSelect = screen.getByRole('combobox', {name: 'Date'})
        expect(Array.from(dateSelect.options).map(option => option.textContent)).toEqual([
            'Now', 'Start Journey', 'Stop Journey', 'Median Journey', 'Define',
        ])
        expect(dateSelect.value).toBe('now')
        fireEvent.change(dateSelect, {target: {value: 'end'}})

        expect(ui.weatherSolarPreview).toEqual({mode: 'end', timestamp: Date.parse(stop)})
        expect(screen.getByText('Stop Journey', {selector: '.weather-settings-date-preview span'})).not.toBeNull()
        expect(screen.getByText('2024-06-01T12:00', {selector: '.weather-settings-date-preview time'})).not.toBeNull()
        expect(journey.replay.nightReplay.departureTimestamp).toBe(1234567890000)
        expect(weather.cloud.lightEffectEnabled).toBe(false)
    })

    it('clears the temporary solar preview when the Weather drawer closes', async () => {
        const weather = proxy({cloud: {enabled: false, lightEffectEnabled: true}})
        const ui = proxy({
            drawers: {open: null, options: null},
            weatherSolarPreview: null,
        })
        const drawerRoot = document.createElement('div')
        globalThis.lgs = {
            settings: {ui: {weather}, unitSystem: proxy({current: 0})},
            stores: {ui},
            editorSettingsProxy: {menu: proxy({drawer: 'end'})},
        }
        globalThis.__ = {ui: {drawerManager: {drawerRoot, isCurrent: vi.fn(() => false), close: vi.fn()}}}

        const view = render(<WeatherSettingsDrawer/>)
        ui.drawers.open = WEATHER_SETTINGS_DRAWER
        view.rerender(<WeatherSettingsDrawer/>)
        await waitFor(() => expect(ui.weatherSolarPreview?.mode).toBe('now'))

        ui.weatherSolarPreview = {mode: 'custom', timestamp: Date.parse('2025-03-20T17:45:00Z')}
        ui.drawers.open = null
        view.rerender(<WeatherSettingsDrawer/>)
        await waitFor(() => expect(ui.weatherSolarPreview).toBeNull())
    })

    it('keeps the active tab when the day and night mode switches change', () => {
        const weather = proxy({cloud: {
            enabled: false,
            lightEffectEnabled: true,
            daylightEnabled: true,
            nightViewEnabled: false,
        }})
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}

        const {container} = render(<WeatherControls returnToReplay={true}/>)
        const tabs = container.querySelector('.weather-settings-tabs')

        expect(tabs.dataset.active).toBe('sun')
        fireEvent.click(screen.getByRole('checkbox', {name: 'Enable night mode'}))
        expect(weather.cloud.nightViewEnabled).toBe(true)
        expect(tabs.dataset.active).toBe('sun')

        fireEvent.click(screen.getByRole('checkbox', {name: 'Enable day mode'}))
        expect(weather.cloud.daylightEnabled).toBe(false)
        expect(tabs.dataset.active).toBe('sun')
    })

    it('persists full fog continuity independently of intensity', async () => {
        const weather = proxy({
            snow: {enabled: false},
            fog: {enabled: true, minHeight: 0, maxHeight: 1000, intensity: 0.1, shade: 0.5, continuity: 0},
        })
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}
        render(<WeatherControls/>)

        const continuitySlider = screen.getByRole('slider', {name: 'Cloud continuity'})
        expect(continuitySlider.value).toBe('0')
        fireEvent.change(continuitySlider, {target: {value: '100'}})

        await waitFor(() => expect(weather.fog.continuity).toBe(1))
        expect(weather.fog.intensity).toBe(0.1)
        expect(screen.getByRole('slider', {name: 'Cloud continuity'}).value).toBe('100')
    })

    it('shows the bottom fade above 100 metres and persists both fade lengths', async () => {
        const weather = proxy({
            snow: {enabled: false},
            fog: {enabled: true, minHeight: 0, maxHeight: 400},
        })
        globalThis.lgs = {settings: {ui: {weather}, unitSystem: proxy({current: 0})}}
        render(<WeatherControls/>)

        expect(screen.getByRole('slider', {name: /Top fade length/}).value).toBe('30')
        expect(screen.queryByRole('slider', {name: /Bottom fade length/})).toBeNull()
        fireEvent.change(screen.getByRole('spinbutton', {name: /Minimum fog altitude/}), {target: {value: '250'}})

        await waitFor(() => expect(weather.fog.minHeight).toBe(250))
        const bottomFadeSlider = screen.getByRole('slider', {name: /Bottom fade length/})
        const topFadeSlider = screen.getByRole('slider', {name: /Top fade length/})
        expect(bottomFadeSlider.value).toBe('30')
        expect(topFadeSlider.value).toBe('30')
        expect(bottomFadeSlider.max).toBe('120')
        expect(topFadeSlider.max).toBe('120')

        fireEvent.change(topFadeSlider, {target: {value: '120'}})
        await waitFor(() => expect(weather.fog.topFadeHeight).toBe(120))
        expect(screen.getByRole('slider', {name: /Bottom fade length/}).max).toBe('30')

        fireEvent.change(topFadeSlider, {target: {value: '70'}})
        await waitFor(() => expect(weather.fog.topFadeHeight).toBe(70))
        fireEvent.change(screen.getByRole('slider', {name: /Bottom fade length/}), {target: {value: '75'}})
        await waitFor(() => expect(weather.fog.bottomFadeHeight).toBe(75))
        expect(weather.fog.bottomFadeHeight + weather.fog.topFadeHeight).toBeLessThanOrEqual(150)
    })

    it('previews fog uniforms once per frame, commits on change, and ignores invalid Limit values', async () => {
        const weather = proxy({
            snow: {enabled: true, depthCm: 55, snowLineM: 1200, maxSlopeDeg: 38, transitionHeightM: 100},
            fog: {
                enabled: true,
                minHeight: 0,
                maxHeight: 1000,
                intensity: 0.25,
                shade: 0.5,
                continuity: 0.6,
                bottomFadeHeight: 0,
                topFadeHeight: 30,
            },
            cloud: {enabled: false},
        })
        const stages = []
        const stageCollection = {
            add: vi.fn(stage => {
                stages.push(stage)
                return stage
            }),
            remove: vi.fn(stage => {
                const stageIndex = stages.indexOf(stage)
                if (stageIndex >= 0) {
                    stages.splice(stageIndex, 1)
                }
                stage.destroy()
                return true
            }),
        }
        const scene = {
            postProcessStages: stageCollection,
            requestRender: vi.fn(),
            isDestroyed: vi.fn(() => false),
        }
        globalThis.lgs = {
            settings: {ui: {weather}, unitSystem: proxy({current: 0})},
            scene,
        }

        const frames = new Map()
        let nextFrameId = 0
        window.requestAnimationFrame = callback => {
            nextFrameId += 1
            frames.set(nextFrameId, callback)
            return nextFrameId
        }
        window.cancelAnimationFrame = frameId => frames.delete(frameId)

        const weatherUpdates = vi.fn()
        const unsubscribeWeather = subscribe(weather, weatherUpdates)
        const snowPreviewUpdates = vi.fn()
        const unsubscribeSnowPreview = subscribeJourneySnowPreview(snowPreviewUpdates)
        externalSubscriptions.push(unsubscribeWeather, unsubscribeSnowPreview)
        const view = render(<><WeatherControls/><JourneyFogLayer/></>)
        const stage = stages[0]
        const intensitySlider = screen.getByRole('slider', {name: 'Intensity'})

        expect(stageCollection.add).toHaveBeenCalledTimes(1)
        expect(stage.uniforms.fogIntensity).toBe(0.25)

        fireEvent.input(intensitySlider, {target: {value: '55'}})
        fireEvent.input(intensitySlider, {target: {value: '80'}})
        expect(frames.size).toBe(1)
        expect(weather.fog.intensity).toBe(0.25)
        expect(weatherUpdates).not.toHaveBeenCalled()
        expect(stage.uniforms.fogIntensity).toBe(0.25)

        await act(async () => {
            const callbacks = [...frames.values()]
            frames.clear()
            callbacks.forEach(callback => callback(0))
        })

        expect(weather.fog.intensity).toBe(0.25)
        expect(weatherUpdates).not.toHaveBeenCalled()
        expect(stage.uniforms.fogIntensity).toBe(0.8)
        expect(stageCollection.add).toHaveBeenCalledTimes(1)

        fireEvent.change(intensitySlider, {target: {value: '80'}})
        await waitFor(() => expect(weather.fog.intensity).toBe(0.8))
        await waitFor(() => expect(weatherUpdates).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(stage.uniforms.fogIntensity).toBe(0.8))
        expect(stageCollection.add).toHaveBeenCalledTimes(1)

        const limitInput = screen.getByRole('spinbutton', {name: 'Limit'})
        fireEvent.input(limitInput, {target: {value: ''}})
        fireEvent.change(limitInput, {target: {value: ''}})
        fireEvent.input(limitInput, {target: {value: 'not-a-number'}})
        fireEvent.change(limitInput, {target: {value: 'not-a-number'}})
        expect(weather.snow.snowLineM).toBe(1200)
        expect(snowPreviewUpdates).not.toHaveBeenCalled()
        expect(weatherUpdates).toHaveBeenCalledTimes(1)

        fireEvent.change(limitInput, {target: {value: '900'}})
        await waitFor(() => expect(weather.snow.snowLineM).toBe(900))
        expect(weatherUpdates).toHaveBeenCalledTimes(2)

        view.unmount()
    })
})
