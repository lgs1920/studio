/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayRecordingMonitorWidget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-24
 * Last modified: 2026-12-19
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Widget} from '@Components/MainUI/widgets/Widget'
import {applyPOIDuotoneIconStyles} from '@Components/MainUI/MapPOI/duotoneIconUtils'
import '@Components/MainUI/video/style.css'
import {captureReplayCropSnapshot} from '@Core/ui/ReplayCropSnapshot'
import {
    REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
    connectReplayRecordingMonitorPreview,
    getReplayRecordingMonitorSnapshot,
    stopReplayRecordingMonitor,
    subscribeReplayRecordingMonitor,
    updateReplayRecordingMonitor,
} from '@Core/ui/replay/ReplayRecordingMonitor'
import {isDocumentPictureInPictureSupported} from '@Core/ui/widget-manager/WidgetWindowManager'
import {LGS_TOOLBAR, REPLAY_RECORDING_MONITOR_WIDGET_ID} from '@Core/constants'
import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'
import {WaButton, WaCallout, WaDetails, WaDialog, WaIcon, WaProgressBar, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {createPortal} from 'react-dom'
import {useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react'
import './replay-recording-monitor.css'

const MONITOR_WIDGET_POSITION_KEY = 'replay-recording-monitor-window-v5'
const MONITOR_WIDGET_Z_INDEX = 11800
const RECORDING_PICTURE_IN_PICTURE_WIDTH = 480
const RECORDING_PICTURE_IN_PICTURE_HEIGHT = 400
const RECORDING_EXTERNAL_WINDOW_BOOTSTRAP_URL = import.meta.env.DEV
    ? `${import.meta.env.BASE_URL}src/external-window-bootstrap.js`
    : `${import.meta.env.BASE_URL}assets/js/external-window-bootstrap.js`
const RECORDING_EXTERNAL_WINDOW_PRELOAD_ATTRIBUTE = 'data-replay-recording-pip-preload'

/**
 * Warm the external document bootstrap while the recording monitor is visible.
 *
 * @returns {void} Nothing.
 */
const preloadPictureInPictureResources = () => {
    if (typeof document === 'undefined' || !document.head) {
        return
    }
    if (document.head.querySelector(`[${RECORDING_EXTERNAL_WINDOW_PRELOAD_ATTRIBUTE}]`)) {
        return
    }

    const preload = document.createElement('link')
    preload.rel = 'modulepreload'
    preload.href = RECORDING_EXTERNAL_WINDOW_BOOTSTRAP_URL
    preload.setAttribute(RECORDING_EXTERNAL_WINDOW_PRELOAD_ATTRIBUTE, '')
    document.head.appendChild(preload)
}

preloadPictureInPictureResources()

/**
 * Format a duration in milliseconds for compact monitor output.
 *
 * @param {number|null} milliseconds - Duration to format.
 * @returns {string} Formatted duration.
 */
const formatDuration = milliseconds => {
    const totalSeconds = Math.max(0, Math.floor(Number(milliseconds) / 1000 || 0))
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    const minuteLabel = String(minutes).padStart(2, '0')
    const secondLabel = String(seconds).padStart(2, '0')

    return hours > 0
           ? `${String(hours).padStart(2, '0')}:${minuteLabel}:${secondLabel}`
           : `${minuteLabel}:${secondLabel}`
}

/**
 * Format encoded bytes for the compact monitor metrics row.
 *
 * @param {number|null} bytes - Encoded byte count.
 * @returns {string} Formatted byte count.
 */
const formatBytes = bytes => {
    const value = Number(bytes) || 0
    if (value < 1024) {
        return `${value} B`
    }
    if (value < 1024 * 1024) {
        return `${(value / 1024).toFixed(1)} KB`
    }
    return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Prepare a Document Picture-in-Picture document for the recording surface.
 *
 * @param {Window|null} externalWindow - Document Picture-in-Picture window.
 * @returns {HTMLElement|null} External body used by the React portal.
 */
const preparePictureInPictureDocument = externalWindow => {
    const externalDocument = externalWindow?.document
    if (!externalDocument || typeof document === 'undefined') {
        return null
    }

    externalDocument.documentElement.className = document.documentElement.className
    externalDocument.documentElement.style.visibility = 'hidden'
    Object.entries(document.documentElement.dataset).forEach(([key, value]) => {
        externalDocument.documentElement.dataset[key] = value
    })
    externalDocument.title = 'LGS1920 - Recording'
    externalDocument.head.replaceChildren()

    const base = externalDocument.createElement('base')
    base.href = document.baseURI
    externalDocument.head.appendChild(base)

    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach(source => {
        externalDocument.head.appendChild(source.cloneNode(true))
    })

    const bootstrap = externalDocument.createElement('script')
    bootstrap.type = 'module'
    bootstrap.src = RECORDING_EXTERNAL_WINDOW_BOOTSTRAP_URL
    bootstrap.addEventListener('error', () => {
        externalDocument.documentElement.style.visibility = ''
    }, {once: true})
    externalDocument.head.appendChild(bootstrap)

    externalDocument.body.replaceChildren()
    externalDocument.body.className = ''
    externalDocument.body.style.margin = '0'
    externalDocument.body.style.width = '100%'
    externalDocument.body.style.height = '100%'
    externalDocument.body.style.overflow = 'hidden'
    externalDocument.body.style.backgroundColor = 'transparent'
    Object.entries(document.body.dataset).forEach(([key, value]) => {
        externalDocument.body.dataset[key] = value
    })
    return externalDocument.body
}

/**
 * Build a readable action button with the project's icon and tooltip pattern.
 *
 * @param {Object} props - Button properties.
 * @param {string} props.id - Stable DOM id used by the tooltip.
 * @param {string} props.label - Accessible and tooltip label.
 * @param {string} props.icon - Font Awesome icon name.
 * @param {string} [props.library] - Optional icon library name.
 * @param {string} [props.className] - Additional button class names.
 * @returns {JSX.Element} Icon-only button.
 */
const MonitorIconButton = ({id, label, tooltipLabel = label, icon, library, className = '', ...buttonProps}) => (
    <span className="replay-recording-monitor-button-wrapper lgs-widget-no-drag">
        <WaTooltip for={id}>{tooltipLabel}</WaTooltip>
        <WaButton
            id={id}
            className={`replay-recording-monitor-icon-button lgs-widget-no-drag${className ? ` ${className}` : ''}`}
            size="s"
            aria-label={label}
            {...buttonProps}
        >
            <WaIcon {...(library ? {library} : {})} name={icon} variant="regular" label={label}/>
        </WaButton>
    </span>
)

/**
 * Display recording progress with the current percentage inside the bar.
 *
 * @param {Object} props - Progress properties.
 * @param {number} props.percentage - Rounded progress percentage.
 * @returns {JSX.Element} Web Awesome progress bar.
 */
const ReplayRecordingProgress = ({percentage, label = 'Recording progress'}) => (
    <WaProgressBar
        className="replay-recording-progress"
        value={percentage}
        label={`${label}: ${percentage}%`}
    >
        {percentage}%
    </WaProgressBar>
)

/**
 * Display normal Replay transport or the latest composed interactive/export frame in a
 * host-managed widget outside the captured video widget board.
 *
 * @param {Object} props - Monitor properties.
 * @param {Object} props.snapshot - External monitor snapshot.
 * @returns {JSX.Element|null} Monitor widget content.
 */
const ReplayRecordingMonitorSurface = ({snapshot}) => {
    const rawMetricTooltipId = useId()
    const metricTooltipIdPrefix = `replay-recording-metric-${rawMetricTooltipId.replace(/:/g, '')}`
    const _previewCleanup = useRef(null)
    const _pictureInPictureWindow = useRef(null)
    const _pictureInPictureCleanup = useRef(null)
    const _cancellationRequested = useRef(false)
    const _pauseDialogPrimaryButton = useRef(null)
    const [pictureInPictureWindow, setPictureInPictureWindow] = useState(null)
    const recordingActive = snapshot.active === true
    const isDryRun = snapshot.mode === 'dry-run'
    const tileReadinessNoticeActive = recordingActive && Boolean(snapshot.tileReadinessError)
    const tileReadinessPaused = tileReadinessNoticeActive && isDryRun
    const tileReadinessWaitVisible = tileReadinessNoticeActive && !isDryRun

    useEffect(() => {
        if (recordingActive) {
            preloadPictureInPictureResources()
        }
    }, [recordingActive])

    const handlePictureInPictureClosed = useCallback((externalWindow) => {
        if (_pictureInPictureWindow.current !== externalWindow) {
            return
        }

        _pictureInPictureCleanup.current?.()
        _pictureInPictureCleanup.current = null
        _pictureInPictureWindow.current = null
        setPictureInPictureWindow(null)
    }, [])

    const closePictureInPicture = useCallback(() => {
        const externalWindow = _pictureInPictureWindow.current
        if (!externalWindow) {
            return
        }

        _pictureInPictureCleanup.current?.()
        _pictureInPictureCleanup.current = null
        _pictureInPictureWindow.current = null
        setPictureInPictureWindow(null)
        externalWindow.close?.()
    }, [])

    useLayoutEffect(() => {
        if (tileReadinessNoticeActive) {
            // Release the floating window before requesting focus in the modal owner.
            closePictureInPicture()
            window.focus()
        }
    }, [closePictureInPicture, tileReadinessNoticeActive])

    /** Focus the primary action after Web Awesome mounts the native modal. */
    const focusPauseDialog = useCallback(element => {
        if (element) {
            const button = _pauseDialogPrimaryButton.current
            void Promise.all([element.updateComplete, button?.updateComplete]).then(() => {
                if (element.isConnected && element.open) {
                    button?.focus()
                }
            })
        }
    }, [])

    const monitorConfig = useMemo(() => ({
        id:             REPLAY_RECORDING_MONITOR_WIDGET_ID,
        container:      typeof document !== 'undefined' ? document.documentElement : null,
        boundsContainer: typeof document !== 'undefined' ? document.documentElement : null,
        top:            '100%',
        left:           '100%',
        attachTo:       'bottom-right',
        icon:           'clapperboard-play',
        margin:         lgs.gutter?.s ?? 8,
        opacity:        lgs.settings?.ui?.toolbars?.opacity ?? 1,
        type:           LGS_TOOLBAR,
        ratio:          '0x0',
        persist:        true,
        positionKey:    MONITOR_WIDGET_POSITION_KEY,
        showControlBox: true,
        locked:         false,
        mandatory:      false,
        transient:      true,
        canReduce:      true,
        resizable:      true,
        min:            {width: 360, height: isDryRun ? 120 : 280},
        max:            {width: 1280, height: 900},
        resizeToContent: {
            target: '.replay-recording-monitor',
            height: isDryRun,
            minHeight: true,
        },
        preserveChildrenWhenCollapsed: true,
        contextMenu:    {
            canRemove:   false,
            canEdit:     false,
            canSnapshot: false,
            canPosition: true,
        },
        zIndex:         MONITOR_WIDGET_Z_INDEX,
    }), [isDryRun])

    const setPreviewCanvas = useCallback(canvas => {
        _previewCleanup.current?.()
        _previewCleanup.current = canvas
            ? connectReplayRecordingMonitorPreview(canvas)
            : null
    }, [])

    useEffect(() => () => _previewCleanup.current?.(), [])

    useEffect(() => () => closePictureInPicture(), [closePictureInPicture])

    useLayoutEffect(() => {
        const externalDocument = pictureInPictureWindow?.document
        if (!externalDocument?.documentElement) {
            return undefined
        }

        externalDocument.documentElement.style.visibility = ''
        return undefined
    }, [pictureInPictureWindow])

    const requestPictureInPicture = useCallback(async () => {
        if (!isDocumentPictureInPictureSupported()) {
            return
        }

        try {
            const externalWindow = await globalThis.documentPictureInPicture.requestWindow({
                width:  RECORDING_PICTURE_IN_PICTURE_WIDTH,
                height: isDryRun ? 160 : RECORDING_PICTURE_IN_PICTURE_HEIGHT,
            })
            const monitor = getReplayRecordingMonitorSnapshot()
            if (!monitor.active || monitor.tileReadinessError) {
                externalWindow.close?.()
                return
            }
            const body = preparePictureInPictureDocument(externalWindow)
            if (!body) {
                externalWindow.close?.()
                return
            }

            closePictureInPicture()
            const handleClosed = () => handlePictureInPictureClosed(externalWindow)
            externalWindow.addEventListener?.('pagehide', handleClosed, {once: true})
            externalWindow.addEventListener?.('unload', handleClosed, {once: true})
            _pictureInPictureCleanup.current = () => {
                externalWindow.removeEventListener?.('pagehide', handleClosed)
                externalWindow.removeEventListener?.('unload', handleClosed)
            }
            _pictureInPictureWindow.current = externalWindow
            setPictureInPictureWindow(externalWindow)
        }
        catch {
            // The inline monitor remains available when Document PiP is rejected.
        }
    }, [closePictureInPicture, handlePictureInPictureClosed, isDryRun])

    const pauseAction = snapshot.paused
        ? (isDryRun ? UI_ACTIONS.resumeDryRun : UI_ACTIONS.resumeRecording)
        : (isDryRun ? UI_ACTIONS.pauseDryRun : UI_ACTIONS.pauseRecording)

    /** Toggle the current Replay export pause. */
    const togglePause = useCallback(() => {
        const runtime = globalThis.lgs?.stores?.replay?.deferredExportPlan?.runtime
        if (snapshot.paused) {
            runtime?.resumeExport?.()
            updateReplayRecordingMonitor({
                paused: false,
                ...(isDryRun ? {tileReadinessError: null} : {}),
            })
        }
        else {
            runtime?.pauseExport?.()
            updateReplayRecordingMonitor({paused: true})
        }
    }, [isDryRun, snapshot.paused])

    /**
     * Stop after the current frame and keep the partial video for sharing.
     * @returns {void} Nothing.
     */
    const stopRecording = useCallback(() => {
        closePictureInPicture()
        const runtime = globalThis.lgs?.stores?.replay?.deferredExportPlan?.runtime
        if (typeof runtime?.stopExport === 'function') {
            runtime.stopExport()
            updateReplayRecordingMonitor({phase: 'finalizing', paused: false, tileReadinessError: null})
        }
    }, [closePictureInPicture])

    /**
     * Request export cancellation and choose whether Replay preparation remains open.
     * @param {boolean} returnToPreparation - Whether cancellation should restore preparation.
     * @returns {void} Nothing.
     */
    const dispatchRecordingCancellation = useCallback((returnToPreparation) => {
        if (_cancellationRequested.current) {
            return
        }

        _cancellationRequested.current = true
        globalThis.window?.dispatchEvent?.(new CustomEvent(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, {
            detail: {returnToPreparation},
        }))
    }, [])

    useEffect(() => {
        /**
         * Close PiP and stop the monitor for either cancellation destination.
         * @returns {void} Nothing.
         */
        const handleRecordingCancellation = () => {
            _cancellationRequested.current = true
            closePictureInPicture()
            stopReplayRecordingMonitor()
        }

        globalThis.window?.addEventListener(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, handleRecordingCancellation)
        return () => globalThis.window?.removeEventListener(REPLAY_DEFERRED_EXPORT_CANCEL_EVENT, handleRecordingCancellation)
    }, [closePictureInPicture])

    useEffect(() => {
        if (!recordingActive) {
            _cancellationRequested.current = false
        }
    }, [recordingActive])

    /**
     * Cancel the export and return to Replay preparation.
     * @returns {void} Nothing.
     */
    const cancelRecording = useCallback(() => dispatchRecordingCancellation(true), [dispatchRecordingCancellation])

    /**
     * Cancel the export and leave Replay.
     * @returns {void} Nothing.
     */
    const exitReplay = useCallback(() => dispatchRecordingCancellation(false), [dispatchRecordingCancellation])

    useEffect(() => {
        if (!recordingActive || isDryRun) {
            return undefined
        }

        const targets = [pictureInPictureWindow]
            .filter(target => typeof target?.addEventListener === 'function'
                              && typeof target?.removeEventListener === 'function')

        /** Exit Replay when Escape is pressed in the PiP recording window. */
        const handleEscape = event => {
            if (event.key !== 'Escape' || event.defaultPrevented) {
                return
            }

            event.preventDefault()
            event.stopPropagation()
            exitReplay()
        }

        targets.forEach(target => target.addEventListener('keydown', handleEscape, true))
        return () => targets.forEach(target => target.removeEventListener('keydown', handleEscape, true))
    }, [exitReplay, isDryRun, pictureInPictureWindow, recordingActive])

    const takeSnapshot = useCallback(() => {
        void captureReplayCropSnapshot()
    }, [])

    if (!recordingActive) {
        return null
    }

    const totalVideoDuration = Number.isFinite(Number(snapshot.videoDurationMillis))
                               ? Math.max(0, Number(snapshot.videoDurationMillis))
                               : null
    const progressValue = snapshot.progress
    const progress = Math.round(progressValue * 100)
    const generatedVideoDuration = totalVideoDuration !== null
                                   ? totalVideoDuration * progressValue
                                   : snapshot.elapsedMillis
    const remainingMillis = snapshot.estimatedRemainingMillis !== null
                            ? snapshot.estimatedRemainingMillis
                            : (!isDryRun && totalVideoDuration !== null
                                ? Math.max(0, totalVideoDuration - generatedVideoDuration)
                                : null)
    const remainingLabel = remainingMillis === null ? '--:--' : formatDuration(remainingMillis)
    const generatedVideoLabel = isDryRun
                                ? `${progress}%`
                                : totalVideoDuration === null
                                ? formatDuration(generatedVideoDuration)
                                : `${formatDuration(generatedVideoDuration)} / ${formatDuration(totalVideoDuration)}`
    const generatedVideoTitle = isDryRun ? 'Frames checked percentage' : 'Generated video duration'
    const isPreparing = snapshot.phase === 'preparing'
    const isFinalizing = snapshot.phase === 'finalizing'
                         || progress >= 100
    const indicatorState = isFinalizing
                          ? 'finalizing'
                          : (isPreparing ? 'preparing' : 'recording')
    const indicatorAnimation = 'beat-fade'
    const title = isDryRun
        ? isFinalizing ? 'Dry run complete' : (isPreparing ? 'Preparing dry run' : 'Dry run')
        : isFinalizing ? 'Finalizing' : (isPreparing ? 'Preparing' : 'Recording')
    const titleClassName = isPreparing || isFinalizing ? ' blinking' : ''
    const surface = (
        <aside
            className={`replay-recording-monitor lgs-toolbar-content lgs-toolbar lgs-toolbar-horizontal wa-theme-lgs1920-on-map is-recording${isDryRun ? ' is-dry-run' : ''}${pictureInPictureWindow ? ' is-picture-in-picture' : ''}`}
            aria-live="polite"
        >
            <div className="replay-recording-monitor-header">
                {recordingActive && (
                    <WaIcon
                        name={isDryRun ? 'bolt' : 'circle'}
                        family={isDryRun ? undefined : 'duotone'}
                        variant="regular"
                        animation={snapshot.paused ? 'fade' : indicatorAnimation}
                        className={`video-recorder-indicator ${indicatorState}${snapshot.paused ? ' paused' : ''}`}
                        label={snapshot.phase ?? (isDryRun ? 'Dry run' : 'Recording')}
                        onWaLoad={isDryRun ? undefined : applyPOIDuotoneIconStyles}
                    />
                )}
                <span className={`replay-recording-monitor-title${titleClassName}`}>
                    {title}
                </span>
            </div>
            {recordingActive && (
                <>
                    {!isDryRun && (
                        <div className="replay-recording-monitor-preview">
                            <canvas ref={setPreviewCanvas} aria-label="Latest encoded recording frame"/>
                        </div>
                    )}
                    <div className="replay-recording-monitor-metrics">
                        <span id={`${metricTooltipIdPrefix}-remaining`} className="replay-recording-monitor-metric-remaining">
                            <WaTooltip for={`${metricTooltipIdPrefix}-remaining`} placement="top">
                                {isDryRun ? 'Estimated time remaining' : 'Remaining time'}
                            </WaTooltip>
                            <WaIcon name="stopwatch" variant="regular" label={isDryRun ? 'Estimated time remaining' : 'Remaining time'}/>
                            <strong className="replay-recording-monitor-remaining-value">{remainingLabel}</strong>
                        </span>
                        <span id={`${metricTooltipIdPrefix}-duration`} className="replay-recording-monitor-metric-duration">
                            <WaTooltip for={`${metricTooltipIdPrefix}-duration`} placement="top">{generatedVideoTitle}</WaTooltip>
                            <WaIcon name="films" variant="regular" label={generatedVideoTitle}/>
                            {generatedVideoLabel}
                        </span>
                        {isDryRun
                            ? (
                                <span id={`${metricTooltipIdPrefix}-frames`} className="replay-recording-monitor-metric-size">
                                    <WaTooltip for={`${metricTooltipIdPrefix}-frames`} placement="top">{'Frames checked'}</WaTooltip>
                                    <WaIcon {...UI_ICONS.success} label="Frames checked"/>
                                    {`${snapshot.processedFrames} / ${snapshot.frameCount ?? '--'}`}
                                </span>
                            )
                            : (
                                <span id={`${metricTooltipIdPrefix}-encoded-size`} className="replay-recording-monitor-metric-size">
                                    <WaTooltip for={`${metricTooltipIdPrefix}-encoded-size`} placement="top">{'Encoded size'}</WaTooltip>
                                    <WaIcon name="hard-drive" variant="regular" label="Encoded size"/>
                                    {formatBytes(snapshot.size)}
                                </span>
                            )}
                    </div>
                    <ReplayRecordingProgress percentage={progress} label={isDryRun ? 'Dry run progress' : 'Recording progress'}/>
                    <div className="replay-recording-monitor-controls">
                        <div className="replay-recording-monitor-control-group replay-recording-monitor-control-group-start">
                            <MonitorIconButton
                                id="replay-monitor-snapshot"
                                label="Take replay snapshot"
                                icon="camera"
                                appearance="plain"
                                onClick={takeSnapshot}
                            />
                        </div>
                        <div className="replay-recording-monitor-control-group replay-recording-monitor-control-group-center">
                            <MonitorIconButton
                                id="replay-monitor-pause"
                                label={pauseAction.label}
                                tooltipLabel={snapshot.paused ? 'Resume' : 'Pause'}
                                icon={pauseAction.icon.name}
                                appearance="plain"
                                onClick={togglePause}
                            />
                            {!isDryRun && (
                                <MonitorIconButton
                                    id="replay-monitor-stop"
                                    label="Stop recording and save or share"
                                    tooltipLabel="Stop"
                                    icon="stop"
                                    appearance="plain"
                                    disabled={Boolean(snapshot.tileReadinessError) && snapshot.processedFrames === 0}
                                    onClick={stopRecording}
                                />
                            )}
                            <MonitorIconButton
                                id="replay-monitor-cancel"
                                label={isDryRun ? 'Cancel Dry run and return to preparation' : 'Cancel recording and return to preparation'}
                                tooltipLabel="Cancel"
                                icon="xmark"
                                appearance="plain"
                                onClick={cancelRecording}
                            />
                        </div>
                        <div className="replay-recording-monitor-control-group replay-recording-monitor-control-group-end">
                            {pictureInPictureWindow ? (
                                <MonitorIconButton
                                    id="replay-monitor-pip-close"
                                    label="Close Recording window in Picture-in-Picture"
                                    icon="picture-in-picture-out"
                                    library={LGS1920_ICON_LIBRARY}
                                    appearance="plain"
                                    onClick={closePictureInPicture}
                                />
                            ) : isDocumentPictureInPictureSupported() && (
                                <MonitorIconButton
                                    id="replay-monitor-pip"
                                    label="Open Recording window in Picture-in-Picture"
                                    icon="picture-in-picture"
                                    appearance="plain"
                                    onClick={requestPictureInPicture}
                                />
                            )}
                        </div>
                    </div>
                </>
            )}
        </aside>
    )
    const renderedSurface = pictureInPictureWindow?.document?.body
                           ? createPortal(surface, pictureInPictureWindow.document.body)
                           : surface
    const widget = (
        <Widget
            isVisible={true}
            className={`replay-recording-monitor-widget-shell${pictureInPictureWindow ? ' is-picture-in-picture' : ''}`}
            config={monitorConfig}
        >
            {renderedSurface}
        </Widget>
    )

    const mainWindowContent = (
        <>
            {widget}
            {tileReadinessWaitVisible && (
                <WaDialog
                    ref={focusPauseDialog}
                    open
                    lang="fr"
                    label="Enregistrement en Attente"
                    withoutHeader
                    onWaHide={event => event.preventDefault()}
                    className="wa-theme-lgs1920 replay-recording-pause-dialog"
                >
                    <h2 className="replay-recording-tile-readiness-title">{'Enregistrement en Attente'}</h2>
                    <p>{'Certains éléments graphiques mettent du temps à se charger, merci de patienter.'}</p>
                    <WaProgressBar
                        className="replay-recording-tile-readiness-progress"
                        indeterminate
                        label="Chargement des éléments graphiques"
                    />
                    <div slot="footer" className="buttons-bar">
                        <WaButton
                            ref={_pauseDialogPrimaryButton}
                            variant="brand"
                            appearance="filled"
                            onClick={cancelRecording}
                        >
                            <WaIcon {...UI_ACTIONS.abortRecord.icon} label=""/>
                            {UI_ACTIONS.abortRecord.label}
                        </WaButton>
                    </div>
                </WaDialog>
            )}
            {tileReadinessPaused && (
                <WaDialog ref={focusPauseDialog} open lang="fr"
                          label={isDryRun ? 'Dry run en pause' : 'Enregistrement en pause'}
                          className="wa-theme-lgs1920 replay-recording-pause-dialog">
                    <p>
                        {isDryRun
                            ? 'Le chargement des tuiles a interrompu le Dry run.'
                            : 'Le chargement des tuiles a interrompu l’enregistrement.'}
                        {' Vous pouvez reprendre à la même image.'}
                    </p>
                    <WaDetails summary="En savoir plus" className="replay-recording-pause-details">
                        <WaCallout variant="warning" size="s" lang="en">
                            {snapshot.tileReadinessError}
                        </WaCallout>
                    </WaDetails>
                    <div slot="footer" className="buttons-bar">
                        <WaButton variant="brand" appearance="outlined"
                                  disabled={!isDryRun && snapshot.processedFrames === 0}
                                  onClick={isDryRun ? cancelRecording : stopRecording}>
                            {UI_ACTIONS.stopRecordingAfterTileError.label}
                        </WaButton>
                        <WaButton ref={_pauseDialogPrimaryButton} variant="brand" appearance="filled" autofocus onClick={togglePause}>
                            {UI_ACTIONS.resumeRecordingAfterTileError.label}
                        </WaButton>
                    </div>
                </WaDialog>
            )}
        </>
    )

    return typeof document !== 'undefined' && document.body
           ? createPortal(mainWindowContent, document.body)
           : mainWindowContent
}

/** Dismiss the completed Dry run notification. */
const dismissDryRunCompletion = () => {
    if (getReplayRecordingMonitorSnapshot().dryRunCompleted) {
        stopReplayRecordingMonitor()
    }
}

/** Render the completed Dry run notification outside the capture UI. */
const DryRunCompletionDialog = () => createPortal(
    <WaDialog open label="Dry run terminé" lang="fr" className="wa-theme-lgs1920 replay-recording-pause-dialog"
              onWaAfterHide={dismissDryRunCompletion}>
        <p>Le Dry run est terminé. Aucune vidéo n’a été créée.</p>
        <div slot="footer" className="buttons-bar">
            <WaButton variant="brand" appearance="filled" data-dialog="close" autofocus>
                {UI_ACTIONS.closeDryRunCompletion.label}
            </WaButton>
        </div>
    </WaDialog>,
    document.body,
)

/**
 * Subscribe to the recording monitor and remount its transient lifecycle per
 * replay/recording mode.
 *
 * @returns {JSX.Element} Unified monitor widget.
 */
export const ReplayRecordingMonitorWidget = () => {
    const snapshot = useSyncExternalStore(
        subscribeReplayRecordingMonitor,
        getReplayRecordingMonitorSnapshot,
        getReplayRecordingMonitorSnapshot,
    )
    const surfaceKey = snapshot.active ? 'recording' : 'replay'

    return <>
        <ReplayRecordingMonitorSurface key={surfaceKey} snapshot={snapshot}/>
        {snapshot.dryRunCompleted && <DryRunCompletionDialog/>}
    </>
}
