/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: Viewer.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2024-12-11
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import '@shoelace-style/shoelace/dist/themes/light.css'
/* oxlint-disable react/only-export-components */
import { RETIRED_SCENE_MODE_2D_VALUE, SCENE_MODE_3D } from '@Core/constants'
import { CanvasEventManager } from '@Core/events/CanvasEventManager'
import {constrainReplayCesiumCameraAboveTerrain} from '@Core/ui/replay/ReplayCesiumCameraAdapter'
import {normalizeGpuRenderingSettings} from '@Core/ui/GpuRenderingSettings'
import {getOrCreateSceneRenderScheduler, requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import { SceneUtils }                                                                                  from '@Utils/cesium/SceneUtils'
import { Color, ScreenSpaceEventType, Viewer as CesiumViewer, WebMercatorProjection } from 'cesium'
import { useEffect }                                                                                   from 'react'

let viewerLifecycle = null
let cameraUpdateInProgress = false
let cameraTerrainCorrectionInProgress = false

const VIEWER_BASE_COLOR = Color.fromCssColorString('hsla(125, 87%, 18%, 0.95)')
const MAX_RENDER_RECOVERY_ATTEMPTS = 2

/** Read the persistent map resolution preference, falling back before settings hydrate. */
const getVisibleViewerResolutionScale = () => normalizeGpuRenderingSettings(
    globalThis.lgs?.settings?.app?.gpu
).mapResolutionScale

const isViewerDestroyed = viewer => {
    if (!viewer || typeof viewer.isDestroyed !== 'function') {
        return false
    }

    try {
        return viewer.isDestroyed()
    }
    catch {
        return true
    }
}

const describeCesiumError = error => ({
    name:    error?.name,
    message: error?.message ?? String(error),
    stack:   error?.stack,
})

/** Capture the CSS and drawing-buffer dimensions associated with a Cesium failure. */
const describeViewerSurface = viewer => {
    const container = viewer?.container
    const canvas = viewer?.scene?.canvas
    const containerBounds = container?.getBoundingClientRect?.()
    const canvasBounds = canvas?.getBoundingClientRect?.()
    const scene = viewer?.scene
    return {
        resolutionScale: viewer?.resolutionScale ?? null,
        container: {
            clientWidth: container?.clientWidth ?? null,
            clientHeight: container?.clientHeight ?? null,
            boundsWidth: containerBounds?.width ?? null,
            boundsHeight: containerBounds?.height ?? null,
        },
        canvas: {
            width: canvas?.width ?? null,
            height: canvas?.height ?? null,
            clientWidth: canvas?.clientWidth ?? null,
            clientHeight: canvas?.clientHeight ?? null,
            boundsWidth: canvasBounds?.width ?? null,
            boundsHeight: canvasBounds?.height ?? null,
            drawingBufferWidth: scene?.drawingBufferWidth ?? null,
            drawingBufferHeight: scene?.drawingBufferHeight ?? null,
        },
    }
}

/** Detect a viewer surface whose CSS layout cannot produce a WebGL framebuffer. */
const hasZeroSizedViewerSurface = viewer => [viewer?.container, viewer?.scene?.canvas]
    .filter(Boolean)
    .some(surface => {
        const bounds = surface.getBoundingClientRect?.()
        const width = Number(surface.clientWidth ?? bounds?.width)
        const height = Number(surface.clientHeight ?? bounds?.height)
        return Number.isFinite(width) && width <= 0 || Number.isFinite(height) && height <= 0
    })

/** Detect a WebGL context that currently exposes no drawable framebuffer. */
const hasZeroSizedDrawingBuffer = viewer => {
    const width = Number(viewer?.scene?.drawingBufferWidth)
    const height = Number(viewer?.scene?.drawingBufferHeight)
    return Number.isFinite(width) && width <= 0 || Number.isFinite(height) && height <= 0
}

/** Pause Cesium's automatic loop until its observed surface can render again. */
const pauseViewerForZeroSizedSurface = viewer => {
    const lifecycle = viewerLifecycle
    if (!lifecycle || lifecycle.viewer !== viewer || viewer.useDefaultRenderLoop !== true) {
        return false
    }

    lifecycle.renderPausedForZeroSize = true
    viewer.useDefaultRenderLoop = false
    return true
}

/**
 * Releases pending recovery work and listeners owned by the previous viewer.
 *
 * @returns {void} Nothing.
 */
const disposeViewerLifecycle = () => {
    if (!viewerLifecycle) {
        return
    }

    viewerLifecycle.renderScheduler?.destroy()
    viewerLifecycle.renderScheduler = null
    viewerLifecycle.renderSchedulerScene = null
    if (viewerLifecycle.renderRecoveryTimer !== null) {
        globalThis.clearTimeout(viewerLifecycle.renderRecoveryTimer)
    }
    viewerLifecycle.disposers.splice(0).forEach(dispose => dispose())
}

/**
 * Replaces the state associated with the active Cesium viewer.
 *
 * @param {Viewer} viewer - Viewer that owns the new lifecycle.
 * @returns {void} Nothing.
 */
const resetViewerLifecycle = viewer => {
    disposeViewerLifecycle()
    viewerLifecycle = {
        viewer,
        cameraUpdateHandlerAttached: false,
        canvasEventsInitialized:     false,
        renderErrorAttached:         false,
        canvasErrorListenersAttached: false,
        renderRecoveryAttempts:      0,
        renderRecoveryTimer:          null,
        webglContextLost:             false,
        renderPausedForZeroSize:      false,
        renderScheduler:              null,
        renderSchedulerScene:         null,
        disposers:                    [],
    }
}

/** Create the shared render scheduler when this viewer acquires a scene. */
const ensureSceneRenderScheduler = viewer => {
    if (!viewerLifecycle || viewerLifecycle.viewer !== viewer) {
        return null
    }

    const scene = viewer.scene
    if (viewerLifecycle.renderSchedulerScene !== scene) {
        viewerLifecycle.renderScheduler?.destroy()
        viewerLifecycle.renderScheduler = getOrCreateSceneRenderScheduler(scene)
        viewerLifecycle.renderSchedulerScene = scene
    }

    return viewerLifecycle.renderScheduler
}

/** Release the scene scheduler when the React-owned viewer surface unmounts. */
const disposeViewerSceneRenderScheduler = viewer => {
    if (viewerLifecycle?.viewer !== viewer) {
        return
    }

    viewerLifecycle.renderScheduler?.destroy()
    viewerLifecycle.renderScheduler = null
    viewerLifecycle.renderSchedulerScene = null
}

/**
 * Schedules a bounded restart of Cesium's default render loop.
 *
 * @param {Viewer} viewer - Viewer whose render loop should be restarted.
 * @param {{countAttempt?: boolean}} options - Whether the recovery uses the render-error retry budget.
 * @returns {void} Nothing.
 */
const scheduleViewerRecovery = (viewer, {countAttempt = true} = {}) => {
    const lifecycle = viewerLifecycle
    if (!lifecycle || lifecycle.viewer !== viewer || isViewerDestroyed(viewer)) {
        return
    }

    if (countAttempt && lifecycle.renderRecoveryAttempts >= MAX_RENDER_RECOVERY_ATTEMPTS) {
        console.error('[LGS1920][Cesium] Render recovery limit reached; waiting for a successful render or context restoration.')
        return
    }

    if (lifecycle.renderRecoveryTimer !== null) {
        return
    }

    if (countAttempt) {
        lifecycle.renderRecoveryAttempts += 1
    }
    lifecycle.renderRecoveryTimer = globalThis.setTimeout(() => {
        if (viewerLifecycle !== lifecycle) {
            return
        }

        lifecycle.renderRecoveryTimer = null
        if (isViewerDestroyed(viewer)) {
            return
        }

        if (lifecycle.webglContextLost) {
            return
        }

        if (hasZeroSizedViewerSurface(viewer)) {
            pauseViewerForZeroSizedSurface(viewer)
            return
        }

        viewer.useDefaultRenderLoop = true
        lifecycle.renderPausedForZeroSize = false
        viewer.forceResize?.()
        requestSceneRender(viewer.scene)
        console.warn('[LGS1920][Cesium] Render loop recovery requested.', {
            attempt: countAttempt ? lifecycle.renderRecoveryAttempts : 'context-restored',
        })
    }, 0)
}

const constrainCameraAboveTerrain = () => {
    if (cameraTerrainCorrectionInProgress) {
        return
    }

    cameraTerrainCorrectionInProgress = true
    try {
        constrainReplayCesiumCameraAboveTerrain({
            camera: lgs.camera,
            scene: lgs.scene,
        })
    }
    finally {
        cameraTerrainCorrectionInProgress = false
    }
}

const getViewerContainer = () => {
    const container = document.getElementById('cesium-viewer')
    if (!container) {
        const error = new Error('[LGS1920][Cesium] The #cesium-viewer container is missing.')
        console.error(error.message)
        throw error
    }
    return container
}

/** Construct the main Cesium viewer at its stable display resolution. */
const getOrCreateViewer = () => {
    const container = getViewerContainer()

    if (isViewerDestroyed(lgs.viewer)) {
        console.warn('[LGS1920][Cesium] Discarding a destroyed viewer before reinitialization.')
        if (viewerLifecycle?.viewer === lgs.viewer) {
            disposeViewerLifecycle()
            viewerLifecycle = null
        }
        lgs.viewer = null
    }

    if (!lgs.viewer) {
        try {
            lgs.viewer = new CesiumViewer(container, {
                homeButton:           false,
                timeline:             false,
                animation:            false,
                navigationHelpButton: false,
                fullscreenButton:     false,
                geocoder:             false,
                infoBox:              false,
                sceneModePicker:      false,
                showRenderLoopErrors: true,
                requestRenderMode:    true,
                mapProjection:        new WebMercatorProjection(), // TODO is it a problem in 3D ?
                //selectionIndicator: false,
                //*************************************
                // Avoid consuming Cesium Ion Sessions
                // DO NOT CHANGE the 2 following lines
                //*************************************
                baseLayer:             false,
                baseLayerPicker:       false,
            })
            lgs.viewer.resolutionScale = getVisibleViewerResolutionScale()
        }
        catch (error) {
            console.error('[LGS1920][Cesium] Viewer construction failed.', {
                containerConnected: container.isConnected,
                containerSize:      {width: container.clientWidth, height: container.clientHeight},
                error:              describeCesiumError(error),
            })
            throw error
        }
    }

    if (!viewerLifecycle || viewerLifecycle.viewer !== lgs.viewer) {
        resetViewerLifecycle(lgs.viewer)
    }

    if (!lgs.viewer.scene || !lgs.viewer.camera || !lgs.viewer.scene.canvas) {
        const error = new Error('[LGS1920][Cesium] Viewer was created without a scene, camera, or canvas.')
        console.error(error.message)
        throw error
    }

    ensureSceneRenderScheduler(lgs.viewer)

    return lgs.viewer
}

const attachViewerDiagnostics = viewer => {
    const scene = viewer.scene

    if (!viewerLifecycle.renderErrorAttached) {
        const removeRenderErrorListener = scene.renderError?.addEventListener?.((renderScene, error) => {
            console.error('[LGS1920][Cesium] Scene render failed.', {
                sceneDestroyed: renderScene?.isDestroyed?.(),
                error:         describeCesiumError(error),
                surface:       describeViewerSurface(viewer),
            })
            if (hasZeroSizedViewerSurface(viewer)) {
                pauseViewerForZeroSizedSurface(viewer)
                console.warn('[LGS1920][Cesium] Render loop paused until the viewer surface has non-zero dimensions.')
                return
            }
            if (hasZeroSizedDrawingBuffer(viewer)) {
                pauseViewerForZeroSizedSurface(viewer)
                scheduleViewerRecovery(viewer)
                return
            }
            scheduleViewerRecovery(viewer)
        })

        if (typeof removeRenderErrorListener === 'function') {
            viewerLifecycle.disposers.push(removeRenderErrorListener)
        }

        const removePostRenderListener = scene.postRender?.addEventListener?.(() => {
            if (viewerLifecycle?.viewer === viewer) {
                if (viewerLifecycle.renderRecoveryTimer !== null) {
                    globalThis.clearTimeout(viewerLifecycle.renderRecoveryTimer)
                    viewerLifecycle.renderRecoveryTimer = null
                }
                viewerLifecycle.renderRecoveryAttempts = 0
                viewerLifecycle.renderPausedForZeroSize = false
            }
        })
        if (typeof removePostRenderListener === 'function') {
            viewerLifecycle.disposers.push(removePostRenderListener)
        }
        viewerLifecycle.renderErrorAttached = true
    }

    if (!viewerLifecycle.canvasErrorListenersAttached && scene.canvas?.addEventListener) {
        const reportContextLost = event => {
            // Allow WebGL to dispatch context restoration for the recovery handler below.
            event?.preventDefault?.()
            if (viewerLifecycle?.viewer === viewer) {
                viewerLifecycle.webglContextLost = true
            }
            console.error('[LGS1920][Cesium] WebGL context lost.', {
                statusMessage: event?.statusMessage,
                surface:       describeViewerSurface(viewer),
            })
        }

        const reportContextRestored = () => {
            if (viewerLifecycle?.viewer !== viewer) {
                return
            }

            viewerLifecycle.webglContextLost = false
            console.warn('[LGS1920][Cesium] WebGL context restored; restarting the render loop.')
            scheduleViewerRecovery(viewer, {countAttempt: false})
        }
        scene.canvas.addEventListener('webglcontextlost', reportContextLost)
        scene.canvas.addEventListener('webglcontextrestored', reportContextRestored)
        viewerLifecycle.disposers.push(() => {
            scene.canvas.removeEventListener?.('webglcontextlost', reportContextLost)
            scene.canvas.removeEventListener?.('webglcontextrestored', reportContextRestored)
        })
        viewerLifecycle.canvasErrorListenersAttached = true
    }

    const handleViewerSurfaceResize = () => {
        const lifecycle = viewerLifecycle
        if (lifecycle?.viewer !== viewer || isViewerDestroyed(viewer)) {
            return
        }

        if (hasZeroSizedViewerSurface(viewer)) {
            pauseViewerForZeroSizedSurface(viewer)
            return
        }

        if (lifecycle.renderPausedForZeroSize && !lifecycle.webglContextLost) {
            scheduleViewerRecovery(viewer, {countAttempt: false})
        }
    }
    if (typeof globalThis.ResizeObserver === 'function') {
        const resizeObserver = new globalThis.ResizeObserver(handleViewerSurfaceResize)
        if (viewer.container) {
            resizeObserver.observe(viewer.container)
        }
        if (scene.canvas && scene.canvas !== viewer.container) {
            resizeObserver.observe(scene.canvas)
        }
        viewerLifecycle.disposers.push(() => resizeObserver.disconnect())
    }
    else if (globalThis.window?.addEventListener) {
        globalThis.window.addEventListener('resize', handleViewerSurfaceResize)
        viewerLifecycle.disposers.push(() => globalThis.window?.removeEventListener?.('resize', handleViewerSurfaceResize))
    }

    viewer.forceResize?.()
    requestSceneRender(scene)
}

/**
 * Creates the Cesium surface before the asynchronous Studio startup begins.
 * The full application wiring is intentionally left to ensureViewer.
 *
 * @returns {Viewer} A live Cesium viewer.
 */
export const ensureViewerBase = () => {
    const viewer = getOrCreateViewer()
    attachViewerDiagnostics(viewer)
    return viewer
}

/**
 * Gives the static DOM shell a short window to become available before failing.
 * This is intentionally bounded so a real WebGL failure remains visible to startup.
 *
 * @param {{attempts?: number, delayMs?: number}} options Retry configuration.
 * @returns {Promise<Viewer>} A live Cesium viewer.
 */
export const ensureViewerBaseWithRetry = async ({attempts = 4, delayMs = 100} = {}) => {
    let lastError

    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            return ensureViewerBase()
        }
        catch (error) {
            lastError = error
            const containerUnavailable = error?.message === '[LGS1920][Cesium] The #cesium-viewer container is missing.'
            if (attempt === attempts - 1 || !containerUnavailable) {
                break
            }

            console.warn('[LGS1920][Cesium] Viewer bootstrap retry scheduled.', {
                attempt: attempt + 1,
                attempts,
                error:   describeCesiumError(error),
            })
            await new Promise(resolve => globalThis.setTimeout(resolve, delayMs))
        }
    }

    throw lastError
}

/** Restore the configured visible map resolution after startup or viewer recovery. */
export const restoreVisibleViewerResolution = viewer => {
    const resolutionScale = getVisibleViewerResolutionScale()
    if (!viewer || isViewerDestroyed(viewer) || viewer.resolutionScale === resolutionScale) {
        return
    }

    viewer.resolutionScale = resolutionScale
    requestSceneRender(viewer.scene)
}

export const ensureViewer = () => {
    const viewer = ensureViewerBase()

    /**
     * We manage our own camera update event
     *
     * @return {Promise<void>}
     */
    const flushCameraUpdate = async (options = {}) => {
        if (cameraUpdateInProgress) {
            return
        }

        cameraUpdateInProgress = true
        try {
            await __.ui.cameraManager.raiseUpdateEvent(options)
        }
        finally {
            cameraUpdateInProgress = false
        }
    }

    const raiseCameraUpdateEvent = async () => {
        if (__.ui.cameraManager?.isRotating?.() || __.ui.cameraManager?.isFlying?.() || lgs.stores.ui.mainUI.panorama.active) {
            return
        }

        await flushCameraUpdate()
    }

    // Older saved preferences may still request the retired 2D view.
    if (Number(lgs.settings.scene.mode.value) === RETIRED_SCENE_MODE_2D_VALUE) {
        lgs.settings.scene.mode.value = SCENE_MODE_3D.value
    }

    // Change scene mode
    viewer.scene.sceneMode = SceneUtils.modeFromLGSToGIS(lgs.settings.scene.mode)

    // Add some globe parameters
    lgs.scene.globe.enableLighting = false
    lgs.scene.globe.depthTestAgainstTerrain = true
    lgs.scene.globe.baseColor = VIEWER_BASE_COLOR.clone()
    lgs.scene.backgroundColor = VIEWER_BASE_COLOR.clone()

    const cameraController = lgs.scene.screenSpaceCameraController
    if (cameraController) {
        cameraController.enableCollisionDetection = true
        cameraController.maximumTiltAngle = Math.PI / 2
        cameraController.minimumCollisionTerrainHeight = 15000
    }

    //lgs.scene.maximumRenderTimeChange = 0.2
    //lgs.scene.debugShowFramesPerSecond=true

    lgs.scene.shadows = true
    lgs.scene.requestRenderMode = true

    viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK)

    // Manage Camera
    if (!viewerLifecycle.cameraUpdateHandlerAttached) {
        lgs.camera.changed.addEventListener(constrainCameraAboveTerrain)
        lgs.scene.postRender.addEventListener(constrainCameraAboveTerrain)
        lgs.camera.changed.addEventListener(raiseCameraUpdateEvent)
        viewerLifecycle.cameraUpdateHandlerAttached = true
    }

    // Manage events
    if (!viewerLifecycle.canvasEventsInitialized) {
        __.canvasEvents = new CanvasEventManager(lgs.viewer)
        viewerLifecycle.canvasEventsInitialized = true
    }

    requestSceneRender(lgs.scene)

    return viewer
}

export function Viewer() {
    useEffect(() => {
        const viewer = ensureViewer()
        __.ui.replay?.bindCesiumCameraBridge?.()
        return () => disposeViewerSceneRenderScheduler(viewer)
    }, [])

    return (<></>)
}
