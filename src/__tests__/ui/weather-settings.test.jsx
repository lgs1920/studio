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
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WeatherControls } from '@Components/MainUI/WeatherSettings'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/WaDrawerNonModal', () => ({default: () => null}))

vi.mock('@awesome.me/webawesome/dist/react', () => {
    /** Render the weather section content without Web Awesome shadow DOM. */
    const WaCard = ({children}) => <section>{children}</section>
    /** Render a native checkbox for the weather toggle. */
    const WaSwitch = ({checked, children, onChange}) => (
        <label>
            <input type="checkbox" aria-label={children} checked={checked} onChange={onChange}/>
            {children}
        </label>
    )
    /** Render a labeled numeric input for altitude controls. */
    const WaNumberInput = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )
    /** Render a labeled range input for weather blend controls. */
    const WaSlider = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="range" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )

    return {
        WaButton: () => null,
        WaCard,
        WaDivider: () => null,
        WaIcon: () => null,
        WaNumberInput,
        WaSlider,
        WaSwitch,
        WaTooltip: () => null,
    }
})

describe('application weather settings', () => {
    const previousLgs = globalThis.lgs

    afterEach(() => {
        cleanup()
        globalThis.lgs = previousLgs
    })

    it('persists full fog continuity independently of intensity', async () => {
        const weather = proxy({
            snow: {enabled: false},
            fog: {enabled: true, minHeight: 0, maxHeight: 1000, intensity: 0.1, shade: 0.5, continuity: 0},
        })
        globalThis.lgs = {settings: {ui: {weather}}}
        render(<WeatherControls/>)
        fireEvent.click(screen.getByText('Fog'))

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
        globalThis.lgs = {settings: {ui: {weather}}}
        render(<WeatherControls/>)
        fireEvent.click(screen.getByText('Fog'))

        expect(screen.getByRole('slider', {name: 'Top fade length'}).value).toBe('30')
        expect(screen.queryByRole('slider', {name: 'Bottom fade length'})).toBeNull()
        fireEvent.change(screen.getByRole('spinbutton', {name: 'Minimum fog altitude'}), {target: {value: '250'}})

        await waitFor(() => expect(weather.fog.minHeight).toBe(250))
        const bottomFadeSlider = screen.getByRole('slider', {name: 'Bottom fade length'})
        const topFadeSlider = screen.getByRole('slider', {name: 'Top fade length'})
        expect(bottomFadeSlider.value).toBe('30')
        expect(topFadeSlider.value).toBe('30')
        expect(bottomFadeSlider.max).toBe('120')
        expect(topFadeSlider.max).toBe('120')

        fireEvent.change(topFadeSlider, {target: {value: '120'}})
        await waitFor(() => expect(weather.fog.topFadeHeight).toBe(120))
        expect(screen.getByRole('slider', {name: 'Bottom fade length'}).max).toBe('30')

        fireEvent.change(topFadeSlider, {target: {value: '70'}})
        await waitFor(() => expect(weather.fog.topFadeHeight).toBe(70))
        fireEvent.change(screen.getByRole('slider', {name: 'Bottom fade length'}), {target: {value: '75'}})
        await waitFor(() => expect(weather.fog.bottomFadeHeight).toBe(75))
        expect(weather.fog.bottomFadeHeight + weather.fog.topFadeHeight).toBeLessThanOrEqual(150)
    })
})
