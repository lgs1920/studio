/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraPivotPositioningControls.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {getReplayCameraViewerBounds} from '@Components/JourneyReplay/ReplayCameraCamBall'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {cameraPivotMovementStep} from '@Core/ui/CameraPivotMovementStep'
import {
    ensureMainSceneCameraPivot,
    getMainSceneCameraPivot,
    nudgeMainSceneCameraPivot,
    recenterMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'
import {isJourneyReplayCameraActive} from '@Core/ui/replay/JourneyReplayRuntime'
import {resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import {WaButton, WaIcon} from '@awesome.me/webawesome/dist/react'
import {SceneMode} from 'cesium'
import {useLayoutEffect, useRef, useState} from 'react'
import './cameraPivotPositioningControls.css'

const DEFAULT_CONTROL_SIZE = 112
const CONTROL_INSET = 12
const BUTTON_HOLD_REPEAT_DELAY = 350
const BUTTON_HOLD_REPEAT_INTERVAL = 90

const PIVOT_MOVEMENT_ACTIONS = Object.freeze({
    up: {x: 0, y: -1},
    down: {x: 0, y: 1},
    left: {x: -1, y: 0},
    right: {x: 1, y: 0},
})

/** Read the stable app, scene, camera, and Replay inputs for this control. */
const getCameraPivotControlContext = () => {
    const app = globalThis.lgs
    const video = app?.stores?.ui?.video
    const replay = app?.stores?.replay
    const scene = app?.scene ?? app?.viewer?.scene
    const camera = app?.camera ?? app?.viewer?.camera
    const captureActive = video?.preRecording === true || video?.exporting === true
        || video?.snapshot === true || video?.finalizing === true
    return {app, video, replay, scene, camera, captureActive}
}

/**
 * Clamp the pad to the visible viewer and keep it across from the CamBall.
 * @param {{left: number, top: number, right: number, bottom: number}} bounds - Visible viewer bounds.
 * @param {number} width - Unscaled control width.
 * @param {number} height - Unscaled control height.
 * @param {boolean} compactPreview - Whether to align the pad to the preview's lower edge.
 * @returns {{left: number, top: number, scale: number}|null} Screen placement or null when it cannot fit.
 */
const resolveControlPosition = (bounds, width, height, compactPreview) => {
    const boundsWidth = bounds.right - bounds.left
    const boundsHeight = bounds.bottom - bounds.top
    const scale = Math.min(
        1,
        (boundsWidth - CONTROL_INSET * 2) / width,
        (boundsHeight - CONTROL_INSET * 2) / height,
    )
    if (!(scale > 0)) return null

    const renderedHeight = height * scale
    const left = bounds.left + CONTROL_INSET
    const preferredTop = compactPreview
        ? bounds.bottom - renderedHeight - CONTROL_INSET
        : bounds.top + boundsHeight * 0.55 - renderedHeight / 2
    const top = Math.min(
        bounds.bottom - renderedHeight - CONTROL_INSET,
        Math.max(bounds.top + CONTROL_INSET, preferredTop),
    )
    return {left, top, scale}
}

/** Keep a dragged control inside the active map surface after pointer movement or resizing. */
const constrainControlPosition = (bounds, width, height, position) => {
    const minLeft = bounds.left + CONTROL_INSET
    const minTop = bounds.top + CONTROL_INSET
    const maxLeft = Math.max(minLeft, bounds.right - CONTROL_INSET - width * position.scale)
    const maxTop = Math.max(minTop, bounds.bottom - CONTROL_INSET - height * position.scale)
    return {
        ...position,
        left: Math.min(maxLeft, Math.max(minLeft, position.left)),
        top: Math.min(maxTop, Math.max(minTop, position.top)),
    }
}

/**
 * Show camera-pivot nudges in the normal map and in Replay preparation.
 * @param {Object} props - Surface mode and compact-preview placement options.
 * @param {boolean} [props.mainScene=true] - Whether the normal map camera owns the pivot.
 * @param {boolean} [props.compactPreview=false] - Whether the active Replay preview is compact.
 * @returns {import('react').ReactElement|null} Positioning control or null outside its visible lifecycle.
 */
export const CameraPivotPositioningControls = ({mainScene = true, compactPreview = false} = {}) => {
    const uiSettings = useOptionalSnapshot(lgs.settings?.ui)
    const video = useOptionalSnapshot(lgs.stores?.ui?.video, {})
    const replay = useOptionalSnapshot(lgs.stores?.replay, {})
    const journeySlug = useProxyValue(lgs.stores?.main, main => main.theJourney?.slug ?? null, null)
    const replayUserMode = resolveJourneyReplayUserMode({settings: uiSettings.replay, replay})
    const available = mainScene
        ? uiSettings.cameraPositioning?.visible !== false && video.editing !== true
        : video.editing === true && Boolean(journeySlug)
    const captureActive = video.preRecording === true || video.exporting === true
        || video.snapshot === true || video.finalizing === true
    const replayVisible = uiSettings.replay?.cameraPositioningVisibility?.[replayUserMode] !== false
    const visible = available && !captureActive && !isJourneyReplayCameraActive(replay)
        && (mainScene || replayVisible)
    const _pad = useRef(null)
    const _position = useRef(null)
    const _userPosition = useRef(false)
    const _drag = useRef(null)
    const _buttonHold = useRef(null)
    const [position, setPosition] = useState(null)
    const [dragging, setDragging] = useState(false)

    /** Clear any repeat timer owned by a held movement button. */
    const clearButtonHold = () => {
        const hold = _buttonHold.current
        if (!hold) return
        window.clearTimeout(hold.delayId)
        window.clearInterval(hold.intervalId)
        window.removeEventListener('pointerup', hold.stopHandler, true)
        window.removeEventListener('pointercancel', hold.stopHandler, true)
        _buttonHold.current = null
    }

    useLayoutEffect(() => {
        if (!visible || typeof window === 'undefined') {
            const activeDrag = _drag.current
            if (activeDrag) {
                window.removeEventListener('pointermove', activeDrag.moveHandler, true)
                window.removeEventListener('pointerup', activeDrag.stopHandler, true)
                window.removeEventListener('pointercancel', activeDrag.stopHandler, true)
            }
            _position.current = null
            _userPosition.current = false
            _drag.current = null
            clearButtonHold()
            setDragging(false)
            setPosition(null)
            return undefined
        }

        /** Recompute the fixed pad location after the active map surface changes size. */
        const updatePosition = () => {
            const bounds = getReplayCameraViewerBounds({compactPreview})
            if (!bounds || !(bounds.right > bounds.left) || !(bounds.bottom > bounds.top)) {
                setPosition(null)
                return
            }
            const width = _pad.current?.offsetWidth || DEFAULT_CONTROL_SIZE
            const height = _pad.current?.offsetHeight || DEFAULT_CONTROL_SIZE
            const defaultPosition = resolveControlPosition(bounds, width, height, compactPreview)
            if (!defaultPosition) {
                _position.current = null
                setPosition(null)
                return
            }
            const nextPosition = _userPosition.current && _position.current
                ? constrainControlPosition(bounds, width, height, {
                    ..._position.current,
                    scale: defaultPosition.scale,
                })
                : defaultPosition
            _position.current = nextPosition
            setPosition(current => current?.left === nextPosition?.left
                && current?.top === nextPosition?.top
                && current?.scale === nextPosition?.scale
                ? current
                : nextPosition)
        }

        updatePosition()
        const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition)
        const canvas = globalThis.lgs?.canvas ?? globalThis.lgs?.viewer?.scene?.canvas
        const observedElements = [
            canvas,
            document.querySelector('.replay-expert-editor__preview-area'),
            document.querySelector('.lgs-widget-container[data-widget] .crop-zone'),
        ].filter(Boolean)
        observedElements.forEach(element => resizeObserver?.observe(element))
        window.addEventListener('resize', updatePosition)
        globalThis.visualViewport?.addEventListener('resize', updatePosition)
        globalThis.visualViewport?.addEventListener('scroll', updatePosition)

        return () => {
            const activeDrag = _drag.current
            if (activeDrag) {
                window.removeEventListener('pointermove', activeDrag.moveHandler, true)
                window.removeEventListener('pointerup', activeDrag.stopHandler, true)
                window.removeEventListener('pointercancel', activeDrag.stopHandler, true)
                _drag.current = null
                setDragging(false)
            }
            clearButtonHold()
            resizeObserver?.disconnect()
            window.removeEventListener('resize', updatePosition)
            globalThis.visualViewport?.removeEventListener('resize', updatePosition)
            globalThis.visualViewport?.removeEventListener('scroll', updatePosition)
        }
    }, [compactPreview, visible])

    /** Start dragging from a transparent cell or grid gap without stealing button activation. */
    const startPositionDrag = event => {
        if (event.button !== 0 || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)
            || _drag.current || !position
            || event.target.closest?.('.camera-pivot-positioning-controls__button')) return
        event.preventDefault()
        _drag.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            left: position.left,
            top: position.top,
            moveHandler: movePositionDrag,
            stopHandler: stopPositionDrag,
        }
        _userPosition.current = true
        setDragging(true)
        window.addEventListener('pointermove', movePositionDrag, true)
        window.addEventListener('pointerup', stopPositionDrag, true)
        window.addEventListener('pointercancel', stopPositionDrag, true)
        _pad.current?.setPointerCapture?.(event.pointerId)
    }

    /** Follow the captured pointer while keeping the pad within the active map bounds. */
    const movePositionDrag = event => {
        const drag = _drag.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const bounds = getReplayCameraViewerBounds({compactPreview})
        if (!bounds) return
        const width = _pad.current?.offsetWidth || DEFAULT_CONTROL_SIZE
        const height = _pad.current?.offsetHeight || DEFAULT_CONTROL_SIZE
        const nextPosition = constrainControlPosition(bounds, width, height, {
            ..._position.current,
            left: drag.left + event.clientX - drag.clientX,
            top: drag.top + event.clientY - drag.clientY,
        })
        _position.current = nextPosition
        setPosition(current => current?.left === nextPosition.left && current?.top === nextPosition.top
            && current?.scale === nextPosition.scale ? current : nextPosition)
    }

    /** Finish a pointer drag and release capture when this control owns it. */
    const stopPositionDrag = event => {
        const drag = _drag.current
        if (!drag || (event.pointerId !== undefined && drag.pointerId !== event.pointerId)) return
        _drag.current = null
        window.removeEventListener('pointermove', drag.moveHandler, true)
        window.removeEventListener('pointerup', drag.stopHandler, true)
        window.removeEventListener('pointercancel', drag.stopHandler, true)
        setDragging(false)
        if (event.type !== 'lostpointercapture'
            && _pad.current?.hasPointerCapture?.(drag.pointerId)) {
            _pad.current.releasePointerCapture?.(drag.pointerId)
        }
    }

    /** Apply one pivot movement through the correct normal-map or Replay owner. */
    const applyPivotAction = (direction, event) => {
        const context = getCameraPivotControlContext()
        if (context.captureActive || !context.scene || !context.camera
            || context.scene.mode !== SceneMode.SCENE3D
            || isJourneyReplayCameraActive(context.replay)) return

        if (mainScene ? context.video?.editing === true : context.video?.editing !== true) return
        if (!mainScene && !context.app?.stores?.main?.theJourney) return

        const existingPivot = getMainSceneCameraPivot(context.scene, context.camera)
        const pivotCreated = !existingPivot && mainScene
            && Boolean(ensureMainSceneCameraPivot(context.scene, context.camera))
        if (!existingPivot && !pivotCreated) return

        const moved = direction === 'focus'
            ? recenterMainSceneCameraPivot(context.scene, context.camera)
            : nudgeMainSceneCameraPivot(context.scene, context.camera, {
                x: PIVOT_MOVEMENT_ACTIONS[direction].x * cameraPivotMovementStep(event),
                y: PIVOT_MOVEMENT_ACTIONS[direction].y * cameraPivotMovementStep(event),
            })
        if (!moved && !pivotCreated) return

        if (mainScene) {
            void globalThis.__?.ui?.cameraManager?.persistMainSceneCameraPivot?.(context.scene, context.camera)
        }
        else {
            globalThis.__?.ui?.replay?.syncPreparationCameraComposition?.()
        }
    }

    /** Move once on press, then repeat with the original modifier step until release. */
    const startButtonHold = (direction, event) => {
        if (event.button !== 0 || !Number.isFinite(event.pointerId) || _buttonHold.current) return
        const modifiers = {ctrlKey: event.ctrlKey, shiftKey: event.shiftKey}
        const hold = {
            pointerId: event.pointerId,
            target: event.currentTarget,
            stopHandler: stopButtonHold,
            delayId: null,
            intervalId: null,
        }
        _buttonHold.current = hold
        applyPivotAction(direction, modifiers)
        hold.delayId = window.setTimeout(() => {
            if (_buttonHold.current !== hold) return
            hold.intervalId = window.setInterval(() => {
                if (_buttonHold.current === hold) applyPivotAction(direction, modifiers)
            }, BUTTON_HOLD_REPEAT_INTERVAL)
        }, BUTTON_HOLD_REPEAT_DELAY)
        window.addEventListener('pointerup', stopButtonHold, true)
        window.addEventListener('pointercancel', stopButtonHold, true)
        hold.target?.setPointerCapture?.(event.pointerId)
    }

    /** Stop a held-button repeat when its pointer is released or cancelled. */
    const stopButtonHold = event => {
        const hold = _buttonHold.current
        if (!hold || (event.pointerId !== undefined && hold.pointerId !== event.pointerId)) return
        clearButtonHold()
        if (event.type !== 'lostpointercapture' && hold.target?.hasPointerCapture?.(hold.pointerId)) {
            hold.target.releasePointerCapture?.(hold.pointerId)
        }
    }

    /** Preserve keyboard activation while pointer presses use the hold-repeat handler. */
    const activatePivotButton = (direction, event) => {
        if (event.detail > 0) return
        applyPivotAction(direction, event)
    }

    if (!visible || !position) return null

    const scene = globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene
    const camera = globalThis.lgs?.camera ?? globalThis.lgs?.viewer?.camera
    const disabled = !scene || !camera || scene.mode !== SceneMode.SCENE3D

    return (
        <div className="camera-pivot-positioning-controls__layer"
             style={{left: `${position.left}px`, top: `${position.top}px`, transform: `scale(${position.scale})`}}
             data-capture-exclude="true">
            <div ref={_pad}
                 className={`camera-pivot-positioning-controls__pad wa-theme-lgs1920-on-map${dragging ? ' is-dragging' : ''}`}
                 role="group"
                 aria-label={UI_ACTIONS.replayCameraPositioning.label}
                 aria-description="Drag empty areas to move. Default movement is 10 pixels. Hold Shift for 50 pixels or Ctrl for 1 pixel."
                 onPointerDown={startPositionDrag}
                 onPointerUp={stopPositionDrag}
                 onPointerCancel={stopPositionDrag}
                 onLostPointerCapture={stopPositionDrag}>
                <span aria-hidden="true"/>
                <WaButton
                    className="camera-pivot-positioning-controls__button"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.moveCameraPivotUp.label}
                    onPointerDown={event => startButtonHold('up', event)}
                    onPointerUp={stopButtonHold}
                    onPointerCancel={stopButtonHold}
                    onLostPointerCapture={stopButtonHold}
                    onClick={event => activatePivotButton('up', event)}
                >
                    <WaIcon {...UI_ACTIONS.moveCameraPivotUp.icon} aria-hidden="true"/>
                </WaButton>
                <span aria-hidden="true"/>
                <WaButton
                    className="camera-pivot-positioning-controls__button"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.moveCameraPivotLeft.label}
                    onPointerDown={event => startButtonHold('left', event)}
                    onPointerUp={stopButtonHold}
                    onPointerCancel={stopButtonHold}
                    onLostPointerCapture={stopButtonHold}
                    onClick={event => activatePivotButton('left', event)}
                >
                    <WaIcon {...UI_ACTIONS.moveCameraPivotLeft.icon} aria-hidden="true"/>
                </WaButton>
                <WaButton
                    className="camera-pivot-positioning-controls__button camera-pivot-positioning-controls__focus"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.focusMapPivot.label}
                    onClick={event => applyPivotAction('focus', event)}
                >
                    <WaIcon {...UI_ACTIONS.focusMapPivot.icon} aria-hidden="true"/>
                </WaButton>
                <WaButton
                    className="camera-pivot-positioning-controls__button"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.moveCameraPivotRight.label}
                    onPointerDown={event => startButtonHold('right', event)}
                    onPointerUp={stopButtonHold}
                    onPointerCancel={stopButtonHold}
                    onLostPointerCapture={stopButtonHold}
                    onClick={event => activatePivotButton('right', event)}
                >
                    <WaIcon {...UI_ACTIONS.moveCameraPivotRight.icon} aria-hidden="true"/>
                </WaButton>
                <span aria-hidden="true"/>
                <WaButton
                    className="camera-pivot-positioning-controls__button"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.moveCameraPivotDown.label}
                    onPointerDown={event => startButtonHold('down', event)}
                    onPointerUp={stopButtonHold}
                    onPointerCancel={stopButtonHold}
                    onLostPointerCapture={stopButtonHold}
                    onClick={event => activatePivotButton('down', event)}
                >
                    <WaIcon {...UI_ACTIONS.moveCameraPivotDown.icon} aria-hidden="true"/>
                </WaButton>
                <span aria-hidden="true"/>
            </div>
        </div>
    )
}
