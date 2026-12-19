/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: welcome-hero-controls.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-13
 * Last modified: 2026-12-19
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, render} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/ThemeSelector', () => ({
    ThemeSelector: ({paletteOnly}) => <div data-palette-only={paletteOnly}/>,
}))

import { WelcomeHeroControls } from '@Components/MainUI/WelcomeHeroControls'

describe('WelcomeHeroControls', () => {
    afterEach(() => {
        cleanup()
    })

    it('shows the brand-season palette without a language selector', () => {
        render(<WelcomeHeroControls/>)

        expect(document.querySelector('.welcome-language-selector')).toBeNull()
        expect(document.querySelector('[data-palette-only="true"]')).toBeTruthy()
        expect(document.querySelector('.welcome-hero-controls').firstElementChild.dataset.paletteOnly).toBe('true')
        expect(document.querySelector('.welcome-hero-controls').children).toHaveLength(1)
    })
})
