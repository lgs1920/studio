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
 * Last modified: 2026-12-15
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WidgetsOrderingPanelContent} from '@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent'
import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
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
                        current: {id: null},
                        list: new Map([[widgetId, {
                            visible: true,
                            widgetsBoard: VIDEO_WIDGETS_BOARD,
                            zIndex: 4000,
                        }]]),
                    },
                }),
                replay: proxy({
                    recordingSync: false,
                    timeline: {currentTimeMillis: 0},
                    preparationTimeline: null,
                }),
            },
        }
        globalThis.__ = {
            ui: {
                widgetCache: {get: vi.fn(() => ({zIndex: 4000}))},
                widgetManager: {
                    canRemoveWidget: vi.fn((id, {expertReplay} = {}) => id === widgetId && expertReplay === true),
                    getElementById: vi.fn(() => document.createElement('div')),
                    getMoveable: vi.fn(() => null),
                    getWidgetConfig: vi.fn(() => ({canHide: false, contextMenu: {canRemove: false}})),
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        vi.useRealTimers()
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

    it('disables widgets outside their active timeline range and enables them when the playhead enters it', async () => {
        lgs.stores.ui.video.replayExpertEditorActive = true
        lgs.stores.replay.recordingSync = true
        const tracks = [{
            id: widgetId,
            widgetId,
            clips: [{
                id: 'journey-stats-active-range',
                widgetId,
                start: 2,
                end: 4,
                visible: true,
                enabled: true,
            }],
        }]
        lgs.stores.replay.timeline.currentTimeMillis = 1_000
        lgs.stores.replay.preparationTimeline = {
            widgetManifest: [widgetId],
            timeline: {durationMillis: 5_000, currentTimeMillis: 1_000},
            tracks,
        }

        const {container} = render(
            <WidgetsOrderingPanelContent widgetsBoard={VIDEO_WIDGETS_BOARD} timelineTracks={tracks}/>,
        )
        let row = container.querySelector(`[data-widget-id="${widgetId}"]`)

        expect(row.classList.contains('widget-row-disabled')).toBe(true)
        expect([...row.querySelectorAll('button')].every(button => button.disabled)).toBe(true)
        expect(row.textContent).toContain('outside its active time range')

        await act(async () => {
            lgs.stores.replay.timeline.currentTimeMillis = 3_000
        })

        row = container.querySelector(`[data-widget-id="${widgetId}"]`)
        expect(row.classList.contains('widget-row-disabled')).toBe(false)
        expect([...row.querySelectorAll('button')].every(button => !button.disabled)).toBe(true)
    })

    it.each([
        ['a hidden track', {visible: false}, {}],
        ['a masked clip', {}, {visible: false}],
        ['a disabled clip', {}, {enabled: false}],
    ])('disables a widget when %s even at an active timeline time', (_, trackOverrides, clipOverrides) => {
        lgs.stores.ui.video.replayExpertEditorActive = true
        lgs.stores.replay.recordingSync = true
        lgs.stores.replay.timeline.currentTimeMillis = 2_000
        const tracks = [{
            id: widgetId,
            widgetId,
            ...trackOverrides,
            clips: [{
                id: 'journey-stats-active-range',
                widgetId,
                start: 0,
                end: 5,
                visible: true,
                enabled: true,
                ...clipOverrides,
            }],
        }]
        lgs.stores.replay.preparationTimeline = {
            widgetManifest: [widgetId],
            timeline: {durationMillis: 5_000, currentTimeMillis: 2_000},
            tracks,
        }

        const {container} = render(
            <WidgetsOrderingPanelContent widgetsBoard={VIDEO_WIDGETS_BOARD} timelineTracks={tracks}/>,
        )
        const row = container.querySelector(`[data-widget-id="${widgetId}"]`)

        expect(row.classList.contains('widget-row-disabled')).toBe(true)
        expect([...row.querySelectorAll('button')].every(button => button.disabled)).toBe(true)
    })

    it('does not select a widget in the scene when its timeline clip is disabled', async () => {
        lgs.stores.ui.video.replayExpertEditorActive = true
        lgs.stores.replay.recordingSync = true
        const tracks = [{
            id: widgetId,
            widgetId,
            clips: [{id: 'disabled-clip', widgetId, start: 0, end: 5, enabled: false}],
        }]
        lgs.stores.replay.preparationTimeline = {
            widgetManifest: [widgetId],
            timeline: {durationMillis: 5_000, currentTimeMillis: 2_000},
            tracks,
        }
        lgs.stores.replay.timeline.currentTimeMillis = 2_000
        const activateDisabledWidget = vi.fn(() => false)
        const {container} = render(
            <WidgetsOrderingPanelContent
                widgetsBoard={VIDEO_WIDGETS_BOARD}
                timelineTracks={tracks}
                onActivateDisabledWidget={activateDisabledWidget}
            />,
        )

        await act(async () => {
            fireEvent.click(container.querySelector(`[data-widget-id="${widgetId}"]`))
        })

        expect(activateDisabledWidget).toHaveBeenCalledWith(widgetId)
        expect(lgs.stores.ui.widget.current.id).toBe(null)
    })

    it('restores disabled Expert rows on click and reflects scene selection with an outline', async () => {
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
        const activateDisabledWidget = vi.fn(() => true)

        const {container} = render(
            <WidgetsOrderingPanelContent
                widgetsBoard={VIDEO_WIDGETS_BOARD}
                timelineTracks={[{id: widgetId}]}
                onActivateDisabledWidget={activateDisabledWidget}
            />,
        )
        const rows = [...container.querySelectorAll('.widget-ordering-child')]
        const enabledRow = rows.find(row => row.textContent.includes('Journey stats'))
        const disabledRow = rows.find(row => row.textContent.includes('Dynamic Time'))

        expect(enabledRow.classList.contains('widget-row-disabled')).toBe(false)
        expect(disabledRow.classList.contains('widget-row-disabled')).toBe(true)
        expect(disabledRow.classList.contains('widget-row-restorable')).toBe(true)
        expect([...disabledRow.querySelectorAll('button')].every(button => button.disabled)).toBe(true)
        expect(disabledRow.textContent).toContain('Widget is not present in the Expert timeline')

        vi.useFakeTimers()
        await act(async () => {
            fireEvent.click(disabledRow)
            vi.runOnlyPendingTimers()
            await Promise.resolve()
        })
        expect(activateDisabledWidget).toHaveBeenCalledWith(dynamicWidgetId)
        expect(lgs.stores.ui.widget.current.id).toBe(dynamicWidgetId)
        const selectedDisabledRow = [...container.querySelectorAll('.widget-ordering-child')]
            .find(row => row.textContent.includes('Dynamic Time'))
        expect(selectedDisabledRow.classList.value).toContain('lgs--card-selected')

        await act(async () => {
            fireEvent.click(enabledRow)
            vi.runOnlyPendingTimers()
            await Promise.resolve()
        })
        expect(lgs.stores.ui.widget.current.id).toBe(widgetId)
        const selectedEnabledRow = [...container.querySelectorAll('.widget-ordering-child')]
            .find(row => row.textContent.includes('Journey stats'))
        expect(selectedEnabledRow.classList.contains('lgs--card-selected')).toBe(true)
        expect(selectedDisabledRow.classList.contains('lgs--card-selected')).toBe(false)

        const dynamicTimeRow = container.querySelector(`[data-widget-id="${dynamicWidgetId}"]`)
        const scrollSelectedRow = vi.fn()
        dynamicTimeRow.scrollIntoView = scrollSelectedRow
        await act(async () => {
            lgs.stores.ui.widget.current = {id: dynamicWidgetId}
        })

        expect(container.querySelector('.widget-row-disabled').classList.contains('lgs--card-selected')).toBe(true)
        expect(scrollSelectedRow).toHaveBeenCalledWith({block: 'nearest'})
        expect([...container.querySelectorAll('.widget-ordering-child')]
            .find(row => row.textContent.includes('Journey stats'))
            .classList.contains('lgs--card-selected')).toBe(false)
    })
})
