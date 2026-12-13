/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-preview-backdrop.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, render} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {ReplayExpertPreviewBackdrop} from '@Components/JourneyReplay/ReplayExpertPreviewBackdrop'

describe('Replay Expert preview backdrop', () => {
    let listeners
    let source
    let scene
    let drawImage
    let view

    beforeEach(() => {
        listeners = new Set()
        source = document.createElement('canvas')
        source.width = 2560
        source.height = 1440
        drawImage = vi.fn()
        scene = {
            canvas: source,
            postRender: {
                addEventListener: callback => {
                    listeners.add(callback)
                    return () => listeners.delete(callback)
                },
            },
            requestRender: vi.fn(),
        }
        vi.stubGlobal('lgs', {canvas: source, scene})
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({drawImage})
    })

    afterEach(() => {
        view?.unmount()
        cleanup()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('copies a bounded current frame after render and releases its listener on unmount', async () => {
        view = render(<ReplayExpertPreviewBackdrop/>)
        const backdropCanvas = view.container.querySelector('canvas')
        const [copyCurrentFrame] = listeners
        const now = vi.spyOn(globalThis.performance, 'now')

        expect(backdropCanvas).toBeTruthy()
        expect(scene.requestRender).toHaveBeenCalledOnce()
        expect(listeners.size).toBe(1)

        now.mockReturnValueOnce(0)
        await act(async () => copyCurrentFrame())
        expect(backdropCanvas.width).toBe(1280)
        expect(backdropCanvas.height).toBe(720)
        expect(drawImage).toHaveBeenCalledOnce()
        expect(drawImage).toHaveBeenLastCalledWith(source, 0, 0, 2560, 1440, 0, 0, 1280, 720)

        now.mockReturnValueOnce(100)
        await act(async () => copyCurrentFrame())
        expect(drawImage).toHaveBeenCalledOnce()

        now.mockReturnValueOnce(200)
        await act(async () => copyCurrentFrame())
        expect(drawImage).toHaveBeenCalledTimes(2)

        view.unmount()
        expect(listeners.size).toBe(0)
        view = null
    })
})
