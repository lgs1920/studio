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

const PIVOT_MOVEMENT_ACTIONS = Object.freeze({
    up: {x: 0, y: -1, action: UI_ACTIONS.moveCameraPivotUp},
    down: {x: 0, y: 1, action: UI_ACTIONS.moveCameraPivotDown},
    left: {x: -1, y: 0, action: UI_ACTIONS.moveCameraPivotLeft},
    right: {x: 1, y: 0, action: UI_ACTIONS.moveCameraPivotRight},
})

/** Resolve the requested pixel step, giving Ctrl precision precedence over Shift. */
export const cameraPivotMovementStep = ({ctrlKey = false, shiftKey = false} = {}) =>
    ctrlKey ? 1 : shiftKey ? 50 : 10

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

    const renderedWidth = width * scale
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

/**
 * Show camera-pivot nudges in the normal map and in Replay preparation.
 * @param {Object} props - Surface mode and compact-preview placement options.
 * @param {boolean} [props.mainScene=true] - Whether the normal map camera owns the pivot.
 * @param {boolean} [props.compactPreview=false] - Whether the active Replay preview is compact.
 * @returns {JSX.Element|null} Positioning control or null outside its visible lifecycle.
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
    const [position, setPosition] = useState(null)

    useLayoutEffect(() => {
        if (!visible || typeof window === 'undefined') {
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
            const nextPosition = resolveControlPosition(bounds, width, height, compactPreview)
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
            resizeObserver?.disconnect()
            window.removeEventListener('resize', updatePosition)
            globalThis.visualViewport?.removeEventListener('resize', updatePosition)
            globalThis.visualViewport?.removeEventListener('scroll', updatePosition)
        }
    }, [compactPreview, visible])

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

    if (!visible || !position) return null

    const scene = globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene
    const camera = globalThis.lgs?.camera ?? globalThis.lgs?.viewer?.camera
    const disabled = !scene || !camera || scene.mode !== SceneMode.SCENE3D

    return (
        <div className="camera-pivot-positioning-controls__layer"
             style={{left: `${position.left}px`, top: `${position.top}px`, transform: `scale(${position.scale})`}}
             data-capture-exclude="true">
            <div ref={_pad}
                 className="camera-pivot-positioning-controls__pad wa-theme-lgs1920-on-map"
                 role="group"
                 aria-label={UI_ACTIONS.replayCameraPositioning.label}
                 aria-description="Default movement is 10 pixels. Hold Shift for 50 pixels or Ctrl for 1 pixel.">
                <span aria-hidden="true"/>
                <WaButton
                    className="camera-pivot-positioning-controls__button"
                    size="s"
                    variant="neutral"
                    appearance="filled"
                    disabled={disabled}
                    aria-label={UI_ACTIONS.moveCameraPivotUp.label}
                    onClick={event => applyPivotAction('up', event)}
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
                    onClick={event => applyPivotAction('left', event)}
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
                    onClick={event => applyPivotAction('right', event)}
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
                    onClick={event => applyPivotAction('down', event)}
                >
                    <WaIcon {...UI_ACTIONS.moveCameraPivotDown.icon} aria-hidden="true"/>
                </WaButton>
                <span aria-hidden="true"/>
            </div>
        </div>
    )
}
