/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: SolarPosition.js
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

import {normalizeReplayDepartureTimestamp} from '@Core/ui/replay/ReplayDateTime'
import { parseTimestampAsInstant } from '@Utils/TimeZoneUtils'

const MILLISECONDS_PER_DAY = 86400000
const MILLISECONDS_PER_MINUTE = 60000
const JULIAN_DATE_AT_UNIX_EPOCH = 2440587.5
const DEGREES_TO_RADIANS = Math.PI / 180
const RADIANS_TO_DEGREES = 180 / Math.PI

/** Wrap a degree value into the inclusive zero-to-360 bearing range. */
const normalizeDegrees = value => ((value % 360) + 360) % 360

/** Convert a supported date value to Unix milliseconds. */
const toTimestampMillis = value => {
    if (value && typeof value.toMillis === 'function') {
        const milliseconds = Number(value.toMillis())
        return Number.isFinite(milliseconds) ? milliseconds : null
    }

    if (value instanceof Date) {
        const milliseconds = value.getTime()
        return Number.isFinite(milliseconds) ? milliseconds : null
    }

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            return null
        }

        if (value >= 100000000000) {
            return value
        }

        return value >= 1000000000 ? value * 1000 : null
    }

    if (typeof value === 'string' && value.trim()) {
        return parseTimestampAsInstant(value)?.toMillis() ?? null
    }

    return null
}

/** Resolve the absolute timestamp represented by a Journey or active Replay sample. */
const resolveJourneySunTimestamp = ({sample, journeyDate, replayActive, progress}) => {
    const start = toTimestampMillis(journeyDate?.start)
    const stop = toTimestampMillis(journeyDate?.stop)

    if (replayActive) {
        const sampleTime = toTimestampMillis(sample?.time)
        if (sampleTime !== null) {
            return sampleTime
        }

        const sampleTimeMillis = toTimestampMillis(sample?.timeMillis)
        if (sampleTimeMillis !== null) {
            return sampleTimeMillis
        }

        const elapsedMillis = Number(sample?.journeyElapsedMillis)
        if (start !== null && Number.isFinite(elapsedMillis) && elapsedMillis >= 0) {
            if (stop === null) {
                return start + elapsedMillis
            }

            const direction = Math.sign(stop - start) || 1
            const minimum = Math.min(start, stop)
            const maximum = Math.max(start, stop)
            return Math.min(maximum, Math.max(minimum, start + direction * elapsedMillis))
        }

        const normalizedProgress = Number(progress ?? sample?.progress)
        if (start !== null && stop !== null && Number.isFinite(normalizedProgress)) {
            return start + (stop - start) * Math.min(1, Math.max(0, normalizedProgress))
        }
    }

    return start
}

/** Calculate solar declination and equation of time for an absolute timestamp. */
const calculateSolarCoordinates = timestamp => {
    const julianDate = timestamp / MILLISECONDS_PER_DAY + JULIAN_DATE_AT_UNIX_EPOCH
    const julianCentury = (julianDate - 2451545) / 36525
    const meanLongitude = normalizeDegrees(
        280.46646 + julianCentury * (36000.76983 + julianCentury * 0.0003032),
    )
    const meanAnomaly = (357.52911 + julianCentury * (35999.05029 - 0.0001537 * julianCentury))
        * DEGREES_TO_RADIANS
    const eccentricity = 0.016708634 - julianCentury * (0.000042037 + 0.0000001267 * julianCentury)
    const equationOfCenter = Math.sin(meanAnomaly)
        * (1.914602 - julianCentury * (0.004817 + 0.000014 * julianCentury))
        + Math.sin(2 * meanAnomaly) * (0.019993 - 0.000101 * julianCentury)
        + Math.sin(3 * meanAnomaly) * 0.000289
    const trueLongitude = meanLongitude + equationOfCenter
    const omega = (125.04 - 1934.136 * julianCentury) * DEGREES_TO_RADIANS
    const apparentLongitude = (trueLongitude - 0.00569 - 0.00478 * Math.sin(omega)) * DEGREES_TO_RADIANS
    const meanObliquity = 23 + (
        26 + (21.448 - julianCentury * (46.815 + julianCentury * (0.00059 - julianCentury * 0.001813))) / 60
    ) / 60
    const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * DEGREES_TO_RADIANS
    const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude))
    const y = Math.tan(obliquity / 2) ** 2
    const longitudeRadians = meanLongitude * DEGREES_TO_RADIANS
    const equationOfTime = 4 * RADIANS_TO_DEGREES * (
        y * Math.sin(2 * longitudeRadians)
        - 2 * eccentricity * Math.sin(meanAnomaly)
        + 4 * eccentricity * y * Math.sin(meanAnomaly) * Math.cos(2 * longitudeRadians)
        - 0.5 * y ** 2 * Math.sin(4 * longitudeRadians)
        - 1.25 * eccentricity ** 2 * Math.sin(2 * meanAnomaly)
    )

    return {declination, equationOfTime}
}

/** Calculate the Sun's north-clockwise azimuth and elevation at a location and time. */
const calculateSolarPosition = (timestamp, longitude, latitude) => {
    const {declination, equationOfTime} = calculateSolarCoordinates(timestamp)
    const date = new Date(timestamp)
    const utcMinutes = date.getUTCHours() * 60
        + date.getUTCMinutes()
        + date.getUTCSeconds() / 60
        + date.getUTCMilliseconds() / MILLISECONDS_PER_MINUTE
    const trueSolarMinutes = ((utcMinutes + equationOfTime + 4 * longitude) % 1440 + 1440) % 1440
    const hourAngle = (trueSolarMinutes / 4 - 180) * DEGREES_TO_RADIANS
    const latitudeRadians = latitude * DEGREES_TO_RADIANS
    const cosineZenith = Math.sin(latitudeRadians) * Math.sin(declination)
        + Math.cos(latitudeRadians) * Math.cos(declination) * Math.cos(hourAngle)
    const elevation = Math.asin(Math.max(-1, Math.min(1, cosineZenith))) * RADIANS_TO_DEGREES
    const azimuth = normalizeDegrees(
        Math.atan2(
            Math.sin(hourAngle),
            Math.cos(hourAngle) * Math.sin(latitudeRadians) - Math.tan(declination) * Math.cos(latitudeRadians),
        ) * RADIANS_TO_DEGREES + 180,
    )

    return {azimuth, elevation}
}

/** Find solar noon on the current solar-local date at the supplied longitude. */
const calculateSolarNoon = (now, longitude) => {
    const localSolarDate = new Date(now + longitude * 4 * MILLISECONDS_PER_MINUTE)
    const dateStart = Date.UTC(
        localSolarDate.getUTCFullYear(),
        localSolarDate.getUTCMonth(),
        localSolarDate.getUTCDate(),
    )
    const longitudeOffsetMinutes = longitude * 4
    let timestamp = dateStart + 12 * 60 * MILLISECONDS_PER_MINUTE - longitudeOffsetMinutes * MILLISECONDS_PER_MINUTE

    for (let iteration = 0; iteration < 3; iteration++) {
        const {equationOfTime} = calculateSolarCoordinates(timestamp)
        timestamp = dateStart + 12 * 60 * MILLISECONDS_PER_MINUTE
            - (longitudeOffsetMinutes + equationOfTime) * MILLISECONDS_PER_MINUTE
    }

    return timestamp
}

/** Resolve one Weather drawer solar preview preset to an absolute timestamp. */
export const resolveWeatherSolarPreviewTimestamp = ({
    mode = 'now',
    journeyDate = null,
    customTimestamp = null,
    now = Date.now(),
} = {}) => {
    if (mode === 'custom') {
        return normalizeReplayDepartureTimestamp(customTimestamp)
    }

    const start = toTimestampMillis(journeyDate?.start)
    const stop = toTimestampMillis(journeyDate?.stop)
    if (mode === 'start') {
        return start
    }
    if (mode === 'end') {
        return stop
    }
    if (mode === 'median') {
        return start === null || stop === null ? null : Math.round((start + stop) / 2)
    }
    if (mode === 'now') {
        return normalizeReplayDepartureTimestamp(now)
    }

    return null
}

/** Resolve a Journey solar position, falling back to solar noon for the current solar-local date. */
export const resolveJourneySolarPosition = ({
    sample = null,
    journeyDate = null,
    replayActive = false,
    progress = null,
    longitude = 0,
    latitude = 0,
    now = Date.now(),
    previewTimestamp = null,
} = {}) => {
    const safeLongitude = Number.isFinite(Number(longitude)) ? Number(longitude) : 0
    const safeLatitude = Number.isFinite(Number(latitude)) ? Number(latitude) : 0
    const journeyTimestamp = resolveJourneySunTimestamp({sample, journeyDate, replayActive, progress})
    const timestamp = normalizeReplayDepartureTimestamp(previewTimestamp)
        ?? journeyTimestamp
        ?? calculateSolarNoon(now, safeLongitude)

    return {
        timestamp,
        ...calculateSolarPosition(timestamp, safeLongitude, safeLatitude),
    }
}
