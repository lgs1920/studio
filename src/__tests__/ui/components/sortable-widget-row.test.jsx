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
 * Last modified: 2026-12-14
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

        if (targetId?.startsWith('sortable-widget-visibility-')) {
            return <span data-testid="widget-visibility-tooltip" data-tooltip-for={targetId} data-placement={placement}>{children}</span>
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
                },
            }),
        }
    })

    afterEach(() => {
        cleanup()
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('opens the widget editor stacked from the edit action', () => {
        render(<SortableWidgetRow widget={{id: 'test-widget#1', type: 'test-widget'}} />)

        fireEvent.click(screen.getByLabelText('Edit'))

        expect(__.ui.widgetManager.editWidget).toHaveBeenCalledWith('test-widget#1', {stacked: true})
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
        expect(tooltip.dataset.tooltipFor).toBe(action.id)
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
})
