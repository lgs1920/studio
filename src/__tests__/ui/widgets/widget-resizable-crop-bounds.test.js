/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-resizable-crop-bounds.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-30
 * Last modified: 2026-11-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WidgetResizable } from '@Core/ui/widget-manager/WidgetResizable'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('WidgetResizable crop viewer bounds', () => {
    afterEach(() => {
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('keeps Basic and Expert crop resizes inside their viewer bounds', async () => {
        const frames = []
        const originalRequestAnimationFrame = globalThis.requestAnimationFrame
        const originalCancelAnimationFrame = globalThis.cancelAnimationFrame
        globalThis.requestAnimationFrame = vi.fn(callback => {
            frames.push(callback)
            return frames.length
        })
        globalThis.cancelAnimationFrame = vi.fn()

        let activeConfig = null
        const widgetManager = {
            isResizing: false,
            retrieveElementId: vi.fn(() => activeConfig.id),
            getWidgetConfig: vi.fn(() => activeConfig),
            retrieveConfig: vi.fn(async () => activeConfig),
            saveWidgetPosition: vi.fn(async () => undefined),
        }
        const widgetCropper = {
            applyCropToOverlay: vi.fn(),
            dispatchCropUpdate: vi.fn(),
        }
        globalThis.__ = {
            app: {
                parsePx: value => Number.parseFloat(value) || 0,
            },
            ui: {
                widgetCache: {getAll: vi.fn(() => new Map())},
                widgetManager: {setConfig: vi.fn()},
            },
        }
        globalThis.lgs = {stores: {ui: {video: {cropper: {resizing: false}}}}}

        const resizable = new WidgetResizable(widgetManager, widgetCropper)
        const cases = [
            {
                mode: 'Basic',
                bounds: {left: 40, top: 60, right: 840, bottom: 510},
                crop: {left: 600, top: 300, width: 200, height: 112},
                expected: {left: 568, top: 282, width: 264, height: 149},
            },
            {
                mode: 'Expert',
                bounds: {left: 0, top: 0, right: 1280, bottom: 720},
                crop: {left: 1100, top: 580, width: 160, height: 90},
                expected: {left: 1088, top: 573, width: 184, height: 104},
            },
        ]

        try {
            for (const {mode, bounds, crop, expected} of cases) {
                activeConfig = {
                    id: 'video-crop-zone',
                    isCropper: true,
                    persist: false,
                    resizeFromCenter: true,
                    margin: 8,
                    bounds,
                    container: {getBoundingClientRect: () => ({...bounds, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top})},
                    ratio: {locked: true, aspectRatio: 16 / 9},
                    cropDimensions: {...crop},
                    position: {left: crop.left, top: crop.top},
                }
                const target = document.createElement('div')
                Object.assign(target.style, {
                    left: `${crop.left}px`,
                    top: `${crop.top}px`,
                    width: `${crop.width}px`,
                    height: `${crop.height}px`,
                })

                resizable.onResizeStart({target, direction: [1, 1], setFixedDirection: vi.fn()})
                resizable.onResize({
                    width: 900,
                    height: 506,
                    direction: [1, 1],
                    drag: {beforeDist: [-100, -100]},
                }, {
                    widget: {current: target},
                    child: {current: null},
                }, vi.fn())

                expect(activeConfig.cropDimensions, `${mode} crop dimensions`).toEqual(expected)
                expect(activeConfig.cropDimensions.left).toBeGreaterThanOrEqual(bounds.left + 8)
                expect(activeConfig.cropDimensions.top).toBeGreaterThanOrEqual(bounds.top + 8)
                expect(activeConfig.cropDimensions.left + activeConfig.cropDimensions.width)
                    .toBeLessThanOrEqual(bounds.right - 8)
                expect(activeConfig.cropDimensions.top + activeConfig.cropDimensions.height)
                    .toBeLessThanOrEqual(bounds.bottom - 8)
                await resizable.onResizeEnd({target})
                frames.splice(0).forEach(callback => callback())
            }
        }
        finally {
            globalThis.requestAnimationFrame = originalRequestAnimationFrame
            globalThis.cancelAnimationFrame = originalCancelAnimationFrame
        }
    })
})
