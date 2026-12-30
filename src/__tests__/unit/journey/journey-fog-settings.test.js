/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-fog-settings.test.js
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

import {describe, expect, it} from 'vitest'
import {Cartesian3} from 'cesium'
import {createJourneyFogLightingStateProvider} from '@Core/ui/JourneyFogLighting'
import {
    APP_FOG_CLOUD_EDGE_HEIGHT_RATIO, APP_FOG_CLOUD_EDGE_MAX_AMPLITUDE, APP_FOG_CLOUD_EDGE_MIN_AMPLITUDE,
    APP_FOG_GREY_LEVEL, APP_FOG_LOWER_BLUR_STRENGTH, APP_FOG_MIN_BAND_HEIGHT,
    APP_FOG_FADE_HEIGHT_RANGE_M, APP_FOG_TRANSITION_HEIGHT, DEFAULT_APP_FOG_CONTINUITY, DEFAULT_APP_FOG_INTENSITY,
    DEFAULT_APP_FOG_MAX_HEIGHT, DEFAULT_APP_FOG_MIN_HEIGHT, DEFAULT_APP_FOG_SHADE, getAppFogFadeLimits,
    normalizeAppFogSettings,
} from '@Core/ui/AppFogSettings'
import {createJourneyFogStage, updateJourneyFogStage} from '@Core/ui/JourneyFogRenderer'

describe('application fog settings', () => {
    it('defaults legacy settings to a disabled 0 to 1000 metre fog band', () => {
        expect(normalizeAppFogSettings()).toEqual({
            enabled: false,
            minHeight: DEFAULT_APP_FOG_MIN_HEIGHT,
            maxHeight: DEFAULT_APP_FOG_MAX_HEIGHT,
            intensity: DEFAULT_APP_FOG_INTENSITY,
            shade: DEFAULT_APP_FOG_SHADE,
            continuity: DEFAULT_APP_FOG_CONTINUITY,
            bottomFadeHeight: APP_FOG_TRANSITION_HEIGHT,
            topFadeHeight: APP_FOG_TRANSITION_HEIGHT,
        })
    })

    it('clamps altitude edges, preserves two 30 metre transitions, and clamps blends', () => {
        expect(normalizeAppFogSettings({
            enabled: 'true',
            minHeight: -300,
            maxHeight: 20,
            intensity: 1.5,
            shade: -0.5,
            continuity: 1.4,
            bottomFadeHeight: 700,
            topFadeHeight: -20,
        })).toEqual({
            enabled: false,
            minHeight: 0,
            maxHeight: APP_FOG_MIN_BAND_HEIGHT,
            intensity: 1,
            shade: 0,
            continuity: 1,
            bottomFadeHeight: APP_FOG_MIN_BAND_HEIGHT,
            topFadeHeight: APP_FOG_FADE_HEIGHT_RANGE_M[0],
        })
        expect(normalizeAppFogSettings({enabled: true, minHeight: 12000, maxHeight: 20000})).toEqual({
            enabled: true,
            minHeight: 9000 - APP_FOG_MIN_BAND_HEIGHT,
            maxHeight: 9000,
            intensity: DEFAULT_APP_FOG_INTENSITY,
            shade: DEFAULT_APP_FOG_SHADE,
            continuity: DEFAULT_APP_FOG_CONTINUITY,
            bottomFadeHeight: APP_FOG_TRANSITION_HEIGHT,
            topFadeHeight: APP_FOG_TRANSITION_HEIGHT,
        })
    })

    it('limits both fades to the current band without overlap', () => {
        const settings = {enabled: true, minHeight: 200, maxHeight: 600, bottomFadeHeight: 50, topFadeHeight: 75}
        expect(getAppFogFadeLimits(settings)).toEqual({bottomFadeHeight: 325, topFadeHeight: 350})
        expect(normalizeAppFogSettings({
            ...settings,
            bottomFadeHeight: 400,
            topFadeHeight: 300,
        })).toMatchObject({bottomFadeHeight: 400, topFadeHeight: 0})
    })

    it('renders a dynamically shaped altitude volume with adjustable fades and lower-band blur', () => {
        const settings = {
            enabled: true,
            minHeight: 250,
            maxHeight: 1800,
            intensity: 0.75,
            shade: 0.4,
            continuity: 0.8,
            bottomFadeHeight: 90,
            topFadeHeight: 140,
        }
        const stage = createJourneyFogStage(settings)

        expect(stage.uniforms.fogMinHeight).toBe(250)
        expect(stage.uniforms.fogMaxHeight).toBe(1800)
        expect(stage.uniforms.fogIntensity).toBe(0.75)
        expect(stage.uniforms.fogShade).toBe(0.4)
        expect(stage.uniforms.fogContinuity).toBe(0.8)
        expect(stage.uniforms.fogBottomFadeHeight).toBe(90)
        expect(stage.uniforms.fogTopFadeHeight).toBe(140)
        expect(stage.fragmentShader).toContain('fogMinHeight > 100.0 ? fogBottomFadeHeight : 0.0')
        expect(stage.fragmentShader).toContain('localCloudTop - fogTopFadeHeight')
        expect(stage.fragmentShader).toContain(': step(height, localCloudTop)')
        expect(stage.fragmentShader).toContain(
            `(fogMaxHeight - fogMinHeight) * ${APP_FOG_CLOUD_EDGE_HEIGHT_RATIO.toFixed(2)}`,
        )
        expect(stage.fragmentShader).toContain(
            `${APP_FOG_CLOUD_EDGE_MIN_AMPLITUDE.toFixed(1)},\n        ${APP_FOG_CLOUD_EDGE_MAX_AMPLITUDE.toFixed(1)}`,
        )
        expect(stage.fragmentShader).toContain('czm_sceneMode != czm_sceneMode3D')
        expect(stage.fragmentShader).toContain('fogIntersectHeightShell')
        expect(stage.fragmentShader).toContain('fogRayInterval(cameraWC, rayDirectionWC, rayLength)')
        expect(stage.fragmentShader).toContain('sampleIndex < 8')
        expect(stage.fragmentShader).toContain('mix(0.55 + 0.45 * patternedCoverage, 1.0, fogContinuity)')
        expect(stage.fragmentShader).toContain('samplePositionWC + sunDirectionWC * 240.0')
        expect(stage.fragmentShader).toContain('sunwardCloudNoise - cloudNoise')
        expect(stage.fragmentShader).toContain('upperCloudZone * 0.08')
        expect(stage.fragmentShader).toContain('fogUsesCustomSunDirection > 0.5 ? fogCustomSunDirectionWC : czm_sunDirectionWC')
        expect(stage.fragmentShader).toContain('smoothstep(radians(-14.0), radians(-6.0), sunElevation)')
        expect(stage.fragmentShader).toContain('fogMoonIllumination * (1.0 - daylight) * moonAboveHorizon')
        expect(stage.fragmentShader).toContain('0.985 + 0.03 * cloudNoise')
        expect(stage.fragmentShader).toContain(`mix(1.0, ${APP_FOG_GREY_LEVEL.toFixed(2)}, fogShade)`)
        expect(stage.fragmentShader).toContain(`* ${APP_FOG_LOWER_BLUR_STRENGTH.toFixed(2)}`)
        expect(stage.fragmentShader).toContain('fogBlurColor(v_textureCoordinates, sourceColor.rgb)')

        const skyPassThrough = stage.fragmentShader.indexOf('if (depthOrLogDepth >= 1.0)')
        const fogRaymarch = stage.fragmentShader.indexOf('vec2 fogInterval = fogRayInterval')
        expect(skyPassThrough).toBeGreaterThanOrEqual(0)
        expect(skyPassThrough).toBeLessThan(fogRaymarch)
        expect(stage.fragmentShader).toContain('mix(softenedColor, volumeFogColor, fogAmount)')
        expect(stage.fragmentShader).toContain('float underFogAmbient = fogAmount * fogIntensity * volumeAmbientLight * 0.10')

        expect(updateJourneyFogStage(stage, {
            minHeight: 400,
            maxHeight: 2400,
            intensity: 0.3,
            shade: 0.9,
            continuity: 1,
            bottomFadeHeight: 50,
            topFadeHeight: 200,
        })).toBe(true)
        expect(stage.uniforms.fogMinHeight).toBe(400)
        expect(stage.uniforms.fogMaxHeight).toBe(2400)
        expect(stage.uniforms.fogIntensity).toBe(0.3)
        expect(stage.uniforms.fogShade).toBe(0.9)
        expect(stage.uniforms.fogContinuity).toBe(1)
        expect(stage.uniforms.fogBottomFadeHeight).toBe(50)
        expect(stage.uniforms.fogTopFadeHeight).toBe(200)
        expect(updateJourneyFogStage(null, settings)).toBe(false)
        stage.destroy()
    })

    it('uses the supplied custom solar and lunar lighting state in the stage uniforms', () => {
        const sunDirectionWC = {x: 1, y: 0, z: 0}
        const moonDirectionWC = {x: 0, y: 1, z: 0}
        const stage = createJourneyFogStage({}, () => ({
            useCustomSunDirection: true,
            sunDirectionWC,
            moonDirectionWC,
            moonIllumination: 0.42,
        }))

        expect(stage.uniforms.fogUsesCustomSunDirection()).toBe(1)
        expect(stage.uniforms.fogCustomSunDirectionWC()).toBe(sunDirectionWC)
        expect(stage.uniforms.fogMoonDirectionWC()).toBe(moonDirectionWC)
        expect(stage.uniforms.fogMoonIllumination()).toBe(0.42)
        stage.destroy()
    })

    it('resolves and caches the current custom solar and lunar directions', () => {
        const viewer = {
            camera: {positionWC: Cartesian3.fromDegrees(5.85, 45.25, 1200)},
            clock: {currentTime: null},
            isDestroyed: () => false,
        }
        const provider = createJourneyFogLightingStateProvider(
            () => viewer,
            () => ({cloud: {
                lightEffectEnabled: true,
                sunAzimuth: 135,
                sunElevation: 18,
                moonIntensity: 0.6,
            }}),
        )

        const lighting = provider()

        expect(lighting.useCustomSunDirection).toBe(true)
        expect(Cartesian3.magnitude(lighting.sunDirectionWC)).toBeCloseTo(1)
        expect(Cartesian3.magnitude(lighting.moonDirectionWC)).toBeCloseTo(1)
        expect(lighting.moonIllumination).toBeGreaterThanOrEqual(0)
        expect(lighting.moonIllumination).toBeLessThanOrEqual(0.6)
        expect(provider()).toBe(lighting)
    })

    it('uses Cesium solar lighting and disables lunar fill when custom lighting is off', () => {
        const viewer = {
            camera: {positionWC: Cartesian3.fromDegrees(5.85, 45.25, 1200)},
            isDestroyed: () => false,
        }
        const provider = createJourneyFogLightingStateProvider(
            () => viewer,
            () => ({cloud: {lightEffectEnabled: false, moonIntensity: 1}}),
        )

        expect(provider()).toMatchObject({
            useCustomSunDirection: false,
            moonIllumination: 0,
        })
    })
})
