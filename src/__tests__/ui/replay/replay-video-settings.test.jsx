/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-settings.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-27
 * Last modified: 2026-12-23
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/MainUI/video/toolbox/VideoRecordingSettingsMenus', () => ({
    VideoRecordingSettingsMenuContent: props => (
        <div data-testid={`video-menu-${props.menu}`}
             data-basic-drawer={String(props.basicDrawer === true)}
             data-compact={String(props.compactBasic === true)}
             data-id-prefix={props.idPrefix ?? ''}
             data-unified-choices={String(props.unifiedChoices === true)}>
            {props.menu}
        </div>
    ),
}))

vi.mock('@Components/MainUI/video/toolbox/VideoExportRenderOptions', () => ({
    VideoExportRenderOptions: ({basicReplayGroup}) => (
        <div data-testid={`video-export-${basicReplayGroup}`}/>
    ),
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaDivider: () => <hr/>,
    WaIcon: ({name}) => <span data-icon={name}/>,
}))

import {JourneyReplayVideoSettings} from '@Components/JourneyReplay/JourneyReplayVideoSettings'

describe('JourneyReplayVideoSettings', () => {
    beforeEach(() => {
        globalThis.lgs = {
            stores: {
                ui: {
                    video: {cropper: {}},
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        globalThis.lgs = undefined
    })

    it('reuses the Basic Replay rows for Expert video output settings', () => {
        render(<JourneyReplayVideoSettings/>)

        const settingsPopup = document.querySelector(
            '.basic-replay-settings-drawer .video-recording-settings-popup--basic .basic-replay-settings-core',
        )
        expect(settingsPopup).not.toBeNull()
        const settingsContainer = settingsPopup?.closest('.basic-replay-settings-drawer')
        const settingsSurface = settingsPopup?.closest('.video-recording-settings-popup--basic')
        expect(settingsContainer?.classList.contains('wa-theme-lgs1920')).toBe(true)
        expect(settingsSurface?.classList.contains('video-recording-settings-popup')).toBe(true)
        expect(settingsSurface?.classList.contains('wa-theme-lgs1920')).toBe(true)
        expect(settingsSurface?.classList.contains('lgs-card')).toBe(false)
        const ratioRow = screen.getByRole('group', {name: 'Ratio'})
        const qualityRow = screen.getByRole('group', {name: 'Quality'})
        expect(ratioRow.classList.contains('basic-replay-settings-row--split')).toBe(true)
        expect(ratioRow.querySelector('[data-icon="crop-simple"]')).not.toBeNull()
        expect(ratioRow.querySelector('[data-testid="video-menu-ratio"]')).not.toBeNull()
        expect(qualityRow.classList.contains('basic-replay-settings-row--split')).toBe(true)
        expect(qualityRow.querySelector('[data-icon="ranking-star"]')).not.toBeNull()
        expect(qualityRow.querySelector('[data-testid="video-menu-preset"]')).not.toBeNull()
        expect(screen.getByTestId('video-menu-preset').dataset).toMatchObject({
            basicDrawer: 'true',
            compact: 'true',
            idPrefix: 'expert-replay-video-preset',
        })
        expect(screen.getByTestId('video-menu-ratio').dataset.unifiedChoices).toBe('true')
        expect(screen.getByTestId('video-export-video')).not.toBeNull()
        expect(screen.getByTestId('video-export-duration')).not.toBeNull()
        expect(screen.getByTestId('video-export-quality')).not.toBeNull()
    })
})
