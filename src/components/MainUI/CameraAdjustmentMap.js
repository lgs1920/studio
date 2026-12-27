/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentMap.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cartesian2, Cartesian3, CesiumWidget, ImageryLayer, OrthographicFrustum} from 'cesium'
import {IonLayerUtils} from '@Utils/cesium/IonLayerUtils'
import {applyReplayImageryLayerDescriptor, captureReplayImageryLayerDescriptor} from '@Core/ui/replay/ReplaySceneDescriptor'
import {getMainSceneCameraPivot, pickMainSceneWorldPosition} from '@Core/ui/MainSceneCameraPivot'
import {createCameraAdjustmentWeather} from './CameraAdjustmentWeather'

/** Pixel width and height of the square overhead map capture. */
export const CAMERA_ADJUSTMENT_MAP_SIZE = 512
/** Resolve the source map's range and ground spacing at the preview's pixel density.
 * @param {Object} source - Active Cesium source scene.
 * @param {number} previewPixelWidth - Preview width in CSS pixels.
 * @returns {{range: number, previewWidth: number}|null} Source camera scale.
 */
const resolveSourceCameraScale = (source, previewPixelWidth) => {
    const camera = source?.camera
    const canvas = source?.canvas
    const frustum = camera?.frustum
    const bufferWidth = Number(canvas?.width)
    const bufferHeight = Number(canvas?.height)
    const clientWidth = Number(canvas?.clientWidth || bufferWidth)
    const clientHeight = Number(canvas?.clientHeight || bufferHeight)
    if (!camera || !frustum || !(clientWidth > 0) || !(clientHeight > 0)) {
        return null
    }

    const screenCenter = new Cartesian2(clientWidth / 2, clientHeight / 2)
    const target = pickMainSceneWorldPosition(source, camera, screenCenter)
        ?? getMainSceneCameraPivot(source, camera)
    const cameraPosition = camera.positionWC ?? camera.position
    const range = target && cameraPosition
        ? Cartesian3.distance(cameraPosition, target)
        : Number(camera.positionCartographic?.height)
    const sampleRadius = Math.min(4, clientHeight / 4)
    const upperGroundPosition = pickMainSceneWorldPosition(
        source,
        camera,
        new Cartesian2(screenCenter.x, screenCenter.y - sampleRadius),
    )
    const lowerGroundPosition = pickMainSceneWorldPosition(
        source,
        camera,
        new Cartesian2(screenCenter.x, screenCenter.y + sampleRadius),
    )
    const sampledGroundHeight = upperGroundPosition && lowerGroundPosition
        ? Cartesian3.distance(upperGroundPosition, lowerGroundPosition) / (sampleRadius * 2)
        : 0
    if (sampledGroundHeight > 0) {
        return {
            range: Number.isFinite(range) && range > 0 ? range : 0,
            previewWidth: sampledGroundHeight * previewPixelWidth,
        }
    }

    const fov = Number(frustum.fov)
    const aspectRatio = Number(frustum.aspectRatio) > 0
        ? Number(frustum.aspectRatio)
        : clientWidth / clientHeight
    let viewHeight = 0

    if (Number.isFinite(fov) && fov > 0 && fov < Math.PI && Number.isFinite(range) && range > 0) {
        const verticalFov = aspectRatio > 1
            ? 2 * Math.atan(Math.tan(fov / 2) / aspectRatio)
            : fov
        viewHeight = 2 * range * Math.tan(verticalFov / 2)
    }
    else {
        const orthographicWidth = Number(frustum.width)
        const top = Number(frustum.top)
        const bottom = Number(frustum.bottom)
        const near = Number(frustum.near)
        if (Number.isFinite(top) && Number.isFinite(bottom) && top > bottom) {
            const perspectiveScale = Number(frustum.projectionMatrix?.[11]) === -1 && near > 0
                ? range / near
                : 1
            viewHeight = (top - bottom) * perspectiveScale
        }
        else if (Number.isFinite(orthographicWidth) && orthographicWidth > 0 && aspectRatio > 0) {
            viewHeight = orthographicWidth / aspectRatio
        }
        else if (Number.isFinite(range) && range > 0 && near > 0 && frustum.fov > 0) {
            viewHeight = 2 * range * Math.tan(frustum.fov / 2)
        }
    }

    return {
        range: Number.isFinite(range) && range > 0 ? range : 0,
        previewWidth: viewHeight > 0 ? viewHeight * previewPixelWidth / clientHeight : 0,
    }
}

/** Render the diagram footprint with its own overhead view of the active imagery providers.
 * @param {Document} document - Owner document for the offscreen viewer.
 * @param {Object} source - Main Cesium scene supplying imagery and 3D tiles.
 * @param {Function} onFrame - Receives a usable preview frame.
 * @param {Function} onUnavailable - Receives preview setup or render failures.
 * @param {Function} [onStarted] - Receives the first render with an active map source.
 * @param {Object} [initialWeatherSettings] - Application weather settings for the preview scene.
 */
export const createCameraAdjustmentMap = (
    document,
    source,
    onFrame,
    onUnavailable,
    onStarted = () => {},
    initialWeatherSettings = globalThis.lgs?.settings?.ui?.weather,
) => {
    const imagery = source.imageryLayers
    const container = document.createElement('div')
    container.setAttribute('aria-hidden', 'true')
    Object.assign(container.style, {
        position: 'fixed',
        left: `-${CAMERA_ADJUSTMENT_MAP_SIZE}px`,
        top: '0',
        width: `${CAMERA_ADJUSTMENT_MAP_SIZE}px`,
        height: `${CAMERA_ADJUSTMENT_MAP_SIZE}px`,
        pointerEvents: 'none',
    })
    document.body.append(container)
    let widget
    try {
        widget = new CesiumWidget(container, {
            baseLayer: false,
            terrainProvider: source.globe?.terrainProvider ?? undefined,
            skyBox: false,
            skyAtmosphere: false,
            useDefaultRenderLoop: false,
            targetFrameRate: 30,
            contextOptions: {
                webgl: {antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: true},
            },
            msaaSamples: 1,
            showRenderLoopErrors: false,
        })
    }
    catch (error) {
        container.remove()
        throw error
    }

    const {scene} = widget
    scene.screenSpaceCameraController.enableInputs = false
    scene.globe.showGroundAtmosphere = false
    scene.camera.frustum = new OrthographicFrustum({width: 1, aspectRatio: 1})
    let view
    let footprintSpan = 0
    let footprintHeading = 0
    let previewCameraState = null
    let sourceLayers = []
    let lastTileLoadQueueLength = null
    let imageryTileProgressed = false
    let visibleTilesForCurrentView = false
    let pending = false
    let capturePending = false
    let startNotificationPending = false
    let viewRevision = 0
    let pendingRevision = 0
    let capturedReadyRevision = -1
    let failed = false
    let disposed = false
    let tileSetRevision = 0
    let tileSetLoadPending = false
    let tileSetDefinitions = []
    let tileSets = []
    let tileSetListeners = []
    let sourceBase3dTileset = null
    let sourceBase3dImageryListeners = []
    const targetBase3dImagerySources = new WeakMap()

    const hasSources = () => sourceLayers.length > 0 || tileSets.length > 0 || tileSetLoadPending

    const removeTileSets = () => {
        tileSetListeners.forEach(remove => remove())
        tileSetListeners = []
        tileSets.forEach(tileset => scene.primitives.remove(tileset, true))
        tileSets = []
    }

    /** Request rendering and optionally capture the next usable map frame.
     * @param {boolean} [capture=true] - Whether to capture the next usable map frame.
     */
    const requestFrame = (capture = true) => {
        if (view && hasSources() && !failed) {
            pending = true
            pendingRevision = viewRevision
            if (capture) {
                capturePending = true
            }
            widget.useDefaultRenderLoop = true
        }
        else if (!hasSources()) {
            pending = false
            capturePending = false
            widget.useDefaultRenderLoop = false
        }
    }

    let weatherEffects
    try {
        weatherEffects = createCameraAdjustmentWeather({
            scene,
            source,
            initialSettings: initialWeatherSettings,
        })
    }
    catch (error) {
        try {
            widget.destroy()
        }
        finally {
            container.remove()
        }
        throw error
    }

    /** Update isolated weather effects and request a fresh map capture. */
    const setWeather = settings => {
        const updated = weatherEffects.setSettings(settings)
        if (updated) {
            requestFrame()
        }
        return updated
    }

    /** Keep the isolated globe on the terrain provider selected by the main scene. */
    const synchronizeTerrainProvider = () => {
        const terrainProvider = source.globe?.terrainProvider
        if (!terrainProvider || scene.globe.terrainProvider === terrainProvider) {
            return false
        }

        scene.globe.terrainProvider = terrainProvider
        requestFrame()
        return true
    }

    /** Keep a cloned tileset at the active source's detail threshold. */
    const synchronizeTilesetDetail = tileset => {
        const sourceError = Number(sourceBase3dTileset?.maximumScreenSpaceError)
        if (Number.isFinite(sourceError) && sourceError > 0) {
            tileset.maximumScreenSpaceError = sourceError
        }
    }

    /** Match the source view scale while keeping preview tile detail bounded by the source. */
    const synchronizePreviewCamera = (force = false) => {
        if (!view || !(footprintSpan > 0)) {
            return false
        }

        const sourceScale = resolveSourceCameraScale(source, CAMERA_ADJUSTMENT_MAP_SIZE)
        const heights = view.heights ?? []
        const maximumHeight = Math.max(0, ...heights)
        const minimumHeight = Math.min(0, ...heights)
        const sourceWidth = sourceScale?.previewWidth ?? 0
        const frustumWidth = Math.max(footprintSpan, sourceWidth)
        const sourceRange = sourceScale?.range ?? 0
        const altitude = maximumHeight + Math.max(footprintSpan * 2, frustumWidth, sourceRange)
        const widthChanged = !previewCameraState
            || Math.abs(frustumWidth - previewCameraState.width) > Math.max(1, frustumWidth * 0.01)
        const altitudeChanged = !previewCameraState
            || Math.abs(altitude - previewCameraState.altitude) > Math.max(1, altitude * 0.01)
        const cameraChanged = force || widthChanged || altitudeChanged
        const appliedWidth = cameraChanged ? frustumWidth : previewCameraState.width
        const sourceGlobeError = Number(source.globe?.maximumScreenSpaceError)
        const globeError = Number.isFinite(sourceGlobeError) && sourceGlobeError > 0 ? sourceGlobeError : 1.5
        const detailChanged = !previewCameraState
            || globeError !== previewCameraState.globeError
        if (!cameraChanged && !detailChanged) {
            return false
        }

        if (cameraChanged) {
            const center = view.positions[(view.positions.length - 1) / 2]
            if (!center) {
                return false
            }
            const destination = view.ellipsoid.cartographicToCartesian({...center, height: altitude})
            const camera = scene.camera
            camera.setView({
                destination,
                orientation: {heading: footprintHeading - Math.PI / 2, pitch: -Math.PI / 2, roll: 0},
            })
            camera.frustum.width = frustumWidth
            camera.frustum.near = 0.1
            camera.frustum.far = altitude - minimumHeight + Math.max(footprintSpan * 2, frustumWidth)
        }
        scene.globe.maximumScreenSpaceError = globeError
        tileSets.forEach(synchronizeTilesetDetail)
        previewCameraState = {
            altitude: cameraChanged ? altitude : previewCameraState.altitude,
            width: appliedWidth,
            globeError,
        }
        requestFrame()
        return true
    }

    /** Copy non-overlay imagery attached to the active 3D base onto its preview clone. */
    const synchronizeBase3dImagery = targetTileset => {
        const targetLayers = targetTileset?.imageryLayers
        if (!targetLayers) {
            return
        }

        const sourceLayers = Array.from({length: sourceBase3dTileset?.imageryLayers?.length ?? 0}, (_, index) => (
            sourceBase3dTileset.imageryLayers.get(index)
        )).filter(layer => layer !== globalThis.lgs?.theLayerOverlay && layer?.show && layer.imageryProvider)
        const previousLayers = targetBase3dImagerySources.get(targetTileset) ?? []
        if (sourceLayers.length !== previousLayers.length || sourceLayers.some((layer, index) => layer !== previousLayers[index])) {
            targetLayers.removeAll()
            sourceLayers.forEach(layer => targetLayers.add(new ImageryLayer(layer.imageryProvider, {
                rectangle: layer.rectangle,
            })))
            targetBase3dImagerySources.set(targetTileset, sourceLayers)
        }

        sourceLayers.forEach((layer, index) => {
            applyReplayImageryLayerDescriptor(
                targetLayers.get(index),
                captureReplayImageryLayerDescriptor(layer),
            )
        })
    }

    const refreshBase3dImagery = () => {
        tileSets.forEach(synchronizeBase3dImagery)
        requestFrame()
    }

    const setSourceBase3dTileset = tileset => {
        if (sourceBase3dTileset !== tileset) {
            sourceBase3dImageryListeners.forEach(remove => remove())
            sourceBase3dImageryListeners = []
            sourceBase3dTileset = tileset ?? null
            const layers = sourceBase3dTileset?.imageryLayers
            if (layers) {
                sourceBase3dImageryListeners = [
                    layers.layerAdded,
                    layers.layerRemoved,
                    layers.layerMoved,
                    layers.layerShownOrHidden,
                ].filter(event => event?.addEventListener)
                    .map(event => event.addEventListener(refreshBase3dImagery))
                    .filter(remove => typeof remove === 'function')
            }
        }
        refreshBase3dImagery()
    }

    /** Mirror layer order and display settings while keeping each Cesium layer scene-local. */
    const refreshLayers = () => {
        const hadSources = hasSources()
        const layers = Array.from({length: imagery.length}, (_, index) => imagery.get(index))
            .filter(layer => layer !== globalThis.lgs?.theLayerOverlay
                && source.globe?.show !== false
                && layer.show
                && layer.imageryProvider)
        if (layers.length !== sourceLayers.length || layers.some((layer, index) => layer !== sourceLayers[index])) {
            sourceLayers = layers
            lastTileLoadQueueLength = null
            imageryTileProgressed = false
            capturedReadyRevision = -1
            scene.imageryLayers.removeAll()
            sourceLayers.forEach(layer => scene.imageryLayers.add(new ImageryLayer(layer.imageryProvider, {
                rectangle: layer.rectangle,
            })))
        }
        sourceLayers.forEach((layer, index) => {
            applyReplayImageryLayerDescriptor(scene.imageryLayers.get(index), captureReplayImageryLayerDescriptor(layer))
        })
        requestFrame()
        if (hadSources && !hasSources()) {
            onUnavailable()
        }
    }

    /** Recreate the active 3D base when the selected base source changes. */
    const synchronizeTilesets = definitions => {
        const nextDefinitions = (definitions ?? []).filter(definition => definition && definition.show !== false)
        if (nextDefinitions.length === tileSetDefinitions.length
            && nextDefinitions.every((definition, index) => definition === tileSetDefinitions[index])) {
            return
        }

        tileSetDefinitions = nextDefinitions
        const revision = ++tileSetRevision
        visibleTilesForCurrentView = false
        capturedReadyRevision = -1
        removeTileSets()
        tileSetLoadPending = nextDefinitions.length > 0
        if (!tileSetLoadPending) {
            requestFrame()
            return
        }

        requestFrame()
        const requests = nextDefinitions.map(definition => Promise.resolve().then(() => IonLayerUtils.createTileset(definition)))
        void Promise.allSettled(requests).then(results => {
            results.forEach(result => {
                if (result.status === 'rejected') {
                    console.warn('Unable to load the camera-adjustment 3D base', result.reason?.message ?? result.reason)
                }
            })
            const created = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : [])
            if (disposed || failed || revision !== tileSetRevision) {
                created.forEach(tileset => tileset.destroy?.())
                return
            }

            tileSetLoadPending = false
            created.forEach(tileset => {
                synchronizeTilesetDetail(tileset)
                scene.primitives.add(tileset)
                tileSets.push(tileset)
                synchronizeBase3dImagery(tileset)
                for (const event of [
                    tileset.loadProgress,
                    tileset.initialTilesLoaded,
                    tileset.allTilesLoaded,
                    tileset.tileFailed,
                ]) {
                    if (event?.addEventListener) {
                        tileSetListeners.push(event.addEventListener(() => requestFrame(false)))
                    }
                }
                if (tileset.tileVisible?.addEventListener) {
                    // Cesium raises this during traversal; postRender can capture the same visible tile.
                    tileSetListeners.push(tileset.tileVisible.addEventListener(() => {
                        visibleTilesForCurrentView = true
                    }))
                }
            })
            if (!hasSources()) {
                onUnavailable()
            }
            requestFrame()
        })
    }

    const removeListeners = [
        imagery.layerAdded, imagery.layerRemoved, imagery.layerMoved, imagery.layerShownOrHidden,
    ].map(event => event.addEventListener(refreshLayers))
    const removeSourceCameraListener = source.camera?.changed?.addEventListener(() => synchronizePreviewCamera())
    if (removeSourceCameraListener) {
        removeListeners.push(removeSourceCameraListener)
    }
    const removeTerrainProviderListener = source.globe?.terrainProviderChanged?.addEventListener(
        synchronizeTerrainProvider,
    )
    if (removeTerrainProviderListener) {
        removeListeners.push(removeTerrainProviderListener)
    }
    // Let the first completed imagery request unlock a partial capture while other tiles continue loading.
    const removeGlobeTileListener = scene.globe.tileLoadProgressEvent?.addEventListener(pendingTileCount => {
        const nextCount = Number(pendingTileCount)
        if (Number.isFinite(nextCount)) {
            if (lastTileLoadQueueLength !== null && nextCount < lastTileLoadQueueLength) {
                imageryTileProgressed = true
            }
            lastTileLoadQueueLength = nextCount
        }
        requestFrame(false)
    })
    if (removeGlobeTileListener) {
        removeListeners.push(removeGlobeTileListener)
    }
    removeListeners.push(scene.postRender.addEventListener(() => {
        if (pending) {
            const completedRevision = pendingRevision
            const imageryProvidersReady = sourceLayers.every(layer => layer.imageryProvider?.ready !== false)
            const hasRenderableSource = tileSets.length > 0
                || (scene.globe.show && sourceLayers.some(layer => layer.imageryProvider?.ready !== false))
            if (startNotificationPending && hasRenderableSource) {
                startNotificationPending = false
                onStarted(completedRevision)
            }
            const globeReady = !scene.globe.show
                || (imageryProvidersReady && scene.globe.tilesLoaded !== false)
            const tilesetsReady = !tileSetLoadPending && tileSets.every(tileset => tileset.tilesLoaded !== false)
            const imageryReady = sourceLayers.length > 0 && scene.globe.show && globeReady
            const imageryCanCapture = sourceLayers.length > 0
                && scene.globe.show
                && imageryProvidersReady
                && (scene.globe.tilesLoaded !== false || imageryTileProgressed)
            const tilesetsHaveVisibleContent = !tileSetLoadPending
                && tileSets.length > 0
                && visibleTilesForCurrentView
            const tilesetsOnlyCanCapture = sourceLayers.length === 0
                && tileSets.length > 0
                && (tilesetsReady || tilesetsHaveVisibleContent)
            const canCapture = imageryCanCapture || tilesetsOnlyCanCapture
            const tilesetsOnlyReady = sourceLayers.length === 0 && tileSets.length > 0 && tilesetsReady
            const ready = (imageryReady || tilesetsOnlyReady) && tilesetsReady
            // Capture one useful partial frame, then refresh it when the complete view is ready.
            if (canCapture && (capturePending || (ready && capturedReadyRevision !== completedRevision))) {
                onFrame(scene, completedRevision)
                capturePending = false
                if (ready) {
                    capturedReadyRevision = completedRevision
                }
            }
            if (ready) {
                pending = false
                widget.useDefaultRenderLoop = false
            }
        }
    }))
    removeListeners.push(scene.renderError.addEventListener((_renderedScene, error) => {
        failed = true
        pending = false
        widget.useDefaultRenderLoop = false
        console.error('Camera-adjustment map viewer stopped rendering', error)
        onUnavailable()
    }))

    /** Aim straight down with enough margin for the complete relief mesh. */
    const update = (ground, span, heading, revision, definitions = [], base3dTileset = null) => {
        if (failed) {
            return false
        }
        if (viewRevision !== revision) {
            lastTileLoadQueueLength = null
            imageryTileProgressed = false
            visibleTilesForCurrentView = false
        }
        view = ground
        viewRevision = revision
        startNotificationPending = true
        footprintSpan = span
        footprintHeading = heading
        scene.globe.show = source.globe?.show !== false
        setSourceBase3dTileset(base3dTileset)
        synchronizePreviewCamera(true)
        refreshLayers()
        synchronizeTilesets(definitions)
        if (!hasSources()) {
            onUnavailable()
            return false
        }
        requestFrame()
        return true
    }

    /** Release the preview render loop, layer listeners, and WebGL context. */
    const dispose = () => {
        disposed = true
        tileSetRevision += 1
        removeListeners.forEach(remove => remove())
        sourceBase3dImageryListeners.forEach(remove => remove())
        removeTileSets()
        try {
            weatherEffects.destroy()
        }
        finally {
            try {
                widget.destroy()
            }
            finally {
                container.remove()
            }
        }
    }

    /** Report whether imagery or a 3D base can supply the current footprint. */
    const hasImagery = () => !failed && hasSources()

    return {update, setWeather, dispose, hasImagery}
}
