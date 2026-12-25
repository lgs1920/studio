/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-timeline-preview.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-29
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, waitFor} from '@testing-library/react'
import {createRef, Profiler} from 'react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {JourneyReplayClipsTab} from '@Components/JourneyReplay/JourneyReplayClipsTab'
import {
    REPLAY_DRAWER,
    REPLAY_DRAWER_CLIP_DETAILS_ID_PREFIX,
    REPLAY_DRAWER_POI_DETAILS_ID_PREFIX,
    REPLAY_DRAWER_TAB_CLIPS,
    REPLAY_DRAWER_TAB_POIS,
    VIDEO_WIDGETS_BOARD,
    WIDGET_REMOVED_EVENT,
} from '@Core/constants'
import {resolveReplayTimelineWidgetIds} from '@Core/ui/replay/ReplayTimelinePersistence'
import {REPLAY_USER_MODE_EXPERT} from '@Core/ui/replay/ReplayUserModeConstants'

const widgetRendererHarness = vi.hoisted(() => ({
    renderWidget: vi.fn(async () => null),
    canRenderWidget: vi.fn(),
}))

/** Install the timeline's cancelable before-hook API on native test elements. */
function installTimelineLifecycleMock() {
    const prototype = HTMLElement.prototype
    const originalDescriptor = Object.getOwnPropertyDescriptor(prototype, 'on')

    Object.defineProperty(prototype, 'on', {
        configurable: true,
        writable: true,
        value(name, descriptor = {}) {
            const eventName = String(name).startsWith('lgs1920-timeline-')
                ? String(name)
                : `lgs1920-timeline-${name}`
            const before = typeof descriptor === 'function' ? null : descriptor?.before
            if (typeof before !== 'function') return () => {}

            const listener = event => {
                before(event)
                if (event.defaultPrevented) event.stopImmediatePropagation()
            }
            this.addEventListener(eventName, listener, true)
            return () => this.removeEventListener(eventName, listener, true)
        },
    })

    function restoreTimelineLifecycleMock() {
        if (originalDescriptor) {
            Object.defineProperty(prototype, 'on', originalDescriptor)
        }
        else {
            delete prototype.on
        }
    }

    return restoreTimelineLifecycleMock
}

vi.mock('@lgs1920/timeline', () => ({}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button {...props}>{children}</button>,
    WaCard: ({children, ...props}) => <div {...props}>{children}</div>,
    WaDetails: ({children, open, id, className, 'data-id': dataId}) => (
        <div id={id} className={className} data-id={dataId} data-open={open}>{children}</div>
    ),
    WaIcon: props => <span {...props}/>,
    WaNumberInput: ({label, value, onInput, onFocus, onBlur, min, max, step, className}) => (
        <label>
            {label}
            <input
                aria-label={label}
                className={className}
                min={min}
                max={max}
                step={step}
                value={value}
                onInput={onInput}
                onFocus={onFocus}
                onBlur={onBlur}
            />
        </label>
    ),
    WaOption: ({children, value}) => <option value={value}>{children}</option>,
    WaSelect: ({children, label, onChange, value, className}) => (
        <label>
            {label}
            <select aria-label={label} className={className} value={value} onChange={onChange}>{children}</select>
        </label>
    ),
    WaTooltip: ({children}) => <span data-tooltip>{children}</span>,
}))

vi.mock('@Components/PopupAnchor', () => ({
    PopupAnchor: ({id}) => <span data-testid={id}/>,
}))

vi.mock('@Components/PopupDrawer', () => ({
    PopupDrawer: ({active, header, headerActions, footer, children}) => active ? (
        <div data-testid="popup-drawer">
            <div data-testid="popup-header-actions">{headerActions}</div>
            <div data-testid="popup-header">{header}</div>
            <div data-testid="popup-body">{children}</div>
            <div data-testid="popup-footer">{footer}</div>
        </div>
    ) : null,
}))

vi.mock('sortablejs', () => ({
    default: class SortableMock {
        constructor() {
            /** Keep teardown available to the component's effect cleanup. */
            this.destroy = () => {}
            /** No order changes are needed in this interaction test. */
            this.toArray = () => []
        }
    },
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar', () => ({
    VideoRecordingSettingsToolbar: ({timelineSettings}) => <div data-testid="video-recording-settings-toolbar"
                                                               data-timeline-settings={String(timelineSettings)}/>,
}))

vi.mock('@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender', () => ({
    WidgetDynamicRenderer: {
        instance: widgetRendererHarness,
    },
}))

import {ReplayTimelinePreview} from '@Components/MainUI/video/ReplayTimelinePreview'

describe('ReplayTimelinePreview', () => {
    let restoreTimelineLifecycleMock

    const setCurrentJourney = (replay = {}) => {
        const journey = proxy({
            slug: 'journey-1',
            title: 'Journey',
            replay: {start: [], stop: [], ...replay},
            persistToDatabase: vi.fn(async () => undefined),
        })
        globalThis.lgs.theJourney = journey
        globalThis.lgs.getJourneyBySlug = vi.fn(() => journey)
        globalThis.lgs.stores.main.theJourney = journey
        return journey
    }

    beforeEach(() => {
        restoreTimelineLifecycleMock = installTimelineLifecycleMock()
        widgetRendererHarness.renderWidget.mockReset().mockResolvedValue(null)
        widgetRendererHarness.canRenderWidget.mockReset().mockImplementation((_group, widgetType) => ({
            canRender: true,
            widgetId: `${widgetType}#cut-clone`,
        }))
        globalThis.__ = {
            widgets: new Map([
                ['multi-purpose-widgets', {widgets: new Map([
                    ['credits-widget', {component: 'CreditsWidget'}],
                    ['logo-widget', {component: 'LogoWidget'}],
                ])}],
                ['journey-widgets', {widgets: new Map([
                    ['text-widget', {component: 'TextWidget'}],
                    ['dynamic-stats-widget', {component: 'DynamicStatsWidget'}],
                    ['journey-stats-widget', {component: 'JourneyStatsWidget'}],
                ])}],
            ]),
            ui: {
                drawerManager: {
                    drawers: {navigation: null},
                    isCurrent: vi.fn(() => false),
                    open: vi.fn(),
                    toggleNavigation: vi.fn(),
                },
                replay: {
                    enterReplayPreparation: vi.fn(async () => true),
                    start: vi.fn(),
                    resume: vi.fn(),
                    pause: vi.fn(),
                    stop: vi.fn(),
                    seek: vi.fn(),
                },
                widgetManager: {
                    getWidgetConfig: vi.fn(() => null),
                    removeWidget: vi.fn(async () => true),
                    updateWidgetGroups: vi.fn(),
                    reorderWidgets: vi.fn(),
                },
            },
        }
        globalThis.lgs = {
            colors: {
                poiDefaultBackground: 'var(--wa-color-neutral-0)',
                poiDefault: 'var(--wa-color-neutral-0)',
            },
            theJourney: null,
            settings: {
                unitSystem: proxy({current: 0}),
                widgets: {
                    'dynamic-stats-widget': {
                        name: 'Dynamic Stats',
                        icon: 'chart-line',
                        timelineColor: 'indigo',
                    },
                    'journey-stats-widget': {
                        name: 'Journey Stats',
                        icon: 'mountain',
                        timelineColor: 'green',
                    },
                },
                ui: {
                    replay: {
                        duration: 4,
                        clips: {catalog: {}, start: [], stop: []},
                    },
                },
            },
            stores: {
                main: proxy({theJourney: null}),
                ui: {
                    widget: {
                        current: {id: null},
                        list: proxyMap([
                            ['dynamic-stats-widget', {widgetsBoard: 'video-crop-zone', zIndex: 4001}],
                            ['journey-stats-widget', {widgetsBoard: 'video-crop-zone', zIndex: 4000}],
                        ]),
                        cache: proxyMap(),
                    },
                    video: proxy({
                        editing: true,
                        timelinePreviewActive: true,
                        fps: 0,
                        preRecording: false,
                        recording: false,
                        exporting: false,
                        finalizing: false,
                    }),
                },
                replay: proxy({
                    recordingSync: true,
                    direction: 1,
                    active: false,
                    paused: false,
                    playing: false,
                    toolbarVisible: false,
                    dynamicFrameState: {frameTimeMs: 1000},
                    clips: {catalog: {}, start: [], stop: []},
                }),
            },
        }
    })

    afterEach(() => {
        cleanup()
        restoreTimelineLifecycleMock()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('renders the existing Replay projection with the Web Component interactions enabled', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        expect(timelineElement).not.toBeNull()
        expect(timelineElement.timeline.hostInteraction).toBe('selectable')
        expect(timelineElement.parentElement.getAttribute('data-widget-capture')).toBe('exclude')
        expect(timelineElement.className).toBe('')
        expect(container.querySelector('[data-testid="replay-timeline-drag-handle"]')).toBeNull()
        expect(timelineElement.timeline).toMatchObject({
            durationMillis: 4_000,
            horizontalFit: true,
            editable: true,
            interactive: true,
            collisionPolicy: 'prevent',
            snapThresholdPixels: 8,
            legendMinWidth: 50,
            legendWidth: 150,
            legendMaxWidth: 250,
            rangeStartMillis: 0,
            rangeEndMillis: 4_000,
            durationPolicy: 'extend',
            hostInteraction: 'selectable',
            hostNoDragClass: 'lgs-widget-no-drag',
            resizeExtendsDuration: true,
            showTimeSlider: true,
            showZoomSlider: true,
            showClipMenu: false,
        })
        expect(timelineElement.currentTimeMillis).toBe(1_000)
        expect(timelineElement.querySelector('[slot="timeline-ruler"]')).toBeNull()
        expect(timelineElement.querySelector('[slot="timeline-controls"]')).toBeNull()
        expect(timelineElement.parentElement.style.getPropertyValue('--lgs-replay-timeline-min-width')).toBe('352px')
        expect(timelineElement.parentElement.style.getPropertyValue('--lgs-replay-timeline-min-height')).toBe('156px')
        expect(timelineElement.parentElement.style.getPropertyValue('--lgs-replay-timeline-layout-min-height')).toBe('74px')
        expect(container.querySelector('[slot="custom-menu"] [data-testid="video-recording-settings-toolbar"]')).not.toBeNull()
        expect(container.querySelector('[slot="custom-menu"] [data-testid="video-recording-settings-toolbar"]')?.dataset.timelineSettings).toBe('true')
        expect(container.querySelector('[slot="custom-menu"] [data-additional-content-toggle]')).toBeNull()
        expect(container.querySelector('[slot="additional-content"]')).toBeNull()
        expect(container.querySelector('[slot="additional-content-label"]')).toBeNull()
        expect(timelineElement.querySelector('[slot="legend-ruler"]')).toBeNull()
        expect(timelineElement.playing).toBe(false)
        expect(timelineElement.clipOptions).toBeUndefined()
        expect(timelineElement.tracks.map(track => track.id)).toEqual([
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ])
        expect(timelineElement.tracks.slice(0, 2).every(track => (
            track.editable === true
            && !('movable' in track)
            && !('fixed' in track)
            && !('locked' in track)
            && track.droppable === true
        ))).toBe(true)
        expect(timelineElement.tracks[2]).toMatchObject({
            editable: false,
            droppable: true,
        })
        expect(timelineElement.tracks.slice(0, 2).flatMap(track => track.clips).every(clip => (
            clip.editable === true && clip.resizable === true
        ))).toBe(true)
        expect(timelineElement.tracks[0].widgetIds).toEqual(['dynamic-stats-widget'])
        expect(timelineElement.tracks[0].clips[0].widgetId).toBe('dynamic-stats-widget')
        expect(timelineElement.tracks[2].clips.every(clip => (
            clip.editable === false && clip.resizable === false
        ))).toBe(true)
        await waitFor(() => expect(globalThis.__.ui.replay.enterReplayPreparation).toHaveBeenCalledTimes(1))
        expect(globalThis.__.ui.replay.enterReplayPreparation).toHaveBeenCalledTimes(1)
    })

    it('selects a clicked widget on the scene and in the list, and seeks to its start', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const track = timelineElement.tracks.find(row => row.id === 'dynamic-stats-widget')
        const clip = track.clips[0]

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-click', {
                detail: {clip, clipId: clip.id, trackId: track.id},
            }))
            await Promise.resolve()
        })

        expect(timelineElement.selectedClipId).toBe(clip.id)
        expect(timelineElement.currentTimeMillis).toBe(Math.round(clip.start * 1000))
        expect(lgs.stores.ui.widget.current).toMatchObject({
            id: clip.widgetId,
            rotate: 0,
        })
        expect(globalThis.__.ui.drawerManager.toggleNavigation).not.toHaveBeenCalled()
    })

    it('keeps the playhead in place when a resize release emits a clip click', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const track = timelineElement.tracks.find(row => row.id === 'dynamic-stats-widget')
        const clip = track.clips[0]

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
                detail: {
                    type: 'resize',
                    clipId: clip.id,
                    event: {type: 'pointerup'},
                    tracks: timelineElement.tracks,
                },
            }))
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-click', {
                detail: {clip, clipId: clip.id, trackId: track.id},
            }))
            await Promise.resolve()
        })

        expect(timelineElement.currentTimeMillis).toBe(1_000)
        expect(timelineElement.selectedClipId).toBe(clip.id)
        expect(lgs.stores.ui.widget.current.id).toBe(clip.widgetId)

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
                detail: {
                    type: 'resize',
                    clipId: clip.id,
                    event: {type: 'pointerup'},
                    tracks: timelineElement.tracks,
                },
            }))
            fireEvent.pointerDown(timelineElement)
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-click', {
                detail: {clip, clipId: clip.id, trackId: track.id},
            }))
            await Promise.resolve()
        })

        expect(timelineElement.currentTimeMillis).toBe(Math.round(clip.start * 1000))
    })

    it('seeks to a clicked POI marker and opens its Replay detail', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-marker-click', {
                detail: {
                    marker: {metadata: {poiId: 'poi/one'}},
                    timeMillis: 2_250,
                },
            }))
            await Promise.resolve()
        })

        expect(timelineElement.currentTimeMillis).toBe(2_250)
        expect(globalThis.__.ui.drawerManager.toggleNavigation).toHaveBeenCalledWith(REPLAY_DRAWER, {
            navigation: {
                tab: REPLAY_DRAWER_TAB_POIS,
                target: {
                    type: 'details',
                    id: `${REPLAY_DRAWER_POI_DETAILS_ID_PREFIX}${encodeURIComponent('poi/one')}`,
                },
            },
        })
    })

    it('opens the clicked intro or outro animation details', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-click', {
                detail: {
                    clip: {
                        id: 'pre-replay-intro',
                        kind: 'pre-replay',
                        start: 0.5,
                        metadata: {clip: {id: 'intro-instance'}},
                    },
                    clipId: 'pre-replay-intro',
                    trackId: 'replay',
                },
            }))
            await Promise.resolve()
        })

        expect(timelineElement.currentTimeMillis).toBe(500)
        expect(globalThis.__.ui.drawerManager.toggleNavigation).toHaveBeenCalledWith(REPLAY_DRAWER, {
            navigation: {
                tab: REPLAY_DRAWER_TAB_CLIPS,
                target: {
                    type: 'details',
                    id: `${REPLAY_DRAWER_CLIP_DETAILS_ID_PREFIX}intro-instance`,
                },
            },
        })
    })

    it('registers Credits for the video board before building the preparation tracks', async () => {
        render(<ReplayTimelinePreview/>)

        await waitFor(() => {
            expect(widgetRendererHarness.renderWidget).toHaveBeenCalledWith(
                'multi-purpose-widgets',
                'credits-widget#expert-replay',
                {
                    widgetsBoard: 'video-crop-zone',
                    forceRefresh: true,
                    replayMode: 'expert',
                },
            )
        })
    })

    it.each(['profile-widget#saved', 'dynamic-stats-widget#saved', 'text-widget#saved'])(
        'persists Expert removal of %s so timeline restoration cannot recreate it', async widgetId => {
            const widgetType = widgetId.split('#')[0]
            const timeline = {
                version: 1,
                journeySlug: 'journey-1',
                sourceSignature: 'saved',
                widgetManifest: [widgetId],
                tracks: [
                    {id: widgetId, kind: widgetType, widgetId, clips: [
                        {id: `${widgetId}-clip`, widgetId, start: 0, end: 1},
                    ]},
                    {id: 'replay', kind: 'replay', clips: []},
                ],
            }
            const journey = setCurrentJourney({videoTimeline: timeline})
            lgs.stores.ui.video.replayExpertEditorActive = true
            lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex: 4000})

            render(<ReplayTimelinePreview/>)
            await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.widgetManifest).toContain(widgetId))
            const remainingTrackIds = lgs.stores.replay.preparationTimeline.tracks
                .filter(track => !resolveReplayTimelineWidgetIds([track]).includes(widgetId))
                .map(track => track.id)
            journey.persistToDatabase.mockClear()

            await act(async () => {
                lgs.stores.ui.widget.list.delete(widgetId)
                window.dispatchEvent(new CustomEvent(WIDGET_REMOVED_EVENT, {
                    detail: {
                        widgetId,
                        widgetsBoard: VIDEO_WIDGETS_BOARD,
                        expertReplay: true,
                    },
                }))
            })

            await waitFor(() => expect(journey.replay.videoTimeline.widgetManifest).not.toContain(widgetId))
            expect(resolveReplayTimelineWidgetIds(journey.replay.videoTimeline.tracks)).not.toContain(widgetId)
            expect(journey.replay.videoTimeline.tracks.map(track => track.id)).toEqual(remainingTrackIds)
            expect(lgs.stores.replay.preparationTimeline.widgetManifest).not.toContain(widgetId)
            expect(journey.persistToDatabase).toHaveBeenCalled()
        })

    it('removes an Expert timeline track when its last grouped widget is deleted', async () => {
        const widgetId = 'text-widget#only'
        const groupId = 'widget-group#legacy'
        const journey = setCurrentJourney({videoTimeline: {
            version: 1,
            journeySlug: 'journey-1',
            sourceSignature: 'saved',
            widgetManifest: [widgetId],
            tracks: [
                {
                    id: groupId,
                    kind: 'widget-group',
                    widgetGroup: groupId,
                    widgetId: null,
                    widgetIds: [],
                    clips: [],
                },
                {id: 'replay', kind: 'replay', clips: []},
            ],
        }})
        globalThis.lgs.settings.widgets['text-widget'] = {name: 'Text', icon: 'font'}
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        globalThis.lgs.stores.ui.widget.list.set(widgetId, {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            widgetGroup: groupId,
            zIndex: 4002,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .some(track => track.widgetGroup === groupId)).toBe(true))
        const groupTrack = lgs.stores.replay.preparationTimeline.tracks.find(track => track.widgetGroup === groupId)
        expect(groupTrack.widgetIds).toEqual([widgetId])
        expect(groupTrack.clips[0].widgetId).toBe(widgetId)
        const remainingTrackIds = lgs.stores.replay.preparationTimeline.tracks
            .filter(track => track.widgetGroup !== groupId)
            .map(track => track.id)
        journey.persistToDatabase.mockClear()

        await act(async () => {
            lgs.stores.ui.widget.list.delete(widgetId)
            window.dispatchEvent(new CustomEvent(WIDGET_REMOVED_EVENT, {
                detail: {
                    widgetId,
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    expertReplay: true,
                    widgetGroup: groupId,
                    widgetGroupWidgetIds: [],
                },
            }))
        })

        await waitFor(() => expect(journey.replay.videoTimeline.tracks.map(track => track.id)).toEqual(remainingTrackIds))
        expect(lgs.stores.replay.preparationTimeline.tracks.map(track => track.id)).toEqual(remainingTrackIds)
        expect(journey.persistToDatabase).toHaveBeenCalled()
        expect(container.querySelector('lgs1920-timeline').tracks.map(track => track.id)).toEqual(remainingTrackIds)
    })

    it.each([
        {description: 'clip metadata', omitWidgetIdentity: false},
        {description: 'its single-widget track', omitWidgetIdentity: true},
    ])('deletes the Expert widget and its timeline references using $description when its clip is removed', async ({omitWidgetIdentity}) => {
        const widgetId = 'text-widget#deleted-clip'
        const journey = setCurrentJourney()
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        globalThis.lgs.stores.ui.widget.list.set(widgetId, {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            zIndex: 4003,
        })
        globalThis.lgs.stores.ui.widget.cache.set(widgetId, {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
        })
        globalThis.__.ui.widgetManager.removeWidget.mockImplementation(async removedWidgetId => {
            const entry = lgs.stores.ui.widget.list.get(removedWidgetId)
            lgs.stores.ui.widget.list.delete(removedWidgetId)
            lgs.stores.ui.widget.cache.delete(removedWidgetId)
            window.dispatchEvent(new CustomEvent(WIDGET_REMOVED_EVENT, {
                detail: {
                    widgetId: removedWidgetId,
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    expertReplay: true,
                    widgetGroup: entry?.widgetGroup ?? null,
                },
            }))
            return true
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(timelineElement.tracks.some(track => track.id === widgetId)).toBe(true))

        const widgetTrack = timelineElement.tracks.find(track => track.id === widgetId)
        const clip = widgetTrack.clips[0]
        const removedClip = JSON.parse(JSON.stringify(clip))
        if (omitWidgetIdentity) {
            delete removedClip.widgetId
            if (removedClip.metadata) {
                delete removedClip.metadata.widgetId
            }
        }
        const tracks = JSON.parse(JSON.stringify(timelineElement.tracks)).map(track => (
            track.id === widgetId
                ? {...track, clips: track.clips.filter(candidate => candidate.id !== clip.id)}
                : track
        ))

        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-remove-clip', {
                bubbles: true,
                detail: {
                    clip: removedClip,
                    clipId: clip.id,
                    trackId: widgetId,
                    tracks,
                    data: {timeline: timelineElement.timeline, tracks},
                },
            }))
            await Promise.resolve()
        })

        await waitFor(() => expect(globalThis.__.ui.widgetManager.removeWidget).toHaveBeenCalledWith(widgetId))
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.widgetManifest).not.toContain(widgetId))
        expect(lgs.stores.ui.widget.list.has(widgetId)).toBe(false)
        expect(lgs.stores.ui.widget.cache.has(widgetId)).toBe(false)
        expect(resolveReplayTimelineWidgetIds(lgs.stores.replay.preparationTimeline.tracks)).not.toContain(widgetId)
        expect(journey.replay.videoTimeline.widgetManifest).not.toContain(widgetId)
        await waitFor(() => expect(timelineElement.tracks.some(track => track.id === widgetId)).toBe(false))
    })

    it('deletes Expert widgets when their empty timeline track is removed', async () => {
        const widgetId = 'text-widget#deleted-track'
        const journey = setCurrentJourney()
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        globalThis.lgs.stores.ui.widget.list.set(widgetId, {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            zIndex: 4003,
        })
        globalThis.lgs.stores.ui.widget.cache.set(widgetId, {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
        })
        globalThis.__.ui.widgetManager.removeWidget.mockImplementation(async removedWidgetId => {
            const entry = lgs.stores.ui.widget.list.get(removedWidgetId)
            lgs.stores.ui.widget.list.delete(removedWidgetId)
            lgs.stores.ui.widget.cache.delete(removedWidgetId)
            window.dispatchEvent(new CustomEvent(WIDGET_REMOVED_EVENT, {
                detail: {
                    widgetId: removedWidgetId,
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    expertReplay: true,
                    widgetGroup: entry?.widgetGroup ?? null,
                },
            }))
            return true
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.sourceSignature).toBeTruthy())

        const currentTimeline = lgs.stores.replay.preparationTimeline
        const widgetTrack = currentTimeline.tracks.find(track => track.id === widgetId)
        const emptyWidgetTrack = {...widgetTrack, clips: []}

        const tracks = timelineElement.tracks.filter(track => track.id !== widgetId)
        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-remove-track', {
                bubbles: true,
                detail: {
                    trackId: widgetId,
                    track: emptyWidgetTrack,
                    tracks,
                    data: {timeline: timelineElement.timeline, tracks},
                },
            }))
            await Promise.resolve()
        })

        await waitFor(() => expect(globalThis.__.ui.widgetManager.removeWidget).toHaveBeenCalledWith(widgetId))
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.widgetManifest).not.toContain(widgetId))
        expect(lgs.stores.ui.widget.list.has(widgetId)).toBe(false)
        expect(lgs.stores.ui.widget.cache.has(widgetId)).toBe(false)
        expect(resolveReplayTimelineWidgetIds(lgs.stores.replay.preparationTimeline.tracks)).not.toContain(widgetId)
        expect(journey.replay.videoTimeline.widgetManifest).not.toContain(widgetId)
        await waitFor(() => expect(timelineElement.tracks.some(track => track.id === widgetId)).toBe(false))
    })

    it('keeps registered mandatory widgets intact when another widget changes', async () => {
        const $list = lgs.stores.ui.widget.list
        $list.set('credits-widget#video', {widgetsBoard: 'video-crop-zone', zIndex: 10000})
        $list.set('logo-widget#video', {widgetsBoard: 'video-crop-zone', zIndex: 10001})
        render(<ReplayTimelinePreview/>)

        await act(async () => {
            $list.set('dynamic-stats-widget', {...$list.get('dynamic-stats-widget'), zIndex: 4500})
        })

        expect(widgetRendererHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets', 'credits-widget', expect.anything(),
        )
        expect(widgetRendererHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets', 'logo-widget', expect.anything(),
        )
    })

    it('restores saved mandatory identities before generating new singleton instances', async () => {
        setCurrentJourney({videoTimeline: {
            version: 1,
            journeySlug: 'journey-1',
            sourceSignature: 'saved',
            widgetManifest: ['logo-widget#saved', 'credits-widget#saved'],
            tracks: [],
        }})
        render(<ReplayTimelinePreview/>)

        await waitFor(() => expect(widgetRendererHarness.renderWidget).toHaveBeenCalledWith(
            'multi-purpose-widgets', 'logo-widget#saved', expect.anything(),
        ))
        expect(widgetRendererHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets', 'logo-widget', expect.anything(),
        )
        expect(widgetRendererHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets', 'credits-widget', expect.anything(),
        )
    })

    it('persists timeline seek events from the timeline time slider', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        timelineElement.isCurrentTimeNearViewportEdge = vi.fn(() => true)
        timelineElement.ensureCurrentTimeVisible = vi.fn()

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_500, settled: false},
        }))

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
        expect(timelineElement.ensureCurrentTimeVisible).toHaveBeenCalled()
        expect(globalThis.lgs.settings.ui.replay.timeline.currentTimeMillis).toBe(2_500)

        timelineElement.currentTimeMillis = 3_000
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 3_000, settled: true},
        }))

        expect(globalThis.__.ui.replay.seek).toHaveBeenCalledWith(0.75, expect.objectContaining({
            settled: true,
            source: 'timeline-scrub',
        }))
        expect(globalThis.lgs.stores.replay.timeline.currentTimeMillis).toBe(3_000)
    })

    it('maps absolute seeks to Replay progress after pre-Replay clips', async () => {
        globalThis.lgs.stores.replay.clips = {
            catalog: {
                intro: {id: 'intro', slots: ['start'], defaults: {duration: 2}},
            },
            start: [{clipId: 'intro'}],
            stop: [],
        }
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        expect(timelineElement.timeline.durationMillis).toBe(6_000)

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_000, settled: true},
        }))

        expect(globalThis.__.ui.replay.seek).toHaveBeenCalledWith(0, expect.objectContaining({
            settled: true,
            source: 'timeline-scrub',
        }))
        expect(globalThis.lgs.stores.replay.timeline.currentTimeMillis).toBe(2_000)

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 3_500, settled: true},
        }))

        expect(globalThis.__.ui.replay.seek).toHaveBeenLastCalledWith(0.375, expect.objectContaining({
            settled: true,
            source: 'timeline-scrub',
        }))
        expect(globalThis.lgs.stores.replay.timeline.currentTimeMillis).toBe(3_500)
    })

    it('routes timeline transport requests to interactive Replay without starting video capture', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-play', {
            detail: {timeMillis: 1_000, source: 'timeline-play'},
        }))

        expect(globalThis.__.ui.replay.start).toHaveBeenCalledWith({progress: 0.25})
        expect(globalThis.lgs.stores.replay.toolbarVisible).toBe(true)

        globalThis.lgs.stores.replay.paused = true
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-play', {
            detail: {timeMillis: 0, source: 'timeline-play'},
        }))
        expect(globalThis.__.ui.replay.resume).toHaveBeenCalledOnce()

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-pause'))
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-stop'))
        expect(globalThis.__.ui.replay.pause).toHaveBeenCalledOnce()
        expect(globalThis.__.ui.replay.stop).toHaveBeenCalledOnce()
        expect(globalThis.lgs.stores.replay.toolbarVisible).toBe(false)
        expect(globalThis.lgs.stores.ui.video.preRecording).toBe(false)
        expect(globalThis.lgs.stores.ui.video.exporting).toBe(false)
    })

    it('keeps the playhead at the stop phase when play is requested at the timeline end', () => {
        globalThis.lgs.stores.replay.clips = {
            catalog: {
                intro: {id: 'intro', slots: ['start'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['stop'], defaults: {duration: 1}},
            },
            start: [{clipId: 'intro'}],
            stop: [{clipId: 'outro'}],
        }
        globalThis.lgs.settings.ui.replay.timeline = {currentTimeMillis: 7_000}
        globalThis.lgs.stores.replay.paused = true
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-play', {
            detail: {timeMillis: 7_000, source: 'timeline-play'},
        }))

        expect(globalThis.__.ui.replay.start).toHaveBeenCalledWith({progress: 1, skipStartClips: true})
        expect(globalThis.__.ui.replay.resume).not.toHaveBeenCalled()
        expect(globalThis.lgs.stores.replay.timeline.currentTimeMillis).toBe(7_000)
    })

    it('keeps an absolute seek inside the post-Replay stop phase when Replay republishes its phase time', async () => {
        globalThis.lgs.stores.replay.clips = {
            catalog: {
                intro: {id: 'intro', slots: ['start'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['stop'], defaults: {duration: 1}},
            },
            start: [{clipId: 'intro'}],
            stop: [{clipId: 'outro'}],
        }
        globalThis.lgs.stores.replay.clipSequenceActive = true
        globalThis.__.ui.replay.seek = vi.fn(() => {
            globalThis.lgs.stores.replay.timeline.currentTimeMillis = 6_000
            globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 6_000}
            return Promise.resolve()
        })
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            detail: {timeMillis: 6_500, settled: true, source: 'go-to-end'},
        }))

        await waitFor(() => expect(globalThis.__.ui.replay.seek).toHaveBeenCalledWith(1, expect.objectContaining({
            settled: true,
            source: 'timeline-scrub',
        })))
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(6_500))
        expect(globalThis.lgs.stores.replay.timeline.currentTimeMillis).toBe(6_500)

        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 6_000, updatedAt: 2}
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(6_500))
    })

    it('starts at the Replay phase without replaying preceding start clips', () => {
        globalThis.lgs.stores.replay.clips = {
            catalog: {
                intro: {id: 'intro', slots: ['start'], defaults: {duration: 2}},
            },
            start: [{clipId: 'intro'}],
            stop: [],
        }
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-play', {
            detail: {timeMillis: 2_000, source: 'timeline-play'},
        }))

        expect(globalThis.__.ui.replay.start).toHaveBeenCalledWith({
            progress: 0,
            skipStartClips: true,
        })
    })

    it('routes the timeline start control through the canonical settled scrub scheduler', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-restart', {
            detail: {timeMillis: 0, source: 'go-to-start'},
        }))

        await waitFor(() => {
            expect(globalThis.__.ui.replay.seek).toHaveBeenCalledWith(0, expect.objectContaining({
                settled: true,
                source: 'timeline-scrub',
            }))
        })
        expect(timelineElement.currentTimeMillis).toBe(0)
    })

    it('does not recenter the timeline when a seek stays inside the viewport', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks).toHaveLength(3))
        timelineElement.isCurrentTimeNearViewportEdge = vi.fn(() => false)
        timelineElement.ensureCurrentTimeVisible = vi.fn()

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_500, settled: false},
        }))

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
        expect(timelineElement.isCurrentTimeNearViewportEdge).toHaveBeenCalled()
        expect(timelineElement.ensureCurrentTimeVisible).not.toHaveBeenCalled()
    })

    it('assigns application actions to the generic timeline header', () => {
        const headerActions = <button type="button">Open in drawer</button>
        const {container} = render(<ReplayTimelinePreview headerActions={headerActions}/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        expect(timelineElement.querySelector('[slot="header-actions"]')).toMatchObject({
            dataset: {widgetCapture: 'exclude'},
        })
    })

    it('updates only the current time when the published Replay frame changes', async () => {
        let commits = 0
        const {container} = render(
            <Profiler id="replay-timeline" onRender={() => { commits += 1 }}>
                <ReplayTimelinePreview/>
            </Profiler>,
        )
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks).toHaveLength(3))
        timelineElement.isCurrentTimeNearViewportEdge = vi.fn(() => false)
        timelineElement.ensureCurrentTimeVisible = vi.fn()
        const initialCommits = commits
        const initialTimeline = timelineElement.timeline
        const initialTracks = timelineElement.tracks
        let currentTimeMillis = timelineElement.currentTimeMillis
        let timelineAssignments = 0
        let trackAssignments = 0
        Object.defineProperties(timelineElement, {
            timeline: {
                configurable: true,
                get: () => initialTimeline,
                set: () => {
                    timelineAssignments += 1
                },
            },
            tracks: {
                configurable: true,
                get: () => initialTracks,
                set: () => {
                    trackAssignments += 1
                },
            },
            currentTimeMillis: {
                configurable: true,
                get: () => currentTimeMillis,
                set: value => {
                    currentTimeMillis = value
                },
            },
        })

        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_000}
        globalThis.lgs.stores.replay.playing = true

        await waitFor(() => expect(currentTimeMillis).toBe(2_000))
        expect(timelineElement.playing).toBe(true)
        expect(commits).toBe(initialCommits)
        expect(timelineAssignments).toBe(0)
        expect(trackAssignments).toBe(0)
        expect(timelineElement.isCurrentTimeNearViewportEdge).not.toHaveBeenCalled()
        expect(timelineElement.ensureCurrentTimeVisible).not.toHaveBeenCalled()
    })

    it('publishes the initial widget tracks and stores timeline visibility edits', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks).toHaveLength(3))
        expect(lgs.stores.replay.preparationTimeline.sourceSignature).toBe(timelineElement.timeline.projectionRevision)
        expect(lgs.stores.replay.preparationTimeline.tracks.find(track => track.id === 'dynamic-stats-widget')
            .clips[0].visible).toBe(true)

        const tracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        tracks.find(track => track.id === 'dynamic-stats-widget').visible = false
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-track-visibility-change', {
            bubbles: true,
            detail: {tracks},
        }))

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.tracks
            .find(track => track.id === 'dynamic-stats-widget').visible).toBe(false))
    })

    it('feeds edited Replay clip durations into playback while preserving widget events', async () => {
        const clips = {
            catalog: {
                intro: {id: 'intro', label: 'Zoomin', slots: ['pre-replay'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['post-replay'], defaults: {duration: 1}},
            },
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 2}}],
            stop: [{id: 'outro-instance', clipId: 'outro', slot: 'post-replay', enabled: true, params: {duration: 1}}],
        }
        const journey = setCurrentJourney({start: clips.start, stop: clips.stop})
        lgs.stores.replay.clips = clips

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks).toHaveLength(3))

        const replayTrack = timelineElement.tracks.find(track => track.id === 'replay')
        expect(replayTrack.clips.find(clip => clip.kind === 'pre-replay').label).toBe('Zoomin')
        expect(timelineElement.backgroundZones).toHaveLength(2)
        expect(timelineElement.backgroundZones[0]).toEqual({
            trackIds: ['dynamic-stats-widget'],
            startMillis: 0,
            durationMillis: 2_000,
            style: {
                backgroundColor: 'var(--wa-color-warning-40)',
                backgroundImage: 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--wa-color-warning-70) 45%, transparent) 0 2px, transparent 2px 7px)',
            },
        })
        expect(timelineElement.backgroundZones[1]).toMatchObject({
            trackIds: ['dynamic-stats-widget'],
            startMillis: 6_000,
            durationMillis: 1_000,
        })

        const tracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        tracks.find(track => track.id === 'dynamic-stats-widget').visible = false
        tracks.find(track => track.id === 'replay').clips
            .find(clip => clip.kind === 'pre-replay').end = 3.5
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail: {tracks},
        }))

        await waitFor(() => expect(lgs.stores.replay.clips.start[0].params.duration).toBe(3.5))
        expect(lgs.stores.replay.clips.stop[0].params.duration).toBe(1)
        expect(lgs.stores.replay.preparationTimeline.timeline.durationMillis).toBe(8_500)
        expect(lgs.stores.replay.preparationTimeline.tracks
            .find(track => track.id === 'dynamic-stats-widget').visible).toBe(false)
        expect(lgs.stores.replay.preparationTimeline.tracks
            .find(track => track.id === 'replay').clips
            .find(clip => clip.kind === 'pre-replay').end).toBe(3.5)
        await waitFor(() => expect(journey.replay.videoTimeline.tracks
            .find(track => track.id === 'dynamic-stats-widget').visible).toBe(false))
        await waitFor(() => {
            expect(journey.replay.start[0].params.duration).toBe(3.5)
            expect(journey.replay.videoTimeline.timeline.durationMillis).toBe(8_500)
            expect(journey.replay.videoTimeline.source.clipSignature)
                .toBe(lgs.stores.replay.preparationTimeline.source.clipSignature)
            expect(timelineElement.tracks.find(track => track.id === 'replay').clips
                .find(clip => clip.kind === 'pre-replay').end).toBe(3.5)
        })
        await waitFor(() => {
            expect(timelineElement.backgroundZones[0].durationMillis).toBe(3_500)
            expect(timelineElement.backgroundZones[1].startMillis).toBe(7_500)
        })
    })

    it('keeps Logo and Credits across the full duration after a Replay clip resize', async () => {
        const clips = {
            catalog: {
                intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['post-replay'], defaults: {duration: 1}},
            },
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 2}}],
            stop: [{id: 'outro-instance', clipId: 'outro', slot: 'post-replay', enabled: true, params: {duration: 1}}],
        }
        const journey = setCurrentJourney({start: clips.start, stop: clips.stop})
        lgs.stores.replay.clips = clips
        lgs.settings.widgets['logo-widget'] = {name: 'Logo', icon: 'image'}
        lgs.settings.widgets['credits-widget'] = {name: 'Credits', icon: 'user'}
        lgs.stores.ui.widget.list.set('logo-widget', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 10001,
        })
        lgs.stores.ui.widget.list.set('credits-widget', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 10000,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(timelineElement.tracks.map(track => track.id)).toContain('logo-widget'))

        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(timelineElement.tracks.find(track => track.id === widgetId).clips[0])
                .toMatchObject({start: 0, end: 7, resizable: false})
        }

        const tracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        tracks.find(track => track.id === 'replay').clips
            .find(clip => clip.kind === 'pre-replay').end = 3.5
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail: {tracks},
        }))

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.timeline.durationMillis).toBe(8_500))
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(lgs.stores.replay.preparationTimeline.tracks.find(track => track.id === widgetId).clips[0])
                .toMatchObject({start: 0, end: 8.5, resizable: false})
        }
        await waitFor(() => {
            for (const widgetId of ['logo-widget', 'credits-widget']) {
                expect(timelineElement.tracks.find(track => track.id === widgetId).clips[0])
                    .toMatchObject({start: 0, end: 8.5, resizable: false})
            }
        })
        expect(journey.replay.videoTimeline.timeline.durationMillis).toBe(8_500)

        const shortenedTracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        shortenedTracks.find(track => track.id === 'replay').clips
            .find(clip => clip.kind === 'pre-replay').end = 1.5
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail: {tracks: shortenedTracks},
        }))

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.timeline.durationMillis).toBe(6_500))
        for (const widgetId of ['logo-widget', 'credits-widget']) {
            expect(lgs.stores.replay.preparationTimeline.tracks.find(track => track.id === widgetId).clips[0])
                .toMatchObject({start: 0, end: 6.5, resizable: false})
        }
        await waitFor(() => {
            expect(timelineElement.timeline.durationMillis).toBe(6_500)
            for (const widgetId of ['logo-widget', 'credits-widget']) {
                expect(timelineElement.tracks.find(track => track.id === widgetId).clips[0])
                    .toMatchObject({start: 0, end: 6.5, resizable: false})
            }
        })
        expect(journey.replay.videoTimeline.timeline.durationMillis).toBe(6_500)
    })

    it('assigns a new widget instance to the right side of a cut and restores it on redo', async () => {
        const journey = setCurrentJourney()
        const sourceWidgetId = 'text-widget#timeline'
        const clonedWidgetId = 'text-widget#cut-clone'
        const rightClipId = 'text-widget#timeline-0-cut-1'
        lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
            configuration: {
                elements: {
                    [sourceWidgetId]: {text: {content: 'Opening title'}},
                },
            },
        }
        lgs.stores.ui.widget.list.set(sourceWidgetId, {
            group: 'journey-widgets',
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            visible: true,
            zIndex: 4200,
        })
        widgetRendererHarness.renderWidget.mockImplementation(async (group, widgetId, props) => {
            if (widgetId !== clonedWidgetId) return null
            lgs.stores.ui.widget.list.set(widgetId, {...props, group})
            return widgetId
        })

        const {container, unmount} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .some(track => track.id === sourceWidgetId)).toBe(true))

        const originalTracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        const splitTracks = JSON.parse(JSON.stringify(originalTracks))
        const widgetTrack = splitTracks.find(track => track.id === sourceWidgetId)
        const originalClip = widgetTrack.clips[0]
        const leftClip = {...originalClip, end: 2}
        const rightClip = {...originalClip, id: rightClipId, start: 2, end: 4}
        widgetTrack.clips = [leftClip, rightClip]
        const detail = {
            type: 'cut',
            operation: 'cut',
            clipId: originalClip.id,
            rightClipId,
            trackId: sourceWidgetId,
            newClip: rightClip,
            rightClip,
            clips: [leftClip, rightClip],
            tracks: splitTracks,
            data: {timeline: timelineElement.timeline, tracks: splitTracks},
        }
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail,
        }))

        await waitFor(() => {
            const track = lgs.stores.replay.preparationTimeline.tracks.find(row => row.id === sourceWidgetId)
            expect(track?.clips.map(clip => clip.widgetId)).toEqual([sourceWidgetId, clonedWidgetId])
            expect(journey.replay.videoTimeline.widgetClipBindings[rightClipId]).toBe(clonedWidgetId)
        })
        expect(lgs.settings.widgets['text-widget'].configuration.elements[clonedWidgetId])
            .toEqual({text: {content: 'Opening title'}})
        expect(widgetRendererHarness.renderWidget).toHaveBeenCalledWith('journey-widgets', clonedWidgetId, {
            visible: true,
            zIndex: 4200,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            forceRefresh: true,
        })

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-undo', {
            bubbles: true,
            detail: {
                type: 'undo',
                operation: 'undo',
                tracks: originalTracks,
                data: {timeline: timelineElement.timeline, tracks: originalTracks},
            },
        }))
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.tracks
            .find(track => track.id === sourceWidgetId).clips).toHaveLength(1))

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-redo', {
            bubbles: true,
            detail: {
                type: 'redo',
                operation: 'redo',
                tracks: splitTracks,
                data: {timeline: timelineElement.timeline, tracks: splitTracks},
            },
        }))
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline.tracks
            .find(track => track.id === sourceWidgetId).clips.map(clip => clip.widgetId))
            .toEqual([sourceWidgetId, clonedWidgetId]))

        unmount()
        lgs.stores.replay.preparationTimeline = null
        const restoredRender = render(<ReplayTimelinePreview/>)
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .find(track => track.id === sourceWidgetId)?.clips.map(clip => clip.widgetId))
            .toEqual([sourceWidgetId, clonedWidgetId]))
        restoredRender.unmount()
    })

    it.each(['record', 'exit'])('clears stale widget Undo history when Expert preview ends for %s', async boundary => {
        const journey = setCurrentJourney()
        lgs.stores.ui.video.replayExpertEditorActive = true
        const {unmount} = render(<ReplayTimelinePreview/>)

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.journeySlug).toBe('journey-1'))
        const orphanWidgetId = 'text-widget#undo-only'
        const staleTimeline = JSON.parse(JSON.stringify(lgs.stores.replay.preparationTimeline))
        staleTimeline.widgetManifest = [...staleTimeline.widgetManifest, orphanWidgetId]
        staleTimeline.widgetClipBindings = {
            ...staleTimeline.widgetClipBindings,
            'removed-clip': orphanWidgetId,
        }
        staleTimeline.tracks.push({
            id: orphanWidgetId,
            kind: 'text-widget',
            widgetId: orphanWidgetId,
            widgetIds: [orphanWidgetId],
            clips: [],
        })

        act(() => {
            lgs.stores.replay.preparationTimeline = staleTimeline
            journey.replay.videoTimeline = staleTimeline
            if (boundary === 'record') {
                Object.assign(lgs.stores.ui.video, {editing: false, preRecording: true})
            }
            else {
                Object.assign(lgs.stores.ui.video, {
                    editing: false,
                    timelinePreviewActive: false,
                    replayExpertEditorActive: false,
                })
                lgs.stores.replay.recordingSync = false
                lgs.stores.replay.preparationTimeline = null
            }
        })

        await waitFor(() => {
            expect(journey.replay.videoTimeline.widgetManifest).not.toContain(orphanWidgetId)
            expect(journey.replay.videoTimeline.widgetClipBindings).not.toHaveProperty('removed-clip')
            expect(journey.replay.videoTimeline.tracks.some(track => track.id === orphanWidgetId)).toBe(false)
        })
        expect(journey.replay.videoTimeline.widgetManifest).toContain('dynamic-stats-widget')
        expect(journey.persistToDatabase).toHaveBeenCalled()
        unmount()
    })

    it('persists and restores edited widget rows on their Journey', async () => {
        const journey = setCurrentJourney()
        const firstRender = render(<ReplayTimelinePreview/>)
        const firstTimeline = firstRender.container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.journeySlug).toBe('journey-1'))
        const tracks = JSON.parse(JSON.stringify(firstTimeline.tracks))
        tracks.find(track => track.id === 'dynamic-stats-widget').visible = false
        firstTimeline.dispatchEvent(new CustomEvent('lgs1920-timeline-track-visibility-change', {
            bubbles: true,
            detail: {tracks},
        }))

        await waitFor(() => expect(journey.replay.videoTimeline?.tracks
            .find(track => track.id === 'dynamic-stats-widget').visible).toBe(false))
        expect(journey.persistToDatabase).toHaveBeenCalled()

        firstRender.unmount()
        lgs.stores.replay.preparationTimeline = null
        const restoredRender = render(<ReplayTimelinePreview/>)
        const restoredTimeline = restoredRender.container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(restoredTimeline.tracks
            .find(track => track.id === 'dynamic-stats-widget').visible).toBe(false))
    })

    it('restores a missing widget row at its projected stack position and selects its clip', async () => {
        const journey = setCurrentJourney()
        lgs.stores.ui.video.replayExpertEditorActive = true
        const previewRef = createRef()
        const {container} = render(<ReplayTimelinePreview ref={previewRef}/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .some(track => track.id === 'dynamic-stats-widget')).toBe(true))

        const tracksWithoutDynamicWidget = timelineElement.tracks
            .filter(track => track.id !== 'dynamic-stats-widget')
        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-remove-track', {
                detail: {tracks: tracksWithoutDynamicWidget},
            }))
        })
        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .some(track => track.id === 'dynamic-stats-widget')).toBe(false))

        act(() => {
            expect(previewRef.current.activateWidgetTrack('dynamic-stats-widget')).toBe(true)
        })

        const restoredTrackIds = lgs.stores.replay.preparationTimeline.tracks.map(track => track.id)
        expect(restoredTrackIds).toEqual(['dynamic-stats-widget', 'journey-stats-widget', 'replay'])
        expect(timelineElement.tracks.map(track => track.id)).toEqual(restoredTrackIds)
        expect(timelineElement.selectedClipId).toBe(
            timelineElement.tracks.find(track => track.id === 'dynamic-stats-widget').clips[0].id,
        )
        expect(journey.replay.videoTimeline.tracks.map(track => track.id)).toEqual(restoredTrackIds)
        expect(journey.persistToDatabase).toHaveBeenCalled()
    })

    it('seeks to the nearest visible clip time when an inactive widget row is clicked', async () => {
        setCurrentJourney()
        lgs.stores.ui.video.replayExpertEditorActive = true
        const previewRef = createRef()
        const {container} = render(<ReplayTimelinePreview ref={previewRef}/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(lgs.stores.replay.preparationTimeline?.tracks
            .some(track => track.id === 'dynamic-stats-widget')).toBe(true))

        const tracks = JSON.parse(JSON.stringify(lgs.stores.replay.preparationTimeline.tracks))
        const widgetTrack = tracks.find(track => track.id === 'dynamic-stats-widget')
        widgetTrack.clips[0].start = 2
        widgetTrack.clips[0].end = 3
        await act(async () => {
            lgs.stores.replay.preparationTimeline.tracks = tracks
            lgs.stores.replay.timeline = {currentTimeMillis: 1_000}
            timelineElement.currentTimeMillis = 1_000
            timelineElement.tracks = tracks
        })

        act(() => {
            expect(previewRef.current.activateWidgetTrack('dynamic-stats-widget')).toBe(true)
        })

        expect(lgs.stores.replay.timeline.currentTimeMillis).toBe(2_000)
        expect(timelineElement.currentTimeMillis).toBe(2_000)
        expect(globalThis.__.ui.replay.seek).toHaveBeenCalled()
        expect(timelineElement.selectedClipId).toBe(widgetTrack.clips[0].id)
    })

    it('starts a new Journey at its timeline start instead of another Journey’s global playhead', async () => {
        setCurrentJourney()
        globalThis.lgs.settings.ui.replay.timeline = {currentTimeMillis: 2_500}
        globalThis.lgs.stores.replay.dynamicFrameState = null
        globalThis.lgs.stores.replay.timeline = {currentTimeMillis: 2_500}

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(0))
    })

    it('writes a Journey playhead to storage only after a seek settles', async () => {
        const journey = setCurrentJourney()
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(journey.replay.videoTimeline).toBeTruthy())
        journey.persistToDatabase.mockClear()
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_000, settled: false},
        }))
        expect(journey.persistToDatabase).not.toHaveBeenCalled()

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_000, settled: true},
        }))

        await waitFor(() => expect(journey.replay.videoTimeline.timeline.currentTimeMillis).toBe(2_000))
        expect(journey.persistToDatabase).toHaveBeenCalledOnce()
    })

    it('mounts a Journey widget retained by an active timeline clip', async () => {
        setCurrentJourney({
            videoTimeline: {
                version: 1,
                journeySlug: 'journey-1',
                sourceSignature: 'stale-source',
                widgetManifest: ['text-widget#journey-title'],
                tracks: [
                    {
                        id: 'text-widget#journey-title',
                        kind: 'text-widget',
                        widgetId: 'text-widget#journey-title',
                        clips: [{id: 'journey-title-clip', widgetId: 'text-widget#journey-title', start: 0, end: 1}],
                    },
                ],
            },
        })

        render(<ReplayTimelinePreview/>)

        await waitFor(() => expect(widgetRendererHarness.renderWidget).toHaveBeenCalledWith(
            'journey-widgets',
            'text-widget#journey-title',
            {
                widgetsBoard: 'video-crop-zone',
                forceRefresh: true,
                replayMode: 'expert',
            },
        ))
    })

    it('does not rehydrate a Journey widget whose timeline clip was deleted', async () => {
        const widgetId = 'text-widget#deleted-clip'
        const journey = setCurrentJourney({
            videoTimeline: {
                version: 1,
                journeySlug: 'journey-1',
                sourceSignature: 'stale-source',
                widgetManifest: [widgetId],
                tracks: [
                    {id: widgetId, kind: 'text-widget', widgetId, clips: []},
                ],
            },
        })

        const {container} = render(<ReplayTimelinePreview/>)

        await waitFor(() => expect(journey.replay.videoTimeline.widgetManifest).not.toContain(widgetId))
        expect(widgetRendererHarness.renderWidget).not.toHaveBeenCalledWith(
            'journey-widgets',
            widgetId,
            expect.anything(),
        )
        expect(container.querySelector('lgs1920-timeline').tracks
            .some(track => resolveReplayTimelineWidgetIds([track]).includes(widgetId))).toBe(false)
    })

    it('keeps the optimistic playhead while Replay publishes a stale frame', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_500, settled: false},
        }))
        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 1_000}

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))

        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_500}
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
    })

    it('keeps the requested playhead while Replay starts from an older published frame', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-play', {
            bubbles: true,
            detail: {timeMillis: 2_500},
        }))
        globalThis.lgs.stores.replay.playing = true

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
        expect(globalThis.__.ui.replay.start).toHaveBeenCalledWith({progress: 0.625})

        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_500}
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
    })

    it('keeps a settled playhead while the seek request is still processing', async () => {
        let resolveSeek
        globalThis.__.ui.replay.seek = vi.fn(() => new Promise(resolve => {
            resolveSeek = resolve
        }))
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_500, settled: true},
        }))
        globalThis.lgs.stores.replay.dynamicFrameState = {
            frameTimeMs: 3_000,
            updatedAt: 2,
        }

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
        resolveSeek?.()
        globalThis.lgs.stores.replay.dynamicFrameState = {
            frameTimeMs: 3_000,
            updatedAt: 3,
        }
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
    })

    it('ignores Replay mutations unrelated to the published frame or playback state', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        let currentTimeMillis = timelineElement.currentTimeMillis
        const setCurrentTime = vi.fn(value => {
            currentTimeMillis = value
        })
        Object.defineProperty(timelineElement, 'currentTimeMillis', {
            configurable: true,
            get: () => currentTimeMillis,
            set: setCurrentTime,
        })

        globalThis.lgs.stores.replay.liveSample = {journeyElapsedMillis: 2_000}
        globalThis.lgs.stores.replay.dynamicStatsTick = 2_000
        globalThis.lgs.stores.replay.replayFramePhase = {kind: 'replay'}
        globalThis.lgs.stores.replay.sample = {journeyElapsedMillis: 2_000}

        await Promise.resolve()
        expect(setCurrentTime).not.toHaveBeenCalled()
        expect(currentTimeMillis).toBe(1_000)
    })

    it('coalesces multiple published frames into one animation-frame update', async () => {
        const scheduledCallbacks = []
        const requestAnimationFrame = vi.fn(callback => {
            scheduledCallbacks.push(callback)
            return scheduledCallbacks.length
        })
        const cancelAnimationFrame = vi.fn()
        vi.stubGlobal('requestAnimationFrame', requestAnimationFrame)
        vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame)

        try {
            const {container} = render(<ReplayTimelinePreview/>)
            const timelineElement = container.querySelector('lgs1920-timeline')
            let currentTimeMillis = timelineElement.currentTimeMillis
            const setCurrentTime = vi.fn(value => {
                currentTimeMillis = value
            })
            Object.defineProperty(timelineElement, 'currentTimeMillis', {
                configurable: true,
                get: () => currentTimeMillis,
                set: setCurrentTime,
            })

            globalThis.lgs.stores.replay.playing = true
            globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_000}
            globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 3_000}

            await Promise.resolve()
            expect(requestAnimationFrame).toHaveBeenCalledOnce()
            expect(setCurrentTime).not.toHaveBeenCalled()

            scheduledCallbacks[0](16)
            expect(setCurrentTime).toHaveBeenCalledOnce()
            expect(currentTimeMillis).toBe(3_000)
        }
        finally {
            vi.unstubAllGlobals()
        }
    })

    it('keeps the current time while widget changes rebuild the preparation state', async () => {
        const enterReplayPreparation = globalThis.__.ui.replay.enterReplayPreparation
        enterReplayPreparation.mockImplementation(async () => {
            if (enterReplayPreparation.mock.calls.length > 1) {
                globalThis.lgs.stores.replay.dynamicFrameState = null
            }
            return true
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        // Let the initial scheduled entry run before a synchronous Valtio write supersedes it.
        await waitFor(() => expect(enterReplayPreparation).toHaveBeenCalledTimes(1))
        act(() => {
            globalThis.lgs.stores.ui.widget.list.set('dynamic-stats-widget', {
                widgetsBoard: 'video-crop-zone',
                zIndex: 3999,
            })
        })

        await waitFor(() => expect(enterReplayPreparation).toHaveBeenCalledTimes(2))
        expect(timelineElement.currentTimeMillis).toBe(1_000)
    })

    it('keeps a locally sought time when the widget rerenders without a published frame', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        timelineElement.currentTimeMillis = 2_500
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 2_500},
        }))
        globalThis.lgs.stores.replay.dynamicFrameState = null
        globalThis.lgs.stores.ui.widget.list.set('dynamic-stats-widget', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 3999,
        })

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
    })

    it('keeps the local playhead when a clip edit rebuilds the controlled tracks', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const editedTracks = timelineElement.tracks.map(track => ({
            ...track,
            clips: track.clips.map(clip => ({...clip})),
        }))
        const widgetTrack = editedTracks.find(track => track.id === 'dynamic-stats-widget')
        widgetTrack.clips[0].end = widgetTrack.clips[0].end - 0.25

        timelineElement.currentTimeMillis = 2_500
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail: {
                tracks: editedTracks,
                durationMillis: 4_000,
                rangeStartMillis: 0,
                rangeEndMillis: 4_000,
            },
        }))

        await waitFor(() => expect(timelineElement.tracks[0].clips[0].end).toBe(widgetTrack.clips[0].end))
        expect(timelineElement.currentTimeMillis).toBe(2_500)
    })

    it('opens an Expert Journey at 90 percent and persists that default on the Journey', async () => {
        const journey = setCurrentJourney()
        globalThis.lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
        globalThis.lgs.settings.ui.replay.timeline = {
            zoomPercent: 240,
        }
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        vi.useFakeTimers()

        try {
            const {container} = render(<ReplayTimelinePreview/>)
            const timelineElement = container.querySelector('lgs1920-timeline')

            expect(timelineElement.timeline).toMatchObject({
                horizontalFit: false,
                zoomPercent: 90,
            })
            expect(journey.replay.expert.timeline).toEqual({zoomPercent: 90})
            expect(globalThis.lgs.settings.ui.replay.timeline.zoomPercent).toBe(240)

            journey.persistToDatabase.mockClear()
            await act(async () => {
                await vi.advanceTimersByTimeAsync(250)
            })
            expect(journey.persistToDatabase).toHaveBeenCalledOnce()
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('restores and persists horizontal zoom on the active Expert Journey', async () => {
        const journey = setCurrentJourney({expert: {timeline: {zoomPercent: 100}}})
        globalThis.lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
        globalThis.lgs.settings.ui.replay.timeline = {zoomPercent: 240}
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        vi.useFakeTimers()

        try {
            const {container} = render(<ReplayTimelinePreview/>)
            const timelineElement = container.querySelector('lgs1920-timeline')

            expect(timelineElement.timeline).toMatchObject({
                horizontalFit: false,
                zoomPercent: 100,
            })
            journey.persistToDatabase.mockClear()
            act(() => timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-zoom-change', {
                bubbles: true,
                detail: {zoomPercent: 180},
            })))

            expect(journey.replay.expert.timeline.zoomPercent).toBe(180)
            expect(globalThis.lgs.settings.ui.replay.timeline.zoomPercent).toBe(240)
            await act(async () => {
                await vi.advanceTimersByTimeAsync(250)
            })
            expect(journey.persistToDatabase).toHaveBeenCalledOnce()
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('restores the zoom belonging to the active Journey when Journeys change', async () => {
        const firstJourney = setCurrentJourney({expert: {timeline: {zoomPercent: 100}}})
        globalThis.lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const secondJourney = proxy({
            slug: 'journey-2',
            title: 'Journey Two',
            replay: {start: [], stop: [], expert: {timeline: {zoomPercent: 180}}},
            persistToDatabase: vi.fn(async () => undefined),
        })

        expect(timelineElement.timeline.zoomPercent).toBe(100)
        globalThis.lgs.getJourneyBySlug = vi.fn(() => secondJourney)
        globalThis.lgs.theJourney = secondJourney
        globalThis.lgs.stores.main.theJourney = secondJourney

        await waitFor(() => expect(timelineElement.timeline.zoomPercent).toBe(180))
        expect(firstJourney.replay.expert.timeline.zoomPercent).toBe(100)
        expect(secondJourney.replay.expert.timeline.zoomPercent).toBe(180)
    })

    it('keeps shared zoom persistence outside Expert Journey editing', async () => {
        globalThis.lgs.settings.ui.replay.timeline = {zoomPercent: 120}
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        expect(timelineElement.timeline).toMatchObject({
            horizontalFit: false,
            zoomPercent: 120,
        })
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-zoom-change', {
            bubbles: true,
            detail: {zoomPercent: 180},
        }))

        await waitFor(() => expect(globalThis.lgs.settings.ui.replay.timeline.zoomPercent).toBe(180))
    })

    it('restores and persists the shared playhead position when no Journey is active', async () => {
        globalThis.lgs.settings.ui.replay.timeline = {currentTimeMillis: 2_500}
        globalThis.lgs.stores.replay.dynamicFrameState = null

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(2_500))
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            bubbles: true,
            detail: {timeMillis: 3_000, settled: false},
        }))

        await waitFor(() => expect(globalThis.lgs.settings.ui.replay.timeline.currentTimeMillis).toBe(3_000))
    })

    it('restores and persists the vertical track scroll position', async () => {
        globalThis.lgs.settings.ui.replay.timeline = {
            verticalScrollTop: 120,
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => expect(timelineElement.verticalScrollTop).toBe(120))

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-vertical-scroll', {
            detail: {scrollTop: 240, view: 'tracks'},
        }))

        await waitFor(() => expect(globalThis.lgs.settings.ui.replay.timeline.verticalScrollTop).toBe(240))
    })

    it('keeps the live vertical position while horizontal zoom is sliding', async () => {
        globalThis.lgs.settings.ui.replay.timeline = {
            verticalScrollTop: 120,
            zoomPercent: 100,
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        let verticalScrollTop = 0
        Object.defineProperty(timelineElement, 'verticalScrollTop', {
            configurable: true,
            get: () => verticalScrollTop,
            set: value => { verticalScrollTop = value },
        })

        verticalScrollTop = 120
        await waitFor(() => expect(timelineElement.verticalScrollTop).toBe(120))
        verticalScrollTop = 240
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-zoom-change', {
            bubbles: true,
            detail: {zoomPercent: 180},
        }))

        await waitFor(() => expect(timelineElement.verticalScrollTop).toBe(240))
        expect(globalThis.lgs.settings.ui.replay.timeline.verticalScrollTop).toBe(240)
    })

    it('does not reassign the timeline when a local track event is emitted', () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const initialTimeline = timelineElement.timeline
        const initialTracks = timelineElement.tracks
        let timelineAssignments = 0
        let trackAssignments = 0
        Object.defineProperties(timelineElement, {
            timeline: {
                configurable: true,
                get: () => initialTimeline,
                set: () => {
                    timelineAssignments += 1
                },
            },
            tracks: {
                configurable: true,
                get: () => initialTracks,
                set: () => {
                    trackAssignments += 1
                },
            },
        })

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            detail: {tracks: initialTracks, committed: true},
        }))
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-after-reorder', {
            detail: {trackIds: initialTracks.map(track => track.id), tracks: initialTracks},
        }))

        expect(timelineAssignments).toBe(0)
        expect(trackAssignments).toBe(0)
        expect(globalThis.__.ui.widgetManager.updateWidgetGroups).not.toHaveBeenCalled()
        expect(globalThis.__.ui.widgetManager.reorderWidgets).not.toHaveBeenCalled()
    })

    it('coordinates the external widget drag and resize lifecycle with the timeline host', () => {
        const _preview = createRef()
        const {container} = render(<ReplayTimelinePreview ref={_preview}/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        timelineElement.setExternalInteractionActive = vi.fn()
        timelineElement.handleResize = vi.fn()

        _preview.current.onResizeStart()
        _preview.current.handleResize()
        _preview.current.onResizeEnd()
        _preview.current.onDragStart()
        _preview.current.handleDrag()
        _preview.current.onDragEnd()

        expect(timelineElement.setExternalInteractionActive.mock.calls.map(([active]) => active))
            .toEqual([true, true, false, true, true, false])
        expect(timelineElement.handleResize).toHaveBeenCalledOnce()
    })

    it('keeps the existing journey clip labels and icons without track icons', () => {
        globalThis.lgs.theJourney = {
            title: 'Mont Blanc',
            replay: {
                start: [{clipId: 'intro'}],
                stop: [{clipId: 'outro'}],
            },
        }
        globalThis.lgs.settings.ui.replay.clips.catalog = {
            intro: {
                id: 'intro',
                label: 'Intro',
                icon: 'plane-departure',
                slots: ['start'],
                defaults: {duration: 2},
            },
            outro: {
                id: 'outro',
                label: 'Outro',
                icon: 'plane-arrival',
                slots: ['stop'],
                defaults: {duration: 1},
            },
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const replayTrack = container.querySelector('lgs1920-timeline').tracks.find(track => track.id === 'replay')

        expect(replayTrack.clips.map(clip => clip.label)).toEqual(['Intro', 'Mont Blanc', 'Outro'])
        expect(replayTrack.clips.map(clip => clip.icon)).toEqual([
            'plane-departure',
            'route',
            'plane-arrival',
        ])
        expect(container.querySelector('lgs1920-timeline').tracks.every(track => !Object.hasOwn(track, 'icon'))).toBe(true)
    })

    it('refreshes the displayed model when Replay creates a clip after mount', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        expect(timelineElement.tracks.find(track => track.id === 'replay').clips.map(clip => clip.label))
            .toEqual(['Replay'])

        globalThis.lgs.stores.replay.clips = {
            catalog: {
                intro: {id: 'intro', label: 'Intro', slots: ['start'], defaults: {duration: 2}},
            },
            start: [{clipId: 'intro'}],
            stop: [],
        }

        await waitFor(() => {
            expect(timelineElement.tracks.find(track => track.id === 'replay').clips.map(clip => clip.label))
                .toEqual(['Intro', 'Replay'])
        })
    })

    it('projects Intro animation creation, edits, and removal from the clip editor', async () => {
        const journey = setCurrentJourney()
        const replaySettings = lgs.settings.ui.replay
        replaySettings.clips.catalog = {
            'take-off': {
                id: 'take-off',
                label: 'Take off',
                slots: ['start'],
                defaults: {duration: 2, pitch: -35},
                fields: [
                    {key: 'duration', label: 'Duration', type: 'number', unit: 's', min: 1, max: 60, step: 1},
                    {key: 'pitch', label: 'Pitch', type: 'number', min: -90, max: 0, step: 1},
                ],
            },
        }

        const {container, getAllByRole, getByLabelText, getByText, getByRole} = render(
            <div>
                <JourneyReplayClipsTab settings={replaySettings}/>
                <ReplayTimelinePreview/>
            </div>,
        )
        const timelineElement = container.querySelector('lgs1920-timeline')
        /** Read the currently projected Replay row after controlled updates. */
        const readReplayTrack = () => timelineElement.tracks.find(track => track.id === 'replay')

        await waitFor(() => expect(journey.replay.videoTimeline?.tracks).toHaveLength(3))
        expect(timelineElement.timeline.durationMillis).toBe(4_000)

        const initialTimeline = JSON.parse(JSON.stringify(journey.replay.videoTimeline))
        initialTimeline.tracks = initialTimeline.tracks.map(track => track.id === 'dynamic-stats-widget'
            ? {...track, visible: false}
            : track)
        act(() => {
            journey.replay.videoTimeline = initialTimeline
            lgs.stores.replay.preparationTimeline = initialTimeline
        })
        await waitFor(() => {
            expect(timelineElement.tracks.find(track => track.id === 'dynamic-stats-widget').visible).toBe(false)
        })
        const widgetTrackIds = timelineElement.tracks.filter(track => track.id !== 'replay').map(track => track.id)
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-seek', {
            detail: {timeMillis: 1_500, settled: false},
        }))
        await waitFor(() => expect(timelineElement.currentTimeMillis).toBe(1_500))

        fireEvent.click(getAllByRole('button', {name: 'Add animation'})[0])
        fireEvent.click(getByText('Take off'))

        await waitFor(() => {
            expect(journey.replay.start).toHaveLength(1)
            expect(lgs.stores.replay.clips.start).toHaveLength(1)
        })
        await waitFor(() => {
            expect(lgs.stores.replay.clips.start).toHaveLength(1)
            expect(readReplayTrack().clips.map(clip => clip.label)).toEqual(['Take off', 'Journey'])
            expect(timelineElement.timeline.durationMillis).toBe(6_000)
            expect(timelineElement.tracks.filter(track => track.id !== 'replay').map(track => track.id)).toEqual(widgetTrackIds)
            expect(timelineElement.tracks.find(track => track.id === 'dynamic-stats-widget').visible).toBe(false)
        })
        expect(timelineElement.currentTimeMillis).toBe(1_500)

        const durationInput = getByLabelText('Duration (s)')
        fireEvent.focus(durationInput)
        fireEvent.input(durationInput, {target: {value: '4'}})
        fireEvent.blur(durationInput)

        await waitFor(() => {
            expect(readReplayTrack().clips[0].end).toBe(4)
            expect(timelineElement.timeline.durationMillis).toBe(8_000)
            expect(lgs.stores.replay.clips.start[0].params.duration).toBe(4)
            expect(timelineElement.currentTimeMillis).toBe(1_500)
        })

        const pitchInput = getByLabelText('Pitch')
        fireEvent.focus(pitchInput)
        fireEvent.input(pitchInput, {target: {value: '-20'}})
        fireEvent.blur(pitchInput)

        await waitFor(() => expect(readReplayTrack().clips[0].metadata.clip.params.pitch).toBe(-20))

        fireEvent.click(getByRole('button', {name: 'Remove animation'}))

        await waitFor(() => {
            expect(readReplayTrack().clips.map(clip => clip.label)).toEqual(['Journey'])
            expect(timelineElement.timeline.durationMillis).toBe(4_000)
            expect(journey.replay.start).toHaveLength(0)
            expect(timelineElement.tracks.filter(track => track.id !== 'replay').map(track => track.id)).toEqual(widgetTrackIds)
            expect(timelineElement.tracks.find(track => track.id === 'dynamic-stats-widget').visible).toBe(false)
        })
        expect(timelineElement.currentTimeMillis).toBe(1_500)
    })

    it('keeps Logo and Credits fixed above movable widget tracks', () => {
        globalThis.lgs.settings.widgets['logo-widget'] = {name: 'Logo', icon: 'image'}
        globalThis.lgs.settings.widgets['credits-widget'] = {name: 'Credits', icon: 'user'}
        globalThis.lgs.stores.ui.widget.list.set('logo-widget', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 10001,
        })
        globalThis.lgs.stores.ui.widget.list.set('credits-widget', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 10000,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const tracks = container.querySelector('lgs1920-timeline').tracks

        expect(tracks.map(track => track.id)).toEqual([
            'logo-widget',
            'credits-widget',
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ])
        expect(tracks.slice(0, 2).every(track => track.editable === false)).toBe(true)
        expect(tracks.every(track => !('fixed' in track))).toBe(true)
        expect(tracks.every(track => !('movable' in track))).toBe(true)
    })

    it('hides Credits and Logo when the displayed timeline has more than six other tracks', async () => {
        const journey = setCurrentJourney()
        const fixedWidgetIds = new Set(['logo-widget', 'credits-widget'])
        const extraWidgetIds = [
            'text-widget#timeline-extra-1',
            'text-widget#timeline-extra-2',
            'text-widget#timeline-extra-3',
            'text-widget#timeline-extra-4',
        ]

        globalThis.lgs.settings.widgets['logo-widget'] = {name: 'Logo', icon: 'image'}
        globalThis.lgs.settings.widgets['credits-widget'] = {name: 'Credits', icon: 'user'}
        globalThis.lgs.settings.widgets['text-widget'] = {name: 'Text', icon: 'font'}
        globalThis.lgs.stores.ui.widget.list.set('logo-widget', {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            zIndex: 10001,
        })
        globalThis.lgs.stores.ui.widget.list.set('credits-widget', {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            zIndex: 10000,
        })
        extraWidgetIds.forEach((widgetId, index) => {
            if (index < 3) {
                globalThis.lgs.stores.ui.widget.list.set(widgetId, {
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    zIndex: 5000 + index,
                })
            }
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')

        await waitFor(() => {
            expect(timelineElement.tracks.filter(track => !fixedWidgetIds.has(track.id))).toHaveLength(6)
            expect(timelineElement.tracks.map(track => track.id)).toEqual(expect.arrayContaining([...fixedWidgetIds]))
        })

        act(() => {
            globalThis.lgs.stores.ui.widget.list.set(extraWidgetIds[3], {
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                zIndex: 5003,
            })
        })

        await waitFor(() => {
            expect(timelineElement.tracks).toHaveLength(7)
            expect(timelineElement.tracks.map(track => track.id)).not.toEqual(expect.arrayContaining([...fixedWidgetIds]))
        })
        await waitFor(() => {
            expect(journey.replay.videoTimeline.tracks.map(track => track.id)).toEqual(
                expect.arrayContaining([...fixedWidgetIds]),
            )
        })

        const tracksWithoutLastExtra = timelineElement.tracks
            .filter(track => track.id !== extraWidgetIds[3])
        await act(async () => {
            timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-remove-track', {
                bubbles: true,
                detail: {
                    trackId: extraWidgetIds[3],
                    tracks: tracksWithoutLastExtra,
                },
            }))
        })

        await waitFor(() => {
            expect(timelineElement.tracks.filter(track => !fixedWidgetIds.has(track.id))).toHaveLength(6)
            expect(timelineElement.tracks.map(track => track.id)).toEqual(expect.arrayContaining([...fixedWidgetIds]))
        })
        await waitFor(() => {
            const savedTrackIds = journey.replay.videoTimeline.tracks.map(track => track.id)
            expect(savedTrackIds).not.toContain(extraWidgetIds[3])
            expect(savedTrackIds).toEqual(expect.arrayContaining([...fixedWidgetIds]))
        })
    })

    it('does not write widget groups when a timeline track contains multiple widget clips', async () => {
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }
        globalThis.lgs.stores.ui.widget.list.set('text-widget#one', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 4002,
        })
        globalThis.lgs.stores.ui.widget.list.set('text-widget#two', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 4001,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const widgetTwoTrack = timelineElement.tracks.find(track => track.id === 'text-widget#two')
        const tracks = timelineElement.tracks.map(track => {
            if (track.id === 'text-widget#one') {
                return {
                    ...track,
                    clips: [...track.clips, {...widgetTwoTrack.clips[0], id: 'text-widget#two-on-one'}],
                }
            }
            if (track.id === 'text-widget#two') {
                return {...track, clips: []}
            }
            return track
        })

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            detail: {tracks},
        }))

        await waitFor(() => expect(globalThis.__.ui.widgetManager.updateWidgetGroups).not.toHaveBeenCalled())
        expect(globalThis.__.ui.widgetManager.reorderWidgets).not.toHaveBeenCalled()
    })

    it('does not replace widget groups when a member loses all clips in the timeline', async () => {
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }
        globalThis.lgs.stores.ui.widget.list.set('text-widget#one', {
            widgetsBoard: 'video-crop-zone',
            widgetGroup: 'group#one',
            zIndex: 4002,
        })
        globalThis.lgs.stores.ui.widget.list.set('text-widget#two', {
            widgetsBoard: 'video-crop-zone',
            widgetGroup: 'group#one',
            zIndex: 4001,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const groupTrack = timelineElement.tracks.find(track => track.id === 'group#one')
        expect(groupTrack.widgetIds).toEqual(['text-widget#one', 'text-widget#two'])
        expect(groupTrack.clips.map(clip => clip.widgetId).sort()).toEqual([
            'text-widget#one',
            'text-widget#two',
        ])
        const tracks = timelineElement.tracks.map(track => track.id === 'group#one'
            ? {
                ...track,
                clips: track.clips.filter(clip => clip.widgetId !== 'text-widget#two'),
            }
            : track)

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            detail: {tracks},
        }))

        await waitFor(() => expect(globalThis.__.ui.widgetManager.updateWidgetGroups).not.toHaveBeenCalled())
        expect(globalThis.__.ui.widgetManager.reorderWidgets).not.toHaveBeenCalled()
    })

    it('keeps a clip resize when a new Replay projection is rendered', async () => {
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }
        globalThis.lgs.stores.ui.widget.list.set('text-widget#one', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 4002,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const editedTracks = timelineElement.tracks.map(track => track.id === 'text-widget#one'
            ? {...track, clips: track.clips.map(clip => ({...clip, end: 2}))}
            : track)

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            detail: {tracks: editedTracks, committed: true},
        }))
        timelineElement.tracks = editedTracks
        expect(timelineElement.tracks.find(track => track.id === 'text-widget#one').clips[0].end).toBe(2)

        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_000}
        await waitFor(() => expect(timelineElement.tracks.find(track => track.id === 'text-widget#one').clips[0].end).toBe(2))
    })

    it('persists a widget clip resize before a Replay projection refresh', async () => {
        const clips = {
            catalog: {
                intro: {id: 'intro', slots: ['pre-replay'], defaults: {duration: 2}},
                outro: {id: 'outro', slots: ['post-replay'], defaults: {duration: 1}},
            },
            start: [{id: 'intro-instance', clipId: 'intro', slot: 'pre-replay', enabled: true, params: {duration: 2}}],
            stop: [{id: 'outro-instance', clipId: 'outro', slot: 'post-replay', enabled: true, params: {duration: 1}}],
        }
        const journey = setCurrentJourney({start: clips.start, stop: clips.stop})
        globalThis.lgs.stores.replay.clips = clips
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
        }

        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const sourceTracks = JSON.parse(JSON.stringify(timelineElement.tracks))
        const editedTracks = sourceTracks.map(track => track.id === 'dynamic-stats-widget'
            ? {
                ...track,
                clips: track.clips.map(clip => ({...clip, start: clip.start + 0.25, end: clip.end - 0.25})),
            }
            : track)
        const editedClip = editedTracks.find(track => track.id === 'dynamic-stats-widget').clips[0]
        timelineElement.tracks = editedTracks
        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            bubbles: true,
            detail: {
                tracks: editedTracks,
                committed: true,
                durationMillis: timelineElement.timeline.durationMillis,
                rangeStartMillis: 0,
                rangeEndMillis: timelineElement.timeline.durationMillis,
            },
        }))

        await waitFor(() => {
            const savedClip = lgs.stores.replay.preparationTimeline.tracks
                .find(track => track.id === 'dynamic-stats-widget').clips[0]
            expect(savedClip).toMatchObject({start: editedClip.start, end: editedClip.end})
            expect(journey.replay.videoTimeline.tracks
                .find(track => track.id === 'dynamic-stats-widget').clips[0])
                .toMatchObject({start: editedClip.start, end: editedClip.end})
        })

        globalThis.lgs.stores.ui.widget.list.set('text-widget#new', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 4000,
        })

        await waitFor(() => {
            const timelineClip = timelineElement.tracks
                .find(track => track.id === 'dynamic-stats-widget').clips[0]
            expect(timelineClip).toMatchObject({start: editedClip.start, end: editedClip.end})
            expect(timelineElement.tracks.some(track => track.id === 'text-widget#new')).toBe(true)
        })
    })

    it('keeps a newly created track at its rendered position when a clip edit refreshes the projection', async () => {
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const genericTrack = {
            id: 'track-1',
            label: 'Track 1',
            kind: 'track',
            clips: [],
        }
        const orderedTracks = [
            genericTrack,
            ...timelineElement.tracks,
        ]

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-after-add-track', {
            detail: {tracks: orderedTracks, committed: true},
        }))
        timelineElement.tracks = orderedTracks
        await waitFor(() => expect(timelineElement.tracks.map(track => track.id)).toEqual([
            'track-1',
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ]))

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-clip-change', {
            detail: {tracks: orderedTracks, committed: true},
        }))
        timelineElement.tracks = orderedTracks
        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 2_000}

        await waitFor(() => expect(timelineElement.tracks.map(track => track.id)).toEqual([
            'track-1',
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ]))

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-after-remove-track', {
            detail: {
                trackId: 'track-1',
                tracks: orderedTracks.slice(1),
                committed: true,
            },
        }))
        timelineElement.tracks = orderedTracks.slice(1)
        await waitFor(() => expect(timelineElement.tracks.map(track => track.id)).toEqual([
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ]))
    })

    it('keeps a track created from the first add-track event', async () => {
        const journey = setCurrentJourney()
        const {container} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        const createdTrack = {
            id: 'track-1',
            label: 'Track 1',
            kind: 'track',
            autoNumbered: true,
            clips: [],
        }
        const tracks = [createdTrack, ...timelineElement.tracks]
        widgetRendererHarness.renderWidget.mockClear()

        timelineElement.dispatchEvent(new CustomEvent('lgs1920-timeline-add-track', {
            detail: {tracks, track: createdTrack, trackId: createdTrack.id},
        }))
        timelineElement.tracks = tracks

        await waitFor(() => expect(timelineElement.tracks.map(track => track.id)).toEqual([
            'track-1',
            'dynamic-stats-widget',
            'journey-stats-widget',
            'replay',
        ]))
        await waitFor(() => expect(journey.replay.videoTimeline?.tracks
            .some(track => track.id === 'track-1')).toBe(true))
        expect(widgetRendererHarness.renderWidget.mock.calls
            .some(([, widgetId]) => widgetId === 'track-1')).toBe(false)
    })

    it('keeps an editable track label while retaining the configured text as legacy metadata', () => {
        globalThis.lgs.settings.widgets['text-widget'] = {
            name: 'Text',
            icon: 'font',
            timelineColor: 'pink',
            configuration: {
                default: {text: {content: 'My Route'}},
                elements: {
                    'text-widget#title': {text: {content: 'Actual text content'}},
                },
            },
        }
        globalThis.lgs.stores.ui.widget.list.set('text-widget#title', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 3999,
        })

        const {container} = render(<ReplayTimelinePreview/>)
        const textTrack = container.querySelector('lgs1920-timeline').tracks
            .find(track => track.id === 'text-widget#title')

        expect(textTrack.label).toBe('Track 3')
        expect(textTrack.legacyLabel).toBe('Actual text content')
        expect(textTrack.icon).toBeUndefined()
        expect(textTrack.colorClasses).toEqual(['wa-neutral', 'wa-neutral-pink'])
    })

    it('uses the configured Replay duration and hides outside linked preparation', () => {
        globalThis.lgs.stores.replay.duration = 60
        globalThis.lgs.stores.replay.dynamicFrameState = {frameTimeMs: 5_020_000}

        const {container, rerender} = render(<ReplayTimelinePreview/>)
        const timelineElement = container.querySelector('lgs1920-timeline')
        expect(timelineElement.timeline.durationMillis).toBe(60_000)
        expect(timelineElement.currentTimeMillis).toBe(60_000)

        globalThis.lgs.stores.ui.video.timelinePreviewActive = false
        rerender(<ReplayTimelinePreview/>)
        expect(container.querySelector('lgs1920-timeline')).toBeNull()
    })

})
