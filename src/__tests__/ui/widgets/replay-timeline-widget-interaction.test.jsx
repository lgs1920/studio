// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-timeline-widget-interaction.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-08
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {forwardRef, useEffect, useImperativeHandle, useRef} from 'react'
import {LGS_VISUAL_WIDGET, VIDEO_WIDGETS_BOARD} from '@Core/constants'

const moveableState = vi.hoisted(() => ({props: []}))
const widgetCanvasState = vi.hoisted(() => ({instances: []}))

vi.mock('react-moveable', () => ({
    default: forwardRef((props, ref) => {
        useImperativeHandle(ref, () => ({updateRect: vi.fn()}), [])
        moveableState.props.push(props)
        return <div data-testid="moveable"/>
    }),
}))

vi.mock('@Components/MainUI/context-menu/usePointerInteractions', () => ({
    usePointerInteractions: () => () => {},
}))

vi.mock('@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas', () => {
    class Widget2CanvasMock {
        constructor() {
            const canvas = document.createElement('canvas')
            const instance = {
                destroy:   vi.fn(),
                getCanvas: vi.fn(() => canvas),
                init:      vi.fn(() => Promise.resolve()),
            }
            widgetCanvasState.instances.push(instance)
            return instance
        }
    }

    return {Widget2Canvas: vi.fn(Widget2CanvasMock)}
})

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button {...props}>{children}</button>,
    WaIcon: ({name}) => <span data-icon={name}/>,
    WaSlider: forwardRef((props, ref) => {
        const sliderProps = Object.fromEntries(Object.entries(props).filter(([key]) => ![
            'children', 'label-at-start', 'width-auto', 'withTooltip', 'valueFormatter',
        ].includes(key)))
        return <div data-slider><input ref={ref} {...sliderProps}/>{props.children}</div>
    }),
    WaTooltip: ({children, ...props}) => <span data-tooltip {...props}>{children}</span>,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar', () => ({
    VideoRecordingSettingsToolbar: () => <div data-testid="video-recording-settings-toolbar"/>,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsMenus', () => ({
    VideoRecordingSettingsMenus: () => <div data-testid="video-recording-settings-menu-content"/>,
}))

vi.mock('@awesome.me/webawesome/dist/components/button/button.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/card/card.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/color-picker/color-picker.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/drawer/drawer.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/icon/icon.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/input/input.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/popup/popup.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/split-panel/split-panel.js', () => ({}))
vi.mock('@awesome.me/webawesome/dist/components/tooltip/tooltip.js', () => ({}))

import {Widget} from '@Components/MainUI/widgets/Widget'
import {ReplayTimelinePreview} from '@Components/MainUI/video/ReplayTimelinePreview'
import {LGS1920Timeline} from '@lgs1920/timeline'

const rect = {
    left:   10,
    top:    20,
    right:  210,
    bottom: 120,
    width:  200,
    height: 100,
}

const installGlobals = () => {
    globalThis.ResizeObserver = class {
        observe = vi.fn()
        unobserve = vi.fn()
        disconnect = vi.fn()
    }

    const canvas = document.createElement('div')
    canvas.getBoundingClientRect = vi.fn(() => rect)
    document.body.append(canvas)

    globalThis.lgs = {
        canvas,
        colors: {
            poiDefaultBackground: 'var(--wa-color-neutral-0)',
            poiDefault: 'var(--wa-color-neutral-0)',
        },
        scene: {render: vi.fn()},
        settings: {
            widgets: {},
            ui: {
                toolbars: proxy({opacity: 1}),
                widgets:  {grid: proxy({enabled: false, size: 30, snap: true})},
                replay:  {duration: 4, clips: {catalog: {}, start: [], stop: []}},
            },
        },
        stores: {
            main: proxy({theJourney: null}),
            replay: proxy({
                recordingSync: true,
                direction:      1,
                playing:        false,
                dynamicFrameState: {frameTimeMs: 1_000},
                timeline:       {},
                clips:           {catalog: {}, start: [], stop: []},
            }),
            ui: proxy({
                contextMenu: {visible: false, type: null, targetId: null, position: null},
                drawers: {open: null, entity: null},
                video: {
                    editing:             true,
                    timelinePreviewActive: true,
                    fps:                  0,
                    preRecording:         false,
                    recording:             false,
                    exporting:           false,
                    finalizing:            false,
                },
                widget: {current: {id: null, rotate: 0}, list: proxyMap()},
            }),
        },
    }

    globalThis.__ = {
        app: {parsePx: value => parseFloat(value) || 0},
        widgets: new Map(),
        ui: {
            drawerManager: {close: vi.fn()},
            widgetCache: {mount: vi.fn()},
            widgetManager: {
                cloneContext: vi.fn(context => context),
                defineElementId: vi.fn((group, id) => `${id}#test`),
                disposeElement: vi.fn(),
                getTransform: vi.fn(() => ({scale: {x: 1, y: 1}, rotate: 0})),
                getWidgetConfig: vi.fn(id => ({id, ratio: {locked: false}})),
                maxWidgets: vi.fn(() => 50),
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
                        moveable.current = {...(moveable.current ?? {}), target: element}
                    }
                    return true
                }),
            },
            replay: {
                enterReplayPreparation: vi.fn(async () => true),
            },
        },
    }
}

const renderWidget = (children, configOverrides = {}) => render(
    <Widget isVisible={true} config={{
        id:             'timeline-isolation-widget',
        group:          'test-widgets',
        type:           LGS_VISUAL_WIDGET,
        showControlBox: true,
        draggable:      true,
        resizable:      true,
        handle:         'lgs1920-timeline',
        ...configOverrides,
    }}>
        {children}
    </Widget>,
)

const createTimeline = () => {
    const timeline = new LGS1920Timeline()
    timeline.timeline = {
        durationMillis: 10_000,
        visible: true,
        hostInteraction: 'selectable',
        hostNoDragClass: 'lgs-widget-no-drag',
    }
    timeline.tracks = []
    timeline.currentTimeMillis = 0
    return timeline
}

const TimelineMount = ({timeline}) => {
    const containerRef = useRef(null)

    useEffect(() => {
        if (!containerRef.current?.contains(timeline)) containerRef.current?.append(timeline)
        return () => timeline.remove()
    }, [timeline])

    return <div ref={containerRef}/>
}

const pointerDown = element => {
    act(() => {
        element.dispatchEvent(new MouseEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            composed: true,
            button: 0,
        }))
    })
}

describe('Replay timeline widget interaction isolation', () => {
    beforeEach(() => {
        moveableState.props = []
        widgetCanvasState.instances = []
        installGlobals()
    })

    afterEach(() => {
        cleanup()
        document.body.innerHTML = ''
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('keeps the empty widget frame selectable', () => {
        const {container} = renderWidget(<div data-testid="empty-frame"/>)

        pointerDown(container.querySelector('[data-testid="empty-frame"]'))

        expect(lgs.stores.ui.widget.current.id).toBe('timeline-isolation-widget#test')
    })

    it('shows and hides a video widget from the active Replay timeline without persisting visibility', async () => {
        const widgetId = 'timeline-isolation-widget#test'
        lgs.stores.ui.widget.list.set(widgetId, {visible: false})
        lgs.stores.replay.active = true
        lgs.stores.replay.dynamicFrameState = {active: true, frameTimeMs: 1000}
        lgs.stores.replay.preparationTimeline = {
            timeline: {durationMillis: 10000},
            tracks: [{
                id: widgetId,
                widgetId,
                widgetIds: [widgetId],
                visible: true,
                clips: [{start: 0, end: 2, visible: true, metadata: {widgetId}}],
            }],
        }
        const {container} = renderWidget(<div/>, {
            canHide: true,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        })
        const widgetElement = container.querySelector('.lgs-widget')

        expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(false)
        expect(lgs.stores.ui.widget.list.get(widgetId).visible).toBe(false)

        lgs.stores.replay.preparationTimeline.tracks[0].visible = false
        await waitFor(() => expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(true))
        expect(lgs.stores.ui.widget.list.get(widgetId).visible).toBe(false)
    })

    it('applies the saved timeline playhead while Replay is idle in the editor', async () => {
        const widgetId = 'timeline-isolation-widget#test'
        lgs.stores.replay.preparationTimeline = {
            timeline: {durationMillis: 10_000, currentTimeMillis: 0},
            tracks: [{
                id: widgetId,
                widgetId,
                widgetIds: [widgetId],
                visible: true,
                clips: [{start: 3, end: 8, visible: true, metadata: {widgetId}}],
            }],
        }
        const {container} = renderWidget(<div/>, {id: widgetId, widgetsBoard: VIDEO_WIDGETS_BOARD})
        const widgetElement = container.querySelector('.lgs-widget')

        expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(true)

        lgs.stores.replay.preparationTimeline.timeline.currentTimeMillis = 5000
        await waitFor(() => expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(false))
        expect(container.querySelector('.lgs-widget')).toBe(widgetElement)
    })

    it('keeps the widget DOM while its video board is replaced', async () => {
        const firstBoard = document.createElement('div')
        firstBoard.getBoundingClientRect = () => rect
        document.body.append(firstBoard)
        let activeBoard = firstBoard
        const manager = __.ui.widgetManager
        manager.resolveWidgetsBoardContainer.mockImplementation(() => activeBoard)
        const {container} = renderWidget(<div data-testid="stable-content"/>, {
            id: 'text-widget#stable',
            container: firstBoard,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        })
        await waitFor(() => expect(manager.setupElement).toHaveBeenCalled())
        const element = container.querySelector('.lgs-widget')

        const nextBoard = document.createElement('div')
        nextBoard.getBoundingClientRect = () => rect
        activeBoard = nextBoard
        firstBoard.replaceWith(nextBoard)

        await waitFor(() => expect(manager.setupElement).toHaveBeenCalledWith(
            element, expect.objectContaining({container: nextBoard, boundsContainer: nextBoard}),
            expect.any(Function), expect.any(Function), expect.anything(),
        ))
        expect(container.querySelector('.lgs-widget')).toBe(element)
        expect(container.querySelector('[data-testid="stable-content"]')).not.toBeNull()
    })

    it('follows the canonical manual timeline time while an older Replay frame is active', async () => {
        const widgetId = 'timeline-isolation-widget#manual'
        lgs.stores.replay.timeline.currentTimeMillis = 5000
        lgs.stores.replay.dynamicFrameState = {active: true, frameTimeMs: 1000}
        lgs.stores.replay.preparationTimeline = {
            timeline: {durationMillis: 10_000, currentTimeMillis: 0},
            tracks: [{
                id: widgetId,
                widgetId,
                widgetIds: [widgetId],
                visible: true,
                clips: [{start: 3, end: 8, visible: true, metadata: {widgetId}}],
            }],
        }
        const {container} = renderWidget(<div/>, {id: widgetId, widgetsBoard: VIDEO_WIDGETS_BOARD})
        const widgetElement = container.querySelector('.lgs-widget')

        expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(false)

        lgs.stores.replay.timeline.currentTimeMillis = 9000
        await waitFor(() => expect(widgetElement.classList.contains('lgs-widget-user-hidden')).toBe(true))
    })

    it('does not open its context menu when the widget disables it', () => {
        const {container} = renderWidget(<div/>, {contextMenuEnabled: false})

        fireEvent.contextMenu(container.querySelector('.lgs-widget'), {clientX: 20, clientY: 30})

        expect(lgs.stores.ui.contextMenu.visible).toBe(false)
    })

    it('keeps the context menu enabled by default', () => {
        const {container} = renderWidget(<div/>)

        fireEvent.contextMenu(container.querySelector('.lgs-widget'), {clientX: 20, clientY: 30})

        expect(lgs.stores.ui.contextMenu).toMatchObject({
            visible:  true,
            type:     'widget',
            targetId: 'timeline-isolation-widget#test',
            position: {x: 20, y: 30},
        })
    })

    it('keeps an empty timeline host selectable', () => {
        const timeline = document.createElement('lgs1920-timeline')
        timeline.timeline = {hostInteraction: 'selectable'}
        const {container} = renderWidget(<TimelineMount timeline={timeline}/>)

        pointerDown(container.querySelector('lgs1920-timeline'))

        expect(lgs.stores.ui.widget.current.id).toBe('timeline-isolation-widget#test')
    })

    it('keeps the empty rendered timeline selectable before internal controls exist', async () => {
        const timeline = createTimeline()
        const {container} = renderWidget(<TimelineMount timeline={timeline}/>)

        await waitFor(() => expect(container.querySelector('lgs1920-timeline')?.shadowRoot?.querySelector('[data-surface]')).not.toBeNull())
        pointerDown(container.querySelector('lgs1920-timeline').shadowRoot.querySelector('[part="header"]'))

        expect(lgs.stores.ui.widget.current.id).toBe('timeline-isolation-widget#test')
    })

    it('stops widget selection at the interactive timeline surface', async () => {
        const timeline = createTimeline()
        const {container} = renderWidget(<TimelineMount timeline={timeline}/>)

        await waitFor(() => expect(container.querySelector('lgs1920-timeline')?.shadowRoot?.querySelector('[data-surface]')).not.toBeNull())
        pointerDown(container.querySelector('lgs1920-timeline').shadowRoot.querySelector('[data-surface]'))

        expect(lgs.stores.ui.widget.current.id).toBeNull()
    })

    it('stops widget selection at a rendered track and clip', async () => {
        const timeline = createTimeline()
        timeline.tracks = [{
            id:       'track',
            label:    'Track',
            editable: true,
            clips:    [{id: 'clip', kind: 'video', label: 'Clip', start: 0, end: 2}],
        }]
        const {container} = renderWidget(<TimelineMount timeline={timeline}/>)

        await waitFor(() => expect(container.querySelector('lgs1920-timeline')?.shadowRoot?.querySelector('[data-clip-id="clip"]')).not.toBeNull())
        const shadowRoot = container.querySelector('lgs1920-timeline').shadowRoot
        pointerDown(shadowRoot.querySelector('[data-row-id="track"]'))
        expect(lgs.stores.ui.widget.current.id).toBeNull()

        pointerDown(shadowRoot.querySelector('[data-clip-id="clip"]'))
        expect(lgs.stores.ui.widget.current.id).toBeNull()
    })

    it('uses the timeline host as the moveable target and blocks only marked drag starts', async () => {
        const timeline = createTimeline()
        const {container} = renderWidget(<TimelineMount timeline={timeline}/>)

        await waitFor(() => expect(moveableState.props.at(-1)?.dragTarget?.()).toBe(container.querySelector('lgs1920-timeline')))
        const props = moveableState.props.at(-1)
        const shadowRoot = container.querySelector('lgs1920-timeline').shadowRoot
        const neutralStart = {inputEvent: {composedPath: () => [shadowRoot.querySelector('[part="header"]')]}, stopDrag: vi.fn()}
        const blockedStart = {inputEvent: {composedPath: () => [shadowRoot.querySelector('[data-surface]')]}, stopDrag: vi.fn()}

        props.onDragStart(neutralStart)
        props.onDragStart(blockedStart)

        expect(neutralStart.stopDrag).not.toHaveBeenCalled()
        expect(blockedStart.stopDrag).toHaveBeenCalledOnce()
    })

    it('keeps the real ReplayTimelinePreview selectable outside its interactive regions', async () => {
        const {container} = renderWidget(<ReplayTimelinePreview/>)
        const timeline = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(timeline?.shadowRoot?.querySelector('[data-surface]')).not.toBeNull())
        pointerDown(timeline.shadowRoot.querySelector('[part="header"]'))
        expect(lgs.stores.ui.widget.current.id).toBe('timeline-isolation-widget#test')

        lgs.stores.ui.widget.current.id = null
        pointerDown(timeline.shadowRoot.querySelector('[data-surface]'))
        expect(lgs.stores.ui.widget.current.id).toBeNull()
    })

    it('shrinks Logo and Credits with the real Replay timeline', async () => {
        lgs.colors = {poiDefaultBackground: '#fff', poiDefault: '#fff'}
        const clips = {
            catalog: {
                intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['post-replay'], defaults: {duration: 1}},
            },
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 2}}],
            stop: [{id: 'outro-instance', clipId: 'outro', slot: 'post-replay', enabled: true, params: {duration: 1}}],
        }
        lgs.stores.replay.clips = clips
        for (const [widgetId, zIndex] of [['logo-widget', 10001], ['credits-widget', 10000]]) {
            lgs.settings.widgets[widgetId] = {name: widgetId, icon: 'image'}
            lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex})
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const timeline = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(timeline.timeline.durationMillis).toBe(7000))
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timeline.tracks.find(track => track.id === widgetId).clips[0].end).toBe(7)
        }

        act(() => { lgs.stores.replay.duration = 5 })
        await waitFor(() => expect(timeline.timeline.durationMillis).toBe(8000))
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timeline.tracks.find(track => track.id === widgetId).clips[0].end).toBe(8)
        }

        act(() => { lgs.stores.replay.duration = 3 })
        await waitFor(() => expect(timeline.timeline.durationMillis).toBe(6000))
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timeline.tracks.find(track => track.id === widgetId).clips[0].end).toBe(6)
        }
    })

    it('shrinks the full-duration overlays when an extended widget clip is shortened', async () => {
        lgs.colors = {poiDefaultBackground: '#fff', poiDefault: '#fff'}
        lgs.settings.widgets['text-widget'] = {name: 'Text', icon: 'font'}
        lgs.stores.ui.widget.list.set('text-widget#timeline', {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            zIndex: 4000,
        })
        for (const [widgetId, zIndex] of [['logo-widget', 10001], ['credits-widget', 10000]]) {
            lgs.settings.widgets[widgetId] = {name: widgetId, icon: 'image'}
            lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex})
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const timeline = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(timeline.tracks.find(track => track.id === 'text-widget#timeline')?.clips.length).toBeGreaterThan(0))
        const clip = timeline.tracks.find(track => track.id === 'text-widget#timeline').clips[0]
        expect(clip.end).toBe(4)
        act(() => expect(timeline.updateClip(clip.id, {end: 8})).toBe(true))

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.timeline.durationMillis).toBe(8000))
        expect(timeline.timeline.durationMillis).toBe(8000)
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timeline.tracks.find(track => track.id === widgetId).clips[0].end).toBe(8)
        }

        act(() => expect(timeline.updateClip(clip.id, {end: 7.5})).toBe(true))
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.timeline.durationMillis).toBe(7500))
        expect(timeline.timeline.durationMillis).toBe(7500)
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timeline.tracks.find(track => track.id === widgetId).clips[0].end).toBe(7.5)
        }
    }, 10_000)

    it.each(['move', 'trim'])('finishes a %s with reactive preparation metadata', async mode => {
        const widgetId = 'dynamic-stats-widget'
        lgs.settings.widgets[widgetId] = {name: 'Dynamic Stats', icon: 'chart-line', timelineColor: 'indigo'}
        lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex: 4000})
        const {container} = render(<ReplayTimelinePreview/>)
        const timeline = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(timeline.tracks.find(track => track.id === widgetId)?.clips.length).toBeGreaterThan(0))
        const timelineClip = timeline.tracks.find(track => track.id === widgetId).clips[0]
        const clipSelector = `[data-clip-id="${timelineClip.id}"]`
        await waitFor(() => expect(timeline.shadowRoot.querySelector(clipSelector)).not.toBeNull())
        const surface = timeline.shadowRoot.querySelector('[data-surface]')
        vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({left: 0, top: 0, right: 900, bottom: 200, width: 900, height: 200})
        const clip = timeline.shadowRoot.querySelector(clipSelector)
        const target = mode === 'trim' ? clip.querySelector('[data-clip-handle="end"]') : clip
        expect(target).not.toBeNull()
        /** Dispatch one step of a complete pointer gesture. */
        const dispatch = async (element, type, x) => {
            const event = new MouseEvent(type, {bubbles: true, composed: true, clientX: x, clientY: 50, button: 0})
            Object.defineProperty(event, 'pointerId', {value: 1})
            await act(async () => { element.dispatchEvent(event) })
        }
        const changes = vi.fn()
        timeline.addEventListener('lgs1920-timeline-clip-change', changes)
        await dispatch(target, 'pointerdown', 60)
        await dispatch(window, 'pointermove', 120)
        await dispatch(window, 'pointerup', 120)
        expect(changes).toHaveBeenCalledOnce()
        const committed = JSON.stringify(timeline.tracks)
        await dispatch(window, 'pointermove', 240)
        await dispatch(window, 'pointerup', 240)
        expect(JSON.stringify(timeline.tracks)).toBe(committed)
        expect(changes).toHaveBeenCalledOnce()
        const findEditedClip = tracks => tracks.find(track => track.id === widgetId)
            ?.clips.find(candidate => candidate.id === timelineClip.id)
        await waitFor(() => expect(findEditedClip(lgs.stores.replay.preparationTimeline.tracks))
            .toMatchObject(findEditedClip(timeline.tracks)))
        expect(findEditedClip(lgs.stores.replay.preparationTimeline.tracks).metadata.widgetId).toBe(widgetId)
        expect(() => structuredClone(timeline.tracks)).not.toThrow()
    }, 10_000)

    it('keeps the widget shell when the empty timeline diagnostic is enabled', () => {
        const originalUrl = window.location.href
        window.history.replaceState(null, '', '?lgs-empty-timeline=1')

        const {container} = renderWidget(<ReplayTimelinePreview/>)

        expect(container.querySelector('[data-testid="replay-timeline-empty-debug"]')).not.toBeNull()
        expect(container.querySelector('lgs1920-timeline')).toBeNull()
        expect(moveableState.props.at(-1).dragTarget()).toBe(container.querySelector('.lgs-widget'))

        pointerDown(container.querySelector('[data-testid="replay-timeline-empty-debug"]'))
        expect(lgs.stores.ui.widget.current.id).toBe('timeline-isolation-widget#test')

        window.history.replaceState(null, '', originalUrl)
    })
})
