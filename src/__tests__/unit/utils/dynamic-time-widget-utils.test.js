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
    it('formats the date of the current Replay timestamp in the journey time zone', () => {
        const timestamp = DateTime.fromISO('2026-01-14T23:30:00Z').toMillis()
        const replayTimestamp = resolveDynamicTimeTimestamp({sample: {time: timestamp}})
        const expectedDate = DateTime.fromMillis(timestamp, {zone: 'Europe/Paris'})
                              .toLocaleString(DateTime.DATE_FULL)

        expect(formatDynamicDate(replayTimestamp, 'Europe/Paris')).toBe(expectedDate)
    })

    it('returns null when the timestamp cannot produce a date', () => {
        expect(formatDynamicDate(null, 'Europe/Paris')).toBeNull()
        expect(formatDynamicDate('not-a-timestamp', 'Europe/Paris')).toBeNull()
    })
})
