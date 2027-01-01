/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: gpu-rendering-settings.test.js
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

import {describe, expect, it} from 'vitest'
import {
    formatMapResolutionScale,
    formatTerrainQuality,
    GPU_RENDERING_DEFAULTS,
    normalizeGpuRenderingSettings,
    terrainMaximumScreenSpaceError,
    terrainQualityFromSliderPosition,
    terrainQualityToSliderPosition,
} from '@Core/ui/GpuRenderingSettings'

describe('GPU rendering settings', () => {
    it('defaults to standard map sharpness and medium terrain quality outside camera motion', () => {
        expect(normalizeGpuRenderingSettings()).toEqual(GPU_RENDERING_DEFAULTS)
        expect(GPU_RENDERING_DEFAULTS).toMatchObject({
            mapResolutionScale: 2,
            reduceMapResolutionDuringOrbit: false,
            terrainQuality: 'medium',
            terrainQualityDuringContinuousCameraMotion: 'low',
            reduceMsaaDuringContinuousCameraMotion: true,
            disableShadowsDuringContinuousCameraMotion: true,
        })
    })

    it('fills new continuous camera defaults for older settings and keeps valid user choices', () => {
        expect(normalizeGpuRenderingSettings({terrainQuality: 'high'})).toMatchObject({
            terrainQuality: 'high',
            terrainQualityDuringContinuousCameraMotion: 'low',
            reduceMsaaDuringContinuousCameraMotion: true,
            disableShadowsDuringContinuousCameraMotion: true,
        })
        expect(normalizeGpuRenderingSettings({
            terrainQualityDuringContinuousCameraMotion: 'high',
            reduceMsaaDuringContinuousCameraMotion: false,
            disableShadowsDuringContinuousCameraMotion: false,
        })).toMatchObject({
            terrainQualityDuringContinuousCameraMotion: 'high',
            reduceMsaaDuringContinuousCameraMotion: false,
            disableShadowsDuringContinuousCameraMotion: false,
        })
    })

    it('normalizes map sharpness to its two supported positions', () => {
        expect(normalizeGpuRenderingSettings({mapResolutionScale: 1}).mapResolutionScale).toBe(1)
        expect(normalizeGpuRenderingSettings({mapResolutionScale: 1.4}).mapResolutionScale).toBe(1)
        expect(normalizeGpuRenderingSettings({mapResolutionScale: 1.6}).mapResolutionScale).toBe(2)
        expect(normalizeGpuRenderingSettings({mapResolutionScale: 'invalid'}).mapResolutionScale).toBe(2)
        expect(formatMapResolutionScale(1)).toBe('Low')
        expect(formatMapResolutionScale(2)).toBe('Standard')
    })

    it('maps terrain quality labels and slider positions consistently', () => {
        expect(terrainQualityFromSliderPosition(0)).toBe('low')
        expect(terrainQualityFromSliderPosition(1)).toBe('medium')
        expect(terrainQualityFromSliderPosition(2)).toBe('high')
        expect(terrainQualityToSliderPosition('high')).toBe(2)
        expect(formatTerrainQuality(1)).toBe('Medium')
        expect(terrainMaximumScreenSpaceError('low')).toBe(8)
        expect(terrainMaximumScreenSpaceError('medium')).toBe(2)
        expect(terrainMaximumScreenSpaceError('high')).toBe(1)
    })
})
