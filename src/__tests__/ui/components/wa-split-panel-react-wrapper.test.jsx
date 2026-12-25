/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: wa-split-panel-react-wrapper.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaSplitPanel} from '@awesome.me/webawesome/dist/react'
import {
    applyReplayExpertEditorSplitPositions,
    listenForReplayExpertEditorSplitReposition,
} from '@Components/JourneyReplay/replayExpertEditorLayoutStore'
import {act, cleanup, render} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

describe('Web Awesome split panel React wrapper', () => {
    let layout

    afterEach(() => {
        cleanup()
        layout?.remove()
        layout = null
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('emits the native reposition event when its position changes', async () => {
        vi.stubGlobal('ResizeObserver', class {
            observe() {}

            unobserve() {}
        })

        const onWaReposition = vi.fn()
        render(
            <WaSplitPanel data-replay-expert-split="timeline"
                          position={30}
                          onWaReposition={onWaReposition}/>,
        )

        const splitPanel = document.querySelector('wa-split-panel')
        await act(async () => {
            await splitPanel.updateComplete
        })
        onWaReposition.mockClear()
        const nativeListener = vi.fn()
        splitPanel.addEventListener('wa-reposition', nativeListener)

        await act(async () => {
            splitPanel.position = 41
            await splitPanel.updateComplete
        })

        expect(splitPanel.position).toBe(41)
        expect(nativeListener).toHaveBeenCalledOnce()
        expect(onWaReposition).not.toHaveBeenCalled()
    })

    it('applies restored positions to the native property and keeps them after initial resize', async () => {
        vi.stubGlobal('ResizeObserver', class {
            observe() {}

            unobserve() {}
        })
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 200, 100))

        layout = document.createElement('div')
        document.body.append(layout)
        render(<WaSplitPanel data-replay-expert-split="timeline" position={41}/>, {container: layout})

        const splitPanel = layout.querySelector('wa-split-panel')
        await act(async () => {
            await splitPanel.updateComplete
        })

        expect(splitPanel.position).toBe(50)
        splitPanel.detectSize()
        await act(async () => {
            applyReplayExpertEditorSplitPositions(layout, {timeline: 41})
            await splitPanel.updateComplete
        })
        expect(splitPanel.position).toBe(41)
        await act(async () => {
            splitPanel.handleResize([{contentRect: {width: 200, height: 100}}])
            await splitPanel.updateComplete
        })
        expect(splitPanel.position).toBe(41)
    })

    it('emits the native reposition event during a real divider drag', async () => {
        vi.stubGlobal('ResizeObserver', class {
            observe() {}

            unobserve() {}
        })
        vi.stubGlobal('PointerEvent', class extends MouseEvent {
            constructor(type, options = {}) {
                super(type, options)
                this.pointerId = options.pointerId ?? 1
            }
        })
        const bounds = new DOMRect(100, 50, 200, 100)
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(bounds)

        layout = document.createElement('div')
        document.body.append(layout)
        const onWaReposition = vi.fn()
        render(<WaSplitPanel data-replay-expert-split="timeline"
                             position={30}
                             onWaReposition={onWaReposition}/>, {container: layout})
        const splitPanel = document.querySelector('wa-split-panel')
        await act(async () => {
            await splitPanel.updateComplete
        })
        splitPanel.detectSize()
        expect(splitPanel.size).toBe(200)

        const divider = splitPanel.shadowRoot.querySelector('[part="divider"]')
        const nativePositions = []
        const removeListener = listenForReplayExpertEditorSplitReposition(layout, event => {
            nativePositions.push({
                position: event.currentTarget.position,
                target: event.target,
                split: event.currentTarget.dataset.replayExpertSplit,
            })
        })

        /** Keep pointer coordinates explicit in jsdom, which has no real page scroll offsets. */
        const pointerEvent = (type, options) => {
            const event = new PointerEvent(type, options)
            Object.defineProperties(event, {
                pageX: {configurable: true, value: options.clientX},
                pageY: {configurable: true, value: options.clientY},
            })
            return event
        }

        await act(async () => {
            divider.dispatchEvent(pointerEvent('pointerdown', {
                bubbles: true,
                cancelable: true,
                buttons: 1,
                clientX: 160,
                clientY: 100,
            }))
            document.dispatchEvent(pointerEvent('pointermove', {
                bubbles: true,
                cancelable: true,
                buttons: 1,
                clientX: 210,
                clientY: 100,
            }))
            document.dispatchEvent(pointerEvent('pointerup', {
                bubbles: true,
                cancelable: true,
                clientX: 210,
                clientY: 100,
            }))
            await splitPanel.updateComplete
        })

        expect(splitPanel.position).toBeCloseTo(55)
        expect(nativePositions).toHaveLength(1)
        expect(nativePositions[0].position).toBeCloseTo(55)
        expect(nativePositions[0].target).toBe(splitPanel)
        expect(nativePositions[0].split).toBe('timeline')
        expect(onWaReposition).not.toHaveBeenCalled()
        removeListener?.()
    })
})
