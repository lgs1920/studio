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
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, describe, expect, it} from 'vitest'
import {Journey} from '@Core/Journey'
import {
    DEFAULT_JOURNEY_SNOW_HEIGHT, JOURNEY_SNOW_DETAIL_TINT_STRENGTH, JOURNEY_SNOW_MIN_DETAIL_LUMINANCE,
    JOURNEY_SNOW_TRANSITION_HEIGHT, normalizeJourneySnowSettings,
} from '@Core/ui/JourneySnowSettings'
import {createJourneySnowStage, updateJourneySnowStage} from '@Core/ui/JourneySnowRenderer'

describe('Journey snow settings', () => {
    const previousNamespace = globalThis.__

    afterEach(() => {
        globalThis.__ = previousNamespace
    })

    it('defaults legacy settings to disabled at 1000 metres and clamps invalid ranges', () => {
        expect(normalizeJourneySnowSettings()).toEqual({enabled: false, height: DEFAULT_JOURNEY_SNOW_HEIGHT})
        expect(normalizeJourneySnowSettings({enabled: 'true', height: -300})).toEqual({enabled: false, height: 0})
        expect(normalizeJourneySnowSettings({enabled: true, height: 12000})).toEqual({enabled: true, height: 9000})
        expect(normalizeJourneySnowSettings({enabled: true, height: Number.NaN})).toEqual({
            enabled: true,
            height: DEFAULT_JOURNEY_SNOW_HEIGHT,
        })
    })

    it('persists snow settings independently on each Journey', () => {
        globalThis.__ = {app: {deepClone: object => ({...object})}}
        const journey = new Journey('Snow route', 'gpx', {
            allowRename: false,
            slug: 'snow-route',
            snow: {enabled: true, height: 1650},
        })
        const persisted = Journey.unproxify(journey)
        const restored = Journey.deserialize({object: persisted})
        const legacy = Journey.deserialize({object: {slug: 'legacy-route', tracks: [{__type: 'Map'}]}})

        expect(persisted.snow).toEqual({enabled: true, height: 1650})
        expect(restored.snow).toEqual({enabled: true, height: 1650})
        expect(legacy.snow).toEqual({enabled: false, height: DEFAULT_JOURNEY_SNOW_HEIGHT})
    })

    it('recolors terrain and tile details by altitude while keeping their luminance variation', () => {
        const stage = createJourneySnowStage(1250)

        expect(stage.uniforms.snowStartAltitude).toBe(1250)
        expect(stage.uniforms.snowFullAltitude).toBe(1250 + JOURNEY_SNOW_TRANSITION_HEIGHT)
        expect(stage.fragmentShader).toContain(`mix(${JOURNEY_SNOW_MIN_DETAIL_LUMINANCE.toFixed(2)}, 1.0, clamp(sourceLuminance`)
        expect(stage.fragmentShader).toContain(`* ${JOURNEY_SNOW_DETAIL_TINT_STRENGTH.toFixed(2)}`)
        expect(stage.fragmentShader).toContain('clamp(snowColor, 0.0, 1.0)')
        expect(stage.fragmentShader).toContain('czm_inverseProjection')
        expect(stage.fragmentShader).toContain('snowGeodeticHeight(positionWC)')

        expect(updateJourneySnowStage(stage, 1800)).toBe(true)
        expect(stage.uniforms.snowStartAltitude).toBe(1800)
        expect(stage.uniforms.snowFullAltitude).toBe(1900)
        stage.destroy()
    })
})
