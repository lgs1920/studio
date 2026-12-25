/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-icon-rendering.test.jsx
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

import {cleanup, render, waitFor} from '@testing-library/react'
import '@awesome.me/webawesome/dist/components/button/button.js'
import '@awesome.me/webawesome/dist/components/icon/icon.js'
import {
    getIconLibrary,
    registerIconLibrary,
    unregisterIconLibrary,
} from '@awesome.me/webawesome/dist/components/icon/library.js'
import {afterAll, afterEach, beforeAll, describe, expect, it} from 'vitest'
import {registerLGS1920IconLibrary} from '@Utils/LGS1920IconLibrary'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'

let previousDefaultLibrary
let previousLGS1920Library

beforeAll(() => {
    previousDefaultLibrary = getIconLibrary('default')
    previousLGS1920Library = getIconLibrary('lgs1920')
    registerLGS1920IconLibrary()
})

afterEach(() => {
    cleanup()
})

afterAll(() => {
    if (previousDefaultLibrary) {
        const {name: _name, ...options} = previousDefaultLibrary
        registerIconLibrary('default', options)
    }

    if (previousLGS1920Library) {
        const {name: _name, ...options} = previousLGS1920Library
        registerIconLibrary('lgs1920', options)
    }
    else {
        unregisterIconLibrary('lgs1920')
    }
})

describe('Expert Replay button icon rendering', () => {
    it('renders the custom kit SVG inside the Web Awesome button', async () => {
        const {container} = render(<div/>)
        const button = document.createElement('wa-button')
        button.className = 'square-button'
        button.setAttribute('aria-label', 'Expert Replay')
        const icon = document.createElement('wa-icon')
        icon.setAttribute('aria-hidden', 'true')
        Object.entries(UI_ACTIONS.openExpertReplay.icon).forEach(([name, value]) => {
            icon.setAttribute(name, value)
        })
        button.append(icon)
        container.append(button)

        expect(icon.name).toBe('drone-star')
        expect(icon.variant).toBe('solid')
        expect(icon.library).toBe('lgs1920')

        await waitFor(() => {
            const path = icon?.shadowRoot?.querySelector('svg path')
            expect(path?.getAttribute('d')?.length).toBeGreaterThan(0)
        })

        await waitFor(() => {
            const slots = Array.from(button.shadowRoot?.querySelectorAll('slot') ?? [])
            expect(slots.some(slot => slot.assignedElements().includes(icon))).toBe(true)
        })
    })
})
