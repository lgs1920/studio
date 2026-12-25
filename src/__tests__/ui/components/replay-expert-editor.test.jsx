/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-editor.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertEditor} from '@Components/JourneyReplay/ReplayExpertEditor'
import {resolveReplayExpertPreviewFrameEdges} from '@Components/JourneyReplay/replayExpertPreviewLayout'
import {CesiumInputGate} from '@Core/events/CesiumInputGate'
import {act, cleanup, fireEvent, render, screen, within} from '@testing-library/react'
import {Camera, Cartesian2, Cartesian3, ControllerHost, Ellipsoid, GeographicProjection, Matrix4, SceneMode} from 'cesium'
import {proxy} from 'valtio'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const replayTimelineHarness = vi.hoisted(() => ({
    activateWidgetTrack: vi.fn(() => true),
}))

vi.mock('@Components/MainUI/widgets/list/ReplayTimelineContent', async () => {
    const React = await import('react')
    return {
        ReplayTimelineContent: ({previewRef}) => {
            React.useImperativeHandle(previewRef, () => ({
                activateWidgetTrack: replayTimelineHarness.activateWidgetTrack,
            }))
            return null
        },
    }
})

vi.mock('@Components/ToolsUI/cropper/Cropper', () => ({
    Cropper: ({forceInteractiveCrop, boundsContainer, overlay, blockOutsideCrop, renderRatioWidget, options}) => (
        <div data-testid="live-crop"
             data-interactive={forceInteractiveCrop}
             data-overlay={overlay}
             data-block-outside-crop={blockOutsideCrop}
             data-render-ratio-widget={renderRatioWidget}
             data-has-info={Boolean(options?.infoComponent)}
             data-bounds-class={boundsContainer?.className}
             data-has-bounds={boundsContainer?.isConnected}>
            <div className="crop-overlay"/>
        </div>
    ),
}))

vi.mock('@Components/JourneyReplay/ReplayCameraCamBall', () => ({
    ReplayCameraCamBall: ({compactPreview}) => (
        <div data-testid="expert-preview-cam-ball" data-compact-preview={String(compactPreview)}/>
    ),
}))

vi.mock('@Components/JourneyReplay/JourneyReplayDrawer', () => ({
    JourneyReplayDrawer: ({embeddedPanel, embeddedWidgetsContent}) => (
        <div data-testid={`expert-side-panel-${embeddedPanel}`}>
            {embeddedWidgetsContent}
        </div>
    ),
}))

vi.mock('@Components/JourneyReplay/DrawerExpertReplay', () => ({
    DrawerExpertReplay: ({panelSlot, advancedCameraActionPortalTarget}) => (
        <wa-drawer slot={panelSlot}
                   className="replay-expert-editor__left-panel drawer-expert-replay"
                   label="Replay Expert"
                   open
                   data-testid="expert-settings-panel"
                   data-camera-action-target={advancedCameraActionPortalTarget?.id ?? ''}>
            <span slot="label" className="drawer-expert-replay__title" data-testid="drawer-expert-replay-title">
                <wa-icon name="sliders" variant="regular" aria-hidden="true"/>
                {'Replay Expert'}
            </span>
            <div data-testid="expert-side-panel-expert"/>
        </wa-drawer>
    ),
}))

vi.mock('@Components/MainUI/widgets/ReplayExpertWidgetAddDropdown', () => ({
    ReplayExpertWidgetAddDropdown: ({
        triggerAction = {label: 'Widgets', icon: {name: 'box'}},
        triggerVariant,
        triggerAppearance = 'plain',
        placement = 'bottom-end',
    }) => (
        <button
            className="replay-expert-widget-add-dropdown"
            data-variant={triggerVariant}
            data-appearance={triggerAppearance}
            data-placement={placement}
        >
            <span data-icon={triggerAction.icon.name} data-slot="start" aria-hidden="true"/>
            {triggerAction.label}
        </button>
    ),
}))

vi.mock('@Components/MainUI/widgets/ReplayExpertGridControls', () => ({
    ReplayExpertGridControls: () => null,
}))

vi.mock('@Components/MainUI/widgets/ReplayWidgetGuideDropdown', () => ({
    ReplayWidgetGuideDropdown: ({toolbar}) => toolbar
        ? <button className="replay-guide-dropdown--toolbar">{'Guides'}</button>
        : null,
}))

vi.mock('@Components/JourneyReplay/ReplayExpertBasicSections', () => ({
    ReplayExpertDryRunToggle: () => <button data-testid="expert-dry-run-toggle" aria-label="Dry run"/>,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar', () => ({
    VideoRecordingSettingsToolbar: ({showActionLabels}) => (
        <button data-testid="expert-recording-action-labels" data-visible={String(showActionLabels)}>
            {'Record'}
        </button>
    ),
}))

vi.mock('@Components/MainUI/widgets/WidgetContextMenu', () => ({
    WidgetContextMenu: () => null,
}))

vi.mock('@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent', () => ({
    WidgetsOrderingPanelContent: ({timelineTracks, onActivateDisabledWidget}) => (
        <>
            <div data-testid="expert-widget-ordering" data-timeline-track-count={timelineTracks?.length ?? 0}/>
            <button onClick={() => onActivateDisabledWidget?.('journey-stats-widget#expert')}>
                {'Activate disabled widget'}
            </button>
        </>
    ),
}))

vi.mock('@Components/MainUI/widgets/WidgetGridOverlay', () => ({
    WidgetGridOverlay: () => null,
}))

vi.mock('@Components/MainUI/CameraAdjustmentOverlay', () => ({
    CameraAdjustmentOverlay: () => null,
}))

vi.mock('@awesome.me/webawesome/dist/react', async () => {
    const React = await import('react')

    /** Model the split panel host while the production event is covered separately. */
    const WaSplitPanel = ({children, position: _position, ...props}) => {
        const _panel = React.useRef(null)

        React.useLayoutEffect(() => {
            if (_panel.current && _panel.current.position === undefined) {
                _panel.current.position = 50
            }
        }, [])

        return <wa-split-panel ref={_panel} {...props}>{children}</wa-split-panel>
    }

    return {
        WaButton: ({children, onClick, disabled, appearance, variant, className, id, 'aria-label': ariaLabel}) => (
            <button id={id}
                    className={className}
                    aria-label={ariaLabel}
                    data-appearance={appearance}
                    data-variant={variant}
                    disabled={disabled}
                    onClick={onClick}>
                {children}
            </button>
        ),
        WaIcon: ({name, slot, 'aria-hidden': ariaHidden}) => (
            <span data-icon={name} data-slot={slot} aria-hidden={ariaHidden}/>
        ),
        WaOption: ({children, value}) => <option value={value}>{children}</option>,
        WaSelect: ({children, value, onChange, label}) => <select aria-label={label} value={value} onChange={onChange}>{children}</select>,
        WaSlider: ({'aria-label': ariaLabel}) => <input type="range" aria-label={ariaLabel}/>,
        WaSplitPanel,
        WaPopover: () => null,
        WaTooltip: ({children, for: targetId, placement}) => (
            <span data-testid={`tooltip-${targetId}`} data-for={targetId} data-placement={placement}>
                {children}
            </span>
        ),
    }
})

describe('Replay Expert editor preview', () => {
    let root
    let container
    let observerCallbacks
    let gate
    let camera
    let viewer
    let bounds
    let cropMask
    let cropConfig
    let persistedUiSettings

    beforeEach(() => {
        replayTimelineHarness.activateWidgetTrack.mockClear()
        persistedUiSettings = null
        root = document.createElement('div')
        root.id = 'lgs1920-container'
        container = document.createElement('div')
        container.id = 'cesium-viewer'
        const canvas = document.createElement('canvas')
        container.append(canvas)
        document.body.append(container, root)
        Object.defineProperties(canvas, {
            clientWidth: {value: 1280},
            clientHeight: {value: 720},
        })

        const scene = {
            canvas,
            controllerHost: new ControllerHost(),
            drawingBufferWidth: 1280,
            drawingBufferHeight: 720,
            ellipsoid: Ellipsoid.WGS84,
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            requestRender: vi.fn(),
            screenSpaceCameraController: {
                enableInputs: true,
                enableLook: true,
                enableRotate: true,
                enableTilt: true,
                enableTranslate: true,
                enableZoom: true,
            },
        }
        camera = new Camera(scene)
        camera.setView({
            destination: Cartesian3.fromDegrees(5.8, 45.8, 2662),
            orientation: {heading: 0.7, pitch: -0.8, roll: 0.2},
        })
        scene.camera = camera
        viewer = {camera, container, scene, forceResize: vi.fn()}

        cropMask = vi.fn()
        cropConfig = {
            cropDimensions: {left: 100, top: 60, width: 640, height: 360},
            runtimeReady: true,
        }
        const settings = {
            ui: proxy({
                replay: {},
                video: {},
                replayExpertEditor: {
                    splitPositions: {timeline: 30, settings: 25, widgets: 32},
                },
            }),
            persist: vi.fn(async key => {
                if (key === 'ui') {
                    persistedUiSettings = JSON.parse(JSON.stringify(settings.ui))
                }
            }),
        }
        vi.stubGlobal('lgs', {
            viewer,
            settings,
            editorSettingsProxy: {menu: proxy({drawer: 'start'})},
            configuration: {
                videoFormats: [
                    {label: 'Free', value: '0x0', locked: false},
                    {label: 'Story', value: '9x16', aspectRatio: 9 / 16, locked: true},
                ],
            },
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({}),
                ui: {
                    mainUI: {cameraFlight: proxy({running: false})},
                    video: proxy({ratio: '0x0', replayExpertEditorActive: false, cropper: {id: 'video-crop-zone'}}),
                widget: proxy({list: proxy(new Map()), cache: new Map()}),
                },
            },
        })
        vi.stubGlobal('__', {
            ui: {
                cameraManager: {stopRotate: vi.fn(async () => undefined)},
                drawerManager: {toggle: vi.fn()},
                widgetManager: {
                    applyCropToOverlay: cropMask,
                    getWidgetConfig: () => ({
                        ...cropConfig,
                        outsideOverlay: root.querySelector('.crop-overlay'),
                    }),
                    getElementById: () => root.querySelector('[data-testid="live-crop"]'),
                    updateCropRatio: vi.fn(),
                },
            },
        })
        gate = new CesiumInputGate(viewer)

        bounds = new DOMRect(220, 60, 720, 480)
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => bounds)
        observerCallbacks = new Set()
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) {
                this.callback = callback
            }

            /** Register one callback for the lifetime of this preview node. */
            observe = () => observerCallbacks.add(this.callback)

            /** Release the callback when the panel or editor unmounts. */
            disconnect = () => observerCallbacks.delete(this.callback)
        })
    })

    afterEach(() => {
        cleanup()
        gate?.destroy()
        root?.remove()
        container?.remove()
        vi.useRealTimers()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    /** Map the displayed crop corners back to the actual Cesium camera rays. */
    const readCrop = () => {
        const [{cropDimensions: crop}] = cropMask.mock.lastCall
        const transform = container.style.getPropertyValue('--replay-expert-preview-surface-transform')
        const overlayTransform = document.body.style.getPropertyValue('--replay-expert-preview-surface-transform')
        const [, overlayLeft, overlayTop, overlayScale] = overlayTransform.match(/^translate\((.+)px, (.+)px\) scale\((.+)\)$/)
        const [, left, top, zoom] = transform.match(/^translate\((.+)px, (.+)px\) scale\((.+)\)$/)
        const scale = Number(zoom)
        const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => camera.pickEllipsoid(new Cartesian2(
            (Number(overlayLeft) + (crop.left + crop.width * x) * Number(overlayScale) - Number(left)) / scale,
            (Number(overlayTop) + (crop.top + crop.height * y) * Number(overlayScale) - Number(top)) / scale,
        ), Ellipsoid.WGS84))
        expect(corners.every(Boolean)).toBe(true)
        return {corners, scale}
    }

    /** Resize the monitor through the same observer used by the split panels. */
    const resize = async nextBounds => {
        bounds = nextBounds
        await act(() => observerCallbacks.forEach(callback => callback()))
    }

    it('computes frame edges from the viewer gaps inside the preview area', () => {
        const previewBounds = new DOMRect(100, 50, 800, 500)
        expect(resolveReplayExpertPreviewFrameEdges(previewBounds, previewBounds)).toEqual({
            top: false,
            right: false,
            bottom: false,
            left: false,
        })
        expect(resolveReplayExpertPreviewFrameEdges(new DOMRect(120, 50, 760, 500), previewBounds)).toEqual({
            top: false,
            right: true,
            bottom: false,
            left: true,
        })
        expect(resolveReplayExpertPreviewFrameEdges(new DOMRect(100, 100, 800, 400), previewBounds)).toEqual({
            top: true,
            right: false,
            bottom: true,
            left: false,
        })
        expect(resolveReplayExpertPreviewFrameEdges(new DOMRect(105, 50, 795, 500), previewBounds)).toEqual({
            top: false,
            right: false,
            bottom: false,
            left: false,
        })
        expect(resolveReplayExpertPreviewFrameEdges(new DOMRect(106, 50, 794, 500), previewBounds)).toEqual({
            top: false,
            right: false,
            bottom: false,
            left: true,
        })
    })

    it('keeps the CamBall available in reduced and fullscreen preview modes', () => {
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})
        const camBall = screen.getByTestId('expert-preview-cam-ball')
        expect(camBall.dataset.compactPreview).toBe('true')

        fireEvent.click(screen.getByRole('button', {name: 'Scene'}))
        expect(camBall.dataset.compactPreview).toBe('false')

        fireEvent.click(screen.getByRole('button', {name: 'Edit'}))
        expect(camBall.dataset.compactPreview).toBe('true')
        unmount()
    })

    it.each([
        ['top', 'bottom', 'Move Replay preparation header to bottom', 'chevron-down'],
        ['bottom', 'top', 'Move Replay preparation header to top', 'chevron-up'],
    ])('tracks %s and %s preparation header placement for drawer bounds', async (initialPosition, nextPosition, positionAction, positionIcon) => {
        lgs.settings.ui.replay.preparationHeaderPosition = initialPosition
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})

        expect(root.classList.contains('lgs-replay-expert-editor-header-bottom')).toBe(initialPosition === 'bottom')
        expect(root.classList.contains('lgs-replay-expert-editor-fullscreen')).toBe(false)
        expect(screen.getByRole('button', {name: positionAction}).querySelector(`[data-icon="${positionIcon}"]`)).not.toBeNull()

        await act(async () => {
            lgs.settings.ui.replay = proxy({preparationHeaderPosition: initialPosition})
        })

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: positionAction}))
        })
        expect(root.classList.contains('lgs-replay-expert-editor-header-bottom')).toBe(nextPosition === 'bottom')

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Scene'}))
        })
        expect(root.classList.contains('lgs-replay-expert-editor-fullscreen')).toBe(true)
        expect(root.classList.contains('lgs-replay-expert-editor-header-bottom')).toBe(nextPosition === 'bottom')

        unmount()
        expect(root.classList.contains('lgs-replay-expert-editor-header-bottom')).toBe(false)
    })

    it('follows replacement of the nested Replay settings proxy', async () => {
        render(<ReplayExpertEditor/>, {container: root})

        await act(async () => {
            lgs.settings.ui.replay = proxy({preparationHeaderPosition: 'bottom'})
        })

        expect(root.classList.contains('lgs-replay-expert-editor-header-bottom')).toBe(true)
    })

    it('renders the Expert video summary in the shared preparation header', () => {
        render(<ReplayExpertEditor/>, {container: root})

        const header = screen.getByRole('banner')
        expect(header.classList.contains('replay-video-preparation-header')).toBe(true)
        expect(header.getAttribute('data-capture-exclude')).toBe('')
        expect(within(header).getByRole('group', {name: 'Video settings'})).not.toBeNull()
        expect(within(header).getByRole('img', {name: 'Format: Free'})).not.toBeNull()
        expect(within(header).getByRole('img', {name: 'Frame rate: 30 FPS'})).not.toBeNull()

        const sceneButton = within(header).getByRole('button', {name: 'Scene'})
        expect(sceneButton.dataset).toMatchObject({appearance: 'outlined', variant: 'brand'})
        expect(sceneButton.querySelector('[data-icon="panorama"][data-slot="start"]')?.parentElement).toBe(sceneButton)

        const widgetsButton = within(header).getByRole('button', {name: 'Widgets'})
        expect(widgetsButton.dataset).toMatchObject({appearance: 'plain', variant: 'brand'})
        expect(widgetsButton.querySelector('[data-icon="box"][data-slot="start"]')?.parentElement).toBe(widgetsButton)

        const viewButton = within(header).getByRole('button', {name: 'View'})
        expect(viewButton.querySelector('[data-icon="frame"][data-slot="start"]')?.parentElement).toBe(viewButton)
        expect(viewButton.querySelector('[data-icon="chevron-down"][data-slot="end"]')?.parentElement).toBe(viewButton)

        const exitButton = within(header).getByRole('button', {name: 'Exit'})
        expect(exitButton.dataset.appearance).toBe('outlined')
        expect(exitButton.querySelector('[data-icon="xmark"][data-slot="start"]')?.parentElement).toBe(exitButton)
        expect(within(header).getByTestId('expert-recording-action-labels').dataset.visible).toBe('true')
    })

    it('persists all three split positions and restores them after a settings reload', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        const editorContainer = document.createElement('div')
        root.append(editorContainer)
        const editor = render(<ReplayExpertEditor/>, {container: editorContainer})
        const positions = {timeline: 41, settings: 36, widgets: 47}

        await act(async () => {
            for (const [splitKey, position] of Object.entries(positions)) {
                const splitPanel = root.querySelector(`[data-replay-expert-split="${splitKey}"]`)
                splitPanel.position = position
                fireEvent(splitPanel, new Event('wa-reposition', {bubbles: true}))
            }
            await vi.advanceTimersByTimeAsync(150)
        })

        expect(globalThis.lgs.settings.persist).toHaveBeenCalledOnce()
        expect(persistedUiSettings.replayExpertEditor.splitPositions).toEqual(positions)

        editor.unmount()
        globalThis.lgs.settings.ui = proxy(persistedUiSettings)
        const reloadedEditorContainer = document.createElement('div')
        root.append(reloadedEditorContainer)
        render(<ReplayExpertEditor/>, {container: reloadedEditorContainer})

        for (const [splitKey, position] of Object.entries(positions)) {
            expect(root.querySelector(`[data-replay-expert-split="${splitKey}"]`).position).toBe(position)
        }
    })

    it('flushes a pending split position when a drag is released', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        const editorContainer = document.createElement('div')
        root.append(editorContainer)
        render(<ReplayExpertEditor/>, {container: editorContainer})

        const splitPanel = root.querySelector('[data-replay-expert-split="timeline"]')
        splitPanel.position = 43
        fireEvent(splitPanel, new Event('wa-reposition', {bubbles: true, composed: true}))
        expect(globalThis.lgs.settings.persist).not.toHaveBeenCalled()

        await act(async () => {
            window.dispatchEvent(new Event('pointerup'))
            await Promise.resolve()
        })

        expect(globalThis.lgs.settings.persist).toHaveBeenCalledOnce()
        expect(persistedUiSettings.replayExpertEditor.splitPositions.timeline).toBe(43)
    })

    it('returns to the Replay Expert drawer from Scene view and keeps Dry Run beside Record', () => {
        lgs.stores.ui.video.replayExpertEditorActive = true
        render(<ReplayExpertEditor/>, {container: root})

        const header = screen.getByRole('banner')
        expect(within(header).queryByRole('button', {name: 'Settings'})).toBeNull()

        fireEvent.click(within(header).getByRole('button', {name: 'Scene'}))

        const settingsButton = within(header).getByRole('button', {name: 'Settings'})
        expect(settingsButton.dataset).toMatchObject({appearance: 'plain', variant: 'brand'})
        expect(settingsButton.textContent).toBe('')
        expect(settingsButton.querySelector('[data-icon="sliders"]')?.parentElement).toBe(settingsButton)
        const settingsTooltip = within(header).getByTestId('tooltip-replay-expert-scene-settings-button')
        expect(settingsTooltip.textContent).toBe('Settings')
        expect(settingsTooltip.dataset.for).toBe(settingsButton.id)
        expect(settingsButton.parentElement.classList.contains('replay-expert-editor__recording-controls')).toBe(true)
        const dryRunToggle = within(header).getByTestId('expert-dry-run-toggle')
        const recordButton = within(header).getByTestId('expert-recording-action-labels')
        expect(settingsButton.nextElementSibling).toBe(dryRunToggle)
        expect(dryRunToggle.nextElementSibling).toBe(recordButton)

        fireEvent.click(settingsButton)

        expect(screen.getByTestId('expert-settings-panel')).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Scene'})).not.toBeNull()
        expect(__.ui.drawerManager.toggle).not.toHaveBeenCalled()
    })

    it('connects disabled widget activation to the mounted Expert timeline', () => {
        render(<ReplayExpertEditor/>, {container: root})

        fireEvent.click(screen.getByRole('button', {name: 'Activate disabled widget'}))

        expect(replayTimelineHarness.activateWidgetTrack).toHaveBeenCalledWith('journey-stats-widget#expert')
    })

    it.each([
        ['start', 'start', 'end'],
        ['end', 'end', 'start'],
    ])('places Replay and the tools drawer on the configured %s side', (placement, expertSlot, toolsSlot) => {
        lgs.editorSettingsProxy.menu.drawer = placement
        lgs.stores.replay.preparationTimeline = {
            journeySlug: null,
            tracks: [{id: 'journey-stats-widget#expert'}],
        }
        render(<ReplayExpertEditor/>, {container: root})

        const expertPanel = screen.getByTestId('expert-settings-panel')
        expect(expertPanel.tagName).toBe('WA-DRAWER')
        const toolsPanel = screen.getByLabelText('Replay tools')
        expect(within(expertPanel).getByTestId('expert-side-panel-expert')).not.toBeNull()
        expect(within(toolsPanel).getByTestId('expert-side-panel-tools')).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Widgets'}).querySelector('[data-icon="box"]')).not.toBeNull()
        expect(within(toolsPanel).queryByRole('heading', {name: 'Video widgets'})).toBeNull()
        const addButton = within(toolsPanel).getByRole('button', {name: 'Add'})
        expect(addButton.querySelector('[data-icon="circle-plus"]')).not.toBeNull()
        expect(addButton.dataset.appearance).toBe('filled')
        expect(addButton.dataset.placement).toBe('right-start')
        expect(within(toolsPanel).queryByText('Grid')).toBeNull()
        expect(within(toolsPanel).queryByText('Guides')).toBeNull()
        expect(within(toolsPanel).getByTestId('expert-widget-ordering').dataset.timelineTrackCount).toBe('1')
        expect(expertPanel.slot).toBe(expertSlot)
        expect(toolsPanel.slot).toBe(toolsSlot)
        expect(root.querySelector('.replay-expert-editor__expert-split').getAttribute('primary')).toBe(expertSlot)
        expect(root.querySelector('.replay-expert-editor__tools-split').getAttribute('primary')).toBe(toolsSlot)
        expect(root.querySelector('.replay-expert-editor__preview-area').slot).toBe(expertSlot)
        expect(root.querySelector('.replay-expert-editor__grid-controls')).toBeNull()
        expect(root.querySelector('.replay-expert-widget-add-dropdown')).not.toBeNull()
        expect(root.querySelector('wa-drawer.replay-expert-editor__left-panel')).toBe(expertPanel)
        expect(root.querySelector('.replay-expert-editor__right-panel wa-drawer')).toBeNull()
    })

    it.each([
        ['Free', '0x0', new DOMRect(220, 60, 720, 245), new DOMRect(420, 60, 370, 480)],
        ['Story', '9x16', new DOMRect(220, 60, 720, 245), new DOMRect(450, 60, 210, 480)],
    ])('preserves all four ground points as the %s preview shrinks and expands', async (_format, ratio, shorter, narrower) => {
        lgs.stores.ui.video.ratio = ratio
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})
        await resize(bounds)
        const original = readCrop()
        const initialCamBallClip = document.body.style.getPropertyValue('--replay-expert-preview-cam-ball-clip')
        const initialVisibleViewerClip = document.body.style.getPropertyValue('--replay-expert-preview-visible-viewer-clip')
        expect(initialCamBallClip).toMatch(/^inset\(/)
        expect(initialCamBallClip).not.toBe('inset(50%)')
        expect(initialVisibleViewerClip).toBe(initialCamBallClip)
        const pose = Matrix4.clone(camera.viewMatrix)
        const projection = Matrix4.clone(camera.frustum.projectionMatrix)

        for (const nextBounds of [shorter, narrower]) {
            await resize(nextBounds)
            const resized = readCrop()
            expect(document.body.style.getPropertyValue('--replay-expert-preview-cam-ball-clip')).not.toBe(initialCamBallClip)
            expect(document.body.style.getPropertyValue('--replay-expert-preview-visible-viewer-clip'))
                .toBe(document.body.style.getPropertyValue('--replay-expert-preview-cam-ball-clip'))
            expect(resized.scale).toBeLessThan(original.scale)
            resized.corners.forEach((corner, index) => {
                expect(Cartesian3.distance(corner, original.corners[index])).toBeLessThan(1e-7)
            })
        }

        bounds = new DOMRect(0, 60, 1280, 660)
        fireEvent.click(screen.getByRole('button', {name: 'Scene'}))
        const expanded = readCrop()
        expect(expanded.scale).toBeGreaterThan(original.scale)
        expect(document.body.style.getPropertyValue('--replay-expert-preview-visible-viewer-clip'))
            .toBe(document.body.style.getPropertyValue('--replay-expert-preview-cam-ball-clip'))
        expanded.corners.forEach((corner, index) => {
            expect(Cartesian3.distance(corner, original.corners[index])).toBeLessThan(1e-7)
        })
        expect(Matrix4.equals(camera.viewMatrix, pose)).toBe(true)
        expect(Matrix4.equals(camera.frustum.projectionMatrix, projection)).toBe(true)
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-width')).toBe('1280px')
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-height')).toBe('720px')
        expect(Number.parseFloat(container.style.getPropertyValue('--replay-expert-preview-viewer-width'))).toBeGreaterThan(0)
        expect(Number.parseFloat(container.style.getPropertyValue('--replay-expert-preview-viewer-height'))).toBeGreaterThan(0)
        expect(viewer.forceResize).toHaveBeenCalled()
        unmount()
        expect(document.body.style.getPropertyValue('--replay-expert-preview-cam-ball-clip')).toBe('')
        expect(container.style.getPropertyValue('--replay-expert-preview-viewer-width')).toBe('')
    })

    it('uses viewer-sized crop bounds and publishes edits to the video widgets', async () => {
        render(<ReplayExpertEditor/>, {container: root})
        await resize(bounds)
        const viewerFrame = root.querySelector('.replay-expert-editor__viewer-frame')
        expect(viewerFrame?.style.display).toBe('none')
        expect(viewerFrame?.closest('.replay-expert-editor__cropper-surface')).toBeNull()
        expect(viewerFrame?.querySelectorAll('[data-viewer-frame-edge]')).toHaveLength(4)
        expect(screen.getByTestId('live-crop').dataset).toMatchObject({interactive: 'true', hasBounds: 'true'})
        expect(screen.getByTestId('live-crop').dataset.boundsClass).toBe('replay-expert-editor__cropper-bounds')
        expect(screen.getByTestId('live-crop').dataset).toMatchObject({
            blockOutsideCrop: 'false',
            hasInfo: 'true',
            overlay: 'true',
            renderRatioWidget: 'false',
        })
        expect(document.body.style.getPropertyValue('--replay-expert-preview-surface-width')).toBe('1280px')
        expect(document.body.style.getPropertyValue('--replay-expert-preview-surface-height')).toBe('720px')
        const board = root.querySelector('[data-replay-expert-preview-video-board]')
        expect(board.style.width).toBe('640px')

        fireEvent(document, new CustomEvent('onCropUpdate', {detail: {
            id: 'video-crop-zone',
            crop: {left: 120, top: 90, width: 480, height: 270},
        }}))
        expect(board.style).toMatchObject({left: '120px', top: '90px', width: '480px', height: '270px'})

        await act(async () => {
            lgs.stores.ui.video.ratio = '9x16'
        })
        expect(screen.getByRole('img', {name: 'Format: Story'})).not.toBeNull()
        expect(lgs.stores.ui.video.ratio).toBe('9x16')
    })

    it('shows only frame edges with preview space and joins corners without leftover dashes', async () => {
        let canvasBounds = new DOMRect(320, 100, 520, 400)
        Object.defineProperty(viewer.scene.canvas, 'getBoundingClientRect', {
            configurable: true,
            value: () => canvasBounds,
        })
        render(<ReplayExpertEditor/>, {container: root})
        await resize(bounds)

        const viewerFrame = root.querySelector('.replay-expert-editor__viewer-frame')
        const readFrameEdges = () => Object.fromEntries(
            [...viewerFrame.querySelectorAll('[data-viewer-frame-edge]')]
                .map(edge => [edge.dataset.viewerFrameEdge, edge.style.display]),
        )

        expect(canvasBounds).toMatchObject({left: 320, top: 100, width: 520, height: 400})
        expect(resolveReplayExpertPreviewFrameEdges(canvasBounds, bounds))
            .toEqual({top: true, right: true, bottom: true, left: true})
        expect(readFrameEdges()).toEqual({top: 'block', right: 'block', bottom: 'block', left: 'block'})
        expect(viewerFrame.style.display).toBe('block')
        expect(viewerFrame.querySelector('[data-viewer-frame-edge="top"]').style.insetInlineStart).toBe('5px')

        canvasBounds = new DOMRect(220, 100, 720, 400)
        await resize(bounds)
        expect(readFrameEdges()).toEqual({top: 'block', right: 'none', bottom: 'block', left: 'none'})
        expect(viewerFrame.querySelector('[data-viewer-frame-edge="top"]').style.insetInlineStart).toBe('0px')
        expect(viewerFrame.querySelector('[data-viewer-frame-edge="top"]').style.insetInlineEnd).toBe('0px')

        canvasBounds = new DOMRect(320, 60, 520, 480)
        await resize(bounds)
        expect(readFrameEdges()).toEqual({top: 'none', right: 'block', bottom: 'none', left: 'block'})
        expect(viewerFrame.querySelector('[data-viewer-frame-edge="left"]').style.insetBlockStart).toBe('0px')
        expect(viewerFrame.querySelector('[data-viewer-frame-edge="left"]').style.insetBlockEnd).toBe('0px')

        canvasBounds = bounds
        await resize(bounds)
        expect(viewerFrame.style.display).toBe('none')
        expect(readFrameEdges()).toEqual({top: 'none', right: 'none', bottom: 'none', left: 'none'})
    })

    it('does not reframe the Journey when the startup flight finishes inside the editor', async () => {
        const focus = vi.fn(async () => undefined)
        lgs.stores.main.theJourney = {slug: 'journey-a', tracksLoaded: true, focus}
        const $flight = lgs.stores.ui.mainUI.cameraFlight
        $flight.running = true
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})
        expect(focus).not.toHaveBeenCalled()

        await act(async () => {
            $flight.running = false
        })
        expect(focus).not.toHaveBeenCalled()

        await resize(new DOMRect(220, 60, 720, 245))
        expect(focus).not.toHaveBeenCalled()
        unmount()
    })

    it('routes preview gestures to the native Cesium input controller without a replacement controller', () => {
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})
        const {scene} = viewer
        const preview = screen.getByRole('main', {name: 'Video preview'})
        const controller = scene.screenSpaceCameraController
        const canvasInput = vi.fn()
        scene.canvas.addEventListener('pointerdown', canvasInput)
        const event = new PointerEvent('pointerdown', {bubbles: true, cancelable: true})
        scene.canvas.dispatchEvent(event)

        expect(event.defaultPrevented).toBe(false)
        expect(canvasInput).toHaveBeenCalledOnce()
        expect(controller.enableInputs).toBe(true)
        expect(controller.enableTranslate).toBe(true)
        expect(controller.enableZoom).toBe(true)
        expect(controller.enableRotate).toBe(true)
        expect(controller.enableTilt).toBe(true)
        expect(controller.enableLook).toBe(true)
        expect(preview.style.pointerEvents).toBe('none')
        expect(scene.controllerHost.controllerCount).toBe(0)

        unmount()
        expect(scene.controllerHost.controllerCount).toBe(0)
    })

    it('keeps native camera inputs enabled and restores the preview layout on exit', () => {
        const {unmount} = render(<ReplayExpertEditor/>, {container: root})
        const controller = viewer.scene.screenSpaceCameraController
        expect(controller.enableRotate).toBe(true)
        expect(controller.enableTilt).toBe(true)
        expect(controller.enableLook).toBe(true)
        expect(controller.enableInputs).toBe(true)

        unmount()

        expect(controller.enableInputs).toBe(true)
        expect(controller.enableRotate).toBe(true)
        expect(container.classList.contains('replay-expert-editor-preview-surface')).toBe(false)
        expect(container.style.getPropertyValue('--replay-expert-preview-surface-transform')).toBe('')
        expect(observerCallbacks.size).toBe(0)
        expect(viewer.forceResize).toHaveBeenCalledTimes(2)
    })
})
