/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayMarkerTerrainVisibility.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-11
 * Last modified: 2026-12-11
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cartesian3, Cartographic, EllipsoidTerrainProvider} from 'cesium'
import {TerrainUtils} from '@Utils/cesium/TerrainUtils'
import {cameraMotionAtProgress} from './JourneyReplayCameraGuide'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from './JourneyReplayInternal'
import {normalizeJourneyReplayCamera, normalizeJourneyReplayMarker} from './JourneyReplayProgressionStyle'

const ROUTE_SAMPLE_SPACING_METERS = 25
const MAX_ROUTE_INTERVALS = 2000
const SIGHTLINE_SAMPLE_SPACING_METERS = 20
const MAX_SIGHTLINE_INTERVALS = 128
const TERRAIN_HEIGHT_TOLERANCE_METERS = 1

/** Test the straight camera-to-marker segment against terrain sampled outside the viewport. */
const terrainObstructsFrame = async (frame, provider) => {
    const {destination, markerTarget} = frame
    const distance = Cartesian3.distance(destination, markerTarget)
    const intervals = Math.max(2, Math.min(MAX_SIGHTLINE_INTERVALS, Math.ceil(distance / SIGHTLINE_SAMPLE_SPACING_METERS)))
    const positions = []
    const lineHeights = []
    // Include the camera origin, but exclude the ground-clamped marker itself.
    for (let index = 0; index < intervals; index += 1) {
        const point = Cartesian3.lerp(destination, markerTarget, index / intervals, new Cartesian3())
        const position = Cartographic.fromCartesian(point)
        if (position) {
            positions.push(position)
            lineHeights.push(position.height)
        }
    }
    const heights = await TerrainUtils.sampleTerrainHeights(positions, {provider})
    return heights.some(({height}, index) =>
        Number.isFinite(height) && height > lineHeights[index] + TERRAIN_HEIGHT_TOLERANCE_METERS,
    )
}

/** Return the first route sample whose marker is hidden for the nominal Replay pose. */
export const scanReplayMarkerTerrainVisibility = async (mode, {journeySlug, camera, marker, signal} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const sampler = state.sampler
    const scene = call.cesiumScene()
    const provider = scene?.terrainProvider
    if (!sampler || sampler.journey?.slug !== journeySlug || !provider || provider instanceof EllipsoidTerrainProvider) {
        return null
    }

    const cameraSettings = normalizeJourneyReplayCamera(camera)
    const markerSettings = normalizeJourneyReplayMarker(marker)
    const spacing = Math.max(ROUTE_SAMPLE_SPACING_METERS, sampler.totalDistance / MAX_ROUTE_INTERVALS)
    /** Reject results from a superseded scan, sampler or terrain provider. */
    const isCurrent = () => !signal?.aborted && sampler === state.sampler && scene.terrainProvider === provider

    /** Evaluate one nominal pose without moving the live camera. */
    const isHidden = async sample => {
        const progress = sample.progress
        const motion = cameraMotionAtProgress(mode, {sample, progress, cameraSettings})
        const view = call.cameraViewForSample({
            sample,
            progress,
            source: 'preparation',
            cameraSettings,
            markerSettings,
            cameraAnchorSample: motion?.cameraAnchorAdjusted ? motion.sample : null,
            axisHeading: motion?.heading ?? null,
        })
        if (!view) return false

        const anchor = view.cameraAnchorSample ?? view.sample
        const positions = [Cartographic.fromDegrees(view.sample.longitude, view.sample.latitude)]
        if (anchor !== view.sample) {
            positions.push(Cartographic.fromDegrees(anchor.longitude, anchor.latitude))
        }
        const heights = await TerrainUtils.sampleTerrainHeights(positions, {provider})
        if (!isCurrent()) return false
        const markerHeight = heights[0]?.height
        const anchorHeight = heights.at(-1)?.height
        if (!Number.isFinite(markerHeight) || !Number.isFinite(anchorHeight)) return false

        const frame = call.cameraRecenterFrame({
            ...view,
            sampledTerrainHeights: {marker: markerHeight, anchor: anchorHeight},
        })
        return Boolean(frame && await terrainObstructsFrame(frame, provider) && isCurrent())
    }

    for (const {startIndex, endIndex, startDistance, endDistance} of sampler.segments) {
        const intervals = Math.max(1, Math.ceil((endDistance - startDistance) / spacing))
        for (let index = 0; index <= intervals; index += 1) {
            if (!isCurrent()) return null
            // Use stored endpoints so adjacent tracks can share a cumulative distance.
            const sample = index === 0 ? sampler.samples[startIndex]
                : index === intervals ? sampler.samples[endIndex]
                : sampler.atDistance(startDistance + (endDistance - startDistance) * index / intervals)
            if (sample && await isHidden(sample)) return sample
            if (startIndex === endIndex) break
        }
    }
    return null
}
