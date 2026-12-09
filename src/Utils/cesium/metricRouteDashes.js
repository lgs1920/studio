/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: metricRouteDashes.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-09
 * Last modified: 2026-12-09
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

const EARTH_RADIUS_METERS = 6378137

/**
 * Resolve the geographic distance between two trace positions in metres.
 *
 * @param {Object} start - Start map position.
 * @param {Object} end - End map position.
 * @returns {number} Approximate surface distance in metres.
 */
export const mapDistanceBetween = (start, end) => {
    const startLatitude = start.latitude * Math.PI / 180
    const endLatitude = end.latitude * Math.PI / 180
    const deltaLatitude = endLatitude - startLatitude
    const deltaLongitudeDegrees = end.longitude - start.longitude
    const deltaLongitude = Math.atan2(
        Math.sin(deltaLongitudeDegrees * Math.PI / 180),
        Math.cos(deltaLongitudeDegrees * Math.PI / 180),
    )
    const meanLatitude = (startLatitude + endLatitude) / 2
    return EARTH_RADIUS_METERS * Math.hypot(
        deltaLatitude,
        deltaLongitude * Math.cos(meanLatitude),
    )
}

/**
 * Interpolate a route point without taking the long way around the antimeridian.
 *
 * @param {Object} start - Segment start.
 * @param {Object} end - Segment end.
 * @param {number} ratio - Segment progress from zero to one.
 * @returns {Object} Interpolated geographic point.
 */
export const interpolateRoutePointFrom = (start, end, ratio) => {
    const longitudeDelta = Math.atan2(
        Math.sin((end.longitude - start.longitude) * Math.PI / 180),
        Math.cos((end.longitude - start.longitude) * Math.PI / 180),
    ) * 180 / Math.PI
    return {
        height: start.height + ((end.height - start.height) * ratio),
        latitude: start.latitude + ((end.latitude - start.latitude) * ratio),
        longitude: start.longitude + (longitudeDelta * ratio),
    }
}

/**
 * Split a route window into metric dashes while keeping bends and track breaks.
 *
 * @param {Array<Array<Object>>} sections - Ordered geographic route sections.
 * @param {number} windowMeters - Maximum cumulative visible route distance.
 * @param {number} dashMeters - Length of a painted interval.
 * @param {number} gapMeters - Length of an unpainted interval.
 * @param {number} [startMeters=0] - Offset of the first painted interval within each section.
 * @returns {Array<Array<Object>>} Geographic positions for each continuous dash.
 */
export const resolveMetricRouteDashes = (sections, windowMeters, dashMeters, gapMeters, startMeters = 0) => {
    const period = dashMeters + gapMeters
    if (!(windowMeters > 0) || !Number.isFinite(startMeters) || startMeters < 0
        || ![dashMeters, gapMeters, period].every(value => Number.isFinite(value) && value > 0)) {
        return []
    }

    const dashes = []
    let remainingDistance = windowMeters
    for (const section of sections) {
        let sectionDistance = 0
        let dashStart = startMeters
        let dash = []
        for (let index = 1; index < section.length && sectionDistance < remainingDistance; index += 1) {
            const start = section[index - 1]
            const end = section[index]
            const length = mapDistanceBetween(start, end)
            if (!Number.isFinite(length) || length <= 0) {
                continue
            }
            const segmentEnd = Math.min(sectionDistance + length, remainingDistance)
            while (dashStart < segmentEnd) {
                const dashEnd = dashStart + dashMeters
                const from = Math.max(sectionDistance, dashStart)
                const to = Math.min(segmentEnd, dashEnd)
                if (to > from) {
                    if (dash.length === 0) {
                        dash.push(interpolateRoutePointFrom(start, end, (from - sectionDistance) / length))
                    }
                    dash.push(interpolateRoutePointFrom(start, end, (to - sectionDistance) / length))
                }
                if (segmentEnd < dashEnd) {
                    break
                }
                if (dash.length > 1) {
                    dashes.push(dash)
                }
                dash = []
                dashStart += period
            }
            sectionDistance = segmentEnd
        }
        if (dash.length > 1) {
            dashes.push(dash)
        }
        remainingDistance -= sectionDistance
        if (remainingDistance <= 0) {
            break
        }
    }
    return dashes
}
