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
 * Last modified: 2027-01-02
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
    for (const name of ['divider', 'icon', 'radio', 'radio-group', 'slider', 'switch', 'tooltip']) {
        const {default: elementClass} = await import(`../../../../node_modules/@awesome.me/webawesome/dist/components/${name}/${name}.js`)
        const componentName = `Wa${name.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('')}`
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
    it('shows explicit GPU labels, descriptions, and marked sliders', () => {
        const {container} = render(<GpuSettings/>)
        const mapResolution = container.querySelector('wa-radio-group')
        const resolutionChoices = [...mapResolution.querySelectorAll('wa-radio')]
        const [terrain, motionTerrain] = container.querySelectorAll('wa-slider')
        const [orbitSwitch, msaaSwitch, shadowsSwitch] = container.querySelectorAll('wa-switch')
        const tooltips = [...container.querySelectorAll('wa-tooltip')]

        expect(container.querySelector('[slot="summary"]').textContent.trim()).toBe('GPU rendering settings')
        expect(mapResolution.label).toBe('Map resolution')
        expect(mapResolution.size).toBe('s')
        expect(mapResolution.classList.contains('gpu-map-resolution-control')).toBe(true)
        expect(mapResolution.hasAttribute('label-at-start')).toBe(true)
        expect(mapResolution.orientation).toBe('horizontal')
        expect(mapResolution.value).toBe('2')
        expect(resolutionChoices.map(choice => choice.value)).toEqual(['1', '2'])
        expect(resolutionChoices.map(choice => choice.appearance)).toEqual(['button', 'button'])
        expect(resolutionChoices.map(choice => choice.textContent.trim())).toEqual(['Low', 'Standard'])
        expect(container.querySelector('h3').textContent).toBe('During camera movement')

        expect(terrain.label).toBe('Terrain detail')
        expect(terrain.withMarkers).toBe(true)
        expect(terrain.withTooltip).toBe(true)
        expect(terrain.valueFormatter(0)).toBe('Low')
        expect(terrain.valueFormatter(1)).toBe('Medium')
        expect(terrain.valueFormatter(2)).toBe('High')
        expect(motionTerrain.label).toBe('Terrain detail')
        expect(motionTerrain.valueFormatter(0)).toBe('Low')
        expect(motionTerrain.valueFormatter(1)).toBe('Medium')
        expect(motionTerrain.valueFormatter(2)).toBe('High')
        expect(orbitSwitch.size).toBe('xs')
        expect(orbitSwitch.hasAttribute('label-at-start')).toBe(true)
        expect(orbitSwitch.hasAttribute('width-auto')).toBe(false)
        expect(orbitSwitch.textContent).toContain('Reduce resolution')
        expect(msaaSwitch.checked).toBe(true)
        expect(msaaSwitch.size).toBe('xs')
        expect(msaaSwitch.hasAttribute('label-at-start')).toBe(true)
        expect(msaaSwitch.hasAttribute('width-auto')).toBe(false)
        expect(msaaSwitch.textContent).toContain('Reduce antialiasing')
        expect(shadowsSwitch.checked).toBe(true)
        expect(shadowsSwitch.size).toBe('xs')
        expect(shadowsSwitch.hasAttribute('label-at-start')).toBe(true)
        expect(shadowsSwitch.hasAttribute('width-auto')).toBe(false)
        expect(shadowsSwitch.textContent).toContain('Disable shadows')
        expect([mapResolution, terrain, motionTerrain, orbitSwitch, msaaSwitch, shadowsSwitch]
            .every(control => !control.hint)).toBe(true)
        expect(tooltips).toHaveLength(6)
        expect(tooltips.map(tooltip => tooltip.for)).toEqual([
            'gpu-map-resolution',
            'gpu-terrain-detail',
            'gpu-reduce-map-resolution-during-orbit',
            'gpu-terrain-detail-during-camera-movement',
            'gpu-reduce-msaa-during-camera-movement',
            'gpu-disable-shadows-during-camera-movement',
        ])
        expect(tooltips.every(tooltip => tooltip.textContent.trim().length > 0)).toBe(true)
    })

    it('persists each selection and reapplies the active map settings', async () => {
        const {container} = render(<GpuSettings/>)
        const mapResolution = container.querySelector('wa-radio-group')
        const [terrain, motionTerrain] = container.querySelectorAll('wa-slider')
        const [orbitSwitch, msaaSwitch, shadowsSwitch] = container.querySelectorAll('wa-switch')

        await act(async () => { fireEvent.change(mapResolution, {target: {value: '1'}}) })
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
