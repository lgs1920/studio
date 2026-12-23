/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayClipController.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2026-12-23
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Replay clips and export camera frames.
 */

import {Cartesian3, Math as CesiumMath} from 'cesium'
import turfCentroid from '@turf/centroid'
import {CameraUtils} from '@Utils/cesium/CameraUtils'
import {TrackUtils} from '@Utils/cesium/TrackUtils'
import {REPLAY_CLIP_SLOT_START, REPLAY_CLIP_SLOT_STOP, normalizeJourneyReplayClips} from './JourneyReplayClips'
import {isJourneyReplayBasicMode} from './ReplayUserModeConstants'
import {
    currentBasicReplaySettingsForJourney,
    journeyReplayStartPosition,
    syncJourneyReplayStartPosition,
} from './ReplayUserModes'
import {
    currentJourneyReplayCameraSettings, currentJourneyReplaySample, finiteNumber, replayStore,
} from './JourneyReplayRuntime'
import {
    clamp, lerp, hasFiniteLonLat, sanitizeOrientationRadians, replayHeadingFromLocalAxisAngle, replayPitchLookaheadFactor, replayCameraHeadingForAngle, replayAngularDelta, replayHeadingEasingFactor, replayCameraRecenterDuration, replayTargetSampleForClip, replayCameraRangeFromPitch, replayCameraRecenterHeight, replayCameraRecenterHorizontalDistance, replayToleranceZoneBounds, replayCenteredZone, replayCenteredSquareZone, replayNavigationZone, replayRuntimeTrackingSettings, replayDynamicTargetPointInZone, replayIsWindowPointOutsideToleranceZone, replayInnerToleranceZoneBounds, replayInsetBounds, replayWindowCollisionFromPoint, interpolateRadians, smoothClipProgress, replayCameraHeadingWithHysteresis, degreesToRadians, radiansToDegrees, safeCartographicFromCartesian, cameraGuideSampleFromRawSamples, projectToLocalMeters, cartographicToLonLat
} from './JourneyReplayCameraMath'
import {REPLAY_CAMERA_ALTITUDE_CONSTANT, getJourneyReplaySettings, normalizeJourneyReplayCamera, normalizeJourneyReplayMarker} from './JourneyReplayProgressionStyle'
import {replayVideoTraceDebug} from './ReplayVideoTraceDebug'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from './JourneyReplayInternal'
import {resolveJourneyReplayLogicalCameraPose} from './JourneyReplayLogicalCameraPose'
import {createReplayCameraCommand} from './ReplayCameraCommand'
import {buildCameraTransferPath, cameraTransferFrameAt, normalizeCameraTransferMode} from './JourneyReplayCameraPath'
import {constrainReplayCameraFrameToCrop} from './JourneyReplayCameraCropConstraint'
import {
    createBasicReplayTraceFocusClips,
    BASIC_REPLAY_TRACE_FOCUS_INSTANCE_ID,
} from './JourneyReplayBasicFocus'

const SAFE_TOP_DOWN_PITCH = -(Math.PI / 2 - 0.0001)
const LANDING_CAMERA_GROUND_OFFSET_METERS = 20

export const interpolateReplayExportSample = (mode, start = null, end = null, ratio = 0) => {
        const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
        const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const safeRatio = clamp(Number(ratio) || 0, 0, 1)
        const source = start ?? end
        const target = end ?? start
        if (!source || !target) {
            return source ?? target ?? null
        }

        const startLon = finiteNumber(source.longitude)
        const startLat = finiteNumber(source.latitude)
        const endLon = finiteNumber(target.longitude)
        const endLat = finiteNumber(target.latitude)
        if ([startLon, startLat, endLon, endLat].some(value => value === null)) {
            return safeRatio < 1 ? source : target
        }

        const startAltitude = finiteNumber(source.altitude ?? source.height) ?? 0
        const endAltitude = finiteNumber(target.altitude ?? target.height) ?? startAltitude
        return {
            ...source,
            longitude: lerp(startLon, endLon, safeRatio),
            latitude:  lerp(startLat, endLat, safeRatio),
            altitude:  lerp(startAltitude, endAltitude, safeRatio),
        }
    }

/**
 * Resolve the target sample for a Replay focus clip.
 *
 * @param {Object} mode - Replay mode.
 * @param {Object|null} sample - Current Replay sample used as a fallback.
 * @param {string} [targetMode='centroid'] - Focus target selector.
 * @returns {Promise<Object|null>} The resolved focus target sample.
 */
export const focusTargetSampleForReplayExport = async (mode, sample, targetMode = 'centroid') => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

    const normalizedTarget = normalizeReplayFocusTarget(targetMode)
    if (normalizedTarget === 'last-point') {
        return sample
    }

    if (normalizedTarget === 'trace-centroid') {
        const traceSamples = (state.sampler?.samples ?? []).filter(point => (
            finiteNumber(point?.longitude) !== null && finiteNumber(point?.latitude) !== null
        ))
        const coordinates = traceSamples
            .map(point => [finiteNumber(point.longitude), finiteNumber(point.latitude)])
        if (coordinates.length === 0) {
            return sample
        }

        const center = turfCentroid({
            type: 'Feature',
            properties: {},
            geometry: {
                type: 'MultiPoint',
                coordinates,
            },
        }).geometry.coordinates
        const [longitude, latitude] = center
        const altitudes = traceSamples
            .map(point => finiteNumber(point.altitude ?? point.height))
            .filter(Number.isFinite)
        const meanAltitude = altitudes.length > 0
            ? altitudes.reduce((total, altitude) => total + altitude, 0) / altitudes.length
            : finiteNumber(sample?.altitude ?? sample?.height) ?? 0
        const target = Object.assign({}, sample, {
            longitude,
            latitude,
            altitude: meanAltitude,
        })

        return {
            ...target,
            altitude: finiteNumber(call.markerRenderHeightForSample?.(target)) ?? target.altitude,
        }
    }

    const centroid = await globalThis.__?.ui?.sceneManager?.getJourneyCentroid?.(globalThis.lgs?.theJourney ?? null)
    if (!centroid) {
        return sample
    }

    return {
        ...sample,
        longitude: centroid.longitude,
        latitude:  centroid.latitude,
        altitude:  finiteNumber(centroid.height ?? centroid.altitude) ?? finiteNumber(sample?.altitude ?? sample?.height) ?? 0,
    }
}

export const replayExportBaseView = (mode, {sample, progress = 0, cameraSettings = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]

        const settings = getJourneyReplaySettings()
        const markerSettings = normalizeJourneyReplayMarker(globalThis.lgs?.stores?.replay?.marker ?? settings.marker)
        const resolvedCameraSettings = cameraSettings ?? currentJourneyReplayCameraSettings()
        return resolveJourneyReplayLogicalCameraPose({
            sample,
            sampler: state.sampler,
            progress,
            source: 'drawer',
            cameraSettings: resolvedCameraSettings,
            markerSettings,
        })
    }

/**
 * Clone the camera view passed between adjacent replay clips.
 *
 * @param {Object|null} view - Camera view to clone.
 * @returns {Object|null} A detached camera view, or null when unavailable.
 */
const cloneReplayClipCameraView = view => {
    if (!view || typeof view !== 'object') {
        return null
    }

    return {
        sample: view.sample ? {...view.sample} : null,
        heading: finiteNumber(view.heading),
        pitch: finiteNumber(view.pitch),
        roll: finiteNumber(view.roll) ?? 0,
        height: finiteNumber(view.height),
        cameraCommand: view.cameraCommand ? {...view.cameraCommand} : null,
        cameraSettings: view.cameraSettings ? {...view.cameraSettings} : null,
    }
}

/**
 * Force a camera settings object to use an absolute WGS84 camera altitude.
 *
 * @param {Object|null} cameraSettings - Camera settings to clone.
 * @returns {Object|null} Camera settings with absolute altitude semantics.
 */
const groundCameraSettings = cameraSettings => cameraSettings
    ? {
        ...cameraSettings,
        altitudeMode: REPLAY_CAMERA_ALTITUDE_CONSTANT,
    }
    : cameraSettings

/**
 * Normalize the focus target selected by a replay clip.
 *
 * @param {string|null} targetMode - Focus target value from clip parameters.
 * @returns {string} Canonical focus target identifier.
 */
const normalizeReplayFocusTarget = targetMode => {
    const normalized = `${targetMode ?? ''}`.trim().toLowerCase()
    return normalized === 'last'
        || normalized === 'last-point'
        || normalized === 'lastpoint'
        ? 'last-point'
        : normalized === 'trace-centroid' || normalized === 'trace' ? 'trace-centroid' : 'centroid'
}

export const currentReplayClipCameraState = (mode, {initial = false, sample = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const camera = (call.cesiumViewer?.() ?? globalThis.lgs?.viewer)?.camera
        const saved = initial ? state.replayEntryCameraState : null
        return {
            sample: sample ? {...sample} : null,
            heading: finiteNumber(saved?.orientation?.heading)
                     ?? finiteNumber(camera?.heading)
                     ?? 0,
            pitch:   finiteNumber(saved?.orientation?.pitch)
                     ?? finiteNumber(camera?.pitch)
                     ?? SAFE_TOP_DOWN_PITCH,
            roll:    finiteNumber(saved?.orientation?.roll)
                     ?? finiteNumber(camera?.roll)
                     ?? 0,
            height:  finiteNumber(saved?.destination?.height)
                     ?? finiteNumber(camera?.positionCartographic?.height)
                     ?? finiteNumber(camera?.positionCartographic?.altitude)
                     ?? null,
        }
    }

/**
 * Resolve the element that owns an adjacent replay boundary.
 *
 * The next replay phase owns the entry pose when it follows a clip. A
 * take-off owns its ground entry pose. The replay owns the exit pose before a
 * stop clip. All other boundaries are carried by the preceding element's
 * final pose and consumed by the next element as its start pose.
 *
 * @param {Object|null} previous - Previous clip or replay element.
 * @param {Object|null} next - Next clip or replay element.
 * @returns {'previous'|'next'} Boundary owner.
 */
export const replayElementBoundaryOwner = ({previous = null, next = null} = {}) => {
    const previousType = `${previous?.type ?? previous?.kind ?? previous?.clipId ?? ''}`
    const nextType = `${next?.type ?? next?.kind ?? next?.clipId ?? ''}`

    if (nextType === 'replay' || nextType === 'take-off' || nextType === 'launch') {
        return 'next'
    }
    if (previousType === 'replay') {
        return 'previous'
    }
    return 'previous'
}

export const replayExportClipPhaseKey = (mode, {phase = null, slot = null, clip = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    return [
        slot ?? phase?.slot ?? 'clip',
        clip?.id ?? clip?.clipId ?? phase?.clip?.id ?? phase?.clip?.clipId ?? 'unknown',
        finiteNumber(phase?.startMillis) ?? '',
        finiteNumber(phase?.endMillis) ?? '',
    ].join('|')
}

export const resolveJourneyReplayClipCameraPlan = (mode, {
                                               clip = null,
                                               slot = null,
                                               sample = null,
                                           startCamera = null,
                                           nextClip = null,
                                           nextElement = null,
                                       } = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        if (!clip || !sample) {
            return null
        }

        const settings = getJourneyReplaySettings()
        const replayCamera = currentJourneyReplayCameraSettings()
        const clipCamera = call.cameraSettingsForClip(clip)
        const duration = Math.max(0, Number(clip?.params?.duration ?? clipCamera?.duration ?? 0))
        const anchorProgress = slot === REPLAY_CLIP_SLOT_STOP ? 1 : 0
        const baseView = call.replayExportBaseView({
            sample,
            progress: anchorProgress,
            cameraSettings: replayCamera,
        })
        if (!baseView) {
            return null
        }

        const currentCamera = startCamera
                             ?? call.currentReplayClipCameraState({
                                 initial: slot === REPLAY_CLIP_SLOT_START,
                                 sample,
                             })
        const replayHeading = call.clipReplayHeadingForProgress({
            progress: anchorProgress,
            cameraSettings: replayCamera,
            fallbackHeading: baseView.heading,
        })
        const clipPitch = degreesToRadians(finiteNumber(clip?.params?.pitch ?? clipCamera.pitch) ?? clipCamera.pitch)
                          ?? baseView.pitch
        const clipHeight = finiteNumber(clipCamera.altitude) ?? baseView.cameraHeight
        const clipCameraHeightForSample = target => finiteNumber(
            call.cameraAltitudeForSample?.(target, clipCamera),
        ) ?? clipHeight
        const replayCameraHeightForSample = target => finiteNumber(
            call.cameraAltitudeForSample?.(target, replayCamera),
        ) ?? baseView.cameraHeight
        const baseStartView = {
            sample: baseView.sample,
            heading: baseView.heading,
            pitch: baseView.pitch,
            height: baseView.cameraHeight,
            cameraSettings: replayCamera,
        }
        const continuityStartView = {
            ...baseStartView,
            sample: currentCamera?.sample ?? baseStartView.sample,
            heading: finiteNumber(currentCamera?.heading) ?? baseStartView.heading,
            pitch: finiteNumber(currentCamera?.pitch) ?? baseStartView.pitch,
            height: finiteNumber(currentCamera?.height) ?? baseStartView.height,
            cameraSettings: currentCamera?.cameraSettings ?? baseStartView.cameraSettings,
        }
        const plan = {
            kind: 'camera',
            clip,
            clipId: clip.clipId,
            slot,
            duration,
            startView: continuityStartView,
            endView: {...baseStartView},
            initialView: null,
            setupDestination: null,
            instant: false,
            stopRotate: false,
            rpm: 0,
            focusTarget: null,
            pathMode: null,
        }
        const boundaryNextElement = nextElement
            ?? (nextClip ? {type: 'clip', clip: nextClip, clipId: nextClip.clipId} : null)
        const applyOwnedNextBoundary = (candidatePlan, nextTarget = null) => {
            if (!boundaryNextElement
                || replayElementBoundaryOwner({
                    previous: {type: 'clip', clipId: clip.clipId},
                    next: boundaryNextElement,
                }) !== 'next') {
                return candidatePlan
            }

            const nextType = `${boundaryNextElement?.type ?? boundaryNextElement?.kind ?? boundaryNextElement?.clipId ?? ''}`
            if (nextType === 'replay') {
                candidatePlan.endView = {
                    ...baseStartView,
                    sample: baseView.sample,
                    heading: replayHeading,
                    pitch: degreesToRadians(replayCamera.pitch) ?? baseView.pitch,
                    height: replayCameraHeightForSample(baseView.sample),
                    cameraSettings: replayCamera,
                }
                return candidatePlan
            }

            if (nextType === 'take-off' || nextType === 'launch') {
                const nextClipCamera = call.cameraSettingsForClip(nextClip ?? boundaryNextElement)
                const target = nextTarget ?? sample
                const groundHeight = finiteNumber(call.markerRenderHeightForSample?.(target))
                                   ?? finiteNumber(target?.altitude ?? target?.height)
                                   ?? candidatePlan.endView.height
                candidatePlan.endView = {
                    ...candidatePlan.endView,
                    sample: target,
                    height: groundHeight,
                    cameraSettings: groundCameraSettings(nextClipCamera),
                }
            }

            return candidatePlan
        }
        const applyNextBoundary = (candidatePlan, nextTargetSource = null) => {
            if (!nextTargetSource || typeof nextTargetSource?.then !== 'function') {
                return applyOwnedNextBoundary(candidatePlan, nextTargetSource)
            }
            return nextTargetSource.then(nextTarget => applyOwnedNextBoundary(candidatePlan, nextTarget))
        }
        const withTarget = (targetSource, buildPlan) => {
            const resolveTarget = target => applyNextBoundary(buildPlan(target ?? sample),
                nextClip?.clipId === 'take-off' || nextClip?.clipId === 'launch'
                    ? call.targetSampleForClip(sample, nextClip.clipId)
                    : null,
            )
            return typeof targetSource?.then === 'function'
                   ? targetSource.then(resolveTarget)
                   : resolveTarget(targetSource)
        }

        switch (clip.clipId) {
            case 'zoom-in': {
                const buildZoomInPlan = (target, nextStartTarget = null) => {
                    const replayHeight = replayCameraHeightForSample(target)
                    const clipHeight = clipCameraHeightForSample(continuityStartView.sample ?? target)
                    const followsGroundStartClip = nextClip?.clipId === 'take-off' || nextClip?.clipId === 'launch'
                    const nextClipCamera = followsGroundStartClip
                        ? call.cameraSettingsForClip(nextClip)
                        : null
                    const nextGroundTarget = nextStartTarget ?? target
                    const nextGroundHeight = followsGroundStartClip
                        ? finiteNumber(call.markerRenderHeightForSample?.(nextGroundTarget))
                          ?? finiteNumber(nextGroundTarget?.altitude ?? nextGroundTarget?.height)
                          ?? replayHeight
                        : replayHeight
                    plan.initialView = continuityStartView
                    plan.startView = {
                        ...continuityStartView,
                        height: Math.max(
                            finiteNumber(continuityStartView.height) ?? 0,
                            clipHeight,
                            replayHeight,
                        ),
                        cameraSettings: clipCamera,
                    }
                    plan.endView = {
                        ...baseStartView,
                        sample: followsGroundStartClip ? nextGroundTarget : target,
                        heading: followsGroundStartClip ? continuityStartView.heading : replayHeading,
                        pitch: followsGroundStartClip
                            ? continuityStartView.pitch
                            : degreesToRadians(replayCamera.pitch) ?? baseView.pitch,
                        height: nextGroundHeight,
                        cameraSettings: followsGroundStartClip
                            ? groundCameraSettings(nextClipCamera)
                            : replayCamera,
                    }
                    plan.pathMode = clip?.params?.pathMode ?? clip?.params?.path ?? null
                    return plan
                }
                const nextStartTargetSource = nextClip?.clipId === 'take-off' || nextClip?.clipId === 'launch'
                    ? call.targetSampleForClip(sample, nextClip.clipId)
                    : null
                return withTarget(call.targetSampleForClip(sample, clip.clipId), target => {
                    if (typeof nextStartTargetSource?.then === 'function') {
                        return nextStartTargetSource.then(nextStartTarget => buildZoomInPlan(target, nextStartTarget))
                    }
                    return buildZoomInPlan(target, nextStartTargetSource)
                })
            }
            case 'take-off':
            case 'launch': {
                return withTarget(call.targetSampleForClip(sample, clip.clipId), target => {
                    const groundHeight = finiteNumber(call.markerRenderHeightForSample?.(target))
                                     ?? finiteNumber(target?.altitude ?? target?.height)
                                     ?? continuityStartView.height
                    plan.setupDestination = null
                    plan.startView = {
                        ...continuityStartView,
                        sample: target,
                        height: groundHeight,
                        cameraSettings: groundCameraSettings(clipCamera),
                    }
                    const requestedEndHeight = clipCameraHeightForSample(target)
                    plan.endView = {
                        ...baseStartView,
                        sample: target,
                        heading: replayHeading,
                        pitch:   clipPitch,
                        // A take-off must never end below its ground pose, even
                        // when an old persisted absolute altitude is invalid.
                        height:  Math.max(groundHeight, requestedEndHeight),
                        cameraSettings: groundCameraSettings(clipCamera),
                    }
                    plan.pathMode = clip?.params?.pathMode ?? clip?.params?.path ?? null
                    return plan
                })
            }
            case 'landing': {
                return withTarget(call.targetSampleForClip(sample, clip.clipId), target => {
                    const landingTarget = target ?? {
                        ...sample,
                        altitude: call.markerRenderHeightForSample(sample, {fallback: 0}),
                    }
                    plan.stopRotate = true
                    plan.startView = {
                        ...continuityStartView,
                    }
                    plan.endView = {
                        ...continuityStartView,
                        sample: landingTarget,
                        heading: replayHeading,
                        pitch: degreesToRadians(replayCamera.pitch) ?? baseView.pitch,
                        height: (finiteNumber(call.markerRenderHeightForSample(landingTarget, {fallback: 0})) ?? 0)
                            + LANDING_CAMERA_GROUND_OFFSET_METERS,
                        cameraSettings: groundCameraSettings(replayCamera),
                    }
                    plan.pathMode = clip?.params?.pathMode ?? clip?.params?.path ?? null
                    return plan
                })
            }
            case 'zoom-out': {
                return withTarget(call.targetSampleForClip(sample, clip.clipId), target => {
                    plan.startView = {
                        ...continuityStartView,
                    }
                    plan.endView = {
                        ...baseStartView,
                        sample: target,
                        heading: replayHeading,
                        pitch:   clipPitch,
                        height:  clipCameraHeightForSample(target),
                        cameraSettings: clipCamera,
                    }
                    plan.pathMode = clip?.params?.pathMode ?? clip?.params?.path ?? null
                    return plan
                })
            }
            case 'focus': {
                return withTarget(call.focusTargetSampleForReplayExport(baseView.sample, clip?.params?.focusTarget), target => {
                    plan.kind = 'focus'
                    plan.focusTarget = target
                    plan.rpm = Number.isFinite(Number(clip?.params?.rpm)) ? Number(clip.params.rpm) : 0
                    const isBasicTraceFocus = clip?.id === BASIC_REPLAY_TRACE_FOCUS_INSTANCE_ID
                    if (isBasicTraceFocus) {
                        call.stopReplayCameraAltitudeTracking?.()
                    }
                    const heightDelta = isBasicTraceFocus
                        ? finiteNumber(clip?.params?.heightDelta) ?? 0
                        : 0
                    const focusStartHeight = finiteNumber(continuityStartView.height)
                        ?? finiteNumber(baseView.cameraHeight)
                        ?? finiteNumber(clipHeight)
                        ?? 0
                    const focusHeightBase = isBasicTraceFocus
                        ? finiteNumber(state.maxReplayCameraAltitude) ?? focusStartHeight
                        : focusStartHeight
                    plan.endView = {
                        ...baseStartView,
                        sample: target,
                        heading: baseView.heading,
                        pitch:   clipPitch,
                        height:  heightDelta !== 0
                            ? focusHeightBase + heightDelta
                            : clipCameraHeightForSample(target),
                        cameraSettings: clipCamera,
                    }
                    plan.pathMode = clip?.params?.pathMode ?? clip?.params?.path ?? null
                    return plan
                })
            }
            default:
                return null
        }
    }

export const sampleJourneyReplayClipCameraPlan = (mode, plan = null, {localProgress = 0, localMillis = 0} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        if (!plan) {
            return null
        }

        const ratio = plan.instant === true
                      ? 1
                      : smoothClipProgress(localProgress)
        const viewSample = call.interpolateReplayExportSample(plan.startView?.sample, plan.endView?.sample, ratio)
        const elapsedSeconds = Math.max(0, Number(localMillis) || 0) / 1000
        const heading = plan.kind === 'focus'
                        ? (finiteNumber(plan.endView?.heading) ?? 0) + (((finiteNumber(plan.rpm) ?? 0) / 60) * Math.PI * 2 * elapsedSeconds)
                        : interpolateRadians(plan.startView?.heading, plan.endView?.heading, ratio)
        const view = {
            sample: viewSample,
            heading,
            pitch: lerp(plan.startView?.pitch, plan.endView?.pitch, ratio),
            roll: interpolateRadians(plan.startView?.roll ?? 0, plan.endView?.roll ?? 0, ratio),
            height: lerp(plan.startView?.height, plan.endView?.height, ratio),
            cameraSettings: plan.endView?.cameraSettings,
        }
        return {
            ...view,
            cameraCommand: createReplayCameraCommand({
                pose: {
                    target: view.sample,
                    heading: view.heading,
                    pitch: view.pitch,
                    roll: view.roll,
                    cameraHeight: view.height,
                },
                source: 'replay-clip',
            }),
        }
    }

const replayClipEndView = (mode, plan) => {
    const durationMillis = Math.max(0, (finiteNumber(plan?.duration) ?? 0) * 1000)
    const frameView = sampleJourneyReplayClipCameraPlan(mode, plan, {
        localProgress: 1,
        localMillis:  durationMillis,
    })
    return cloneReplayClipCameraView({
        ...plan?.endView,
        ...frameView,
        sample:         plan?.endView?.sample,
        cameraSettings: plan?.endView?.cameraSettings,
    })
}

/**
 * Compile each contiguous clip sequence from its entry pose. A trimmed export
 * can start inside a later clip without rendering or seeking through earlier views.
 * The route owns the entry pose of the outro, including Basic's peak altitude.
 */
const resolveClipPath = (mode, {phase, clip, slot, sample, startCamera, nextClip, nextElement}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const phases = state.controller?.videoTimeline?.phases ?? []
    const sequence = phases.filter(item => item.kind === slot)
    const index = sequence.findIndex(item => item.startMillis === phase?.startMillis
        && item.endMillis === phase?.endMillis && item.clip?.id === clip.id)
    const entry = () => startCamera ?? state.clipCameraContinuity
        ?? call.currentReplayClipCameraState({initial: slot === REPLAY_CLIP_SLOT_START, sample})
    if (index < 0) {
        return call.resolveJourneyReplayClipCameraPlan({
            phase, clip, slot, sample, startCamera: entry(), nextClip, nextElement,
        })
    }

    let path = state.replayExportClipFrameState
    if (!path || path.slot !== slot || path.phases !== phases) {
        path = {slot, phases, plans: [], entry: cloneReplayClipCameraView(entry())}
        state.replayExportClipFrameState = path
    }
    const compile = position => {
        if (position >= sequence.length || state.replayExportClipFrameState !== path) return null
        const current = sequence[position]
        const following = sequence[position + 1]?.clip
        const plan = call.resolveJourneyReplayClipCameraPlan({
            phase: current,
            clip: current.clip,
            slot,
            sample,
            startCamera: path.entry,
            nextClip: following,
            nextElement: following ? {type: 'clip', clip: following, clipId: following.clipId}
                : slot === REPLAY_CLIP_SLOT_START ? {type: 'replay'} : null,
        })
        const append = resolved => {
            if (state.replayExportClipFrameState !== path) return null
            path.plans.push(resolved)
            if (resolved) path.entry = replayClipEndView(mode, resolved)
            return position < index ? compile(position + 1) : resolved
        }
        return plan?.then ? plan.then(append) : append(plan)
    }
    return index < path.plans.length ? path.plans[index] : compile(path.plans.length)
}

/** Sample the same clip geometry at an absolute timeline timestamp for Play and Record. */
const applyClipFrame = (mode, plan, {localProgress, localMillis, frameTimeMs}) => {
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const view = sampleJourneyReplayClipCameraPlan(mode, plan, {localProgress, localMillis})
    if (!view?.sample) return null

    // Heights in a plan are already absolute, including ground-offset endpoints.
    const pose = {
        sample: view.sample,
        heading: view.heading,
        pitch: view.pitch,
        roll: view.roll,
        cameraSettings: groundCameraSettings(view.cameraSettings),
        cameraHeight: view.height,
    }
    const pathMode = normalizeCameraTransferMode(plan.pathMode)
    if (pathMode && !(plan.kind === 'focus' && plan.rpm)) {
        const endpoint = point => call.cameraRecenterFrame({
            ...point,
            cameraHeight: point.height,
            cameraSettings: groundCameraSettings(point.cameraSettings),
        })?.destination
        plan.path ??= buildCameraTransferPath({
            start: endpoint(plan.startView),
            end: endpoint(plan.endView),
            mode: pathMode,
        })
        const target = call.markerRenderCartesianForSample(view.sample)
        const frame = cameraTransferFrameAt(plan.path, target, smoothClipProgress(localProgress))
        if (frame && call.applyReplayCameraTransitionFrame(frame, target)) return view
    }
    call.recenterCameraToSample({
        ...pose, instant: true, duration: 0, deterministic: true, logicalNow: frameTimeMs, force: true,
    })
    return view
}

export const applyJourneyReplayClipCameraPlan = async (mode, plan = null, {token = null, onFrame = null, phase = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const activeToken = token ?? state.clipSequenceToken

    if (!plan) {
        return
    }

    // Every clip is evaluated by the same deterministic path runner.
    call.setContinuousRender?.(true)
    if (call.isReplayVideoLinked?.()) {
        call.hideJourneyToolbarVisibility?.()
    }
    if (plan.kind === 'focus') {
        call.applyJourneyReplayPOIVisibility?.()
    }

    const stopRotate = globalThis.__?.ui?.cameraManager?.stopRotate
    if (plan.stopRotate && typeof stopRotate === 'function') {
        await stopRotate()
    }

    if (activeToken !== state.clipSequenceToken) return
    const render = timing => {
        if (activeToken !== state.clipSequenceToken) return false
        const view = applyClipFrame(mode, plan, timing)
        call.cesiumScene?.()?.requestRender?.()
        onFrame?.({...timing, sample: view?.sample, cameraPose: view})
        return true
    }
    const durationMillis = phase?.durationMillis ?? plan.duration * 1000
    if (durationMillis > 0) {
        const completed = await state.controller.playClipPhase({
            phase: phase ?? {startMillis: 0, durationMillis},
            continueTimeline: phase?.startMillis > 0,
            render,
        })
        if (!completed) return
    }
    else {
        render({localMillis: 0, localProgress: 1, frameTimeMs: phase?.startMillis ?? 0})
    }
    return {endView: replayClipEndView(mode, plan)}
}

export const isReplayVideoLinked = () => {
    const replay = globalThis.lgs?.stores?.replay
    const replaySetting = globalThis.lgs?.settings?.ui?.replay?.recordingSync
    return replay?.recordingSync === true || replaySetting === true
}

/**
 * Apply one clip pose and attach it to the canonical export frame consumed by widgets.
 *
 * @param {Object} mode - Replay session facade.
 * @param {Object} options - Clip, phase, and local timeline inputs.
 * @param {Object|null} [options.logicalFrame=null] - Current frame receiving the applied camera pose.
 * @param {boolean} [options.tilePrewarm=false] - Whether to avoid committing speculative clip continuity.
 * @returns {Promise<Object|null>} Camera target sample for this clip frame.
 */
export const renderReplayExportClipFrame = async (mode, {
                                              phase = null,
                                              clip = null,
                                              slot = null,
                                              sample = null,
                                              localProgress = 0,
                                              localMillis = 0,
                                              nextClip = null,
                                              nextElement = null,
                                              logicalFrame = null,
                                              tilePrewarm = false,
                                          } = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const viewer = call.cesiumViewer?.() ?? globalThis.lgs?.viewer
        if (!viewer?.camera || !clip || !sample) {
            return null
        }

        const plan = await resolveClipPath(mode, {phase, clip, slot, sample, nextClip, nextElement})
        if (!plan) return null
        const frameView = applyClipFrame(mode, plan, {
            localProgress, localMillis, frameTimeMs: logicalFrame?.frameTimeMs ?? phase?.frameTimeMs
                ?? (phase?.startMillis ?? 0) + localMillis,
        })
        if (!frameView) return null

        if (logicalFrame) {
            logicalFrame.cameraPose = frameView
            logicalFrame.cameraCommand = frameView.cameraCommand
            logicalFrame.cameraFrame = call.currentCameraFrame?.(null) ?? null
        }

        // The boundary timestamp already belongs to the following phase.
        if (tilePrewarm !== true && (localProgress >= 1 || phase?.isLastPhaseFrame === true)) {
            state.clipCameraContinuity = {
                ...replayClipEndView(mode, plan),
            }
        }

        return frameView.sample
    }

export const clipSettings = (mode) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    return normalizeJourneyReplayClips(globalThis.lgs?.stores?.replay?.clips ?? getJourneyReplaySettings()?.clips ?? {})
}

export const clipListForSlot = (mode, slot) => {
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

    if (isJourneyReplayBasicMode()) {
        return slot === REPLAY_CLIP_SLOT_STOP
            ? createBasicReplayTraceFocusClips(
                currentJourneyReplayCameraSettings(),
                currentBasicReplaySettingsForJourney().endFocus,
            ).stop
            : []
    }

    const clips = call.clipSettings()
    return (slot === REPLAY_CLIP_SLOT_STOP ? clips.stop : clips.start).filter(clip => clip.enabled !== false)
}

export const placeCameraAtPlaybackStart = (mode, sample, progress = 0, {
    preserveScreenPosition = false,
    desiredPosition = null,
    journey = null,
    animateCamera = false,
    persistStartPosition = true,
} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    state.preserveStartCameraComposition = false

        if (!sample) {
            return false
        }

        const camera = (call.cesiumViewer?.() ?? globalThis.lgs?.viewer)?.camera
        if (!camera) {
            return false
        }

        const activeJourney = journey ?? globalThis.lgs?.theJourney
        const settings = getJourneyReplaySettings({journey: activeJourney})
        const cameraSettings = currentJourneyReplayCameraSettings({journey: activeJourney})
        const markerSettings = normalizeJourneyReplayMarker({
            ...(globalThis.lgs?.stores?.replay?.marker ?? settings.marker),
            position: null,
        })
        const view = call.cameraViewForSample({
            sample,
            progress,
            source: 'drawer',
            cameraSettings,
            markerSettings,
            previousHeading: null,
            previousPitch:   null,
        })
        if (!view) {
            return false
        }

        let cameraPlaced = false
        const viewport = call.viewportRectForCesiumSurface?.()
        const savedPosition = desiredPosition
            ?? journeyReplayStartPosition(activeJourney, isJourneyReplayBasicMode() ? 'basic' : 'expert')
        const desiredPoint = viewport?.width > 0 && viewport?.height > 0
            ? savedPosition
                ? {x: savedPosition.x * viewport.width, y: savedPosition.y * viewport.height}
                : preserveScreenPosition
                    ? call.trackingWindowPositionForSample?.(view.sample)
                    : null
            : null
        const frame = desiredPoint && viewport?.width > 0 && viewport?.height > 0
            ? call.cameraRecenterFrame({
                sample:         view.sample,
                cameraAnchorSample: view.cameraAnchorSample,
                heading:        view.heading,
                pitch:          view.pitch,
                roll:           view.roll,
                cameraSettings,
                cameraHeight:   view.cameraHeight,
            })
            : null
        if (frame) {
            const cameraFrame = {
                destination: frame.destination,
                direction:   frame.direction,
                up:          frame.correctedUp,
            }
            const constrainedFrame = constrainReplayCameraFrameToCrop({
                frame: cameraFrame,
                target: frame.target,
                viewport,
                verticalFovRadians: finiteNumber(camera.frustum?.fovy)
                    ?? finiteNumber(camera.frustum?.fov)
                    ?? Math.PI / 3,
                aspectRatio: finiteNumber(camera.frustum?.aspectRatio),
                desiredPoint,
            })
            if (animateCamera && typeof call.startCameraTransition === 'function') {
                const transitionFrame = {
                    ...frame,
                    ...constrainedFrame,
                    target: frame.target,
                    correctedUp: constrainedFrame.up ?? frame.correctedUp,
                }
                void call.startCameraTransition({
                    sample: view.sample,
                    cameraAnchorSample: view.cameraAnchorSample,
                    heading: view.heading,
                    pitch: view.pitch,
                    roll: view.roll,
                    cameraSettings,
                    cameraHeight: view.cameraHeight,
                    endFrame: transitionFrame,
                    duration: 0.12,
                })
                cameraPlaced = true
            }
            else {
                cameraPlaced = call.applyCameraFrame?.(constrainedFrame) === true
            }
            if (cameraPlaced && !animateCamera && persistStartPosition) {
                const actualPosition = call.trackingWindowPositionForSample?.(view.sample)
                if (actualPosition && viewport?.width > 0 && viewport?.height > 0) {
                    syncJourneyReplayStartPosition({
                        x: actualPosition.x / viewport.width,
                        y: actualPosition.y / viewport.height,
                    }, activeJourney, isJourneyReplayBasicMode() ? 'basic' : 'expert')
                }
            }
            if (cameraPlaced) {
                call.rememberCameraView?.({
                    anchor: view.cameraAnchorSample ?? view.sample,
                    heading: frame.safeHeading,
                    pitch: frame.safePitch,
                    roll: frame.roll,
                    rangeMeters: Cartesian3.distance(constrainedFrame.destination, frame.target),
                })
                state.preserveStartCameraComposition = true
            }
        }
        if (!cameraPlaced) {
            call.recenterCameraToSample({
                sample:         view.sample,
                heading:        view.heading,
                pitch:          view.pitch,
                cameraSettings,
                cameraHeight:   view.cameraHeight,
                instant:        true,
                duration:       0,
            })
        }
        state.lastCameraHeading = view.heading
        state.lastCameraPitch = view.pitch
        call.rememberNominalCameraView(view)
        return true
    }

export const runClipDelay = (mode, durationSeconds = 0) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    return new Promise(resolve => {
        const duration = Math.max(0, Number(durationSeconds) || 0)
        if (duration === 0) {
            resolve()
            return
        }
        setTimeout(resolve, duration * 1000)
    })
}

export const cameraSettingsForClip = (mode, clip = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const current = currentJourneyReplayCameraSettings()
        const params = clip?.params ?? {}
        return normalizeJourneyReplayCamera({
            ...current,
            altitude: params.altitude ?? current.altitude,
            pitch:    params.pitch ?? current.pitch,
            hysteresis: {
                ...(current.hysteresis ?? {}),
            },
        })
    }

export const introHeadingForProgress = (mode, progress = 0) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const cameraSettings = currentJourneyReplayCameraSettings()
        return replayCameraHeadingForAngle({
            axisHeading: call.headingFromPositionProperty(progress),
            cameraAngle: cameraSettings.cameraAngle,
        })
    }

export const clipReplayHeadingForProgress = (mode, {progress = 0, cameraSettings = null} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const settings = normalizeJourneyReplayCamera(cameraSettings ?? currentJourneyReplayCameraSettings())
        return replayCameraHeadingForAngle({
            axisHeading: call.headingFromPositionProperty(progress),
            cameraAngle: settings.cameraAngle,
        })
    }

export const targetSampleForClip = (mode, sample, clipId) => {
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    if (clipId === 'landing') {
        const groundHeight = finiteNumber(call.markerRenderHeightForSample?.(sample, {fallback: 0})) ?? 0
        return {
            ...sample,
            altitude: groundHeight,
        }
    }

    return replayTargetSampleForClip({
        sample,
        clipId,
        journey:               globalThis.lgs?.theJourney ?? null,
        sceneManager:          globalThis.__?.ui?.sceneManager ?? null,
        markerHeightForSample: call.markerRenderHeightForSample,
    })
}

export const cameraClipFlight = async (mode, {
    sample,
    clip,
    token,
    slot = null,
    phase = null,
    startCamera = null,
    nextClip = null,
    nextElement = null,
    onFrame = null,
} = {}) => {
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        if (!(call.cesiumViewer?.() ?? globalThis.lgs?.viewer)?.camera || !sample) {
            return
        }

        const plan = await resolveClipPath(mode, {phase, clip, slot, sample, startCamera, nextClip, nextElement})
        return call.applyJourneyReplayClipCameraPlan(plan, {token, onFrame, phase})
    }

export const runJourneyReplayClip = async (mode, clip, {
    sample,
    token,
    slot = null,
    phase = null,
    startCamera = null,
    nextClip = null,
    nextElement = null,
    onFrame = null,
} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        if (!clip || token !== state.clipSequenceToken) {
            return
        }

        switch (clip.clipId) {
            case 'take-off':
            case 'launch':
            case 'zoom-in':
            case 'zoom-out':
            case 'landing':
            case 'focus':
                return call.cameraClipFlight({sample, clip, token, slot, phase, startCamera, nextClip, nextElement, onFrame})
            default:
                return
        }
    }

export const playJourneyReplayClips = async (mode, slot, {
    sample = null,
    token = null,
    startCamera = null,
    onFrame = null,
} = {}) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const activeToken = token ?? state.clipSequenceToken
    let previousCamera = cloneReplayClipCameraView(
        startCamera
        ?? state.clipCameraContinuity
        ?? call.currentReplayClipCameraState({
            initial: slot === REPLAY_CLIP_SLOT_START,
            sample,
        }),
    )

        const timelinePhases = state.controller?.videoTimeline?.phases
            ?.filter(phase => phase.kind === slot)
            ?? []
        const clips = timelinePhases.length
            ? timelinePhases.map(phase => phase.clip)
            : call.clipListForSlot(slot)
        for (const [clipIndex, clip] of clips.entries()) {
            if (activeToken !== state.clipSequenceToken) {
                return false
            }
            const result = await call.runJourneyReplayClip(clip, {
                sample,
                token: activeToken,
                slot,
                startCamera: previousCamera,
                phase: timelinePhases[clipIndex] ?? null,
                nextClip: clips[clipIndex + 1] ?? null,
                nextElement: clips[clipIndex + 1]
                    ? {type: 'clip', clip: clips[clipIndex + 1], clipId: clips[clipIndex + 1].clipId}
                    : slot === REPLAY_CLIP_SLOT_START
                        ? {type: 'replay'}
                        : null,
                onFrame: onFrame
                          ? frame => onFrame({
                              ...frame,
                              clip,
                              slot,
                              phase: timelinePhases[clipIndex] ?? null,
                          })
                          : null,
            })
            if (activeToken !== state.clipSequenceToken) return false
            previousCamera = cloneReplayClipCameraView(result?.endView ?? previousCamera)
            state.clipCameraContinuity = previousCamera
        }
        return activeToken === state.clipSequenceToken
    }

export const cancelActiveCameraFlight = (mode) => {
    const state = mode[JOURNEY_REPLAY_INTERNAL_STATE]
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]

        const camera = (call.cesiumViewer?.() ?? globalThis.lgs?.viewer)?.camera
        camera?.cancelFlight?.()
        call.cancelCameraBezierTransition(false)
        state.cameraFlightActive = false
    }

/** Restore journey visibility without competing with normal camera handback. */

export const focusJourneyAfterPlayback = mode => {
    const call = mode[JOURNEY_REPLAY_INTERNAL_CALL]
    const journey = globalThis.lgs?.theJourney
    if (journey) {
        journey.visible = true
        journey.updateVisibility?.(true)
    }
    // Handback restores the captured view directly. A journey focus flight
    // would compete with that view and could move a newer Replay session.
    call.hideGloballyHiddenPOIs()
    return Promise.resolve()
}
