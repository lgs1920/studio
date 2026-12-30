/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-night-lighting.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-30
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {JourneyReplayNightLighting} from '@Core/ui/replay/JourneyReplayNightLighting'
import {Cartesian2, SceneTransforms} from 'cesium'
import {afterEach, describe, expect, it, vi} from 'vitest'

/** Create a scene post-process collection that records stage ownership. */
const makePostProcessStages = () => {
    const stages = []
    return {
        stages,
        add: vi.fn(stage => {
            stages.push(stage)
            return stage
        }),
        remove: vi.fn(stage => {
            const index = stages.indexOf(stage)
            if (index < 0) {
                return false
            }

            stages.splice(index, 1)
            return true
        }),
    }
}

describe('JourneyReplayNightLighting', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('projects one metre-based soft spotlight and removes it when disabled', () => {
        const postProcessStages = makePostProcessStages()
        const scene = {
            canvas: {width: 1000, height: 500},
            frameState: {frameNumber: 8},
            globe: {getHeight: vi.fn(() => 120)},
            postProcessStages,
        }
        const projectedPositions = [
            new Cartesian2(500, 250),
            new Cartesian2(600, 250),
            new Cartesian2(500, 200),
        ]
        let projectionIndex = 0
        vi.spyOn(SceneTransforms, 'worldToDrawingBufferCoordinates').mockImplementation((_scene, _position, result) => {
            const projected = projectedPositions[projectionIndex % projectedPositions.length]
            projectionIndex += 1
            return Cartesian2.clone(projected, result)
        })
        const lighting = new JourneyReplayNightLighting(scene)

        expect(lighting.update({
            settings: {
                enabled: true,
                intensity: 70,
                beamIntensity: 80,
                beamDiameterMeters: 200,
            },
            sample: {longitude: 2, latitude: 48},
        })).toBe(true)
        expect(postProcessStages.add).toHaveBeenCalledTimes(1)

        const [stage] = postProcessStages.stages
        expect(stage.uniforms.nightIntensity()).toBe(0.7)
        expect(stage.uniforms.beamIntensity()).toBe(0.8)
        const lightCenter = stage.uniforms.lightCenter()
        const lightEast = stage.uniforms.lightEast()
        const lightNorth = stage.uniforms.lightNorth()
        expect(lightCenter.x).toBeCloseTo(0.5)
        expect(lightCenter.y).toBeCloseTo(0.5)
        expect(lightEast.x).toBeCloseTo(0.1)
        expect(lightEast.y).toBeCloseTo(0)
        expect(lightNorth.x).toBeCloseTo(0)
        expect(lightNorth.y).toBeCloseTo(0.1)
        expect(projectionIndex).toBe(3)
        expect(stage.fragmentShader).toContain('smoothstep(0.52, 1.0, distanceFromLight)')
        expect(stage.fragmentShader).toContain('litColor += sceneColor.rgb * beam * 2')
        expect(stage.fragmentShader).toContain('litColor += vec3(1.0) * beam * 0.18')

        expect(lighting.update({
            settings: {enabled: false},
            sample: {longitude: 2, latitude: 48},
        })).toBe(false)
        expect(postProcessStages.remove).toHaveBeenCalledWith(stage)
        expect(postProcessStages.stages).toHaveLength(0)
    })

    it('maps night intensity endpoints to normal light and full darkness', () => {
        const postProcessStages = makePostProcessStages()
        const lighting = new JourneyReplayNightLighting({
            canvas: {width: 100, height: 50},
            postProcessStages,
        })
        const sample = {longitude: 2, latitude: 48}

        lighting.update({
            settings: {
                enabled: true,
                intensity: 0,
                beamIntensity: 0,
                beamDiameterMeters: 300,
            },
            sample,
        })
        const [stage] = postProcessStages.stages
        expect(stage.uniforms.nightIntensity()).toBe(0)
        expect(stage.uniforms.beamIntensity()).toBe(0)

        lighting.update({
            settings: {
                enabled: true,
                intensity: 100,
                beamIntensity: 0,
                beamDiameterMeters: 300,
            },
            sample,
        })
        expect(stage.uniforms.nightIntensity()).toBe(1)
        expect(stage.uniforms.beamIntensity()).toBe(0)
        expect(stage.fragmentShader).toContain('1.0 - clamp(nightIntensity, 0.0, 1.0)')
    })

    it('does not install a stage without a valid Journey marker', () => {
        const postProcessStages = makePostProcessStages()
        const lighting = new JourneyReplayNightLighting({postProcessStages})

        expect(lighting.update({
            settings: {enabled: true},
            sample: {longitude: Number.NaN, latitude: 48},
        })).toBe(false)
        expect(postProcessStages.add).not.toHaveBeenCalled()
    })
})
