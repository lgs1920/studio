/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: dynamicTimeWidgetUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { DateTime } from 'luxon'
import { useEffect, useState } from 'react'
import { parseTimestampAsInstant, resolveTimeZone } from '@Utils/TimeZoneUtils'

const UTC_TIME_ZONE = 'UTC'
const MIN_ABSOLUTE_TIMESTAMP = 100_000_000_000
const DYNAMIC_TIME_DATE_FORMATS = {
    short:        DateTime.DATE_SHORT,
    shortWeekday: {...DateTime.DATE_SHORT, weekday: 'short'},
    long:         DateTime.DATE_FULL,
    longWeekday:  DateTime.DATE_HUGE,
}

/**
 * Converts a supported timestamp value to Unix milliseconds.
 * @param {*} value - ISO timestamp, Date, Luxon DateTime, or epoch milliseconds.
 * @returns {number|null} Epoch milliseconds when the value is valid.
 */
const timestampToMillis = value => {
    if (DateTime.isDateTime(value)) {
        return value.isValid ? value.toMillis() : null
    }

    if (value instanceof Date) {
        const milliseconds = value.getTime()
        return Number.isFinite(milliseconds) ? milliseconds : null
    }

    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null
    }

    return parseTimestampAsInstant(value)?.toMillis() ?? null
}

/**
 * Resolve the timestamp represented by one current journey sample.
 * @param {Object} options - Sample and journey endpoint inputs.
 * @param {Object|null} [options.sample=null] - Current dynamic Replay sample.
 * @param {Object|null} [options.journeyDate=null] - Journey departure and arrival timestamps.
 * @param {number|null} [options.progress=null] - Normalized route progress fallback.
 * @returns {number|null} Current route timestamp in epoch milliseconds.
 */
export const resolveDynamicTimeTimestamp = ({sample = null, journeyDate = null, progress = null} = {}) => {
    const sampleTime = timestampToMillis(sample?.time)
    if (sampleTime !== null) {
        return sampleTime
    }

    const sampleTimeMillis = Number(sample?.timeMillis)
    if (Number.isFinite(sampleTimeMillis) && sampleTimeMillis >= MIN_ABSOLUTE_TIMESTAMP) {
        return sampleTimeMillis
    }

    const startMillis = timestampToMillis(journeyDate?.start)
    const stopMillis = timestampToMillis(journeyDate?.stop)
    if (startMillis === null) {
        return null
    }

    const elapsedMillis = Number(sample?.journeyElapsedMillis)
    if (Number.isFinite(elapsedMillis) && elapsedMillis >= 0) {
        if (stopMillis === null) {
            return startMillis + elapsedMillis
        }

        const direction = Math.sign(stopMillis - startMillis) || 1
        const minimum = Math.min(startMillis, stopMillis)
        const maximum = Math.max(startMillis, stopMillis)
        return Math.min(maximum, Math.max(minimum, startMillis + (direction * elapsedMillis)))
    }

    const normalizedProgress = Number(progress)
    if (stopMillis !== null && Number.isFinite(normalizedProgress)) {
        const boundedProgress = Math.min(1, Math.max(0, normalizedProgress))
        return startMillis + ((stopMillis - startMillis) * boundedProgress)
    }

    return startMillis
}

/**
 * Formats a journey timestamp as a minute-resolution digital clock.
 * @param {number|null} timestamp - Epoch milliseconds to display.
 * @param {'12'|'24'} [hourFormat='24'] - Hour cycle used by the widget.
 * @param {string} [timeZone='UTC'] - IANA time-zone identifier.
 * @returns {string} Clock text, including an AM or PM suffix for 12-hour time.
 */
export const formatDynamicTime = (timestamp, hourFormat = '24', timeZone = UTC_TIME_ZONE) => {
    if (timestamp === null || timestamp === undefined || timestamp === '' || !Number.isFinite(Number(timestamp))) {
        return '--:--'
    }

    const utcDateTime = DateTime.fromMillis(Number(timestamp), {zone: UTC_TIME_ZONE})
    const zonedDateTime = utcDateTime.setZone(timeZone || UTC_TIME_ZONE)
    const dateTime = zonedDateTime.isValid ? zonedDateTime : utcDateTime
    if (!dateTime.isValid) {
        return '--:--'
    }

    const time = dateTime.toFormat(hourFormat === '12' ? 'hh:mm' : 'HH:mm')

    return hourFormat === '12' ? `${time} ${dateTime.hour < 12 ? 'AM' : 'PM'}` : time
}

/**
 * Formats the journey date represented by the same instant as the dynamic clock.
 * @param {number|string|null} timestamp - Epoch milliseconds to display.
 * @param {string} [timeZone='UTC'] - IANA time-zone identifier.
 * @param {'short'|'shortWeekday'|'long'|'longWeekday'} [dateFormat='long'] - Locale-aware date format.
 * @returns {string|null} Localized full date, or null when the timestamp is invalid.
 */
export const formatDynamicDate = (timestamp, timeZone = UTC_TIME_ZONE, dateFormat = 'long') => {
    if (timestamp === null || timestamp === undefined || timestamp === '' || !Number.isFinite(Number(timestamp))) {
        return null
    }

    const utcDateTime = DateTime.fromMillis(Number(timestamp), {zone: UTC_TIME_ZONE})
    const zonedDateTime = utcDateTime.setZone(timeZone || UTC_TIME_ZONE)
    const dateTime = zonedDateTime.isValid ? zonedDateTime : utcDateTime
    const format = DYNAMIC_TIME_DATE_FORMATS[dateFormat] ?? DateTime.DATE_FULL
    return dateTime.isValid ? dateTime.toLocaleString(format) : null
}

/**
 * Returns localized date parts for styling the numeric day independently.
 * @param {number|string|null} timestamp - Epoch milliseconds to display.
 * @param {string} [timeZone='UTC'] - IANA time-zone identifier.
 * @param {'short'|'shortWeekday'|'long'|'longWeekday'} [dateFormat='long'] - Locale-aware date format.
 * @returns {Array<{type: string, value: string}>|null} Locale-ordered date parts, or null when invalid.
 */
export const formatDynamicDateParts = (timestamp, timeZone = UTC_TIME_ZONE, dateFormat = 'long') => {
    if (timestamp === null || timestamp === undefined || timestamp === '' || !Number.isFinite(Number(timestamp))) {
        return null
    }

    const utcDateTime = DateTime.fromMillis(Number(timestamp), {zone: UTC_TIME_ZONE})
    const zonedDateTime = utcDateTime.setZone(timeZone || UTC_TIME_ZONE)
    const dateTime = zonedDateTime.isValid ? zonedDateTime : utcDateTime
    const format = DYNAMIC_TIME_DATE_FORMATS[dateFormat] ?? DateTime.DATE_FULL
    return dateTime.isValid ? dateTime.toLocaleParts(format) : null
}

/**
 * Resolve and retain the journey departure time zone for its displayed clock.
 * @param {Object} options - Journey identity and departure coordinates.
 * @param {string|null} options.journeySlug - Current journey identity.
 * @param {Object|null} options.coordinates - Journey departure coordinates.
 * @returns {string} Resolved IANA time zone, falling back to UTC while it loads.
 */
export const useJourneyTimeZone = ({journeySlug, coordinates}) => {
    const longitude = coordinates?.longitude
    const latitude = coordinates?.latitude
    const lookupKey = `${journeySlug ?? ''}:${latitude ?? ''}:${longitude ?? ''}`
    const [resolvedZone, setResolvedZone] = useState({lookupKey: null, timeZone: UTC_TIME_ZONE})

    useEffect(() => {
        let isCurrentLookup = true

        // A late lookup must not change the clock after the active journey changes.
        void resolveTimeZone({longitude, latitude}).then(resolvedTimeZone => {
            if (isCurrentLookup) {
                setResolvedZone({lookupKey, timeZone: resolvedTimeZone ?? UTC_TIME_ZONE})
            }
        }).catch(() => {
            if (isCurrentLookup) {
                setResolvedZone({lookupKey, timeZone: UTC_TIME_ZONE})
            }
        })

        return () => {
            isCurrentLookup = false
        }
    }, [lookupKey, latitude, longitude])

    return resolvedZone.lookupKey === lookupKey ? resolvedZone.timeZone : UTC_TIME_ZONE
}
