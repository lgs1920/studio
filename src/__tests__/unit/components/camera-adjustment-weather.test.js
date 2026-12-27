/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-adjustment-weather.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {createCameraAdjustmentWeather} from '@Components/MainUI/CameraAdjustmentWeather'
import {Math as CesiumMath} from 'cesium'
import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
    createSnowController: vi.fn(),
    createFogStage: vi.fn(),
    updateFogStage: vi.fn(),
    snowController: null,
    fogStage: null,
}))

vi.mock('@Core/ui/JourneySnowFilter', () => ({
    createJourneySnowFilterController: options => mocks.createSnowController(options),
}))

vi.mock('@Core/ui/JourneyFogRenderer', () => ({
    createJourneyFogStage: settings => mocks.createFogStage(settings),
    updateJourneyFogStage: (stage, settings) => mocks.updateFogStage(stage, settings),
}))

/** Create the scene-owned resources touched by the preview weather lifecycle. */
const createScene = () => ({
    globe: {},
    primitives: {},
    postProcessStages: {
        add: vi.fn(stage => stage),
        remove: vi.fn(),
    },
    requestRender: vi.fn(),
})

describe('camera adjustment preview weather', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.snowController = {setSettings: vi.fn(), destroy: vi.fn()}
        mocks.fogStage = {id: 'camera-adjustment-fog'}
        mocks.createSnowController.mockReturnValue(mocks.snowController)
        mocks.createFogStage.mockReturnValue(mocks.fogStage)
    })

    it('applies the app snow and fog settings to resources owned by the preview scene', () => {
        const scene = createScene()
        const source = {
            camera: {
                positionCartographic: {
                    longitude: CesiumMath.toRadians(6),
                    latitude: CesiumMath.toRadians(45),
                },
            },
        }
        const settings = {
            snow: {enabled: true, depthCm: 72, snowLineM: 1450, transitionHeightM: 180, maxSlopeDeg: 42},
            fog: {
                enabled: true,
                minHeight: 200,
                maxHeight: 1700,
                intensity: 0.7,
                shade: 0.3,
                continuity: 0.5,
                bottomFadeHeight: 20,
                topFadeHeight: 40,
            },
            cloud: {enabled: false},
        }
        const weather = createCameraAdjustmentWeather({scene, source, initialSettings: settings})

        expect(mocks.createSnowController).toHaveBeenCalledOnce()
        const snowControllerOptions = mocks.createSnowController.mock.calls[0][0]
        expect(snowControllerOptions.scene).toBe(scene)
        expect(snowControllerOptions.origin.longitude).toBeCloseTo(6)
        expect(snowControllerOptions.origin.latitude).toBeCloseTo(45)
        expect(mocks.snowController.setSettings).toHaveBeenCalledWith(expect.objectContaining({
            enabled: true,
            depthCm: 72,
            snowLineM: 1450,
            transitionHeightM: 180,
            maxSlopeDeg: 42,
        }))
        expect(mocks.createFogStage).toHaveBeenCalledWith(expect.objectContaining({
            enabled: true,
            minHeight: 200,
            maxHeight: 1700,
            intensity: 0.7,
            shade: 0.3,
        }))
        expect(scene.postProcessStages.add).toHaveBeenCalledWith(mocks.fogStage)
        expect(scene.requestRender).toHaveBeenCalled()

        weather.destroy()

        expect(scene.postProcessStages.remove).toHaveBeenCalledWith(mocks.fogStage)
        expect(mocks.snowController.destroy).toHaveBeenCalledOnce()
    })

    it('updates fog uniforms, respects cloud precedence, and disables snow without leaking controllers', () => {
        const scene = createScene()
        const initialSettings = {
            snow: {enabled: true, depthCm: 55},
            fog: {enabled: true, minHeight: 100, maxHeight: 1400, intensity: 0.6},
            cloud: {enabled: false},
        }
        const weather = createCameraAdjustmentWeather({scene, initialSettings})

        weather.setSettings({
            ...initialSettings,
            fog: {...initialSettings.fog, intensity: 0.25},
        })
        expect(mocks.updateFogStage).toHaveBeenCalledWith(mocks.fogStage, expect.objectContaining({intensity: 0.25}))

        weather.setSettings({
            ...initialSettings,
            cloud: {enabled: true},
        })
        expect(scene.postProcessStages.remove).toHaveBeenCalledWith(mocks.fogStage)
        expect(mocks.updateFogStage).toHaveBeenCalledOnce()
        expect(mocks.snowController.setSettings).toHaveBeenLastCalledWith(expect.objectContaining({enabled: true}))

        weather.setSettings({
            ...initialSettings,
            snow: {...initialSettings.snow, enabled: false},
            fog: {...initialSettings.fog, enabled: false},
            cloud: {enabled: false},
        })
        expect(mocks.snowController.setSettings).toHaveBeenLastCalledWith(expect.objectContaining({enabled: false}))

        weather.destroy()
        expect(mocks.snowController.destroy).toHaveBeenCalledOnce()
        expect(weather.setSettings(initialSettings)).toBe(false)
    })

    it('creates snow rendering only when the setting is enabled', () => {
        const scene = createScene()
        const weather = createCameraAdjustmentWeather({
            scene,
            initialSettings: {snow: {enabled: false}, fog: {enabled: false}, cloud: {enabled: false}},
        })

        expect(mocks.createSnowController).not.toHaveBeenCalled()
        weather.setSettings({snow: {enabled: true}, fog: {enabled: false}, cloud: {enabled: false}})
        expect(mocks.createSnowController).toHaveBeenCalledOnce()

        weather.destroy()
        expect(mocks.snowController.destroy).toHaveBeenCalledOnce()
    })
})
