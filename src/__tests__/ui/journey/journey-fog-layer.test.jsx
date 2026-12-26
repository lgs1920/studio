/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-fog-layer.test.jsx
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

import { JourneyFogLayer } from '@Components/cesium/JourneyFogLayer'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@Utils/ValtioUtils', () => ({
    useProxyValue: (store, selector, fallback) => selector(store) ?? fallback,
}))

describe('JourneyFogLayer', () => {
    const previousLgs = globalThis.lgs

    afterEach(() => {
        cleanup()
        globalThis.lgs = previousLgs
    })

    it('adds one fog stage, updates its uniforms, and removes it when the layer unmounts', () => {
        const weather = {
            fog: {
                enabled: true,
                minHeight: 300,
                maxHeight: 1700,
                intensity: 0.6,
                shade: 0.3,
                continuity: 0.4,
                bottomFadeHeight: 55,
                topFadeHeight: 105,
            },
        }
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
        globalThis.lgs = {settings: {ui: {weather}}, scene}

        const view = render(<JourneyFogLayer/>)
        const stage = stages[0]
        expect(stageCollection.add).toHaveBeenCalledTimes(1)
        expect(stage.uniforms.fogMinHeight).toBe(300)
        expect(stage.uniforms.fogMaxHeight).toBe(1700)
        expect(stage.uniforms.fogIntensity).toBe(0.6)
        expect(stage.uniforms.fogShade).toBe(0.3)
        expect(stage.uniforms.fogContinuity).toBe(0.4)
        expect(stage.uniforms.fogBottomFadeHeight).toBe(55)
        expect(stage.uniforms.fogTopFadeHeight).toBe(105)

        weather.fog = {
            enabled: true,
            minHeight: 500,
            maxHeight: 2200,
            intensity: 0.9,
            shade: 0.8,
            continuity: 1,
            bottomFadeHeight: 70,
            topFadeHeight: 160,
        }
        view.rerender(<JourneyFogLayer/>)
        expect(stageCollection.add).toHaveBeenCalledTimes(1)
        expect(stage.uniforms.fogMinHeight).toBe(500)
        expect(stage.uniforms.fogMaxHeight).toBe(2200)
        expect(stage.uniforms.fogIntensity).toBe(0.9)
        expect(stage.uniforms.fogShade).toBe(0.8)
        expect(stage.uniforms.fogContinuity).toBe(1)
        expect(stage.uniforms.fogBottomFadeHeight).toBe(70)
        expect(stage.uniforms.fogTopFadeHeight).toBe(160)

        view.unmount()
        expect(stageCollection.remove).toHaveBeenCalledWith(stage)
        expect(stages).toHaveLength(0)
        expect(stage.isDestroyed()).toBe(true)
    })
})
