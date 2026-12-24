/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-resizable-crop.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-23
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WidgetResizable } from '@Core/ui/widget-manager/WidgetResizable'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('WidgetResizable crop lifecycle', () => {
    afterEach(() => {
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('masks changed crops, publishes live geometry, and keeps the final crop update', async () => {
        const originalRequestAnimationFrame = globalThis.requestAnimationFrame
        let pendingFrame = null
        const cropResizeEvents = []
        /** Collect geometry notifications emitted during an active crop resize. */
        const handleCropResize = event => cropResizeEvents.push(event.detail)
        document.addEventListener('onCropResize', handleCropResize)
        globalThis.requestAnimationFrame = vi.fn(callback => {
            pendingFrame = callback
            return 1
        })

        const target = document.createElement('div')
        Object.assign(target.style, {
            left:   '10px',
            top:    '20px',
            width:  '200px',
            height: '112px',
        })
        const config = {
            id:               'video-crop-zone',
            isCropper:        true,
            persist:          true,
            resizeFromCenter: true,
            cropDimensions:   {left: 10, top: 20, width: 200, height: 112},
            position:         {left: 10, top: 20},
            bounds:           {left: 0, top: 0, right: 800, bottom: 450},
            container: {
                getBoundingClientRect: () => ({
                    left: 0,
                    top:  0,
                    width: 800,
                    height: 450,
                }),
            },
        }
        const widgetManager = {
            isResizing:        false,
            retrieveElementId: vi.fn(() => config.id),
            getWidgetConfig:   vi.fn(() => config),
            retrieveConfig:    vi.fn(async () => ({
                ...config,
                cropDimensions: {left: 10, top: 20, width: 100, height: 56},
            })),
            saveWidgetPosition: vi.fn(async () => undefined),
        }
        const widgetCropper = {
            applyCropToOverlay: vi.fn(),
            dispatchCropUpdate: vi.fn(),
        }
        globalThis.lgs = {stores: {ui: {video: {cropper: {resizing: false}}}}}
        globalThis.__ = {
            app: {
                parsePx: value => Number.parseFloat(value) || 0,
            },
            ui: {
                widgetCache: {
                    getAll: vi.fn(() => new Map()),
                },
                widgetManager: {
                    setConfig: vi.fn(),
                },
            },
        }

        try {
            const resizable = new WidgetResizable(widgetManager, widgetCropper)
            resizable.onResizeStart({
                target,
                direction: [1, 1],
                setFixedDirection: vi.fn(),
            })
            expect(lgs.stores.ui.video.cropper.resizing).toBe(false)
            resizable.onResize({
                width:     200,
                height:    112,
                direction: [1, 1],
                drag:      {beforeDist: [0, 0]},
            }, {
                widget: {current: target},
                child:  {current: null},
            }, vi.fn())
            expect(lgs.stores.ui.video.cropper.resizing).toBe(false)
            expect(cropResizeEvents).toHaveLength(0)

            resizable.onResize({
                width:     240,
                height:    135,
                direction: [1, 1],
                drag:      {beforeDist: [0, 0]},
            }, {
                widget: {current: target},
                child:  {current: null},
            }, vi.fn())

            expect(lgs.stores.ui.video.cropper.resizing).toBe(true)
            expect(cropResizeEvents).toEqual([{
                id:           'video-crop-zone',
                crop:         {...config.cropDimensions},
                previousCrop: {left: 10, top: 20, width: 200, height: 112},
            }])
            expect(pendingFrame).toEqual(expect.any(Function))
            pendingFrame()
            expect(widgetCropper.applyCropToOverlay).toHaveBeenCalledWith(config)
            expect(widgetCropper.dispatchCropUpdate).not.toHaveBeenCalled()

            await resizable.onResizeEnd({target})

            expect(widgetManager.retrieveConfig).not.toHaveBeenCalled()
            expect(config.cropDimensions).toEqual({
                left:   0,
                top:    9,
                width:  220,
                height: 135,
            })
            expect(widgetCropper.dispatchCropUpdate).toHaveBeenCalledWith(config, 'end', {
                left: 10,
                top: 20,
                width: 200,
                height: 112,
            })
            expect(lgs.stores.ui.video.cropper.resizing).toBe(true)
            expect(pendingFrame).toEqual(expect.any(Function))
            pendingFrame()
            expect(lgs.stores.ui.video.cropper.resizing).toBe(false)
            expect(widgetManager.saveWidgetPosition).toHaveBeenCalledWith(config.id, config)
            expect(__.ui.widgetManager.setConfig).toHaveBeenCalledWith(config.id, config)
        }
        finally {
            globalThis.requestAnimationFrame = originalRequestAnimationFrame
            document.removeEventListener('onCropResize', handleCropResize)
        }
    })
})
