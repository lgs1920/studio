/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentTileMap.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cartesian3, Cartographic} from 'cesium'
import {
    Color,
    LinearFilter,
    OrthographicCamera,
    RGBAFormat,
    Scene,
    SRGBColorSpace,
    Texture,
    UnsignedByteType,
    Vector3,
    WebGLRenderTarget,
} from 'three'
import {TilesRenderer} from '3d-tiles-renderer/three'
import {
    GeneratedSurfacePlugin,
    ImageOverlayPlugin,
    UpdateOnChangePlugin,
    XYZTilesOverlay,
} from '3d-tiles-renderer/three/plugins'

/** Pixel width and height of the camera-adjustment map texture. */
export const CAMERA_ADJUSTMENT_MAP_SIZE = 768

const MAP_MARGIN = 1.15
const FALLBACK_MAXIMUM_LEVEL = 22
const TILE_RETRY_LIMIT = 4
const TILE_RETRY_DELAY_MS = 60
const PROJECTION_SAMPLE_COUNT = 16
const _projectedPosition = new Cartesian3()
const _cameraTarget = new Vector3()
const _clearColor = new Color()

/** Keep a longitude close to the tiling rectangle center. */
const unwrapLongitude = (longitude, reference) => {
    let result = longitude
    while (result - reference > Math.PI) result -= Math.PI * 2
    while (result - reference < -Math.PI) result += Math.PI * 2
    return result
}

/** Project a cartographic point through the source provider's native projection. */
const projectCartographic = (projection, longitude, latitude, target = _projectedPosition) => {
    const position = projection.project(new Cartographic(longitude, latitude, 0), target)
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
        return null
    }
    return position
}

/** Create the projection contract used by generated map tiles and the relief UVs. */
const createProjectionAdapter = (sourceProjection, rectangle, coverageRectangle, tileScheme) => {
    if (!sourceProjection?.project || !sourceProjection?.unproject || !rectangle) {
        return null
    }

    let east = rectangle.east
    if (east < rectangle.west) east += Math.PI * 2
    const centerLongitude = (rectangle.west + east) / 2
    const bounds = [rectangle.west, rectangle.south, east, rectangle.north]
    const coverage = coverageRectangle ?? rectangle
    const coverageWest = unwrapLongitude(coverage.west, centerLongitude)
    let coverageEast = unwrapLongitude(coverage.east, centerLongitude)
    if (coverageEast <= coverageWest) coverageEast += Math.PI * 2
    const contentBounds = [coverageWest, coverage.south, coverageEast, coverage.north]
    const projectedBounds = {minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity}
    for (let row = 0; row <= PROJECTION_SAMPLE_COUNT; row += 1) {
        const latitude = rectangle.south + (rectangle.north - rectangle.south) * row / PROJECTION_SAMPLE_COUNT
        for (let column = 0; column <= PROJECTION_SAMPLE_COUNT; column += 1) {
            const longitude = rectangle.west + (east - rectangle.west) * column / PROJECTION_SAMPLE_COUNT
            const point = projectCartographic(sourceProjection, longitude, latitude, new Cartesian3())
            if (!point) continue
            projectedBounds.minX = Math.min(projectedBounds.minX, point.x)
            projectedBounds.minY = Math.min(projectedBounds.minY, point.y)
            projectedBounds.maxX = Math.max(projectedBounds.maxX, point.x)
            projectedBounds.maxY = Math.max(projectedBounds.maxY, point.y)
        }
    }

    const extentX = projectedBounds.maxX - projectedBounds.minX
    const extentY = projectedBounds.maxY - projectedBounds.minY
    if (!(extentX > 0) || !(extentY > 0)) {
        return null
    }

    /** Convert a geographic position into the source's normalized image space. */
    const fromCartographicToNormalized = (longitude, latitude, target = [0, 0]) => {
        const unwrapped = unwrapLongitude(longitude, centerLongitude)
        const point = projectCartographic(sourceProjection, unwrapped, latitude)
        if (!point) return target
        target[0] = (point.x - projectedBounds.minX) / extentX
        target[1] = (point.y - projectedBounds.minY) / extentY
        return target
    }

    /** Convert a normalized image position back to cartographic coordinates. */
    const fromNormalizedToCartographic = (x, y, target = [0, 0]) => {
        const projected = new Cartesian3(
            projectedBounds.minX + x * extentX,
            projectedBounds.minY + y * extentY,
            0,
        )
        const cartographic = sourceProjection.unproject(projected, new Cartographic())
        target[0] = cartographic.longitude
        target[1] = cartographic.latitude
        return target
    }

    /** Clamp a projected or normalized range to the provider's tiling rectangle. */
    const clampToBounds = (range, normalized = false) => {
        const clampMinX = normalized ? 0 : bounds[0]
        const clampMinY = normalized ? 0 : bounds[1]
        const clampMaxX = normalized ? 1 : bounds[2]
        const clampMaxY = normalized ? 1 : bounds[3]
        return [
            Math.max(clampMinX, Math.min(clampMaxX, range[0])),
            Math.max(clampMinY, Math.min(clampMaxY, range[1])),
            Math.max(clampMinX, Math.min(clampMaxX, range[2])),
            Math.max(clampMinY, Math.min(clampMaxY, range[3])),
        ]
    }

    return {
        isCartographic: true,
        isMercator: /WebMercator/i.test(sourceProjection.constructor?.name ?? ''),
        tileCountX: tileScheme.getNumberOfXTilesAtLevel(0),
        tileCountY: tileScheme.getNumberOfYTilesAtLevel(0),
        getBounds: () => [...bounds],
        getProjectedExtents: () => [extentX, extentY],
        fromCartographicToNormalized,
        fromNormalizedToCartographic,
        fromCartographicToNormalizedRange: range => [
            ...fromCartographicToNormalized(range[0], range[1]),
            ...fromCartographicToNormalized(range[2], range[3]),
        ],
        fromNormalizedToCartographicRange: range => [
            ...fromNormalizedToCartographic(range[0], range[1]),
            ...fromNormalizedToCartographic(range[2], range[3]),
        ],
        getDerivativeAtNormalizedPoint: (x, y, target = [0, 0]) => {
            const epsilon = 1e-5
            const left = fromNormalizedToCartographic(Math.max(0, x - epsilon), y)
            const right = fromNormalizedToCartographic(Math.min(1, x + epsilon), y)
            const bottom = fromNormalizedToCartographic(x, Math.max(0, y - epsilon))
            const top = fromNormalizedToCartographic(x, Math.min(1, y + epsilon))
            target[0] = Math.abs(right[0] - left[0]) / Math.max(1e-9, Math.min(1, x + epsilon) - Math.max(0, x - epsilon))
            target[1] = Math.abs(top[1] - bottom[1]) / Math.max(1e-9, Math.min(1, y + epsilon) - Math.max(0, y - epsilon))
            return target
        },
        clampToBounds,
        projectedBounds,
        bounds,
        contentBounds,
        centerLongitude,
        extentX,
        extentY,
    }
}

/** Delay a throttled imagery request while allowing tile cancellation. */
const waitForTileRetry = (delay, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) {
        reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'))
        return
    }

    const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', handleAbort)
        resolve()
    }, delay)
    /** Cancel a scheduled retry when the package releases the source tile. */
    const handleAbort = () => {
        window.clearTimeout(timer)
        signal.removeEventListener('abort', handleAbort)
        reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', handleAbort, {once: true})
})

/** Apply Cesium layer display filters before the image enters the shared tile cache. */
const applyLayerFilter = (image, layer, document) => {
    const brightness = Number.isFinite(layer.brightness) ? layer.brightness : 1
    const contrast = Number.isFinite(layer.contrast) ? layer.contrast : 1
    const saturation = Number.isFinite(layer.saturation) ? layer.saturation : 1
    const hue = Number.isFinite(layer.hue) ? layer.hue * 180 / Math.PI : 0
    if (brightness === 1 && contrast === 1 && saturation === 1 && hue === 0) {
        return image
    }

    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (!context) return image
    context.filter = `brightness(${brightness}) contrast(${contrast}) saturate(${saturation}) hue-rotate(${hue}deg)`
    context.drawImage(image, 0, 0)
    context.filter = 'none'
    return canvas
}

/** Build a tile overlay that delegates image acquisition to a Cesium imagery provider. */
const createProviderOverlay = (layer, document) => {
    const provider = layer?.imageryProvider
    const scheme = provider?.tilingScheme
    const rectangle = scheme?.rectangle
    const coverageRectangle = layer?.rectangle ?? provider?.rectangle ?? rectangle
    if (!provider?.requestImage || !scheme?.getNumberOfXTilesAtLevel || !scheme?.getNumberOfYTilesAtLevel) {
        return null
    }

    const projection = createProjectionAdapter(scheme.projection, rectangle, coverageRectangle, scheme)
    if (!projection) return null

    const minimumLevel = Math.min(24, Math.max(0, Number(provider.minimumLevel) || 0))
    const maximumLevel = Math.max(
        minimumLevel,
        Math.min(24, Number.isFinite(provider.maximumLevel) ? provider.maximumLevel : FALLBACK_MAXIMUM_LEVEL),
    )
    const tileWidth = Math.max(1, Number(provider.tileWidth) || 256)
    const tileHeight = Math.max(1, Number(provider.tileHeight) || tileWidth)
    const overlay = new XYZTilesOverlay({
        levels: maximumLevel + 1,
        projection: 'EPSG:3857',
        tileDimension: tileWidth,
        url: 'camera-adjustment://{z}/{x}/{y}',
        opacity: Number.isFinite(layer.alpha) ? layer.alpha : 1,
    })
    const imageSource = overlay.imageSource
    imageSource.init = async () => {
        const tiling = imageSource.tiling
        tiling.setProjection(projection)
        tiling.flipY = true
        tiling.setContentBounds(...projection.contentBounds)
        for (let level = minimumLevel; level <= maximumLevel; level += 1) {
            const tileCountX = scheme.getNumberOfXTilesAtLevel(level)
            const tileCountY = scheme.getNumberOfYTilesAtLevel(level)
            const nextTileCountX = level < maximumLevel ? scheme.getNumberOfXTilesAtLevel(level + 1) : tileCountX * 2
            const nextTileCountY = level < maximumLevel ? scheme.getNumberOfYTilesAtLevel(level + 1) : tileCountY * 2
            const tileSplitX = nextTileCountX / tileCountX
            const tileSplitY = nextTileCountY / tileCountY
            if (!Number.isInteger(tileSplitX) || !Number.isInteger(tileSplitY)) {
                throw new Error('The active imagery tiling scheme does not have integer tile splits')
            }
            tiling.setLevel(level, {
                tileCountX,
                tileCountY,
                tilePixelWidth: tileWidth,
                tilePixelHeight: tileHeight,
                pixelWidth: tileCountX * tileWidth,
                pixelHeight: tileCountY * tileHeight,
                tileSplitX,
                tileSplitY,
            })
        }
    }
    imageSource.fetchItem = async ([x, y, level], signal) => {
        for (let attempt = 0; attempt < TILE_RETRY_LIMIT; attempt += 1) {
            signal?.throwIfAborted?.()
            const imageRequest = provider.requestImage(x, y, level)
            if (imageRequest === undefined) {
                if (attempt + 1 < TILE_RETRY_LIMIT) {
                    await waitForTileRetry(TILE_RETRY_DELAY_MS * (attempt + 1), signal)
                    continue
                }
                throw new Error('The active imagery provider did not return a tile image')
            }

            const image = await imageRequest
            if (!image?.width || !image?.height) {
                throw new Error('The active imagery provider returned an empty tile image')
            }
            signal?.throwIfAborted?.()
            const texture = new Texture(applyLayerFilter(image, layer, document))
            texture.colorSpace = SRGBColorSpace
            texture.generateMipmaps = false
            texture.needsUpdate = true
            return texture
        }
        return null
    }

    if (layer.color?.red !== undefined) {
        overlay.color = new Color(layer.color.red, layer.color.green, layer.color.blue)
    }
    return {overlay, layer, projection}
}

/** Return the visible Cesium imagery layers in their compositing order. */
const visibleImageryLayers = source => {
    const imagery = source?.imageryLayers
    if (!imagery || source.globe?.show === false) return []
    return Array.from({length: imagery.length}, (_, index) => imagery.get(index))
        .filter(layer => layer?.show !== false && layer.imageryProvider && (layer.alpha ?? 1) > 0)
}

/** Create a package-backed map tile renderer for the isolated drone preview. */
export const createCameraAdjustmentTileMap = (document, source, renderer, onFrame, onUnavailable, onRequestRender) => {
    if (!source?.imageryLayers || !renderer) {
        onUnavailable()
        return {update: () => false, render: () => false, projectToUv: () => null, dispose: () => {}}
    }

    const mapScene = new Scene()
    const mapCamera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 2)
    mapCamera.position.set(0, 0, 1)
    mapCamera.lookAt(0, 0, 0)
    mapScene.add(mapCamera)
    const renderTarget = new WebGLRenderTarget(CAMERA_ADJUSTMENT_MAP_SIZE, CAMERA_ADJUSTMENT_MAP_SIZE, {
        depthBuffer: true,
        format: RGBAFormat,
        magFilter: LinearFilter,
        minFilter: LinearFilter,
        stencilBuffer: false,
        type: UnsignedByteType,
    })
    renderTarget.texture.colorSpace = SRGBColorSpace
    renderTarget.texture.generateMipmaps = false

    let disposed = false
    let dirty = true
    let revision = 0
    let view = null
    let mapBounds = null
    let projection = null
    let projectionAspect = 1
    let tiles = null
    let previousLayers = []
    let removeLayerListeners = []
    let removeTileListeners = []

    /** Notify the Three.js preview that a package tile state transition needs a frame. */
    const markDirty = () => {
        dirty = true
        onRequestRender()
    }

    /** Dispose the current renderer and release its generated tile textures. */
    const disposeTiles = () => {
        removeTileListeners.forEach(remove => remove())
        removeTileListeners = []
        if (tiles) {
            mapScene.remove(tiles.group)
            tiles.dispose()
            tiles = null
        }
    }

    /** Rebuild the generated surface when the active imagery stack changes. */
    const refreshLayers = () => {
        const layers = visibleImageryLayers(source)
        const signature = layers.map(layer => [
            layer,
            layer.imageryProvider,
            layer.alpha,
            layer.brightness,
            layer.contrast,
            layer.saturation,
            layer.hue,
            layer.color?.red,
            layer.color?.green,
            layer.color?.blue,
        ])
        const unchanged = signature.length === previousLayers.length
            && signature.every((entry, index) => entry.every((value, field) => value === previousLayers[index][field]))
        if (unchanged) return

        previousLayers = signature
        disposeTiles()
        const overlays = layers.map(layer => createProviderOverlay(layer, document)).filter(Boolean)
        if (!overlays.length) {
            projection = null
            mapBounds = null
            onUnavailable()
            return
        }

        projection = overlays[0].projection
        projectionAspect = projection.extentX / projection.extentY
        tiles = new TilesRenderer()
        tiles.registerPlugin(new UpdateOnChangePlugin())
        tiles.registerPlugin(new ImageOverlayPlugin({
            overlays: overlays.map(entry => entry.overlay),
            renderer,
            resolution: CAMERA_ADJUSTMENT_MAP_SIZE,
            enableTileSplitting: true,
        }))
        tiles.registerPlugin(new GeneratedSurfacePlugin({
            overlay: overlays[0].overlay,
            projection: 'source',
            applyOverlayTexture: false,
        }))
        tiles.setCamera(mapCamera)
        tiles.setResolution(mapCamera, CAMERA_ADJUSTMENT_MAP_SIZE, CAMERA_ADJUSTMENT_MAP_SIZE)
        mapScene.add(tiles.group)

        /** Re-render when tile selection or loaded imagery changes. */
        const handleTileChange = () => markDirty()

        /** Keep a provider failure visible to the preview's existing unavailable state. */
        const handleTileError = () => {
            if (!tiles?.root) onUnavailable()
            markDirty()
        }
        tiles.addEventListener('needs-update', handleTileChange)
        tiles.addEventListener('load-model', handleTileChange)
        tiles.addEventListener('dispose-model', handleTileChange)
        tiles.addEventListener('load-error', handleTileError)
        removeTileListeners = [
            () => tiles?.removeEventListener('needs-update', handleTileChange),
            () => tiles?.removeEventListener('load-model', handleTileChange),
            () => tiles?.removeEventListener('dispose-model', handleTileChange),
            () => tiles?.removeEventListener('load-error', handleTileError),
        ]

        if (view) {
            update(view.ground, view.span, view.heading, view.revision)
        }
        else {
            markDirty()
        }
    }

    /** Compute a square, padded projection window around the sampled terrain grid. */
    const setMapView = ground => {
        if (!projection || !ground?.positions?.length) return false
        const projected = ground.positions.map(position => {
            const normalized = projection.fromCartographicToNormalized(position.longitude, position.latitude)
            return [normalized[0] * projectionAspect - projectionAspect / 2, normalized[1] - 0.5]
        })
        const minX = Math.min(...projected.map(position => position[0]))
        const maxX = Math.max(...projected.map(position => position[0]))
        const minY = Math.min(...projected.map(position => position[1]))
        const maxY = Math.max(...projected.map(position => position[1]))
        let width = Math.max(maxX - minX, 1e-9) * MAP_MARGIN
        let height = Math.max(maxY - minY, 1e-9) * MAP_MARGIN
        const aspect = CAMERA_ADJUSTMENT_MAP_SIZE / CAMERA_ADJUSTMENT_MAP_SIZE
        if (width / height < aspect) width = height * aspect
        else height = width / aspect
        const centerX = (minX + maxX) / 2
        const centerY = (minY + maxY) / 2
        mapBounds = {
            left: centerX - width / 2,
            right: centerX + width / 2,
            bottom: centerY - height / 2,
            top: centerY + height / 2,
        }
        mapCamera.left = mapBounds.left
        mapCamera.right = mapBounds.right
        mapCamera.bottom = mapBounds.bottom
        mapCamera.top = mapBounds.top
        mapCamera.position.set(centerX, centerY, 1)
        _cameraTarget.set(centerX, centerY, 0)
        mapCamera.lookAt(_cameraTarget)
        mapCamera.updateProjectionMatrix()
        mapCamera.updateMatrixWorld(true)
        return true
    }

    /** Convert a terrain sample to UV coordinates in the current package-rendered map. */
    const projectToUv = position => {
        if (!projection || !mapBounds) return null
        const normalized = projection.fromCartographicToNormalized(position.longitude, position.latitude)
        const x = normalized[0] * projectionAspect - projectionAspect / 2
        const y = normalized[1] - 0.5
        const u = (x - mapBounds.left) / (mapBounds.right - mapBounds.left)
        const v = (y - mapBounds.bottom) / (mapBounds.top - mapBounds.bottom)
        return [u, v]
    }

    /** Update tile selection and render changed imagery into the shared GPU texture. */
    const render = () => {
        if (disposed || !tiles || !dirty) return false
        dirty = false
        const previousTarget = renderer.getRenderTarget()
        const previousColor = renderer.getClearColor(_clearColor).clone()
        const previousAlpha = renderer.getClearAlpha()
        let rendered = false
        try {
            tiles.update()
            renderer.setRenderTarget(renderTarget)
            renderer.setClearColor(0x000000, 0)
            renderer.clear(true, true, true)
            renderer.render(mapScene, mapCamera)
            rendered = true
        }
        catch (error) {
            console.error('Unable to render imagery tiles for the camera-adjustment preview', error)
            onUnavailable()
        }
        finally {
            renderer.setRenderTarget(previousTarget)
            renderer.setClearColor(previousColor, previousAlpha)
        }

        if (rendered) onFrame(renderTarget.texture, revision)
        return rendered
    }

    /** Update the imagery footprint and matching projected UV extent for the current relief. */
    const update = (ground, span, heading, nextRevision) => {
        if (disposed || !ground?.positions?.length) return false
        view = {ground, span, heading, revision: nextRevision}
        revision = nextRevision
        if (!setMapView(ground)) return false
        markDirty()
        return Boolean(tiles)
    }

    const imagery = source.imageryLayers
    const layerEvents = [
        imagery.layerAdded,
        imagery.layerRemoved,
        imagery.layerMoved,
        imagery.layerShownOrHidden,
    ].filter(Boolean)
    removeLayerListeners = layerEvents.map(event => event.addEventListener(refreshLayers))
    refreshLayers()

    /** Dispose package renderers, listeners, and the preview render target. */
    const dispose = () => {
        if (disposed) return
        disposed = true
        removeLayerListeners.forEach(remove => remove())
        removeLayerListeners = []
        disposeTiles()
        mapScene.remove(mapCamera)
        renderTarget.dispose()
    }

    return {update, render, projectToUv, dispose}
}
