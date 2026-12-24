/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: drawer-footer-style.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'

it('uses themed drawer footer labels and brand-colored versions', () => {
    const css = readFileSync('src/assets/css/theme.css', 'utf8')

    expect(css).toMatch(/\.credits-pane-footer\s*\{[^}]*\bcolor:\s*var\(--wa-color-text-normal\)/)
    expect(css).toMatch(/\.credits-pane-footer strong\s*\{\s*color:\s*inherit/)
    expect(css).toMatch(/\.credits-pane-footer span\s*\{\s*color:\s*var\(--lgs-brand-text-color\)/)
})
