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
 * Last modified: 2026-11-27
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

    it('groups Expert video output settings by quality, format, and map loading', () => {
        render(<JourneyReplayVideoSettings/>)

        expect(screen.getByRole('heading', {name: 'Quality'})).not.toBeNull()
        expect(screen.getByRole('heading', {name: 'Video format'})).not.toBeNull()
        expect(screen.getByRole('heading', {name: 'Map loading'})).not.toBeNull()
        expect(screen.getByTestId('video-menu-preset').dataset).toMatchObject({
            basicDrawer: 'true',
            compact: 'true',
            idPrefix: 'expert-replay-video-preset',
        })
        expect(screen.getByTestId('video-menu-ratio').dataset.unifiedChoices).toBe('true')
        expect(screen.getByTestId('video-export-quality')).not.toBeNull()
        expect(screen.getByTestId('video-export-video')).not.toBeNull()
        expect(screen.getByTestId('video-export-duration')).not.toBeNull()
    })
})
