/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-poi-light-sweep.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-02
 * Last modified: 2027-01-02
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {resolveReplayPOILightSweep} from '@Core/ui/replay/ReplayPOILightSweep'
import {describe, expect, it} from 'vitest'

/** Create one active crawl passage with a stable POI and Replay time window. */
const makeReplayState = ({expanded = true, direction = 1, segments = null} = {}) => {
    const poi = {id: 'poi-light-stop', type: 'poi', expanded}
    return {
        direction,
        animatedPOIIds: [poi.id],
        nearbyPois: [{poi, projectedAbscissa: 500}],
        poiPlaybackProfile: {
            routeDurationMillis: 10000,
            poiPresentationWindows: [{
                poiId: poi.id,
                passageIndex: 0,
                routeStartMillis: 4000,
                routeEndMillis: 6000,
            }],
            segments: segments ?? [{
                poiCrawl: true,
                playbackStartMillis: 4800,
                playbackEndMillis: 5800,
            }],
        },
    }
}

describe('resolveReplayPOILightSweep', () => {
    it('sweeps one expanded POI once across its canonical crawl stop', () => {
        const replay = makeReplayState()
        const result = resolveReplayPOILightSweep({
            sample: {progress: 0.5, distanceFromStart: 500},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5300},
            replay,
        })

        expect(result).toMatchObject({
            poiId: 'poi-light-stop',
            expanded: true,
            progress: 0.5,
            passageIndex: 0,
        })
        expect([-1, 1]).toContain(result.direction)
    })

    it('keeps the presentation direction stable across frames in the same stop', () => {
        const replay = makeReplayState()
        const firstFrame = resolveReplayPOILightSweep({
            sample: {progress: 0.49, distanceFromStart: 490},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5000},
            replay,
        })
        const secondFrame = resolveReplayPOILightSweep({
            sample: {progress: 0.51, distanceFromStart: 510},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5600},
            replay,
        })

        expect(firstFrame?.direction).toBe(secondFrame?.direction)
        expect(firstFrame?.presentationKey).toBe(secondFrame?.presentationKey)
    })

    it('keeps preview and export directions stable without an explicit passage window', () => {
        const replay = makeReplayState()
        replay.poiPlaybackProfile.poiPresentationWindows = []
        const previewFrame = resolveReplayPOILightSweep({
            sample: {progress: 0.49, distanceFromStart: 490},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5000},
            replay,
        })
        const exportFrame = resolveReplayPOILightSweep({
            sample: {progress: 0.51, distanceFromStart: 510},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5600},
            replay: structuredClone(replay),
        })

        expect(previewFrame?.direction).toBe(exportFrame?.direction)
        expect(previewFrame?.presentationKey).toBe(exportFrame?.presentationKey)
    })

    it('keeps one pass across adjacent crawl subsegments', () => {
        const replay = makeReplayState({segments: [
            {poiCrawl: true, playbackStartMillis: 4800, playbackEndMillis: 5000},
            {poiCrawl: true, playbackStartMillis: 5000, playbackEndMillis: 5200},
        ]})
        const result = resolveReplayPOILightSweep({
            sample: {progress: 0.5, distanceFromStart: 500},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5100},
            replay,
        })

        expect(result?.progress).toBeCloseTo(0.75)
    })

    it('lights a collapsed icon without sweeping it during the stop', () => {
        const replay = makeReplayState({expanded: false})
        const result = resolveReplayPOILightSweep({
            sample: {progress: 0.5, distanceFromStart: 500},
            phase: {poiCameraFreeze: true, routeLocalMillis: 5300},
            replay,
        })

        expect(result).toMatchObject({poiId: 'poi-light-stop', expanded: false, progress: 0.5})
    })

    it('maps an endpoint hold to one complete sweep over that pause', () => {
        const poi = {id: 'poi-start', type: 'start', expanded: true}
        const replay = {
            direction: 1,
            animatedPOIIds: [poi.id],
            nearbyPois: [{poi}],
        }
        const result = resolveReplayPOILightSweep({
            phase: {
                endpointPause: 'start',
                localMillis: 400,
                startPOIPauseMillis: 1000,
                routeDurationMillis: 10000,
            },
            replay,
        })

        expect(result).toMatchObject({poiId: 'poi-start', expanded: true, progress: 0.4})
    })

    it('matches the opposite endpoint when Replay runs in reverse', () => {
        const poi = {id: 'poi-stop', type: 'stop', expanded: false}
        const result = resolveReplayPOILightSweep({
            phase: {
                endpointPause: 'start',
                localMillis: 400,
                startPOIPauseMillis: 1000,
                routeDurationMillis: 10000,
            },
            replay: {direction: -1, animatedPOIIds: [poi.id], nearbyPois: [{poi}]},
        })

        expect(result).toMatchObject({poiId: 'poi-stop', expanded: false, progress: 0.4})
    })

    it('does not light a POI outside the canonical stop window', () => {
        const result = resolveReplayPOILightSweep({
            sample: {progress: 0.5, distanceFromStart: 500},
            phase: {poiCameraFreeze: false, routeLocalMillis: 5300},
            replay: makeReplayState(),
        })

        expect(result).toBeNull()
    })
})
