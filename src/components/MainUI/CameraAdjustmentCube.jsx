/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentCube.jsx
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

import { Widget } from '@Components/MainUI/widgets/Widget'
import {LGS_WIDGET, SCENE_WIDGETS, SCENE_WIDGETS_BOARD} from '@Core/constants'
import {
    AmbientLight, BufferGeometry, CanvasTexture, Color,
    CurvePath, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
    Group, Line, LineBasicMaterial, LineCurve3, LineDashedMaterial, MathUtils, Mesh,
    MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Path, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
    Scene,
    Shape, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
    WebGLRenderer,
} from 'three'
import { WaCard } from '@awesome.me/webawesome/dist/react'
import {useEffect, useMemo, useRef, useState} from 'react'
import { TerrainUtils } from '@Utils/cesium/TerrainUtils'
import { Cartesian2, Cartesian3, Cartographic, EllipsoidTerrainProvider, Matrix4, SceneTransforms, Transforms } from 'cesium'
import { resolveJourneyReplayCameraAngleGuide } from '@Core/ui/replay/JourneyReplayCameraAngleGuide'
import {notifyReplayPreparationMapStartSettled} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {DEFAULT_APP_WEATHER_SETTINGS, normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
import {
    replayCameraHeadingLookaheadSeconds,
    replayCameraPositionSmoothingWindowMeters,
} from '@Core/ui/replay/JourneyReplayCameraMotionSmoothing'
import {REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {DISTANCE_UNITS, ELEVATION_UNITS, INTERNATIONAL, UnitUtils} from '@Utils/UnitUtils'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import {
    CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT,
    CAMERA_ADJUSTMENT_DRONE_REAL_SIZE_SCALE_RATIO,
    CAMERA_ADJUSTMENT_SIMULATION_EVENT,
} from './CameraAdjustmentSettings'
import {createDroneModel, resolveDroneCameraOrientation} from './CameraAdjustmentDrone'
import {bindCameraAdjustmentInput} from './CameraAdjustmentInput'
import {CAMERA_ADJUSTMENT_MAP_SIZE, createCameraAdjustmentMap} from './CameraAdjustmentMap'
import {
    cameraAdjustmentSideProfile,
    CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH,
    createCameraAdjustmentMapSideLabels,
    resolveCameraAdjustmentPlaceLabels,
    resolveCameraAdjustmentProviderLabels,
} from './CameraAdjustmentFrame'

const CAMERA_CUBE_WIDGET = 'camera-adjustment-cube-widget'
const CAMERA_ADJUSTMENT_METRIC_DISTANCE_THRESHOLD_METERS = 10_000
const CAMERA_CUBE_MIN_WIDTH = 380
const CAMERA_CUBE_MIN_HEIGHT = 360
/** Initial magnification for the drone preview, independent of the Cesium viewer zoom. */
const CAMERA_PREVIEW_DEFAULT_ZOOM = 1.2
const CAMERA_HEIGHT_REFERENCE_METERS = 72
const CAMERA_DIAGRAM_HEIGHT_MIN_METERS = 10
const CAMERA_DIAGRAM_HEIGHT_MAX_METERS = 100000
const CAMERA_DIAGRAM_HEIGHT_REFERENCE = 0.55
const CAMERA_DIAGRAM_HEIGHT_MAX = 1.05
const CAMERA_DIAGRAM_HEIGHT_MIN = 0.14
const CAMERA_DIAGRAM_EXTENT_MAX = 1.4
const GROUND_PLANE_SIZE = 3.9
const GROUND_FRAME_WIDTH = 0.06
const GROUND_FRAME_DEPTH = 0.04
const GROUND_FRAME_BEVEL = 0.003
const GROUND_RELIEF_SEGMENTS = 64
const GROUND_INTERACTIVE_RELIEF_SEGMENTS = 16
const GROUND_BEVEL_TEXTURE_OVERLAP = 0.28
const GROUND_REFRESH_DELAY_MS = 140
const GROUND_UNDERSIDE_OPACITY = 0.84
// Keep camera guide lines and labels on fixed Web Awesome yellow palette shades across themes.
const CAMERA_GUIDE_COLOR = '#eac673'
const CAMERA_LABEL_BACKGROUND_COLOR = '#4c2a14'
const DEPARTURE_MARKER_RADIUS = 0.1
const DEPARTURE_MARKER_CLEARANCE = 0.008
const DEPARTURE_MARKER_SURFACE_SAMPLES = 32
const DEPARTURE_DIRECTION_AXIS_SEGMENTS = 16
const DRONE_AXIS_OPACITY = 0.85
const CONTACT_SHADOW_SIZE = 0.24
const DEPARTURE_MARKER_SIZE = DEPARTURE_MARKER_RADIUS * 2.4
const GROUND_VIEW_BEAM_BASE_RADIUS = 0.04
const GROUND_VIEW_FOOTPRINT_SIZE = DEPARTURE_MARKER_SIZE
const GROUND_VIEW_FOOTPRINT_SEGMENTS = 12
const GROUND_VIEW_FOOTPRINT_CLEARANCE = 0.002
// Keep the camera footprint chartreuse even when the selected brand uses another color.
const GROUND_VIEW_FOOTPRINT_COLOR = 0x7fff00
const GROUND_VIEW_BEAM_COLOR = 0xdfff9c
const DRONE_ROTOR_SAMPLE_RATE = 24
const CAMERA_ROUTE_SIMULATION_DURATION_MS = 10000
const CAMERA_ROUTE_SIMULATION_PATH_FRACTION = 0.25
const CAMERA_ROUTE_SIMULATION_MIN_SAMPLES = 120
const CAMERA_ROUTE_SIMULATION_MAX_SAMPLES = 1200
/** Fraction of each smoothed route-heading change followed by the preview drone. */
const CAMERA_ROUTE_SIMULATION_HEADING_RESPONSE = 0.6
const CAMERA_ROUTE_SIMULATION_HEADING_MIN_LOOKAHEAD_METERS = 8
const CAMERA_ROUTE_SIMULATION_FALLBACK_LOOKAHEAD_SECONDS = 0.5
const DRONE_RENDER_INTERVAL_MS = 1000 / DRONE_ROTOR_SAMPLE_RATE
const DRONE_ROTOR_APPARENT_ANGULAR_SPEED = 0.6
// A two-blade propeller repeats its visible pattern every half-turn.
// Sampling just under that amount creates the wagon-wheel drift.
const DRONE_ROTOR_SAMPLE_ANGLE = Math.PI - DRONE_ROTOR_APPARENT_ANGULAR_SPEED / DRONE_ROTOR_SAMPLE_RATE
const DIAGRAM_LABEL_FONT_SIZE_PIXELS = 12
const DIAGRAM_LABEL_CANVAS_WIDTH = 192
const DIAGRAM_LABEL_CANVAS_HEIGHT = 52
const DIAGRAM_LABEL_CANVAS_FONT_SIZE = 28
const DIAGRAM_LABEL_COLLISION_GAP_PIXELS = 3
const ROUTE_TRACE_HALF_WIDTH = 0.012
const ROUTE_TRACE_CLEARANCE = 0.038
/** Number of terrain samples in one visible trace dash. */
const ROUTE_TRACE_DASH_INTERVALS = 2
/** Number of terrain samples skipped between trace dashes. */
const ROUTE_TRACE_DASH_GAP_INTERVALS = 2
/** Maximum interval between samples used to drape the trace over the terrain. */
const ROUTE_TRACE_SAMPLE_SPACING = 0.025
const EMPTY_LAYER_SETTINGS = {base: '', terrain: '', providers: []}
const EMPTY_PROVIDER_LABELS = {map: '', terrain: ''}
const EMPTY_PLACE_LABELS = {commune: '', locality: '', country: ''}
const CAMERA_CUBE_CONFIG = {
    attachTo: 'top',
    canLock: true,
    canReduce: true,
    contextMenu: {canRemove: false},
    contextMenuEnabled: true,
    contextMenuType: 'camera-adjustment',
    draggable: true,
    dynamic: true,
    handle: '.camera-adjustment-cube-drag-handle',
    group: SCENE_WIDGETS,
    height: CAMERA_CUBE_MIN_HEIGHT,
    icon: UI_ICONS.drone.name,
    iconVariant: UI_ICONS.drone.variant,
    id: CAMERA_CUBE_WIDGET,
    left: '50%',
    margin: 0,
    max: {width: CAMERA_CUBE_MIN_WIDTH, height: CAMERA_CUBE_MIN_HEIGHT},
    min: {width: CAMERA_CUBE_MIN_WIDTH, height: CAMERA_CUBE_MIN_HEIGHT},
    persist: true,
    preserveGeometryOnBoundsChange: true,
    ratio: '0x0',
    resizable: true,
    rotatable: false,
    scalable: false,
    shiftDragEnabled: false,
    showControlBox: false,
    snappable: true,
    stopPropagation: true,
    top: '19%',
    transient: false,
    type: LGS_WIDGET,
    widgetsBoard: SCENE_WIDGETS_BOARD,
    width: CAMERA_CUBE_MIN_WIDTH,
    zIndex: 11951,
}

/** Clamp a numeric value to the range used by the local camera diagram. */
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value))

/** Return a finite number or a domain-specific fallback. */
const finiteNumber = (value, fallback) => {
    if (value === null || value === undefined || value === '') {
        return fallback
    }
    const number = Number(value)
    return Number.isFinite(number) ? number : fallback
}

/** Read an active Web Awesome palette color from the canvas inheritance chain. */
const readThemeColor = (element, token, fallback) => {
    const style = getComputedStyle(element)
    let resolvedColor = fallback ?? style.color
    if (style.getPropertyValue(token).trim()) {
        const probe = element.ownerDocument.createElement('span')
        probe.dataset.themeColorProbe = token
        probe.style.color = `var(${token})`
        probe.style.display = 'none'
        element.append(probe)
        resolvedColor = getComputedStyle(probe).color || resolvedColor
        probe.remove()
    }

    // Let the browser convert modern CSS colors to the sRGB channels Three.js accepts.
    if (!/^(?:oklab|oklch|lab|lch|color|color-mix|hwb)\(/i.test(resolvedColor)) {
        return resolvedColor
    }

    const swatch = element.ownerDocument.createElement('canvas')
    swatch.width = swatch.height = 1
    const context = swatch.getContext('2d', {colorSpace: 'srgb', willReadFrequently: true})
    if (!context) {
        return 0
    }
    context.globalCompositeOperation = 'copy'
    context.fillStyle = resolvedColor
    context.fillRect(0, 0, 1, 1)
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
    return (red << 16) | (green << 8) | blue
}

/** Use a Replay trace color or fall back to the active on-map palette. */
const resolveColor = (color, fallback) => typeof color === 'string' && color.trim()
    ? color.trim()
    : fallback

/** Format a camera-preview distance with the active distance system. */
const formatCameraAdjustmentDistance = (distanceMeters, unitSystem = INTERNATIONAL) => {
    const useMeters = unitSystem === INTERNATIONAL
        && distanceMeters <= CAMERA_ADJUSTMENT_METRIC_DISTANCE_THRESHOLD_METERS
    const unit = useMeters
        ? ELEVATION_UNITS[INTERNATIONAL]
        : DISTANCE_UNITS[unitSystem] ?? DISTANCE_UNITS[INTERNATIONAL]
    const precision = useMeters ? 0 : 2
    return `${UnitUtils.convert(distanceMeters).to(unit).toFixed(precision)} ${unit}`
}

/** Format a camera-preview height with the active elevation system. */
const formatCameraAdjustmentElevation = (heightMeters, unitSystem = INTERNATIONAL) => {
    const unit = ELEVATION_UNITS[unitSystem] ?? ELEVATION_UNITS[INTERNATIONAL]
    return `${UnitUtils.convert(heightMeters).to(unit).toFixed(0)} ${unit}`
}

/** Create a camera-facing readout for a diagram axis or angle. */
const createDiagramLabel = (radius, groundAligned = false) => {
    const labelCanvas = document.createElement('canvas')
    labelCanvas.width = DIAGRAM_LABEL_CANVAS_WIDTH
    labelCanvas.height = DIAGRAM_LABEL_CANVAS_HEIGHT
    const texture = new CanvasTexture(labelCanvas)
    texture.colorSpace = SRGBColorSpace
    const material = groundAligned
        ? new MeshBasicMaterial({map: texture, transparent: true, side: DoubleSide, depthWrite: false})
        : new SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
    })
    const label = groundAligned
        ? new Mesh(new PlaneGeometry(1, 1), material)
        : new Sprite(material)
    label.renderOrder = 10
    label.userData.updateValue = value => {
        const context = labelCanvas.getContext('2d')
        if (!context) {
            return
        }

        if (label.userData.value === value) {
            return
        }
        context.clearRect(0, 0, labelCanvas.width, labelCanvas.height)
        context.font = `400 ${DIAGRAM_LABEL_CANVAS_FONT_SIZE}px system-ui, sans-serif`
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        const width = Math.min(labelCanvas.width - 4, context.measureText(value).width + 20)
        const left = (labelCanvas.width - width) / 2
        label.userData.value = value
        label.userData.badgeWidth = width / labelCanvas.width
        context.beginPath()
        context.roundRect(left, 3, width, labelCanvas.height - 6, Math.min(20, radius * 2))
        context.fillStyle = CAMERA_LABEL_BACKGROUND_COLOR
        context.fill()
        context.fillStyle = CAMERA_GUIDE_COLOR
        context.fillText(value, labelCanvas.width / 2, labelCanvas.height / 2, width - 12)
        texture.needsUpdate = true
    }
    return label
}

/** Create a second view of a diagram label that shares its live canvas texture. */
const createUndersideDiagramLabel = source => {
    const label = new Sprite(source.material)
    label.name = `${source.name}-underside`
    label.renderOrder = source.renderOrder
    label.visible = false
    return label
}

/**
 * Keep diagram labels at a 12-pixel font size and hide labels that overlap.
 * @param {Array<Object>} labels - Labels to size and evaluate as one group.
 * @param {PerspectiveCamera} camera - Diagram camera.
 * @param {number} width - Logical viewport width in CSS pixels.
 * @param {number} height - Logical viewport height in CSS pixels.
 * @param {number} fullHeight - Height of the complete camera projection in CSS pixels.
 * @returns {void}
 */
const updateDiagramLabelsVisibility = (labels, camera, width, height, fullHeight) => {
    const effectiveFov = MathUtils.degToRad(camera.getEffectiveFOV())
    camera.updateMatrixWorld()
    /** Convert a camera-space depth into logical CSS pixels per world unit. */
    const pixelsPerWorldUnitAtDistance = distance =>
        fullHeight / (2 * distance * Math.tan(effectiveFov / 2))
    const labelBounds = []

    labels.forEach(label => {
        label.updateWorldMatrix(true, false)
        const worldPosition = label.getWorldPosition(new Vector3())
        const viewPosition = worldPosition.clone().applyMatrix4(camera.matrixWorldInverse)
        const pixelScale = pixelsPerWorldUnitAtDistance(Math.abs(viewPosition.z))
        const projectedHeight = DIAGRAM_LABEL_FONT_SIZE_PIXELS
            * DIAGRAM_LABEL_CANVAS_HEIGHT / DIAGRAM_LABEL_CANVAS_FONT_SIZE
        const worldHeight = projectedHeight / pixelScale
        label.scale.set(
            worldHeight * DIAGRAM_LABEL_CANVAS_WIDTH / DIAGRAM_LABEL_CANVAS_HEIGHT,
            worldHeight,
            1,
        )

        const projectedPosition = worldPosition.project(camera)
        const badgeWidth = label.userData.badgeWidth ?? 1
        const bounds = {
            centerX: (projectedPosition.x + 1) * width / 2,
            centerY: (1 - projectedPosition.y) * height / 2,
            height: projectedHeight * (DIAGRAM_LABEL_CANVAS_HEIGHT - 6) / DIAGRAM_LABEL_CANVAS_HEIGHT,
            width: projectedHeight * DIAGRAM_LABEL_CANVAS_WIDTH / DIAGRAM_LABEL_CANVAS_HEIGHT * badgeWidth,
        }
        const inFront = projectedPosition.z >= -1 && projectedPosition.z <= 1
        const inViewport = bounds.centerX - bounds.width / 2 >= 0
            && bounds.centerX + bounds.width / 2 <= width
            && bounds.centerY - bounds.height / 2 >= 0
            && bounds.centerY + bounds.height / 2 <= height
        label.visible = Number.isFinite(pixelScale) && pixelScale > 0 && inFront && inViewport
        labelBounds.push({label, bounds})
    })

    const overlappingLabels = new Set()
    labelBounds.forEach((current, index) => {
        if (!current.label.visible) {
            return
        }
        labelBounds.slice(index + 1).forEach(next => {
            if (!next.label.visible) {
                return
            }
            const horizontalOverlap = Math.abs(current.bounds.centerX - next.bounds.centerX)
                < (current.bounds.width + next.bounds.width) / 2 + DIAGRAM_LABEL_COLLISION_GAP_PIXELS
            const verticalOverlap = Math.abs(current.bounds.centerY - next.bounds.centerY)
                < (current.bounds.height + next.bounds.height) / 2 + DIAGRAM_LABEL_COLLISION_GAP_PIXELS
            if (horizontalOverlap && verticalOverlap) {
                overlappingLabels.add(current.label)
                overlappingLabels.add(next.label)
            }
        })
    })

    overlappingLabels.forEach(label => {
        label.visible = false
    })
}

/** Apply elevations relative to departure at the same scale as horizontal terrain distances. */
const applyGroundRelief = (plane, terrainHeights, footprint) => {
    const {geometry} = plane
    const {span, centerX, centerZ} = footprint
    plane.position.set(centerX, 0, centerZ)
    const segments = GROUND_RELIEF_SEGMENTS
    const centerIndex = ((segments + 1) ** 2 - 1) / 2
    const baseHeight = terrainHeights?.[centerIndex]
    const heights = Array.from({length: (segments + 1) ** 2}, (_, index) =>
        terrainHeights ? (terrainHeights[index] - baseHeight) * GROUND_PLANE_SIZE / span : 0,
    )
    const positions = geometry.getAttribute('position')
    heights.forEach((height, index) => positions.setZ(index, height))
    positions.needsUpdate = true
    geometry.userData.reliefGrid = {heights, segments, size: GROUND_PLANE_SIZE, centerX, centerZ}
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
}

/** Read the terrain height on the corresponding triangle of the mesh. */
const readGroundHeight = (geometry, x, z) => {
    const grid = geometry.userData.reliefGrid
    if (!grid) {
        return 0
    }

    const {heights, segments, size, centerX, centerZ} = grid
    const stride = segments + 1
    const gridX = clamp(((x - centerX) / size + 0.5) * segments, 0, segments)
    const gridY = clamp(((z - centerZ) / size + 0.5) * segments, 0, segments)
    const left = Math.floor(gridX)
    const top = Math.floor(gridY)
    const right = Math.min(segments, left + 1)
    const bottom = Math.min(segments, top + 1)
    const horizontalFraction = gridX - left
    const verticalFraction = gridY - top
    const topLeft = heights[top * stride + left]
    const topRight = heights[top * stride + right]
    const bottomLeft = heights[bottom * stride + left]
    const bottomRight = heights[bottom * stride + right]
    if (horizontalFraction + verticalFraction <= 1) {
        return topLeft + horizontalFraction * (topRight - topLeft) + verticalFraction * (bottomLeft - topLeft)
    }
    return bottomRight + (1 - horizontalFraction) * (bottomLeft - bottomRight)
        + (1 - verticalFraction) * (topRight - bottomRight)
}

/**
 * Find the highest sampled terrain point under the departure marker footprint.
 * @param {BufferGeometry} geometry - The terrain mesh geometry.
 * @param {number} x - Marker center along the local route-forward axis.
 * @param {number} z - Marker center along the local route-right axis.
 * @returns {number} Highest terrain elevation under the marker.
 */
const departureMarkerSurfaceHeight = (geometry, x, z) => {
    let height = readGroundHeight(geometry, x, z)
    for (let index = 0; index < DEPARTURE_MARKER_SURFACE_SAMPLES; index += 1) {
        const bearing = 2 * Math.PI * index / DEPARTURE_MARKER_SURFACE_SAMPLES
        const sampleX = x + Math.cos(bearing) * DEPARTURE_MARKER_RADIUS
        const sampleZ = z + Math.sin(bearing) * DEPARTURE_MARKER_RADIUS
        height = Math.max(height, readGroundHeight(geometry, sampleX, sampleZ))
    }

    const grid = geometry.userData.reliefGrid
    const positions = geometry.getAttribute('position')
    if (grid && positions) {
        for (let index = 0; index < positions.count; index += 1) {
            const worldX = grid.centerX + positions.getX(index)
            const worldZ = grid.centerZ - positions.getY(index)
            if (Math.hypot(worldX - x, worldZ - z) <= DEPARTURE_MARKER_RADIUS) {
                height = Math.max(height, grid.heights[index])
            }
        }
    }

    return height
}

/** Cover the departure and the drone at a scale set by the current camera distance. */
const groundFootprintForPose = (height, pitch, yaw) => {
    const heightMeters = Math.max(0.1, finiteNumber(height, 1))
    const angle = MathUtils.degToRad(clamp(Math.abs(finiteNumber(pitch, -45)), 5, 89))
    const bearing = MathUtils.degToRad(clamp(finiteNumber(yaw, 0), -180, 180))
    const distance = heightMeters / Math.tan(angle)
    const extent = Math.max(heightMeters, distance, 1)
    const center = 0.35 * distance / extent
    return {
        span: GROUND_PLANE_SIZE * extent / 1.4,
        centerX: center * Math.cos(bearing),
        centerZ: center * Math.sin(bearing),
    }
}

/** Build terrain sample positions in the departure's east-north-up frame. */
const groundTerrainPositions = (globe, guide, footprint, segments) => {
    if (!guide
        || !Number.isFinite(guide.axisHeading)
        || !Number.isFinite(guide.anchor?.longitude)
        || !Number.isFinite(guide.anchor?.latitude)
        || !globe?.ellipsoid) {
        return []
    }

    const {ellipsoid} = globe
    const {span, centerX, centerZ} = footprint
    const anchor = Cartesian3.fromDegrees(guide.anchor.longitude, guide.anchor.latitude, 0, ellipsoid)
    const frame = Transforms.eastNorthUpToFixedFrame(anchor, ellipsoid)
    const {axisHeading} = guide
    const sin = Math.sin(axisHeading)
    const cos = Math.cos(axisHeading)
    const stride = segments + 1
    const positions = Array.from({length: stride ** 2}, (_, index) => {
        const forward = ((index % stride) / segments - 0.5 + centerX / GROUND_PLANE_SIZE) * span
        const right = (Math.floor(index / stride) / segments - 0.5 + centerZ / GROUND_PLANE_SIZE) * span
        const offset = new Cartesian3(forward * sin + right * cos, forward * cos - right * sin, 0)
        const point = Matrix4.multiplyByPoint(frame, offset, new Cartesian3())
        const position = Cartographic.fromCartesian(point, ellipsoid)
        position.height = Number.NaN
        return position
    })
    return positions
}

/** Expand a small cached terrain grid across the final relief mesh. */
const interpolateGroundHeights = (heights, sourceSegments, targetSegments = GROUND_RELIEF_SEGMENTS) => {
    if (!heights || heights.length !== (sourceSegments + 1) ** 2 || !heights.every(Number.isFinite)) {
        return null
    }

    const sourceStride = sourceSegments + 1
    const targetStride = targetSegments + 1
    return Array.from({length: targetStride ** 2}, (_, index) => {
        const x = (index % targetStride) * sourceSegments / targetSegments
        const y = Math.floor(index / targetStride) * sourceSegments / targetSegments
        const left = Math.floor(x)
        const top = Math.floor(y)
        const right = Math.min(sourceSegments, left + 1)
        const bottom = Math.min(sourceSegments, top + 1)
        const xFraction = x - left
        const yFraction = y - top
        const topLeft = heights[top * sourceStride + left]
        const topRight = heights[top * sourceStride + right]
        const bottomLeft = heights[bottom * sourceStride + left]
        const bottomRight = heights[bottom * sourceStride + right]
        const topHeight = topLeft + (topRight - topLeft) * xFraction
        const bottomHeight = bottomLeft + (bottomRight - bottomLeft) * xFraction
        return topHeight + (bottomHeight - topHeight) * yFraction
    })
}

/** Read the terrain cache on a compact grid while the camera is moving. */
const sampleCachedGroundTerrain = (globe, guide, footprint) => {
    const positions = groundTerrainPositions(
        globe, guide, footprint, GROUND_INTERACTIVE_RELIEF_SEGMENTS,
    )
    const heights = positions.length
        ? positions.map(position => globe.getHeight(position))
        : null
    return {
        heights: heights?.every(Number.isFinite) ? heights : null,
        positions,
    }
}

/**
 * Refine the interactive terrain sample after the camera settles.
 * @param {Array<Cartographic>|null} [samplePositions] - Reusable full-resolution ground grid.
 */
const sampleGroundTerrain = async (
    globe, provider, guide, footprint, cachedHeights, applyHeights, samplePositions = null,
) => {
    if (!guide || !Number.isFinite(guide.axisHeading) || !globe?.ellipsoid) {
        return
    }

    const positions = samplePositions?.length === (GROUND_RELIEF_SEGMENTS + 1) ** 2
        ? samplePositions
        : groundTerrainPositions(globe, guide, footprint, GROUND_RELIEF_SEGMENTS)
    if (!positions.length) {
        return
    }
    const fallbackHeights = interpolateGroundHeights(
        cachedHeights, GROUND_INTERACTIVE_RELIEF_SEGMENTS,
    )
    applyHeights(fallbackHeights, positions)
    if (!provider || provider instanceof EllipsoidTerrainProvider) {
        return
    }

    try {
        await TerrainUtils.sampleTerrainHeights(positions, {provider, mostDetailed: true})
        const heights = positions.map(position => position.height)
        if (heights.every(Number.isFinite)) {
            applyHeights(heights, positions)
        }
    }
    catch {
        // Keep a complete cached surface when the terrain provider is unavailable.
    }
}

/** Project the captured map image over the upper rounded edge. */
const installProjectedMapShader = material => {
    material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 mapProjection; varying vec4 projectedMap;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nprojectedMap = mapProjection;')
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec4 projectedMap;')
            .replace('#include <map_fragment>', `
                if (projectedMap.w > 0.0001 && abs(projectedMap.z) > 0.000001) {
                    vec2 mapUv = projectedMap.xy / projectedMap.z;
                    if (all(greaterThanEqual(mapUv, vec2(0.0)))
                        && all(lessThanEqual(mapUv, vec2(1.0)))) {
                        vec4 mapColor = texture2D(map, mapUv);
                        diffuseColor.rgb = mix(diffuseColor.rgb, mapColor.rgb, mapColor.a * projectedMap.w);
                    }
                }
            `)
    }
}

/** Install the captured map texture and projected coordinates on the terrain and rounded edge. */
const createGroundImage = (plane, bevel, surfaceColor) => {
    const canvas = document.createElement('canvas')
    canvas.width = CAMERA_ADJUSTMENT_MAP_SIZE
    canvas.height = CAMERA_ADJUSTMENT_MAP_SIZE
    const context = canvas.getContext('2d')
    if (context) {
        context.fillStyle = surfaceColor
        context.fillRect(0, 0, canvas.width, canvas.height)
    }
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const projection = new Float32BufferAttribute(new Float32Array(plane.geometry.attributes.position.count * 4), 4)
    const uv = plane.geometry.getAttribute('uv')
    plane.geometry.setAttribute('mapProjection', projection)
    plane.material.map = texture
    bevel.material.map = texture
    plane.material.color.set(0xffffff)
    installProjectedMapShader(bevel.material)
    return {canvas, texture, material: plane.material, bevelMaterial: bevel.material, projection, uv}
}

/** Capture the independent Cesium view and map its image onto the same relief samples. */
const updateGroundImage = (sourceScene, image, ground, groundGeometry, bevel) => {
    const sourceCanvas = sourceScene?.canvas
    if (!sourceCanvas
        || sourceCanvas.width <= 0
        || sourceCanvas.height <= 0
        || !ground?.ellipsoid
        || !ground.positions?.length
        || ground.positions.length !== image.projection.count
        || ground.positions.length !== image.uv.count
        || !Number.isInteger(Math.sqrt(ground.positions.length))
        || Math.sqrt(ground.positions.length) < 2) {
        return false
    }

    const {width, height} = sourceCanvas
    const context = image.canvas.getContext('2d')
    if (!context) {
        return false
    }
    // Keep the CanvasTexture dimensions stable after its first GPU upload.
    context.drawImage(sourceCanvas, 0, 0, width, height, 0, 0, image.canvas.width, image.canvas.height)

    const cartographic = new Cartographic(0, 0, 0)
    const worldPosition = new Cartesian3()
    const drawingBufferPosition = new Cartesian2()
    const stride = Math.sqrt(ground.positions.length)
    const segments = stride - 1
    ground.positions.forEach((position, index) => {
        cartographic.longitude = position.longitude
        cartographic.latitude = position.latitude
        cartographic.height = 0
        ground.ellipsoid.cartographicToCartesian(cartographic, worldPosition)
        const pixel = SceneTransforms.worldToDrawingBufferCoordinates(
            sourceScene,
            worldPosition,
            drawingBufferPosition,
        )
        const row = Math.floor(index / stride)
        const column = index % stride
        const hasPixel = pixel && Number.isFinite(pixel.x) && Number.isFinite(pixel.y)
        const projectedU = hasPixel ? pixel.x / width : column / segments
        const projectedV = hasPixel ? 1 - pixel.y / height : 1 - row / segments
        const isInBounds = projectedU >= 0 && projectedU <= 1 && projectedV >= 0 && projectedV <= 1
        const u = Math.max(0, Math.min(1, projectedU))
        const v = Math.max(0, Math.min(1, projectedV))
        image.uv.setXY(index, u, v)
        image.projection.setXYZW(
            index,
            projectedU,
            projectedV,
            1,
            isInBounds ? 1 : 0,
        )
    })
    updateGroundBevelMapProjection(
        bevel,
        groundGeometry,
        getGroundEdgeVertices(GROUND_RELIEF_SEGMENTS),
        bevel.geometry.userData.profileRows,
    )
    image.texture.needsUpdate = true
    image.uv.needsUpdate = true
    image.projection.needsUpdate = true
    return true
}

/** Trace one rounded rectangle path for a continuous molding ring. */
const traceRoundedRectangle = (path, halfExtent, radius, clockwise = false) => {
    if (clockwise) {
        path.moveTo(-halfExtent, -halfExtent + radius)
        path.lineTo(-halfExtent, halfExtent - radius)
        path.quadraticCurveTo(-halfExtent, halfExtent, -halfExtent + radius, halfExtent)
        path.lineTo(halfExtent - radius, halfExtent)
        path.quadraticCurveTo(halfExtent, halfExtent, halfExtent, halfExtent - radius)
        path.lineTo(halfExtent, -halfExtent + radius)
        path.quadraticCurveTo(halfExtent, -halfExtent, halfExtent - radius, -halfExtent)
        path.lineTo(-halfExtent + radius, -halfExtent)
        path.quadraticCurveTo(-halfExtent, -halfExtent, -halfExtent, -halfExtent + radius)
        path.closePath()
        return
    }

    path.moveTo(-halfExtent + radius, -halfExtent)
    path.lineTo(halfExtent - radius, -halfExtent)
    path.quadraticCurveTo(halfExtent, -halfExtent, halfExtent, -halfExtent + radius)
    path.lineTo(halfExtent, halfExtent - radius)
    path.quadraticCurveTo(halfExtent, halfExtent, halfExtent - radius, halfExtent)
    path.lineTo(-halfExtent + radius, halfExtent)
    path.quadraticCurveTo(-halfExtent, halfExtent, -halfExtent, halfExtent - radius)
    path.lineTo(-halfExtent, -halfExtent + radius)
    path.quadraticCurveTo(-halfExtent, -halfExtent, -halfExtent + radius, -halfExtent)
    path.closePath()
}

/** Create a single continuous rounded-square ring with a molded edge profile. */
const createMoldingRingGeometry = (outerHalf, innerHalf, depth, bevel) => {
    const shape = new Shape()
    traceRoundedRectangle(shape, outerHalf, Math.min(0.025, outerHalf * 0.08))
    const opening = new Path()
    traceRoundedRectangle(opening, innerHalf, Math.min(0.018, innerHalf * 0.08), true)
    shape.holes.push(opening)
    const geometry = new ExtrudeGeometry(shape, {
        bevelEnabled: bevel > 0,
        bevelSegments: 3,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 8,
        depth,
        steps: 1,
    })
    geometry.translate(0, 0, -depth / 2)
    return geometry
}

/**
 * Create a molded map frame with clean continuous corners and matching support material.
 * @param {MeshStandardMaterial} material - Solid support material used by the frame.
 * @returns {{frame: Group}} Molded frame group.
 */
const createGroundFrame = material => {
    const frame = new Group()
    frame.name = 'replay-map-frame'
    frame.rotation.x = -Math.PI / 2
    frame.position.y = -GROUND_FRAME_DEPTH / 2 - GROUND_FRAME_BEVEL

    const halfPlane = GROUND_PLANE_SIZE / 2
    const outerHalf = halfPlane + GROUND_FRAME_WIDTH
    const body = new Mesh(
        createMoldingRingGeometry(outerHalf, halfPlane, GROUND_FRAME_DEPTH, GROUND_FRAME_BEVEL),
        material,
    )
    body.name = 'replay-map-frame-molded-body'
    frame.add(body)

    const moldings = [
        {name: 'inner', outer: halfPlane + 0.021, inner: halfPlane + 0.006},
        {name: 'outer', outer: outerHalf - 0.006, inner: outerHalf - 0.021},
    ]
    moldings.forEach(({name, outer, inner}) => {
        const molding = new Mesh(
            createMoldingRingGeometry(outer, inner, 0.008, 0.0015),
            material,
        )
        molding.name = `replay-map-frame-${name}-molding`
        molding.position.z = GROUND_FRAME_DEPTH * 0.36
        frame.add(molding)
    })

    return {frame}
}

/** Rebuild the map-covered rounded edge and solid vertical walls from terrain samples. */
const updateGroundSides = (sides, bevel, groundGeometry, baseHeight) => {
    const segments = GROUND_RELIEF_SEGMENTS
    const edges = getGroundEdgeVertices(segments)
    const surface = groundGeometry.getAttribute('position')
    const sidePositions = []
    const bevelPositions = []
    const directions = [[0, 1], [1, 0], [0, -1], [-1, 0]]
    let sideRows = 0
    let bevelRows = 0
    for (let side = 0; side < 4; side += 1) {
        edges.forEach((face, index) => {
            const vertex = face[side]
            const x = surface.getX(vertex)
            const y = surface.getY(vertex)
            const top = surface.getZ(vertex)
            const [outwardX, outwardY] = index === 0 || index === segments
                ? [Math.sign(x), Math.sign(y)]
                : directions[side]
            const profile = cameraAdjustmentSideProfile(top, baseHeight)
            sideRows = profile.wall.length
            bevelRows = profile.bevel.length
            profile.wall.forEach(([outward, height]) => {
                sidePositions.push(x + outward * outwardX, y + outward * outwardY, height)
            })
            profile.bevel.forEach(([outward, height]) => {
                bevelPositions.push(x + outward * outwardX, y + outward * outwardY, height)
            })
        })
    }

    /** Replace a mesh strip with indexed side geometry and optional projected map coordinates. */
    const replaceGeometry = (mesh, positions, rows, withMapProjection = false) => {
        const previousGeometry = mesh.geometry
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
        if (withMapProjection) {
            geometry.setAttribute('mapProjection', new Float32BufferAttribute(new Float32Array(positions.length / 3 * 4), 4))
        }
        geometry.setIndex(createGroundStripIndices(segments, rows))
        geometry.userData.profileRows = rows
        geometry.computeVertexNormals()
        mesh.geometry = geometry
        previousGeometry.dispose()
    }

    replaceGeometry(sides, sidePositions, sideRows)
    replaceGeometry(bevel, bevelPositions, bevelRows, true)
    updateGroundBevelMapProjection(bevel, groundGeometry, edges, bevelRows)
}

/** Return the ordered terrain-grid vertex indices around each of the four map edges. */
const getGroundEdgeVertices = segments => {
    const stride = segments + 1
    const lastRow = segments * stride
    return Array.from({length: stride}, (_, index) => [
        index,
        index * stride + segments,
        lastRow + segments - index,
        (segments - index) * stride,
    ])
}

/** Connect the sampled edge profiles into four independent indexed strips. */
const createGroundStripIndices = (segments, rows) => {
    const indices = []
    for (let side = 0; side < 4; side += 1) {
        const sideStart = side * (segments + 1) * rows
        for (let sample = 0; sample < segments; sample += 1) {
            for (let row = 0; row < rows - 1; row += 1) {
                const current = sideStart + rows * sample + row
                const next = current + rows
                indices.push(current, next, current + 1, next, next + 1, current + 1)
            }
        }
    }
    return indices
}

/** Fade captured map-edge texels across a short part of the rounded profile. */
const updateGroundBevelMapProjection = (bevel, groundGeometry, edges, bevelRows) => {
    const sourceProjection = groundGeometry.getAttribute('mapProjection')
    const targetProjection = bevel.geometry.getAttribute('mapProjection')
    if (!sourceProjection || !targetProjection) {
        return
    }

    const overlapRows = Math.max(1, (bevelRows - 1) * GROUND_BEVEL_TEXTURE_OVERLAP)
    let targetIndex = 0
    for (let side = 0; side < 4; side += 1) {
        for (const edge of edges) {
            const sourceIndex = edge[side]
            for (let row = 0; row < bevelRows; row += 1) {
                const overlap = Math.max(0, 1 - row / overlapRows)
                targetProjection.setXYZW(
                    targetIndex,
                    sourceProjection.getX(sourceIndex),
                    sourceProjection.getY(sourceIndex),
                    sourceProjection.getZ(sourceIndex),
                    sourceProjection.getW(sourceIndex) * overlap,
                )
                targetIndex += 1
            }
        }
    }
    targetProjection.needsUpdate = true
}

/** Create the dotted ground trace used to simulate the route before departure. */
const createGroundTrace = (geometry, color) => {
    const trace = new Group()
    trace.name = 'replay-route-axis'
    updateGroundTrace(trace, geometry, color)
    return trace
}

/** Remove the obsolete dotted trace before the departure point. */
const updateGroundTrace = (trace, _geometry, _color) => {
    trace.children.forEach(segment => {
        segment.geometry.dispose()
        segment.material.dispose()
    })
    trace.clear()

    trace.visible = false
}

/** Build a solid or dashed line from 3D points using a theme color. */
const createLine = (points, color, opacity = 1, dashed = false) => {
    const material = dashed
        ? new LineDashedMaterial({color, transparent: opacity < 1, opacity, dashSize: 0.035, gapSize: 0.022})
        : new LineBasicMaterial({color, transparent: opacity < 1, opacity})
    const line = new Line(new BufferGeometry().setFromPoints(points), material)
    if (dashed) {
        line.computeLineDistances()
    }
    return line
}

/** Create the simulation route overlay for the preview terrain. */
const createGroundDirectionArrows = color => {
    const arrow = new Group()
    arrow.name = 'replay-route-direction-arrows'
    const trace = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
        color,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
    }))
    trace.name = 'replay-route-trace'
    trace.renderOrder = 5
    arrow.add(trace)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(new Array(9).fill(0), 3))
    const head = new Mesh(geometry, new MeshBasicMaterial({color, side: DoubleSide}))
    head.name = 'replay-route-arrowhead'
    head.visible = false
    arrow.add(head)
    return arrow
}

/** Build terrain-following dotted route strips over the preview map.
 * @param {Mesh} trace - Ground overlay mesh.
 * @param {Array<Array<Vector3>>} pointSections - Ordered route point sections.
 * @param {BufferGeometry} groundGeometry - Relief surface geometry.
 * @returns {void}
 */
const updateGroundDirectionTrace = (trace, pointSections, groundGeometry) => {
    const positions = []
    const indices = []
    const dashStride = ROUTE_TRACE_DASH_INTERVALS + ROUTE_TRACE_DASH_GAP_INTERVALS

    pointSections.forEach(points => {
        for (let index = 0; index < points.length - 1; index += dashStride) {
            const start = points[index]
            const end = points[Math.min(index + ROUTE_TRACE_DASH_INTERVALS, points.length - 1)]
            const segment = end.clone().sub(start)
            if (segment.length() <= 1e-8) {
                continue
            }
            const direction = segment.setY(0).normalize()
            const side = new Vector3(-direction.z, 0, direction.x).multiplyScalar(ROUTE_TRACE_HALF_WIDTH)
            const firstVertex = positions.length / 3

            for (const point of [start, end]) {
                for (const sideDirection of [-1, 1]) {
                    const edgePoint = point.clone().addScaledVector(side, sideDirection)
                    edgePoint.y = readGroundHeight(groundGeometry, edgePoint.x, edgePoint.z)
                        + ROUTE_TRACE_CLEARANCE
                    positions.push(edgePoint.x, edgePoint.y, edgePoint.z)
                }
            }

            indices.push(
                firstVertex, firstVertex + 1, firstVertex + 2,
                firstVertex + 2, firstVertex + 1, firstVertex + 3,
            )
        }
    })

    const previousGeometry = trace.geometry
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    trace.geometry = geometry
    trace.visible = indices.length > 0
    previousGeometry.dispose()
}

/** Clip a route segment to rectangular limits in the preview's local map coordinates. */
const clipGroundRouteSegment = (start, end, bounds) => {
    let first = 0
    let last = 1
    const deltaX = end.x - start.x
    const deltaZ = end.z - start.z
    const boundaries = [
        [-deltaX, start.x - bounds.minimumX],
        [deltaX, bounds.maximumX - start.x],
        [-deltaZ, start.z - bounds.minimumZ],
        [deltaZ, bounds.maximumZ - start.z],
    ]

    for (const [direction, distance] of boundaries) {
        if (Math.abs(direction) <= 1e-10) {
            if (distance < 0) {
                return null
            }
            continue
        }

        const ratio = distance / direction
        if (direction < 0) {
            if (ratio > last) {
                return null
            }
            first = Math.max(first, ratio)
        }
        else {
            if (ratio < first) {
                return null
            }
            last = Math.min(last, ratio)
        }
    }

    return first <= last
        ? [start.clone().lerp(end, first), start.clone().lerp(end, last)]
        : null
}

/** Project route sections into a capped local terrain window. */
const projectGroundRoute = (guide, ellipsoid, {span}) => {
    if (!guide || !ellipsoid || !Number.isFinite(guide.axisHeading)) {
        return null
    }

    const anchor = Cartesian3.fromDegrees(guide.anchor.longitude, guide.anchor.latitude, 0, ellipsoid)
    const inverseFrame = Matrix4.inverseTransformation(Transforms.eastNorthUpToFixedFrame(anchor, ellipsoid), new Matrix4())
    const sin = Math.sin(guide.axisHeading)
    const cos = Math.cos(guide.axisHeading)
    const scale = GROUND_PLANE_SIZE / span
    const point = new Cartesian3()
    const usesResolvedWindow = Array.isArray(guide.routeAfter)
    const sourceSections = usesResolvedWindow
        ? guide.routeAfter
        : guide.routeSourceSections?.length
            ? guide.routeSourceSections
            : [guide.routeSourcePoints ?? []]
    let remainingLength = usesResolvedWindow
        ? Number.POSITIVE_INFINITY
        : Math.max(0, finiteNumber(guide.routeWindowMeters, GROUND_PLANE_SIZE) * scale)
    const routes = []

    for (const sourcePoints of sourceSections) {
        if (remainingLength <= 0) {
            break
        }
        const route = new CurvePath()
        let previous = null
        for (const {longitude, latitude} of sourcePoints) {
            Cartesian3.fromDegrees(longitude, latitude, 0, ellipsoid, point)
            Matrix4.multiplyByPoint(inverseFrame, point, point)
            const next = new Vector3((point.x * sin + point.y * cos) * scale, 0, (point.x * cos - point.y * sin) * scale)
            if (previous) {
                const distance = previous.distanceTo(next)
                if (distance > 1e-6) {
                    const visibleDistance = Math.min(distance, remainingLength)
                    const endpoint = previous.clone().lerp(next, visibleDistance / distance)
                    route.add(new LineCurve3(previous, endpoint))
                    remainingLength -= visibleDistance
                    if (visibleDistance < distance) {
                        break
                    }
                }
            }
            previous = next
            if (remainingLength <= 0) {
                break
            }
        }
        if (route.curves.length > 0) {
            routes.push(route)
        }
    }
    return routes
}

/** Resolve the segment containing an accumulated path distance. */
const routeSegmentAtDistance = (segments, distance) => {
    let lowerBound = 0
    let upperBound = segments.length - 1
    while (lowerBound < upperBound) {
        const middle = Math.floor((lowerBound + upperBound) / 2)
        const segmentEndDistance = segments[middle].startDistance + segments[middle].length
        if (distance > segmentEndDistance) {
            lowerBound = middle + 1
        }
        else {
            upperBound = middle
        }
    }

    return segments[lowerBound]
}

/** Sample a prepared polyline at an accumulated distance. */
const routePointAtDistance = (segments, distance, target) => {
    const segment = routeSegmentAtDistance(segments, distance)
    if (!segment) {
        return target.set(0, 0, 0)
    }

    const segmentProgress = clamp((distance - segment.startDistance) / segment.length, 0, 1)
    return target.lerpVectors(segment.start, segment.end, segmentProgress)
}

/** Prepare raw route samples and separate smoothed camera anchors in the preview map frame. */
const replayRouteSamplesForPreview = (runtime, sampler, durationSeconds) => {
    const projection = runtime.replayPathProjection
    const {journey, guide, ellipsoid, footprint} = projection ?? {}
    const sameJourney = sampler?.journey === journey
        || (sampler?.journey?.slug && sampler.journey.slug === journey?.slug)
    if (!sameJourney
        || sampler.hasSamples !== true
        || typeof sampler.atDistance !== 'function'
        || typeof sampler.cameraMotionAtProgress !== 'function'
        || !Array.isArray(sampler.samples)
        || !sampler.samples.length
        || !ellipsoid
        || !guide?.anchor
        || finiteNumber(footprint?.span, 0) <= 0) {
        return null
    }

    const anchor = Cartesian3.fromDegrees(guide.anchor.longitude, guide.anchor.latitude, 0, ellipsoid)
    const candidatePosition = new Cartesian3()
    let startDistance = null
    let nearestAnchorDistance = Number.POSITIVE_INFINITY
    for (const sample of sampler.samples) {
        const longitude = finiteNumber(sample.longitude, null)
        const latitude = finiteNumber(sample.latitude, null)
        const distanceFromStart = finiteNumber(sample.distanceFromStart, null)
        if (longitude === null || latitude === null || distanceFromStart === null) {
            continue
        }

        Cartesian3.fromDegrees(longitude, latitude, 0, ellipsoid, candidatePosition)
        const anchorDistance = Cartesian3.distance(anchor, candidatePosition)
        if (anchorDistance < nearestAnchorDistance) {
            nearestAnchorDistance = anchorDistance
            startDistance = distanceFromStart
        }
    }

    const routeWindowMeters = finiteNumber(guide.routeWindowMeters, 0)
    const totalDistance = finiteNumber(sampler.totalDistance, 0)
    const anchorToleranceMeters = Math.max(100, Math.min(300, routeWindowMeters * 0.1))
    const availableDistance = Math.max(0, totalDistance - (startDistance ?? totalDistance))
    const previewEndDistance = totalDistance * CAMERA_ROUTE_SIMULATION_PATH_FRACTION
    const remainingPreviewDistance = Math.max(0, previewEndDistance - (startDistance ?? totalDistance))
    const simulatedDistance = Math.min(availableDistance, remainingPreviewDistance)
    if (startDistance === null
        || nearestAnchorDistance > anchorToleranceMeters
        || simulatedDistance <= 0) {
        return null
    }

    const sampleCount = Math.max(
        CAMERA_ROUTE_SIMULATION_MIN_SAMPLES,
        Math.min(CAMERA_ROUTE_SIMULATION_MAX_SAMPLES, Math.ceil(simulatedDistance / 2)),
    )
    const positionSmoothingMeters = replayCameraPositionSmoothingWindowMeters({
        totalDistanceMeters: simulatedDistance,
        durationSeconds,
    })
    const headingLookaheadSeconds = replayCameraHeadingLookaheadSeconds(
        runtime.cameraSettings?.hysteresis?.easing,
    )
    const anchorFrame = Transforms.eastNorthUpToFixedFrame(anchor, ellipsoid)
    const inverseFrame = Matrix4.inverseTransformation(anchorFrame, new Matrix4())
    const sin = Math.sin(guide.axisHeading)
    const cos = Math.cos(guide.axisHeading)
    const scale = GROUND_PLANE_SIZE / footprint.span
    const samples = Array.from({length: sampleCount + 1}, (_, index) => {
        const distance = startDistance + simulatedDistance * index / sampleCount
        const progress = distance / totalDistance
        const cameraMotion = sampler.cameraMotionAtProgress(progress, {
            cropZoneWidthMeters: footprint.span,
            lookaheadSeconds: headingLookaheadSeconds,
            windowSeconds: headingLookaheadSeconds,
            positionSmoothingMeters,
        })
        const replaySample = sampler.atDistance(distance)
        const cameraAnchorSample = cameraMotion?.sample ?? replaySample
        if (!replaySample
            || !cameraAnchorSample
            || !Number.isFinite(Number(replaySample.longitude))
            || !Number.isFinite(Number(replaySample.latitude))
            || !Number.isFinite(Number(cameraAnchorSample.longitude))
            || !Number.isFinite(Number(cameraAnchorSample.latitude))) {
            return null
        }

        const worldPosition = Cartesian3.fromDegrees(
            Number(replaySample.longitude),
            Number(replaySample.latitude),
            0,
            ellipsoid,
        )
        Matrix4.multiplyByPoint(inverseFrame, worldPosition, worldPosition)
        const position = new Vector3(
            (worldPosition.x * sin + worldPosition.y * cos) * scale,
            0,
            (worldPosition.x * cos - worldPosition.y * sin) * scale,
        )
        const cameraAnchorWorldPosition = Cartesian3.fromDegrees(
            Number(cameraAnchorSample.longitude),
            Number(cameraAnchorSample.latitude),
            0,
            ellipsoid,
        )
        Matrix4.multiplyByPoint(inverseFrame, cameraAnchorWorldPosition, cameraAnchorWorldPosition)
        const cameraAnchorPosition = new Vector3(
            (cameraAnchorWorldPosition.x * sin + cameraAnchorWorldPosition.y * cos) * scale,
            0,
            (cameraAnchorWorldPosition.x * cos - cameraAnchorWorldPosition.y * sin) * scale,
        )
        const heading = finiteNumber(cameraMotion?.heading, null)
        return {
            position,
            cameraAnchorPosition,
            heading: heading === null ? null : heading - guide.axisHeading,
            sectionKey: `${replaySample.trackSlug ?? ''}:${replaySample.trackIndex ?? ''}:${replaySample.segmentIndex ?? ''}`,
        }
    })

    return samples.every(Boolean)
        ? {
            samples,
            sampleSpacing: simulatedDistance * scale / sampleCount,
        }
        : null
}

/** Preserve raw route positions while smoothing camera anchors and deriving an anticipatory yaw. */
const prepareRouteSamples = (runtime, samples, sampleSpacing, headingLookaheadDistance, smoothingDistance = 0) => {
    const sectionBounds = new Array(samples.length)
    let sectionStart = 0
    for (let index = 1; index <= samples.length; index += 1) {
        if (index < samples.length && samples[index].sectionKey === samples[sectionStart].sectionKey) {
            continue
        }

        for (let sectionIndex = sectionStart; sectionIndex < index; sectionIndex += 1) {
            sectionBounds[sectionIndex] = {start: sectionStart, end: index - 1}
        }
        sectionStart = index
    }

    const smoothingRadius = smoothingDistance > 0
        ? Math.max(1, Math.round(smoothingDistance / Math.max(sampleSpacing, 1e-8) / 2))
        : 0
    const maximumPositionOffset = GROUND_PLANE_SIZE * 0.25
    const smoothedSamples = samples.map((sample, index) => {
        if (!smoothingRadius) {
            return {
                ...sample,
                cameraAnchorPosition: sample.cameraAnchorPosition?.clone?.() ?? sample.position.clone(),
            }
        }

        const {start, end} = sectionBounds[index]
        if (index === start || index === end) {
            return {
                ...sample,
                cameraAnchorPosition: sample.position.clone(),
            }
        }

        const lowerIndex = Math.max(start, index - smoothingRadius)
        const upperIndex = Math.min(end, index + smoothingRadius)
        const position = new Vector3()
        let totalWeight = 0
        for (let neighborIndex = lowerIndex; neighborIndex <= upperIndex; neighborIndex += 1) {
            const offset = Math.abs(neighborIndex - index)
            const weight = 1 - (offset / (smoothingRadius + 1))
            position.addScaledVector(samples[neighborIndex].position, weight)
            totalWeight += weight
        }

        position.multiplyScalar(1 / totalWeight)
        const offset = position.sub(sample.position)
        if (offset.length() > maximumPositionOffset) {
            offset.setLength(maximumPositionOffset)
        }
        return {...sample, cameraAnchorPosition: sample.position.clone().add(offset)}
    })
    const headingRadius = Math.max(1, Math.round(headingLookaheadDistance / Math.max(sampleSpacing, 1e-8)))

    return smoothedSamples.map((sample, index) => {
        const {start, end} = sectionBounds[index]
        const beforeIndex = Math.max(start, index - Math.max(1, Math.round(headingRadius * 0.25)))
        const afterIndex = Math.min(end, index + headingRadius)
        const before = smoothedSamples[beforeIndex].cameraAnchorPosition
        const after = smoothedSamples[afterIndex].cameraAnchorPosition
        const deltaX = after.x - before.x
        const deltaZ = after.z - before.z
        const pathHeading = Math.hypot(deltaX, deltaZ) > 1e-8
            ? Math.atan2(deltaZ, deltaX)
            : finiteNumber(sample.heading, 0)
        const heading = finiteNumber(sample.heading, pathHeading)

        return {
            ...sample,
            cameraAnchorPosition: sample.cameraAnchorPosition.clone(),
            heading,
            groundHeight: readGroundHeight(
                runtime.groundPlane.geometry,
                sample.position.x,
                sample.position.z,
            ),
        }
    })
}

/** Clip the ground trace at the map edge; the drone may move beyond the frame. */
const clipRouteAnimationSamplesToGroundPlane = (
    runtime,
    samples,
    routeStart,
    startTargetPosition,
) => {
    if (!samples.length) {
        return []
    }

    const geometry = runtime.groundPlane.geometry
    const grid = geometry.userData.reliefGrid
    const centerX = finiteNumber(grid?.centerX, runtime.groundPlane.position.x)
    const centerZ = finiteNumber(grid?.centerZ, runtime.groundPlane.position.z)
    const limit = GROUND_PLANE_SIZE / 2 - 0.06
    const bounds = {
        minimumX: centerX - limit,
        maximumX: centerX + limit,
        minimumZ: centerZ - limit,
        maximumZ: centerZ + limit,
    }
    const targetForSample = sample => new Vector3(
        startTargetPosition.x + sample.position.x - routeStart.x,
        0,
        startTargetPosition.z + sample.position.z - routeStart.z,
    )
    const insideBounds = sample => {
        const target = targetForSample(sample)
        return target.x >= bounds.minimumX
            && target.x <= bounds.maximumX
            && target.z >= bounds.minimumZ
            && target.z <= bounds.maximumZ
    }

    if (!insideBounds(samples[0])) {
        return []
    }

    const clippedSamples = [samples[0]]
    const interpolateSample = (start, end, progress) => {
        const position = start.position.clone().lerp(end.position, progress)
        const cameraAnchorPosition = start.cameraAnchorPosition.clone()
            .lerp(end.cameraAnchorPosition, progress)
        const headingDelta = Math.atan2(
            Math.sin(end.heading - start.heading),
            Math.cos(end.heading - start.heading),
        )
        return {
            ...end,
            position,
            cameraAnchorPosition,
            heading: start.heading + headingDelta * progress,
            routeProgress: start.routeProgress + (end.routeProgress - start.routeProgress) * progress,
            groundHeight: readGroundHeight(geometry, position.x, position.z),
        }
    }

    for (let index = 1; index < samples.length; index += 1) {
        const previous = clippedSamples.at(-1)
        const sample = samples[index]
        if (insideBounds(sample)) {
            clippedSamples.push(sample)
            continue
        }

        let lastInside = 0
        let firstOutside = 1
        for (let iteration = 0; iteration < 16; iteration += 1) {
            const progress = (lastInside + firstOutside) / 2
            if (insideBounds(interpolateSample(previous, sample, progress))) {
                lastInside = progress
            }
            else {
                firstOutside = progress
            }
        }

        if (lastInside > 1e-8) {
            clippedSamples.push(interpolateSample(previous, sample, lastInside))
        }
        break
    }

    return clippedSamples
}

/** Prepare a fixed Replay path or projected fallback and the exact pose to restore afterward. */
const createRouteAnimation = (runtime, startedAt, replaySampler) => {
    const durationSeconds = CAMERA_ROUTE_SIMULATION_DURATION_MS / 1000
    const replayPath = replayRouteSamplesForPreview(runtime, replaySampler, durationSeconds)
    const segments = []
    let totalLength = 0
    if (!replayPath) {
        const routes = runtime.simulationGroundRoute ?? runtime.groundRoute ?? []
        routes.forEach((route, sectionIndex) => {
            for (const curve of route.curves ?? []) {
                const start = curve.v1
                const end = curve.v2
                const length = start?.distanceTo?.(end)
                if (!Number.isFinite(length) || length <= 1e-8) {
                    continue
                }
                segments.push({
                    start,
                    end,
                    length,
                    startDistance: totalLength,
                    sectionKey: sectionIndex,
                })
                totalLength += length
            }
        })
    }

    const firstSegment = segments[0]
    if (!replayPath && (!firstSegment || totalLength <= 1e-8)) {
        return null
    }

    const sampleCount = replayPath?.samples.length - 1 || Math.max(
        CAMERA_ROUTE_SIMULATION_MIN_SAMPLES,
        Math.min(CAMERA_ROUTE_SIMULATION_MAX_SAMPLES, segments.length * 8),
    )
    const footprintSpan = finiteNumber(runtime.replayPathProjection?.footprint?.span, 0)
    const localScale = footprintSpan > 0 ? GROUND_PLANE_SIZE / footprintSpan : 1
    const fallbackSamples = replayPath ? null : Array.from({length: sampleCount + 1}, (_, index) => {
        const distance = totalLength * index / sampleCount
        const segment = routeSegmentAtDistance(segments, distance)
        const position = routePointAtDistance(segments, distance, new Vector3())
        return {
            position,
            sectionKey: segment?.sectionKey ?? 0,
        }
    })
    const smoothingDistance = replayPath
        ? 0
        : replayCameraPositionSmoothingWindowMeters({
            totalDistanceMeters: totalLength / localScale,
            durationSeconds,
        }) * localScale
    const headingLookaheadDistance = footprintSpan > 0
        ? Math.max(CAMERA_ROUTE_SIMULATION_HEADING_MIN_LOOKAHEAD_METERS * localScale, smoothingDistance)
        : Math.max(0.002, totalLength * CAMERA_ROUTE_SIMULATION_FALLBACK_LOOKAHEAD_SECONDS / durationSeconds)
    const samples = prepareRouteSamples(
        runtime,
        replayPath?.samples ?? fallbackSamples,
        replayPath?.sampleSpacing ?? totalLength / sampleCount,
        headingLookaheadDistance,
        smoothingDistance,
    ).map((sample, index, routeSamples) => ({
        ...sample,
        routeProgress: routeSamples.length > 1 ? index / (routeSamples.length - 1) : 0,
    }))
    const routeStart = samples[0].position.clone()
    const startCameraPosition = runtime.targets.cameraPosition.clone()
    const startTargetPosition = runtime.departureMarker.position.clone()
    const startCameraOffset = startCameraPosition.clone().sub(startTargetPosition)
    const selectedYaw = MathUtils.degToRad(clamp(
        finiteNumber(runtime.cameraSettings?.cameraAngle, 0),
        -180,
        180,
    ))
    const horizontalCameraDistance = Math.hypot(startCameraOffset.x, startCameraOffset.z)
    const animationSamples = clipRouteAnimationSamplesToGroundPlane(
        runtime,
        samples,
        routeStart,
        startTargetPosition,
    )
    if (animationSamples.length < 2) {
        return null
    }

    const routeEndProgress = animationSamples.at(-1).routeProgress
    if (!(routeEndProgress > 0)) {
        return null
    }
    const firstHeading = animationSamples[0].heading
    const startDroneRotation = runtime.targets.rotation.clone()
    const startCameraGimbalRotation = runtime.targets.cameraGimbalRotation.clone()
    const startGroundHeight = animationSamples[0].groundHeight
    const firstCameraAnchorOffset = animationSamples[0].cameraAnchorPosition.clone()
        .sub(animationSamples[0].position)
    animationSamples.forEach(sample => {
        const headingDelta = Math.atan2(
            Math.sin(sample.heading - firstHeading),
            Math.cos(sample.heading - firstHeading),
        )
        const droneHeading = firstHeading + headingDelta * CAMERA_ROUTE_SIMULATION_HEADING_RESPONSE
        // Keep the camera orbit and optical axis on the full route heading while the body turns more gently.
        const cameraYaw = selectedYaw + headingDelta
        sample.targetPosition = startTargetPosition.clone().add(new Vector3(
            sample.position.x - routeStart.x,
            sample.groundHeight - startGroundHeight,
            sample.position.z - routeStart.z,
        ))
        const cameraAnchorOffset = sample.cameraAnchorPosition.clone()
            .sub(sample.position)
            .sub(firstCameraAnchorOffset)
        if (cameraAnchorOffset.length() > GROUND_PLANE_SIZE * 0.25) {
            cameraAnchorOffset.setLength(GROUND_PLANE_SIZE * 0.25)
        }
        // Anchor camera smoothing at the route start and preserve its crop-relative offset bound.
        const cameraAnchorPosition = sample.position.clone().add(cameraAnchorOffset)
        const cameraAnchorGroundHeight = readGroundHeight(
            runtime.groundPlane.geometry,
            cameraAnchorPosition.x,
            cameraAnchorPosition.z,
        )
        sample.cameraAnchorTargetPosition = startTargetPosition.clone().add(new Vector3(
            cameraAnchorPosition.x - routeStart.x,
            cameraAnchorGroundHeight - startGroundHeight,
            cameraAnchorPosition.z - routeStart.z,
        ))
        sample.droneHeading = droneHeading
        sample.cameraYaw = cameraYaw
    })

    return {
        duration: CAMERA_ROUTE_SIMULATION_DURATION_MS * routeEndProgress,
        finished: false,
        startedAt,
        startCameraPosition,
        startTargetPosition,
        startDroneRotation,
        startCameraGimbalRotation,
        horizontalCameraDistance,
        cameraVerticalOffset: startCameraOffset.y,
        samples: animationSamples,
        currentCameraPosition: new Vector3(),
        currentCameraAnchorPosition: new Vector3(),
        currentCameraOffset: new Vector3(),
        currentTargetPosition: new Vector3(),
    }
}

/** Aim the animated camera at each raw route sample while restoring its exact starting pose. */
const advanceRouteAnimation = (runtime, timestamp) => {
    const animation = runtime.routeAnimation
    if (!animation) {
        return false
    }

    if (animation.finished) {
        runtime.targets.cameraPosition.copy(animation.startCameraPosition)
        runtime.targets.rotation.copy(animation.startDroneRotation)
        runtime.targets.cameraGimbalRotation.copy(animation.startCameraGimbalRotation)
        runtime.departureMarker.position.copy(animation.startTargetPosition)
        runtime.routeAnimation = null
        return false
    }

    const progress = clamp((timestamp - animation.startedAt) / animation.duration, 0, 1)
    const samplePosition = progress * (animation.samples.length - 1)
    const lowerSampleIndex = Math.floor(samplePosition)
    const upperSampleIndex = Math.min(animation.samples.length - 1, lowerSampleIndex + 1)
    const sampleBlend = samplePosition - lowerSampleIndex
    const lowerSample = animation.samples[lowerSampleIndex]
    const upperSample = animation.samples[upperSampleIndex]
    animation.currentTargetPosition.lerpVectors(
        lowerSample.targetPosition,
        upperSample.targetPosition,
        sampleBlend,
    )
    animation.currentCameraAnchorPosition.lerpVectors(
        lowerSample.cameraAnchorTargetPosition,
        upperSample.cameraAnchorTargetPosition,
        sampleBlend,
    )
    const cameraYaw = easeAngle(lowerSample.cameraYaw, upperSample.cameraYaw, sampleBlend)
    const routeHeading = easeAngle(lowerSample.droneHeading, upperSample.droneHeading, sampleBlend)
    animation.currentCameraOffset.set(
        animation.horizontalCameraDistance * Math.cos(cameraYaw),
        animation.cameraVerticalOffset,
        animation.horizontalCameraDistance * Math.sin(cameraYaw),
    )
    animation.currentCameraPosition.copy(animation.currentCameraAnchorPosition)
        .add(animation.currentCameraOffset)
    const cameraOffsetX = animation.currentCameraPosition.x - animation.currentTargetPosition.x
    const cameraOffsetZ = animation.currentCameraPosition.z - animation.currentTargetPosition.z
    const cameraBearing = Math.atan2(cameraOffsetZ, cameraOffsetX)
    const sightPitch = Math.atan2(
        animation.currentCameraPosition.y - animation.currentTargetPosition.y,
        Math.hypot(cameraOffsetX, cameraOffsetZ),
    )
    const {bodyYaw, cameraGimbalYaw} = resolveDroneCameraOrientation(cameraBearing, routeHeading)
    runtime.departureMarker.position.copy(animation.currentTargetPosition)
    runtime.targets.cameraPosition.copy(animation.currentCameraPosition)
    runtime.targets.rotation.copy(animation.startDroneRotation)
    runtime.targets.rotation.y = bodyYaw
    // Keep the optical axis on the original trace sample as the camera-only anchor is smoothed.
    runtime.targets.cameraGimbalRotation.x = sightPitch
    runtime.targets.cameraGimbalRotation.y = cameraGimbalYaw
    animation.finished = progress >= 1
    return true
}

/** Draw the geographically aligned route portions visible on the terrain plate. */
const updateGroundDirectionArrows = (arrow, geometry, routes) => {
    const grid = geometry.userData.reliefGrid
    const limit = GROUND_PLANE_SIZE / 2 - 0.06
    const bounds = {
        minimumX: (grid?.centerX ?? 0) - limit,
        maximumX: (grid?.centerX ?? 0) + limit,
        minimumZ: (grid?.centerZ ?? 0) - limit,
        maximumZ: (grid?.centerZ ?? 0) + limit,
    }
    const pointSections = []
    for (const route of routes ?? []) {
        let section = []
        for (const curve of route.curves) {
            const clipped = clipGroundRouteSegment(curve.v1, curve.v2, bounds)
            if (!clipped) {
                if (section.length > 1) pointSections.push(section)
                section = []
                continue
            }

            const [start, end] = clipped
            const length = start.distanceTo(end)
            if (length <= 1e-8) {
                continue
            }
            if (section.length === 0 || section.at(-1).distanceTo(start) > 1e-6) {
                if (section.length > 1) pointSections.push(section)
                const routeStart = start.clone()
                routeStart.y = readGroundHeight(geometry, routeStart.x, routeStart.z) + ROUTE_TRACE_CLEARANCE
                section = [routeStart]
            }

            const steps = Math.max(2, Math.ceil(length / ROUTE_TRACE_SAMPLE_SPACING))
            for (let index = 1; index <= steps; index += 1) {
                const point = start.clone().lerp(end, index / steps)
                point.y = readGroundHeight(geometry, point.x, point.z) + ROUTE_TRACE_CLEARANCE
                section.push(point)
            }
            if (end.distanceTo(curve.v2) > 1e-6) {
                if (section.length > 1) pointSections.push(section)
                section = []
            }
        }
        if (section.length > 1) pointSections.push(section)
    }
    const line = arrow.children[0]
    updateGroundDirectionTrace(line, pointSections, geometry)
    arrow.visible = pointSections.length > 0
    const head = arrow.children[1]
    head.visible = false
}

/** Replace line points while releasing the previous geometry buffer. */
const updateLine = (line, points) => {
    const previousGeometry = line.geometry
    line.geometry = new BufferGeometry().setFromPoints(points)
    if (line.material.isLineDashedMaterial) {
        line.computeLineDistances()
    }
    previousGeometry.dispose()
}

/** Update a line's existing position buffer while its camera anchor moves. */
const updateLinePositions = (line, points) => {
    const position = line.geometry.getAttribute('position')
    if (!position || position.count !== points.length) {
        updateLine(line, points)
        return
    }

    points.forEach((point, index) => position.setXYZ(index, point.x, point.y, point.z))
    position.needsUpdate = true
    if (line.material.isLineDashedMaterial) {
        line.computeLineDistances()
    }
    line.geometry.computeBoundingSphere()
}

/** Use +X along the trace, +Z to its right, and +Y upward for clockwise Replay bearings. */
const positionAtReplayYaw = (yawRadians, distance, height) => new Vector3(
    distance * Math.cos(yawRadians),
    height,
    distance * Math.sin(yawRadians),
)

/** Generate points on the ground from the forward trace axis to the drone footprint. */
const createYawArcPoints = (radius, yawRadians, segmentCount, groundGeometry) => Array.from(
    {length: segmentCount + 1},
    (_, index) => {
        const point = positionAtReplayYaw(yawRadians * index / segmentCount, radius, 0)
        point.y = readGroundHeight(groundGeometry, point.x, point.z) + 0.035
        return point
    },
)

/** Generate terrain-following points along the zero-yaw departure direction. */
const createDepartureDirectionAxisPoints = (radius, groundGeometry) => Array.from(
    {length: DEPARTURE_DIRECTION_AXIS_SEGMENTS + 1},
    (_, index) => {
        const distance = DEPARTURE_MARKER_RADIUS + 0.015
            + (radius - DEPARTURE_MARKER_RADIUS - 0.015) * index / DEPARTURE_DIRECTION_AXIS_SEGMENTS
        const point = new Vector3(distance, 0, 0)
        point.y = readGroundHeight(groundGeometry, point.x, point.z) + 0.035
        return point
    },
)

/** Generate points on the camera's vertical pitch arc. */
const createPitchArcPoints = (cameraPosition, directionToTarget, radius, pitchRadians, segmentCount) => {
    const down = new Vector3(0, -1, 0)
    return Array.from({length: segmentCount + 1}, (_, index) => {
        const angle = pitchRadians * index / segmentCount
        return cameraPosition.clone()
            .addScaledVector(directionToTarget, radius * Math.cos(angle))
            .addScaledVector(down, radius * Math.sin(angle))
    })
}

/** Create a softly feathered pulse at the Replay pivot without a raised marker. */
const createDepartureMarker = (document, brandColor) => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d')
    if (context) {
        const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 32)
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)')
        gradient.addColorStop(0.38, 'rgba(255, 255, 255, 0.15)')
        gradient.addColorStop(0.76, 'rgba(255, 255, 255, 0.035)')
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, canvas.width, canvas.height)
    }

    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const material = new MeshBasicMaterial({
        color: brandColor,
        map: texture,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
    })
    const group = new Group()
    group.name = 'replay-departure-pivot-marker'
    group.rotation.x = -Math.PI / 2
    const halo = new Mesh(
        new PlaneGeometry(DEPARTURE_MARKER_SIZE, DEPARTURE_MARKER_SIZE),
        material,
    )
    halo.name = 'replay-departure-marker-halo'
    halo.renderOrder = 5
    group.add(halo)
    return {group, material}
}

/**
 * Create a softly feathered ground contact mark beneath the drone.
 * @param {Document} document - Document used to create the gradient texture.
 * @returns {Mesh} Ground-facing shadow mesh.
 */
const createGroundContactShadow = document => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d')
    let map = null
    if (context) {
        const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32)
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0.3)')
        gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.13)')
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, canvas.width, canvas.height)
        map = new CanvasTexture(canvas)
        map.colorSpace = SRGBColorSpace
    }

    const shadow = new Mesh(
        new PlaneGeometry(CONTACT_SHADOW_SIZE, CONTACT_SHADOW_SIZE),
        new MeshBasicMaterial({
            color: 0x101010,
            map,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
            side: DoubleSide,
            toneMapped: false,
        }),
    )
    shadow.name = 'replay-drone-ground-contact-shadow'
    shadow.rotation.x = -Math.PI / 2
    shadow.renderOrder = 4
    return shadow
}

/** Create a soft chartreuse ground glow where the drone camera beam meets the trace.
 * @param {Document} document - Document used to create the glow texture.
 * @returns {{footprint: Mesh, material: MeshBasicMaterial}} Ground glow and its material.
 */
const createGroundViewFootprint = document => {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const context = canvas.getContext('2d')
    if (context) {
        const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 62)
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
        gradient.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)')
        gradient.addColorStop(0.72, 'rgba(255, 255, 255, 0.25)')
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, canvas.width, canvas.height)
    }

    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const material = new MeshBasicMaterial({
        color: GROUND_VIEW_FOOTPRINT_COLOR,
        map: texture,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        // Keep the beam's ground glow visible above relief intersections.
        depthTest: false,
        side: DoubleSide,
        toneMapped: false,
    })
    const footprint = new Mesh(
        new PlaneGeometry(
            GROUND_VIEW_FOOTPRINT_SIZE,
            GROUND_VIEW_FOOTPRINT_SIZE,
            GROUND_VIEW_FOOTPRINT_SEGMENTS,
            GROUND_VIEW_FOOTPRINT_SEGMENTS,
        ),
        material,
    )
    footprint.name = 'replay-drone-ground-view-footprint'
    footprint.rotation.x = -Math.PI / 2
    footprint.renderOrder = 6
    footprint.visible = false
    return {footprint, material}
}

/** Conform the glowing ground footprint to the preview's sampled terrain relief. */
const conformGroundViewFootprintToRelief = (footprint, groundGeometry) => {
    const positions = footprint.geometry.getAttribute('position')
    const cosine = Math.cos(footprint.rotation.z)
    const sine = Math.sin(footprint.rotation.z)
    for (let index = 0; index < positions.count; index += 1) {
        const localX = positions.getX(index) * footprint.scale.x
        const localY = positions.getY(index) * footprint.scale.y
        const groundX = footprint.position.x + cosine * localX - sine * localY
        const groundZ = footprint.position.z - sine * localX - cosine * localY
        const groundHeight = readGroundHeight(groundGeometry, groundX, groundZ)
        positions.setZ(index, groundHeight + GROUND_VIEW_FOOTPRINT_CLEARANCE - footprint.position.y)
    }
    positions.needsUpdate = true
    footprint.geometry.computeVertexNormals()
    footprint.geometry.computeBoundingSphere()
}

/** Create a lightweight, tapered beam from the drone camera to the terrain.
 * @returns {{beam: Mesh, material: MeshLambertMaterial}} Ground beam and its material.
 */
const createGroundViewBeam = () => {
    const material = new MeshLambertMaterial({
        color: GROUND_VIEW_BEAM_COLOR,
        emissive: 0x687a42,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
    })
    const beam = new Mesh(new CylinderGeometry(0.006, GROUND_VIEW_BEAM_BASE_RADIUS, 1, 48, 1, true), material)
    beam.name = 'replay-drone-camera-ground-beam'
    beam.renderOrder = 5
    beam.visible = false
    return {beam, material}
}

/** Dispose Three.js resources owned by the temporary drone scene. */
const disposeSceneResources = scene => {
    const geometries = new Set()
    const materials = new Set()
    const textures = new Set()
    scene.traverse(element => {
        if (element.geometry) {
            geometries.add(element.geometry)
        }
        const elementMaterials = Array.isArray(element.material) ? element.material : [element.material]
        elementMaterials.forEach(material => {
            if (material) {
                materials.add(material)
                for (const slot of ['map', 'bumpMap']) {
                    if (material[slot]) {
                        textures.add(material[slot])
                    }
                }
            }
        })
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    textures.forEach(texture => texture.dispose())
}

/** Move an Euler angle toward its target along the shortest rotational path. */
const easeAngle = (current, target, amount = 0.16) => current
    + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * amount

/** Resolve the Replay camera's clearance from sampled terrain or a ground offset. */
const resolveCameraHeightAboveGround = (cameraSettings, fallbackHeight, ground) => {
    const altitude = finiteNumber(cameraSettings?.altitude)
    if (altitude === undefined) {
        return finiteNumber(fallbackHeight)
    }
    if (cameraSettings?.altitudeMode === REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET) {
        return altitude
    }

    const centerIndex = ((GROUND_RELIEF_SEGMENTS + 1) ** 2 - 1) / 2
    const groundElevation = finiteNumber(ground?.heights?.[centerIndex], 0)
    return altitude - groundElevation
}

/** Map physical camera height to a logarithmic diagram height across the supported altitude range. */
const getDiagramHeight = height => {
    const boundedHeight = clamp(
        finiteNumber(height, CAMERA_DIAGRAM_HEIGHT_MIN_METERS),
        CAMERA_DIAGRAM_HEIGHT_MIN_METERS,
        CAMERA_DIAGRAM_HEIGHT_MAX_METERS,
    )
    const minimumLogHeight = Math.log2(1 + CAMERA_DIAGRAM_HEIGHT_MIN_METERS / CAMERA_HEIGHT_REFERENCE_METERS)
    const referenceLogHeight = Math.log2(2)
    const maximumLogHeight = Math.log2(1 + CAMERA_DIAGRAM_HEIGHT_MAX_METERS / CAMERA_HEIGHT_REFERENCE_METERS)
    const logHeight = Math.log2(1 + boundedHeight / CAMERA_HEIGHT_REFERENCE_METERS)
    if (boundedHeight <= CAMERA_HEIGHT_REFERENCE_METERS) {
        const heightFraction = (logHeight - minimumLogHeight) / (referenceLogHeight - minimumLogHeight)
        return CAMERA_DIAGRAM_HEIGHT_MIN
            + heightFraction * (CAMERA_DIAGRAM_HEIGHT_REFERENCE - CAMERA_DIAGRAM_HEIGHT_MIN)
    }

    const heightFraction = (logHeight - referenceLogHeight) / (maximumLogHeight - referenceLogHeight)
    return CAMERA_DIAGRAM_HEIGHT_REFERENCE
        + heightFraction * (CAMERA_DIAGRAM_HEIGHT_MAX - CAMERA_DIAGRAM_HEIGHT_REFERENCE)
}

/**
 * Render Replay trace and camera pose in a persistent preparation widget.
 *
 * @param {Object} props - Camera diagram properties.
 * @param {boolean} props.isVisible - Whether the widget host is mounted.
 * @param {boolean} [props.previewVisible=true] - Whether the preview is visually available.
 * @param {boolean} [props.preparation=false] - Whether Replay video preparation is active.
 * @param {React.RefObject} props.childRef - Widget drag lifecycle callbacks.
 * @param {number|null} props.heightAboveGround - Camera clearance in meters.
 * @param {string} props.formattedHeight - Height formatted for the selected unit system.
 * @param {number} props.pitchDegrees - Physical camera pitch in degrees.
 * @param {number} props.yawDegrees - Camera angle relative to the route in degrees.
 * @param {number} props.rollDegrees - Physical camera roll in degrees.
 * @param {Object} props.cameraSettings - Normalized Replay camera settings for modified gestures.
 * @param {string} props.routeFillColor - Active Replay trace fill color.
 * @param {Function} props.onCameraChange - Persists a modified camera gesture and refreshes Replay.
 * @param {Function} props.onInteractionStart - Callback that pauses widget expiration.
 * @param {Function} props.onInteractionEnd - Callback that resumes widget expiration.
 * @returns {JSX.Element} Three.js drone orientation widget.
 */
export const CameraAdjustmentCube = ({
    isVisible,
    previewVisible = true,
    preparation = false,
    childRef,
    heightAboveGround,
    formattedHeight,
    pitchDegrees,
    yawDegrees,
    rollDegrees,
    cameraSettings,
    routeFillColor,
    onCameraChange,
    onInteractionStart,
    onInteractionEnd,
}) => {
    const journey = useProxyValue(globalThis.lgs?.stores?.main, main => main.theJourney, globalThis.lgs?.theJourney)
    const widget = useOptionalSnapshot(globalThis.lgs?.stores?.ui?.widget, null)
    const isCollapsed = widget?.list?.get(CAMERA_CUBE_WIDGET)?.collapsed === true
    const layerSettings = useOptionalSnapshot(globalThis.lgs?.settings?.layers, EMPTY_LAYER_SETTINGS)
    const activeBase3dId = useProxyValue(
        globalThis.lgs?.stores?.main,
        main => main.theBase3DLayer?.id,
        null,
    )
    const weatherSnapshot = useOptionalSnapshot(
        globalThis.lgs?.settings?.ui?.weather,
        DEFAULT_APP_WEATHER_SETTINGS,
    )
    const previewWeatherSettings = useMemo(
        () => normalizeAppWeatherSettings(weatherSnapshot),
        [weatherSnapshot],
    )
    const layerManager = globalThis.__?.layersAndTerrainManager
    const base3dLayerId = activeBase3dId || layerSettings.base3d
    const previewBase3d = useMemo(
        () => base3dLayerId ? layerManager?.getEntityProxy?.(base3dLayerId) ?? null : null,
        [base3dLayerId, layerManager],
    )
    const providerLabels = useMemo(() => resolveCameraAdjustmentProviderLabels(layerSettings), [layerSettings])
    const guide = useMemo(
        () => resolveJourneyReplayCameraAngleGuide({journey, preparation}),
        [journey, preparation],
    )
    const placeKey = guide?.anchor
        ? `${guide.anchor.longitude},${guide.anchor.latitude}`
        : ''
    const unitSystem = useProxyValue(
        globalThis.lgs?.settings?.unitSystem,
        settings => Number(settings.current ?? 0),
        0,
    )
    const _canvas = useRef(null)
    const _panel = useRef(null)
    const _runtime = useRef(null)
    const _previewWeatherSettings = useRef(previewWeatherSettings)
    const _preparation = useRef(preparation)
    const _onInteractionStart = useRef(onInteractionStart)
    const _onInteractionEnd = useRef(onInteractionEnd)
    const _onCameraChange = useRef(onCameraChange)
    const [rendererUnavailable, setRendererUnavailable] = useState(false)
    const [groundReliefRevision, setGroundReliefRevision] = useState(0)
    const [resolvedPlaceLabels, setResolvedPlaceLabels] = useState({key: '', labels: EMPTY_PLACE_LABELS})
    const placeLabels = resolvedPlaceLabels.key === placeKey ? resolvedPlaceLabels.labels : EMPTY_PLACE_LABELS

    useEffect(() => {
        _previewWeatherSettings.current = previewWeatherSettings
        _runtime.current?.mapPreview?.setWeather(previewWeatherSettings)
    }, [previewWeatherSettings])

    useEffect(() => {
        let active = true
        const anchor = guide?.anchor
        const reverseGeocode = globalThis.__?.ui?.geocoder?.getReverseGeocodingFeature

        if (!anchor || typeof reverseGeocode !== 'function') {
            return () => {
                active = false
            }
        }

        Promise.resolve()
            .then(() => reverseGeocode({longitude: anchor.longitude, latitude: anchor.latitude}))
            .then(feature => {
                if (active) {
                    setResolvedPlaceLabels({
                        key: placeKey,
                        labels: resolveCameraAdjustmentPlaceLabels(feature),
                    })
                }
            })
            .catch(error => {
                console.warn('Unable to resolve place names for the camera-adjustment map frame', error)
                if (active) {
                    setResolvedPlaceLabels({key: placeKey, labels: EMPTY_PLACE_LABELS})
                }
            })

        return () => {
            active = false
        }
    }, [guide, placeKey])

    useEffect(() => {
        _preparation.current = preparation
        _onInteractionStart.current = onInteractionStart
        _onInteractionEnd.current = onInteractionEnd
        _onCameraChange.current = onCameraChange
    }, [onCameraChange, onInteractionEnd, onInteractionStart, preparation])

    useEffect(() => {
        const canvas = _canvas.current
        if (!canvas) {
            return undefined
        }
        const view = canvas.ownerDocument.defaultView

        let renderer
        let animationFrame = null
        let lastRenderTimestamp = -Infinity
        let lastAnimationTimestamp = null
        let forceNextRender = false
        let resizeObserver = null
        let intersectionObserver = null
        let renderingFailed = false
        let canvasInView = true
        let unavailableTimer = null
        let disposeInput

        try {
            renderer = new WebGLRenderer({
                alpha: true,
                antialias: true,
                canvas,
                powerPreference: 'low-power',
                // Preserve visible alpha between frames for pointer and wheel hit testing.
                preserveDrawingBuffer: true,
            })
        }
        catch {
            unavailableTimer = window.setTimeout(() => setRendererUnavailable(true), 0)
            return () => window.clearTimeout(unavailableTimer)
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
        renderer.setClearColor(0x000000, 0)
        renderer.outputColorSpace = SRGBColorSpace
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = PCFSoftShadowMap

        const scene = new Scene()
        const camera = new PerspectiveCamera(38, 1, 0.1, 24)
        camera.zoom = CAMERA_PREVIEW_DEFAULT_ZOOM
        camera.position.set(4.9, 3.8, 6.05)
        const cameraFocus = new Vector3(0, 0.45, 0)
        camera.lookAt(cameraFocus)
        camera.updateProjectionMatrix()
        const widget = _panel.current?.parentElement
        let canvasWidth = 0
        let canvasHeight = 0

        /** Extend the widget's perspective across the canvas so rotations may paint outside the widget. */
        const syncProjection = () => {
            const canvasRect = canvas.getBoundingClientRect()
            const widgetRect = widget?.getBoundingClientRect()
            const width = Math.max(1, canvasRect.width)
            const height = Math.max(1, canvasRect.height)
            if (canvasWidth !== width || canvasHeight !== height) {
                canvasWidth = width
                canvasHeight = height
                renderer.setSize(width, height, false)
            }

            const fullWidth = widgetRect?.width || width
            const fullHeight = widgetRect?.height || height
            const offsetX = widgetRect?.width ? canvasRect.left - widgetRect.left : 0
            const offsetY = widgetRect?.height ? canvasRect.top - widgetRect.top : 0
            const view = camera.view
            if (!view || view.fullWidth !== fullWidth || view.fullHeight !== fullHeight ||
                view.offsetX !== offsetX || view.offsetY !== offsetY || view.width !== width || view.height !== height) {
                camera.setViewOffset(fullWidth, fullHeight, offsetX, offsetY, width, height)
            }
        }
        scene.add(new AmbientLight(0xffffff, 0.95))
        const keyLight = new DirectionalLight(0xffffff, 2.2)
        keyLight.position.set(-3, 5, 4)
        keyLight.castShadow = true
        keyLight.shadow.mapSize.set(1024, 1024)
        keyLight.shadow.camera.near = 0.1
        keyLight.shadow.camera.far = 16
        keyLight.shadow.bias = -0.0004
        keyLight.shadow.normalBias = 0.025
        keyLight.shadow.radius = 5
        scene.add(keyLight)
        const rimLight = new DirectionalLight(0xa6c9ff, 0.55)
        rimLight.position.set(3, 2, -4)
        scene.add(rimLight)

        const inspectionGroup = new Group()
        scene.add(inspectionGroup)
        const cameraLensPosition = new Vector3()
        const cameraLocalPosition = new Vector3()
        const cameraTargetPosition = new Vector3()
        const groundViewTracePosition = new Vector3()
        const groundViewBeamAxis = new Vector3(0, 1, 0)
        const groundViewBeamDirection = new Vector3()
        const groundViewBeamMidpoint = new Vector3()
        const themeRoot = canvas.ownerDocument.documentElement
        const brandColor = new Color(readThemeColor(canvas, '--wa-color-brand-fill-loud'))
        const cameraGuideColor = new Color(CAMERA_GUIDE_COLOR)
        const heightColor = readThemeColor(canvas, '--wa-color-success')
        const surfaceColor = readThemeColor(canvas, '--wa-color-yellow-95', '#faf3e1')
        const groundPlane = new Mesh(
            new PlaneGeometry(
                GROUND_PLANE_SIZE,
                GROUND_PLANE_SIZE,
                GROUND_RELIEF_SEGMENTS,
                GROUND_RELIEF_SEGMENTS,
            ),
            new MeshStandardMaterial({
                color: surfaceColor,
                roughness: 0.96,
                side: DoubleSide,
            }),
        )
        groundPlane.name = 'replay-map-surface'
        groundPlane.receiveShadow = true
        groundPlane.rotation.x = -Math.PI / 2
        const groundSides = new Mesh(new BufferGeometry(), new MeshStandardMaterial({
            color: surfaceColor, roughness: 0.85, side: DoubleSide,
        }))
        groundSides.name = 'replay-map-vertical-edges'
        groundSides.castShadow = true
        groundSides.receiveShadow = true
        const groundBevel = new Mesh(new BufferGeometry(), new MeshStandardMaterial({
            color: surfaceColor, roughness: 0.94, side: DoubleSide,
        }))
        groundBevel.name = 'replay-map-rounded-edge'
        groundBevel.castShadow = true
        groundBevel.receiveShadow = true
        const groundImage = createGroundImage(groundPlane, groundBevel, surfaceColor)
        const groundUndersideMaterial = groundSides.material.clone()
        groundUndersideMaterial.transparent = true
        groundUndersideMaterial.opacity = GROUND_UNDERSIDE_OPACITY
        groundUndersideMaterial.depthWrite = false
        const groundUnderside = new Mesh(groundPlane.geometry, groundUndersideMaterial)
        groundUnderside.name = 'replay-map-underside'
        groundUnderside.position.z = -CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH
        groundUnderside.castShadow = true
        groundUnderside.receiveShadow = true
        groundPlane.add(groundBevel, groundSides, groundUnderside)
        const {frame: groundFrame} = createGroundFrame(groundSides.material)
        groundFrame.traverse(element => {
            if (element.isMesh) {
                element.castShadow = true
                element.receiveShadow = true
            }
        })
        inspectionGroup.add(groundPlane, groundFrame)

        const routeAxisLine = createGroundTrace(groundPlane.geometry, heightColor)
        const routeDirectionArrows = createGroundDirectionArrows(heightColor)
        const departureAxisLine = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY)
        departureAxisLine.name = 'replay-departure-direction-axis'
        const yawArc = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY, true)
        yawArc.name = 'replay-yaw-arc'
        const pitchArc = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY, true)
        const pitchReference = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY)
        pitchReference.name = 'replay-horizontal-reference'
        const groundDistanceLine = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY, true)
        const heightLine = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY)
        const sightLine = createLine([], cameraGuideColor, DRONE_AXIS_OPACITY)
        groundDistanceLine.name = 'replay-ground-distance'
        heightLine.name = 'replay-height-axis'
        sightLine.name = 'replay-sight-axis'
        pitchArc.name = 'replay-pitch-arc'
        inspectionGroup.add(
            routeAxisLine, routeDirectionArrows, departureAxisLine, yawArc, pitchArc, pitchReference,
            heightLine, sightLine, groundDistanceLine,
        )

        const radiusToken = getComputedStyle(canvas).getPropertyValue('--lgs-border-radius-xs').trim()
        const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
        const labelRadius = (Number.parseFloat(radiusToken) || 0.15) * (radiusToken.endsWith('px') ? 1 : rootFontSize)
        const heightLabel = createDiagramLabel(labelRadius)
        const pitchLabel = createDiagramLabel(labelRadius)
        const yawLabel = createDiagramLabel(labelRadius)
        const distanceLabel = createDiagramLabel(labelRadius)
        const groundDistanceLabel = createDiagramLabel(labelRadius)
        heightLabel.name = 'replay-height-value'
        pitchLabel.name = 'replay-pitch-value'
        yawLabel.name = 'replay-yaw-value'
        distanceLabel.name = 'replay-distance-value'
        groundDistanceLabel.name = 'replay-ground-distance-value'
        const labels = [heightLabel, pitchLabel, yawLabel, distanceLabel, groundDistanceLabel]
        const undersideLabels = labels.map(createUndersideDiagramLabel)
        inspectionGroup.add(...labels, ...undersideLabels)

        const {group: departureMarker, material: departureMarkerMaterial} = createDepartureMarker(
            canvas.ownerDocument,
            brandColor,
        )
        const {footprint: groundViewFootprint, material: groundViewFootprintMaterial} = createGroundViewFootprint(
            canvas.ownerDocument,
        )
        const {beam: groundViewBeam, material: groundViewBeamMaterial} = createGroundViewBeam()
        const groundContactShadow = createGroundContactShadow(canvas.ownerDocument)
        inspectionGroup.add(departureMarker, groundContactShadow, groundViewFootprint, groundViewBeam)

        const {cameraGimbal, cameraLens, drone, droneVisual, updateBrandColor} = createDroneModel(
            brandColor,
            themeRoot.dataset.brandColor,
        )
        drone.traverse(element => {
            if (element.isMesh) {
                element.castShadow = true
            }
        })
        inspectionGroup.add(drone)
        const propellers = droneVisual.children.filter(child => child.name === 'drone-propeller')

        /** Keep camera-angle guides attached to the animated lens and centered on the pivot marker. */
        const updateCameraGuides = () => {
            cameraLens.getWorldPosition(cameraLensPosition)
            let hasGroundViewTarget = false
            if (runtime.routeAnimation) {
                groundViewTracePosition.copy(departureMarker.position)
                groundViewTracePosition.y = readGroundHeight(
                    runtime.groundPlane.geometry,
                    groundViewTracePosition.x,
                    groundViewTracePosition.z,
                ) + GROUND_VIEW_FOOTPRINT_CLEARANCE
                groundViewFootprint.position.copy(groundViewTracePosition)
                hasGroundViewTarget = true
            }
            // Guide vertices belong to inspectionGroup, so keep the lens in the same local frame.
            const lensPosition = inspectionGroup.worldToLocal(cameraLensPosition)
            if (hasGroundViewTarget) {
                groundViewBeamDirection.subVectors(lensPosition, groundViewTracePosition)
                const beamLength = groundViewBeamDirection.length()
                if (beamLength > 1e-5) {
                    groundViewFootprint.rotation.set(
                        -Math.PI / 2,
                        0,
                        0,
                    )
                    conformGroundViewFootprintToRelief(
                        groundViewFootprint,
                        runtime.groundPlane.geometry,
                    )
                    groundViewBeamDirection.normalize()
                    groundViewBeamMidpoint.copy(lensPosition)
                        .add(groundViewTracePosition)
                        .multiplyScalar(0.5)
                    groundViewBeam.position.copy(groundViewBeamMidpoint)
                    groundViewBeam.quaternion.setFromUnitVectors(groundViewBeamAxis, groundViewBeamDirection)
                    groundViewBeam.scale.set(1, beamLength, 1)
                }
                else {
                    hasGroundViewTarget = false
                }
            }
            groundViewBeam.visible = hasGroundViewTarget
            groundViewFootprint.visible = hasGroundViewTarget
            departureMarker.visible = !hasGroundViewTarget
            runtime.lines.sightLine.visible = !hasGroundViewTarget

            const target = departureMarker.position
            const groundGeometry = runtime.groundPlane.geometry
            const directionToTarget = new Vector3(
                target.x - lensPosition.x,
                0,
                target.z - lensPosition.z,
            )
            const horizontalDistance = directionToTarget.length()
            directionToTarget.normalize()
            const sightPitch = Math.atan2(lensPosition.y - target.y, horizontalDistance)
            const sightDistance = lensPosition.distanceTo(target)
            const horizontalReferenceEnd = lensPosition.clone()
                .addScaledVector(directionToTarget, horizontalDistance * 0.5)
            const pitchArcPoints = createPitchArcPoints(
                lensPosition,
                directionToTarget,
                clamp(sightDistance * 0.25, 0.12, 0.52),
                sightPitch,
                12,
            )

            updateLinePositions(runtime.lines.pitchArc, pitchArcPoints)
            updateLinePositions(runtime.lines.pitchReference, [lensPosition, horizontalReferenceEnd])
            updateLinePositions(runtime.lines.sightLine, [lensPosition, target])
            const groundPoint = new Vector3(
                lensPosition.x,
                readGroundHeight(groundGeometry, lensPosition.x, lensPosition.z),
                lensPosition.z,
            )
            runtime.groundContactShadow.position.set(
                groundPoint.x,
                groundPoint.y + 0.014,
                groundPoint.z,
            )
            updateLinePositions(runtime.lines.heightLine, [groundPoint, lensPosition])
            const targetGroundHeight = target.y - DEPARTURE_MARKER_CLEARANCE
            const groundDistancePoints = Array.from({length: 33}, (_, index) => {
                const point = groundPoint.clone().lerp(new Vector3(target.x, targetGroundHeight, target.z), index / 32)
                point.y = index === 32
                    ? target.y + 0.001
                    : readGroundHeight(groundGeometry, point.x, point.z) + 0.014
                return point
            })
            updateLinePositions(runtime.lines.groundDistanceLine, groundDistancePoints)
            runtime.pitchLabel.userData.updateValue(`${Math.round(finiteNumber(runtime.pitchDegrees, -65))}°`)
            runtime.pitchLabel.position.copy(pitchArcPoints[Math.floor(pitchArcPoints.length / 2)])
            const distanceMeters = sightDistance * (runtime.distanceScale ?? 1)
            runtime.distanceLabel.userData.updateValue(
                formatCameraAdjustmentDistance(distanceMeters, runtime.unitSystem),
            )
            runtime.distanceLabel.position.copy(lensPosition).lerp(target, 0.5)
            const groundDistanceScene = groundDistancePoints.reduce((distance, point, index) =>
                index === 0 ? distance : distance + point.distanceTo(groundDistancePoints[index - 1]), 0,
            )
            const groundDistanceMeters = groundDistanceScene * (runtime.distanceScale ?? 1)
            runtime.groundDistanceLabel.userData.updateValue(
                formatCameraAdjustmentDistance(groundDistanceMeters, runtime.unitSystem),
            )
            runtime.groundDistanceLabel.position.copy(groundDistancePoints[16])
            runtime.groundDistanceLabel.position.y += 0.028
            const lensHeightMeters = (lensPosition.y - groundPoint.y) * (runtime.distanceScale ?? 1)
            runtime.heightLabel.userData.updateValue(runtime.heightAvailable
                ? formatCameraAdjustmentElevation(lensHeightMeters, runtime.unitSystem)
                : '—')
            runtime.heightLabel.position.copy(groundPoint).lerp(lensPosition, 0.5)
        }

        /** Apply the selected brand to the drone and departure marker. */
        const refreshBrand = () => {
            const color = new Color(readThemeColor(canvas, '--wa-color-brand-fill-loud'))
            const successColor = readThemeColor(canvas, '--wa-color-success')
            departureMarkerMaterial.color.copy(color)
            updateBrandColor(color, themeRoot.dataset.brandColor)
            if (runtime) {
                runtime.successColor = successColor
            }
            requestRender()
        }

        // Frame callbacks read this after the scene objects and targets are ready.
        let runtime = null

        /** Schedule a scene frame, pacing the animated preview to the rotor sample rate. */
        const requestRender = (immediate = false) => {
            if (renderingFailed || !canvasInView || document.hidden) {
                return
            }
            forceNextRender ||= immediate
            if (animationFrame === null) {
                animationFrame = window.requestAnimationFrame(renderFrame)
            }
        }

        /** Render at the rotor cadence while easing any changed target pose. */
        const renderFrame = timestamp => {
            animationFrame = null
            if (renderingFailed || !runtime || !canvasInView || document.hidden) {
                return
            }

            const shouldRenderImmediately = forceNextRender
            forceNextRender = false
            if (!shouldRenderImmediately && timestamp - lastRenderTimestamp < DRONE_RENDER_INTERVAL_MS) {
                requestRender()
                return
            }

            lastRenderTimestamp = timestamp
            const animationDelta = lastAnimationTimestamp === null
                ? 1000 / 60
                : Math.max(0, timestamp - lastAnimationTimestamp)
            lastAnimationTimestamp = timestamp
            const rotationEase = 1 - Math.pow(1 - 0.16, animationDelta / (1000 / 60))
            const scaleEase = 1 - Math.pow(1 - 0.22, animationDelta / (1000 / 60))
            const routeAnimationActive = advanceRouteAnimation(runtime, timestamp)

            syncProjection()
            const rotorSampleIndex = Math.floor(timestamp * DRONE_ROTOR_SAMPLE_RATE / 1000)
            const rotorSampleAngle = rotorSampleIndex * DRONE_ROTOR_SAMPLE_ANGLE % (Math.PI * 2)
            propellers.forEach(propeller => {
                propeller.rotation.y = propeller.userData.rotationPhase
                    + propeller.userData.rotationDirection * rotorSampleAngle
            })
            const markerPulse = (Math.sin(timestamp * 0.0012) + 1) / 2
            const groundViewFootprintPulseScale = 0.96 + markerPulse * 0.08
            departureMarker.scale.setScalar(0.99 + markerPulse * 0.02)
            departureMarkerMaterial.opacity = 0.2 + markerPulse * 0.12
            groundViewFootprint.scale.set(groundViewFootprintPulseScale, groundViewFootprintPulseScale, 1)
            groundViewFootprintMaterial.opacity = 0.58 + markerPulse * 0.18
            groundViewBeamMaterial.opacity = 0.1 + markerPulse * 0.07
            const shadowPulse = (Math.sin(timestamp * 0.0012 + Math.PI / 3) + 1) / 2
            groundContactShadow.scale.setScalar(0.94 + shadowPulse * 0.08)
            groundContactShadow.material.opacity = 0.72 + shadowPulse * 0.12

            drone.rotation.x = easeAngle(drone.rotation.x, runtime.targets.rotation.x, rotationEase)
            // Easing the body heading here would make the selected yaw lag at every route turn.
            drone.rotation.y = routeAnimationActive
                ? runtime.targets.rotation.y
                : easeAngle(drone.rotation.y, runtime.targets.rotation.y, rotationEase)
            drone.rotation.z = easeAngle(drone.rotation.z, runtime.targets.rotation.z, rotationEase)
            const droneScale = droneVisual.scale.x + (runtime.targets.droneScale - droneVisual.scale.x) * scaleEase
            droneVisual.scale.setScalar(droneScale)
            cameraGimbal.rotation.x = routeAnimationActive
                ? runtime.targets.cameraGimbalRotation.x
                : easeAngle(cameraGimbal.rotation.x, runtime.targets.cameraGimbalRotation.x, rotationEase)
            cameraGimbal.rotation.y = routeAnimationActive
                ? runtime.targets.cameraGimbalRotation.y
                : easeAngle(cameraGimbal.rotation.y, runtime.targets.cameraGimbalRotation.y, rotationEase)
            cameraGimbal.rotation.z = routeAnimationActive
                ? runtime.targets.cameraGimbalRotation.z
                : easeAngle(cameraGimbal.rotation.z, runtime.targets.cameraGimbalRotation.z, rotationEase)
            // Anchor the model to its optical center so scaling never moves the camera off the guide axes.
            drone.updateMatrixWorld(true)
            cameraLens.getWorldPosition(cameraLensPosition)
            inspectionGroup.worldToLocal(cameraLensPosition)
            // The camera target is already expressed in inspectionGroup-local coordinates.
            cameraTargetPosition.copy(runtime.targets.cameraPosition)
            drone.position.add(cameraTargetPosition.sub(cameraLensPosition))
            drone.updateMatrixWorld(true)
            updateCameraGuides()
            const zoom = camera.zoom + (runtime.targets.zoom - camera.zoom) * scaleEase
            camera.zoom = zoom
            camera.updateProjectionMatrix()
            updateDiagramLabelsVisibility(
                runtime.labels,
                camera,
                camera.view.width,
                camera.view.height,
                camera.view.fullHeight,
            )
            runtime.undersideLabels.forEach((label, index) => {
                const source = runtime.labels[index]
                const groundHeight = readGroundHeight(
                    runtime.groundPlane.geometry,
                    source.position.x,
                    source.position.z,
                )
                label.position.set(
                    source.position.x,
                    groundHeight - CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH - 0.01,
                    source.position.z,
                )
                label.userData.badgeWidth = source.userData.badgeWidth ?? 1
            })
            updateDiagramLabelsVisibility(
                runtime.undersideLabels,
                camera,
                camera.view.width,
                camera.view.height,
                camera.view.fullHeight,
            )
            inspectionGroup.worldToLocal(camera.getWorldPosition(cameraLocalPosition))
            const currentGroundHeight = readGroundHeight(
                runtime.groundPlane.geometry,
                cameraLocalPosition.x,
                cameraLocalPosition.z,
            )
            const viewingUnderside = cameraLocalPosition.y
                < currentGroundHeight - CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH
            runtime.labels.forEach(label => {
                label.visible = label.visible && !viewingUnderside
            })
            runtime.undersideLabels.forEach(label => {
                label.visible = false
            })
            runtime.secondaryCameraGuides.forEach(line => {
                line.visible = !routeAnimationActive
            })
            runtime.labels.forEach(label => {
                label.visible = label.visible && !routeAnimationActive
            })
            runtime.undersideLabels.forEach(label => {
                label.visible = label.visible && !routeAnimationActive
            })

            const droneRotationPending = ['x', 'y', 'z'].some(axis => Math.abs(Math.atan2(
                Math.sin(runtime.targets.rotation[axis] - drone.rotation[axis]),
                Math.cos(runtime.targets.rotation[axis] - drone.rotation[axis]),
            )) > 0.002)
            const gimbalRotationPending = ['x', 'y', 'z'].some(axis => Math.abs(Math.atan2(
                Math.sin(runtime.targets.cameraGimbalRotation[axis] - cameraGimbal.rotation[axis]),
                Math.cos(runtime.targets.cameraGimbalRotation[axis] - cameraGimbal.rotation[axis]),
            )) > 0.002)
            const droneScalePending = Math.abs(runtime.targets.droneScale - droneScale) > 0.002
            const zoomPending = Math.abs(runtime.targets.zoom - zoom) > 0.002

            try {
                inspectionGroup.visible = true
                renderer.render(scene, camera)
                runtime.hasRendered = true
                if (routeAnimationActive
                    || droneRotationPending
                    || gimbalRotationPending
                    || droneScalePending
                    || zoomPending
                    || propellers.length > 0) {
                    requestRender(false)
                }
            }
            catch {
                renderingFailed = true
                disposeInput?.()
                setRendererUnavailable(true)
            }
        }

        runtime = {
            camera,
            cameraGimbal,
            cameraLens,
            departureMarker,
            departureMarkerMaterial,
            groundViewFootprint,
            groundViewFootprintMaterial,
            groundViewBeam,
            groundViewBeamMaterial,
            drone,
            droneBaseScale: droneVisual.scale.x,
            droneVisual,
            droneSizeMode: 'enlarged',
            groundContactShadow,
            propellers,
            heightLabel,
            pitchLabel,
            yawLabel,
            distanceLabel,
            groundDistanceLabel,
            labels,
            undersideLabels,
            inspectionGroup,
            renderer,
            hasRendered: false,
            scene,
            requestRender,
            refreshBrand,
            replayPathProjection: null,
            routeAnimation: null,
            successColor: heightColor,
            groundPlane,
            groundFrame,
            mapSideLabels: createCameraAdjustmentMapSideLabels(
                canvas.ownerDocument,
                EMPTY_PROVIDER_LABELS,
                EMPTY_PLACE_LABELS,
                requestRender,
            ),
            groundSides,
            groundBevel,
            groundImage,
            routeDirectionArrows,
            ground: null,
            groundCacheHeights: null,
            mapPreview: null,
            mapPreviewRenderedRevision: -1,
            mapGround: null,
            simulationGroundRoute: null,
            mapRevision: 0,
            mapViewKey: null,
            mapRequestedViewKey: null,
            lastInteractiveGroundTime: -Infinity,
            interactiveGroundTimer: null,
            refreshInteractiveGround: null,
            targets: {
                cameraGimbalRotation: new Vector3(0, 0, 0),
                cameraPosition: new Vector3(),
                droneScale: droneVisual.scale.x,
                rotation: new Vector3(0, -Math.PI / 2, 0),
                zoom: camera.zoom,
            },
            updateCameraGuides,
            lines: {
                departureAxisLine, groundDistanceLine, heightLine, pitchArc, pitchReference,
                routeAxisLine, sightLine, yawArc,
            },
            secondaryCameraGuides: [
                departureAxisLine, yawArc, pitchArc, pitchReference, groundDistanceLine, heightLine,
            ],
        }
        /** Start the ten-second route preview from the current camera settings. */
        runtime.startRouteAnimation = () => {
            runtime.cancelRouteAnimation?.()
            const replayMode = globalThis.__?.ui?.replay
            const replaySampler = replayMode?.sampler
            const animation = createRouteAnimation(runtime, view.performance.now(), replaySampler)
            if (!animation) {
                return false
            }
            runtime.routeAnimation = animation
            requestRender(true)
            return true
        }
        /** Restore the current camera pose if a setting changes during the route preview. */
        runtime.cancelRouteAnimation = () => {
            const animation = runtime.routeAnimation
            if (!animation) {
                return
            }
            runtime.routeAnimation = null
            runtime.targets.cameraPosition.copy(animation.startCameraPosition)
            runtime.targets.rotation.copy(animation.startDroneRotation)
            runtime.targets.cameraGimbalRotation.copy(animation.startCameraGimbalRotation)
            runtime.departureMarker.position.copy(animation.startTargetPosition)
            requestRender(true)
        }
        groundPlane.add(runtime.mapSideLabels.group)
        _runtime.current = runtime
        /** Run a menu request only for this preview's widget instance. */
        const handleRouteSimulation = event => {
            if (event.detail?.targetId === CAMERA_CUBE_WIDGET && _runtime.current === runtime) {
                runtime.startRouteAnimation()
            }
        }
        const publishDroneSizeMode = () => {
            view.dispatchEvent(new CustomEvent(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, {
                detail: {action: 'state', mode: runtime.droneSizeMode, targetId: CAMERA_CUBE_WIDGET},
            }))
        }
        const handleDroneSizeMode = event => {
            const detail = event.detail
            if (detail?.targetId !== CAMERA_CUBE_WIDGET || _runtime.current !== runtime) {
                return
            }

            if (detail.action === 'set') {
                runtime.droneSizeMode = detail.mode === 'real' ? 'real' : 'enlarged'
                runtime.targets.droneScale = runtime.droneSizeMode === 'real'
                    ? runtime.droneBaseScale / CAMERA_ADJUSTMENT_DRONE_REAL_SIZE_SCALE_RATIO
                    : runtime.droneBaseScale
                requestRender()
            }

            if (detail.action === 'get' || detail.action === 'set') {
                publishDroneSizeMode()
            }
        }
        view.addEventListener(CAMERA_ADJUSTMENT_SIMULATION_EVENT, handleRouteSimulation)
        view.addEventListener(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, handleDroneSizeMode)
        disposeInput = bindCameraAdjustmentInput({
            canvas,
            runtime,
            widgetId: CAMERA_CUBE_WIDGET,
            onCameraChange: updates => _onCameraChange.current?.(updates),
            onInteractionStart: () => _onInteractionStart.current?.(),
            onInteractionEnd: () => _onInteractionEnd.current?.(),
        })

        const themeObserver = typeof MutationObserver === 'function' ? new MutationObserver(refreshBrand) : null
        themeObserver?.observe(themeRoot, {attributes: true, attributeFilter: ['class', 'data-brand-color']})
        if (typeof IntersectionObserver === 'function') {
            intersectionObserver = new IntersectionObserver(entries => {
                canvasInView = entries.some(entry => entry.target === canvas && entry.isIntersecting)
                if (canvasInView) {
                    lastAnimationTimestamp = null
                    requestRender(true)
                }
            })
            intersectionObserver.observe(canvas)
        }

        /** Resume demand rendering when the browser tab becomes visible again. */
        const handleDocumentVisibilityChange = () => {
            if (!document.hidden) {
                lastAnimationTimestamp = null
                lastRenderTimestamp = -Infinity
                requestRender(true)
            }
        }
        document.addEventListener('visibilitychange', handleDocumentVisibilityChange)

        const handleResize = () => requestRender(true)
        if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(() => requestRender(true))
            resizeObserver.observe(canvas)
            if (widget) {
                resizeObserver.observe(widget)
            }
        }
        else {
            window.addEventListener('resize', handleResize)
        }

        /** Stop rendering if the browser revokes this temporary WebGL context. */
        const handleContextLost = event => {
            event.preventDefault()
            renderingFailed = true
            disposeInput()
            if (animationFrame !== null) {
                window.cancelAnimationFrame(animationFrame)
                animationFrame = null
            }
            setRendererUnavailable(true)
        }
        canvas.addEventListener('webglcontextlost', handleContextLost, false)
        requestRender(true)

        return () => {
            renderingFailed = true
            disposeInput()
            if (animationFrame !== null) {
                window.cancelAnimationFrame(animationFrame)
            }
            resizeObserver?.disconnect()
            intersectionObserver?.disconnect()
            themeObserver?.disconnect()
            document.removeEventListener('visibilitychange', handleDocumentVisibilityChange)
            view.removeEventListener(CAMERA_ADJUSTMENT_SIMULATION_EVENT, handleRouteSimulation)
            view.removeEventListener(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, handleDroneSizeMode)
            if (!resizeObserver) {
                window.removeEventListener('resize', handleResize)
            }
            canvas.removeEventListener('webglcontextlost', handleContextLost, false)
            _runtime.current = null
            runtime.mapPreview?.dispose()
            runtime.mapSideLabels.dispose()
            disposeSceneResources(scene)
            renderer.dispose()
            renderer.forceContextLoss?.()
        }
    }, [])

    useEffect(() => {
        const runtime = _runtime.current
        const scene = lgs.scene ?? lgs.viewer?.scene
        const globe = scene?.globe
        if (!runtime || !globe) {
            if (preparation) {
                notifyReplayPreparationMapStartSettled()
            }
            return undefined
        }

        const cameraHeightAboveGround = resolveCameraHeightAboveGround(
            cameraSettings,
            heightAboveGround,
            runtime.ground,
        )
        const footprint = groundFootprintForPose(cameraHeightAboveGround, pitchDegrees, yawDegrees)
        const mapViewKey = JSON.stringify([
            guide?.anchor?.longitude,
            guide?.anchor?.latitude,
            guide?.axisHeading,
            footprint.span,
            footprint.centerX,
            footprint.centerZ,
            previewBase3d?.id ?? null,
            // The live tileset can appear after its layer definition is already selected.
            activeBase3dId,
        ])
        const route = projectGroundRoute(guide, globe.ellipsoid, footprint)
        const simulationRouteWindowMeters = guide
            ? finiteNumber(
                guide.routePreparationWindowMeters,
                finiteNumber(
                    guide.routeMaxWindowMeters,
                    finiteNumber(guide.routeWindowMeters, GROUND_PLANE_SIZE),
                ) * CAMERA_ROUTE_SIMULATION_PATH_FRACTION,
            )
            : 0
        // Keep the drone run on the same first-quarter route shown by the preparation trace.
        const simulationRoute = guide
            ? projectGroundRoute({
                anchor: guide.anchor,
                axisHeading: guide.axisHeading,
                routeSourceSections: guide.routeSourceSections,
                routeSourcePoints: guide.routeSourcePoints,
                routeWindowMeters: simulationRouteWindowMeters,
            }, globe.ellipsoid, footprint)
            : null
        runtime.groundRoute = route
        runtime.simulationGroundRoute = simulationRoute ?? route
        runtime.replayPathProjection = {journey, guide, ellipsoid: globe.ellipsoid, footprint}
        let revision = 0
        let active = true
        let refinementTimer = null

        /** Upload only Cesium captures that belong to the current ground footprint. */
        const applyImage = (mapScene, mapRevision) => {
            if (_runtime.current !== runtime || mapRevision !== runtime.mapRevision) {
                return
            }
            try {
                updateGroundImage(
                    mapScene,
                    runtime.groundImage,
                    runtime.mapGround,
                    runtime.groundPlane.geometry,
                    runtime.groundBevel,
                )
                runtime.requestRender()
            }
            catch (error) {
                console.error('Unable to project imagery tiles onto the camera-adjustment terrain', error)
                runtime.requestRender()
            }
        }

        /** Invalidate pending image callbacks as soon as the footprint changes. */
        const activateGroundMapView = () => {
            if (runtime.mapViewKey === mapViewKey) {
                return
            }
            runtime.mapViewKey = mapViewKey
            runtime.mapRevision += 1
            runtime.mapGround = null
        }

        /** Capture the active providers in a second Cesium view for the latest footprint. */
        const requestGroundMap = () => {
            activateGroundMapView()
            if (runtime.mapRequestedViewKey === mapViewKey) {
                if (runtime.mapPreview
                    && runtime.ground?.heights?.length
                    && !runtime.mapGround?.heights?.length) {
                    runtime.mapGround = {
                        ...runtime.ground,
                        positions: runtime.mapGround?.positions ?? groundTerrainPositions(
                            globe, guide, footprint, GROUND_RELIEF_SEGMENTS,
                        ),
                    }
                    const mapUpdated = runtime.mapPreview.update(
                        runtime.mapGround,
                        footprint.span,
                        guide?.axisHeading ?? 0,
                        runtime.mapRevision,
                        previewBase3d ? [previewBase3d] : [],
                        lgs.base3dTileset ?? null,
                    )
                    if (!mapUpdated) {
                        runtime.mapPreviewUnavailable = true
                    }
                }
                if (preparation && (
                    runtime.mapPreviewUnavailable
                    || runtime.mapPreviewRenderedRevision === runtime.mapRevision
                )) {
                    notifyReplayPreparationMapStartSettled()
                }
                return
            }
            const mapPositions = groundTerrainPositions(
                globe, guide, footprint, GROUND_RELIEF_SEGMENTS,
            )
            if (!mapPositions.length) {
                if (preparation) {
                    notifyReplayPreparationMapStartSettled()
                }
                return
            }
            runtime.mapGround = {
                ...runtime.ground,
                ellipsoid: runtime.ground?.ellipsoid ?? globe.ellipsoid,
                positions: mapPositions,
            }
            if (!runtime.mapPreview && !runtime.mapPreviewUnavailable) {
                try {
                    runtime.mapPreview = createCameraAdjustmentMap(
                        _canvas.current.ownerDocument,
                        scene,
                        (mapScene, mapRevision) => applyImage(mapScene, mapRevision),
                        () => {
                            if (_runtime.current !== runtime) {
                                return
                            }
                            runtime.mapPreviewUnavailable = true
                            runtime.requestRender()
                            if (_preparation.current) {
                                notifyReplayPreparationMapStartSettled()
                            }
                        },
                        mapRevision => {
                            if (_runtime.current !== runtime || mapRevision !== runtime.mapRevision) {
                                return
                            }
                            runtime.mapPreviewRenderedRevision = mapRevision
                            if (_preparation.current) {
                                notifyReplayPreparationMapStartSettled()
                            }
                        },
                        _previewWeatherSettings.current,
                    )
                }
                catch (error) {
                    runtime.mapPreviewUnavailable = true
                    console.warn('Unable to create the camera-adjustment map preview', error)
                }
            }
            runtime.mapRequestedViewKey = mapViewKey
            const mapUpdated = runtime.mapPreview?.update(
                runtime.mapGround,
                footprint.span,
                guide?.axisHeading ?? 0,
                runtime.mapRevision,
                previewBase3d ? [previewBase3d] : [],
                lgs.base3dTileset ?? null,
            )
            if (!mapUpdated) {
                runtime.mapPreviewUnavailable = true
                if (preparation) {
                    notifyReplayPreparationMapStartSettled()
                }
            }
        }

        /** Apply a cached or refined height grid while keeping the preview visible. */
        const applyGroundSample = (heights, positions) => {
            if (!active || _runtime.current !== runtime || !positions.length) {
                return
            }

            applyGroundRelief(runtime.groundPlane, heights, footprint)
            const geometry = runtime.groundPlane.geometry
            const baseHeight = Math.min(...geometry.userData.reliefGrid.heights)
            const sideBaseHeight = baseHeight - CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH
            runtime.groundFrame.position.set(
                footprint.centerX,
                sideBaseHeight - GROUND_FRAME_DEPTH / 2 - GROUND_FRAME_BEVEL,
                footprint.centerZ,
            )
            updateGroundSides(runtime.groundSides, runtime.groundBevel, geometry, sideBaseHeight)
            runtime.mapSideLabels.setSideBaseHeight(sideBaseHeight, geometry)
            runtime.groundRoute = route
            runtime.ground = {heights, positions, ellipsoid: globe.ellipsoid}
            requestGroundMap()
            runtime.requestRender()
            setGroundReliefRevision(value => value + 1)
        }

        /** Read a compact terrain grid and update the diagram at rotor cadence. */
        const refreshInteractiveGround = () => {
            if (!active || _runtime.current !== runtime) {
                return
            }
            const {heights, positions} = sampleCachedGroundTerrain(globe, guide, footprint)
            if (!positions.length) {
                return
            }
            applyGroundSample(
                interpolateGroundHeights(heights, GROUND_INTERACTIVE_RELIEF_SEGMENTS),
                positions,
            )
            runtime.groundCacheHeights = heights
        }

        /** Coalesce terrain reads while using the latest camera pose when the timer fires. */
        const scheduleInteractiveGround = () => {
            const now = window.performance?.now?.() ?? Date.now()
            const elapsed = now - runtime.lastInteractiveGroundTime
            const delay = Math.max(0, DRONE_RENDER_INTERVAL_MS - elapsed)
            if (delay === 0) {
                runtime.lastInteractiveGroundTime = now
                refreshInteractiveGround()
                return
            }
            if (runtime.interactiveGroundTimer === null) {
                runtime.interactiveGroundTimer = window.setTimeout(() => {
                    runtime.interactiveGroundTimer = null
                    runtime.lastInteractiveGroundTime = window.performance?.now?.() ?? Date.now()
                    runtime.refreshInteractiveGround?.()
                }, delay)
            }
        }
        runtime.refreshInteractiveGround = refreshInteractiveGround
        activateGroundMapView()
        if (preparation) {
            requestGroundMap()
        }
        scheduleInteractiveGround()

        /** Refine terrain and imagery once the camera pose has settled. */
        const refreshTerrain = () => {
            const request = ++revision
            void sampleGroundTerrain(
                globe, globe.terrainProvider, guide, footprint, runtime.groundCacheHeights,
                (heights, positions) => {
                    if (active && revision === request && _runtime.current === runtime) {
                        applyGroundSample(heights, positions)
                    }
                },
                runtime.mapGround?.positions,
            )
        }

        const scheduleTerrainRefresh = () => {
            window.clearTimeout(refinementTimer)
            refinementTimer = window.setTimeout(() => {
                refinementTimer = null
                refreshTerrain()
            }, GROUND_REFRESH_DELAY_MS)
        }

        const removeTiles = globe.tileLoadProgressEvent?.addEventListener(count => {
            if (count === 0) {
                runtime.groundCacheHeights = null
                scheduleInteractiveGround()
                scheduleTerrainRefresh()
            }
        })
        const removeProvider = globe.terrainProviderChanged?.addEventListener(() => {
            runtime.groundCacheHeights = null
            scheduleInteractiveGround()
            scheduleTerrainRefresh()
        })
        scheduleTerrainRefresh()
        return () => {
            active = false
            revision += 1
            window.clearTimeout(refinementTimer)
            removeProvider?.()
            removeTiles?.()
        }
    }, [activeBase3dId, cameraSettings, guide, heightAboveGround, journey, pitchDegrees, preparation, previewBase3d, yawDegrees])

    useEffect(() => {
        const runtime = _runtime.current
        if (!runtime) {
            return undefined
        }

        return () => {
            if (runtime.interactiveGroundTimer !== null) {
                window.clearTimeout(runtime.interactiveGroundTimer)
                runtime.interactiveGroundTimer = null
            }
            runtime.refreshInteractiveGround = null
        }
    }, [])

    useEffect(() => {
        const runtime = _runtime.current
        if (!runtime) {
            return
        }

        const canvas = _canvas.current
        if (canvas) {
            runtime.refreshBrand()
        }
        const traceColor = resolveColor(
            routeFillColor,
            canvas ? readThemeColor(canvas, '--wa-color-success') : runtime.successColor,
        )
        runtime.routeDirectionArrows.traverse(element => element.material?.color?.set(traceColor))

        /** Reposition the drone immediately when an input changes its Replay altitude. */
        const updateCameraPose = (nextSettings = cameraSettings) => {
            const settings = nextSettings ?? cameraSettings
            const resolvedSettings = {
                cameraAngle: finiteNumber(settings?.cameraAngle, yawDegrees),
                altitudeMode: settings?.altitudeMode,
                altitude: finiteNumber(settings?.altitude, heightAboveGround ?? 1200),
                pitch: finiteNumber(settings?.pitch, pitchDegrees),
            }
            const previousSettings = runtime.cameraSettings
            const settingsChanged = previousSettings && (
                previousSettings.cameraAngle !== resolvedSettings.cameraAngle
                || previousSettings.altitudeMode !== resolvedSettings.altitudeMode
                || previousSettings.altitude !== resolvedSettings.altitude
                || previousSettings.pitch !== resolvedSettings.pitch
            )
            if (settingsChanged) {
                runtime.cancelRouteAnimation?.()
            }
            if (runtime.routeAnimation) {
                // Terrain and passive UI refreshes must not reset the precomputed route pose.
                return
            }

            const cameraHeightAboveGround = resolveCameraHeightAboveGround(
                settings,
                heightAboveGround,
                runtime.ground,
            )
            const heightMeters = Math.max(0.1, finiteNumber(cameraHeightAboveGround, 1))
            const yaw = clamp(resolvedSettings.cameraAngle, -180, 180)
            const pitch = resolvedSettings.pitch
            const pitchMagnitude = clamp(Math.abs(finiteNumber(pitch, -45)), 5, 89)
            const roll = clamp(finiteNumber(rollDegrees, 0), -180, 180)
            runtime.cameraSettings = resolvedSettings
            runtime.pitchDegrees = finiteNumber(pitch, runtime.cameraSettings.pitch)
            const pitchRadians = MathUtils.degToRad(pitchMagnitude)
            const yawRadians = MathUtils.degToRad(yaw)
            const displayedHeight = getDiagramHeight(heightMeters)
            const horizontalDistance = displayedHeight / Math.tan(pitchRadians)
            const extentScale = Math.min(
                1,
                CAMERA_DIAGRAM_EXTENT_MAX / Math.max(displayedHeight, horizontalDistance, 1),
            )
            const scaledHeight = displayedHeight * extentScale
            const scaledHorizontalDistance = horizontalDistance * extentScale
            const cameraPosition = positionAtReplayYaw(yawRadians, scaledHorizontalDistance, scaledHeight)
            const groundGeometry = runtime.groundPlane.geometry
            const droneGroundHeight = readGroundHeight(groundGeometry, cameraPosition.x, cameraPosition.z)
            cameraPosition.y += droneGroundHeight
            const markerSurfaceHeight = departureMarkerSurfaceHeight(groundGeometry, 0, 0)
            runtime.departureMarker.position.set(
                0,
                markerSurfaceHeight + DEPARTURE_MARKER_CLEARANCE,
                0,
            )
            const sightTarget = runtime.departureMarker.position.clone()
            const sightPitch = Math.atan2(cameraPosition.y - sightTarget.y, scaledHorizontalDistance)
            const yawRadius = clamp(scaledHorizontalDistance * 0.28, 0.12, 0.36)
            const segmentCount = Math.max(4, Math.ceil(Math.abs(yaw) / 8))

            updateGroundTrace(runtime.lines.routeAxisLine, groundGeometry, traceColor)
            updateGroundDirectionArrows(runtime.routeDirectionArrows, groundGeometry, runtime.groundRoute)
            const {bodyYaw, cameraGimbalYaw} = resolveDroneCameraOrientation(yawRadians)
            const targetRoll = MathUtils.degToRad(roll)
            runtime.targets.cameraPosition.copy(cameraPosition)
            runtime.targets.rotation.set(0, bodyYaw, 0)
            runtime.targets.cameraGimbalRotation.set(sightPitch, cameraGimbalYaw, targetRoll)
            runtime.distanceScale = heightMeters / scaledHeight
            runtime.unitSystem = unitSystem
            runtime.heightAvailable = Number.isFinite(cameraHeightAboveGround)
            runtime.updateCameraGuides()
            const yawArcPoints = createYawArcPoints(yawRadius, yawRadians, segmentCount, groundGeometry)
            updateLine(runtime.lines.yawArc, yawArcPoints)
            const departureAxisPoints = createDepartureDirectionAxisPoints(yawRadius + 0.12, groundGeometry)
            updateLine(runtime.lines.departureAxisLine, departureAxisPoints)

            runtime.yawLabel.userData.updateValue(`${Math.round(yaw)}°`)
            runtime.yawLabel.position.copy(yawArcPoints[Math.floor(yawArcPoints.length / 2)])
            runtime.yawLabel.position.y += 0.025
            runtime.requestRender()
        }
        runtime.updateCameraPose = updateCameraPose
        updateCameraPose(cameraSettings)

        return () => {
            if (runtime.updateCameraPose === updateCameraPose) {
                runtime.updateCameraPose = null
            }
        }
    }, [cameraSettings, groundReliefRevision, heightAboveGround, pitchDegrees, rollDegrees, routeFillColor, unitSystem, yawDegrees])

    useEffect(() => {
        _runtime.current?.mapSideLabels.update(providerLabels, placeLabels)
    }, [placeLabels, providerLabels])

    return (
        <Widget
            isVisible={isVisible}
            config={CAMERA_CUBE_CONFIG}
            childRef={childRef}
            containerClassName={`camera-adjustment-cube-widget-container${previewVisible ? '' : ' is-preview-hidden'}`}
            className={`camera-adjustment-cube-widget-shell${previewVisible ? '' : ' is-preview-hidden'}`}
            overlay={(
                <canvas
                    ref={_canvas}
                    className="camera-adjustment-cube-canvas"
                    style={{visibility: rendererUnavailable || isCollapsed || !previewVisible ? 'hidden' : 'visible'}}
                    role="img"
                    aria-label={`Drone view. Double-click the drone to toggle between its current enlarged size and real size. Left drag inspects the preview, the wheel zooms the preview except over the drone where it zooms the map, Ctrl+wheel rotates yaw, right drag changes camera height, middle drag or Ctrl+right drag changes pitch, Alt+wheel changes pitch, Cmd+wheel changes camera height, and Shift+drag moves the widget. Height ${formattedHeight}, yaw ${Math.round(finiteNumber(yawDegrees, 0))} degrees relative to the trace, pitch ${Math.round(finiteNumber(pitchDegrees, 0))} degrees, roll ${Math.round(finiteNumber(rollDegrees, 0))} degrees`}
                />
            )}
        >
            <WaCard
                ref={_panel}
                appearance="plain"
                className="camera-adjustment-cube-panel"
                aria-label="3D camera orientation"
                role="group"
                style={{
                    width: '100%',
                    height: '100%',
                    maxWidth: '100%',
                    minWidth: 0,
                    minHeight: 0,
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    boxShadow: 'none',
                    boxSizing: 'border-box',
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    // Set Web Awesome's internal card spacing for this compact on-map panel.
                    '--spacing': 'var(--lgs-gutter-xs)',
                }}
            >
                <div className="camera-adjustment-cube-drag-handle" aria-hidden="true"/>
                {rendererUnavailable && (
                    <div className="camera-adjustment-cube-fallback" role="status">
                        3D preview unavailable
                    </div>
                )}
            </WaCard>
        </Widget>
    )
}
