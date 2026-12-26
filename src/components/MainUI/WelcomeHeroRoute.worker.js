/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WelcomeHeroRoute.worker.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-13
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import * as THREE from 'three'
import {Line2} from 'three/addons/lines/Line2.js'
import {LineGeometry} from 'three/addons/lines/LineGeometry.js'
import {LineMaterial} from 'three/addons/lines/LineMaterial.js'
import {
    getWelcomeRoutePoiScale,
    WELCOME_ROUTE_CAMERA_DISTANCE,
} from './welcomeHeroRouteProjection'

const ROUTE_DURATION = 13_000
const ROUTE_CYCLE_FADE_DURATION = 180
const ROUTE_CYCLE_MIN_TRACE_OPACITY = 0.72
const ROUTE_CYCLE_END_HOLD_DURATION = 50
const ROUTE_EDGE_OVERSHOOT_PX = 16
const ROUTE_EDGE_INSET_PX = 32
const ROUTE_BASE_ROTATION_X = 0.42
const ROUTE_BASE_ROTATION_Y = -0.62
const ROUTE_BASE_ROTATION_Z = 0.06
const ROUTE_PATH_SAMPLE_COUNT = 260
const TRAIL_PATH_SAMPLE_COUNT = 320
const ROUTE_TURNS = 2
const TRAIL_DURATION = 2_200
const TRAIL_LEAD_DURATION = 1_150
const ROUTE_DASH_SIZE = 0.16
const ROUTE_GAP_SIZE = 0.12
const ROUTE_LINE_WIDTH = 2.4
const NEON_OUTER_RADIUS = 0.09
const NEON_MIDDLE_RADIUS = 0.046
const NEON_CORE_RADIUS = 0.018
const ROUTE_EDGE_FADE_LENGTH = 0.14
const ROUTE_HEAD_MIN_OPACITY = 0.24
const ROUTE_LINE_OPACITY = 0.96
const ROUTE_SHAPE_STRETCH = 0.16
const ROUTE_SHAPE_SQUEEZE = 0.09
const ROUTE_SHAPE_CYCLE = 5_800
const MAX_PIXEL_RATIO = 1.35
const POI_PROGRESS = [0.25, 0.5, 0.75]
const POI_REVEAL_LEAD = 0.04
const POI_DISPLAY_DURATION = 3_000
const POI_PROJECTION_INTERVAL = 1000 / 30

const GLOW_VERTEX_SHADER = `
    attribute float aAlpha;
    uniform float uSize;
    varying float vAlpha;

    void main() {
        vAlpha = aAlpha;
        vec4 modelViewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * (300.0 / max(1.0, -modelViewPosition.z));
        gl_Position = projectionMatrix * modelViewPosition;
    }
`

const GLOW_FRAGMENT_SHADER = `
    precision mediump float;
    uniform vec3 uColor;
    uniform float uOpacity;
    varying float vAlpha;

    void main() {
        vec2 centeredPoint = gl_PointCoord - 0.5;
        float distanceFromCenter = length(centeredPoint);
        float softEdge = 1.0 - smoothstep(0.08, 0.5, distanceFromCenter);
        float brightCore = 1.0 - smoothstep(0.0, 0.18, distanceFromCenter);
        float alpha = vAlpha * (softEdge * 0.82 + brightCore * 0.36) * uOpacity;

        if (alpha <= 0.005) discard;
        gl_FragColor = vec4(uColor, alpha);
    }
`

const NEON_VERTEX_SHADER = `
    varying float vRouteProgress;

    void main() {
        vRouteProgress = uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`

const NEON_FRAGMENT_SHADER = `
    precision mediump float;
    uniform vec3 uBaseColor;
    uniform vec3 uGlowColor;
    uniform float uGlowMix;
    uniform float uOpacity;
    uniform float uCycleOpacity;
    uniform float uPastSpan;
    uniform float uFutureSpan;
    uniform float uProgress;
    varying float vRouteProgress;

    void main() {
        float offset = vRouteProgress - uProgress;
        float span = offset < 0.0 ? uPastSpan : uFutureSpan;
        float distanceFromMarker = abs(offset) / max(span, 0.0001);
        float normalizedFade = clamp(1.0 - distanceFromMarker, 0.0, 1.0);
        float fade = smoothstep(0.0, 1.0, normalizedFade);
        float colorFade = smoothstep(0.0, 1.0, normalizedFade) * uGlowMix;
        vec3 color = mix(uBaseColor, uGlowColor, colorFade);
        float alpha = fade * uOpacity * uCycleOpacity;

        if (alpha <= 0.004) discard;
        gl_FragColor = vec4(color, alpha);
    }
`

const randomBetween = (minimum, maximum) => minimum + Math.random() * (maximum - minimum)

const toColor = ({r, g, b}) => new THREE.Color(r, g, b)

const createNeonMaterial = (baseColor, glowColor, opacity, glowMix) => new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fragmentShader: NEON_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    toneMapped: false,
    transparent: true,
    uniforms: {
        uBaseColor: {value: toColor(baseColor)},
        uCycleOpacity: {value: 1},
        uFutureSpan: {value: TRAIL_LEAD_DURATION / ROUTE_DURATION},
        uGlowColor: {value: toColor(glowColor)},
        uGlowMix: {value: glowMix},
        uOpacity: {value: opacity},
        uPastSpan: {value: TRAIL_DURATION / ROUTE_DURATION},
        uProgress: {value: 0},
    },
    vertexShader: NEON_VERTEX_SHADER,
})

const createGlowMaterial = (color) => new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fragmentShader: GLOW_FRAGMENT_SHADER,
    transparent: true,
    uniforms: {
        uColor: {value: toColor(color)},
        uOpacity: {value: 1},
        uSize: {value: 1.55},
    },
    vertexShader: GLOW_VERTEX_SHADER,
})

const getNormal = (direction) => {
    const normal = new THREE.Vector3(-direction.y, direction.x, 0)
    if (normal.lengthSq() < 0.001) normal.set(0, 1, 0)
    return normal.normalize()
}

/**
 * Projects a canvas-edge point into route-local coordinates with the requested inset.
 *
 * @param {string} edge - Canvas edge used by the route endpoint.
 * @param {number} depth - World-space Z position for the endpoint.
 * @returns {THREE.Vector3} Route-local endpoint at or just inside the canvas edge.
 */
const getScreenEdgePoint = (edge, depth) => {
    const width = Math.max(1, viewportWidth)
    const height = Math.max(1, viewportHeight)
    const edgeOffset = fitRouteInsideCanvas ? -ROUTE_EDGE_INSET_PX : ROUTE_EDGE_OVERSHOOT_PX
    const horizontalOffset = edgeOffset * 2 / width
    const verticalOffset = edgeOffset * 2 / height
    const ndcX = edge === 'left'
        ? -1 - horizontalOffset
        : edge === 'right'
            ? 1 + horizontalOffset
            : randomBetween(-0.62, 0.62)
    const ndcY = edge === 'top'
        ? 1 + verticalOffset
        : edge === 'bottom'
            ? -1 - verticalOffset
            : randomBetween(-0.62, 0.62)
    const raycaster = new THREE.Raycaster()
    camera.updateMatrixWorld(true)
    sceneRoot.updateMatrixWorld(true)
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera)
    const distance = (camera.position.z - depth) / -raycaster.ray.direction.z
    const worldPoint = raycaster.ray.at(distance, new THREE.Vector3())

    return sceneRoot.worldToLocal(worldPoint)
}

/**
 * Creates a route with entry and exit points attached to different canvas edges.
 *
 * @param {{r: number, g: number, b: number}} routeColor - Current route color.
 * @param {{r: number, g: number, b: number}} glowColor - Current route glow color.
 * @param {{previousExitEdge?: string|null, entryEdge?: string|null, exitEdge?: string|null}} [edgeOptions] - Edge constraints for this route.
 * @returns {object} Route geometry, materials, and edge metadata.
 */
const createRoute = (routeColor, glowColor, {previousExitEdge = null, entryEdge: requestedEntryEdge = null, exitEdge: requestedExitEdge = null} = {}) => {
    const edges = ['left', 'right', 'top', 'bottom']
    const availableEntryEdges = edges.filter(edge => edge !== previousExitEdge)
    const entryEdge = requestedEntryEdge ?? availableEntryEdges[Math.floor(Math.random() * availableEntryEdges.length)]
    const availableExitEdges = edges.filter(edge => edge !== entryEdge)
    const exitEdge = requestedExitEdge ?? availableExitEdges[Math.floor(Math.random() * availableExitEdges.length)]
    const entryPoint = getScreenEdgePoint(entryEdge, randomBetween(2.25, 3.25))
    const exitPoint = getScreenEdgePoint(exitEdge, randomBetween(-4.2, -2.65))
    const center = new THREE.Vector3(randomBetween(-0.45, 0.45), randomBetween(-0.25, 0.35), randomBetween(0.15, 0.55))
    const startAngle = randomBetween(0, Math.PI * 2)
    const direction = Math.random() < 0.5 ? -1 : 1
    const radiusX = randomBetween(2.25, 2.75)
    const radiusY = randomBetween(1.45, 1.9)
    const height = randomBetween(5.55, 6.25)
    const top = randomBetween(2.35, 2.9)
    const spiralPoints = Array.from({length: 66}, (_, index) => {
        const progress = index / 65
        const angle = startAngle + progress * Math.PI * 2 * ROUTE_TURNS * direction
        return new THREE.Vector3(
            center.x + Math.cos(angle) * (0.18 + progress * radiusX),
            center.y + Math.sin(angle) * (0.12 + progress * radiusY),
            center.z + top - progress * height + Math.sin(angle * 0.5) * 0.24,
        )
    })
    const startTangent = new THREE.Vector3().subVectors(spiralPoints[1], spiralPoints[0]).normalize()
    const endTangent = new THREE.Vector3().subVectors(spiralPoints.at(-1), spiralPoints.at(-2)).normalize()
    const entryApproach = spiralPoints[0].clone().sub(startTangent.clone().multiplyScalar(randomBetween(0.78, 1.12)))
    const entryDirection = new THREE.Vector3().subVectors(entryApproach, entryPoint).normalize()
    const entryNormal = getNormal(entryDirection)
    const entryBend = entryPoint.clone().lerp(entryApproach, randomBetween(0.34, 0.52)).add(entryNormal.clone().multiplyScalar(randomBetween(0.95, 1.4)))
    const entrySway = entryPoint.clone().lerp(entryApproach, randomBetween(0.62, 0.74)).add(entryNormal.clone().multiplyScalar(randomBetween(-0.55, -0.85)))
    const exitDeparture = spiralPoints.at(-1).clone().add(endTangent.clone().multiplyScalar(randomBetween(0.82, 1.18)))
    const exitDirection = new THREE.Vector3().subVectors(exitPoint, exitDeparture).normalize()
    const exitNormal = getNormal(exitDirection)
    const exitBend = exitDeparture.clone().lerp(exitPoint, randomBetween(0.42, 0.62)).add(exitNormal.clone().multiplyScalar(randomBetween(-1.2, -0.65)))
    const exitSway = exitDeparture.clone().lerp(exitPoint, randomBetween(0.7, 0.8)).add(exitNormal.clone().multiplyScalar(randomBetween(0.45, 0.8)))
    const curve = new THREE.CatmullRomCurve3([
        entryPoint, entryBend, entrySway, entryApproach, ...spiralPoints,
        exitDeparture, exitBend, exitSway, exitPoint,
    ], false, 'centripetal', 0.28)
    const pathPoints = curve.getSpacedPoints(ROUTE_PATH_SAMPLE_COUNT)
    const positions = new Float32Array(pathPoints.length * 3)
    pathPoints.forEach((point, index) => {
        positions[index * 3] = point.x
        positions[index * 3 + 1] = point.y
        positions[index * 3 + 2] = point.z
    })
    const routeGeometry = new LineGeometry()
    routeGeometry.setPositions(positions)
    const routeMaterial = new LineMaterial({
        alphaToCoverage: true,
        color: toColor(routeColor),
        dashed: true,
        dashSize: ROUTE_DASH_SIZE,
        depthWrite: false,
        gapSize: ROUTE_GAP_SIZE,
        linewidth: ROUTE_LINE_WIDTH,
        opacity: ROUTE_LINE_OPACITY,
        transparent: true,
    })
    routeMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.uRouteLength = {value: curve.getLength()}
        shader.fragmentShader = shader.fragmentShader.replace('uniform float linewidth;', 'uniform float linewidth;\n\t\tuniform float uRouteLength;')
        shader.fragmentShader = shader.fragmentShader.replace(
            'float alpha = opacity;',
            `float routeProgress = clamp(vLineDistance / max(uRouteLength, 0.0001), 0.0, 1.0);
            float routeStartFade = smoothstep(0.0, ${ROUTE_EDGE_FADE_LENGTH}, routeProgress);
            float routeEndFade = smoothstep(0.0, ${ROUTE_EDGE_FADE_LENGTH}, 1.0 - routeProgress);
            float routeEdgeFade = min(routeStartFade, routeEndFade);
            float edgeOpacity = mix(${ROUTE_HEAD_MIN_OPACITY}, 1.0, routeEdgeFade);
            float alpha = opacity * edgeOpacity;`,
        )
    }
    routeMaterial.resolution.set(Math.max(1, viewportWidth), Math.max(1, viewportHeight))
    const routeLine = new Line2(routeGeometry, routeMaterial)
    routeLine.computeLineDistances()
    routeLine.frustumCulled = false
    routeLine.renderOrder = 4
    const neonMaterials = [
        createNeonMaterial(routeColor, glowColor, 0.1, 0.5),
        createNeonMaterial(routeColor, glowColor, 0.2, 0.78),
        createNeonMaterial(routeColor, glowColor, 0.72, 1),
    ]
    const meshes = [
        new THREE.Mesh(new THREE.TubeGeometry(curve, TRAIL_PATH_SAMPLE_COUNT, NEON_OUTER_RADIUS, 8, false), neonMaterials[0]),
        new THREE.Mesh(new THREE.TubeGeometry(curve, TRAIL_PATH_SAMPLE_COUNT, NEON_MIDDLE_RADIUS, 8, false), neonMaterials[1]),
        new THREE.Mesh(new THREE.TubeGeometry(curve, TRAIL_PATH_SAMPLE_COUNT, NEON_CORE_RADIUS, 6, false), neonMaterials[2]),
    ]
    meshes.forEach((mesh, index) => {
        mesh.frustumCulled = false
        mesh.renderOrder = index + 1
    })
    const markerGeometry = new THREE.BufferGeometry()
    markerGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3), 3))
    markerGeometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Float32Array([1]), 1))
    const markerMaterial = createGlowMaterial(glowColor, 1.55 * markerScale)
    const marker = new THREE.Points(markerGeometry, markerMaterial)
    marker.renderOrder = 5
    const group = new THREE.Group()
    group.add(...meshes, routeLine, marker)

    return {
        curve,
        group,
        marker,
        markerMaterial,
        neonMaterials,
        pathPoints,
        poiPositions: showPoiMarkers
            ? POI_PROGRESS.map(progress => curve.getPointAt(progress))
            : [],
        routeMaterial,
        entryEdge,
        exitEdge,
    }
}

let renderer
let camera
let scene
let sceneRoot
let route
let routeColor
let glowColor
let showPoiMarkers = true
let markerScale = 1
let fitRouteInsideCanvas = false
let reducedMotion = false
let visible = true
let animationFrame = null
let startedAt = null
let routeEndFrameRendered = false
let poiReached = POI_PROGRESS.map(() => false)
const poiHideTimers = POI_PROGRESS.map(() => null)
let viewportWidth = 0
let viewportHeight = 0
let lastPoiProjectionAt = -Infinity
const projectedPoiPosition = new THREE.Vector3()
const requestFrame = (callback) => globalThis.requestAnimationFrame?.(callback)
    ?? globalThis.setTimeout(() => callback(globalThis.performance.now()), 16)
const cancelFrame = (frame) => globalThis.cancelAnimationFrame?.(frame) ?? globalThis.clearTimeout(frame)

const clearPoiHideTimers = () => {
    POI_PROGRESS.forEach((_, index) => {
        if (poiHideTimers[index] !== null) {
            globalThis.clearTimeout(poiHideTimers[index])
            poiHideTimers[index] = null
        }
    })
}

const resetPoiVisibility = () => {
    if (!showPoiMarkers) {
        return
    }

    clearPoiHideTimers()
    poiReached = POI_PROGRESS.map(() => false)
    POI_PROGRESS.forEach((_, index) => self.postMessage({type: 'poi', index, revealed: false}))
}

/**
 * Updates the camera, renderer, and route endpoints for a viewport resize.
 *
 * @param {number} width - Canvas width in CSS pixels.
 * @param {number} height - Canvas height in CSS pixels.
 * @param {number} pixelRatio - Device pixel ratio requested by the host.
 * @returns {void}
 */
const resize = (width, height, pixelRatio) => {
    if (!renderer || !width || !height) return
    const sizeChanged = width !== viewportWidth || height !== viewportHeight
    const routeEdges = route && {entryEdge: route.entryEdge, exitEdge: route.exitEdge}
    viewportWidth = width
    viewportHeight = height
    renderer.setPixelRatio(Math.min(pixelRatio || 1, MAX_PIXEL_RATIO))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    route?.routeMaterial.resolution.set(width, height)
    const aspect = width / height
    const isMobile = width < 720
    const scale = isMobile ? Math.max(0.36, Math.min(0.5, aspect * 0.58)) : Math.max(0.54, Math.min(0.72, aspect * 0.46))
    sceneRoot.scale.set(scale, scale, scale)
    sceneRoot.position.x = isMobile ? 0 : 1.35
    sceneRoot.position.y = fitRouteInsideCanvas ? 0.05 : isMobile ? -1.5 : 0.05
    sceneRoot.rotation.set(ROUTE_BASE_ROTATION_X, ROUTE_BASE_ROTATION_Y, ROUTE_BASE_ROTATION_Z)
    sceneRoot.updateMatrixWorld(true)

    if (sizeChanged && routeEdges) {
        // Reproject both endpoints after the camera and scene scale change.
        rebuild(routeEdges, false)
    }
}

const projectPois = (timestamp) => {
    if (!showPoiMarkers || !route || !viewportWidth || !viewportHeight
        || timestamp - lastPoiProjectionAt < POI_PROJECTION_INTERVAL) {
        return
    }

    lastPoiProjectionAt = timestamp
    sceneRoot.updateMatrixWorld(true)

    const positions = route.poiPositions.map((position, index) => {
        projectedPoiPosition.copy(position)
        route.group.localToWorld(projectedPoiPosition)
        const depthScale = getWelcomeRoutePoiScale(camera.position.z - projectedPoiPosition.z)
        projectedPoiPosition.project(camera)
        const visible = projectedPoiPosition.z > -1
            && projectedPoiPosition.z < 1
            && projectedPoiPosition.x > -1.15
            && projectedPoiPosition.x < 1.15
            && projectedPoiPosition.y > -1.15
            && projectedPoiPosition.y < 1.15

        return {
            index,
            left: (projectedPoiPosition.x * 0.5 + 0.5) * viewportWidth,
            scale: depthScale,
            top: (-projectedPoiPosition.y * 0.5 + 0.5) * viewportHeight,
            visible,
        }
    })

    self.postMessage({type: 'poi-positions', positions})
}

/**
 * Replaces the active route and resets its route-point reveal state.
 *
 * @param {{previousExitEdge?: string, entryEdge?: string, exitEdge?: string}} [edgeOptions] - Edge constraints for the replacement route.
 * @returns {void}
 */
const rebuild = (edgeOptions = {}, resetPois = true) => {
    if (resetPois && showPoiMarkers) {
        clearPoiHideTimers()
        poiReached = POI_PROGRESS.map(() => false)
        POI_PROGRESS.forEach((_, index) => self.postMessage({type: 'poi', index, revealed: false}))
    }

    sceneRoot.updateMatrixWorld(true)
    const nextRoute = createRoute(routeColor, glowColor, edgeOptions)
    if (route) {
        sceneRoot.remove(route.group)
        route.group.traverse(object => {
            object.geometry?.dispose()
            const materials = Array.isArray(object.material) ? object.material : [object.material]
            materials.filter(Boolean).forEach(material => material.dispose())
        })
    }
    route = nextRoute
    sceneRoot.add(route.group)
}

const applyPalette = (nextRouteColor, nextGlowColor) => {
    routeColor = nextRouteColor
    glowColor = nextGlowColor

    if (!route) {
        return
    }

    route.routeMaterial.color.copy(toColor(routeColor))
    route.neonMaterials.forEach(material => {
        material.uniforms.uBaseColor.value.copy(toColor(routeColor))
        material.uniforms.uGlowColor.value.copy(toColor(glowColor))
    })
    route.markerMaterial.uniforms.uColor.value.copy(toColor(glowColor))
}

/**
 * Advances the active route cycle and renders its current frame.
 *
 * @param {number} timestamp - Animation-frame timestamp in milliseconds.
 * @returns {void}
 */
const render = (timestamp) => {
    if (!renderer || !route) return
    if (startedAt === null && timestamp > 0) startedAt = timestamp
    const elapsedSinceStart = startedAt === null || timestamp < startedAt ? 0 : timestamp - startedAt
    let elapsed = reducedMotion ? ROUTE_DURATION : elapsedSinceStart

    if (!reducedMotion && elapsedSinceStart >= ROUTE_DURATION) {
        if (routeEndFrameRendered) {
            const previousExitEdge = route.exitEdge
            // Match the endpoint projection transform at both ends of each animation cycle.
            sceneRoot.rotation.set(ROUTE_BASE_ROTATION_X, ROUTE_BASE_ROTATION_Y, ROUTE_BASE_ROTATION_Z)
            sceneRoot.updateMatrixWorld(true)
            rebuild({previousExitEdge})
            startedAt = timestamp
            routeEndFrameRendered = false
            elapsed = 0
        } else {
            routeEndFrameRendered = true
            elapsed = ROUTE_DURATION
        }
    }

    const progress = reducedMotion
        ? 1
        : Math.max(0, Math.min(1, elapsed / (ROUTE_DURATION - ROUTE_CYCLE_END_HOLD_DURATION)))
    const cycleFade = Math.max(0, Math.min(1, elapsed / ROUTE_CYCLE_FADE_DURATION, (ROUTE_DURATION - elapsed) / ROUTE_CYCLE_FADE_DURATION))
    const cycleOpacity = reducedMotion ? 1 : cycleFade
    const traceOpacity = ROUTE_CYCLE_MIN_TRACE_OPACITY + (1 - ROUTE_CYCLE_MIN_TRACE_OPACITY) * cycleOpacity
    if (showPoiMarkers) {
        POI_PROGRESS.forEach((poiProgress, index) => {
            if ((reducedMotion || progress >= Math.max(0, poiProgress - POI_REVEAL_LEAD)) && !poiReached[index]) {
                poiReached[index] = true
                self.postMessage({type: 'poi', index, revealed: true})
                poiHideTimers[index] = globalThis.setTimeout(() => {
                    poiHideTimers[index] = null
                    self.postMessage({type: 'poi', index, revealed: false})
                }, POI_DISPLAY_DURATION)
            }
        })
    }
    route.neonMaterials.forEach(material => {
        material.uniforms.uProgress.value = progress
        material.uniforms.uCycleOpacity.value = traceOpacity
    })
    route.routeMaterial.opacity = ROUTE_LINE_OPACITY * cycleOpacity
    route.markerMaterial.uniforms.uOpacity.value = traceOpacity
    route.curve.getPointAt(progress, route.marker.position)
    route.markerMaterial.uniforms.uSize.value = reducedMotion
        ? 1.55 * markerScale
        : (1.55 + Math.sin(timestamp * 0.008) * 0.1) * markerScale
    const routePhase = progress * Math.PI * 2
    sceneRoot.rotation.x = ROUTE_BASE_ROTATION_X + Math.sin(routePhase) * 0.18
    sceneRoot.rotation.y = ROUTE_BASE_ROTATION_Y * (0.5 + Math.cos(routePhase) * 0.5) + Math.sin(routePhase) * 0.68
    sceneRoot.rotation.z = ROUTE_BASE_ROTATION_Z + Math.sin(routePhase) * 0.1
    const shapeWave = Math.sin(timestamp / ROUTE_SHAPE_CYCLE * Math.PI * 2)
    const routeShapeWave = Math.sin(routePhase) * (0.92 + shapeWave * 0.08)
    route.group.scale.set(reducedMotion ? 1 : 1 + routeShapeWave * ROUTE_SHAPE_STRETCH, reducedMotion ? 1 : 1 - routeShapeWave * ROUTE_SHAPE_SQUEEZE, 1)
    projectPois(timestamp)
    renderer.render(scene, camera)
}

const draw = (timestamp) => {
    animationFrame = null
    if (!visible) return
    render(timestamp)
    if (!reducedMotion) animationFrame = requestFrame(draw)
}

const schedule = () => {
    if (animationFrame === null && visible) animationFrame = requestFrame(draw)
}

self.onmessage = ({data}) => {
    if (data.type === 'init') {
        routeColor = data.routeColor
        glowColor = data.glowColor
        markerScale = Number.isFinite(data.markerScale) ? Math.max(0, Math.min(1, data.markerScale)) : 1
        showPoiMarkers = data.showPoiMarkers !== false
        fitRouteInsideCanvas = data.fitRouteInsideCanvas === true
        poiReached = showPoiMarkers ? POI_PROGRESS.map(() => false) : []
        visible = data.visible !== false
        reducedMotion = data.reducedMotion
        renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, canvas: data.canvas, powerPreference: 'low-power'})
        scene = new THREE.Scene()
        sceneRoot = new THREE.Group()
        scene.add(sceneRoot)
        camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
        camera.position.set(0, 0, WELCOME_ROUTE_CAMERA_DISTANCE)
        camera.lookAt(0, 0, 0)
        resize(data.width, data.height, data.pixelRatio)
        sceneRoot.rotation.set(ROUTE_BASE_ROTATION_X, ROUTE_BASE_ROTATION_Y, ROUTE_BASE_ROTATION_Z)
        sceneRoot.updateMatrixWorld(true)
        rebuild()
        schedule()
        self.postMessage({type: 'ready'})
        return
    }

    if (data.type === 'resize') {
        resize(data.width, data.height, data.pixelRatio)
        schedule()
    }
    if (data.type === 'palette') {
        applyPalette(data.routeColor, data.glowColor)
        schedule()
    }
    if (data.type === 'visibility') {
        const wasVisible = visible
        visible = data.visible === true

        if (visible) {
            if (!wasVisible) {
                startedAt = null
                routeEndFrameRendered = false
                resetPoiVisibility()
            }
            schedule()
        } else {
            if (animationFrame !== null) {
                cancelFrame(animationFrame)
                animationFrame = null
            }
            clearPoiHideTimers()
        }
    }
    if (data.type === 'reduced-motion') {
        reducedMotion = data.value
        if (reducedMotion && visible) render(0)
        else schedule()
    }
    if (data.type === 'dispose') {
        clearPoiHideTimers()
        if (animationFrame !== null) cancelFrame(animationFrame)
        route?.group.traverse(object => object.geometry?.dispose())
        renderer?.dispose()
        self.close()
    }
}
