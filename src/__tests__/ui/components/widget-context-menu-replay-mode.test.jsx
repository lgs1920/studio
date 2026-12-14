// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-context-menu-replay-mode.test.jsx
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

import {cleanup, render} from '@testing-library/react'
import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {WidgetContextMenuItems} from '@Components/MainUI/widgets/WidgetContextMenu'

describe('WidgetContextMenu Replay mode ownership', () => {
    const widgetId = 'text-widget#expert-replay#title'

    beforeEach(() => {
        const element = document.createElement('div')
        const config = {
            canHide: true,
            canLock: true,
            canReduce: true,
            contextMenu: {canRemove: true, canLock: true, canPosition: true},
            id: widgetId,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        }
        globalThis.lgs = {
            stores: {
                ui: {
                    drawers: proxy({open: null, entity: null}),
                    video: proxy({replayExpertEditorActive: false}),
                    widget: proxy({
                        current: {id: null},
                        docked: {id: null},
                        undocked: {id: null},
                        list: proxyMap([[widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD}]]),
                    }),
                },
            },
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    canRemoveWidget: vi.fn(() => true),
                    getElementById: vi.fn(() => element),
                    getWidgetConfig: vi.fn(() => config),
                    hasCapabilities: vi.fn(() => true),
                    isWidgetManagedInActiveReplayMode: vi.fn(() => false),
                },
            },
        }
    })

    afterEach(() => {
        cleanup()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('does not expose context actions for an Expert instance while Basic Replay is active', () => {
        const {container} = render(<WidgetContextMenuItems targetId={widgetId}/>)

        expect(container.firstChild).toBeNull()
        expect(__.ui.widgetManager.isWidgetManagedInActiveReplayMode).toHaveBeenCalledWith(widgetId)
    })
})
