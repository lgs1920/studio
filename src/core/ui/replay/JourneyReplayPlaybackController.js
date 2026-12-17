/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayPlaybackController.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-05-04
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {buildReplayFrameState} from './JourneyReplayRuntime'
import {createJourneyReplayLogicalFrame} from './JourneyReplayLogicalFrame'
import {createReplayCameraDefinition} from './ReplayCameraDefinition'
import {createReplayCameraPoseResolver} from './ReplayCameraEvaluator'
import {ReplayFrameResolver} from './ReplayFrameResolver'
import {createReplayDefinition} from './ReplayDefinition'
import {createReplayRenderPlan} from './ReplayRenderPlan'
import {createReplayTrackPathDescriptor} from './ReplayTrackPathDescriptor'
import {publishReplayTimelineTime} from './ReplayFramePublisher'
import {buildReplayVideoTimeline, resolveReplayVideoFramePhase} from './ReplayVideoTimeline'
import {projectReplayPOIsOnSampler} from './JourneyReplayPOIProjection'
import {isJourneyReplayBasicMode} from './ReplayUserModeConstants'
import {normalizeReplayPOIBehavior, resolveReplayEndpointPOIPauseMillis} from './JourneyReplayPOISettings'
import {
    createReplayPOIRouteSignature,
    createReplayPOISpeedProfile,
    isReplayPOICrawlAtPlaybackTime,
    replayPlaybackTimeAtRouteTime,
} from './ReplayPOISpeedProfile'

export const REPLAY_EVENT_START = 'replay/start'
export const REPLAY_EVENT_UPDATE = 'replay/update'
export const REPLAY_EVENT_PAUSE = 'replay/pause'
export const REPLAY_EVENT_RESUME = 'replay/resume'
export const REPLAY_EVENT_STOP = 'replay/stop'
export const REPLAY_EVENT_END = 'replay/end'
export const REPLAY_EVENTS = [
    REPLAY_EVENT_START,
    REPLAY_EVENT_UPDATE,
    REPLAY_EVENT_PAUSE,
    REPLAY_EVENT_RESUME,
    REPLAY_EVENT_STOP,
    REPLAY_EVENT_END,
]

const DEFAULT_DURATION = 60
const MILLIS = 1000
const STORE_SYNC_INTERVAL = 250
const GLOBAL_UPDATE_EVENT_INTERVAL = 250
const VIDEO_SAFE_GLOBAL_UPDATE_EVENT_INTERVAL = GLOBAL_UPDATE_EVENT_INTERVAL

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

const safeDuration = duration => {
    const numeric = Number(duration)
    return Number.isFinite(numeric) && numeric > 0 ? numeric : DEFAULT_DURATION
}

export class JourneyReplayPlaybackController {
    #sampler = null
    #duration = DEFAULT_DURATION
    #playbackProfile = null
    #direction = 1
    #loop = false
    #progress = 0
    #running = false
    #paused = false
    #startedAt = 0
    #pausedAt = 0
    #pauseDuration = 0
    #clip = null
    #frame = null
    #listeners = new Map()
    #requestFrame
    #cancelFrame
    #now
    #lastStoreSync = 0
    #lastGlobalUpdate = 0
    #storeSyncInterval = STORE_SYNC_INTERVAL
    #globalUpdateInterval = GLOBAL_UPDATE_EVENT_INTERVAL
    #dynamicFrameId = 0
    #videoTimeline = null
    #replayDefinition = null
    #renderPlan = null
    #frameResolver = null

    constructor({
                    requestFrame = callback => globalThis.__?.requestAnimationFrame?.(callback)
                        ?? globalThis.requestAnimationFrame?.(callback),
                    cancelFrame = frame => {
                        if (globalThis.__?.cancelAnimationFrame) {
                            globalThis.__.cancelAnimationFrame(frame)
                            return
                        }
                        globalThis.cancelAnimationFrame?.(frame)
                    },
                    now = () => globalThis.performance?.now?.() ?? Date.now(),
                } = {}) {
        this.#requestFrame = requestFrame
        this.#cancelFrame = cancelFrame
        this.#now = now
        REPLAY_EVENTS.forEach(event => this.#listeners.set(event, new Set()))
    }

    configure = ({
                     sampler = this.#sampler,
                     duration = this.#duration,
                     direction = this.#direction,
                     loop = this.#loop,
                     progress = this.#progress,
                     clips = undefined,
                     captureFps = undefined,
                     videoTimeline = null,
                     replaySettings = null,
                     isPOIInVideoCrop = null,
                 } = {}) => {
        this.#sampler = sampler
        this.#duration = safeDuration(duration)
        this.#direction = Number(direction) < 0 ? -1 : 1
        this.#loop = Boolean(loop)
        this.#progress = clamp(Number(progress) || 0, 0, 1)
        const replayState = globalThis.lgs?.stores?.replay ?? null
        const activeReplaySettings = replaySettings ?? globalThis.lgs?.settings?.ui?.replay ?? replayState
        const nearbyPois = projectReplayPOIsOnSampler(replayState?.nearbyPois ?? [], this.#sampler)
        const cropVisibilitySamples = new Map()
        this.#playbackProfile = createReplayPOISpeedProfile({
            entries: nearbyPois,
            totalDistance: this.#sampler?.totalDistance,
            replayDurationMillis: this.#duration * MILLIS,
            direction: this.#direction,
            basicSettings: activeReplaySettings?.basic,
            enabled: isJourneyReplayBasicMode({settings: activeReplaySettings, replay: replayState}),
            isPOIInVideoCrop: typeof isPOIInVideoCrop === 'function'
                ? (entry, progress) => {
                    const cropVisible = isPOIInVideoCrop(entry, progress)
                    const id = entry?.poi?.id ?? entry?.id
                    if (id) {
                        const passageSamples = cropVisibilitySamples.get(id) ?? new Map()
                        const passageIndex = Number.isInteger(entry?.replayPassageIndex)
                            ? entry.replayPassageIndex
                            : 0
                        const samples = passageSamples.get(passageIndex) ?? []
                        samples.push(cropVisible)
                        passageSamples.set(passageIndex, samples)
                        cropVisibilitySamples.set(id, passageSamples)
                    }
                    return cropVisible
                }
                : null,
        })
        const sampledVisibilityValues = Array.from(cropVisibilitySamples.values())
            .flatMap(passages => Array.from(passages.values()).flat())
        const visibilityQualified = sampledVisibilityValues.length > 0
            && sampledVisibilityValues.every(value => typeof value === 'boolean')
        const visibilityQualificationAttempted = typeof isPOIInVideoCrop === 'function'
        const poiVisibilityQualifiedPassages = {}
        cropVisibilitySamples.forEach((passages, id) => {
            const qualifiedPassages = {}
            passages.forEach((samples, passageIndex) => {
                qualifiedPassages[passageIndex] = samples.length > 0
                    && samples.every(value => typeof value === 'boolean')
            })
            poiVisibilityQualifiedPassages[id] = qualifiedPassages
        })
        const poiVisibilityQualification = {
            qualified: visibilityQualificationAttempted,
            routeDurationMillis: this.#playbackProfile.routeDurationMillis,
            windows: this.#playbackProfile.poiPresentationWindows,
        }
        const endpointPOIPauseMillis = resolveReplayEndpointPOIPauseMillis({
            sampler: this.#sampler,
            settings: activeReplaySettings,
            replay: replayState,
            direction: this.#direction,
            poiVisibilityQualification,
        })
        if (replayState) {
            const poiCropVisibility = {}
            const poiCropPassageVisibility = {}
            cropVisibilitySamples.forEach((passages, id) => {
                const passageVisibility = []
                const allSamples = []
                passages.forEach((samples, passageIndex) => {
                    allSamples.push(...samples)
                    if (samples.length > 0 && samples.every(value => value === true || value === false)) {
                        passageVisibility[passageIndex] = samples.some(Boolean)
                    }
                })
                if (allSamples.length > 0 && allSamples.every(value => value === true || value === false)) {
                    poiCropVisibility[id] = allSamples.some(Boolean)
                }
                poiCropPassageVisibility[id] = passageVisibility
            })
            replayState.poiCropVisibility = poiCropVisibility
            replayState.poiCropPassageVisibility = poiCropPassageVisibility
            replayState.poiVisibilityQualifiedPassages = poiVisibilityQualifiedPassages
            const poiBehavior = normalizeReplayPOIBehavior(activeReplaySettings?.basic)
            replayState.poiPlaybackProfile = {
                ...this.#playbackProfile,
                journeySlug: this.#sampler?.journey?.slug ?? null,
                routeDistanceMeters: this.#sampler?.totalDistance ?? 0,
                poiRouteSignature: createReplayPOIRouteSignature(nearbyPois),
                timingSettings: poiBehavior,
                visibilityQualificationAttempted,
                visibilityQualified,
            }
        }
        if (videoTimeline && this.#playbackProfile.playbackDurationMillis === this.#duration * MILLIS
            && !videoTimeline.replayProgressProfile
            && (Number(videoTimeline.endpointPOIPauseMillis?.start) || 0) === endpointPOIPauseMillis.start
            && (Number(videoTimeline.endpointPOIPauseMillis?.end) || 0) === endpointPOIPauseMillis.end) {
            this.#videoTimeline = videoTimeline
        }
        else if (clips !== undefined || captureFps !== undefined || !this.#videoTimeline || videoTimeline) {
            this.#videoTimeline = buildReplayVideoTimeline({
                replayDurationMillis: this.#playbackProfile.playbackDurationMillis,
                fps: captureFps
                      ?? videoTimeline?.fps
                      ?? globalThis.lgs?.stores?.replay?.captureFps
                      ?? 30,
                direction: this.#direction,
                clips: clips ?? videoTimeline?.clips ?? null,
                endpointPOIPauseMillis,
                replayProgressProfile: this.#playbackProfile.playbackDurationMillis !== this.#duration * MILLIS
                    ? this.#playbackProfile
                    : null,
            })
        }
        const trackPath = this.#sampler?.logicalTrackPath ?? null
        const trackPathDescriptor = createReplayTrackPathDescriptor(trackPath)
        const startProgress = this.#direction < 0 ? 1 : 0
        const cameraDefinition = createReplayCameraDefinition({
            cameraSettings: replayState?.camera,
            markerSettings: replayState?.marker,
            startAnchor: this.#sampler?.atProgress?.(startProgress) ?? null,
        })
        if (replayState) replayState.replayStartSample = cameraDefinition.anchor.start
        this.#replayDefinition = createReplayDefinition({
            journeyId: this.#sampler?.journey?.slug ?? null,
            direction: this.#direction,
            timeline: this.#videoTimeline,
            cameraDefinition,
            renderSpec: replayState?.deferredExportPlan?.renderSpec ?? null,
            visibleOverlayIds: replayState?.deferredExportPlan?.runtime?.context?.visibleOverlayIds ?? [],
            trackPathDescriptor,
            qualityPolicy: replayState?.readiness ?? null,
            source: 'interactive',
        })
        this.#renderPlan = createReplayRenderPlan({
            definition: this.#replayDefinition,
            trackPath,
            trackPathDescriptor,
        })
        this.#frameResolver = new ReplayFrameResolver({
            plan: this.#renderPlan,
            resolveSample: ({progress: requestedProgress}) => this.#sampler?.atProgress?.(requestedProgress) ?? null,
            resolveCameraPose: createReplayCameraPoseResolver({
                definition: this.#replayDefinition.cameraDefinition,
                sampler: this.#sampler,
            }),
        })
        this.#syncStore(this.currentSample(), {force: true})
        return this
    }

    setPublicationCadence = ({
                                  storeSyncInterval = this.#storeSyncInterval,
                                  globalUpdateInterval = this.#globalUpdateInterval,
                              } = {}) => {
        const nextStoreSyncInterval = Number(storeSyncInterval)
        const nextGlobalUpdateInterval = Number(globalUpdateInterval)
        this.#storeSyncInterval = Number.isFinite(nextStoreSyncInterval) && nextStoreSyncInterval > 0
                                  ? nextStoreSyncInterval
                                  : STORE_SYNC_INTERVAL
        this.#globalUpdateInterval = Number.isFinite(nextGlobalUpdateInterval) && nextGlobalUpdateInterval > 0
                                     ? nextGlobalUpdateInterval
                                     : GLOBAL_UPDATE_EVENT_INTERVAL
        return {
            storeSyncInterval:   this.#storeSyncInterval,
            globalUpdateInterval: this.#globalUpdateInterval,
        }
    }

    setVideoSafeMode = (enabled = true) => {
        return this.setPublicationCadence(enabled
                                          ? {
                                              storeSyncInterval:   STORE_SYNC_INTERVAL,
                                              globalUpdateInterval: VIDEO_SAFE_GLOBAL_UPDATE_EVENT_INTERVAL,
                                          }
                                          : {
                                              storeSyncInterval:   STORE_SYNC_INTERVAL,
                                              globalUpdateInterval: GLOBAL_UPDATE_EVENT_INTERVAL,
                                          })
    }

    get sampler() {
        return this.#sampler
    }

    get duration() {
        return this.#duration
    }

    /** Return the current video's effective duration in seconds. */
    get playbackDuration() {
        return (this.#videoTimeline?.durationMillis ?? this.#playbackProfile?.playbackDurationMillis ?? this.#duration * MILLIS) / MILLIS
    }

    get direction() {
        return this.#direction
    }

    get videoTimeline() {
        return this.#videoTimeline
    }

    /**
     * Return the current plain replay definition.
     *
     * @returns {Object|null} Replay definition.
     */
    get replayDefinition() {
        return this.#replayDefinition
    }

    /**
     * Return the current lazy replay render plan.
     *
     * @returns {Object|null} Replay render plan.
     */
    get renderPlan() {
        return this.#renderPlan
    }

    /**
     * Return the current shared frame resolver.
     *
     * @returns {ReplayFrameResolver|null} Replay frame resolver.
     */
    get frameResolver() {
        return this.#frameResolver
    }

    /**
     * Resolve one replay position without enumerating intermediate frames.
     *
     * @param {number} progress - Requested replay progress.
     * @param {Object} options - Canonical intent overrides.
     * @returns {Object|null} Canonical frame intent.
     */
    resolveFrameAtProgress = (progress, options = {}) => this.#frameResolver?.resolveAtProgressSync(
        progress,
        options,
    ) ?? null

    /**
     * Resolve a Interactive frame phase from the shared absolute video timeline.
     *
     * @param {number} frameTimeMs - Absolute timeline time in milliseconds.
     * @param {Object} options - Phase resolution options.
     * @returns {Object} Resolved timeline phase.
     */
    videoFramePhaseAtTime = (frameTimeMs = 0, {isFinalSceneFrame = false} = {}) => (
        resolveReplayVideoFramePhase({
            timeline: this.#videoTimeline,
            frameTimeMs,
            isFinalSceneFrame,
        })
    )

    get loop() {
        return this.#loop
    }

    setLoop = loop => {
        this.#loop = Boolean(loop)
        this.#syncStore(this.currentSample(), {force: true})
        return this.#loop
    }

    get progress() {
        return this.#progress
    }

    get running() {
        return this.#running
    }

    get paused() {
        return this.#paused
    }

    get playing() {
        return this.#running && !this.#paused
    }

    currentSample = () => this.#sampler?.atProgress?.(this.#progress) ?? null

    on = (event, callback) => {
        if (!this.#listeners.has(event) || typeof callback !== 'function') {
            return () => {}
        }

        this.#listeners.get(event).add(callback)
        return () => this.off(event, callback)
    }

    off = (event, callback) => {
        this.#listeners.get(event)?.delete(callback)
    }

    /** Drive a clip on the same timeline origin and scheduler as the route. */
    playClipPhase = ({phase, render, continueTimeline = false}) => {
        this.cancelClipPhase()
        this.#cancelCurrentFrame()
        if (!continueTimeline) {
            this.#startedAt = this.#now() - phase.startMillis
            this.#pauseDuration = 0
        }
        this.#running = true
        this.#paused = false
        return new Promise((resolve, reject) => {
            this.#clip = {phase, render, resolve, reject}
            this.#tick()
        })
    }

    /** Release the pending phase before a stop, replacement or fixed-frame export. */
    cancelClipPhase = () => {
        if (!this.#clip) return
        this.#cancelCurrentFrame()
        this.#clip.resolve(false)
        this.#clip = null
        this.#running = false
        this.#paused = false
        this.#syncClipTransport()
    }

    /** Publish transport changes without seeking the route during a clip. */
    #syncClipTransport = () => {
        const store = globalThis.lgs?.stores?.replay
        if (!store) return
        store.playing = this.playing
        store.paused = this.paused
        for (const frame of [store.dynamicFrameState, store.resolvedFrameState]) {
            if (frame?.source === 'clip') {
                frame.playing = this.playing
                frame.paused = this.paused
            }
        }
    }

    start = ({progress = this.#direction > 0 ? 0 : 1, continueTimeline = false} = {}) => {
        this.cancelClipPhase()
        if (!this.#sampler?.hasSamples) {
            return null
        }

        this.#cancelCurrentFrame()
        this.#progress = clamp(Number(progress) || 0, 0, 1)
        this.#running = true
        this.#paused = false
        if (!continueTimeline) this.#pauseDuration = 0
        this.#pausedAt = 0
        this.#lastGlobalUpdate = 0
        const startsAtJourneyEndpoint = this.#direction > 0 ? this.#progress === 0 : this.#progress === 1
        const initialElapsed = startsAtJourneyEndpoint ? 0 : this.#elapsedFromProgress(this.#progress)
        if (!continueTimeline) {
            this.#startedAt = this.#now() - (this.#videoTimeline?.replayPhase?.startMillis ?? 0) - initialElapsed
        }
        else {
            this.#startedAt -= initialElapsed
        }

        const sample = this.currentSample()
        this.#syncStore(sample, {force: true})
        this.#emit(REPLAY_EVENT_START, sample)
        this.#emit(REPLAY_EVENT_UPDATE, sample)
        this.#schedule()
        return sample
    }

    pause = () => {
        if (!this.#running || this.#paused) {
            return this.currentSample()
        }

        this.#paused = true
        this.#pausedAt = this.#now()
        this.#cancelCurrentFrame()
        const sample = this.currentSample()
        if (this.#clip) {
            this.#syncClipTransport()
            return sample
        }
        this.#syncStore(sample, {force: true})
        this.#emit(REPLAY_EVENT_PAUSE, sample)
        return sample
    }

    resume = () => {
        if (!this.#running) {
            return this.start({progress: this.#progress})
        }
        if (!this.#paused) {
            return this.currentSample()
        }

        this.#pauseDuration += this.#now() - this.#pausedAt
        this.#pausedAt = 0
        this.#paused = false
        const sample = this.currentSample()
        if (this.#clip) {
            this.#syncClipTransport()
            this.#schedule()
            return sample
        }
        this.#syncStore(sample, {force: true})
        this.#emit(REPLAY_EVENT_RESUME, sample)
        this.#schedule()
        return sample
    }

    stop = ({emit = true, clearProgress = false} = {}) => {
        if (!this.#running && !this.#paused) {
            return this.currentSample()
        }

        this.cancelClipPhase()
        this.#cancelCurrentFrame()
        this.#running = false
        this.#paused = false
        this.#pausedAt = 0
        if (clearProgress) {
            this.#progress = this.#direction > 0 ? 0 : 1
        }
        const sample = this.currentSample()
        this.#syncStore(sample, {force: true})
        if (emit) {
            this.#emit(REPLAY_EVENT_STOP, sample)
        }
        return sample
    }

    seek = (progress, resolvedSample = undefined, {publish = true} = {}) => {
        this.#progress = clamp(Number(progress) || 0, 0, 1)
        if (this.#running && !this.#paused) {
            this.#startedAt = this.#now() - (this.#videoTimeline?.replayPhase?.startMillis ?? 0)
                - this.#elapsedFromProgress(this.#progress) - this.#pauseDuration
        }
        const sample = resolvedSample === undefined ? this.currentSample() : resolvedSample
        if (!publish) return sample
        this.#syncStore(sample, {force: true})
        this.#emit(REPLAY_EVENT_UPDATE, sample, 'scrub')
        return sample
    }

    #elapsedFromProgress = progress => {
        const playbackProgress = this.#direction > 0 ? progress : 1 - progress
        const startPOIPauseMillis = Number(this.#videoTimeline?.endpointPOIPauseMillis?.start) || 0
        return startPOIPauseMillis + replayPlaybackTimeAtRouteTime(
            this.#playbackProfile,
            clamp(playbackProgress, 0, 1) * this.#duration * MILLIS,
        )
    }

    /** Absolute video time, including the intro and excluding user pauses. */
    #timelineTime = () => Math.max(0, (this.#paused ? this.#pausedAt : this.#now())
        - this.#startedAt - this.#pauseDuration)

    #activePlaybackElapsedMillis = () => this.#running
        ? Math.max(0, this.#timelineTime() - (this.#videoTimeline?.replayPhase?.startMillis ?? 0))
        : this.#elapsedFromProgress(this.#progress)

    #schedule = () => {
        if (!this.#running || this.#paused) {
            return
        }

        this.#frame = this.#requestFrame?.(this.#tick)
    }

    #cancelCurrentFrame = () => {
        if (this.#frame !== null && this.#frame !== undefined) {
            this.#cancelFrame?.(this.#frame)
        }
        this.#frame = null
    }

    #tick = () => {
        if (!this.#running || this.#paused) {
            this.#frame = null
            return
        }

        if (this.#clip) {
            const clip = this.#clip
            const {startMillis, durationMillis} = clip.phase
            const time = this.#timelineTime()
            const localMillis = clamp(time - startMillis, 0, durationMillis)
            try {
                const active = clip.render({
                    frameTimeMs: startMillis + localMillis,
                    localMillis,
                    localProgress: durationMillis ? localMillis / durationMillis : 1,
                })
                if (this.#clip !== clip) return
                if (active !== false && localMillis < durationMillis) {
                    this.#syncClipTransport()
                    this.#schedule()
                    return
                }
                clip.resolve(active !== false)
            }
            catch (error) {
                clip.reject(error)
            }
            this.#clip = null
            this.#running = false
            this.#frame = null
            this.#syncClipTransport()
            return
        }

        try {
            const elapsed = this.#activePlaybackElapsedMillis()
            const startPOIPauseMillis = Number(this.#videoTimeline?.endpointPOIPauseMillis?.start) || 0
            const endPOIPauseMillis = Number(this.#videoTimeline?.endpointPOIPauseMillis?.end) || 0
            const routeDurationMillis = this.#playbackProfile?.playbackDurationMillis ?? this.#duration * MILLIS
            const reachedEnd = elapsed >= startPOIPauseMillis + routeDurationMillis + endPOIPauseMillis

            const routeStart = this.#videoTimeline?.replayPhase?.startMillis ?? 0
            this.#progress = this.videoFramePhaseAtTime(routeStart + elapsed).progress
            const sample = this.currentSample()
            this.#syncStore(sample, {playbackElapsedMillis: elapsed})
            this.#emit(REPLAY_EVENT_UPDATE, sample)
            globalThis.lgs?.scene?.requestRender?.()

            if (reachedEnd) {
                if (this.#loop) {
                    this.#startedAt = this.#now() - (this.#videoTimeline?.replayPhase?.startMillis ?? 0)
                    this.#pauseDuration = 0
                    this.#progress = this.#direction > 0 ? 0 : 1
                    this.#schedule()
                    return
                }

                this.#running = false
                this.#paused = false
                this.#frame = null
                this.#syncStore(sample, {force: true, playbackElapsedMillis: elapsed})
                this.#emit(REPLAY_EVENT_END, sample)
                return
            }
        }
        catch (error) {
        }

        this.#schedule()
    }

    /** Build one frame detail with its playback or explicit scrub source. */
    #eventDetail = (sample, source = 'replay-clock') => {
        const runtimeFrame = globalThis.lgs?.stores?.replay?.dynamicFrameState ?? null
        const playbackElapsedMillis = this.#activePlaybackElapsedMillis()
        const routeElapsedMillis = Math.max(
            0,
            playbackElapsedMillis - (Number(this.#videoTimeline?.endpointPOIPauseMillis?.start) || 0),
        )
        const poiCameraFreeze = source !== 'scrub'
            && playbackElapsedMillis >= (Number(this.#videoTimeline?.endpointPOIPauseMillis?.start) || 0)
            && isReplayPOICrawlAtPlaybackTime(
                this.#playbackProfile,
                routeElapsedMillis,
            )
        const logicalFrame = createJourneyReplayLogicalFrame({
            sample,
            progress:        this.#progress,
            durationMillis:  runtimeFrame?.durationMillis ?? this.#duration * MILLIS,
            frameTimeMs:     runtimeFrame?.frameTimeMs,
            frameIntervalMs: runtimeFrame?.frameIntervalMs,
            poiCameraFreeze,
            phase:           runtimeFrame?.phase,
            source,
        })

        return {
            controller:      this,
            sampler:         this.#sampler,
            sample,
            progress:        this.#progress,
            duration:        this.#duration,
            direction:       this.#direction,
            loop:            this.#loop,
            running:         this.#running,
            paused:          this.#paused,
            frameTimeMs:     logicalFrame.frameTimeMs,
            frameIntervalMs: logicalFrame.frameIntervalMs,
            logicalFrame,
            poiCameraFreeze,
            source,
        }
    }

    /** Publish one canonical clock event and preserve explicit seek intent. */
    #emit = (event, sample, source = 'replay-clock') => {
        const detail = this.#eventDetail(sample, source)
        this.#listeners.get(event)?.forEach(callback => {
            try {
                callback(detail)
            }
            catch (error) {
            }
        })
        if (!this.#shouldEmitGlobalEvent(event)) {
            return
        }

        try {
            globalThis.lgs?.events?.emit?.(event, detail)
        }
        catch (error) {
        }
    }

    #shouldEmitGlobalEvent = event => {
        if (event !== REPLAY_EVENT_UPDATE || !this.#running || this.#paused) {
            return true
        }

        const now = this.#now()
        if (now - this.#lastGlobalUpdate < this.#globalUpdateInterval) {
            return false
        }

        this.#lastGlobalUpdate = now
        return true
    }

    #syncStore = (sample, {force = false, playbackElapsedMillis = null} = {}) => {
        const store = globalThis.lgs?.stores?.replay
        if (!store) {
            return
        }

        const frameNow = this.#now()
        this.#dynamicFrameId += 1
        const playbackProgress = this.#direction < 0 ? 1 - this.#progress : this.#progress
        const replayPhase = this.#videoTimeline?.replayPhase ?? null
        const replayElapsedMillis = replayPlaybackTimeAtRouteTime(
            this.#playbackProfile,
            clamp(playbackProgress, 0, 1) * this.#duration * MILLIS,
        )
        const activePlaybackElapsedMillis = Number.isFinite(playbackElapsedMillis)
            ? Math.max(0, playbackElapsedMillis)
            : this.#activePlaybackElapsedMillis()
        const phaseElapsedMillis = this.#running || Number.isFinite(playbackElapsedMillis)
            ? activePlaybackElapsedMillis
            : (Number(this.#videoTimeline?.endpointPOIPauseMillis?.start) || 0) + replayElapsedMillis
        const frameTimeMs = Math.min(
            replayPhase?.endMillis ?? this.#duration * MILLIS,
            (replayPhase?.startMillis ?? 0) + phaseElapsedMillis,
        )
        const resolvedPhase = this.videoFramePhaseAtTime(frameTimeMs)
        const phase = {
            ...resolvedPhase,
            progress: this.#progress,
        }
        const frameIntervalMillis = this.#videoTimeline?.frameIntervalMs ?? (MILLIS / 30)
        const replayFrameIndex = phase.replayFrameIndex
        const replayFrameCount = phase.replayFrameCount
        const frameIndex = phase.frameIndex ?? 0
        const frameCount = phase.frameCount ?? 1
        const logicalElapsedMillis = phase.frameTimeMs ?? frameTimeMs
        const logicalDurationMillis = this.#videoTimeline?.durationMillis
                                      ?? (sample?.journeyDurationMillis ?? this.#sampler?.durationMillis ?? null)
        const deferredRenderContract = store.deferredExportPlan?.renderContract
                                      ?? store.deferredExportPlan?.runtime?.context?.renderContract
                                      ?? null
        const frameIntent = this.#frameResolver?.resolveFrameSync({
            frame: {
                index: frameIndex,
                frameCount,
                frameTimeMs: phase.frameTimeMs ?? frameTimeMs,
                frameIntervalMs: frameIntervalMillis,
                progress: this.#progress,
                isFirst: frameIndex === 0,
                isLast: frameIndex === frameCount - 1,
            },
            phase,
            sample,
            renderMode: 'interactive',
            source: 'controller',
            resolved: false,
            renderSpec: deferredRenderContract?.renderSpec
                        ?? store.deferredExportPlan?.renderSpec
                        ?? undefined,
            visibleOverlayIds: deferredRenderContract?.visibleOverlayIds
                               ?? store.deferredExportPlan?.runtime?.context?.visibleOverlayIds
                               ?? undefined,
        }) ?? null
        // Shared interactive tick for replay-driven widgets.
        store.liveSample = sample
        store.dynamicStatsTick = logicalElapsedMillis
        store.replayFramePhase = phase
        if (store.deferredExportPlan?.runtime?.status !== 'exporting') {
            publishReplayTimelineTime({
                replay: store,
                timeMillis: phase.frameTimeMs ?? frameTimeMs,
            })
        }
        const initialCameraState = globalThis.__?.ui?.replay?.replayEntryCameraState
                                   ?? deferredRenderContract?.initialCameraState
                                   ?? null
        store.dynamicFrameState = buildReplayFrameState({
            active:          this.#running || this.#paused,
            playing:         this.#running && !this.#paused,
            paused:          this.#paused,
            index:           frameIndex,
            progress:        this.#progress,
            direction:       this.#direction,
            sample,
            elapsedMillis:   logicalElapsedMillis,
            durationMillis:  logicalDurationMillis,
            frameId:         this.#dynamicFrameId,
            frameCount,
            frameTimeMs:      phase.frameTimeMs ?? frameTimeMs,
            frameIntervalMs: frameIntervalMillis,
            replayFrameIndex,
            replayFrameCount,
            phase,
            source:          'controller',
            updatedAt:       frameNow,
            renderMode:      'interactive',
            trackPath:       deferredRenderContract?.trackPath ?? null,
            initialCameraState,
            renderSpec:      deferredRenderContract?.renderSpec
                             ?? store.deferredExportPlan?.renderSpec
                             ?? null,
            visibleOverlayIds: deferredRenderContract?.visibleOverlayIds
                               ?? store.deferredExportPlan?.runtime?.context?.visibleOverlayIds
                               ?? [],
            frameIntent,
        })

        const now = this.#now()
        if (!force && now - this.#lastStoreSync < this.#storeSyncInterval) {
            return
        }
        this.#lastStoreSync = now

        store.active = this.#running || this.#paused
        store.playing = this.#running && !this.#paused
        store.paused = this.#paused
        store.progress = this.#progress
        store.elapsedMillis = phase.frameTimeMs ?? frameTimeMs
        store.durationMillis = this.#videoTimeline?.durationMillis
                               ?? sample?.journeyDurationMillis
                               ?? this.#sampler?.durationMillis
        store.sample = sample
        store.duration = this.#duration
        store.direction = this.#direction
        store.loop = this.#loop
        store.totalDistance = this.#sampler?.totalDistance ?? 0
    }
}
