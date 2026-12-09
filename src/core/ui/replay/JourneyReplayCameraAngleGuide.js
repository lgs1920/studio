/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayCameraAngleGuide.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-27
 * Last modified: 2026-12-09
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Replay camera angle guide for the interactive Cesium map.
 */

import {
    faVideo,
} from '@fortawesome/pro-solid-svg-icons'
import {VIDEO_CROP_ZONE} from '@Core/constants'
import {
    BoundingSphere,
    Cartesian2,
    Cartesian3,
    Cartesian4,
    Cartographic,
    Color,
    Matrix4,
    Transforms,
} from 'cesium'
import {
    REPLAY_CAMERA_ANGLE_MAX,
    REPLAY_CAMERA_ANGLE_MIN,
    REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES,
    normalizeJourneyReplayCamera,
    replayCameraSettingsFromArrowKey,
} from './JourneyReplayProgressionStyle'
import {resolveReplayPreparationConeLayout} from './ReplayPreparationConeLayout'

export {replayCameraSettingsFromArrowKey}

/**
 * Event emitted when direct map-guide interaction changes Replay camera settings.
 */
export const REPLAY_CAMERA_ANGLE_GUIDE_CHANGE_EVENT = 'lgs:replay:camera-angle-guide-change'

const CAMERA_ANGLE_GUIDE_CAMERA_LENGTH_METERS = 1200
const CAMERA_ANGLE_GUIDE_PREPARATION_LENGTH_PIXELS = 160
const CAMERA_ANGLE_GUIDE_CONE_BASE_HALF_WIDTH_METERS = 240
const CAMERA_ANGLE_GUIDE_DEPARTURE_DISTANCE_METERS = 300
const CAMERA_ANGLE_GUIDE_ACTIVITY_DISTANCE_METERS = 200
const EARTH_RADIUS_METERS = 6378137
const CAMERA_ANGLE_GUIDE_MAX_SCREEN_RATIO = 0.2
const CAMERA_ANGLE_GUIDE_INNER_HEIGHT_RATIO = 0.95
const CAMERA_ANGLE_GUIDE_INNER_ARC_FLATTENING = 0.32
const CAMERA_ANGLE_GUIDE_ICON_SIZE = 28
const CAMERA_ANGLE_GUIDE_ICON_GAP_PIXELS = 28
const CAMERA_ANGLE_GUIDE_ROUTE_STROKE_PIXELS = 3
const CAMERA_ANGLE_GUIDE_ROUTE_DASH_LENGTH_PIXELS = 16
const CAMERA_ANGLE_GUIDE_ROUTE_DASH_GAP_PIXELS = 4.8
const CAMERA_ANGLE_GUIDE_MAX_ROUTE_POINTS = 16
const CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS = 1000
const CAMERA_ANGLE_GUIDE_ROUTE_INITIAL_FRACTION = 0.3
const CAMERA_ANGLE_GUIDE_ROUTE_MIN_WINDOW_METERS = 60
const CAMERA_ANGLE_GUIDE_ROUTE_RESIZE_KEY_STEP_METERS = 25
const CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_HEIGHT_METERS = 1.5
const CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_SAMPLE_METERS = 10
const CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_MAX_POINTS = 4096
const CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_TEST_SPACING_PIXELS = 8
const CAMERA_ANGLE_GUIDE_ROUTE_MAX_DEPTH_TESTS = 512
const CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_SCREEN_EPSILON_PIXELS = 1.5
const CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_POSITION_EPSILON_METERS = 5
const CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_ORIENTATION_EPSILON_RADIANS = Math.PI / 1800
const CAMERA_ANGLE_GUIDE_ROUTE_SIMPLIFICATION_PIXELS = 0.75
const CAMERA_ANGLE_GUIDE_LOOP_CLOSURE_DISTANCE_METERS = 100
const CAMERA_ANGLE_GUIDE_ANGLE_ARC_BASE_RATIO = 0.4
const CAMERA_ANGLE_GUIDE_ANGLE_ARC_SEGMENTS = 16
const CAMERA_ANGLE_GUIDE_ANGLE_ARC_EDGE_CLEARANCE_PIXELS = 6
const CAMERA_ANGLE_GUIDE_CROP_TIP_INSET_REM = 1
const CAMERA_ANGLE_GUIDE_SNAP_MARKER_RADIUS_PIXELS = 5
const CAMERA_ANGLE_GUIDE_ANGLE_LABEL_OFFSET_PIXELS = 12
const CAMERA_ANGLE_GUIDE_MIN_CAMERA_ALTITUDE_METERS = 10
const CAMERA_ANGLE_GUIDE_MAX_CAMERA_ALTITUDE_METERS = 100000
const CAMERA_ANGLE_GUIDE_ELEVATION_OFFSET_METERS = 5
const CAMERA_ANGLE_GUIDE_PICK_HEIGHT_TOLERANCE_METERS = 12
const CAMERA_ANGLE_GUIDE_DEPTH_CLEARANCE_METERS = 8
const CAMERA_ANGLE_GUIDE_PREPARATION_ORIENTATION_EPSILON_RADIANS = Math.PI / 1800
const CAMERA_ANGLE_GUIDE_PROJECTION_FRAME_EPSILON = 1e-12
const CAMERA_ANGLE_GUIDE_CONE_ALPHA = 0.32
const CAMERA_ANGLE_GUIDE_OVERLAY_CLASS = 'replay-camera-angle-guide-dom'
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const DEFAULT_CAMERA_ANGLE_GUIDE_COLOR = '#ff6a00'
const DEFAULT_CAMERA_ANGLE_GUIDE_HEADING_COLOR = '#facc15'
const CAMERA_ANGLE_GUIDE_LESS_LUMINOUS_FACTOR = 0.72
const cameraAngleGuideRecords = new WeakMap()
const journeyRouteCache = new WeakMap()
let cameraAngleGuideGradientCounter = 0
let cameraAngleGuideArrowCounter = 0
let cameraAngleGuideClipCounter = 0

/**
 * Build a key for the guide geometry that requires a new DOM overlay.
 *
 * @param {Object|null} guide - Resolved replay camera guide.
 * @returns {string} Stable geometry key.
 */
const guideGeometryKeyFrom = guide => `${[
    guide?.anchor?.longitude,
    guide?.anchor?.latitude,
    guide?.anchor?.height,
    guide?.directionPoint?.longitude,
    guide?.directionPoint?.latitude,
    guide?.directionPoint?.height,
    guide?.cameraGroundHeight,
    guide?.coneHeight,
    guide?.axisHeading,
    guide?.routeWindowMeters,
    guide?.routeMaxWindowMeters,
].map(value => Number.isFinite(Number(value)) ? Number(value).toFixed(12) : '').join('|')}|${guide?.routePositionKey ?? ''}|${guide?.looped === true}`
/**
 * Convert a coordinate-like value into a finite map position.
 *
 * @param {Array|Object|null} value - GeoJSON array or longitude/latitude object.
 * @returns {{longitude: number, latitude: number, height: number}|null} Map position.
 */
const mapPositionFrom = value => {
    const longitude = Array.isArray(value) ? Number(value[0]) : Number(value?.longitude)
    const latitude = Array.isArray(value) ? Number(value[1]) : Number(value?.latitude)
    const height = Array.isArray(value) ? Number(value[2] ?? 0) : Number(value?.height ?? value?.altitude ?? 0)
    if (![longitude, latitude, height].every(Number.isFinite)) {
        return null
    }

    return {longitude, latitude, height}
}

/**
 * Resolve the first line segment of a track.
 *
 * @param {Object|null} track - Track containing GeoJSON content.
 * @returns {Array<Array>} First coordinate segment.
 */
const firstTrackSegment = track => {
    const geometry = track?.content?.geometry
    if (geometry?.type === 'LineString' && Array.isArray(geometry.coordinates)) {
        return geometry.coordinates
    }
    if (geometry?.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
        return geometry.coordinates.find(Array.isArray) ?? []
    }
    return []
}

/**
 * Resolve the geographic distance between two trace positions in metres.
 *
 * @param {Object} start - Start map position.
 * @param {Object} end - End map position.
 * @returns {number} Approximate surface distance in metres.
 */
const mapDistanceBetween = (start, end) => {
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
 * Interpolate the trace position at a requested distance from its start.
 *
 * @param {Array<Object>} points - Valid trace points in order.
 * @param {number} distanceMeters - Distance from the first point.
 * @returns {Object} Position at the requested distance, or the last point.
 */
const departurePointFrom = (points, distanceMeters = CAMERA_ANGLE_GUIDE_DEPARTURE_DISTANCE_METERS) => {
    let travelled = 0
    for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1]
        const current = points[index]
        const segmentDistance = mapDistanceBetween(previous, current)
        if (segmentDistance <= 0) {
            continue
        }
        if (travelled + segmentDistance >= distanceMeters) {
            const ratio = Math.max(0, Math.min(1, (distanceMeters - travelled) / segmentDistance))
            return {
                height:    previous.height + ((current.height - previous.height) * ratio),
                latitude:  previous.latitude + ((current.latitude - previous.latitude) * ratio),
                longitude: previous.longitude + ((current.longitude - previous.longitude) * ratio),
            }
        }
        travelled += segmentDistance
    }
    return points[points.length - 1]
}

/**
 * Measure the total ground distance represented by an ordered route.
 *
 * @param {Array<Object>} points - Route coordinates in trace order.
 * @returns {number} Route length in metres.
 */
const routeLengthMetersFrom = points => points.slice(1).reduce(
    (distance, point, index) => distance + mapDistanceBetween(points[index], point),
    0,
)

/** Hash every ordered route coordinate so guide replacement detects interior edits. */
const routePositionKeyFrom = sourceSections => {
    let hash = 2166136261
    sourceSections.forEach(section => section.forEach(point => {
        hash = Math.imul(hash ^ Math.round(point.longitude * 1e7), 16777619)
        hash = Math.imul(hash ^ Math.round(point.latitude * 1e7), 16777619)
        hash = Math.imul(hash ^ Math.round(point.height * 100), 16777619)
    }))
    return `${sourceSections.length}:${hash >>> 0}`
}

/**
 * Sample a route window at evenly spaced distances from its departure.
 *
 * @param {Array<Object>} points - Full route coordinates in trace order.
 * @param {number} windowMeters - Requested ground distance from the start.
 * @returns {Array<Object>} Sampled route window, capped to the guide point budget.
 */
const routeWindowPointsFrom = (points, windowMeters) => {
    if (points.length < 2) {
        return points
    }

    const routeLength = routeLengthMetersFrom(points)
    const visibleDistance = Math.min(Math.max(0, windowMeters), routeLength)
    if (visibleDistance <= 0) {
        return [points[0]]
    }

    const pointCount = Math.min(
        CAMERA_ANGLE_GUIDE_MAX_ROUTE_POINTS,
        Math.max(2, Math.ceil(visibleDistance / (CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS / (CAMERA_ANGLE_GUIDE_MAX_ROUTE_POINTS - 1))) + 1),
    )
    return Array.from({length: pointCount}, (_, index) => departurePointFrom(
        points,
        visibleDistance * index / (pointCount - 1),
    ))
}

/** Sample ordered route sections up to a shared distance without joining gaps. */
const routeWindowSectionsFrom = (sourceSections, windowMeters) => {
    let remainingDistance = Math.max(0, windowMeters)
    const visibleSections = []
    for (const sourcePoints of sourceSections) {
        if (sourcePoints.length < 2 || remainingDistance <= 0) {
            continue
        }
        const sectionLength = routeLengthMetersFrom(sourcePoints)
        const visibleDistance = Math.min(remainingDistance, sectionLength)
        const points = routeWindowPointsFrom(sourcePoints, visibleDistance)
        if (points.length > 1) {
            visibleSections.push(points)
        }
        remainingDistance -= visibleDistance
    }
    return visibleSections
}

/**
 * Interpolate a route point without taking the long way around the antimeridian.
 *
 * @param {Object} start - Segment start.
 * @param {Object} end - Segment end.
 * @param {number} ratio - Segment progress from zero to one.
 * @returns {Object} Interpolated geographic point.
 */
const interpolateRoutePointFrom = (start, end, ratio) => {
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
 * Sample a route section at map detail suitable for a world-space preparation trace.
 *
 * @param {Array<Object>} points - Ordered source positions for one route section.
 * @param {number} visibleDistance - Visible distance within the section.
 * @param {number} maxPointCount - Maximum positions to return for this section.
 * @returns {Array<Object>} Evenly spaced positions including the exact route endpoint.
 */
const preparationRouteSectionFrom = (points, visibleDistance, maxPointCount) => {
    if (points.length < 2 || visibleDistance <= 0) {
        return []
    }

    const cumulativeDistances = [0]
    for (let index = 1; index < points.length; index += 1) {
        cumulativeDistances.push(
            cumulativeDistances[index - 1] + mapDistanceBetween(points[index - 1], points[index]),
        )
    }
    const sectionLength = cumulativeDistances.at(-1)
    const sampledDistance = Math.min(visibleDistance, sectionLength)
    const pointCount = Math.min(
        maxPointCount,
        Math.max(2, Math.ceil(sampledDistance / CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_SAMPLE_METERS) + 1),
    )
    let segmentIndex = 1

    return Array.from({length: pointCount}, (_, index) => {
        const targetDistance = sampledDistance * index / (pointCount - 1)
        while (segmentIndex < cumulativeDistances.length - 1
            && cumulativeDistances[segmentIndex] < targetDistance) {
            segmentIndex += 1
        }

        const segmentStartDistance = cumulativeDistances[segmentIndex - 1]
        const segmentEndDistance = cumulativeDistances[segmentIndex]
        const segmentLength = segmentEndDistance - segmentStartDistance
        const ratio = segmentLength > 0
            ? Math.max(0, Math.min(1, (targetDistance - segmentStartDistance) / segmentLength))
            : 0
        return interpolateRoutePointFrom(points[segmentIndex - 1], points[segmentIndex], ratio)
    })
}

/**
 * Sample ordered route sections up to one distance while preserving gaps.
 *
 * @param {Array<Array<Object>>} sourceSections - Complete route sections in track order.
 * @param {number} windowMeters - Requested visible distance from the journey departure.
 * @returns {Array<Array<Object>>} Detailed route sections for the preparation renderer.
 */
const preparationRouteSectionsFrom = (sourceSections, windowMeters) => {
    let remainingDistance = Math.max(0, windowMeters)
    let remainingPointBudget = CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_MAX_POINTS
    const visibleSections = []
    for (const sourcePoints of sourceSections) {
        if (sourcePoints.length < 2 || remainingDistance <= 0 || remainingPointBudget < 2) {
            continue
        }

        const sectionLength = routeLengthMetersFrom(sourcePoints)
        const visibleDistance = Math.min(remainingDistance, sectionLength)
        const points = preparationRouteSectionFrom(sourcePoints, visibleDistance, remainingPointBudget)
        if (points.length > 1) {
            visibleSections.push(points)
            remainingPointBudget -= points.length
        }
        remainingDistance -= visibleDistance
    }
    return visibleSections
}

/**
 * Resolve the first valid coordinate and the point 300 metres into the trace.
 *
 * @param {Array<Array>} coordinates - Track coordinates.
 * @returns {{directionPoint: Object, points: Array<Object>, start: Object, next: Object}|null} Start and direction coordinates.
 */
const firstTrackDirection = coordinates => {
    const points = coordinates.map(mapPositionFrom).filter(Boolean)
    if (points.length < 2) {
        return null
    }
    return {
        directionPoint: departurePointFrom(points),
        next:          points[1],
        points,
        start:         points[0],
    }
}

/**
 * Resolve the first track from a journey map or iterable.
 *
 * @param {Object|null} journey - Journey containing tracks.
 * @returns {Object|null} First track.
 */
const firstTrackFrom = journey => Array.from(journey?.tracks?.values?.() ?? [])[0] ?? null

/**
 * Resolve coarse route sections immediately around the journey departure.
 *
 * @param {Object|null} journey - Journey containing tracks.
 * @returns {Array<Object>} Coarsely sampled departure and return sections.
 */
const journeyRouteSegmentsFrom = journey => {
    if (!journey || typeof journey !== 'object') {
        return {segments: [], sourceSections: []}
    }
    const tracks = Array.from(journey.tracks?.values?.() ?? [])
    const sourceSegments = tracks.flatMap((track, trackIndex) => {
        const geometry = track?.content?.geometry
        const coordinates = geometry?.type === 'LineString'
            ? [geometry.coordinates]
            : geometry?.type === 'MultiLineString' ? geometry.coordinates : []
        return coordinates.filter(Array.isArray).map((source, segmentIndex) => ({
            source,
            trackIndex,
            trackSlug: track?.slug ?? null,
            segmentIndex,
        }))
    })
    const cached = journeyRouteCache.get(journey)
    if (cached
        && cached.sources.length === sourceSegments.length
        && cached.sources.every((source, index) => source === sourceSegments[index].source
            && cached.trackSlugs[index] === sourceSegments[index].trackSlug
            && cached.trackIndices[index] === sourceSegments[index].trackIndex
            && cached.segmentIndices[index] === sourceSegments[index].segmentIndex)) {
        return cached
    }

    const firstSource = sourceSegments.find(segment => segment.source.length > 0)
    const lastSource = [...sourceSegments].reverse().find(segment => segment.source.length > 0)
    const selectedSegments = firstSource && lastSource && firstSource.source.length > 1
        ? [firstSource, lastSource]
        : firstSource ? [firstSource] : []
    const segments = selectedSegments.map((segment, index) => {
        const fromEnd = selectedSegments.length > 1 && index === selectedSegments.length - 1
        const ordered = fromEnd ? [...segment.source].reverse() : segment.source
        const validPoints = ordered.map(mapPositionFrom).filter(Boolean)
        const points = routeWindowPointsFrom(validPoints, CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS)
        return {
            activityPoint: departurePointFrom(validPoints, CAMERA_ANGLE_GUIDE_ACTIVITY_DISTANCE_METERS),
            points,
            sourcePoints: validPoints,
            segmentIndex: segment.segmentIndex,
            trackIndex: segment.trackIndex,
            trackSlug: segment.trackSlug,
        }
    }).filter(segment => segment.points.length > 0)
    const sourceSections = sourceSegments
        .map(segment => segment.source.map(mapPositionFrom).filter(Boolean))
        .filter(points => points.length > 1)
    const routeData = {
        sources: sourceSegments.map(segment => segment.source),
        trackSlugs: sourceSegments.map(segment => segment.trackSlug),
        trackIndices: sourceSegments.map(segment => segment.trackIndex),
        segmentIndices: sourceSegments.map(segment => segment.segmentIndex),
        segments,
        sourceSections,
    }
    journeyRouteCache.set(journey, routeData)
    return routeData
}

/**
 * Check whether the journey's hidden end stop closes back near its departure.
 * The stop POI's `tooClose` flag is authoritative; raw endpoints cover journeys
 * whose POI flags have not been loaded yet.
 *
 * @param {Object} journey - Journey containing track boundary POI references.
 * @param {Map|Object} pois - Main POI store or compatible lookup.
 * @param {Array<Object>} routeSegments - Coarsely sampled route segments.
 * @returns {boolean} Whether the route closes near its departure point.
 */
const journeyIsLooped = (journey, pois, routeSegments) => {
    const tracks = Array.from(journey?.tracks?.values?.() ?? [])
    const lastStopReference = tracks.at(-1)?.flags?.stop
    const stopPoi = lastStopReference && typeof lastStopReference === 'object'
        ? lastStopReference
        : pois?.get?.(lastStopReference) ?? pois?.[lastStopReference]
    if (stopPoi && typeof stopPoi.tooClose === 'boolean') {
        return stopPoi.tooClose
    }
    const first = routeSegments[0]?.points[0]
    const last = routeSegments.at(-1)?.points.at(-1)
    return Boolean(first && last && mapDistanceBetween(first, last) < CAMERA_ANGLE_GUIDE_LOOP_CLOSURE_DISTANCE_METERS)
}

/**
 * Calculate a clockwise bearing from north between two map positions.
 *
 * @param {Object} start - Start map position.
 * @param {Object} end - End map position.
 * @returns {number} Bearing in radians.
 */
const bearingBetween = (start, end) => {
    const startLongitude = start.longitude * Math.PI / 180
    const endLongitude = end.longitude * Math.PI / 180
    const startLatitude = start.latitude * Math.PI / 180
    const endLatitude = end.latitude * Math.PI / 180
    const deltaLongitude = endLongitude - startLongitude
    const x = Math.sin(deltaLongitude) * Math.cos(endLatitude)
    const y = Math.cos(startLatitude) * Math.sin(endLatitude)
        - Math.sin(startLatitude) * Math.cos(endLatitude) * Math.cos(deltaLongitude)
    return Math.atan2(x, y)
}

/**
 * Resolve the route bearing at a requested distance from its departure.
 *
 * @param {Array<Object>} points - Ordered route points.
 * @param {number} distanceMeters - Distance from the start in metres.
 * @returns {number|null} Bearing in radians, or null when the route has no segment.
 */
const routeBearingAtDistanceFrom = (points, distanceMeters) => {
    let travelled = 0
    for (let index = 1; index < points.length; index += 1) {
        const segmentDistance = mapDistanceBetween(points[index - 1], points[index])
        if (travelled + segmentDistance >= distanceMeters) {
            return bearingBetween(points[index - 1], points[index])
        }
        travelled += segmentDistance
    }

    return points.length > 1 ? bearingBetween(points.at(-2), points.at(-1)) : null
}

/**
 * Resolve a vertical icon plane bearing toward the angle camera marker.
 *
 * @param {Cartesian3} worldPosition - Icon centre in world coordinates.
 * @param {Cartesian3|null} targetPosition - Angle camera marker in world coordinates.
 * @param {number} fallbackBearing - Horizontal bearing used without target position data.
 * @returns {number} Horizontal bearing for the vertical plane's width axis.
 */
const verticalIconBearingFrom = (worldPosition, targetPosition, fallbackBearing) => {
    const iconPosition = Cartographic.fromCartesian(worldPosition)
    const targetCartographic = isFiniteCartesianPosition(targetPosition)
        ? Cartographic.fromCartesian(targetPosition)
        : null
    if (!iconPosition || !targetCartographic) {
        return fallbackBearing
    }

    const towardAngleCamera = bearingBetween(
        {
            latitude: iconPosition.latitude * 180 / Math.PI,
            longitude: iconPosition.longitude * 180 / Math.PI,
        },
        {
            latitude: targetCartographic.latitude * 180 / Math.PI,
            longitude: targetCartographic.longitude * 180 / Math.PI,
        },
    )
    return towardAngleCamera - (Math.PI / 2)
}

/**
/**
 * Resolve the route section following the journey departure.
 *
 * @param {Array<Object>} segments - Coarsely sampled route segments.
 * @returns {Object} Route stroke following the departure point.
 */
const routePartsFrom = ({segments, sourceSections}, preparation) => {
    const firstSegment = segments[0]?.points ?? []
    const sourcePoints = segments[0]?.sourcePoints ?? firstSegment
    const fullRouteLengthMeters = sourceSections.reduce(
        (total, section) => total + routeLengthMetersFrom(section),
        0,
    )
    const routeMaxWindowMeters = fullRouteLengthMeters
    const routePreparationWindowMeters = fullRouteLengthMeters * CAMERA_ANGLE_GUIDE_ROUTE_INITIAL_FRACTION
    const routeWindowMeters = preparation
        ? routePreparationWindowMeters
        : Math.min(CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS, routeMaxWindowMeters)
    const routeWindow = routeWindowSectionsFrom(sourceSections, routeWindowMeters)
    const first = sourceSections[0]?.[0] ?? sourcePoints[0] ?? firstSegment[0] ?? null
    return {
        after: routeWindow,
        activityPoint: segments[0]?.activityPoint ?? (firstSegment.length > 1
            ? departurePointFrom(firstSegment, CAMERA_ANGLE_GUIDE_ACTIVITY_DISTANCE_METERS)
            : first),
        positionKey: routePositionKeyFrom(sourceSections),
        sourcePoints,
        sourceSections,
        start: first,
        preparationWindowMeters: routePreparationWindowMeters,
        windowMeters: routeWindowMeters,
        maxWindowMeters: routeMaxWindowMeters,
    }
}

/**
 * Resolve a live direction from the source points surrounding the replay
 * sample. When no live sample is available, the departure bearing is resolved
 * over the first 300 metres of the trace.
 *
 * @param {Object} sample - Current replay sample.
 * @returns {{anchor: Object, axisHeading: number, cameraGroundHeight: number, directionPoint: Object}|null} Live guide direction.
 */
const directionFromReplaySample = sample => {
    const anchor = mapPositionFrom(sample)
    if (!anchor) {
        return null
    }

    const startPoint = mapPositionFrom(sample.source?.startPoint)
    const endPoint = mapPositionFrom(sample.source?.endPoint)
    const hasForwardPoint = endPoint && mapDistanceBetween(anchor, endPoint) > 1
    const hasPreviousPoint = startPoint && mapDistanceBetween(startPoint, anchor) > 1
    const axisHeading = hasForwardPoint
        ? bearingBetween(anchor, endPoint)
        : hasPreviousPoint ? bearingBetween(startPoint, anchor) : null
    if (!Number.isFinite(axisHeading)) {
        return null
    }

    const angularDistance = CAMERA_ANGLE_GUIDE_DEPARTURE_DISTANCE_METERS / EARTH_RADIUS_METERS
    const startLatitude = anchor.latitude * Math.PI / 180
    const startLongitude = anchor.longitude * Math.PI / 180
    const destinationLatitude = Math.asin(
        (Math.sin(startLatitude) * Math.cos(angularDistance))
        + (Math.cos(startLatitude) * Math.sin(angularDistance) * Math.cos(axisHeading)),
    )
    const destinationLongitude = startLongitude + Math.atan2(
        Math.sin(axisHeading) * Math.sin(angularDistance) * Math.cos(startLatitude),
        Math.cos(angularDistance) - (Math.sin(startLatitude) * Math.sin(destinationLatitude)),
    )
    const cameraGroundHeight = hasForwardPoint ? endPoint.height : anchor.height

    return {
        anchor,
        axisHeading,
        cameraGroundHeight,
        directionPoint: {
            height:    anchor.height,
            latitude:  destinationLatitude * 180 / Math.PI,
            longitude: destinationLongitude * 180 / Math.PI,
        },
    }
}

const departureTangentHeadingFrom = points => points.length > 1
    ? bearingBetween(points[0], points[1])
    : null

/**
 * Resolve live map guide geometry from the replay sample, or the departure
 * geometry while Replay is being prepared.
 *
 * @param {Object} options - Guide options.
 * @param {Object|null} options.journey - Journey containing the route.
 * @param {Object} options.camera - Replay camera settings.
 * @param {Map|Object} [options.pois] - POI lookup for hidden loop-end stops.
 * @param {Object|null} [options.sample=null] - Current replay sample.
 * @param {boolean} [options.preparation=false] - Whether to use the preparation route window.
 * @returns {Object|null} Renderer-independent guide geometry.
 */
export const resolveJourneyReplayCameraAngleGuide = ({journey, camera, pois, sample = null, preparation = false} = {}) => {
    if (!journey) {
        return null
    }
    const cameraSettings = normalizeJourneyReplayCamera(camera ?? {})

    const direction = directionFromReplaySample(sample)
        ?? firstTrackDirection(firstTrackSegment(firstTrackFrom(journey)))
    if (!direction) {
        return null
    }

    const anchor = direction.anchor ?? direction.start
    const routeData = journeyRouteSegmentsFrom(journey)
    const looped = journeyIsLooped(journey, pois, routeData.segments)
    const routeParts = routePartsFrom(routeData, preparation)
    const departureRoute = routeParts.after[0] ?? direction.points
    const axisHeading = direction.axisHeading ?? departureTangentHeadingFrom(departureRoute)
    const angleDegrees = Math.max(REPLAY_CAMERA_ANGLE_MIN, Math.min(REPLAY_CAMERA_ANGLE_MAX, cameraSettings.cameraAngle))
    const angleRadians = angleDegrees * Math.PI / 180
    const cameraPositionHeading = axisHeading + angleRadians
    const cameraHeading = cameraPositionHeading + Math.PI

    return {
        anchor,
        angleDegrees,
        axisHeading,
        cameraGroundHeight: direction.cameraGroundHeight ?? direction.next.height,
        cameraAltitude: cameraSettings.altitude,
        cameraHeading,
        coneHeading: cameraPositionHeading,
        coneHeight: Math.max(anchor.height, direction.cameraGroundHeight ?? direction.next.height) + CAMERA_ANGLE_GUIDE_ELEVATION_OFFSET_METERS,
        directionPoint: direction.directionPoint,
        looped,
        offsetRadians: angleRadians,
        baseHeading: axisHeading,
        activityIcon: journey.activitySettings?.icon ?? 'person-hiking',
        activityPoint: routeParts.activityPoint,
        routeAfter: routeParts.after,
        routePositionKey: routeParts.positionKey,
        routeSourcePoints: routeParts.sourcePoints,
        routeSourceSections: routeParts.sourceSections,
        routeWindowMeters: routeParts.windowMeters,
        routeMaxWindowMeters: routeParts.maxWindowMeters,
        routePreparationWindowMeters: routeParts.preparationWindowMeters,
        routeStart: routeParts.start,
    }
}

/**
 * Build a local ENU position from a bearing and forward/lateral offsets.
 *
 * @param {Matrix4} transform - ENU transform at the guide anchor.
 * @param {number} heading - Bearing in radians.
 * @param {number} forward - Forward distance in metres.
 * @param {number} lateral - Lateral distance in metres.
 * @returns {Cartesian3} World position.
 */
const positionAtHeadingOffset = (transform, heading, forward, lateral = 0) => Matrix4.multiplyByPoint(
    transform,
    new Cartesian3(
        (Math.sin(heading) * forward) + (Math.cos(heading) * lateral),
        (Math.cos(heading) * forward) - (Math.sin(heading) * lateral),
        0,
    ),
    new Cartesian3(),
)

/**
 * Build a local ENU position from a bearing and forward distance.
 *
 * @param {Matrix4} transform - ENU transform at the guide anchor.
 * @param {number} heading - Bearing in radians.
 * @param {number} distance - Distance in metres.
 * @returns {Cartesian3} World position.
 */
const positionAtHeading = (transform, heading, distance) => positionAtHeadingOffset(transform, heading, distance)

/**
 * Measure the world metres represented by one CSS pixel at a map position.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Cartesian3} position - World position used for the scale measurement.
 * @returns {number|null} World metres per CSS pixel, or null when unavailable.
 */
const metersPerCssPixelFrom = (viewer, position) => {
    const scene = viewer?.scene
    const camera = viewer?.camera ?? scene?.camera
    const canvas = scene?.canvas ?? viewer?.canvas
    const bufferWidth = Number(scene?.drawingBufferWidth ?? canvas?.width)
    const bufferHeight = Number(scene?.drawingBufferHeight ?? canvas?.height)
    const cssWidth = Number(canvas?.clientWidth) || Number(canvas?.getBoundingClientRect?.().width)
    const cssHeight = Number(canvas?.clientHeight) || Number(canvas?.getBoundingClientRect?.().height)
    if (!position || !camera?.getPixelSize || !Number.isFinite(bufferWidth) || !Number.isFinite(bufferHeight)
        || !Number.isFinite(cssWidth) || !Number.isFinite(cssHeight)
        || bufferWidth <= 0 || bufferHeight <= 0 || cssWidth <= 0 || cssHeight <= 0) {
        return null
    }

    try {
        // Cesium accounts for devicePixelRatio and resolutionScale through
        // scene.pixelRatio, so this result is already expressed in CSS pixels.
        const metersPerCssPixel = camera.getPixelSize(new BoundingSphere(position, 1), bufferWidth, bufferHeight)
        return Number.isFinite(metersPerCssPixel) && metersPerCssPixel > 0 ? metersPerCssPixel : null
    }
    catch {
        return null
    }
}

/**
 * Resolve the world-space cone length allowed by the current map viewport.
 *
 * The initial length is capped to twenty percent of the smallest viewport
 * dimension. Once reduced by a closer zoom, the length is not increased by a
 * later zoom out, which prevents the guide from growing unexpectedly.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Cartesian3} anchor - Cone anchor in world coordinates.
 * @param {number} currentLength - Current guide length in metres.
 * @returns {number} Cone length in metres.
 */
const coneLengthFrom = (viewer, anchor, currentLength = CAMERA_ANGLE_GUIDE_CAMERA_LENGTH_METERS) => {
    const safeCurrentLength = Number.isFinite(currentLength) && currentLength > 0
        ? currentLength
        : CAMERA_ANGLE_GUIDE_CAMERA_LENGTH_METERS
    const metersPerCssPixel = metersPerCssPixelFrom(viewer, anchor)
    const canvas = viewer?.scene?.canvas ?? viewer?.canvas
    const cssWidth = Number(canvas?.clientWidth) || Number(canvas?.getBoundingClientRect?.().width)
    const cssHeight = Number(canvas?.clientHeight) || Number(canvas?.getBoundingClientRect?.().height)
    if (!Number.isFinite(metersPerCssPixel) || !Number.isFinite(cssWidth) || !Number.isFinite(cssHeight)
        || cssWidth <= 0 || cssHeight <= 0) {
        return safeCurrentLength
    }

    const viewportLimit = metersPerCssPixel * Math.min(cssWidth, cssHeight) * CAMERA_ANGLE_GUIDE_MAX_SCREEN_RATIO
    return Math.max(1, Math.min(safeCurrentLength, viewportLimit))
}

/**
 * Read the rendered terrain height at a geographic position.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} point - Geographic point with longitude and latitude.
 * @returns {number|null} Terrain height in metres, or null when unavailable.
 */
const terrainHeightAtFrom = (viewer, point) => {
    try {
        const height = viewer?.scene?.globe?.getHeight?.(
            Cartographic.fromDegrees(point.longitude, point.latitude),
        ) ?? null
        return Number.isFinite(height) ? height : null
    }
    catch {
        return null
    }
}

/**
 * Resolve the world-space anchors and transforms used to draw a guide.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} guide - Renderer-independent guide geometry.
 * @param {number} currentConeLength - Current viewport-capped cone length.
 * @returns {Object} World-space overlay geometry.
 */
const worldGeometryFrom = (viewer, guide, currentConeLength = null) => {
    const anchorTerrainHeight = terrainHeightAtFrom(viewer, guide.anchor)
    const anchor = Cartesian3.fromDegrees(
        guide.anchor.longitude,
        guide.anchor.latitude,
        Number.isFinite(anchorTerrainHeight) ? anchorTerrainHeight : 0,
    )
    const visibilityAnchor = Cartesian3.fromDegrees(
        guide.anchor.longitude,
        guide.anchor.latitude,
        Number.isFinite(anchorTerrainHeight) ? anchorTerrainHeight : 0,
    )
    const transform = Transforms.eastNorthUpToFixedFrame(anchor)
    const directionPosition = guide.directionPoint
        ? Cartesian3.fromDegrees(
            guide.directionPoint.longitude,
            guide.directionPoint.latitude,
            Number.isFinite(anchorTerrainHeight) ? anchorTerrainHeight : 0,
        )
        : positionAtHeading(
            transform,
            guide.axisHeading,
            CAMERA_ANGLE_GUIDE_DEPARTURE_DISTANCE_METERS,
        )
    return {
        anchor,
        coneLength: coneLengthFrom(viewer, anchor, currentConeLength ?? CAMERA_ANGLE_GUIDE_CAMERA_LENGTH_METERS),
        directionPosition,
        transform,
        visibilityAnchor,
    }
}

/**
 * Resolve a small world-space gap corresponding to the icon separation.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Cartesian3} anchor - Reference position in world coordinates.
 * @returns {number} Gap in metres.
 */
const iconGapFrom = (viewer, anchor, pixelGap = CAMERA_ANGLE_GUIDE_ICON_GAP_PIXELS) => {
    const metersPerCssPixel = metersPerCssPixelFrom(viewer, anchor)
    return Number.isFinite(metersPerCssPixel) && metersPerCssPixel > 0
        ? metersPerCssPixel * pixelGap
        : 20
}

/**
 * Keep the guide origin on the same terrain surface used to project the route.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @returns {void} No return value.
 */
const syncGuideAnchorToTerrain = (viewer, record) => {
    const terrainHeight = terrainHeightAtFrom(viewer, record.guide.anchor)
    const anchorHeight = Number.isFinite(terrainHeight) ? terrainHeight : 0
    const currentCartographic = Cartographic.fromCartesian(record.anchor)
    if (currentCartographic && Math.abs(currentCartographic.height - anchorHeight) < 0.01) {
        return
    }

    const anchor = Cartesian3.fromDegrees(
        record.guide.anchor.longitude,
        record.guide.anchor.latitude,
        anchorHeight,
    )
    record.anchor = anchor
    record.visibilityAnchor = anchor
    record.transform = Transforms.eastNorthUpToFixedFrame(anchor)
    if (record.screenLocked) {
        record.preparationIconGap = iconGapFrom(viewer, anchor)
    }
}

/**
 * Resolve the cone vertices from the fixed anchor and tangent orientation.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Cartesian3} anchor - Cone anchor in world coordinates.
 * @param {Matrix4} transform - ENU transform at the elevated cone anchor.
 * @param {Object} guide - Resolved guide geometry.
 * @param {number} coneHeading - Current cone heading in radians.
 * @param {number|null} coneLength - Optional viewport-capped cone length.
 * @param {number|null} fixedIconGap - Optional world-space icon gap for a fixed preparation guide.
 * @returns {{cameraEnd: Cartesian3, videoIconPosition: Cartesian3, inner: Array<Cartesian3>, innerBaseCenter: Cartesian3, outer: Array<Cartesian3>, outerBaseCenter: Cartesian3}} Cone vertices.
 */
const coneGeometryFrom = (viewer, anchor, transform, guide, coneHeading = guide.coneHeading, coneLength = null, fixedIconGap = null) => {
    const length = Number.isFinite(coneLength) && coneLength > 0
        ? coneLength
        : coneLengthFrom(viewer, anchor)
    const iconGap = Number.isFinite(fixedIconGap) && fixedIconGap >= 0
        ? fixedIconGap
        : iconGapFrom(viewer, anchor)
    const baseHalfWidth = Math.min(CAMERA_ANGLE_GUIDE_CONE_BASE_HALF_WIDTH_METERS, length * 0.32)
    const innerBaseHalfWidth = baseHalfWidth * CAMERA_ANGLE_GUIDE_INNER_HEIGHT_RATIO
    const outerBaseLeft = positionAtHeadingOffset(transform, coneHeading, 0, -baseHalfWidth)
    const outerBaseRight = positionAtHeadingOffset(transform, coneHeading, 0, baseHalfWidth)
    const outerTip = positionAtHeading(transform, coneHeading, length)
    const videoIconPosition = positionAtHeading(transform, coneHeading, length + iconGap)
    const innerBaseOffset = length * (1 - CAMERA_ANGLE_GUIDE_INNER_HEIGHT_RATIO)
    const innerBaseLeft = positionAtHeadingOffset(transform, coneHeading, innerBaseOffset, -innerBaseHalfWidth)
    const innerBaseRight = positionAtHeadingOffset(transform, coneHeading, innerBaseOffset, innerBaseHalfWidth)
    const innerBaseCenter = positionAtHeading(transform, coneHeading, innerBaseOffset)
    return {
        cameraEnd:             outerTip,
        videoIconPosition,
        inner:                 [innerBaseLeft, innerBaseRight, outerTip],
        innerBaseCenter,
        outer:                 [outerBaseLeft, outerBaseRight, outerTip],
        outerBaseCenter:       anchor,
    }
}

/**
 * Resolve a guide color safely.
 *
 * @param {string} value - CSS color.
 * @param {string} fallback - Fallback CSS color.
 * @returns {Color} Cesium color.
 */
const guideColorFrom = (value, fallback = DEFAULT_CAMERA_ANGLE_GUIDE_COLOR) => {
    try {
        return Color.fromCssColorString(value ?? fallback) ?? Color.fromCssColorString(fallback)
    }
    catch {
        return Color.fromCssColorString(fallback)
    }
}

/**
 * Resolve a CSS custom property from the active document theme.
 *
 * @param {string} propertyName - CSS custom property name.
 * @param {string} fallback - Fallback CSS color.
 * @returns {string} Resolved CSS color.
 */
const cssThemeColorFrom = (propertyName, fallback) => {
    if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
        return fallback
    }
    const value = getComputedStyle(document.documentElement).getPropertyValue(propertyName).trim()
    const variableMatch = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)
    if (variableMatch && variableMatch[1] !== propertyName) {
        return cssThemeColorFrom(variableMatch[1], fallback)
    }
    return value || fallback
}

/**
 * Reduce the luminosity of a Cesium color while keeping it opaque.
 *
 * @param {Color} color - Source color.
 * @returns {Color} Less luminous opaque color.
 */
const lessLuminousColorFrom = (color, factor = CAMERA_ANGLE_GUIDE_LESS_LUMINOUS_FACTOR) => new Color(
    color.red * factor,
    color.green * factor,
    color.blue * factor,
    1,
)

/**
 * Build a self-contained SVG data URL for a map billboard icon.
 *
 * @param {Object} definition - FontAwesome icon definition.
 * @param {Color} foreground - Icon foreground color.
 * @returns {string} SVG data URL.
 */
const iconDataUriFrom = (definition, foreground) => {
    const [iconWidth, iconHeight, , , pathData] = definition.icon
    const size = CAMERA_ANGLE_GUIDE_ICON_SIZE
    const iconSize = size * 0.48
    const scale = Math.min(iconSize / iconWidth, iconSize / iconHeight)
    const x = (size - iconWidth * scale) / 2
    const y = (size - iconHeight * scale) / 2
    const paths = (Array.isArray(pathData) ? pathData : [pathData])
        .filter(Boolean)
        .map(path => `<path d="${path}" fill="${foreground.toCssColorString()}"/>`)
        .join('')
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" data-icon="${definition.iconName}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
            <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="#ffffff" stroke="${foreground.toCssColorString()}" stroke-width="2"/>
            <g transform="translate(${x} ${y}) scale(${scale})">${paths}</g>
        </svg>
    `.trim()

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * Create an SVG element for the DOM guide.
 *
 * @param {string} name - SVG element name.
 * @param {Object} attributes - SVG attributes.
 * @returns {SVGElement} Created SVG element.
 */
const createSvgElement = (name, attributes = {}) => {
    const element = document.createElementNS(SVG_NAMESPACE, name)
    Object.entries(attributes).forEach(([attribute, value]) => element.setAttribute(attribute, String(value)))
    return element
}

/**
 * Convert a Cesium color into an opaque CSS RGB value.
 *
 * @param {Color} color - Cesium color.
 * @returns {string} CSS RGB value.
 */
const cssColorFrom = color => color.toCssColorString()

/**
 * Project a world position into both Cesium canvas and DOM overlay coordinates.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM overlay.
 * @param {Cartesian3} position - World position.
 * @returns {{canvas: {x: number, y: number}, dom: {x: number, y: number}}|null} Projected coordinates.
 */
const guideProjectionFrom = (viewer, overlay, position, projectionFrame = null) => {
    const scene = viewer?.scene
    const canvas = scene?.canvas
    let projected = null
    if (projectionFrame?.viewProjectionMatrix && canvas) {
        const clip = Matrix4.multiplyByVector(
            projectionFrame.viewProjectionMatrix,
            new Cartesian4(position.x, position.y, position.z, 1),
            new Cartesian4(),
        )
        if (Number.isFinite(clip.w) && clip.w > 0) {
            const canvasWidth = Number(canvas.clientWidth) || Number(canvas.width) || 1
            const canvasHeight = Number(canvas.clientHeight) || Number(canvas.height) || 1
            projected = {
                x: ((clip.x / clip.w) + 1) * canvasWidth / 2,
                y: (1 - (clip.y / clip.w)) * canvasHeight / 2,
            }
        }
    }
    else {
        projected = scene?.cartesianToCanvasCoordinates?.(position, new Cartesian2())
    }
    if (!projected || !canvas || !overlay) {
        return null
    }

    const canvasRect = canvas.getBoundingClientRect?.() ?? {left: 0, top: 0}
    const overlayRect = overlay.getBoundingClientRect?.() ?? {left: 0, top: 0}
    const canvasWidth = Number(canvas.clientWidth) || Number(canvasRect.width) || 1
    const canvasHeight = Number(canvas.clientHeight) || Number(canvasRect.height) || 1
    const canvasScaleX = Number(canvasRect.width) > 0 ? canvasRect.width / canvasWidth : 1
    const canvasScaleY = Number(canvasRect.height) > 0 ? canvasRect.height / canvasHeight : 1
    return {
        canvas: {
            x: projected.x,
            y: projected.y,
        },
        dom: {
            x: (projected.x * canvasScaleX) + canvasRect.left - overlayRect.left,
            y: (projected.y * canvasScaleY) + canvasRect.top - overlayRect.top,
        },
    }
}

/**
 * Project a world position into the DOM overlay's local coordinates.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM overlay.
 * @param {Cartesian3} position - World position.
 * @returns {{x: number, y: number}|null} Overlay coordinates.
 */
const projectGuidePosition = (viewer, overlay, position, projectionFrame = null) => guideProjectionFrom(
    viewer,
    overlay,
    position,
    projectionFrame,
)?.dom ?? null

/** Resolve the live crop even before React supplies it or after a DOM replacement. */
const mountedCropElementFrom = (viewer, cropElement) => cropElement?.isConnected
    ? cropElement
    : viewer?.container?.ownerDocument?.getElementById(VIDEO_CROP_ZONE) ?? null

/**
 * Resolve the visible crop bounds in the guide overlay's local coordinates.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM guide overlay.
 * @param {HTMLElement|null} cropElement - Video crop-zone element.
 * @returns {{left: number, right: number, top: number, bottom: number}|null} Crop bounds, or null when unavailable.
 */
const cropBoundsFrom = (viewer, overlay, cropElement) => {
    const mountedCrop = mountedCropElementFrom(viewer, cropElement)
    if (!mountedCrop || typeof mountedCrop.getBoundingClientRect !== 'function') {
        return null
    }
    const cropRect = mountedCrop.getBoundingClientRect()
    const overlayRect = overlay.getBoundingClientRect?.() ?? {}
    const containerRect = viewer?.container?.getBoundingClientRect?.() ?? {}
    const referenceRect = Number(overlayRect.width) > 0 && Number(overlayRect.height) > 0
        ? overlayRect
        : containerRect
    const referenceWidth = Number(referenceRect.width)
    const referenceHeight = Number(referenceRect.height)
    if (![cropRect.left, cropRect.top, cropRect.width, cropRect.height, referenceRect.left, referenceRect.top,
        referenceWidth, referenceHeight].every(Number.isFinite) || referenceWidth <= 0 || referenceHeight <= 0
        || cropRect.width <= 0 || cropRect.height <= 0) {
        return null
    }

    const left = Math.max(0, cropRect.left - referenceRect.left)
    const right = Math.min(referenceWidth, cropRect.right - referenceRect.left)
    const top = Math.max(0, cropRect.top - referenceRect.top)
    const bottom = Math.min(referenceHeight, cropRect.bottom - referenceRect.top)
    return right > left && bottom > top ? {left, right, top, bottom} : null
}

/**
 * Resolve the one-rem crop margin in CSS pixels.
 *
 * @returns {number} Crop margin in CSS pixels.
 */
const cropTipMarginPixelsFrom = () => {
    const rootFontSize = Number.parseFloat(globalThis.getComputedStyle?.(globalThis.document?.documentElement)?.fontSize)
    const remPixels = Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16
    return CAMERA_ANGLE_GUIDE_CROP_TIP_INSET_REM * remPixels
}

/**
 * Resolve the crop bounds reserved for the camera icon, including its half-size.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM guide overlay.
 * @param {Object} record - Mounted guide record.
 * @returns {{left: number, right: number, top: number, bottom: number}|null} Inset bounds.
 */
const cameraIconCropBoundsFrom = (viewer, overlay, record) => {
    const cropBounds = cropBoundsFrom(viewer, overlay, record.cropElement)
    if (!cropBounds) {
        return null
    }

    const inset = Math.min(
        cropTipMarginPixelsFrom() + (CAMERA_ANGLE_GUIDE_ICON_SIZE / Math.SQRT2),
        (cropBounds.right - cropBounds.left) / 2,
        (cropBounds.bottom - cropBounds.top) / 2,
    )

    return {
        left: cropBounds.left + inset,
        right: cropBounds.right - inset,
        top: cropBounds.top + inset,
        bottom: cropBounds.bottom - inset,
    }
}

/**
 * Capture the Cesium projection used to stabilize the preparation guide.
 *
 * @param {Object} viewer - Cesium viewer.
 * @returns {{viewProjectionMatrix: Matrix4}|null} Captured projection frame.
 */
const cameraProjectionFrameFrom = viewer => {
    const camera = viewer?.camera ?? viewer?.scene?.camera
    const viewMatrix = camera?.viewMatrix
    const projectionMatrix = camera?.frustum?.projectionMatrix
    if (!viewMatrix || !projectionMatrix) {
        return null
    }

    return {
        viewProjectionMatrix: Matrix4.multiply(projectionMatrix, viewMatrix, new Matrix4()),
    }
}

/**
 * Detect any visible change in Cesium's view or projection matrix.
 *
 * @param {{viewProjectionMatrix: Matrix4}|null} currentFrame - Latest camera projection.
 * @param {{viewProjectionMatrix: Matrix4}|null} previousFrame - Last rendered camera projection.
 * @returns {boolean} Whether the projection changed beyond floating-point noise.
 */
const cameraProjectionFrameChanged = (currentFrame, previousFrame) => {
    const currentMatrix = currentFrame?.viewProjectionMatrix
    const previousMatrix = previousFrame?.viewProjectionMatrix
    if (!currentMatrix || !previousMatrix) {
        return currentMatrix !== previousMatrix
    }

    for (let index = 0; index < 16; index += 1) {
        if (Math.abs(currentMatrix[index] - previousMatrix[index]) > CAMERA_ANGLE_GUIDE_PROJECTION_FRAME_EPSILON) {
            return true
        }
    }
    return false
}

/**
 * Read the active Cesium camera orientation when available.
 *
 * @param {Object} viewer - Cesium viewer.
 * @returns {{heading: number, pitch: number, roll: number}|null} Camera orientation in radians.
 */
const cameraOrientationFrom = viewer => {
    const camera = viewer?.camera ?? viewer?.scene?.camera
    const orientation = {
        heading: Number(camera?.heading),
        pitch: Number(camera?.pitch),
        roll: Number(camera?.roll),
    }
    return Object.values(orientation).every(Number.isFinite) ? orientation : null
}

/**
 * Recenter projected base endpoints on their projected Cesium base center.
 *
 * Perspective projection can move the midpoint of two projected endpoints
 * away from the projection of their 3D midpoint. The guide must remain
 * centered on the actual elevated Cesium position, so the correction is made
 * in CSS pixels only after all world positions have been projected.
 *
 * @param {{x: number, y: number}} baseLeft - Projected left endpoint.
 * @param {{x: number, y: number}} baseRight - Projected right endpoint.
 * @param {{x: number, y: number}|null} baseCenter - Projected 3D base center.
 * @returns {Array<{x: number, y: number}>} Recentered endpoints.
 */
const recenterProjectedBase = (baseLeft, baseRight, baseCenter) => {
    if (!baseCenter) {
        return [baseLeft, baseRight]
    }

    const midpoint = {
        x: (baseLeft.x + baseRight.x) / 2,
        y: (baseLeft.y + baseRight.y) / 2,
    }
    const offset = {
        x: baseCenter.x - midpoint.x,
        y: baseCenter.y - midpoint.y,
    }
    return [
        {x: baseLeft.x + offset.x, y: baseLeft.y + offset.y},
        {x: baseRight.x + offset.x, y: baseRight.y + offset.y},
    ]
}

/**
 * Widen a projected cone base around its fixed center.
 *
 * @param {Array<{x: number, y: number}>} endpoints - Base endpoints.
 * @param {{x: number, y: number}|null} center - Projected base center.
 * @param {number} scale - Width multiplier.
 * @returns {Array<{x: number, y: number}>} Widened endpoints.
 */
const widenProjectedBase = (endpoints, center, scale) => {
    if (!center || !Number.isFinite(scale) || scale <= 1) {
        return endpoints
    }
    return endpoints.map(point => ({
        x: center.x + ((point.x - center.x) * scale),
        y: center.y + ((point.y - center.y) * scale),
    }))
}

/**
 * Return the shortest signed angle from one DOM direction to another.
 *
 * @param {number} from - Current DOM angle in radians.
 * @param {number} to - Desired DOM angle in radians.
 * @returns {number} Signed angle delta in radians.
 */
const domAngleDeltaFrom = (from, to) => {
    const fullTurn = Math.PI * 2
    return ((to - from + Math.PI) % fullTurn + fullTurn) % fullTurn - Math.PI
}

/**
 * Calculate a direction angle in the DOM coordinate system.
 *
 * @param {{x: number, y: number}} origin - Projected origin in CSS pixels.
 * @param {{x: number, y: number}} direction - Projected direction point in CSS pixels.
 * @returns {number|null} DOM angle in radians, or null for a zero vector.
 */
const domAngleFrom = (origin, direction) => {
    const deltaX = direction.x - origin.x
    const deltaY = direction.y - origin.y
    if (Math.hypot(deltaX, deltaY) <= 0) {
        return null
    }
    return Math.atan2(deltaY, deltaX)
}

/**
 * Resolve angle arc positions in the map's local tangent plane.
 *
 * @param {Matrix4} transform - ENU frame at the replay position.
 * @param {number} baselineHeading - Tangent-relative camera baseline.
 * @param {number} cameraHeading - Configured camera direction.
 * @param {number} radius - Arc radius in map metres.
 * @returns {{positions: Array<Cartesian3>}} World-space arc.
 */
const firstBezierPointAtRadiusFrom = (points, center, radius) => {
    if (points.length < 2) {
        return null
    }

    const first = points[0]
    const control = points[1]
    const end = points.length > 2
        ? {x: (points[1].x + points[2].x) / 2, y: (points[1].y + points[2].y) / 2}
        : points[1]
    const pointAt = ratio => points.length > 2
        ? {
            x: ((1 - ratio) ** 2 * first.x) + (2 * (1 - ratio) * ratio * control.x) + (ratio ** 2 * end.x),
            y: ((1 - ratio) ** 2 * first.y) + (2 * (1 - ratio) * ratio * control.y) + (ratio ** 2 * end.y),
        }
        : {
            x: first.x + ((end.x - first.x) * ratio),
            y: first.y + ((end.y - first.y) * ratio),
        }
    let previous = pointAt(0)
    let previousDistance = Math.hypot(previous.x - center.x, previous.y - center.y)
    let closest = previous
    let closestDifference = Math.abs(previousDistance - radius)
    for (let index = 1; index <= 100; index += 1) {
        const current = pointAt(index / 100)
        const currentDistance = Math.hypot(current.x - center.x, current.y - center.y)
        const difference = Math.abs(currentDistance - radius)
        if (difference < closestDifference) {
            closest = current
            closestDifference = difference
        }
        if (currentDistance >= radius && previousDistance <= radius && currentDistance > previousDistance) {
            const ratio = (radius - previousDistance) / (currentDistance - previousDistance)
            return {
                x: previous.x + ((current.x - previous.x) * ratio),
                y: previous.y + ((current.y - previous.y) * ratio),
            }
        }
        previous = current
        previousDistance = currentDistance
    }
    return closest
}

/**
 * Draw a smooth angle arc from the camera axis to the projected simulation point.
 *
 * @param {{x: number, y: number}} center - Projected simulation departure.
 * @param {{x: number, y: number}} simulationPoint - Point on the projected Bézier.
 * @param {{x: number, y: number}} cameraPoint - Projected camera direction.
 * @returns {Array<{x: number, y: number}>|null} Smooth arc points ending on the simulation trace.
 */
const angleArcPointsFrom = (center, simulationPoint, cameraPoint) => {
    const simulationHeading = domAngleFrom(center, simulationPoint)
    const cameraHeading = domAngleFrom(center, cameraPoint)
    if (simulationHeading === null || cameraHeading === null) {
        return null
    }

    const delta = domAngleDeltaFrom(cameraHeading, simulationHeading)
    const simulationRadius = Math.hypot(
        simulationPoint.x - center.x,
        simulationPoint.y - center.y,
    )
    if (!Number.isFinite(simulationRadius) || simulationRadius <= 0) {
        return null
    }
    const points = Array.from({length: CAMERA_ANGLE_GUIDE_ANGLE_ARC_SEGMENTS + 1}, (_, index) => {
        const heading = cameraHeading + (delta * index / CAMERA_ANGLE_GUIDE_ANGLE_ARC_SEGMENTS)
        return {
            x: center.x + (Math.cos(heading) * simulationRadius),
            y: center.y + (Math.sin(heading) * simulationRadius),
        }
    })
    points[points.length - 1] = simulationPoint
    return points
}

/**
 * Build a clip path inset from the cone sides and open beyond its base.
 *
 * @param {Array<{x: number, y: number}>} vertices - Projected cone vertices.
 * @param {number} inset - Required distance from the cone edges in CSS pixels.
 * @param {number} width - Overlay width in CSS pixels.
 * @param {number} height - Overlay height in CSS pixels.
 * @returns {string} Side-inset SVG clip path that does not constrain the base.
 */
const sideInsetClipPathFrom = (vertices, inset, width, height) => {
    const [first, second, third] = vertices
    const orientation = (
        ((second.x - first.x) * (third.y - first.y))
        - ((second.y - first.y) * (third.x - first.x))
    )
    const inwardSign = orientation >= 0 ? 1 : -1
    const offsetSide = (start, end) => {
        const deltaX = end.x - start.x
        const deltaY = end.y - start.y
        const length = Math.hypot(deltaX, deltaY)
        if (length <= 0) {
            return null
        }
        const offset = {
            x: (-deltaY * inwardSign * inset) / length,
            y: (deltaX * inwardSign * inset) / length,
        }
        return {
            start: {x: start.x + offset.x, y: start.y + offset.y},
            end: {x: end.x + offset.x, y: end.y + offset.y},
            direction: {x: deltaX / length, y: deltaY / length},
        }
    }
    const leftSide = offsetSide(first, second)
    const rightSide = offsetSide(second, third)
    if (!leftSide || !rightSide) {
        return ''
    }
    const denominator = (leftSide.direction.x * rightSide.direction.y)
        - (leftSide.direction.y * rightSide.direction.x)
    if (Math.abs(denominator) < 1e-8) {
        return ''
    }
    const offsetDeltaX = rightSide.start.x - leftSide.start.x
    const offsetDeltaY = rightSide.start.y - leftSide.start.y
    const intersectionRatio = (
        (offsetDeltaX * rightSide.direction.y) - (offsetDeltaY * rightSide.direction.x)
    ) / denominator
    const insetTip = {
        x: leftSide.start.x + (leftSide.direction.x * intersectionRatio),
        y: leftSide.start.y + (leftSide.direction.y * intersectionRatio),
    }
    const extension = Math.max(Math.hypot(width, height) * 2, 1000)
    const farRight = {
        x: rightSide.end.x + (rightSide.direction.x * extension),
        y: rightSide.end.y + (rightSide.direction.y * extension),
    }
    const farLeft = {
        x: leftSide.start.x - (leftSide.direction.x * extension),
        y: leftSide.start.y - (leftSide.direction.y * extension),
    }
    const clipVertices = [leftSide.start, insetTip, rightSide.end, farRight, farLeft]
    return `M ${clipVertices.map(point => `${point.x} ${point.y}`).join(' L ')} Z`
}

/**
 * Place the angle label between the arc and cone tip along the camera axis.
 *
 * @param {{x: number, y: number}} center - Projected simulation departure.
 * @param {{x: number, y: number}} cameraPoint - Projected camera direction.
 * @param {number} arcRadius - Projected arc radius in CSS pixels.
 * @returns {{x: number, y: number}|null} Label position between the arc and cone tip.
 */
const angleArcLabelFrom = (center, cameraPoint, arcRadius) => {
    const cameraHeading = domAngleFrom(center, cameraPoint)
    if (cameraHeading === null || arcRadius <= 0) {
        return null
    }
    const cameraRadius = Math.hypot(cameraPoint.x - center.x, cameraPoint.y - center.y)
    const availableGap = cameraRadius - arcRadius
    if (availableGap <= 0) {
        return null
    }
    const labelOffset = Math.min(CAMERA_ANGLE_GUIDE_ANGLE_LABEL_OFFSET_PIXELS, availableGap / 2)
    const labelRadius = arcRadius + labelOffset
    return {
        x: center.x + (Math.cos(cameraHeading) * labelRadius),
        y: center.y + (Math.sin(cameraHeading) * labelRadius),
    }
}

/**
 * Round route corners with short SVG quadratic curves.
 *
 * @param {Array<{x: number, y: number}>} points - Projected map-plane points.
 * @returns {string} SVG path data.
 */
const svgBezierPathFrom = points => {
    if (points.length < 2) {
        return ''
    }

    const [first] = points
    const commands = [`M ${first.x} ${first.y}`]
    for (let index = 1; index < points.length - 1; index += 1) {
        const point = points[index]
        const next = points[index + 1]
        const midpoint = {
            x: (point.x + next.x) / 2,
            y: (point.y + next.y) / 2,
        }
        commands.push(`Q ${point.x} ${point.y} ${midpoint.x} ${midpoint.y}`)
    }
    const last = points.at(-1)
    commands.push(`L ${last.x} ${last.y}`)
    return commands.join(' ')
}

/**
 * Sample the same quadratic route used by the SVG path renderer.
 *
 * @param {Array<{x: number, y: number}>} points - Projected route waypoints.
 * @returns {Array<{x: number, y: number}>} Points along the rendered curve.
 */
const svgBezierSamplesFrom = points => {
    if (points.length < 2) {
        return points
    }
    const subdivisions = 8
    const samples = [points[0]]
    let start = points[0]
    for (let index = 1; index < points.length - 1; index += 1) {
        const control = points[index]
        const next = points[index + 1]
        const end = {x: (control.x + next.x) / 2, y: (control.y + next.y) / 2}
        for (let step = 1; step <= subdivisions; step += 1) {
            const ratio = step / subdivisions
            const inverse = 1 - ratio
            samples.push({
                x: (inverse ** 2 * start.x) + (2 * inverse * ratio * control.x) + (ratio ** 2 * end.x),
                y: (inverse ** 2 * start.y) + (2 * inverse * ratio * control.y) + (ratio ** 2 * end.y),
            })
        }
        start = end
    }
    const last = points.at(-1)
    for (let step = 1; step <= subdivisions; step += 1) {
        const ratio = step / subdivisions
        samples.push({
            x: start.x + ((last.x - start.x) * ratio),
            y: start.y + ((last.y - start.y) * ratio),
        })
    }
    return samples
}

/**
 * Resolve the active route endpoints before projection onto terrain.
 *
 * @param {Object} record - Mounted guide record.
 * @param {number} [windowMeters] - Route length currently shown.
 * @returns {Array<Object>} Departure and visible route-end coordinates.
 */
const routeBoundaryPositionsFrom = (record, windowMeters = record.routeWindowMeters) => {
    const sourceSections = record.guide.routeSourceSections ?? [record.guide.routeSourcePoints ?? []]
    const routeSections = routeWindowSectionsFrom(sourceSections, windowMeters)
    const first = routeSections[0]?.[0]
    const last = routeSections.at(-1)?.at(-1)
    return first && last ? [first, last] : []
}

/**
 * Find the closest point on a sampled route to a projected trace position.
 *
 * @param {Array<{x: number, y: number}>} points - Sampled SVG curve.
 * @param {{x: number, y: number}|null} target - Projected 200 metre trace point.
 * @returns {{x: number, y: number}|null} Closest point on the rendered curve.
 */
const closestRoutePointFrom = (points, target) => {
    if (!target || points.length === 0) {
        return null
    }
    let closest = null
    let closestDistance = Infinity
    for (let index = 1; index < points.length; index += 1) {
        const start = points[index - 1]
        const end = points[index]
        const deltaX = end.x - start.x
        const deltaY = end.y - start.y
        const lengthSquared = (deltaX ** 2) + (deltaY ** 2)
        const ratio = lengthSquared > 0
            ? Math.max(0, Math.min(1, (((target.x - start.x) * deltaX) + ((target.y - start.y) * deltaY)) / lengthSquared))
            : 0
        const point = {x: start.x + (ratio * deltaX), y: start.y + (ratio * deltaY)}
        const distance = Math.hypot(target.x - point.x, target.y - point.y)
        if (distance < closestDistance) {
            closest = point
            closestDistance = distance
        }
    }
    return closest
}

/**
 * Resolve the nearest along-route ratio for a projected pointer position.
 *
 * @param {Array<{x: number, y: number}>} points - Samples from the maximum route window.
 * @param {{x: number, y: number}} target - Pointer position in overlay coordinates.
 * @returns {number} Nearest route progress from zero to one.
 */
const routeProgressFrom = (points, target) => {
    if (points.length < 2) {
        return 0
    }

    let totalLength = 0
    const segmentLengths = points.slice(1).map((point, index) => {
        const length = Math.hypot(point.x - points[index].x, point.y - points[index].y)
        totalLength += length
        return length
    })
    if (totalLength <= 0) {
        return 0
    }

    let travelled = 0
    let closestDistance = Infinity
    let closestProgress = 0
    points.slice(1).forEach((end, index) => {
        const start = points[index]
        const deltaX = end.x - start.x
        const deltaY = end.y - start.y
        const segmentLength = segmentLengths[index]
        const ratio = segmentLength > 0
            ? Math.max(0, Math.min(1, (((target.x - start.x) * deltaX) + ((target.y - start.y) * deltaY)) / (segmentLength ** 2)))
            : 0
        const distance = Math.hypot(target.x - (start.x + (ratio * deltaX)), target.y - (start.y + (ratio * deltaY)))
        if (distance < closestDistance) {
            closestDistance = distance
            closestProgress = (travelled + (segmentLength * ratio)) / totalLength
        }
        travelled += segmentLength
    })
    return closestProgress
}

/**
 * Convert projected points to a straight SVG path.
 *
 * @param {Array<{x: number, y: number}>} points - Projected map-plane points.
 * @returns {string} SVG path data.
 */
const svgPolylinePathFrom = points => points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')

/**
 * Convert projected route sections to one SVG path with separate subpaths.
 *
 * @param {Array<Array<{x: number, y: number}>>} sections - Projected route lines.
 * @returns {string} SVG path data.
 */
const svgRoutePathFrom = sections => sections
    .filter(section => section.length > 1)
    .map(section => svgBezierPathFrom(section))
    .join(' ')

/**
 * Draw projected route sections as a crisp SVG polyline without smoothing corners.
 *
 * @param {Array<Array<{x: number, y: number}>>} sections - Projected route lines.
 * @returns {string} SVG path data with separate route subpaths.
 */
const svgRoutePolylinePathFrom = sections => sections
    .filter(section => section.length > 1)
    .map(section => svgPolylinePathFrom(section))
    .join(' ')

/**
 * Remove projected route vertices that cannot change the path by a visible pixel.
 *
 * @param {Array<{x: number, y: number}>} points - Projected screen-space route section.
 * @returns {Array<{x: number, y: number}>} Simplified SVG vertices.
 */
const simplifyProjectedRouteSectionFrom = points => {
    if (points.length <= 2) {
        return points
    }

    const simplified = [points[0]]
    let previousPoint = points[0]
    for (let index = 1; index < points.length - 1; index += 1) {
        const point = points[index]
        if (Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y)
            >= CAMERA_ANGLE_GUIDE_ROUTE_SIMPLIFICATION_PIXELS) {
            simplified.push(point)
            previousPoint = point
        }
    }
    const finalPoint = points.at(-1)
    if (simplified.at(-1) !== finalPoint) {
        simplified.push(finalPoint)
    }
    return simplified
}

/**
 * Project geographic route points into independent SVG polylines.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - Guide overlay.
 * @param {Array<Array<Object>>} sections - Geographic route sections.
 * @param {{viewProjectionMatrix: Matrix4}|null} projectionFrame - Optional fixed projection frame.
 * @returns {Array<Array<{x: number, y: number}>>} Projected visible route sections.
 */
const projectedRouteSectionsFrom = (
    viewer,
    overlay,
    sections,
    projectionFrame = null,
) => {
    const projectedSections = []
    sections.forEach(section => {
        let visiblePoints = []
        section.forEach(point => {
            const worldPosition = terrainClampedPositionFrom(viewer, point)
            const projectedPoint = projectGuidePosition(viewer, overlay, worldPosition, projectionFrame)
            if (projectedPoint) {
                visiblePoints.push(projectedPoint)
            }
            else if (visiblePoints.length > 1) {
                projectedSections.push(visiblePoints)
                visiblePoints = []
            }
            else {
                visiblePoints = []
            }
        })
        if (visiblePoints.length > 1) {
            projectedSections.push(visiblePoints)
        }
    })
    return projectedSections
}

/**
 * Project cached Cesium positions into independent SVG route sections.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - Guide overlay.
 * @param {Array<Array<Cartesian3>>} sections - Elevated route sections in world coordinates.
 * @param {{viewProjectionMatrix: Matrix4}|null} projectionFrame - Optional fixed projection frame.
 * @param {boolean} checkDepth - Whether route points should be tested against rendered depth.
 * @param {Map<string, Object>|null} depthVisibilityCache - Reusable results for stable camera samples.
 * @returns {Array<Array<{x: number, y: number}>>} Projected visible route sections.
 */
const projectedCartesianRouteSectionsFrom = (
    viewer,
    overlay,
    sections,
    projectionFrame = null,
    checkDepth = false,
    depthVisibilityCache = null,
) => {
    const projectedWorldSections = sections.map(section => section.map(worldPosition => {
        const projection = guideProjectionFrom(viewer, overlay, worldPosition, projectionFrame)
        return {
            inViewport: Boolean(projection && isGuideProjectionInViewport(viewer, projection)),
            point: projection?.dom ?? null,
            projection,
            worldPosition,
        }
    }))
    const projectedRouteLength = projectedWorldSections.reduce((routeLength, section) => routeLength + section
        .slice(1)
        .reduce((sectionLength, entry, index) => {
            const previousEntry = section[index]
            return sectionLength + (entry.inViewport && previousEntry.inViewport
                ? Math.hypot(entry.point.x - previousEntry.point.x, entry.point.y - previousEntry.point.y)
                : 0)
        }, 0), 0)
    const depthTestSpacing = Math.max(
        CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_TEST_SPACING_PIXELS,
        projectedRouteLength / CAMERA_ANGLE_GUIDE_ROUTE_MAX_DEPTH_TESTS,
    )
    const camera = viewer?.camera ?? viewer?.scene?.camera
    const cameraPosition = camera?.positionWC ?? camera?.position
    const cameraOrientation = checkDepth ? cameraOrientationFrom(viewer) : null
    const projectedSections = []
    projectedWorldSections.forEach((section, sectionIndex) => {
        let visiblePoints = []
        let distanceSinceDepthTest = depthTestSpacing
        let depthVisible = true
        let previousPoint = null
        let previousPointInViewport = false
        section.forEach(({inViewport, point, projection, worldPosition}, index) => {
            if (previousPoint && point && inViewport && previousPointInViewport) {
                distanceSinceDepthTest += Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y)
            }
            if (checkDepth && inViewport && (index === 0
                || !previousPointInViewport
                || index === section.length - 1
                || distanceSinceDepthTest >= depthTestSpacing)) {
                const cacheKey = `${sectionIndex}:${index}`
                const cached = depthVisibilityCache?.get(cacheKey)
                if (canReuseGuideDepthVisibility(cached, projection, cameraPosition, cameraOrientation)) {
                    depthVisible = !cached.occluded
                }
                else {
                    const occluded = isGuideWorldPositionOccluded(viewer, worldPosition, projection, true)
                    depthVisible = !occluded
                    if (depthVisibilityCache instanceof Map && isFiniteCartesianPosition(cameraPosition)
                        && cameraOrientation) {
                        depthVisibilityCache.set(cacheKey, {
                            cameraOrientation: {...cameraOrientation},
                            cameraPosition: Cartesian3.clone(cameraPosition, new Cartesian3()),
                            canvasPosition: {x: projection.canvas.x, y: projection.canvas.y},
                            occluded,
                        })
                    }
                }
                distanceSinceDepthTest = 0
            }
            if (!inViewport) {
                depthVisible = true
                distanceSinceDepthTest = depthTestSpacing
                depthVisibilityCache?.delete(`${sectionIndex}:${index}`)
            }

            if (point && (!checkDepth || depthVisible)) {
                visiblePoints.push(point)
            }
            else {
                if (visiblePoints.length > 1) {
                    projectedSections.push(visiblePoints)
                }
                visiblePoints = []
                if (!point) {
                    depthVisible = true
                }
            }
            previousPoint = point
            previousPointInViewport = inViewport
        })
        if (visiblePoints.length > 1) {
            projectedSections.push(visiblePoints)
        }
    })
    return projectedSections.map(simplifyProjectedRouteSectionFrom)
}

/**
 * Project the current route and its activity marker into one camera frame.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {{viewProjectionMatrix: Matrix4}|null} projectionFrame - Camera projection to use.
 * @param {number} [requestedWindowMeters] - Route length to project.
 * @param {boolean} [checkDepth] - Whether to hide positions behind rendered relief.
 * @returns {{sections: Array<Array<{x: number, y: number}>>, activityPosition: {x: number, y: number}|null}} Projected route state.
 */
const routeProjectionStateFrom = (
    viewer,
    record,
    projectionFrame,
    requestedWindowMeters = record.routeWindowMeters,
    checkDepth = false,
) => {
    const {overlay} = record
    const sourceSections = record.guide.routeSourceSections ?? [record.guide.routeSourcePoints ?? []]
    const routeSections = !record.screenLocked && sourceSections.some(section => section.length > 1)
        ? routeWindowSectionsFrom(sourceSections, requestedWindowMeters)
        : record.screenLocked ? [] : record.guide.routeAfter ?? []
    const sections = record.screenLocked
        ? projectedCartesianRouteSectionsFrom(
            viewer,
            overlay,
            record.preparationTraceWorldSections ?? [],
            projectionFrame,
            checkDepth,
            record.preparationTraceDepthVisibility,
        )
        : projectedRouteSectionsFrom(viewer, overlay, routeSections, projectionFrame)
    const activityPoint = record.guide.activityPoint
    const activityProjection = activityPoint
        ? projectGuidePosition(
            viewer,
            overlay,
            terrainClampedPositionFrom(viewer, activityPoint),
            projectionFrame,
        )
        : null

    return {
        activityPosition: closestRoutePointFrom(
            svgBezierSamplesFrom(sections[0] ?? []),
            activityProjection,
        ),
        sections,
    }
}

/**
 * Clamp a Replay trace point to rendered terrain, then its recorded elevation, then the ellipsoid.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} point - Geographic Replay trace point.
 * @returns {Cartesian3} World position on rendered terrain or the best available elevation.
 */
const terrainClampedPositionFrom = (viewer, point) => {
    const terrainHeight = terrainHeightAtFrom(viewer, point)
    const recordedHeight = Number(point?.height ?? point?.altitude ?? 0)
    return Cartesian3.fromDegrees(
        point.longitude,
        point.latitude,
        Number.isFinite(terrainHeight)
            ? terrainHeight
            : Number.isFinite(recordedHeight) ? recordedHeight : 0,
    )
}

/**
 * Place a preparation route point above rendered terrain.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} point - Geographic Replay trace point.
 * @returns {Cartesian3} World position 1.5 metres above the resolved ground height.
 */
const preparationRouteWorldPositionFrom = (viewer, point) => {
    const terrainHeight = terrainHeightAtFrom(viewer, point)
    const recordedHeight = Number(point?.height ?? point?.altitude ?? 0)
    const groundHeight = Number.isFinite(terrainHeight)
        ? terrainHeight
        : Number.isFinite(recordedHeight) ? recordedHeight : 0
    return Cartesian3.fromDegrees(
        point.longitude,
        point.latitude,
        groundHeight + CAMERA_ANGLE_GUIDE_PREPARATION_ROUTE_HEIGHT_METERS,
    )
}

/**
 * Keep text aligned with the projected trace while preventing upside-down text.
 *
 * @param {number|null} angle - Projected trace direction in radians.
 * @returns {number} Readable SVG text rotation in degrees.
 */
const readableMapTextRotationFrom = angle => {
    if (!Number.isFinite(angle)) {
        return 0
    }
    const halfTurn = Math.PI
    const normalized = ((angle + (Math.PI / 2)) % halfTurn + halfTurn) % halfTurn - (Math.PI / 2)
    return normalized * 180 / Math.PI
}

/**
 * Format the supplementary angle to 180 degrees for the guide label.
 *
 * @param {number} angleDegrees - Display angle in degrees.
 * @returns {string} Formatted angle label.
 */
const angleLabelFrom = angleDegrees => {
    const value = Number(angleDegrees)
    if (!Number.isFinite(value)) {
        return ''
    }
    const normalizedValue = Math.round(value) === 0 ? 0 : value
    const supplementaryValue = normalizedValue === 0
        ? 180
        : Math.sign(normalizedValue) * (180 - Math.abs(normalizedValue))
    const roundedValue = Math.round(supplementaryValue)
    return `${roundedValue > 0 && normalizedValue !== 0 ? '+' : ''}${roundedValue}°`
}

/**
 * Clear cached world positions for the preparation route.
 *
 * @param {Object} record - Mounted guide record.
 * @returns {void}
 */
const clearPreparationTraceWorldSections = record => {
    record.preparationTraceWorldSections = []
    record.preparationTraceGeometryKey = null
    record.preparationTraceDepthVisibility?.clear?.()
}

/**
 * Cache elevated route positions for direct projection into the SVG overlay.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @returns {void}
 */
const updatePreparationTraceWorldSections = (viewer, record) => {
    if (!record.screenLocked || !record.preparationTraceVisible) {
        clearPreparationTraceWorldSections(record)
        return
    }

    const geometryKey = [
        record.guide.routePositionKey ?? '',
        record.routeWindowMeters.toFixed(2),
        record.preparationTerrainRevision ?? 0,
    ].join('|')

    if (record.preparationTraceGeometryKey === geometryKey) {
        return
    }

    record.preparationTraceDepthVisibility = new Map()
    const sourceSections = record.guide.routeSourceSections ?? [record.guide.routeSourcePoints ?? []]
    const routeSections = preparationRouteSectionsFrom(sourceSections, record.routeWindowMeters)
    record.preparationTraceWorldSections = routeSections
        .map(section => section.map(point => preparationRouteWorldPositionFrom(viewer, point)))
        .filter(section => section.length > 1)
    record.preparationTraceGeometryKey = geometryKey
}

/**
 * Build the SVG arc command joining two points with an optionally flattened base.
 *
 * @param {{x: number, y: number}} baseLeft - Left base point.
 * @param {{x: number, y: number}} baseRight - Right base point.
 * @param {{x: number, y: number}} tip - Shared cone tip.
 * @param {number} flattening - Vertical radius multiplier for the base arc.
 * @returns {string} SVG arc command.
 */
const svgBaseArcCommandFrom = (baseLeft, baseRight, tip, flattening = 1) => {
    const baseVector = {
        x: baseRight.x - baseLeft.x,
        y: baseRight.y - baseLeft.y,
    }
    const baseRadius = Math.max(0.5, Math.hypot(baseVector.x, baseVector.y) / 2)
    const arcRadius = Math.max(0.5, baseRadius * flattening)
    const baseMiddle = {
        x: (baseLeft.x + baseRight.x) / 2,
        y: (baseLeft.y + baseRight.y) / 2,
    }
    const tipVector = {
        x: tip.x - baseMiddle.x,
        y: tip.y - baseMiddle.y,
    }
    const cross = (baseVector.x * tipVector.y) - (baseVector.y * tipVector.x)
    const sweep = cross < 0 ? 1 : 0
    const rotation = Math.atan2(baseVector.y, baseVector.x) * 180 / Math.PI
    return `A ${baseRadius} ${arcRadius} ${rotation} 0 ${sweep} ${baseLeft.x} ${baseLeft.y}`
}

/**
 * Build a filled SVG cone path with a curved base.
 *
 * @param {{x: number, y: number}} baseLeft - Left base point.
 * @param {{x: number, y: number}} baseRight - Right base point.
 * @param {{x: number, y: number}} tip - Shared cone tip.
 * @param {number} flattening - Vertical radius multiplier for the base arc.
 * @param {Array<Object>|null} [projectedArc] - Two projected cubic segments for a planar base.
 * @returns {string} SVG path data.
 */
const svgConePathFrom = (baseLeft, baseRight, tip, flattening = 1, projectedArc = null) => {
    const arc = projectedArc
        ? `C ${projectedArc.slice(0, 3).map(point => `${point.x} ${point.y}`).join(' ')} C ${projectedArc.slice(3).map(point => `${point.x} ${point.y}`).join(' ')}`
        : svgBaseArcCommandFrom(baseLeft, baseRight, tip, flattening)
    return `M ${baseLeft.x} ${baseLeft.y} L ${tip.x} ${tip.y} L ${baseRight.x} ${baseRight.y} ${arc} Z`
}

/**
 * Resolve a gradient axis whose constant-opacity lines are parallel to the
 * rounded base. This keeps both cone sides at the same gradient position.
 *
 * @param {{x: number, y: number}} tip - Inner cone tip.
 * @param {{x: number, y: number}} baseLeft - Inner base left point.
 * @param {{x: number, y: number}} baseRight - Inner base right point.
 * @returns {{start: {x: number, y: number}, end: {x: number, y: number}}} Gradient axis.
 */
const svgGradientAxisFrom = (tip, baseLeft, baseRight) => {
    const baseVector = {
        x: baseRight.x - baseLeft.x,
        y: baseRight.y - baseLeft.y,
    }
    const baseLength = Math.hypot(baseVector.x, baseVector.y)
    if (baseLength <= 0) {
        return {end: tip, start: tip}
    }

    const baseMiddle = {
        x: (baseLeft.x + baseRight.x) / 2,
        y: (baseLeft.y + baseRight.y) / 2,
    }
    let normal = {
        x: -baseVector.y / baseLength,
        y: baseVector.x / baseLength,
    }
    let depth = ((baseMiddle.x - tip.x) * normal.x) + ((baseMiddle.y - tip.y) * normal.y)
    if (depth < 0) {
        normal = {x: -normal.x, y: -normal.y}
        depth = -depth
    }
    return {
        end: {
            x: tip.x + (normal.x * depth),
            y: tip.y + (normal.y * depth),
        },
        start: tip,
    }
}

/**
 * Create an SVG stroke path style.
 *
 * @param {Color} color - Stroke color.
 * @returns {Object} SVG attributes.
 */
const svgStrokeAttributesFrom = (color, width = 1) => ({
    'vector-effect':  'non-scaling-stroke',
    fill:             'none',
    stroke:           cssColorFrom(color),
    'stroke-linecap': 'butt',
    'stroke-width':   width,
})

/**
 * Position an HTML icon at projected map coordinates.
 *
 * @param {HTMLElement} icon - DOM icon element.
 * @param {{x: number, y: number}|null} point - Projected position.
 * @param {number|null} heading - Projected DOM heading in radians.
 * @returns {void}
 */
const positionGuideIcon = (icon, point, heading = null) => {
    if (!point) {
        icon.style.display = 'none'
        return
    }
    icon.style.display = icon.dataset.visibleDisplay ?? 'block'
    icon.style.left = `${point.x}px`
    icon.style.top = `${point.y}px`
    icon.style.transform = Number.isFinite(heading)
        ? `translate(-50%, -50%) rotate(${heading}rad)`
        : 'translate(-50%, -50%)'
}

/**
 * Resolve shared CSS-pixel axes on a map-tangent or vertical plane.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM overlay.
 * @param {Cartesian3} worldPosition - Icon centre in world coordinates.
 * @param {number} bearing - Local forward bearing in radians.
 * @param {{viewProjectionMatrix: Matrix4}|null} projectionFrame - Camera projection frame.
 * @param {Object} [options] - Local dimensions and optional upright orientation.
 * @returns {{a: number, b: number, c: number, d: number}|null} Projected plane axes.
 */
const guidePlaneAxesFrom = (
    viewer,
    overlay,
    worldPosition,
    bearing,
    projectionFrame,
    {iconWidth = CAMERA_ANGLE_GUIDE_ICON_SIZE, iconHeight = CAMERA_ANGLE_GUIDE_ICON_SIZE,
        vertical = false, verticalTargetPosition = null} = {},
) => {
    if (!worldPosition) return null
    const metersPerCssPixel = metersPerCssPixelFrom(viewer, worldPosition)
    if (!Number.isFinite(bearing) || !Number.isFinite(metersPerCssPixel) || metersPerCssPixel <= 0) {
        return null
    }

    const localFrame = Transforms.eastNorthUpToFixedFrame(worldPosition)
    const halfWidthMeters = metersPerCssPixel * iconWidth / 2
    const halfHeightMeters = metersPerCssPixel * iconHeight / 2
    const planeBearing = vertical
        ? verticalIconBearingFrom(worldPosition, verticalTargetPosition, bearing + (Math.PI / 2))
        : bearing
    /**
     * Project one local tangent-plane offset into overlay coordinates.
     *
     * @param {number} offsetHeading - Offset bearing in radians.
     * @param {number} distance - Offset distance in metres.
     * @returns {{x: number, y: number}|null} Projected offset position.
     */
    const projectOffset = (offsetHeading, distance) => projectGuidePosition(
        viewer,
        overlay,
        positionAtHeading(localFrame, offsetHeading, distance),
        projectionFrame,
    )
    const xPositive = projectOffset(planeBearing, halfWidthMeters)
    const xNegative = projectOffset(planeBearing + Math.PI, halfWidthMeters)
    const yPositive = vertical
        ? projectGuidePosition(
            viewer,
            overlay,
            Matrix4.multiplyByPoint(localFrame, new Cartesian3(0, 0, -halfHeightMeters), new Cartesian3()),
            projectionFrame,
        )
        : projectOffset(planeBearing + (Math.PI / 2), halfHeightMeters)
    const yNegative = vertical
        ? projectGuidePosition(
            viewer,
            overlay,
            Matrix4.multiplyByPoint(localFrame, new Cartesian3(0, 0, halfHeightMeters), new Cartesian3()),
            projectionFrame,
        )
        : projectOffset(planeBearing - (Math.PI / 2), halfHeightMeters)
    if (![xPositive, xNegative, yPositive, yNegative].every(Boolean)) {
        return null
    }

    const a = (xPositive.x - xNegative.x) / iconWidth
    const b = (xPositive.y - xNegative.y) / iconWidth
    const c = (yPositive.x - yNegative.x) / iconHeight
    const d = (yPositive.y - yNegative.y) / iconHeight
    if (![a, b, c, d].every(Number.isFinite)) {
        return null
    }
    return {a, b, c, d}
}

/** Position an icon using the same projected local plane as the preparation cone. */
const positionGuideIconInPlane = (
    viewer, overlay, icon, worldPosition, screenPosition, bearing, projectionFrame,
    fallbackHeading = null, vertical = false, verticalTargetPosition = null,
) => {
    if (!screenPosition || !worldPosition) {
        positionGuideIcon(icon, null)
        return
    }
    const axes = guidePlaneAxesFrom(viewer, overlay, worldPosition, bearing, projectionFrame, {
        iconWidth: Number.parseFloat(icon.style.width) || CAMERA_ANGLE_GUIDE_ICON_SIZE,
        iconHeight: Number.parseFloat(icon.style.height) || CAMERA_ANGLE_GUIDE_ICON_SIZE,
        vertical, verticalTargetPosition,
    })
    if (!axes) {
        positionGuideIcon(icon, screenPosition, fallbackHeading)
        return
    }
    const {a, b, c, d} = axes

    icon.style.display = icon.dataset.visibleDisplay ?? 'block'
    icon.style.left = `${screenPosition.x}px`
    icon.style.top = `${screenPosition.y}px`
    icon.style.transformOrigin = 'center center'
    const matrix = [a, b, c, d].map(value => Number(value.toFixed(6)))
    icon.style.transform = `translate(-50%, -50%) matrix(${matrix.join(', ')}, 0, 0)`
}

/**
 * Check whether a Cesium Cartesian contains finite coordinates.
 *
 * @param {Cartesian3|null} position - Cartesian position.
 * @returns {boolean} Whether the position is usable.
 */
const isFiniteCartesianPosition = position => Boolean(
    position
    && [position.x, position.y, position.z].every(Number.isFinite),
)

/**
 * Check whether a depth pick projects back to the pixel that was queried.
 *
 * @param {Object} scene - Cesium scene.
 * @param {Cartesian3} position - Picked world position.
 * @param {{x: number, y: number}} expectedCanvasPoint - Queried canvas point.
 * @returns {boolean} Whether the pick is spatially consistent.
 */
const isGuidePickProjectionConsistent = (scene, position, expectedCanvasPoint) => {
    if (typeof scene?.cartesianToCanvasCoordinates !== 'function') {
        return true
    }
    try {
        const projectedPick = scene.cartesianToCanvasCoordinates(position, new Cartesian2())
        return Boolean(
            projectedPick
            && Number.isFinite(projectedPick.x)
            && Number.isFinite(projectedPick.y)
            && Math.hypot(projectedPick.x - expectedCanvasPoint.x, projectedPick.y - expectedCanvasPoint.y) <= 4,
        )
    }
    catch {
        return false
    }
}

/**
 * Check whether a projected route boundary lies inside the Cesium viewport.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object|null} projection - Projected route boundary.
 * @returns {boolean} Whether the projected point is inside the canvas.
 */
const isGuideProjectionInViewport = (viewer, projection) => {
    const canvas = viewer?.scene?.canvas
    const width = Number(canvas?.clientWidth) || Number(canvas?.width)
    const height = Number(canvas?.clientHeight) || Number(canvas?.height)
    if (!projection || !Number.isFinite(width) || !Number.isFinite(height)) {
        return false
    }

    return projection.canvas.x >= 0
        && projection.canvas.x <= width
        && projection.canvas.y >= 0
        && projection.canvas.y <= height
}

/**
 * Check whether rendered depth places terrain in front of a projected position.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Cartesian3} position - Elevated route or guide position.
 * @param {{canvas: {x: number, y: number}}} projection - Projected canvas coordinates.
 * @param {boolean} checkDepth - Whether the current rendered depth may be used.
 * @returns {boolean} Whether rendered terrain occludes the position.
 */
const isGuideWorldPositionOccluded = (viewer, position, projection, checkDepth) => {
    if (!checkDepth || !projection) {
        return false
    }
    const scene = viewer?.scene
    const camera = viewer?.camera ?? scene?.camera
    const cameraPosition = camera?.positionWC ?? camera?.position
    if (!scene || !camera || !isFiniteCartesianPosition(cameraPosition)) {
        return false
    }

    const canvasPosition = new Cartesian2(projection.canvas.x, projection.canvas.y)
    let pickedPosition = null
    if (scene.pickPositionSupported === true && typeof scene.pickPosition === 'function') {
        try {
            pickedPosition = scene.pickPosition(canvasPosition)
        }
        catch {
            pickedPosition = null
        }
    }
    if (!isFiniteCartesianPosition(pickedPosition)) {
        const pickRay = camera.getPickRay?.(canvasPosition)
        pickedPosition = pickRay ? scene.globe?.pick?.(pickRay, scene) : null
    }
    if (!isFiniteCartesianPosition(pickedPosition)) {
        return false
    }
    if (!isGuidePickProjectionConsistent(scene, pickedPosition, projection.canvas)) {
        return false
    }

    try {
        const targetCartographic = Cartographic.fromCartesian(position)
        const pickedCartographic = Cartographic.fromCartesian(pickedPosition)
        if (targetCartographic && pickedCartographic
            && pickedCartographic.height <= targetCartographic.height + CAMERA_ANGLE_GUIDE_PICK_HEIGHT_TOLERANCE_METERS) {
            return false
        }
        const targetDistance = Cartesian3.distance(cameraPosition, position)
        const pickedDistance = Cartesian3.distance(cameraPosition, pickedPosition)
        return pickedDistance + CAMERA_ANGLE_GUIDE_DEPTH_CLEARANCE_METERS < targetDistance
    }
    catch {
        return false
    }
}

/**
 * Reuse a route depth result while its camera pose and screen position are effectively unchanged.
 *
 * @param {Object|null} cached - Previous depth result for the route sample.
 * @param {{canvas: {x: number, y: number}}} projection - Current projected point.
 * @param {Cartesian3|null} cameraPosition - Current world camera position.
 * @param {{heading: number, pitch: number, roll: number}|null} cameraOrientation - Current camera orientation.
 * @returns {boolean} Whether the previous depth result is still visually applicable.
 */
const canReuseGuideDepthVisibility = (cached, projection, cameraPosition, cameraOrientation) => {
    if (!cached || !isFiniteCartesianPosition(cameraPosition) || !cached.cameraPosition || !cached.canvasPosition
        || !cameraOrientation || !cached.cameraOrientation) {
        return false
    }
    if (Cartesian3.distance(cameraPosition, cached.cameraPosition)
        > CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_POSITION_EPSILON_METERS) {
        return false
    }
    const orientationChanged = Object.keys(cameraOrientation).some(axis => {
        const difference = cameraOrientation[axis] - cached.cameraOrientation[axis]
        const angularDelta = Math.atan2(Math.sin(difference), Math.cos(difference))
        return Math.abs(angularDelta) > CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_ORIENTATION_EPSILON_RADIANS
    })
    if (orientationChanged) {
        return false
    }

    return Math.hypot(
        projection.canvas.x - cached.canvasPosition.x,
        projection.canvas.y - cached.canvasPosition.y,
    ) <= CAMERA_ANGLE_GUIDE_ROUTE_DEPTH_CACHE_SCREEN_EPSILON_PIXELS
}

/**
 * Check whether a projected guide position is inside the viewport and visible.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {HTMLElement} overlay - DOM overlay.
 * @param {Cartesian3} position - Elevated guide position.
 * @param {boolean} checkDepth - Whether the current rendered depth may be used.
 * @param {{viewProjectionMatrix: Matrix4}|null} [projectionFrame] - Optional camera projection.
 * @returns {boolean} Whether the guide position can currently be seen.
 */
const isGuideWorldPositionVisible = (viewer, overlay, position, checkDepth, projectionFrame = null) => {
    const projection = guideProjectionFrom(viewer, overlay, position, projectionFrame)
    if (!projection) {
        return true
    }
    if (!isGuideProjectionInViewport(viewer, projection)) {
        return false
    }

    return !isGuideWorldPositionOccluded(viewer, position, projection, checkDepth)
}

/**
 * Update the DOM guide from the current Cesium camera projection.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {boolean} checkDepth - Whether the current rendered depth may be used.
 * @returns {'drawn'|'hidden'|'unprojected'} Guide update status.
 */
const updateGuideOverlay = (viewer, record, checkDepth = true) => {
    const {overlay, elements} = record
    syncGuideAnchorToTerrain(viewer, record)
    elements.angleLabel.textContent = angleLabelFrom(record.guide.angleDegrees)
    const cameraIconCropBounds = record.screenLocked
        ? cameraIconCropBoundsFrom(viewer, overlay, record)
        : null
    const overlayRect = overlay.getBoundingClientRect?.() ?? {}
    const width = Number(overlayRect.width) || overlay.clientWidth || viewer.scene.canvas?.clientWidth || 1
    const height = Number(overlayRect.height) || overlay.clientHeight || viewer.scene.canvas?.clientHeight || 1
    if (!checkDepth) {
        // A camera event is a geometry update, not a visibility decision.
        // Restore the overlay immediately so a previous occlusion result cannot
        // leave the guide hidden while Cesium is between projections.
        overlay.style.visibility = 'visible'
    }
    const routeProjectionFrame = record.screenLocked
        ? record.preparationRouteProjectionFrame ?? record.screenProjectionFrame
        : null
    const routeBoundaries = routeBoundaryPositionsFrom(record)
    // Preparation can mount against the previous map projection while Replay
    // is still reframing the departure. The crop layout below can place its
    // cone immediately, so stale route visibility must not hide the guide.
    const routeBoundariesVisible = record.screenLocked || (routeBoundaries.length === 2
        && routeBoundaries.every(point => isGuideWorldPositionVisible(
            viewer,
            overlay,
            terrainClampedPositionFrom(viewer, point),
            checkDepth,
            routeProjectionFrame,
        )))
    const cameraAnchorVisible = record.screenLocked || isGuideWorldPositionVisible(
        viewer,
        overlay,
        record.visibilityAnchor,
        checkDepth,
        routeProjectionFrame,
    )
    if (!routeBoundariesVisible || !cameraAnchorVisible) {
        elements.svg.style.visibility = 'hidden'
        elements.routeSvg.style.visibility = 'hidden'
        elements.activityIcon.style.visibility = 'hidden'
        elements.videoIcon.style.display = 'none'
        overlay.style.visibility = 'hidden'
        return 'hidden'
    }
    elements.svg.style.visibility = 'visible'
    const coneHeading = record.guide.coneHeading
    if (!record.screenLocked || !Number.isFinite(record.coneLength)) {
        record.coneLength = coneLengthFrom(viewer, record.anchor, record.coneLength)
    }
    // Replay altitude controls camera framing, never the guide's display scale.
    const geometry = coneGeometryFrom(
        viewer,
        record.anchor,
        record.transform,
        record.guide,
        coneHeading,
        record.coneLength,
        record.screenLocked ? record.preparationIconGap : null,
    )
    const routeProjectionState = updateRouteGuideOverlay(
        viewer,
        record,
        width,
        height,
        geometry.videoIconPosition,
        checkDepth,
    )
    const outer = geometry.outer.map(position => projectGuidePosition(viewer, overlay, position, record.screenProjectionFrame))
    const inner = geometry.inner.map(position => projectGuidePosition(viewer, overlay, position, record.screenProjectionFrame))
    const outerBaseCenter = projectGuidePosition(viewer, overlay, geometry.outerBaseCenter, record.screenProjectionFrame)
    const innerBaseCenter = projectGuidePosition(viewer, overlay, geometry.innerBaseCenter, record.screenProjectionFrame)
    const videoIcon = projectGuidePosition(viewer, overlay, geometry.videoIconPosition, record.screenProjectionFrame)

    if (!record.screenLocked && (outer.some(point => !point) || inner.some(point => !point)
        || !outerBaseCenter || !innerBaseCenter)) {
        // Keep the last valid cone visible while Cesium temporarily has no
        // screen projection (camera flight, resize, or tile update).
        overlay.style.visibility = 'visible'
        return 'unprojected'
    }

    const normalizedCameraAngle = Math.min(1, Math.abs(record.guide.angleDegrees ?? 0) / 140)
    const baseWidthScale = 1.2 + (1.8 * (normalizedCameraAngle ** 2))
    let displayGeometry
    if (record.screenLocked) {
        // Project a short local bearing only. World-space cone length must not
        // determine its visual size or cross the camera's near plane at close zoom.
        const probeLength = Math.max(0.01, Math.min(100, metersPerCssPixelFrom(viewer, record.anchor) ?? 1))
        const directionPoint = projectGuidePosition(
            viewer,
            overlay,
            positionAtHeading(record.transform, coneHeading, probeLength),
            record.screenProjectionFrame,
        )
        if (outerBaseCenter && directionPoint) {
            const direction = {x: directionPoint.x - outerBaseCenter.x, y: directionPoint.y - outerBaseCenter.y}
            if (Math.hypot(direction.x, direction.y) > 1e-6) {
                record.preparationScreenDirection = direction
            }
        }
        const screenHeading = coneHeading - (Number(viewer.camera?.heading) || 0)
        const plane = guidePlaneAxesFrom(viewer, overlay, record.anchor, coneHeading, record.screenProjectionFrame)
        displayGeometry = resolveReplayPreparationConeLayout({
            anchor: routeProjectionState.sections[0]?.[0] ?? outerBaseCenter ?? record.projectedAnchor
                ?? {x: width / 2, y: height / 2},
            direction: record.preparationScreenDirection ?? {x: Math.sin(screenHeading), y: -Math.cos(screenHeading)},
            length: CAMERA_ANGLE_GUIDE_PREPARATION_LENGTH_PIXELS,
            baseWidthScale,
            iconGap: CAMERA_ANGLE_GUIDE_ICON_GAP_PIXELS,
            bounds: cameraIconCropBounds,
            plane,
        })
    }
    else {
        const [left, right] = widenProjectedBase(
            recenterProjectedBase(outer[0], outer[1], outerBaseCenter), outerBaseCenter, baseWidthScale,
        )
        const [innerLeft, innerRight] = widenProjectedBase(
            recenterProjectedBase(inner[0], inner[1], innerBaseCenter), innerBaseCenter, baseWidthScale,
        )
        displayGeometry = {
            left, right, tip: outer[2], innerLeft, innerRight, innerTip: inner[2],
            rotationCenter: outerBaseCenter, videoIcon,
        }
    }
    const {
        left: displayedLeft, right: displayedRight, tip: displayedTip,
        innerLeft: displayedInnerLeft, innerRight: displayedInnerRight, innerTip: displayedInnerTip,
        rotationCenter: displayedRotationCenter, videoIcon: displayedVideoIcon,
    } = displayGeometry
    const projectedRoute = routeProjectionState.sections[0]
    elements.angleLabel.textContent = angleLabelFrom(record.guide.angleDegrees)
    const requestedArcRadius = Math.hypot(displayedRight.x - displayedLeft.x, displayedRight.y - displayedLeft.y)
        * CAMERA_ANGLE_GUIDE_ANGLE_ARC_BASE_RATIO / baseWidthScale
    const angleArcClipPath = sideInsetClipPathFrom(
        [displayedLeft, displayedTip, displayedRight],
        CAMERA_ANGLE_GUIDE_ANGLE_ARC_EDGE_CLEARANCE_PIXELS,
        width,
        height,
    )
    let simulationPoint = projectedRoute && angleArcClipPath
        ? firstBezierPointAtRadiusFrom(projectedRoute, displayedRotationCenter, requestedArcRadius)
        : null
    const simulationArcRadius = simulationPoint
        ? Math.hypot(simulationPoint.x - displayedRotationCenter.x, simulationPoint.y - displayedRotationCenter.y)
        : requestedArcRadius
    let angleArcLabel = displayedRotationCenter && displayedTip
        ? angleArcLabelFrom(displayedRotationCenter, displayedTip, simulationArcRadius)
        : null
    let angleArcPoints = displayedRotationCenter && simulationPoint && displayedTip
        ? angleArcPointsFrom(displayedRotationCenter, simulationPoint, displayedTip)
        : null
    const plane = displayGeometry.plane
    const determinant = plane ? plane.a * plane.d - plane.b * plane.c : 0
    if (plane && Math.abs(determinant) > 1e-8 && projectedRoute && angleArcClipPath) {
        /** Resolve arc geometry in the same local plane as the cone, before screen projection. */
        const unproject = point => {
            const x = point.x - displayedRotationCenter.x
            const y = point.y - displayedRotationCenter.y
            return {x: (plane.d * x - plane.c * y) / determinant, y: (-plane.b * x + plane.a * y) / determinant}
        }
        /** Project local arc geometry through the final crop-fitted cone plane. */
        const project = point => point ? {
            x: displayedRotationCenter.x + plane.a * point.x + plane.c * point.y,
            y: displayedRotationCenter.y + plane.b * point.x + plane.d * point.y,
        } : null
        const center = {x: 0, y: 0}
        const localLeft = unproject(displayedLeft)
        const localRight = unproject(displayedRight)
        const radius = Math.hypot(localRight.x - localLeft.x, localRight.y - localLeft.y)
            * CAMERA_ANGLE_GUIDE_ANGLE_ARC_BASE_RATIO / baseWidthScale
        const localSimulation = firstBezierPointAtRadiusFrom(projectedRoute.map(unproject), center, radius)
        const localTip = unproject(displayedTip)
        const localPoints = localSimulation ? angleArcPointsFrom(center, localSimulation, localTip) : null
        simulationPoint = project(localSimulation)
        angleArcPoints = localPoints?.map(project) ?? null
        angleArcLabel = localSimulation
            ? project(angleArcLabelFrom(center, localTip, Math.hypot(localSimulation.x, localSimulation.y)))
            : null
    }
    const angleArc = angleArcPoints
        ? {path: svgPolylinePathFrom(angleArcPoints)}
        : null
    const innerGradientAxis = svgGradientAxisFrom(displayedInnerTip, displayedInnerLeft, displayedInnerRight)
    const outerPath = svgConePathFrom(displayedLeft, displayedRight, displayedTip, 1, displayGeometry.outerBaseArc)
    elements.angleArcClipShape.setAttribute('d', angleArcClipPath)
    elements.interactionPath.setAttribute('d', outerPath)
    elements.outer.setAttribute('data-base-width-scale', baseWidthScale)
    elements.tipDragTarget.setAttribute('cx', displayedTip.x)
    elements.tipDragTarget.setAttribute('cy', displayedTip.y)
    elements.outer.setAttribute('d', outerPath)
    elements.inner.setAttribute('d', svgConePathFrom(
        displayedInnerLeft,
        displayedInnerRight,
        displayedInnerTip,
        CAMERA_ANGLE_GUIDE_INNER_ARC_FLATTENING,
        displayGeometry.innerBaseArc,
    ))
    elements.cameraAxis.setAttribute('x1', displayedRotationCenter.x)
    elements.cameraAxis.setAttribute('y1', displayedRotationCenter.y)
    elements.cameraAxis.setAttribute('x2', displayedVideoIcon?.x ?? displayedTip.x)
    elements.cameraAxis.setAttribute('y2', displayedVideoIcon?.y ?? displayedTip.y)
    elements.cameraAxis.style.display = 'block'
    if (angleArc) {
        elements.angleArc.setAttribute('d', angleArc.path)
        const snapActive = record.dragState?.snapActive === true
        elements.angleArc.setAttribute('stroke-dasharray', snapActive ? 'none' : '6 5')
        elements.angleArc.setAttribute('stroke-width', snapActive ? '5' : '3')
        elements.angleArc.style.display = 'block'
        if (snapActive && simulationPoint) {
            elements.angleSnapMarker.setAttribute('cx', simulationPoint.x)
            elements.angleSnapMarker.setAttribute('cy', simulationPoint.y)
            elements.angleSnapMarker.style.display = 'block'
        }
        else {
            elements.angleSnapMarker.style.display = 'none'
        }
    }
    else {
        elements.angleArc.style.display = 'none'
        elements.angleSnapMarker.style.display = 'none'
    }
    if (angleArcLabel) {
        elements.angleLabel.textContent = angleLabelFrom(record.guide.angleDegrees)
        elements.angleLabel.setAttribute('x', angleArcLabel.x)
        elements.angleLabel.setAttribute('y', angleArcLabel.y)
        const cameraAxisAngle = domAngleFrom(displayedRotationCenter, displayedTip)
        const textRotation = readableMapTextRotationFrom(
            Number.isFinite(cameraAxisAngle) ? cameraAxisAngle + (Math.PI / 2) : null,
        )
        elements.angleLabel.setAttribute('transform', `rotate(${textRotation} ${angleArcLabel.x} ${angleArcLabel.y})`)
        elements.angleLabel.style.display = 'block'
    }
    else {
        elements.angleLabel.style.display = 'none'
    }
    elements.innerGradient.setAttribute('x1', innerGradientAxis.start.x)
    elements.innerGradient.setAttribute('y1', innerGradientAxis.start.y)
    elements.innerGradient.setAttribute('x2', innerGradientAxis.end.x)
    elements.innerGradient.setAttribute('y2', innerGradientAxis.end.y)
    elements.leftSide.setAttribute('x1', displayedLeft.x)
    elements.leftSide.setAttribute('y1', displayedLeft.y)
    elements.leftSide.setAttribute('x2', displayedTip.x)
    elements.leftSide.setAttribute('y2', displayedTip.y)
    elements.rightSide.setAttribute('x1', displayedRight.x)
    elements.rightSide.setAttribute('y1', displayedRight.y)
    elements.rightSide.setAttribute('x2', displayedTip.x)
    elements.rightSide.setAttribute('y2', displayedTip.y)
    const projectedConeHeading = displayedRotationCenter && displayedTip
        ? domAngleFrom(displayedRotationCenter, displayedTip)
        : null
    positionGuideIconInPlane(
        viewer,
        overlay,
        elements.videoIcon,
        record.screenLocked ? record.anchor : geometry.videoIconPosition,
        displayedVideoIcon,
        record.guide.cameraHeading ?? coneHeading + Math.PI,
        record.screenProjectionFrame,
        projectedConeHeading === null ? null : projectedConeHeading + Math.PI,
    )
    elements.svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    record.projectedAnchor = displayedRotationCenter
    overlay.style.visibility = 'visible'
    applyReplayPreparationGuideVisibility(record)
    return 'drawn'
}

/**
 * Draw the departure simulation independently of camera-cone projection.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {number} width - Overlay width in CSS pixels.
 * @param {number} height - Overlay height in CSS pixels.
 * @param {Cartesian3} angleCameraPosition - World position of the angle camera marker.
 * @param {boolean} checkDepth - Whether rendered depth is used for route visibility.
 * @returns {{sections: Array<Array<{x: number, y: number}>>, activityPosition: {x: number, y: number}|null}} Projected route state.
 */
const updateRouteGuideOverlay = (viewer, record, width, height, angleCameraPosition, checkDepth) => {
    const {elements} = record
    const projectionFrame = record.screenLocked
        ? record.preparationRouteProjectionFrame ?? record.screenProjectionFrame
        : record.screenProjectionFrame
    const routeProjectionState = routeProjectionStateFrom(
        viewer,
        record,
        projectionFrame,
        record.routeWindowMeters,
        checkDepth,
    )
    const projectedRoute = routeProjectionState.sections
    const routeEnd = projectedRoute.at(-1)?.at(-1) ?? null
    const routeAfterPath = record.screenLocked
        ? svgRoutePolylinePathFrom(projectedRoute)
        : svgRoutePathFrom(projectedRoute)
    const routeEndWorldPosition = record.preparationTraceWorldSections.at(-1)?.at(-1) ?? null
    const routeEndProjection = record.screenLocked && routeEndWorldPosition
        ? guideProjectionFrom(viewer, record.overlay, routeEndWorldPosition, projectionFrame)
        : null
    const lastVisibleSection = projectedRoute.at(-1) ?? []
    const visibleRouteEndsAtTraceEnd = Boolean(
        lastVisibleSection.length > 1
        && routeEndProjection
        && isGuideProjectionInViewport(viewer, routeEndProjection)
        && Math.hypot(
            lastVisibleSection.at(-1).x - routeEndProjection.dom.x,
            lastVisibleSection.at(-1).y - routeEndProjection.dom.y,
        ) < 0.1,
    )
    const routeEndVisible = record.screenLocked ? visibleRouteEndsAtTraceEnd : Boolean(routeEnd)
    const routeArrowPath = visibleRouteEndsAtTraceEnd
        ? svgPolylinePathFrom(lastVisibleSection.slice(-2))
        : ''
    const pivotWorldPosition = record.screenLocked
        ? null
        : terrainClampedPositionFrom(viewer, record.guide.routeStart ?? record.guide.anchor)
    const pivotProjection = pivotWorldPosition
        ? guideProjectionFrom(viewer, record.overlay, pivotWorldPosition, projectionFrame)
        : null
    const pivotVisible = Boolean(
        pivotProjection
        && isGuideProjectionInViewport(viewer, pivotProjection)
        && isGuideWorldPositionVisible(
            viewer,
            record.overlay,
            pivotWorldPosition,
            checkDepth,
            projectionFrame,
        ),
    )
    elements.routeAfter.setAttribute('d', routeAfterPath)
    elements.routeAfter.setAttribute('stroke', cssColorFrom(record.routeFillColor))
    elements.routeArrowHead.setAttribute('fill', cssColorFrom(record.routeFillColor))
    elements.routeAfter.setAttribute(
        'stroke-dasharray',
        `${CAMERA_ANGLE_GUIDE_ROUTE_DASH_LENGTH_PIXELS} ${CAMERA_ANGLE_GUIDE_ROUTE_DASH_GAP_PIXELS}`,
    )
    elements.routeAfter.style.display = routeAfterPath && (record.screenLocked || pivotVisible) ? 'block' : 'none'
    elements.routeAfter.style.visibility = 'visible'
    if (record.screenLocked) {
        elements.routeAfter.removeAttribute('marker-end')
        elements.routeArrowPath.setAttribute('d', routeArrowPath)
        elements.routeArrowPath.style.display = routeArrowPath && record.preparationTraceVisible ? 'block' : 'none'
    }
    else {
        elements.routeArrowPath.style.display = 'none'
    }
    if (routeEndVisible && routeEnd && record.screenLocked && record.preparationTraceVisible
        && record.guide.routeMaxWindowMeters > CAMERA_ANGLE_GUIDE_ROUTE_MIN_WINDOW_METERS) {
        elements.routeResizeHandle.setAttribute('cx', routeEnd.x)
        elements.routeResizeHandle.setAttribute('cy', routeEnd.y)
        elements.routeResizeHandle.setAttribute('aria-valuemin', Math.round(record.routeMinimumWindowMeters))
        elements.routeResizeHandle.setAttribute('aria-valuemax', Math.round(record.guide.routeMaxWindowMeters))
        elements.routeResizeHandle.setAttribute('aria-valuenow', Math.round(record.routeWindowMeters))
        elements.routeResizeHandle.style.display = 'block'
    }
    else {
        elements.routeResizeHandle.style.display = 'none'
    }
    if (!record.screenLocked) {
        const activityPoint = record.guide.activityPoint
        const activityWorldPosition = activityPoint
            ? terrainClampedPositionFrom(viewer, activityPoint)
            : null
        const activityBearing = routeBearingAtDistanceFrom(
            record.guide.routeSourcePoints ?? record.guide.routeAfter?.[0] ?? [],
            CAMERA_ANGLE_GUIDE_ACTIVITY_DISTANCE_METERS,
        ) ?? record.guide.axisHeading
        positionGuideIconInPlane(
            viewer,
            record.overlay,
            elements.activityIcon,
            activityWorldPosition,
            routeProjectionState.activityPosition,
            activityBearing,
            projectionFrame,
            null,
            true,
            angleCameraPosition,
        )
        elements.activityIcon.style.visibility = 'visible'
    }
    else {
        elements.activityIcon.style.display = 'none'
    }
    elements.routeSvg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    elements.routeSvg.style.visibility = 'visible'
    return routeProjectionState
}

/**
 * Create the DOM overlay and its SVG guide elements.
 *
 * @param {Object} options - Overlay options.
 * @param {Object} options.viewer - Cesium viewer.
 * @param {Color} options.headingColor - Cone fill color.
 * @param {Color} options.aheadColor - Cone side and activity icon color.
 * @param {Color} options.routeFillColor - Simulation arrow color.
 * @returns {{overlay: HTMLElement, elements: Object}|null} Created overlay.
 */
const createGuideOverlay = ({viewer, headingColor, aheadColor, routeFillColor, activityIconName}) => {
    const container = viewer?.container ?? viewer?.scene?.canvas?.parentElement
    if (!container || typeof document === 'undefined') {
        return null
    }

    const overlay = document.createElement('div')
    overlay.className = CAMERA_ANGLE_GUIDE_OVERLAY_CLASS
    overlay.setAttribute('aria-hidden', 'true')
    Object.assign(overlay.style, {
        inset:        '0',
        overflow:     'hidden',
        pointerEvents: 'none',
        position:     'absolute',
        visibility:   'visible',
        width:        '100%',
        height:       '100%',
        zIndex:       '2',
    })

    const svg = createSvgElement('svg', {
        'aria-hidden': 'true',
        height:        '100%',
        preserveAspectRatio: 'none',
        width:         '100%',
    })
    const routeSvg = createSvgElement('svg', {
        'aria-hidden': 'true',
        height:        '100%',
        preserveAspectRatio: 'none',
        width:         '100%',
    })
    Object.assign(svg.style, {
        height:       '100%',
        left:         '0',
        overflow:     'visible',
        pointerEvents: 'none',
        position:     'absolute',
        top:          '0',
        touchAction:  'none',
        userSelect:   'none',
        width:        '100%',
    })
    Object.assign(routeSvg.style, {
        height:       '100%',
        left:         '0',
        overflow:     'visible',
        pointerEvents: 'none',
        position:     'absolute',
        top:          '0',
        userSelect:   'none',
        width:        '100%',
        zIndex:       '1',
    })
    svg.style.cursor = 'default'
    const interactionPath = createSvgElement('path', {
        'data-part': 'cone-drag-target',
        fill: 'transparent',
        'pointer-events': 'fill',
    })
    interactionPath.style.cursor = 'default'
    interactionPath.style.pointerEvents = 'none'
    interactionPath.setAttribute('pointer-events', 'none')
    const tipDragTarget = createSvgElement('circle', {
        'data-part': 'cone-tip-drag-target',
        fill: 'transparent',
        'pointer-events': 'all',
        r: '10',
    })
    tipDragTarget.style.cursor = 'ns-resize'
    tipDragTarget.style.pointerEvents = 'all'
    const outer = createSvgElement('path', {
        'data-part': 'outer',
        fill:       'none',
    })
    const inner = createSvgElement('path', {
        'data-part': 'inner',
        fill:        `url(#replay-camera-angle-guide-inner-gradient-${++cameraAngleGuideGradientCounter})`,
    })
    inner.style.pointerEvents = 'none'
    const innerGradientId = inner.getAttribute('fill').slice(5, -1)
    const innerGradient = createSvgElement('linearGradient', {
        id:            innerGradientId,
        gradientUnits: 'userSpaceOnUse',
        x1:            0,
        x2:            0,
        y1:            0,
        y2:            1,
    })
    const gradientStart = createSvgElement('stop', {
        'stop-color': headingColor.toCssColorString(),
        'stop-opacity': CAMERA_ANGLE_GUIDE_CONE_ALPHA,
        offset:        '0%',
    })
    const gradientEnd = createSvgElement('stop', {
        'stop-color': headingColor.toCssColorString(),
        'stop-opacity': 0,
        offset:        '100%',
    })
    const definitions = createSvgElement('defs')
    const angleArcClipId = `replay-camera-angle-guide-angle-clip-${++cameraAngleGuideClipCounter}`
    const angleArcClip = createSvgElement('clipPath', {
        id: angleArcClipId,
        clipPathUnits: 'userSpaceOnUse',
    })
    const angleArcClipShape = createSvgElement('path')
    angleArcClip.append(angleArcClipShape)
    innerGradient.append(gradientStart, gradientEnd)
    definitions.append(innerGradient, angleArcClip)
    const createLine = color => createSvgElement('line', svgStrokeAttributesFrom(color))
    const leftSide = createLine(aheadColor)
    const rightSide = createLine(aheadColor)
    const cameraAxis = createLine(aheadColor)
    cameraAxis.setAttribute('data-part', 'camera-position-axis')
    cameraAxis.setAttribute('stroke', cssColorFrom(headingColor))
    cameraAxis.setAttribute('stroke-width', '3')
    cameraAxis.setAttribute('stroke-dasharray', '6 5')
    cameraAxis.setAttribute('stroke-linecap', 'round')
    const angleArc = createSvgElement('path', {
        'data-part': 'camera-angle-arc',
        class: 'replay-camera-angle-guide-angle-arc',
        fill: 'none',
        stroke: cssColorFrom(headingColor),
        'stroke-dasharray': '6 5',
        'stroke-linecap': 'round',
        'stroke-width': '3',
    })
    angleArc.setAttribute('clip-path', `url(#${angleArcClipId})`)
    const angleSnapMarker = createSvgElement('circle', {
        'data-part': 'camera-angle-snap-marker',
        fill: cssColorFrom(headingColor),
        r: CAMERA_ANGLE_GUIDE_SNAP_MARKER_RADIUS_PIXELS,
        stroke: '#ffffff',
        'stroke-width': '2',
    })
    angleSnapMarker.style.display = 'none'
    angleSnapMarker.style.pointerEvents = 'none'
    const createRoutePath = (part, dashed = false, color = headingColor) => createSvgElement('path', {
        'data-part': part,
        fill: 'none',
        stroke: cssColorFrom(color),
        'stroke-dasharray': dashed
            ? `${CAMERA_ANGLE_GUIDE_ROUTE_DASH_LENGTH_PIXELS} ${CAMERA_ANGLE_GUIDE_ROUTE_DASH_GAP_PIXELS}`
            : 'none',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-width': CAMERA_ANGLE_GUIDE_ROUTE_STROKE_PIXELS,
    })
    const routeAfter = createRoutePath('journey-route-after', true, routeFillColor)
    routeAfter.setAttribute('stroke-linecap', 'round')
    const routeResizeHandle = createSvgElement('circle', {
        'aria-label': 'Drag to adjust the simulated route length',
        'data-part': 'journey-route-resize-handle',
        fill: 'transparent',
        r: '14',
        role: 'slider',
        tabindex: '0',
    })
    routeResizeHandle.style.cursor = 'grab'
    routeResizeHandle.style.pointerEvents = 'all'
    const routeArrowMarkerId = `replay-camera-angle-guide-route-arrow-${++cameraAngleGuideArrowCounter}`
    const routeArrowMarker = createSvgElement('marker', {
        id: routeArrowMarkerId,
        markerHeight: '12',
        markerUnits: 'userSpaceOnUse',
        markerWidth: '16',
        orient: 'auto',
        refX: '14',
        refY: '6',
        viewBox: '0 0 16 12',
    })
    const routeArrowHead = createSvgElement('path', {
        d: 'M 0 0 L 16 6 L 0 12 z',
        fill: cssColorFrom(routeFillColor),
    })
    routeArrowMarker.append(routeArrowHead)
    routeAfter.setAttribute('marker-end', `url(#${routeArrowMarkerId})`)
    const routeArrowPath = createSvgElement('path', {
        'data-part': 'journey-route-arrowhead',
        fill: 'none',
        stroke: 'none',
    })
    routeArrowPath.setAttribute('marker-end', `url(#${routeArrowMarkerId})`)
    routeArrowPath.style.pointerEvents = 'none'
    const routeDefinitions = createSvgElement('defs')
    routeDefinitions.append(routeArrowMarker)
    const angleLabel = createSvgElement('text', {
        'data-part':       'angle-label',
        'dominant-baseline': 'middle',
        fill:              cssColorFrom(headingColor),
        opacity:           1,
        'text-anchor':      'middle',
    })
    angleLabel.style.fontFamily = 'system-ui, sans-serif'
    angleLabel.style.fontSize = '14px'
    angleLabel.style.fontWeight = '700'
    angleLabel.style.paintOrder = 'stroke'
    angleLabel.style.pointerEvents = 'none'
    angleLabel.style.userSelect = 'none'
    angleLabel.setAttribute('stroke', 'rgba(0, 0, 0, 0.9)')
    angleLabel.setAttribute('stroke-width', '4')
    angleLabel.setAttribute('stroke-linejoin', 'round')
    svg.append(
        definitions,
        interactionPath,
        outer,
        inner,
        leftSide,
        rightSide,
        cameraAxis,
        angleArc,
        angleLabel,
        angleSnapMarker,
        tipDragTarget,
    )
    routeSvg.append(routeDefinitions, routeAfter, routeArrowPath, routeResizeHandle)

    const createIcon = (image) => {
        const icon = document.createElement('img')
        icon.alt = ''
        icon.draggable = false
        icon.src = image
        Object.assign(icon.style, {
            display:     'none',
            height:      `${CAMERA_ANGLE_GUIDE_ICON_SIZE}px`,
            pointerEvents: 'none',
            position:    'absolute',
            transform:   'translate(-50%, -50%)',
            width:       `${CAMERA_ANGLE_GUIDE_ICON_SIZE}px`,
        })
        return icon
    }
    const videoIcon = createIcon(iconDataUriFrom(faVideo, aheadColor))
    videoIcon.style.pointerEvents = 'auto'
    videoIcon.style.cursor = 'grab'
    const activityIcon = document.createElement('div')
    activityIcon.setAttribute('data-part', 'trace-activity-icon')
    activityIcon.setAttribute('aria-hidden', 'true')
    activityIcon.dataset.visibleDisplay = 'flex'
    Object.assign(activityIcon.style, {
        alignItems:   'center',
        background:   '#ffffff',
        border:       `2px solid ${cssColorFrom(aheadColor)}`,
        borderRadius: '50%',
        boxSizing:    'border-box',
        display:      'none',
        height:       `${CAMERA_ANGLE_GUIDE_ICON_SIZE}px`,
        justifyContent: 'center',
        pointerEvents: 'none',
        position:     'absolute',
        zIndex:       '3',
        width:        `${CAMERA_ANGLE_GUIDE_ICON_SIZE}px`,
    })
    const activityGlyph = document.createElement('wa-icon')
    activityGlyph.setAttribute('data-part', 'trace-activity-glyph')
    activityGlyph.setAttribute('aria-hidden', 'true')
    activityGlyph.setAttribute('name', activityIconName || 'person-hiking')
    activityGlyph.setAttribute('variant', 'solid')
    Object.assign(activityGlyph.style, {
        color:    cssColorFrom(aheadColor),
        fontSize: `${CAMERA_ANGLE_GUIDE_ICON_SIZE * 0.48}px`,
        height:   `${CAMERA_ANGLE_GUIDE_ICON_SIZE * 0.48}px`,
        width:    `${CAMERA_ANGLE_GUIDE_ICON_SIZE * 0.48}px`,
    })
    activityIcon.append(activityGlyph)
    overlay.append(routeSvg, svg, videoIcon, activityIcon)
    container.appendChild(overlay)
    return {
        elements: {
            angleLabel,
            angleArc,
            angleSnapMarker,
            angleArcClipShape,
            cameraAxis,
            interactionPath,
            tipDragTarget,
            videoIcon,
            innerGradient,
            inner,
            leftSide,
            outer,
            rightSide,
            svg,
            routeSvg,
            routeAfter,
            routeArrowPath,
            routeArrowHead,
            routeResizeHandle,
            activityIcon,
            activityGlyph,
        },
        overlay,
    }
}

/**
 * Keep preparation focused on the route and route-length control, not the map camera guide.
 *
 * @param {Object} record - Mounted guide record.
 * @returns {void} No return value.
 */
const applyReplayPreparationGuideVisibility = record => {
    if (!record?.elements) {
        return
    }
    const coneVisible = record.screenLocked !== true
    if (!coneVisible) {
        record.elements.outer.style.display = 'none'
        record.elements.inner.style.display = 'none'
        record.elements.leftSide.style.display = 'none'
        record.elements.rightSide.style.display = 'none'
        record.elements.tipDragTarget.style.display = 'none'
        record.elements.angleArc.style.display = 'none'
        record.elements.angleSnapMarker.style.display = 'none'
        record.elements.angleLabel.style.display = 'none'
        record.elements.interactionPath.style.display = 'none'
        record.elements.cameraAxis.style.display = 'none'
        record.elements.videoIcon.style.display = 'none'
        record.elements.activityIcon.style.display = 'none'
    }
}

/**
 * Keep the DOM guide synchronized with camera movement and map resizing.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {boolean} checkDepth - Whether the current rendered depth may be used.
 * @returns {'drawn'|'hidden'|'unprojected'} Guide update status.
 */
const updateGuideGeometry = (viewer, record, checkDepth = true) => {
    updatePreparationTraceWorldSections(viewer, record)
    const status = updateGuideOverlay(viewer, record, checkDepth)
    if (status === 'drawn') {
        record.projectionRetryCount = 0
    }
    else if (status === 'unprojected' && record.projectionRetryCount < 4) {
        record.projectionRetryCount += 1
        viewer.scene?.requestRender?.()
    }
    return status
}

/**
 * Set the preparation route window and immediately redraw its terrain projection.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {number} windowMeters - Requested route length in metres.
 * @returns {void}
 */
const updateRouteWindow = (viewer, record, windowMeters) => {
    const maximum = record.guide.routeMaxWindowMeters
    const minimum = record.routeMinimumWindowMeters
    const nextWindow = Math.max(minimum, Math.min(maximum, windowMeters))
    if (Math.abs(nextWindow - record.routeWindowMeters) < 1) {
        return
    }

    record.routeWindowMeters = nextWindow
    updatePreparationTraceWorldSections(viewer, record)
    record.depthProbePending = true
    updateGuideGeometry(viewer, record, false)
    viewer.scene?.requestRender?.()
}

/**
 * Resize the simulated route by dragging its endpoint along the source trace.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {{x: number, y: number}} pointer - Pointer position in overlay coordinates.
 * @returns {void}
 */
const resizeRouteFromPointer = (viewer, record, pointer) => {
    const maximum = record.guide.routeMaxWindowMeters
    const minimum = record.routeMinimumWindowMeters
    if (maximum <= minimum) {
        return
    }

    const projectionFrame = record.screenLocked
        ? record.preparationRouteProjectionFrame ?? record.screenProjectionFrame
        : record.screenProjectionFrame
    const maximumRoute = routeProjectionStateFrom(viewer, record, projectionFrame, maximum)
    const routeSamples = maximumRoute.sections.flatMap(section => svgBezierSamplesFrom(section))
    const progress = routeProgressFrom(routeSamples, pointer)
    updateRouteWindow(viewer, record, Math.max(minimum, maximum * progress))
}

/**
 * Bind azimuth dragging to the camera icon and altitude dragging to the cone tip.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @returns {void}
 */
const bindGuideDragInteractions = (viewer, record) => {
    const hitArea = record.elements.svg
    /**
     * Convert pointer coordinates to overlay-local pixels.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {{x: number, y: number}} Overlay-local point.
     */
    const pointerPositionFrom = event => {
        const rect = record.overlay.getBoundingClientRect()
        return {x: event.clientX - rect.left, y: event.clientY - rect.top}
    }

    /**
     * Resolve the trace-relative bearing under a pointer from the map surface.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {number|null} Map-plane bearing in radians.
     */
    const mapBearingFromPointer = event => {
        const scene = viewer.scene
        const canvas = scene?.canvas
        const rect = canvas?.getBoundingClientRect?.()
        const width = Number(scene?.drawingBufferWidth ?? canvas?.width)
        const height = Number(scene?.drawingBufferHeight ?? canvas?.height)
        if (!rect || rect.width <= 0 || rect.height <= 0 || width <= 0 || height <= 0) {
            return null
        }
        const canvasPoint = new Cartesian2(
            (event.clientX - rect.left) * width / rect.width,
            (event.clientY - rect.top) * height / rect.height,
        )
        let worldPosition = null
        try {
            const ray = viewer.camera?.getPickRay?.(canvasPoint)
            worldPosition = ray ? scene.globe?.pick?.(ray, scene) : null
            if (!isFiniteCartesianPosition(worldPosition) && scene.pickPositionSupported === true) {
                worldPosition = scene.pickPosition?.(canvasPoint) ?? null
            }
        }
        catch {
            worldPosition = null
        }
        if (!isFiniteCartesianPosition(worldPosition)) {
            return null
        }
        const pickedPosition = Cartographic.fromCartesian(worldPosition)
        if (!pickedPosition) {
            return null
        }
        return bearingBetween(record.guide.anchor, {
            latitude: pickedPosition.latitude * 180 / Math.PI,
            longitude: pickedPosition.longitude * 180 / Math.PI,
        })
    }

    /**
     * Begin rotating the camera by dragging the cone.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {void}
     */
    const pointerDownListener = event => {
        if (event.button !== 0 || !record.projectedAnchor) {
            return
        }
        const cameraIconDrag = event.currentTarget === record.elements.videoIcon
        const tipAltitudeOnly = event.target === record.elements.tipDragTarget
        const routeLengthDrag = event.currentTarget === record.elements.routeResizeHandle
        if ((record.screenLocked && !routeLengthDrag)
            || (!cameraIconDrag && !tipAltitudeOnly && !routeLengthDrag)
            || (routeLengthDrag && !record.screenLocked)
            || (!routeLengthDrag && typeof record.onCameraChange !== 'function')) {
            return
        }
        const point = pointerPositionFrom(event)
        const startAnchor = {...record.projectedAnchor}
        const deltaX = point.x - startAnchor.x
        const deltaY = point.y - startAnchor.y
        if (Math.hypot(deltaX, deltaY) < 1) {
            return
        }
        const cameraController = viewer.scene?.screenSpaceCameraController
        record.dragState = {
            pointerId: event.pointerId,
            // Azimuth dragging must preserve height even when the pointer moves radially.
            altitudeDraggable: tipAltitudeOnly,
            angleDraggable: cameraIconDrag,
            routeDraggable: routeLengthDrag,
            // Keep the gesture origin stable: updateGuideOverlay may translate
            // the displayed cone to keep it inside the crop on every move.
            startAnchor,
            startAngle: Math.atan2(deltaY, deltaX),
            startAltitude: record.guide.cameraAltitude ?? CAMERA_ANGLE_GUIDE_CAMERA_LENGTH_METERS,
            startRadius: Math.hypot(deltaX, deltaY),
            startOffset: record.guide.offsetRadians,
            lastAppliedCameraAngle: record.guide.angleDegrees,
            shiftPressed: event.shiftKey === true,
            controlPressed: event.ctrlKey === true,
            startMapAngle: tipAltitudeOnly || record.screenLocked ? null : mapBearingFromPointer(event),
            cameraController,
            previousRotateEnabled: cameraController?.enableRotate,
        }
        if (cameraController && typeof cameraController.enableRotate === 'boolean') {
            cameraController.enableRotate = false
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()
        hitArea.style.cursor = 'default'
        record.elements.videoIcon.style.cursor = cameraIconDrag ? 'grabbing' : 'grab'
        record.elements.tipDragTarget.style.cursor = tipAltitudeOnly ? 'grabbing' : 'ns-resize'
        record.elements.routeResizeHandle.style.cursor = routeLengthDrag ? 'grabbing' : 'grab'
        record.elements.interactionPath.style.cursor = 'default'
        record.elements.inner.style.cursor = 'grabbing'
        hitArea.setPointerCapture?.(event.pointerId)
        globalThis.addEventListener?.('pointermove', pointerMoveListener, true)
        globalThis.addEventListener?.('pointerup', pointerUpListener, true)
        globalThis.addEventListener?.('pointercancel', pointerUpListener, true)
        globalThis.addEventListener?.('keydown', dragModifierKeyDownListener, true)
        globalThis.addEventListener?.('keyup', dragModifierKeyUpListener, true)
        record.dragState.removePointerListeners = () => {
            globalThis.removeEventListener?.('pointermove', pointerMoveListener, true)
            globalThis.removeEventListener?.('pointerup', pointerUpListener, true)
            globalThis.removeEventListener?.('pointercancel', pointerUpListener, true)
            globalThis.removeEventListener?.('keydown', dragModifierKeyDownListener, true)
            globalThis.removeEventListener?.('keyup', dragModifierKeyUpListener, true)
        }
    }

    /**
     * Track rotation-modifier presses during an active pointer drag.
     *
     * @param {KeyboardEvent} event - Keyboard event.
     * @returns {void}
     */
    const dragModifierKeyDownListener = event => {
        const dragState = record.dragState
        if (!dragState?.angleDraggable) {
            return
        }
        if (event.key === 'Shift') {
            dragState.shiftPressed = true
        }
        else if (event.key === 'Control') {
            dragState.controlPressed = true
        }
        else {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()
        dragState.snapActive = true
        updateGuideGeometry(viewer, record, false)
    }

    /**
     * Track rotation-modifier releases during an active pointer drag.
     *
     * @param {KeyboardEvent} event - Keyboard event.
     * @returns {void}
     */
    const dragModifierKeyUpListener = event => {
        const dragState = record.dragState
        if (!dragState?.angleDraggable) {
            return
        }
        if (event.key === 'Shift') {
            dragState.shiftPressed = false
        }
        else if (event.key === 'Control') {
            dragState.controlPressed = false
        }
        else {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()
        dragState.snapActive = true
        updateGuideGeometry(viewer, record, false)
    }

    /**
     * Recalculate the camera heading from the current drag direction.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {void}
     */
    const pointerMoveListener = event => {
        const dragState = record.dragState
        if (!dragState || (dragState.pointerId !== undefined && event.pointerId !== dragState.pointerId)) {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()
        const point = pointerPositionFrom(event)
        if (dragState.routeDraggable) {
            resizeRouteFromPointer(viewer, record, point)
            return
        }
        const deltaX = point.x - dragState.startAnchor.x
        const deltaY = point.y - dragState.startAnchor.y
        if (Math.hypot(deltaX, deltaY) < 1) {
            return
        }
        const mapAngle = dragState.angleDraggable && !record.screenLocked ? mapBearingFromPointer(event) : null
        const angle = Math.atan2(deltaY, deltaX)
        const angleDelta = dragState.angleDraggable
            ? Number.isFinite(dragState.startMapAngle) && Number.isFinite(mapAngle)
                ? domAngleDeltaFrom(dragState.startMapAngle, mapAngle)
                : domAngleDeltaFrom(dragState.startAngle, angle)
            : 0
        const angleRadians = dragState.startOffset + angleDelta
        const rawDegrees = angleRadians * 180 / Math.PI
        const shiftPressed = dragState.angleDraggable && (event.shiftKey === true || dragState.shiftPressed)
        const controlPressed = dragState.angleDraggable && (event.ctrlKey === true || dragState.controlPressed)
        const rotationStepDegrees = controlPressed
            ? REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.control
            : shiftPressed
                ? REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.shift
                : REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.normal
        dragState.snapActive = dragState.angleDraggable
        const dragDegrees = dragState.angleDraggable
            ? Math.round(rawDegrees / rotationStepDegrees) * rotationStepDegrees
            : rawDegrees
        const cameraAngle = ((dragDegrees + 180) % 360 + 360) % 360 - 180
        const altitude = dragState.altitudeDraggable
            ? Math.max(
                CAMERA_ANGLE_GUIDE_MIN_CAMERA_ALTITUDE_METERS,
                Math.min(
                    CAMERA_ANGLE_GUIDE_MAX_CAMERA_ALTITUDE_METERS,
                    dragState.startAltitude * Math.hypot(deltaX, deltaY) / dragState.startRadius,
                ),
            )
            : dragState.startAltitude
        const offsetRadians = cameraAngle * Math.PI / 180
        record.guide = {
            ...record.guide,
            angleDegrees: cameraAngle,
            cameraAltitude: altitude,
            cameraHeading: record.guide.baseHeading + offsetRadians + Math.PI,
            coneHeading: record.guide.baseHeading + offsetRadians,
            offsetRadians,
        }
        updateGuideGeometry(viewer, record, false)
        dragState.pendingUpdates = {
            altitude,
            cameraAngle,
        }
        if (record.previewCesiumCamera && dragState.angleDraggable
            && dragState.lastAppliedCameraAngle !== cameraAngle) {
            dragState.lastAppliedCameraAngle = cameraAngle
            record.onCameraChange?.(dragState.pendingUpdates)
        }
    }

    /**
     * Finish a drag and restore Cesium's map rotation control.
     *
     * @param {Object|null} [event] - Pointer event ending the drag.
     * @returns {void}
     */
    const finishDrag = (event = null) => {
        const dragState = record.dragState
        if (!dragState || (event?.pointerId !== undefined && event.pointerId !== dragState.pointerId)) {
            return
        }
        record.dragState = null
        dragState.removePointerListeners?.()
        updateGuideGeometry(viewer, record, false)
        if (dragState.cameraController && typeof dragState.previousRotateEnabled === 'boolean') {
            dragState.cameraController.enableRotate = dragState.previousRotateEnabled
        }
        hitArea.style.cursor = 'default'
        record.elements.videoIcon.style.cursor = 'grab'
        record.elements.tipDragTarget.style.cursor = 'ns-resize'
        record.elements.routeResizeHandle.style.cursor = 'grab'
        record.elements.interactionPath.style.cursor = 'default'
        record.elements.inner.style.cursor = 'grab'
        if (event && hitArea.hasPointerCapture?.(event.pointerId)) {
            hitArea.releasePointerCapture(event.pointerId)
        }
        if (event && dragState.pendingUpdates) {
            record.onCameraChange?.(dragState.pendingUpdates)
        }
    }

    /**
     * End the active cone drag and release pointer capture.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {void}
     */
    const pointerUpListener = event => {
        if (!record.dragState || (record.dragState.pointerId !== undefined && event.pointerId !== record.dragState.pointerId)) {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()
        finishDrag(event)
    }

    /**
     * Adjust the route window from keyboard input on its endpoint handle.
     *
     * @param {KeyboardEvent} event - Keyboard interaction.
     * @returns {void}
     */
    const routeResizeKeyDownListener = event => {
        const minimum = record.routeMinimumWindowMeters
        const maximum = record.guide.routeMaxWindowMeters
        let nextWindow = record.routeWindowMeters
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            nextWindow -= CAMERA_ANGLE_GUIDE_ROUTE_RESIZE_KEY_STEP_METERS
        }
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            nextWindow += CAMERA_ANGLE_GUIDE_ROUTE_RESIZE_KEY_STEP_METERS
        }
        else if (event.key === 'Home') {
            nextWindow = minimum
        }
        else if (event.key === 'End') {
            nextWindow = maximum
        }
        else {
            return
        }

        event.preventDefault()
        event.stopPropagation()
        updateRouteWindow(viewer, record, nextWindow)
    }

    hitArea.addEventListener('pointerdown', pointerDownListener)
    record.elements.videoIcon.addEventListener('pointerdown', pointerDownListener)
    record.elements.routeResizeHandle.addEventListener('pointerdown', pointerDownListener)
    record.elements.routeResizeHandle.addEventListener('keydown', routeResizeKeyDownListener)
    record.removeDragListeners = () => {
        finishDrag()
        hitArea.removeEventListener('pointerdown', pointerDownListener)
        record.elements.videoIcon.removeEventListener('pointerdown', pointerDownListener)
        record.elements.routeResizeHandle.removeEventListener('pointerdown', pointerDownListener)
        record.elements.routeResizeHandle.removeEventListener('keydown', routeResizeKeyDownListener)
    }
}

/**
 * Observe crop-zone size changes and refresh the screen-locked guide.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} record - Mounted guide record.
 * @param {HTMLElement|null} cropElement - Video crop-zone element.
 * @returns {void} No return value.
 */
const observeGuideCropElement = (viewer, record, cropElement) => {
    record.cropResizeObserver?.disconnect()
    record.cropResizeObserver = null
    record.cropLayoutObserver?.disconnect()
    record.cropLayoutObserver = null
    if (!cropElement) {
        return
    }

    /**
     * Refresh the guide before the next paint after its crop layout changes.
     *
     * @returns {void} No return value.
     */
    const refreshGuideAfterCropLayoutChange = () => {
        record.depthProbePending = true
        updateGuideGeometry(viewer, record, false)
        viewer.scene?.requestRender?.()
    }

    const layoutTargets = new Set([viewer?.container].filter(Boolean))
    // Crop translation can live on any widget ancestor, not only its closest
    // host. Observe those attributes without watching the guide's own writes.
    for (let element = cropElement; element; element = element.parentElement) {
        layoutTargets.add(element)
    }
    if (typeof globalThis.ResizeObserver === 'function') {
        record.cropResizeObserver = new globalThis.ResizeObserver(refreshGuideAfterCropLayoutChange)
        layoutTargets.forEach(element => record.cropResizeObserver.observe(element))
    }

    if (typeof globalThis.MutationObserver === 'function') {
        record.cropLayoutObserver = new globalThis.MutationObserver(refreshGuideAfterCropLayoutChange)
        layoutTargets.forEach(element => record.cropLayoutObserver.observe(element, {
            attributes: true,
            attributeFilter: ['class', 'style'],
        }))
    }
}

/**
 * Remove the currently mounted map guide for a viewer.
 *
 * @param {Object|null} viewer - Cesium viewer.
 * @returns {boolean} Whether a guide was removed.
 */
export const removeJourneyReplayCameraAngleGuide = viewer => {
    const record = viewer ? cameraAngleGuideRecords.get(viewer) : null
    if (!record || !viewer) {
        return false
    }

    cameraAngleGuideRecords.delete(viewer)
    record.removeCameraChangedListener?.()
    record.removePostRenderListener?.()
    record.removeCameraMoveStartListener?.()
    record.removeDragListeners?.()
    if (record.canvasWheelListener) {
        viewer.scene?.canvas?.removeEventListener?.('wheel', record.canvasWheelListener, true)
    }
    globalThis.removeEventListener?.('resize', record.resizeListener)
    record.cropResizeObserver?.disconnect()
    record.cropLayoutObserver?.disconnect()
    record.removeTerrainLoadListener?.()
    if (record.preparationTraceTerrainTimer !== null) {
        globalThis.clearTimeout(record.preparationTraceTerrainTimer)
        record.preparationTraceTerrainTimer = null
    }
    clearPreparationTraceWorldSections(record)
    record.overlay?.remove()
    return true
}

/**
 * Mount the camera angle cone in the viewer's owned Cesium scene.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object} guide - Resolved guide geometry.
 * @param {Object|string} colors - Guide and Replay simulation colors, or one legacy color.
 * @param {Object} callbacks - Optional camera interaction callbacks.
 * @returns {boolean} Whether the 3D guide was mounted.
 */
export const mountJourneyReplayCameraAngleGuide = (viewer, guide, colors = {}, callbacks = {}) => {
    if (!viewer?.scene?.canvas || !guide?.anchor) {
        return false
    }

    removeJourneyReplayCameraAngleGuide(viewer)
    const worldGeometry = worldGeometryFrom(viewer, guide)
    const brandColorValue = typeof colors === 'string'
        ? colors
        : colors?.brandColor ?? colors?.headingColor
    const headingColor = guideColorFrom(
        brandColorValue ?? cssThemeColorFrom('--wa-color-brand', DEFAULT_CAMERA_ANGLE_GUIDE_HEADING_COLOR),
        DEFAULT_CAMERA_ANGLE_GUIDE_HEADING_COLOR,
    )
    const aheadColor = guideColorFrom(
        typeof colors === 'string' ? null : colors?.aheadColor,
        lessLuminousColorFrom(headingColor).toCssColorString(),
    )
    const routeFillColor = guideColorFrom(
        typeof colors === 'string' ? null : colors?.routeFillColor,
        headingColor.toCssColorString(),
    )
    const coneColor = headingColor
    const overlayParts = createGuideOverlay({
        aheadColor,
        activityIconName: guide.activityIcon,
        headingColor: coneColor,
        routeFillColor,
        viewer,
    })
    if (!overlayParts) {
        return false
    }

    const initialRouteWindow = callbacks.screenLocked === true
        ? guide.routePreparationWindowMeters ?? guide.routeWindowMeters
        : guide.routeWindowMeters
    const routeWindowMeters = initialRouteWindow ?? CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS
    const record = Object.assign({}, worldGeometry, overlayParts, {
        guide,
        preparationTraceWorldSections: [],
        preparationTraceDepthVisibility: new Map(),
        preparationTraceGeometryKey: null,
        preparationTerrainRevision: 0,
        preparationTraceTerrainTimer: null,
        routeFillColor,
        cropElement: mountedCropElementFrom(viewer, callbacks.cropElement),
        onCameraChange: callbacks.onCameraChange,
        previewCesiumCamera: callbacks.previewCesiumCamera === true,
        screenLocked: callbacks.screenLocked === true,
        preparationTraceVisible: callbacks.preparationTraceVisible !== false,
        screenProjectionFrame: callbacks.screenLocked === true ? cameraProjectionFrameFrom(viewer) : null,
        preparationCameraOrientation: callbacks.screenLocked === true ? cameraOrientationFrom(viewer) : null,
        preparationRouteProjectionFrame: callbacks.screenLocked === true ? cameraProjectionFrameFrom(viewer) : null,
        routeWindowMeters,
        routeMinimumWindowMeters: Math.min(
            CAMERA_ANGLE_GUIDE_ROUTE_MIN_WINDOW_METERS,
            guide.routeMaxWindowMeters ?? routeWindowMeters,
            routeWindowMeters,
        ),
        preparationIconGap: callbacks.screenLocked === true ? iconGapFrom(viewer, worldGeometry.anchor) : null,
        depthProbePending: true,
        projectionRetryCount: 0,
    })
    cameraAngleGuideRecords.set(viewer, record)
    record.removeCameraChangedListener = viewer.camera?.changed?.addEventListener?.(() => {
        if (record.screenLocked) {
            const cameraOrientation = cameraOrientationFrom(viewer)
            const previousOrientation = record.preparationCameraOrientation
            const orientationChanged = cameraOrientation !== null && (previousOrientation === null
                || Object.keys(cameraOrientation).some(axis => {
                    const difference = cameraOrientation[axis] - previousOrientation[axis]
                    const angularDelta = Math.atan2(Math.sin(difference), Math.cos(difference))
                    return Math.abs(angularDelta) >= CAMERA_ANGLE_GUIDE_PREPARATION_ORIENTATION_EPSILON_RADIANS
                }))
            if (!orientationChanged) {
                return
            }

            record.preparationCameraOrientation = cameraOrientation
            const projectionFrame = cameraProjectionFrameFrom(viewer) ?? record.screenProjectionFrame
            record.screenProjectionFrame = projectionFrame
            record.preparationRouteProjectionFrame = projectionFrame
            record.depthProbePending = true
            updateGuideGeometry(viewer, record, false)
            viewer.scene?.requestRender?.()
            return
        }
        record.depthProbePending = true
        updateGuideGeometry(viewer, record, false)
        viewer.scene?.requestRender?.()
    })
    record.removeCameraMoveStartListener = viewer.camera?.moveStart?.addEventListener?.(() => {
        if (record.screenLocked) {
            return
        }
        record.depthProbePending = true
    })
    record.removePostRenderListener = viewer.scene?.postRender?.addEventListener?.(() => {
        if (record.screenLocked) {
            const projectionFrame = cameraProjectionFrameFrom(viewer)
            if (cameraProjectionFrameChanged(projectionFrame, record.preparationRouteProjectionFrame)) {
                record.screenProjectionFrame = projectionFrame
                record.preparationRouteProjectionFrame = projectionFrame
                record.preparationIconGap = iconGapFrom(viewer, record.anchor)
                record.depthProbePending = true
            }
        }
        if (!record.depthProbePending) {
            return
        }
        record.depthProbePending = false
        updateGuideGeometry(viewer, record, true)
    })
    record.removeTerrainLoadListener = viewer.scene?.globe?.tileLoadProgressEvent?.addEventListener?.(() => {
        if (!record.screenLocked || !record.preparationTraceVisible) {
            return
        }
        record.preparationTerrainRevision += 1
        if (record.preparationTraceTerrainTimer !== null) {
            globalThis.clearTimeout(record.preparationTraceTerrainTimer)
        }
        record.preparationTraceTerrainTimer = globalThis.setTimeout(() => {
            record.preparationTraceTerrainTimer = null
            record.depthProbePending = true
            viewer.scene?.requestRender?.()
        }, 120)
    })
    record.resizeListener = () => {
        record.depthProbePending = true
        updateGuideGeometry(viewer, record, false)
        viewer.scene?.requestRender?.()
    }
    observeGuideCropElement(viewer, record, record.cropElement)
    record.canvasWheelListener = () => {
        record.depthProbePending = true
    }
    viewer.scene.canvas.addEventListener?.('wheel', record.canvasWheelListener, true)
    globalThis.addEventListener?.('resize', record.resizeListener)
    bindGuideDragInteractions(viewer, record)
    updateGuideGeometry(viewer, record, false)
    viewer.scene?.requestRender?.()
    return true
}

/**
 * Update a mounted guide without replacing its DOM overlay.
 *
 * @param {Object} viewer - Cesium viewer.
 * @param {Object|null} guide - New resolved replay camera guide.
 * @returns {boolean} Whether the mounted guide was updated.
 */
export const updateJourneyReplayCameraAngleGuide = (viewer, guide, callbacks = {}) => {
    const record = viewer ? cameraAngleGuideRecords.get(viewer) : null
    if (!record || !guide) {
        return false
    }
    if (typeof callbacks.onCameraChange === 'function') {
        record.onCameraChange = callbacks.onCameraChange
    }
    if (typeof callbacks.previewCesiumCamera === 'boolean') {
        record.previewCesiumCamera = callbacks.previewCesiumCamera
    }
    if (typeof callbacks.preparationTraceVisible === 'boolean'
        && record.preparationTraceVisible !== callbacks.preparationTraceVisible) {
        record.preparationTraceVisible = callbacks.preparationTraceVisible
        record.depthProbePending = true
    }
    if (typeof callbacks.routeFillColor === 'string') {
        record.routeFillColor = guideColorFrom(callbacks.routeFillColor, record.routeFillColor.toCssColorString())
    }
    const cropElement = mountedCropElementFrom(viewer,
        Object.prototype.hasOwnProperty.call(callbacks, 'cropElement') ? callbacks.cropElement : record.cropElement,
    )
    if (record.cropElement !== cropElement) {
        record.cropElement = cropElement
        observeGuideCropElement(viewer, record, record.cropElement)
    }

    const geometryChanged = guideGeometryKeyFrom(record.guide) !== guideGeometryKeyFrom(guide)
    const angleChanged = record.guide.coneHeading !== guide.coneHeading
        || record.guide.angleDegrees !== guide.angleDegrees
    if (record.guide.activityIcon !== guide.activityIcon) {
        record.elements.activityGlyph.setAttribute('name', guide.activityIcon || 'person-hiking')
    }
    if (geometryChanged) {
        record.routeWindowMeters = record.screenLocked
            ? guide.routePreparationWindowMeters ?? guide.routeWindowMeters ?? CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS
            : guide.routeWindowMeters ?? CAMERA_ANGLE_GUIDE_ROUTE_SAMPLE_METERS
        record.routeMinimumWindowMeters = Math.min(
            CAMERA_ANGLE_GUIDE_ROUTE_MIN_WINDOW_METERS,
            guide.routeMaxWindowMeters ?? record.routeWindowMeters,
            record.routeWindowMeters,
        )
        Object.assign(record, worldGeometryFrom(viewer, guide, record.coneLength))
    }
    record.guide = guide
    if (geometryChanged || angleChanged) {
        record.depthProbePending = true
    }
    updateGuideGeometry(viewer, record, false)
    viewer.scene?.requestRender?.()
    return true
}
