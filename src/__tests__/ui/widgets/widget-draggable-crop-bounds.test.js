/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-draggable-crop-bounds.test.js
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

import { WidgetDraggable } from '@Core/ui/widget-manager/WidgetDraggable'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('WidgetDraggable crop viewer bounds', () => {
    afterEach(() => {
        globalThis.__ = undefined
    })

    it('clamps Basic and Expert crop drags to their viewer edges', () => {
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
            getWidgetConfig: vi.fn(() => activeConfig),
            retrieveElementId: vi.fn(() => activeConfig.id),
        }
        const widgetCropper = {
            applyCropToOverlay: vi.fn(),
            dispatchCropUpdate: vi.fn(),
        }
        globalThis.__ = {app: {parsePx: value => Number.parseFloat(value) || 0}}
        const draggable = new WidgetDraggable(widgetManager, widgetCropper, {})
        const cases = [
            {
                bounds: {left: 40, top: 60, right: 840, bottom: 510},
                crop: {left: 50, top: 70, width: 100, height: 50},
                translate: [-100, -100],
                expectedTranslate: [-2, -2],
                expectedPosition: {left: 48, top: 68},
            },
            {
                bounds: {left: 0, top: 0, right: 1280, bottom: 720},
                crop: {left: 1160, top: 650, width: 100, height: 50},
                translate: [200, 100],
                expectedTranslate: [12, 12],
                expectedPosition: {left: 1172, top: 662},
            },
        ]

        try {
            for (const {bounds, crop, translate, expectedTranslate, expectedPosition} of cases) {
                const target = document.createElement('div')
                Object.assign(target.style, {
                    left: `${crop.left}px`,
                    top: `${crop.top}px`,
                    width: `${crop.width}px`,
                    height: `${crop.height}px`,
                })
                activeConfig = {
                    id: 'video-crop-zone',
                    isCropper: true,
                    outsideOverlay: {style: {}},
                    margin: 8,
                    bounds,
                    cropDimensions: {...crop},
                }
                const event = {target, translate: [...translate]}

                draggable.onDrag(event)

                expect(event.translate).toEqual(expectedTranslate)
                expect(activeConfig.cropDimensions).toMatchObject({
                    ...expectedPosition,
                    width: crop.width,
                    height: crop.height,
                })
                frames.splice(0).forEach(callback => callback())
            }
        }
        finally {
            globalThis.requestAnimationFrame = originalRequestAnimationFrame
            globalThis.cancelAnimationFrame = originalCancelAnimationFrame
        }

        expect(widgetCropper.applyCropToOverlay).toHaveBeenCalledTimes(2)
        expect(widgetCropper.dispatchCropUpdate).toHaveBeenCalledTimes(2)
    })
})
