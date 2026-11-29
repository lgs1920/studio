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
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {REPLAY_TIMELINE_WIDGET, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {ReplayTimelineContent} from '@Components/MainUI/widgets/list/ReplayTimelineContent'
import {Cropper} from '@Components/ToolsUI/cropper/Cropper'
import {pickMainSceneWorldPosition} from '@Core/ui/MainSceneCameraPivot'
import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {finiteNumber, isJourneyReplayCameraActive} from '@Core/ui/replay/JourneyReplayRuntime'
import {currentReplayJourney} from '@Core/ui/replay/ReplayUserModeConstants'
import {fitReplayExpertPreview} from './replayExpertPreviewLayout'
import {readReplayExpertEditorSplitPositions, writeReplayExpertEditorSplitPositions} from './replayExpertEditorLayoutStore'
import {WaButton, WaIcon, WaOption, WaSelect, WaSplitPanel} from '@awesome.me/webawesome/dist/react'
import {requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {Cartesian2, ScreenSpaceMapCameraController} from 'cesium'
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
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

/** Apply the viewer and overlay geometry together before the next paint. */
const applyPreviewLayout = (area, surface, aspectRatio) => {
    if (!area || !surface) {
        return
    }

    const surfaceStyle = surface.element.style
    const areaBounds = area.getBoundingClientRect()
    const layout = fitReplayExpertPreview(surface.viewport, areaBounds, aspectRatio)
    if (!layout) {
        surfaceStyle.removeProperty('--replay-expert-preview-surface-clip')
        return null
    }

    const {scale, viewer} = layout
    const transform = `translate(${viewer.left}px, ${viewer.top}px) scale(${scale})`
    const surfaceClip = `inset(${viewer.blockInset}px ${viewer.inlineInset}px)`
    const areaClip = `inset(${areaBounds.top}px ${window.innerWidth - areaBounds.right}px ${window.innerHeight - areaBounds.bottom}px ${areaBounds.left}px)`
    surfaceStyle.setProperty(
        '--replay-expert-preview-surface-transform',
        transform,
    )
    surfaceStyle.setProperty('--replay-expert-preview-surface-clip', surfaceClip)
    surfaceStyle.setProperty('--replay-expert-preview-scale', String(scale))
    const bodyStyle = document.body.style
    bodyStyle.setProperty('--replay-expert-preview-surface-transform', transform)
    bodyStyle.setProperty('--replay-expert-preview-surface-clip', surfaceClip)
    bodyStyle.setProperty('--replay-expert-preview-surface-width', `${surface.viewport.width}px`)
    bodyStyle.setProperty('--replay-expert-preview-surface-height', `${surface.viewport.height}px`)
    bodyStyle.setProperty('--replay-expert-preview-area-clip', areaClip)
    refreshPreviewCropGeometry()
    return layout
}

/** Pan the live viewer from the preview frame using Cesium's translation controller. */
const createPreviewPanController = (area, scene) => {
    const controller = new ScreenSpaceMapCameraController()
    controller.inertiaEnabled = false
    /** Convert the displayed pointer to the original Cesium surface before picking. */
    controller.pickWorldPosition = (scene, point) => {
        const bounds = scene.canvas.getBoundingClientRect()
        const previewBounds = area.getBoundingClientRect()
        if (!(bounds.width > 0 && bounds.height > 0)) {
            return undefined
        }
        const position = new Cartesian2(
            (previewBounds.left + point.x - bounds.left) * scene.canvas.clientWidth / bounds.width,
            (previewBounds.top + point.y - bounds.top) * scene.canvas.clientHeight / bounds.height,
        )
        return pickMainSceneWorldPosition(scene, scene.camera, position) ?? undefined
    }
    scene.controllerHost.registerController(controller, area)
    return controller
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
    const $video = lgs.stores.ui.video
    const $cropper = lgs.stores.ui.video.cropper
    const video = useSnapshot($video)
    const main = useSnapshot(lgs.stores.main)
    const replay = useSnapshot(lgs.stores.replay)
    const cameraFlight = useOptionalSnapshot(lgs.stores.ui.mainUI?.cameraFlight)
    const _previewArea = useRef(null)
    const _previewSurface = useRef(null)
    const _videoWidgetBounds = useRef(null)
    const _focusedJourney = useRef(null)
    const [cropBoundsContainer, setCropBoundsContainer] = useState(null)
    const [splitPositions, setSplitPositions] = useState(readReplayExpertEditorSplitPositions)
    const _splitPositions = useRef(splitPositions)
    const _splitPositionSaveTimer = useRef(null)
    const _splitPositionSavePending = useRef(false)
    const [isPreviewFullscreen, setPreviewFullscreen] = useState(false)
    const previewFormat = video.ratio ?? '0x0'
    const journeyLabel = main.theJourney?.title ?? main.theJourney?.name ?? main.theJourney?.slug ?? 'Journey preview'
    const videoFormats = globalThis.lgs?.configuration?.videoFormats ?? []
    const selectedFormat = videoFormats.find(format => format.value === previewFormat)
    const selectedRatio = Number(selectedFormat?.aspectRatio)
    const previewAspectRatio = selectedFormat?.locked === true && Number.isFinite(selectedRatio) && selectedRatio > 0
        ? selectedRatio
        : null
    const canPan = !cameraFlight.running && !isJourneyReplayCameraActive(replay)
        && !video.preRecording && !video.recording && !video.exporting && !video.snapshot && !video.finalizing
    const replayAltitude = finiteNumber(replay.camera?.altitude
        ?? main.theJourney?.replay?.expert?.camera?.altitude)
    const replayAltitudeLabel = replayAltitude === null
        ? '—'
        : `${Math.round(replayAltitude).toLocaleString('en-US')} m`

    /** Keep crop bounds in the unscaled viewport coordinate space. */
    const setCropBoundsContainerElement = useCallback(element => {
        setCropBoundsContainer(current => current === element ? current : element)
    }, [])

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

    /** Apply the format to the crop itself before fitting the viewer to the new aspect ratio. */
    const updatePreviewFormat = useCallback(event => {
        const preset = lgs.configuration.videoFormats.find(format => format.value === event.target.value)
        const manager = __.ui.widgetManager
        if (!preset || !manager.getWidgetConfig($cropper.id)?.runtimeReady) {
            return
        }
        const [width, height] = preset.value.split('x').map(Number)
        const ratio = width > 0 && height > 0 ? width / height : Number.NaN
        manager.updateCropRatio($cropper.id, preset.value, ratio, preset.locked)
        $video.ratio = preset.value
        $cropper.aspectRatio = ratio
    }, [$cropper, $video])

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
        $video.replayExpertMockupActive = true
        const cameraManager = globalThis.__?.ui?.cameraManager
        if (lgs.stores.ui.mainUI?.panorama?.active) {
            cameraManager?.stopPanoramic?.()
        }
        cameraManager?.stopRotate?.()?.catch?.(error => console.warn('Could not stop the map orbit for Replay Expert', error))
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
                '--replay-expert-preview-area-clip',
            ]) {
                document.body.style.removeProperty(property)
            }
            _focusedJourney.current = null
            container.classList.remove('lgs-replay-expert-editor-active', 'lgs-replay-expert-editor-fullscreen')
            $video.replayExpertMockupActive = false
            if (viewer && !viewer.isDestroyed?.()) {
                viewer.forceResize?.()
                requestSceneRender(viewer.scene)
            }
        }
    }, [$video])

    useEffect(() => {
        const element = _videoWidgetBounds.current
        const cropSurface = cropBoundsContainer?.parentElement
        if (!element || !cropSurface) {
            return undefined
        }

        /** Publish the crop in canvas coordinates for widget bounds and persistence. */
        const updateBounds = (crop = globalThis.__?.ui?.widgetManager?.getWidgetConfig?.($cropper.id)?.cropDimensions) => {
            if (!crop || !(crop.width > 0) || !(crop.height > 0)) {
                return
            }

            const nextStyles = {
                left: `${crop.left}px`,
                top: `${crop.top}px`,
                width: `${crop.width}px`,
                height: `${crop.height}px`,
            }
            if (Object.entries(nextStyles).some(([property, value]) => element.style[property] !== value)) {
                Object.assign(element.style, nextStyles)
            }
        }
        /** The committed crop is delivered before dependent widgets are repositioned. */
        const handleCropUpdate = event => {
            if (event?.detail?.id === $cropper.id) {
                updateBounds(event.detail.crop)
            }
        }
        const observer = new MutationObserver(() => updateBounds())
        observer.observe(cropSurface, {childList: true, subtree: true, attributes: true, attributeFilter: ['style']})

        document.addEventListener('onCropUpdate', handleCropUpdate)
        updateBounds()
        return () => {
            observer.disconnect()
            document.removeEventListener('onCropUpdate', handleCropUpdate)
        }
    }, [$cropper.id, cropBoundsContainer])

    useEffect(() => {
        const journey = currentReplayJourney()
        const surface = _previewSurface.current
        if (!surface || !canPan || !journey?.focus || _focusedJourney.current === journey
            || (journey.tracksLoaded === false && !journey.startupSpatial?.centroid)) {
            return
        }
        _focusedJourney.current = journey
        void journey.focus({
            resetCamera: true,
            flyingTime: 0,
            rotate: false,
            // The mockup places the camera immediately, without a normal navigation flight.
            initializer: () => null,
            shouldApply: () => _previewSurface.current === surface && currentReplayJourney() === journey,
        }).catch(error => console.warn('Could not focus the Replay Expert preview', error))
    }, [canPan, main.theJourney, main.theJourney?.tracksLoaded, main.theJourney?.startupSpatial?.centroid])

    useLayoutEffect(() => {
        document.getElementById('lgs1920-container')?.classList.toggle('lgs-replay-expert-editor-fullscreen', isPreviewFullscreen)
        const element = _previewArea.current
        if (!element) {
            return undefined
        }

        const surface = _previewSurface.current
        const scene = surface?.viewer.scene
        const controller = canPan && scene?.controllerHost ? createPreviewPanController(element, scene) : null
        /** Measure the split panel once and update the map and crop with the same scale. */
        const updateLayout = () => {
            const layout = applyPreviewLayout(element, surface, previewAspectRatio)
            if (controller) {
                controller.enabled = Boolean(layout)
                if (layout) {
                    controller.panSpeed = 1 / layout.scale
                }
            }
        }
        updateLayout()

        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateLayout) : null
        observer?.observe(element)
        window.addEventListener('resize', updateLayout)
        return () => {
            observer?.disconnect()
            window.removeEventListener('resize', updateLayout)
            if (controller) {
                scene.controllerHost.unregisterController(controller, element)
            }
        }
    }, [canPan, isPreviewFullscreen, previewAspectRatio])

    /** Exit the mockup without changing the selected journey or Replay settings. */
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

            <div className="replay-expert-editor-mockup__cropper-surface">
                <div
                    className="replay-expert-editor-mockup__cropper-bounds"
                    ref={setCropBoundsContainerElement}
                    aria-hidden="true"
                />
                {cropBoundsContainer && (
                    <div className="replay-expert-editor-mockup__cropper-content" data-widget-layout-surface="">
                        <Cropper
                            context={$cropper}
                            boundsContainer={cropBoundsContainer}
                            overlay
                            blockOutsideCrop={false}
                            forceInteractiveCrop
                            hideWidgetPanel
                            renderRatioWidget={false}
                            className="video-cropper"
                            options={{infoPosition: false}}
                        />
                    </div>
                )}
            </div>
            <div
                className="replay-expert-editor-mockup__video-widget-bounds defined"
                data-replay-expert-preview-video-board={VIDEO_WIDGETS_BOARD}
                ref={_videoWidgetBounds}
                aria-hidden="true"
            />

            <div className="replay-expert-editor-mockup__layout">
                {isPreviewFullscreen ? previewArea : (
                    <WaSplitPanel className="replay-expert-editor-mockup__bottom-split"
                                  orientation="vertical"
                                  position={splitPositions.timeline}
                                  primary="end"
                                  aria-label="Resize Replay timeline"
                                  data-replay-expert-split="timeline"
                                  onWaReposition={updateSplitPanelPosition}>
                        <div slot="start" className="replay-expert-editor-mockup__workspace">
                            <WaSplitPanel className="replay-expert-editor-mockup__left-split"
                                          position={splitPositions.settings}
                                          primary="start"
                                          aria-label="Resize Replay Expert settings panel"
                                          data-replay-expert-split="settings"
                                          onWaReposition={updateSplitPanelPosition}>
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
                                            <span>{'Altitude'}</span><strong>{replayAltitudeLabel}</strong>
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
                                              position={splitPositions.widgets}
                                              primary="end"
                                              aria-label="Resize video widgets panel"
                                              data-replay-expert-split="widgets"
                                              onWaReposition={updateSplitPanelPosition}>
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
