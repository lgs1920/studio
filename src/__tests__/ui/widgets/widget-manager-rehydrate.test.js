/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-manager-rehydrate.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-25
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CREDITS_WIDGET, LOGO_WIDGET, VIDEO_WIDGETS_BOARD, WIDGET_REMOVED_EVENT } from '@Core/constants'
import { WidgetDynamicRenderer } from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'

vi.mock('@Utils/UIToast', () => ({
    UIToast: {
        error:   vi.fn(),
        warning: vi.fn(),
    },
}))

import { WidgetManager } from '@Core/ui/widget-manager/WidgetManager'

describe('WidgetManager video widget rehydration', () => {
    let manager
    let board
    let widget
    let config
    let widgetCache

    beforeEach(() => {
        board = document.createElement('div')
        board.getBoundingClientRect = vi.fn(() => ({
            left: 0,
            top: 0,
            width: 600,
            height: 400,
            right: 600,
            bottom: 400,
        }))
        document.body.appendChild(board)

        widget = document.createElement('div')
        widget.setAttribute('data-widget-id', 'credits-widget#video')
        document.body.appendChild(widget)

        config = {
            id:          'credits-widget#video',
            canHide:     true,
            dimensions:  {width: 200, height: 100},
            element:     null,
            isCropper:   false,
            position:    {left: 0, top: 0},
            scale:       {x: 1, y: 1},
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        }

        globalThis.lgs = {
            gutter: {
                xs: 5,
            },
            stores: {
                replay: {},
                ui: {
                    video: {
                        replayExpertEditorActive: false,
                    },
                    widget: {
                        list: new Map([[config.id, {widgetsBoard: VIDEO_WIDGETS_BOARD}]]),
                    },
                },
            },
            settings: {ui: {replay: {userMode: 'expert'}}},
        }
        widgetCache = {mount: vi.fn()}
        globalThis.__ = {ui: {widgetCache}}
        manager = new WidgetManager()
        manager.resolveWidgetsBoardReferenceContainer = vi.fn(() => board)
        manager.getWidgetConfig = vi.fn(() => config)
        manager.getElementById = vi.fn(() => widget)
        manager.getWidgetPosition = vi.fn(async () => ({
            leftRatio: 50,
            topRatio: 50,
            width:      200,
            height:     100,
            scale:      {x: 1.65, y: 1.65},
        }))
        manager.getMoveable = vi.fn(() => ({current: {updateRect: vi.fn()}}))
        manager.setScale = vi.fn()
        manager.repositionWidgetsForBoard = vi.fn()
    })

    it('ignores a saved position returned after the capture board was replaced', async () => {
        const pending = manager.rehydrateWidgetsByBoard(VIDEO_WIDGETS_BOARD)
        manager.resolveWidgetsBoardReferenceContainer.mockReturnValue(document.createElement('div'))
        expect(await pending).toBe(0)
        expect(widgetCache.mount).not.toHaveBeenCalled()
        expect(config.element).toBeNull()
    })

    it('restores the persisted scale instead of falling back to the initial dimensions', async () => {
        await manager.rehydrateWidgetsByBoard(VIDEO_WIDGETS_BOARD)

        expect(config.dimensions).toEqual({width: 200, height: 100})
        expect(config.scale).toEqual({x: 1.65, y: 1.65})
        expect(config.element).toBe(widget)
        expect(widget.style.width).toBe('200px')
        expect(widget.style.height).toBe('100px')
        expect(manager.setScale).toHaveBeenCalledWith(widget, 1.65, 1.65)
        expect(widgetCache.mount).toHaveBeenCalledWith(config.id)
    })

    it('persists a top-to-bottom video widget order as descending z-index values', async () => {
        const topWidget = 'dynamic-stats-widget'
        const bottomWidget = 'journey-stats-widget'
        lgs.stores.ui.widget.list = new Map([
            [topWidget, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex: 4000}],
            [bottomWidget, {widgetsBoard: VIDEO_WIDGETS_BOARD, zIndex: 4001}],
        ])
        manager.getWidgetPosition = vi.fn(async () => ({left: 0, top: 0, width: 100, height: 50}))
        manager.saveWidgetPosition = vi.fn(async () => undefined)

        await manager.reorderWidgets([bottomWidget, topWidget])

        expect(lgs.stores.ui.widget.list.get(bottomWidget).zIndex).toBe(4001)
        expect(lgs.stores.ui.widget.list.get(topWidget).zIndex).toBe(4000)
        expect(manager.saveWidgetPosition).toHaveBeenCalledTimes(2)
    })

    it('toggles user visibility without changing video board isolation classes', () => {
        const widgetId = config.id

        expect(manager.toggleWidgetVisibility(widgetId)).toBe(false)
        expect(lgs.stores.ui.widget.list.get(widgetId).visible).toBe(false)
        expect(widget.classList.contains('lgs-widget-user-hidden')).toBe(true)
        expect(widget.classList.contains('lgs-widget-hidden')).toBe(false)

        expect(manager.toggleWidgetVisibility(widgetId)).toBe(true)
        expect(lgs.stores.ui.widget.list.get(widgetId).visible).toBe(true)
        expect(widget.classList.contains('lgs-widget-user-hidden')).toBe(false)
    })

    it('permanently removes optional Expert video content despite its default removal capability', async () => {
        const widgetId = 'journey-stats-widget#expert'
        const widgetType = widgetId.split('#')[0]
        const elements = {[widgetId]: {text: {content: 'Distance'}}}
        const onRemove = vi.fn()
        config.id = widgetId
        config.contextMenu = {canRemove: false}
        config.onRemove = onRemove
        manager.getWidgetConfig = vi.fn(() => config)
        manager.getElementById = vi.fn(() => widget)
        manager.disposeElement = vi.fn(async () => undefined)
        lgs.stores.ui.video.replayExpertEditorActive = true
        const widgetGroup = 'group#expert'
        const groupMemberId = 'dynamic-time-widget#expert'
        lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD, widgetGroup})
        lgs.stores.ui.widget.list.set(groupMemberId, {widgetsBoard: VIDEO_WIDGETS_BOARD, widgetGroup})
        lgs.settings = {
            widgets: {
                [widgetType]: {configuration: {elements}},
            },
        }

        const destroyWidget = vi.spyOn(WidgetDynamicRenderer.instance, 'destroyWidget').mockImplementation(() => undefined)
        const widgetRemoved = vi.fn()
        window.addEventListener(WIDGET_REMOVED_EVENT, widgetRemoved)
        try {
            expect(manager.canRemoveWidget(widgetId)).toBe(true)
            await expect(manager.removeWidget(widgetId)).resolves.toBe(true)

            expect(elements).not.toHaveProperty(widgetId)
            expect(manager.disposeElement).toHaveBeenCalledWith(widget)
            expect(destroyWidget).toHaveBeenCalledWith(widgetId)
            expect(onRemove).toHaveBeenCalledOnce()
            expect(widgetRemoved).toHaveBeenCalledOnce()
            expect(widgetRemoved.mock.calls[0][0].detail).toEqual({
                widgetId,
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                expertReplay: true,
                widgetGroup,
                widgetGroupWidgetIds: [groupMemberId],
            })
        }
        finally {
            window.removeEventListener(WIDGET_REMOVED_EVENT, widgetRemoved)
            destroyWidget.mockRestore()
        }
    })

    it.each([CREDITS_WIDGET, LOGO_WIDGET])('keeps the required %s overlay protected in Expert', widgetType => {
        const widgetId = `${widgetType}#video`
        config.id = widgetId
        config.widgetsBoard = VIDEO_WIDGETS_BOARD
        config.contextMenu = {canRemove: true}
        manager.getWidgetConfig = vi.fn(() => config)
        manager.getElementById = vi.fn(() => widget)
        lgs.stores.ui.video.replayExpertEditorActive = true
        lgs.stores.ui.widget.list.set(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD})

        expect(manager.canRemoveWidget(widgetId)).toBe(false)
    })

    it('keeps the Basic removal capability settings unchanged', () => {
        const optionalId = 'journey-stats-widget#basic-replay#stats'
        config.id = optionalId
        config.widgetsBoard = VIDEO_WIDGETS_BOARD
        config.contextMenu = {canRemove: false}
        lgs.stores.ui.video.replayExpertEditorActive = false
        lgs.settings.ui.replay.userMode = 'basic'
        lgs.stores.ui.widget.list.set(optionalId, {widgetsBoard: VIDEO_WIDGETS_BOARD})

        expect(manager.canRemoveWidget(optionalId)).toBe(false)

        config.contextMenu.canRemove = true

        expect(manager.canRemoveWidget(optionalId)).toBe(true)
    })

    it('does not expose Expert widget management from Basic Replay', async () => {
        const expertId = 'journey-stats-widget#expert-replay#stats'
        config.id = expertId
        config.widgetsBoard = VIDEO_WIDGETS_BOARD
        config.widgetGroup = null
        config.contextMenu = {canRemove: true}
        lgs.stores.ui.video.replayExpertEditorActive = false
        lgs.settings.ui.replay.userMode = 'basic'
        lgs.stores.ui.widget.list.set(expertId, {widgetsBoard: VIDEO_WIDGETS_BOARD, replayMode: 'expert'})
        const setConfig = vi.spyOn(manager, 'setConfig')

        expect(manager.isWidgetManagedInActiveReplayMode(expertId)).toBe(false)
        expect(manager.canRemoveWidget(expertId)).toBe(false)
        expect(manager.setConfig(expertId, {...config, locked: true})).toBe(false)
        expect(setConfig).toHaveBeenCalledOnce()
        setConfig.mockClear()
        await manager.updateWidgetGroups(new Map([[expertId, 'basic-track']]))

        expect(config.widgetGroup).toBeNull()
        expect(config.locked).toBeUndefined()
        expect(lgs.stores.ui.widget.list.get(expertId).widgetGroup).toBeUndefined()
        expect(setConfig).not.toHaveBeenCalled()
    })

    it('updates widget group membership in runtime state and persistence', async () => {
        const widgetId = config.id
        const position = {left: 0, top: 0, width: 100, height: 50}
        manager.getWidgetPosition = vi.fn(async () => position)
        manager.saveWidgetPosition = vi.fn(async () => undefined)

        await manager.updateWidgetGroups(new Map([[widgetId, 'widget-group#one']]))

        expect(config.widgetGroup).toBe('widget-group#one')
        expect(lgs.stores.ui.widget.list.get(widgetId).widgetGroup).toBe('widget-group#one')
        expect(manager.saveWidgetPosition).toHaveBeenCalledWith(
            widgetId,
            {...position, widgetGroup: 'widget-group#one'},
            false,
        )
    })
})
