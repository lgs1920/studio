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
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {JourneyReplayDrawer} from './JourneyReplayDrawer'
import {ReplayWidgetGuides} from '@Components/MainUI/video/ReplayWidgetGuides'
import {CameraAdjustmentOverlay} from '@Components/MainUI/CameraAdjustmentOverlay'
import {ReplayCameraCamBall} from './ReplayCameraCamBall'
import {cancelVideoEditing} from '@Components/MainUI/video/videoEditingCleanup'
import {WidgetContextMenu} from '@Components/MainUI/widgets/WidgetContextMenu'
import {WidgetGridOverlay} from '@Components/MainUI/widgets/WidgetGridOverlay'
import {WidgetsPanelContent} from '@Components/MainUI/widgets/WidgetsPanelContent'
import {WidgetsOrderingPanelContent} from '@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent'
import {END, JOURNEY_WIDGETS, MULTI_PURPOSE_WIDGETS, REPLAY_TIMELINE_WIDGET, START, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {createPortal} from 'react-dom'
import {ReplayTimelineContent} from '@Components/MainUI/widgets/list/ReplayTimelineContent'
import {ReplayExpertPreviewCropZone} from './ReplayExpertPreviewCropZone'
import {ReplayExpertPreviewBackdrop} from './ReplayExpertPreviewBackdrop'
import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {fitReplayExpertPreview} from './replayExpertPreviewLayout'
import {readReplayExpertEditorSplitPositions, writeReplayExpertEditorSplitPositions} from './replayExpertEditorLayoutStore'
import {WaButton, WaIcon, WaSplitPanel} from '@awesome.me/webawesome/dist/react'
import {requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {useSnapshot} from 'valtio'
import './ReplayExpertEditor.css'

const WIDGET_GROUPS = [MULTI_PURPOSE_WIDGETS, JOURNEY_WIDGETS]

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

/** Fit the viewer and size its overlay from the rendered Cesium canvas bounds. */
const applyPreviewLayout = (area, surface, aspectRatio) => {
    if (!area || !surface) {
        return
    }

    const surfaceStyle = surface.element.style
    const areaBounds = area.getBoundingClientRect()
    const layout = fitReplayExpertPreview(surface.viewport, areaBounds, aspectRatio)
    if (!layout) {
        surfaceStyle.removeProperty('--replay-expert-preview-surface-clip')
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
    const bodyStyle = document.body.style
    // Use the exact visible map rectangle for both the crop mask and CamBall.
    bodyStyle.setProperty('--replay-expert-preview-surface-transform', transform)
    bodyStyle.setProperty('--replay-expert-preview-surface-clip', surfaceClip)
    bodyStyle.setProperty('--replay-expert-preview-surface-width', `${surface.viewport.width}px`)
    bodyStyle.setProperty('--replay-expert-preview-surface-height', `${surface.viewport.height}px`)

    const canvasBounds = surface.viewer.scene.canvas.getBoundingClientRect()
    const previewBounds = area.getBoundingClientRect()
    const visibleViewer = {
        left: Math.max(0, canvasBounds.left, previewBounds.left),
        top: Math.max(0, canvasBounds.top, previewBounds.top),
        right: Math.min(window.innerWidth, canvasBounds.right, previewBounds.right),
        bottom: Math.min(window.innerHeight, canvasBounds.bottom, previewBounds.bottom),
    }
    const hasVisibleViewer = visibleViewer.right > visibleViewer.left && visibleViewer.bottom > visibleViewer.top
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
    const {drawer: replayDrawerPlacement} = useSnapshot(lgs.editorSettingsProxy.menu)
    const expertPanelSlot = replayDrawerPlacement === END ? END : START
    const toolsPanelSlot = expertPanelSlot === START ? END : START
    const _previewArea = useRef(null)
    const _previewSurface = useRef(null)
    const [splitPositions, setSplitPositions] = useState(readReplayExpertEditorSplitPositions)
    const _splitPositions = useRef(splitPositions)
    const _splitPositionSaveTimer = useRef(null)
    const _splitPositionSavePending = useRef(false)
    const [isPreviewFullscreen, setPreviewFullscreen] = useState(false)
    const previewFormat = video.ratio ?? '0x0'
    const trackLabel = main.theTrack?.title
        ?? main.theJourney?.title
        ?? main.theJourney?.name
        ?? main.theJourney?.slug
        ?? 'Journey preview'
    const videoFormats = globalThis.lgs?.configuration?.videoFormats ?? []
    const selectedFormat = videoFormats.find(format => format.value === previewFormat)
    const selectedRatio = Number(selectedFormat?.aspectRatio)
    const previewAspectRatio = selectedFormat?.locked === true && Number.isFinite(selectedRatio) && selectedRatio > 0
        ? selectedRatio
        : null
    const previewBackdropContainer = !isPreviewFullscreen && typeof document !== 'undefined'
        ? document.getElementById('lgs1920-container')
        : null
    /** Flush the latest panel layout to browser storage. */
    const flushSplitPositionPersistence = useCallback(() => {
        if (_splitPositionSaveTimer.current !== null) {
            globalThis.clearTimeout(_splitPositionSaveTimer.current)
            _splitPositionSaveTimer.current = null
        }
        if (_splitPositionSavePending.current) {
            _splitPositions.current = writeReplayExpertEditorSplitPositions(_splitPositions.current)
            _splitPositionSavePending.current = false
        }
    }, [])

    /** Debounce layout writes while a splitter is moving. */
    const scheduleSplitPositionPersistence = useCallback(() => {
        if (_splitPositionSaveTimer.current !== null) {
            globalThis.clearTimeout(_splitPositionSaveTimer.current)
        }
        _splitPositionSaveTimer.current = globalThis.setTimeout(() => {
            _splitPositionSaveTimer.current = null
            flushSplitPositionPersistence()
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

        window.addEventListener('pagehide', flushSplitPositionPersistence)
        return () => {
            window.removeEventListener('pagehide', flushSplitPositionPersistence)
            flushSplitPositionPersistence()
        }
    }, [flushSplitPositionPersistence])

    useLayoutEffect(() => {
        const container = document.getElementById('lgs1920-container')
        if (!container) {
            return undefined
        }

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

        return () => {
            if (_previewSurface.current) {
                element.classList.remove('replay-expert-editor-preview-surface')
                element.style.removeProperty('--replay-expert-preview-surface-width')
                element.style.removeProperty('--replay-expert-preview-surface-height')
                element.style.removeProperty('--replay-expert-preview-surface-transform')
                element.style.removeProperty('--replay-expert-preview-surface-clip')
                _previewSurface.current = null
            }
            for (const property of [
                '--replay-expert-preview-surface-transform',
                '--replay-expert-preview-surface-clip',
                '--replay-expert-preview-surface-width',
                '--replay-expert-preview-surface-height',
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
            container.classList.remove('lgs-replay-expert-editor-active', 'lgs-replay-expert-editor-fullscreen')
            $video.replayExpertEditorActive = false
            if (viewer && !viewer.isDestroyed?.()) {
                viewer.forceResize?.()
                requestSceneRender(viewer.scene)
            }
        }
    }, [$video])

    useLayoutEffect(() => {
        document.getElementById('lgs1920-container')?.classList.toggle('lgs-replay-expert-editor-fullscreen', isPreviewFullscreen)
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
    }, [isPreviewFullscreen, previewAspectRatio])

    /** Commit the live crop before leaving Expert preparation. */
    const exitEditor = useCallback(async () => {
        await __.ui.widgetManager.syncCropDimensionsFromElement($cropper.id, true, 'editing-exit')
        cancelVideoEditing()
    }, [$cropper.id])

    const previewAction = isPreviewFullscreen
        ? UI_ACTIONS.openReplayExpertEditor
        : UI_ACTIONS.showReplayExpertScene
    const previewArea = (
        <main slot={expertPanelSlot}
              className="replay-expert-editor__preview-area"
              ref={_previewArea}
              style={{pointerEvents: 'none'}}
              aria-label="Video preview">
            {!isPreviewFullscreen && (
                <div className="replay-expert-editor__preview-caption">
                    <span>{'Full output frame'}</span>
                    <span>{'Canvas resizes to the available monitor area'}</span>
                </div>
            )}
        </main>
    )
    const widgetPanelContent = (
        <>
            <h2 className="replay-expert-editor__panel-heading">{'Video widgets'}</h2>
            <WidgetsPanelContent groups={WIDGET_GROUPS} embedded showGridOverlay={!isPreviewFullscreen}/>
            <WidgetsOrderingPanelContent widgetsBoard={VIDEO_WIDGETS_BOARD}/>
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
    return (
        <div className="replay-expert-editor wa-theme-lgs1920" data-capture-exclude="">
            {previewBackdropContainer && createPortal(<ReplayExpertPreviewBackdrop/>, previewBackdropContainer)}
            <header className="replay-expert-editor__header">
                <div className="replay-expert-editor__brand">
                    <WaIcon {...UI_ICONS.journey} aria-hidden="true"/>
                    <strong title={trackLabel}>{trackLabel}</strong>
                </div>
                <div className="replay-expert-editor__actions">
                    <WaButton size="s" appearance="outlined" onClick={() => setPreviewFullscreen(value => !value)}>
                        <WaIcon {...previewAction.icon} aria-hidden="true"/>
                        {previewAction.label}
                    </WaButton>
                    <WaButton className="replay-expert-editor__exit-button" size="s" appearance="plain" onClick={exitEditor}>
                        <WaIcon {...UI_ACTIONS.exit.icon} aria-hidden="true"/>
                        {UI_ACTIONS.exit.label}
                    </WaButton>
                </div>
            </header>

            <ReplayExpertPreviewCropZone key={main.theJourney?.slug} context={$cropper}/>
            <ReplayWidgetGuides/>
            <WidgetContextMenu/>
            {isPreviewFullscreen && <WidgetGridOverlay widgetsBoard={VIDEO_WIDGETS_BOARD}/>}
            <ReplayCameraCamBall key="replay" mainScene={false} compactPreview={!isPreviewFullscreen}/>
            {isPreviewFullscreen && (
                <CameraAdjustmentOverlay/>
            )}

            <div className="replay-expert-editor__layout">
                {isPreviewFullscreen ? (
                    previewArea
                ) : (
                    <WaSplitPanel className="replay-expert-editor__bottom-split"
                                  orientation="vertical"
                                  position={splitPositions.timeline}
                                  primary="end"
                                  aria-label="Resize Replay timeline"
                                  data-replay-expert-split="timeline"
                                  onWaReposition={updateSplitPanelPosition}>
                        <div slot="start" className="replay-expert-editor__workspace">
                            <WaSplitPanel className="replay-expert-editor__expert-split"
                                          position={splitPositions.settings}
                                          primary={expertPanelSlot}
                                          aria-label="Resize Replay Expert settings panel"
                                          data-replay-expert-split="settings"
                                          onWaReposition={updateSplitPanelPosition}>
                                <aside slot={expertPanelSlot} className="replay-expert-editor__left-panel" aria-label="Replay Expert settings">
                                    <div className="replay-expert-editor__panel-heading">
                                        <h2>{'Replay Expert'}</h2>
                                    </div>
                                    <JourneyReplayDrawer embedded embeddedPanel="expert"/>
                                </aside>

                                <WaSplitPanel slot={toolsPanelSlot}
                                              className="replay-expert-editor__tools-split"
                                              position={splitPositions.widgets}
                                              primary={toolsPanelSlot}
                                              aria-label="Resize video widgets panel"
                                              data-replay-expert-split="widgets"
                                              onWaReposition={updateSplitPanelPosition}>
                                    {previewArea}
                                    {widgetPanel}
                                </WaSplitPanel>
                            </WaSplitPanel>
                        </div>
                        <div slot="end" className="replay-expert-editor__timeline-host">
                            <ReplayTimelineContent id={REPLAY_TIMELINE_WIDGET}/>
                        </div>
                    </WaSplitPanel>
                )}
            </div>
        </div>
    )
}

ReplayExpertEditor.displayName = 'ReplayExpertEditor'
