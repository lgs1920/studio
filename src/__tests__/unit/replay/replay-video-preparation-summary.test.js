/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-preparation-summary.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {resolveBasicReplayPreparationVideoSummary} from '@Core/ui/replay/ReplayVideoPreparationSummary'
import {REPLAY_DRY_RUN_PROFILE} from '@Core/ui/replay/ReplayVideoSettings'
import {afterEach, describe, expect, it} from 'vitest'

describe('Basic Replay video preparation summary', () => {
    afterEach(() => {
        globalThis.lgs = undefined
    })

    it('uses the active Basic video settings, sampling, and total duration', () => {
        const summary = resolveBasicReplayPreparationVideoSummary({
            journey: {
                slug: 'journey-a',
                metrics: {global: {duration: 120}},
                replay: {basic: {duration: 20, sampleCount: 2048, endFocus: {enabled: true, duration: 3}}},
            },
            replay: {
                basicPreparationActive: true,
                totalDistance: 1000,
                direction: 1,
                nearbyPois: [],
            },
            video: {ratio: '16x9', quality: 1, fps: 1},
            videoSettings: {resolutionProfile: '4k-uhd'},
            replaySettings: {basic: {duration: 10, sampleCount: 1024}},
            videoFormats: [{value: '16x9', label: '16:9'}],
        })

        expect(summary.basicDuration).toBe(20)
        expect(summary.basicTotalDuration).toBe(23)
        expect(summary.basicSampleOption.label).toBe('Medium')
        expect(summary.summaryItems).toEqual(expect.arrayContaining([
            expect.objectContaining({key: 'ratio', value: '16:9'}),
            expect.objectContaining({key: 'size', value: '4K'}),
            expect.objectContaining({key: 'quality', value: 'High'}),
            expect.objectContaining({key: 'fps', value: '45 FPS'}),
            expect.objectContaining({key: 'duration', value: '23 s'}),
        ]))
        expect(summary.summaryItems.find(item => item.key === 'sampling').tooltip).toBe('Medium · 2,048 pts')
    })

    it('reports the fixed Dry run frame rate and sample budget', () => {
        const summary = resolveBasicReplayPreparationVideoSummary({
            journey: {slug: 'journey-a', metrics: {global: {duration: 120}}},
            replay: {basicPreparationActive: true, totalDistance: 1000, direction: 1, nearbyPois: []},
            video: {ratio: '16x9', quality: 2, fps: 2, dryRunSelection: true},
            replaySettings: {basic: {duration: 20, sampleCount: 4096}},
            videoFormats: [{value: '16x9', label: '16:9'}],
        })

        expect(summary.dryRunEnabled).toBe(true)
        expect(summary.basicSampleOption.value).toBe(REPLAY_DRY_RUN_PROFILE.sampleCount)
        expect(summary.summaryItems).toEqual(expect.arrayContaining([
            expect.objectContaining({key: 'quality', value: 'Dry run'}),
            expect.objectContaining({key: 'fps', value: `${REPLAY_DRY_RUN_PROFILE.fps} FPS`}),
        ]))
        expect(summary.summaryItems.find(item => item.key === 'sampling').tooltip).toBe('Low · 512 pts')
    })

    it('does not present a persisted Dry run preference outside Basic preparation', () => {
        const summary = resolveBasicReplayPreparationVideoSummary({
            replay: {basicPreparationActive: false},
            video: {quality: 0, fps: 0},
            replaySettings: {basic: {dryRun: true}},
        })

        expect(summary.dryRunEnabled).toBe(false)
        expect(summary.summaryItems.find(item => item.key === 'quality').value).toBe('Med')
        expect(summary.summaryItems.find(item => item.key === 'fps').value).toBe('30 FPS')
    })
})
