/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-snow-settings.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, describe, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import YAML from 'yaml'
import {Journey} from '@Core/Journey'
import {
    DEFAULT_APP_SNOW_DEPTH_CM, DEFAULT_APP_SNOW_LINE_M, DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
    DEFAULT_APP_SNOW_LIGHT_PERCENT, DEFAULT_APP_SNOW_SHADOW_PERCENT,
    DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
    normalizeAppSnowSettings,
} from '@Core/ui/AppWeatherSettings'
import {
    createJourneySnowFilterController, createSnowFilter, MAX_SNOW_SURFACE_BLEND, normalizeSnowOptions,
} from '@Core/ui/JourneySnowFilter'

/** Create a small event implementation for deterministic Cesium lifecycle tests. */
const createEvent = () => {
    const listeners = new Set()

    return {
        addEventListener(listener) {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        removeEventListener(listener) {
            listeners.delete(listener)
        },
        raiseEvent(...args) {
            listeners.forEach(listener => listener(...args))
        },
        get numberOfListeners() {
            return listeners.size
        },
    }
}

/** Provide Cesium-shaped GPU objects without requiring a WebGL context. */
const createCesiumTestAdapter = () => {
    class Cartesian3 {
        constructor(x = 0, y = 0, z = 0) {
            this.x = x
            this.y = y
            this.z = z
        }

        static fromDegrees(longitude, latitude, height) {
            return new Cartesian3(longitude, latitude, height)
        }
    }

    Cartesian3.UNIT_X = new Cartesian3(1, 0, 0)
    Cartesian3.UNIT_Y = new Cartesian3(0, 1, 0)

    class Material {
        constructor({fabric}) {
            this.uniforms = {...fabric.uniforms}
            this.source = fabric.source
            this.destroyed = false
        }

        isDestroyed() {
            return this.destroyed
        }

        destroy() {
            this.destroyed = true
        }
    }

    class CustomShader {
        constructor({uniforms, fragmentShaderText}) {
            this.uniforms = uniforms
            this.source = fragmentShaderText
            this.destroyed = false
        }

        isDestroyed() {
            return this.destroyed
        }

        setUniform(name, value) {
            this.uniforms[name].value = value
        }

        destroy() {
            this.destroyed = true
        }
    }

    return {
        Cartesian3,
        CustomShader,
        Material,
        UniformType: {FLOAT: 'float', VEC3: 'vec3'},
        Transforms: {eastNorthUpToFixedFrame: origin => origin},
        Matrix4: {
            multiplyByPointAsVector: (_frame, axis, result) => {
                result.x = axis.x
                result.y = axis.y
                result.z = axis.z
                return result
            },
        },
    }
}

/** Create a primitive collection that emits the public add and remove events. */
const createPrimitiveCollection = initial => {
    const primitives = [...initial]

    return {
        primitiveAdded: createEvent(),
        primitiveRemoved: createEvent(),
        get length() {
            return primitives.length
        },
        get(index) {
            return primitives[index]
        },
        add(primitive) {
            primitives.push(primitive)
            this.primitiveAdded.raiseEvent(primitive)
            return primitive
        },
        remove(primitive) {
            const index = primitives.indexOf(primitive)
            if (index < 0) {
                return false
            }
            primitives.splice(index, 1)
            primitive.destroy?.()
            this.primitiveRemoved.raiseEvent(primitive)
            return true
        },
    }
}

/** Create a model primitive that supports a Cesium custom shader. */
const createTileset = customShader => ({
    customShader,
    destroyed: false,
    isDestroyed() {
        return this.destroyed
    },
    destroy() {
        this.destroyed = true
    },
})

describe('application snow settings', () => {
    const previousNamespace = globalThis.__

    afterEach(() => {
        globalThis.__ = previousNamespace
    })

    it('sets the 100 metre transition height in the bundled weather settings', () => {
        const settings = YAML.parse(readFileSync(new URL('../../../../public/settings.yaml', import.meta.url), 'utf8'))

        expect(settings.ui.weather.snow.transitionHeightM).toBe(DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M)
        expect(settings.ui.weather.snow.lightPercent).toBe(DEFAULT_APP_SNOW_LIGHT_PERCENT)
        expect(settings.ui.weather.snow.shadowPercent).toBe(DEFAULT_APP_SNOW_SHADOW_PERCENT)
    })

    it('normalizes snow settings and migrates a saved legacy altitude', () => {
        expect(normalizeAppSnowSettings()).toEqual({
            enabled: false,
            depthCm: DEFAULT_APP_SNOW_DEPTH_CM,
            snowLineM: DEFAULT_APP_SNOW_LINE_M,
            transitionHeightM: DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
            maxSlopeDeg: DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
            lightPercent: DEFAULT_APP_SNOW_LIGHT_PERCENT,
            shadowPercent: DEFAULT_APP_SNOW_SHADOW_PERCENT,
        })
        expect(normalizeAppSnowSettings({enabled: true, height: 1650})).toEqual({
            enabled: true,
            depthCm: DEFAULT_APP_SNOW_DEPTH_CM,
            snowLineM: 1650,
            transitionHeightM: DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
            maxSlopeDeg: DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
            lightPercent: DEFAULT_APP_SNOW_LIGHT_PERCENT,
            shadowPercent: DEFAULT_APP_SNOW_SHADOW_PERCENT,
        })
        expect(normalizeAppSnowSettings({
            enabled: 'true', depthCm: -1, height: 12000, transitionHeightM: 1200, maxSlopeDeg: 90,
            lightPercent: 260, shadowPercent: 600,
        })).toEqual({
            enabled: false,
            depthCm: 0,
            snowLineM: 9000,
            transitionHeightM: 300,
            maxSlopeDeg: 75,
            lightPercent: 250,
            shadowPercent: 500,
        })
        expect(normalizeSnowOptions({lightPercent: 125, shadowPercent: 175})).toMatchObject({
            lightPercent: 125,
            shadowPercent: 175,
        })
        expect(() => normalizeSnowOptions({snowLineM: Number.NaN})).toThrow(TypeError)
    })

    it('keeps application snow settings off Journey records', () => {
        globalThis.__ = {app: {deepClone: object => ({...object})}}
        const journey = new Journey('Snow route', 'gpx', {
            allowRename: false,
            slug: 'snow-route',
            snow: {enabled: true, depthCm: 85, snowLineM: 1650, maxSlopeDeg: 55},
        })
        const persisted = Journey.unproxify(journey)
        const restored = Journey.deserialize({object: persisted})
        const legacy = Journey.deserialize({object: {slug: 'legacy-route', snow: {enabled: true, height: 1300}, tracks: [{__type: 'Map'}]}})

        expect(persisted).not.toHaveProperty('snow')
        expect(restored).not.toHaveProperty('snow')
        expect(legacy).not.toHaveProperty('snow')
    })

    it('applies globe snow settings, preserves terrain normals when available, and restores the previous material', () => {
        const Cesium = createCesiumTestAdapter()
        const terrainProviderChanged = createEvent()
        const originalMaterial = {original: true}
        const scene = {
            globe: {material: originalMaterial, terrainProvider: {hasVertexNormals: true}, terrainProviderChanged},
            requestRender() {},
        }
        const filter = createSnowFilter({Cesium, scene, origin: {longitude: 6, latitude: 45}})
        const material = filter.material

        expect(scene.globe.material).toBe(originalMaterial)
        expect(material.source).toContain('smoothstep(lineM, lineM + max(transitionHeightM, 1.0), terrain.height)')
        expect(material.source).toContain('hasTerrainNormals > 0.5')
        expect(MAX_SNOW_SURFACE_BLEND).toBe(1.0)
        expect(material.source).toContain(`float cover = snowEnabled * retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)}`)
        expect(material.source).toContain('0.65 + 0.35 * slopeHold')
        expect(material.source).not.toContain('cross(dFdx(positionEC), dFdy(positionEC))')
        expect(material.source).toContain(': upEC;')
        expect(material.source).toContain('snowEdgeHillshade(\n        shadeNormalEC, upWC, eastWC, northWC, altitude, lightPercent, shadowPercent\n      )')
        expect(material.source).toContain('clamp(lightPercent, 50.0, 250.0)')
        expect(material.source).toContain('clamp(shadowPercent, 0.0, 500.0)')
        expect(material.source).toContain('exp2((100.0 - clamp(lightPercent, 50.0, 250.0)) / 75.0)')
        expect(material.source).toContain('return pow(max(color, vec3(0.0)), vec3(brightnessExponent))')
        expect(material.source).toContain('(relief > 0.0 ? 1.0 - baseLight : 1.05 * baseLight) * relief')
        expect(material.source).toContain('float reliefWeight = mix(0.55, 1.0, smoothstep(0.15, 0.85, altitude))')
        expect(material.source).toContain('float footprint = max(length(dFdx(xy)), length(dFdy(xy)))')
        expect(material.source).toContain('float snowGrain(vec2 xy, float footprint)')
        expect(material.source).not.toContain('czm_sunDirectionWC')
        expect(material.source).toContain('float exposure = dot(tilt, keyEC)')
        expect(material.source).toContain('northWC - eastWC + upWC')
        expect(material.source).toContain('mix(vec3(0.70, 0.79, 0.90), vec3(0.91, 0.95, 0.99), clamp(sunlight, 0.0, 1.0))')
        filter.enable().update({
            depthCm: 100,
            snowLineM: 1800,
            transitionHeightM: 240,
            maxSlopeDeg: 65,
            lightPercent: 245,
            shadowPercent: 290,
        })
        expect(scene.globe.material).toBe(material)
        expect(material.uniforms.depthCm).toBe(100)
        expect(material.uniforms.lineM).toBe(1800)
        expect(material.uniforms.transitionHeightM).toBe(240)
        expect(material.uniforms.limitDeg).toBe(65)
        expect(material.uniforms.lightPercent).toBe(245)
        expect(material.uniforms.shadowPercent).toBe(290)
        expect(material.uniforms.hasTerrainNormals).toBe(1)

        scene.globe.terrainProvider = {hasVertexNormals: false}
        terrainProviderChanged.raiseEvent()
        expect(material.uniforms.hasTerrainNormals).toBe(0)
        filter.disable()
        expect(scene.globe.material).toBe(originalMaterial)
        expect(terrainProviderChanged.numberOfListeners).toBe(0)
        filter.destroy()
        expect(material.isDestroyed()).toBe(true)
    })

    it('applies and restores the snow shader on a 3D tileset', () => {
        const Cesium = createCesiumTestAdapter()
        const scene = {requestRender() {}}
        const originalShader = {original: true}
        const tileset = createTileset(originalShader)
        const filter = createSnowFilter({Cesium, scene, tileset, surface: 'tileset'})
        const shader = filter.shader

        expect(tileset.customShader).toBe(originalShader)
        expect(shader.source).toContain('u_snowLine + max(u_snowTransitionHeight, 1.0)')
        expect(shader.source).toContain(`float cover = retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)}`)
        expect(shader.source).toContain('0.65 + 0.35 * slopeHold')
        expect(shader.source).toContain('float snowTileGrain(vec2 xy, float footprint)')
        expect(shader.source).toContain('smoothstep(u_snowLine, u_snowLine + max(u_snowTransitionHeight, 1.0), elevation)')
        expect(shader.source).toContain('vec3 shadeNormalEC = normalize(mix(upEC, surfaceNormalEC, 0.18))')
        expect(shader.source).toContain('material.normalEC = normalize(mix(material.normalEC, shadeNormalEC, cover))')
        expect(shader.source).toContain('float exposure = dot(tilt, keyEC)')
        expect(shader.source).toContain('snowEdgeHillshade(\n          shadeNormalEC, upWC, eastWC, northWC, altitude, u_snowLightPercent, u_snowShadowPercent\n        )')
        expect(shader.source).toContain('float reliefWeight = mix(0.55, 1.0, smoothstep(0.15, 0.85, altitude))')
        expect(shader.source).not.toContain('material.emissive = mix')
        expect(shader.source).toContain('mix(vec3(0.70, 0.79, 0.90), vec3(0.91, 0.95, 0.99), clamp(sunlight, 0.0, 1.0))')
        expect(shader.source).toContain('normalEC - vec3(0.0, 0.0, 1.0)')
        expect(shader.source).toContain('float hasSurfaceNormal')
        filter.enable().update({
            depthCm: 125,
            snowLineM: 1900,
            maxSlopeDeg: 70,
            lightPercent: 230,
            shadowPercent: 275,
        })
        expect(tileset.customShader).toBe(shader)
        expect(shader.uniforms.u_snowDepth.value).toBe(125)
        expect(shader.uniforms.u_snowLine.value).toBe(1900)
        expect(shader.uniforms.u_snowTransitionHeight.value).toBe(DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M)
        expect(shader.uniforms.u_snowSlope.value).toBe(70)
        expect(shader.uniforms.u_snowLightPercent.value).toBe(230)
        expect(shader.uniforms.u_snowShadowPercent.value).toBe(275)
        filter.disable()
        expect(tileset.customShader).toBe(originalShader)
        filter.enable().destroy()
        expect(tileset.customShader).toBe(originalShader)
        expect(shader.isDestroyed()).toBe(true)
    })

    it('tracks scene primitives added while enabled and releases their filters when removed', () => {
        const Cesium = createCesiumTestAdapter()
        const originalMaterial = {original: true}
        const existingTileset = createTileset()
        const scene = {
            globe: {material: originalMaterial, terrainProvider: {hasVertexNormals: true}, terrainProviderChanged: createEvent()},
            primitives: createPrimitiveCollection([existingTileset]),
            requestRender() {},
        }
        const controller = createJourneySnowFilterController({Cesium, scene, origin: {longitude: 6, latitude: 45}})
        const lateTileset = createTileset()

        controller.setSettings({enabled: true, depthCm: 55, snowLineM: 1000, transitionHeightM: 100, maxSlopeDeg: 38})
        const existingShader = existingTileset.customShader
        scene.primitives.add(lateTileset)
        const lateShader = lateTileset.customShader

        expect(existingShader).toBeTruthy()
        expect(lateShader).toBeTruthy()
        controller.setSettings({
            enabled: true,
            depthCm: 100,
            snowLineM: 1600,
            transitionHeightM: 320,
            maxSlopeDeg: 55,
            lightPercent: 240,
            shadowPercent: 285,
        })
        expect(lateShader.uniforms.u_snowDepth.value).toBe(100)
        expect(lateShader.uniforms.u_snowLine.value).toBe(1600)
        expect(lateShader.uniforms.u_snowTransitionHeight.value).toBe(300)
        expect(lateShader.uniforms.u_snowLightPercent.value).toBe(240)
        expect(lateShader.uniforms.u_snowShadowPercent.value).toBe(285)
        expect(scene.primitives.remove(existingTileset)).toBe(true)
        expect(existingTileset.destroyed).toBe(true)
        expect(existingShader.isDestroyed()).toBe(true)

        controller.setSettings({enabled: false, depthCm: 100, snowLineM: 1600, transitionHeightM: 320, maxSlopeDeg: 55})
        expect(scene.globe.material).toBe(originalMaterial)
        expect(lateTileset.customShader).toBeUndefined()
        controller.destroy()
        expect(scene.primitives.primitiveAdded.numberOfListeners).toBe(0)
        expect(scene.primitives.primitiveRemoved.numberOfListeners).toBe(0)
        expect(DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M).toBe(100)
    })

    it('applies snow before later scene entities without adding a full-screen post-process pass', () => {
        const Cesium = createCesiumTestAdapter()
        const postProcessStages = {
            add: vi.fn(),
            remove: vi.fn(),
        }
        const tileset = createTileset()
        const originalMaterial = {original: true}
        const scene = {
            context: {depthTexture: true},
            globe: {material: originalMaterial, terrainProvider: {hasVertexNormals: true}},
            postProcessStages,
            primitives: createPrimitiveCollection([tileset]),
            requestRender() {},
        }
        const controller = createJourneySnowFilterController({Cesium, scene})

        controller.setSettings({enabled: true, depthCm: 75, snowLineM: 1850, transitionHeightM: 180, maxSlopeDeg: 52})
        const material = scene.globe.material
        const shader = tileset.customShader.source
        expect(material).not.toBe(originalMaterial)
        expect(material.source).toContain('material.alpha = cover')
        expect(material.source).toContain(`float cover = snowEnabled * retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)}`)
        expect(shader).toContain(`float cover = retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)}`)
        expect(shader).not.toContain('material.emissive = mix')
        expect(postProcessStages.add).not.toHaveBeenCalled()

        controller.setSettings({enabled: false})
        expect(scene.globe.material).toBe(originalMaterial)
        expect(tileset.customShader).toBeUndefined()
        expect(postProcessStages.remove).not.toHaveBeenCalled()
        controller.destroy()
    })

    it('tracks tilesets inside nested primitive collections and detaches their listeners', () => {
        const Cesium = createCesiumTestAdapter()
        const existingTileset = createTileset()
        const nestedPrimitives = createPrimitiveCollection([existingTileset])
        const scene = {
            globe: {material: null, terrainProvider: {hasVertexNormals: true}, terrainProviderChanged: createEvent()},
            primitives: createPrimitiveCollection([nestedPrimitives]),
            requestRender() {},
        }
        const controller = createJourneySnowFilterController({Cesium, scene, origin: {longitude: 6, latitude: 45}})
        const lateTileset = createTileset()

        controller.setSettings({enabled: true, depthCm: 55, snowLineM: 1000, maxSlopeDeg: 38})
        const existingShader = existingTileset.customShader
        nestedPrimitives.add(lateTileset)

        expect(existingShader).toBeTruthy()
        expect(lateTileset.customShader).toBeTruthy()
        nestedPrimitives.remove(existingTileset)
        expect(existingShader.isDestroyed()).toBe(true)

        controller.destroy()
        expect(lateTileset.customShader).toBeUndefined()
        expect(scene.primitives.primitiveAdded.numberOfListeners).toBe(0)
        expect(nestedPrimitives.primitiveAdded.numberOfListeners).toBe(0)
        expect(nestedPrimitives.primitiveRemoved.numberOfListeners).toBe(0)
    })
})
