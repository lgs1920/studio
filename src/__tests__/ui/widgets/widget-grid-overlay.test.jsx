/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-grid-overlay.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, act, render} from '@testing-library/react'
import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {WidgetGridOverlay} from '@Components/MainUI/widgets/WidgetGridOverlay'
import {afterEach, beforeEach, describe, expect, it} from 'vitest'
import {proxy} from 'valtio'

const GLOBALS_TO_RESTORE = ['__', 'lgs', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver']
let originalGlobalDescriptors
let pendingFrames
let nextFrameId

/** Run and clear callbacks queued by the test animation-frame stub. */
const flushAnimationFrames = () => {
    const callbacks = Array.from(pendingFrames.values())
    pendingFrames.clear()
    callbacks.forEach(callback => callback(0))
}

describe('WidgetGridOverlay', () => {
    beforeEach(() => {
        originalGlobalDescriptors = new Map(GLOBALS_TO_RESTORE.map(name => [
            name,
            Object.getOwnPropertyDescriptor(globalThis, name),
        ]))
        pendingFrames = new Map()
        nextFrameId = 0
        globalThis.requestAnimationFrame = callback => {
            const frameId = ++nextFrameId
            pendingFrames.set(frameId, callback)
            return frameId
        }
        globalThis.cancelAnimationFrame = frameId => pendingFrames.delete(frameId)
        globalThis.ResizeObserver = undefined
        globalThis.MutationObserver = class {
            /** Keep observer registration inert so the test drives the crop event explicitly. */
            observe() {}

            /** Release the inert observer instance. */
            disconnect() {}
        }
    })

    afterEach(() => {
        cleanup()
        for (const [name, descriptor] of originalGlobalDescriptors) {
            if (descriptor) {
                Object.defineProperty(globalThis, name, descriptor)
            }
            else {
                Reflect.deleteProperty(globalThis, name)
            }
        }
    })

    it.each([false, true])('anchors the grid to the live crop during resize (expert %s)', expert => {
        const bounds = {left: 20, top: 30, width: 100, height: 80}
        const board = document.createElement('div')
        board.getBoundingClientRect = () => ({
            ...bounds,
            right: bounds.left + bounds.width,
            bottom: bounds.top + bounds.height,
        })
        Object.defineProperties(board, {
            offsetWidth: {configurable: true, get: () => bounds.width},
            offsetHeight: {configurable: true, get: () => bounds.height},
        })

        const surface = document.createElement('div')
        surface.className = expert ? 'replay-expert-editor__cropper-content' : 'lgs-basic-replay-preparation-cropper-content'
        board.className = 'lgs-widget video-crop-zone-widget'
        board.innerHTML = '<div class="crop-zone"></div>'
        surface.append(board)
        document.body.append(surface)
        globalThis.__ = {ui: {widgetManager: {resolveWidgetsBoardContainer: () => document.body}}}
        globalThis.lgs = {
            settings: {
                ui: proxy({widgets: {grid: {enabled: true, size: 20, snap: true}}}),
            },
            stores: {
                replay: proxy({basicPreparationActive: !expert}),
                ui: {
                    video: proxy({replayExpertEditorActive: expert}),
                },
            },
        }

        render(<WidgetGridOverlay widgetsBoard={VIDEO_WIDGETS_BOARD}/>)
        act(() => flushAnimationFrames())

        const overlay = document.body.querySelector('.lgs-widget-grid-overlay')
        expect(overlay.parentElement).toBe(board)
        expect(overlay.style.position).toBe('absolute')
        expect(overlay.style.inset).toBe('0px')
        board.classList.add('resizing')
        bounds.width = 160
        bounds.height = 120
        act(() => document.dispatchEvent(new CustomEvent('onCropResize', {detail: {id: VIDEO_WIDGETS_BOARD}})))
        const vertical = overlay.querySelectorAll('.lgs-widget-grid-overlay-line-vertical')
        const horizontal = overlay.querySelectorAll('.lgs-widget-grid-overlay-line-horizontal')
        expect(vertical[1].style.left).toBe('30%')
        expect(horizontal[1].style.top).toBe('25%')
        board.classList.remove('resizing')
        act(() => document.dispatchEvent(new CustomEvent('onCropUpdate')))
        expect(overlay.querySelectorAll('.lgs-widget-grid-overlay-line-vertical')).toHaveLength(9)
        surface.remove()
    })
})
