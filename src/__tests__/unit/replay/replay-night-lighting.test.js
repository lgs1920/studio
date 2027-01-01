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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {JourneyReplayNightLighting} from '@Core/ui/replay/JourneyReplayNightLighting'
import {resolveJourneyReplaySkyState} from '@Core/ui/replay/JourneyReplayMoonPhase'
import {
    Cartesian2, Cartesian3, Material, PointPrimitiveCollection, PolylineCollection, SceneTransforms,
} from 'cesium'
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

/** Create a primitive collection fixture that records Cesium collection ownership. */
const makePrimitiveCollection = () => {
    const values = []
    return {
        values,
        get length() {
            return values.length
        },
        get: index => values[index],
        add: vi.fn(primitive => {
            values.push(primitive)
            return primitive
        }),
        remove: vi.fn(primitive => {
            const index = values.indexOf(primitive)
            if (index < 0) {
                return false
            }

            values.splice(index, 1)
            return true
        }),
    }
}

/** Create a visible tileset fixture whose bounding sphere covers the Eiffel Tower. */
const makeEiffelTowerTileset = ({longitude = 2.294481, latitude = 48.85837, radius = 500, show = true} = {}) => ({
    boundingSphere: {
        center: Cartesian3.fromDegrees(longitude, latitude, 35),
        radius,
    },
    show,
    tilesLoaded: true,
})

/** Stub glow-material creation so primitive ownership can be tested without a DOM canvas. */
const stubPolylineGlowMaterials = () => vi.spyOn(Material, 'fromType').mockImplementation((type, uniforms) => ({type, uniforms}))

/** Create active global light effects with optional Weather cloud settings. */
const makeReplayWeatherSettings = (cloud = {}) => ({
    cloud: {
        lightEffectEnabled: true,
        daylightEnabled: false,
        nightViewEnabled: false,
        ...cloud,
    },
})

describe('JourneyReplayNightLighting', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('projects one metre-based soft spotlight and removes it when global light effects are disabled', () => {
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
                intensity: 70,
                beamIntensity: 80,
                beamDiameterMeters: 200,
            },
            sample: {longitude: 2, latitude: 48},
            weather: makeReplayWeatherSettings(),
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
            settings: {},
            sample: {longitude: 2, latitude: 48},
            weather: makeReplayWeatherSettings({lightEffectEnabled: false}),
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
                intensity: 0,
                beamIntensity: 0,
                beamDiameterMeters: 300,
            },
            sample,
            weather: makeReplayWeatherSettings(),
        })
        const [stage] = postProcessStages.stages
        expect(stage.uniforms.nightIntensity()).toBe(0)
        expect(stage.uniforms.beamIntensity()).toBe(0)

        lighting.update({
            settings: {
                intensity: 100,
                beamIntensity: 0,
                beamDiameterMeters: 300,
            },
            sample,
            weather: makeReplayWeatherSettings(),
        })
        expect(stage.uniforms.nightIntensity()).toBe(1)
        expect(stage.uniforms.beamIntensity()).toBe(0)
        expect(stage.fragmentShader).toContain('sceneColor.rgb * (1.0 - effectiveNightIntensity + moonLight)')
    })

    it('follows Replay time for the Moon phase and limits automatic darkness and projector to solar night', () => {
        const postProcessStages = makePostProcessStages()
        const lighting = new JourneyReplayNightLighting({
            canvas: {width: 100, height: 50},
            postProcessStages,
        })
        const weather = makeReplayWeatherSettings({
            moonPhase: 'fullMoon',
            moonIntensity: 0.6,
            sceneBrightness: 1.4,
        })

        const journeyDate = {
            start: '2026-06-21T12:00:00Z',
            stop: '2026-06-21T22:00:00Z',
        }
        const noonSample = {
            longitude: 2.3522,
            latitude: 48.8566,
            timeMillis: Date.parse('2026-06-21T12:00:00.000Z'),
        }
        const noonMoonPhase = resolveJourneyReplaySkyState({
            journeyDate,
            sample: noonSample,
            replayActive: true,
        }).moonPhase

        lighting.update({
            settings: {intensity: 80, beamIntensity: 100},
            journeyDate,
            sample: noonSample,
            weather,
        })

        const [stage] = postProcessStages.stages
        expect(stage.uniforms.nightFactor()).toBe(0)
        expect(stage.uniforms.moonIllumination()).toBe(noonMoonPhase.illumination)
        expect(stage.uniforms.moonIntensity()).toBe(0.6)
        expect(stage.uniforms.sceneBrightness()).toBe(1.4)
        expect(stage.fragmentShader).toContain('clamp(nightFactor, 0.0, 1.0)')

        const midnightSample = {
            longitude: 2.3522,
            latitude: 48.8566,
            timeMillis: Date.parse('2026-06-21T00:00:00.000Z'),
        }
        const midnightMoonPhase = resolveJourneyReplaySkyState({
            journeyDate,
            sample: midnightSample,
            replayActive: true,
        }).moonPhase

        lighting.update({
            settings: {intensity: 80, beamIntensity: 100},
            sample: midnightSample,
            weather,
        })

        expect(stage.uniforms.nightFactor()).toBeGreaterThan(0.9)
        expect(stage.uniforms.moonIllumination()).toBe(midnightMoonPhase.illumination)
    })

    it('applies Fixed Weather switch changes while Replay is paused', () => {
        const postProcessStages = makePostProcessStages()
        const listeners = new Set()
        const weather = makeReplayWeatherSettings({lightEffectEnabled: false})
        const sample = {
            longitude: 2.3522,
            latitude: 48.8566,
            timeMillis: Date.parse('2026-01-15T00:00:00.000Z'),
        }
        const scene = {
            canvas: {width: 100, height: 50},
            postProcessStages,
            preRender: {
                addEventListener: vi.fn(listener => {
                    listeners.add(listener)
                    return () => listeners.delete(listener)
                }),
            },
        }
        const lighting = new JourneyReplayNightLighting(scene)

        expect(lighting.update({
            settings: {lightingMode: 'fixed'},
            sample,
            weather,
        })).toBe(false)
        expect(postProcessStages.stages).toHaveLength(0)
        expect(listeners.size).toBe(1)

        weather.cloud.lightEffectEnabled = true
        weather.cloud.nightViewEnabled = true
        Array.from(listeners).forEach(listener => listener())

        expect(postProcessStages.stages).toHaveLength(1)
        expect(postProcessStages.stages[0].uniforms.nightFactor()).toBe(1)

        weather.cloud.nightViewEnabled = false
        Array.from(listeners).forEach(listener => listener())

        expect(postProcessStages.stages).toHaveLength(0)
        expect(listeners.size).toBe(1)
        lighting.clear()
        expect(listeners.size).toBe(0)
    })

    it('applies fixed sun and moon controls and restores the original scene light', () => {
        const postProcessStages = makePostProcessStages()
        const originalLight = {intensity: 0.8}
        const globe = {
            enableLighting: false,
            dynamicAtmosphereLighting: false,
            dynamicAtmosphereLightingFromSun: true,
            getHeight: vi.fn(() => 0),
        }
        const scene = {
            canvas: {width: 100, height: 50},
            light: originalLight,
            globe,
            postProcessStages,
        }
        const lighting = new JourneyReplayNightLighting(scene)
        const sample = {
            longitude: 2.3522,
            latitude: 48.8566,
            timeMillis: Date.parse('2026-06-21T08:00:00.000Z'),
        }
        const daylightWeather = {
            cloud: {
                lightEffectEnabled: true,
                daylightEnabled: true,
                nightViewEnabled: false,
                sunEffectMode: 'sunset',
                sunAzimuth: 240,
                sunElevation: -30,
                sunriseIntensity: 0.7,
                sunsetIntensity: 0.45,
                moonPhase: 'waxingGibbous',
                moonIntensity: 0.8,
                sceneBrightness: 1.4,
            },
        }

        lighting.update({
            settings: {
                lightingMode: 'fixed',
            },
            sample,
            weather: daylightWeather,
        })

        expect(postProcessStages.stages).toHaveLength(0)
        expect(scene.light.intensity).toBeGreaterThan(0)
        expect(scene.light.intensity).toBeLessThan(0.8)
        expect(globe.enableLighting).toBe(true)
        expect(globe.dynamicAtmosphereLighting).toBe(true)
        expect(globe.dynamicAtmosphereLightingFromSun).toBe(false)

        const nightSample = {
            ...sample,
            timeMillis: Date.parse('2026-06-21T00:00:00.000Z'),
        }
        const nightWeather = {
            cloud: {...daylightWeather.cloud, daylightEnabled: false, nightViewEnabled: true},
        }
        lighting.update({
            settings: {lightingMode: 'fixed'},
            sample: nightSample,
            weather: nightWeather,
        })

        const [stage] = postProcessStages.stages
        expect(stage.uniforms.nightFactor()).toBe(1)
        expect(stage.uniforms.moonIllumination()).toBe(0.854)
        expect(scene.light).toBe(originalLight)

        lighting.clear()

        expect(scene.light).toBe(originalLight)
        expect(globe.enableLighting).toBe(false)
        expect(globe.dynamicAtmosphereLighting).toBe(false)
        expect(globe.dynamicAtmosphereLightingFromSun).toBe(true)
    })

    it('does not install a stage without a valid Journey marker', () => {
        const postProcessStages = makePostProcessStages()
        const lighting = new JourneyReplayNightLighting({postProcessStages})

        expect(lighting.update({
            settings: {},
            sample: {longitude: Number.NaN, latitude: 48},
            weather: makeReplayWeatherSettings(),
        })).toBe(false)
        expect(postProcessStages.add).not.toHaveBeenCalled()
    })

    it('adds glowing orange tower sections and a blue summit beacon at night, then releases them', () => {
        stubPolylineGlowMaterials()
        const postProcessStages = makePostProcessStages()
        const primitives = makePrimitiveCollection()
        primitives.values.push(makeEiffelTowerTileset())
        const scene = {
            canvas: {width: 1000, height: 500},
            frameState: {frameNumber: 8},
            globe: {getHeight: vi.fn(() => 35)},
            postProcessStages,
            primitives,
        }
        vi.spyOn(SceneTransforms, 'worldToDrawingBufferCoordinates').mockImplementation((_scene, _position, result) => (
            Cartesian2.clone(new Cartesian2(500, 250), result)
        ))
        const lighting = new JourneyReplayNightLighting(scene)

        lighting.update({
            settings: {intensity: 80},
            sample: {
                longitude: 2.294481,
                latitude: 48.85837,
                progress: 0.35,
                timeMillis: new Date('2026-12-31T23:00:00.000Z').getTime(),
            },
            weather: makeReplayWeatherSettings(),
        })

        expect(primitives.values).toHaveLength(3)
        const [, towerLines, sparklePoints] = primitives.values
        expect(towerLines).toBeInstanceOf(PolylineCollection)
        expect(towerLines.length).toBeGreaterThan(40)
        expect(sparklePoints).toBeInstanceOf(PointPrimitiveCollection)
        expect(sparklePoints.length).toBeGreaterThan(40)
        expect(sparklePoints.get(sparklePoints.length - 1).color.blue)
            .toBeGreaterThan(sparklePoints.get(sparklePoints.length - 1).color.red)
        const summitBeam = towerLines.get(towerLines.length - 1)
        const firstBeamEndpoint = Cartesian3.clone(summitBeam.positions[1], new Cartesian3())

        const [stage] = postProcessStages.stages
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(1)
        expect(stage.uniforms.eiffelBlueBeamEnabled()).toBe(1)
        expect(stage.fragmentShader).toContain('insideEiffelBounds')
        expect(stage.fragmentShader).toContain('eiffelBeamShapeMask')

        lighting.update({
            settings: {intensity: 80},
            sample: {
                longitude: 2.294481,
                latitude: 48.85837,
                progress: 0.6,
                timeMillis: new Date('2026-12-31T23:00:00.000Z').getTime(),
            },
            weather: makeReplayWeatherSettings(),
        })

        expect(Cartesian3.equals(firstBeamEndpoint, summitBeam.positions[1])).toBe(false)

        lighting.update({
            settings: {},
            sample: {longitude: 2.294481, latitude: 48.85837},
            weather: makeReplayWeatherSettings({lightEffectEnabled: false}),
        })

        expect(postProcessStages.stages).toHaveLength(0)
        expect(primitives.values).toHaveLength(1)
        expect(primitives.remove).toHaveBeenCalledTimes(2)
    })

    it('shows the tower lights only while a visible 3D Tileset covers the Eiffel Tower', () => {
        stubPolylineGlowMaterials()
        const postProcessStages = makePostProcessStages()
        const primitives = makePrimitiveCollection()
        const listeners = new Set()
        const preRender = {
            addEventListener: vi.fn(listener => {
                listeners.add(listener)
                return () => listeners.delete(listener)
            }),
            raise: () => [...listeners].forEach(listener => listener()),
        }
        vi.spyOn(SceneTransforms, 'worldToDrawingBufferCoordinates').mockImplementation((_scene, _position, result) => (
            Cartesian2.clone(new Cartesian2(500, 250), result)
        ))
        const lighting = new JourneyReplayNightLighting({
            canvas: {width: 1000, height: 500},
            frameState: {frameNumber: 14},
            globe: {getHeight: vi.fn(() => 35)},
            postProcessStages,
            primitives,
            preRender,
        })
        const sample = {
            longitude: 2.294481,
            latitude: 48.85837,
            progress: 0.4,
            timeMillis: new Date('2026-12-31T23:00:00.000Z').getTime(),
        }

        lighting.update({settings: {intensity: 80}, sample, weather: makeReplayWeatherSettings()})
        const [stage] = postProcessStages.stages
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(0)
        expect(primitives.values).toHaveLength(0)

        primitives.values.push(makeEiffelTowerTileset({longitude: 3.1}))
        preRender.raise()
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(0)
        expect(primitives.values).toHaveLength(1)

        const eiffelTileset = makeEiffelTowerTileset()
        primitives.values.push(eiffelTileset)
        preRender.raise()
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(1)
        expect(stage.uniforms.eiffelBlueBeamEnabled()).toBe(1)
        expect(primitives.values).toHaveLength(4)

        eiffelTileset.show = false
        preRender.raise()
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(0)
        expect(stage.uniforms.eiffelBlueBeamEnabled()).toBe(0)
        expect(primitives.values).toHaveLength(2)

        lighting.clear()
        expect(listeners.size).toBe(0)
    })

    it('turns the Eiffel Tower lights on in daylight when weather fog lowers visibility over the tower', () => {
        stubPolylineGlowMaterials()
        const postProcessStages = makePostProcessStages()
        const primitives = makePrimitiveCollection()
        primitives.values.push(makeEiffelTowerTileset())
        const listeners = new Set()
        const preRender = {
            addEventListener: vi.fn(listener => {
                listeners.add(listener)
                return () => listeners.delete(listener)
            }),
            raise: () => [...listeners].forEach(listener => listener()),
        }
        const weather = {fog: {enabled: true, intensity: 0.49, minHeight: 0, maxHeight: 1000}}
        const lighting = new JourneyReplayNightLighting({
            canvas: {width: 1000, height: 500},
            frameState: {frameNumber: 12},
            globe: {getHeight: vi.fn(() => 35)},
            postProcessStages,
            primitives,
            preRender,
        })
        const sample = {
            longitude: 2.294481,
            latitude: 48.85837,
            progress: 0.4,
            timeMillis: new Date('2026-06-21T11:00:00.000Z').getTime(),
        }

        lighting.update({
            settings: {intensity: 50},
            sample,
            weather: {cloud: {lightEffectEnabled: true}, fog: weather.fog},
        })
        const [stage] = postProcessStages.stages
        expect(primitives.values).toHaveLength(1)
        expect(listeners.size).toBe(1)

        weather.fog.intensity = 0.6
        preRender.raise()

        expect(primitives.values).toHaveLength(3)
        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(1)

        weather.fog.intensity = 0.49
        preRender.raise()

        expect(stage.uniforms.eiffelTowerLightEnabled()).toBe(0)
        lighting.clear()
        expect(listeners.size).toBe(0)
    })
})
