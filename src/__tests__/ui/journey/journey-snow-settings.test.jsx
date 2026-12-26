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
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WeatherSettings } from '@Components/MainUI/WeatherSettings'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/WaDrawerNonModal', () => ({default: ({children}) => <section>{children}</section>}))
vi.mock('@awesome.me/webawesome/dist/react', () => {
    const Button = ({children, onClick, ...props}) => <button type="button" onClick={onClick} {...props}>{children}</button>
    const Card = ({children}) => <section>{children}</section>
    const Divider = () => <hr role="separator"/>
    const Icon = ({name}) => <span data-icon={name}/>
    const NumberInput = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )
    const Slider = ({children, value, min, max, step, onChange}) => (
        <label>
            {children}
            <input type="range" value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )
    const Switch = ({checked, children, onChange}) => (
        <label>
            <input type="checkbox" aria-label={children} checked={checked} onChange={onChange}/>
            {children}
        </label>
    )
    const Tooltip = () => null

    return {
        WaButton: Button,
        WaCard: Card,
        WaDivider: Divider,
        WaIcon: Icon,
        WaNumberInput: NumberInput,
        WaSlider: Slider,
        WaSwitch: Switch,
        WaTooltip: Tooltip,
    }
})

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
            settings: {ui: {weather}},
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
        globalThis.lgs = previousLgs
        globalThis.__ = previousNamespace
    })

    it('opens the weather drawer and updates global snow preferences', async () => {
        render(<WeatherSettings tooltip="right"/>)

        fireEvent.click(screen.getByRole('button', {name: 'Weather settings'}))
        expect(drawers.open).toBe('weather-settings-drawer')
        expect(screen.getByRole('separator')).toBeTruthy()
        expect(screen.queryByRole('slider')).toBeNull()

        fireEvent.click(screen.getByRole('checkbox', {name: 'Enable snow'}))
        await waitFor(() => expect(weather.snow.enabled).toBe(true))
        expect(screen.getByRole('slider', {name: /Snow line/}).value).toBe('1000')
        expect(screen.getByRole('slider', {name: /Reference snow depth/}).value).toBe('55')

        fireEvent.change(screen.getByRole('slider', {name: /Snow line/}), {target: {value: '1850'}})
        await waitFor(() => expect(weather.snow.snowLineM).toBe(1850))
    })

    it('keeps the snowline control bounded and step-based', () => {
        weather.snow.enabled = true
        render(<WeatherSettings tooltip="right"/>)
        fireEvent.click(screen.getByRole('button', {name: 'Weather settings'}))

        const altitude = screen.getByRole('slider', {name: /Snow line/})
        expect(altitude.min).toBe('0')
        expect(altitude.max).toBe('9000')
        expect(altitude.step).toBe('50')
        expect(screen.queryByRole('spinbutton')).toBeNull()
    })
})
