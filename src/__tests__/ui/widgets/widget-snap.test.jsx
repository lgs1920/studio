/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-snap.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-18
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'
import { proxyMap } from 'valtio/utils'
import { LGS_TOOLBAR, LGS_WIDGET, LGS_VISUAL_WIDGET, VIDEO_WIDGETS_BOARD } from '@Core/constants'
import { WidgetDraggable } from '@Core/ui/widget-manager/WidgetDraggable'
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

const moveableState = vi.hoisted(() => ({
    props: [],
}))

const widgetCanvasState = vi.hoisted(() => ({
    init:      () => Promise.resolve(),
    instances: [],
    diagnostics: null,
}))

vi.mock('react-moveable', () => ({
    default: forwardRef((props, ref) => {
        useImperativeHandle(ref, () => ({
            updateRect: vi.fn(),
        }), [])
        moveableState.props.push(props)
        return <div data-testid="moveable"/>
    }),
}))

vi.mock('@Components/MainUI/context-menu/usePointerInteractions', () => ({
    usePointerInteractions: () => () => {},
}))

vi.mock('@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas', () => {
    class Widget2CanvasMock {
        /**
         * Creates a controllable widget canvas mirror for lifecycle tests.
         */
        constructor(target) {
            const canvas = document.createElement('canvas')
            const instance = {
                target,
                destroy:   vi.fn(),
                getCanvas: vi.fn(() => canvas),
                getCaptureDiagnostics: vi.fn(() => widgetCanvasState.diagnostics),
                init:      vi.fn(() => widgetCanvasState.init()),
            }
            widgetCanvasState.instances.push(instance)
            return instance
        }
    }

    return {Widget2Canvas: Object.assign(vi.fn(Widget2CanvasMock), {refresh: vi.fn()})}
})

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaIcon: ({name}) => <span data-icon={name}/>,
}))

import { Widget } from '@Components/MainUI/widgets/Widget'
import {DynamicTimeWidget} from '@Components/Stats/DynamicTimeWidget'

const rect = {
    left:   10,
    top:    20,
    right:  210,
    bottom: 120,
    width:  200,
    height: 100,
}

const installGlobals = ({grid = {enabled: false, size: 30, snap: true}} = {}) => {
    globalThis.ResizeObserver = class {
        observe = vi.fn()
        unobserve = vi.fn()
        disconnect = vi.fn()
    }

    const canvas = document.createElement('div')
    canvas.getBoundingClientRect = vi.fn(() => rect)
    document.body.appendChild(canvas)

    globalThis.lgs = {
        canvas,
        scene:    {render: vi.fn()},
        settings: {
            ui: {
                toolbars: proxy({opacity: 1}),
                widgets:  {
                    grid: proxy(grid),
                },
            },
        },
        stores: {
            replay: proxy({recordingSync: false, playing: false, paused: false}),
            ui: proxy({
                contextMenu: {
                    visible:  false,
                    type:     null,
                    targetId: null,
                    position: null,
                },
                drawers: {
                    open:   null,
                    entity: null,
                },
                video: {
                    preRecording: false,
                    recording:    false,
                    snapshot:     false,
                    finalizing:   false,
                },
                widget: {
                    current: {id: null, rotate: 0},
                    list:    proxyMap(),
                },
            }),
        },
    }

    globalThis.__ = {
        app: {
            parsePx: value => parseFloat(value) || 0,
        },
        widgets: new Map(),
        ui: {
            drawerManager: {
                close: vi.fn(),
            },
            widgetCache: {
                mount: vi.fn(),
            },
            widgetManager: {
                cloneContext: vi.fn(context => context),
                defineElementId: vi.fn((group, id) => `${id}#test`),
                disposeElement: vi.fn(),
                getTransform: vi.fn(() => ({scale: {x: 1, y: 1}, rotate: 0})),
                getWidgetConfig: vi.fn(id => ({
                    id,
                    ratio: {locked: false},
                })),
                manageControlBox: vi.fn(),
                onDrag: vi.fn(),
                onDragEnd: vi.fn(),
                onDragStart: vi.fn(),
                onRotate: vi.fn(),
                refreshEditorPreviewSnapshot: vi.fn(),
                resolveWidgetsBoardContainer: vi.fn(() => canvas),
                resolveWidgetsBoardReferenceContainer: vi.fn(() => canvas),
                retrieveConfig: vi.fn(async (_element, config) => config),
                retrieveElementId: vi.fn(element => element?.id),
                setBoundStatus: vi.fn(),
                setConfig: vi.fn(),
                setupElement: vi.fn(async (element, config, setBounds, setPosition, moveable) => {
                    element.id = config.id
                    if (moveable) {
                        moveable.current = {
                            ...(moveable.current ?? {}),
                            target: element,
                        }
                    }
                    return true
                }),
            },
        },
    }
}

const renderWidget = (config, children = <div>content</div>) => render(
    <Widget isVisible={true} config={{
        id:             'snap-widget',
        group:          'test-widgets',
        showControlBox: true,
        ...config,
    }}>
        {children}
    </Widget>,
)

const latestMoveableProps = () => moveableState.props.at(-1)

/** Show snap guides for the active widget under the pointer. */
const activateSnapGuides = view => fireEvent.mouseEnter(view.container.querySelector('.lgs-widget'))

describe('Widget snap behavior', () => {
    beforeEach(() => {
        moveableState.props = []
        widgetCanvasState.init = () => Promise.resolve()
        widgetCanvasState.instances = []
        widgetCanvasState.diagnostics = null
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
        document.body.innerHTML = ''
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('limits visible resize handles to the directions requested by the widget', async () => {
        installGlobals()
        lgs.stores.ui.widget.current = {id: 'fix-path-editor-widget#test'}
        __.ui.widgetManager.manageControlBox = vi.fn((_moveable, setControlBox) => {
            setControlBox({
                renderDirections: ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'],
                zoom: 1,
                opacity: 1,
            })
        })

        const view = render(
            <Widget
                isVisible
                config={{
                    id: 'fix-path-editor-widget',
                    group: 'test-widgets',
                    resizable: true,
                    showControlBox: true,
                    type: LGS_TOOLBAR,
                }}
                resizeDirections={['n', 's']}
            >
                <div>{'content'}</div>
            </Widget>,
        )

        fireEvent.mouseEnter(view.container.querySelector('.lgs-widget'))

        await waitFor(() => expect(latestMoveableProps().renderDirections).toEqual(['n', 's']))
        expect(latestMoveableProps().edge).toEqual(['n', 's'])
    })

    it.each([LGS_WIDGET, LGS_TOOLBAR])('enforces bounds for %s without alignment snapping even when grid snap is enabled', async type => {
        installGlobals({grid: {enabled: true, size: 30, snap: true}})
        __.ui.widgetManager.setupElement.mockImplementation(async (_element, _config, setBounds) => {
            setBounds({left: 0, top: 0, right: 800, bottom: 600})
            return true
        })

        renderWidget({type, snappable: true})

        expect(latestMoveableProps().snappable).toBe(true)
        await waitFor(() => expect(latestMoveableProps().bounds).toEqual({left: 0, top: 0, right: 800, bottom: 600}))
        expect(latestMoveableProps().snapCenter).toBe(false)
        expect(latestMoveableProps().snapElement).toBe(false)
        expect(latestMoveableProps().snapDirections).toBe(false)
        expect(latestMoveableProps().snapRotationDegrees).toEqual([])
        expect(latestMoveableProps().elementSnapDirections).toBe(false)
        expect(latestMoveableProps().elementGuidelines).toEqual([])
        expect(latestMoveableProps().maxSnapElementGuidelineDistance).toBe(0)
        await waitFor(() => {
            expect(latestMoveableProps().verticalGuidelines).toEqual([])
            expect(latestMoveableProps().horizontalGuidelines).toEqual([])
        })
        await waitFor(() => expect(__.ui.widgetManager.retrieveConfig).toHaveBeenCalled())
        expect(__.ui.widgetManager.retrieveConfig.mock.calls[0][1].snappable).toBe(false)
    })

    it('resolves a configured drag handle inside the widget and falls back safely', () => {
        installGlobals()

        renderWidget({handle: '.missing-drag-handle'})

        const widgetElement = document.querySelector('.lgs-widget')
        expect(latestMoveableProps().dragTarget()).toBe(widgetElement)
    })

    it('selects a widget from a selectable no-drag timeline surface', () => {
        installGlobals()

        const SelectableTimeline = () => {
            const elementRef = useRef(null)
            useEffect(() => {
                elementRef.current.timeline = {hostInteraction: 'selectable'}
            }, [])
            return (
                <lgs1920-timeline ref={elementRef}>
                    <div data-testid="timeline-surface"/>
                </lgs1920-timeline>
            )
        }
        const {container} = renderWidget({type: LGS_VISUAL_WIDGET}, (
            <SelectableTimeline/>
        ))
        const surface = container.querySelector('[data-testid="timeline-surface"]')

        act(() => {
            surface.dispatchEvent(new MouseEvent('pointerdown', {bubbles: true, composed: true, button: 0}))
        })

        expect(lgs.stores.ui.widget.current.id).toBe('snap-widget#test')
    })

    it('shows scene controls when a widget is selected from the widget list', async () => {
        installGlobals()
        const directions = ['n', 's', 'e', 'w']
        __.ui.widgetManager.manageControlBox = vi.fn((_moveable, setControlBox, _timer, show) => {
            if (show) {
                setControlBox({renderDirections: directions, zoom: 1, opacity: 1})
            }
        })

        renderWidget({type: LGS_VISUAL_WIDGET, resizable: true})

        await act(async () => {
            lgs.stores.ui.widget.current = {id: 'snap-widget#test', rotate: 0}
        })

        await waitFor(() => expect(latestMoveableProps().renderDirections).toEqual(directions))
        expect(__.ui.widgetManager.manageControlBox).toHaveBeenCalledWith(
            expect.objectContaining({current: expect.objectContaining({target: expect.any(HTMLElement)})}),
            expect.any(Function),
            expect.any(Object),
            true,
            true,
        )
    })

    it('selects a neutral widget area before a child stops pointer propagation', () => {
        installGlobals()

        const BlockingTimeline = () => (
            <div data-testid="blocking-timeline-surface"
                 onPointerDown={event => event.stopPropagation()}/>
        )
        const {container} = renderWidget({type: LGS_VISUAL_WIDGET, draggable: true, resizable: true}, <BlockingTimeline/>)
        const surface = container.querySelector('[data-testid="blocking-timeline-surface"]')

        act(() => {
            surface.dispatchEvent(new MouseEvent('pointerdown', {bubbles: true, composed: true, button: 0}))
        })

        expect(lgs.stores.ui.widget.current.id).toBe('snap-widget#test')
        expect(latestMoveableProps().draggable).toBe(true)
        expect(latestMoveableProps().resizable).toBe(true)
    })

    it('keeps widget selection and movement local to a no-drag timeline child', () => {
        installGlobals()

        const NoDragTimelineChild = () => (
            <div className="lgs-widget-no-drag"
                 data-testid="no-drag-timeline-child"/>
        )
        const {container} = renderWidget({type: LGS_VISUAL_WIDGET, draggable: true, resizable: true}, <NoDragTimelineChild/>)
        const child = container.querySelector('[data-testid="no-drag-timeline-child"]')

        act(() => {
            child.dispatchEvent(new MouseEvent('pointerdown', {bubbles: true, composed: true, button: 0}))
        })

        expect(lgs.stores.ui.widget.current.id).toBeNull()
        expect(latestMoveableProps().draggable).toBe(true)
        expect(latestMoveableProps().resizable).toBe(true)
    })

    it('opens the widget context menu from an interactive child surface', () => {
        installGlobals()

        const {container} = renderWidget({type: LGS_VISUAL_WIDGET}, <div data-testid="widget-surface"/>)
        const surface = container.querySelector('[data-testid="widget-surface"]')

        act(() => {
            surface.dispatchEvent(new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                composed: true,
                clientX: 24,
                clientY: 36,
            }))
        })

        expect(lgs.stores.ui.contextMenu).toMatchObject({
            visible:  true,
            type:     'widget',
            targetId: 'snap-widget#test',
            position: {x: 24, y: 36},
        })
    })

    it('keeps the widget context menu closed from a no-drag child of a selectable timeline', () => {
        installGlobals()

        const SelectableTimeline = () => (
            <div data-widget-selectable="">
                <div className="lgs-widget-no-drag"
                     data-testid="timeline-clip"/>
            </div>
        )
        const {container} = renderWidget({type: LGS_VISUAL_WIDGET}, <SelectableTimeline/>)
        const clip = container.querySelector('[data-testid="timeline-clip"]')

        act(() => {
            clip.dispatchEvent(new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                composed: true,
                clientX: 40,
                clientY: 52,
            }))
        })

        expect(lgs.stores.ui.contextMenu.visible).toBe(false)
    })

    it('does not open the widget menu for a no-drag element inside a shadow tree', async () => {
        installGlobals()
        const ShadowClip = () => {
            const hostRef = useRef(null)
            useEffect(() => {
                const clip = document.createElement('div')
                clip.className = 'lgs-widget-no-drag'
                clip.dataset.testid = 'shadow-clip'
                hostRef.current.attachShadow({mode: 'open'}).append(clip)
            }, [])
            return <div ref={hostRef} data-testid="shadow-clip-host"/>
        }

        renderWidget({type: LGS_VISUAL_WIDGET}, <ShadowClip/>)
        await waitFor(() => expect(document.querySelector('[data-testid="shadow-clip-host"]')?.shadowRoot?.querySelector('[data-testid="shadow-clip"]')).not.toBeNull())

        const clip = document.querySelector('[data-testid="shadow-clip-host"]').shadowRoot.querySelector('[data-testid="shadow-clip"]')
        act(() => {
            clip.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true}))
        })

        expect(lgs.stores.ui.contextMenu.visible).toBe(false)
    })

    it('notifies child content when widget dragging starts and ends', async () => {
        installGlobals()
        const onDragStart = vi.fn()
        const onDragEnd = vi.fn()
        const childRef = {current: {onDragStart, onDragEnd}}

        render(
            <Widget
                isVisible={true}
                childRef={childRef}
                config={{
                    id:             'snap-widget',
                    group:          'test-widgets',
                    showControlBox: true,
                }}
            >
                <div>content</div>
            </Widget>,
        )

        const dragStartEvent = {
            composedPath: () => [],
            inputEvent: {
                clientX:      0,
                clientY:      0,
                composedPath: () => [],
                pointerType:  'mouse',
            },
            stopDrag: vi.fn(),
        }
        const dragEndEvent = {target: document.createElement('div')}

        await act(async () => latestMoveableProps().onDragStart(dragStartEvent))
        await act(async () => latestMoveableProps().onDragEnd(dragEndEvent))

        expect(onDragStart).toHaveBeenCalledWith(dragStartEvent)
        expect(onDragEnd).toHaveBeenCalledWith(dragEndEvent)
    })

    it('keeps rotation updates continuous for every widget preview', async () => {
        installGlobals()

        renderWidget({type: LGS_VISUAL_WIDGET, rotatable: true})

        await waitFor(() => expect(__.ui.widgetManager.retrieveConfig).toHaveBeenCalled())

        expect(latestMoveableProps().throttleRotate).toBe(0)

        latestMoveableProps().onRotate({rotate: 12.345})

        expect(lgs.stores.ui.widget.current.rotate).toBe(12.345)
    })

    it('keeps center snap enabled for visual widgets when grid snap is disabled', async () => {
        installGlobals({grid: {enabled: false, size: 30, snap: true}})

        const view = renderWidget({type: LGS_VISUAL_WIDGET})
        activateSnapGuides(view)

        await waitFor(() => {
            expect(latestMoveableProps().verticalGuidelines.map(guideline => guideline.pos)).toEqual([110])
            expect(latestMoveableProps().horizontalGuidelines.map(guideline => guideline.pos)).toEqual([70])
        })
        expect(latestMoveableProps().snappable).toBe(true)
    })

    it('limits crop snapping to the board edges', async () => {
        installGlobals({grid: {enabled: true, size: 50, snap: true}})

        const view = renderWidget({
            type:      LGS_VISUAL_WIDGET,
            isCropper: true,
            snappable: true,
        })
        activateSnapGuides(view)

        await waitFor(() => {
            expect(latestMoveableProps().elementGuidelines).toEqual([lgs.canvas])
            expect(latestMoveableProps().verticalGuidelines).toEqual([])
            expect(latestMoveableProps().horizontalGuidelines).toEqual([])
        })
        expect(latestMoveableProps().snapCenter).toBe(false)
        expect(latestMoveableProps().snapElement).toBe(true)
        expect(latestMoveableProps().snapDirections).toEqual({
            top:    true,
            right:  true,
            bottom: true,
            left:   true,
            center: false,
            middle: false,
        })
        expect(latestMoveableProps().elementSnapDirections).toEqual({
            top:    true,
            left:   true,
            bottom: true,
            right:  true,
            center: false,
            middle: false,
        })
    })

    it('adds grid guidelines for visual widgets only when grid snap is enabled', async () => {
        installGlobals({grid: {enabled: true, size: 50, snap: true}})

        const view = renderWidget({type: LGS_VISUAL_WIDGET})
        activateSnapGuides(view)

        await waitFor(() => {
            expect(latestMoveableProps().verticalGuidelines.map(guideline => guideline.pos)).toEqual([10, 60, 110, 160, 210])
            expect(latestMoveableProps().horizontalGuidelines.map(guideline => guideline.pos)).toEqual([20, 70, 120])
        })
        expect(latestMoveableProps().snappable).toBe(true)
    })

    it('adds Replay Expert alignment guides as snap targets for widgets', async () => {
        installGlobals()
        lgs.settings.ui.replay = proxy({userMode: 'expert'})
        lgs.stores.replay.recordingSync = true
        lgs.stores.replay.alignmentGuides = [
            {id: 'vertical-guide', orientation: 'vertical', position: 0.25},
            {id: 'horizontal-guide', orientation: 'horizontal', position: 0.75},
        ]
        lgs.stores.ui.video.editing = true

        const view = renderWidget({type: LGS_VISUAL_WIDGET, widgetsBoard: VIDEO_WIDGETS_BOARD})
        activateSnapGuides(view)

        await waitFor(() => {
            expect(latestMoveableProps().verticalGuidelines.map(guideline => guideline.pos)).toEqual([60, 110])
            expect(latestMoveableProps().horizontalGuidelines.map(guideline => guideline.pos)).toEqual([70, 95])
        })
        expect(latestMoveableProps().verticalGuidelines[0].className).toBe('lgs-widget-snap-alignment-guideline')
        expect(latestMoveableProps().horizontalGuidelines[1].className).toBe('lgs-widget-snap-alignment-guideline')
    })

    it('snaps video widgets to other widgets on the same board', async () => {
        installGlobals()
        const videoBoard = document.createElement('div')
        videoBoard.dataset.widgetsBoard = 'video-crop-zone'
        videoBoard.getBoundingClientRect = vi.fn(() => rect)
        document.body.appendChild(videoBoard)
        const peer = document.createElement('div')
        peer.className = 'lgs-widget'
        const peerContainer = document.createElement('div')
        peerContainer.className = 'lgs-widget-container'
        peerContainer.dataset.widget = 'peer-widget#test'
        peerContainer.appendChild(peer)
        document.body.appendChild(peerContainer)
        lgs.stores.ui.widget.list.set('peer-widget#test', {widgetsBoard: 'video-crop-zone'})
        __.ui.widgetManager.resolveWidgetsBoardContainer.mockReturnValue(videoBoard)
        __.ui.widgetManager.resolveWidgetsBoardReferenceContainer.mockReturnValue(videoBoard)

        const view = renderWidget({type: LGS_VISUAL_WIDGET, widgetsBoard: 'video-crop-zone'})
        activateSnapGuides(view)

        await waitFor(() => expect(latestMoveableProps().elementGuidelines).toEqual([
            videoBoard,
            {element: peer, className: 'lgs-widget-snap-element-guideline', refresh: true},
        ]))
    })

    it('keeps the clock mirror mounted across hidden and visible timeline clips', async () => {
        installGlobals()
        const id = 'dynamic-time-widget#clock'
        lgs.theJourney = {slug: 'clock', metrics: proxy({points: []})}
        lgs.stores.main = proxy({theJourney: lgs.theJourney, components: {journeyStats: proxy({points: []})}})
        __.ui.ui = {resolveItemColor: () => 'black'}
        lgs.stores.ui.video.exporting = true
        Object.assign(lgs.stores.replay, {
            recordingSync: true,
            timeline: {currentTimeMillis: 0},
            preparationTimeline: {tracks: [{id, clips: [{start: 5, end: 10, metadata: {widgetId: id}}]}]},
        })
        render(<DynamicTimeWidget id={id} widgetsBoard={VIDEO_WIDGETS_BOARD}/>)
        await waitFor(() => expect(widgetCanvasState.instances).toHaveLength(1))
        const mirror = widgetCanvasState.instances[0]
        expect(mirror.target.dataset.videoOverlayVisible).toBe('false')
        const widgetShell = document.querySelector(`[data-widget="${id}"] .lgs-widget`)
        expect(widgetShell.classList.contains('lgs-widget-user-hidden')).toBe(true)
        for (const [time, visible] of [[5000, true], [11000, false], [6000, true]]) {
            await act(async () => { lgs.stores.replay.timeline.currentTimeMillis = time })
            await waitFor(() => expect(mirror.target.dataset.videoOverlayVisible).toBe(String(visible)))
            expect(widgetShell.classList.contains('lgs-widget-user-hidden')).toBe(!visible)
            expect(mirror.target.isConnected).toBe(true)
            expect(mirror.destroy).not.toHaveBeenCalled()
        }
        expect(widgetCanvasState.instances).toHaveLength(1)
    })

    it('attaches the mirror when content arrives and follows a replacement root', async () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true
        const config = {
            id: 'journey-stats-widget#late',
            group: 'test-widgets',
            type: LGS_VISUAL_WIDGET,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        }
        const view = render(<Widget isVisible={true} config={config}/>)
        await waitFor(() => expect(__.ui.widgetManager.setupElement).toHaveBeenCalled())
        await new Promise(resolve => requestAnimationFrame(resolve))
        expect(widgetCanvasState.instances).toHaveLength(0)
        view.rerender(<Widget isVisible={true} config={config}><div>initial</div></Widget>)
        await waitFor(() => expect(widgetCanvasState.instances[0]?.target.textContent).toBe('initial'))
        view.rerender(<Widget isVisible={true} config={config}><section>updated</section></Widget>)
        await waitFor(() => expect(widgetCanvasState.instances[1]?.target.textContent).toBe('updated'))
        expect(widgetCanvasState.instances[0].destroy).toHaveBeenCalledOnce()
    })

    it('starts a capture mirror when replay preparation begins after a widget has mounted', async () => {
        installGlobals()
        const config = {
            id:             'journey-stats-widget#capture',
            group:          'test-widgets',
            showControlBox: true,
            type:           LGS_VISUAL_WIDGET,
        }
        const renderConfiguredWidget = () => (
            <Widget isVisible={true} config={config}>
                <div>content</div>
            </Widget>
        )
        const view = render(renderConfiguredWidget())

        await waitFor(() => expect(__.ui.widgetManager.setupElement).toHaveBeenCalledTimes(1))
        expect(widgetCanvasState.instances).toHaveLength(0)

        lgs.stores.ui.video.preRecording = true
        view.rerender(renderConfiguredWidget())

        await waitFor(() => expect(widgetCanvasState.instances).toHaveLength(1))
        const mirror = widgetCanvasState.instances[0]
        await waitFor(() => expect(mirror.getCanvas).toHaveBeenCalledTimes(1))
        expect(__.ui.widgetManager.setupElement).toHaveBeenCalledTimes(1)

        lgs.stores.ui.video.preRecording = false
        view.rerender(renderConfiguredWidget())
        await waitFor(() => expect(mirror.destroy).toHaveBeenCalledTimes(1))
    })

    it('keeps the cropper host transparent to pointer events during capture lock', () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true

        const {container} = renderWidget({
            id:       'video-crop-zone',
            type:     LGS_VISUAL_WIDGET,
            isCropper: true,
        })

        expect(container.querySelector('.lgs-widget-container')?.style.pointerEvents).toBe('none')
        expect(container.querySelector('.lgs-widget')?.classList.contains('crop-pass-through')).toBe(true)
    })

    it('keeps an unselected cropper transparent while editing the video frame', () => {
        installGlobals()

        const {container} = renderWidget({
            id:        'video-crop-zone',
            type:      LGS_VISUAL_WIDGET,
            isCropper: true,
            resizable: true,
        })

        expect(container.querySelector('.lgs-widget-container')?.style.pointerEvents).toBe('none')
        expect(container.querySelector('.lgs-widget')?.classList.contains('crop-pass-through')).toBe(true)
        expect(latestMoveableProps().className).toContain('lgs-widget-control-box-hidden')
    })

    it('locks visual widget input only during synchronized recording', () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true

        const view = renderWidget({type: LGS_VISUAL_WIDGET})

        expect(view.container.querySelector('.lgs-widget')?.classList.contains('recording-locked')).toBe(false)

        lgs.stores.ui.video.preRecording = false
        lgs.stores.ui.video.exporting = true
        view.rerender(
            <Widget isVisible={true} config={{
                id:             'snap-widget',
                group:          'test-widgets',
                showControlBox: true,
                type:           LGS_VISUAL_WIDGET,
            }}>
                <div>content</div>
            </Widget>,
        )
        expect(view.container.querySelector('.lgs-widget')?.classList.contains('recording-locked')).toBe(false)

        lgs.stores.replay.recordingSync = true
        view.rerender(
            <Widget isVisible={true} config={{
                id:             'snap-widget',
                group:          'test-widgets',
                showControlBox: true,
                type:           LGS_VISUAL_WIDGET,
            }}>
                <div>content</div>
            </Widget>,
        )
        expect(view.container.querySelector('.lgs-widget')?.classList.contains('recording-locked')).toBe(true)
    })

    it.each(['active', 'playing', 'paused'])('keeps widget mouse interaction while Replay is %s', replayState => {
        installGlobals()
        lgs.stores.ui.widget.current = {id: 'snap-widget#test', rotate: 0}
        const props = {
            isVisible: true,
            config:    {id: 'snap-widget', group: 'test-widgets', draggable: true},
        }
        const widgetAction = vi.fn()
        const view = renderWidget(props.config, <button type="button" onClick={widgetAction}>Widget action</button>)

        lgs.stores.replay[replayState] = true
        view.rerender(
            <Widget isVisible={props.isVisible} config={props.config}>
                <button type="button" onClick={widgetAction}>Widget action</button>
            </Widget>,
        )

        const container = view.container.querySelector('.lgs-widget-container')
        expect(view.container.querySelector('.lgs-widget')?.classList.contains('recording-locked')).toBe(false)
        expect(container?.classList.contains('replay-playback-input-blocked')).toBe(false)
        expect(container?.style.pointerEvents).toBe('auto')
        expect(latestMoveableProps().draggable).toBe(true)
        expect(latestMoveableProps().className).not.toContain('lgs-widget-control-box-hidden')
        fireEvent.click(view.getByRole('button', {name: 'Widget action'}))
        expect(widgetAction).toHaveBeenCalledOnce()
    })

    it('uses the defined crop zone as an input shield during Replay', () => {
        installGlobals()
        lgs.stores.replay.active = true

        const {container} = renderWidget({
            id:        'video-crop-zone',
            type:      LGS_VISUAL_WIDGET,
            isCropper: true,
            resizable: true,
        })

        expect(container.querySelector('.lgs-widget-container')?.style.pointerEvents).toBe('auto')
        expect(container.querySelector('.lgs-widget-container')?.classList.contains('replay-crop-zone-input-shield'))
            .toBe(true)
        expect(latestMoveableProps().draggable).toBe(false)
        expect(latestMoveableProps().className).toContain('lgs-widget-control-box-hidden')

    })

    it('keeps the preview crop frame pass-through while its handles stay interactive', () => {
        installGlobals()
        lgs.stores.ui.video.replayExpertEditorActive = true

        const {container} = renderWidget({
            id:                         'video-crop-zone',
            type:                       LGS_VISUAL_WIDGET,
            isCropper:                  true,
            resizable:                  true,
            forceControlBox:            true,
            allowInteractionDuringReplay: true,
        })

        const cropZone = container.querySelector('.lgs-widget-container')
        expect(cropZone?.style.pointerEvents).toBe('none')
        expect(cropZone?.classList.contains('replay-crop-zone-input-shield')).toBe(false)
        expect(latestMoveableProps().draggable).toBe(true)
        expect(latestMoveableProps().renderDirections.length).toBeGreaterThan(0)
    })

    it('keeps the selected cropper content transparent while preserving its moveable handles', () => {
        installGlobals()
        lgs.stores.ui.widget.current = {id: 'video-crop-zone#test', rotate: 0}

        const {container} = renderWidget({
            id:        'video-crop-zone',
            type:      LGS_VISUAL_WIDGET,
            isCropper: true,
            resizable: true,
        })

        expect(container.querySelector('.lgs-widget-container')?.style.pointerEvents).toBe('none')
        expect(container.querySelector('.lgs-widget')?.classList.contains('crop-pass-through')).toBe(true)
        expect(latestMoveableProps().className).not.toContain('lgs-widget-control-box-hidden')
        expect(latestMoveableProps().useResizeObserver).toBe(true)
    })

    it('portals preview crop handles to the unscaled root and routes resize gestures to the widget manager', () => {
        installGlobals()
        lgs.stores.replay.active = true
        const manager = __.ui.widgetManager
        Object.assign(manager, {onResizeStart: vi.fn(), onResize: vi.fn(), onResizeEnd: vi.fn()})
        const {container} = renderWidget({
            id: 'video-crop-zone',
            type: LGS_VISUAL_WIDGET,
            isCropper: true,
            resizable: true,
            forceControlBox: true,
            allowInteractionDuringReplay: true,
        })
        const moveable = latestMoveableProps()
        const event = {target: container.querySelector('.lgs-widget'), width: 400, height: 225}
        expect(moveable.container).toBe(document.body)
        expect(moveable.rootContainer).toBe(document.body)
        expect(moveable.className).toContain('replay-expert-crop-moveable-portal')
        expect(container.querySelector('[data-testid="moveable"]')).toBeNull()
        expect(document.body.querySelector('[data-testid="moveable"]')).not.toBeNull()
        expect(moveable.renderDirections).toContain('se')
        expect(moveable.className).not.toContain('lgs-widget-control-box-hidden')
        moveable.onResizeStart(event)
        moveable.onResize(event)
        moveable.onResizeEnd(event)
        expect(manager.onResizeStart).toHaveBeenCalledWith(event)
        expect(manager.onResize).toHaveBeenCalledWith(event, expect.anything(), expect.any(Function))
        expect(manager.onResizeEnd).toHaveBeenCalledWith(event)
    })

    it('clamps crop drags to the active Basic or Expert viewer before transforming the cropzone', async () => {
        installGlobals()
        const manager = __.ui.widgetManager
        let activeCropConfig = null
        const preparedConfigs = []
        const cropperBounds = {
            applyCropToOverlay: vi.fn(),
            dispatchCropUpdate: vi.fn(),
        }
        const draggable = new WidgetDraggable(manager, cropperBounds, {})
        manager.getWidgetConfig.mockImplementation(id => activeCropConfig?.id === id
            ? activeCropConfig
            : {id, ratio: {locked: false}})
        manager.onDrag.mockImplementation(event => draggable.onDrag(event))
        manager.setupElement.mockImplementation(async (element, config, setBounds, _setPosition, moveable) => {
            const viewerBounds = config.container.getBoundingClientRect()
            const bounds = {
                left: viewerBounds.left,
                top: viewerBounds.top,
                right: viewerBounds.right,
                bottom: viewerBounds.bottom,
            }
            act(() => setBounds(bounds))
            preparedConfigs.push(config)
            activeCropConfig = {
                ...config,
                bounds,
                outsideOverlay: {style: {}},
            }
            element.id = config.id
            moveable.current = {...(moveable.current ?? {}), target: element}
            return true
        })

        const cases = [
            {
                mode: 'Basic',
                crop: {left: 50, top: 40, width: 100, height: 50},
                translation: [500, 500],
                expected: [52, 22],
                expectedContainer: () => lgs.canvas,
            },
            {
                mode: 'Expert',
                crop: {left: 1160, top: 650, width: 100, height: 50},
                translation: [200, 100],
                expected: [12, 12],
                expectedContainer: () => expertViewer,
            },
        ]
        const expertViewer = document.createElement('div')
        expertViewer.getBoundingClientRect = vi.fn(() => ({
            left: 0,
            top: 0,
            right: 1280,
            bottom: 720,
            width: 1280,
            height: 720,
        }))
        document.body.append(expertViewer)

        try {
            for (const {mode, crop, translation, expected, expectedContainer} of cases) {
                const expert = mode === 'Expert'
                lgs.stores.ui.video.replayExpertEditorActive = expert
                const view = renderWidget({
                    id: 'video-crop-zone',
                    type: LGS_VISUAL_WIDGET,
                    isCropper: true,
                    resizable: true,
                    forceControlBox: true,
                    allowInteractionDuringReplay: expert,
                    ...(expert ? {container: expertViewer} : {}),
                    cropDimensions: crop,
                    margin: 8,
                })

                await waitFor(() => expect(preparedConfigs).toHaveLength(expert ? 2 : 1))
                const prepared = preparedConfigs.at(-1)
                expect(prepared.container).toBe(expectedContainer())
                expect(prepared.boundsContainer).toBe(expectedContainer())
                const target = view.container.querySelector('.lgs-widget')
                Object.assign(target.style, {
                    left: `${crop.left}px`,
                    top: `${crop.top}px`,
                    width: `${crop.width}px`,
                    height: `${crop.height}px`,
                })
                activeCropConfig.cropDimensions = {...crop}

                const event = {
                    target,
                    translate: [...translation],
                    inputEvent: {
                        clientX: 40,
                        clientY: 40,
                        pointerType: 'mouse',
                        target,
                        composedPath: () => [target],
                    },
                }
                act(() => latestMoveableProps().onDrag(event))

                expect(event.translate).toEqual(expected)
                expect(target.style.transform).toContain(`translate(${expected[0]}px, ${expected[1]}px)`)
                expect(activeCropConfig.cropDimensions.left + activeCropConfig.cropDimensions.width)
                    .toBeLessThanOrEqual(activeCropConfig.bounds.right - 8)
                expect(activeCropConfig.cropDimensions.top + activeCropConfig.cropDimensions.height)
                    .toBeLessThanOrEqual(activeCropConfig.bounds.bottom - 8)

                view.unmount()
            }
        }
        finally {
            expertViewer.remove()
        }
    })

    it('keeps a selected frameless widget draggable without exposing its control box', () => {
        installGlobals()
        const id = 'main-camera-joystick-widget'
        lgs.stores.ui.widget.current = {id, rotate: 0}

        renderWidget({id, draggable: true, showControlBox: false})

        expect(latestMoveableProps().draggable).toBe(true)
        expect(latestMoveableProps().edgeDraggable).toBe(false)
        expect(latestMoveableProps().className).toContain('lgs-widget-control-box-hidden')
    })

    it('keeps Shift drags over camBall controls for the pivot instead of moving the widget', () => {
        installGlobals()
        const {container} = renderWidget({id: 'main-camera-joystick-widget', draggable: true, shiftDragEnabled: false})
        const widget = container.querySelector('.lgs-widget')
        fireEvent.mouseEnter(widget, {shiftKey: true})
        expect(container.querySelector('.lgs-widget-shift-drag-overlay')).toBeNull()
        const control = document.createElement('span')
        control.className = 'lgs-widget-no-drag'
        const stopDrag = vi.fn()
        latestMoveableProps().onDragStart({
            inputEvent: {shiftKey: true, target: control, composedPath: () => [control]},
            stopDrag,
        })
        expect(stopDrag).toHaveBeenCalledOnce()
        expect(latestMoveableProps().draggable).toBe(true)
    })

    it('keeps the Shift drag overlay enabled for widgets by default', () => {
        installGlobals()
        const {container} = renderWidget({id: 'snap-widget', draggable: true})
        fireEvent.mouseEnter(container.querySelector('.lgs-widget'), {shiftKey: true})
        expect(container.querySelector('.lgs-widget-shift-drag-overlay')).not.toBeNull()
    })

    it('recognizes the cropper base identifier while its runtime identifier is being resolved', () => {
        installGlobals()
        lgs.stores.ui.widget.current = {id: 'video-crop-zone', rotate: 0}

        renderWidget({
            id:        'video-crop-zone',
            type:      LGS_VISUAL_WIDGET,
            isCropper: true,
            resizable: true,
        })

        expect(latestMoveableProps().className).not.toContain('lgs-widget-control-box-hidden')
        expect(latestMoveableProps().renderDirections).toEqual(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])
        expect(latestMoveableProps().zoom).toBe(1)
    })

    it('keeps crop handles usable during recording preparation and hides them during capture', () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true

        const {rerender} = render(
            <Widget isVisible={true} config={{
                id: 'video-crop-zone', group: 'test-widgets', type: LGS_VISUAL_WIDGET,
                isCropper: true, resizable: true, forceControlBox: true,
            }}><div>content</div></Widget>,
        )

        expect(latestMoveableProps().resizable).toBe(true)
        expect(latestMoveableProps().className).not.toContain('lgs-widget-control-box-hidden')

        lgs.stores.ui.video.exporting = true
        rerender(
            <Widget isVisible={true} config={{
                id: 'video-crop-zone', group: 'test-widgets', type: LGS_VISUAL_WIDGET,
                isCropper: true, resizable: true, forceControlBox: true,
            }}><div>content</div></Widget>,
        )

        expect(latestMoveableProps().resizable).toBe(false)
        expect(latestMoveableProps().className).toContain('lgs-widget-control-box-hidden')
    })

    it('selects a cropper when a selection request is received', async () => {
        installGlobals()

        render(
            <Widget
                isVisible={true}
                selectionRequestKey={1}
                config={{
                    id:            'video-crop-zone',
                    group:         'test-widgets',
                    showControlBox: true,
                    type:          LGS_VISUAL_WIDGET,
                    isCropper:     true,
                    resizable:     true,
                }}>
                <div>content</div>
            </Widget>,
        )

        await waitFor(() => expect(lgs.stores.ui.widget.current.id).toBe('video-crop-zone#test'))
        await waitFor(() => expect(latestMoveableProps().renderDirections).toEqual(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']))
        expect(latestMoveableProps().zoom).toBe(1)
        expect(latestMoveableProps().resizable).toBe(true)
        expect(__.ui.widgetManager.manageControlBox).toHaveBeenCalled()
    })

    it('cancels an in-flight canvas mirror initialization when the widget unmounts', async () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true

        let resolveInitialization = null
        widgetCanvasState.init = () => new Promise(resolve => {
            resolveInitialization = resolve
        })

        const {unmount} = renderWidget({
            type:         LGS_VISUAL_WIDGET,
            widgetsBoard: 'video-crop-zone',
        })

        await waitFor(() => expect(widgetCanvasState.instances).toHaveLength(1))
        const mirror = widgetCanvasState.instances[0]

        unmount()
        expect(mirror.destroy).toHaveBeenCalledTimes(1)

        resolveInitialization()
        await waitFor(() => expect(mirror.destroy).toHaveBeenCalledTimes(2))
        expect(mirror.getCanvas).not.toHaveBeenCalled()
    })

    it('cleans up a canvas mirror whose asynchronous initialization is aborted', async () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true
        widgetCanvasState.init = () => Promise.reject(new DOMException('Capture aborted', 'AbortError'))

        renderWidget({
            type:         LGS_VISUAL_WIDGET,
            widgetsBoard: 'video-crop-zone',
        })

        await waitFor(() => expect(widgetCanvasState.instances).toHaveLength(1))
        const mirror = widgetCanvasState.instances[0]
        await waitFor(() => expect(mirror.destroy).toHaveBeenCalledTimes(1))

        expect(mirror.getCanvas).not.toHaveBeenCalled()
    })

    it('reports a failed capture mirror initialization with its widget identifier', async () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true
        const error = new Error('Canvas capture failed')
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        widgetCanvasState.init = () => Promise.reject(error)

        renderWidget({
            id:           'logo-widget#capture',
            type:         LGS_VISUAL_WIDGET,
            widgetsBoard: 'video-crop-zone',
        })

        await waitFor(() => expect(consoleError).toHaveBeenCalledWith(
            '[Widget] Failed to initialize capture mirror for "logo-widget#capture":',
            error,
        ))
        expect(widgetCanvasState.instances[0].destroy).toHaveBeenCalledTimes(1)
    })

    it('retains a connected video capture mirror after its first raster attempt fails', async () => {
        installGlobals()
        lgs.stores.ui.video.preRecording = true
        const error = new Error('Temporary canvas capture failure')
        const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        widgetCanvasState.diagnostics = {
            originalConnected: true,
            registered: true,
            destroyed: false,
        }
        widgetCanvasState.init = () => Promise.reject(error)

        renderWidget({
            id:           'dynamic-stats-widget#capture',
            type:         LGS_VISUAL_WIDGET,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        })

        await waitFor(() => expect(consoleWarn).toHaveBeenCalledWith(
            '[Widget] Initial capture failed; retaining the Replay mirror for retry for "dynamic-stats-widget#capture":',
            error,
            widgetCanvasState.diagnostics,
        ))
        const mirror = widgetCanvasState.instances[0]
        expect(mirror.destroy).not.toHaveBeenCalled()
        expect(mirror.getCanvas().style.visibility).toBe('hidden')
    })

    it('does not snap a visual widget to widgets on another board', async () => {
        installGlobals()
        const otherBoardWidget = document.createElement('div')
        otherBoardWidget.className = 'lgs-widget'
        const otherContainer = document.createElement('div')
        otherContainer.className = 'lgs-widget-container'
        otherContainer.dataset.widget = 'other-widget#test'
        otherContainer.appendChild(otherBoardWidget)
        document.body.appendChild(otherContainer)
        lgs.stores.ui.widget.list.set('other-widget#test', {widgetsBoard: 'other-board'})

        const view = renderWidget({type: LGS_VISUAL_WIDGET, widgetsBoard: 'video-crop-zone'})
        activateSnapGuides(view)

        await waitFor(() => expect(latestMoveableProps().elementGuidelines).toEqual([lgs.canvas]))
    })
})
