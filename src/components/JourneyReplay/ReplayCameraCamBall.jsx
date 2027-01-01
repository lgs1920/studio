/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayCameraCamBall.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-29
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {requestCameraTargetPivotCompletionAnimation} from '@Components/MainUI/CameraTarget'
import {
    getMainSceneCameraPivot,
    pickMainSceneWorldPosition,
    recenterMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'
import {VIDEO_CROP_ZONE} from '@Core/constants'
import {normalizeJourneyReplayCamera} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {currentJourneyReplayCameraSettings, isJourneyReplayCameraActive} from '@Core/ui/replay/JourneyReplayRuntime'
import {isCameraOwnedByReplay} from '@Core/ui/replay/ReplayCameraOwnership'
import {resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import {clientToCanvasCoordinates} from '@Utils/cesium/CanvasCoordinateUtils'
import {WaIcon} from '@awesome.me/webawesome/dist/react'
import {
    Cartesian2, Cartesian3, Math as CesiumMath, Matrix3, Matrix4, Quaternion, Ray, SceneMode,
} from 'cesium'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import './replayCameraCamBall.css'

/** Scale pointer-held CamBall gestures into a gentler Replay camera adjustment rate. */
const CAM_BALL_POINTER_SENSITIVITY = 0.7
const CAM_BALL_CAMERA_SPEED = 1.4
const CAM_BALL_PRECISION_FACTOR = 0.35

/** Limit full-deflection pitch adjustment to 22.5 degrees per second. */
const CAM_BALL_PITCH_DEGREES_PER_SECOND = 22.5
const CAM_BALL_MAX_VISUAL_TILT_DEGREES = 60
const CAM_BALL_FLAT_PERSPECTIVE = 560
const CAM_BALL_TILTED_PERSPECTIVE = 240
const CAM_BALL_LAYOUT_SIZE = 144
/** Keep action glyph centers on the projected CamBall rim. */
const CAM_BALL_ACTION_ICON_SIZE = 16
const CAM_BALL_INITIAL_MARGIN = 24
/** Limit local terrain alignment so the control remains readable beside cliffs. */
const CAM_BALL_MAX_TERRAIN_TILT_RADIANS = CesiumMath.toRadians(25)
/** Bound rendered-terrain sampling while the map camera moves. */
const CAM_BALL_TERRAIN_SAMPLE_INTERVAL_MS = 120
/** Measure terrain across the central portion of the visible control footprint. */
const CAM_BALL_TERRAIN_SAMPLE_RADIUS = 0.30
/** Ease terrain changes over a short interval to hide tile and camera updates. */
const CAM_BALL_TERRAIN_SMOOTHING_MS = 180
/** Keep the last stable terrain orientation briefly while crossing an edge or horizon. */
const CAM_BALL_TERRAIN_LOST_GRACE_MS = 400
const CAM_BALL_LAYOUT_MARGIN = 12
const CAM_BALL_UI_GAP = 10
const CAM_BALL_UI_OBSTACLE_SELECTOR = [
    '.lgs-card', '.lgs-one-line-card', '.lgs-toolbar', '.lgs-context-menu',
    '.lgs-widget-container[data-widget]', 'wa-card',
    '.replay-expert-editor__header', '.replay-expert-editor__left-panel',
    '.replay-expert-editor__right-panel', '.replay-expert-editor__timeline-host',
    '.replay-expert-editor__preview-caption',
    'wa-dialog[open]', 'wa-drawer[open]', 'wa-dropdown[open]', 'dialog[open]', '[role="dialog"]',
].join(', ')

/** Match crown displacement to the visible map rotation in radians. */
const CROWN_SENSITIVITY = 1
const DOUBLE_TAP_INTERVAL = 320
const TAP_TRAVEL_LIMIT = 8
/** Require a one-pixel reverse movement before changing a held camera adjustment. */
const CAM_BALL_DIRECTION_REVERSAL_DISTANCE = 1
const CAM_BALL_PIVOT_PULSE_INTERVAL_MS = 1100
const CAM_BALL_ROTATION_SURFACE = '.replay-camera-cam-ball-grip-hit'
const CAM_BALL_CAMERA_SURFACE = `.replay-camera-cam-ball-dome-hit, ${CAM_BALL_ROTATION_SURFACE}`

/** Fit a local height plane and reject samples that cross a sharp terrain break. */
const fitCamBallTerrainPlane = samples => {
    if (samples.length < 5) return null
    const meanEast = samples.reduce((sum, sample) => sum + sample.east, 0) / samples.length
    const meanNorth = samples.reduce((sum, sample) => sum + sample.north, 0) / samples.length
    const meanHeight = samples.reduce((sum, sample) => sum + sample.height, 0) / samples.length
    let eastEast = 0
    let northNorth = 0
    let eastNorth = 0
    let eastHeight = 0
    let northHeight = 0
    let minimumHeight = Infinity
    let maximumHeight = -Infinity

    samples.forEach(sample => {
        const east = sample.east - meanEast
        const north = sample.north - meanNorth
        const height = sample.height - meanHeight
        eastEast += east * east
        northNorth += north * north
        eastNorth += east * north
        eastHeight += east * height
        northHeight += north * height
        minimumHeight = Math.min(minimumHeight, sample.height)
        maximumHeight = Math.max(maximumHeight, sample.height)
    })

    const determinant = eastEast * northNorth - eastNorth * eastNorth
    if (!Number.isFinite(determinant) || determinant <= 1e-6) return null
    const slopeEast = (eastHeight * northNorth - northHeight * eastNorth) / determinant
    const slopeNorth = (northHeight * eastEast - eastHeight * eastNorth) / determinant
    if (!Number.isFinite(slopeEast) || !Number.isFinite(slopeNorth)) return null

    let squaredResiduals = 0
    let maximumResidual = 0
    samples.forEach(sample => {
        const predictedHeight = meanHeight + slopeEast * (sample.east - meanEast)
            + slopeNorth * (sample.north - meanNorth)
        const residual = Math.abs(sample.height - predictedHeight)
        squaredResiduals += residual * residual
        maximumResidual = Math.max(maximumResidual, residual)
    })

    const heightRange = maximumHeight - minimumHeight
    const rootMeanSquareResidual = Math.sqrt(squaredResiduals / samples.length)
    if (rootMeanSquareResidual > Math.max(8, heightRange * 0.3)
        || maximumResidual > Math.max(16, heightRange * 0.5)) return null

    return {slopeEast, slopeNorth}
}

/** Sample the rendered globe under the control and derive a bounded terrain tilt. */
const sampleCamBallTerrainTilt = (scene, camera, element) => {
    if (!scene || scene.mode !== SceneMode.SCENE3D || !camera
        || typeof camera.getPickRay !== 'function' || !element) return null
    const globe = scene.globe
    const canvas = scene.canvas
    const ellipsoid = globe?.ellipsoid ?? scene.ellipsoid
    const canvasRect = canvas?.getBoundingClientRect?.()
    const elementRect = element.getBoundingClientRect?.()
    if (!globe?.pick || !canvasRect || !elementRect || !ellipsoid
        || !(canvasRect.width > 0) || !(canvasRect.height > 0)
        || !(elementRect.width > 0) || !(elementRect.height > 0)) return null

    const centerX = elementRect.left + elementRect.width / 2
    const centerY = elementRect.top + elementRect.height / 2
    const radius = Math.min(elementRect.width, elementRect.height) * CAM_BALL_TERRAIN_SAMPLE_RADIUS
    const canvasWidth = canvas.clientWidth || canvasRect.width
    const canvasHeight = canvas.clientHeight || canvasRect.height
    const centerWindowPosition = clientToCanvasCoordinates(canvas, {x: centerX, y: centerY})
    if (!centerWindowPosition || centerWindowPosition.x < 0 || centerWindowPosition.y < 0
        || centerWindowPosition.x > canvasWidth || centerWindowPosition.y > canvasHeight) return null
    const centerRay = camera.getPickRay(centerWindowPosition)
    const anchor = centerRay && globe.pick(centerRay, scene)
    const anchorCartographic = anchor && ellipsoid.cartesianToCartographic(anchor)
    if (!anchor || !anchorCartographic || !Number.isFinite(anchorCartographic.height)) return null

    const longitude = anchorCartographic.longitude
    const latitude = anchorCartographic.latitude
    const sinLongitude = Math.sin(longitude)
    const cosLongitude = Math.cos(longitude)
    const sinLatitude = Math.sin(latitude)
    const cosLatitude = Math.cos(latitude)
    const east = new Cartesian3(-sinLongitude, cosLongitude, 0)
    const north = new Cartesian3(-sinLatitude * cosLongitude, -sinLatitude * sinLongitude, cosLatitude)
    const up = ellipsoid.geodeticSurfaceNormal(anchor, new Cartesian3())
    const samples = []

    for (const offsetY of [-1, 0, 1]) {
        for (const offsetX of [-1, 0, 1]) {
            const windowPosition = clientToCanvasCoordinates(canvas, {
                x: centerX + offsetX * radius,
                y: centerY + offsetY * radius,
            })
            if (!windowPosition || windowPosition.x < 0 || windowPosition.y < 0
                || windowPosition.x > canvasWidth || windowPosition.y > canvasHeight) continue
            const ray = camera.getPickRay(windowPosition)
            const point = ray && globe.pick(ray, scene)
            if (!point) continue
            const cartographic = ellipsoid.cartesianToCartographic(point)
            if (!cartographic || !Number.isFinite(cartographic.height)) continue
            const offset = Cartesian3.subtract(point, anchor, new Cartesian3())
            samples.push({
                east:    Cartesian3.dot(offset, east),
                north:   Cartesian3.dot(offset, north),
                height:  cartographic.height - anchorCartographic.height,
            })
        }
    }

    const plane = fitCamBallTerrainPlane(samples)
    if (!plane || !up) return null
    if (!camera.directionWC || !camera.upWC || !camera.rightWC) return null

    const slopeMagnitude = Math.hypot(plane.slopeEast, plane.slopeNorth)
    const maximumSlope = Math.tan(CAM_BALL_MAX_TERRAIN_TILT_RADIANS)
    const slopeScale = slopeMagnitude > maximumSlope ? maximumSlope / slopeMagnitude : 1
    const terrainNormal = Cartesian3.normalize(new Cartesian3(
        up.x - east.x * plane.slopeEast * slopeScale - north.x * plane.slopeNorth * slopeScale,
        up.y - east.y * plane.slopeEast * slopeScale - north.y * plane.slopeNorth * slopeScale,
        up.z - east.z * plane.slopeEast * slopeScale - north.z * plane.slopeNorth * slopeScale,
    ), new Cartesian3())
    const towardCamera = Cartesian3.negate(camera.directionWC, new Cartesian3())
    const flatFacing = Cartesian3.dot(up, towardCamera)
    const terrainFacing = Cartesian3.dot(terrainNormal, towardCamera)
    if (flatFacing <= 0.01 || terrainFacing <= 0.01) return null

    const flatTiltX = Math.atan2(Cartesian3.dot(up, camera.upWC), flatFacing)
    const terrainTiltX = Math.atan2(Cartesian3.dot(terrainNormal, camera.upWC), terrainFacing)
    const flatTiltY = Math.atan2(Cartesian3.dot(up, camera.rightWC), flatFacing)
    const terrainTiltY = Math.atan2(Cartesian3.dot(terrainNormal, camera.rightWC), terrainFacing)
    let tiltX = CesiumMath.negativePiToPi(terrainTiltX - flatTiltX)
    let tiltY = CesiumMath.negativePiToPi(terrainTiltY - flatTiltY)
    if (!Number.isFinite(tiltX + tiltY)) return null
    const visualMagnitude = Math.hypot(tiltX, tiltY)
    if (visualMagnitude > CAM_BALL_MAX_TERRAIN_TILT_RADIANS) {
        const visualScale = CAM_BALL_MAX_TERRAIN_TILT_RADIANS / visualMagnitude
        tiltX *= visualScale
        tiltY *= visualScale
    }

    return {tiltX, tiltY}
}

/** Ease terrain orientation while holding briefly through missing or discontinuous samples. */
const advanceCamBallTerrainTilt = (state, measuredTilt, now) => {
    if (measuredTilt) {
        state.targetX = measuredTilt.tiltX
        state.targetY = measuredTilt.tiltY
        state.lastValidTime = now
    }
    else if (now - state.lastValidTime > CAM_BALL_TERRAIN_LOST_GRACE_MS) {
        state.targetX = 0
        state.targetY = 0
    }

    const elapsed = state.lastUpdateTime === null ? 0 : Math.max(0, Math.min(0.1, now - state.lastUpdateTime))
    state.lastUpdateTime = now
    const smoothing = 1 - Math.exp(-elapsed / CAM_BALL_TERRAIN_SMOOTHING_MS)
    state.tiltX += (state.targetX - state.tiltX) * smoothing
    state.tiltY += (state.targetY - state.tiltY) * smoothing
    return state
}

/** Resolve the active preview or Expert crop zone in screen coordinates. */
export const getReplayCameraViewerBounds = ({compactPreview = false} = {}) => {
    const expertPreview = globalThis.lgs?.stores?.ui?.video?.replayExpertEditorActive === true
        && typeof document !== 'undefined'
    let bounds = null
    if (expertPreview) {
        const previewLayout = document.body?.style
        const visibleViewerBounds = {
            left: Number.parseFloat(previewLayout?.getPropertyValue('--replay-expert-preview-visible-viewer-left')),
            top: Number.parseFloat(previewLayout?.getPropertyValue('--replay-expert-preview-visible-viewer-top')),
            right: Number.parseFloat(previewLayout?.getPropertyValue('--replay-expert-preview-visible-viewer-right')),
            bottom: Number.parseFloat(previewLayout?.getPropertyValue('--replay-expert-preview-visible-viewer-bottom')),
        }
        const hasVisibleViewerBounds = Object.values(visibleViewerBounds).every(Number.isFinite)
            && visibleViewerBounds.right > visibleViewerBounds.left
            && visibleViewerBounds.bottom > visibleViewerBounds.top
        const cropZone = document.querySelector(
            `.lgs-widget-container[data-widget="${VIDEO_CROP_ZONE}"] .crop-zone`,
        )
        const cropZoneRect = cropZone?.getBoundingClientRect?.()
        const hasCropZoneBounds = cropZoneRect?.width > 0 && cropZoneRect?.height > 0
            && [cropZoneRect.left, cropZoneRect.top, cropZoneRect.right, cropZoneRect.bottom].every(Number.isFinite)

        if (hasCropZoneBounds) {
            bounds = hasVisibleViewerBounds
                ? {
                    left: Math.max(cropZoneRect.left, visibleViewerBounds.left),
                    top: Math.max(cropZoneRect.top, visibleViewerBounds.top),
                    right: Math.min(cropZoneRect.right, visibleViewerBounds.right),
                    bottom: Math.min(cropZoneRect.bottom, visibleViewerBounds.bottom),
                }
                : {
                    left: cropZoneRect.left,
                    top: cropZoneRect.top,
                    right: cropZoneRect.right,
                    bottom: cropZoneRect.bottom,
                }
            if (!(bounds.right > bounds.left) || !(bounds.bottom > bounds.top)) {
                bounds = {left: bounds.left, top: bounds.top, right: bounds.left, bottom: bounds.top}
            }
        }
        else if (hasVisibleViewerBounds) {
            bounds = visibleViewerBounds
        }
    }

    if (!bounds && compactPreview) {
        const viewport = globalThis.visualViewport
        const left = viewport?.offsetLeft ?? 0
        const top = viewport?.offsetTop ?? 0
        const width = viewport?.width ?? globalThis.window?.innerWidth ?? CAM_BALL_LAYOUT_SIZE
        const height = viewport?.height ?? globalThis.window?.innerHeight ?? CAM_BALL_LAYOUT_SIZE
        return {left, top, right: left + width, bottom: top + height}
    }

    if (!bounds) {
        const canvas = globalThis.lgs?.canvas ?? globalThis.lgs?.viewer?.scene?.canvas
        const rect = canvas?.getBoundingClientRect?.()
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
            const width = globalThis.window?.innerWidth ?? CAM_BALL_LAYOUT_SIZE
            const height = globalThis.window?.innerHeight ?? CAM_BALL_LAYOUT_SIZE
            bounds = {left: 0, top: 0, right: width, bottom: height}
        }
        else {
            bounds = {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom}
            if (expertPreview) {
                const previewBounds = document.querySelector('.replay-expert-editor__preview-area')?.getBoundingClientRect?.()
                if (previewBounds?.width > 0 && previewBounds?.height > 0) {
                    const visibleBounds = {
                        left: Math.max(bounds.left, previewBounds.left),
                        top: Math.max(bounds.top, previewBounds.top),
                        right: Math.min(bounds.right, previewBounds.right),
                        bottom: Math.min(bounds.bottom, previewBounds.bottom),
                    }
                    if (visibleBounds.right > visibleBounds.left && visibleBounds.bottom > visibleBounds.top) {
                        bounds = visibleBounds
                    }
                }
            }

            if (!(bounds.right > bounds.left) || !(bounds.bottom > bounds.top)) {
                bounds = {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom}
            }
        }
    }

    return bounds
}

/** Collect visible UI rectangles that the compact CamBall must stay clear of. */
const getCamBallUiObstacles = bounds => {
    if (typeof document === 'undefined') return {elements: [], obstacles: []}
    const elements = [...document.querySelectorAll(CAM_BALL_UI_OBSTACLE_SELECTOR)]
        .filter(element => !element.closest('.replay-camera-cam-ball-layer'))
        .filter(element => !element.matches(`[data-widget="${VIDEO_CROP_ZONE}"]`))
        .flatMap(element => {
            let target = element
            if (element.localName === 'wa-dropdown') {
                const popup = element.shadowRoot?.querySelector('wa-popup')
                const popupPanel = popup?.shadowRoot?.querySelector('[part="popup"]')
                if (popup?.active && popupPanel) target = popupPanel
            }
            else if (element.localName === 'wa-dialog' || element.localName === 'wa-drawer'
                || element.localName === 'dialog') {
                target = element.shadowRoot?.querySelector('[part="dialog"]') ?? element
            }
            const style = globalThis.getComputedStyle?.(target)
            if (style?.display === 'none' || style?.visibility === 'hidden') return []
            const rect = target.getBoundingClientRect?.()
            if (!rect || !(rect.width > 0) || !(rect.height > 0)
                || ![rect.left, rect.top, rect.right, rect.bottom].every(Number.isFinite)
                || rect.right <= bounds.left || rect.left >= bounds.right
                || rect.bottom <= bounds.top || rect.top >= bounds.bottom) return []
            return [{element: target, rect: {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom}}]
        })

    // A selected panel already covers its nested cards, so keep only the outer rectangle.
    const outerElements = elements.filter(candidate => !elements.some(other => other !== candidate
        && other.element.contains(candidate.element)
        && other.rect.left <= candidate.rect.left && other.rect.top <= candidate.rect.top
        && other.rect.right >= candidate.rect.right && other.rect.bottom >= candidate.rect.bottom))
    return {elements: outerElements.map(item => item.element), obstacles: outerElements.map(item => item.rect)}
}

/** Find the nearest free top-left point for a square CamBall. */
const findNearestCamBallPosition = (position, bounds, size, obstacles = []) => {
    if (!(size > 0)) return null
    const maxLeft = bounds.right - size
    const maxTop = bounds.bottom - size
    if (maxLeft < bounds.left || maxTop < bounds.top) return null

    const clamp = (value, minimum, maximum) => Math.min(Math.max(value, minimum), maximum)
    const xCandidates = new Set([clamp(position.left, bounds.left, maxLeft), bounds.left, maxLeft])
    const yCandidates = new Set([clamp(position.top, bounds.top, maxTop), bounds.top, maxTop])
    obstacles.forEach(obstacle => {
        const left = obstacle.left - CAM_BALL_UI_GAP - size
        const right = obstacle.right + CAM_BALL_UI_GAP
        const top = obstacle.top - CAM_BALL_UI_GAP - size
        const bottom = obstacle.bottom + CAM_BALL_UI_GAP
        xCandidates.add(clamp(left, bounds.left, maxLeft))
        xCandidates.add(clamp(right, bounds.left, maxLeft))
        yCandidates.add(clamp(top, bounds.top, maxTop))
        yCandidates.add(clamp(bottom, bounds.top, maxTop))
    })

    const candidates = [...xCandidates].flatMap(left => [...yCandidates].map(top => ({left, top})))
        .sort((first, second) => ((first.left - position.left) ** 2 + (first.top - position.top) ** 2)
            - ((second.left - position.left) ** 2 + (second.top - position.top) ** 2))
    return candidates.find(candidate => obstacles.every(obstacle => {
        const left = obstacle.left - CAM_BALL_UI_GAP
        const right = obstacle.right + CAM_BALL_UI_GAP
        const top = obstacle.top - CAM_BALL_UI_GAP
        const bottom = obstacle.bottom + CAM_BALL_UI_GAP
        return candidate.left + size <= left || candidate.left >= right
            || candidate.top + size <= top || candidate.top >= bottom
    })) ?? null
}

/** Resolve placement bounds and the largest size that fits the active area. */
const getCamBallLayout = (compactPreview = false) => {
    const viewerBounds = getReplayCameraViewerBounds({compactPreview})
    if (!compactPreview) {
        const width = Math.max(0, viewerBounds.right - viewerBounds.left)
        const height = Math.max(0, viewerBounds.bottom - viewerBounds.top)
        const size = Math.floor(Math.min(CAM_BALL_LAYOUT_SIZE, width, height))
        return {bounds: viewerBounds, obstacles: [], elements: [], size}
    }

    const bounds = {
        left: viewerBounds.left + CAM_BALL_LAYOUT_MARGIN,
        top: viewerBounds.top + CAM_BALL_LAYOUT_MARGIN,
        right: viewerBounds.right - CAM_BALL_LAYOUT_MARGIN,
        bottom: viewerBounds.bottom - CAM_BALL_LAYOUT_MARGIN,
    }
    const width = Math.max(0, bounds.right - bounds.left)
    const height = Math.max(0, bounds.bottom - bounds.top)
    const {elements, obstacles} = getCamBallUiObstacles(bounds)
    const maximumSize = Math.floor(Math.min(CAM_BALL_LAYOUT_SIZE, width, height))
    const preferredPosition = {left: bounds.right - maximumSize, top: bounds.top}
    let minimum = 0
    let maximum = maximumSize
    while (minimum < maximum) {
        const size = Math.ceil((minimum + maximum) / 2)
        if (findNearestCamBallPosition(preferredPosition, bounds, size, obstacles)) minimum = size
        else maximum = size - 1
    }
    return {bounds, obstacles, elements, size: minimum}
}

/** Keep the complete CamBall inside its placement bounds and clear of UI obstacles. */
const constrainCamBallPosition = (position, layout) => {
    if (!(layout.size > 0)) return {left: layout.bounds.left, top: layout.bounds.top}
    return findNearestCamBallPosition(position, layout.bounds, layout.size, layout.obstacles)
        ?? {left: layout.bounds.left, top: layout.bounds.top}
}

/** Start near the right side of the active placement area. */
const getInitialCamBallPosition = (compactPreview = false, layout = getCamBallLayout(compactPreview)) => {
    const {bounds, size} = layout
    if (!(size > 0)) return {left: bounds.left, top: bounds.top}
    if (compactPreview) {
        return constrainCamBallPosition({left: bounds.right - size, top: bounds.top}, layout)
    }
    return constrainCamBallPosition({
        left: bounds.left + (bounds.right - bounds.left) * 0.9 - size - CAM_BALL_INITIAL_MARGIN,
        top: bounds.top + (bounds.bottom - bounds.top) * 0.55 - size / 2,
    }, layout)
}

/** Use a faster normal rate and a finer rate while Ctrl is held. */
const cameraAdjustmentSpeed = precision => CAM_BALL_CAMERA_SPEED * (precision ? CAM_BALL_PRECISION_FACTOR : 1)

/** Check the live preparation state before every camera write, including queued input frames. */
const canAdjustCamera = () => {
    const video = globalThis.lgs?.stores?.ui?.video
    return video?.editing === true && !video.preRecording && !video.exporting
        && !video.snapshot && !video.finalizing
        && !isJourneyReplayCameraActive(globalThis.lgs?.stores?.replay)
}

/** Resolve the main camera only while normal navigation is available. */
const mainCameraContext = ({allowOrbit = false} = {}) => {
    const studio = globalThis.lgs
    const ui = studio?.stores?.ui
    const video = ui?.video
    const scene = studio?.scene
    const camera = studio?.camera
    const controller = scene?.screenSpaceCameraController
    const camBallPreviewInput = video?.replayExpertEditorActive === true
    if (!camera || !controller || (!controller.enableInputs && !camBallPreviewInput) || scene.mode === SceneMode.MORPHING
        || video?.editing || video?.preRecording || video?.exporting || video?.snapshot || video?.finalizing
        || (!allowOrbit && ui?.mainUI?.rotate?.running)
        || ui?.mainUI?.panorama?.active || ui?.mainUI?.cameraFlight?.running
        || isJourneyReplayCameraActive(studio.stores.replay) || isCameraOwnedByReplay(camera)) return null
    return {scene, camera, controller, camBallPreviewInput}
}

/** Hand normal camera control back to the user when a CamBall gesture starts. */
const beginMainCameraInput = () => {
    if (!mainCameraContext({allowOrbit: true})) return false
    if (globalThis.lgs.stores.ui.mainUI?.rotate?.running) {
        // The orbit stops synchronously before the manager saves its final view.
        const stopping = globalThis.__?.ui?.cameraManager?.stopRotate?.()
        stopping?.catch(error => console.warn('Could not finish stopping map rotation', error))
    }
    return Boolean(mainCameraContext())
}

/** Apply Cesium-style pivot tilt and horizontal zoom in the main scene. */
const adjustMainCamera = (x, y, scale, gesture) => {
    const context = mainCameraContext()
    if (!context) return
    const {scene, camera, controller} = context
    const pivot = getMainSceneCameraPivot(scene, camera)
    const pivotScreenPosition = pivot && scene.cartesianToCanvasCoordinates?.(pivot)
    let changed = false
    if (y && scene.mode === SceneMode.SCENE3D && (controller.enableTilt || context.camBallPreviewInput)) {
        const orbit = gesture?.mainOrbit ?? resolveMainCameraOrbit(context)
        changed = orbit?.tilt(-y * CesiumMath.toRadians(CAM_BALL_PITCH_DEGREES_PER_SECOND) * scale, context) ?? false
    }
    if (x && !y && (controller.enableZoom || context.camBallPreviewInput)) {
        const position = camera.positionCartographic
        const terrainHeight = scene.mode === SceneMode.SCENE3D ? scene.globe?.getHeight(position) ?? 0 : 0
        const distance = position.height - terrainHeight
        if (Number.isFinite(distance) && distance > 0) {
            const minimum = controller.minimumZoomDistance
            const maximum = controller.maximumZoomDistance
            const next = CesiumMath.clamp(distance * Math.exp(-x * scale),
                Math.min(distance, minimum), Math.max(distance, maximum))
            if (next !== distance) {
                const zoomDistance = distance - next
                if (pivot) {
                    // Scale around the selected pivot so zoom keeps it pinned on screen.
                    const zoomScale = next / distance
                    const pivotOffset = Cartesian3.subtract(camera.positionWC, pivot, new Cartesian3())
                    const destination = Cartesian3.add(
                        pivot,
                        Cartesian3.multiplyByScalar(pivotOffset, zoomScale, new Cartesian3()),
                        new Cartesian3(),
                    )
                    Matrix4.multiplyByPoint(camera.inverseTransform, destination, camera.position)
                }
                else if (zoomDistance > 0) camera.zoomIn(zoomDistance)
                else if (camera.zoomOut) camera.zoomOut(-zoomDistance)
                else camera.zoomIn(zoomDistance)
                changed = true
            }
        }
    }
    // Keep the pivot at its existing screen position after any CamBall camera adjustment.
    if (changed && pivotScreenPosition
        && Number.isFinite(pivotScreenPosition.x) && Number.isFinite(pivotScreenPosition.y)) {
        recenterMainSceneCameraPivot(scene, camera, pivotScreenPosition)
    }
    if (changed) scene.requestRender()
}

/** Resolve a geographic pivot once, using the same screen point throughout the gesture. */
const resolveMainCameraPivot = (scene, camera, screenPosition) => {
    const ray = camera.getPickRay(screenPosition)
    const ellipsoid = scene.globe?.ellipsoid ?? scene.ellipsoid
    const picked = pickMainSceneWorldPosition(scene, camera, screenPosition, ray)
    if (!picked || !ellipsoid) return null
    const distance = ray && Cartesian3.dot(
        Cartesian3.subtract(picked, ray.origin, new Cartesian3()),
        ray.direction,
    )
    return ray && distance > 0 ? Ray.getPoint(ray, distance) : picked
}

/** Resolve the selected geographic pivot or the current viewport center. */
const resolveMainCameraOrbit = (context = mainCameraContext()) => {
    if (!context || context.scene.mode !== SceneMode.SCENE3D) return null
    const {scene, camera} = context
    if (!scene.canvas) return null
    const center = new Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2)
    const ellipsoid = scene.globe?.ellipsoid ?? scene.ellipsoid
    const pivot = getMainSceneCameraPivot(scene, camera) ?? resolveMainCameraPivot(scene, camera, center)
    if (!pivot || !ellipsoid) return null
    const axis = ellipsoid.geodeticSurfaceNormal(pivot)
    const rotation = new Matrix3()
    const quaternion = new Quaternion()
    const offset = new Cartesian3()
    const destination = new Cartesian3()
    const direction = new Cartesian3()
    const up = new Cartesian3()
    const minimumPitch = -CesiumMath.PI_OVER_TWO + CesiumMath.toRadians(1)
    const maximumPitch = -CesiumMath.toRadians(1)
    let pitch = CesiumMath.clamp(
        CesiumMath.asinClamped(Cartesian3.dot(camera.directionWC, axis)),
        minimumPitch,
        maximumPitch,
    )
    /** Rotate the world pose around the pivot without changing the camera reference frame. */
    const rotatePose = (rotationAxis, delta, current, checkTerrain = false) => {
        if (current?.camera !== camera || current.scene !== scene || scene.mode !== SceneMode.SCENE3D) return false
        Matrix3.fromQuaternion(Quaternion.fromAxisAngle(rotationAxis, delta, quaternion), rotation)
        Cartesian3.subtract(camera.positionWC, pivot, offset)
        Matrix3.multiplyByVector(rotation, offset, destination)
        Cartesian3.add(pivot, destination, destination)
        if (checkTerrain && current.controller.enableCollisionDetection) {
            const position = ellipsoid.cartesianToCartographic(destination)
            if (!position) return false
            const terrainHeight = scene.globe?.getHeight?.(position) ?? 0
            if (position.height < terrainHeight + current.controller.minimumZoomDistance) return false
        }
        Matrix3.multiplyByVector(rotation, camera.directionWC, direction)
        Matrix3.multiplyByVector(rotation, camera.upWC, up)
        // Apply the orthonormal pose directly in the camera frame, without a heading/pitch/roll
        // round trip that loses precision when looking straight down.
        const inverseTransform = camera.inverseTransform
        Matrix4.multiplyByPoint(inverseTransform, destination, camera.position)
        Matrix4.multiplyByPointAsVector(inverseTransform, direction, camera.direction)
        Matrix4.multiplyByPointAsVector(inverseTransform, up, camera.up)
        Cartesian3.cross(camera.direction, camera.up, camera.right)
        return true
    }

    /** Orbit left or right around the local vertical. */
    const rotate = delta => {
        const current = mainCameraContext()
        if ((!current?.controller.enableRotate && !current?.camBallPreviewInput)
            || !rotatePose(axis, delta, current)) return false
        scene.requestRender()
        return true
    }

    /** Rotate around the active pivot as Cesium's native 3D tilt gesture does. */
    const tilt = (delta, current) => {
        if (current?.camera !== camera || current.scene !== scene || scene.mode !== SceneMode.SCENE3D) return false
        const nextPitch = CesiumMath.clamp(pitch + delta, minimumPitch, maximumPitch)
        const appliedDelta = nextPitch - pitch
        if (Math.abs(appliedDelta) <= 1e-8) return false
        if (!rotatePose(camera.rightWC, appliedDelta, current, true)) return false
        pitch = nextPitch
        return true
    }

    /** Resolve north in the pivot's tangent plane so the center ray stays fixed during reset. */
    const reset = () => {
        const east = Cartesian3.cross(Cartesian3.UNIT_Z, axis, new Cartesian3())
        if (Cartesian3.magnitudeSquared(east) < 1e-12) return false
        Cartesian3.normalize(east, east)
        const north = Cartesian3.cross(axis, east, new Cartesian3())
        const rightEast = Cartesian3.dot(camera.rightWC, east)
        const rightNorth = Cartesian3.dot(camera.rightWC, north)
        const upEast = Cartesian3.dot(camera.upWC, east)
        const upNorth = Cartesian3.dot(camera.upWC, north)
        let delta = Math.hypot(rightEast, rightNorth) > 1e-6
            ? Math.atan2(-rightNorth, rightEast)
            : Math.atan2(upEast, upNorth)
        // North can be on the vertical centerline above or below the pivot. Choose above.
        if (upEast * Math.sin(delta) + upNorth * Math.cos(delta) < -1e-6) delta += Math.PI
        delta = CesiumMath.negativePiToPi(delta)
        return Math.abs(delta) > 1e-6 && rotate(delta)
    }
    return {rotate, reset, tilt}
}

/** Apply azimuth relative to the Replay route while retaining the prepared camera range. */
const rotateReplayCamera = delta => {
    const update = globalThis.__?.ui?.replay?.updatePreparationCamera
    if (!canAdjustCamera() || !update) return false
    const current = currentJourneyReplayCameraSettings()
    const {cameraAngle} = normalizeJourneyReplayCamera({
        ...current, cameraAngle: current.cameraAngle - CesiumMath.toDegrees(delta),
    })
    return Boolean(globalThis.__.ui.replay.updatePreparationCamera({cameraAngle}, {preserveCameraRange: true}))
}

/** Undo the CSS perspective and return normalized coordinates on the CamBall plane. */
const pointerPositionOnCamBall = (event, rect, projection) => {
    if (!(rect.width > 0 && rect.height > 0)) return null
    let localX = event.clientX - rect.left - rect.width / 2
    let localY = event.clientY - rect.top - rect.height / 2
    if (projection) {
        const {tiltRadians, perspective} = projection
        const tiltYRadians = projection.tiltYRadians ?? 0
        const sineX = Math.sin(tiltRadians)
        const cosineX = Math.cos(tiltRadians)
        const sineY = Math.sin(tiltYRadians)
        const cosineY = Math.cos(tiltYRadians)
        const perspectiveSlopeX = sineY * cosineX / perspective
        const perspectiveSlopeY = -sineX / perspective
        const firstX = cosineY - localX * perspectiveSlopeX
        const firstY = -localX * perspectiveSlopeY
        const secondX = -localY * perspectiveSlopeX - sineY * sineX
        const secondY = cosineX - localY * perspectiveSlopeY
        const determinant = firstX * secondY - firstY * secondX
        if (Math.abs(determinant) <= 0.000001) return null
        const projectedX = localX
        const projectedY = localY
        localX = (projectedX * secondY - firstY * projectedY) / determinant
        localY = (firstX * projectedY - projectedX * secondX) / determinant
        if (!Number.isFinite(localX + localY)) return null
    }
    return {x: localX / rect.width, y: localY / rect.height}
}

/** Scale the CamBall's CSS perspective to the live element bounds. */
const camBallProjectionFor = (projection, rect, element) => ({
    ...projection,
    perspective: projection.perspective * rect.height / (element?.clientHeight || rect.height || CAM_BALL_LAYOUT_SIZE),
})

/** Resolve a pointer in pixels on the unprojected CamBall plane. */
const camBallPointerPixels = (event, rect, projection) => {
    const point = pointerPositionOnCamBall(event, rect, projection)
    return point ? {x: point.x * rect.width, y: point.y * rect.height} : null
}

/** Measure the grip ring angle after undoing the CamBall perspective. */
const crownPointerAngle = (event, rect, projection) => {
    const point = pointerPositionOnCamBall(event, rect, projection)
    if (!point) return null
    const {x} = point
    const y = (point.y - 0.04) * (41 / 39)
    return Number.isFinite(x + y) && Math.hypot(x, y) > 0.1 ? Math.atan2(y, x) : null
}

/** Return whether a captured pointer is still inside the circular CamBall surface. */
const isPointerInsideCamBall = (event, rect) => {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)
        || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return true
    const centerX = (Number.isFinite(rect.left) ? rect.left : 0) + rect.width / 2
    const centerY = (Number.isFinite(rect.top) ? rect.top : 0) + rect.height / 2
    const radius = Math.min(rect.width, rect.height) / 2
    return Math.hypot(event.clientX - centerX, event.clientY - centerY) <= radius
}

/** Project a point on the CamBall plane through its active two-axis CSS transform. */
const projectCamBallOffset = (x, y, {tiltRadians, tiltYRadians = 0, perspective}) => {
    const sineX = Math.sin(tiltRadians)
    const cosineX = Math.cos(tiltRadians)
    const sineY = Math.sin(tiltYRadians)
    const cosineY = Math.cos(tiltYRadians)
    const rotatedX = x * cosineY
    const rotatedY = x * sineY * sineX + y * cosineX
    const depth = -x * sineY * cosineX + y * sineX
    const denominator = 1 - depth / perspective
    if (denominator <= 0.000001) return null
    return {x: rotatedX / denominator, y: rotatedY / denominator}
}

/** Project the visible hit areas into an ordinary two-dimensional SVG. */
const projectCamBallHits = ({tiltRadians, tiltYRadians = 0, perspective}, layoutHeight) => {
    const layoutWidth = layoutHeight
    /** Apply the same two-axis perspective transform used by the visible dial. */
    const projectPoint = (x, y) => {
        const localX = (x - 50) * layoutWidth / 100
        const localY = (y - 50) * layoutHeight / 100
        const projected = projectCamBallOffset(localX, localY, {tiltRadians, tiltYRadians, perspective})
        if (!projected) return null
        return {
            x: 50 + projected.x * 100 / layoutWidth,
            y: 50 + projected.y * 100 / layoutHeight,
        }
    }
    /** Project one ellipse boundary into the untransformed pointer surface. */
    const ellipse = (centerY, radiusX, radiusY) => {
        let path = ''
        for (let index = 0; index < 64; index++) {
            const angle = index * Math.PI / 32
            const point = projectPoint(50 + radiusX * Math.cos(angle), centerY + radiusY * Math.sin(angle))
            if (!point) continue
            path += `${path ? 'L' : 'M'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`
        }
        return path + 'Z'
    }
    return {dome: ellipse(53, 25, 23.5), grip: ellipse(54, 32, 30) + ellipse(54, 25, 23)}
}

/** Resolve the screen position of an action icon anchored to the projected rim. */
const camBallActionPosition = (projection, direction, width, height) => {
    const rimPositions = {
        top:    {x: 0, y: -height / 2},
        bottom: {x: 0, y: height / 2},
        left:   {x: -width / 2, y: 0},
        right:  {x: width / 2, y: 0},
    }
    const rim = rimPositions[direction]
    if (!rim) return {}
    const projected = projectCamBallOffset(rim.x, rim.y, projection) ?? rim
    return {
        left: `${width / 2 + projected.x - CAM_BALL_ACTION_ICON_SIZE / 2}px`,
        top: `${height / 2 + projected.y - CAM_BALL_ACTION_ICON_SIZE / 2}px`,
    }
}

/** Update mounted indicators when Cesium changes the CamBall's projected tilt. */
const updateCamBallActionPositions = (projection, padElement) => {
    if (!padElement) return
    const width = padElement.clientWidth || CAM_BALL_LAYOUT_SIZE
    const height = padElement.clientHeight || CAM_BALL_LAYOUT_SIZE
    const indicators = {
        top: padElement.querySelector('.replay-camera-cam-ball-action.action-top'),
        bottom: padElement.querySelector('.replay-camera-cam-ball-action.action-bottom'),
        left: padElement.querySelector('.replay-camera-cam-ball-action.action-left'),
        right: padElement.querySelector('.replay-camera-cam-ball-action.action-right'),
    }

    Object.entries(indicators).forEach(([direction, indicator]) => {
        if (!indicator) return
        const position = camBallActionPosition(projection, direction, width, height)
        if (indicator.style.left !== position.left) indicator.style.left = position.left
        if (indicator.style.top !== position.top) indicator.style.top = position.top
    })
}

const FLAT_CAM_BALL_PROJECTION = {tiltRadians: 0, tiltYRadians: 0, perspective: CAM_BALL_FLAT_PERSPECTIVE}
const FLAT_CAM_BALL_HITS = projectCamBallHits(FLAT_CAM_BALL_PROJECTION, CAM_BALL_LAYOUT_SIZE)

/** Keep CamBall commands from reaching widgets or map gestures underneath it. */
const preventBrowserDefault = event => {
    event.preventDefault()
    event.stopPropagation()
}

/** Render the shared rolling-ball zoom and pitch control on the map or during Replay preparation. */
export const ReplayCameraCamBall = ({mainScene = false, compactPreview = false} = {}) => {
    const video = useOptionalSnapshot(lgs.stores.ui.video)
    const replay = useOptionalSnapshot(lgs.stores.replay)
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const uiSettings = useOptionalSnapshot(lgs.settings?.ui)
    const camBall = uiSettings.camBall
    const followPitch = camBall?.followPitch === true
    const replayUserMode = resolveJourneyReplayUserMode({settings: uiSettings.replay, replay})
    const replayCamBallVisible = uiSettings.replay?.camBallVisibility?.[replayUserMode] !== false
    const _gesture = useRef(null)
    const [layout, setLayout] = useState(() => getCamBallLayout(compactPreview))
    const [size, setSize] = useState(layout.size)
    const [position, setPosition] = useState(() => getInitialCamBallPosition(compactPreview, layout))
    const _position = useRef(position)
    const _layout = useRef(layout)
    const _frame = useRef(null)
    const _surface = useRef(null)
    const _projection = useRef(FLAT_CAM_BALL_PROJECTION)
    const _pad = useRef(null)
    const _domeHit = useRef(null)
    const _gripHit = useRef(null)
    const _canvas = useRef(null)
    const _scene = useRef(null)
    const _crownMarks = useRef(null)
    const _northMark = useRef(null)
    const _gripMarks = useRef(null)
    const _crownAngle = useRef(0)
    const _lastPivotPulseTime = useRef(-Infinity)
    const _terrainTilt = useRef({
        tiltX: 0, tiltY: 0, targetX: 0, targetY: 0,
        lastSampleTime: -Infinity, lastUpdateTime: null, lastValidTime: -Infinity,
    })
    const _lastTap = useRef(null)
    const _touchResetTime = useRef(-Infinity)
    const _visualPosition = useRef({x: 0, y: 0})
    const [stick, setStick] = useState({x: 0, y: 0})
    const [action, setAction] = useState({x: 0, y: 0})
    const [sceneReady, setSceneReady] = useState(false)
    /** Clamp an absolute CamBall position away from every visible UI obstacle. */
    const setConstrainedPosition = useCallback(nextPosition => {
        const nextLayout = getCamBallLayout(compactPreview)
        const next = constrainCamBallPosition(nextPosition, nextLayout)
        _layout.current = nextLayout
        setLayout(current => {
            const sameBounds = Object.keys(nextLayout.bounds).every(key => current.bounds[key] === nextLayout.bounds[key])
            const sameObstacles = current.obstacles.length === nextLayout.obstacles.length
                && current.obstacles.every((obstacle, index) => {
                    const nextObstacle = nextLayout.obstacles[index]
                    return obstacle.left === nextObstacle.left && obstacle.top === nextObstacle.top
                        && obstacle.right === nextObstacle.right && obstacle.bottom === nextObstacle.bottom
                        && current.elements[index] === nextLayout.elements[index]
                })
            return sameBounds && sameObstacles && current.size === nextLayout.size ? current : nextLayout
        })
        setSize(current => current === nextLayout.size ? current : nextLayout.size)
        _position.current = next
        setPosition(current => current.left === next.left && current.top === next.top ? current : next)
    }, [compactPreview])
    /** Keep the Replay scene alive when its View preference only hides the control. */
    const available = (mainScene ? camBall?.visible !== false : true)
        && (mainScene ? !video.editing : video.editing === true && Boolean(journeySlug))
        && !video.preRecording && !video.exporting
        && !video.snapshot && !video.finalizing && !isJourneyReplayCameraActive(replay)
    const visible = available && (mainScene || replayCamBallVisible)

    /** Check camera ownership before accepting or continuing an input gesture. */
    const canInteract = useCallback(() => mainScene ? Boolean(mainCameraContext()) : canAdjustCamera(), [mainScene])

    /** Begin direct input only after any normal map orbit has stopped. */
    const beginInteraction = useCallback(() => mainScene ? beginMainCameraInput() : canAdjustCamera(), [mainScene])

    /** Reposition the CamBall from its non-interactive outer surface. */
    const startPositionDrag = useCallback(event => {
        if (event.button !== 0 || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)
            || _gesture.current
            || event.target.closest?.(CAM_BALL_CAMERA_SURFACE)) return false
        preventBrowserDefault(event)
        const target = _pad.current
        const origin = _position.current
        _gesture.current = {
            mode: 'move', target, pointerId: event.pointerId,
            originClientX: event.clientX, originClientY: event.clientY,
            originLeft: origin.left, originTop: origin.top,
        }
        target?.setPointerCapture?.(event.pointerId)
        return true
    }, [])

    /** Stop queued input and release capture without recentering the rolling ball. */
    const stop = useCallback(() => {
        const gesture = _gesture.current
        _gesture.current = null
        gesture?.cleanup?.()
        if (_frame.current !== null) cancelAnimationFrame(_frame.current)
        _frame.current = null
        const captureTarget = gesture?.captureTarget ?? gesture?.target
        if (captureTarget?.hasPointerCapture?.(gesture.pointerId)) {
            captureTarget.releasePointerCapture(gesture.pointerId)
        }
        setAction({x: 0, y: 0})
    }, [])

    /** Keep the Three.js dial and its fallback aligned with the same screen angle. */
    const placeCrown = useCallback(angle => {
        angle = CesiumMath.negativePiToPi(angle)
        if (Math.abs(angle - _crownAngle.current) < 1e-6) return
        _crownAngle.current = angle
        _crownMarks.current?.setAttribute('transform', `rotate(${CesiumMath.toDegrees(angle)})`)
        _northMark.current?.setAttribute('transform', `rotate(${CesiumMath.toDegrees(angle)})`)
        _gripMarks.current?.setAttribute('transform', `rotate(${CesiumMath.toDegrees(angle)})`)
        _scene.current?.setCrownAngle(angle)
    }, [])

    /** Face the chevron toward geographic north as the camera heading changes. */
    const syncCrownNorth = useCallback(() => {
        const heading = globalThis.lgs?.camera?.heading
        if (Number.isFinite(heading)) placeCrown(-heading)
    }, [placeCrown])

    /** Align the dial with camera pitch and the local terrain without changing its input surface. */
    const syncCamBallView = useCallback(() => {
        syncCrownNorth()
        const now = globalThis.performance?.now?.() ?? Date.now()
        const terrain = _terrainTilt.current
        if (now - terrain.lastSampleTime >= CAM_BALL_TERRAIN_SAMPLE_INTERVAL_MS) {
            terrain.lastSampleTime = now
            const measured = sampleCamBallTerrainTilt(
                globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene,
                globalThis.lgs?.camera ?? globalThis.lgs?.viewer?.camera,
                _pad.current,
            )
            advanceCamBallTerrainTilt(terrain, measured, now)
        }
        else {
            advanceCamBallTerrainTilt(terrain, null, now)
        }
        const livePitch = followPitch ? globalThis.lgs?.camera?.pitch : undefined
        const pitch = Number.isFinite(livePitch) ? livePitch : -CesiumMath.PI_OVER_TWO
        const progress = CesiumMath.clamp(1 + pitch / CesiumMath.PI_OVER_TWO, 0, 1)
        const tilt = Number((progress * CAM_BALL_MAX_VISUAL_TILT_DEGREES).toFixed(2))
        const terrainTiltX = Number(CesiumMath.toDegrees(terrain.tiltX).toFixed(2))
        const terrainTiltY = Number(CesiumMath.toDegrees(terrain.tiltY).toFixed(2))
        const perspective = Math.round(CesiumMath.lerp(CAM_BALL_FLAT_PERSPECTIVE, CAM_BALL_TILTED_PERSPECTIVE, progress))
        const style = _surface.current?.style
        const viewTiltValue = tilt.toFixed(2) + 'deg'
        const terrainTiltXValue = terrainTiltX.toFixed(2) + 'deg'
        const terrainTiltYValue = terrainTiltY.toFixed(2) + 'deg'
        const perspectiveValue = `${perspective}px`
        if (style?.getPropertyValue('--lgs-cam-ball-view-tilt') !== viewTiltValue
            || style?.getPropertyValue('--lgs-cam-ball-terrain-tilt-x') !== terrainTiltXValue
            || style?.getPropertyValue('--lgs-cam-ball-terrain-tilt-y') !== terrainTiltYValue
            || style?.getPropertyValue('--lgs-cam-ball-view-perspective') !== perspectiveValue) {
            style?.setProperty('--lgs-cam-ball-view-tilt', viewTiltValue)
            style?.setProperty('--lgs-cam-ball-terrain-tilt-x', terrainTiltXValue)
            style?.setProperty('--lgs-cam-ball-terrain-tilt-y', terrainTiltYValue)
            style?.setProperty('--lgs-cam-ball-view-perspective', perspectiveValue)
            _projection.current = {
                tiltRadians: CesiumMath.toRadians(Number((tilt + terrainTiltX).toFixed(2))),
                tiltYRadians: CesiumMath.toRadians(terrainTiltY),
                perspective,
            }
            const hits = projectCamBallHits(_projection.current, _pad.current?.clientHeight || CAM_BALL_LAYOUT_SIZE)
            _domeHit.current?.setAttribute('d', hits.dome)
            _gripHit.current?.setAttribute('d', hits.grip)
            updateCamBallActionPositions(_projection.current, _pad.current)
        }
    }, [followPitch, syncCrownNorth])

    /** Pulse the fixed departure marker when Replay azimuth rotates around it. */
    const animateReplayPivot = useCallback(() => {
        const now = globalThis.performance?.now?.() ?? Date.now()
        if (now - _lastPivotPulseTime.current < CAM_BALL_PIVOT_PULSE_INTERVAL_MS) return
        _lastPivotPulseTime.current = now
        requestCameraTargetPivotCompletionAnimation(
            globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene,
            globalThis.lgs?.camera ?? globalThis.lgs?.viewer?.camera,
        )
    }, [])

    /** Apply angular input and keep the fallback responsive without a Cesium camera. */
    const turnCrown = useCallback((delta, rotate) => {
        if (!Number.isFinite(delta) || Math.abs(delta) < 1e-6 || !rotate(delta)) return false
        if (rotate === rotateReplayCamera) animateReplayPivot()
        if (Number.isFinite(globalThis.lgs?.camera?.heading)) syncCrownNorth()
        else placeCrown(_crownAngle.current + delta)
        return true
    }, [animateReplayPivot, placeCrown, syncCrownNorth])

    /** Restore geographic north while keeping Replay's persisted angle relative to the route. */
    const resetNorth = useCallback(() => {
        if (!beginInteraction()) return
        if (mainScene) {
            if (resolveMainCameraOrbit()?.reset()) syncCrownNorth()
        }
        else {
            const heading = globalThis.lgs?.camera?.heading
            if (!Number.isFinite(heading)) return
            turnCrown(CesiumMath.negativePiToPi(heading), rotateReplayCamera)
        }
    }, [beginInteraction, mainScene, syncCrownNorth, turnCrown])

    /** Reset the camera orientation for a double click anywhere on the CamBall. */
    const doubleClick = useCallback(event => {
        preventBrowserDefault(event)
        if (event.timeStamp - _touchResetTime.current > DOUBLE_TAP_INTERVAL) resetNorth()
    }, [resetNorth])

    /** Capture a rotation-only gesture from the grip ring until its pointer is released. */
    const startGrip = useCallback(event => {
        if (event.button !== 0 || _gesture.current) return
        preventBrowserDefault(event)
        const rect = _pad.current.getBoundingClientRect()
        const projection = camBallProjectionFor(_projection.current, rect, _pad.current)
        const angle = crownPointerAngle(event, rect, projection)
        if (angle === null || !beginInteraction()) return
        const mainOrbit = mainScene ? resolveMainCameraOrbit() : null
        const rotate = mainScene ? mainOrbit?.rotate : rotateReplayCamera
        if (!rotate) return
        const target = event.target.closest?.(CAM_BALL_ROTATION_SURFACE)
        const captureTarget = _pad.current
        _gesture.current = {
            mode: 'rotate', target, captureTarget, pointerId: event.pointerId, rect, projection, angle, rotate, mainOrbit,
            pressX: event.clientX, pressY: event.clientY, pressTime: event.timeStamp,
            x: 0, y: 0, lastFrameTime: null,
            reversalAxis: null, reversalDistance: 0,
            lastClientX: event.clientX, lastClientY: event.clientY, activeAxis: null,
            originClientX: event.clientX, originClientY: event.clientY,
            originStickX: 0, originStickY: 0, axis: null,
        }
        captureTarget.setPointerCapture?.(event.pointerId)
    }, [beginInteraction, mainScene])

    /** Let focused keyboard users rotate the map in five degree steps. */
    const gripKeyDown = useCallback(event => {
        if (event.key === 'Escape') {
            preventBrowserDefault(event)
            stop()
            return
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        preventBrowserDefault(event)
        if (_gesture.current || !beginInteraction()) return
        const rotate = mainScene ? resolveMainCameraOrbit()?.rotate : rotateReplayCamera
        if (rotate) turnCrown(CesiumMath.toRadians(event.key === 'ArrowRight' ? 5 : -5), rotate)
    }, [beginInteraction, mainScene, stop, turnCrown])

    /** Merge only height and pitch, preserving azimuth and the selected altitude mode. */
    const adjust = useCallback((x, y, scale = 1, gesture) => {
        if (mainScene) {
            adjustMainCamera(x, y, scale, gesture)
            return
        }
        if (!canAdjustCamera()) return
        const current = currentJourneyReplayCameraSettings()
        const altitude = Math.max(10, Math.min(100000, current.altitude * Math.exp(-x * scale)))
        // Keep sub-degree input across frames because Replay camera settings round pitch to degrees.
        if (gesture && Number.isFinite(gesture.replayPitchCommitted)
            && current.pitch !== gesture.replayPitchCommitted) {
            gesture.replayPitch = current.pitch
            gesture.replayPitchCommitted = current.pitch
        }
        const replayPitchBase = gesture && Number.isFinite(gesture.replayPitch)
            ? gesture.replayPitch
            : current.pitch
        const requestedPitch = Math.max(
            -89,
            Math.min(-5, replayPitchBase - y * CAM_BALL_PITCH_DEGREES_PER_SECOND * scale),
        )
        const pitch = Math.round(requestedPitch)
        if (gesture) {
            gesture.replayPitch = requestedPitch
        }
        if (altitude !== current.altitude || pitch !== current.pitch) {
            const next = globalThis.__?.ui?.replay?.updatePreparationCamera?.(
                {altitude, pitch},
                {preserveCameraRange: true},
            )
            if (gesture && next) {
                gesture.replayPitchCommitted = next.pitch
                if (next.pitch !== current.pitch) gesture.replayPitch = next.pitch
            }
        }
    }, [mainScene])

    /** Apply held deflection at an elapsed-time rate until release or a lifecycle change. */
    const applyHeld = useCallback(timestamp => {
        if (_frame.current !== null) cancelAnimationFrame(_frame.current)
        _frame.current = null
        const gesture = _gesture.current
        if (!gesture) return
        if (!canInteract()) {
            stop()
            return
        }
        const x = gesture.axis === 'vertical' ? 0 : gesture.x
        const y = gesture.axis === 'horizontal' ? 0 : gesture.y
        if (x === 0 && y === 0) {
            gesture.lastFrameTime = null
            return
        }
        const currentTime = Number.isFinite(timestamp) ? timestamp : null
        // Bound a resumed frame so browser suspension cannot produce a camera jump.
        const elapsedSeconds = currentTime === null || gesture.lastFrameTime === null
            ? 1 / 60
            : Math.max(0, Math.min(0.1, (currentTime - gesture.lastFrameTime) / 1000))
        gesture.lastFrameTime = currentTime
        const speed = cameraAdjustmentSpeed(gesture.precision)
        adjust(x, y, elapsedSeconds * CAM_BALL_POINTER_SENSITIVITY * speed, gesture)
        if (_gesture.current === gesture) _frame.current = requestAnimationFrame(gesture.applyHeld)
    }, [adjust, canInteract, stop])

    /** Use the dome drag deflection as the held camera adjustment rate. */
    const move = useCallback(event => {
        const gesture = _gesture.current
        if (!gesture || gesture.pointerId !== event.pointerId) return
        preventBrowserDefault(event)
        if (gesture.mode === 'move') {
            setConstrainedPosition({
                left: gesture.originLeft + event.clientX - gesture.originClientX,
                top: gesture.originTop + event.clientY - gesture.originClientY,
            })
            return
        }
        if (gesture.mode !== 'rotate' && !isPointerInsideCamBall(event, gesture.rect)) {
            stop()
            return
        }
        if (Math.hypot(event.clientX - gesture.pressX, event.clientY - gesture.pressY) > TAP_TRAVEL_LIMIT) gesture.dragged = true
        if (gesture.mode === 'rotate') {
            if (!canInteract()) {
                stop()
                return
            }
            const angle = crownPointerAngle(event, gesture.rect, gesture.projection)
            if (angle !== null && gesture.angle !== null) {
                const delta = angle - gesture.angle
                turnCrown(Math.atan2(Math.sin(delta), Math.cos(delta)) * CROWN_SENSITIVITY, gesture.rotate)
            }
            gesture.angle = angle
            return
        }
        gesture.precision = event.ctrlKey
        const radius = Math.max(1, Math.min(gesture.rect.width, gesture.rect.height) * 0.2)
        const pointer = camBallPointerPixels(event, gesture.rect, gesture.projection)
        if (!pointer) return
        let deltaPlaneX = pointer.x - gesture.originPlaneX
        let deltaPlaneY = pointer.y - gesture.originPlaneY
        const movementX = pointer.x - gesture.lastPlaneX
        const movementY = pointer.y - gesture.lastPlaneY
        const movementMagnitude = Math.max(Math.abs(movementX), Math.abs(movementY))
        const movementAxis = Math.abs(movementX) >= Math.abs(movementY) ? 'horizontal' : 'vertical'
        const directionAxis = event.ctrlKey ? gesture.axis : gesture.axis ? null : gesture.activeAxis
        const directionMovement = directionAxis === 'horizontal' ? movementX : movementY
        const directionDeflection = directionAxis === 'horizontal' ? gesture.x : gesture.y
        const projectedX = gesture.originStickX + deltaPlaneX / radius
        const projectedY = gesture.originStickY + deltaPlaneY / radius
        const projectedAxis = Math.abs(projectedX) >= Math.abs(projectedY) ? 'horizontal' : 'vertical'
        const pointerSelectsAnotherAxis = !event.ctrlKey && directionAxis && projectedAxis !== directionAxis
        const returnedToOrigin = Math.hypot(deltaPlaneX, deltaPlaneY) < 0.5
        const directionReversed = directionAxis && !pointerSelectsAnotherAxis && !returnedToOrigin && directionDeflection !== 0
            && Math.sign(directionMovement) !== Math.sign(directionDeflection)
        if (directionReversed) {
            gesture.reversalDistance = gesture.reversalAxis === directionAxis
                ? gesture.reversalDistance + Math.abs(directionMovement)
                : Math.abs(directionMovement)
            gesture.reversalAxis = directionAxis
        }
        else {
            gesture.reversalAxis = null
            gesture.reversalDistance = 0
        }
        if (directionReversed && gesture.reversalDistance >= CAM_BALL_DIRECTION_REVERSAL_DISTANCE) {
            // Rebase at the latest pointer sample when the drag reverses, so it responds immediately.
            gesture.originPlaneX = gesture.lastPlaneX
            gesture.originPlaneY = gesture.lastPlaneY
            gesture.originStickX = 0
            gesture.originStickY = 0
            deltaPlaneX = movementX
            deltaPlaneY = movementY
            gesture.reversalAxis = null
            gesture.reversalDistance = 0
        }
        let nextX
        let nextY
        if (event.ctrlKey) {
            if (!gesture.axis) {
                // Wait for a deliberate movement, then retain that axis until Ctrl is released.
                if (Math.max(Math.abs(deltaPlaneX), Math.abs(deltaPlaneY)) >= 3) {
                    gesture.axis = Math.abs(deltaPlaneX) >= Math.abs(deltaPlaneY) ? 'horizontal' : 'vertical'
                }
                else {
                    nextX = gesture.x
                    nextY = gesture.y
                }
            }
            if (gesture.axis === 'horizontal') {
                nextX = Math.max(-1, Math.min(1, gesture.originStickX + deltaPlaneX / radius))
                nextY = 0
            }
            else if (gesture.axis === 'vertical') {
                nextX = 0
                nextY = Math.max(-1, Math.min(1, gesture.originStickY + deltaPlaneY / radius))
            }
        }
        else {
            if (movementMagnitude >= 3 && gesture.activeAxis && movementAxis !== gesture.activeAxis) {
                gesture.originPlaneX = gesture.lastPlaneX
                gesture.originPlaneY = gesture.lastPlaneY
                gesture.originStickX = 0
                gesture.originStickY = 0
                // Rebase the current sample too, so the previous axis stops contributing immediately.
                deltaPlaneX = pointer.x - gesture.originPlaneX
                deltaPlaneY = pointer.y - gesture.originPlaneY
            }
            if (gesture.axis) {
                gesture.originPlaneX = pointer.x
                gesture.originPlaneY = pointer.y
                gesture.originStickX = gesture.x
                gesture.originStickY = gesture.y
                gesture.axis = null
                deltaPlaneX = 0
                deltaPlaneY = 0
            }
            nextX = gesture.originStickX + deltaPlaneX / radius
            nextY = gesture.originStickY + deltaPlaneY / radius
            // Give each direction a 90-degree sector, with exact diagonals assigned to zoom.
            if (Math.abs(nextX) >= Math.abs(nextY)) {
                nextX = CesiumMath.clamp(nextX, -1, 1)
                nextY = 0
            }
            else {
                nextX = 0
                nextY = CesiumMath.clamp(nextY, -1, 1)
            }
            if (movementMagnitude >= 3) gesture.activeAxis = movementAxis
            else if (nextX !== 0 || nextY !== 0) gesture.activeAxis = Math.abs(nextX) >= Math.abs(nextY) ? 'horizontal' : 'vertical'
        }
        gesture.lastPlaneX = pointer.x
        gesture.lastPlaneY = pointer.y
        gesture.x = nextX
        gesture.y = nextY
        gesture.moved ||= nextX !== gesture.originStickX || nextY !== gesture.originStickY
        setStick({x: gesture.x, y: gesture.y})
        const x = gesture.axis === 'vertical' ? 0 : nextX
        const y = gesture.axis === 'horizontal' ? 0 : nextY
        setAction({x, y})
        if (x !== 0 || y !== 0) {
            if (_frame.current === null) _frame.current = requestAnimationFrame(gesture.applyHeld)
        }
        else {
            if (_frame.current !== null) cancelAnimationFrame(_frame.current)
            _frame.current = null
            gesture.lastFrameTime = null
        }
    }, [canInteract, setConstrainedPosition, stop, turnCrown])

    /** Capture input on the dome hit area for pitch and zoom. */
    const start = useCallback(event => {
        const target = event.target.closest?.('.replay-camera-cam-ball-dome-hit')
        if (event.button !== 0 || _gesture.current || !target) return
        if (!beginInteraction()) return
        preventBrowserDefault(event)
        const rect = event.currentTarget.getBoundingClientRect()
        const projection = camBallProjectionFor(_projection.current, rect, event.currentTarget)
        const origin = camBallPointerPixels(event, rect, projection)
        if (!origin) return
        // Start from the current camera view before any held pitch frame can run.
        const mainOrbit = mainScene ? resolveMainCameraOrbit() : null
        const replayPitch = mainScene ? null : currentJourneyReplayCameraSettings().pitch
        const captureTarget = _pad.current
        _gesture.current = {
            mode: 'adjust', target, captureTarget, precision: event.ctrlKey, pointerId: event.pointerId, rect, projection,
            pressX: event.clientX, pressY: event.clientY, pressTime: event.timeStamp,
            x: 0, y: 0, lastFrameTime: null, applyHeld,
            replayPitch,
            replayPitchCommitted: replayPitch,
            reversalAxis: null, reversalDistance: 0,
            mainOrbit,
            lastPlaneX: origin.x, lastPlaneY: origin.y,
            activeAxis: null,
            originPlaneX: origin.x, originPlaneY: origin.y,
            originStickX: 0, originStickY: 0, axis: null,
        }
        captureTarget.setPointerCapture?.(event.pointerId)
    }, [applyHeld, beginInteraction, mainScene])

    /** End only the pointer gesture owned by this CamBall. */
    const end = useCallback(event => {
        const gesture = _gesture.current
        if (gesture?.pointerId !== event.pointerId) return
        preventBrowserDefault(event)
        if (gesture.mode === 'move') {
            stop()
            return
        }
        const released = event.type === 'pointerup'
        const insideCamBall = isPointerInsideCamBall(event, gesture.rect)
        if (!insideCamBall) {
            stop()
            if (event.pointerType === 'touch') _lastTap.current = null
            return
        }
        if (released && gesture.moved && gesture.lastFrameTime === null) applyHeld()
        stop()
        if (event.pointerType !== 'touch') return
        const previous = _lastTap.current
        _lastTap.current = null
        if (!released || gesture.dragged || event.timeStamp - gesture.pressTime > DOUBLE_TAP_INTERVAL
            || Math.hypot(event.clientX - gesture.pressX, event.clientY - gesture.pressY) > TAP_TRAVEL_LIMIT) return
        if (previous?.target === gesture.target && event.timeStamp - previous.time <= DOUBLE_TAP_INTERVAL
            && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= 2 * TAP_TRAVEL_LIMIT) {
            _touchResetTime.current = event.timeStamp
            resetNorth()
            return
        }
        _lastTap.current = {target: gesture.target, time: event.timeStamp, x: event.clientX, y: event.clientY}
    }, [applyHeld, resetNorth, stop])

    /** Keep focus-scoped keyboard axes available without visible direction buttons. */
    const keyDown = useCallback(event => {
        const direction = {
            ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        }[event.key]
        if (event.key === 'Escape') {
            preventBrowserDefault(event)
            stop()
            return
        }
        if (!direction || !beginInteraction()) return
        preventBrowserDefault(event)
        setStick({x: direction[0], y: direction[1]})
        setAction({x: direction[0], y: direction[1]})
        adjust(direction[0], direction[1], 0.1 * cameraAdjustmentSpeed(event.ctrlKey))
    }, [adjust, beginInteraction, stop])

    /** Clear transient keyboard feedback while keeping the ball at its rolled position. */
    const keyUp = useCallback(event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
        preventBrowserDefault(event)
        setAction({x: 0, y: 0})
    }, [])

    /** Clear an earlier keyboard focus when the user returns to pointer input. */
    const clearPointerFocus = useCallback(event => {
        if (_gesture.current) return
        const activeElement = event.currentTarget.ownerDocument.activeElement
        if (event.currentTarget.contains(activeElement)) activeElement.blur()
    }, [])

    /** Route outer-surface drags to positioning without intercepting camera controls. */
    const pointerDownCapture = useCallback(event => {
        clearPointerFocus(event)
        startPositionDrag(event)
    }, [clearPointerFocus, startPositionDrag])

    const handleSceneContextLost = useCallback(() => setSceneReady(false), [])
    const handleSceneContextRestored = useCallback(() => setSceneReady(true), [])

    useEffect(() => {
        /** Update held speed even when the pointer stays in the same displaced position. */
        const updatePrecision = event => {
            const gesture = _gesture.current
            if (event.key === 'Control' && gesture?.mode === 'adjust') {
                gesture.precision = event.type === 'keydown'
            }
        }
        window.addEventListener('blur', stop)
        window.addEventListener('keydown', updatePrecision)
        window.addEventListener('keyup', updatePrecision)
        return () => {
            window.removeEventListener('blur', stop)
            window.removeEventListener('keydown', updatePrecision)
            window.removeEventListener('keyup', updatePrecision)
            _lastTap.current = null
            stop()
        }
    }, [available, mainScene, journeySlug, replay.userMode, stop])

    useEffect(() => {
        if (!available) return undefined
        const canvas = globalThis.lgs?.canvas ?? globalThis.lgs?.viewer?.scene?.canvas
        const preview = document.querySelector('.replay-expert-editor__preview-area')
        let frame = null
        const observedElements = new Set()
        let resizeObserver = null
        /** Observe each live UI obstacle so opening, resizing, or moving a panel repositions the CamBall. */
        const observeLayoutElements = () => {
            const targets = [
                canvas,
                preview,
                document.querySelector(`.lgs-widget-container[data-widget="${VIDEO_CROP_ZONE}"] .crop-zone`),
                ..._layout.current.elements,
            ].filter(Boolean)
            targets.forEach(element => {
                if (observedElements.has(element)) return
                observedElements.add(element)
                resizeObserver?.observe(element)
            })
        }
        /** Clamp the existing screen position after a viewer or UI layout change. */
        const updatePosition = () => {
            frame = null
            setConstrainedPosition(_position.current)
            observeLayoutElements()
        }
        /** Coalesce repeated resize notifications into one animation frame. */
        const scheduleUpdate = () => {
            if (frame === null) frame = requestAnimationFrame(updatePosition)
        }
        resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleUpdate)
        const isCamBallMutation = record => {
            const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement
            if (target?.closest?.('.replay-camera-cam-ball-layer')) return true
            return record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].every(node => {
                const element = node.nodeType === 1 ? node : node.parentElement
                return element?.closest?.('.replay-camera-cam-ball-layer')
            })
        }
        const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(records => {
            if (records.some(record => !isCamBallMutation(record))) scheduleUpdate()
        })
        if (document.body) {
            mutationObserver?.observe(document.body, {
                attributes: true,
                attributeFilter: ['class', 'hidden', 'open', 'style'],
                childList: true,
                subtree: true,
            })
        }
        window.addEventListener('resize', scheduleUpdate)
        globalThis.visualViewport?.addEventListener('resize', scheduleUpdate)
        globalThis.visualViewport?.addEventListener('scroll', scheduleUpdate)
        updatePosition()

        return () => {
            if (frame !== null) cancelAnimationFrame(frame)
            resizeObserver?.disconnect()
            mutationObserver?.disconnect()
            window.removeEventListener('resize', scheduleUpdate)
            globalThis.visualViewport?.removeEventListener('resize', scheduleUpdate)
            globalThis.visualViewport?.removeEventListener('scroll', scheduleUpdate)
        }
    }, [available, compactPreview, setConstrainedPosition, video.replayExpertEditorActive])

    useLayoutEffect(() => {
        if (available) setConstrainedPosition(_position.current)
    }, [available, compactPreview, setConstrainedPosition])

    useEffect(() => {
        if (!available) return
        syncCamBallView()
        return globalThis.lgs?.scene?.postRender?.addEventListener(syncCamBallView)
    }, [available, syncCamBallView])

    useEffect(() => {
        const canvasElement = _canvas.current
        const padElement = _pad.current
        if (!available || !canvasElement || !padElement) return
        setSceneReady(false)
        let cancelled = false
        let camBallScene
        import('./ReplayCameraCamBallScene').then(({createReplayCameraCamBallScene}) => {
            if (cancelled) return
            try {
                camBallScene = createReplayCameraCamBallScene({
                    canvas: canvasElement,
                    padElement,
                    mapScene: globalThis.lgs?.scene,
                    onContextLost: handleSceneContextLost,
                    onContextRestored: handleSceneContextRestored,
                })
                _scene.current = camBallScene
                camBallScene.setPosition(_visualPosition.current)
                camBallScene.setCrownAngle(_crownAngle.current)
                setSceneReady(true)
            }
            catch (error) {
                console.warn('Replay CamBall could not initialize its Three.js surface', error)
            }
        }).catch(error => {
            if (!cancelled) console.warn('Replay CamBall could not load its Three.js surface', error)
        })
        return () => {
            cancelled = true
            camBallScene?.dispose()
            if (_scene.current === camBallScene) _scene.current = null
            setSceneReady(false)
        }
    }, [available, handleSceneContextLost, handleSceneContextRestored])

    useEffect(() => {
        _visualPosition.current = stick
        _scene.current?.setPosition(stick)
    }, [stick])

    if (!available) return null

    const renderedSize = size > 0 ? Math.min(size, layout.size) : layout.size
    const renderedPosition = constrainCamBallPosition(position, {...layout, size: renderedSize})
    const scale = Math.floor((renderedSize / CAM_BALL_LAYOUT_SIZE) * 1_000_000) / 1_000_000
    const shouldScale = compactPreview || renderedSize < CAM_BALL_LAYOUT_SIZE
    return (
        <div className={`replay-camera-cam-ball-layer${compactPreview ? ' is-compact-preview' : ''}${visible ? '' : ' is-replay-hidden'}`}
             style={{zIndex: 'var(--lgs-tools-ui-zindex)'}} aria-hidden={!visible}>
            <div className="replay-camera-cam-ball-shell" style={{
                left: `${renderedPosition.left}px`,
                top: `${renderedPosition.top}px`,
                visibility: visible && (!shouldScale || renderedSize > 0) ? 'visible' : 'hidden',
                pointerEvents: visible ? 'auto' : 'none',
                ...(shouldScale ? {
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                } : {}),
            }}>
                <div ref={_surface} className="replay-camera-cam-ball">
                    <div ref={_pad} className={`replay-camera-cam-ball-pad lgs-card wa-theme-lgs1920-on-map${sceneReady ? ' is-threejs-ready' : ''}`}
                         role="group" tabIndex={0}
                         aria-label="Drag up or down to adjust pitch, and left or right to zoom"
                         aria-description="Drag the outer edge to move the camera control."
                         aria-roledescription="camera control"
                         onKeyDown={keyDown} onKeyUp={keyUp} onBlur={stop}
                         onPointerDownCapture={pointerDownCapture} onPointerDown={start} onPointerMove={move} onPointerUp={end}
                         onPointerCancel={end} onLostPointerCapture={stop} onContextMenu={preventBrowserDefault}
                         onDoubleClick={doubleClick} onWheel={preventBrowserDefault}>
                        <div className="replay-camera-cam-ball-visual" aria-hidden="true">
                            <canvas ref={_canvas} className="replay-camera-cam-ball-canvas"/>
                            <svg className="replay-camera-cam-ball-crown" viewBox="0 0 100 100">
                                <ellipse className="replay-camera-cam-ball-crown-fallback replay-camera-cam-ball-crown-band"
                                         cx="50" cy="54" rx="34" ry="32" aria-hidden="true"/>
                                <ellipse className="replay-camera-cam-ball-crown-fallback replay-camera-cam-ball-crown-band replay-camera-cam-ball-grip-band"
                                         cx="50" cy="54" rx="28.5" ry="26.5" aria-hidden="true"/>
                                <g className="replay-camera-cam-ball-crown-fallback replay-camera-cam-ball-compass-marks"
                                   transform="translate(50 54) scale(0.83 0.78)" aria-hidden="true">
                                    <path ref={_crownMarks}
                                          d="M27.8 -27.8 30.2 -30.2 M38 0 44 0 M27.8 27.8 30.2 30.2 M0 38 0 44 M-27.8 27.8 -30.2 30.2 M-38 0 -44 0 M-27.8 -27.8 -30.2 -30.2"/>
                                    <path ref={_northMark} className="replay-camera-cam-ball-north-mark"
                                          d="M-3 -39 0 -44 3 -39 Z"/>
                                </g>
                                <g className="replay-camera-cam-ball-crown-fallback replay-camera-cam-ball-grip-marks"
                                   transform="translate(50 54) scale(1 0.93)" aria-hidden="true">
                                    <circle ref={_gripMarks} r="28.5"/>
                                </g>
                            </svg>
                            <span className="replay-camera-cam-ball-dome-fallback"/>
                        </div>
                        <svg className="replay-camera-cam-ball-touch-surface" viewBox="0 0 100 100">
                            <path ref={_gripHit} className="replay-camera-cam-ball-grip-hit"
                                  d={FLAT_CAM_BALL_HITS.grip} fillRule="evenodd" role="group" tabIndex={0}
                                  aria-label={UI_ACTIONS.camBallGripRing.label}
                                  onPointerDown={startGrip} onKeyDown={gripKeyDown}/>
                            <path ref={_domeHit} className="replay-camera-cam-ball-dome-hit"
                                  d={FLAT_CAM_BALL_HITS.dome} aria-hidden="true"/>
                        </svg>
                        {action.y !== 0 && <WaIcon
                            {...(action.y < 0 ? UI_ACTIONS.camBallPitchUp.icon : UI_ACTIONS.camBallPitchDown.icon)}
                            className={`replay-camera-cam-ball-action ${action.y < 0 ? 'action-top' : 'action-bottom'}${
                                followPitch ? ' is-plane-aligned' : ''
                            }`}
                            style={camBallActionPosition(_projection.current, action.y < 0 ? 'top' : 'bottom',
                                _pad.current?.clientWidth || CAM_BALL_LAYOUT_SIZE,
                                _pad.current?.clientHeight || CAM_BALL_LAYOUT_SIZE)}
                            aria-hidden="true"/>}
                        {action.x !== 0 && <WaIcon
                            {...(action.x < 0 ? UI_ACTIONS.camBallZoomOut.icon : UI_ACTIONS.camBallZoomIn.icon)}
                            className={`replay-camera-cam-ball-action ${action.x < 0 ? 'action-left' : 'action-right'}${
                                followPitch ? ' is-plane-aligned' : ''
                            }`}
                            style={camBallActionPosition(_projection.current, action.x < 0 ? 'left' : 'right',
                                _pad.current?.clientWidth || CAM_BALL_LAYOUT_SIZE,
                                _pad.current?.clientHeight || CAM_BALL_LAYOUT_SIZE)}
                            aria-hidden="true"/>}
                    </div>
                </div>
            </div>
        </div>
    )
}
