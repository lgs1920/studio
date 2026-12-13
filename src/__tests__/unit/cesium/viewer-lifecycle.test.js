/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: viewer-lifecycle.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-25
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const {FakeViewer, fakeCanvasEventManager} = vi.hoisted(() => {
    const createEvent = () => {
        const listeners = new Set()
        return {
            addEventListener: vi.fn(listener => {
                listeners.add(listener)
                return () => listeners.delete(listener)
            }),
            get listenerCount() {
                return listeners.size
            },
            raise: (...args) => listeners.forEach(listener => listener(...args)),
        }
    }

    class FakeViewer {
        static instances = []
        static constructionAttempts = 0
        static constructionError = null

        constructor(container, options) {
            FakeViewer.constructionAttempts += 1
            if (FakeViewer.constructionError) {
                throw FakeViewer.constructionError
            }
            this.container = container
            this.destroyed = false
            this.camera = {changed: createEvent()}
            const canvasListeners = new Map()
            const canvas = {
                addEventListener: vi.fn((eventName, listener) => {
                    const listeners = canvasListeners.get(eventName) ?? new Set()
                    listeners.add(listener)
                    canvasListeners.set(eventName, listeners)
                }),
                removeEventListener: vi.fn((eventName, listener) => {
                    canvasListeners.get(eventName)?.delete(listener)
                }),
                dispatch: (eventName, event = {}) => canvasListeners.get(eventName)?.forEach(listener => listener(event)),
            }
            this.scene = {
                camera:                      this.camera,
                canvas,
                globe:                       {},
                postRender:                  createEvent(),
                postUpdate:                  createEvent(),
                renderError:                 createEvent(),
                screenSpaceCameraController: {},
                requestRender:               vi.fn(),
                requestRenderMode:           options.requestRenderMode,
            }
            this.screenSpaceEventHandler = {removeInputAction: vi.fn()}
            this.forceResize = vi.fn()
            FakeViewer.instances.push(this)
        }

        isDestroyed() {
            return this.destroyed
        }
    }

    return {
        FakeViewer,
        fakeCanvasEventManager: vi.fn(),
    }
})

class FakeResizeObserver {
    static instances = []

    constructor(callback) {
        this.callback = callback
        this.targets = []
        FakeResizeObserver.instances.push(this)
    }

    observe = target => this.targets.push(target)

    disconnect = vi.fn()
}

vi.mock('cesium', async importOriginal => {
    const actual = await importOriginal()
    return {
        ...actual,
        Viewer: FakeViewer,
    }
})

vi.mock('@Core/events/CanvasEventManager', () => ({
    CanvasEventManager: fakeCanvasEventManager,
}))

vi.mock('@Core/ui/replay/ReplayCesiumCameraAdapter', () => ({
    constrainReplayCesiumCameraAboveTerrain: vi.fn(),
}))

vi.mock('@Utils/cesium/SceneUtils', () => ({
    SceneUtils: {
        modeFromLGSToGIS: vi.fn(() => 3),
    },
}))

import {ensureViewer, ensureViewerBase, ensureViewerBaseWithRetry, restoreVisibleViewerResolution} from '@Components/cesium/Viewer'
import {getSceneRenderScheduler, requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'

const createContext = () => {
    const context = {
        viewer: null,
        settings: {scene: {mode: '3d'}},
        stores: {ui: {mainUI: {panorama: {active: false}}}},
    }
    Object.defineProperties(context, {
        scene: {get: () => context.viewer?.scene},
        camera: {get: () => context.viewer?.camera},
    })
    return context
}

describe('Cesium viewer lifecycle', () => {
    let container

    beforeEach(() => {
        container = {
            id:              'cesium-viewer',
            isConnected:     true,
            clientWidth:     1920,
            clientHeight:    1080,
        }
        globalThis.document = {
            getElementById: vi.fn(() => container),
            createElement:  vi.fn(() => ({addEventListener: vi.fn()})),
        }

        globalThis.lgs = createContext()
        globalThis.__ = {
            ui: {cameraManager: {raiseUpdateEvent: vi.fn()}},
        }
        FakeViewer.instances.length = 0
        FakeViewer.constructionAttempts = 0
        FakeViewer.constructionError = null
        FakeResizeObserver.instances.length = 0
        vi.stubGlobal('ResizeObserver', FakeResizeObserver)
        fakeCanvasEventManager.mockClear()
    })

    afterEach(() => {
        getSceneRenderScheduler(globalThis.lgs?.viewer?.scene)?.destroy()
        globalThis.lgs = undefined
        globalThis.__ = undefined
        globalThis.document = undefined
        vi.unstubAllGlobals()
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it('fails explicitly when the Cesium container is missing', () => {
        document.getElementById.mockReturnValue(null)

        expect(() => ensureViewer()).toThrow('[LGS1920][Cesium] The #cesium-viewer container is missing.')
        expect(FakeViewer.instances).toHaveLength(0)
    })

    it('initializes a live viewer once and requests an initial render', () => {
        const viewer = ensureViewer()

        expect(viewer).toBe(globalThis.lgs.viewer)
        expect(FakeViewer.instances).toHaveLength(1)
        expect(viewer.resolutionScale).toBe(2)
        expect(viewer.forceResize).toHaveBeenCalledOnce()
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(2)
        expect(fakeCanvasEventManager).toHaveBeenCalledOnce()

        ensureViewer()

        expect(FakeViewer.instances).toHaveLength(1)
        expect(fakeCanvasEventManager).toHaveBeenCalledOnce()
        expect(viewer.scene.renderError.addEventListener).toHaveBeenCalledOnce()
    })

    it('replaces a retired saved 2D scene mode with 3D at viewer startup', () => {
        globalThis.lgs.settings.scene.mode = {value: 2}

        ensureViewer()

        expect(globalThis.lgs.settings.scene.mode.value).toBe(3)
    })

    it('can mount before application settings and managers are ready', () => {
        globalThis.lgs.settings = undefined

        const viewer = ensureViewerBase()

        expect(viewer).toBe(globalThis.lgs.viewer)
        expect(viewer.forceResize).toHaveBeenCalledOnce()
        expect(viewer.scene.requestRender).toHaveBeenCalledOnce()
    })

    it('uses the configured map sharpness when the viewer is created and restored', () => {
        globalThis.lgs.settings.app = {gpu: {mapResolutionScale: 1}}

        const viewer = ensureViewerBase()
        expect(viewer.resolutionScale).toBe(1)

        viewer.resolutionScale = 2
        restoreVisibleViewerResolution(viewer)

        expect(viewer.resolutionScale).toBe(1)
    })

    it('keeps a stable resolution from viewer startup through map reveal', async () => {
        const viewer = await ensureViewerBaseWithRetry()

        expect(viewer.scene.requestRenderMode).toBe(true)
        expect(viewer.resolutionScale).toBe(2)
        expect(ensureViewer()).toBe(viewer)
        expect(viewer.resolutionScale).toBe(2)
        viewer.scene.requestRender.mockClear()

        restoreVisibleViewerResolution(viewer)
        restoreVisibleViewerResolution(viewer)

        expect(viewer.resolutionScale).toBe(2)
        expect(viewer.scene.requestRender).not.toHaveBeenCalled()
    })

    it('retries a temporarily missing container', async () => {
        document.getElementById
            .mockReturnValueOnce(null)
            .mockReturnValue(container)

        const viewer = await ensureViewerBaseWithRetry({attempts: 2, delayMs: 0})

        expect(viewer).toBe(globalThis.lgs.viewer)
        expect(FakeViewer.instances).toHaveLength(1)
    })

    it('does not retry a Cesium viewer construction failure', async () => {
        const error = new Error('WebGL context initialization failed')
        FakeViewer.constructionError = error

        await expect(ensureViewerBaseWithRetry({attempts: 4, delayMs: 0})).rejects.toBe(error)

        expect(FakeViewer.constructionAttempts).toBe(1)
        expect(FakeViewer.instances).toHaveLength(0)
    })

    it('recreates a destroyed viewer and reattaches lifecycle handlers', () => {
        const previousViewer = ensureViewer()
        previousViewer.destroyed = true

        const nextViewer = ensureViewer()

        expect(nextViewer).not.toBe(previousViewer)
        expect(globalThis.lgs.viewer).toBe(nextViewer)
        expect(FakeViewer.instances).toHaveLength(2)
        expect(fakeCanvasEventManager).toHaveBeenCalledTimes(2)
        expect(previousViewer.scene.canvas.removeEventListener).toHaveBeenCalledTimes(2)
    })

    it('owns scene render scheduling independently of editor components and destroys it with the viewer', () => {
        vi.useFakeTimers()
        const previousViewer = ensureViewerBase()

        requestSceneRender(previousViewer.scene)
        expect(previousViewer.scene.postUpdate.listenerCount).toBe(1)
        expect(vi.getTimerCount()).toBe(1)

        previousViewer.destroyed = true
        const nextViewer = ensureViewerBase()

        expect(nextViewer).not.toBe(previousViewer)
        expect(previousViewer.scene.postUpdate.listenerCount).toBe(0)
        expect(vi.getTimerCount()).toBe(1)
        expect(nextViewer.scene.postUpdate.listenerCount).toBe(1)
    })

    it('restarts the default render loop after a bounded render error', async () => {
        vi.useFakeTimers()
        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const viewer = ensureViewerBase()
        viewer.useDefaultRenderLoop = false

        viewer.scene.renderError.raise(viewer.scene, new Error('shader failure'))
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(true)
        expect(viewer.forceResize).toHaveBeenCalledTimes(2)
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(2)

        viewer.useDefaultRenderLoop = false
        viewer.scene.renderError.raise(viewer.scene, new Error('shader failure'))
        await vi.advanceTimersByTimeAsync(0)
        viewer.useDefaultRenderLoop = false
        viewer.scene.renderError.raise(viewer.scene, new Error('shader failure'))
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(false)
        expect(viewer.forceResize).toHaveBeenCalledTimes(3)
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(3)

        viewer.scene.postRender.raise()
        viewer.useDefaultRenderLoop = false
        viewer.scene.renderError.raise(viewer.scene, new Error('shader failure'))
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(true)
        expect(viewer.forceResize).toHaveBeenCalledTimes(4)
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(4)
    })

    it('pauses rendering at zero size and resumes after the viewer surface is restored', async () => {
        vi.useFakeTimers()
        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const viewer = ensureViewerBase()
        const resizeObserver = FakeResizeObserver.instances.at(-1)
        viewer.useDefaultRenderLoop = true

        container.clientWidth = 0
        container.clientHeight = 0
        resizeObserver.callback()

        expect(viewer.useDefaultRenderLoop).toBe(false)

        viewer.scene.renderError.raise(viewer.scene, new Error('zero-sized framebuffer'))
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(false)

        container.clientWidth = 1920
        container.clientHeight = 1080
        resizeObserver.callback()
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(true)
        expect(viewer.forceResize).toHaveBeenCalledTimes(2)
    })

    it('resumes rendering after the WebGL context is restored', async () => {
        vi.useFakeTimers()
        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const viewer = ensureViewerBase()
        viewer.useDefaultRenderLoop = false

        viewer.scene.canvas.dispatch('webglcontextlost', {statusMessage: 'context lost'})
        viewer.scene.canvas.dispatch('webglcontextrestored')
        await vi.advanceTimersByTimeAsync(0)

        expect(viewer.useDefaultRenderLoop).toBe(true)
        expect(viewer.forceResize).toHaveBeenCalledTimes(2)
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(2)
    })
})
