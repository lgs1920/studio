/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: VideoRecordingScreenArea.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-09-30
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { VideoSettingsInfo }                                    from '@Components/MainUI/video/VideoSettingsInfo'
import { CropOverlay }                                          from '@Components/ToolsUI/cropper/CropOverlay'
import { DefinedCropZone }       from '@Components/ToolsUI/cropper/widgets/DefinedCropZone'
import {
    CROP_TOOLS_WIDGETS, VIDEO_CROP_ZONE,
    VIDEO_TOOLS_WIDGETS, WIDGET_MOUNT_TIMEOUT,
} from '@Core/constants'
import {
    buildReplayVideoComposerOverlays,
    flushReplayVideoOverlayCanvases,
    isReplayVideoWidgetReady,
}                                                                  from '@Core/ui/replay/ReplayVideoOverlayComposer'
import { buildReplayVideoRenderSpec } from '@Core/ui/replay/ReplayVideoRenderSpec'
import { getReplayVideoWidgetKeys } from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {
    REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
    REPLAY_DEFERRED_EXPORT_READY_EVENT,
    stopReplayRecordingMonitor,
} from '@Core/ui/replay/ReplayRecordingMonitor'
import {
    exportReplayDeferredDryRun,
    exportReplayDeferredMp4,
} from '@Core/ui/replay/ReplayDeferredExporter'
import { CanvasOverlayComposer } from '@Core/ui/screen-media-recorder/composer/CanvasOverlayComposer'
import {REPLAY_DRY_RUN_PROFILE, REPLAY_VIDEO_FPS, REPLAY_VIDEO_QUALITY} from '@Core/ui/replay/ReplayVideoSettings'
import { WidgetMountErrorDialog } from '@Components/MainUI/video/WidgetMountErrorDialog'
import {
    cancelVideoRecording, prepareVideoCaptureUi, restoreVideoCaptureUi,
} from '@Components/MainUI/video/videoEditingCleanup'
import {
    finishReplayRecordingTrace,
    traceReplayRecordingStage,
} from '@Core/ui/replay/ReplayVideoTraceDebug'
import {
    finishReplaySceneTransition,
    updateReplaySceneTransitionStep,
} from '@Core/ui/replay/ReplaySceneTransition'
import { UIToast }                                              from '@Utils/UIToast'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { useSnapshot }           from 'valtio'

/** Read the active Record startup transition owned by the current Replay scene. */
const getReplayRecordingTransitionRevision = () => {
    const transition = globalThis.lgs?.stores?.ui?.video?.replaySceneTransition
    return transition?.active === true && transition.phase === 'recording'
        ? transition.revision
        : null
}

export const VideoRecordingScreenArea = memo(() => {
    const $video = lgs.stores.ui.video
    const video = useSnapshot($video)
    const _cropZone = useRef(null)
    const _pendingFinish = useRef(null)
    const _recordingStartToken = useRef(0)
    const _recordingAbortController = useRef(null)
    const _mediaHandoffToken = useRef(0)
    const _escapeCancellationRequested = useRef(false)
    const [mountTimeoutOpen, setMountTimeoutOpen] = useState(false)
    const [mountTimeoutError, setMountTimeoutError] = useState({missing: [], timeoutMs: WIDGET_MOUNT_TIMEOUT})
    const [mountTimeoutAction, setMountTimeoutAction] = useState('record')

    /**
     * Abort active work and invalidate pending completion updates before cancellation or screen teardown.
     * @returns {void} Nothing.
     */
    const invalidateRecording = useCallback(() => {
        _recordingStartToken.current += 1
        _recordingAbortController.current?.abort()
    }, [])

    useEffect(() => () => {
        if (_mediaHandoffToken.current !== _recordingStartToken.current) {
            invalidateRecording()
        }
    }, [invalidateRecording])

    /**
     * Cancel the active browser recording and restore Replay preparation.
     * @returns {void} Nothing.
     */
    const handleCancelRecording = useCallback((event) => {
        void cancelVideoRecording({
            invalidateRecording,
            returnToPreparation: event?.detail?.returnToPreparation === true,
        }).finally(stopReplayRecordingMonitor)
    }, [invalidateRecording])

    /**
     * Cancel an active MP4 export and leave Replay on Escape.
     * @param {KeyboardEvent} event - Keyboard event from the active recording window.
     * @returns {void} Nothing.
     */
    const handleRecordingEscape = useCallback((event) => {
        const currentVideo = globalThis.lgs?.stores?.ui?.video
        const recordingActive = currentVideo?.preRecording === true
            || currentVideo?.exporting === true
            || currentVideo?.finalizing === true
        if (event.key !== 'Escape'
            || event.defaultPrevented
            || !recordingActive
            || currentVideo?.dryRun === true
            || currentVideo?.snapshot === true
            || _escapeCancellationRequested.current) {
            return
        }

        _escapeCancellationRequested.current = true
        event.preventDefault()
        event.stopPropagation()
        globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, {
            detail: {returnToPreparation: false},
        }))
    }, [])

    useEffect(() => {
        globalThis.window?.addEventListener('keydown', handleRecordingEscape, true)
        return () => globalThis.window?.removeEventListener('keydown', handleRecordingEscape, true)
    }, [handleRecordingEscape])

    useEffect(() => {
        globalThis.window?.addEventListener(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, handleCancelRecording)
        return () => globalThis.window?.removeEventListener(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, handleCancelRecording)
    }, [handleCancelRecording])

    const updateJourneyReplayVideoCropRect = useCallback((cropRect = null) => {
        const replayStore = lgs.stores?.replay
        if (!replayStore) {
            return
        }

        replayStore.videoCropRect = cropRect
            && Number.isFinite(cropRect.left)
            && Number.isFinite(cropRect.top)
            && Number.isFinite(cropRect.width)
            && Number.isFinite(cropRect.height)
            && cropRect.width > 0
            && cropRect.height > 0
            ? {...cropRect}
            : null
    }, [])

    const readCrop = useCallback(() => {
        const config = __.ui.widgetManager.getWidgetConfig(VIDEO_CROP_ZONE)
        return config?.cropDimensions
               ? {...config.cropDimensions}
               : {left: 0, top: 0, width: 0, height: 0}
    }, [])

    const [crop, setCrop] = useState(() => readCrop())

    const syncVideoCropFrame = useCallback(async (phase = 'sync', persist = false) => {
        await __.ui.widgetManager.syncCropDimensionsFromElement(VIDEO_CROP_ZONE, persist, phase)
        const config = __.ui.widgetManager.getWidgetConfig(VIDEO_CROP_ZONE)
        if (!config?.cropDimensions) {
            updateJourneyReplayVideoCropRect(null)
            return null
        }
        setCrop({...config.cropDimensions})
        updateJourneyReplayVideoCropRect(config.cropDimensions)
        return config
    }, [updateJourneyReplayVideoCropRect])

    useEffect(() => {
        const syncCrop = () => {
            const next = readCrop()
            updateJourneyReplayVideoCropRect(next)
            setCrop(current => (
                                   current.left === next.left &&
                                   current.top === next.top &&
                                   current.width === next.width &&
                                   current.height === next.height
                               ) ? current : next)
        }

        syncCrop()

        const handleCropUpdate = (event) => {
            if (!event?.detail || event.detail.id === VIDEO_CROP_ZONE) {
                syncCrop()
            }
        }

        document.addEventListener('onCropUpdate', handleCropUpdate)
        return () => document.removeEventListener('onCropUpdate', handleCropUpdate)
    }, [readCrop, updateJourneyReplayVideoCropRect])

    const isValidCrop = Number.isFinite(crop.left) && crop.width > 0

    const isJourneyReplaySyncRequested = useCallback(() => (
        lgs.stores.replay.recordingSync === true
        || lgs.settings?.ui?.replay?.recordingSync === true
        || lgs.stores.replay.basicPreparationActive === true
    ), [])

    /** Export a recording and hand its media to the dialog only while this start still owns the screen. */
    const exportJourneyReplayFrameByFrame = useCallback(async ({
        renderSpec,
        startToken,
        mediaHandoffRevision,
        sceneTransitionRevision = null,
    }) => {
        updateReplaySceneTransitionStep(sceneTransitionRevision, 'Preparing Replay export…')
        const abortController = new AbortController()
        _recordingAbortController.current = abortController
        /** The attempt can still own the screen while an exporter reports an unexpected abort. */
        const ownsRecordingAttempt = () => startToken === _recordingStartToken.current
            && mediaHandoffRevision === $video.mediaHandoffRevision
        /** Only the live recording may publish a completed media result. */
        const isCurrentRecording = () => ownsRecordingAttempt() && !abortController.signal.aborted
        const dryRun = $video.dryRun === true
        const recordingDate = new Date()
        const journeyTitle = lgs.theJourney?.title?.trim() || ''
        const mediaMetadata = dryRun ? null : {
            status: 'ready',
            artist: lgs.servers.studio.name,
            date: recordingDate,
            album: 'Your Adventures',
            genre: 'Adventures Replay',
            publisher: 'LGS1920 Studio',
            encodedBy: 'Mediabunny',
            ...(journeyTitle ? {title: journeyTitle, description: journeyTitle} : {}),
        }

        /**
         * Publish the encoded file and release the capture overlay before scene cleanup.
         * @param {Object} result - Completed deferred export result.
         * @returns {boolean} Whether the result was handed to the dialog.
         */
        const handoffCompletedVideo = result => {
            if (!isCurrentRecording() || dryRun) {
                return false
            }

            if (!(result?.blob instanceof Blob) || result.blob.size <= 0) {
                throw new Error('Replay export did not produce a video file.')
            }

            const dimensions = result.plan?.dimensions ?? renderSpec.dimensions
            const renderedFrames = Array.isArray(result.frames) ? result.frames : []
            const lastRenderedFrame = renderedFrames.at(-1)
            const recordedDurationMillis = lastRenderedFrame
                                          ? lastRenderedFrame.frameTimeMs + lastRenderedFrame.frameIntervalMs
                                          : result.plan?.outputDurationMillis ?? result.plan?.videoTimeline?.durationMillis ?? 0
            globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_DEFERRED_EXPORT_READY_EVENT, {
                detail: {
                    mediaHandoffRevision,
                    blob: result.blob,
                    filename: result.filename,
                    mediaData: {
                        size: result.blob.size,
                        duration: recordedDurationMillis,
                        fps: result.plan?.videoTimeline?.fps ?? renderSpec.fps,
                        averageFps: result.plan?.videoTimeline?.fps ?? renderSpec.fps,
                        dimensions,
                        quality: REPLAY_VIDEO_QUALITY[$video.quality] ?? {name: 'Replay export'},
                        ratio: {label: `${dimensions.width}×${dimensions.height}`},
                        metadata: mediaMetadata,
                        mimeType: result.blob.type || 'video/mp4',
                        extension: 'mp4',
                        frameCount: result.frameCount ?? renderedFrames.length,
                    },
                },
            }))
            // Mark ownership before the Valtio update can unmount this screen.
            _mediaHandoffToken.current = startToken
            Object.assign($video, {
                preRecording: false,
                exporting: false,
                finalizing: false,
                paused: false,
                editing: true,
                dryRun: false,
            })
            restoreVideoCaptureUi()
            stopReplayRecordingMonitor()
            return true
        }

        /**
         * Release the capture overlay as soon as the exporter reports a terminal failure.
         * @param {Error} error - Terminal export error.
         * @returns {boolean} Whether this recording still owns the capture UI.
         */
        const releaseCaptureUiAfterFailure = error => {
            if (!ownsRecordingAttempt()) {
                return false
            }

            finishReplaySceneTransition(sceneTransitionRevision, {force: true})
            finishReplayRecordingTrace({
                status: 'export-failed-before-first-frame',
                errorName: error?.name ?? null,
                errorMessage: error?.message ?? String(error),
            })
            // Mark ownership before the Valtio update can unmount this screen.
            _mediaHandoffToken.current = startToken
            Object.assign($video, {
                preRecording: false,
                exporting: false,
                finalizing: false,
                paused: false,
                editing: false,
                dryRun: false,
            })
            restoreVideoCaptureUi()
            stopReplayRecordingMonitor()
            return true
        }

        Object.assign($video, {
            preRecording: false,
            exporting:  true,
            finalizing:   false,
            paused:       false,
            editing:      false,
        })

        let dryRunCompleted = false
        try {
            const exportOptions = {
                replay:       lgs.stores.replay,
                journey:      lgs.theJourney,
                controller:   __.ui.replay?.controller,
                replayMode:   __.ui.replay,
                fps:          renderSpec.fps,
                dimensions:   renderSpec.dimensions,
                captureMode:  'deferred-master',
                sourceCanvas: lgs.canvas,
                renderHostMode: renderSpec.renderHostMode ?? 'visible',
                signal:       abortController.signal,
                abortController,
                mediaMetadata,
                onVideoReady: dryRun ? null : handoffCompletedVideo,
                onExportFailure: releaseCaptureUiAfterFailure,
            }
            const exportPromise = dryRun
                ? exportReplayDeferredDryRun(exportOptions)
                : exportReplayDeferredMp4({
                    ...exportOptions,
                    filename: `${journeyTitle || lgs.theJourney?.slug || 'replay'}.mp4`,
                })
            const exportRuntime = lgs.stores.replay.deferredExportPlan?.runtime
            if (exportRuntime) {
                exportRuntime.exportPromise = exportPromise
            }
            const result = await exportPromise
            if (!isCurrentRecording()) {
                return
            }
            if (dryRun) {
                dryRunCompleted = result.frameCount > 0 && result.frameCount === result.manifest?.frameCount
                return
            }

            if (_mediaHandoffToken.current !== startToken) {
                handoffCompletedVideo(result)
            }
        }
        catch (error) {
            finishReplaySceneTransition(sceneTransitionRevision, {force: true})
            finishReplayRecordingTrace({
                status: error?.name === 'AbortError' && !ownsRecordingAttempt()
                    ? 'cancelled-before-first-frame'
                    : 'export-failed-before-first-frame',
                errorName: error?.name ?? null,
                errorMessage: error?.message ?? String(error),
            })
            if (ownsRecordingAttempt()) {
                console.error(
                    '[Replay video] Export failed before showing the error toast:',
                    error,
                    'Widget capture diagnostics:',
                    error?.captureDiagnostics ?? null,
                    'Underlying capture error:',
                    error?.cause ?? null,
                )
                console.trace('[Replay video] Error toast emitted here')
                UIToast.error({
                    caption: dryRun ? 'Replay dry run' : 'Replay video',
                    text: error?.message || (error?.name === 'AbortError'
                        ? 'Replay video export was interrupted.'
                        : 'Replay video could not be generated.'),
                })
            }
        }
        finally {
            if (ownsRecordingAttempt() && _mediaHandoffToken.current !== startToken) {
                Object.assign($video, {
                    preRecording: false,
                    exporting:  false,
                    finalizing:   false,
                    paused:       false,
                    editing:      true,
                    dryRun:       false,
                })
                restoreVideoCaptureUi()
                stopReplayRecordingMonitor({dryRunCompleted})
            }
            if (_recordingAbortController.current === abortController) {
                _recordingAbortController.current = null
            }
            finishReplaySceneTransition(sceneTransitionRevision)
        }
    }, [$video])

    const buildComposerOverlays = useCallback((composer, cropRect, widgetKeys) => {
        buildReplayVideoComposerOverlays({
            composer,
            cropRect,
            widgetKeys: widgetKeys ?? getReplayVideoWidgetKeys(),
            metricsCache: new Map(),
        })
    }, [])

    const flushComposerOverlays = useCallback((widgetKeys = null) => (
        flushReplayVideoOverlayCanvases({widgetKeys: widgetKeys ?? getReplayVideoWidgetKeys()})
    ), [])

    const isWidgetReadyForRecording = useCallback((widgetId) => {
        return isReplayVideoWidgetReady(widgetId)
    }, [])

    /** Replace any pending recording start before preparing the current capture dimensions. */
    const handleStartRecording = useCallback(async () => {
        invalidateRecording()
        const sceneTransitionRevision = getReplayRecordingTransitionRevision()
        updateReplaySceneTransitionStep(sceneTransitionRevision, 'Synchronizing capture crop…')
        traceReplayRecordingStage('capture-screen-effect-start')
        const startToken = _recordingStartToken.current
        _mediaHandoffToken.current = 0
        // Completed media belongs to the dialog. Only a new capture or explicit cancellation supersedes it.
        const mediaHandoffRevision = ($video.mediaHandoffRevision ?? 0) + 1
        $video.mediaHandoffRevision = mediaHandoffRevision
        /** Check cancellation before applying asynchronous crop results to the shared screen. */
        const ownsSetup = () => startToken === _recordingStartToken.current
            && mediaHandoffRevision === $video.mediaHandoffRevision
        if (!isJourneyReplaySyncRequested()) {
            finishReplaySceneTransition(sceneTransitionRevision, {force: true})
            finishReplayRecordingTrace({status: 'replay-preparation-inactive'})
            Object.assign($video, {preRecording: false, finalizing: false, editing: false})
            UIToast.error({caption: 'Replay video', text: 'Video export requires an active Replay preparation.'})
            return
        }

        try {
            prepareVideoCaptureUi()
            traceReplayRecordingStage('capture-ui-prepared')
            $video.settings = {quality: $video.quality, fps: $video.fps}
            const videoFrame = await syncVideoCropFrame('before-replay-export')
            if (!ownsSetup()) {
                return
            }
            traceReplayRecordingStage('export-crop-synced', {cropAvailable: Boolean(videoFrame)})
            if (!videoFrame) {
                finishReplaySceneTransition(sceneTransitionRevision, {force: true})
                finishReplayRecordingTrace({status: 'export-crop-unavailable'})
                Object.assign($video, {
                    preRecording: false,
                    exporting: false,
                    finalizing: false,
                    editing: true,
                    dryRun: false,
                })
                restoreVideoCaptureUi()
                return
            }

            const renderSpec = buildReplayVideoRenderSpec({
                cropRect: videoFrame.cropDimensions,
                video: $video,
                settings: lgs.settings.ui.video,
                device: __.device,
                sourceCanvas: lgs.canvas,
                ...($video.dryRun ? {
                    fps: REPLAY_DRY_RUN_PROFILE.fps,
                    renderHostMode: REPLAY_DRY_RUN_PROFILE.renderHostMode,
                } : {}),
            })
            traceReplayRecordingStage('render-spec-built', {
                width: renderSpec.dimensions?.width ?? null,
                height: renderSpec.dimensions?.height ?? null,
                fps: renderSpec.fps ?? null,
            })
            updateReplaySceneTransitionStep(sceneTransitionRevision, 'Preparing Replay scene…')
            traceReplayRecordingStage('deferred-export-invoked')
            void exportJourneyReplayFrameByFrame({
                renderSpec,
                startToken,
                mediaHandoffRevision,
                sceneTransitionRevision,
            })
        }
        catch (error) {
            if (!ownsSetup()) {
                return
            }
            finishReplaySceneTransition(sceneTransitionRevision, {force: true})
            finishReplayRecordingTrace({
                status: error?.name === 'AbortError'
                    ? 'cancelled-before-first-frame'
                    : 'export-setup-failed-before-first-frame',
                errorName: error?.name ?? null,
                errorMessage: error?.message ?? String(error),
            })
            Object.assign($video, {preRecording: false, exporting: false, finalizing: false, editing: true, dryRun: false})
            restoreVideoCaptureUi()
            UIToast.error({caption: 'Replay video', text: error?.message ?? 'Replay video could not be started.'})
        }
    }, [$video, exportJourneyReplayFrameByFrame, invalidateRecording, isJourneyReplaySyncRequested, syncVideoCropFrame])

    const handlePhotoSnapshot = useCallback(async () => {
        prepareVideoCaptureUi()
        const videoFrame = await syncVideoCropFrame('before-snapshot')
        if (!videoFrame) {
            Object.assign($video, {snapshot: false, finalizing: false})
            return
        }
        const selectedFps = REPLAY_VIDEO_FPS[$video.fps]
        const {top: y, left: x, width, height} = videoFrame.cropDimensions
        let composer = null

        try {
            composer = new CanvasOverlayComposer(lgs.canvas, {
                clip:             {x, y, width, height}, width, height,
                fps: selectedFps,
                flushWebGLBuffer: () => lgs.scene.render(),
            })
            await flushComposerOverlays()
            buildComposerOverlays(composer, videoFrame.cropDimensions)
            await composer.renderFrame({waitForNextFrame: true})
            await __.mediaCapture.captureScreenshot(composer.getCanvas(), {
                ratio: videoFrame.ratio,
                metadata: {
                    artist: lgs.servers.studio.name,
                    date: new Date(),
                    album: 'Your Adventures',
                },
            })
            Object.assign($video, {snapshot: false, finalizing: false})
        }
        catch (e) {
            Object.assign($video, {snapshot: false, finalizing: false})
            UIToast.error({text: e.message})
        }
        finally {
            composer?.dispose()
        }
    }, [$video, buildComposerOverlays, flushComposerOverlays, syncVideoCropFrame])

    const waitingForAllWidgets = useCallback((widgets, onReady) => {
        if (!widgets?.length) {
            return () => {
            }
        }
        let timeoutId = null
        let stopped = false
        let attempts = 0
        const MAX_READY_CHECKS = 60
        const notifyIfReady = () => {
            if (stopped) {
                return true
            }
            if (widgets.every(isWidgetReadyForRecording)) {
                onReady?.(widgets)
                return true
            }
            return false
        }
        const observer = new MutationObserver(() => {
            if (notifyIfReady()) {
                observer.disconnect()
                clearTimeout(timeoutId)
            }
        })
        const checkLater = () => {
            if (stopped || attempts >= MAX_READY_CHECKS || notifyIfReady()) {
                observer.disconnect()
                return
            }
            attempts += 1
            timeoutId = setTimeout(checkLater, 100)
        }

        observer.observe(document.body, {childList: true, subtree: true})
        if (!notifyIfReady()) {
            timeoutId = setTimeout(checkLater, 100)
        }

        return () => {
            stopped = true
            observer.disconnect()
            clearTimeout(timeoutId)
        }
    }, [isWidgetReadyForRecording])

    useEffect(() => {
        // The exporter prepares and waits for the actual timeline instances after crop sync.
        // Waiting here first can block that sync on an obsolete preview cache entry.
        if ($video.preRecording) {
            void handleStartRecording()
            return
        }
        if (!$video.snapshot) {
            return
        }
        const keys = getReplayVideoWidgetKeys()
        if (!keys.length) {
            void handlePhotoSnapshot()
            return
        }
        let done = false
        const finish = async () => {
            if (done) {
                return
            }
            done = true
            await handlePhotoSnapshot()
        }
        const cleanup = waitingForAllWidgets(keys, finish)
        const tid = setTimeout(() => {
            if (done) {
                return
            }
            const missing = keys.filter(k => !isWidgetReadyForRecording(k))
            _pendingFinish.current = finish
            const action = 'snapshot'
            setMountTimeoutError({missing, timeoutMs: WIDGET_MOUNT_TIMEOUT})
            setMountTimeoutAction(action)
            setMountTimeoutOpen(true)
            window.dispatchEvent(new CustomEvent('widget-mount-timeout', {
                detail: {
                    missing,
                    action,
                },
            }))
        }, WIDGET_MOUNT_TIMEOUT)

        return () => {
            cleanup?.()
            clearTimeout(tid)
            if (_pendingFinish.current === finish) {
                _pendingFinish.current = null
            }
        }
    }, [$video, handleStartRecording, handlePhotoSnapshot, video.preRecording, video.snapshot, isWidgetReadyForRecording, waitingForAllWidgets])

    useEffect(() => {
        __.ui.widgetManager.windowResizing = false

        return () => {
            __.ui.widgetManager.disposeByGroup(VIDEO_TOOLS_WIDGETS, false)
            __.ui.widgetManager.disposeByGroup(CROP_TOOLS_WIDGETS, true)
            updateJourneyReplayVideoCropRect(null)
            __.ui.widgetManager.windowResizing = true
        }
    }, [updateJourneyReplayVideoCropRect])

    if (!isValidCrop) {
        return null
    }

    const synchronizedRecording = video.exporting
                                  && (lgs.stores.replay.recordingSync === true
                                      || lgs.stores.replay.basicPreparationActive === true)

    return (
        <>
            <CropOverlay
                crop={crop}
                blockOutsideCrop={synchronizedRecording}
                style={{clipPath: `polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% ${crop.top}px, ${crop.left}px ${crop.top}px, ${crop.left}px ${crop.top + crop.height}px, ${crop.left + crop.width}px ${crop.top + crop.height}px, ${crop.left + crop.width}px ${crop.top}px, 0% ${crop.top}px)`}}/>
            <WidgetMountErrorDialog open={mountTimeoutOpen} error={mountTimeoutError} action={mountTimeoutAction}
                                    onConfirm={() => {
                                        setMountTimeoutOpen(false)
                                        const finish = _pendingFinish.current
                                        _pendingFinish.current = null
                                        finish?.()
                                    }} onCancel={() => {
                finishReplaySceneTransition(getReplayRecordingTransitionRevision(), {force: true})
                setMountTimeoutOpen(false)
                _pendingFinish.current = null
                $video.preRecording = false
                $video.finalizing = false
                $video.editing = true
                $video.dryRun = false
            }}/>
            <DefinedCropZone className="lgs-on-map-theme-vars" context={$video.cropper} infoComponent={<VideoSettingsInfo/>} ref={_cropZone}/>
        </>
    )
})

VideoRecordingScreenArea.displayName = 'VideoRecordingScreenArea'
