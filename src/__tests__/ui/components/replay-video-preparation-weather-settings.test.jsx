/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-preparation-weather-settings.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WEATHER_SETTINGS_DRAWER} from '@Core/constants'
import {ReplayVideoPreparationHeader} from '@Components/JourneyReplay/ReplayVideoPreparationHeader'
import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button type="button" {...props}>{children}</button>,
    WaIcon: ({name, variant, 'aria-hidden': ariaHidden}) => (
        <span data-icon={name} data-variant={variant} aria-hidden={ariaHidden}/>
    ),
    WaPopover: () => null,
    WaTooltip: ({children, for: targetId, placement}) => (
        <span data-for={targetId} data-placement={placement}>{children}</span>
    ),
}))

describe('Replay preparation weather settings button', () => {
    let toggleDrawer

    beforeEach(() => {
        toggleDrawer = vi.fn()
        vi.stubGlobal('__', {ui: {drawerManager: {toggle: toggleDrawer}}})
    })

    afterEach(() => {
        cleanup()
        vi.unstubAllGlobals()
    })

    it('opens the shared weather drawer from a plain brand icon beside the Journey title', () => {
        const {container} = render(<ReplayVideoPreparationHeader title="Evening Loop"/>)

        const title = container.querySelector('.replay-video-preparation-header__brand strong')
        const button = screen.getByRole('button', {name: 'Weather & lighting'})
        const tooltip = screen.getByText('Weather & lighting')

        expect(title).not.toBeNull()
        expect(button.getAttribute('variant')).toBe('brand')
        expect(button.getAttribute('appearance')).toBe('plain')
        expect(button.getAttribute('aria-haspopup')).toBe('dialog')
        expect(button.textContent).toBe('')
        expect(button.querySelector('[data-icon="sun-cloud"]')).not.toBeNull()
        expect(title.closest('.replay-video-preparation-header__brand')).toBe(button.parentElement)
        expect(title.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(tooltip.dataset.for).toBe(button.id)

        fireEvent.click(button)

        expect(toggleDrawer).toHaveBeenCalledWith(WEATHER_SETTINGS_DRAWER)
    })
})
