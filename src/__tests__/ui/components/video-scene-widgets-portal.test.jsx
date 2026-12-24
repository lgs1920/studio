// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: video-scene-widgets-portal.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-27
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, render, waitFor} from '@testing-library/react'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const portalHarness = vi.hoisted(() => ({
    renderWidget: vi.fn(),
    loadingCallbacks: new Map(),
}))

vi.mock('@Components/MainUI/widgets/DynamicWidget', () => ({
    DynamicWidget: ({id, onLoadingChange}) => {
        portalHarness.loadingCallbacks.set(id, onLoadingChange)
        return <div data-testid="dynamic-widget" data-widget-id={id}/>
    },
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaCard: ({children, ...props}) => <div {...props}>{children}</div>,
    WaSpinner: () => <span data-testid="widget-loading-spinner"/>,
}))

vi.mock('@Components/MainUI/widgets/WidgetContexts', () => ({
    WidgetPreviewContext: {
        Provider: ({children}) => children,
    },
}))

vi.mock('@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender', () => ({
    WidgetDynamicRenderer: {
        instance: portalHarness,
    },
}))

import {VideoSceneWidgetsPortal} from '@Components/MainUI/video/VideoSceneWidgetsPortal'

describe('VideoSceneWidgetsPortal', () => {
    let board

    beforeEach(() => {
        board = document.createElement('div')
        board.id = 'video-crop-zone'
        board.className = 'defined'
        board.getBoundingClientRect = () => ({
            bottom: 360,
            height: 360,
            left:   0,
            right:  640,
            top:    0,
            width:  640,
            x:      0,
            y:      0,
        })
        document.body.append(board)

        globalThis.__ = {
            widgets: new Map([
                ['multi-purpose-widgets', {widgets: new Map([
                    ['compass-widget', {name: 'Compass'}],
                    ['credits-widget', {name: 'Credits'}],
                    ['logo-widget', {name: 'Logo'}],
                ])}],
                ['journey-widgets', {widgets: new Map([
                    ['dynamic-stats-widget', {name: 'Dynamic Stats'}],
                    ['profile-widget', {name: 'Elevation Profile'}],
                ])}],
            ]),
            ui: {
                widgetManager: {
                    invalidateRuntimeByBoard:         vi.fn(),
                    rehydrateWidgetsByBoard:          vi.fn(),
                    resolveWidgetsBoardBoundsContainer: vi.fn(() => board),
                },
            },
        }
        globalThis.lgs = {
            theJourney: {slug: 'journey-a', replay: {basic: {showDynamicStats: false}}},
            settings: {
                ui: {
                    replay: {
                        userMode: 'expert',
                    },
                },
            },
            stores: {
                replay: proxy({recordingSync: false}),
                ui: {
                    video: proxy({
                        editing:      true,
                        finalizing:   false,
                        preRecording: false,
                        recording:    false,
                        snapshot:     false,
                        cropper:      proxy({resizing: false}),
                    }),
                    widget: {
                        list: proxyMap([
                            ['credits-widget#video', {widgetsBoard: 'video-crop-zone', zIndex: 10000}],
                            ['profile-widget#basic-replay', {widgetsBoard: 'video-crop-zone', zIndex: 5000, replayMode: 'basic'}],
                            ['text-widget#title', {widgetsBoard: 'video-crop-zone', zIndex: 4000, visible: false}],
                            ['replay-timeline-widget', {widgetsBoard: 'video-crop-zone', zIndex: 3000}],
                            ['video-crop-zone', {widgetsBoard: 'video-crop-zone', zIndex: 1}],
                        ]),
                    },
                },
            },
        }
        portalHarness.renderWidget.mockReset()
        portalHarness.renderWidget.mockResolvedValue(null)
        portalHarness.loadingCallbacks.clear()
    })

    afterEach(() => {
        cleanup()
        board?.remove()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('keeps every content widget while filtering capture infrastructure', async () => {
        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(Array.from(document.querySelectorAll('[data-testid="dynamic-widget"]'))
                .map(element => element.dataset.widgetId)
                .sort((left, right) => left.localeCompare(right)))
                .toEqual(['credits-widget#video', 'text-widget#title'])
        })

        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'compass-widget',
            expect.anything(),
        )
        expect(portalHarness.renderWidget).toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'logo-widget#expert-replay',
            {
                forceRefresh: true,
                widgetsBoard: 'video-crop-zone',
                replayMode: 'expert',
            },
        )
    })

    it('keeps only Basic-owned required widgets during Basic Replay', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.widget.list.set('compass-widget#basic-replay', {
            widgetsBoard: 'video-crop-zone', zIndex: 6000, replayMode: 'basic',
        })
        globalThis.lgs.stores.ui.widget.list.set('credits-widget#basic-replay', {
            widgetsBoard: 'video-crop-zone', zIndex: 10000, replayMode: 'basic',
        })
        globalThis.lgs.stores.ui.widget.list.set('logo-widget#basic-replay', {
            widgetsBoard: 'video-crop-zone', zIndex: 10001, replayMode: 'basic',
        })

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(Array.from(document.querySelectorAll('[data-testid="dynamic-widget"]'))
                .map(element => element.dataset.widgetId)
                .sort((left, right) => left.localeCompare(right)))
                .toEqual([
                    'compass-widget#basic-replay',
                    'credits-widget#basic-replay',
                    'logo-widget#basic-replay',
                    'profile-widget#basic-replay',
                ])
        })

        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'compass-widget#basic-replay',
            expect.anything(),
        )
    })

    it('shows the Basic Compass without rendering or deleting Expert instances', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.widget.list.set('compass-widget#expert-replay#expert', {
            widgetsBoard: 'video-crop-zone', zIndex: 7000, replayMode: 'expert',
        })
        globalThis.lgs.stores.ui.widget.list.set('compass-widget#basic-replay#top', {
            widgetsBoard: 'video-crop-zone', zIndex: 6000, replayMode: 'basic',
        })
        globalThis.lgs.stores.ui.widget.list.set('compass-widget#basic-replay#bottom', {
            widgetsBoard: 'video-crop-zone', zIndex: 5000, replayMode: 'basic',
        })
        globalThis.lgs.stores.ui.widget.list.set('credits-widget#basic-replay', {
            widgetsBoard: 'video-crop-zone', zIndex: 10000, replayMode: 'basic',
        })
        globalThis.lgs.stores.ui.widget.list.set('logo-widget#basic-replay', {
            widgetsBoard: 'video-crop-zone', zIndex: 10001, replayMode: 'basic',
        })

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(Array.from(document.querySelectorAll('[data-testid="dynamic-widget"]'))
                .map(element => element.dataset.widgetId)
                .sort((left, right) => left.localeCompare(right)))
                .toEqual([
                    'compass-widget#basic-replay#bottom',
                    'credits-widget#basic-replay',
                    'logo-widget#basic-replay',
                    'profile-widget#basic-replay',
                ])
        })

        expect(globalThis.lgs.stores.ui.widget.list.has('compass-widget#expert-replay#expert')).toBe(true)
        expect(globalThis.lgs.stores.ui.widget.list.has('compass-widget#basic-replay#top')).toBe(true)
        expect(globalThis.lgs.stores.ui.widget.list.has('compass-widget#basic-replay#bottom')).toBe(true)
        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'compass-widget#expert-replay#expert',
            expect.anything(),
        )
    })

    it('registers the Basic Profile instance when it is missing', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.widget.list.delete('profile-widget#basic-replay')

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'journey-widgets',
                'profile-widget#basic-replay',
                {
                    forceRefresh: true,
                    widgetsBoard: 'video-crop-zone',
                    replayMode: 'basic',
                },
            )
        })
    })

    it('registers Dynamic Stats by default under a Basic-owned stable instance ID', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.theJourney.replay = {basic: {}}

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'journey-widgets',
                'dynamic-stats-widget#basic-replay',
                {
                    forceRefresh: true,
                    widgetsBoard: 'video-crop-zone',
                    replayMode: 'basic',
                },
            )
        })
    })

    it('hides crop-board widgets while the crop zone is resizing', async () => {
        const cropperContext = lgs.stores.ui.video.cropper
        cropperContext.resizing = true

        render(<VideoSceneWidgetsPortal context={cropperContext}/>)

        await waitFor(() => {
            expect(document.querySelector('.video-scene-widgets-portal-resizing')).not.toBeNull()
        })

        act(() => {
            cropperContext.resizing = false
        })

        await waitFor(() => {
            expect(document.querySelector('.video-scene-widgets-portal-resizing')).toBeNull()
        })
    })

    it('centers a loading label and rolls it between widgets as they arrive', async () => {
        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => expect(portalHarness.loadingCallbacks.has('text-widget#title')).toBe(true))
        const loadTextWidget = portalHarness.loadingCallbacks.get('text-widget#title')
        const loadCreditsWidget = portalHarness.loadingCallbacks.get('credits-widget#video')

        await act(async () => loadTextWidget('text-widget#title', 'Text'))

        await waitFor(() => {
            expect(document.querySelector('.video-widget-loading-indicator')?.getAttribute('aria-label'))
                .toBe('Loading Text ...')
        })
        expect(document.querySelector('.video-widget-loading-indicator')?.style.left).toBe('320px')
        expect(document.querySelector('.video-widget-loading-indicator')?.style.top).toBe('180px')

        await act(async () => loadCreditsWidget('credits-widget#video', 'Credits'))

        await waitFor(() => {
            expect(document.querySelector('.video-widget-loading-indicator')?.getAttribute('aria-label'))
                .toBe('Loading Credits ...')
            expect(document.querySelector('.video-widget-loading-name-roller__label-out')?.textContent)
                .toBe('Text')
            expect(document.querySelector('.video-widget-loading-name-roller__label-in')?.textContent)
                .toBe('Credits')
        })

        await act(async () => loadCreditsWidget('credits-widget#video', null))

        await waitFor(() => {
            expect(document.querySelector('.video-widget-loading-indicator')?.getAttribute('aria-label'))
                .toBe('Loading Text ...')
            expect(document.querySelector('.video-widget-loading-name-roller__label-out')?.textContent)
                .toBe('Credits')
            expect(document.querySelector('.video-widget-loading-name-roller__label-in')?.textContent)
                .toBe('Text')
        })

        await act(async () => loadTextWidget('text-widget#title', null))
        await waitFor(() => expect(document.querySelector('.video-widget-loading-indicator')).toBeNull())
    })

    it('renders Compass in Expert Replay when it is already on the video board', async () => {
        globalThis.lgs.stores.ui.widget.list.set('compass-widget#video', {
            widgetsBoard: 'video-crop-zone',
            zIndex: 5000,
        })

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(Array.from(document.querySelectorAll('[data-testid="dynamic-widget"]'))
                .map(element => element.dataset.widgetId))
                .toContain('compass-widget#video')
        })
        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'compass-widget',
            expect.anything(),
        )
    })

    it('rehydrates the video board during deterministic export recording', async () => {
        globalThis.lgs.stores.ui.video.editing = false
        globalThis.lgs.stores.ui.video.exporting = true
        globalThis.lgs.stores.replay.recordingSync = true

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(globalThis.__.ui.widgetManager.rehydrateWidgetsByBoard)
                .toHaveBeenCalledWith('video-crop-zone', 'expert')
        })
        expect(document.querySelector('.video-scene-widgets-portal-capture')).not.toBeNull()
        expect(document.querySelector('.video-scene-widgets-portal-input-blocked')).not.toBeNull()
    })

    it('recovers late editor and crop bounds without zooming or remounting widgets', async () => {
        lgs.stores.ui.video.replayExpertEditorActive = true
        const rect = board.getBoundingClientRect
        board.getBoundingClientRect = () => ({width: 0, height: 0})
        let editor = document.createElement('div')
        editor.className = 'replay-expert-editor'
        const selector = '[data-widget-id="credits-widget#video"]'
        try {
            render(<VideoSceneWidgetsPortal context={proxy({})}/>)
            expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'multi-purpose-widgets', 'logo-widget#expert-replay', expect.anything(),
            )
            await act(async () => { document.body.append(editor) })
            expect(editor.querySelector(selector)).toBeNull()
            board.getBoundingClientRect = rect
            document.dispatchEvent(new CustomEvent('onCropUpdate'))
            await waitFor(() => expect(editor.querySelector(selector)).not.toBeNull())
            const credits = editor.querySelector(selector)
            board.getBoundingClientRect = () => ({width: 0, height: 0})
            await act(async () => {
                const replacement = editor.cloneNode()
                editor.replaceWith(replacement)
                editor = replacement
            })
            expect(editor.querySelector(selector)).toBe(credits)
            board.getBoundingClientRect = rect
            await act(async () => {
                lgs.stores.ui.video.replayExpertEditorActive = false
                lgs.stores.ui.video.preRecording = true
            })
            expect(document.querySelector(selector)).toBe(credits)
            expect(__.ui.widgetManager.rehydrateWidgetsByBoard).toHaveBeenCalledTimes(1)
        }
        finally {
            editor.remove()
        }
    })

    it('keeps hidden and visible widgets mounted through capture and board replacement', async () => {
        render(<VideoSceneWidgetsPortal context={proxy({})}/>)
        const titleSelector = '[data-widget-id="text-widget#title"]'
        await waitFor(() => expect(document.querySelector(titleSelector)).not.toBeNull())
        const title = document.querySelector(titleSelector)
        const credits = document.querySelector('[data-widget-id="credits-widget#video"]')

        await act(async () => {
            Object.assign(lgs.stores.ui.video, {editing: false, exporting: true})
        })
        const nextBoard = board.cloneNode()
        nextBoard.getBoundingClientRect = board.getBoundingClientRect
        __.ui.widgetManager.resolveWidgetsBoardBoundsContainer.mockReturnValue(nextBoard)
        await act(async () => {
            board.replaceWith(nextBoard)
        })
        board = nextBoard
        await act(async () => {
            Object.assign(lgs.stores.ui.video, {editing: true, exporting: false})
        })

        expect(document.querySelector(titleSelector)).toBe(title)
        expect(document.querySelector('[data-widget-id="credits-widget#video"]')).toBe(credits)
        expect(__.ui.widgetManager.rehydrateWidgetsByBoard).toHaveBeenCalledTimes(1)
        expect(__.ui.widgetManager.invalidateRuntimeByBoard).not.toHaveBeenCalled()
    })

    it('keeps mounted widgets and restores the Expert composition when the preview opens', async () => {
        const editor = document.createElement('div')
        editor.className = 'replay-expert-editor'
        document.body.append(editor)
        try {
            lgs.settings.ui.replay.userMode = 'basic'
            lgs.theJourney = {replay: {videoTimeline: {
                widgetManifest: ['profile-widget#saved'],
                tracks: [{
                    id: 'profile-widget#saved',
                    kind: 'profile-widget',
                    widgetId: 'profile-widget#saved',
                    clips: [{id: 'profile-saved-clip', widgetId: 'profile-widget#saved', start: 0, end: 1}],
                }],
            }}}
            lgs.stores.ui.widget.list.set('credits-widget#basic-replay', {
                widgetsBoard: 'video-crop-zone', zIndex: 11000, replayMode: 'basic',
            })
            render(<VideoSceneWidgetsPortal context={proxy({resizing: false})}/>)
            const creditsSelector = '[data-widget-id="credits-widget#basic-replay"]'
            await waitFor(() => expect(document.querySelector(creditsSelector)).not.toBeNull())
            const credits = document.querySelector(creditsSelector)
            expect(document.querySelector('[data-widget-id="text-widget#title"]')).toBeNull()

            await act(async () => {
                lgs.stores.ui.video.editing = false
                lgs.stores.ui.video.replayExpertEditorActive = true
            })

            const expertCreditsSelector = '[data-widget-id="credits-widget#video"]'
            expect(editor.querySelector(expertCreditsSelector)).not.toBeNull()
            expect(editor.querySelector(expertCreditsSelector)).not.toBe(credits)
            expect(editor.querySelector(creditsSelector)).toBeNull()
            expect(editor.querySelector('[data-widget-id="text-widget#title"]')).not.toBeNull()
            expect(editor.querySelector('.video-scene-widgets-portal-input-blocked')).toBeNull()
            expect(editor.querySelector(expertCreditsSelector).parentElement.style.pointerEvents).toBe('auto')
            expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'journey-widgets', 'profile-widget#saved',
                expect.objectContaining({widgetsBoard: 'video-crop-zone', replayMode: 'expert'}),
            )
            expect(lgs.stores.ui.widget.list.has('credits-widget#basic-replay')).toBe(true)
            expect(lgs.stores.ui.widget.list.has('credits-widget#video')).toBe(true)

            await act(async () => {
                lgs.stores.ui.video.editing = true
                lgs.stores.ui.video.replayExpertEditorActive = false
            })
            expect(document.querySelector(creditsSelector)).not.toBeNull()
            expect(editor.querySelector(expertCreditsSelector)).toBeNull()
            expect(document.querySelector(creditsSelector)).not.toBe(credits)
        }
        finally {
            editor.remove()
        }
    })

    it('does not rehydrate a manifest-only widget after its timeline clip was deleted', async () => {
        const editor = document.createElement('div')
        editor.className = 'replay-expert-editor'
        document.body.append(editor)
        try {
            lgs.theJourney = {replay: {videoTimeline: {
                widgetManifest: ['profile-widget#deleted'],
                tracks: [{id: 'profile-widget#deleted', kind: 'profile-widget',
                    widgetId: 'profile-widget#deleted', clips: []}],
            }}}
            await act(async () => {
                lgs.stores.ui.video.replayExpertEditorActive = true
            })

            render(<VideoSceneWidgetsPortal context={proxy({resizing: false})}/>)

            await waitFor(() => expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'multi-purpose-widgets', 'logo-widget#expert-replay', expect.anything(),
            ))
            expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
                'journey-widgets', 'profile-widget#deleted', expect.anything(),
            )
            expect(document.querySelector('[data-widget-id="profile-widget#deleted"]')).toBeNull()
        }
        finally {
            editor.remove()
        }
    })

    it.each(['active', 'playing', 'paused'])('keeps video widget input available while Replay is %s', async replayState => {
        globalThis.lgs.stores.replay[replayState] = true

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(document.querySelector('.video-scene-widgets-portal [data-testid="dynamic-widget"]')).not.toBeNull()
        })
        expect(document.querySelector('.video-scene-widgets-portal [data-testid="dynamic-widget"]')
            ?.parentElement?.style.pointerEvents)
            .toBe('auto')
        expect(document.querySelector('.video-scene-widgets-portal-input-blocked')).toBeNull()
    })

    it('registers required Replay widgets on a fresh Expert crop board without forcing Compass', async () => {
        globalThis.lgs.stores.ui.widget.list.clear()

        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => {
            expect(portalHarness.renderWidget).toHaveBeenCalledWith(
                'multi-purpose-widgets',
                'credits-widget#expert-replay',
                {
                    forceRefresh: true,
                    widgetsBoard: 'video-crop-zone',
                    replayMode: 'expert',
                },
            )
        })
        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets',
            'compass-widget',
            expect.anything(),
        )
    })

    it('uses the saved mandatory instance instead of racing the timeline with a new singleton', async () => {
        lgs.stores.ui.widget.list.clear()
        lgs.theJourney = {replay: {videoTimeline: {
            widgetManifest: ['credits-widget#saved', 'logo-widget#saved'],
        }}}
        render(<VideoSceneWidgetsPortal context={proxy({})}/>)

        await waitFor(() => expect(portalHarness.renderWidget).toHaveBeenCalledWith(
            'multi-purpose-widgets', 'logo-widget#saved', expect.anything(),
        ))
        expect(portalHarness.renderWidget).not.toHaveBeenCalledWith(
            'multi-purpose-widgets', 'logo-widget', expect.anything(),
        )
    })

})
