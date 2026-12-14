/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-mode-settings.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-17
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    getBasicReplaySettings,
    migrateLegacyBasicReplaySettings,
    REPLAY_SAMPLE_OPTIONS,
    resolveReplaySampleSelection,
    resolveReplayTraceSampleCount,
    writeBasicReplaySettings,
} from '@Core/ui/replay/ReplayModeSettings'
import {describe, expect, it} from 'vitest'

describe('Basic Replay settings migration', () => {
    it('reads the Basic key before falling back to the legacy `simple` key', () => {
        const legacySettings = {duration: 15}
        const basicSettings = {duration: 30}

        expect(getBasicReplaySettings({simple: legacySettings})).toBe(legacySettings)
        expect(getBasicReplaySettings({basic: basicSettings, simple: legacySettings})).toBe(basicSettings)
        expect(getBasicReplaySettings({basic: null, simple: legacySettings})).toBeNull()
    })

    it('writes only the Basic key and preserves unrelated replay settings', () => {
        const existingSettings = {
            camera: {pitch: -60},
            simple: {duration: 15},
        }
        const settings = writeBasicReplaySettings(existingSettings, {duration: 30})

        expect(settings).toBe(existingSettings)
        expect(settings).toEqual({
            camera: {pitch: -60},
            basic: {duration: 30},
        })
    })

    it('migrates the legacy key, preferring Basic when both keys exist', () => {
        const legacySettings = {duration: 15}
        const basicSettings = {duration: 30}
        const legacyMigration = migrateLegacyBasicReplaySettings({simple: legacySettings})
        const mixedMigration = migrateLegacyBasicReplaySettings({basic: basicSettings, simple: legacySettings})

        expect(legacyMigration).toEqual({settings: {basic: legacySettings}, migrated: true})
        expect(mixedMigration).toEqual({settings: {basic: basicSettings}, migrated: true})
        expect(migrateLegacyBasicReplaySettings({basic: basicSettings})).toEqual({
            settings: {basic: basicSettings},
            migrated: false,
        })
    })
})

describe('Basic Replay trace sampling', () => {
    it('offers the fixed budgets and two time-based sampling rates', () => {
        expect(REPLAY_SAMPLE_OPTIONS.map(option => [option.value, option.icon])).toEqual([
            ['512', 'square-l'],
            ['1024', 'square-b'],
            ['2048', 'square-m'],
            ['4096', 'square-h'],
            ['interval-60', 'square-1'],
            ['interval-30', 'square-2'],
        ])
    })

    it('resolves one Journey-first sampling selection and derives timed point budgets', () => {
        expect(resolveReplaySampleSelection({
            journey: {sampleIntervalSeconds: 30},
            user: {sampleCount: 4096},
        })).toEqual({sampleCount: 1024, sampleIntervalSeconds: 30})
        expect(resolveReplaySampleSelection({
            journey: {sampleCount: 2048},
            user: {sampleIntervalSeconds: 60},
        })).toEqual({sampleCount: 2048, sampleIntervalSeconds: null})
        expect(resolveReplayTraceSampleCount({
            durationMillis: 60 * 60 * 1000,
            sampleCount: 1024,
            sampleIntervalSeconds: 60,
        })).toBe(61)
        expect(resolveReplayTraceSampleCount({
            durationMillis: 60 * 60 * 1000,
            sampleCount: 1024,
            sampleIntervalSeconds: 30,
        })).toBe(121)
    })

    it('falls back to the fixed Basic budget when the trace has no usable duration', () => {
        for (const durationMillis of [null, 0, Number.NaN]) {
            expect(resolveReplayTraceSampleCount({
                durationMillis,
                sampleCount: 1024,
                sampleIntervalSeconds: 30,
            })).toBe(1024)
        }
    })
})
