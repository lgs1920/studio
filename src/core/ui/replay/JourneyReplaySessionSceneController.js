/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplaySessionSceneController.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Scene, camera state and renderer binding for journey replay.
 */

import {acquireReplayCameraOwnership, releaseReplayCameraOwnership, replayOwnedCameraFor, replayReturnCameraStateFor} from './ReplayCameraOwnership'
import {replayCameraFor, replayRendererFor, replayRenderTargetFor} from './ReplayRenderTarget'
import { REPLAY_DRAWER }                                                               from '@Core/constants'
import {
    getJourneyReplayHideOtherJourneys,
}                                                                                          from '@Core/ui/JourneyVisibility'
import {
    CameraUtils,
}                                                                                          from '@Utils/cesium/CameraUtils'
import {
    clearMainSceneCameraPivot,
    getMainSceneCameraPivot,
    setMainSceneCameraPivot,
}                                                                                          from '@Core/ui/MainSceneCameraPivot'
import {
    POIUtils,
}                                                                                          from '@Utils/cesium/POIUtils'
import {
    TrackUtils,
}                                                                                          from '@Utils/cesium/TrackUtils'
import { Journey }                                                                         from '@Core/Journey'
import {
    ArcType, Cartesian2, Cartesian3, Cartographic, CatmullRomSpline, Color, ExtrapolationType, JulianDate,
    EasingFunction, HeightReference, HorizontalOrigin, LinearApproximation, Math as CesiumMath, Matrix4,
    PolylineDashMaterialProperty, SampledPositionProperty, SceneTransforms, Transforms, VerticalOrigin,
}                                                                                          from 'cesium'
import {
    JourneyReplayCesiumRenderer,
}                                                                                          from './JourneyReplayCesiumRenderer'
import { REPLAY_CLIP_SLOT_START, REPLAY_CLIP_SLOT_STOP, normalizeJourneyReplayClips } from './JourneyReplayClips'
import {
    currentJourneyReplayCameraSettings, currentJourneyReplayPoiBehavior, currentJourneyReplaySample, finiteNumber,
    isJourneyReplayTraceActive,
    isJourneyReplayVideoCaptureActive, publishReplayClipFrameState, replayStore, resetRuntimeProgress, resolveJourneyReplayRuntimeClips,
    updateReplayFrameRenderContract,
} from './JourneyReplayRuntime'
import * as JourneyReplayCameraController from './JourneyReplayCameraController'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from './JourneyReplayInternal'
import * as JourneyReplayVisibilityController from './JourneyReplayVisibilityController'
import * as JourneyReplayClipController from './JourneyReplayClipController'
import {
    clamp, lerp, hasFiniteLonLat, sanitizeOrientationRadians, replayHeadingFromLocalAxisAngle, replayPitchLookaheadFactor, replayCameraHeadingForAngle, replayAngularDelta, replayHeadingEasingFactor, replayCameraRecenterDuration, replayTargetSampleForClip, replayCameraRangeFromPitch, replayCameraRecenterHeight, replayCameraRecenterHorizontalDistance, replayToleranceZoneBounds, replayCenteredZone, replayCenteredSquareZone, replayNavigationZone, replayRuntimeTrackingSettings, replayDynamicTargetPointInZone, replayIsWindowPointOutsideToleranceZone, replayInnerToleranceZoneBounds, replayInsetBounds, replayWindowCollisionFromPoint, interpolateRadians, smoothClipProgress, replayCameraHeadingWithHysteresis, degreesToRadians, radiansToDegrees, safeCartesianFromLonLat, safeCartographicFromCartesian, cameraGuideSampleFromRawSamples, projectToLocalMeters, cartographicToLonLat
} from './JourneyReplayCameraMath'
import {
    REPLAY_SCOPE_ALL_TRACKS, JourneyReplayPathSampler,
}                                                                                          from './JourneyReplayPathSampler'
import {
    REPLAY_EVENT_END, REPLAY_EVENT_PAUSE, REPLAY_EVENT_RESUME, REPLAY_EVENT_START,
    REPLAY_EVENT_STOP, REPLAY_EVENT_UPDATE, JourneyReplayPlaybackController,
}                                                                                          from './JourneyReplayPlaybackController'
import { replayVideoTraceDebug }                                                           from './ReplayVideoTraceDebug'
import {disposeReplaySceneFrameQualifier} from './ReplaySceneFrameQualifier'
import {
    currentReplaySessionOwnership,
    invalidateReplaySessionOwnership,
    ownsReplaySession,
    releaseReplaySessionOwnership,
} from './ReplaySessionOwnership'
import {
    DEFAULT_REPLAY_POI_DISPLAY_DURATION_SECONDS, normalizeJourneyReplayPOISettings,
}                                                                                          from './JourneyReplayPOISettings'
import {
    REPLAY_CAMERA_ALTITUDE_CONSTANT, REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET,
    REPLAY_MARKER_MODE_HYSTERESIS, REPLAY_MARKER_MODE_NAVIGATION,
    REPLAY_MARKER_MODE_TRACE, getJourneyReplaySettings, normalizeJourneyReplayMarker,
    normalizeJourneyReplayProgressionStyle, normalizeJourneyReplaySmoothing, normalizeJourneyReplayTrace,
}                                                                                          from './JourneyReplayProgressionStyle'


import {
    DEFAULT_DURATION,
    PROFILE_HOVER_RENDER_INTERVAL,
    METRIC_OVERLAY_TTL,
    REPLAY_HEADING_TRANSITION_DURATION_SECONDS,
    SAFE_TOP_DOWN_PITCH,
    CAMERA_GUIDE_MIN_STEPS,
    CAMERA_GUIDE_MAX_STEPS,
    CAMERA_GUIDE_TARGET_SPACING_METERS,
    CAMERA_GUIDE_TURN_STEP_RADIANS,
    CARTESIAN_EPSILON,
    CAMERA_HEADING_HYSTERESIS_RADIANS,
    CAMERA_HEADING_LOOKAHEAD_PROGRESS,
    CAMERA_HEADING_MIN_CHANGE_RADIANS,
    CAMERA_RASANT_PITCH_LIMIT_RADIANS,
    CAMERA_RASANT_PITCH_RELEASE_RADIANS,
    CAMERA_VIEW_POSITION_EPSILON_METERS,
    CAMERA_VIEW_ANGLE_EPSILON_RADIANS,
    CAMERA_TIMING_START_ANGLE_RADIANS,
    CAMERA_TIMING_SETTLE_ANGLE_RADIANS,
    CAMERA_DETERMINISTIC_FOLLOW_RESPONSE_SECONDS,
    CAMERA_UPDATE_MIN_PROGRESS_DELTA,
    CAMERA_REDIRECT_MAX_TRANSITION_SECONDS,
    CAMERA_REDIRECT_LOOKAHEAD_DISTANCE_METERS,
    CAMERA_REDIRECT_TRACE_VISIBILITY_OFFSETS_METERS,
    CAMERA_REDIRECT_REQUIRED_TRACE_OFFSET_METERS,
    CAMERA_REDIRECT_TERRAIN_LINE_SEGMENTS,
    CAMERA_REDIRECT_TERRAIN_CLEARANCE_METERS,
    CAMERA_REDIRECT_RENDERED_DEPTH_CLEARANCE_METERS,
    REPLAY_TOLERANCE_OUTER_INSET_RATIO,
    REPLAY_TOLERANCE_INNER_INSET_RATIO,
    REPLAY_TOLERANCE_RECENTER_REPLACE_DELAY_MS,
    REPLAY_TRACKING_NAVIGATION_ZONE_RATIO,
    REPLAY_TRACKING_NAVIGATION_NARROW_CROP_RATIO,
    REPLAY_TRACKING_NAVIGATION_NARROW_ZONE_RATIO,
    REPLAY_TRACKING_DYNAMIC_TRIGGER_ZONE_RATIO,
    REPLAY_TRACKING_DYNAMIC_TARGET_ZONE_RATIO,
    REPLAY_TRACKING_DYNAMIC_LOOKAHEAD_FACTOR,
    REPLAY_POI_TRIGGER_EPSILON_METERS,
    REPLAY_POI_TRIGGER_SCAN_MARGIN_METERS,
    REPLAY_JOURNEY_TOOLBAR_VISIBILITY_EVENT,
    REPLAY_EVENT_STOP_CLIPS_COMPLETE,
    CAMERA_REDIRECT_CANDIDATES,
    isUsableCartesian3,
    safeCartesian3Normalize,
    safeCartesian3Lerp,
} from './JourneyReplaySessionShared'

/** Preserve Replay settings independently of normal Cesium navigation. */
export const syncCameraFromCesiumControls = () => null

export const handleProfileHover = (mode, {sample, source = 'profile'} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        if (!sample) {
            return null
        }

        const store = replayStore()
        if (store) {
            store.hoverSample = sample
            store.metricOverlay = {
                visible:   true,
                source,
                anchor:    {
                    longitude: sample.longitude,
                    latitude:  sample.latitude,
                    altitude:  sample.altitude ?? sample.height,
                },
                sample,
                expiresAt: Date.now() + METRIC_OVERLAY_TTL,
            }
        }

        call.scheduleProfileHoverMarker(sample)
        return sample
    }

export const handleProfileLeave = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const store = replayStore()
        if (store) {
            store.hoverSample = null
        }
    }

export const stop = (mode, options = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        disposeReplaySceneFrameQualifier(mode)
        state.clipSequenceToken++
        state.preserveStartCameraComposition = false
        call.cancelPreparationCameraGesture?.()
        call.stopStopClipPOIMaskLoop()
        if (replayOwnedCameraFor(mode)) {
            call.cancelActiveCameraFlight()
        }
        call.stopCameraLiveSyncLoop()
        state.deferPlaybackCameraRestore = options.emit !== false
        const shouldDeferSceneRestore = options.deferSceneRestore === true || state.sceneRestoreDeferred === true
        const sample = state.controller.stop({
            ...options,
            clearProgress: options.clearProgress ?? true,
        })
        call.setJourneyReplayOrbitAllowed(true)
        call.setContinuousRender(false)
        call.removeToleranceZoneOverlay()
        call.setToleranceZoneOverlayVisible(false)
        if (options.emit === false) {
            call.restorePlaybackCameraSettings()
            state.cameraStateRestoredBeforeSceneCleanup = true
            call.restoreCameraState({clear: false})
        }
        if (shouldDeferSceneRestore) {
            state.sceneRestoreDeferred = true
            resetRuntimeProgress(replayStore())
            return sample
        }

        state.sceneRestorePromise = call.restorePlaybackScene()
        return sample
    }

export const restorePlaybackScene = (mode, {force = false} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        if (!force && !state.sceneRestoreDeferred) {
            return false
        }

        if (state.sceneRestorePromise) {
            return state.sceneRestorePromise
        }

        replayRendererFor(mode).clear()
        // `restorePlaybackSceneInternal` owns the state promise and clears it
        // after focus and camera restoration have both completed. Keep that
        // identity intact so its finalizer cannot be skipped by this wrapper.
        return call.restorePlaybackScene().then(() => true)
    }

export const waitForSceneRestore = (mode) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
        return state.sceneRestorePromise ?? Promise.resolve()
    }

/**
 * Invalidates a pending scene restoration from a previous replay lifecycle.
 * @param {Object} mode - Replay session instance
 * @returns {boolean} Whether a pending restoration was invalidated
 */
export const cancelPendingSceneRestore = (mode) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    if (!state.sceneRestorePromise) {
        return false
    }

    call.cancelActiveCameraFlight()
    state.sceneRestorePromise = null
    state.sceneRestoreDeferred = false
    state.deferPlaybackCameraRestore = false
    state.cameraStateRestoredBeforeSceneCleanup = true
    return true
}

export const dispose = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.replayPOIEntityLookup?.dispose?.()
        state.replayPOIEntityLookup = null
        state.replayUniqueNearbyPOIs = null
        state.replayUniqueNearbyPOIById = null
        state.replayPOIPassageProgressIndex = null
        state.replayStartPOI = null
        disposeReplaySceneFrameQualifier(mode)
        call.stop({emit: false})
        const preparationExitCameraState = state.preparationExitCameraState
        const ownedCamera = replayOwnedCameraFor(mode)
        if (ownedCamera) {
            call.restoreCameraState()
        }
        if (preparationExitCameraState) {
            call.restoreCameraState({
                cameraState: preparationExitCameraState,
                targetCamera: globalThis.lgs?.viewer?.camera ?? globalThis.lgs?.camera,
                snapPivotMarker: true,
            })
        }
        else if (!ownedCamera) {
            call.restoreCameraState()
        }
        state.preparationExitCameraState = null
        mode.clearRenderTarget?.()
        invalidateReplaySessionOwnership(mode)
        state.replayEntryCameraState = null
        if (state.profileHoverTimeout !== null) {
            clearTimeout(state.profileHoverTimeout)
            state.profileHoverTimeout = null
        }
        state.unbind.forEach(unbind => unbind())
        state.unbind = []
    }

/**
 * Reset replay camera runtime state.
 *
 * @param {object} mode - Replay session mode.
 * @param {object} [options] - Reset options.
 * @param {boolean} [options.preserveSavedCameraState=false] - Preserve the entry camera state.
 * @param {boolean} [options.preserveConstrainedPath=true] - Preserve the interactive/export shared path.
 * @returns {void}
 */
export const resetCameraController = (mode, {
    preserveSavedCameraState = false,
    preserveConstrainedPath = true,
} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        call.cancelPreparationCameraGesture?.()
        call.stopCameraLiveSyncLoop()
        state.cameraGuide = null
        state.cameraGuideSourceKey = null
        state.cameraGuidePositionProperty = null
        state.cameraGuidePositionPropertyKey = null
        state.clipCameraContinuity = null
        if (!preserveConstrainedPath) {
            state.constrainedReplayCameraPath = null
        }
        state.cameraMode = null
        state.cameraFlightActive = false
        call.cancelCameraBezierTransition(false)
        state.lastToleranceRecenterAt = null
        state.lastToleranceRecenterProgress = null
        state.lastNavigationRecenterAt = null
        state.lastNavigationRecenterProgress = null
        state.navigationCameraView = null
        state.navigationPredictiveViolationAt = null
        state.preserveStartCameraComposition = false
        state.lastPlaybackUpdateProgressKey = null
        if (!preserveSavedCameraState) {
            state.savedCameraState = null
            state.replayEntryCameraState = null
            state.playbackStartCameraSettings = null
        }
        state.lastCameraHeading = null
        state.lastCameraPitch = null
        state.lastNominalCameraHeading = null
        state.lastNominalCameraPitch = null
        state.lastAppliedCameraView = null
        state.lastReplayLogicalFrame = null
        state.cameraRedirectState = null
        call.resetReplayCameraPitchCorrection()
        state.cameraUserAdjusting = false
        state.cameraApplyingView = false
        state.terrainHeightLookupBypass = false
        state.terrainHeightLookupTrace = false
        state.cameraPointerActive = false
        state.replayCameraPrepared = false
        state.replayPreparationSample = null
        state.cameraAutoTrackingIgnoreUntil = 0
        state.journeyToolbarHidden = false
        state.journeyToolbarWasVisible = null
        state.introHeadingTransition = null
        call.removeToleranceZoneOverlay()
        if (state.cameraManualInteractionTimer !== null) {
            clearTimeout(state.cameraManualInteractionTimer)
            state.cameraManualInteractionTimer = null
        }
        const ownedCamera = replayOwnedCameraFor(mode)
        if (ownedCamera) {
            ownedCamera.cancelFlight?.()
        }
    }

/**
 * Copy the current geographic camera pivot when it is usable.
 *
 * @param {Object|null} pivot - Camera manager or store target.
 * @returns {Object|null} Serializable camera pivot.
 */
const cloneCameraPivot = pivot => {
    const longitude = finiteNumber(pivot?.longitude)
    const latitude = finiteNumber(pivot?.latitude)
    const height = finiteNumber(pivot?.height) ?? finiteNumber(pivot?.simulatedHeight)
    if (longitude === null || latitude === null || height === null) {
        return null
    }

    return Object.assign({}, pivot, {
        height,
        latitude,
        longitude,
    })
}

/**
 * Restore a geographic camera pivot to the live camera manager and store.
 *
 * @param {Object|null} pivot - Serializable camera pivot.
 * @returns {void}
 */
const restoreCameraPivot = pivot => {
    if (!pivot) {
        return
    }

    const cameraManager = globalThis.__?.ui?.cameraManager
    if (cameraManager) {
        cameraManager.target = Object.assign({}, pivot)
    }
    const cameraStore = globalThis.lgs?.stores?.main?.components?.camera
    if (cameraStore) {
        cameraStore.target = Object.assign({}, pivot)
    }
}

/**
 * Resolve a preparation anchor without changing the normal map pivot.
 *
 * @param {object} mode - Replay session mode.
 * @param {object|null} sample - Departure sample used by the preparation camera.
 * @returns {object|null} Prepared geographic anchor.
 */
export const setReplayPreparationPivot = (mode, sample) => {
    const longitude = finiteNumber(sample?.longitude)
    const latitude = finiteNumber(sample?.latitude)
    const height = finiteNumber(sample?.altitude ?? sample?.height) ?? 0
    if (longitude === null || latitude === null) {
        return null
    }

    const pivot = {
        height,
        latitude,
        longitude,
    }
    return pivot
}

/**
 * Record the physical camera height while Replay owns the Cesium camera.
 *
 * @param {Object} mode - Replay session mode.
 * @returns {number|null} Highest recorded camera altitude.
 */
export const recordReplayCameraAltitude = mode => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    if (!state.replayCameraAltitudeTracking) {
        return finiteNumber(state.maxReplayCameraAltitude)
    }

    const height = finiteNumber(replayCameraFor(mode)?.positionCartographic?.height)
    if (height !== null) {
        state.maxReplayCameraAltitude = Math.max(
            finiteNumber(state.maxReplayCameraAltitude) ?? height,
            height,
        )
    }

    return finiteNumber(state.maxReplayCameraAltitude)
}

/**
 * Track the highest physical Cesium camera altitude for the current Replay.
 *
 * @param {Object} mode - Replay session mode.
 * @returns {number|null} Initial recorded camera altitude.
 */
export const startReplayCameraAltitudeTracking = mode => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    stopReplayCameraAltitudeTracking(mode)
    state.maxReplayCameraAltitude = null
    state.replayCameraAltitudeTracking = true
    recordReplayCameraAltitude(mode)

    const scene = mode[JOURNEY_REPLAY_INTERNAL_CALL].cesiumScene?.()
    const sampleAltitude = () => recordReplayCameraAltitude(mode)
    const removeListener = scene?.postRender?.addEventListener?.(sampleAltitude)
    state.replayCameraAltitudeTrackingRemove = typeof removeListener === 'function'
        ? removeListener
        : typeof scene?.postRender?.removeEventListener === 'function'
            ? () => scene.postRender.removeEventListener(sampleAltitude)
            : null

    return finiteNumber(state.maxReplayCameraAltitude)
}

/**
 * Stop recording Replay camera altitude and release its Cesium render listener.
 *
 * @param {Object} mode - Replay session mode.
 * @returns {number|null} Highest recorded camera altitude.
 */
export const stopReplayCameraAltitudeTracking = mode => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    state.replayCameraAltitudeTracking = false
    state.replayCameraAltitudeTrackingRemove?.()
    state.replayCameraAltitudeTrackingRemove = null
    return finiteNumber(state.maxReplayCameraAltitude)
}

/** Determine whether a camera belongs to Studio's main Cesium viewer. */
const isStudioCamera = camera => camera === globalThis.lgs?.camera
    || camera === globalThis.lgs?.viewer?.camera

/**
 * Capture the current Cesium pose without taking Replay camera ownership.
 *
 * @param {object} mode - Replay session mode.
 * @param {object} [options] - Snapshot options.
 * @param {object|null} [options.camera] - Camera to capture.
 * @param {object|null} [options.sample] - Replay sample used for fallback coordinates.
 * @returns {object|null} Captured camera state.
 */
export const captureCameraSnapshot = (mode, {camera = replayCameraFor(mode), sample = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const position = camera?.positionCartographic
    const sampleHeight = finiteNumber(sample?.altitude ?? sample?.height, null)
    if (!camera && sampleHeight === null) {
        return null
    }

    const cameraManagerPivot = cloneCameraPivot(globalThis.__?.ui?.cameraManager?.target)
    const cameraPivot = cameraManagerPivot
        ?? cloneCameraPivot(globalThis.lgs?.stores?.main?.components?.camera?.target)
    const scene = globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene
    // The visible marker keeps its world position separately from the geographic camera target.
    const scenePivot = isStudioCamera(camera) ? getMainSceneCameraPivot(scene, camera) : null
    return {
        worldPose: camera?.positionWC && camera?.directionWC && camera?.upWC && camera?.transform
            ? {
                position: {...camera.positionWC},
                direction: {...camera.directionWC},
                up: {...camera.upWC},
                transform: Matrix4.toArray(camera.transform),
            }
            : null,
        destination: {
            longitude: finiteNumber(position?.longitude, null) !== null ? CesiumMath.toDegrees(position.longitude) : finiteNumber(sample?.longitude, null) ?? 0,
            latitude:  finiteNumber(position?.latitude, null) !== null ? CesiumMath.toDegrees(position.latitude) : finiteNumber(sample?.latitude, null) ?? 0,
            height:    finiteNumber(position?.height, null) ?? sampleHeight ?? 0,
        },
        orientation: {
            heading: finiteNumber(camera?.heading, null) ?? state.lastCameraHeading ?? 0,
            pitch:   finiteNumber(camera?.pitch, null) ?? state.lastCameraPitch ?? SAFE_TOP_DOWN_PITCH,
            roll:    finiteNumber(camera?.roll, null) ?? 0,
        },
        altitude: finiteNumber(position?.height, null) ?? sampleHeight ?? 0,
        pivot: cameraPivot,
        scenePivot: scenePivot ? {x: scenePivot.x, y: scenePivot.y, z: scenePivot.z} : null,
        mapPosition: isStudioCamera(camera)
            ? {...globalThis.__?.ui?.cameraManager?.position}
            : null,
    }
}

/**
 * Mirror the active isolated Replay camera into Studio's visible viewer.
 *
 * The export camera owns the frame's position and orientation. Keep the
 * visible viewer's own frustum so its image scale remains tied to the visible
 * viewport instead of the Native HQ output dimensions. The visible camera is
 * restored to its pre-export snapshot by the exporter during cleanup.
 *
 * @param {object} mode - Replay session mode.
 * @returns {boolean} Whether the visible camera was updated.
 */
export const syncVisibleCameraToRenderTarget = (mode) => {
    const target = replayRenderTargetFor(mode)
    const sourceCamera = target?.viewer?.camera ?? target?.camera ?? target?.scene?.camera
    const visibleCamera = globalThis.lgs?.viewer?.camera ?? globalThis.lgs?.camera
    if (!sourceCamera || !visibleCamera || sourceCamera === visibleCamera) {
        return false
    }

    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    // Camera.changed is raised by Cesium on the next render. Keep the
    // export-driven camera updates from being interpreted as manual UI edits.
    state.suppressPlaybackCameraSync = true

    visibleCamera.cancelFlight?.()
    visibleCamera.lookAtTransform(Matrix4.clone(sourceCamera.transform))
    visibleCamera.setView({
        destination: Cartesian3.clone(sourceCamera.positionWC),
        orientation: {
            direction: Cartesian3.clone(sourceCamera.directionWC),
            up: Cartesian3.clone(sourceCamera.upWC),
        },
    })
    const visibleScene = globalThis.lgs?.viewer?.scene ?? globalThis.lgs?.scene
    visibleScene?.requestRender?.()
    return true
}

/** Save the current camera pose and acquire the camera lease for Replay. */
export const captureCameraState = (mode, {sample = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const camera = replayCameraFor(mode)
    const previousCamera = replayOwnedCameraFor(mode)
    if (previousCamera && previousCamera !== camera) {
        call.restoreCameraState()
    }

    const captured = captureCameraSnapshot(mode, {camera, sample})
    if (!captured) {
        state.savedCameraState = null
        return null
    }

    state.savedCameraState = acquireReplayCameraOwnership(mode, camera, captured)
    return state.savedCameraState
}

export const capturePlaybackCameraSettings = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.playbackStartCameraSettings = currentJourneyReplayCameraSettings()
        if (globalThis.lgs?.stores?.replay) {
            globalThis.lgs.stores.replay.cameraUserAdjusted = false
        }
    }

export const captureJourneyReplayDrawerStateBeforePlayback = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const drawerManager = globalThis.__?.ui?.drawerManager ?? null
        state.replayDrawerWasOpenBeforePlayback = drawerManager?.isCurrent?.(REPLAY_DRAWER) === true
                                                || globalThis.lgs?.stores?.ui?.drawers?.open === REPLAY_DRAWER
        if (state.replayDrawerWasOpenBeforePlayback) {
            drawerManager?.close?.()
        }
    }

export const markPlaybackCameraUserAdjusted = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        if (globalThis.lgs?.stores?.replay) {
            globalThis.lgs.stores.replay.cameraUserAdjusted = true
        }
    }

/** Restore runtime settings from the active Journey without persisting an old playback baseline. */
export const restorePlaybackCameraSettings = (mode) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
        const store = replayStore()
        const cameraUserAdjusted = store?.cameraUserAdjusted === true
        const initialCamera = state.playbackStartCameraSettings
        state.playbackStartCameraSettings = null

        if (store) {
            store.cameraUserAdjusted = false
        }

        if (!initialCamera) {
            return null
        }

        // A previous session can finish cleanup after the next preparation has
        // started. Restoring its map view must not overwrite the new Replay edits.
        const preparationActive = store?.basicPreparationActive === true
            || globalThis.lgs?.stores?.ui?.video?.editing === true
        if (preparationActive) {
            return null
        }

        const configuredCamera = currentJourneyReplayCameraSettings()
        const configuredCameraChanged = JSON.stringify(configuredCamera) !== JSON.stringify(initialCamera)
        // Keep runtime-only camera gestures, unless the active Replay settings
        // changed while playback ran. In that case, cleanup must honor the
        // latest configured Journey rather than restoring the captured session.
        if (cameraUserAdjusted && !configuredCameraChanged && store?.camera) {
            return store.camera
        }

        // Terminal cleanup may run after the active Journey changed. Restore
        // its current settings without saving the previous session's camera.
        if (store) {
            store.camera = configuredCamera
        }
        return configuredCamera
    }

export const restoreJourneyReplayDrawerAfterPlayback = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        if (!state.replayDrawerWasOpenBeforePlayback) {
            return
        }

        state.replayDrawerWasOpenBeforePlayback = false
        globalThis.__?.ui?.drawerManager?.open?.(REPLAY_DRAWER)
    }

export const restorePlaybackSceneInternal = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.replayPOIPreparationActive = false
        if (replayStore()) {
            replayStore().poiPresentationPreparationActive = false
        }
        if (state.sceneRestorePromise) {
            return state.sceneRestorePromise
        }

        call.stopReplayCameraAltitudeTracking?.()
        // Clear the replay renderer before focus and visibility restoration so
        // normal completion and premature aborts cannot leave replay graphics visible.
        replayRendererFor(mode).clear()
        state.sceneRestoreDeferred = false
        call.removeToleranceZoneOverlay()
        call.restoreOtherJourneysVisibility()
        call.restoreCurrentJourneyVisibility({restorePOIs: false})
        call.setJourneyReplayOrbitAllowed(true)
        state.deferStartCameraRecenter = false
        call.setToleranceZoneOverlayVisible(false)
        call.restoreJourneyToolbarVisibility()
        call.restoreJourneyReplayDrawerAfterPlayback()
        call.restoreMainUI()
        const nearbyPOIRestoration = Promise.resolve(call.restoreNearbyPOIsAfterPlayback()).catch(error => {
            console.error('[Replay POI] Failed to restore POIs after playback.', error)
        })
        resetRuntimeProgress(replayStore())
        // Keep captured visibility until asynchronous scene cleanup completes.
        call.restoreCurrentJourneyVisibility({restorePOIs: false})
        call.resetCameraController({preserveSavedCameraState: true})
        state.suppressPlaybackCameraSync = true
        const restoreClipSequenceToken = state.clipSequenceToken
        const replaySessionLease = currentReplaySessionOwnership(mode)
        let restorePromise
        restorePromise = call.focusJourneyAfterPlayback({
            snapDistance: 50000,
        }).finally(async () => {
            await nearbyPOIRestoration
            const staleReplaySession = replaySessionLease
                                       && !ownsReplaySession(mode, replaySessionLease)
            if (state.sceneRestorePromise !== restorePromise || staleReplaySession) {
                // A cancelled restoration may finish its Cesium focus flight later.
                // Reapply the current replay pose so stale focus cannot move the active replay.
                const replayActive = state.controller?.running === true
                                   || state.controller?.playing === true
                                   || state.controller?.paused === true
                const sample = replayActive
                             ? currentJourneyReplaySample(state.controller)
                             : null
                if ((restoreClipSequenceToken !== state.clipSequenceToken || staleReplaySession)
                    && replayActive
                    && sample
                    && typeof call.updateCamera === 'function') {
                    call.updateCamera({
                        sample,
                        progress:      finiteNumber(state.controller?.progress ?? sample.progress) ?? 0,
                        source:        'playback',
                        logicalCamera: state.logicalCameraTrajectory === true,
                        exportMode:    state.replayExportCameraActive === true,
                    })
                }
                if (staleReplaySession && state.sceneRestorePromise === restorePromise) {
                    state.sceneRestorePromise = null
                }
                return
            }
            state.deferPlaybackCameraRestore = false
            let restorationError = null
            const restorationSteps = [
                ['journey-visibility', () => call.restoreCurrentJourneyVisibility()],
                ['poi-visibility', () => call.reapplyHideAllPOIVisibilityAfterAnimations?.()],
                ['camera-state', () => call.restoreCameraState()],
                ['camera-settings', () => call.restorePlaybackCameraSettings({force: true})],
            ]

            try {
                // Attempt each handback step so one failed POI or camera callback
                // cannot leave the remaining scene state owned by Replay.
                for (const [stage, restore] of restorationSteps) {
                    try {
                        await restore()
                    }
                    catch (error) {
                        restorationError ??= error
                        console.error(`[Replay] Failed to restore playback ${stage}.`, error)
                    }
                }
                state.cameraStateRestoredBeforeSceneCleanup = false
                if (!restorationError) {
                    state.replayEntryCameraState = null
                }
            }
            finally {
                // A rejected handback must not poison later exports with a stale
                // promise or keep the Replay session lease indefinitely.
                if (state.sceneRestorePromise === restorePromise) {
                    state.sceneRestorePromise = null
                    releaseReplaySessionOwnership(mode, replaySessionLease)
                }
            }

            if (restorationError) {
                throw restorationError
            }
        })
        state.sceneRestorePromise = restorePromise
        return restorePromise
    }

/**
 * Restore the owned return view or apply an explicit camera snapshot.
 *
 * @param {object} mode - Replay session mode.
 * @param {object} [options] - Camera restore options.
 * @param {boolean} [options.clear=true] - Clear the saved pre-replay state after use.
 * @param {object|null} [options.cameraState=null] - Explicit camera state to apply.
 * @param {object|null} [options.targetCamera=null] - Camera that receives an explicit snapshot.
 * @param {boolean} [options.snapPivotMarker=false] - Place the restored pivot without its CSS transition.
 * @returns {boolean} Whether a camera state was applied.
 */
export const restoreCameraState = (mode, {
    clear = true,
    cameraState = null,
    targetCamera = null,
    snapPivotMarker = false,
} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const camera = targetCamera
        ?? replayOwnedCameraFor(mode)
        ?? (cameraState ? replayCameraFor(mode) : null)
    const savedCameraState = cameraState ?? replayReturnCameraStateFor(mode) ?? state.savedCameraState
    if (!camera || !savedCameraState) {
        return false
    }

    camera.cancelFlight?.()
    const worldPose = savedCameraState.worldPose
    if (worldPose) {
        // Restore the navigation reference frame as well as the visible pose.
        camera.lookAtTransform(Matrix4.fromArray(worldPose.transform))
        camera.setView({
            destination: Cartesian3.clone(worldPose.position),
            orientation: {
                direction: Cartesian3.clone(worldPose.direction),
                up: Cartesian3.clone(worldPose.up),
            },
        })
    }
    else {
        CameraUtils.unlock(camera)
        camera.setView?.({
            destination: Cartesian3.fromDegrees(
                savedCameraState.destination.longitude,
                savedCameraState.destination.latitude,
                finiteNumber(savedCameraState.destination.height) ?? finiteNumber(savedCameraState.altitude) ?? 0,
            ),
            orientation: savedCameraState.orientation,
        })
    }
    if (camera === globalThis.lgs?.camera || camera === globalThis.lgs?.viewer?.camera) {
        // Restore the scene-bound marker independently from the geographic camera target.
        if (Object.prototype.hasOwnProperty.call(savedCameraState, 'scenePivot')) {
            const scene = globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene
            if (savedCameraState.scenePivot) {
                setMainSceneCameraPivot(scene, camera, savedCameraState.scenePivot, {snapMarker: snapPivotMarker})
            }
            else {
                clearMainSceneCameraPivot(scene, camera)
            }
        }
        restoreCameraPivot(savedCameraState.pivot)
        const manager = globalThis.__?.ui?.cameraManager
        if (manager?.position && savedCameraState.mapPosition) {
            Object.assign(manager.position, savedCameraState.mapPosition)
            manager.clone?.()
        }
    }
    if (clear && cameraState === null) {
        state.savedCameraState = null
        releaseReplayCameraOwnership(mode)
    }
    return true
}

export const setContinuousRender = (mode, enabled) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const scene = call.cesiumScene()
        if (!scene) {
            return
        }

        if (enabled) {
            if (state.requestRenderMode === null) {
                state.requestRenderMode = scene.requestRenderMode
            }
            scene.requestRenderMode = false
            scene.requestRender?.()
            return
        }

        if (state.requestRenderMode !== null) {
            scene.requestRenderMode = state.requestRenderMode
            state.requestRenderMode = null
        }
        scene.requestRender?.()
    }

export const abortPlaybackAfterListenerError = (mode, error) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.clipSequenceToken++
        call.cancelPreparationCameraGesture?.()
        call.stopStopClipPOIMaskLoop()
        call.cancelActiveCameraFlight()
        state.controller.stop({emit: false, clearProgress: false})
        call.setContinuousRender(false)
        replayRendererFor(mode).clear()
        state.sceneRestoreDeferred = false
        state.sceneRestorePromise = null
        state.deferPlaybackCameraRestore = false
        state.cameraStateRestoredBeforeSceneCleanup = false
        state.replayExportCameraActive = false
        state.renderingReplayExportFrame = false
        state.logicalCameraTrajectory = false
        state.videoReplayClipLogicalTrajectory = false
        return call.restorePlaybackScene()
    }

export const scheduleProfileHoverMarker = (mode, sample) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.pendingProfileHoverSample = sample
        const now = performance.now()
        const elapsed = now - state.lastProfileHoverRender

        if (elapsed >= PROFILE_HOVER_RENDER_INTERVAL) {
            call.renderProfileHoverMarker()
            return
        }

        if (state.profileHoverTimeout === null) {
            state.profileHoverTimeout = setTimeout(
                call.renderProfileHoverMarker,
                PROFILE_HOVER_RENDER_INTERVAL - elapsed,
            )
        }
    }

export const renderProfileHoverMarker = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.profileHoverTimeout = null
        state.lastProfileHoverRender = performance.now()

        const sample = state.pendingProfileHoverSample
        state.pendingProfileHoverSample = null
        if (!sample) {
            return
        }

        globalThis.__?.ui?.profiler?.showSampleOnMap?.(sample)
    }

    /**
     * Hide the Journey Toolbar while a replay is running, and remember its previous visibility
     * so it can be restored when the replay ends.
     */
export const hideJourneyToolbarVisibility = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const toolbar = globalThis.lgs?.settings?.ui?.journeyToolbar
        if (toolbar && state.journeyToolbarWasVisible === null) {
            state.journeyToolbarWasVisible = toolbar.show === true
        }

        state.journeyToolbarHidden = true
        globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_JOURNEY_TOOLBAR_VISIBILITY_EVENT, {
            detail: {hidden: true},
        }))
    }

    /**
     * Restore the Journey Toolbar visibility to its pre-replay state.
     */
export const restoreJourneyToolbarVisibilityInternal = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.journeyToolbarHidden = false
        state.journeyToolbarWasVisible = null
        globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_JOURNEY_TOOLBAR_VISIBILITY_EVENT, {
            detail: {hidden: false},
        }))
    }

export const hideMainUI = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const store = replayStore()
        if (store) {
            store.mainUiHidden = true
        }
    }

export const restoreMainUI = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        const store = replayStore()
        if (store) {
            store.mainUiHidden = false
        }
    }

export const restoreJourneyToolbarVisibility = (mode, ) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        call.restoreJourneyToolbarVisibility()
    }

export const isJourneyToolbarTemporarilyHidden = mode => mode[JOURNEY_REPLAY_INTERNAL_STATE].journeyToolbarHidden === true

export const bindRenderer = (mode, ) => {
        const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
        const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
        state.unbind.push(
            state.controller.on(REPLAY_EVENT_START, detail => {
                const startListenerStartedAt = globalThis.performance?.now?.() ?? Date.now()
                let listenerError = null
                replayVideoTraceDebug('interactive.replay.start.listener.begin', {
                    progress: detail?.progress ?? null,
                    hasSampler: Boolean(detail?.sampler),
                })
                try {
                    const traceStep = (step, extra = {}) => {
                        replayVideoTraceDebug('interactive.replay.start.listener.step', {
                            step,
                            elapsedMs: (globalThis.performance?.now?.() ?? Date.now()) - startListenerStartedAt,
                            progress: detail?.progress ?? null,
                            hasSampler: Boolean(detail?.sampler),
                            ...extra,
                        })
                    }
                    state.lastPlaybackUpdateProgressKey = null
                    traceStep('set-tolerance-zone-visible.begin')
                    const startCameraSettings = currentJourneyReplayCameraSettings()
                    call.setToleranceZoneOverlayVisible(startCameraSettings.debug === true)
                    if (startCameraSettings.debug === true) {
                        call.updateToleranceZoneOverlay(startCameraSettings.hysteresis)
                    }
                    else {
                        call.removeToleranceZoneOverlay()
                    }
                    traceStep('set-tolerance-zone-visible.end')
                    traceStep('hide-journey-toolbar.begin')
                    call.hideJourneyToolbarVisibility()
                    traceStep('hide-journey-toolbar.end')
                    traceStep('set-continuous-render.begin')
                    call.setContinuousRender(true)
                    call.startReplayCameraAltitudeTracking()
                    traceStep('set-continuous-render.end')
                    traceStep('renderer.show.begin')
                    replayRendererFor(mode).show({
                        sampler: detail.sampler,
                        options: {smoothedGuide: call.smoothedGuide()},
                    })
                    traceStep('renderer.show.end')
                    const startSample = detail.sample
                                        ?? detail.sampler?.atProgress?.(detail.progress ?? 0)
                                        ?? currentJourneyReplaySample(state.controller)

                    traceStep('renderer.update.begin')
                    replayRendererFor(mode).update({
                        ...detail,
                        forceGeometry: true,
                        syncCursorToTrace: true,
                        showTrace: isJourneyReplayTraceActive(),
                    })
                    traceStep('renderer.update.end')
                    if (!state.deferStartCameraRecenter) {
                        const preserveStartCameraComposition = state.preserveStartCameraComposition === true
                        traceStep('update-camera.begin')
                        call.updateCamera({
                            ...detail,
                            source:                    'start',
                            forceToleranceRecenter:     !preserveStartCameraComposition,
                            immediateToleranceRecenter: !preserveStartCameraComposition,
                            preserveCurrentFrame:       preserveStartCameraComposition,
                            logicalCamera:             isJourneyReplayVideoCaptureActive(),
                        })
                        state.preserveStartCameraComposition = false
                        call.recordReplayCameraAltitude()
                        traceStep('update-camera.end')
                        updateReplayFrameRenderContract({
                            logicalFrame: detail?.logicalFrame,
                        })
                        const startProgress = finiteNumber(detail?.progress ?? startSample?.progress)
                        state.lastPlaybackUpdateProgressKey = Math.round((startProgress ?? 0) / CAMERA_UPDATE_MIN_PROGRESS_DELTA)
                    }
                    traceStep('sync-nearby-pois.begin')
                    void call.syncNearbyPOIsForSample(startSample ?? detail.sample ?? null, {isReplayStart: true})
                        .then(() => {
                            globalThis.lgs?.scene?.requestRender?.()
                        })
                        .catch(error => {
                            console.error('[Replay POI] Failed to synchronize POIs at playback start.', error)
                        })
                    traceStep('sync-nearby-pois.end')
                }
                catch (error) {
                    listenerError = error
                    call.abortPlaybackAfterListenerError(error)
                }
                finally {
                    replayVideoTraceDebug('interactive.replay.start.listener.end', {
                        elapsedMs: (globalThis.performance?.now?.() ?? Date.now()) - startListenerStartedAt,
                        progress: detail?.progress ?? null,
                        hasSampler: Boolean(detail?.sampler),
                        errored: listenerError !== null,
                    })
                }
            }),
            state.controller.on(REPLAY_EVENT_UPDATE, detail => {
                const updateListenerStartedAt = globalThis.performance?.now?.() ?? Date.now()
                try {
                    const traceUpdateStep = (step, extra = {}) => {
                        replayVideoTraceDebug('interactive.replay.update.listener.step', {
                            step,
                            elapsedMs: (globalThis.performance?.now?.() ?? Date.now()) - updateListenerStartedAt,
                            progress: detail?.progress ?? null,
                            hasSampler: Boolean(detail?.sampler),
                            ...extra,
                        })
                    }
                    // `seek()` is also used to publish each deterministic export
                    // frame. The export renderer applies that frame below;
                    // running the live listener here would update the camera a
                    // second time with a different clock and create jitter.
                    if (state.renderingReplayExportFrame) {
                        return
                    }
                    const videoCaptureActive = isJourneyReplayVideoCaptureActive()
                    const playbackProgress = finiteNumber(detail?.progress ?? detail?.sample?.progress)
                    const playbackProgressKey = Math.round((playbackProgress ?? 0) / CAMERA_UPDATE_MIN_PROGRESS_DELTA)
                    traceUpdateStep('renderer.update.begin', {
                        videoCaptureActive,
                        playbackProgress,
                        playbackProgressKey,
                    })
                    replayRendererFor(mode).update({
                        ...detail,
                        sampler: state.sampler,
                        allowPlaybackGeometryUpdate: true,
                        syncCursorToTrace: true,
                        showTrace: isJourneyReplayTraceActive(),
                    })
                    traceUpdateStep('renderer.update.end')
                    if (!videoCaptureActive && detail.source !== 'scrub' && detail.poiCameraFreeze !== true
                        && !state.poiCameraFreezeFrame
                        && state.lastPlaybackUpdateProgressKey === playbackProgressKey) {
                        updateReplayFrameRenderContract({
                            logicalFrame: detail?.logicalFrame,
                        })
                        traceUpdateStep('sync-nearby-pois.begin', {reason: 'unchanged-camera-progress'})
                        void call.syncNearbyPOIsForSample(detail.sample ?? null)
                        traceUpdateStep('sync-nearby-pois.end')
                        traceUpdateStep('update-camera.skip', {
                            reason: 'duplicate-progress-key',
                            playbackProgressKey,
                        })
                        return
                    }

                    state.lastPlaybackUpdateProgressKey = playbackProgressKey
                    traceUpdateStep('update-camera.begin', {
                        playbackProgressKey,
                    })
                    call.updateCamera({
                        ...detail,
                        source:        detail.source === 'scrub' ? 'scrub' : 'playback',
                        logicalCamera: videoCaptureActive,
                    })
                    call.recordReplayCameraAltitude()
                    updateReplayFrameRenderContract({
                        logicalFrame: detail?.logicalFrame,
                    })
                    traceUpdateStep('update-camera.end')
                    traceUpdateStep('sync-nearby-pois.begin')
                    void call.syncNearbyPOIsForSample(detail.sample ?? null)
                    traceUpdateStep('sync-nearby-pois.end')
                }
                catch (error) {
                    call.abortPlaybackAfterListenerError(error)
                }
                finally {
                    replayVideoTraceDebug('interactive.replay.update.listener.end', {
                        elapsedMs: (globalThis.performance?.now?.() ?? Date.now()) - updateListenerStartedAt,
                        progress: detail?.progress ?? null,
                        hasSampler: Boolean(detail?.sampler),
                    })
                }
            }),
            state.controller.on(REPLAY_EVENT_PAUSE, detail => {
                state.lastPlaybackUpdateProgressKey = null
                call.setContinuousRender(false)
                try {
                    replayRendererFor(mode).update({
                        ...detail,
                        forceGeometry: true,
                        freezeDynamic: true,
                        showTrace: isJourneyReplayTraceActive(),
                        syncCursorToTrace: true,
                    })
                    updateReplayFrameRenderContract({
                        logicalFrame: detail?.logicalFrame,
                    })
                }
                catch (error) {
                    call.abortPlaybackAfterListenerError(error)
                }
            }),
            state.controller.on(REPLAY_EVENT_RESUME, detail => {
                try {
                    state.lastPlaybackUpdateProgressKey = null
                    call.setContinuousRender(true)
                    replayRendererFor(mode).update({
                        ...detail,
                        forceGeometry: true,
                        showTrace: isJourneyReplayTraceActive(),
                        syncCursorToTrace: true,
                    })
                    call.updateCamera({
                        ...detail,
                        logicalCamera: isJourneyReplayVideoCaptureActive(),
                    })
                    call.recordReplayCameraAltitude()
                    updateReplayFrameRenderContract({
                        logicalFrame: detail?.logicalFrame,
                    })
                }
                catch (error) {
                    call.abortPlaybackAfterListenerError(error)
                }
            }),
            state.controller.on(REPLAY_EVENT_STOP, () => {
                state.lastPlaybackUpdateProgressKey = null
                state.replayPOIPreparationActive = false
                if (replayStore()) {
                    replayStore().poiPresentationPreparationActive = false
                }
                call.stopReplayCameraAltitudeTracking()
                state.clipSequenceToken++
                call.stopStopClipPOIMaskLoop()
                call.setContinuousRender(false)
                replayRendererFor(mode).clear()
                call.restoreOtherJourneysVisibility()
                call.restoreCurrentJourneyVisibility({restorePOIs: false})
                call.setJourneyReplayOrbitAllowed(true)
                state.deferStartCameraRecenter = false
                call.restoreJourneyToolbarVisibility()
                call.restoreJourneyReplayDrawerAfterPlayback()
                call.restoreMainUI()
                state.videoReplayClipLogicalTrajectory = false
                void call.restoreNearbyPOIsAfterPlayback().finally(() => {
                    call.restoreCurrentJourneyVisibility()
                    call.reapplyHideAllPOIVisibilityAfterAnimations()
                })
                if (!state.deferPlaybackCameraRestore) {
                    call.restorePlaybackCameraSettings({force: true})
                }
                resetRuntimeProgress(replayStore())
                call.restoreCurrentJourneyVisibility({restorePOIs: false})
            }),
            state.controller.on(REPLAY_EVENT_END, detail => {
                state.lastPlaybackUpdateProgressKey = null
                state.preserveStartCameraComposition = false
                const token = state.clipSequenceToken
                const sample = detail.sampler?.atProgress?.(1)
                              ?? detail.sample
                              ?? currentJourneyReplaySample(state.controller)
                state.clipCameraContinuity = call.currentReplayClipCameraState({
                    sample,
                })
                const stopList = call.clipListForSlot(REPLAY_CLIP_SLOT_STOP)
                if (stopList.length > 0) {
                    const videoTimeline = state.controller.videoTimeline
                    const stopPhaseTime = videoTimeline?.replayPhase?.endMillis
                                               ?? (state.controller.duration * 1000)
                    const stopPhase = state.controller.videoFramePhaseAtTime?.(stopPhaseTime)
                    publishReplayClipFrameState({
                        store: replayStore(),
                        slot: REPLAY_CLIP_SLOT_STOP,
                        sample,
                        progress: 1,
                        phase: stopPhase,
                        frameIndex: stopPhase?.frameIndex,
                        frameCount: videoTimeline?.frameCount,
                        frameTimeMs: stopPhase?.frameTimeMs,
                        frameIntervalMs: videoTimeline?.frameIntervalMs,
                        durationMillis: videoTimeline?.durationMillis,
                        cameraPose: state.clipCameraContinuity,
                        intentResolved: true,
                    })
                    call.refreshReplayDiagnosticsOverlay?.()
                }
                const notifyStopClipsComplete = () => {
                    globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_EVENT_STOP_CLIPS_COMPLETE, {
                        detail: {
                            sample,
                            progress: detail.progress ?? null,
                            clipSequenceToken: token,
                        },
                    }))
                }
                const notifyStopClipsCompleteAfterFinalWidgetFrame = (afterFrame = null) => {
                    const video = globalThis.lgs?.stores?.ui?.video
                    const replayExportActive = replayStore()?.recordingSync === true
                                               || video?.exporting === true
                                               || video?.finalizing === true
                    if (replayExportActive) {
                        if (token === state.clipSequenceToken) {
                            // Keep the completed Replay trace visible while the final
                            // deferred export frame is composed and encoded.
                            notifyStopClipsComplete()
                            if (typeof afterFrame === 'function') {
                                afterFrame()
                            }
                        }
                        return
                    }

                    // Without an active Replay export there is no media frame to
                    // protect with animation-frame delays. Finish immediately
                    // so replay cleanup and journey restoration are observable
                    // on the same exit path as Replay playback.
                    if (token === state.clipSequenceToken) {
                        notifyStopClipsComplete()
                        if (typeof afterFrame === 'function') {
                            afterFrame()
                        }
                    }
                    return
                }
                const finalize = () => {
                    if (token !== state.clipSequenceToken) {
                        return
                    }

                    call.stopStopClipPOIMaskLoop()
                    call.removeToleranceZoneOverlay()
                    call.setToleranceZoneOverlayVisible(false)
                    call.setContinuousRender(false)
                    const video = globalThis.lgs?.stores?.ui?.video
                    if (replayStore()?.recordingSync === true
                        || video?.exporting === true
                        || video?.finalizing === true) {
                        // The deferred export still needs the final Replay frame.
                        state.sceneRestoreDeferred = true
                        return
                    }

                    call.setJourneyReplayOrbitAllowed(true)
                    resetRuntimeProgress(replayStore())
                    state.sceneRestorePromise = call.restorePlaybackScene()
                }

                try {
                    replayRendererFor(mode).update({
                        ...detail,
                        sampler:               state.sampler,
                        forceGeometry:         true,
                        freezeDynamic:         true,
                        hideCursor:            true,
                        hideRemainingTrace:    true,
                        staticCompletedTrace:  true,
                        showTrace:              isJourneyReplayTraceActive(),
                    })
                    call.startStopClipPOIMaskLoop()

                    const closeOpenedPOIs = call.closeJourneyReplayOpenedPOIsBeforeStopClips()
                    if (!closeOpenedPOIs && stopList.length === 0) {
                        notifyStopClipsCompleteAfterFinalWidgetFrame(finalize)
                        return
                    }

                    void (async () => {
                        try {
                            await closeOpenedPOIs
                            if (token !== state.clipSequenceToken) {
                                return
                            }

                            if (stopList.length === 0) {
                                notifyStopClipsCompleteAfterFinalWidgetFrame(finalize)
                                return
                            }

                            await call.playJourneyReplayClips(REPLAY_CLIP_SLOT_STOP, {
                                sample,
                                token,
                                startCamera: state.clipCameraContinuity,
                                onFrame: ({phase, localMillis, sample: clipSample}) => {
                                    const videoTimeline = state.controller.videoTimeline
                                    const phaseTime = (phase?.startMillis ?? 0) + (Number(localMillis) || 0)
                                    const resolvedPhase = state.controller.videoFramePhaseAtTime?.(phaseTime) ?? phase
                                    publishReplayClipFrameState({
                                        store: replayStore(),
                                        slot: REPLAY_CLIP_SLOT_STOP,
                                        sample: clipSample ?? sample,
                                        progress: resolvedPhase?.progress ?? 1,
                                        phase: resolvedPhase,
                                        frameIndex: resolvedPhase?.frameIndex,
                                        frameCount: videoTimeline?.frameCount,
                                        frameTimeMs: resolvedPhase?.frameTimeMs,
                                        frameIntervalMs: videoTimeline?.frameIntervalMs,
                                        durationMillis: videoTimeline?.durationMillis,
                                        cameraPose: call.currentReplayClipCameraState({
                                            sample: clipSample ?? sample,
                                        }),
                                        intentResolved: true,
                                    })
                                    call.refreshReplayDiagnosticsOverlay?.()
                                },
                            })
                            const videoTimeline = state.controller.videoTimeline
                            const finalStopPhase = state.controller.videoFramePhaseAtTime?.(
                                videoTimeline?.durationMillis ?? 0,
                                {isFinalSceneFrame: true},
                            )
                            publishReplayClipFrameState({
                                store: replayStore(),
                                slot: REPLAY_CLIP_SLOT_STOP,
                                sample,
                                progress: 1,
                                phase: finalStopPhase,
                                frameIndex: finalStopPhase?.frameIndex,
                                frameCount: videoTimeline?.frameCount,
                                frameTimeMs: finalStopPhase?.frameTimeMs,
                                frameIntervalMs: videoTimeline?.frameIntervalMs,
                                durationMillis: videoTimeline?.durationMillis,
                                cameraPose: call.currentReplayClipCameraState({sample}),
                                intentResolved: true,
                            })
                            call.refreshReplayDiagnosticsOverlay?.()
                            notifyStopClipsComplete()
                            finalize()
                        }
                        catch (error) {
                            call.abortPlaybackAfterListenerError(error)
                        }
                    })()
                }
                catch (error) {
                    call.abortPlaybackAfterListenerError(error)
                }
            }),
        )
    }
