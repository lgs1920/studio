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
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertWidgetAddDropdown} from '@Components/MainUI/widgets/ReplayExpertWidgetAddDropdown'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {act, cleanup, render, screen, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'

const widgetRendererMock = vi.hoisted(() => ({
    theGroups: vi.fn(() => new Map()),
    canRenderWidget: vi.fn(() => ({canRender: true})),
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
    WaDropdownItem: ({children, ...props}) => <button type="button" {...props}>{children}</button>,
    WaIcon: ({name, ...props}) => <span data-icon={name} {...props}/>,
}))

describe('ReplayExpertWidgetAddDropdown', () => {
    beforeEach(() => {
        widgetRendererMock.theGroups.mockReset().mockReturnValue(new Map())
        widgetRendererMock.canRenderWidget.mockReset().mockReturnValue({canRender: true})
        globalThis.lgs = {
            stores: {
                main: proxy({theJourney: null}),
                replay: proxy({recordingSync: false}),
                ui: {widget: proxy({list: proxyMap(), cache: proxyMap()})},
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

    it('re-enables an Expert widget after its cached instance is removed', async () => {
        widgetRendererMock.theGroups.mockReturnValue(new Map([
            ['journey-widgets', {
                widgets: new Map([
                    ['text-widget', {name: 'Text', icon: 'font', max: 1}],
                ]),
            }],
        ]))
        const widgetId = 'text-widget#deleted-clip'
        lgs.stores.ui.widget.cache.set(widgetId, {
            widgetsBoard: 'video-crop-zone',
            replayMode: 'expert',
        })
        lgs.stores.ui.widget.list.set(widgetId, {
            widgetsBoard: 'video-crop-zone',
            replayMode: 'expert',
        })

        render(<ReplayExpertWidgetAddDropdown groups={['journey-widgets']}/>)
        const option = screen.getByRole('button', {name: 'Text'})

        expect(option.disabled).toBe(true)

        await act(async () => {
            lgs.stores.ui.widget.cache.delete(widgetId)
            lgs.stores.ui.widget.list.delete(widgetId)
            await Promise.resolve()
        })

        await waitFor(() => expect(screen.getByRole('button', {name: 'Text'}).disabled).toBe(false))
    })
})
