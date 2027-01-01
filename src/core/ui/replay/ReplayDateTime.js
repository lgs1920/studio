/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayDateTime.js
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

import {parseTimestampAsInstant} from '@Utils/TimeZoneUtils'
import {DateTime} from 'luxon'

const UTC_TIME_ZONE = 'UTC'
const REPLAY_DATE_TIME_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm"

/** Convert a supported date value to Unix milliseconds. */
const replayTimestampToMillis = value => {
    if (DateTime.isDateTime(value)) {
        return value.isValid ? value.toMillis() : null
    }

    if (value instanceof Date) {
        const milliseconds = value.getTime()
        return Number.isFinite(milliseconds) ? milliseconds : null
    }

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            return null
        }

        if (value >= 100_000_000_000) {
            return value
        }

        return value >= 1_000_000_000 ? value * 1000 : null
    }

    if (typeof value === 'string' && value.trim()) {
        return parseTimestampAsInstant(value)?.toMillis() ?? null
    }

    return null
}

/** Normalize an optional Replay departure override to epoch milliseconds. */
export const normalizeReplayDepartureTimestamp = value => replayTimestampToMillis(value)

/** Format a Replay timestamp for a `datetime-local` input in the supplied time zone. */
export const formatReplayDateTimeInput = (timestamp, timeZone = UTC_TIME_ZONE) => {
    const milliseconds = replayTimestampToMillis(timestamp)
    if (milliseconds === null) {
        return ''
    }

    const dateTime = DateTime.fromMillis(milliseconds, {zone: timeZone || UTC_TIME_ZONE})
    return dateTime.isValid ? dateTime.toFormat(REPLAY_DATE_TIME_INPUT_FORMAT) : ''
}

/** Parse a `datetime-local` value as an instant in the supplied time zone. */
export const parseReplayDateTimeInput = (value, timeZone = UTC_TIME_ZONE) => {
    if (typeof value !== 'string' || value.trim() === '') {
        return null
    }

    const dateTime = DateTime.fromISO(value, {zone: timeZone || UTC_TIME_ZONE})
    return dateTime.isValid ? dateTime.toMillis() : null
}
