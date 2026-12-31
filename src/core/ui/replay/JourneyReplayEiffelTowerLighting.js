/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayEiffelTowerLighting.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-31
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    Cartesian2, Cartesian3, Cartographic, Cartesian4, Color, Ellipsoid, Material, Matrix4,
    PointPrimitiveCollection, PolylineCollection, SceneTransforms, Transforms,
} from 'cesium'

/** Fixed Eiffel Tower longitude used by the Replay landmark light rig. */
export const EIFFEL_TOWER_LONGITUDE = 2.294481
/** Fixed Eiffel Tower latitude used by the Replay landmark light rig. */
export const EIFFEL_TOWER_LATITUDE = 48.85837
/** Approximate height above the ellipsoid at the Eiffel Tower's base in metres. */
export const EIFFEL_TOWER_GROUND_HEIGHT_METERS = 35
/** Approximate height of the Eiffel Tower's illuminated steel structure in metres. */
export const EIFFEL_TOWER_HEIGHT_METERS = 330
/** Warm orange used by the Eiffel Tower's permanent night illumination. */
export const EIFFEL_TOWER_ORANGE = Color.fromCssColorString('#ff9d28')
/** Warm white used by the Eiffel Tower's sparkling sections. */
export const EIFFEL_TOWER_SPARKLE = Color.fromCssColorString('#fff0bc')
/** Blue used by the Eiffel Tower's summit beacon. */
export const EIFFEL_TOWER_BLUE = Color.fromCssColorString('#3696ff')

const EIFFEL_TOWER_LEVELS = Object.freeze([
    {height: 0, halfWidth: 62.5},
    {height: 57, halfWidth: 34},
    {height: 116, halfWidth: 16},
    {height: 276, halfWidth: 5.5},
    {height: EIFFEL_TOWER_HEIGHT_METERS, halfWidth: 0.7},
])
const EIFFEL_TOWER_CORNERS = Object.freeze([
    Object.freeze([-1, -1]),
    Object.freeze([1, -1]),
    Object.freeze([1, 1]),
    Object.freeze([-1, 1]),
])
const EIFFEL_TOWER_PLATFORM_LEVELS = Object.freeze([1, 2, 3])
const EIFFEL_TOWER_TWINKLE_CYCLES = 13
const EIFFEL_TOWER_TWINKLE_PHASE_STEP = 0.61803398875
const EIFFEL_TOWER_BEACON_PHASE_CYCLES = 4
const EIFFEL_TOWER_BEAM_RANGE_METERS = 1800
const EIFFEL_TOWER_BEAM_RISE_METERS = 100
const OFFSCREEN_EIFFEL_BOUNDS = new Cartesian4(-2, -2, -1, -1)
const OFFSCREEN_BEAM_POINT = new Cartesian2(-2, -2)
const OFFSCREEN_EIFFEL_PROJECTION = Object.freeze({
    bounds: OFFSCREEN_EIFFEL_BOUNDS,
    beamStart: OFFSCREEN_BEAM_POINT,
    beamEnd: OFFSCREEN_BEAM_POINT,
    beamEnabled: false,
})

/** Own the geospatial orange tower lights, sparkling sections, and blue summit beacon. */
export class JourneyReplayEiffelTowerLighting {
    #scene
    #localToWorld
    #levelPositions = []
    #projectionPositions = []
    #topPosition = null
    #beaconPosition = null
    #beamEndPosition = null
    #polylines = null
    #points = null
    #sparkles = []
    #beacon = null
    #beam = null
    #visible = false
    #lastProgress = null
    #cachedFrameNumber = null
    #cachedProjection = null

    /** Create the Eiffel Tower light rig for one Cesium render target. */
    constructor(scene) {
        this.#scene = scene ?? null
        const baseCartographic = Cartographic.fromDegrees(EIFFEL_TOWER_LONGITUDE, EIFFEL_TOWER_LATITUDE)
        const terrainHeight = Number(scene?.globe?.getHeight?.(baseCartographic))
        const baseHeight = Number.isFinite(terrainHeight)
            ? terrainHeight
            : EIFFEL_TOWER_GROUND_HEIGHT_METERS
        const basePosition = Cartesian3.fromDegrees(
            EIFFEL_TOWER_LONGITUDE,
            EIFFEL_TOWER_LATITUDE,
            baseHeight,
        )
        this.#localToWorld = Transforms.eastNorthUpToFixedFrame(basePosition, Ellipsoid.WGS84, new Matrix4())
        this.#levelPositions = EIFFEL_TOWER_LEVELS.map(({height, halfWidth}) => EIFFEL_TOWER_CORNERS.map(
            ([eastSign, northSign]) => this.#worldPositionFromLocal(eastSign * halfWidth, northSign * halfWidth, height),
        ))
        this.#topPosition = this.#worldPositionFromLocal(0, 0, EIFFEL_TOWER_HEIGHT_METERS)
        this.#beaconPosition = this.#worldPositionFromLocal(0, 0, EIFFEL_TOWER_HEIGHT_METERS + 4)
        this.#projectionPositions = this.#levelPositions.flat().concat(this.#topPosition, this.#beaconPosition)
    }

    /** Show or hide the landmark lights and advance their deterministic Replay-time animation. */
    update = ({visible = false, progress = 0} = {}) => {
        const shouldShow = visible === true
        if (!shouldShow) {
            const wasVisible = this.#visible
            this.#visible = false
            if (this.#polylines) {
                this.#polylines.show = false
            }
            if (this.#points) {
                this.#points.show = false
            }
            this.#lastProgress = null
            if (wasVisible) {
                this.#invalidateBounds()
            }
            return false
        }

        if (!this.#ensureCollections()) {
            return false
        }

        const replayProgress = Number.isFinite(Number(progress))
            ? Math.min(1, Math.max(0, Number(progress)))
            : 0
        const progressChanged = replayProgress !== this.#lastProgress
        const visibilityChanged = !this.#visible
        this.#visible = true
        this.#polylines.show = true
        this.#points.show = true
        if (progressChanged) {
            this.#updateSparkles(replayProgress)
            this.#updateBeacon(replayProgress)
            this.#invalidateBounds()
        }
        this.#lastProgress = replayProgress
        if (visibilityChanged) {
            this.#invalidateBounds()
        }
        return true
    }

    /** Return whether the landmark lights are currently visible in this render target. */
    isVisible = () => this.#visible

    /** Return padded screen-space bounds for keeping the local lights bright after night grading. */
    screenBounds = () => this.screenProjection().bounds

    /** Project the tower bounds and rotating summit beam into the active scene buffer. */
    screenProjection = () => {
        if (!this.#visible) {
            return OFFSCREEN_EIFFEL_PROJECTION
        }

        const scene = this.#scene
        const frameNumber = scene?.frameState?.frameNumber
        const canvasWidth = Number(scene?.canvas?.width)
        const canvasHeight = Number(scene?.canvas?.height)
        if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight) || canvasWidth <= 0 || canvasHeight <= 0) {
            return OFFSCREEN_EIFFEL_PROJECTION
        }
        if (frameNumber !== undefined && frameNumber === this.#cachedFrameNumber && this.#cachedProjection) {
            return this.#cachedProjection
        }

        /** Project one world-space point into normalized Cesium drawing-buffer coordinates. */
        const projectPosition = position => {
            if (!position) {
                return null
            }
            const projected = SceneTransforms.worldToDrawingBufferCoordinates(scene, position, new Cartesian2())
            if (!projected || !Number.isFinite(projected.x) || !Number.isFinite(projected.y)) {
                return null
            }

            return new Cartesian2(
                projected.x / canvasWidth,
                1 - projected.y / canvasHeight,
            )
        }
        const coordinates = this.#projectionPositions.flatMap(position => {
            const projected = projectPosition(position)
            return projected ? [projected] : []
        })
        const beamStart = projectPosition(this.#beaconPosition)
        const beamEnd = projectPosition(this.#beamEndPosition)
        if (coordinates.length === 0) {
            this.#cachedFrameNumber = frameNumber
            this.#cachedProjection = {
                ...OFFSCREEN_EIFFEL_PROJECTION,
                beamStart: beamStart ?? OFFSCREEN_BEAM_POINT,
                beamEnd: beamEnd ?? OFFSCREEN_BEAM_POINT,
                beamEnabled: Boolean(beamStart && beamEnd),
            }
            return this.#cachedProjection
        }

        const paddingX = 7 / canvasWidth
        const paddingY = 7 / canvasHeight
        const bounds = new Cartesian4(
            Math.min(...coordinates.map(point => point.x)) - paddingX,
            Math.min(...coordinates.map(point => point.y)) - paddingY,
            Math.max(...coordinates.map(point => point.x)) + paddingX,
            Math.max(...coordinates.map(point => point.y)) + paddingY,
        )
        this.#cachedProjection = {
            bounds,
            beamStart: beamStart ?? OFFSCREEN_BEAM_POINT,
            beamEnd: beamEnd ?? OFFSCREEN_BEAM_POINT,
            beamEnabled: Boolean(beamStart && beamEnd),
        }
        this.#cachedFrameNumber = frameNumber
        return this.#cachedProjection
    }

    /** Remove both Cesium collections and release cached projection state. */
    clear = () => {
        this.#visible = false
        this.#removeCollection(this.#polylines)
        this.#removeCollection(this.#points)
        this.#polylines = null
        this.#points = null
        this.#sparkles = []
        this.#beacon = null
        this.#beam = null
        this.#beamEndPosition = null
        this.#lastProgress = null
        this.#invalidateBounds()
    }

    /** Transform one local east-north-up tower point into the fixed-world frame. */
    #worldPositionFromLocal = (east, north, up) => Matrix4.multiplyByPoint(
        this.#localToWorld,
        new Cartesian3(east, north, up),
        new Cartesian3(),
    )

    /** Add and populate the two primitive collections once for this render target. */
    #ensureCollections = () => {
        if (this.#polylines && this.#points) {
            return true
        }

        const primitives = this.#scene?.primitives
        if (typeof primitives?.add !== 'function') {
            return false
        }

        this.#polylines = primitives.add(new PolylineCollection())
        this.#points = primitives.add(new PointPrimitiveCollection())
        this.#buildTowerStructure()
        this.#buildSparklingSections()
        return true
    }

    /** Draw the glowing orange legs, platforms, braces, and summit mast. */
    #buildTowerStructure = () => {
        EIFFEL_TOWER_CORNERS.forEach((_corner, cornerIndex) => {
            this.#addGlowPolyline(this.#levelPositions.map(level => level[cornerIndex]), 3.2, 0.92)
        })

        EIFFEL_TOWER_PLATFORM_LEVELS.forEach(levelIndex => {
            const level = this.#levelPositions[levelIndex]
            EIFFEL_TOWER_CORNERS.forEach((_corner, cornerIndex) => {
                const nextCornerIndex = (cornerIndex + 1) % EIFFEL_TOWER_CORNERS.length
                this.#addGlowPolyline([level[cornerIndex], level[nextCornerIndex]], 2.6, 0.9)
            })
        })

        for (let levelIndex = 0; levelIndex < this.#levelPositions.length - 1; levelIndex += 1) {
            const lowerLevel = this.#levelPositions[levelIndex]
            const upperLevel = this.#levelPositions[levelIndex + 1]
            EIFFEL_TOWER_CORNERS.forEach((_corner, cornerIndex) => {
                const nextCornerIndex = (cornerIndex + 1) % EIFFEL_TOWER_CORNERS.length
                this.#addGlowPolyline([lowerLevel[cornerIndex], upperLevel[nextCornerIndex]], 1.8, 0.83)
                this.#addGlowPolyline([lowerLevel[nextCornerIndex], upperLevel[cornerIndex]], 1.8, 0.83)
            })
        }

        this.#addGlowPolyline([
            this.#topPosition,
            this.#worldPositionFromLocal(0, 0, EIFFEL_TOWER_HEIGHT_METERS + 4),
        ], 2.4, 0.95)
    }

    /** Add one orange Cesium glow line to the tower structure. */
    #addGlowPolyline = (positions, width, alpha) => {
        const material = Material.fromType(Material.PolylineGlowType, {
            color: EIFFEL_TOWER_ORANGE.withAlpha(alpha),
            glowPower: 0.2,
        })
        return this.#polylines.add({positions, width, material})
    }

    /** Add twinkling bulbs to alternating braces and the tower platforms. */
    #buildSparklingSections = () => {
        /** Add one warm light point and retain it for the deterministic pulse update. */
        const addSparkle = position => {
            const point = this.#points.add({
                position,
                pixelSize: 3.2,
                color: EIFFEL_TOWER_ORANGE.withAlpha(0.35),
                outlineColor: EIFFEL_TOWER_SPARKLE.withAlpha(0.3),
                outlineWidth: 0.8,
            })
            this.#sparkles.push(point)
        }

        EIFFEL_TOWER_PLATFORM_LEVELS.forEach(levelIndex => {
            this.#levelPositions[levelIndex].forEach(addSparkle)
        })

        for (let levelIndex = 0; levelIndex < this.#levelPositions.length - 1; levelIndex += 1) {
            const lowerLevel = this.#levelPositions[levelIndex]
            const upperLevel = this.#levelPositions[levelIndex + 1]
            EIFFEL_TOWER_CORNERS.forEach((_corner, cornerIndex) => {
                const nextCornerIndex = (cornerIndex + 1) % EIFFEL_TOWER_CORNERS.length
                addSparkle(Cartesian3.midpoint(lowerLevel[cornerIndex], upperLevel[nextCornerIndex], new Cartesian3()))
                addSparkle(Cartesian3.midpoint(lowerLevel[nextCornerIndex], upperLevel[cornerIndex], new Cartesian3()))
            })
        }

        this.#beacon = this.#points.add({
            position: this.#beaconPosition,
            pixelSize: 10,
            color: EIFFEL_TOWER_BLUE,
            outlineColor: EIFFEL_TOWER_SPARKLE,
            outlineWidth: 1.6,
        })
        const material = Material.fromType(Material.PolylineGlowType, {
            color: EIFFEL_TOWER_BLUE.withAlpha(0.82),
            glowPower: 0.24,
        })
        this.#beam = this.#polylines.add({
            positions: [this.#beaconPosition, this.#beaconPosition],
            width: 4.5,
            material,
        })
    }

    /** Animate warm twinkles from Replay progress without introducing a separate clock. */
    #updateSparkles = progress => {
        this.#sparkles.forEach((point, index) => {
            const phase = ((progress * EIFFEL_TOWER_TWINKLE_CYCLES)
                + (index * EIFFEL_TOWER_TWINKLE_PHASE_STEP)) % 1
            const pulse = Math.max(0, Math.sin(phase * Math.PI * 2)) ** 8
            const color = Color.lerp(EIFFEL_TOWER_ORANGE, EIFFEL_TOWER_SPARKLE, pulse * 0.85, new Color())
            point.color = color.withAlpha(0.2 + pulse * 0.8)
            point.pixelSize = 3.2 + pulse * 2.6
        })
    }

    /** Pulse the blue summit beacon in sync with the current Replay sample. */
    #updateBeacon = progress => {
        const phase = progress * EIFFEL_TOWER_BEACON_PHASE_CYCLES * Math.PI * 2
        const pulse = 0.5 + (0.5 * Math.sin(phase - Math.PI / 2))
        this.#beacon.color = EIFFEL_TOWER_BLUE.withAlpha(0.62 + pulse * 0.38)
        this.#beacon.pixelSize = 8 + pulse * 4
        const sweepAngle = progress * Math.PI * 2
        this.#beamEndPosition = this.#worldPositionFromLocal(
            Math.cos(sweepAngle) * EIFFEL_TOWER_BEAM_RANGE_METERS,
            Math.sin(sweepAngle) * EIFFEL_TOWER_BEAM_RANGE_METERS,
            EIFFEL_TOWER_HEIGHT_METERS + EIFFEL_TOWER_BEAM_RISE_METERS,
        )
        this.#beam.positions = [this.#beaconPosition, this.#beamEndPosition]
        this.#beam.material.uniforms.color = EIFFEL_TOWER_BLUE.withAlpha(0.64 + pulse * 0.34)
    }

    /** Remove one owned collection safely when its Cesium scene is being disposed. */
    #removeCollection = collection => {
        if (!collection) {
            return
        }

        try {
            this.#scene?.primitives?.remove?.(collection)
        }
        catch {
            // Scene disposal can destroy the primitive collection before light cleanup runs.
        }
    }

    /** Drop cached bounds after camera, visibility, or collection state changes. */
    #invalidateBounds = () => {
        this.#cachedFrameNumber = null
        this.#cachedProjection = null
    }
}
