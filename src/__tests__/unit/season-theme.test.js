/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: season-theme.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {describe, expect, it} from 'vitest'
import {resolveWinterSeasonTheme} from '@Core/seasonTheme'

describe('winter season theme resolution', () => {
    it('keeps seasonal themes outside the mode-specific winter variants unchanged', () => {
        expect(resolveWinterSeasonTheme('winter', 'dark')).toBe('winter')
        expect(resolveWinterSeasonTheme('spring', 'light')).toBe('spring')
    })

    it('aligns either winter variant with an explicitly selected display mode', () => {
        expect(resolveWinterSeasonTheme('winter-light', 'dark')).toBe('winter-dark')
        expect(resolveWinterSeasonTheme('winter-dark', 'light')).toBe('winter-light')
    })

    it('aligns the winter variant with the current system preference', () => {
        expect(resolveWinterSeasonTheme('winter-light', 'system', true)).toBe('winter-dark')
        expect(resolveWinterSeasonTheme('winter-dark', 'system', false)).toBe('winter-light')
    })
})
