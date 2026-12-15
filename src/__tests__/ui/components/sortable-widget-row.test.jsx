/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: sortable-widget-row.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-03
 * Last modified: 2026-12-15
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { SortableWidgetRow } from '@Components/MainUI/widgets/ordering/SortableWidgetRow'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button {...props}>{children}</button>,
    WaCard: ({children, ...props}) => <div {...props}>{children}</div>,
    WaIcon: props => <span {...props} />,
    WaTooltip: ({children, for: targetId, placement}) => {
        if (targetId?.startsWith('sortable-widget-name-')) {
            return <span data-testid="widget-name-tooltip" data-tooltip-for={targetId} data-placement={placement}>{children}</span>
        }

        if (targetId?.startsWith('sortable-widget-action-visibility-')) {
            return <span data-testid="widget-visibility-tooltip" data-tooltip-for={targetId} data-placement={placement}>{children}</span>
        }

        if (targetId?.startsWith('sortable-widget-action-')) {
            return <span data-testid="widget-action-tooltip" data-tooltip-for={targetId} data-placement={placement}>{children}</span>
        }

        return null
    },
}))

describe('SortableWidgetRow', () => {
    beforeEach(() => {
        globalThis.lgs = {
            gutter: {xs: 12},
            settings: {
                widgets: {
                    'test-widget': proxy({
                        icon: 'square',
                        name: 'Test widget',
                        configuration: {
                            default: {},
                            user: {},
                            elements: {},
                        },
                    }),
                },
            },
        }

        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(() => ({})),
                    getWidgetConfig: vi.fn(() => ({})),
                    getMoveable: vi.fn(() => null),
                    toCenter: vi.fn(),
                    removeWidget: vi.fn(),
                    editWidget: vi.fn(),
                    toggleWidgetVisibility: vi.fn(),
                },
            },
        }
        globalThis.lgs.stores = {
            ui: proxy({
                widget: {
                    list: new Map(),
                    current: {id: null},
                },
            }),
        }
    })

    afterEach(() => {
        cleanup()
        vi.useRealTimers()
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('opens the widget editor stacked from the edit action', () => {
        render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget'}} />)

        fireEvent.click(screen.getByLabelText('Edit'))

        expect(__.ui.widgetManager.editWidget).toHaveBeenCalledWith('test-widget#1', {stacked: true})
    })

    it('selects widgets that are present in the scene', () => {
        vi.useFakeTimers()
        const {container} = render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget'}} />)

        fireEvent.click(container.querySelector('.widget-ordering-row'))
        vi.runOnlyPendingTimers()

        expect(lgs.stores.ui.widget.current.id).toBe('test-widget#1')
    })

    it('marks the selected widget row with the shared outline class', () => {
        const {container} = render(
            <SortableWidgetRow
                widget={{id: 'test-widget#1', type: 'test-widget'}}
                selected
            />,
        )

        expect(container.querySelector('.widget-ordering-row').classList.contains('lgs--card-selected')).toBe(true)
    })

    it('activates a disabled timeline row before selecting its scene widget', () => {
        vi.useFakeTimers()
        const activateDisabledWidget = vi.fn(() => true)
        const {container} = render(
            <SortableWidgetRow
                widget={{id: 'test-widget#1', type: 'test-widget', enabled: false}}
                onActivateDisabledWidget={activateDisabledWidget}
            />,
        )

        fireEvent.click(container.querySelector('.widget-row-disabled'))
        vi.runOnlyPendingTimers()

        expect(activateDisabledWidget).toHaveBeenCalledWith('test-widget#1')
        expect(lgs.stores.ui.widget.current.id).toBe('test-widget#1')
    })

    it('checks scene presence again when selecting a row', () => {
        const {container} = render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget'}} />)
        __.ui.widgetManager.getElementById.mockReturnValue(null)

        fireEvent.click(container.querySelector('.widget-ordering-row'))

        expect(lgs.stores.ui.widget.current.id).toBeNull()
    })

    it('shows the full widget name in a tooltip when the row label is shortened', () => {
        const fullName = 'Journey statistics widget with a longer name'
        lgs.settings.widgets['test-widget'].name = fullName

        const view = render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget'}}/>)
        const label = view.container.querySelector('.sortable-widget-info')
        const tooltip = screen.getByTestId('widget-name-tooltip')

        expect(label.textContent).toBe(`${fullName.slice(0, 25)}...`)
        expect(tooltip.textContent).toBe(fullName)
        expect(tooltip.dataset.tooltipFor).toBe(label.id)
        expect(tooltip.dataset.placement).toBe('top')
    })

    it.each([
        {visible: true, label: 'Hide widget'},
        {visible: false, label: 'Show widget'},
    ])('shows the $label tooltip for the visibility action', ({visible, label}) => {
        render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget', canHide: true, visible}} />)

        const action = screen.getByLabelText(label)
        const tooltip = screen.getByTestId('widget-visibility-tooltip')

        expect(tooltip.textContent).toBe(label)
        expect(tooltip.dataset.tooltipFor).toBe(action.closest('.widget-ordering-action').id)
        expect(tooltip.dataset.placement).toBe('top')
    })

    it('does not render a visibility toggle for a non-hideable widget', () => {
        render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget', canHide: false, visible: true}} />)

        expect(screen.queryByLabelText('Hide widget')).toBeNull()
        expect(screen.queryByLabelText('Show widget')).toBeNull()
    })

    it('toggles visibility through the shared widget manager action', () => {
        render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget', canHide: true, visible: true}} />)

        fireEvent.click(screen.getByLabelText('Hide widget'))

        expect(__.ui.widgetManager.toggleWidgetVisibility).toHaveBeenCalledWith('test-widget#1', false)
    })

    it('disables absent widgets, prevents selection and explains each unavailable action', () => {
        __.ui.widgetManager.getElementById.mockReturnValue(null)
        const {container} = render(
            <SortableWidgetRow widget={{
                id: 'test-widget#1',
                type: 'test-widget',
                canHide: true,
                canRemove: true,
                visible: true,
            }}/>,
        )

        const row = container.querySelector('.widget-row-disabled')
        fireEvent.click(row)
        const actionTooltips = [
            ...screen.getAllByTestId('widget-action-tooltip'),
            ...screen.getAllByTestId('widget-visibility-tooltip'),
        ]

        expect(lgs.stores.ui.widget.current.id).toBeNull()
        expect(screen.getAllByRole('button').every(button => button.disabled)).toBe(true)
        expect(actionTooltips).toHaveLength(4)
        expect(actionTooltips.every(tooltip => (
            tooltip.textContent.includes('unavailable: Widget is not present in the scene')
        ))).toBe(true)

        fireEvent.click(screen.getByLabelText('Edit'))
        fireEvent.click(screen.getByLabelText('Remove'))
        fireEvent.click(screen.getByLabelText('Hide widget'))

        expect(__.ui.widgetManager.editWidget).not.toHaveBeenCalled()
        expect(__.ui.widgetManager.removeWidget).not.toHaveBeenCalled()
        expect(__.ui.widgetManager.toggleWidgetVisibility).not.toHaveBeenCalled()
    })
})
