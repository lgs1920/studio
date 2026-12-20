/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-scene-tile-readiness.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-17
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    areReplaySceneTilesReady,
    createReplaySceneTileReadinessCoordinator,
    describeReplaySceneTileReadiness,
    normalizeReplaySceneTileReadinessOptions,
    prepareReplaySceneTileCache,
    prepareReplaySceneTilesForCapture,
    resolveReplayTileSpeedLevel,
    waitForReplaySceneTilesReady,
} from '@Core/ui/replay/ReplaySceneTileReadiness'
import { describe, expect, it, vi } from 'vitest'

/**
 * Create a small Cesium Event-compatible test double.
 *
 * @returns {object} Event test double.
 */
const createEvent = () => {
    const listeners = new Set()
    return {
        addEventListener: listener => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        emit: (...args) => listeners.forEach(listener => listener(...args)),
        /** Return the number of active event subscriptions. */
        listenerCount: () => listeners.size,
    }
}

/**
 * Create a collection compatible with Cesium's get/length API.
 *
 * @param {Array<object>} values - Collection values.
 * @returns {object} Collection test double.
 */
const createCollection = values => ({
    length: values.length,
    get: index => values[index],
})

describe('ReplaySceneTileReadiness', () => {
    it('advances pending tiles without the default viewer loop and releases polling resources', async () => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const progress = createEvent()
        const scene = {
            globe: {tilesLoaded: false, tileLoadProgressEvent: progress},
            primitives: createCollection([]),
            postRender,
            requestRender: vi.fn(),
        }
        const renderNow = vi.fn(() => {
            scene.globe.tilesLoaded = true
            postRender.emit()
        })
        try {
            const pending = prepareReplaySceneTilesForCapture({scene, maxMillis: 200, renderNow})
            await vi.advanceTimersByTimeAsync(31)
            expect(renderNow).not.toHaveBeenCalled()
            await vi.advanceTimersByTimeAsync(1)
            await vi.advanceTimersByTimeAsync(1)
            await expect(pending).resolves.toBe(true)
            expect(renderNow).toHaveBeenCalledTimes(2)
            expect(postRender.listenerCount()).toBe(0)
            expect(progress.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('cancels a pending manual tile render without drawing or retaining timers', async () => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const scene = {globe: {tilesLoaded: false}, primitives: createCollection([]), postRender, requestRender: vi.fn()}
        const renderNow = vi.fn()
        const abortController = new AbortController()
        try {
            const pending = prepareReplaySceneTilesForCapture({scene, maxMillis: 200, renderNow, signal: abortController.signal})
            const rejection = expect(pending).rejects.toMatchObject({name: 'AbortError'})
            abortController.abort()
            await rejection
            await vi.advanceTimersByTimeAsync(32)
            expect(renderNow).not.toHaveBeenCalled()
            expect(postRender.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('normalizes readiness runtime options and keeps the policy bounded', () => {
        expect(normalizeReplaySceneTileReadinessOptions({
                                                            enabled: false,
                                                            policy: 'invalid',
                                                            movingTimeoutMs: 99999,
                                                        })).toMatchObject({
                                                                                 enabled: false,
                                                                                 policy: 'adaptive',
                                                                                 movingTimeoutMs: 5000,
                                                                             })
    })

    it('resolves deterministic camera motion levels from replay progress', () => {
        const previousFrame = {frameTimeMs: 0, progress: 0}
        expect(resolveReplayTileSpeedLevel({
                                               previousFrame,
                                               frame: {frameTimeMs: 1000, progress: 0.01},
                                           })).toBe('slow')
        expect(resolveReplayTileSpeedLevel({
                                               previousFrame,
                                               frame: {frameTimeMs: 1000, progress: 0.1},
                                           })).toBe('fast')
        expect(resolveReplayTileSpeedLevel({
                                               previousFrame,
                                               frame: {frameTimeMs: 1000, progress: 0.2},
                                           })).toBe('jump')
    })

    it('bypasses the tile wait when readiness is disabled', async () => {
        const scene = {
            globe: {tilesLoaded: false},
            primitives: createCollection([]),
            requestRender: vi.fn(),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {enabled: false})

        await expect(coordinator.prepareForCapture({maxMillis: 1})).resolves.toBe(true)
        expect(scene.requestRender).not.toHaveBeenCalled()
        coordinator.dispose()
    })

    it('retains the globe tile cache during export capture and restores it afterwards', () => {
        const scene = {
            globe: {
                tileCacheSize: 100,
            },
        }

        const restore = prepareReplaySceneTileCache(scene, 512)

        expect(scene.globe.tileCacheSize).toBe(512)
        restore?.()
        expect(scene.globe.tileCacheSize).toBe(100)
    })

    it('prepares the current view without changing the camera', async () => {
        const postRender = createEvent()
        const tileset = {
            cullRequestsWhileMoving:  true,
            foveatedScreenSpaceError: true,
            foveatedTimeDelay:        0.2,
            show:                     true,
            tilesLoaded:              true,
        }
        let warmupSettings = null
        const scene = {
            globe: {
                tilesLoaded: true,
            },
            postRender,
            primitives: createCollection([tileset]),
            requestRender: vi.fn(() => {
                warmupSettings = {
                    cullRequestsWhileMoving:  tileset.cullRequestsWhileMoving,
                    foveatedScreenSpaceError: tileset.foveatedScreenSpaceError,
                    foveatedTimeDelay:        tileset.foveatedTimeDelay,
                }
                postRender.emit(scene)
            }),
        }

        await expect(prepareReplaySceneTilesForCapture({
            scene,
            maxMillis: 200,
        })).resolves.toBe(true)

        expect(warmupSettings).toEqual({
            cullRequestsWhileMoving:  false,
            foveatedScreenSpaceError: false,
            foveatedTimeDelay:        0,
        })
        expect(tileset.cullRequestsWhileMoving).toBe(true)
        expect(tileset.foveatedScreenSpaceError).toBe(true)
        expect(tileset.foveatedTimeDelay).toBe(0.2)
        expect(scene.requestRender).toHaveBeenCalled()
    })

    it('uses the asynchronous request-render path for a ready scene', async () => {
        const postRender = createEvent()
        const scene = {
            globe: {tilesLoaded: true},
            postRender,
            primitives: createCollection([]),
            requestRenderMode: true,
            render: vi.fn(),
            requestRender: vi.fn(() => postRender.emit(scene)),
        }

        await expect(waitForReplaySceneTilesReady({scene, maxMillis: 200})).resolves.toBe(true)
        expect(scene.render).not.toHaveBeenCalled()
        expect(scene.requestRender).toHaveBeenCalledOnce()
    })

    it('keeps pending tile waits asynchronous when ready views use direct rendering', async () => {
        const postRender = createEvent()
        const tileLoadProgressEvent = createEvent()
        const scene = {
            globe: {tilesLoaded: false, tileLoadProgressEvent},
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(),
        }
        const renderNow = vi.fn(() => postRender.emit(scene))
        let completed = false
        const readiness = waitForReplaySceneTilesReady({scene, maxMillis: 200, renderNow})
            .then(ready => {
                completed = true
                return ready
            })

        expect(completed).toBe(false)
        expect(renderNow).not.toHaveBeenCalled()
        scene.globe.tilesLoaded = true
        tileLoadProgressEvent.emit(0)

        await expect(readiness).resolves.toBe(true)
        expect(renderNow).toHaveBeenCalledOnce()
        expect(postRender.listenerCount()).toBe(0)
        expect(tileLoadProgressEvent.listenerCount()).toBe(0)
    })

    it('cleans up ready-view listeners and timers when direct rendering fails', async () => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const scene = {
            globe: {tilesLoaded: true},
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(),
        }
        const error = new Error('Scene render failed')

        try {
            await expect(waitForReplaySceneTilesReady({
                scene,
                maxMillis: 200,
                renderNow: () => { throw error },
            })).rejects.toBe(error)
            expect(postRender.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('waits for 2D imagery readiness and a rendered frame', async () => {
        const tileLoadProgressEvent = createEvent()
        const postRender = createEvent()
        const scene = {
            globe: {
                tilesLoaded: false,
                tileLoadProgressEvent,
            },
            postRender,
            requestRender: vi.fn(),
            primitives: createCollection([]),
        }

        const readiness = waitForReplaySceneTilesReady({scene, maxMillis: 200})
        await Promise.resolve()

        scene.globe.tilesLoaded = true
        tileLoadProgressEvent.emit(0)
        postRender.emit(scene)

        await expect(readiness).resolves.toBe(true)
        expect(scene.requestRender).toHaveBeenCalled()
    })

    it('waits for visible 3D tilesets before completing', async () => {
        const allTilesLoaded = createEvent()
        const postRender = createEvent()
        const tileset = {
            show: true,
            tilesLoaded: false,
            allTilesLoaded,
            loadProgress: createEvent(),
            tileFailed: createEvent(),
        }
        const scene = {
            globe: {tilesLoaded: true},
            postRender,
            requestRender: vi.fn(),
            primitives: createCollection([tileset]),
        }

        expect(areReplaySceneTilesReady(scene)).toBe(false)
        const readiness = waitForReplaySceneTilesReady({scene, maxMillis: 200})
        await Promise.resolve()

        tileset.tilesLoaded = true
        allTilesLoaded.emit(tileset)
        postRender.emit(scene)

        await expect(readiness).resolves.toBe(true)
    })

    it('checks only tilesets owned by the scene being captured', () => {
        const previousLgs = globalThis.lgs
        const visibleTileset = {show: true, tilesLoaded: true}
        const interactiveTileset = {show: true, tilesLoaded: false}
        globalThis.lgs = {base3dTileset: interactiveTileset}

        try {
            const isolatedScene = {
                globe: {tilesLoaded: true},
                primitives: createCollection([visibleTileset]),
            }

            expect(areReplaySceneTilesReady(isolatedScene)).toBe(true)

            visibleTileset.tilesLoaded = false
            expect(areReplaySceneTilesReady(isolatedScene)).toBe(false)
        }
        finally {
            globalThis.lgs = previousLgs
        }
    })

    it('describes pending queues in the scene being captured without exposing provider URLs', () => {
        const previousLgs = globalThis.lgs
        class Cesium3DTileset {}
        const pendingTileset = Object.assign(new Cesium3DTileset(), {
            show: true,
            tilesLoaded: false,
            maximumScreenSpaceError: 2,
            url: 'https://tiles.example.test/secret-token/tileset.json',
        })
        globalThis.lgs = {base3dTileset: {show: true, tilesLoaded: false}}

        try {
            const scene = {
                globe: {tilesLoaded: true},
                primitives: createCollection([pendingTileset]),
            }

            expect(describeReplaySceneTileReadiness(scene)).toBe(
                'Readiness detail: terrain/imagery tile queue ready; '
                + '1 visible 3D Tileset(s) still pending: Cesium3DTileset (SSE 2).',
            )
        }
        finally {
            globalThis.lgs = previousLgs
        }
    })

    it('ignores hidden 3D tilesets', async () => {
        const scene = {
            globe: {tilesLoaded: true},
            primitives: createCollection([{show: false, tilesLoaded: false}]),
        }

        await expect(waitForReplaySceneTilesReady({scene, maxMillis: 50})).resolves.toBe(true)
    })

    it('ignores the globe load queue when the globe is hidden behind a 3D base', async () => {
        const scene = {
            globe: {show: false, tilesLoaded: false},
            primitives: createCollection([]),
        }

        await expect(waitForReplaySceneTilesReady({scene, maxMillis: 50})).resolves.toBe(true)
    })

    it('fails fast when a 3D tile reports a loading error', async () => {
        const tileFailed = createEvent()
        const tileset = {
            show: true,
            tilesLoaded: false,
            allTilesLoaded: createEvent(),
            loadProgress: createEvent(),
            tileFailed,
        }
        const scene = {
            globe: {tilesLoaded: true},
            postRender: createEvent(),
            requestRender: vi.fn(),
            primitives: createCollection([tileset]),
        }

        const readiness = waitForReplaySceneTilesReady({scene, maxMillis: 200})
        await Promise.resolve()
        tileFailed.emit({url: 'https://example.test/tile.b3dm', message: 'Network error'})

        await expect(readiness).rejects.toThrow('3D tiles')
    })

    it('returns false on timeout so the exporter can reject an incomplete frame', async () => {
        const scene = {
            globe: {tilesLoaded: false},
            tileLoadProgressEvent: createEvent(),
            postRender: createEvent(),
            requestRender: vi.fn(),
            primitives: createCollection([]),
        }

        await expect(waitForReplaySceneTilesReady({scene, maxMillis: 10})).resolves.toBe(false)
    })

    it('skips the tile wait for a new footprint when its render starts no new tile work', async () => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const scene = {
            globe: {tilesLoaded: true, tileLoadProgressEvent: createEvent()},
            mode: 3,
            camera: {
                positionWC: {x: 1000, y: 2000, z: 3000},
                directionWC: {x: 0, y: 0, z: -1},
                upWC: {x: 0, y: 1, z: 0},
                frustum: {fov: 1, near: 1, far: 100000},
            },
            drawingBufferWidth: 640,
            drawingBufferHeight: 360,
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(() => postRender.emit(scene)),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {
            policy: 'strict',
            requirePostRender: true,
            knownFootprintRenderTimeoutMs: 10,
        })

        try {
            const firstFrame = coordinator.prepareForCapture({maxMillis: 20})
            await vi.advanceTimersByTimeAsync(0)
            await expect(firstFrame).resolves.toBe(true)

            scene.camera.positionWC.x += 100
            scene.globe.tilesLoaded = false
            const nextFrame = coordinator.prepareForCapture({maxMillis: 20})
            await vi.advanceTimersByTimeAsync(0)

            await expect(nextFrame).resolves.toBe(true)
            expect(scene.requestRender).toHaveBeenCalledTimes(2)
            expect(postRender.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            coordinator.dispose()
            vi.useRealTimers()
        }
    })

    it('waits when a new footprint starts tile work, then skips a later idle footprint', async () => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const tileLoadProgressEvent = createEvent()
        let startTileWorkOnNextRender = false
        let renderPostRenderOnNextRequest = true
        const scene = {
            globe: {tilesLoaded: true, tileLoadProgressEvent},
            mode: 3,
            camera: {
                positionWC: {x: 1000, y: 2000, z: 3000},
                directionWC: {x: 0, y: 0, z: -1},
                upWC: {x: 0, y: 1, z: 0},
                frustum: {fov: 1, near: 1, far: 100000},
            },
            drawingBufferWidth: 640,
            drawingBufferHeight: 360,
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(() => {
                if (startTileWorkOnNextRender) {
                    startTileWorkOnNextRender = false
                    scene.globe.tilesLoaded = false
                    tileLoadProgressEvent.emit(1)
                }
                if (renderPostRenderOnNextRequest) {
                    renderPostRenderOnNextRequest = false
                    postRender.emit(scene)
                }
            }),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {
            policy: 'strict',
            requirePostRender: true,
            knownFootprintRenderTimeoutMs: 10,
        })

        try {
            const firstFrame = coordinator.prepareForCapture({maxMillis: 20})
            await vi.advanceTimersByTimeAsync(0)
            await expect(firstFrame).resolves.toBe(true)

            scene.camera.positionWC.x += 100
            startTileWorkOnNextRender = true
            renderPostRenderOnNextRequest = true
            const loadingFrame = coordinator.prepareForCapture({maxMillis: 20})
            await vi.advanceTimersByTimeAsync(20)
            await expect(loadingFrame).resolves.toBe(false)

            scene.camera.positionWC.x += 100
            renderPostRenderOnNextRequest = true
            const idleFrame = coordinator.prepareForCapture({maxMillis: 20})
            await vi.advanceTimersByTimeAsync(0)
            await expect(idleFrame).resolves.toBe(true)
            expect(tileLoadProgressEvent.listenerCount()).toBe(1)
        }
        finally {
            coordinator.dispose()
            expect(tileLoadProgressEvent.listenerCount()).toBe(0)
            vi.useRealTimers()
        }
    })

    it.each([false, true])('reuses a ready camera footprint until new tile work (direct rendering: %s)', async directRendering => {
        const postRender = createEvent()
        const tileLoadProgressEvent = createEvent()
        const scene = {
            globe: {
                tilesLoaded: true,
                tileLoadProgressEvent,
            },
            mode: 3,
            camera: {
                positionWC: {x: 1000, y: 2000, z: 3000},
                directionWC: {x: 0, y: 0, z: -1},
                upWC: {x: 0, y: 1, z: 0},
                frustum: {
                    fov: 1,
                    near: 1,
                    far: 100000,
                    replayCropProjectionKey: 'crop-a',
                },
            },
            drawingBufferWidth: 640,
            drawingBufferHeight: 360,
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(() => {
                if (!directRendering) {
                    postRender.emit(scene)
                }
            }),
            render: vi.fn(() => postRender.emit(scene)),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {
            renderNow: directRendering ? () => scene.render() : null,
        })

        await expect(coordinator.prepareForCapture({maxMillis: 200})).resolves.toBe(true)
        await expect(coordinator.prepareForCapture({maxMillis: 200})).resolves.toBe(true)
        expect(scene.requestRender).toHaveBeenCalledTimes(2)

        scene.camera.frustum.replayCropProjectionKey = 'crop-b'
        await expect(coordinator.prepareForCapture({maxMillis: 200})).resolves.toBe(true)
        expect(scene.requestRender).toHaveBeenCalledTimes(3)
        expect(scene.render).toHaveBeenCalledTimes(directRendering ? 3 : 0)

        scene.globe.tilesLoaded = false
        tileLoadProgressEvent.emit(2)
        await expect(coordinator.prepareForCapture({maxMillis: 10})).resolves.toBe(false)
        coordinator.dispose()
    })

    it('does not qualify a strict frame until a post-render boundary is observed', async () => {
        vi.useFakeTimers()
        const scene = {
            globe: {tilesLoaded: true},
            primitives: createCollection([]),
            postRender: createEvent(),
            requestRender: vi.fn(),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {
            policy: 'strict',
            requirePostRender: true,
            knownFootprintRenderTimeoutMs: 10,
            newFootprintReadinessTimeoutMs: 10,
        })
        try {
            const readiness = coordinator.prepareForCapture({maxMillis: 10})
            await vi.advanceTimersByTimeAsync(10)
            await expect(readiness).resolves.toBe(false)
            expect(scene.requestRender).toHaveBeenCalledOnce()
        }
        finally {
            coordinator.dispose()
            vi.useRealTimers()
        }
    })

    it.each(['3D tiles', 'terrain tiles'])(
        'rejects a strict frame when %s fail after postRender is raised',
        async failureSource => {
            vi.useFakeTimers()
            const postRender = createEvent()
            const tileFailed = createEvent()
            const terrainFailureEvent = createEvent()
            const failureEvent = failureSource === '3D tiles'
                ? tileFailed
                : terrainFailureEvent
            const tileset = {
                show: true,
                tilesLoaded: true,
                tileFailed,
            }
            const terrainProvider = {errorEvent: terrainFailureEvent}
            const scene = {
                globe: {
                    tilesLoaded: true,
                    terrainProvider,
                },
                primitives: createCollection([tileset]),
                postRender,
                requestRender: vi.fn(),
            }
            try {
                await expect(waitForReplaySceneTilesReady({
                    scene,
                    maxMillis: 100,
                    requirePostRender: true,
                    renderNow: () => {
                        const removeLateFailure = postRender.addEventListener(() => {
                            void Promise.resolve().then(() => failureEvent.emit({message: 'late tile failure'}))
                        })
                        postRender.emit(scene)
                        removeLateFailure()
                    },
                })).rejects.toThrow(failureSource)
                expect(postRender.listenerCount()).toBe(0)
                expect(tileFailed.listenerCount()).toBe(0)
                expect(terrainFailureEvent.listenerCount()).toBe(0)
                expect(vi.getTimerCount()).toBe(0)
            }
            finally {
                vi.useRealTimers()
            }
        },
    )

    it.each([
        ['tile failure', true],
        ['tile request timeout', false],
    ])('does not qualify a strict frame after a bounded 2D imagery %s', async (_case, emitFailure) => {
        vi.useFakeTimers()
        const postRender = createEvent()
        const imageryFailureEvent = createEvent()
        const imageryLayer = {
            show: true,
            errorEvent: createEvent(),
            readyEvent: createEvent(),
            imageryProvider: {errorEvent: imageryFailureEvent},
        }
        const scene = {
            globe: {
                tilesLoaded: false,
                terrainProvider: {ready: true},
                imageryLayers: createCollection([imageryLayer]),
            },
            primitives: createCollection([]),
            postRender,
            requestRender: vi.fn(),
        }
        let renderCount = 0

        try {
            const readiness = waitForReplaySceneTilesReady({
                scene,
                maxMillis: 32,
                requirePostRender: true,
                renderNow: () => {
                    renderCount += 1
                    if (emitFailure && renderCount === 1) {
                        imageryFailureEvent.emit({message: 'Failed to obtain image tile X: 33741 Y: 23597 Level: 16.'})
                    }
                    if (renderCount > 1) {
                        postRender.emit(scene)
                    }
                },
            })
            const readinessResult = emitFailure
                ? expect(readiness).rejects.toThrow('Replay export could not load imagery tiles')
                : expect(readiness).resolves.toBe(false)
            await vi.advanceTimersByTimeAsync(132)

            await readinessResult
            expect(scene.globe.tilesLoaded).toBe(false)
            expect(postRender.listenerCount()).toBe(0)
            expect(imageryFailureEvent.listenerCount()).toBe(0)
            expect(imageryLayer.errorEvent.listenerCount()).toBe(0)
            expect(imageryLayer.readyEvent.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('keeps Strict blocked when terrain is pending without visible 2D imagery', async () => {
        vi.useFakeTimers()
        const scene = {
            globe: {tilesLoaded: false, terrainProvider: {ready: true}},
            primitives: createCollection([]),
            postRender: createEvent(),
            requestRender: vi.fn(),
        }

        try {
            const readiness = waitForReplaySceneTilesReady({
                scene,
                maxMillis: 32,
                requirePostRender: true,
                renderNow: () => scene.postRender.emit(scene),
            })
            await vi.advanceTimersByTimeAsync(32)

            await expect(readiness).resolves.toBe(false)
            expect(scene.postRender.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('rejects imagery failures while a visible 3D Tileset remains pending beside WMTS imagery', async () => {
        vi.useFakeTimers()
        const imageryFailureEvent = createEvent()
        const tileset = {show: true, tilesLoaded: false}
        const scene = {
            globe: {
                tilesLoaded: false,
                terrainProvider: {ready: true},
                imageryLayers: createCollection([{show: true, imageryProvider: {errorEvent: imageryFailureEvent}}]),
            },
            primitives: createCollection([tileset]),
            postRender: createEvent(),
            requestRender: vi.fn(),
        }

        try {
            const readiness = waitForReplaySceneTilesReady({
                scene,
                maxMillis: 32,
                requirePostRender: true,
                renderNow: () => imageryFailureEvent.emit({message: 'WMTS tile unavailable'}),
            })
            const readinessResult = expect(readiness).rejects.toThrow('Replay export could not load imagery tiles')
            await vi.advanceTimersByTimeAsync(32)

            await readinessResult
            expect(imageryFailureEvent.listenerCount()).toBe(0)
            expect(scene.postRender.listenerCount()).toBe(0)
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('continues a same-footprint frame after timeout when no new tile work starts', async () => {
        vi.useFakeTimers()
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const postRender = createEvent()
        const scene = {
            globe: {
                tilesLoaded: false,
                terrainProvider: {ready: true},
                imageryLayers: createCollection([{
                    show: true,
                    imageryProvider: {errorEvent: createEvent()},
                }]),
            },
            mode: 3,
            camera: {
                positionWC: {x: 1000, y: 2000, z: 3000},
                directionWC: {x: 0, y: 0, z: -1},
                upWC: {x: 0, y: 1, z: 0},
                frustum: {
                    fov: 1,
                    near: 1,
                    far: 100000,
                    replayCropProjectionKey: 'crop-wmts',
                },
            },
            drawingBufferWidth: 640,
            drawingBufferHeight: 360,
            postRender,
            primitives: createCollection([]),
            requestRender: vi.fn(),
        }
        let renderCount = 0
        const renderNow = vi.fn(() => {
            renderCount += 1
            if (renderCount > 1) {
                postRender.emit(scene)
            }
        })
        const coordinator = createReplaySceneTileReadinessCoordinator(scene, {
            policy: 'strict',
            requirePostRender: true,
            knownFootprintRenderTimeoutMs: 10,
            renderNow,
        })

        try {
            const firstFrame = coordinator.prepareForCapture({maxMillis: 32})
            await vi.advanceTimersByTimeAsync(132)
            await expect(firstFrame).resolves.toBe(false)

            const nextFrame = coordinator.prepareForCapture({maxMillis: 32})
            await vi.advanceTimersByTimeAsync(0)
            await expect(nextFrame).resolves.toBe(true)
            expect(renderNow).toHaveBeenCalledTimes(2)
            expect(coordinator.getMetrics()).toMatchObject({incompleteImageryTimeouts: 1})
            expect(warn).not.toHaveBeenCalled()
        }
        finally {
            coordinator.dispose()
            warn.mockRestore()
            vi.useRealTimers()
        }
    })

    it('reports observable tile events and leaves request/cache-miss counts unavailable', () => {
        const tileLoadProgressEvent = createEvent()
        const loadProgress = createEvent()
        const tileLoad = createEvent()
        const tileUnload = createEvent()
        const tileFailed = createEvent()
        const tileset = {
            show: true,
            tilesLoaded: true,
            loadProgress,
            tileLoad,
            tileUnload,
            tileFailed,
        }
        const scene = {
            globe: {tilesLoaded: true, tileLoadProgressEvent},
            primitives: createCollection([tileset]),
        }
        const coordinator = createReplaySceneTileReadinessCoordinator(scene)

        tileLoadProgressEvent.emit(4)
        loadProgress.emit(7, 3)
        tileLoad.emit()
        tileUnload.emit()
        tileFailed.emit()

        expect(coordinator.getMetrics()).toMatchObject({
            tilesetLoadEvents: 1,
            tilesetUnloadEvents: 1,
            tilesetFailureEvents: 1,
            tilesetLoadProgressEvents: 1,
            peakTilesetPendingRequests: 7,
            peakTilesetProcessingCount: 3,
            terrainQueueEvents: 1,
            peakTerrainPendingRequests: 4,
            visibleTilesetCount: 1,
            requestCountAvailable: false,
            cacheMissCountAvailable: false,
        })
        coordinator.dispose()
    })
})
