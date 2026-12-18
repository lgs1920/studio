// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-manager-clone.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-18
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {LGS_VISUAL_WIDGET, SCENE_WIDGETS_BOARD, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {WidgetManager} from '@Core/ui/widget-manager/WidgetManager'
import {WidgetDynamicRenderer} from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'

describe('WidgetManager cloning', () => {
    let manager
    let renderer
    let sourceId
    let cloneId
    let sourceConfig
    let sourceEntry
    let widgetSettings
    let originalLgs
    let originalContext
    let positionData
    let board

    beforeEach(() => {
        originalLgs = globalThis.lgs
        originalContext = globalThis.__
        sourceId = 'text-widget#source'
        cloneId = 'text-widget#clone'
        sourceConfig = {
            contextMenu: {canClone: true},
            group: 'scene-widgets',
            id: sourceId,
            mandatory: false,
            persist: true,
            widgetsBoard: SCENE_WIDGETS_BOARD,
        }
        sourceEntry = {
            group: 'scene-widgets',
            mounted: true,
            visible: true,
            widgetGroup: 'source-group',
            widgetsBoard: SCENE_WIDGETS_BOARD,
            zIndex: 4000,
        }
        widgetSettings = {
            configuration: {
                elements: {
                    [sourceId]: {text: {content: 'Source label'}},
                },
            },
        }
        positionData = {
            id: sourceId,
            group: 'scene-widgets',
            widgetsBoard: SCENE_WIDGETS_BOARD,
            leftRatio: 40,
            topRatio: 45,
            width: 120,
            height: 80,
            scale: {x: 1, y: 1},
            rotate: 0,
            zIndex: 4000,
        }
        board = {
            getBoundingClientRect: vi.fn(() => ({width: 800, height: 600})),
        }
        globalThis.lgs = {
            gutter: {xs: 5},
            settings: {
                widgets: {'text-widget': widgetSettings},
                ui: {replay: {userMode: 'expert'}},
            },
            stores: {
                ui: {
                    video: {replayExpertEditorActive: false},
                    widget: {
                        list: new Map([[sourceId, sourceEntry]]),
                    },
                },
            },
        }
        globalThis.__ = {
            widgets: new Map([[
                'scene-widgets',
                {widgets: new Map([['text-widget', {max: 10, mandatory: false, type: LGS_VISUAL_WIDGET}]])},
            ]]),
            ui: {
                widgetCache: {get: vi.fn(() => undefined), delete: vi.fn()},
            },
        }

        manager = new WidgetManager()
        renderer = WidgetDynamicRenderer.instance
        vi.spyOn(manager, 'getWidgetConfig').mockReturnValue(sourceConfig)
        vi.spyOn(manager, 'saveWidgetPosition').mockResolvedValue(undefined)
        vi.spyOn(manager, 'getWidgetPosition').mockResolvedValue(positionData)
        vi.spyOn(manager, 'resolveWidgetsBoardReferenceContainer').mockReturnValue(board)
        vi.spyOn(renderer, 'canRenderWidget').mockReturnValue({canRender: true, widgetId: cloneId})
        vi.spyOn(renderer, 'renderWidget').mockResolvedValue(cloneId)
        vi.spyOn(renderer, 'destroyWidget').mockReturnValue(true)
    })

    afterEach(() => {
        vi.restoreAllMocks()
        globalThis.lgs = originalLgs
        globalThis.__ = originalContext
    })

    it('copies instance settings and persisted geometry into a new independent widget', async () => {
        lgs.stores.ui.widget.list.set('arrow-widget#top', {
            widgetsBoard: SCENE_WIDGETS_BOARD,
            zIndex: 4003,
        })

        await expect(manager.cloneWidget(sourceId)).resolves.toBe(true)

        expect(widgetSettings.configuration.elements[cloneId]).toEqual({text: {content: 'Source label'}})
        expect(widgetSettings.configuration.elements[cloneId]).not.toBe(widgetSettings.configuration.elements[sourceId])
        expect(manager.saveWidgetPosition).toHaveBeenCalledWith(sourceId, sourceConfig)
        expect(manager.saveWidgetPosition).toHaveBeenCalledWith(cloneId, expect.objectContaining({
            group: 'scene-widgets',
            widgetGroup: null,
            widgetsBoard: SCENE_WIDGETS_BOARD,
            zIndex: 4004,
            leftRatio: expect.any(Number),
            topRatio: expect.any(Number),
        }), false)
        expect(renderer.renderWidget).toHaveBeenCalledWith('scene-widgets', cloneId, expect.objectContaining({
            widgetsBoard: SCENE_WIDGETS_BOARD,
            widgetGroup: null,
            zIndex: 4004,
            forceRefresh: true,
        }))
        expect(renderer.renderWidget.mock.calls[0][2]).not.toHaveProperty('id')
        expect(renderer.renderWidget.mock.calls[0][2]).not.toHaveProperty('mounted')
    })

    it('rejects cloning when the renderer reports that the instance limit is reached', async () => {
        renderer.canRenderWidget.mockReturnValue({canRender: false, widgetId: null})

        expect(manager.canCloneWidget(sourceId)).toBe(false)
        await expect(manager.cloneWidget(sourceId)).resolves.toBe(false)

        expect(renderer.renderWidget).not.toHaveBeenCalled()
        expect(widgetSettings.configuration.elements).not.toHaveProperty(cloneId)
    })

    it('keeps a Replay clone on the source board and in its owning mode', async () => {
        sourceId = 'dynamic-time-widget#expert-replay#source'
        cloneId = 'dynamic-time-widget#expert-replay#clone'
        sourceConfig = {
            ...sourceConfig,
            group: 'journey-widgets',
            id: sourceId,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        }
        sourceEntry = {
            ...sourceEntry,
            group: 'journey-widgets',
            replayMode: 'expert',
            widgetsBoard: VIDEO_WIDGETS_BOARD,
        }
        lgs.stores.ui.video.replayExpertEditorActive = true
        lgs.stores.ui.widget.list = new Map([[sourceId, sourceEntry]])
        __.widgets = new Map([[
            'journey-widgets',
            {widgets: new Map([['dynamic-time-widget', {max: 20, mandatory: false, type: LGS_VISUAL_WIDGET}]])},
        ]])
        manager.getWidgetConfig.mockReturnValue(sourceConfig)
        renderer.canRenderWidget.mockReturnValue({canRender: true, widgetId: cloneId})

        await expect(manager.cloneWidget(sourceId)).resolves.toBe(true)

        expect(renderer.canRenderWidget).toHaveBeenCalledWith('journey-widgets', 'dynamic-time-widget', {
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
        })
        expect(renderer.renderWidget).toHaveBeenCalledWith('journey-widgets', cloneId, expect.objectContaining({
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
        }))
    })
})
