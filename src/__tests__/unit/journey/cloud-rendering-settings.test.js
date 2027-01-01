/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: cloud-rendering-settings.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {beforeSnow, createSolarWater, waterShader, waterUniforms} from '@Core/ui/clouds/SolarWater'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {
    CLOUD_QUALITY, CLOUD_RENDER_BUDGET, CLOUD_SUN_EFFECT_MODES, CLOUD_SUNSET_TONES, CLOUD_WIND_DIRECTIONS,
    makeCloudLayer, makeCloudScene, normalizeCloudState, normalizeCloudWindDirection, resolveCloudRenderState,
    resolveCloudSceneBrightness,
} from '@Core/ui/clouds/CloudState'
import {DEFAULT_APP_CLOUD_SETTINGS, normalizeAppCloudSettings} from '@Core/ui/AppCloudSettings'
import {DEFAULT_APP_WEATHER_SETTINGS, normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
import {resolveCloudControlUnits} from '@Core/ui/clouds/CloudControlUnits'
import {
    CLOUD_ANIMATION_FRAME_INTERVAL_MS, createCloudAnimationScheduler,
} from '@Core/ui/clouds/CloudAnimationScheduler'
import {compositeShader, packCloudLayer, volumeShader} from '@Core/ui/clouds/CloudShader'
import {FOOT, IMPERIAL, MPH, INTERNATIONAL} from '@Utils/UnitUtils'

describe('volumetric cloud rendering settings', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('keeps balanced quality within a conservative sampling budget', () => {
        expect(CLOUD_QUALITY.balanced).toMatchObject({
            scale: 0.5,
            steps: 44,
            stepSize: 750,
            lightSteps: 1,
        })
        expect(CLOUD_QUALITY.high.steps).toBeLessThanOrEqual(60)
        expect(CLOUD_RENDER_BUDGET).toMatchObject({
            maxVolumePixels: 300000,
            maxSteps: 20,
            maxDistance: 300000,
            maxShadowSteps: 1,
        })
    })

    it('matches physical slider units to app units and preserves percent bounds', () => {
        const altitudeField = {minimum: 0, maximum: 18000, step: 50, unit: 'm', scale: 1}
        const windField = {minimum: 0, maximum: 60, step: 1, unit: 'm/s', scale: 1}
        const percentField = {minimum: 0, maximum: 100, step: 5, unit: '%', scale: 100}
        const imperialAltitude = resolveCloudControlUnits(altitudeField, IMPERIAL)
        const metricWind = resolveCloudControlUnits(windField, INTERNATIONAL)
        const imperialWind = resolveCloudControlUnits(windField, IMPERIAL)

        expect(imperialAltitude.unit).toBe('ft')
        expect(imperialAltitude.valueScale).toBeCloseTo(FOOT)
        expect(imperialAltitude.maximum).toBeCloseTo(18000 * FOOT)
        expect(imperialAltitude.step).toBeCloseTo(50 * FOOT)
        expect(metricWind).toMatchObject({unit: 'km/h', maximum: 216, step: 3.6})
        expect(imperialWind.unit).toBe('mph')
        expect(imperialWind.valueScale).toBeCloseTo(MPH)
        expect(imperialWind.maximum).toBeCloseTo(60 * MPH)
        expect(resolveCloudControlUnits(percentField, IMPERIAL)).toEqual({
            unit: '%', valueScale: 100, minimum: 0, maximum: 100, step: 5,
        })
    })

    it('limits cloud wind bearings to the eight compass directions', () => {
        expect(CLOUD_WIND_DIRECTIONS.map(direction => direction.label)).toEqual([
            'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW',
        ])
        expect(CLOUD_WIND_DIRECTIONS.map(direction => direction.degrees)).toEqual([
            0, 45, 90, 135, 180, 225, 270, 315,
        ])
        expect(normalizeCloudWindDirection(70)).toBe(90)
        expect(normalizeCloudWindDirection(360)).toBe(0)
        expect(normalizeCloudWindDirection(337.5)).toBe(0)
    })

    it('normalizes low-sun warmth, color tone, and iridescence settings', () => {
        expect(makeCloudScene()).toMatchObject({
            sunEffectMode: 'sunset',
            sunsetWarmth: 0.9,
            sunsetTone: 'mixed',
            iridescence: 0.35,
        })
        expect(Object.keys(CLOUD_SUNSET_TONES)).toEqual([
            'mixed', 'rose', 'darkOrange',
        ])
        expect(CLOUD_SUNSET_TONES.mixed.label).toBe('Rose+Orange mix')
        expect(CLOUD_SUN_EFFECT_MODES).toMatchObject({
            sunrise: {shaderValue: 0},
            sunset: {shaderValue: 1},
        })
        expect(normalizeCloudState({sunEffectMode: 'sunrise'}).sunEffectMode).toBe('sunrise')
        expect(normalizeCloudState({sunEffectMode: 'invalid'}).sunEffectMode).toBe('sunset')
        expect(normalizeCloudState({sunsetWarmth: 1.4, sunsetTone: 'rose', iridescence: -0.2})).toMatchObject({
            sunsetWarmth: 1,
            sunsetTone: 'rose',
            iridescence: 0,
        })
        expect(normalizeCloudState({sunsetWarmth: -1, sunsetTone: 'invalid', iridescence: 3})).toMatchObject({
            sunsetWarmth: 0,
            sunsetTone: 'mixed',
            iridescence: 1,
        })
    })

    it('keeps low-sun cloud lighting settings in app weather preferences', () => {
        expect(normalizeAppCloudSettings({daylightEnabled: true, nightViewEnabled: true})).toMatchObject({
            daylightEnabled: false,
            nightViewEnabled: true,
        })
        expect(DEFAULT_APP_CLOUD_SETTINGS).toMatchObject({
            sunEffectMode: 'sunset',
            sunsetWarmth: 0.9,
            sunsetTone: 'mixed',
            iridescence: 0.35,
        })
        expect(normalizeAppCloudSettings({
            sunEffectMode: 'sunrise',
            sunsetWarmth: 0.8,
            sunsetTone: 'darkOrange',
            iridescence: 0.45,
        })).toMatchObject({
            sunEffectMode: 'sunrise',
            sunsetWarmth: 0.8,
            sunsetTone: 'darkOrange',
            iridescence: 0.45,
        })
        expect(normalizeAppCloudSettings({sunsetTone: 'lavender'}).sunsetTone).toBe('mixed')
    })

    it('normalizes Moon phase and scene brightness in the global Light effects settings', () => {
        expect(DEFAULT_APP_WEATHER_SETTINGS.cloud).toMatchObject({
            moonPhase: 'auto',
            moonIntensity: 0.5,
            sceneBrightness: 1,
        })

        expect(normalizeAppWeatherSettings({
            cloud: {
                moonPhase: 'waningCrescent',
                moonIntensity: -0.5,
                sceneBrightness: 2.54,
            },
        }).cloud).toMatchObject({
            moonPhase: 'waningCrescent',
            moonIntensity: 0,
            sceneBrightness: 2,
        })
        expect(normalizeAppWeatherSettings({
            cloud: {nightViewEnabled: false, auroraEnabled: true},
        }).cloud.auroraEnabled).toBe(true)
    })

    it('follows Replay solar positions while Auto derives day and night activation', () => {
        const settings = normalizeCloudState({
            enabled: true,
            lightEffectEnabled: true,
            daylightEnabled: false,
            nightViewEnabled: true,
            auroraEnabled: true,
            sunAzimuth: 240,
            sunElevation: -12,
            moonPhase: 'waningGibbous',
        })
        const daytime = resolveCloudRenderState(settings, {azimuth: 95, elevation: 25}, 'auto')
        const nighttime = resolveCloudRenderState(settings, {azimuth: 250, elevation: -14}, 'auto')
        const fixed = resolveCloudRenderState(settings, {azimuth: 95, elevation: 25}, 'fixed')

        expect(daytime).toMatchObject({
            sunAzimuth: 95,
            sunElevation: 25,
            daylightEnabled: true,
            nightViewEnabled: false,
            moonPhase: 'auto',
            auroraEnabled: true,
        })
        expect(normalizeCloudState(daytime).auroraEnabled).toBe(true)
        expect(nighttime).toMatchObject({
            sunAzimuth: 250,
            sunElevation: -14,
            daylightEnabled: true,
            nightViewEnabled: true,
            moonPhase: 'auto',
            auroraEnabled: true,
        })
        expect(fixed).toMatchObject({
            sunAzimuth: 95,
            sunElevation: 25,
            sunEffectMode: 'sunrise',
            daylightEnabled: false,
            nightViewEnabled: true,
            moonPhase: 'waningGibbous',
        })
    })

    it('temporarily forces Daylight or Night time for a Weather test regardless of Replay time', () => {
        const settings = normalizeCloudState({
            lightEffectEnabled: true,
            daylightEnabled: false,
            nightViewEnabled: false,
            sunAzimuth: 240,
            sunElevation: 4,
            moonPhase: 'waningGibbous',
        })
        const daytimeTest = resolveCloudRenderState(
            settings,
            {azimuth: 95, elevation: 25},
            'auto',
            'daylight',
        )
        const nighttimeTest = resolveCloudRenderState(
            settings,
            {azimuth: 95, elevation: 25},
            'auto',
            'night',
        )

        expect(daytimeTest).toMatchObject({
            sunAzimuth: 240,
            sunElevation: 4,
            daylightEnabled: true,
            nightViewEnabled: false,
            moonPhase: 'auto',
        })
        expect(nighttimeTest).toMatchObject({
            sunAzimuth: 240,
            sunElevation: 4,
            daylightEnabled: false,
            nightViewEnabled: true,
            moonPhase: 'auto',
        })
    })

    it('does not apply scene brightness when both global lighting modes are disabled', () => {
        const settings = normalizeCloudState({
            lightEffectEnabled: true,
            daylightEnabled: false,
            nightViewEnabled: false,
            sceneBrightness: 1.6,
        })

        expect(resolveCloudSceneBrightness(settings)).toBe(1)
        expect(resolveCloudSceneBrightness({...settings, daylightEnabled: true})).toBe(1.6)
        expect(resolveCloudSceneBrightness({...settings, nightViewEnabled: true})).toBe(1.6)
        expect(resolveCloudSceneBrightness({...settings, lightEffectEnabled: false, daylightEnabled: true})).toBe(1)
    })

    it('converts the meteorological wind-from bearing to downwind shader travel', () => {
        class Cartesian4 {
            constructor(x = 0, y = 0, z = 0, w = 0) {
                Object.assign(this, {x, y, z, w})
            }
        }

        const layer = {...makeCloudScene('fair').layers[0], windDirection: 0}
        const [, shaderWind] = packCloudLayer({Cartesian4}, layer)

        expect(shaderWind.w).toBe(180)
    })

    it('keeps the mixed preset broad enough to show cloud-top relief', () => {
        const layers = makeCloudScene('mixed').layers

        expect(layers.find(layer => layer.kind === 'cumulus')).toMatchObject({scale: 1.1, erosion: 0.18})
        expect(layers.find(layer => layer.kind === 'altocumulus')).toMatchObject({scale: 0.9, erosion: 0.16})
    })

    it('sorts presets and normalized cloud layers by minimum altitude while preserving ties', () => {
        const stormPreset = makeCloudScene('storm')
        const customState = normalizeCloudState({
            scene: 'custom',
            layers: [
                {...makeCloudLayer('cirrus', 1), id: 'high-layer', base: 8500},
                {...makeCloudLayer('stratus', 2), id: 'low-layer', base: 350},
                {...makeCloudLayer('cumulus', 3), id: 'first-tied-layer', base: 1200},
                {...makeCloudLayer('stratocumulus', 4), id: 'second-tied-layer', base: 1200},
            ],
        })

        expect(stormPreset.layers.map(layer => layer.base)).toEqual([850, 1400, 8500])
        expect(customState.layers.map(layer => layer.id)).toEqual([
            'low-layer', 'first-tied-layer', 'second-tied-layer', 'high-layer',
        ])
    })

    it('varies cloud-top height by a broad spatial field and cloud type', () => {
        expect(volumeShader).toContain('float topNoise = acValueNoise(surface / topScale + seed + 43.0)')
        expect(volumeShader).toContain('float mask = smoothstep(0.85 - a.z, 1.13 - a.z, topNoise)')
        expect(volumeShader).toContain('float localTop = 1.0 - topRelief * (1.0 - topNoise)')
        expect(volumeShader).toContain('float h = (alt - a.x) / (a.y * localTop)')
        expect(volumeShader).toContain('else if (kind > 4.5) topRelief = 0.48')
        expect(volumeShader).toContain('if (kind > 0.5 && kind < 1.5) topRelief = 0.18')
        expect(volumeShader).toContain('else if (kind > 1.5 && kind < 2.5) topRelief = 0.08')
    })

    it('reduces fine-scale density contrast and per-pixel ray-step variation', () => {
        expect(volumeShader).toContain('acValueNoise(shapeP / size + seed) * 0.76')
        expect(volumeShader).toContain('shapeP / (size * 0.52) + seed + 17.0) * 0.24')
        expect(volumeShader).toContain('0.38 + 0.24 * fract(52.9829189')
    })

    it('warms direct cloud light near the horizon and adds restrained iridescence near the sun', () => {
        expect(volumeShader).toContain('uniform vec3 u_sunsetColor;')
        expect(volumeShader).toContain('uniform float u_sunEffectMode;')
        expect(volumeShader).toContain('uniform float u_sunsetMix;')
        expect(volumeShader).toContain('uniform float u_solarWarmth;')
        expect(volumeShader).toContain('uniform float u_iridescence;')
        expect(volumeShader).toContain('sunUp + horizonDip')
        expect(volumeShader).toContain('vec3 selectedSunColor = mix(sunriseColor, selectedSunsetColor, u_sunEffectMode)')
        expect(volumeShader).toContain('mix(vec3(1.0, 0.94, 0.82), selectedSunColor, lowSun * u_solarWarmth)')
        expect(volumeShader).toContain('mix(u_sunsetDarkOrange, u_sunsetOrange, smoothstep(0.0, 0.48, tonePosition))')
        expect(volumeShader).toContain('mix(mixedSunsetColor, u_sunsetRose, smoothstep(0.44, 0.98, tonePosition))')
        expect(volumeShader).toContain(
            'heightFraction * 0.56 + sparseCloudMix * 0.22 + awayFromSun * 0.22',
        )
        expect(volumeShader).toContain('float nearSun = smoothstep(radians(0.75), radians(2.5), sunSeparation)')
        expect(volumeShader).toContain('float thinCloud = step(2.5, cloudKind) * (1.0 - step(4.5, cloudKind))')
    })

    it.each(['sunrise', 'sunset'])('preserves the zenith for %s and clamps higher values', sunEffectMode => {
        const saved = normalizeAppCloudSettings({sunEffectMode, sunElevation: 90})
        expect(saved[sunEffectMode + 'Elevation']).toBe(90)
        expect(normalizeAppCloudSettings(JSON.parse(JSON.stringify(saved))).sunElevation).toBe(90)
        expect(normalizeAppCloudSettings({...saved, sunElevation: 91}).sunElevation).toBe(90)
    })

    it('migrates shared western coordinates and keeps both positions after reload', () => {
        const dawn = normalizeAppCloudSettings({sunEffectMode: 'sunrise', sunAzimuth: 252, sunElevation: 1})
        expect(dawn).toMatchObject({sunAzimuth: 90, sunElevation: 4, sunsetAzimuth: 252, sunsetElevation: 1})
        const adjusted = normalizeAppCloudSettings({...dawn, sunAzimuth: 95, sunElevation: 6})
        expect(normalizeAppCloudSettings(JSON.parse(JSON.stringify(adjusted)))).toMatchObject({
            sunriseAzimuth: 95, sunriseElevation: 6, sunsetAzimuth: 252, sunsetElevation: 1,
        })
        expect(normalizeAppCloudSettings({sunAzimuth: 225, sunElevation: 32})).toMatchObject({
            sunAzimuth: 270, sunElevation: 2,
        })
    })

    it('keeps dawn and dusk settings independent across weather reloads', () => {
        const saved = normalizeAppCloudSettings({sunsetWarmth: 0.65, sunriseDisk: 2, sunsetHaze: -1})
        expect(saved).toMatchObject({sunsetIntensity: 0.65, sunriseDisk: 1, sunsetHaze: 0})
        const dawn = normalizeAppCloudSettings({...saved, sunEffectMode: 'sunrise', sunriseHalo: 0.15})
        expect(normalizeAppCloudSettings({...dawn, sunEffectMode: 'sunset'})).toMatchObject({
            sunriseHalo: 0.15, sunsetHalo: 0.75, sunsetIntensity: 0.65, sunsetHaze: 0,
        })
    })

    it('uses Cesium water masks for smooth native waves and solar tint', () => {
        class Material {
            /** Retain the public Fabric uniforms used by the renderer. */
            constructor({fabric}) {
                this.uniforms = fabric.uniforms
                this.destroy = vi.fn()
            }
        }
        const water = createSolarWater({Material})
        const state = {...makeCloudScene(), lightEffectEnabled: true}
        const globe = {showWaterEffect: true, terrainProvider: {hasWaterMask: false}}
        water.update(globe, state, true)
        expect(globe.material).toBeUndefined()
        expect(globe.showWaterEffect).toBe(true)
        globe.terrainProvider.hasWaterMask = true
        water.update(globe, state, true)
        const owned = globe.material
        expect(globe.showWaterEffect).toBe(true)
        expect(owned.uniforms.reflectionPower).toBeCloseTo(0.72)
        expect(water.advance()).toBeCloseTo(0.55)
        expect(waterShader).not.toContain('sin(')
        expect(waterShader).not.toContain('dFdx(')
        expect(waterShader).toContain('base.diffuse = mix(base.diffuse, tint')
        expect(beforeSnow(owned)).toBeUndefined()

        const snow = {uniforms: waterUniforms()}
        globe.material = snow
        water.update(globe, {...state, sunEffectMode: 'sunrise'}, true)
        expect(snow.uniforms.reflectionPower).toBeCloseTo(0.315)
        expect(water.advance()).toBeCloseTo(0.35)
        water.update(globe, {...state, sunEffectMode: 'sunrise', sunriseWaveSpeed: 0}, true)
        expect(globe.showWaterEffect).toBe(false)
        expect(water.advance()).toBe(0)
        expect(snow.uniforms.reflectionPower).toBeCloseTo(0.315)
        water.update(globe, {...state, sunEffectMode: 'sunrise', daylightEnabled: false}, true)
        expect(snow.uniforms.reflectionPower).toBe(0)
        expect(globe.showWaterEffect).toBe(true)
        water.destroy()
        expect(globe.material).toBe(snow)
        expect(owned.destroy).toHaveBeenCalledOnce()
    })

    it('keeps the daylight disk outside the twilight fade and behind the cloud volume', () => {
        expect(compositeShader).toContain('disk * u_solarDisk * u_solarIntensity')
        expect(compositeShader).toContain('viewElevation + dip')
        expect(compositeShader).toContain('cloud.rgb + (1.0 - cloud.a) * scene.rgb')
    })

    it('shares one ray-step budget across disjoint cloud spans', () => {
        expect(volumeShader).toContain('int march(float lo, float hi, vec3 cam, vec3 ray, float jitter, int maxSteps,')
        expect(volumeShader).toContain('ceil((hi - lo) / u_stepSize), 1.0, float(maxSteps)')
        expect(volumeShader).toContain('int remainingSteps = int(u_steps)')
        expect(volumeShader).toContain('int spansLeft = mergedSpanCount - i')
        expect(volumeShader).toContain('remainingSteps -= usedSteps')
    })

    it('skips cloud noise sampling outside each layer altitude range', () => {
        const layerStart = volumeShader.indexOf('float layerDensity(')
        const layerEnd = volumeShader.indexOf('\n}', layerStart)
        const layerSource = volumeShader.slice(layerStart, layerEnd)

        expect(layerSource.indexOf('if (alt < a.x || alt > a.x + a.y) return 0.0')).toBeLessThan(
            layerSource.indexOf('float topNoise = acValueNoise'),
        )
    })

    it('uses filtered atlas samples instead of eight fetches for each noise value', () => {
        expect(volumeShader).toContain('float n0 = texture(u_noise, uv0).r')
        expect(volumeShader).toContain('float n1 = texture(u_noise, uv1).r')
        expect(volumeShader).not.toContain('texelFetch(u_noise')
    })

    it('coalesces animated cloud renders to a bounded 15 fps cadence', async () => {
        vi.useFakeTimers()
        const scene = {requestRender: vi.fn()}
        const scheduler = createCloudAnimationScheduler(scene)

        expect(CLOUD_ANIMATION_FRAME_INTERVAL_MS).toBe(67)
        expect(scheduler.request()).toBe(true)
        expect(scheduler.request()).toBe(false)
        await vi.advanceTimersByTimeAsync(CLOUD_ANIMATION_FRAME_INTERVAL_MS - 1)
        expect(scene.requestRender).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        expect(scene.requestRender).toHaveBeenCalledOnce()

        expect(scheduler.request(CLOUD_ANIMATION_FRAME_INTERVAL_MS * 2)).toBe(true)
        await vi.advanceTimersByTimeAsync(CLOUD_ANIMATION_FRAME_INTERVAL_MS * 2 - 1)
        expect(scene.requestRender).toHaveBeenCalledOnce()
        await vi.advanceTimersByTimeAsync(1)
        expect(scene.requestRender).toHaveBeenCalledTimes(2)
        expect(scheduler.request()).toBe(true)
        scheduler.destroy()
        await vi.advanceTimersByTimeAsync(CLOUD_ANIMATION_FRAME_INTERVAL_MS)
        expect(scene.requestRender).toHaveBeenCalledTimes(2)
        expect(scheduler.request()).toBe(false)
    })
})
