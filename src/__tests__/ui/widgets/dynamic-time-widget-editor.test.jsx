/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: dynamic-time-widget-editor.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

vi.mock('@Components/MainUI/widgets/editor/elements/BackgroundElement', () => ({
    BackgroundElement: () => null,
}))

vi.mock('@Components/MainUI/widgets/editor/elements/BorderElement', () => ({
    BorderElement: () => null,
}))

vi.mock('@Components/MainUI/widgets/editor/elements/ColorElement', () => ({
    ColorElement: () => null,
}))

vi.mock('@Components/MainUI/widgets/editor/elements/RotationElement', () => ({
    RotationElement: () => null,
}))

vi.mock('@Components/MainUI/LGSScrollbars', () => ({
    LGSScrollbars: ({children}) => <div>{children}</div>,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaCard: ({children}) => <section>{children}</section>,
    WaDivider: () => null,
    WaIcon: () => null,
    WaNumberInput: () => null,
    WaOption: ({children}) => <div>{children}</div>,
    WaSelect: ({children}) => <div>{children}</div>,
    WaSwitch: ({checked, children, onInput}) => (
        <label>
            <input
                type="checkbox"
                checked={checked}
                onChange={event => onInput(event)}
            />
            {children}
        </label>
    ),
}))

import {DynamicTimeWidgetEditor} from '@Components/Stats/DynamicTimeWidgetEditor'
import {DYNAMIC_TIME_WIDGET} from '@Core/constants'

let originalRequestAnimationFrame
let originalCancelAnimationFrame

/**
 * Installs an editable journey clock configuration with a valid journey date.
 * @returns {Object} Mutable widget configuration and journey state.
 */
const installGlobals = () => {
    const configuration = proxy({
        default: {date: false, hourFormat: '24', size: 40},
        user: null,
        elements: {},
    })
    const metrics = proxy({points: [{time: '2026-01-14T22:30:00Z'}, {time: '2026-01-14T23:30:00Z'}]})

    globalThis.lgs = {
        theJourney: {
            hasTime: true,
            metrics,
            getDate: () => ({
                start: '2026-01-14T22:30:00Z',
                stop: '2026-01-14T23:30:00Z',
            }),
        },
        settings: {
            swatches: proxy({list: []}),
            widgets: {
                [DYNAMIC_TIME_WIDGET]: {configuration},
            },
        },
        stores: {
            main: proxy({components: {journeyStats: metrics}}),
        },
    }
    globalThis.__ = {
        ui: {
            widgetManager: {
                getElementById: vi.fn(() => null),
                getMoveable: vi.fn(() => null),
            },
        },
    }

    return {configuration}
}

beforeEach(() => {
    originalRequestAnimationFrame = globalThis.requestAnimationFrame
    originalCancelAnimationFrame = globalThis.cancelAnimationFrame
    globalThis.requestAnimationFrame = vi.fn(() => 1)
    globalThis.cancelAnimationFrame = vi.fn()
})

afterEach(() => {
    cleanup()
    globalThis.lgs = undefined
    globalThis.__ = undefined
    globalThis.requestAnimationFrame = originalRequestAnimationFrame
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame
})

describe('DynamicTimeWidgetEditor', () => {
    it('persists the Date-Time switch on the selected widget instance', async () => {
        const {configuration} = installGlobals()
        render(<DynamicTimeWidgetEditor entity="dynamic-time-widget#clock"/>)

        const dateSwitch = screen.getByRole('checkbox', {name: 'Date-Time'})
        expect(dateSwitch.checked).toBe(false)

        await act(async () => {
            fireEvent.click(dateSwitch)
        })

        expect(configuration.elements['dynamic-time-widget#clock'].date).toBe(true)
        await waitFor(() => expect(screen.getByRole('checkbox', {name: 'Date-Time'}).checked).toBe(true))
    })
})
