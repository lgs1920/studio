/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-widget-add-dropdown.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-14
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertWidgetAddDropdown} from '@Components/MainUI/widgets/ReplayExpertWidgetAddDropdown'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {cleanup, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

const widgetRendererMock = vi.hoisted(() => ({
    theGroups: vi.fn(() => new Map()),
}))

vi.mock('@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender', () => ({
    WidgetDynamicRenderer: {instance: widgetRendererMock},
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, slot, withCaret, appearance, ...props}) => (
        <button
            data-appearance={appearance}
            data-slot={slot}
            data-with-caret={String(withCaret)}
            {...props}
        >
            {children}
        </button>
    ),
    WaDropdown: ({children, className, placement}) => (
        <div className={className} data-placement={placement} data-testid="widget-dropdown">
            {children}
        </div>
    ),
    WaDropdownItem: ({children, ...props}) => <div {...props}>{children}</div>,
    WaIcon: ({name, ...props}) => <span data-icon={name} {...props}/>,
}))

describe('ReplayExpertWidgetAddDropdown', () => {
    beforeEach(() => {
        widgetRendererMock.theGroups.mockClear()
        globalThis.lgs = {
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({recordingSync: false}),
                ui: {widget: proxy({list: new Map(), cache: new Map()})},
            },
        }
    })

    afterEach(() => {
        cleanup()
        globalThis.lgs = undefined
    })

    it('uses the supplied Add action and places its menu to the right', () => {
        render(
            <ReplayExpertWidgetAddDropdown
                groups={[]}
                triggerAction={UI_ACTIONS.addReplayExpertWidget}
                triggerAppearance="filled"
                placement="right-start"
            />,
        )

        const trigger = screen.getByRole('button', {name: 'Add'})
        expect(trigger.querySelector('[data-icon="circle-plus"]')).not.toBeNull()
        expect(trigger.dataset.appearance).toBe('filled')
        expect(screen.getByTestId('widget-dropdown').dataset.placement).toBe('right-start')
    })

    it('keeps the toolbar action and its default menu placement', () => {
        render(<ReplayExpertWidgetAddDropdown groups={[]}/>)

        expect(screen.getByRole('button', {name: 'Widgets'})).not.toBeNull()
        expect(screen.getByTestId('widget-dropdown').dataset.placement).toBe('bottom-end')
    })
})
