/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-timeline-widget-instances.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-15
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {
    cloneReplayTimelineWidgetInstance,
    prepareReplayTimelineWidgetClone,
} from '@Components/MainUI/video/replayTimelineWidgetInstances'
import {describe, expect, it, vi} from 'vitest'

describe('Replay timeline widget instances', () => {
    it('clones per-instance settings and position before registering the new widget', async () => {
        const sourceWidgetId = 'text-widget#source'
        const widgetSettings = {
            'text-widget': {
                configuration: {
                    elements: {
                        [sourceWidgetId]: {text: {content: 'Opening title'}},
                    },
                },
            },
        }
        const sourceEntry = {
            group: 'journey-widgets',
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            visible: false,
            zIndex: 4200,
        }
        const renderer = {
            canRenderWidget: vi.fn(() => ({canRender: true, widgetId: 'text-widget#clone'})),
            renderWidget: vi.fn(async (_group, widgetId) => widgetId),
        }
        let resolvePositionSave
        const positionSave = new Promise(resolve => {
            resolvePositionSave = resolve
        })
        const widgetManager = {
            getWidgetConfig: vi.fn(() => ({left: 100, top: 50, persist: true})),
            saveWidgetPosition: vi.fn(() => positionSave),
        }

        const request = prepareReplayTimelineWidgetClone({
            sourceWidgetId,
            sourceEntry,
            group: 'journey-widgets',
            renderer,
        })
        const clonePromise = cloneReplayTimelineWidgetInstance({
            request,
            widgetSettings,
            widgetManager,
            renderer,
        })
        expect(renderer.renderWidget).not.toHaveBeenCalled()
        resolvePositionSave()
        const cloned = await clonePromise

        expect(cloned).toBe(true)
        expect(renderer.renderWidget).toHaveBeenCalled()
        expect(widgetSettings['text-widget'].configuration.elements['text-widget#clone'])
            .toEqual({text: {content: 'Opening title'}})
        expect(widgetSettings['text-widget'].configuration.elements['text-widget#clone'])
            .not.toBe(widgetSettings['text-widget'].configuration.elements[sourceWidgetId])
        expect(widgetManager.saveWidgetPosition).toHaveBeenCalledWith(
            'text-widget#clone',
            {left: 100, top: 50, persist: true},
        )
        expect(renderer.renderWidget).toHaveBeenCalledWith('journey-widgets', 'text-widget#clone', {
            visible: false,
            zIndex: 4200,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: 'expert',
            forceRefresh: true,
        })
    })

    it('does not prepare a clone when the widget manager rejects another instance', () => {
        const renderer = {
            canRenderWidget: vi.fn(() => ({canRender: false, widgetId: null})),
        }

        expect(prepareReplayTimelineWidgetClone({
            sourceWidgetId: 'text-widget#source',
            sourceEntry: {widgetsBoard: VIDEO_WIDGETS_BOARD, replayMode: 'expert'},
            group: 'journey-widgets',
            renderer,
        })).toBeNull()
    })
})
