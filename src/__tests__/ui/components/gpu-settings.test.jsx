/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: gpu-settings.test.jsx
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

import {act, cleanup, fireEvent, render} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

vi.mock('@awesome.me/webawesome/dist/react', async () => {
    const React = await import('react')
    const {createComponent} = await import('../../../../node_modules/@lit/react/create-component.js')
    const components = {}
    for (const name of ['divider', 'icon', 'slider', 'switch']) {
        const {default: elementClass} = await import(`../../../../node_modules/@awesome.me/webawesome/dist/components/${name}/${name}.js`)
        const componentName = `Wa${name[0].toUpperCase()}${name.slice(1)}`
        components[componentName] = createComponent({react: React, tagName: `wa-${name}`, elementClass})
    }
    return components
})

import {GpuSettings} from '@Components/Settings/application/general/GpuSettings'

const applyGpuSettings = vi.fn()

beforeEach(() => {
    applyGpuSettings.mockClear()
    vi.stubGlobal('lgs', {
        settings: {
            app: proxy({
                gpu: {
                    mapResolutionScale: 2,
                    reduceMapResolutionDuringOrbit: false,
                    terrainQuality: 'medium',
                    terrainQualityDuringContinuousCameraMotion: 'low',
                    reduceMsaaDuringContinuousCameraMotion: true,
                    disableShadowsDuringContinuousCameraMotion: true,
                },
            }),
        },
    })
    vi.stubGlobal('__', {ui: {cameraManager: {applyGpuSettings}}})
})

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
})

describe('GPU settings controls', () => {
    it('shows marked sharpness and terrain sliders with value tooltips', () => {
        const {container} = render(<GpuSettings/>)
        const [sharpness, terrain, motionTerrain] = container.querySelectorAll('wa-slider')
        const [orbitSwitch, msaaSwitch, shadowsSwitch] = container.querySelectorAll('wa-switch')
        const sharpnessLabels = sharpness.nextElementSibling

        expect(container.querySelector('[slot="summary"]').textContent.trim()).toBe('GPU Load Settings')
        expect(sharpness.label).toBe('Map background sharpness')
        expect(sharpness.min).toBe(1)
        expect(sharpness.max).toBe(2)
        expect(sharpness.step).toBe(1)
        expect(sharpness.withMarkers).toBe(true)
        expect(sharpness.withTooltip).toBe(true)
        expect(sharpness.valueFormatter(1)).toBe('Low')
        expect(sharpness.valueFormatter(2)).toBe('Standard')
        expect([...sharpnessLabels.children].map(element => element.textContent)).toEqual(['Low', 'Standard'])

        expect(terrain.label).toBe('Terrain quality')
        expect(terrain.withMarkers).toBe(true)
        expect(terrain.withTooltip).toBe(true)
        expect(terrain.valueFormatter(0)).toBe('Low')
        expect(terrain.valueFormatter(1)).toBe('Medium')
        expect(terrain.valueFormatter(2)).toBe('High')
        expect(terrain.hint).toBe('This is the terrain quality outside continuous camera movement.')
        expect(motionTerrain.label).toBe('Terrain quality during camera movement')
        expect(motionTerrain.valueFormatter(0)).toBe('Low')
        expect(motionTerrain.valueFormatter(1)).toBe('Medium')
        expect(motionTerrain.valueFormatter(2)).toBe('High')
        expect(motionTerrain.hint).toBe('Applies during rotation and panorama.')
        expect(orbitSwitch.textContent).toContain('Use Low sharpness during orbit')
        expect(msaaSwitch.checked).toBe(true)
        expect(msaaSwitch.textContent).toContain('Reduce MSAA during continuous movement')
        expect(msaaSwitch.hint).toBe('Applies during rotation and panorama.')
        expect(shadowsSwitch.checked).toBe(true)
        expect(shadowsSwitch.textContent).toContain('Disable shadows during continuous movement')
        expect(shadowsSwitch.hint).toBe('Applies during rotation and panorama.')
    })

    it('persists each selection and reapplies the active map settings', async () => {
        const {container} = render(<GpuSettings/>)
        const [sharpness, terrain, motionTerrain] = container.querySelectorAll('wa-slider')
        const [orbitSwitch, msaaSwitch, shadowsSwitch] = container.querySelectorAll('wa-switch')

        await act(async () => { fireEvent.change(sharpness, {target: {value: '1'}}) })
        expect(lgs.settings.app.gpu.mapResolutionScale).toBe(1)
        expect(applyGpuSettings).toHaveBeenCalledOnce()

        await act(async () => { fireEvent.change(orbitSwitch, {target: {checked: true}}) })
        expect(lgs.settings.app.gpu.reduceMapResolutionDuringOrbit).toBe(true)
        expect(applyGpuSettings).toHaveBeenCalledTimes(2)

        await act(async () => { fireEvent.change(terrain, {target: {value: '2'}}) })
        expect(lgs.settings.app.gpu.terrainQuality).toBe('high')
        expect(applyGpuSettings).toHaveBeenCalledTimes(3)

        await act(async () => { fireEvent.change(motionTerrain, {target: {value: '1'}}) })
        expect(lgs.settings.app.gpu.terrainQualityDuringContinuousCameraMotion).toBe('medium')
        expect(applyGpuSettings).toHaveBeenCalledTimes(4)

        await act(async () => { fireEvent.change(msaaSwitch, {target: {checked: false}}) })
        expect(lgs.settings.app.gpu.reduceMsaaDuringContinuousCameraMotion).toBe(false)
        expect(applyGpuSettings).toHaveBeenCalledTimes(5)

        await act(async () => { fireEvent.change(shadowsSwitch, {target: {checked: false}}) })
        expect(lgs.settings.app.gpu.disableShadowsDuringContinuousCameraMotion).toBe(false)
        expect(applyGpuSettings).toHaveBeenCalledTimes(6)
    })
})
