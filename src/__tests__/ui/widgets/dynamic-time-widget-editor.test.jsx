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
    BackgroundElement: () => <div data-testid="background-control"/>,
}))

vi.mock('@Components/MainUI/widgets/editor/elements/BorderElement', () => ({
    BorderElement: () => <div data-testid="border-control"/>,
}))

vi.mock('@Components/MainUI/widgets/editor/elements/RotationElement', () => ({
    RotationElement: () => <div data-testid="rotation-control"/>,
}))

vi.mock('@Components/MainUI/LGSScrollbars', () => ({
    LGSScrollbars: ({children}) => <div>{children}</div>,
}))

vi.mock('@awesome.me/webawesome/dist/react', async () => {
    const {forwardRef} = await import('react')

    return {
        WaCard: ({children, className}) => <section className={className}>{children}</section>,
        WaDivider: () => null,
        WaIcon: () => null,
        WaColorPicker: ({onInput, value}) => (
            <input type="color" aria-label="Text color" value={value} onInput={onInput}/>
        ),
        WaNumberInput: ({children, label, max, min, onInput, step, value}) => (
            <label>
                {label}
                <input
                    type="number"
                    aria-label={label}
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onInput={onInput}
                />
                {children}
            </label>
        ),
        WaOption: ({children, value}) => <option value={value}>{children}</option>,
        WaSelect: ({children, label, onChange, value}) => (
            <label>
                {label}
                <select aria-label={label} value={value} onChange={onChange}>{children}</select>
            </label>
        ),
        WaSlider: forwardRef(({defaultValue, label, max, min, onInput, step, value}, ref) => (
            <label>
                {label}
                <input
                    ref={ref}
                    type="range"
                    aria-label={label}
                    min={min}
                    max={max}
                    step={step}
                    value={value ?? defaultValue}
                    onInput={onInput}
                />
            </label>
        )),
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
    }
})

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
        default: {date: false, dateAlignment: 'horizontal', dateFormat: 'long', hourFormat: '24', size: 40},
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
            ui: {resolveItemColor: vi.fn(() => '#ffffff')},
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
    it('persists date display, alignment, format, and bounded vertical date size on the selected instance', async () => {
        const {configuration} = installGlobals()
        const {container} = render(<DynamicTimeWidgetEditor entity="dynamic-time-widget#clock"/>)

        const controlOrder = Array.from(container.querySelectorAll(
            '.dynamic-time-widget-editor select, .dynamic-time-widget-editor input, .dynamic-time-widget-editor [data-testid="rotation-control"], .dynamic-time-widget-editor [data-testid="background-control"], .dynamic-time-widget-editor [data-testid="border-control"]',
        )).map(control => control.dataset.testid ?? control.getAttribute('aria-label'))
        expect(controlOrder).toEqual([
            'Time format',
            'rotation-control',
            'Font',
            'Text size',
            'Text color',
            'Opacity',
            null,
            'background-control',
            'border-control',
        ])
        expect(screen.queryByText('Text color')).toBeNull()

        const dateSwitch = screen.getByRole('checkbox', {name: 'Display date'})
        expect(dateSwitch.checked).toBe(false)

        await act(async () => {
            fireEvent.click(dateSwitch)
        })

        const widgetConfiguration = configuration.elements['dynamic-time-widget#clock']
        expect(widgetConfiguration.date).toBe(true)
        await waitFor(() => expect(screen.getByRole('checkbox', {name: 'Display date'}).checked).toBe(true))

        const alignmentSelect = screen.getByRole('combobox', {name: 'Alignment'})
        const formatSelect = screen.getByRole('combobox', {name: 'Date format'})
        expect(alignmentSelect.value).toBe('horizontal')
        expect(formatSelect.value).toBe('long')
        expect(screen.queryByRole('spinbutton', {name: 'Day size'})).toBeNull()

        await act(async () => {
            fireEvent.change(alignmentSelect, {target: {value: 'vertical'}})
        })

        expect(widgetConfiguration.dateAlignment).toBe('vertical')
        const daySizeInput = await screen.findByRole('spinbutton', {name: 'Day size'})
        const textSizeInput = screen.getByRole('spinbutton', {name: 'Text size'})
        expect(daySizeInput.value).toBe('40')
        expect(daySizeInput.max).toBe('40')
        expect(dateSwitch.compareDocumentPosition(alignmentSelect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(alignmentSelect.compareDocumentPosition(formatSelect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(formatSelect.compareDocumentPosition(daySizeInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(daySizeInput.compareDocumentPosition(screen.getByTestId('background-control')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

        await act(async () => {
            fireEvent.input(daySizeInput, {target: {value: '32'}})
            fireEvent.change(formatSelect, {target: {value: 'shortWeekday'}})
        })

        expect(widgetConfiguration.daySize).toBe(32)
        expect(widgetConfiguration.dateFormat).toBe('shortWeekday')

        await act(async () => {
            fireEvent.input(textSizeInput, {target: {value: '24'}})
        })

        await waitFor(() => {
            expect(widgetConfiguration.size).toBe(24)
            expect(widgetConfiguration.daySize).toBe(24)
            expect(screen.getByRole('spinbutton', {name: 'Day size'}).max).toBe('24')
            expect(screen.getByRole('spinbutton', {name: 'Day size'}).value).toBe('24')
        })
    })
})
