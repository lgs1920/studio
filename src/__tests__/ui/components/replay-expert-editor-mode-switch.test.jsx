/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-editor-mode-switch.test.jsx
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
import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {proxy} from 'valtio'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/DrawerFooter', () => ({default: () => null}))
vi.mock('@Components/JourneyReplay/JourneyReplayDrawer', () => ({JourneyReplayDrawer: () => null}))
vi.mock('@Components/JourneyReplay/DrawerExpertReplay', () => ({DrawerExpertReplay: () => null}))
vi.mock('@Components/WaDrawerNonModal', () => ({default: () => null}))
vi.mock('@Components/PanelsActions', () => ({default: () => null}))
vi.mock('@Components/MainUI/video/ReplayWidgetGuides', () => ({ReplayWidgetGuides: () => null}))
vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar', () => ({
    VideoRecordingSettingsToolbar: () => null,
}))
vi.mock('@Components/MainUI/CameraAdjustmentOverlay', () => ({CameraAdjustmentOverlay: () => null}))
vi.mock('@Components/JourneyReplay/ReplayCameraCamBall', () => ({ReplayCameraCamBall: () => null}))
vi.mock('@Components/MainUI/video/videoEditingCleanup', () => ({cancelVideoEditing: vi.fn()}))
vi.mock('@Components/MainUI/widgets/WidgetContextMenu', () => ({WidgetContextMenu: () => null}))
vi.mock('@Components/MainUI/widgets/ReplayWidgetGuideDropdown', () => ({ReplayWidgetGuideDropdown: () => null}))
vi.mock('@Components/MainUI/widgets/ReplayExpertWidgetAddDropdown', () => ({ReplayExpertWidgetAddDropdown: () => null}))
vi.mock('@Components/MainUI/widgets/ReplayExpertGridControls', () => ({ReplayExpertGridControls: () => null}))
vi.mock('@Components/MainUI/widgets/WidgetGridOverlay', () => ({WidgetGridOverlay: () => null}))
vi.mock('@Components/MainUI/widgets/WidgetsPanelContent', () => ({WidgetsPanelContent: () => null}))
vi.mock('@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent', () => ({WidgetsOrderingPanelContent: () => null}))
vi.mock('@Components/MainUI/widgets/list/ReplayTimelineContent', () => ({ReplayTimelineContent: () => null}))
vi.mock('@Components/JourneyReplay/ReplayExpertPreviewCropZone', () => ({ReplayExpertPreviewCropZone: () => null}))
vi.mock('@Components/JourneyReplay/replayExpertPreviewLayout', () => ({fitReplayExpertPreview: () => null}))
vi.mock('@Components/JourneyReplay/replayExpertEditorLayoutStore', () => ({
    readReplayExpertEditorSplitPositions: () => ({timeline: 50, settings: 50, widgets: 50}),
    listenForReplayExpertEditorSplitReposition: () => undefined,
    writeReplayExpertEditorSplitPositions: positions => positions,
}))
vi.mock('@Utils/cesium/SceneRenderScheduler', () => ({requestSceneRender: vi.fn()}))
vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, id, onClick, disabled, 'aria-label': ariaLabel}) => (
        <button id={id} aria-label={ariaLabel} onClick={onClick} disabled={disabled}>{children}</button>
    ),
    WaIcon: ({name}) => <span aria-hidden="true" data-icon={name}/>,
    WaPopover: () => null,
    WaSlider: () => null,
    WaSplitPanel: ({children}) => <div>{children}</div>,
    WaSwitch: () => null,
    WaTooltip: () => null,
}))

describe('Replay Expert editor view switch', () => {
    let container

    afterEach(() => {
        cleanup()
        container?.remove()
        container = null
        vi.unstubAllGlobals()
    })

    it('uses the Scène and Édition labels and matching icons for both destinations', () => {
        container = document.createElement('div')
        container.id = 'lgs1920-container'
        document.body.appendChild(container)
        vi.stubGlobal('lgs', {
            editorSettingsProxy: {menu: proxy({drawer: 'start'})},
            settings: {
                ui: {
                    replay: proxy({userMode: 'expert'}),
                    video: proxy({}),
                },
            },
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({recordingSync: true, userMode: 'expert'}),
                ui: {
                    drawers: proxy({open: null}),
                    video: proxy({editing: true, ratio: '0x0', cropper: {id: 'video-crop-zone'}}),
                },
            },
            configuration: {videoFormats: []},
        })
        vi.stubGlobal('__', {ui: {}})

        render(<ReplayExpertEditor/>, {container})

        const sceneButton = screen.getByRole('button', {name: 'Scene'})
        expect(container.querySelector('.replay-expert-editor__frame-backdrop')).not.toBeNull()
        expect(sceneButton.querySelector('[data-icon="panorama"]')).not.toBeNull()
        fireEvent.click(sceneButton)

        const editingButton = screen.getByRole('button', {name: 'Edit'})
        expect(container.querySelector('.replay-expert-editor__frame-backdrop')).not.toBeNull()
        expect(editingButton.querySelector('[data-icon="pen-to-square"]')).not.toBeNull()
        fireEvent.click(editingButton)
        expect(screen.getByRole('button', {name: 'Scene'})).not.toBeNull()
        expect(container.querySelector('.replay-expert-editor__frame-backdrop')).not.toBeNull()
    })
})
