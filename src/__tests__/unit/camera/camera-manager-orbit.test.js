/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-manager-orbit.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-13
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {acquireReplayCameraOwnership, releaseReplayCameraOwnership} from '@Core/ui/replay/ReplayCameraOwnership'
import {CURRENT_CAMERA, CURRENT_MAP_POINT, CURRENT_STORE} from '@Core/constants'
import {getOrCreateSceneRenderScheduler, getSceneRenderScheduler} from '@Utils/cesium/SceneRenderScheduler'


import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'
import { Cartesian3 }    from 'cesium'
import { CameraManager } from '@Core/ui/CameraManager'
import {
    getMainSceneCameraPivot,
    getMainSceneCameraPivotScreenPosition,
    setMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'

vi.mock('@Utils/UIToast', () => ({
    UIToast: {
        error: vi.fn(),
    },
}))

const installCameraManagerGlobals = () => {
    const animationFrames = []
    const postUpdateListeners = new Set()
    const cameraChangedListeners = new Set()
    const scene = {
        cartesianToCanvasCoordinates: vi.fn(() => ({x: 0, y: 0})),
        globe: {maximumScreenSpaceError: 2},
        postUpdate: {
            addEventListener: listener => {
                postUpdateListeners.add(listener)
                return () => postUpdateListeners.delete(listener)
            },
            get listenerCount() {
                return postUpdateListeners.size
            },
        },
        requestRender: vi.fn(),
        requestRenderMode: true,
    }
    const rotate = proxy({
                             direction: 1,
                             heightAdjustmentUntil: 0,
                             heightOffset: 0,
                             rpm:       1,
                             running:   false,
                             target:    null,
                         })

    vi.stubGlobal('lgs', {
        camera: {
            changed: {
                addEventListener: vi.fn(listener => {
                    cameraChangedListeners.add(listener)
                    return () => cameraChangedListeners.delete(listener)
                }),
            },
            heading: 0.2,
            inverseTransform: {},
            lookAtTransform: vi.fn(),
            orbitalPercentageChanged: 0,
            percentageChanged: 0,
            pitch: -0.5,
            position: new Cartesian3(1000, 2000, 3000),
            positionCartographic: {
                height:    1200,
                latitude:  0.8,
                longitude: 0.1,
            },
            rotateLeft:  vi.fn(),
            rotateRight: vi.fn(),
            transform:   {},
        },
        colors: {},
        configuration: {
            db: {IDBDelay: 1},
        },
        db: {
            lgs1920: {
                get: vi.fn(async () => null),
                put: vi.fn(),
            },
        },
        scene,
        settings: {
            app: {
                gpu: {
                    mapResolutionScale: 2,
                    reduceMapResolutionDuringOrbit: false,
                    terrainQuality: 'medium',
                    terrainQualityDuringContinuousCameraMotion: 'low',
                    reduceMsaaDuringContinuousCameraMotion: true,
                    disableShadowsDuringContinuousCameraMotion: true,
                },
            },
            camera: {
                heading: 0,
                height:  1200,
                latitude: 0,
                longitude: 0,
                orbitalPercentageChanged: 0.01,
                percentageChanged: 0.01,
                pitch:   -30,
                range:   1000,
                roll:    0,
                rotations: 1,
            },
            starter: {
                height:    0,
                latitude:  0,
                longitude: 0,
            },
        },
        stores: {
            main: proxy({
                            components: {
                                camera: {
                                    position: {
                                        heading: 0.2,
                                        pitch:   -0.5,
                                        range:   1000,
                                        roll:    0,
                                    },
                                    target: {},
                                },
                            },
                        }),
            ui: proxy({
                          mainUI: {
                              cameraFlight: {running: false},
                              panorama:     {active: false, target: null},
                              rotate,
                          },
                      }),
        },
        viewer: null,
    })

    vi.stubGlobal('__', {
        app: {
            isEmpty: vi.fn(value => !value || Object.keys(value).length === 0),
        },
        cancelAnimationFrame: vi.fn(),
        requestAnimationFrame: vi.fn(callback => {
            animationFrames.push(callback)
            return animationFrames.length
        }),
        ui: {
            css: {
                setCSSVariable: vi.fn(),
            },
            sceneManager: {
                get startRotate() {
                    rotate.running = true
                    return true
                },
            },
        },
    })

    return {animationFrames, cameraChangedListeners, rotate}
}

const orbitTarget = {
    height: 100,
    latitude: 45,
    longitude: 5,
}

describe('CameraManager orbit', () => {
    beforeEach(() => {
        vi.restoreAllMocks()
        CameraManager.instance = null
    })

    afterEach(() => {
        getSceneRenderScheduler(globalThis.lgs?.scene)?.destroy()
        CameraManager.instance = null
        vi.unstubAllGlobals()
    })

    it('continues camera orbit commands while the Replay Expert editor is open', async () => {
        const {animationFrames, rotate} = installCameraManagerGlobals()
        lgs.stores.ui.video = {replayExpertEditorActive: true}
        const manager = new CameraManager()
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            setOrbitTransform: vi.fn(),
            unlock: vi.fn(),
        }

        await manager.rotateAround(orbitTarget, {
            direction: 1,
            infinite: true,
            preserveView: true,
            rpm: 1,
        })
        animationFrames[0]()

        expect(rotate.running).toBe(true)
        expect(animationFrames.length).toBeGreaterThan(1)
        expect(lgs.camera.rotateRight).toHaveBeenCalled()
    })

    it('does not reapply a height transform when orbit height is unchanged', async () => {
        const {animationFrames} = installCameraManagerGlobals()
        const manager = new CameraManager()
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            setOrbitTransform: vi.fn(),
            unlock: vi.fn(),
        }

        await manager.rotateAround(orbitTarget, {
            direction: 1,
            infinite:  true,
            preserveView: true,
            rpm:       1,
        })
        animationFrames[0]()

        expect(lgs.camera.rotateRight).toHaveBeenCalled()
        expect(lgs.camera.lookAtTransform).not.toHaveBeenCalled()
    })

    it('applies a height transform once when orbit height changes', async () => {
        const {animationFrames, rotate} = installCameraManagerGlobals()
        const manager = new CameraManager()
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            setOrbitTransform: vi.fn(),
            unlock: vi.fn(),
        }

        await manager.rotateAround(orbitTarget, {
            direction: 1,
            infinite:  true,
            preserveView: true,
            rpm:       1,
        })
        rotate.heightOffset = 100
        animationFrames[0]()
        animationFrames[1]()

        expect(lgs.camera.lookAtTransform).toHaveBeenCalledTimes(1)
    })

    it('keeps continuous camera render demands independent until each consumer releases', async () => {
        vi.useFakeTimers()
        installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.viewer = {resolutionScale: 2}
        const scheduler = getOrCreateSceneRenderScheduler(lgs.scene)
        lgs.scene.msaaSamples = 4
        lgs.scene.shadows = true

        manager.optimizeContinuousCameraRender()
        manager.optimizeContinuousCameraRender()

        expect(lgs.viewer.resolutionScale).toBe(2)
        expect(lgs.scene.msaaSamples).toBe(1)
        expect(lgs.scene.shadows).toBe(false)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(8)
        expect(lgs.scene.postUpdate.listenerCount).toBe(1)

        manager.restoreContinuousCameraRender()
        expect(lgs.scene.msaaSamples).toBe(1)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(8)
        expect(lgs.scene.postUpdate.listenerCount).toBe(1)

        manager.restoreContinuousCameraRender()

        expect(lgs.viewer.resolutionScale).toBe(2)
        expect(lgs.scene.msaaSamples).toBe(4)
        expect(lgs.scene.shadows).toBe(true)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(2)
        expect(lgs.scene.postUpdate.listenerCount).toBe(1)
        expect(lgs.scene.requestRender).toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(200)
        expect(lgs.scene.postUpdate.listenerCount).toBe(0)
        scheduler.destroy()
    })

    it('uses the selected map and terrain quality outside orbit', () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.settings.app.gpu = {
            mapResolutionScale: 1,
            reduceMapResolutionDuringOrbit: false,
            terrainQuality: 'high',
        }
        lgs.viewer = {resolutionScale: 2}

        expect(manager.applyGpuSettings()).toBe(true)
        expect(lgs.viewer.resolutionScale).toBe(1)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(1)
    })

    it('uses the configured map and terrain quality during orbit and restores the selected quality', () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.settings.app.gpu = {
            mapResolutionScale: 2,
            reduceMapResolutionDuringOrbit: true,
            terrainQuality: 'high',
            terrainQualityDuringContinuousCameraMotion: 'medium',
        }
        lgs.viewer = {resolutionScale: 2}

        expect(manager.lowerOrbitResolution()).toBe(true)
        expect(lgs.viewer.resolutionScale).toBe(1)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(2)
        expect(manager.restoreOrbitResolution()).toBe(true)
        expect(lgs.viewer.resolutionScale).toBe(2)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(1)
    })

    it('applies configurable terrain, MSAA, and shadow settings during continuous camera movement', () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.viewer = {resolutionScale: 2}
        lgs.scene.msaaSamples = 4
        lgs.scene.shadows = true
        Object.assign(lgs.settings.app.gpu, {
            terrainQuality: 'high',
            terrainQualityDuringContinuousCameraMotion: 'medium',
            reduceMsaaDuringContinuousCameraMotion: true,
            disableShadowsDuringContinuousCameraMotion: true,
        })

        manager.optimizeContinuousCameraRender()

        expect(lgs.scene.msaaSamples).toBe(1)
        expect(lgs.scene.shadows).toBe(false)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(2)

        Object.assign(lgs.settings.app.gpu, {
            terrainQualityDuringContinuousCameraMotion: 'high',
            reduceMsaaDuringContinuousCameraMotion: false,
            disableShadowsDuringContinuousCameraMotion: false,
        })
        expect(manager.applyGpuSettings()).toBe(true)
        expect(lgs.scene.msaaSamples).toBe(4)
        expect(lgs.scene.shadows).toBe(true)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(1)

        manager.restoreContinuousCameraRender()

        expect(lgs.scene.msaaSamples).toBe(4)
        expect(lgs.scene.shadows).toBe(true)
        expect(lgs.scene.globe.maximumScreenSpaceError).toBe(1)
    })

    it('releases orbit rendering resources when rotation was stopped through the store', async () => {
        const {animationFrames} = installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.viewer = {resolutionScale: 2}
        lgs.scene.msaaSamples = 4
        lgs.scene.shadows = true
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            setOrbitTransform: vi.fn(),
            unlock: vi.fn(),
            updatePositionInformation: vi.fn(async () => ({
                target: {longitude: 1, latitude: 2, height: 3},
                position: {longitude: 4, latitude: 5, height: 6},
            })),
        }

        await manager.rotateAround(orbitTarget, {
            direction: 1,
            infinite:  true,
            preserveView: true,
            rpm:       1,
        })
        expect(manager.renderQuality.locks).toBe(1)
        expect(lgs.viewer.resolutionScale).toBe(2)

        lgs.stores.ui.mainUI.rotate.running = false
        animationFrames[0]()
        await Promise.resolve()

        expect(manager.renderQuality.locks).toBe(0)
        expect(lgs.viewer.resolutionScale).toBe(2)
        expect(lgs.scene.msaaSamples).toBe(4)
        expect(lgs.scene.shadows).toBe(true)
    })

    it('cancels the active panorama motion before clearing its state', () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        const cancel = vi.fn()
        lgs.stores.ui.mainUI.panorama.active = true
        lgs.stores.ui.mainUI.panorama.target = orbitTarget

        manager.setPanoramicCancel(cancel)

        expect(manager.stopPanoramic()).toBe(true)
        expect(cancel).toHaveBeenCalledOnce()
        expect(lgs.stores.ui.mainUI.panorama.active).toBe(false)
        expect(lgs.stores.ui.mainUI.panorama.target).toBe(false)
    })

    it('persists the normal camera pose after map zoom changes', async () => {
        vi.useFakeTimers()
        try {
            const {cameraChangedListeners} = installCameraManagerGlobals()
            const manager = new CameraManager()
            await Promise.resolve()
            manager.proxy = {
                getTargetPositionInPixels: vi.fn(() => ({x: 0, y: 0})),
                updatePositionInformationSync: vi.fn(() => ({
                    position: {heading: 0.2, height: 3000, latitude: 0.8, longitude: 0.1, pitch: -0.5, range: 2500, roll: 0},
                    target: {height: 0, latitude: 45, longitude: 5},
                })),
            }

            manager.enableMapDragging()
            expect(cameraChangedListeners.size).toBe(1)

            await [...cameraChangedListeners][0]()
            await Promise.resolve()

            expect(lgs.db.lgs1920.put).toHaveBeenCalledWith(
                CURRENT_CAMERA,
                expect.objectContaining({position: expect.objectContaining({range: 2500})}),
                CURRENT_STORE,
            )
            await vi.advanceTimersByTimeAsync(1000)
            expect(lgs.db.lgs1920.put).toHaveBeenCalledTimes(2)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('waits for camera flights to finish before resuming persistence', () => {
        const {cameraChangedListeners} = installCameraManagerGlobals()
        const manager = new CameraManager()
        lgs.stores.ui.mainUI.cameraFlight.running = true

        manager.enableMapDragging()
        expect(cameraChangedListeners.size).toBe(0)

        lgs.stores.ui.mainUI.cameraFlight.running = false
        manager.enableMapDragging()
        expect(cameraChangedListeners.size).toBe(1)
    })
})


describe('CameraManager Replay isolation', () => {
    beforeEach(() => {
        vi.spyOn(window, 'addEventListener').mockImplementation(() => undefined)
    })

    afterEach(() => {
        CameraManager.instance = null
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('skips main camera persistence during isolated export', async () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        await Promise.resolve()
        lgs.stores.ui.video = {exporting: true}
        const sync = vi.spyOn(manager, 'syncPositionInformation')
        await manager.saveInformation(Date.now())
        expect(sync).not.toHaveBeenCalled()
        expect(lgs.db.lgs1920.put).not.toHaveBeenCalled()
    })

    it('copies synchronous and asynchronous camera updates into a writable Journey proxy', async () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        await Promise.resolve()
        lgs.theJourney = proxy({})
        const pose = {position: {height: 1200}, target: {longitude: 2, latitude: 48, height: 0}}
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            updatePositionInformationSync: vi.fn(() => pose),
            updatePositionInformation: vi.fn(async () => pose),
        }

        manager.syncPositionInformation({})
        expect(lgs.theJourney.camera.position.height).toBe(1200)
        lgs.theJourney.camera.position.height = 800
        expect(manager.store.position.height).toBe(1200)
        await manager.updatePositionInformation()
        expect(lgs.theJourney.camera.position.height).toBe(1200)
        manager.store.position.height = 900
        expect(lgs.theJourney.camera.position.height).toBe(1200)
    })

    it('does not read or persist a camera borrowed by Replay', async () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        await Promise.resolve()
        const owner = {}
        manager.proxy = {
            updatePositionInformation: vi.fn(),
            updatePositionInformationSync: vi.fn(),
        }
        acquireReplayCameraOwnership(owner, lgs.camera, {})
        try {
            manager.enableMapDragging()
            await manager.updatePositionInformation()
            expect(manager.syncPositionInformation()).toBeNull()
            expect(await manager.persistMainSceneCameraPivot(lgs.scene, lgs.camera)).toBe(false)
            await manager.saveInformation(Date.now())
            expect(lgs.camera.changed.addEventListener).not.toHaveBeenCalled()
            expect(manager.proxy.updatePositionInformation).not.toHaveBeenCalled()
            expect(manager.proxy.updatePositionInformationSync).not.toHaveBeenCalled()
            expect(lgs.db.lgs1920.put).not.toHaveBeenCalled()
        }
        finally {
            releaseReplayCameraOwnership(owner)
        }
    })

    it('rejects an asynchronous read that overlaps playback and handback', async () => {
        installCameraManagerGlobals()
        const manager = new CameraManager()
        await Promise.resolve()
        let resolveRead
        manager.proxy = {
            updatePositionInformation: vi.fn(() => new Promise(resolve => { resolveRead = resolve })),
            getTargetPositionInPixels: vi.fn(() => null),
        }
        const clone = vi.spyOn(manager, 'clone')
        const reading = manager.updatePositionInformation()
        const owner = {}
        acquireReplayCameraOwnership(owner, lgs.camera, {})
        releaseReplayCameraOwnership(owner)
        resolveRead({position: {height: 9999}, target: {longitude: 2, latitude: 48, height: 0}})
        await reading
        expect(clone).not.toHaveBeenCalled()
        manager.proxy.updatePositionInformation = vi.fn(async () => ({position: {height: 1200}, target: {longitude: 2, latitude: 48, height: 0}}))
        await manager.updatePositionInformation()
        expect(clone).toHaveBeenCalledOnce()
    })
})

describe('CameraManager pivot persistence', () => {
    beforeEach(() => {
        vi.restoreAllMocks()
        CameraManager.instance = null
        window.localStorage.clear()
    })

    afterEach(() => {
        CameraManager.instance = null
        window.localStorage.clear()
        vi.unstubAllGlobals()
    })

    it('saves the normal pivot world coordinate and canvas pixel position to local and IndexedDB snapshots', async () => {
        installCameraManagerGlobals()
        const scene = lgs.scene
        const camera = lgs.camera
        scene.canvas = {
            clientHeight: 600,
            clientWidth: 800,
            getBoundingClientRect: () => ({height: 600, width: 800}),
        }
        scene.cartesianToCanvasCoordinates = vi.fn(() => ({x: 340, y: 210}))
        const manager = new CameraManager()
        const cameraData = {
            position: {heading: 0.2, height: 3000, latitude: 0.8, longitude: 0.1, pitch: -0.5, range: 2500, roll: 0},
            target: {height: 0, latitude: 45, longitude: 5},
        }
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            updatePositionInformationSync: vi.fn(() => cameraData),
        }
        const pivot = Cartesian3.fromDegrees(7.3, 46.75, 640)
        setMainSceneCameraPivot(scene, camera, pivot)
        const pivotTarget = manager.getMainSceneCameraPivotTarget()

        expect(pivotTarget.element).toBe(CURRENT_MAP_POINT)
        expect(pivotTarget.longitude).toBeCloseTo(7.3, 5)
        expect(pivotTarget.latitude).toBeCloseTo(46.75, 5)
        expect(pivotTarget.height).toBeCloseTo(640, 3)

        expect(await manager.persistMainSceneCameraPivot(scene, camera)).toBe(true)

        const localCamera = JSON.parse(window.localStorage.getItem('lgs1920.camera.snapshot'))
        expect(localCamera.pivot.longitude).toBeCloseTo(7.3, 5)
        expect(localCamera.pivot.latitude).toBeCloseTo(46.75, 5)
        expect(localCamera.pivot.height).toBeCloseTo(640, 3)
        expect(localCamera.pivot.screenPosition).toEqual({x: 340, y: 210})
        expect(localCamera.pivot.viewport).toEqual({width: 800, height: 600})
        expect(lgs.db.lgs1920.put).toHaveBeenCalledWith(
            CURRENT_CAMERA,
            expect.objectContaining({pivot: localCamera.pivot}),
            CURRENT_STORE,
        )
    })

    it('restores a saved pivot and scales its screen position to the current canvas', async () => {
        installCameraManagerGlobals()
        const scene = lgs.scene
        const camera = lgs.camera
        scene.canvas = {
            clientHeight: 600,
            clientWidth: 800,
            getBoundingClientRect: () => ({height: 600, width: 800}),
        }
        scene.cartesianToCanvasCoordinates = vi.fn(() => ({x: 10, y: 15}))
        const manager = new CameraManager()
        manager.proxy = {
            getTargetPositionInPixels: vi.fn(() => null),
            updatePositionInformationSync: vi.fn(() => ({
                position: {heading: 0.2, height: 3000, latitude: 0.8, longitude: 0.1, pitch: -0.5, range: 2500, roll: 0},
                target: {height: 0, latitude: 45, longitude: 5},
            })),
        }
        const savedPivot = {
            height: 640,
            latitude: 46.75,
            longitude: 7.3,
            screenPosition: {x: 170, y: 105},
            viewport: {height: 300, width: 400},
        }

        expect(manager.restoreMainSceneCameraPivot(savedPivot, scene, camera)).toBe(true)
        expect(Cartesian3.equals(
            getMainSceneCameraPivot(scene, camera),
            Cartesian3.fromDegrees(savedPivot.longitude, savedPivot.latitude, savedPivot.height),
        )).toBe(true)
        expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual({x: 340, y: 210})
    })

    it('uses a complete IndexedDB pivot when an older local camera snapshot has no pivot field', async () => {
        installCameraManagerGlobals()
        const localCamera = {
            position: {heading: 0.2, height: 3000, latitude: 0.8, longitude: 0.1, pitch: -0.5, range: 2500, roll: 0},
            target: {height: 0, latitude: 45, longitude: 5},
        }
        const databasePivot = {
            height: 640,
            latitude: 46.75,
            longitude: 7.3,
            screenPosition: {x: 340, y: 210},
            viewport: {height: 600, width: 800},
        }
        window.localStorage.setItem('lgs1920.camera.snapshot', JSON.stringify(localCamera))
        lgs.db.lgs1920.get.mockResolvedValue({...localCamera, pivot: databasePivot})
        const manager = new CameraManager()

        await expect(manager.readCameraInformation({fallback: false})).resolves.toMatchObject({pivot: databasePivot})
        expect(lgs.db.lgs1920.get).toHaveBeenCalledWith(CURRENT_CAMERA, CURRENT_STORE)
    })

    it('keeps a valid local camera when the optional IndexedDB pivot fallback fails', async () => {
        installCameraManagerGlobals()
        const localCamera = {
            position: {heading: 0.2, height: 3000, latitude: 0.8, longitude: 0.1, pitch: -0.5, range: 2500, roll: 0},
            target: {height: 0, latitude: 45, longitude: 5},
        }
        window.localStorage.setItem('lgs1920.camera.snapshot', JSON.stringify(localCamera))
        lgs.db.lgs1920.get.mockRejectedValue(new Error('database unavailable'))
        const manager = new CameraManager()

        await expect(manager.readCameraInformation({fallback: false})).resolves.toMatchObject(localCamera)
    })
})
