/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertEditor.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-28
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {DrawerExpertReplay} from './DrawerExpertReplay'
import {JourneyReplayDrawer} from './JourneyReplayDrawer'
import {ReplayWidgetGuides} from '@Components/MainUI/video/ReplayWidgetGuides'
import {CameraAdjustmentOverlay} from '@Components/MainUI/CameraAdjustmentOverlay'
import {ReplayExpertWidgetAddDropdown} from '@Components/MainUI/widgets/ReplayExpertWidgetAddDropdown'
import {ReplayDisplayMenu} from '@Components/MainUI/widgets/ReplayDisplayMenu'
import {VideoRecordingSettingsToolbar} from '@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar'
import {ReplayExpertDryRunToggle} from '@Components/JourneyReplay/ReplayExpertBasicSections'
import {ReplayCameraCamBall} from './ReplayCameraCamBall'
import {CameraPivotPositioningControls} from '@Components/MainUI/CameraPivotPositioningControls'
import {cancelVideoEditing} from '@Components/MainUI/video/videoEditingCleanup'
import {
    beginReplaySceneExitTransition,
    finishReplaySceneTransition,
} from '@Core/ui/replay/ReplaySceneTransition'
import {WidgetContextMenu} from '@Components/MainUI/widgets/WidgetContextMenu'
import {WidgetGridOverlay} from '@Components/MainUI/widgets/WidgetGridOverlay'
import {WidgetsOrderingPanelContent} from '@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent'
import {END, JOURNEY_WIDGETS, MULTI_PURPOSE_WIDGETS, REPLAY_TIMELINE_WIDGET, START, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {createPortal} from 'react-dom'
import {ReplayTimelineContent} from '@Components/MainUI/widgets/list/ReplayTimelineContent'
import {ReplayExpertPreviewCropZone} from './ReplayExpertPreviewCropZone'
import {ReplayExpertPreviewBackdrop} from './ReplayExpertPreviewBackdrop'
import {UI_ACTIONS, UI_LABELS} from '@Core/ui/metadata/uiActionCatalog'
import {
    DEFAULT_REPLAY_SAMPLE_COUNT,
    getBasicReplaySettings,
    REPLAY_SAMPLE_OPTIONS,
    resolveReplayTraceSampleCount,
} from '@Core/ui/replay/ReplayModeSettings'
import {
    flushJourneyReplayCameraPersistence,
    flushJourneyReplayStartPositionPersistence,
    resolveBasicReplaySettings,
} from '@Core/ui/replay/ReplayUserModes'
import {currentReplayJourney} from '@Core/ui/replay/ReplayUserModeConstants'
import {
    DEFAULT_REPLAY_VIDEO_FPS_INDEX,
    REPLAY_VIDEO_FPS,
    REPLAY_VIDEO_QUALITY,
} from '@Core/ui/replay/ReplayVideoSettings'
import {REPLAY_VIDEO_RESOLUTION_PROFILES} from '@Core/ui/replay/ReplayVideoRenderSpec'
import {fitReplayExpertPreview, resolveReplayExpertPreviewFrameEdges} from './replayExpertPreviewLayout'
import {
    applyReplayExpertEditorSplitPositions,
    listenForReplayExpertEditorSplitReposition,
    readReplayExpertEditorSplitPositions,
    writeReplayExpertEditorSplitPositions,
} from './replayExpertEditorLayoutStore'
import {traceReplayExpertPreparationStage} from '@Core/ui/replay/ReplayVideoTraceDebug'
import {ReplayVideoPreparationHeader} from '@Components/JourneyReplay/ReplayVideoPreparationHeader'
import {formatReplayVideoSummaryDuration} from '@Core/ui/replay/ReplayVideoPreparationSummary'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaIcon, WaSlider, WaSplitPanel, WaSwitch, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {MAX_RENDER_POINTS} from '@Utils/cesium/trackRenderSmoothing'
import {requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {useSnapshot} from 'valtio'
import './ReplayExpertEditor.css'

const WIDGET_GROUPS = [MULTI_PURPOSE_WIDGETS, JOURNEY_WIDGETS]
const REPLAY_EXPERT_SCENE_SETTINGS_BUTTON_ID = 'replay-expert-scene-settings-button'

/** Format an elapsed Replay position as minutes and seconds. */
const formatReplayPlaybackTime = timeMillis => {
    const totalSeconds = Math.max(0, Math.round(Number(timeMillis) / 1000))
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return `${minutes}:${`${seconds}`.padStart(2, '0')}`
}

/** Keep the crop mask and Moveable control box aligned with the scaled crop target. */
const refreshPreviewCropGeometry = () => {
    const widgetManager = globalThis.__?.ui?.widgetManager
    const cropperId = globalThis.lgs?.stores?.ui?.video?.cropper?.id
    const config = cropperId ? widgetManager?.getWidgetConfig?.(cropperId) : null
    const element = config?.element?.isConnected
        ? config.element
        : widgetManager?.getElementById?.(cropperId)

    if (!config || !element?.isConnected) {
        return
    }

    config.element = element
    if (config.outsideOverlay?.isConnected) {
        widgetManager.applyCropToOverlay?.(config)
    }
    widgetManager.getMoveable?.(cropperId)?.current?.updateRect?.()
}

/** Place the camera readout inside the transformed preview viewport. */
const positionCameraAdjustmentReadout = (area, surface, layout) => {
    const manager = globalThis.__?.ui?.widgetManager
    const element = manager?.getElementById?.('camera-adjustment-widget')
    const config = manager?.getWidgetConfig?.('camera-adjustment-widget')
    if (!element || !config || !layout) {
        return false
    }

    const areaBounds = area.getBoundingClientRect()
    const widgetBounds = element.getBoundingClientRect()
    const left = (areaBounds.left + areaBounds.width / 2 - layout.viewer.left) / layout.scale
        - widgetBounds.width / layout.scale / 2
    const top = (areaBounds.top + 12 - layout.viewer.top) / layout.scale
    const position = {
        left: Math.max(0, Math.min(surface.viewport.width - widgetBounds.width / layout.scale, left)),
        top: Math.max(0, Math.min(surface.viewport.height - widgetBounds.height / layout.scale, top)),
    }
    config.position = position
    config.persist = false
    config.fromDB = false
    element.style.left = `${position.left}px`
    element.style.top = `${position.top}px`
    manager.setConfig?.('camera-adjustment-widget', config)
    manager.getMoveable?.('camera-adjustment-widget')?.current?.updateRect?.()
    return true
}

/** Fit Cesium and frame the visible viewer edge above the crop mask. */
const applyPreviewLayout = (area, surface, aspectRatio) => {
    const viewerFrame = document.querySelector('.replay-expert-editor__viewer-frame')
    if (!area || !surface) {
        if (viewerFrame) viewerFrame.style.display = 'none'
        return
    }

    const surfaceStyle = surface.element.style
    const areaBounds = area.getBoundingClientRect()
    const layout = fitReplayExpertPreview(surface.viewport, areaBounds, aspectRatio)
    if (!layout) {
        if (viewerFrame) viewerFrame.style.display = 'none'
        surfaceStyle.removeProperty('--replay-expert-preview-surface-clip')
        for (const property of [
            '--replay-expert-preview-viewer-left',
            '--replay-expert-preview-viewer-top',
            '--replay-expert-preview-viewer-width',
            '--replay-expert-preview-viewer-height',
            '--replay-expert-preview-viewer-clip',
        ]) {
            surfaceStyle.removeProperty(property)
        }
        for (const property of [
            '--replay-expert-preview-visible-viewer-clip',
            '--replay-expert-preview-cropper-clip',
            '--replay-expert-preview-visible-viewer-left',
            '--replay-expert-preview-visible-viewer-top',
            '--replay-expert-preview-visible-viewer-right',
            '--replay-expert-preview-visible-viewer-bottom',
            '--replay-expert-preview-cam-ball-clip',
        ]) {
            document.body.style.removeProperty(property)
        }
        return null
    }

    const {scale, viewer} = layout
    const transform = `translate(${viewer.left}px, ${viewer.top}px) scale(${scale})`
    const surfaceClip = `inset(${viewer.blockInset}px ${viewer.inlineInset}px)`
    surfaceStyle.setProperty(
        '--replay-expert-preview-surface-transform',
        transform,
    )
    surfaceStyle.setProperty('--replay-expert-preview-surface-clip', surfaceClip)
    surfaceStyle.setProperty('--replay-expert-preview-scale', String(scale))
    surfaceStyle.setProperty('--replay-expert-preview-viewer-left', `${viewer.left}px`)
    surfaceStyle.setProperty('--replay-expert-preview-viewer-top', `${viewer.top}px`)
    surfaceStyle.setProperty('--replay-expert-preview-viewer-width', `${surface.viewport.width * scale}px`)
    surfaceStyle.setProperty('--replay-expert-preview-viewer-height', `${surface.viewport.height * scale}px`)
    surfaceStyle.setProperty(
        '--replay-expert-preview-viewer-clip',
        `inset(${viewer.blockInset * scale}px ${viewer.inlineInset * scale}px)`,
    )
    const bodyStyle = document.body.style
    // Use the exact visible map rectangle for both the crop mask and CamBall.
    bodyStyle.setProperty('--replay-expert-preview-surface-transform', transform)
    bodyStyle.setProperty('--replay-expert-preview-surface-clip', surfaceClip)
    bodyStyle.setProperty('--replay-expert-preview-surface-width', `${surface.viewport.width}px`)
    bodyStyle.setProperty('--replay-expert-preview-surface-height', `${surface.viewport.height}px`)

    // Keep Cesium's event coordinates in the same CSS space as the visible canvas.
    surface.viewer.forceResize?.()

    const canvasBounds = surface.viewer.scene.canvas.getBoundingClientRect()
    const previewBounds = area.getBoundingClientRect()
    const visibleViewer = {
        left: Math.max(0, canvasBounds.left, previewBounds.left),
        top: Math.max(0, canvasBounds.top, previewBounds.top),
        right: Math.min(window.innerWidth, canvasBounds.right, previewBounds.right),
        bottom: Math.min(window.innerHeight, canvasBounds.bottom, previewBounds.bottom),
    }
    const hasVisibleViewer = visibleViewer.right > visibleViewer.left && visibleViewer.bottom > visibleViewer.top
    const frameEdges = resolveReplayExpertPreviewFrameEdges(canvasBounds, previewBounds)
    const hasFrameEdges = Object.values(frameEdges).some(Boolean)
    if (viewerFrame) {
        viewerFrame.style.display = hasVisibleViewer && hasFrameEdges ? 'block' : 'none'
        const frameEdgeElements = Object.fromEntries(
            [...viewerFrame.querySelectorAll('[data-viewer-frame-edge]')]
                .map(edgeElement => [edgeElement.dataset.viewerFrameEdge, edgeElement]),
        )
        for (const edgeElement of viewerFrame.querySelectorAll('[data-viewer-frame-edge]')) {
            edgeElement.style.display = frameEdges[edgeElement.dataset.viewerFrameEdge] ? 'block' : 'none'
        }
        for (const edge of ['top', 'bottom']) {
            if (frameEdgeElements[edge]) {
                frameEdgeElements[edge].style.insetInlineStart = frameEdges.left ? '5px' : '0px'
                frameEdgeElements[edge].style.insetInlineEnd = frameEdges.right ? '5px' : '0px'
            }
        }
        for (const edge of ['left', 'right']) {
            if (frameEdgeElements[edge]) {
                frameEdgeElements[edge].style.insetBlockStart = frameEdges.top ? '5px' : '0px'
                frameEdgeElements[edge].style.insetBlockEnd = frameEdges.bottom ? '5px' : '0px'
            }
        }
        if (hasVisibleViewer) {
            viewerFrame.style.left = `${visibleViewer.left}px`
            viewerFrame.style.top = `${visibleViewer.top}px`
            viewerFrame.style.width = `${visibleViewer.right - visibleViewer.left}px`
            viewerFrame.style.height = `${visibleViewer.bottom - visibleViewer.top}px`
        }
    }
    const visibleViewerClip = hasVisibleViewer
        ? `inset(${visibleViewer.top}px ${window.innerWidth - visibleViewer.right}px ${window.innerHeight - visibleViewer.bottom}px ${visibleViewer.left}px)`
        : 'inset(50%)'
    const cropperSurface = document.querySelector('.replay-expert-editor__cropper-surface')
    const cropperBounds = cropperSurface?.getBoundingClientRect()
    const clippedViewer = cropperBounds && hasVisibleViewer
        ? {
            left: Math.max(visibleViewer.left, cropperBounds.left),
            top: Math.max(visibleViewer.top, cropperBounds.top),
            right: Math.min(visibleViewer.right, cropperBounds.right),
            bottom: Math.min(visibleViewer.bottom, cropperBounds.bottom),
        }
        : null
    const hasVisibleCropper = clippedViewer
        && clippedViewer.right > clippedViewer.left
        && clippedViewer.bottom > clippedViewer.top
    const cropperClip = hasVisibleCropper
        ? `inset(${clippedViewer.top - cropperBounds.top}px ${cropperBounds.right - clippedViewer.right}px ${cropperBounds.bottom - clippedViewer.bottom}px ${clippedViewer.left - cropperBounds.left}px)`
        : 'inset(50%)'

    bodyStyle.setProperty('--replay-expert-preview-visible-viewer-clip', visibleViewerClip)
    bodyStyle.setProperty('--replay-expert-preview-cropper-clip', cropperClip)
    bodyStyle.setProperty('--replay-expert-preview-cam-ball-clip', visibleViewerClip)
    if (hasVisibleViewer) {
        bodyStyle.setProperty('--replay-expert-preview-visible-viewer-left', `${visibleViewer.left}px`)
        bodyStyle.setProperty('--replay-expert-preview-visible-viewer-top', `${visibleViewer.top}px`)
        bodyStyle.setProperty('--replay-expert-preview-visible-viewer-right', `${visibleViewer.right}px`)
        bodyStyle.setProperty('--replay-expert-preview-visible-viewer-bottom', `${visibleViewer.bottom}px`)
    }
    else {
        for (const property of [
            '--replay-expert-preview-visible-viewer-left',
            '--replay-expert-preview-visible-viewer-top',
            '--replay-expert-preview-visible-viewer-right',
            '--replay-expert-preview-visible-viewer-bottom',
        ]) {
            bodyStyle.removeProperty(property)
        }
    }
    refreshPreviewCropGeometry()
    return layout
}

/** Render the standard Expert preparation workspace around the live Cesium viewer. */
export const ReplayExpertEditor = () => {
    const $video = lgs.stores.ui.video
    const $cropper = lgs.stores.ui.video.cropper
    const video = useSnapshot($video)
    const main = useSnapshot(lgs.stores.main)
    const replay = useSnapshot(lgs.stores.replay)
    const uiSettings = useOptionalSnapshot(lgs.settings.ui)
    const replaySettings = uiSettings.replay
    const videoSettings = uiSettings.video
    const preparationHeaderPosition = replaySettings.preparationHeaderPosition === 'bottom' ? 'bottom' : 'top'
    const {drawer: replayDrawerPlacement} = useSnapshot(lgs.editorSettingsProxy.menu)
    const expertPanelSlot = replayDrawerPlacement === END ? END : START
    const toolsPanelSlot = expertPanelSlot === START ? END : START
    const _layout = useRef(null)
    const _previewArea = useRef(null)
    const _previewSurface = useRef(null)
    const _timelinePreview = useRef(null)
    const [splitPositions, setSplitPositions] = useState(readReplayExpertEditorSplitPositions)
    const _splitPositions = useRef(splitPositions)
    const _splitPositionSaveTimer = useRef(null)
    const _splitPositionSavePending = useRef(false)
    const _splitPositionSavePromise = useRef(Promise.resolve(splitPositions))
    const [isPreviewFullscreen, setPreviewFullscreen] = useState(false)
    const [sceneSeekRange, setSceneSeekRange] = useState(null)
    const [includeIntroOutroInSceneSeek, setIncludeIntroOutroInSceneSeek] = useState(false)
    const [advancedCameraActionPortalTarget, setAdvancedCameraActionPortalTarget] = useState(null)
    const previewFormat = video.ratio ?? '0x0'
    const trackLabel = main.theTrack?.title
        ?? main.theJourney?.title
        ?? main.theJourney?.name
        ?? main.theJourney?.slug
        ?? 'Journey preview'
    const videoFormats = globalThis.lgs?.configuration?.videoFormats ?? []
    const selectedFormat = videoFormats.find(format => format.value === previewFormat)
    const selectedRatio = Number(selectedFormat?.aspectRatio)
    const journey = main?.theJourney ?? currentReplayJourney()
    const activePreparationTimeline = replay.preparationTimeline
    const activeTimelineMatchesJourney = Boolean(activePreparationTimeline)
        && (journey?.slug
            ? activePreparationTimeline.journeySlug === journey.slug
            : activePreparationTimeline.journeySlug == null)
    const expertTimelineTracks = activeTimelineMatchesJourney
        ? activePreparationTimeline.tracks
        : journey?.replay?.videoTimeline?.tracks
    /**
     * Restore an absent widget row through the mounted Expert timeline adapter.
     *
     * @param {string} widgetId - Widget instance to restore.
     * @returns {boolean} Whether the timeline accepted the row.
     */
    const activateDisabledWidget = useCallback(widgetId => (
        _timelinePreview.current?.activateWidgetTrack?.(widgetId) === true
    ), [])
    const samplingSettings = resolveBasicReplaySettings({
        user: getBasicReplaySettings(replaySettings),
        journey: getBasicReplaySettings(journey?.replay),
    })
    const samplingValue = samplingSettings.sampleIntervalSeconds === null
        ? String(samplingSettings.sampleCount)
        : `interval-${samplingSettings.sampleIntervalSeconds}`
    const samplingOption = REPLAY_SAMPLE_OPTIONS.find(option => option.value === samplingValue)
        ?? REPLAY_SAMPLE_OPTIONS.find(option => option.value === String(DEFAULT_REPLAY_SAMPLE_COUNT))
    const journeyDurationMillis = Number(journey?.metrics?.global?.duration) * 1000
    const samplingPointCount = Math.min(MAX_RENDER_POINTS, resolveReplayTraceSampleCount({
        durationMillis: journeyDurationMillis,
        sampleCount: samplingOption.sampleCount,
        sampleIntervalSeconds: samplingOption.sampleIntervalSeconds,
    }))
    const samplingTooltip = samplingOption.sampleIntervalSeconds === null
        ? `${samplingOption.label} · ${samplingPointCount.toLocaleString('en-US')} pts`
        : `${samplingOption.tooltip} · ${samplingPointCount.toLocaleString('en-US')} pts`
    const timelineDurationMillis = Number(
        replay.preparationTimeline?.timeline?.durationMillis ?? replay.durationMillis,
    )
    const sceneSeekStartMillis = Number.isFinite(sceneSeekRange?.startMillis)
        ? sceneSeekRange.startMillis
        : 0
    const sceneSeekEndMillis = Number.isFinite(sceneSeekRange?.endMillis)
        ? Math.max(sceneSeekStartMillis, sceneSeekRange.endMillis)
        : sceneSeekStartMillis
    const sceneSeekSpanMillis = sceneSeekEndMillis - sceneSeekStartMillis
    const sceneSeekDurationMillis = sceneSeekRange
        ? sceneSeekSpanMillis + 1
        : 0
    const replayTimelineTimeMillis = Number(
        replay.timeline?.currentTimeMillis ?? activePreparationTimeline?.currentTimeMillis ?? 0,
    )
    const sceneSeekPositionMillis = Number.isFinite(replayTimelineTimeMillis)
        ? Math.max(0, Math.min(sceneSeekSpanMillis, replayTimelineTimeMillis - sceneSeekStartMillis))
        : 0
    /** Format the current scene position against the selected seek range.
     *
     * @param {number} positionMillis - Current position relative to the selected range start.
     * @returns {string} Current and total times for the selected range.
     */
    const formatSceneTimelinePosition = useCallback(positionMillis => (
        `${formatReplayPlaybackTime(positionMillis)} / ${formatReplayPlaybackTime(sceneSeekDurationMillis)}`
    ), [sceneSeekDurationMillis])
    const videoCaptureActive = video.preRecording === true
        || video.exporting === true
        || video.snapshot === true
        || video.finalizing === true
    const quality = ['Med', 'High', 'Ultra'][video.quality]
        ?? REPLAY_VIDEO_QUALITY[video.quality]?.name?.replace(/\s+Quality$/, '')
        ?? 'Med'
    const fps = REPLAY_VIDEO_FPS[video.fps] ?? REPLAY_VIDEO_FPS[DEFAULT_REPLAY_VIDEO_FPS_INDEX]
    const resolutionProfile = videoSettings.resolutionProfile
        ?? video.resolutionProfile
        ?? REPLAY_VIDEO_RESOLUTION_PROFILES.AUTOMATIC
    const customDimensions = videoSettings.customDimensions ?? video.customDimensions
    const videoSize = resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.CUSTOM
        ? `${customDimensions?.width ?? 1920}×${customDimensions?.height ?? 1080}`
        : resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.UHD_4K
            ? '4K'
            : resolutionProfile === REPLAY_VIDEO_RESOLUTION_PROFILES.AUTOMATIC
                ? 'Auto'
                : resolutionProfile
    const videoSummaryItems = [
        {key: 'ratio', icon: 'crop-simple', label: 'Format', value: selectedFormat?.label ?? video.ratio ?? '--'},
        {key: 'size', icon: 'expand', label: 'Output size', value: videoSize},
        {key: 'quality', icon: 'ranking-star', label: 'Quality', value: quality},
        {key: 'fps', label: 'Frame rate', value: `${fps} FPS`},
        {
            key: 'sampling',
            icon: samplingOption.icon,
            label: 'Sampling',
            tooltip: samplingTooltip,
        },
        {
            key: 'duration',
            icon: 'clock',
            label: 'Total duration',
            value: Number.isFinite(timelineDurationMillis) && timelineDurationMillis > 0
                ? formatReplayVideoSummaryDuration(timelineDurationMillis)
                : '--',
        },
    ]
    /** Keep scene seek bounds and Intro / Outro availability synchronized with Replay.
     *
     * @param {{startMillis: number, endMillis: number, hasIntroOutro?: boolean}|null} range - Scene seek bounds and Intro / Outro availability.
     * @returns {void}
     */
    const handleSceneSeekRangeChange = useCallback(range => {
        if (!range
            || !Number.isFinite(Number(range.startMillis))
            || !Number.isFinite(Number(range.endMillis))) {
            setIncludeIntroOutroInSceneSeek(false)
            setSceneSeekRange(null)
            return
        }

        const nextRange = {
            startMillis: Number(range.startMillis),
            endMillis: Math.max(Number(range.startMillis), Number(range.endMillis)),
            hasIntroOutro: range.hasIntroOutro === true,
        }
        if (!nextRange.hasIntroOutro) {
            setIncludeIntroOutroInSceneSeek(false)
        }
        setSceneSeekRange(current => current?.startMillis === nextRange.startMillis
            && current?.endMillis === nextRange.endMillis
            && current?.hasIntroOutro === nextRange.hasIntroOutro
            ? current
            : nextRange)
    }, [])
    /** Route scene-banner scrubbing through the mounted Replay timeline adapter.
     *
     * @param {Event} event - Web Awesome slider input or change event.
     * @param {boolean} settled - Whether the slider gesture has finished.
     * @returns {void}
     */
    const updateSceneTimelineTime = useCallback((event, settled) => {
        const positionMillis = Number(event.currentTarget?.value)
        if (Number.isFinite(positionMillis)) {
            _timelinePreview.current?.seekToTime?.(sceneSeekStartMillis + positionMillis, settled)
        }
    }, [sceneSeekStartMillis])
    /** Request a non-final Replay seek while the slider is moving.
     *
     * @param {Event} event - Web Awesome slider input event.
     * @returns {void}
     */
    const handleSceneTimelineInput = useCallback(event => {
        updateSceneTimelineTime(event, false)
    }, [updateSceneTimelineTime])
    /** Settle and persist the final Replay seek when the slider is released.
     *
     * @param {Event} event - Web Awesome slider change event.
     * @returns {void}
     */
    const handleSceneTimelineChange = useCallback(event => {
        updateSceneTimelineTime(event, true)
    }, [updateSceneTimelineTime])
    /** Switch between the Expert editor and its full scene preview. */
    const togglePreviewMode = useCallback(() => {
        __.ui.replay?.pause?.()
        setPreviewFullscreen(isFullscreen => !isFullscreen)
    }, [])
    const previewAspectRatio = selectedFormat?.locked === true && Number.isFinite(selectedRatio) && selectedRatio > 0
        ? selectedRatio
        : null
    const previewBackdropContainer = typeof document !== 'undefined'
        ? document.getElementById('lgs1920-container')
        : null
    /** Flush the latest panel layout and serialize writes to browser storage. */
    const flushSplitPositionPersistence = useCallback(() => {
        if (_splitPositionSaveTimer.current !== null) {
            globalThis.clearTimeout(_splitPositionSaveTimer.current)
            _splitPositionSaveTimer.current = null
        }
        if (!_splitPositionSavePending.current) {
            return _splitPositionSavePromise.current
        }

        const positions = {..._splitPositions.current}
        _splitPositionSavePending.current = false
        _splitPositionSavePromise.current = _splitPositionSavePromise.current
            .catch(() => undefined)
            .then(() => writeReplayExpertEditorSplitPositions(positions))
        return _splitPositionSavePromise.current
    }, [])

    /** Debounce layout writes while a splitter is moving. */
    const scheduleSplitPositionPersistence = useCallback(() => {
        if (_splitPositionSaveTimer.current !== null) {
            globalThis.clearTimeout(_splitPositionSaveTimer.current)
        }
        _splitPositionSaveTimer.current = globalThis.setTimeout(() => {
            _splitPositionSaveTimer.current = null
            void flushSplitPositionPersistence().catch(() => undefined)
        }, 150)
    }, [flushSplitPositionPersistence])

    /** Keep Web Awesome split positions controlled and persist them after resizing. */
    const updateSplitPanelPosition = useCallback(event => {
        const splitPanel = event.currentTarget
        const position = Number(splitPanel?.position)
        const splitKey = splitPanel?.dataset?.replayExpertSplit
        if (Number.isFinite(position)
            && ['timeline', 'settings', 'widgets'].includes(splitKey)
            && _splitPositions.current[splitKey] !== position) {
            const nextPositions = {..._splitPositions.current, [splitKey]: position}
            _splitPositions.current = nextPositions
            _splitPositionSavePending.current = true
            setSplitPositions(current => current[splitKey] === position ? current : nextPositions)
            scheduleSplitPositionPersistence()
        }
    }, [scheduleSplitPositionPersistence])

    useEffect(() => {
        if (typeof window === 'undefined') {
            return undefined
        }

        /** Flush the latest layout before the browser leaves the page. */
        const flushOnPageHide = () => {
            void flushSplitPositionPersistence().catch(() => undefined)
        }
        /** Commit a panel drag as soon as its pointer is released. */
        const flushAfterPointerInteraction = () => {
            if (_splitPositionSavePending.current) {
                void flushSplitPositionPersistence().catch(() => undefined)
            }
        }
        window.addEventListener('pagehide', flushOnPageHide)
        window.addEventListener('pointerup', flushAfterPointerInteraction)
        window.addEventListener('pointercancel', flushAfterPointerInteraction)
        return () => {
            window.removeEventListener('pagehide', flushOnPageHide)
            window.removeEventListener('pointerup', flushAfterPointerInteraction)
            window.removeEventListener('pointercancel', flushAfterPointerInteraction)
            flushOnPageHide()
        }
    }, [flushSplitPositionPersistence])

    useLayoutEffect(() => {
        if (isPreviewFullscreen) {
            return undefined
        }

        return listenForReplayExpertEditorSplitReposition(_layout.current, updateSplitPanelPosition)
    }, [isPreviewFullscreen, updateSplitPanelPosition])

    useLayoutEffect(() => {
        if (!isPreviewFullscreen) {
            applyReplayExpertEditorSplitPositions(_layout.current, splitPositions)
        }
    }, [isPreviewFullscreen, splitPositions])

    useLayoutEffect(() => {
        const container = document.getElementById('lgs1920-container')
        if (!container) {
            return undefined
        }
        traceReplayExpertPreparationStage('editor-layout-committed')

        const viewer = globalThis.lgs?.viewer
        const element = viewer?.container
        const canvas = viewer?.scene?.canvas
        const viewport = {width: canvas?.clientWidth, height: canvas?.clientHeight}
        if (element && viewport.width > 0 && viewport.height > 0) {
            // Keep Cesium's layout dimensions fixed so its resize loop cannot change the projection.
            _previewSurface.current = {
                element,
                viewport,
                viewer,
            }
            element.style.setProperty('--replay-expert-preview-surface-width', `${viewport.width}px`)
            element.style.setProperty('--replay-expert-preview-surface-height', `${viewport.height}px`)
            element.classList.add('replay-expert-editor-preview-surface')
        }

        container.classList.add('lgs-replay-expert-editor-active')
        document.body.classList.add('lgs-replay-expert-editor-active')
        $video.replayExpertEditorActive = true
        requestSceneRender(viewer?.scene)
        const editorFirstFrame = requestAnimationFrame(() => {
            traceReplayExpertPreparationStage('editor-next-animation-frame')
        })

        return () => {
            cancelAnimationFrame(editorFirstFrame)
            if (_previewSurface.current) {
                element.classList.remove('replay-expert-editor-preview-surface')
                element.style.removeProperty('--replay-expert-preview-surface-width')
                element.style.removeProperty('--replay-expert-preview-surface-height')
                element.style.removeProperty('--replay-expert-preview-surface-transform')
                element.style.removeProperty('--replay-expert-preview-surface-clip')
                for (const property of [
                    '--replay-expert-preview-viewer-left',
                    '--replay-expert-preview-viewer-top',
                    '--replay-expert-preview-viewer-width',
                    '--replay-expert-preview-viewer-height',
                    '--replay-expert-preview-viewer-clip',
                ]) {
                    element.style.removeProperty(property)
                }
                _previewSurface.current = null
            }
            for (const property of [
                '--replay-expert-preview-surface-transform',
                '--replay-expert-preview-surface-clip',
                '--replay-expert-preview-surface-width',
                '--replay-expert-preview-surface-height',
                '--replay-expert-preview-viewer-left',
                '--replay-expert-preview-viewer-top',
                '--replay-expert-preview-viewer-width',
                '--replay-expert-preview-viewer-height',
                '--replay-expert-preview-viewer-clip',
                '--replay-expert-preview-visible-viewer-clip',
                '--replay-expert-preview-cropper-clip',
                '--replay-expert-preview-visible-viewer-left',
                '--replay-expert-preview-visible-viewer-top',
                '--replay-expert-preview-visible-viewer-right',
                '--replay-expert-preview-visible-viewer-bottom',
                '--replay-expert-preview-cam-ball-clip',
            ]) {
                document.body.style.removeProperty(property)
            }
            document.body.classList.remove('lgs-replay-expert-editor-active')
            container.classList.remove(
                'lgs-replay-expert-editor-active',
                'lgs-replay-expert-editor-fullscreen',
                'lgs-replay-expert-editor-header-bottom',
            )
            $video.replayExpertEditorActive = false
            if (viewer && !viewer.isDestroyed?.()) {
                viewer.forceResize?.()
                requestSceneRender(viewer.scene)
            }
        }
    }, [$video])

    // Header edge changes can move the preview without resizing its bounds.
    useLayoutEffect(() => {
        const editorContainer = document.getElementById('lgs1920-container')
        editorContainer?.classList.toggle('lgs-replay-expert-editor-fullscreen', isPreviewFullscreen)
        editorContainer?.classList.toggle(
            'lgs-replay-expert-editor-header-bottom',
            preparationHeaderPosition === 'bottom',
        )
        const element = _previewArea.current
        if (!element) {
            return undefined
        }

        const surface = _previewSurface.current
        const cropperSurface = document.querySelector('.replay-expert-editor__cropper-surface')
        let cameraReadoutFrame = null
        let cameraReadoutAttempts = 0
        /** Measure the split panel once and update the map and crop with the same scale. */
        const updateLayout = () => {
            const layout = applyPreviewLayout(element, surface, previewAspectRatio)
            if (layout && surface && isPreviewFullscreen) {
                if (cameraReadoutFrame !== null) {
                    cancelAnimationFrame(cameraReadoutFrame)
                }
                cameraReadoutAttempts = 0
                const positionReadout = () => {
                    cameraReadoutFrame = null
                    if (!positionCameraAdjustmentReadout(element, surface, layout)
                        && cameraReadoutAttempts < 12) {
                        cameraReadoutAttempts += 1
                        cameraReadoutFrame = requestAnimationFrame(positionReadout)
                    }
                }
                cameraReadoutFrame = requestAnimationFrame(positionReadout)
            }
        }
        updateLayout()

        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateLayout) : null
        observer?.observe(element)
        if (cropperSurface) {
            observer?.observe(cropperSurface)
        }
        window.addEventListener('resize', updateLayout)
        return () => {
            observer?.disconnect()
            window.removeEventListener('resize', updateLayout)
            if (cameraReadoutFrame !== null) {
                cancelAnimationFrame(cameraReadoutFrame)
            }
        }
    }, [isPreviewFullscreen, preparationHeaderPosition, previewAspectRatio])

    /** Commit the live crop before leaving Expert preparation. */
    const exitEditor = useCallback(async () => {
        const sceneTransitionRevision = beginReplaySceneExitTransition({
            mode: 'Expert',
            message: 'Synchronizing Replay layout…',
        })
        try {
            __.ui.replay?.pause?.()
            await __.ui.widgetManager.syncCropDimensionsFromElement($cropper.id, true, 'editing-exit')
            const journey = currentReplayJourney()
            __.ui.replay?.syncPreparationCameraComposition?.()
            await flushJourneyReplayStartPositionPersistence(journey)
            await flushJourneyReplayCameraPersistence(journey)
            cancelVideoEditing({sceneTransitionRevision})
        }
        catch (error) {
            finishReplaySceneTransition(sceneTransitionRevision, {force: true})
            throw error
        }
    }, [$cropper.id])

    const previewAction = isPreviewFullscreen
        ? UI_ACTIONS.openReplayExpertEditor
        : UI_ACTIONS.showReplayExpertScene
    const previewArea = (
        <main slot={expertPanelSlot}
              className="replay-expert-editor__preview-area"
              ref={_previewArea}
              style={{pointerEvents: 'none'}}
              aria-label="Video preview"/>
    )
    const widgetPanelContent = (
        <>
            <div className="replay-expert-editor__widget-toolbar" role="group" aria-label="Video widget actions">
                <ReplayExpertWidgetAddDropdown
                    groups={WIDGET_GROUPS}
                    triggerAction={UI_ACTIONS.addReplayExpertWidget}
                    triggerAppearance="filled"
                    placement="right-start"
                />
            </div>
            <WidgetsOrderingPanelContent
                widgetsBoard={VIDEO_WIDGETS_BOARD}
                externalScrollbar
                timelineTracks={expertTimelineTracks}
                onActivateDisabledWidget={activateDisabledWidget}
            />
        </>
    )
    const widgetPanel = (
        <aside slot={toolsPanelSlot} className="replay-expert-editor__right-panel" aria-label="Replay tools">
            <JourneyReplayDrawer
                embedded
                embeddedPanel="tools"
                embeddedWidgetsContent={widgetPanelContent}
            />
        </aside>
    )
    const scenePlaybackControls = (
        <>
            <span slot="playback-current">{formatReplayPlaybackTime(sceneSeekPositionMillis)}</span>
            <span slot="playback-total">{formatReplayPlaybackTime(sceneSeekDurationMillis)}</span>
        </>
    )
    return (
        <div className={`replay-expert-editor wa-theme-lgs1920${isPreviewFullscreen ? ' replay-expert-editor--scene-preview' : ''}`}
             data-capture-exclude="">
            {previewBackdropContainer && createPortal(<ReplayExpertPreviewBackdrop/>, previewBackdropContainer)}
            <ReplayVideoPreparationHeader
                title={trackLabel}
                position={preparationHeaderPosition}
                titleAction={(
                    <WaButton size="s" variant="brand" appearance="outlined" onClick={togglePreviewMode}>
                        <WaIcon slot="start" {...previewAction.icon} aria-hidden="true"/>
                        {previewAction.label}
                    </WaButton>
                )}
                summaryItems={videoSummaryItems}
                actions={(
                    <>
                        <div className="replay-expert-editor__toolbar-controls" role="group" aria-label="Replay Expert toolbar controls">
                            <ReplayExpertWidgetAddDropdown groups={WIDGET_GROUPS} triggerVariant="brand"/>
                            <ReplayDisplayMenu showCamPreview={isPreviewFullscreen}/>
                            <div className="replay-expert-editor__advanced-camera-action-slot" ref={setAdvancedCameraActionPortalTarget}/>
                        </div>
                        {video.replayExpertEditorActive === true && (
                            <div className="replay-expert-editor__recording-controls" role="group" aria-label="Replay recording controls">
                                {isPreviewFullscreen && (
                                    <>
                                        <WaTooltip
                                            for={REPLAY_EXPERT_SCENE_SETTINGS_BUTTON_ID}
                                            placement={preparationHeaderPosition === 'bottom' ? 'top' : 'bottom'}
                                        >
                                            {UI_ACTIONS.openReplayExpertSceneSettings.label}
                                        </WaTooltip>
                                        <WaButton
                                            id={REPLAY_EXPERT_SCENE_SETTINGS_BUTTON_ID}
                                            className="replay-expert-editor__settings-button"
                                            size="s"
                                            variant="brand"
                                            appearance="plain"
                                            aria-label={UI_ACTIONS.openReplayExpertSceneSettings.label}
                                            onClick={togglePreviewMode}
                                        >
                                            <WaIcon {...UI_ACTIONS.openReplayExpertSceneSettings.icon} aria-hidden="true"/>
                                        </WaButton>
                                    </>
                                )}
                                <ReplayExpertDryRunToggle/>
                                <VideoRecordingSettingsToolbar
                                    mainTheme
                                    mode="actions"
                                    timelineSettings
                                    recordingActionOnly
                                    showActionLabels
                                />
                            </div>
                        )}
                        <WaButton className="replay-expert-editor__exit-button" size="s" appearance="outlined" onClick={exitEditor}>
                            <WaIcon slot="start" {...UI_ACTIONS.exit.icon} aria-hidden="true"/>
                            {UI_ACTIONS.exit.label}
                        </WaButton>
                    </>
                )}
                secondaryContent={isPreviewFullscreen && (
                    <div className="replay-expert-editor__scene-timeline">
                        {sceneSeekRange?.hasIntroOutro && (
                            <WaSwitch
                                className="replay-expert-editor__scene-intro-outro-switch"
                                size="xs"
                                label-at-start
                                width-auto
                                checked={includeIntroOutroInSceneSeek}
                                aria-label="Include intro and outro in the scene seek"
                                onChange={event => setIncludeIntroOutroInSceneSeek(Boolean(
                                    event.currentTarget?.checked ?? event.target?.checked,
                                ))}
                            >
                                {UI_LABELS.introOutro}
                            </WaSwitch>
                        )}
                        <WaSlider
                            className="replay-expert-editor__scene-timeline-slider"
                            aria-label={UI_LABELS.replayTimelinePosition}
                            size="s"
                            variant="brand"
                            min={0}
                            max={Math.max(sceneSeekSpanMillis, 1)}
                            step={1}
                            value={sceneSeekPositionMillis}
                            disabled={!sceneSeekRange || sceneSeekSpanMillis <= 0 || videoCaptureActive}
                            withTooltip
                            valueFormatter={formatSceneTimelinePosition}
                            onInput={handleSceneTimelineInput}
                            onChange={handleSceneTimelineChange}
                        />
                        <ReplayTimelineContent id={REPLAY_TIMELINE_WIDGET}
                                               previewRef={_timelinePreview}
                                               onSeekRangeChange={handleSceneSeekRangeChange}
                                               includeIntroOutroInSeek={includeIntroOutroInSceneSeek}
                                               playbackOnly
                                               playbackControls={scenePlaybackControls}/>
                    </div>
                )}
            />

            <ReplayExpertPreviewCropZone key={main.theJourney?.slug} context={$cropper}/>
            <ReplayWidgetGuides/>
            <WidgetContextMenu/>
            <WidgetGridOverlay widgetsBoard={VIDEO_WIDGETS_BOARD}/>
            <ReplayCameraCamBall key="replay" mainScene={false} compactPreview={!isPreviewFullscreen}/>
            <CameraPivotPositioningControls mainScene={false} compactPreview={!isPreviewFullscreen}/>
            {isPreviewFullscreen && (
                <CameraAdjustmentOverlay/>
            )}

            <div ref={_layout} className="replay-expert-editor__layout">
                {isPreviewFullscreen ? (
                    previewArea
                ) : (
                    <WaSplitPanel className="replay-expert-editor__bottom-split"
                                  orientation="vertical"
                                  position={splitPositions.timeline}
                                  primary="end"
                                  aria-label="Resize Replay timeline"
                                  data-replay-expert-split="timeline">
                        <div slot="start" className="replay-expert-editor__workspace">
                            <WaSplitPanel className="replay-expert-editor__expert-split"
                                          position={splitPositions.settings}
                                          primary={expertPanelSlot}
                                          aria-label="Resize Replay Expert settings panel"
                                          data-replay-expert-split="settings">
                                <DrawerExpertReplay
                                    panelSlot={expertPanelSlot}
                                    advancedCameraActionPortalTarget={advancedCameraActionPortalTarget}
                                />

                                <WaSplitPanel slot={toolsPanelSlot}
                                              className="replay-expert-editor__tools-split"
                                              position={splitPositions.widgets}
                                              primary={toolsPanelSlot}
                                              aria-label="Resize video widgets panel"
                                              data-replay-expert-split="widgets">
                                    {previewArea}
                                    {widgetPanel}
                                </WaSplitPanel>
                            </WaSplitPanel>
                        </div>
                        <div slot="end" className="replay-expert-editor__timeline-host">
                            <ReplayTimelineContent id={REPLAY_TIMELINE_WIDGET}
                                                   previewRef={_timelinePreview}/>
                        </div>
                    </WaSplitPanel>
                )}
            </div>
        </div>
    )
}

ReplayExpertEditor.displayName = 'ReplayExpertEditor'
