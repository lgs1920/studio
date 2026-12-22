/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentOverlay.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-27
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { Widget } from '@Components/MainUI/widgets/Widget'
import { CameraAdjustmentCube } from '@Components/MainUI/CameraAdjustmentCube'
import { LGS_WIDGET, SCENE_WIDGETS, SCENE_WIDGETS_BOARD } from '@Core/constants'
import {
    isJourneyReplayCameraActive,
    isJourneyReplayDryRunActive,
} from '@Core/ui/replay/JourneyReplayRuntime'
import {
    REPLAY_INITIAL_CAMERA_ANGLE,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {
    REPLAY_USER_MODE_BASIC, REPLAY_USER_MODE_EXPERT,
} from '@Core/ui/replay/ReplayUserModes'
import {applyCameraAdjustmentSettings} from '@Components/MainUI/CameraAdjustmentSettings'
import {foot, meter, UnitUtils} from '@Utils/UnitUtils'
import { cameraViewToSlippyLevel } from '@Utils/cesium/CameraLevel'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { Math as CesiumMath } from 'cesium'
import { memo, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'

const CAMERA_ADJUSTMENT_WIDGET = 'camera-adjustment-widget'
const CAMERA_CHANGE_RETRY_DELAY = 100
const ADJUSTMENT_OVERLAY_DELAY = 2000
const DEFAULT_CAMERA_ADJUSTMENT_CONFIG = {
    attachTo: 'top',
    canReduce: false,
    contextMenu: {canRemove: false},
    draggable: true,
    dynamic: true,
    group: SCENE_WIDGETS,
    id: CAMERA_ADJUSTMENT_WIDGET,
    left: '50%',
    margin: 0,
    opacity: 1,
    persist: false,
    resizable: false,
    rotatable: false,
    scalable: false,
    snappable: true,
    stopPropagation: true,
    top: '10%',
    transient: true,
    type: LGS_WIDGET,
    widgetsBoard: SCENE_WIDGETS_BOARD,
    zIndex: 11950,
}

const DEFAULT_REPLAY_OVERLAY_STATE = {
    active:        false,
    paused:        false,
    playing:       false,
    recordingSync: false,
    userMode:      REPLAY_USER_MODE_BASIC,
    camera:        {cameraAngle: REPLAY_INITIAL_CAMERA_ANGLE},
}

const DEFAULT_VIDEO_OVERLAY_STATE = {
    editing:      false,
    preRecording: false,
}

/**
 * Normalize an optional camera metric without introducing a nonfinite display value.
 *
 * @param {*} value - Raw camera metric.
 * @returns {number} Finite value or zero.
 */
const numericValueOf = value => {
    const numericValue = Number(value)
    return Number.isFinite(numericValue) ? numericValue : 0
}

/**
 * Format a camera elevation using the active measurement system.
 *
 * @param {number} height - Elevation in meters.
 * @param {number} unitSystem - Selected metric or imperial system.
 * @returns {string} Rounded elevation with its unit.
 */
const formatCameraHeight = (height, unitSystem) => UnitUtils.formatMetric(height, {
    units: [meter, foot][unitSystem] ?? meter,
    precision: 0,
}).full

/**
 * Format a live camera pose for the shared adjustment overlay.
 *
 * @param {Object} position - Raw camera metrics.
 * @param {number} unitSystem - Selected metric or imperial system.
 * @returns {Object} Display-ready camera metrics.
 */
const formatCameraAdjustmentValues = (position, unitSystem) => ({
    height: formatCameraHeight(numericValueOf(position?.height), unitSystem),
    pitch: `${Math.round(numericValueOf(position?.pitch))}°`,
    level: position?.level ?? null,
})

/**
 * Read the vertical camera clearance from already available terrain tiles.
 *
 * @returns {number|null} Clearance in meters, or null when the terrain height is unknown.
 */
const currentCameraHeightAboveGround = () => {
    const position = lgs.camera?.positionCartographic
    if (!Number.isFinite(position?.height)) {
        return null
    }

    const terrainHeight = (lgs.scene ?? lgs.viewer?.scene)?.globe?.getHeight?.(position)
    return Number.isFinite(terrainHeight) ? position.height - terrainHeight : null
}

/**
 * Subscribe to camera clearance without controlling overlay visibility or camera state.
 *
 * @param {boolean} isVisible - Whether the widget is mounted.
 * @returns {number|null} Current clearance in meters or null while unavailable.
 */
const useCameraHeightAboveGround = isVisible => {
    /** Observe Cesium movement and terrain updates for the mounted overlay. */
    const subscribeToHeight = useCallback(notify => {
        if (!isVisible) {
            return () => {}
        }

        let retryTimer = null
        let removeCameraListener = null
        let removeTerrainListener = null

        /** Wait for viewer initialization before observing its public events. */
        const attach = () => {
            if (!lgs.camera?.changed?.addEventListener) {
                retryTimer = window.setTimeout(attach, CAMERA_CHANGE_RETRY_DELAY)
                return
            }

            removeCameraListener = lgs.camera.changed.addEventListener(notify)
            const globe = (lgs.scene ?? lgs.viewer?.scene)?.globe
            removeTerrainListener = globe?.tileLoadProgressEvent?.addEventListener(notify)
            notify()
        }

        attach()
        return () => {
            window.clearTimeout(retryTimer)
            removeCameraListener?.()
            removeTerrainListener?.()
        }
    }, [isVisible])

    /** Re-read terrain on parent updates as well as Cesium event notifications. */
    const readHeight = useCallback(() => isVisible ? currentCameraHeightAboveGround() : null, [isVisible])
    return useSyncExternalStore(subscribeToHeight, readHeight, readHeight)
}

/**
 * Read the physical camera pose without changing its configuration or ownership.
 *
 * @returns {Object|null} Camera movement key and raw display metrics.
 */
const currentCameraMovementSnapshot = () => {
    const camera = lgs.camera
    const cartographic = camera?.positionCartographic
    if (!camera || !cartographic) {
        return null
    }

    const key = [
        cartographic.longitude,
        cartographic.latitude,
        cartographic.height,
        camera.heading,
        camera.pitch,
        camera.roll,
    ].map(value => Number.isFinite(Number(value)) ? Number(value).toFixed(6) : '').join('|')

    if (!key.replaceAll('|', '')) {
        return null
    }

    return {
        key,
        position: {
            height: cartographic.height,
            pitch: CesiumMath.toDegrees(camera.pitch ?? 0),
            roll: CesiumMath.toDegrees(camera.roll ?? 0),
            level: cameraViewToSlippyLevel(camera, lgs.scene ?? lgs.viewer?.scene, {
                imageryProvider: lgs.viewer?.imageryLayers?.get?.(0)?.imageryProvider,
                fallbackHeight: cartographic.height,
            }),
        },
    }
}

/**
 * Render the shared camera adjustment overlay used by orbit and panorama.
 *
 * @param {Object} props - Overlay properties.
 * @param {boolean} props.isVisible - Whether the widget is mounted.
 * @param {Object} props.config - Widget configuration.
 * @param {boolean} props.visible - Whether the overlay is displayed.
 * @param {Object} props.values - Camera adjustment values.
 * @param {boolean} [props.locked=false] - Whether the overlay is locked.
 * @param {Function} [props.onUnlock] - Unlock callback.
 * @param {Function} [props.onWheel] - Wheel callback.
 * @param {Function} [props.onDragStart] - Callback invoked when dragging starts.
 * @param {Function} [props.onDragEnd] - Callback invoked when dragging ends.
 * @returns {JSX.Element} Shared camera adjustment overlay.
 */
export const CameraAdjustmentOverlay = memo(({
    isVisible = true,
    config = DEFAULT_CAMERA_ADJUSTMENT_CONFIG,
    visible,
    values,
    locked = false,
    onUnlock,
    onWheel,
    onDragStart,
    onDragEnd,
}) => {
    const replay = useOptionalSnapshot(lgs.stores?.replay, DEFAULT_REPLAY_OVERLAY_STATE)
    const video = useOptionalSnapshot(lgs.stores?.ui?.video, DEFAULT_VIDEO_OVERLAY_STATE)
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {})
    const {current: unitSystem} = useOptionalSnapshot(lgs.settings?.unitSystem)
    const replayCamera = replay.camera ?? {}
    const dryRunActive = isJourneyReplayDryRunActive(replay, video)
    const replaying = isJourneyReplayCameraActive(replay)
    const videoCaptureActive = video.preRecording === true
        || video.exporting === true
        || video.snapshot === true
        || video.finalizing === true
    const replayPreparationVisible = video.editing === true || video.replayExpertEditorActive === true
    const hasReplayCameraAngle = [REPLAY_USER_MODE_BASIC, REPLAY_USER_MODE_EXPERT].includes(replay.userMode)
        && replayPreparationVisible
        && !dryRunActive
        && Number.isFinite(Number(replayCamera.cameraAngle))
    const cameraChangeTimer = useRef(null)
    const _dragging = useRef(false)
    const _child = useRef({})
    const _cubeChild = useRef({})
    const lastCameraKey = useRef(null)
    const [cameraChange, setCameraChange] = useState(null)
    const [cameraPose, setCameraPose] = useState(() => currentCameraMovementSnapshot()?.position ?? null)
    const heightAboveGround = useCameraHeightAboveGround(isVisible)
    const heightAboveGroundId = useId()
    const widgetConfig = config ?? DEFAULT_CAMERA_ADJUSTMENT_CONFIG

    /**
     * Pauses the shared camera-change expiration while the widget is dragged.
     */
    const handleDragStart = useCallback(() => {
        _dragging.current = true
        if (cameraChangeTimer.current) {
            window.clearTimeout(cameraChangeTimer.current)
            cameraChangeTimer.current = null
        }
        onDragStart?.()
    }, [onDragStart])

    /**
     * Restarts the shared camera-change expiration after the widget is released.
     */
    const handleDragEnd = useCallback(() => {
        _dragging.current = false
        onDragEnd?.()
        if (!cameraChange) {
            return
        }
        if (cameraChangeTimer.current) {
            window.clearTimeout(cameraChangeTimer.current)
        }
        cameraChangeTimer.current = window.setTimeout(() => {
            setCameraChange(null)
            cameraChangeTimer.current = null
        }, ADJUSTMENT_OVERLAY_DELAY)
    }, [cameraChange, onDragEnd])

    /** Persist camera-cube edits and apply them through Replay during preparation. */
    const handleCubeCameraChange = useCallback(updates => {
        applyCameraAdjustmentSettings(updates)
    }, [])

    useEffect(() => {
        _child.current.onDragStart = handleDragStart
        _child.current.onDragEnd = handleDragEnd
        _cubeChild.current.onDragStart = handleDragStart
        _cubeChild.current.onDragEnd = handleDragEnd
    }, [handleDragEnd, handleDragStart])

    useEffect(() => {
        if (widgetConfig.id !== CAMERA_ADJUSTMENT_WIDGET || !isVisible) {
            return undefined
        }

        let cancelled = false
        let retryTimer = null
        let removeChangedListener = null

        /** Refresh visible metrics after physical camera movement. */
        const handleCameraChange = () => {
            const snapshot = currentCameraMovementSnapshot()
            if (!snapshot || snapshot.key === lastCameraKey.current) {
                return
            }

            lastCameraKey.current = snapshot.key
            setCameraPose(snapshot.position)
            // Keep raw meters so unit changes also update an already visible reading.
            setCameraChange({position: snapshot.position})

            if (cameraChangeTimer.current) {
                window.clearTimeout(cameraChangeTimer.current)
                cameraChangeTimer.current = null
            }
            if (_dragging.current) {
                return
            }
            cameraChangeTimer.current = window.setTimeout(() => {
                setCameraChange(null)
                cameraChangeTimer.current = null
            }, ADJUSTMENT_OVERLAY_DELAY)
        }

        /** Attach the camera movement listener once the viewer is available. */
        const attachCameraListener = () => {
            if (cancelled) {
                return
            }
            if (!lgs.camera?.changed?.addEventListener) {
                retryTimer = window.setTimeout(attachCameraListener, CAMERA_CHANGE_RETRY_DELAY)
                return
            }

            const initialSnapshot = currentCameraMovementSnapshot()
            lastCameraKey.current = initialSnapshot?.key ?? null
            removeChangedListener = lgs.camera.changed.addEventListener(handleCameraChange)
        }

        attachCameraListener()

        return () => {
            cancelled = true
            removeChangedListener?.()
            if (retryTimer) {
                window.clearTimeout(retryTimer)
            }
            if (cameraChangeTimer.current) {
                window.clearTimeout(cameraChangeTimer.current)
                cameraChangeTimer.current = null
            }
        }
    }, [isVisible, widgetConfig])

    const displayedValues = cameraChange
        ? formatCameraAdjustmentValues(cameraChange.position, unitSystem)
        : values ?? {height: '', level: null, pitch: ''}
    const displayedHeightAboveGround = heightAboveGround === null
        ? '—'
        : formatCameraHeight(heightAboveGround, unitSystem)
    const displayedVisible = visible || cameraChange !== null
    const replayCamPreviewVisible = replaySettings.camPreviewVisible !== false
    /** Keep the drone renderer mounted throughout Replay preparation. */
    const replayCameraCubeAvailable = hasReplayCameraAngle && !replaying && !videoCaptureActive

    return (
        <>
            <Widget
                isVisible={isVisible}
                config={widgetConfig}
                childRef={_child}
                className={`camera-adjustment-widget-shell${displayedVisible ? ' adjustment-visible' : ''}`}
            >
                <div className="camera-adjustment-overlay" onWheel={onWheel}>
                    <span className="camera-adjustment-metric">
                        <WaIcon name="video" variant="regular"/>
                        <strong>{displayedValues.height}</strong>
                    </span>
                    <span className="camera-adjustment-metric" id={heightAboveGroundId}
                          aria-label="Height above ground" tabIndex={displayedVisible ? 0 : -1}>
                        <WaIcon name="ruler-vertical" variant="regular"/>
                        <strong>{displayedHeightAboveGround}</strong>
                    </span>
                    <WaTooltip for={heightAboveGroundId} disabled={!displayedVisible}>Height above ground</WaTooltip>
                    <span className="camera-adjustment-metric">
                        <WaIcon name="angle" variant="regular"/>
                        <strong>{displayedValues.pitch}</strong>
                    </span>
                    {displayedValues.level !== null && displayedValues.level !== undefined && (
                        <span className="camera-adjustment-metric">
                            <WaIcon name="magnifying-glass-location" variant="regular"/>
                            <strong>{displayedValues.level}</strong>
                        </span>
                    )}
                    {hasReplayCameraAngle && (
                        <span className="camera-adjustment-metric" aria-label="Replay camera angle">
                            <WaIcon name="video" variant="regular"/>
                            <strong>{`${Math.round(Number(replayCamera.cameraAngle))}°`}</strong>
                        </span>
                    )}
                    {locked && onUnlock && (
                        <button
                            type="button"
                            className="camera-adjustment-lock-control"
                            aria-label="Unlock camera adjustment widget"
                            onClick={onUnlock}
                            onPointerDown={event => event.stopPropagation()}
                        >
                            <WaIcon name="lock" variant="regular"/>
                        </button>
                    )}
                </div>
            </Widget>
            {replayCameraCubeAvailable && (
                <CameraAdjustmentCube
                    isVisible={isVisible}
                    previewVisible={replayCamPreviewVisible}
                    preparation={replayPreparationVisible}
                    childRef={_cubeChild}
                    heightAboveGround={heightAboveGround}
                    formattedHeight={displayedHeightAboveGround}
                    pitchDegrees={cameraPose?.pitch ?? replayCamera.pitch ?? -65}
                    yawDegrees={Number(replayCamera.cameraAngle)}
                    rollDegrees={cameraPose?.roll ?? 0}
                    cameraSettings={replayCamera}
                    onInteractionStart={handleDragStart}
                    onInteractionEnd={handleDragEnd}
                    onCameraChange={handleCubeCameraChange}
                />
            )}
        </>
    )
})
