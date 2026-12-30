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
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WeatherControls } from '@Components/MainUI/WeatherSettings'
import { JourneyFogLayer } from '@Components/cesium/JourneyFogLayer'
import { cancelJourneyFogPreview } from '@Core/ui/JourneyFogPreview'
import { cancelJourneySnowPreview, subscribeJourneySnowPreview } from '@Core/ui/JourneySnowFilter'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { proxy, subscribe } from 'valtio'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/MainUI/CloudControls', () => ({CloudControls: () => null, CloudSunControls: () => null}))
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
    const WaTabGroup = ({children}) => <div>{children}</div>
    const WaTab = ({children}) => <button type="button">{children}</button>
    const WaTabPanel = ({children}) => <section>{children}</section>

    return {
        WaButton: () => null,
        WaCallout: ({children}) => <aside>{children}</aside>,
        WaCard,
        WaDivider: () => null,
        WaIcon: () => null,
        WaNumberInput,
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
