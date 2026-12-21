/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: tools-ui-video-toolbar.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ToolsUI } from '@Components/MainUI/ToolsUI'
import {CameraAdjustmentOverlay} from '@Components/MainUI/CameraAdjustmentOverlay'
import {resetReplayPreparationMapStart} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

const startup = vi.hoisted(() => ({events: [], rendererUnavailable: false}))

vi.mock('@Components/MainUI/CameraAdjustmentCube', async () => {
    const {useEffect} = await import('react')
    return {
        CameraAdjustmentCube: () => {
            useEffect(() => {
                startup.events.push(startup.rendererUnavailable
                    ? 'drone-renderer-unavailable'
                    : 'drone-renderer-started')
            }, [])
            return null
        },
    }
})

vi.mock('@Components/MainUI/widgets/Widget', () => ({
    Widget: ({children}) => <div>{children}</div>,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaIcon: props => <span {...props}/>,
    WaButton: ({children, id, className, onClick, ...props}) => (
        <button id={id} className={className} onClick={onClick} aria-label={props['aria-label']}>
            {children}
        </button>
    ),
    WaPopover: () => null,
    WaTooltip: ({children}) => <span>{children}</span>,
}))

vi.mock('@Components/cesium/CameraAndTargetPanel/CameraAndTargetPanel', () => ({
    CameraAndTargetPanel: () => null,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoPresetWidget', () => ({
    VideoPresetWidget: () => null,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsWidget', () => ({
    VideoRecordingSettingsWidget: () => <div data-testid="video-recording-settings-widget"/>,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar', () => ({
    VideoRecordingSettingsToolbar: ({mode, showReplaySummary, showActionLabels}) => (
        <div data-testid="basic-replay-header-actions"
             data-mode={mode}
             data-show-replay-summary={String(showReplaySummary)}
             data-show-action-labels={String(showActionLabels)}/>
    ),
}))

vi.mock('@Components/MainUI/widgets/DynamicWidget', () => ({
    DynamicWidget: ({id}) => <div data-testid={`dynamic-widget-${id}`}/>,
}))

vi.mock('@Components/MainUI/widgets/DockedWidgetDrawer', () => ({
    DockedWidgetDrawer: () => null,
}))

vi.mock('@Components/MainUI/widgets/DetachedWidgetPortal', () => ({
    DetachedWidgetPortal: () => null,
}))

vi.mock('@Components/JourneyReplay/ReplayExpertEditor', () => ({
    ReplayExpertEditor: () => null,
}))

vi.mock('@Components/MainUI/video/VideoSettingsInfo', () => ({
    VideoSettingsInfo: () => null,
}))

vi.mock('@Components/MainUI/video/ReplayWidgetGuides', () => ({
    ReplayWidgetGuides: () => null,
}))

vi.mock('@Components/MainUI/video/VideoSceneWidgetsPortal', async () => {
    const {useSnapshot} = await import('valtio')
    return {
        VideoSceneWidgetsPortal: ({hidden}) => {
            const video = useSnapshot(lgs.stores.ui.video)
            const dock = lgs.settings.ui.widgets?.dock
            if (hidden) return null
            return (
                <div data-testid="video-widget-host">
                    {video.timelinePreviewActive === true && dock?.id === 'replay-timeline-widget'
                        && dock.mode === 'window'
                        && <div data-testid="dynamic-widget-replay-timeline-widget"/>}
                </div>
            )
        },
    }
})

vi.mock('@Components/MainUI/widgets/WidgetGridOverlay', () => ({
    WidgetGridOverlay: () => null,
}))

vi.mock('@Components/MainUI/video/VideoRecordingScreenArea', () => ({
    VideoRecordingScreenArea: () => <div data-testid="video-recording-screen-area"/>,
}))

vi.mock('@Components/MainUI/widgets/SceneWidgetsRenderer', () => ({
    SceneWidgetsRenderer: () => null,
}))

vi.mock('@Components/MainUI/widgets/WidgetContextMenu', () => ({
    WidgetContextMenu: () => null,
}))

vi.mock('@Components/ToolsUI/cropper/Cropper', () => ({
    Cropper: ({options}) => <div data-testid="video-cropper" data-has-info={Boolean(options?.infoComponent)}/>,
}))

vi.mock('@Core/constants', async importOriginal => ({
    ...(await importOriginal()),
    JOURNEY_TOOLBAR_WIDGET: 'journey-toolbar-widget',
}))

vi.mock('@Editor/JourneyToolbarWidget', () => ({
    JourneyToolbarWidget: () => null,
}))

describe('ToolsUI linked replay video editing', () => {
    beforeEach(() => {
        startup.events.length = 0
        startup.rendererUnavailable = false
        const appContainer = document.createElement('div')
        appContainer.id = 'lgs1920-container'
        document.body.append(appContainer)

        globalThis.__ = {
            ui: {
                replay: {
                    hideJourneyToolbarVisibility: vi.fn(),
                    isJourneyToolbarTemporarilyHidden: vi.fn(() => false),
                    restoreJourneyToolbarVisibility: vi.fn(),
                    enterReplayPreparation: vi.fn(async () => {
                        startup.events.push('replay-preparation')
                        return true
                    }),
                },
            },
        }

        globalThis.lgs = {
            settings: {
                ui: {
                    journeyToolbar: proxy({show: true, usage: true}),
                    widgets: {
                        dock: {id: null, mode: 'scene', size: 320},
                    },
                },
            },
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({
                    active:         false,
                    paused:         false,
                    playing:        false,
                    recordingSync:  true,
                }),
                ui: proxy({
                    drawers: proxy({open: null}),
                    video: proxy({
                        editing: false,
                        cropper: proxy({}),
                    }),
                    widget: proxy({
                        docked:   {id: null},
                        undocked: {id: null},
                    }),
                }),
            },
        }
    })

    afterEach(() => {
        cleanup()
        resetReplayPreparationMapStart()
        document.getElementById('lgs1920-container')?.remove()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('remounts crop preparation when the active Journey changes', async () => {
        lgs.stores.main.theJourney = {slug: 'a'}
        lgs.stores.ui.video.editing = true
        const view = render(<ToolsUI/>)
        const previousCrop = view.getByTestId('video-cropper')
        await act(async () => {
            lgs.stores.main.theJourney = {slug: 'b'}
        })
        expect(view.getByTestId('video-cropper')).not.toBe(previousCrop)
    })

    it('shows the shared video header with Basic values and keeps one set of preparation actions', async () => {
        lgs.settings.ui.replay = proxy({basic: {duration: 15, sampleCount: 1024}, userMode: 'basic'})
        lgs.settings.ui.video = proxy({resolutionProfile: 'automatic'})
        lgs.configuration = {videoFormats: [{value: '16x9', label: '16:9'}]}
        lgs.stores.main.theJourney = {
            slug: 'journey-a',
            title: 'Journey A',
            metrics: {global: {duration: 120}},
            replay: {basic: {duration: 20, sampleCount: 2048, endFocus: {enabled: false, duration: 3}}},
        }
        Object.assign(lgs.stores.replay, {
            recordingSync: false,
            basicPreparationActive: true,
            totalDistance: 1000,
            direction: 1,
            nearbyPois: [],
        })
        Object.assign(lgs.stores.ui.video, {editing: true, ratio: '16x9', quality: 1, fps: 1})

        const {getByRole, getByTestId, queryByTestId} = render(<ToolsUI/>)

        await waitFor(() => expect(getByRole('banner')).toBeTruthy())
        expect(getByRole('img', {name: 'Format: 16:9'})).toBeTruthy()
        expect(getByRole('img', {name: 'Quality: High'})).toBeTruthy()
        expect(getByRole('img', {name: 'Frame rate: 45 FPS'})).toBeTruthy()
        expect(getByRole('img', {name: 'Total duration: 20 s'})).toBeTruthy()
        expect(getByTestId('basic-replay-header-actions').dataset).toMatchObject({
            mode: 'actions',
            showReplaySummary: 'false',
            showActionLabels: 'true',
        })
        expect(queryByTestId('video-recording-settings-widget')).toBeNull()
        expect(getByTestId('video-cropper').dataset.hasInfo).toBe('false')
        expect(getByRole('banner').getAttribute('data-capture-exclude')).toBe('')
    })

    it('keeps the existing floating video toolbar outside Basic preparation', () => {
        lgs.stores.ui.video.editing = true
        const {getByTestId, queryByRole} = render(<ToolsUI/>)

        expect(getByTestId('video-recording-settings-widget')).toBeTruthy()
        expect(queryByRole('banner')).toBeNull()
    })

    it('keeps the Journey toolbar hidden from pre-recording through export and restores it afterward', async () => {
        render(<ToolsUI/>)

        globalThis.lgs.stores.ui.video.preRecording = true
        await waitFor(() => expect(globalThis.__.ui.replay.hideJourneyToolbarVisibility).toHaveBeenCalledTimes(1))

        globalThis.lgs.stores.ui.video.preRecording = false
        globalThis.lgs.stores.ui.video.exporting = true
        await waitFor(() => expect(globalThis.lgs.stores.ui.video.exporting).toBe(true))
        expect(__.ui.replay.restoreJourneyToolbarVisibility).not.toHaveBeenCalled()

        globalThis.lgs.stores.ui.video.exporting = false
        await waitFor(() => expect(globalThis.__.ui.replay.restoreJourneyToolbarVisibility).toHaveBeenCalledTimes(1))
        expect(globalThis.lgs.settings.ui.journeyToolbar.show).toBe(true)
    })

    it('lets the crop input layer expose Cesium while preserving child widget targets', async () => {
        globalThis.lgs.stores.ui.video.editing = true
        render(<ToolsUI/>)

        await waitFor(() => expect(document.getElementById('lgs1920-container')?.classList.contains('lgs-video-crop-input-mode')).toBe(true))
    })

    it('keeps the recording surface mounted during deterministic Replay export', () => {
        globalThis.lgs.stores.ui.video.exporting = true
        const {getByTestId} = render(<ToolsUI/>)

        expect(getByTestId('video-recording-screen-area')).toBeTruthy()
    })

    it('keeps one widget host across preparation, capture, and return to preparation', async () => {
        lgs.stores.ui.video.editing = true
        const {getByTestId, queryAllByTestId} = render(<ToolsUI/>)
        const host = getByTestId('video-widget-host')

        await act(async () => {
            Object.assign(lgs.stores.ui.video, {editing: false, preRecording: true})
        })
        expect(getByTestId('video-widget-host')).toBe(host)
        await act(async () => {
            Object.assign(lgs.stores.ui.video, {preRecording: false, exporting: true})
        })
        expect(getByTestId('video-widget-host')).toBe(host)
        await act(async () => {
            Object.assign(lgs.stores.ui.video, {exporting: false, editing: true})
        })
        expect(queryAllByTestId('video-widget-host')).toEqual([host])
    })

    it('returns an interrupted linked recording to the canonical Replay preparation state', async () => {
        const enterReplayPreparation = globalThis.__.ui.replay.enterReplayPreparation
        render(<ToolsUI/>)

        globalThis.lgs.stores.ui.video.exporting = true
        await waitFor(() => expect(globalThis.lgs.stores.ui.video.exporting).toBe(true))

        globalThis.lgs.stores.ui.video.exporting = false
        globalThis.lgs.stores.ui.video.editing = true

        await waitFor(() => expect(enterReplayPreparation).toHaveBeenCalledWith(expect.objectContaining({
            journey:     undefined,
            shouldApply: expect.any(Function),
        })))
        expect(enterReplayPreparation.mock.calls[0][0].shouldApply()).toBe(true)
    })

    it.each([
        [false, 'drone-renderer-started'],
        [true, 'drone-renderer-unavailable'],
    ])('starts the drone preview before Replay preparation for renderer state %s', async (rendererUnavailable, startupEvent) => {
        startup.rendererUnavailable = rendererUnavailable
        const enterReplayPreparation = globalThis.__.ui.replay.enterReplayPreparation
        const {unmount} = render(
            <>
                <ToolsUI/>
                <CameraAdjustmentOverlay/>
            </>,
        )

        await act(async () => {
            Object.assign(lgs.stores.replay, {
                camera: {cameraAngle: -30},
                recordingSync: true,
                userMode: 'expert',
            })
            Object.assign(lgs.stores.ui.video, {editing: true, timelinePreviewActive: true})
            await Promise.resolve()
        })

        await waitFor(() => expect(enterReplayPreparation).toHaveBeenCalledTimes(1))
        expect(startup.events).toEqual([startupEvent, 'replay-preparation'])
        unmount()
    })

    it('mounts the persisted external timeline host only when the timeline is opened', async () => {
        globalThis.lgs.settings.ui.widgets = {
            dock: {
                id:   'replay-timeline-widget',
                mode: 'window',
                size: 320,
            },
        }

        const {queryByTestId, getByTestId} = render(<ToolsUI/>)
        expect(queryByTestId('dynamic-widget-replay-timeline-widget')).toBeNull()

        globalThis.lgs.stores.ui.video.editing = true
        globalThis.lgs.stores.ui.video.timelinePreviewActive = true

        await waitFor(() => expect(getByTestId('dynamic-widget-replay-timeline-widget')).toBeTruthy())
    })

    it('hydrates a persisted drawer when the timeline is opened', async () => {
        globalThis.lgs.settings.ui.widgets.dock = {
            id:   'replay-timeline-widget',
            mode: 'drawer',
            size: 420,
        }
        globalThis.lgs.stores.ui.video.editing = true
        globalThis.lgs.stores.ui.video.timelinePreviewActive = true

        render(<ToolsUI/>)

        await waitFor(() => expect(lgs.stores.ui.widget.docked.id).toBe('replay-timeline-widget'))
        expect(lgs.stores.ui.widget.docked.size).toBe(420)
    })
})
