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

import {DateTime} from 'luxon'
import {describe, expect, it} from 'vitest'
import {formatDynamicDate, resolveDynamicTimeTimestamp} from '@Components/Stats/dynamicTimeWidgetUtils'

describe('dynamic time date formatting', () => {
    it.each([
        ['short', DateTime.DATE_SHORT],
        ['medium', DateTime.DATE_MED],
        ['long', DateTime.DATE_FULL],
        ['weekday', DateTime.DATE_HUGE],
    ])('formats the current Replay date with the %s locale preset', (format, preset) => {
        const timestamp = DateTime.fromISO('2026-01-14T23:30:00Z').toMillis()
        const replayTimestamp = resolveDynamicTimeTimestamp({sample: {time: timestamp}})
        const expectedDate = DateTime.fromMillis(timestamp, {zone: 'Europe/Paris'})
                              .toLocaleString(preset)

        expect(formatDynamicDate(replayTimestamp, 'Europe/Paris', format)).toBe(expectedDate)
    })

    it('returns null when the timestamp cannot produce a date', () => {
        expect(formatDynamicDate(null, 'Europe/Paris')).toBeNull()
        expect(formatDynamicDate('not-a-timestamp', 'Europe/Paris')).toBeNull()
    })
})
