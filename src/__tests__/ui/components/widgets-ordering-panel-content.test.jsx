/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgets-ordering-panel-content.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WidgetsOrderingPanelContent} from '@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent'
import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {act, cleanup, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

vi.mock('@Components/MainUI/LGSScrollbars', async () => {
    const React = await import('react')
    return {
        LGSScrollbars: React.forwardRef(({children}, ref) => (
            <div ref={ref} data-testid="ordering-panel-scrollbar">{children}</div>
        )),
    }
})

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button {...props}>{children}</button>,
    WaCard: ({children, ...props}) => <div {...props}>{children}</div>,
    WaDivider: () => <hr/>,
    WaIcon: props => <span {...props}/>,
    WaTooltip: ({children}) => <span>{children}</span>,
}))

vi.mock('sortablejs', () => {
    class SortableStub {
        /** Create the minimal sortable instance used by this test. */
        constructor() {
            this.destroy = vi.fn()
            this.toArray = vi.fn(() => [])
        }
    }
    return {default: SortableStub}
})

const widgetId = 'journey-stats-widget#expert'
const widgetType = widgetId.split('#')[0]

describe('WidgetsOrderingPanelContent', () => {
    beforeEach(() => {
        globalThis.lgs = {
            gutter: {xs: 8},
            settings: {
                widgets: {
                    [widgetType]: proxy({
                        name: 'Journey stats',
                        icon: 'chart-tree-map',
                        configuration: {default: {}, user: {}, elements: {}},
                    }),
                },
            },
            stores: {
                ui: proxy({
                    video: {replayExpertEditorActive: false},
                    widget: {
                        list: new Map([[widgetId, {
                            visible: true,
                            widgetsBoard: VIDEO_WIDGETS_BOARD,
                            zIndex: 4000,
                        }]]),
                    },
                }),
            },
        }
        globalThis.__ = {
            ui: {
                widgetCache: {get: vi.fn(() => ({zIndex: 4000}))},
                widgetManager: {
                    canRemoveWidget: vi.fn((id, {expertReplay} = {}) => id === widgetId && expertReplay === true),
                    getElementById: vi.fn(() => document.createElement('div')),
                    getWidgetConfig: vi.fn(() => ({canHide: false, contextMenu: {canRemove: false}})),
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        globalThis.lgs = undefined
        globalThis.__ = undefined
    })

    it('updates removable widgets when the Expert editor opens and closes', async () => {
        render(<WidgetsOrderingPanelContent widgetsBoard={VIDEO_WIDGETS_BOARD}/>)

        expect(screen.queryByRole('button', {name: 'Remove'})).toBeNull()

        await act(async () => {
            lgs.stores.ui.video.replayExpertEditorActive = true
        })

        expect(await screen.findByRole('button', {name: 'Remove'})).toBeTruthy()
        expect(__.ui.widgetManager.canRemoveWidget).toHaveBeenLastCalledWith(widgetId, {expertReplay: true})

        await act(async () => {
            lgs.stores.ui.video.replayExpertEditorActive = false
        })

        expect(screen.queryByRole('button', {name: 'Remove'})).toBeNull()
    })

    it('uses the parent panel scrollbar when requested', () => {
        render(<WidgetsOrderingPanelContent widgetsBoard={VIDEO_WIDGETS_BOARD} externalScrollbar/>)

        expect(screen.queryByTestId('ordering-panel-scrollbar')).toBeNull()
        expect(document.querySelector('.widget-ordering-panel-external-scroll')).not.toBeNull()
    })

    it('follows Expert timeline track order without enabling widget sorting', () => {
        const dynamicWidgetId = 'dynamic-time-widget#expert'
        lgs.settings.widgets['dynamic-time-widget'] = proxy({
            name: 'Dynamic Time',
            icon: 'clock',
            configuration: {default: {}, user: {}, elements: {}},
        })
        lgs.stores.ui.widget.list.set(dynamicWidgetId, {
            visible: true,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            zIndex: 4500,
        })
        lgs.stores.ui.video.replayExpertEditorActive = true

        const {container} = render(
            <WidgetsOrderingPanelContent
                widgetsBoard={VIDEO_WIDGETS_BOARD}
                timelineTracks={[{id: widgetId}, {id: dynamicWidgetId}]}
            />,
        )

        expect([...container.querySelectorAll('.sortable-widget-info')].map(element => element.textContent)).toEqual([
            'Journey stats',
            'Dynamic Time',
        ])
        expect(container.querySelectorAll('.widget-ordering-row')).toHaveLength(0)
    })
})
