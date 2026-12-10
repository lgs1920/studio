/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentInput.js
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

import {Raycaster, Vector2} from 'three'
import {
    CAMERA_ADJUSTMENT_DRONE_REAL_SIZE_SCALE_RATIO,
    CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT,
} from './CameraAdjustmentSettings'

const CAMERA_DRAG_PITCH_DEGREES_PER_PIXEL = 0.32
const CAMERA_DRAG_ALTITUDE_SENSITIVITY = 0.004
const CAMERA_WHEEL_ALTITUDE_SENSITIVITY = 0.0012
const CAMERA_PREVIEW_WHEEL_ZOOM_SENSITIVITY = 0.0012
const CAMERA_WHEEL_YAW_DEGREES_PER_DELTA = 0.105
const CAMERA_WHEEL_PITCH_DEGREES_PER_DELTA = 0.08
const CAMERA_ALTITUDE_MIN = 10
const CAMERA_ALTITUDE_MAX = 100000
const CAMERA_PREVIEW_ZOOM_MIN = 0.25
const CAMERA_PREVIEW_ZOOM_MAX = 4
const CAMERA_CONTEXT_MENU_DRAG_THRESHOLD = 3
const WIDGET_DRAG_BLOCKED_CLASS = 'lgs-widget-drag-blocked'

/** Wrap a Replay camera angle to its supported signed range. */
const wrapCameraAngle = angle => ((angle + 180) % 360 + 360) % 360 - 180

/** Read the latest normalized camera values exposed by the preview runtime. */
const cameraSettingsFromRuntime = runtime => ({
    cameraAngle: Number.isFinite(Number(runtime.cameraSettings?.cameraAngle))
        ? Number(runtime.cameraSettings.cameraAngle)
        : 0,
    altitudeMode: runtime.cameraSettings?.altitudeMode,
    altitude: Number.isFinite(Number(runtime.cameraSettings?.altitude))
        ? Number(runtime.cameraSettings.altitude)
        : 1200,
    pitch: Number.isFinite(Number(runtime.cameraSettings?.pitch))
        ? Number(runtime.cameraSettings.pitch)
        : -65,
})

/** Preserve preview inspection and add camera controls beside Cesium's mouse gestures. */
const cameraGestureMode = event => {
    const modifierCount = [event.ctrlKey, event.metaKey, event.altKey, event.shiftKey].filter(Boolean).length
    if (modifierCount === 1 && event.ctrlKey && event.button === 2) {
        return 'pitch'
    }
    if (modifierCount > 0) {
        return 'preview'
    }
    if (event.button === 0) {
        return 'preview'
    }
    if (event.button === 1) {
        return 'pitch'
    }
    if (event.button === 2) {
        return 'altitude'
    }
    return 'preview'
}

/** Convert pointer displacement into a Replay camera setting update. */
const cameraUpdatesFromDrag = (mode, start, deltaX, deltaY) => {
    if (mode === 'altitude') {
        return {altitude: Math.min(CAMERA_ALTITUDE_MAX, Math.max(
            CAMERA_ALTITUDE_MIN,
            start.altitude * Math.exp(-deltaY * CAMERA_DRAG_ALTITUDE_SENSITIVITY),
        ))}
    }
    if (mode === 'pitch') {
        return {pitch: Math.min(-5, Math.max(-89,
            start.pitch - deltaY * CAMERA_DRAG_PITCH_DEGREES_PER_PIXEL,
        ))}
    }
    return null
}

/** Convert Cesium-style wheel zoom into a Replay camera altitude update. */
const cameraAltitudeUpdateFromWheel = (start, deltaY) => ({
    altitude: Math.min(CAMERA_ALTITUDE_MAX, Math.max(
        CAMERA_ALTITUDE_MIN,
        start.altitude * Math.exp(deltaY * CAMERA_WHEEL_ALTITUDE_SENSITIVITY),
    )),
})

/** Resolve preview zoom and modified camera gestures without claiming combined or shifted map gestures. */
const cameraWheelGestureMode = event => {
    const modifierCount = [event.ctrlKey, event.metaKey, event.altKey].filter(Boolean).length
    if (event.shiftKey || modifierCount > 1) {
        return null
    }
    if (event.ctrlKey) {
        return 'yaw'
    }
    if (event.altKey) {
        return 'pitch'
    }
    if (event.metaKey) {
        return 'altitude'
    }
    return 'preview'
}

/** Convert modified wheel input into the matching Replay camera setting update. */
const cameraUpdatesFromWheel = (mode, start, deltaY) => {
    if (mode === 'yaw') {
        return {cameraAngle: wrapCameraAngle(start.cameraAngle - deltaY * CAMERA_WHEEL_YAW_DEGREES_PER_DELTA)}
    }
    if (mode === 'pitch') {
        return {pitch: Math.min(-5, Math.max(-89,
            start.pitch - deltaY * CAMERA_WHEEL_PITCH_DEGREES_PER_DELTA,
        ))}
    }
    return cameraAltitudeUpdateFromWheel(start, deltaY)
}

/** Resolve the bounded preview zoom target for a wheel delta. */
const cameraPreviewZoomFromWheel = (startZoom, deltaY) => Math.min(
    CAMERA_PREVIEW_ZOOM_MAX,
    Math.max(
        CAMERA_PREVIEW_ZOOM_MIN,
        (Number.isFinite(startZoom) ? startZoom : 1)
            * Math.exp(-(Number.isFinite(deltaY) ? deltaY : 0) * CAMERA_PREVIEW_WHEEL_ZOOM_SENSITIVITY),
    ),
)

/** Check whether the wheel pointer ray intersects the rendered drone. */
const isPointerOverDrone = (event, canvas, runtime, raycaster, coordinates) => {
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height || !runtime.camera || !runtime.drone || !runtime.inspectionGroup) {
        return false
    }

    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    if (x < 0 || x > 1 || y < 0 || y > 1) {
        return false
    }

    coordinates.set(x * 2 - 1, 1 - y * 2)
    runtime.inspectionGroup.updateMatrixWorld(true)
    runtime.camera.updateMatrixWorld(true)
    raycaster.setFromCamera(coordinates, runtime.camera)
    return raycaster.intersectObject(runtime.drone, true).length > 0
}

/** Check the rendered alpha at the start of an interaction. */
const hasPaintedPixel = (canvas, context, pixel, event) => {
    const {left, top, width, height} = canvas.getBoundingClientRect()
    const x = (event.clientX - left) / width
    const y = (event.clientY - top) / height
    if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) {
        return false
    }

    pixel[3] = 0
    context.readPixels(
        Math.floor(x * context.drawingBufferWidth),
        context.drawingBufferHeight - 1 - Math.floor(y * context.drawingBufferHeight),
        1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel,
    )
    return pixel[3] > 0
}

/** Respect controls painted above the canvas while leaving its hit testing disabled. */
const isCanvasOnTop = (canvas, {clientX, clientY}) => {
    const document = canvas.ownerDocument
    const originalPointerEvents = canvas.style.pointerEvents
    try {
        canvas.style.pointerEvents = 'auto'
        return document.elementFromPoint(clientX, clientY) === canvas
    }
    finally {
        canvas.style.pointerEvents = originalPointerEvents
    }
}

/** Keep Drone Pad gestures inside its visible widget bounds. */
const isInsideInteractionBounds = (element, {clientX, clientY}) => {
    if (!element?.isConnected) {
        return false
    }
    const {left, top, right, bottom} = element.getBoundingClientRect()
    return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom
}

/** Resolve the widget that contains a pointer event target. */
const widgetFromEventTarget = event => {
    const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement
    return target?.closest?.('.lgs-widget-container[data-widget]') ?? null
}

/** Move the logical widget to the bounded position for the current pointer. */
const moveWidget = ({manager, config, element, left, top, startX, startY}, event) => {
    const viewport = element.ownerDocument.defaultView
    const width = viewport?.innerWidth ?? 0
    const height = viewport?.innerHeight ?? 0
    if (!width || !height) {
        return
    }
    const bounds = {left: 0, top: 0, right: width, bottom: height, width, height}
    const position = manager.adaptPositionToContainer({
        ...config,
        position: {left: left + event.clientX - startX, top: top + event.clientY - startY},
    }, bounds)
    if (position.left !== config.position.left || position.top !== config.position.top) {
        manager.applyPosition(element, position)
    }
}

/** Let an overlapping widget keep its own wheel input. */
const targetsAnotherWidget = (interactionElement, event) => {
    const targetWidget = widgetFromEventTarget(event)
    const interactionWidget = interactionElement?.closest?.('.lgs-widget-container[data-widget]')
    return Boolean(targetWidget && interactionWidget && targetWidget !== interactionWidget)
}

/** Bind native input while keeping transparent preview pixels out of the browser hit test. */
export const bindCameraAdjustmentInput = ({
    canvas, interactionElement, runtime, widgetId, onCameraChange, onInteractionStart, onInteractionEnd,
}) => {
    const window = canvas.ownerDocument.defaultView
    const context = runtime.renderer.getContext()
    const pixel = new Uint8Array(4)
    const raycaster = new Raycaster()
    const pointerCoordinates = new Vector2()
    const capture = {capture: true, passive: false}
    const interactionWidget = interactionElement?.closest?.('.lgs-widget-container[data-widget]')
    const blockedWidgetPointers = new Map()
    const blockedWidgets = new Map()
    let pointer = null
    let clickPointerId = null
    let contextMenuCandidate = null

    /** Claim input only when the preview painted the pixel and no other widget owns the pointer. */
    const canClaim = event => runtime.hasRendered && canvas.isConnected
        && isInsideInteractionBounds(interactionElement, event)
        && !targetsAnotherWidget(interactionElement, event)
        && hasPaintedPixel(canvas, context, pixel, event) && isCanvasOnTop(canvas, event)

    /** Keep preview zoom on painted Drone Pad pixels and pass transparent pixels to Cesium. */
    const canClaimWheel = event => runtime.hasRendered && canvas.isConnected
        && isInsideInteractionBounds(interactionElement, event)
        && hasPaintedPixel(canvas, context, pixel, event)
        && !targetsAnotherWidget(interactionElement, event)

    /** Keep the underlying widget's controls active while preventing its Moveable drag. */
    const blockUnderlyingWidgetDrag = event => {
        if (event.button !== 0 || !canvas.isConnected
            || !isInsideInteractionBounds(interactionElement, event)) {
            return
        }

        const targetWidget = widgetFromEventTarget(event)
        if (!targetWidget || targetWidget === interactionWidget || blockedWidgetPointers.has(event.pointerId)
            || !isCanvasOnTop(canvas, event)) {
            return
        }

        let block = blockedWidgets.get(targetWidget)
        if (!block) {
            const ownsDragBlockClass = !targetWidget.classList.contains(WIDGET_DRAG_BLOCKED_CLASS)
            if (ownsDragBlockClass) {
                targetWidget.classList.add(WIDGET_DRAG_BLOCKED_CLASS)
            }
            block = {pointerCount: 0, ownsDragBlockClass}
            blockedWidgets.set(targetWidget, block)
        }

        block.pointerCount += 1
        blockedWidgetPointers.set(event.pointerId, targetWidget)
    }

    /** Release the temporary drag block associated with one pointer. */
    const releaseUnderlyingWidgetDrag = pointerId => {
        const targetWidget = blockedWidgetPointers.get(pointerId)
        if (!targetWidget) {
            return
        }

        blockedWidgetPointers.delete(pointerId)
        const block = blockedWidgets.get(targetWidget)
        if (!block) {
            return
        }

        block.pointerCount -= 1
        if (block.pointerCount > 0) {
            return
        }

        blockedWidgets.delete(targetWidget)
        if (block.ownsDragBlockClass) {
            targetWidget.classList.remove(WIDGET_DRAG_BLOCKED_CLASS)
        }
    }

    /** Clear pointer drag blocks after focus loss or input teardown. */
    const releaseAllUnderlyingWidgetDrags = () => {
        for (const pointerId of blockedWidgetPointers.keys()) {
            releaseUnderlyingWidgetDrag(pointerId)
        }
    }

    /** Consume the original event before the underlying controls can act on it. */
    const consume = event => {
        event.preventDefault()
        event.stopImmediatePropagation()
    }

    /** Keep wheel gestures cumulative while React and Replay refresh the preview. */
    const commitCameraUpdates = updates => {
        runtime.cancelRouteAnimation?.()
        runtime.cameraSettings = {...cameraSettingsFromRuntime(runtime), ...updates}
        runtime.updateCameraPose?.(runtime.cameraSettings)
        onCameraChange?.(updates)
    }

    /** Fix gesture ownership and mode at the first pointer event. */
    const handlePointerDown = event => {
        if (event.pointerId === clickPointerId) {
            clickPointerId = null
        }
        blockUnderlyingWidgetDrag(event)
        if (pointer || ![0, 1, 2].includes(event.button) || !canClaim(event)) {
            return
        }
        contextMenuCandidate = event.button === 2

        const {pointerId: id, clientX: x, clientY: y} = event
        let move = null
        if (event.shiftKey && event.button === 0) {
            const manager = globalThis.__?.ui?.widgetManager
            const config = manager?.getWidgetConfig(widgetId)
            if (!config?.runtimeReady || !config.element?.isConnected) {
                return
            }
            const {left, top} = config.position
            move = {manager, config, element: config.element, left, top, startX: x, startY: y}
        }

        pointer = {
            id,
            x,
            y,
            startX: x,
            startY: y,
            mode: move ? 'widget' : cameraGestureMode(event),
            button: event.button,
            startSettings: cameraSettingsFromRuntime(runtime),
            move,
            captureTarget: null,
        }
        clickPointerId = id
        if (event.isTrusted) {
            const captureTarget = interactionElement?.setPointerCapture ? interactionElement : canvas
            try {
                captureTarget.setPointerCapture(id)
                pointer.captureTarget = captureTarget
            }
            catch {
                // Window-level listeners still track the gesture if another layer owns the pointer.
            }
        }
        consume(event)
        onInteractionStart()
    }

    /** Continue the claimed gesture even when the pointer leaves painted pixels. */
    const handlePointerMove = event => {
        if (!pointer || pointer.id !== event.pointerId) {
            return
        }
        if (pointer.button === 2 && Math.hypot(
            event.clientX - pointer.startX,
            event.clientY - pointer.startY,
        ) > CAMERA_CONTEXT_MENU_DRAG_THRESHOLD) {
            contextMenuCandidate = false
        }
        consume(event)
        if (pointer.move) {
            moveWidget(pointer.move, event)
        }
        else if (pointer.mode !== 'preview') {
            const deltaX = event.clientX - pointer.startX
            const deltaY = event.clientY - pointer.startY
            const updates = cameraUpdatesFromDrag(
                pointer.mode,
                pointer.startSettings,
                deltaX,
                deltaY,
            )
            if (updates) {
                commitCameraUpdates(updates)
            }
        }
        else {
            const deltaX = event.clientX - pointer.x
            const deltaY = event.clientY - pointer.y
            pointer.x = event.clientX
            pointer.y = event.clientY
            runtime.inspectionGroup.rotation.y += deltaX * 0.008
            runtime.inspectionGroup.rotation.x += deltaY * 0.008
        }
        runtime.requestRender()
    }

    /** Commit the bounded widget position once and end the current gesture. */
    const finishGesture = () => {
        if (!pointer) {
            return
        }
        const {id, move, captureTarget} = pointer
        pointer = null
        if (move && (move.config.position.left !== move.left || move.config.position.top !== move.top)) {
            move.config.savedRatios = null
            void move.manager.saveWidgetPosition(widgetId, move.config).catch(error => {
                console.warn('Unable to save the camera adjustment preview position', error)
            })
        }
        if (captureTarget?.hasPointerCapture?.(id)) {
            captureTarget.releasePointerCapture(id)
        }
        onInteractionEnd()
    }

    /** Leave transparent-origin pointer sequences entirely with their original owner. */
    const handlePointerEnd = event => {
        releaseUnderlyingWidgetDrag(event.pointerId)
        if (pointer?.id !== event.pointerId) {
            return
        }
        consume(event)
        if (event.type === 'pointercancel') {
            clickPointerId = null
            contextMenuCandidate = null
        }
        finishGesture()
    }

    /** Suppress the compatibility click produced after an interaction handled above the map. */
    const handleClick = event => {
        if (event.target?.closest?.('.drone-camera-context-menu')) {
            return
        }

        if (event.target === canvas
            || (clickPointerId !== null && event.pointerId === clickPointerId)
            || canClaimWheel(event)) {
            clickPointerId = null
            globalThis.__?.ui?.contextMenu?.hide?.()
            consume(event)
        }
    }

    /** Toggle the drone between its current enlarged size and its 1:5 real-size view. */
    const handleDoubleClick = event => {
        if (!canClaimWheel(event)) {
            return
        }

        if (isPointerOverDrone(event, canvas, runtime, raycaster, pointerCoordinates)) {
            runtime.droneSizeMode = runtime.droneSizeMode === 'real' ? 'enlarged' : 'real'
            runtime.targets.droneScale = runtime.droneSizeMode === 'real'
                ? runtime.droneBaseScale / CAMERA_ADJUSTMENT_DRONE_REAL_SIZE_SCALE_RATIO
                : runtime.droneBaseScale
            runtime.requestRender()
            window.dispatchEvent(new CustomEvent(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, {
                detail: {action: 'state', mode: runtime.droneSizeMode, targetId: widgetId},
            }))
        }
        consume(event)
    }

    /** Open yaw presets on the painted preview while suppressing the native menu. */
    const handleContextMenu = event => {
        if (!canClaim(event)) {
            return
        }

        consume(event)
        if (event.button === 2 && contextMenuCandidate === false) {
            contextMenuCandidate = null
            return
        }
        contextMenuCandidate = null
        const contextMenu = globalThis.lgs?.stores?.ui?.contextMenu
        if (!contextMenu) {
            return
        }

        contextMenu.visible = true
        contextMenu.type = 'camera-adjustment'
        contextMenu.targetId = widgetId
        contextMenu.position = {x: event.clientX, y: event.clientY}
    }

    /** Route plain wheel zoom by drone hit testing and keep modified camera gestures. */
    const handleWheel = event => {
        const mode = cameraWheelGestureMode(event)
        if (!mode || !canClaimWheel(event)) {
            return
        }

        if (mode === 'preview') {
            if (isPointerOverDrone(event, canvas, runtime, raycaster, pointerCoordinates)) {
                return
            }
            consume(event)
            runtime.targets.zoom = cameraPreviewZoomFromWheel(runtime.targets.zoom, event.deltaY)
            runtime.requestRender()
            return
        }

        consume(event)
        const updates = cameraUpdatesFromWheel(mode, cameraSettingsFromRuntime(runtime), event.deltaY)
        commitCameraUpdates(updates)
        runtime.requestRender()
    }

    /** Release temporary pointer ownership when the browser window loses focus. */
    const handleWindowBlur = () => {
        releaseAllUnderlyingWidgetDrags()
        finishGesture()
    }

    window.addEventListener('pointerdown', handlePointerDown, capture)
    window.addEventListener('pointermove', handlePointerMove, capture)
    window.addEventListener('pointerup', handlePointerEnd, capture)
    window.addEventListener('pointercancel', handlePointerEnd, capture)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('click', handleClick, capture)
    window.addEventListener('dblclick', handleDoubleClick, capture)
    window.addEventListener('contextmenu', handleContextMenu, capture)
    window.addEventListener('wheel', handleWheel, capture)

    return () => {
        window.removeEventListener('pointerdown', handlePointerDown, capture)
        window.removeEventListener('pointermove', handlePointerMove, capture)
        window.removeEventListener('pointerup', handlePointerEnd, capture)
        window.removeEventListener('pointercancel', handlePointerEnd, capture)
        window.removeEventListener('blur', handleWindowBlur)
        window.removeEventListener('click', handleClick, capture)
        window.removeEventListener('dblclick', handleDoubleClick, capture)
        window.removeEventListener('contextmenu', handleContextMenu, capture)
        window.removeEventListener('wheel', handleWheel, capture)
        releaseAllUnderlyingWidgetDrags()
        finishGesture()
    }
}
