/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-snow-settings.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { WeatherSettings, WeatherSettingsDrawer } from '@Components/MainUI/WeatherSettings'
import { ReplayVideoPreparationHeader } from '@Components/JourneyReplay/ReplayVideoPreparationHeader'
import { snowCoveragePercentToDepthCm } from '@Core/ui/AppWeatherSettings'
import { cancelJourneySnowPreview, subscribeJourneySnowPreview } from '@Core/ui/JourneySnowFilter'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/MainUI/CloudControls', () => ({CloudControls: () => null, CloudSunControls: () => null}))
vi.mock('@Components/WaDrawerNonModal', () => ({
    default: ({children}) => <section data-testid="weather-settings-drawer">{children}</section>,
}))
vi.mock('@awesome.me/webawesome/dist/react', async () => {
    const {useEffect, useRef} = await import('react')
    let activeTabPanel = null
    const Button = ({children, onClick, ...props}) => <button type="button" onClick={onClick} {...props}>{children}</button>
    const Callout = ({children}) => <aside>{children}</aside>
    const Card = ({children}) => <section>{children}</section>
    const Divider = () => <hr role="separator"/>
    const Icon = ({name}) => <span data-icon={name}/>
    /** Render a labeled date input without Web Awesome shadow DOM. */
    const Input = ({type, label, value, onInput, onChange}) => (
        <label>
            {label}
            <input type={type} aria-label={label} value={value} onInput={onInput} onChange={onChange}/>
        </label>
    )
    const TabGroup = ({children, className, active}) => {
        activeTabPanel = active
        return <div className={className}>{children}</div>
    }
    const Tab = ({children, disabled}) => <button type="button" disabled={disabled}>{children}</button>
    const TabPanel = ({children, name}) => <div hidden={name !== activeTabPanel}>{children}</div>
    /** Bind the Web Awesome commit callback to the native change event only. */
    const useNativeChange = (inputRef, onChange) => {
        useEffect(() => {
            const input = inputRef.current
            if (!input || !onChange) {
                return undefined
            }
            input.addEventListener('change', onChange)
            return () => input.removeEventListener('change', onChange)
        }, [inputRef, onChange])
    }
    const NumberInput = ({children, label, value, onInput, onChange, onBlur, onPointerCancel, onKeyDown, min, max, step}) => {
        const inputRef = useRef(null)
        useNativeChange(inputRef, onChange)
        return (
            <label>
                {label}
                <input
                    ref={inputRef}
                    type="number"
                    aria-label={label}
                    value={value}
                    min={min}
                    max={max}
                    step={step}
                    onInput={onInput}
                    onBlur={onBlur}
                    onPointerCancel={onPointerCancel}
                    onKeyDown={onKeyDown}
                />
                {children}
            </label>
        )
    }
    /** Render a labeled Web Awesome range control. */
    const Slider = ({children, label, value, min, max, step, onInput, onChange, onBlur, onPointerCancel, onKeyDown}) => {
        const inputRef = useRef(null)
        useNativeChange(inputRef, onChange)
        return (
            <label>
                {children}
                <input
                    ref={inputRef}
                    type="range"
                    aria-label={label}
                    value={value}
                    min={min}
                    max={max}
                    step={step}
                    onInput={onInput}
                    onBlur={onBlur}
                    onPointerCancel={onPointerCancel}
                    onKeyDown={onKeyDown}
                />
            </label>
        )
    }
    const Switch = ({checked, children, onChange}) => {
        const childText = children?.props?.children
        const label = (Array.isArray(childText) ? childText : [childText])
            .filter(child => typeof child === 'string')
            .join(' ')
        return (
            <label>
                <input type="checkbox" aria-label={label} checked={checked} onChange={onChange}/>
                {children}
            </label>
        )
    }
    /** Render a Web Awesome option as a native option. */
    const Option = ({children, value, disabled}) => <option value={value} disabled={disabled}>{children}</option>
    /** Render a labeled Web Awesome select without shadow DOM. */
    const Select = ({children, label, value, onChange, disabled}) => (
        <label>
            {label}
            <select aria-label={label} value={value} onChange={onChange} disabled={disabled}>{children}</select>
        </label>
    )
    const Tooltip = () => null

    return {
        WaButton: Button,
        WaCallout: Callout,
        WaCard: Card,
        WaDivider: Divider,
        WaIcon: Icon,
        WaInput: Input,
        WaNumberInput: NumberInput,
        WaOption: Option,
        WaPopover: () => null,
        WaSelect: Select,
        WaSlider: Slider,
        WaSwitch: Switch,
        WaTab: Tab,
        WaTabGroup: TabGroup,
        WaTabPanel: TabPanel,
        WaTooltip: Tooltip,
    }
})

/** Render the weather trigger with its persistent drawer host. */
const renderWeatherSettings = tooltip => render(
    <>
        <WeatherSettings tooltip={tooltip}/>
        <WeatherSettingsDrawer/>
    </>,
)

describe('application snow settings controls', () => {
    const previousLgs = globalThis.lgs
    const previousNamespace = globalThis.__
    let weather
    let drawers

    beforeEach(() => {
        weather = proxy({
            snow: {enabled: false, depthCm: 55, snowLineM: 1000, maxSlopeDeg: 38},
            fog: {enabled: false, minHeight: 0, maxHeight: 1000, intensity: 0.55, shade: 0.5},
        })
        drawers = proxy({open: null})
        globalThis.lgs = {
            settings: {ui: {weather}, unitSystem: proxy({current: 0})},
            stores: {ui: {drawers}},
            editorSettingsProxy: {menu: proxy({drawer: 'end'})},
        }
        globalThis.__ = {
            ui: {
                drawerManager: {
                    drawerRoot: null,
                    isCurrent: drawer => drawers.open === drawer,
                    toggle: drawer => {
                        drawers.open = drawers.open === drawer ? null : drawer
                    },
                    close: () => {
                        drawers.open = null
                    },
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        cancelJourneySnowPreview()
        vi.unstubAllGlobals()
        globalThis.lgs = previousLgs
        globalThis.__ = previousNamespace
    })

    it('opens the weather drawer and updates global snow preferences', async () => {
        renderWeatherSettings('right')

        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))
        expect(drawers.open).toBe('weather-settings-drawer')
        expect(screen.getByRole('slider', {name: 'Shadow intensity'})).not.toBeNull()
        expect(screen.queryByRole('slider', {name: 'Transition height'})).toBeNull()
        expect(screen.queryByRole('slider', {name: 'Brightness'})).toBeNull()
        expect(screen.queryByRole('slider', {name: 'Relief shadows'})).toBeNull()

        fireEvent.click(screen.getByRole('checkbox', {name: 'Enable snow'}))
        await waitFor(() => expect(weather.snow.enabled).toBe(true))
        expect(screen.getByRole('spinbutton', {name: 'Limit'}).value).toBe('1000')
        expect(screen.getByRole('slider', {name: 'Coverage'}).value).toBe('100')
        expect(screen.getByRole('slider', {name: 'Transition height'}).value).toBe('100')

        fireEvent.change(screen.getByRole('spinbutton', {name: 'Limit'}), {target: {value: '1850'}})
        await waitFor(() => expect(weather.snow.snowLineM).toBe(1850))
        fireEvent.change(screen.getByRole('slider', {name: 'Transition height'}), {target: {value: '260'}})
        await waitFor(() => expect(weather.snow.transitionHeightM).toBe(260))
    })

    it('opens the mounted weather drawer from the Replay preparation header', () => {
        render(
            <>
                <ReplayVideoPreparationHeader title="Journey A"/>
                <WeatherSettingsDrawer/>
            </>,
        )

        expect(screen.queryByTestId('weather-settings-drawer')).toBeNull()
        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))

        expect(drawers.open).toBe('weather-settings-drawer')
        expect(screen.getByTestId('weather-settings-drawer')).not.toBeNull()
    })

    it('keeps the snowline control bounded and step-based', () => {
        weather.snow.enabled = true
        renderWeatherSettings('right')
        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))

        const altitude = screen.getByRole('spinbutton', {name: 'Limit'})
        expect(altitude.min).toBe('0')
        expect(altitude.max).toBe('9000')
        expect(altitude.step).toBe('50')
        const transitionHeight = screen.getByRole('slider', {name: 'Transition height'})
        expect(transitionHeight.min).toBe('0')
        expect(transitionHeight.max).toBe('300')
        expect(transitionHeight.step).toBe('10')
        const brightness = screen.getByRole('slider', {name: 'Brightness'})
        expect(brightness.min).toBe('50')
        expect(brightness.max).toBe('250')
        expect(brightness.step).toBe('1')
        const reliefShadows = screen.getByRole('slider', {name: 'Relief shadows'})
        expect(reliefShadows.min).toBe('0')
        expect(reliefShadows.max).toBe('500')
        expect(reliefShadows.step).toBe('1')
        expect(reliefShadows.value).toBe('150')
        expect(screen.getByRole('slider', {name: 'Coverage'})).toBeTruthy()
    })

    it('previews and persists snow brightness and relief shadows', () => {
        weather.snow.enabled = true
        const frames = []
        vi.stubGlobal('requestAnimationFrame', callback => {
            frames.push(callback)
            return frames.length
        })
        vi.stubGlobal('cancelAnimationFrame', () => {})
        const previews = []
        const unsubscribe = subscribeJourneySnowPreview(preview => previews.push(preview))

        renderWeatherSettings('right')
        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))
        const brightness = screen.getByRole('slider', {name: 'Brightness'})
        const reliefShadows = screen.getByRole('slider', {name: 'Relief shadows'})

        fireEvent.input(brightness, {target: {value: '250'}})
        frames.shift()()
        expect(previews.at(-1)).toEqual(expect.objectContaining({lightPercent: 250}))
        fireEvent.change(brightness, {target: {value: '250'}})
        expect(weather.snow.lightPercent).toBe(250)

        fireEvent.input(reliefShadows, {target: {value: '500'}})
        frames.shift()()
        expect(previews.at(-1)).toEqual(expect.objectContaining({shadowPercent: 500}))
        fireEvent.change(reliefShadows, {target: {value: '500'}})
        expect(weather.snow.shadowPercent).toBe(500)
        unsubscribe()
    })

    it('coalesces slider input into a temporary preview and persists only on change', () => {
        weather.snow.enabled = true
        const frames = []
        vi.stubGlobal('requestAnimationFrame', callback => {
            frames.push(callback)
            return frames.length
        })
        vi.stubGlobal('cancelAnimationFrame', () => {})
        const previews = []
        const unsubscribe = subscribeJourneySnowPreview(preview => previews.push(preview))

        renderWeatherSettings('right')
        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))
        const coverage = screen.getByRole('slider', {name: 'Coverage'})

        fireEvent.input(coverage, {target: {value: '70'}})
        fireEvent.input(coverage, {target: {value: '80'}})

        expect(frames).toHaveLength(1)
        expect(previews).toHaveLength(0)
        expect(weather.snow.depthCm).toBe(55)

        frames[0]()
        expect(previews).toHaveLength(1)
        expect(previews[0]).toEqual(expect.objectContaining({
            enabled: true,
            depthCm: snowCoveragePercentToDepthCm(80),
        }))

        fireEvent.change(coverage, {target: {value: '80'}})
        expect(weather.snow.depthCm).toBe(snowCoveragePercentToDepthCm(80))
        expect(previews).toHaveLength(1)
        unsubscribe()
    })

    it('previews valid snowline input and ignores empty intermediate values', () => {
        weather.snow.enabled = true
        const frames = []
        vi.stubGlobal('requestAnimationFrame', callback => {
            frames.push(callback)
            return frames.length
        })
        vi.stubGlobal('cancelAnimationFrame', () => {})
        const previews = []
        const unsubscribe = subscribeJourneySnowPreview(preview => previews.push(preview))

        renderWeatherSettings('right')
        fireEvent.click(screen.getByRole('button', {name: 'Weather & lighting'}))
        const limit = screen.getByRole('spinbutton', {name: 'Limit'})

        fireEvent.input(limit, {target: {value: '1850'}})
        frames[0]()
        expect(previews.at(-1)).toEqual(expect.objectContaining({snowLineM: 1850}))
        expect(weather.snow.snowLineM).toBe(1000)
        fireEvent.blur(limit)
        expect(previews.at(-1)).toBeNull()

        fireEvent.input(limit, {target: {value: ''}})
        expect(previews.at(-1)).toBeNull()
        fireEvent.change(limit, {target: {value: ''}})
        expect(weather.snow.snowLineM).toBe(1000)

        fireEvent.input(limit, {target: {value: '1850'}})
        frames[1]()
        fireEvent.change(limit, {target: {value: '1850'}})
        expect(weather.snow.snowLineM).toBe(1850)
        unsubscribe()
    })
})
