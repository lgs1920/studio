/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraTarget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2024-10-12
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {isCameraOwnedByReplay} from '@Core/ui/replay/ReplayCameraOwnership'
import {canvasToClientCoordinates, clientToCanvasCoordinates} from '@Utils/cesium/CanvasCoordinateUtils'
import {snapdom} from '@zumer/snapdom'
import {
    consumeMainSceneCameraPivotSnap,
    getMainSceneCameraPivot,
    pickMainSceneWorldPosition,
    registerMainSceneCameraPivotBillboard,
    recenterMainSceneCameraPivot,
    setMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'
import {
    BillboardGraphics,
    Cartesian2,
    Cartesian3,
    Cartographic,
    HeightReference,
    HorizontalOrigin,
    Math as CesiumMath,
    SceneMode,
    VerticalOrigin,
} from 'cesium'
import {useCallback, useEffect, useLayoutEffect, useRef} from 'react'
import {proxy, useSnapshot} from 'valtio/index'

const PIVOT_DRAG_HIT_SLOP = 14
const PIVOT_DRAG_THRESHOLD = 5
const PIVOT_LONG_PRESS_DURATION = 500
const PIVOT_DOUBLE_TAP_INTERVAL = 350
const PIVOT_DOUBLE_TAP_DISTANCE = 24
const PIVOT_BILLBOARD_CAPTURE_SCALE = 2
const PIVOT_BILLBOARD_ID = 'lgs1920.camera-target-pivot'
const CAMERA_TARGET_PIVOT_COMPLETION_EVENT = 'lgs:camera-target-pivot-completion'

/**
 * Ask the mounted pivot marker to show its completion pulse for the active map camera.
 * @param {Object} scene - The Cesium scene whose pivot was changed.
 * @param {Object} camera - The Cesium camera associated with the changed pivot.
 * @returns {boolean} Whether the animation request was dispatched.
 */
export const requestCameraTargetPivotCompletionAnimation = (scene, camera) => {
    const eventTarget = globalThis.window
    if (!scene || !camera || typeof eventTarget?.dispatchEvent !== 'function'
        || typeof globalThis.CustomEvent !== 'function') {
        return false
    }

    eventTarget.dispatchEvent(new globalThis.CustomEvent(CAMERA_TARGET_PIVOT_COMPLETION_EVENT, {
        detail: {camera, scene},
    }))
    return true
}

/** Return the pointer's distance from the start of its pivot gesture. */
const getPointerDistance = (event, currentDrag) => Math.hypot(
    event.clientX - currentDrag.startClientX,
    event.clientY - currentDrag.startClientY,
)

/** Build a cancellation event that clears Cesium's active pointer state. */
const createCesiumPointerCancelEvent = currentDrag => {
    const cancelEvent = typeof PointerEvent === 'function'
        ? new PointerEvent('pointercancel', {
            bubbles: true,
            cancelable: false,
            pointerId: currentDrag.pointerId,
            pointerType: currentDrag.pointerType,
            clientX: currentDrag.lastClientX,
            clientY: currentDrag.lastClientY,
        })
        : new Event('pointercancel', {bubbles: true})
    if (typeof PointerEvent !== 'function') {
        Object.defineProperties(cancelEvent, {
            pointerId: {value: currentDrag.pointerId},
            pointerType: {value: currentDrag.pointerType},
            clientX: {value: currentDrag.lastClientX},
            clientY: {value: currentDrag.lastClientY},
        })
    }
    Object.defineProperty(cancelEvent, 'cameraTargetPivotPointerCancel', {value: true})
    return cancelEvent
}

const mapCameraContext = () => {
    const studio = globalThis.lgs
    const scene = studio?.scene ?? studio?.viewer?.scene
    const camera = studio?.camera ?? studio?.viewer?.camera
    const canvas = scene?.canvas
    return scene && camera && canvas ? {scene, camera, canvas, viewer: studio?.viewer} : null
}

/** Detect an active Replay preparation that owns the visible map composition. */
const isReplayPreparationActive = studio => {
    const video = studio?.stores?.ui?.video
    const replay = studio?.stores?.replay
    return !video?.preRecording && !video?.exporting && !video?.snapshot && !video?.finalizing
        && (video?.replayExpertEditorActive === true
            || (video?.editing === true && (replay?.basicPreparationActive === true
                || (video.timelinePreviewActive === true && replay?.recordingSync === true))))
}

/**
 * Resolve the Replay departure anchor on rendered terrain without changing the saved map pivot.
 * Use ellipsoid height until its rendered terrain tile supplies a surface height.
 * @returns {Cartesian3|null} World-space position for the Replay departure marker.
 */
const replayCameraPivotPosition = scene => {
    const replay = globalThis.lgs?.stores?.replay
    const frameState = replay?.dynamicFrameState
    const targets = [
        replay?.replayStartSample,
        frameState?.intent?.scene?.cameraCommand?.target,
        frameState?.intent?.scene?.cameraPose?.target,
        frameState?.intent?.replay?.sample,
        frameState?.sample,
        replay?.liveSample,
        replay?.sample,
    ]
    for (const target of targets) {
        if (target?.longitude === null || target?.longitude === undefined || target?.longitude === ''
            || target?.latitude === null || target?.latitude === undefined || target?.latitude === '') {
            continue
        }
        const longitude = Number(target.longitude)
        const latitude = Number(target.latitude)
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue
        const cartographic = Cartographic.fromDegrees(longitude, latitude)
        const globe = scene?.globe
        const terrainHeight = globe?.getHeight?.(cartographic)
        return Cartesian3.fromDegrees(
            longitude,
            latitude,
            Number.isFinite(terrainHeight) ? terrainHeight : 0,
        )
    }

    return null
}

const mainCameraContext = () => {
    const studio = globalThis.lgs
    const context = mapCameraContext()
    if (!context) return null
    const {scene, camera, canvas} = context
    const controller = scene?.screenSpaceCameraController
    const video = studio?.stores?.ui?.video
    const replayPreparation = isReplayPreparationActive(studio)
    if (!scene || !camera || !canvas || !controller || scene.mode !== SceneMode.SCENE3D
        || (video?.editing && !replayPreparation)
        || video?.preRecording || video?.exporting || video?.snapshot || video?.finalizing
        || studio?.stores?.ui?.mainUI?.panorama?.active || studio?.stores?.ui?.mainUI?.cameraFlight?.running
        || isCameraOwnedByReplay(camera)) return null
    return {scene, camera, canvas, replayPreparation}
}

const clientToCanvasPosition = (canvas, clientX, clientY) => {
    const position = clientToCanvasCoordinates(canvas, {x: clientX, y: clientY})
    if (!position) return null
    return new Cartesian2(
        CesiumMath.clamp(position.x, 0, canvas.clientWidth),
        CesiumMath.clamp(position.y, 0, canvas.clientHeight),
    )
}

/** The Cesium map reticle owns pivot selection independently of the CamBall widget.
 * @param {{forceVisible?: boolean}} props - Keep the pivot visible during Replay.
 * @returns {JSX.Element} Interactive map camera pivot marker.
 */
export const CameraTarget = ({forceVisible = false}) => {
    const box = useRef(null)
    const drag = useRef(null)
    const pendingPivotPointer = useRef(null)
    const lastTap = useRef(null)
    const billboard = useRef(null)
    const billboardCaptureRequest = useRef(0)
    const camera = useSnapshot(proxy(lgs.settings.ui.camera))
    const markerVisible = camera.targetIcon.show || forceVisible
    const activeMapContext = mapCameraContext()
    const activeScene = activeMapContext?.scene
    const activeCamera = activeMapContext?.camera
    const activeViewer = activeMapContext?.viewer

    /** Position the standard pivot marker at the active map or Replay pivot. */
    const updateMarkerPosition = useCallback(() => {
        const element = box.current
        const context = mapCameraContext()
        if (!element || !context) return
        const {canvas} = context
        const canvasRect = canvas.getBoundingClientRect()
        const canvasWidth = canvas.clientWidth || canvasRect.width
        const canvasHeight = canvas.clientHeight || canvasRect.height
        if (!canvasRect.width || !canvasRect.height || !canvasWidth || !canvasHeight) return
        const currentDrag = drag.current
        const pivot = currentDrag
            ? null
            : getMainSceneCameraPivot(context.scene, context.camera)
                ?? (forceVisible ? replayCameraPivotPosition(context.scene) : null)
        const screenPosition = currentDrag
            ? clientToCanvasPosition(
                canvas,
                currentDrag.lastClientX + currentDrag.pointerOffsetX,
                currentDrag.lastClientY + currentDrag.pointerOffsetY,
            )
            : pivot
                ? context.scene.cartesianToCanvasCoordinates?.(pivot)
                : new Cartesian2(canvasWidth / 2, canvasHeight / 2)
        if (!Number.isFinite(screenPosition?.x) || !Number.isFinite(screenPosition?.y)) {
            const state = billboard.current
            if (state?.scene === context.scene && state.camera === context.camera && state.visible) {
                state.visible = false
                state.visibility?.setVisible(false)
            }
            if (forceVisible) {
                element.classList.add('camera-target--billboard-dom-fallback')
                element.style.visibility = ''
                return
            }
            if (pivot) element.style.visibility = 'hidden'
            return
        }
        element.style.visibility = ''
        const state = billboard.current
        if (state?.scene === context.scene && state.camera === context.camera) {
            const worldPosition = currentDrag || !pivot
                ? pickMainSceneWorldPosition(context.scene, context.camera, screenPosition)
                : pivot
            const shouldShow = markerVisible && Boolean(worldPosition)
            if (worldPosition && !Cartesian3.equals(state.position, worldPosition)) {
                state.position = Cartesian3.clone(worldPosition, state.position ?? new Cartesian3())
                state.entity.position = Cartesian3.clone(state.position)
                context.scene.requestRender?.()
            }
            if (state.visible !== shouldShow) {
                state.visible = shouldShow
                state.visibility?.setVisible(shouldShow)
            }
            element.classList.toggle('camera-target--billboard-dom-fallback', !worldPosition)
        }
        const parent = element.offsetParent ?? element.parentElement
        const parentRect = parent?.getBoundingClientRect?.()
        if (!parentRect) return
        const clientPosition = canvasToClientCoordinates(canvas, screenPosition)
        if (!clientPosition) return
        const {x: clientX, y: clientY} = clientPosition
        const scaleX = parent.clientWidth && parentRect.width ? parent.clientWidth / parentRect.width : 1
        const scaleY = parent.clientHeight && parentRect.height ? parent.clientHeight / parentRect.height : 1
        const snapPosition = consumeMainSceneCameraPivotSnap(context.scene, context.camera)
        const previousTransition = element.style.transition
        if (snapPosition) element.style.transition = 'none'
        element.style.left = `${(clientX - parentRect.left) * scaleX - parent.clientLeft - element.offsetWidth / 2}px`
        element.style.top = `${(clientY - parentRect.top) * scaleY - parent.clientTop - element.offsetHeight / 2}px`
        if (snapPosition) {
            void element.getBoundingClientRect()
            element.style.transition = previousTransition
        }
    }, [forceVisible, markerVisible])

    /** Keep one map-owned Cesium Billboard for the reticle's visual while DOM keeps its gestures. */
    useLayoutEffect(() => {
        const markerElement = box.current
        const context = mapCameraContext()
        const entities = context?.viewer?.entities
        if (!context || !entities?.add || !entities?.remove) return undefined

        const graphics = new BillboardGraphics({
            // Clamp the marker to resolved terrain so terrain LOD updates cannot bury it.
            heightReference: HeightReference.CLAMP_TO_GROUND,
            horizontalOrigin: HorizontalOrigin.CENTER,
            verticalOrigin: VerticalOrigin.CENTER,
            show: markerVisible,
            // Keep Cesium depth testing enabled so terrain can occlude the pivot marker.
            disableDepthTestDistance: 0,
        })
        let entity
        try {
            entity = entities.add({
                id: PIVOT_BILLBOARD_ID,
                position: Cartesian3.ZERO,
                show: markerVisible,
                billboard: graphics,
            })
        }
        catch (error) {
            console.error('Could not create Cesium camera pivot Billboard:', error)
            return undefined
        }

        const state = {
            scene: context.scene,
            camera: context.camera,
            entities,
            entity,
            graphics: entity.billboard ?? graphics,
            visibility: registerMainSceneCameraPivotBillboard(context.scene, context.camera, entity),
            position: null,
            visible: markerVisible,
        }
        billboard.current = state
        updateMarkerPosition()

        return () => {
            if (billboard.current === state) billboard.current = null
            markerElement?.classList.remove('camera-target--billboard-source', 'camera-target--billboard-dom-fallback')
            state.visibility?.unregister()
            entities.remove(entity)
            context.scene.requestRender?.()
        }
    }, [activeCamera, activeScene, activeViewer, markerVisible, updateMarkerPosition])

    /** Rasterize the same themed reticle DOM as POIs, then use that canvas as the Billboard image. */
    const captureBillboardImage = useCallback(async () => {
        const source = box.current
        const state = billboard.current
        if (!source || !state || !markerVisible) return
        const requestId = ++billboardCaptureRequest.current
        const surface = document.createElement('div')
        surface.setAttribute('aria-hidden', 'true')
        Object.assign(surface.style, {
            position: 'fixed',
            left: '-10000px',
            top: '0',
            pointerEvents: 'none',
        })
        const clone = source.cloneNode(true)
        clone.classList.remove(
            'camera-target--billboard-source',
            'camera-target--billboard-dom-fallback',
            'is-pivot-pulse',
            'is-pivot-grabbed',
            'is-pivot-dragging',
        )
        clone.setAttribute('show', 'true')
        Object.assign(clone.style, {
            position: 'relative',
            left: '0',
            top: '0',
            zIndex: 'auto',
            transition: 'none',
            pointerEvents: 'none',
        })
        surface.append(clone)
        const captureHost = source.parentElement ?? document.body
        captureHost.append(surface)
        try {
            const capture = await snapdom(clone, {
                scale: PIVOT_BILLBOARD_CAPTURE_SCALE,
                dpr: 1,
                outerShadows: 'subtree',
                fast: false,
            })
            const canvas = await capture.toCanvas()
            if (requestId !== billboardCaptureRequest.current || billboard.current !== state
                || !markerVisible || state.scene.isDestroyed?.()) return

            state.graphics.image = canvas
            state.graphics.width = canvas.width / PIVOT_BILLBOARD_CAPTURE_SCALE
            state.graphics.height = canvas.height / PIVOT_BILLBOARD_CAPTURE_SCALE
            source.classList.add('camera-target--billboard-source')
            state.scene.requestRender?.()
        }
        catch (error) {
            console.error('Could not capture camera pivot Billboard with SnapDOM:', error)
            if (requestId === billboardCaptureRequest.current) {
                source.classList.remove('camera-target--billboard-source')
            }
        }
        finally {
            surface.remove()
        }
    }, [markerVisible])

    useEffect(() => {
        if (!markerVisible) return undefined
        const markerElement = box.current
        const observer = new MutationObserver(() => void captureBillboardImage())
        if (document.documentElement) {
            observer.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class', 'data-season-theme', 'style'],
            })
        }
        if (document.body) {
            observer.observe(document.body, {
                attributes: true,
                attributeFilter: ['class', 'data-on-map-theme', 'style'],
            })
        }
        if (markerElement?.parentElement) {
            observer.observe(markerElement.parentElement, {attributes: true, attributeFilter: ['class', 'style']})
        }
        void captureBillboardImage()
        return () => {
            observer.disconnect()
        }
    }, [camera.targetIcon.color, camera.targetIcon.size, captureBillboardImage, markerVisible])

    useEffect(() => {
        const context = mapCameraContext()
        updateMarkerPosition()
        const removePostRender = context?.scene.postRender?.addEventListener(updateMarkerPosition)
        window.addEventListener('resize', updateMarkerPosition)
        return () => {
            removePostRender?.()
            window.removeEventListener('resize', updateMarkerPosition)
        }
    }, [updateMarkerPosition])

    useEffect(() => {
        /** Remove listeners and timers owned by the current pointer gesture. */
        const removePointerListeners = currentDrag => {
            window.clearTimeout(currentDrag?.longPressTimer)
            window.removeEventListener('pointermove', onPointerMove, true)
            window.removeEventListener('pointerup', onPointerEnd, true)
            window.removeEventListener('pointercancel', onPointerCancel, true)
            window.removeEventListener('lostpointercapture', onPointerCancel, true)
            window.removeEventListener('blur', onWindowBlur)
        }

        /** Keep the pivot reticle under the captured pointer. */
        const placeAtClientPosition = (clientX, clientY, currentDrag) => {
            const element = box.current
            const {canvas, parent, pointerOffsetX, pointerOffsetY} = currentDrag
            const canvasRect = canvas.getBoundingClientRect()
            const parentRect = parent.getBoundingClientRect()
            const scaleX = parent.clientWidth && parentRect.width ? parent.clientWidth / parentRect.width : 1
            const scaleY = parent.clientHeight && parentRect.height ? parent.clientHeight / parentRect.height : 1
            const centerX = CesiumMath.clamp(clientX + pointerOffsetX, canvasRect.left, canvasRect.right)
            const centerY = CesiumMath.clamp(clientY + pointerOffsetY, canvasRect.top, canvasRect.bottom)
            element.style.left = `${(centerX - parentRect.left) * scaleX - parent.clientLeft - element.offsetWidth / 2}px`
            element.style.top = `${(centerY - parentRect.top) * scaleY - parent.clientTop - element.offsetHeight / 2}px`
            currentDrag.lastClientX = clientX
            currentDrag.lastClientY = clientY
            updateMarkerPosition()
        }

        /** Translate the preparation camera so its fixed Replay pivot follows the pointer. */
        const recenterReplayPivotAtClientPosition = (clientX, clientY, currentDrag) => {
            const {canvas, pointerOffsetX, pointerOffsetY} = currentDrag
            const canvasRect = canvas.getBoundingClientRect()
            const centerX = CesiumMath.clamp(clientX + pointerOffsetX, canvasRect.left, canvasRect.right)
            const centerY = CesiumMath.clamp(clientY + pointerOffsetY, canvasRect.top, canvasRect.bottom)
            currentDrag.lastClientX = clientX
            currentDrag.lastClientY = clientY
            const screenPosition = clientToCanvasPosition(canvas, centerX, centerY)
            if (screenPosition) {
                recenterMainSceneCameraPivot(currentDrag.scene, currentDrag.camera, screenPosition)
            }
            updateMarkerPosition()
        }

        /** Play one pulse when a pivot gesture starts or is recognized. */
        const playPivotPulse = () => {
            const element = box.current
            if (!element) return
            element.classList.remove('is-pivot-pulse')
            void element.offsetWidth
            element.classList.add('is-pivot-pulse')
        }

        /** Remove temporary listeners while waiting for Shift after a map pointerdown. */
        const removePendingPointerListeners = () => {
            window.removeEventListener('pointermove', onPendingPointerMove, true)
            window.removeEventListener('pointerup', onPendingPointerEnd, true)
            window.removeEventListener('pointercancel', onPendingPointerCancel, true)
            window.removeEventListener('keydown', onPendingShiftKeyDown, true)
            window.removeEventListener('blur', onWindowBlur)
        }

        /** Clear a pending unmodified pointer gesture without consuming normal map input. */
        const clearPendingPivotPointer = currentDrag => {
            if (pendingPivotPointer.current !== currentDrag) return false
            pendingPivotPointer.current = null
            removePendingPointerListeners()
            return true
        }

        /** Promote a pending pointerdown to a pivot gesture and cancel Cesium's pointer state. */
        const promotePendingPivotPointer = currentDrag => {
            if (pendingPivotPointer.current !== currentDrag) return false
            const context = mainCameraContext()
            const element = box.current
            if (!context || context.scene !== currentDrag.scene || context.camera !== currentDrag.camera
                || context.replayPreparation || !element) {
                clearPendingPivotPointer(currentDrag)
                return false
            }

            clearPendingPivotPointer(currentDrag)
            currentDrag.shiftKeyOnStart = true
            currentDrag.active = true
            currentDrag.cesiumPointerCancelled = true
            drag.current = currentDrag
            const pointerDistance = Math.hypot(
                currentDrag.lastClientX - currentDrag.startClientX,
                currentDrag.lastClientY - currentDrag.startClientY,
            )
            currentDrag.dragging = pointerDistance >= PIVOT_DRAG_THRESHOLD
            if (currentDrag.dragging) lastTap.current = null

            window.addEventListener('pointermove', onPointerMove, {capture: true, passive: false})
            window.addEventListener('pointerup', onPointerEnd, {capture: true, passive: false})
            window.addEventListener('pointercancel', onPointerCancel, {capture: true, passive: false})
            window.addEventListener('lostpointercapture', onPointerCancel, {capture: true, passive: false})
            window.addEventListener('blur', onWindowBlur)

            currentDrag.canvas.dispatchEvent(createCesiumPointerCancelEvent(currentDrag))
            try {
                currentDrag.canvas.setPointerCapture?.(currentDrag.pointerId)
            }
            catch {
                // Keep the window-level gesture active for synthetic or unsupported pointer capture.
            }

            element.classList.remove('is-pivot-grabbed', 'is-pivot-dragging')
            element.classList.add(currentDrag.dragging ? 'is-pivot-dragging' : 'is-pivot-grabbed')
            playPivotPulse()
            placeAtClientPosition(currentDrag.lastClientX, currentDrag.lastClientY, currentDrag)
            return true
        }

        /** Track a candidate click without interrupting standard Cesium navigation. */
        function onPendingPointerMove(event) {
            const currentDrag = pendingPivotPointer.current
            if (!currentDrag || currentDrag.pointerId !== event.pointerId) return
            const context = mainCameraContext()
            if (!context || context.scene !== currentDrag.scene || context.camera !== currentDrag.camera) {
                clearPendingPivotPointer(currentDrag)
                return
            }
            if (getPointerDistance(event, currentDrag) >= PIVOT_DRAG_THRESHOLD) {
                clearPendingPivotPointer(currentDrag)
                return
            }
            currentDrag.lastClientX = event.clientX
            currentDrag.lastClientY = event.clientY
        }

        /** Activate a pending pivot gesture when Shift is pressed before pointer release. */
        const onPendingShiftKeyDown = event => {
            if (event.key !== 'Shift') return
            const currentDrag = pendingPivotPointer.current
            if (currentDrag) promotePendingPivotPointer(currentDrag)
        }

        /** Finish or cancel a pending click, promoting it if Shift is active on release. */
        function onPendingPointerEnd(event) {
            const currentDrag = pendingPivotPointer.current
            if (!currentDrag || currentDrag.pointerId !== event.pointerId) return
            if (event.type === 'pointerup' && event.shiftKey) {
                currentDrag.lastClientX = event.clientX
                currentDrag.lastClientY = event.clientY
                if (promotePendingPivotPointer(currentDrag)) onPointerEnd(event)
                return
            }
            clearPendingPivotPointer(currentDrag)
        }

        /** Clear a pending candidate when the platform cancels its pointer. */
        function onPendingPointerCancel(event) {
            const currentDrag = pendingPivotPointer.current
            if (currentDrag?.pointerId === event.pointerId) clearPendingPivotPointer(currentDrag)
        }

        /**
         * Reposition the marker and pulse it after a pivot is selected outside its pointer gesture.
         * @param {CustomEvent} event - The pivot completion animation request.
         */
        const handlePivotCompletionAnimation = event => {
            const context = mapCameraContext()
            if (event.detail?.scene !== context?.scene || event.detail?.camera !== context?.camera) return
            updateMarkerPosition()
            playPivotPulse()
        }

        /** Detect a second tap candidate without consuming it, for press-time feedback. */
        const isPotentialSecondTap = (pointerType, event) => {
            const previousTap = lastTap.current
            return previousTap?.pointerType === pointerType
                && event.timeStamp - previousTap.time <= PIVOT_DOUBLE_TAP_INTERVAL
                && Math.hypot(event.clientX - previousTap.x, event.clientY - previousTap.y) <= PIVOT_DOUBLE_TAP_DISTANCE
        }

        /** Recognize Shift-double-click on desktop and double-tap on touch screens. */
        const isPivotDoubleTap = (currentDrag, event) => {
            const shiftGestureActive = currentDrag.replayPreparation
                ? event.shiftKey
                : currentDrag.shiftKeyOnStart
            if (event.type !== 'pointerup' || currentDrag.dragging
                || (currentDrag.pointerType !== 'touch' && !shiftGestureActive)) {
                lastTap.current = null
                return false
            }
            const isDoubleTap = isPotentialSecondTap(currentDrag.pointerType, event)
            lastTap.current = isDoubleTap
                ? null
                : {pointerType: currentDrag.pointerType, time: event.timeStamp, x: event.clientX, y: event.clientY}
            return isDoubleTap
        }

        /** Clear an active gesture and optionally hand pointer capture back to the browser. */
        const clearGesture = (currentDrag, {releasePointerCapture = true, cancelCesiumPointer = false} = {}) => {
            if (drag.current !== currentDrag) return
            drag.current = null
            removePointerListeners(currentDrag)
            box.current?.classList.remove('is-pivot-grabbed', 'is-pivot-dragging')
            if (cancelCesiumPointer && currentDrag.pointerType === 'touch' && !currentDrag.cesiumPointerCancelled) {
                currentDrag.cesiumPointerCancelled = true
                currentDrag.canvas.dispatchEvent(createCesiumPointerCancelEvent(currentDrag))
            }
            if (releasePointerCapture && currentDrag.canvas.hasPointerCapture?.(currentDrag.pointerId)) {
                currentDrag.canvas.releasePointerCapture(currentDrag.pointerId)
            }
            updateMarkerPosition()
        }

        /** Activate touch pivot selection after the long-press threshold. */
        const beginTouchPivotSelection = currentDrag => {
            if (drag.current !== currentDrag) return
            const context = mainCameraContext()
            if (!context || context.scene !== currentDrag.scene || context.camera !== currentDrag.camera
                || context.replayPreparation !== currentDrag.replayPreparation) {
                clearGesture(currentDrag, {cancelCesiumPointer: true})
                return
            }
            currentDrag.active = true
            lastTap.current = null
            currentDrag.cesiumPointerCancelled = true
            currentDrag.canvas.dispatchEvent(createCesiumPointerCancelEvent(currentDrag))
            const element = box.current
            element?.classList.remove('is-pivot-pulse', 'is-pivot-grabbed')
            if (element) {
                void element.offsetWidth
                element.classList.add('is-pivot-grabbed')
            }
            playPivotPulse()
        }

        /** Handle pointer movement while preserving ordinary Cesium navigation outside owned gestures. */
        function onPointerMove(event) {
            const currentDrag = drag.current
            if (!currentDrag || currentDrag.pointerId !== event.pointerId) return

            const distance = getPointerDistance(event, currentDrag)
            if (currentDrag.pointerType === 'touch' && !currentDrag.active) {
                if (distance >= PIVOT_DRAG_THRESHOLD) {
                    lastTap.current = null
                    clearGesture(currentDrag, {releasePointerCapture: false})
                    return
                }
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation?.()
                return
            }

            if (currentDrag.pointerType !== 'touch' && currentDrag.replayPreparation && !event.shiftKey) {
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation?.()
                return
            }

            const context = mainCameraContext()
            if (!context || context.scene !== currentDrag.scene || context.camera !== currentDrag.camera) {
                clearGesture(currentDrag, {cancelCesiumPointer: true})
                return
            }
            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation?.()
            if (!currentDrag.dragging && distance < PIVOT_DRAG_THRESHOLD) return
            if (!currentDrag.dragging) {
                currentDrag.dragging = true
                lastTap.current = null
                const markerElement = box.current
                markerElement?.classList.remove('is-pivot-grabbed', 'is-pivot-pulse')
                markerElement?.classList.add('is-pivot-dragging')
            }
            if (currentDrag.replayPreparation) {
                recenterReplayPivotAtClientPosition(event.clientX, event.clientY, currentDrag)
            }
            else {
                placeAtClientPosition(event.clientX, event.clientY, currentDrag)
            }
        }

        /** Finish an owned gesture, committing its final dragged pivot on pointer release. */
        function onPointerEnd(event) {
            const currentDrag = drag.current
            if (!currentDrag || currentDrag.pointerId !== event.pointerId) return
            if (currentDrag.pointerType === 'touch' && !currentDrag.active) {
                const repeatedTap = isPivotDoubleTap(currentDrag, event)
                const hasSelectedPivot = getMainSceneCameraPivot(currentDrag.scene, currentDrag.camera)
                const context = mainCameraContext()
                if (repeatedTap && hasSelectedPivot && context?.scene === currentDrag.scene
                    && context.camera === currentDrag.camera
                    && context.replayPreparation === currentDrag.replayPreparation) {
                    event.preventDefault()
                    event.stopPropagation()
                    event.stopImmediatePropagation?.()
                    recenterMainSceneCameraPivot(currentDrag.scene, currentDrag.camera)
                    if (!currentDrag.replayPreparation) {
                        void __.ui.cameraManager?.persistMainSceneCameraPivot?.(currentDrag.scene, currentDrag.camera)
                    }
                    currentDrag.cesiumPointerCancelled = true
                    currentDrag.canvas.dispatchEvent(createCesiumPointerCancelEvent(currentDrag))
                    clearGesture(currentDrag, {releasePointerCapture: false})
                    playPivotPulse()
                    return
                }
                clearGesture(currentDrag, {releasePointerCapture: false})
                return
            }
            const repeatedClick = currentDrag.pointerType !== 'touch' && isPivotDoubleTap(currentDrag, event)
            const hasSelectedPivot = getMainSceneCameraPivot(currentDrag.scene, currentDrag.camera)
            const context = mainCameraContext()
            if (repeatedClick && hasSelectedPivot && context?.scene === currentDrag.scene
                && context.camera === currentDrag.camera
                && context.replayPreparation === currentDrag.replayPreparation) {
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation?.()
                recenterMainSceneCameraPivot(currentDrag.scene, currentDrag.camera)
                if (!currentDrag.replayPreparation) {
                    void __.ui.cameraManager?.persistMainSceneCameraPivot?.(currentDrag.scene, currentDrag.camera)
                }
                __.ui.replay?.syncPreparationCameraComposition?.()
                clearGesture(currentDrag, {releasePointerCapture: false})
                return
            }
            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation?.()
            if (event.type === 'pointerup' && currentDrag.directPivotSelection && !currentDrag.dragging
                && context?.scene === currentDrag.scene && context.camera === currentDrag.camera
                && context.replayPreparation === currentDrag.replayPreparation) {
                const screenPosition = clientToCanvasPosition(
                    currentDrag.canvas,
                    event.clientX,
                    event.clientY,
                )
                const position = screenPosition
                    ? pickMainSceneWorldPosition(currentDrag.scene, currentDrag.camera, screenPosition)
                    : null
                const pivotSelected = position
                    && setMainSceneCameraPivot(currentDrag.scene, currentDrag.camera, position)
                if (pivotSelected) {
                    __.ui.cameraManager?.retargetActiveRotationToMapPivot?.(position)
                    if (!currentDrag.replayPreparation) {
                        void __.ui.cameraManager?.persistMainSceneCameraPivot?.(currentDrag.scene, currentDrag.camera)
                    }
                }
                clearGesture(currentDrag, {releasePointerCapture: false})
                if (pivotSelected) playPivotPulse()
                return
            }
            if (event.type === 'pointerup' && currentDrag.dragging && context?.scene === currentDrag.scene
                && context.camera === currentDrag.camera
                && context.replayPreparation === currentDrag.replayPreparation) {
                if (currentDrag.replayPreparation) {
                    recenterReplayPivotAtClientPosition(event.clientX, event.clientY, currentDrag)
                    __.ui.replay?.syncPreparationCameraComposition?.()
                }
                else {
                    if (currentDrag.pointerType === 'touch' || currentDrag.shiftKeyOnStart) {
                        placeAtClientPosition(event.clientX, event.clientY, currentDrag)
                    }
                    const canvasRect = currentDrag.canvas.getBoundingClientRect()
                    const clientX = currentDrag.lastClientX + currentDrag.pointerOffsetX
                    const clientY = currentDrag.lastClientY + currentDrag.pointerOffsetY
                    const centerX = CesiumMath.clamp(clientX, canvasRect.left, canvasRect.right)
                    const centerY = CesiumMath.clamp(clientY, canvasRect.top, canvasRect.bottom)
                    const screenPosition = clientToCanvasPosition(currentDrag.canvas, centerX, centerY)
                    const position = screenPosition
                        ? pickMainSceneWorldPosition(currentDrag.scene, currentDrag.camera, screenPosition)
                        : null
                    if (position && setMainSceneCameraPivot(currentDrag.scene, currentDrag.camera, position)) {
                        __.ui.cameraManager?.retargetActiveRotationToMapPivot?.(position)
                        void __.ui.cameraManager?.persistMainSceneCameraPivot?.(currentDrag.scene, currentDrag.camera)
                        __.ui.replay?.syncPreparationCameraComposition?.()
                    }
                }
            }
            const completedDrag = event.type === 'pointerup' && currentDrag.dragging
            clearGesture(currentDrag, {releasePointerCapture: false})
            if (completedDrag) playPivotPulse()
        }

        /** Clear touch or pointer state when the browser cancels capture. */
        function onPointerCancel(event) {
            if (event.cameraTargetPivotPointerCancel) return
            lastTap.current = null
            const currentDrag = drag.current
            if (!currentDrag || event.pointerId !== currentDrag.pointerId) return
            if (currentDrag.pointerType === 'touch' && !currentDrag.active) {
                clearGesture(currentDrag, {releasePointerCapture: false})
                return
            }
            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation?.()
            clearGesture(currentDrag, {releasePointerCapture: false, cancelCesiumPointer: true})
        }

        /** Release gesture resources if the browser window loses focus. */
        function onWindowBlur() {
            const currentDrag = drag.current
            const currentPendingPointer = pendingPivotPointer.current
            lastTap.current = null
            if (currentPendingPointer) clearPendingPivotPointer(currentPendingPointer)
            if (!currentDrag) return
            clearGesture(currentDrag, {cancelCesiumPointer: true})
        }

        /** Start or defer a desktop Shift gesture, or arm the touch long-press gesture. */
        const onPointerDown = event => {
            if (pendingPivotPointer.current) return
            const element = box.current
            const context = mainCameraContext()
            const markerRect = element?.getBoundingClientRect()
            const path = event.composedPath?.() ?? []
            const pointerType = event.pointerType || 'mouse'
            const isTouch = pointerType === 'touch'
            const pivot = context
                ? getMainSceneCameraPivot(context.scene, context.camera)
                    ?? (forceVisible ? replayCameraPivotPosition(context.scene) : null)
                : null
            const pivotScreenPosition = context
                ? pivot
                    ? context.scene.cartesianToCanvasCoordinates?.(pivot)
                    : new Cartesian2(
                        context.canvas.clientWidth / 2,
                        context.canvas.clientHeight / 2,
                    )
                : null
            const projectedPivotPosition = pivotScreenPosition
                ? canvasToClientCoordinates(context.canvas, pivotScreenPosition)
                : null
            const markerCenterX = projectedPivotPosition?.x
                ?? (markerRect ? markerRect.left + markerRect.width / 2 : 0)
            const markerCenterY = projectedPivotPosition?.y
                ?? (markerRect ? markerRect.top + markerRect.height / 2 : 0)
            const markerHalfWidth = (element?.offsetWidth || markerRect?.width || 0) / 2
            const markerHalfHeight = (element?.offsetHeight || markerRect?.height || 0) / 2
            const pointerHitsPivot = event.clientX >= markerCenterX - markerHalfWidth - PIVOT_DRAG_HIT_SLOP
                && event.clientX <= markerCenterX + markerHalfWidth + PIVOT_DRAG_HIT_SLOP
                && event.clientY >= markerCenterY - markerHalfHeight - PIVOT_DRAG_HIT_SLOP
                && event.clientY <= markerCenterY + markerHalfHeight + PIVOT_DRAG_HIT_SLOP
            const directPivotSelection = Boolean(context && !context.replayPreparation && !isTouch
                && !pivot && pointerHitsPivot)
            const lateShiftCandidate = Boolean(context && !context.replayPreparation && !isTouch
                && pointerHitsPivot)
            if (!context || !element || element.getAttribute('show') !== 'true' || !markerRect
                || !path.includes(context.canvas) || (!isTouch && !event.shiftKey && !lateShiftCandidate)
                || event.ctrlKey || event.altKey || event.metaKey || event.button !== 0
                || !pointerHitsPivot) return
            const parent = element.offsetParent ?? element.parentElement
            if (!parent) return
            const currentDrag = {
                scene: context.scene,
                camera: context.camera,
                canvas: context.canvas,
                parent,
                pointerId: event.pointerId,
                pointerType,
                shiftKeyOnStart: event.shiftKey === true,
                startClientX: event.clientX,
                startClientY: event.clientY,
                lastClientX: event.clientX,
                lastClientY: event.clientY,
                pointerOffsetX: directPivotSelection ? 0 : markerCenterX - event.clientX,
                pointerOffsetY: directPivotSelection ? 0 : markerCenterY - event.clientY,
                replayPreparation: context.replayPreparation,
                directPivotSelection,
                active: isTouch ? false : event.shiftKey === true,
                dragging: false,
                cesiumPointerCancelled: false,
            }
            if (!isTouch && !event.shiftKey) {
                if (pendingPivotPointer.current) return
                pendingPivotPointer.current = currentDrag
                lastTap.current = null
                window.addEventListener('pointermove', onPendingPointerMove, {capture: true, passive: true})
                window.addEventListener('pointerup', onPendingPointerEnd, {capture: true, passive: false})
                window.addEventListener('pointercancel', onPendingPointerCancel, {capture: true, passive: true})
                window.addEventListener('keydown', onPendingShiftKeyDown, true)
                window.addEventListener('blur', onWindowBlur)
                return
            }
            drag.current = currentDrag
            if (isTouch) {
                event.preventDefault()
                currentDrag.longPressTimer = window.setTimeout(
                    () => beginTouchPivotSelection(currentDrag),
                    PIVOT_LONG_PRESS_DURATION,
                )
            }
            else {
                if (!context.replayPreparation || !isPotentialSecondTap(pointerType, event)) playPivotPulse()
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation?.()
                element.classList.remove('is-pivot-grabbed')
                void element.offsetWidth
                element.classList.add('is-pivot-grabbed')
                try {
                    context.canvas.setPointerCapture?.(event.pointerId)
                }
                catch {
                    // Keep the window-level gesture active for synthetic or unsupported pointer capture.
                }
            }
            window.addEventListener('pointermove', onPointerMove, {capture: true, passive: false})
            window.addEventListener('pointerup', onPointerEnd, {capture: true, passive: false})
            window.addEventListener('pointercancel', onPointerCancel, {capture: true, passive: false})
            window.addEventListener('lostpointercapture', onPointerCancel, {capture: true, passive: false})
            window.addEventListener('blur', onWindowBlur)
            if (directPivotSelection) {
                placeAtClientPosition(event.clientX, event.clientY, currentDrag)
            }
        }

        window.addEventListener('pointerdown', onPointerDown, {capture: true, passive: false})
        window.addEventListener(CAMERA_TARGET_PIVOT_COMPLETION_EVENT, handlePivotCompletionAnimation)
        return () => {
            window.removeEventListener('pointerdown', onPointerDown, true)
            window.removeEventListener(CAMERA_TARGET_PIVOT_COMPLETION_EVENT, handlePivotCompletionAnimation)
            lastTap.current = null
            if (pendingPivotPointer.current) clearPendingPivotPointer(pendingPivotPointer.current)
            if (drag.current) {
                const currentDrag = drag.current
                clearGesture(currentDrag, {cancelCesiumPointer: true})
            }
        }
    }, [forceVisible, updateMarkerPosition])

    return (
        <div show={camera.targetIcon.show || forceVisible ? 'true' : 'false'}
             className={forceVisible ? 'camera-target--replay-visible' : undefined}
             id="camera-target" ref={box} style={{
            width: camera.targetIcon.size,
            height: camera.targetIcon.size,
            color: camera.targetIcon.color,
            background: 'transparent',
        }} aria-label="Map camera pivot. Shift-click or hold Shift and drag on desktop to place or move it. Shift-double-click centers it. Long-press and drag or double-tap on touch devices.">
            <svg className="camera-target__marker" width="48" height="48" viewBox="0 0 48 48"
                 aria-hidden="true" focusable="false">
                <circle className="camera-target__marker-halo" cx="24" cy="24" r="15.2"
                        fill="color-mix(in oklab, var(--wa-color-brand-fill-loud) 30%, transparent)"/>
                <circle className="camera-target__marker-pulse camera-target__marker-pulse--first"
                        cx="24" cy="24" r="24" fill="var(--wa-color-brand-fill-loud)" opacity="0"/>
                <circle className="camera-target__marker-pulse camera-target__marker-pulse--second"
                        cx="24" cy="24" r="24" fill="var(--wa-color-brand-fill-loud)" opacity="0"/>
                <circle className="camera-target__marker-core" cx="24" cy="24" r="7.2"
                        fill="var(--wa-color-brand-fill-loud)"
                        stroke="var(--wa-color-surface-default, white)" strokeWidth="2"/>
            </svg>
        </div>
    )
}
