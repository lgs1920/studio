/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: solar-position.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    resolveJourneySolarPosition,
    resolveWeatherSolarPreviewTimestamp,
} from '@Core/ui/clouds/SolarPosition'
import {describe, expect, it} from 'vitest'

describe('weather solar preview timestamps', () => {
    const journeyDate = {
        start: '2024-06-01T08:00:00Z',
        stop: '2024-06-01T12:00:00Z',
    }

    it('resolves Now, Start, End, and Median to the selected absolute time', () => {
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'now', now: 1_700_000_000_000}))
            .toBe(1_700_000_000_000)
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'start', journeyDate}))
            .toBe(Date.parse(journeyDate.start))
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'end', journeyDate}))
            .toBe(Date.parse(journeyDate.stop))
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'median', journeyDate}))
            .toBe(Date.parse('2024-06-01T10:00:00Z'))
    })

    it('accepts a valid custom date and rejects missing or unsupported values', () => {
        const customTimestamp = Date.parse('2025-03-20T17:45:00Z')

        expect(resolveWeatherSolarPreviewTimestamp({mode: 'custom', customTimestamp}))
            .toBe(customTimestamp)
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'custom', customTimestamp: null}))
            .toBeNull()
        expect(resolveWeatherSolarPreviewTimestamp({mode: 'unsupported', journeyDate}))
            .toBeNull()
    })

    it('uses the drawer preview timestamp ahead of the live Replay timestamp', () => {
        const previewTimestamp = Date.parse('2025-03-20T17:45:00Z')
        const position = resolveJourneySolarPosition({
            sample: {time: '2024-06-01T09:00:00Z'},
            journeyDate,
            replayActive: true,
            previewTimestamp,
            longitude: 2.35,
            latitude: 48.86,
        })

        expect(position.timestamp).toBe(previewTimestamp)
        expect(Number.isFinite(position.azimuth)).toBe(true)
        expect(Number.isFinite(position.elevation)).toBe(true)
    })
})
