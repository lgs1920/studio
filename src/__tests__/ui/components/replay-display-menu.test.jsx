/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-display-menu.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'
import {ReplayDisplayMenu} from '@Components/MainUI/widgets/ReplayDisplayMenu'

vi.mock('@Components/MainUI/widgets/ReplayExpertGridControls', () => ({ReplayExpertGridControls: () => null}))
vi.mock('@Components/MainUI/widgets/ReplayWidgetGuideDropdown', () => ({ReplayWidgetGuideDropdown: () => null}))
vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, id, className, onClick, 'aria-label': ariaLabel, 'aria-pressed': ariaPressed}) => (
        <button id={id} className={className} aria-label={ariaLabel} aria-pressed={ariaPressed} onClick={onClick}>
            {children}
        </button>
    ),
    WaIcon: () => null,
    WaPopover: ({children}) => <div>{children}</div>,
}))

const initialLgs = globalThis.lgs

afterEach(() => {
    cleanup()
    globalThis.lgs = initialLgs
})

describe('ReplayDisplayMenu', () => {
    it.each(['basic', 'expert'])('toggles Replay overlays for %s mode', async mode => {
        const replaySettings = proxy({userMode: mode})
        globalThis.lgs = {
            settings: {ui: {replay: replaySettings}},
            stores: {replay: proxy({})},
        }

        const view = render(<ReplayDisplayMenu/>)
        const camBallButton = view.getByRole('button', {name: 'CamBall'})
        const camPreviewButton = view.getByRole('button', {name: 'Cam preview'})

        expect(camBallButton.getAttribute('aria-pressed')).toBe('true')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('true')

        await act(async () => {
            fireEvent.click(camBallButton)
            fireEvent.click(camPreviewButton)
            await Promise.resolve()
        })

        expect(replaySettings.camBallVisibility[mode]).toBe(false)
        expect(replaySettings.camPreviewVisible).toBe(false)
        expect(camBallButton.getAttribute('aria-pressed')).toBe('false')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('false')
    })
})
