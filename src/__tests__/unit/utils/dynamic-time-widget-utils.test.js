/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: dynamic-time-widget-utils.test.js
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

import {DateTime, Settings} from 'luxon'
import {describe, expect, it} from 'vitest'
import {
    formatDynamicDate,
    formatDynamicDateParts,
    resolveDynamicTimeTimestamp,
} from '@Components/Stats/dynamicTimeWidgetUtils'

describe('dynamic time date formatting', () => {
    it.each([
        ['short', DateTime.DATE_SHORT],
        ['shortWeekday', {...DateTime.DATE_SHORT, weekday: 'short'}],
        ['long', DateTime.DATE_FULL],
        ['longWeekday', DateTime.DATE_HUGE],
    ])('formats the current Replay date with the %s locale preset', (format, preset) => {
        const timestamp = DateTime.fromISO('2026-01-14T23:30:00Z').toMillis()
        const replayTimestamp = resolveDynamicTimeTimestamp({sample: {time: timestamp}})
        const expectedDate = DateTime.fromMillis(timestamp, {zone: 'Europe/Paris'})
                              .toLocaleString(preset)
        const parts = formatDynamicDateParts(replayTimestamp, 'Europe/Paris', format)

        expect(formatDynamicDate(replayTimestamp, 'Europe/Paris', format)).toBe(expectedDate)
        expect(parts?.map(part => part.value).join('')).toBe(expectedDate)
        expect(parts?.some(part => part.type === 'day')).toBe(true)
    })

    it('uses locale-specific numeric ordering and weekday wording', () => {
        const originalLocale = Settings.defaultLocale
        const timestamp = DateTime.fromISO('2026-12-20T12:00:00Z').toMillis()

        try {
            Settings.defaultLocale = 'fr-FR'
            expect(formatDynamicDate(timestamp, 'UTC', 'short')).toBe('20/12/2026')
            expect(formatDynamicDate(timestamp, 'UTC', 'shortWeekday')).toBe('dim. 20/12/2026')
            expect(formatDynamicDate(timestamp, 'UTC', 'long')).toBe('20 décembre 2026')
            expect(formatDynamicDate(timestamp, 'UTC', 'longWeekday')).toBe('dimanche 20 décembre 2026')

            Settings.defaultLocale = 'en-US'
            expect(formatDynamicDate(timestamp, 'UTC', 'short')).toBe('12/20/2026')
            expect(formatDynamicDate(timestamp, 'UTC', 'longWeekday')).toBe('Sunday, December 20, 2026')
        }
        finally {
            Settings.defaultLocale = originalLocale
        }
    })

    it('returns null when the timestamp cannot produce a date', () => {
        expect(formatDynamicDate(null, 'Europe/Paris')).toBeNull()
        expect(formatDynamicDate('not-a-timestamp', 'Europe/Paris')).toBeNull()
    })
})
