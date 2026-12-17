/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayRuntime.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Shared runtime helpers for Journey Replay.
 */

import {REPLAY_CLIP_SLOT_START, REPLAY_CLIP_SLOT_STOP, normalizeJourneyReplayClips} from './JourneyReplayClips'
import {createReplayCameraCommand} from './ReplayCameraCommand'
import {isResolvedReplayFrameIntent} from './ReplayFrameIntent'
import {attachReplayFrameIntent, publishReplayFrameState} from './ReplayFramePublisher'
import {createReplayRenderModeContract} from './ReplayRenderModeContract'
import {getJourneyReplaySettings, normalizeJourneyReplayCamera} from './JourneyReplayProgressionStyle'
import {isJourneyReplayBasicMode} from './ReplayUserModeConstants'
import {normalizeReplayPOIBehavior} from './JourneyReplayPOISettings'
import {REPLAY_BASIC_CAMERA_MIN_EASING} from './JourneyReplayCameraMotionSmoothing'

/**
 * Converts a value to a finite number.
 *
 * @param {*} value - Value to convert.
 * @returns {number|null} The finite number or null.
 */
export const finiteNumber = value => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/**
 * Converts a value to a finite number while preserving empty values as null.
 *
 * @param {*} value - Value to convert.
 * @returns {number|null} The finite number or null.
 */
const optionalFiniteNumber = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    return finiteNumber(value)
}

/**
 * Build a normalized replay frame payload shared by live playback, clip
 * playback, and Replay export.
 *
 * @param {object} options - Frame payload options.
 * @returns {object} Normalized frame payload.
 */
export const buildReplayFrameState = ({
    active = false,
    playing = false,
    paused = false,
    index = null,
    progress = 0,
    direction = 1,
    sample = null,
    elapsedMillis = null,
    durationMillis = null,
    frameId = null,
    frameCount = null,
    frameTimeMs = null,
    frameIntervalMs = null,
    replayFrameIndex = null,
    replayFrameCount = null,
    phase = null,
    source = null,
    updatedAt = null,
    renderMode = null,
    planId = null,
    intentResolved = false,
    cameraPose = null,
    cameraCommand = null,
    cameraFrame = null,
    trackPath = null,
    markerState = null,
    traceState = null,
    poiStates = null,
    widgetStates = null,
    mediaStates = null,
    initialCameraState = null,
    renderSpec = null,
    visibleOverlayIds = [],
    outputProfile = null,
    qualityRequirements = null,
    frameIntent = null,
} = {}) => {
    const safeIndex = optionalFiniteNumber(index)
    const safeFrameId = optionalFiniteNumber(frameId)
    const safeReplayFrameIndex = optionalFiniteNumber(replayFrameIndex)
    const safeFrameCount = optionalFiniteNumber(frameCount)
    const safeReplayFrameCount = optionalFiniteNumber(replayFrameCount)
    const resolvedIndex = safeIndex ?? safeReplayFrameIndex ?? safeFrameId ?? null
    const resolvedFrameCount = safeFrameCount ?? safeReplayFrameCount ?? null
    const resolvedCameraCommand = cameraCommand ?? createReplayCameraCommand({
        pose: cameraPose,
        source: source ?? 'replay',
    })

    const renderContract = renderMode
                           ? createReplayRenderModeContract({
                               renderMode,
                               logicalFrame: {
                                   sample,
                                   progress:        optionalFiniteNumber(progress) ?? 0,
                                   elapsedMillis:   optionalFiniteNumber(elapsedMillis),
                                   durationMillis:  optionalFiniteNumber(durationMillis),
                                   frameTimeMs:     optionalFiniteNumber(frameTimeMs),
                                   frameIntervalMs: optionalFiniteNumber(frameIntervalMs),
                                   cameraPose,
                                   cameraCommand: resolvedCameraCommand,
                                   cameraFrame,
                                   phase,
                                   source,
                               },
                               cameraPose,
                               trackPath,
                               initialCameraState,
                               renderSpec,
                               visibleOverlayIds,
                               outputProfile,
                           })
                           : null

    const frameState = {
        active:          Boolean(active),
        playing:         Boolean(playing),
        paused:          Boolean(paused),
        index:           resolvedIndex,
        frameIndex:      resolvedIndex,
        frameId:         safeFrameId,
        frameCount:      resolvedFrameCount,
        progress:        optionalFiniteNumber(progress) ?? 0,
        direction:       Number(direction) < 0 ? -1 : 1,
        sample:          sample ?? null,
        elapsedMillis:   optionalFiniteNumber(elapsedMillis),
        durationMillis:  optionalFiniteNumber(durationMillis),
        frameTimeMs:     optionalFiniteNumber(frameTimeMs),
        frameIntervalMs:  optionalFiniteNumber(frameIntervalMs),
        replayFrameIndex: safeReplayFrameIndex,
        replayFrameCount: safeReplayFrameCount,
        phase,
        source,
        updatedAt:       optionalFiniteNumber(updatedAt) ?? globalThis.performance?.now?.() ?? Date.now(),
        renderContract,
        cameraCommand: resolvedCameraCommand,
    }

    if (frameIntent) {
        return Object.assign({}, frameState, {
            intent: frameIntent,
            intentId: frameIntent.id ?? null,
            intentResolved: isResolvedReplayFrameIntent(frameIntent),
        })
    }

    return attachReplayFrameIntent(frameState, {
        planId,
        resolved: intentResolved,
        logicalFrame: renderContract?.logicalFrame ?? null,
        renderContract,
        markerState,
        traceState,
        poiStates,
        widgetStates,
        mediaStates,
        qualityRequirements,
    })
}

/**
 * Refresh the visual contract attached to the active replay frame.
 *
 * Interactive publishes its frame before the Cesium adapter has applied the camera
 * pose. This helper lets the live path publish the completed logical frame
 * without changing the scheduling or capture owner.
 *
 * @param {Object} options - Contract update options.
 * @returns {Object|null} The updated render contract.
 */
export const updateReplayFrameRenderContract = ({
                                                       store = replayStore(),
                                                       logicalFrame = null,
                                                       cameraPose = undefined,
                                                       trackPath = undefined,
                                                       initialCameraState = undefined,
                                                       renderSpec = undefined,
                                                       visibleOverlayIds = undefined,
                                                       outputProfile = undefined,
                                                   } = {}) => {
    const frameState = store?.dynamicFrameState
    if (!frameState) {
        return null
    }

    const previousContract = frameState.renderContract ?? {}
    const nextLogicalFrame = logicalFrame
                             ? {
                                 ...(previousContract.logicalFrame ?? {}),
                                 ...logicalFrame,
                             }
                             : previousContract.logicalFrame ?? null
    const renderContract = createReplayRenderModeContract({
        renderMode:        previousContract.renderMode ?? 'interactive',
        logicalFrame:      nextLogicalFrame,
        cameraPose:        cameraPose === undefined
                           ? nextLogicalFrame?.cameraPose ?? previousContract.cameraPose ?? null
                           : cameraPose,
        trackPath:         trackPath === undefined ? previousContract.trackPath ?? null : trackPath,
        initialCameraState: initialCameraState === undefined
                            ? previousContract.initialCameraState ?? null
                            : initialCameraState,
        renderSpec:        renderSpec === undefined ? previousContract.renderSpec ?? null : renderSpec,
        visibleOverlayIds: visibleOverlayIds === undefined
                           ? previousContract.visibleOverlayIds ?? []
                           : visibleOverlayIds,
        outputProfile:     outputProfile === undefined
                           ? previousContract.outputProfile ?? null
                           : outputProfile,
    })

    publishReplayFrameState({
        replay: store,
        frameState: {
            ...frameState,
            renderContract,
        },
        intentOptions: {
            resolved: true,
            logicalFrame: nextLogicalFrame,
            renderContract,
        },
    })
    return renderContract
}

/**
 * Returns the replay runtime store when it is available.
 *
 * @returns {Object|null} The replay store.
 */
export const replayStore = () => globalThis.lgs?.stores?.replay

/**
 * Resolve the camera settings used by Replay preparation and capture.
 *
 * Basic preparation updates the runtime camera while effective settings may
 * still reflect the configured values. Prefer the prepared camera during that
 * phase and keep runtime diagnostics available in Basic Replay.
 *
 * @param {Object} [options] - Replay settings resolution options.
 * @returns {Object} Normalized camera settings for the current Replay.
 */
export const currentJourneyReplayCameraSettings = (options = {}) => {
    const settings = getJourneyReplaySettings(options)
    const store = replayStore()
    const basicPreparation = store?.basicPreparationActive === true
    const camera = basicPreparation && store?.camera
        ? {...settings.camera, ...store.camera}
        : settings.camera
    const normalizedCamera = normalizeJourneyReplayCamera(camera)
    const runtimeCamera = isJourneyReplayBasicMode()
        && normalizedCamera.hysteresis.easing < REPLAY_BASIC_CAMERA_MIN_EASING
        ? {
            ...normalizedCamera,
            hysteresis: {
                ...normalizedCamera.hysteresis,
                easing: REPLAY_BASIC_CAMERA_MIN_EASING,
            },
        }
        : normalizedCamera

    return normalizeJourneyReplayCamera({
        ...runtimeCamera,
        debug: isJourneyReplayBasicMode() || normalizedCamera.debug === true,
    })
}

/**
 * Returns whether replay playback currently owns camera updates.
 *
 * A configured sampler may still expose a sample after replay playback has
 * stopped. That sample must not make a settings refresh move the live camera.
 *
 * @param {Object|null} replay - Replay runtime state.
 * @returns {boolean} Whether replay playback or clip playback is active.
 */
export const isJourneyReplayCameraActive = replay => Boolean(
    replay?.active
    || replay?.playing
    || replay?.paused
    || replay?.clipSequenceActive,
)

/**
 * Returns whether the replay trace is currently being captured for video.
 *
 * @returns {boolean} Whether the video scene should display the replay trace.
 */
export const isJourneyReplayVideoCaptureActive = () => {
    const store = replayStore()
    const settings = globalThis.lgs?.settings?.ui?.replay
    const video = globalThis.lgs?.stores?.ui?.video
    // Link state can remain armed after playback, so combine it with a capture phase.
    const replayVideoLinked = store?.recordingSync === true
                              || settings?.recordingSync === true
                              || store?.basicPreparationActive === true
    const videoCaptureActive = video?.preRecording === true
                                || video?.exporting === true
                                || video?.snapshot === true
                                || video?.finalizing === true
    const captureStateKnown = Boolean(video)

    return replayVideoLinked && (videoCaptureActive || !captureStateKnown)
}

/**
 * Return whether linked Replay is playing interactively without video capture.
 *
 * @param {Object|null} [replay=replayStore()] - Replay runtime state.
 * @param {Object|null} [video=globalThis.lgs.stores.ui.video] - Video capture state.
 * @returns {boolean} Whether linked Replay is in a dry run.
 */
export const isJourneyReplayDryRunActive = (
    replay = replayStore(),
    video = globalThis.lgs?.stores?.ui?.video,
) => {
    const replayLinked = replay?.recordingSync === true
                         || globalThis.lgs?.settings?.ui?.replay?.recordingSync === true
    const captureActive = !video
                          || video.preRecording === true
                          || video.exporting === true
                          || video.snapshot === true
                          || video.finalizing === true

    return replayLinked && isJourneyReplayCameraActive(replay) && !captureActive
}

/**
 * Return whether video editing is preparing a Replay instead of playing it.
 *
 * Cesium navigation during preparation must not write camera settings back to
 * the Replay configuration. Explicit Replay controls and the camera guide own
 * those edits.
 *
 * @param {Object|null} [replay=replayStore()] - Replay runtime state.
 * @param {Object|null} [video=globalThis.lgs.stores.ui.video] - Video editing state.
 * @returns {boolean} Whether Replay camera settings are being prepared.
 */
export const isJourneyReplayCameraPreparationActive = (
    replay = replayStore(),
    video = globalThis.lgs?.stores?.ui?.video,
) => video?.editing === true && !isJourneyReplayDryRunActive(replay, video)

/**
 * Returns whether the replay trace should be visible in the live scene.
 *
 * The trace belongs to Replay playback itself and must remain visible when
 * Replay is used without a linked video recording.
 *
 * @returns {boolean} Whether live Replay rendering is active.
 */
export const isJourneyReplayTraceActive = () => (
    isJourneyReplayVideoCaptureActive() || isJourneyReplayCameraActive(replayStore())
)

/**
 * Resolves the clips that should be used by the current replay.
 *
 * @param {Object} options - Clip resolution options.
 * @returns {Object} Normalized replay clips.
 */
export const resolveJourneyReplayRuntimeClips = ({clips = null, settingsClips = {}, journey = null} = {}) => {
    if (clips) {
        return normalizeJourneyReplayClips(clips)
    }

    return normalizeJourneyReplayClips({
        catalog: settingsClips?.catalog ?? settingsClips?.definitions ?? {},
        start:   Array.isArray(journey?.replay?.start)
                 ? journey.replay.start
                 : settingsClips?.start ?? [],
        stop:    Array.isArray(journey?.replay?.stop)
                 ? journey.replay.stop
                 : settingsClips?.stop ?? [],
    })
}

/**
 * Returns the latest sample known by the replay runtime.
 *
 * @param {Object|null} controller - Playback controller.
 * @returns {Object|null} Current replay sample.
 */
export const currentJourneyReplaySample = controller => controller?.currentSample?.() ?? replayStore()?.sample ?? null

/**
 * Returns the configured POI behavior for the current replay.
 *
 * @returns {Object} POI behavior settings.
 */
export const currentJourneyReplayPoiBehavior = () => {
    const settings = getJourneyReplaySettings()
    const store = replayStore()
    const basicMode = isJourneyReplayBasicMode()
    if (basicMode) {
        const behavior = normalizeReplayPOIBehavior(settings.basic)
        return {
            ...behavior,
            showAllPoisDuringJourneyReplay: behavior.poiVisibilityMode === 'yes',
            hideAllPoisDuringJourneyReplay: behavior.poiVisibilityMode === 'no',
            animateAllPoisDuringJourneyReplay: behavior.animatePoisDuringJourneyReplay,
            basicMode: true,
        }
    }

    const hideAllPoisDuringJourneyReplay = settings.hideAllPoisDuringJourneyReplay === true
        || store?.hideAllPoisDuringJourneyReplay === true
    const animateAllPoisDuringJourneyReplay = settings.animateAllPoisDuringJourneyReplay === true
        || store?.animateAllPoisDuringJourneyReplay === true
    return {
        poiVisibilityMode: hideAllPoisDuringJourneyReplay ? 'no' : 'user',
        includeGlobalPois: true,
        globalPoiDistanceMeters: finiteNumber(settings.poiDistance) ?? finiteNumber(store?.poiDistance),
        showAllPoisDuringJourneyReplay: false,
        hideAllPoisDuringJourneyReplay,
        animatePoisDuringJourneyReplay: animateAllPoisDuringJourneyReplay,
        animateAllPoisDuringJourneyReplay,
        poiAnimationDurationSeconds: null,
        basicMode: false,
    }
}

/**
 * Resets transient replay progress in the runtime store.
 *
 * @param {Object|null} store - Replay runtime store.
 * @returns {void}
 */
export const resetRuntimeProgress = store => {
    if (!store) {
        return
    }

    store.active = false
    store.playing = false
    store.paused = false
    store.progress = 0
    store.elapsedMillis = null
    store.durationMillis = null
    store.sample = null
    store.replayStartSample = null
    store.totalDistance = 0
    store.toolbarVisible = false
    store.mainUiHidden = false
    store.clipSequenceActive = false
    store.animatedPOIIds = []
    store.orbitAllowed = true
    store.cameraUserAdjusted = false
    store.cameraUpdateSource = null
    store.hoverSample = null
    store.replayFramePhase = null
    store.dynamicFrameState = null
    store.resolvedFrameState = null
    store.metricOverlay = {
        ...store.metricOverlay,
        visible:   false,
        source:    null,
        anchor:    null,
        sample:    null,
        expiresAt: 0,
    }
}

/**
 * Publishes the state of a replay clip frame for dynamic widgets and capture.
 *
 * @param {Object} options - Clip frame state.
 * @param {Object|null} options.phase - Canonical shared timeline phase.
 * @param {number|null} options.frameIndex - Absolute timeline frame index.
 * @param {number|null} options.frameCount - Absolute timeline frame count.
 * @param {number|null} options.frameTimeMs - Absolute timeline time.
 * @param {number|null} options.frameIntervalMs - Timeline frame interval.
 * @param {number|null} options.durationMillis - Full timeline duration.
 * @param {Object|null} options.cameraCommand - Canonical clip camera command.
 * @returns {Object|null} Published clip phase.
 */
export const publishReplayClipFrameState = ({
                                                 store = replayStore(),
                                                 slot = REPLAY_CLIP_SLOT_START,
                                                 sample = null,
                                                 progress = slot === REPLAY_CLIP_SLOT_STOP ? 1 : 0,
                                                 phase: suppliedPhase = null,
                                                 frameIndex = null,
                                                 frameCount = null,
                                                 frameTimeMs = null,
                                                 frameIntervalMs = null,
                                                 durationMillis = null,
                                                 cameraPose = null,
                                                 cameraCommand = null,
                                                 cameraFrame = null,
                                                 intentResolved = false,
                                             } = {}) => {
    if (!store) {
        return null
    }

    const phase = suppliedPhase ?? {
        kind: slot,
        slot,
        progress,
        localProgress: slot === REPLAY_CLIP_SLOT_STOP ? 1 : 0,
        replayFrameIndex: null,
        replayFrameCount: null,
        isLastTwoReplayFrames: false,
    }
    const resolvedProgress = suppliedPhase?.progress ?? progress
    const resolvedFrameIndex = optionalFiniteNumber(frameIndex) ?? optionalFiniteNumber(phase.frameIndex)
    const resolvedFrameCount = optionalFiniteNumber(frameCount) ?? optionalFiniteNumber(phase.frameCount)
    const resolvedFrameTimeMs = optionalFiniteNumber(frameTimeMs) ?? optionalFiniteNumber(phase.frameTimeMs)
    const resolvedFrameIntervalMs = optionalFiniteNumber(frameIntervalMs)
                                   ?? optionalFiniteNumber(phase.frameIntervalMs)
    const resolvedDurationMillis = optionalFiniteNumber(durationMillis)
                                   ?? optionalFiniteNumber(phase.durationMillis)
    const now = globalThis.performance?.now?.() ?? Date.now()
    store.clipSequenceActive = true
    store.dynamicStatsTick = resolvedFrameTimeMs
    store.replayFramePhase = phase
    publishReplayFrameState({
        replay: store,
        frameState: buildReplayFrameState({
            active:         true,
            playing:        false,
            paused:         false,
            progress:       resolvedProgress,
            direction:      Number(store.direction) < 0 ? -1 : 1,
            sample:         sample ?? store.sample ?? store.liveSample ?? null,
            elapsedMillis:   resolvedFrameTimeMs
                             ?? optionalFiniteNumber(sample?.journeyElapsedMillis)
                             ?? optionalFiniteNumber(store.elapsedMillis),
            durationMillis:  resolvedDurationMillis
                             ?? optionalFiniteNumber(sample?.journeyDurationMillis)
                             ?? optionalFiniteNumber(store.durationMillis),
            index:           resolvedFrameIndex,
            frameCount:      resolvedFrameCount,
            frameTimeMs:     resolvedFrameTimeMs,
            frameIntervalMs: resolvedFrameIntervalMs,
            frameId:         null,
            replayFrameIndex: phase.replayFrameIndex ?? null,
            replayFrameCount: phase.replayFrameCount ?? null,
            phase,
            source:          'clip',
            updatedAt:       now,
            renderMode:      'interactive',
            intentResolved,
            cameraPose,
            cameraCommand,
            cameraFrame,
        }),
        intentOptions: {
            resolved: intentResolved,
        },
    })
    return phase
}
