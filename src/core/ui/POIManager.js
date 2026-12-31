/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: POIManager.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-01-13
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    ADD_POI_EVENT, CURRENT_POI, GLOBAL_PARENT, POI_JOURNEY_ASSOCIATION_DISTANCE, POI_NEW_BADGE_DURATION, POI_STANDARD_TYPE,
    POI_STARTER_TYPE, POI_THRESHOLD_DISTANCE, POI_TMP_TYPE, POIS_STORE, REMOVE_POI_EVENT,
}                                                  from '@Core/constants'
import { MapPOI }                                  from '@Core/MapPOI'
import { normalizePOIDisplaySettings }              from '@Core/POIDisplaySettings'
import {
    getPOISurfaceHeightForTerrain, normalizePOISurfaceHeightCache, setPOISurfaceHeightForTerrain,
} from '@Core/POISurfaceHeightCache'
import { getOrbitSettings, setOrbitStoreSettings } from '@Core/OrbitSettings'
import { Export }                                  from '@Core/ui/Export'
import { geocodingFeatureLabel }                   from '@Core/ui/Geocoder'
import { POIUtils }                                from '@Utils/cesium/POIUtils'
import { KM, UnitUtils }                           from '@Utils/UnitUtils'
import { Cartesian3, JulianDate }   from 'cesium'
import { v4 as uuid }                              from 'uuid'
import { batch, subscribe }                               from 'valtio'

const METERS_PER_DEGREE_LATITUDE = 111_320
const MIN_LONGITUDE_COSINE = 0.01
const TRACK_LINE_STRING = 'LineString'
const TRACK_MULTI_LINE_STRING = 'MultiLineString'
const MIN_SEGMENT_RATIO = 0
const MAX_SEGMENT_RATIO = 1

const finiteNumber = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

const normalizeText = value => String(value ?? '').trim()
const normalizeCountryCode = value => normalizeText(value).toUpperCase()

const migrateNewPOIBadge = data => {
    if (data?.isNew !== true || Number.isFinite(data.newBadgeExpiresAt)) {
        return false
    }

    data.newBadgeExpiresAt = Date.now() + POI_NEW_BADGE_DURATION
    delete data.isNew
    return true
}

/**
 * Check that a persisted POI already has every normalized display setting.
 *
 * @param {Object|null|undefined} storedDisplay - Display settings read from the database.
 * @param {Object} normalizedDisplay - Complete display settings for the POI.
 * @returns {boolean} Whether the stored settings need no migration.
 */
const hasCompleteDisplaySettings = (storedDisplay, normalizedDisplay) => Boolean(
    storedDisplay
    && typeof storedDisplay === 'object'
    && Object.entries(normalizedDisplay).every(([key, value]) => (
        Object.prototype.hasOwnProperty.call(storedDisplay, key)
        && storedDisplay[key] === value
    )),
)

const normalizeCoordinate = coordinate => {
    const longitude = finiteNumber(Array.isArray(coordinate) ? coordinate[0] : coordinate?.longitude)
    const latitude = finiteNumber(Array.isArray(coordinate) ? coordinate[1] : coordinate?.latitude)

    if (longitude === null || latitude === null) {
        return null
    }

    return {longitude, latitude}
}

const getTrackCoordinateSegments = track => {
    const geometry = track?.content?.geometry
    const coordinates = geometry?.coordinates

    if (!Array.isArray(coordinates)) {
        return []
    }

    if (geometry.type === TRACK_LINE_STRING) {
        return [coordinates]
    }

    if (geometry.type === TRACK_MULTI_LINE_STRING) {
        return coordinates
    }

    return []
}

export const getJourneyReferencePoints = journey => Array.from(journey?.tracks?.values?.() ?? [])
    .flatMap(track => getTrackCoordinateSegments(track))
    .flatMap(segment => Array.isArray(segment) ? segment : [])
    .map(normalizeCoordinate)
    .filter(Boolean)

export const getJourneyCoordinateSegments = journey => Array.from(journey?.tracks?.values?.() ?? [])
    .flatMap(track => getTrackCoordinateSegments(track))
    .map(segment => Array.isArray(segment) ? segment.map(normalizeCoordinate).filter(Boolean) : [])
    .filter(segment => segment.length >= 2)

const createExpandedBounds = (bounds, maxDistanceMeters) => {
    if (!bounds) {
        return null
    }

    const maxDistance = finiteNumber(maxDistanceMeters) ?? POI_JOURNEY_ASSOCIATION_DISTANCE
    if (maxDistance <= 0) {
        return bounds
    }

    const latitudeCenter = (bounds.north + bounds.south) / 2
    const latitudeDelta = maxDistance / METERS_PER_DEGREE_LATITUDE
    const longitudeCosine = Math.max(Math.abs(Math.cos(latitudeCenter * Math.PI / 180)), MIN_LONGITUDE_COSINE)
    const longitudeDelta = maxDistance / (METERS_PER_DEGREE_LATITUDE * longitudeCosine)

    return {
        west:  bounds.west - longitudeDelta,
        east:  bounds.east + longitudeDelta,
        south: bounds.south - latitudeDelta,
        north: bounds.north + latitudeDelta,
    }
}

const getDistanceBoundingBox = (poi, maxDistanceMeters) => {
    const origin = normalizeCoordinate(poi)
    const maxDistance = finiteNumber(maxDistanceMeters) ?? POI_JOURNEY_ASSOCIATION_DISTANCE

    if (!origin || maxDistance <= 0) {
        return null
    }

    const latitudeDelta = maxDistance / METERS_PER_DEGREE_LATITUDE
    const longitudeCosine = Math.max(Math.abs(Math.cos(origin.latitude * Math.PI / 180)), MIN_LONGITUDE_COSINE)
    const longitudeDelta = maxDistance / (METERS_PER_DEGREE_LATITUDE * longitudeCosine)

    return {
        origin,
        west:  origin.longitude - longitudeDelta,
        east:  origin.longitude + longitudeDelta,
        south: origin.latitude - latitudeDelta,
        north: origin.latitude + latitudeDelta,
    }
}

const isPointInsideBoundingBox = (point, box) => point.longitude >= box.west
    && point.longitude <= box.east
    && point.latitude >= box.south
    && point.latitude <= box.north

const createBounds = () => ({
    west:  Number.POSITIVE_INFINITY,
    east:  Number.NEGATIVE_INFINITY,
    south: Number.POSITIVE_INFINITY,
    north: Number.NEGATIVE_INFINITY,
})

const extendBounds = (bounds, point) => {
    bounds.west = Math.min(bounds.west, point.longitude)
    bounds.east = Math.max(bounds.east, point.longitude)
    bounds.south = Math.min(bounds.south, point.latitude)
    bounds.north = Math.max(bounds.north, point.latitude)
    return bounds
}

const boundsFromPoints = points => {
    const bounds = createBounds()

    points.forEach(point => extendBounds(bounds, point))

    return Number.isFinite(bounds.west) ? bounds : null
}

const boundingBoxesIntersect = (first, second) => Boolean(first && second)
    && first.west <= second.east
    && first.east >= second.west
    && first.south <= second.north
    && first.north >= second.south

export const findNearestJourneyPointDistance = ({
                                                    poi,
                                                    journey,
                                                    maxDistanceMeters = POI_JOURNEY_ASSOCIATION_DISTANCE,
                                                    referencePoints = undefined,
                                                    referenceBounds = undefined,
                                                    poiBox = undefined,
                                                } = {}) => {
    const maxDistance = finiteNumber(maxDistanceMeters) ?? POI_JOURNEY_ASSOCIATION_DISTANCE
    const box = poiBox ?? getDistanceBoundingBox(poi, maxDistance)

    if (!box) {
        return null
    }

    if (referenceBounds && !boundingBoxesIntersect(referenceBounds, box)) {
        return null
    }

    const originCartesian = Cartesian3.fromDegrees(box.origin.longitude, box.origin.latitude, 0)
    const points = referencePoints ?? getJourneyReferencePoints(journey)
    let nearest = Number.POSITIVE_INFINITY

    for (const point of points) {
        if (!point || !isPointInsideBoundingBox(point, box)) {
            continue
        }

        const pointCartesian = point.cartesian ?? Cartesian3.fromDegrees(point.longitude, point.latitude, 0)
        const distance = Cartesian3.distance(originCartesian, pointCartesian)

        if (distance <= maxDistance && distance < nearest) {
            nearest = distance
        }
    }

    return Number.isFinite(nearest) ? nearest : null
}

const segmentProjectionDistance = ({poi, start, end, cumulativeDistance = 0} = {}) => {
    const origin = normalizeCoordinate(start)
    const destination = normalizeCoordinate(end)
    const point = normalizeCoordinate(poi)

    if (!origin || !destination || !point) {
        return null
    }

    const latitudeCosine = Math.max(
        Math.abs(Math.cos(((origin.latitude + destination.latitude + point.latitude) / 3) * Math.PI / 180)),
        MIN_LONGITUDE_COSINE,
    )
    const scaleX = METERS_PER_DEGREE_LATITUDE * latitudeCosine
    const scaleY = METERS_PER_DEGREE_LATITUDE
    const ax = 0
    const ay = 0
    const bx = (destination.longitude - origin.longitude) * scaleX
    const by = (destination.latitude - origin.latitude) * scaleY
    const px = (point.longitude - origin.longitude) * scaleX
    const py = (point.latitude - origin.latitude) * scaleY
    const segmentSquaredLength = bx * bx + by * by
    const rawRatio = segmentSquaredLength > 0 ? ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / segmentSquaredLength : 0
    const ratio = Math.min(MAX_SEGMENT_RATIO, Math.max(MIN_SEGMENT_RATIO, rawRatio))
    const projectedX = ax + ratio * (bx - ax)
    const projectedY = ay + ratio * (by - ay)
    const dx = px - projectedX
    const dy = py - projectedY
    const distanceMeters = Math.hypot(dx, dy)
    const projectedPoint = {
        longitude: origin.longitude + ratio * (destination.longitude - origin.longitude),
        latitude:  origin.latitude + ratio * (destination.latitude - origin.latitude),
    }
    const segmentLengthMeters = Cartesian3.distance(
        Cartesian3.fromDegrees(origin.longitude, origin.latitude, 0),
        Cartesian3.fromDegrees(destination.longitude, destination.latitude, 0),
    )

    return {
        distanceMeters,
        projectedPoint,
        projectedAbscissa: cumulativeDistance + segmentLengthMeters * ratio,
        segmentLengthMeters,
        ratio,
    }
}

export const findNearestJourneyProjection = ({
                                                 poi,
                                                 journey,
                                                 maxDistanceMeters = POI_JOURNEY_ASSOCIATION_DISTANCE,
                                                 segments = undefined,
                                                 referenceBounds = undefined,
                                             } = {}) => {
    const point = normalizeCoordinate(poi)
    const maxDistance = finiteNumber(maxDistanceMeters)
    const hasDistanceThreshold = maxDistance !== null

    if (!point) {
        return null
    }

    const pointBox = hasDistanceThreshold ? getDistanceBoundingBox(point, maxDistance) : null
    if (hasDistanceThreshold && !pointBox) {
        return null
    }

    if (hasDistanceThreshold && referenceBounds && !boundingBoxesIntersect(referenceBounds, pointBox)) {
        return null
    }

    const coordinateSegments = segments ?? getJourneyCoordinateSegments(journey)
    let best = null
    let cumulativeDistance = 0

    for (const segment of coordinateSegments) {
        if (!Array.isArray(segment) || segment.length < 2) {
            continue
        }

        for (let index = 0; index < segment.length - 1; index += 1) {
            const start = segment[index]
            const end = segment[index + 1]
            const projection = segmentProjectionDistance({
                poi: point,
                start,
                end,
                cumulativeDistance,
            })

            const segmentLengthMeters = projection?.segmentLengthMeters ?? 0

            if (projection
                && (!hasDistanceThreshold || projection.distanceMeters <= maxDistance)
                && (!best || projection.distanceMeters < best.distanceMeters)) {
                best = projection
            }

            cumulativeDistance += segmentLengthMeters
        }
    }

    return best ? {
        distance:           best.distanceMeters,
        distanceMeters:     best.distanceMeters,
        projectedPoint:     best.projectedPoint,
        projectedAbscissa:  best.projectedAbscissa,
        projectionRatio:    best.ratio,
    } : null
}

export const focusablePOI = point => {
    const height = finiteNumber(point?.simulatedHeight) ?? finiteNumber(point?.height) ?? 0

    return {
        ...point,
        height,
        simulatedHeight: undefined,
    }
}

export class POIManager {
    threshold = POI_THRESHOLD_DISTANCE
    utils = POIUtils

    #structureSubscription = null
    #initialized = false
    #knownPOIs = new Map()
    #pendingWrites = new Map()
    #updateTimeout = 300

    #journeyIndex = new Map()
    #journeyReferencePointCache = new Map()
    #journeySegmentCache = new Map()
    #locationUpdatePromises = new Map()
    #promotionPromises = new Map()
    #surfaceHeightRefreshRevision = 0

    constructor() {
        if (POIManager.instance) {
            return POIManager.instance
        }
        this.setupSubscriptions()
        POIManager.instance = this
    }

    get list() {
        return lgs.stores.main.components.pois.list
    }

    get allIndexes() {
        return this.#journeyIndex
    }

    index = (slug) => {
        // Fall back to an empty set when no index exists yet
        return this.#journeyIndex.get(slug) || new Set()
    }

    get starter() {
        return Array.from(this.list.values()).find(poi => poi.type === POI_STARTER_TYPE)
    }

    set starterSettings(poi) {
        Object.keys(lgs.settings.starter).forEach(key => {
            if (poi[key] !== undefined) {
                lgs.settings.starter[key] = poi[key]
            }
        })
    }

    copyCoordinatesToClipboard = async (point) => {
        return Export.toClipboard(`${UnitUtils.formatCoordinate(point.latitude, lgs.settings.coordinateSystem.current)}, ${UnitUtils.formatCoordinate(point.longitude, lgs.settings.coordinateSystem.current)}`)
    }

    static async create() {
        const manager = new POIManager()
        await manager.initialize()
        return manager
    }

    async initialize() {
        if (this.#initialized) {
            return
        }

        try {
            await this.readAllFromDB()
            this.#initialized = true
        }
        catch (error) {
            console.error('[POIManager] Init error:', error)
            throw error
        }
    }

    async initializeStartupPOIs({includeStarter = true, journey = lgs.theJourney} = {}) {
        await this.readStartupPOIsFromDB({includeStarter, journey})
    }

    /**
     * Create a POI with the shared defaults used by interactive creation paths.
     * @param {Object} options - POI-specific values that override the shared defaults.
     * @returns {MapPOI} The newly created POI.
     */
    createPOI = (options = {}) => {
        const defaults = {
            bgColor:     lgs.colors.poiDefaultBackground,
            category:    POI_STANDARD_TYPE,
            color:       lgs.colors.poiDefault,
            description: '',
            display:     {category: false, titleCategoryIcon: true},
            title:       '',
            textBorderColorsLinked: true,
            type:        POI_TMP_TYPE,
        }
        const poiOverrides = options && typeof options === 'object' ? options : {}
        const displayOverrides = poiOverrides.display && typeof poiOverrides.display === 'object'
            ? poiOverrides.display
            : {}
        const poiOptions = Object.assign({}, defaults, poiOverrides, {
            display: {...defaults.display, ...displayOverrides},
        })

        const terrainId = this.getCurrentTerrainId()
        if (terrainId && finiteNumber(poiOptions.simulatedHeight) !== null) {
            poiOptions.simulatedHeightsByTerrain = setPOISurfaceHeightForTerrain(
                poiOptions,
                terrainId,
                poiOptions.simulatedHeight,
            )
        }

        return new MapPOI(poiOptions)
    }

    /**
     * Persist one temporary POI as a standard POI while retaining its map identity.
     * @param {string|Object} poiOrId - POI identifier or POI object.
     * @returns {Promise<{status: string, poi?: Object, nearbyPOI?: Object}>} Conversion result.
     */
    addTemporaryPOIToLibrary = async (poiOrId) => {
        const poiId = typeof poiOrId === 'string' ? poiOrId : poiOrId?.id
        if (!poiId) {
            return {status: 'missing'}
        }

        const pendingPromotion = this.#promotionPromises.get(poiId)
        if (pendingPromotion) {
            return pendingPromotion
        }

        const poi = this.list.get(poiId)
        if (!poi) {
            return {status: 'missing'}
        }
        if (poi.type === POI_STANDARD_TYPE) {
            return {status: 'already-added', poi}
        }
        if (poi.type !== POI_TMP_TYPE) {
            return {status: 'not-temporary', poi}
        }

        const nearbyPOI = this.findNearestPersistedPOIWithinDistance(poi, this.threshold, poiId)
        if (nearbyPOI) {
            return {status: 'duplicate', poi, nearbyPOI}
        }

        const promotion = (async () => {
            const pendingWrite = this.#pendingWrites.get(poiId)
            if (pendingWrite) {
                clearTimeout(pendingWrite)
                this.#pendingWrites.delete(poiId)
            }

            const standardPOI = {
                ...poi,
                category: poi.category || POI_STANDARD_TYPE,
                newBadgeExpiresAt: Number.isFinite(poi.newBadgeExpiresAt)
                    ? poi.newBadgeExpiresAt
                    : Date.now() + POI_NEW_BADGE_DURATION,
                type:     POI_STANDARD_TYPE,
            }

            // Persist a standard snapshot first so reactive UI only reports success after the write completes.
            await this.persistToDatabase(standardPOI)
            Object.assign(poi, {
                category: standardPOI.category,
                newBadgeExpiresAt: standardPOI.newBadgeExpiresAt,
                type:     standardPOI.type,
            })
            this.list.set(poiId, poi)

            return {status: 'added', poi}
        })()

        this.#promotionPromises.set(poiId, promotion)
        try {
            return await promotion
        }
        finally {
            if (this.#promotionPromises.get(poiId) === promotion) {
                this.#promotionPromises.delete(poiId)
            }
        }
    }

    /**
     * Promote a temporary POI to the standard library type and persist it immediately.
     * @param {string|Object} poiOrId - POI identifier or POI object.
     * @returns {Promise<Object|null>} The saved POI, or null when conversion was rejected.
     */
    promoteToStandardPOI = async (poiOrId) => {
        const result = await this.addTemporaryPOIToLibrary(poiOrId)
        return result.status === 'added' || result.status === 'already-added'
            ? result.poi
            : null
    }

    isInitialized() {
        return this.#initialized
    }

    async updatePOI(id, updates, options = {}) {
        const {skipPersist = false, immediate = false, skipLocationUpdate = false, markAsEdited = false} = options
        const poi = this.list.get(id)
        if (!poi) {
            return null
        }

        const safeUpdates = {...updates}
        if (Object.prototype.hasOwnProperty.call(safeUpdates, 'height')
            && !Number.isFinite(safeUpdates.height)) {
            delete safeUpdates.height
        }
        if (Object.prototype.hasOwnProperty.call(safeUpdates, 'simulatedHeight')
            && !Number.isFinite(safeUpdates.simulatedHeight)) {
            delete safeUpdates.simulatedHeight
        }
        if (Object.prototype.hasOwnProperty.call(safeUpdates, 'simulatedHeightsByTerrain')) {
            safeUpdates.simulatedHeightsByTerrain = normalizePOISurfaceHeightCache(safeUpdates.simulatedHeightsByTerrain)
        }
        if (Object.prototype.hasOwnProperty.call(safeUpdates, 'display')) {
            const currentDisplay = normalizePOIDisplaySettings(poi.display)
            const displayUpdates = safeUpdates.display && typeof safeUpdates.display === 'object'
                ? safeUpdates.display
                : {}
            safeUpdates.display = normalizePOIDisplaySettings({...currentDisplay, ...displayUpdates})
        }
        if (Object.keys(safeUpdates).length === 0) {
            return poi
        }
        const markedAsEdited = markAsEdited
            && poi.newBadgeExpiresAt !== null
            && poi.newBadgeExpiresAt !== undefined
            && Object.entries(safeUpdates).some(([key, value]) => JSON.stringify(poi[key]) !== JSON.stringify(value))
        if (markedAsEdited) {
            safeUpdates.newBadgeExpiresAt = null
        }

        const hasCoordinatesChanged = ['longitude', 'latitude'].some(key =>
            Object.prototype.hasOwnProperty.call(safeUpdates, key)
            && Number(safeUpdates[key]) !== Number(poi[key]))
        const nextSimulatedHeight = finiteNumber(safeUpdates.simulatedHeight)
        const terrainId = this.getCurrentTerrainId()
        const hasSurfaceCacheUpdate = Object.prototype.hasOwnProperty.call(safeUpdates, 'simulatedHeightsByTerrain')
        let surfaceHeightCache = hasSurfaceCacheUpdate
            ? normalizePOISurfaceHeightCache(safeUpdates.simulatedHeightsByTerrain)
            : normalizePOISurfaceHeightCache(poi.simulatedHeightsByTerrain)
        if (hasCoordinatesChanged && !hasSurfaceCacheUpdate) {
            surfaceHeightCache = {}
        }
        if (terrainId && nextSimulatedHeight !== null && !hasSurfaceCacheUpdate) {
            surfaceHeightCache = setPOISurfaceHeightForTerrain(
                {simulatedHeightsByTerrain: surfaceHeightCache},
                terrainId,
                nextSimulatedHeight,
            )
        }
        if (hasCoordinatesChanged || hasSurfaceCacheUpdate || (terrainId && nextSimulatedHeight !== null)) {
            safeUpdates.simulatedHeightsByTerrain = surfaceHeightCache
        }
        const clearSimulatedHeight = hasCoordinatesChanged && nextSimulatedHeight === null
        if (hasCoordinatesChanged && !Object.prototype.hasOwnProperty.call(safeUpdates, 'timeZone')) {
            safeUpdates.timeZone = undefined
        }

        const hasVisibilityUpdate = Object.prototype.hasOwnProperty.call(safeUpdates, 'visible')
        const previousVisible = poi.visible
        // Publish the edited fields together. Reassigning the same map entry no longer notifies.
        batch(() => {
            Object.assign(poi, safeUpdates)
            if (clearSimulatedHeight) {
                delete poi.simulatedHeight
            }
        })

        if (hasVisibilityUpdate && previousVisible !== poi.visible) {
            poi.toggleVisibility()
        }

        if (!skipLocationUpdate) {
            const shouldForceLocationUpdate = ['longitude', 'latitude', 'parent', 'type']
                .some(key => Object.prototype.hasOwnProperty.call(safeUpdates, key))
            void this.ensurePOILocation(poi.id, {force: shouldForceLocationUpdate})
        }

        if (!skipPersist && poi.type !== POI_TMP_TYPE) {
            if (immediate || markedAsEdited) {
                await this.persistToDatabase(poi)
            }
            else {
                this.#debouncedPersist(poi)
            }
        }
        return poi
    }

    /** Subscribe POI indexing and lifecycle events to the canonical map structure. */
    setupSubscriptions() {
        this.#structureSubscription?.()
        // A replacement or parent change can leave the collection size unchanged.
        this.#structureSubscription = subscribe(this.list, this.#synchronizePOIStructure)
    }

    /** Synchronize POI indexing and lifecycle events with the canonical POI map. */
    #synchronizePOIStructure = () => {
        const currentPOIIds = new Set(this.list.keys())

        currentPOIIds.forEach(poiId => {
            const poi = this.list.get(poiId)
            const previous = this.#knownPOIs.get(poiId)
            if (!previous) {
                this.#knownPOIs.set(poiId, {poi, parent: poi?.parent ?? null})
                this.#handlePOIAdded(poiId, poi)
                return
            }

            const parent = poi?.parent ?? null
            if (previous.poi === poi && previous.parent === parent) return
            if (previous.parent !== parent) {
                this.#handlePOIUpdated(poiId, poi, {parent: previous.parent})
            }
            this.#knownPOIs.set(poiId, {poi, parent})
        })

        this.#knownPOIs.forEach((previous, poiId) => {
            if (currentPOIIds.has(poiId)) {
                return
            }

            this.#knownPOIs.delete(poiId)
            this.#handlePOIRemoved(poiId, previous.poi)
        })
    }

    #debouncedPersist(poi) {
        const existingTimeout = this.#pendingWrites.get(poi.id)
        if (existingTimeout) {
            clearTimeout(existingTimeout)
        }

        const timeoutId = setTimeout(async () => {
            try {
                await this.persistToDatabase(poi)
                this.#pendingWrites.delete(poi.id)
            }
            catch (error) {
                console.error(`[POIManager] Persist failed ${poi.id}:`, error)
            }
        }, this.#updateTimeout)

        this.#pendingWrites.set(poi.id, timeoutId)
    }

    #handlePOIAdded(id, poi) {
        this.addToJourneyIndex(id, poi)
        window.dispatchEvent(new CustomEvent(ADD_POI_EVENT, {
            detail:  {poi},
            bubbles: true,
        }))
    }

    #handlePOIRemoved(id, poi) {
        const existingTimeout = this.#pendingWrites.get(id)
        if (existingTimeout) {
            clearTimeout(existingTimeout)
            this.#pendingWrites.delete(id)
        }
        this.removeFromJourneyIndex(id, poi)
        window.dispatchEvent(new CustomEvent(REMOVE_POI_EVENT, {
            detail:  {poi},
            bubbles: true,
        }))
    }

    #handlePOIUpdated(id, newPOI, oldPOI) {
        const oldParent = oldPOI?.parent ?? null
        const newParent = newPOI?.parent ?? null

        if (oldParent !== newParent) {
            this.removeFromJourneyIndex(id, oldPOI)
            this.addToJourneyIndex(id, newPOI)
        }
    }

    destroy() {
        if (this.#structureSubscription) {
            this.#structureSubscription()
            this.#structureSubscription = null
        }
        this.#pendingWrites.forEach(timeoutId => clearTimeout(timeoutId))
        this.#pendingWrites.clear()
        this.#knownPOIs.clear()
        this.#initialized = false
        POIManager.instance = null
    }

    add = async (poi, checkDistance = true, dbSync = true) => {
        if (!(poi instanceof MapPOI)) {
            const id = poi.id ?? uuid()
            poi = new MapPOI({...poi, id})
        }
        if (checkDistance && this.isTooCloseThanExistingPoints(poi, this.threshold)) {
            return false
        }

        this.list.set(poi.id, poi)
        void this.ensurePOILocation(poi.id)
        if (dbSync) {
            await this.persistToDatabase(poi)
        }
        return poi
    }

    get = id => this.list.get(id)

    getByParent = parent => {
        return Array.from(this.list.values()).filter(poi => poi.parent === parent)
    }

    getJourneyForPOI = poi => {
        const parent = poi?.parent

        if (!parent || parent === GLOBAL_PARENT) {
            return null
        }

        return lgs.getJourneyByTrackSlug?.(parent) ?? lgs.getJourneyBySlug?.(parent) ?? null
    }

    ensurePOILocation = async (poiOrId, {force = false} = {}) => {
        const poi = typeof poiOrId === 'string' ? this.list.get(poiOrId) : poiOrId

        if (!poi?.id
            || (poi.type === POI_TMP_TYPE && poi.skipLocationUpdate)
            || !__.ui.geocoder?.getPOILocationDetails) {
            return null
        }

        if (!force
            && normalizeText(poi.location)
            && normalizeText(poi.country)
            && normalizeText(poi.countryCode)) {
            return {
                location:    normalizeText(poi.location),
                country:     normalizeText(poi.country),
                countryCode: normalizeCountryCode(poi.countryCode),
            }
        }

        const key = [
            poi.id,
            normalizeText(poi.parent),
            normalizeText(poi.type),
            normalizeText(poi.longitude),
            normalizeText(poi.latitude),
        ].join(':')

        if (this.#locationUpdatePromises.has(key)) {
            return this.#locationUpdatePromises.get(key)
        }

        const promise = (async () => {
            const journey = this.getJourneyForPOI(poi)
            const details = await __.ui.geocoder.getPOILocationDetails(poi, {journey})
            const currentPOI = this.list.get(poi.id)

            if (!currentPOI
                || currentPOI.parent !== poi.parent
                || currentPOI.type !== poi.type
                || currentPOI.longitude !== poi.longitude
                || currentPOI.latitude !== poi.latitude) {
                return details
            }

            const updates = {}
            const location = normalizeText(details?.location)
            const country = normalizeText(details?.country)
            const countryCode = normalizeCountryCode(details?.countryCode)

            if (location && currentPOI.location !== location) {
                updates.location = location
            }
            if (country && currentPOI.country !== country) {
                updates.country = country
            }
            if (countryCode && currentPOI.countryCode !== countryCode) {
                updates.countryCode = countryCode
            }

            if (Object.keys(updates).length > 0) {
                const updatedPOI = await this.updatePOI(currentPOI.id, updates, {
                    immediate:          true,
                    skipLocationUpdate: true,
                })
                if (updatedPOI?.type === POI_STARTER_TYPE) {
                    this.starterSettings = updatedPOI
                }
            }

            return {
                location,
                country,
                countryCode,
            }
        })().catch(error => {
            console.error('[POIManager] POI location resolution failed:', error)
            return null
        }).finally(() => {
            this.#locationUpdatePromises.delete(key)
        })

        this.#locationUpdatePromises.set(key, promise)
        return promise
    }

    ensureAllPOILocations = async ({force = false} = {}) => {
        const results = []

        for (const id of Array.from(this.list.keys())) {
            results.push(await this.ensurePOILocation(id, {force}))
        }

        return results
    }

    get journeyAssociationDistance() {
        return finiteNumber(lgs.settings?.poi?.association?.maxDistance) ?? POI_JOURNEY_ASSOCIATION_DISTANCE
    }

    get #journeys() {
        if (lgs?.journeys?.values) {
            return Array.from(lgs.journeys.values())
        }

        return Array.from(lgs?.stores?.main?.components?.journeyEditor?.list ?? [], slug => lgs.getJourneyBySlug(slug))
            .filter(Boolean)
    }

    #getJourneyReferenceData = journey => {
        const tracks = Array.from(journey?.tracks?.values?.() ?? [])
        const sources = tracks.map(track => track?.content?.geometry?.coordinates)
        const cached = this.#journeyReferencePointCache.get(journey?.slug)

        if (cached
            && cached.sources.length === sources.length
            && cached.sources.every((source, index) => source === sources[index])) {
            return cached
        }

        const points = getJourneyReferencePoints(journey).map(point => ({
            ...point,
            cartesian: Cartesian3.fromDegrees(point.longitude, point.latitude, 0),
        }))
        const bounds = boundsFromPoints(points)

        const data = {sources, points, bounds}

        this.#journeyReferencePointCache.set(journey?.slug, data)
        return data
    }

    clearJourneyReferencePointCache = (journeySlug = null) => {
        if (journeySlug) {
            this.#journeyReferencePointCache.delete(journeySlug)
            this.#journeySegmentCache.delete(journeySlug)
            return
        }

        this.#journeyReferencePointCache.clear()
        this.#journeySegmentCache.clear()
    }

    #getJourneySegmentData = journey => {
        const tracks = Array.from(journey?.tracks?.values?.() ?? [])
        const sources = tracks.map(track => track?.content?.geometry?.coordinates)
        const cached = this.#journeySegmentCache.get(journey?.slug)

        if (cached
            && cached.sources.length === sources.length
            && cached.sources.every((source, index) => source === sources[index])) {
            return cached
        }

        const segments = getJourneyCoordinateSegments(journey)
        const points = segments.flatMap(segment => segment)
        const bounds = createExpandedBounds(boundsFromPoints(points), 0)
        const data = {sources, segments, bounds}
        this.#journeySegmentCache.set(journey?.slug, data)
        return data
    }

    getNearbyJourneysForPOI = (poi, maxDistanceMeters = this.journeyAssociationDistance) => {
        const maxDistance = finiteNumber(maxDistanceMeters) ?? POI_JOURNEY_ASSOCIATION_DISTANCE
        const poiBox = getDistanceBoundingBox(poi, maxDistance)

        if (!poiBox) {
            return []
        }

        return this.#journeys
            .reduce((matches, journey) => {
                const referenceData = this.#getJourneyReferenceData(journey)

                if (!boundingBoxesIntersect(referenceData.bounds, poiBox)) {
                    return matches
                }

                const distance = findNearestJourneyPointDistance({
                                                                     poi,
                                                                     journey,
                                                                     maxDistanceMeters: maxDistance,
                                                                     referencePoints:    referenceData.points,
                                                                     referenceBounds:    referenceData.bounds,
                                                                     poiBox,
                                                                 })

                if (distance !== null) {
                    matches.push({journey, distance})
                }

                return matches
            }, [])
            .sort((a, b) => a.distance - b.distance || a.journey.title.localeCompare(b.journey.title))
    }

    isPOIAssociatedWithJourney = (poi, journey) => {
        if (!poi || !journey?.slug) {
            return false
        }

        if (!poi.parent) {
            return false
        }

        if (poi.parent === journey.slug) {
            return true
        }

        if (journey.tracks?.has?.(poi.parent)) {
            return true
        }

        return lgs.getJourneyByTrackSlug?.(poi.parent)?.slug === journey.slug
    }

    /**
     * Select Journey POIs and global POIs within the configured Replay radius.
     * @param {Object} journey - Journey whose route is used for POI projection.
     * @param {number} maxDistanceMeters - Search radius for legacy and associated candidates.
     * @param {Object} [options] - Hidden and global POI selection settings.
     * @param {boolean} [options.includeHidden=false] - Include hidden POIs in the results.
     * @param {boolean} [options.includeGlobalPois=true] - Include global POIs in the results.
     * @param {number} [options.globalPoiDistanceMeters=maxDistanceMeters] - Maximum global POI distance from the route.
     * @returns {Array<Object>} POIs sorted by their projected route position.
     */
    getJourneyReplayPOIsForJourney = (
        journey,
        maxDistanceMeters = this.journeyAssociationDistance,
        {
            includeHidden = false,
            includeGlobalPois = true,
            globalPoiDistanceMeters = maxDistanceMeters,
        } = {},
    ) => {
        const maxDistance = finiteNumber(maxDistanceMeters) ?? POI_JOURNEY_ASSOCIATION_DISTANCE
        const globalPoiDistance = Math.max(0, finiteNumber(globalPoiDistanceMeters) ?? maxDistance)
        if (!journey?.slug || maxDistance <= 0) {
            return []
        }

        const segmentData = this.#getJourneySegmentData(journey)
        if (!segmentData?.bounds) {
            return []
        }

        const candidateBounds = createExpandedBounds(segmentData.bounds, maxDistance)
        const globalCandidateBounds = createExpandedBounds(segmentData.bounds, globalPoiDistance)
        const allPois = Array.from(this.list.values())
        const matches = new Map()

        for (const poi of allPois) {
            const normalizedPoi = normalizeCoordinate(poi)
            if (!normalizedPoi || (!includeHidden && poi.visible === false) || poi.tooClose === true) {
                continue
            }

            const associated = this.isPOIAssociatedWithJourney(poi, journey)
            const isGlobal = !poi.parent || poi.parent === GLOBAL_PARENT
            if (!associated && !isGlobal) {
                continue
            }

            if (isGlobal && !includeGlobalPois) {
                continue
            }

            const poiCandidateBounds = isGlobal ? globalCandidateBounds : candidateBounds
            const poiMaxDistance = isGlobal ? globalPoiDistance : maxDistance
            if (!associated && !isPointInsideBoundingBox(normalizedPoi, poiCandidateBounds)) {
                continue
            }

            const projection = findNearestJourneyProjection({
                poi,
                journey,
                maxDistanceMeters: poiMaxDistance,
                segments:          segmentData.segments,
                referenceBounds:   poiCandidateBounds,
            })

            const effectiveProjection = associated && !projection
                ? findNearestJourneyProjection({
                    poi,
                    journey,
                    maxDistanceMeters: null,
                    segments:          segmentData.segments,
                })
                : projection

            if (!associated && !effectiveProjection) {
                continue
            }

            matches.set(poi.id, {
                poi,
                distanceToJourneyMeters: effectiveProjection?.distanceMeters ?? null,
                projectedPoint:          effectiveProjection?.projectedPoint ?? null,
                projectedAbscissa:       effectiveProjection?.projectedAbscissa ?? Number.POSITIVE_INFINITY,
                source:                  associated ? 'journey-poi' : 'global-near-journey',
            })
        }

        return Array.from(matches.values())
            .sort((first, second) => {
                const byAbscissa = (first.projectedAbscissa ?? Number.POSITIVE_INFINITY) - (second.projectedAbscissa ?? Number.POSITIVE_INFINITY)
                if (byAbscissa !== 0) {
                    return byAbscissa
                }

                const byDistance = (first.distanceToJourneyMeters ?? Number.POSITIVE_INFINITY)
                                   - (second.distanceToJourneyMeters ?? Number.POSITIVE_INFINITY)
                if (byDistance !== 0) {
                    return byDistance
                }

                return String(first.poi?.title ?? '').localeCompare(String(second.poi?.title ?? ''))
            })
    }

    getPointFromGeoJson = async (json, simulate = false) => {
        const longitude = json.geometry.coordinates[0]
        const latitude = json.geometry.coordinates[1]
        const featureLabel = geocodingFeatureLabel(json)
        const coordinateLabel = `${latitude}, ${longitude}`
        const point = this.createPOI({
            longitude,
            latitude,
            title:       normalizeText(json.properties?.name) || featureLabel.split(', ')[0] || coordinateLabel,
            description: (featureLabel || coordinateLabel).split(', ').join(' - '),
        })
        if (simulate) {
            try {
                point.simulatedHeight = await this.getPOISurfaceHeight(point)
                if (finiteNumber(point.simulatedHeight) === null) {
                    point.simulatedHeight = 0
                }
            }
            catch {
                point.simulatedHeight = 0
            }
        }
        else {
            point.height = json.height
        }
        return point
    }

    /**
     * Reapply terrain clamping to rendered POIs after the scene terrain changes.
     * @returns {Promise<number>} The number of POI billboards updated.
     */
    refreshTerrainClamping = async ({terrainId = this.getCurrentTerrainId()} = {}) => {
        const refreshRevision = ++this.#surfaceHeightRefreshRevision
        const heightReference = POIUtils.getSurfaceHeightReference()
        const currentTime = JulianDate.now()
        let updated = 0
        const positionsToSample = []
        const cachedSurfaceHeights = []

        for (const poi of this.list.values()) {
            const container = POIUtils.getEntityContainer(poi)
            const entity = container?.getById(poi.id)
            if (entity?.billboard) {
                const currentHeightReference = entity.billboard.heightReference?.getValue?.(currentTime)
                    ?? entity.billboard.heightReference
                if (currentHeightReference !== heightReference) {
                    entity.billboard.heightReference = heightReference
                    updated += 1
                }
            }

            const cachedHeight = getPOISurfaceHeightForTerrain(poi, terrainId)
            if (cachedHeight !== null) {
                if (finiteNumber(poi.simulatedHeight) !== cachedHeight) {
                    cachedSurfaceHeights.push({poi, height: cachedHeight})
                }
            }
            else if (finiteNumber(poi.longitude) !== null && finiteNumber(poi.latitude) !== null) {
                positionsToSample.push(poi)
            }
        }

        if (updated > 0) {
            POIUtils.requestRender()
        }

        // Reject stale batches after another terrain selection starts sampling.
        if (refreshRevision !== this.#surfaceHeightRefreshRevision) {
            return updated
        }

        const selectedTerrainId = this.getCurrentTerrainId()
        if (terrainId && selectedTerrainId && terrainId !== selectedTerrainId) {
            return updated
        }

        for (const {poi, height} of cachedSurfaceHeights) {
            await this.updatePOISurfaceHeight(poi, height, terrainId)
        }

        if (positionsToSample.length > 0) {
            let sampledHeights
            try {
                sampledHeights = await this.getHeightFromTerrain({
                    coordinates: positionsToSample.map(poi => ({
                        longitude: poi.longitude,
                        latitude:  poi.latitude,
                    })),
                })
            }
            catch (error) {
                console.error('[POIManager] Failed to refresh cached terrain elevations:', error)
                return updated
            }
            const activeTerrainId = this.getCurrentTerrainId()
            if (refreshRevision === this.#surfaceHeightRefreshRevision
                && (!terrainId || !activeTerrainId || terrainId === activeTerrainId)) {
                const heights = Array.isArray(sampledHeights) ? sampledHeights : [sampledHeights]
                for (let index = 0; index < positionsToSample.length; index += 1) {
                    if (finiteNumber(heights[index]) !== null) {
                        await this.updatePOISurfaceHeight(positionsToSample[index], heights[index], terrainId)
                    }
                }
            }
        }

        return updated
    }

    remove = async ({id, dbSync = true} = {}) => {
        const poi = this.list.get(id)
        if (!poi) {
            return {id, success: false}
        }
        if (poi.type === POI_STARTER_TYPE) {
            return {id, success: false}
        }

        const panorama = lgs.stores?.ui?.mainUI?.panorama
        const panoramaTargetId = panorama?.target?.slug ?? panorama?.target?.id
        const cameraManager = globalThis.__?.ui?.cameraManager
        const rotationTargetsPOI = cameraManager?.isRotating?.() === true
            && this.getRotatingPoiId() === id
        if (cameraManager && rotationTargetsPOI) {
            await cameraManager.stopRotate()
        }
        if (cameraManager && panorama?.active && panoramaTargetId === id) {
            cameraManager.stopPanoramic?.()
        }

        this.list.delete(id)
        await poi.remove(dbSync)
        return {id, success: true}
    }

    haversineDistance = (poi1, poi2) => {
        const toRadians = (d) => d * (Math.PI / 180)
        const R = 6371
        const dLat = toRadians(poi2.latitude - poi1.latitude)
        const dLon = toRadians(poi2.longitude - poi1.longitude)
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(poi1.latitude)) * Math.cos(toRadians(poi2.latitude)) * Math.sin(dLon / 2) ** 2
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / KM
    }

    /** Find the closest existing POI within the interactive creation threshold.
     * @param {Object} newPoi - POI coordinates to compare against the current POI list.
     * @param {number} [threshold=this.threshold] - Maximum distance in metres.
     * @param {Map|Object} [tempList] - Optional POI collection to inspect.
     * @returns {Object|null} The nearest matching POI, or null when none is close enough.
     */
    findNearestPOIWithinDistance = (newPoi, threshold = this.threshold, tempList = null) => {
        if (!newPoi || newPoi.type === POI_STARTER_TYPE) {
            return null
        }

        const list = tempList ?? this.list
        let nearestPOI = null
        let nearestDistance = Number.POSITIVE_INFINITY

        for (const poi of list.values()) {
            const distance = this.haversineDistance(newPoi, poi)
            if (Number.isFinite(distance) && distance <= threshold && distance < nearestDistance) {
                nearestPOI = poi
                nearestDistance = distance
            }
        }

        return nearestPOI
    }

    /**
     * Find the nearest persisted POI while excluding the candidate and unsaved markers.
     * @param {Object} newPoi - POI coordinates to compare against saved POIs.
     * @param {number} threshold - Maximum distance in metres.
     * @param {string} excludedPOIId - POI identifier to omit from the comparison.
     * @returns {Object|null} The nearest matching saved POI, or null when none is close enough.
     */
    findNearestPersistedPOIWithinDistance = (newPoi, threshold = this.threshold, excludedPOIId = null) => {
        let nearestPOI = null
        let nearestDistance = Number.POSITIVE_INFINITY

        for (const poi of this.list.values()) {
            if (!poi?.type || poi.type === POI_TMP_TYPE || poi.id === excludedPOIId) {
                continue
            }

            const distance = this.haversineDistance(newPoi, poi)
            if (Number.isFinite(distance) && distance <= threshold && distance < nearestDistance) {
                nearestPOI = poi
                nearestDistance = distance
            }
        }

        return nearestPOI
    }

    /** Check whether an existing POI lies within the configured distance threshold.
     * @param {Object} newPoi - POI coordinates to compare against the current POI list.
     * @param {number} [threshold=this.threshold] - Maximum distance in metres.
     * @param {Map|Object} [tempList] - Optional POI collection to inspect.
     * @returns {boolean} Whether a POI lies at or inside the distance threshold.
     */
    isTooCloseThanExistingPoints = (newPoi, threshold = this.threshold, tempList = null) => {
        const list = tempList ?? this.list
        if (newPoi.type === POI_STARTER_TYPE) {
            return false
        }

        for (const poi of list.values()) {
            if (this.haversineDistance(newPoi, poi) <= threshold) {
                return true
            }
        }

        return false
    }

    getHeightFromTerrain = async (args) => __.ui.sceneManager.getHeightFromTerrain(args)

    /** Resolve the active terrain layer ID used to key per-POI surface elevations. */
    getCurrentTerrainId = () => {
        const terrain = globalThis.lgs?.settings?.layers?.terrain
        const terrainId = typeof terrain === 'string' ? terrain : terrain?.id
        const normalizedTerrainId = String(terrainId ?? '').trim()
        return normalizedTerrainId || null
    }

    /** Store a resolved surface elevation on a POI and keep its active-height compatibility field current. */
    updatePOISurfaceHeight = async (poiOrId, height, terrainId = this.getCurrentTerrainId(), {immediate = false} = {}) => {
        const normalizedHeight = finiteNumber(height)
        const poi = typeof poiOrId === 'string' ? this.list.get(poiOrId) : poiOrId
        if (!poi || normalizedHeight === null) {
            return null
        }

        const surfaceHeightCache = setPOISurfaceHeightForTerrain(poi, terrainId, normalizedHeight)
        const currentPOI = poi.id ? this.list.get(poi.id) : null
        if (currentPOI) {
            await this.updatePOI(poi.id, {
                simulatedHeight: normalizedHeight,
                simulatedHeightsByTerrain: surfaceHeightCache,
            }, {
                immediate,
                skipLocationUpdate: true,
            })
        }
        else {
            Object.assign(poi, {
                simulatedHeight: normalizedHeight,
                simulatedHeightsByTerrain: surfaceHeightCache,
            })
        }

        return normalizedHeight
    }

    /** Resolve a POI surface elevation from its terrain-specific cache before sampling the active terrain. */
    getPOISurfaceHeight = async (poi, {terrainId = this.getCurrentTerrainId(), force = false} = {}) => {
        if (finiteNumber(poi?.longitude) === null || finiteNumber(poi?.latitude) === null) {
            return null
        }

        const currentPOI = poi?.id ? this.list.get(poi.id) : null
        if (currentPOI && (currentPOI.longitude !== poi.longitude || currentPOI.latitude !== poi.latitude)) {
            return null
        }
        const target = currentPOI ?? poi

        if (!force) {
            const cachedHeight = getPOISurfaceHeightForTerrain(target, terrainId)
            if (cachedHeight !== null) {
                if (finiteNumber(target.simulatedHeight) !== cachedHeight) {
                    await this.updatePOISurfaceHeight(target, cachedHeight, terrainId)
                }
                return cachedHeight
            }
        }

        const sampledHeight = await this.getHeightFromTerrain({
            coordinates: {
                longitude: poi.longitude,
                latitude:  poi.latitude,
            },
        })
        const activeTerrainId = this.getCurrentTerrainId()
        if (terrainId && activeTerrainId && terrainId !== activeTerrainId) {
            return null
        }
        if (finiteNumber(sampledHeight) === null) {
            return null
        }

        await this.updatePOISurfaceHeight(target, sampledHeight, terrainId)
        return sampledHeight
    }

    persistToDatabase = async (poi) => {
        const target = typeof poi === 'string' ? this.list.get(poi) : poi
        if (target?.type && target.type !== POI_TMP_TYPE) {
            await lgs.db.lgs1920.put(target.id, MapPOI.serialize({...target, __class: MapPOI}), POIS_STORE)
        }
    }

    /**
     * Normalize legacy POI display settings and persist them when fields are missing or invalid.
     *
     * @param {Object} data - POI data read from persistent storage.
     * @returns {Promise<Object>} Complete normalized display settings.
     */
    ensurePersistedDisplaySettings = async (data) => {
        const normalizedDisplay = normalizePOIDisplaySettings(data?.display)
        if (hasCompleteDisplaySettings(data?.display, normalizedDisplay)) {
            return normalizedDisplay
        }

        data.display = normalizedDisplay
        if (!data?.id || !data.type || data.type === POI_TMP_TYPE) {
            return normalizedDisplay
        }

        try {
            await this.persistToDatabase(new MapPOI(data))
        }
        catch (error) {
            console.warn(`[POIManager] Failed to persist display defaults for POI ${data.id}:`, error)
        }

        return normalizedDisplay
    }

    isPOIVisibleForJourney = (poi, journey = lgs.theJourney) => {
        if (!poi || !journey?.visible || !journey?.POIsVisible || poi.visible === false) {
            return false
        }

        if (poi.parent === journey.slug) {
            return true
        }

        if (journey.tracks?.has?.(poi.parent)) {
            return true
        }

        return lgs.getJourneyByTrackSlug?.(poi.parent)?.slug === journey.slug
    }

    shouldLoadStartupPOI = (poi, {includeStarter = true, journey = lgs.theJourney} = {}) => {
        if (!poi) {
            return false
        }

        if (poi.type === POI_STARTER_TYPE) {
            return includeStarter && poi.visible !== false
        }

        // Global POIs do not belong to a journey, but Replay can project them
        // onto the selected route. Keep them in the runtime list even when
        // hidden so the Basic "show all" mode can include them as well.
        if (!poi.parent || poi.parent === GLOBAL_PARENT) {
            return true
        }

        return this.isPOIVisibleForJourney(poi, journey)
    }

    readStartupPOIsFromDB = async ({includeStarter = true, journey = lgs.theJourney} = {}) => {
        try {
            const keys = await lgs.db.lgs1920.keys(POIS_STORE)
            const loaded = []

            for (const key of keys) {
                const data = await lgs.db.lgs1920.get(key, POIS_STORE)
                if (data) {
                    if (migrateNewPOIBadge(data)) {
                        try {
                            await this.persistToDatabase(new MapPOI(data))
                        }
                        catch (error) {
                            console.warn(`[POIManager] Failed to migrate new badge for POI ${data.id}:`, error)
                        }
                    }
                    await this.ensurePersistedDisplaySettings(data)
                }
                if (!this.shouldLoadStartupPOI(data, {includeStarter, journey})) {
                    continue
                }

                const poi = new MapPOI(data)
                this.list.set(poi.id, poi)
                this.addToJourneyIndex(poi.id, poi)
                loaded.push(poi)
            }

            return loaded
        }
        catch (e) {
            console.error('[POIManager] Startup POI DB read error:', e)
            return []
        }
    }

    readAllFromDB = async ({ensureLocations = true} = {}) => {
        try {
            const keys = await lgs.db.lgs1920.keys(POIS_STORE)
            const rawList = await Promise.all(keys.map(k => lgs.db.lgs1920.get(k, POIS_STORE)))

            for (const data of rawList) {
                if (!data) {
                    continue
                }
                if (this.list.has(data.id)) {
                    continue
                }
                if (migrateNewPOIBadge(data)) {
                    try {
                        await this.persistToDatabase(new MapPOI(data))
                    }
                    catch (error) {
                        console.warn(`[POIManager] Failed to migrate new badge for POI ${data.id}:`, error)
                    }
                }
                await this.ensurePersistedDisplaySettings(data)
                const poi = new MapPOI(data)

                // Add to the Valtio list
                this.list.set(poi.id, poi)

                // CRITICAL: Force manual indexing because the subscription
                // may not fire during initial loading.
                this.addToJourneyIndex(poi.id, poi)
            }
            if (ensureLocations) {
                await this.ensureAllPOILocations()
            }
            return this.list
        }
        catch (e) {
            console.error('[POIManager] DB Read Error:', e)
            return false
        }
    }

    rebuildJourneyIndex = () => {
        this.#journeyIndex.clear()
        for (const [id, poi] of this.list.entries()) {
            this.addToJourneyIndex(id, poi)
        }
    }

    addToJourneyIndex(id, poi) {
        const parentValue = poi?.parent ?? null
        let indexKey = GLOBAL_PARENT

        if (parentValue !== null) {
            const journey = globalThis.lgs?.getJourneyByTrackSlug?.(parentValue)
            indexKey = journey?.slug ?? parentValue
        }

        if (!this.#journeyIndex.has(indexKey)) {
            this.#journeyIndex.set(indexKey, new Set())
        }
        this.#journeyIndex.get(indexKey).add(id)
    }

    removeFromJourneyIndex(id, poi) {
        const parentValue = poi?.parent ?? null
        let indexKey = GLOBAL_PARENT
        if (parentValue !== null) {
            const journey = globalThis.lgs?.getJourneyByTrackSlug?.(parentValue)
            indexKey = journey?.slug ?? parentValue
        }
        const set = this.#journeyIndex.get(indexKey)
        if (set) {
            set.delete(id)
            if (set.size === 0) {
                this.#journeyIndex.delete(indexKey)
            }
        }
    }


    clearRotatingPoiAnimation = async () => {
        const rotatingId = this.getRotatingPoiId()
        if (!rotatingId) {
            return
        }

        const rotatingPoi = lgs.stores.main.components.pois.list.get(rotatingId)
        if (rotatingPoi?.animated) {
            await this.updatePOI(rotatingId, {animated: false})
        }
    }

    getRotatingPoiId = () => {
        const target = lgs.stores.ui.mainUI.rotate.target
        if (!target || target.element !== CURRENT_POI) {
            return null
        }
        return target.slug ?? target.id ?? null
    }

    isPOIRotating = (poiId) => {
        if (!poiId) {
            return false
        }
        return __.ui.cameraManager.isRotating() && this.getRotatingPoiId() === poiId
    }

    focusPOI = async (poiId, options = {}) => {
        const point = this.list.get(poiId)
        if (!point) {
            return false
        }
        const target = focusablePOI(point)
        __.ui.sceneManager.focus(target, {
            target:  target,
            heading: lgs.settings.camera.heading,
            roll:    lgs.settings.camera.roll,
            range:   lgs.settings.camera.range,
            ...options,
        })
        return true
    }

    rotateAroundPOI = async (poiId) => {
        const point = this.list.get(poiId)
        if (!point) {
            return false
        }
        const rotationSettings = getOrbitSettings(point, 'rotation', lgs.stores.ui.mainUI.rotate)

        if (__.ui.cameraManager.isRotating()) {
            await this.stopRotationAndSync()
        }

        setOrbitStoreSettings(lgs.stores.ui.mainUI.rotate, rotationSettings)

        await this.focusPOI(poiId, {
            direction: rotationSettings.direction,
            infinite:   true,
            rpm:       rotationSettings.rpm,
            rotate:     true,
            flyingTime: 0,
        })
        await this.updatePOI(poiId, {animated: true})
        return true
    }

    toggleRotationAroundPOI = async (poiId) => {
        if (!poiId) {
            return false
        }
        if (this.isPOIRotating(poiId)) {
            await this.stopRotationAndSync()
            return false
        }
        return this.rotateAroundPOI(poiId)
    }

    stopRotationAndSync = async () => {
        const rotatingId = this.getRotatingPoiId()
        const panorama = lgs.stores.ui.mainUI.panorama
        const panoramaId = panorama.target?.slug ?? panorama.target?.id
        __.ui.cameraManager?.stopPanoramic?.()
        if (__.ui.cameraManager.isRotating()) {
            await __.ui.cameraManager.stopRotate()
        }
        if (panorama.active) {
            panorama.active = false
            panorama.target = false
        }

        if (rotatingId) {
            const rotatingPoi = this.list.get(rotatingId)
            if (rotatingPoi?.animated) {
                await this.updatePOI(rotatingId, {animated: false})
            }
        }
        if (panoramaId && panoramaId !== rotatingId) {
            const panoramicPoi = this.list.get(panoramaId)
            if (panoramicPoi?.animated) {
                await this.updatePOI(panoramaId, {animated: false})
            }
        }
    }

}
