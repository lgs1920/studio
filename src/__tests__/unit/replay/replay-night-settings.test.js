/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-night-settings.test.js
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

import {
    flushJourneyReplayNightSettingsPersistence,
    syncJourneyReplayNightSettings,
} from '@Core/ui/replay/ReplayUserModes'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

describe('Journey Replay night settings persistence', () => {
    let journey

    beforeEach(() => {
        vi.useFakeTimers()
        journey = proxy({
            slug: 'journey-night',
            replay: {
                basic: {duration: 15},
                expert: {camera: {pitch: -42}},
            },
            persistToDatabase: vi.fn().mockResolvedValue(undefined),
        })
        globalThis.lgs = {stores: {main: {theJourney: journey}}}
    })

    afterEach(() => {
        vi.useRealTimers()
        delete globalThis.lgs
    })

    it('saves shared settings on the Journey and debounces database writes', async () => {
        syncJourneyReplayNightSettings({
            intensity: 30,
            beamIntensity: 85,
            beamDiameterMeters: 10,
        })
        syncJourneyReplayNightSettings({
            intensity: 75,
            beamIntensity: 60,
            beamDiameterMeters: 500,
        })

        expect(journey.replay).toEqual({
            basic: {duration: 15},
            expert: {camera: {pitch: -42}},
            nightReplay: {
                lightingMode: 'auto',
                departureTimestamp: null,
                intensity: 75,
                beamIntensity: 60,
                beamDiameterMeters: 500,
                traceBrightness: 60,
                moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
            },
        })
        expect(journey.persistToDatabase).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(250)

        expect(journey.persistToDatabase).toHaveBeenCalledTimes(1)
    })

    it('flushes the pending database write when a control interaction is committed', async () => {
        let persistedReplay
        journey.persistToDatabase.mockImplementation(() => {
            persistedReplay = JSON.parse(JSON.stringify(journey.replay))
            return Promise.resolve()
        })

        syncJourneyReplayNightSettings({
            intensity: 30,
            beamIntensity: 85,
            beamDiameterMeters: 10,
        })

        expect(flushJourneyReplayNightSettingsPersistence(journey)).toBe(true)
        await Promise.resolve()

        expect(journey.persistToDatabase).toHaveBeenCalledTimes(1)
        expect(persistedReplay).toEqual({
            basic: {duration: 15},
            expert: {camera: {pitch: -42}},
            nightReplay: {
                lightingMode: 'auto',
                departureTimestamp: null,
                intensity: 30,
                beamIntensity: 85,
                beamDiameterMeters: 10,
                traceBrightness: 60,
                moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
            },
        })

        await vi.advanceTimersByTimeAsync(250)
        expect(journey.persistToDatabase).toHaveBeenCalledTimes(1)
    })
})
