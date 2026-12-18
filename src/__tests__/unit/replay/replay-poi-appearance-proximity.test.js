/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-poi-appearance-proximity.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-29
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    isPOIInsideVideoCrop,
    syncNearbyPOIsForSample,
} from '@Core/ui/replay/JourneyReplaySessionPOIController'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from '@Core/ui/replay/JourneyReplayInternal'
import {Cartesian2, Cartesian3} from 'cesium'
import {afterEach, describe, expect, it, vi} from 'vitest'

/** Build a moving view whose zoom can contain either nearby POIs or the complete route. */
const createReplayView = ({
                            userMode,
                            height,
                            direction = 1,
                            distances = [2000, 50000, 90000],
                            poiType = 'poi',
                            poiPresentationWindows = null,
                            visibilityQualified = true,
                        }) => {
    const totalDistance = 100000
    const pois = distances.map(distance => ({
        id: `poi-${distance}`,
        type: poiType,
        expanded: false,
        replay: {animated: true, displayDurationSeconds: 2},
    }))
    const entries = pois.map((poi, index) => ({poi, projectedAbscissa: distances[index]}))
    const points = new Map(pois.map(poi => [poi.id, poi]))
    const replay = {userMode, direction, totalDistance, animatedPOIIds: []}
    if (poiPresentationWindows) {
        replay.poiPlaybackProfile = {
            visibilityQualificationAttempted: true,
            visibilityQualified,
            poiPresentationWindows,
        }
        replay.poiVisibilityQualifiedPassages = Object.fromEntries(poiPresentationWindows.map(window => [
            window.poiId,
            {[window.passageIndex]: true},
        ]))
    }
    let markerDistance = 0
    const viewer = {
        canvas: {clientWidth: 800, clientHeight: 600},
        scene: {
            worldToWindowCoordinates: position => ({
                x: 400 + (position.x - markerDistance) * 100 / height,
                y: 300,
            }),
        },
    }
    vi.stubGlobal('lgs', {
        settings: {ui: {replay: {
            userMode,
            basic: {poiVisibilityMode: 'no', animatePoisDuringJourneyReplay: true, poiAnimationDurationSeconds: 2},
            hideAllPoisDuringJourneyReplay: true,
            animateAllPoisDuringJourneyReplay: true,
        }}},
        stores: {replay, main: {components: {pois: {list: points}}}},
        viewer,
    })
    const mode = {
        [JOURNEY_REPLAY_INTERNAL_STATE]: {
            sortedNearbyPois: entries,
            sampler: {totalDistance},
            controller: {duration: 10, direction},
            replayPoiTriggered: new Set(),
        },
        [JOURNEY_REPLAY_INTERNAL_CALL]: {
            cesiumViewer: () => viewer,
            poiEntities: poi => [{position: {x: distances[pois.indexOf(poi)], y: 0, z: 0}}],
            videoCropRect: () => ({left: 100, top: 100, width: 600, height: 400}),
            updatePOIExpandedState: async (id, expanded) => {points.get(id).expanded = expanded},
            applyJourneyReplayPOIVisibility: vi.fn(),
        },
    }

    /** Apply one canonical route sample and return the POIs whose animations own visibility. */
    const step = async progress => {
        markerDistance = progress * totalDistance
        await syncNearbyPOIsForSample(mode, {progress, distanceFromStart: markerDistance})
        return [...replay.animatedPOIIds]
    }
    return {step, replay}
}

afterEach(() => vi.unstubAllGlobals())

describe('Replay POI appearance proximity', () => {
    it('synchronizes nearby POIs when no presentation windows were prepared', async () => {
        const {step} = createReplayView({userMode: 'expert', height: 1000, distances: [50000]})

        await expect(step(0.5)).resolves.toEqual(['poi-50000'])
    })

    it('synchronizes a departure POI when no presentation windows were prepared', async () => {
        const {step} = createReplayView({userMode: 'expert', height: 1000, distances: [0], poiType: 'start'})

        await expect(step(0)).resolves.toEqual(['poi-0'])
    })

    it('animates the eligible POI when it overlaps a non-animated POI', async () => {
        const hiddenPOI = {
            id: 'hidden-overlap',
            type: 'poi',
            expanded: false,
            replay: {animated: false, visible: true},
        }
        const animatedPOI = {
            id: 'animated-overlap',
            type: 'poi',
            expanded: false,
            replay: {animated: true, visible: true},
        }
        const poiList = new Map([
            [hiddenPOI.id, hiddenPOI],
            [animatedPOI.id, animatedPOI],
        ])
        const replay = {userMode: 'basic', direction: 1, totalDistance: 100000, animatedPOIIds: []}
        const viewer = {
            canvas: {clientWidth: 800, clientHeight: 600},
            scene: {worldToWindowCoordinates: () => ({x: 400, y: 300})},
        }
        const entries = [hiddenPOI, animatedPOI].map(poi => ({poi, projectedAbscissa: 50000}))
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: {
                sortedNearbyPois: entries,
                replayPOIAppearanceState: new Map(),
                replayPoiTriggered: new Set(),
                sampler: {totalDistance: 100000},
                controller: {duration: 10, direction: 1},
            },
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                cesiumViewer: () => viewer,
                poiEntities: () => [{position: {x: 0, y: 0, z: 0}}],
                videoCropRect: () => ({left: 100, top: 100, width: 600, height: 400}),
                updatePOIExpandedState: async (poiId, expanded) => {
                    poiList.get(poiId).expanded = expanded
                },
                applyJourneyReplayPOIVisibility: vi.fn(),
            },
        }
        vi.stubGlobal('lgs', {
            settings: {ui: {replay: {
                userMode: 'basic',
                basic: {
                    poiVisibilityMode: 'no',
                    animatePoisDuringJourneyReplay: true,
                    poiAnimationDurationSeconds: 2,
                },
            }}},
            stores: {replay, main: {components: {pois: {list: poiList}}}},
            viewer,
        })

        await syncNearbyPOIsForSample(mode, {progress: 0.5, distanceFromStart: 50000})

        expect(replay.animatedPOIIds).toEqual(['animated-overlap'])
        expect(hiddenPOI.expanded).toBe(false)
        expect(animatedPOI.expanded).toBe(true)
    })

    it.each(['basic', 'expert'].flatMap(userMode => [1000, 1000000].map(height => ({userMode, height}))))(
        'opens only POIs near the current passage in $userMode at height $height',
        async ({userMode, height}) => {
            const {step} = createReplayView({userMode, height})

            expect(await step(0)).toEqual(['poi-2000'])
            expect(await step(0.02)).toEqual(['poi-2000'])
            expect(await step(0.3)).toEqual([])
            expect(await step(0.5)).toEqual(['poi-50000'])
            expect(await step(0.7)).toEqual([])
            expect(await step(0.9)).toEqual(['poi-90000'])
        },
    )

    it('waits for crop entry after the approach window starts in a close view', async () => {
        const {step} = createReplayView({userMode: 'basic', height: 1000, distances: [50000]})

        expect(await step(0.4)).toEqual([])
        expect(await step(0.5)).toEqual(['poi-50000'])
    })

    it('starts the POI display on terrain reveal and keeps it through its extended slowdown window', async () => {
        const {step} = createReplayView({
            userMode: 'basic',
            height: 1000,
            distances: [50000],
            visibilityQualified: false,
            poiPresentationWindows: [{
                poiId: 'poi-50000',
                passageIndex: 0,
                routeStartMillis: 5500,
                routeEndMillis: 8000,
            }],
        })

        expect(await step(0.5)).toEqual([])
        expect(await step(0.55)).toEqual(['poi-50000'])
        expect(await step(0.79)).toEqual(['poi-50000'])
        expect(await step(0.8)).toEqual([])
    })

    it('rejects a crop-visible POI when loaded terrain intersects its anchor ray', () => {
        const canvas = {clientWidth: 800, clientHeight: 600}
        const terrainHit = Cartesian3.fromDegrees(0, 0, 500)
        const camera = {
            positionWC: Cartesian3.fromDegrees(0, 0, 1000),
            directionWC: new Cartesian3(-1, 0, 0),
            getPickRay: vi.fn(() => ({})),
        }
        const scene = {
            camera,
            canvas,
            globe: {
                getHeight: () => 0,
                pick: () => terrainHit,
            },
            cartesianToCanvasCoordinates: () => new Cartesian2(400, 300),
            worldToWindowCoordinates: () => new Cartesian2(400, 300),
        }
        const viewer = {camera, canvas, scene}
        const poi = {id: 'terrain-hidden', longitude: 0, latitude: 0}
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                cesiumViewer: () => viewer,
                poiEntities: () => [{position: Cartesian3.fromDegrees(0, 0, 0)}],
                videoCropRect: () => ({left: 100, top: 100, width: 600, height: 400}),
            },
        }
        vi.stubGlobal('lgs', {viewer})

        expect(isPOIInsideVideoCrop(mode, poi)).toBe(false)
        scene.globe.pick = () => null
        expect(isPOIInsideVideoCrop(mode, poi)).toBeNull()
        expect(camera.getPickRay).toHaveBeenCalledTimes(2)
    })

    it.each(['basic', 'expert'])('expires a POI display after its passage during reverse %s playback', async userMode => {
        const {step} = createReplayView({userMode, height: 1000000, direction: -1, distances: [80000]})

        expect(await step(0.85)).toEqual(['poi-80000'])
        expect(await step(0.8)).toEqual(['poi-80000'])
        expect(await step(0.59)).toEqual([])
    })
})
