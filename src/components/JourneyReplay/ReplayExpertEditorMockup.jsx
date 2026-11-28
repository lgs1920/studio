/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertEditorMockup.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-28
 * Last modified: 2026-11-28
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {REPLAY_TIMELINE_WIDGET} from '@Core/constants'
import {ReplayTimelineContent} from '@Components/MainUI/widgets/list/ReplayTimelineContent'
import {CropOverlay} from '@Components/ToolsUI/cropper/CropOverlay'
import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaButton, WaIcon, WaOption, WaSelect, WaSplitPanel} from '@awesome.me/webawesome/dist/react'
import {requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import {useCallback, useEffect, useRef, useState} from 'react'
import {useSnapshot} from 'valtio'
import './ReplayExpertEditorMockup.css'

const MOCKUP_WIDGETS = Object.freeze([
    {id: 'journey-stats', label: 'Journey stats', detail: 'Distance, duration and pace', icon: UI_ICONS.journey},
    {id: 'profile', label: 'Elevation profile', detail: 'Follow the route profile', icon: UI_ICONS.elevationProfile},
    {id: 'compass', label: 'Compass', detail: 'Heading and camera direction', icon: UI_ICONS.compass},
    {id: 'credits', label: 'Credits', detail: 'Source and map attribution', icon: UI_ICONS.info},
])

const MOCKUP_SCENE_WIDGETS = Object.freeze([
    {id: 'stats', label: 'Journey stats', detail: 'Visible for the full Replay'},
    {id: 'profile', label: 'Elevation profile', detail: 'Visible from 00:08 to 00:38'},
    {id: 'logo', label: 'Logo', detail: 'Pinned to the upper right'},
])

/** Capture the initial camera projection and output-frame size for temporary zoom. */
const captureReplayExpertMockupZoom = (camera, frameBounds) => {
    const frustum = camera?.frustum
    const aspectRatio = Number(frustum?.aspectRatio)
    const width = Number(frameBounds?.width)
    const height = Number(frameBounds?.height)
    if (!frustum || !Number.isFinite(aspectRatio) || aspectRatio <= 0
        || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        return null
    }

    const fov = Number(frustum.fov)
    if (Number.isFinite(fov)) {
        const verticalFov = Number(frustum.fovy)
        const baseVerticalFov = Number.isFinite(verticalFov)
            ? verticalFov
            : (aspectRatio >= 1
                ? 2 * Math.atan(Math.tan(fov / 2) / aspectRatio)
                : fov)
        return {
            camera,
            projection: 'perspective',
            fov,
            baseVerticalFov,
            frameArea: width * height,
        }
    }

    const orthographicWidth = Number(frustum.width)
    if (Number.isFinite(orthographicWidth) && orthographicWidth > 0) {
        return {
            camera,
            projection: 'orthographic',
            width: orthographicWidth,
            frameArea: width * height,
        }
    }

    return null
}

/** Scale the temporary Cesium zoom with the visible video frame area. */
const applyReplayExpertMockupZoom = (camera, frameBounds, zoomState) => {
    const frustum = camera?.frustum
    const width = Number(frameBounds?.width)
    const height = Number(frameBounds?.height)
    if (!frustum || !zoomState || zoomState.camera !== camera
        || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        return
    }

    const areaScale = Math.sqrt((width * height) / zoomState.frameArea)
    if (!Number.isFinite(areaScale) || areaScale <= 0) {
        return
    }

    if (zoomState.projection === 'perspective' && Number.isFinite(Number(frustum.fov))) {
        const aspectRatio = Number(frustum.aspectRatio)
        if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) {
            return
        }

        const verticalFov = Math.min(
            2 * Math.PI / 3,
            Math.max(Math.PI / 36, 2 * Math.atan(Math.tan(zoomState.baseVerticalFov / 2) / areaScale)),
        )
        frustum.fov = aspectRatio >= 1
            ? 2 * Math.atan(Math.tan(verticalFov / 2) * aspectRatio)
            : verticalFov
        return
    }

    if (zoomState.projection === 'orthographic' && Number.isFinite(Number(frustum.width))) {
        frustum.width = zoomState.width / areaScale
    }
}

/** Restore the camera projection before leaving the editor mockup. */
const restoreReplayExpertMockupZoom = zoomState => {
    const frustum = zoomState?.camera?.frustum
    if (zoomState?.projection === 'perspective' && Number.isFinite(Number(frustum?.fov))) {
        frustum.fov = zoomState.fov
    }
    else if (zoomState?.projection === 'orthographic' && Number.isFinite(Number(frustum?.width))) {
        frustum.width = zoomState.width
    }
}

/** Keep Cesium across the workspace and fit its temporary zoom to the output frame. */
const resizeReplayExpertMockupViewer = (previewArea, previewFrame, zoomState) => {
    const viewer = globalThis.lgs?.viewer
    if (!viewer?.scene) {
        return
    }

    const container = document.getElementById('lgs1920-container')
    const viewerElement = document.getElementById('cesium-viewer')
    const workspaceBounds = previewArea?.getBoundingClientRect?.()
    const frameBounds = previewFrame?.getBoundingClientRect?.()
    const containerBounds = container?.getBoundingClientRect?.()
    if (viewerElement && workspaceBounds && containerBounds
        && workspaceBounds.width > 0 && workspaceBounds.height > 0) {
        const top = workspaceBounds.top - containerBounds.top
        const right = containerBounds.right - workspaceBounds.right
        const bottom = containerBounds.bottom - workspaceBounds.bottom
        const left = workspaceBounds.left - containerBounds.left
        viewerElement.style.inset = `${top}px ${right}px ${bottom}px ${left}px`
    }

    viewer.forceResize?.()
    if (frameBounds?.width > 0 && frameBounds?.height > 0) {
        const camera = viewer.camera
        if (zoomState && !zoomState.current) {
            zoomState.current = captureReplayExpertMockupZoom(camera, frameBounds)
        }
        applyReplayExpertMockupZoom(camera, frameBounds, zoomState?.current)
    }
    requestSceneRender(viewer.scene)
}

/** Remove the mockup query parameter while preserving other URL state. */
const removeReplayExpertMockupQuery = () => {
    if (typeof window === 'undefined') {
        return
    }

    const url = new URL(window.location.href)
    url.searchParams.delete('replay-expert-mockup')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

/** Render the video editor layout mockup around the live Cesium viewer. */
export const ReplayExpertEditorMockup = ({onClose}) => {
    const video = useSnapshot(lgs.stores.ui.video)
    const main = useSnapshot(lgs.stores.main)
    const _previewArea = useRef(null)
    const _previewFrame = useRef(null)
    const _viewerInset = useRef(null)
    const _viewerResizeFrame = useRef(null)
    const _cameraZoom = useRef(null)
    const [isPreviewFullscreen, setPreviewFullscreen] = useState(false)
    const [previewSize, setPreviewSize] = useState(null)
    const [previewMask, setPreviewMask] = useState(null)
    const [previewFormat, setPreviewFormat] = useState(() => video.ratio ?? '0x0')
    const journeyLabel = main.theJourney?.title ?? main.theJourney?.name ?? main.theJourney?.slug ?? 'Journey preview'
    const videoFormats = globalThis.lgs?.configuration?.videoFormats ?? []
    const selectedFormat = videoFormats.find(format => format.value === previewFormat)
    const selectedRatio = Number(selectedFormat?.aspectRatio)
    const isRatioLocked = selectedFormat?.locked === true && Number.isFinite(selectedRatio) && selectedRatio > 0

    /** Coalesce splitter movement into one Cesium resize per animation frame. */
    const scheduleViewerResize = useCallback(() => {
        if (_viewerResizeFrame.current !== null) {
            return
        }

        _viewerResizeFrame.current = requestAnimationFrame(() => {
            _viewerResizeFrame.current = null
            resizeReplayExpertMockupViewer(_previewArea.current, _previewFrame.current, _cameraZoom)
        })
    }, [])

    /** Keep the mockup selector aligned with the active output format without writing it back. */
    const updatePreviewFormat = useCallback(event => {
        setPreviewFormat(event?.target?.value ?? '0x0')
    }, [])

    useEffect(() => {
        setPreviewFormat(video.ratio ?? '0x0')
    }, [video.ratio])

    /** Fit the selected output ratio inside the available preview area. */
    const updatePreviewSize = useCallback(() => {
        const bounds = _previewArea.current?.getBoundingClientRect?.()
        if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
            return
        }

        const ratio = isRatioLocked ? selectedRatio : bounds.width / bounds.height
        const width = Math.min(bounds.width, bounds.height * ratio)
        const height = width / ratio
        setPreviewSize(current => current?.width === width && current?.height === height
            ? current
            : {width, height})
    }, [isRatioLocked, selectedRatio])

    /** Reuse the cropper's clip path to leave the output frame clear. */
    const updatePreviewMask = useCallback(() => {
        const areaBounds = _previewArea.current?.getBoundingClientRect?.()
        const frameBounds = _previewFrame.current?.getBoundingClientRect?.()
        if (!areaBounds || !frameBounds || areaBounds.width <= 0 || areaBounds.height <= 0
            || frameBounds.width <= 0 || frameBounds.height <= 0) {
            setPreviewMask(null)
            return
        }

        const crop = {
            left: frameBounds.left - areaBounds.left,
            top: frameBounds.top - areaBounds.top,
            width: frameBounds.width,
            height: frameBounds.height,
        }
        const clipPath = globalThis.__?.ui?.widgetManager?.openWindowInOverlay?.(crop)
        if (!clipPath) {
            setPreviewMask(null)
            return
        }

        setPreviewMask(current => current?.clipPath === clipPath ? current : {crop, clipPath})
    }, [])

    useEffect(() => {
        const container = document.getElementById('lgs1920-container')
        if (!container) {
            return undefined
        }

        container.classList.add('lgs-replay-expert-editor-active')
        const viewerElement = document.getElementById('cesium-viewer')
        _viewerInset.current = viewerElement?.style.inset ?? ''
        const frame = requestAnimationFrame(() => resizeReplayExpertMockupViewer(_previewArea.current, _previewFrame.current, _cameraZoom))

        return () => {
            cancelAnimationFrame(frame)
            if (_viewerResizeFrame.current !== null) {
                cancelAnimationFrame(_viewerResizeFrame.current)
                _viewerResizeFrame.current = null
            }
            restoreReplayExpertMockupZoom(_cameraZoom.current)
            _cameraZoom.current = null
            container.classList.remove('lgs-replay-expert-editor-active')
            container.classList.remove('lgs-replay-expert-editor-fullscreen')
            const activeViewerElement = document.getElementById('cesium-viewer')
            if (activeViewerElement) {
                activeViewerElement.style.inset = _viewerInset.current ?? ''
            }
            queueMicrotask(() => resizeReplayExpertMockupViewer())
        }
    }, [])

    useEffect(() => {
        const container = document.getElementById('lgs1920-container')
        if (!container) {
            return undefined
        }

        container.classList.toggle('lgs-replay-expert-editor-fullscreen', isPreviewFullscreen)
        const frame = requestAnimationFrame(() => resizeReplayExpertMockupViewer(_previewArea.current, _previewFrame.current, _cameraZoom))
        return () => cancelAnimationFrame(frame)
    }, [isPreviewFullscreen])

    useEffect(() => {
        const element = _previewArea.current
        if (!element) {
            return undefined
        }

        const updateLayout = () => {
            updatePreviewSize()
            updatePreviewMask()
            scheduleViewerResize()
        }
        updateLayout()
        if (typeof ResizeObserver === 'undefined') {
            return undefined
        }

        const observer = new ResizeObserver(updateLayout)
        observer.observe(element)
        if (_previewFrame.current) {
            observer.observe(_previewFrame.current)
        }
        return () => observer.disconnect()
    }, [scheduleViewerResize, updatePreviewMask, updatePreviewSize, isPreviewFullscreen])

    const closeMockup = useCallback(() => {
        removeReplayExpertMockupQuery()
        onClose?.()
    }, [onClose])

    const previewAction = isPreviewFullscreen ? UI_ACTIONS.reduce : UI_ACTIONS.expand
    const previewArea = (
        <main slot={isPreviewFullscreen ? undefined : 'start'}
              className="replay-expert-editor-mockup__preview-area"
              ref={_previewArea}
              aria-label="Video preview">
            {previewMask && (
                <div className="replay-expert-editor-mockup__crop-mask" aria-hidden="true">
                    <CropOverlay crop={previewMask.crop}
                                 style={{clipPath: previewMask.clipPath}}
                                 blockOutsideCrop={false}/>
                </div>
            )}
            <div className="replay-expert-editor-mockup__preview-frame"
                 ref={_previewFrame}
                 style={previewSize ? {width: `${previewSize.width}px`, height: `${previewSize.height}px`} : undefined}>
                <div className="replay-expert-editor-mockup__frame-label">
                    <span>{'OUTPUT PREVIEW'}</span>
                    <strong>{selectedFormat?.label ?? 'Free format'}</strong>
                </div>
                <div className="replay-expert-editor-mockup__safe-area" aria-hidden="true">
                    <span className="replay-expert-editor-mockup__sample-stat">{'42.8 km'}</span>
                    <span className="replay-expert-editor-mockup__sample-altitude">{'1,842 m'}</span>
                    <span className="replay-expert-editor-mockup__sample-marker"/>
                </div>
            </div>
            {!isPreviewFullscreen && (
                <div className="replay-expert-editor-mockup__preview-caption">
                    <span>{'Full output frame'}</span>
                    <span>{'Canvas resizes to the available monitor area'}</span>
                </div>
            )}
        </main>
    )

    return (
        <div className="replay-expert-editor-mockup">
            <header className="replay-expert-editor-mockup__header">
                <div className="replay-expert-editor-mockup__brand">
                    <WaIcon {...UI_ICONS.journey} aria-hidden="true"/>
                    <div>
                        <strong>{'Replay Expert'}</strong>
                        <span>{'Video editor mockup'}</span>
                    </div>
                </div>
                <div className="replay-expert-editor-mockup__journey">{journeyLabel}</div>
                <div className="replay-expert-editor-mockup__actions">
                    <span className="replay-expert-editor-mockup__mockup-tag">{'Mockup'}</span>
                    <WaButton size="s" appearance="outlined" onClick={() => setPreviewFullscreen(value => !value)}>
                        <WaIcon {...previewAction.icon} aria-hidden="true"/>
                        {previewAction.label}
                    </WaButton>
                    <WaButton size="s" appearance="filled" variant="brand" disabled>
                        <WaIcon {...UI_ACTIONS.exportReplayVideo.icon} aria-hidden="true"/>
                        {UI_ACTIONS.exportReplayVideo.label}
                    </WaButton>
                    <WaButton size="s" appearance="plain" onClick={closeMockup}>
                        <WaIcon {...UI_ACTIONS.exit.icon} aria-hidden="true"/>
                        {UI_ACTIONS.exit.label}
                    </WaButton>
                </div>
            </header>

            <div className="replay-expert-editor-mockup__layout">
                {isPreviewFullscreen ? previewArea : (
                    <WaSplitPanel className="replay-expert-editor-mockup__bottom-split"
                                  orientation="vertical"
                                  position={30}
                                  primary="end"
                                  aria-label="Resize Replay timeline"
                                  onWaReposition={scheduleViewerResize}>
                        <div slot="start" className="replay-expert-editor-mockup__workspace">
                            <WaSplitPanel className="replay-expert-editor-mockup__left-split"
                                          position={25}
                                          primary="start"
                                          aria-label="Resize Replay Expert settings panel"
                                          onWaReposition={scheduleViewerResize}>
                                <aside slot="start" className="replay-expert-editor-mockup__left-panel" aria-label="Replay Expert settings">
                                    <div className="replay-expert-editor-mockup__panel-heading">
                                        <div>
                                            <span className="replay-expert-editor-mockup__eyebrow">{'PREPARATION'}</span>
                                            <h2>{'Replay Expert'}</h2>
                                        </div>
                                        <WaIcon {...UI_ICONS.edit} aria-hidden="true"/>
                                    </div>

                                    <div className="replay-expert-editor-mockup__section-tabs" aria-label="Replay sections">
                                        <span className="is-selected">{'Replay'}</span>
                                        <span>{'Camera'}</span>
                                        <span>{'Clips'}</span>
                                    </div>

                                    <section className="replay-expert-editor-mockup__settings-section">
                                        <h3>{'Playback'}</h3>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Duration'}</span><strong>{'00:45'}</strong>
                                        </div>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Tracking'}</span><strong>{'Dynamic'}</strong>
                                        </div>
                                    </section>

                                    <section className="replay-expert-editor-mockup__settings-section">
                                        <h3>{'Camera'}</h3>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Altitude'}</span><strong>{'2,400 m'}</strong>
                                        </div>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Pitch'}</span><strong>{'-35°'}</strong>
                                        </div>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Angle'}</span><strong>{'42°'}</strong>
                                        </div>
                                        <div className="replay-expert-editor-mockup__slider" aria-hidden="true"><span/></div>
                                    </section>

                                    <section className="replay-expert-editor-mockup__settings-section">
                                        <h3>{'Video output'}</h3>
                                        <WaSelect
                                            label="Format"
                                            label-at-start
                                            size="s"
                                            appearance="filled"
                                            value={previewFormat}
                                            onChange={updatePreviewFormat}
                                        >
                                            {videoFormats.map(format => (
                                                <WaOption key={format.value} value={format.value}>{format.label}</WaOption>
                                            ))}
                                        </WaSelect>
                                        <div className="replay-expert-editor-mockup__setting-row">
                                            <span>{'Frame rate'}</span><strong>{'30 FPS'}</strong>
                                        </div>
                                    </section>

                                    <div className="replay-expert-editor-mockup__panel-note">
                                        <WaIcon {...UI_ICONS.info} aria-hidden="true"/>
                                        <span>{'Settings stay beside the preview while you refine the Replay.'}</span>
                                    </div>
                                </aside>

                                <WaSplitPanel slot="end"
                                              className="replay-expert-editor-mockup__right-split"
                                              position={32}
                                              primary="end"
                                              aria-label="Resize video widgets panel"
                                              onWaReposition={scheduleViewerResize}>
                                    {previewArea}

                                    <aside slot="end" className="replay-expert-editor-mockup__right-panel" aria-label="Video widgets">
                                        <div className="replay-expert-editor-mockup__panel-heading">
                                            <div>
                                                <span className="replay-expert-editor-mockup__eyebrow">{'COMPOSITION'}</span>
                                                <h2>{'Widgets'}</h2>
                                            </div>
                                            <span className="replay-expert-editor-mockup__count">{'3'}</span>
                                        </div>

                                        <div className="replay-expert-editor-mockup__widget-section">
                                            <h3>{'Add to video'}</h3>
                                            <div className="replay-expert-editor-mockup__widget-list">
                                                {MOCKUP_WIDGETS.map(widget => (
                                                    <article className="replay-expert-editor-mockup__widget-card" key={widget.id}>
                                                        <WaIcon {...widget.icon} aria-hidden="true"/>
                                                        <div>
                                                            <strong>{widget.label}</strong>
                                                            <span>{widget.detail}</span>
                                                        </div>
                                                        <WaButton size="s" appearance="outlined" disabled>
                                                            <WaIcon {...UI_ACTIONS.addVideoWidget.icon} aria-hidden="true"/>
                                                            {UI_ACTIONS.addVideoWidget.label}
                                                        </WaButton>
                                                    </article>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="replay-expert-editor-mockup__widget-section">
                                            <h3>{'On the canvas'}</h3>
                                            <div className="replay-expert-editor-mockup__scene-widget-list">
                                                {MOCKUP_SCENE_WIDGETS.map((widget, index) => (
                                                    <div className="replay-expert-editor-mockup__scene-widget" key={widget.id}>
                                                        <span className="replay-expert-editor-mockup__widget-order">{index + 1}</span>
                                                        <div>
                                                            <strong>{widget.label}</strong>
                                                            <span>{widget.detail}</span>
                                                        </div>
                                                        <WaIcon {...UI_ICONS.reduce} aria-hidden="true"/>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </aside>
                                </WaSplitPanel>
                            </WaSplitPanel>
                        </div>
                        <div slot="end" className="replay-expert-editor-mockup__timeline-host">
                            <ReplayTimelineContent id={REPLAY_TIMELINE_WIDGET} previewOnly/>
                        </div>
                    </WaSplitPanel>
                )}
            </div>
        </div>
    )
}

ReplayExpertEditorMockup.displayName = 'ReplayExpertEditorMockup'
