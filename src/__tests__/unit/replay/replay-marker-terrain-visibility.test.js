/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-marker-terrain-visibility.test.js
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

import {Cartesian3, Math as CesiumMath} from 'cesium'
import {describe, expect, it, vi} from 'vitest'
import {TerrainUtils} from '@Utils/cesium/TerrainUtils'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from '@Core/ui/replay/JourneyReplayInternal'
import {cameraRecenterFrame} from '@Core/ui/replay/JourneyReplayCameraTransition'
import {REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {scanReplayMarkerTerrainVisibility} from '@Core/ui/replay/ReplayMarkerTerrainVisibility'

vi.mock('@Utils/cesium/TerrainUtils', () => ({TerrainUtils: {sampleTerrainHeights: vi.fn()}}))

/** Supply a route with a track break and deterministic nominal camera frames. */
const fixture = () => {
    const sampleAt = distance => ({longitude: distance / 1000, latitude: 0, progress: distance / 100})
    const samples = [sampleAt(0), sampleAt(50), {...sampleAt(50), latitude: 1}, sampleAt(100)]
    const atDistance = vi.fn(sampleAt)
    const sampler = {
        journey: {slug: 'route'},
        totalDistance: 100,
        samples,
        atDistance,
        segments: [
            {startIndex: 0, endIndex: 1, startDistance: 0, endDistance: 50},
            {startIndex: 2, endIndex: 3, startDistance: 50, endDistance: 100},
        ],
    }
    const scene = {terrainProvider: {}}
    const cameraViewForSample = vi.fn(({sample}) => ({sample}))
    const mode = {
        [JOURNEY_REPLAY_INTERNAL_STATE]: {sampler},
        [JOURNEY_REPLAY_INTERNAL_CALL]: {
            cesiumScene: () => scene,
            cameraViewForSample,
            cameraRecenterFrame: ({sample}) => ({
                destination: Cartesian3.fromDegrees(sample.longitude - 0.001, sample.latitude, 50),
                markerTarget: Cartesian3.fromDegrees(sample.longitude, sample.latitude, 0),
            }),
        },
    }
    return {mode, cameraViewForSample, samples, atDistance}
}

describe('Replay marker terrain visibility', () => {
    it('stops sampling the route at the first terrain obstruction', async () => {
        const {mode, cameraViewForSample, atDistance} = fixture()
        TerrainUtils.sampleTerrainHeights.mockReset()
            .mockImplementation(async positions => positions.map(position => ({...position, height: 0})))
            .mockImplementationOnce(async positions => positions.map(position => ({...position, height: 0})))
            .mockImplementationOnce(async positions => positions.map(position => ({...position, height: 80})))

        const result = await scanReplayMarkerTerrainVisibility(mode, {journeySlug: 'route'})

        expect(result.progress).toBe(0)
        expect(cameraViewForSample).toHaveBeenCalledTimes(1)
        expect(atDistance).not.toHaveBeenCalled()
        expect(TerrainUtils.sampleTerrainHeights).toHaveBeenCalledTimes(2)
    })

    it('covers both sides of track breaks and the arrival when terrain is clear', async () => {
        const {mode, cameraViewForSample, samples, atDistance} = fixture()
        TerrainUtils.sampleTerrainHeights.mockReset()
            .mockImplementation(async positions => positions.map(position => ({...position, height: 0})))

        expect(await scanReplayMarkerTerrainVisibility(mode, {journeySlug: 'route'})).toBeNull()

        expect(atDistance.mock.calls).toEqual([[25], [75]])
        const scanned = cameraViewForSample.mock.calls.map(([{sample}]) => sample)
        expect([scanned[0], scanned[2], scanned[3], scanned[5]]).toEqual(samples)
    })

    it('uses the sampled anchor elevation for ground-offset camera geometry', () => {
        const {mode, samples} = fixture()
        mode[JOURNEY_REPLAY_INTERNAL_CALL].cesiumViewer = () => ({})
        const [sample, anchor] = samples
        const frame = cameraRecenterFrame(mode, {
            sample,
            cameraAnchorSample: anchor,
            cameraSettings: {altitudeMode: REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET, altitude: 70},
            heading: 0,
            pitch: CesiumMath.toRadians(-45),
            sampledTerrainHeights: {marker: 100, anchor: 125},
        })

        expect(frame.currentHeight).toBe(195)
        expect(frame.target).toEqual(Cartesian3.fromDegrees(anchor.longitude, anchor.latitude, 125))
        expect(frame.markerTarget).toEqual(Cartesian3.fromDegrees(sample.longitude, sample.latitude, 100))
    })

    it('discards an obstruction if the settings change during terrain sampling', async () => {
        const {mode, cameraViewForSample} = fixture()
        const controller = new AbortController()
        TerrainUtils.sampleTerrainHeights.mockReset()
            .mockImplementationOnce(async positions => positions.map(position => ({...position, height: 0})))
            .mockImplementationOnce(async positions => {
                controller.abort()
                return positions.map(position => ({...position, height: 80}))
            })

        expect(await scanReplayMarkerTerrainVisibility(mode, {
            journeySlug: 'route', signal: controller.signal,
        })).toBeNull()
        expect(cameraViewForSample).toHaveBeenCalledTimes(1)
    })
})
