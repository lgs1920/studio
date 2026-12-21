/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-2-canvas-refresh-mode.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-06-09
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {snapdomMock, snapdomToCanvasMock} = vi.hoisted(() => {
    const snapdomToCanvasMock = vi.fn(async (element, options = {}) => {
        const canvas = document.createElement('canvas')
        const rect = element?.getBoundingClientRect?.()
        const scale = (Number(options.scale) > 0 ? Number(options.scale) : 1)
                     * (Number(options.dpr) > 0 ? Number(options.dpr) : window.devicePixelRatio || 1)
        const width = Math.max(1, Math.ceil((rect?.width ?? element?.offsetWidth ?? 1) * scale))
        const height = Math.max(1, Math.ceil((rect?.height ?? element?.offsetHeight ?? 1) * scale))

        canvas.width = width
        canvas.height = height
        return canvas
    })

    const snapdomMock = vi.fn(async (element, options = {}) => {
        const rect = element?.getBoundingClientRect?.()
        const width = Math.max(1, Math.ceil(rect?.width ?? element?.offsetWidth ?? 1))
        const height = Math.max(1, Math.ceil(rect?.height ?? element?.offsetHeight ?? 1))

        return {
            meta: {
                w0: width,
                h0: height,
            },
            toCanvas: () => snapdomToCanvasMock(element, options),
        }
    })

    snapdomMock.toCanvas = snapdomToCanvasMock

    return {snapdomMock, snapdomToCanvasMock}
})

vi.mock('@zumer/snapdom', () => ({
    snapdom: snapdomMock,
}))

import {flushReplayVideoOverlayCanvases} from '@Core/ui/replay/ReplayVideoOverlayComposer'
import {registerReplayWidgetFrameRenderer} from '@Core/ui/replay/ReplayWidgetFrameRenderers'
import {DYNAMIC_WIDGET_PART, STATIC_WIDGET_PART} from '@Core/constants'
import { Widget2Canvas } from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'

describe('Widget2Canvas refresh modes', () => {
    let target = null
    let child = null
    let mirror = null
    let rafCallbacks = []
    let canvasContext = null

    const flushMicrotasks = async () => {
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
    }

    beforeEach(() => {
        target = document.createElement('div')
        child = document.createElement('div')
        target.appendChild(child)
        document.body.appendChild(target)

        rafCallbacks = []
        vi.stubGlobal('requestAnimationFrame', (callback) => {
            rafCallbacks.push(callback)
            return rafCallbacks.length
        })
        vi.stubGlobal('cancelAnimationFrame', () => {})
        canvasContext = {
            clearRect: vi.fn(),
            drawImage: vi.fn(),
            fillRect:  vi.fn(),
            strokeRect: vi.fn(),
            save:      vi.fn(),
            restore:   vi.fn(),
        }
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvasContext)
    })

    afterEach(() => {
        mirror?.destroy?.()
        target?.remove?.()
        mirror = null
        target = null
        child = null
        snapdomMock.mockClear()
        snapdomToCanvasMock.mockClear()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
        rafCallbacks = []
        canvasContext = null
    })

    it('refreshes on DOM mutations by default', async () => {
        mirror = new Widget2Canvas(target)
        const refreshSpy = vi.spyOn(mirror, 'refresh').mockResolvedValue(undefined)

        await mirror.init()
        expect(refreshSpy).toHaveBeenCalledTimes(1)

        child.textContent = 'updated'
        await flushMicrotasks()
        expect(rafCallbacks).toHaveLength(1)

        await rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(refreshSpy).toHaveBeenCalledTimes(2)
    })

    it('refreshes nested canvases continuously in live mode without snapshot refreshes', async () => {
        const chartCanvas = document.createElement('canvas')

        chartCanvas.width = 100
        chartCanvas.height = 50
        chartCanvas.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 50})
        target.appendChild(chartCanvas)
        target.style.backgroundColor = 'rgb(10, 20, 30)'
        target.style.border = '2px solid rgb(40, 50, 60)'
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 50})

        mirror = new Widget2Canvas(target, {refreshMode: 'live'})
        const refreshSpy = vi.spyOn(mirror, 'refresh').mockResolvedValue(undefined)

        await mirror.init()
        expect(refreshSpy).not.toHaveBeenCalled()
        expect(rafCallbacks).toHaveLength(1)

        await rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(refreshSpy).not.toHaveBeenCalled()
        expect(rafCallbacks).toHaveLength(1)

        await rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(refreshSpy).not.toHaveBeenCalled()
        expect(canvasContext.fillRect).toHaveBeenCalled()
        expect(canvasContext.drawImage).toHaveBeenCalled()
    })

    it('does not schedule automatic snapshots in manual mode', async () => {
        mirror = new Widget2Canvas(target, {refreshMode: 'manual'})
        const refreshSpy = vi.spyOn(mirror, 'refresh').mockResolvedValue(undefined)

        await mirror.init()
        expect(refreshSpy).toHaveBeenCalledTimes(1)
        expect(rafCallbacks).toHaveLength(0)

        child.textContent = 'updated'
        await flushMicrotasks()

        expect(refreshSpy).toHaveBeenCalledTimes(1)
        expect(rafCallbacks).toHaveLength(0)
    })

    it('normalizes live canvas drawing against rendered transform scale', async () => {
        const chartCanvas = document.createElement('canvas')

        chartCanvas.width = 200
        chartCanvas.height = 100
        chartCanvas.getBoundingClientRect = () => ({left: 20, top: 10, width: 160, height: 80})
        target.appendChild(chartCanvas)
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 200, height: 100})

        mirror = new Widget2Canvas(target, {refreshMode: 'live', scale: 1})

        await mirror.init()
        await rafCallbacks.shift()?.(performance.now())
        await flushMicrotasks()

        const chartDrawCall = canvasContext.drawImage.mock.calls.find(call => call[0] === chartCanvas)
        expect(chartDrawCall?.[1]).toBe(10)
        expect(chartDrawCall?.[2]).toBe(5)
        expect(chartDrawCall?.[3]).toBe(80)
        expect(chartDrawCall?.[4]).toBe(40)
    })

    it('copies a canvas root directly instead of snapshotting it through snapdom', async () => {
        target?.remove?.()
        target = document.createElement('canvas')
        target.width = 180
        target.height = 90
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 180},
            offsetHeight: {configurable: true, value: 90},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 180, height: 90})
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target)
        await mirror.init()

        expect(snapdomToCanvasMock).not.toHaveBeenCalled()
        expect(canvasContext.drawImage.mock.calls.some(call => call[0] === target)).toBe(true)
    })

    it('passes capture exclusions to snapdom', async () => {
        mirror = new Widget2Canvas(target, {
            exclude:     ['[data-widget-capture="exclude"]'],
            excludeMode: 'remove',
        })

        await mirror.init()

        expect(snapdomToCanvasMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                exclude:     ['[data-widget-capture="exclude"]'],
                excludeMode: 'remove',
            }),
        )
    })

    it('reuses static widget zones and only re-renders dirty dynamic zones', async () => {
        target?.remove?.()
        target = document.createElement('div')
        target.className = 'static-widget-part'
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 120},
            offsetHeight: {configurable: true, value: 40},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 120, height: 40})

        const staticLabel = document.createElement('div')
        staticLabel.textContent = 'Label'
        staticLabel.getBoundingClientRect = () => ({left: 0, top: 0, width: 60, height: 20})

        const dynamicValue = document.createElement('div')
        dynamicValue.textContent = '0'
        dynamicValue.className = 'dynamic-widget-part'
        dynamicValue.getBoundingClientRect = () => ({left: 60, top: 0, width: 20, height: 20})

        target.append(staticLabel, dynamicValue)
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target, {scale: 1})
        await mirror.init()
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
        expect(snapdomToCanvasMock.mock.calls[0][0]).not.toBe(target)
        expect(snapdomToCanvasMock.mock.calls[0][0].querySelector('.dynamic-widget-part')?.style.visibility).toBe('hidden')
        expect(snapdomToCanvasMock.mock.calls[1][0]).toBe(dynamicValue)

        dynamicValue.textContent = '1'
        await flushMicrotasks()

        expect(rafCallbacks).toHaveLength(1)
        await rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(3)
        expect(snapdomToCanvasMock.mock.calls[2][0]).toBe(dynamicValue)
    })

    it('captures the whole widget when visual effects must stay aligned', async () => {
        target?.remove?.()
        target = document.createElement('div')
        target.className = 'static-widget-part'
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 120},
            offsetHeight: {configurable: true, value: 40},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 120, height: 40})

        const dynamicValue = document.createElement('div')
        dynamicValue.className = 'dynamic-widget-part'
        dynamicValue.textContent = '42'
        target.appendChild(dynamicValue)
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target, {captureWholeWidget: true, scale: 1})
        await mirror.init()

        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(1)
        expect(snapdomToCanvasMock).toHaveBeenCalledWith(target, expect.anything())
    })

    it('uses SnapDOM viewBox metadata instead of raster dimensions for the visible canvas size', async () => {
        target?.remove?.()
        target = document.createElement('div')
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 120},
            offsetHeight: {configurable: true, value: 40},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 120, height: 40})
        document.body.appendChild(target)

        snapdomMock.mockImplementationOnce(async () => {
            const source = document.createElement('canvas')
            source.width = 560
            source.height = 240

            return {
                meta: {
                    w0: 120,
                    h0: 40,
                    vbW: 140,
                    vbH: 60,
                    contentX: 4,
                    contentY: 6,
                },
                toCanvas: async () => source,
            }
        })

        mirror = new Widget2Canvas(target, {scale: 2, widgetId: 'snapdom-metadata-widget'})
        await mirror.init()

        const canvas = mirror.getCanvas()
        expect(canvas.width).toBe(560)
        expect(canvas.height).toBe(240)
        expect(canvas.style.width).toBe('140px')
        expect(canvas.style.height).toBe('60px')
        expect(mirror.getCaptureGeometry()).toEqual({width: 140, height: 60, offsetX: 4, offsetY: 6})
    })

    it('keeps SnapDOM raster density and marked-part buffers at the same physical pixel ratio', async () => {
        target?.remove?.()
        target = document.createElement('div')
        target.classList.add('static-widget-part')
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 50})
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target, {scale: 2, dpr: 2, refreshMode: 'manual'})
        await mirror.init()

        expect(snapdomMock).toHaveBeenCalledWith(target, expect.objectContaining({scale: 4, dpr: 1}))
        expect(mirror.getCanvas().width).toBe(400)
        expect(mirror.getCanvas().height).toBe(200)
        expect(canvasContext.drawImage).toHaveBeenCalledWith(expect.objectContaining({width: 400, height: 200}), 0, 0, 400, 200)
    })

    it('reuses the compass raster for rotation-only frame changes', async () => {
        target?.remove?.()
        target = document.createElement('div')
        const rotatingPart = document.createElement('div')
        rotatingPart.dataset.replayCaptureTransform = 'true'
        rotatingPart.style.transform = 'rotate(0deg)'
        target.appendChild(rotatingPart)
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 100},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 100})
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target, {refreshMode: 'manual', captureWholeWidget: true})
        await mirror.init()
        mirror.setFrameDriven(true)
        const initialRevision = mirror.getCaptureRevision()

        rotatingPart.dataset.replayCaptureRotation = '90'
        rotatingPart.style.transform = 'rotate(90deg)'

        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomMock).toHaveBeenCalledOnce()
        expect(mirror.getCaptureRevision()).toBe(initialRevision)
        expect(mirror.getReplayFrameRotationDelta()).toBe(90)

        rotatingPart.dataset.replayCaptureRotation = '30'
        rotatingPart.style.transform = 'rotate(30deg)'

        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomMock).toHaveBeenCalledOnce()
        expect(mirror.getCaptureRevision()).toBe(initialRevision)
        expect(mirror.getReplayFrameRotationDelta()).toBe(30)
    })

    it('retains the decoded SVG source for high-resolution Replay composition', async () => {
        target?.remove?.()
        target = document.createElement('div')
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('viewBox', '0 0 100 100')
        svg.style.width = '100px'
        svg.style.height = '100px'
        const rotatingPart = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        rotatingPart.dataset.replayCaptureTransform = 'true'
        rotatingPart.dataset.replayCaptureRotation = '30'
        svg.appendChild(rotatingPart)
        target.appendChild(svg)
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 100},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 100})
        document.body.appendChild(target)

        const vectorSource = document.createElement('img')
        vectorSource.decode = vi.fn(async () => {
            vectorSource.width = 400
            vectorSource.height = 400
        })
        vi.stubGlobal('Image', class {
            constructor() {
                return vectorSource
            }
        })

        mirror = new Widget2Canvas(target, {
            captureWholeWidget: true,
            refreshMode: 'manual',
            scale: 4,
            type: 'svg',
        })
        await mirror.init()

        expect(mirror.getReplayCaptureSource()).toBe(vectorSource)
        expect(mirror.getCanvas()).toMatchObject({width: 400, height: 400})
        expect(snapdomMock).not.toHaveBeenCalled()
    })

    it('uses the recording output density temporarily and restores its base density afterward', async () => {
        target?.remove?.()
        target = document.createElement('div')
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 50})
        document.body.appendChild(target)

        mirror = new Widget2Canvas(target, {scale: 4, dpr: 1, refreshMode: 'manual', captureWholeWidget: true})
        await mirror.init()
        mirror.setFrameDriven(true)
        expect(mirror.getCapturePixelRatio()).toBe(4)
        expect(mirror.setCapturePixelRatio(2)).toBe(true)
        expect(mirror.getCapturePixelRatio()).toBe(2)
        await mirror.flush({onlyIfDirty: true})

        expect(snapdomMock.mock.calls.at(-1)[1]).toMatchObject({scale: 2, dpr: 1})
        expect(mirror.getCanvas().width).toBe(200)
        expect(mirror.getCanvas().height).toBe(100)

        mirror.setFrameDriven(false)
        expect(mirror.getCapturePixelRatio()).toBe(4)
        await mirror.flush({onlyIfDirty: true})

        expect(snapdomMock.mock.calls.at(-1)[1]).toMatchObject({scale: 4, dpr: 1})
        expect(mirror.getCanvas().width).toBe(400)
        expect(mirror.getCanvas().height).toBe(200)
    })

    it('rerasterizes a cached DOM capture when the requested pixel density changes', async () => {
        target?.remove?.()
        target = document.createElement('div')
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 100},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 50})
        document.body.appendChild(target)
        const capture = {
            meta: {w0: 100, h0: 50},
            toCanvas: vi.fn(() => snapdomToCanvasMock(target, {scale: mirror.getCapturePixelRatio(), dpr: 1})),
        }
        snapdomMock
            .mockImplementationOnce(async () => capture)
            .mockImplementationOnce(async () => capture)

        mirror = new Widget2Canvas(target, {scale: 1, dpr: 1, refreshMode: 'manual', captureWholeWidget: true})
        await mirror.init()
        expect(mirror.getCanvas()).toMatchObject({width: 100, height: 50})

        mirror.setFrameDriven(true)
        expect(mirror.setCapturePixelRatio(2)).toBe(true)
        await mirror.flush({onlyIfDirty: true})

        expect(capture.toCanvas).toHaveBeenCalledTimes(2)
        expect(mirror.getCanvas()).toMatchObject({width: 200, height: 100})
    })

    it('keeps overflowing widget content in the visible canvas dimensions', async () => {
        target?.remove?.()
        target = document.createElement('div')
        Object.defineProperties(target, {
            offsetWidth:  {configurable: true, value: 120},
            offsetHeight: {configurable: true, value: 40},
            scrollWidth:  {configurable: true, value: 120},
            scrollHeight: {configurable: true, value: 60},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 120, height: 40})
        document.body.appendChild(target)

        snapdomMock.mockImplementationOnce(async () => {
            const source = document.createElement('canvas')
            source.width = 480
            source.height = 240

            return {
                meta: {},
                toCanvas: async () => source,
            }
        })

        mirror = new Widget2Canvas(target, {scale: 2})
        await mirror.init()

        const canvas = mirror.getCanvas()
        expect(canvas.style.width).toBe('120px')
        expect(canvas.style.height).toBe('60px')
    })

    it('queues a fresh refresh while a refresh is already pending', async () => {
        let resolveSnapshot = null
        mirror = new Widget2Canvas(target, {widgetId: 'stats-widget#1'})

        await mirror.init()
        expect(Widget2Canvas.get('stats-widget#1')).toBe(mirror)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(1)

        snapdomToCanvasMock.mockImplementationOnce(() => new Promise(resolve => {
            resolveSnapshot = () => {
                const canvas = document.createElement('canvas')
                canvas.width = 10
                canvas.height = 10
                resolve(canvas)
            }
        }))

        child.textContent = 'first update'
        await flushMicrotasks()
        expect(rafCallbacks).toHaveLength(1)

        rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(mirror.requestRefresh({afterFrame: true})).toBe(true)
        expect(rafCallbacks).toHaveLength(0)

        resolveSnapshot()
        await flushMicrotasks()

        expect(rafCallbacks).toHaveLength(1)
        await rafCallbacks.shift()(performance.now())
        await flushMicrotasks()

        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(3)
        expect(snapdomToCanvasMock.mock.calls[2][0]).toBe(target)
    })

    it('settles overlapping manual clock refreshes when the first raster already covers both requests', async () => {
        const widgetId = 'dynamic-time-widget#clock'
        mirror = new Widget2Canvas(target, {widgetId, refreshMode: 'manual', captureWholeWidget: true})
        await mirror.init()
        mirror.setFrameDriven(true)
        child.textContent = '12:01'
        Widget2Canvas.refresh(widgetId, {onlyIfDirty: true})
        const capture = Widget2Canvas.flush(widgetId, {onlyIfDirty: true})
        await expect(capture).resolves.toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
        expect(rafCallbacks).toHaveLength(0)
    })

    it('captures an updated clock through the strict exporter while its renderer is rasterizing', async () => {
        const widgetId = 'dynamic-time-widget#frame'
        vi.stubGlobal('__', {ui: {widgetManager: {getElementById: () => target}}})
        vi.stubGlobal('lgs', {settings: {ui: {replay: {userMode: 'expert'}}}, stores: {replay: {recordingSync: true}}})
        mirror = new Widget2Canvas(target, {widgetId, refreshMode: 'manual', captureWholeWidget: true})
        await mirror.init()
        const unregister = registerReplayWidgetFrameRenderer(widgetId, () => {
            child.textContent = '12:02'
            Widget2Canvas.refresh(widgetId, {onlyIfDirty: true})
        })
        try {
            const keys = await flushReplayVideoOverlayCanvases({
                widgetKeys: [widgetId], captureMirrors: new Set(), strict: true,
            })
            expect(keys).toEqual([widgetId])
            expect(mirror.getCaptureDiagnostics()).toMatchObject({dirty: false, pendingRefresh: false})
            expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
        }
        finally {
            unregister()
        }
    })

    it('falls back to a complete widget capture when one marked stats part cannot rasterize', async () => {
        const widgetId = 'dynamic-stats-widget#capture-fallback'
        const staticLabel = document.createElement('span')
        staticLabel.className = STATIC_WIDGET_PART
        staticLabel.textContent = 'Distance (km)'
        const dynamicValue = document.createElement('strong')
        dynamicValue.className = DYNAMIC_WIDGET_PART
        dynamicValue.textContent = '12.3'
        target.append(staticLabel, dynamicValue)
        Object.defineProperties(target, {
            offsetWidth: {configurable: true, value: 120},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width: 120, height: 50})
        staticLabel.getBoundingClientRect = () => ({left: 0, top: 0, width: 80, height: 20})
        dynamicValue.getBoundingClientRect = () => ({left: 0, top: 20, width: 60, height: 20})

        let failDynamicPart = false
        const rasterError = new Error('Dynamic Stats part rasterization failed')
        snapdomMock.mockImplementation(async (element, options = {}) => {
            if (failDynamicPart && element === dynamicValue) {
                throw rasterError
            }
            return {
                meta: {},
                toCanvas: () => snapdomToCanvasMock(element, options),
            }
        })
        vi.stubGlobal('__', {ui: {widgetManager: {getElementById: () => target}}})
        vi.stubGlobal('lgs', {
            settings: {ui: {replay: {userMode: 'expert'}}},
            stores: {replay: {recordingSync: true, active: true}},
        })
        mirror = new Widget2Canvas(target, {widgetId, refreshMode: 'manual', captureMode: 'parts'})
        await mirror.init()
        mirror.setFrameDriven(true)
        dynamicValue.textContent = '12.4'
        failDynamicPart = true

        await expect(flushReplayVideoOverlayCanvases({
            widgetKeys: [widgetId],
            captureMirrors: new Set(),
            strict: true,
        })).resolves.toEqual([widgetId])

        expect(snapdomMock).toHaveBeenCalledWith(target, expect.anything())
        expect(mirror.getCanvas()).toMatchObject({width: 120, height: 50})
        expect(mirror.getCaptureDiagnostics()).toMatchObject({
            dirty: false,
            partsCaptureFallbackError: 'Error: Dynamic Stats part rasterization failed',
            refreshError: null,
        })
    })

    it('reuses an unchanged bitmap across deterministic frames', async () => {
        mirror = new Widget2Canvas(target, {refreshMode: 'manual'})
        await mirror.init()
        for (let frame = 0, frameCount = 30; frame < frameCount; frame++) {
            expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        }
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(1)
        expect(rafCallbacks).toHaveLength(0)
    })

    it('drains a pending mutation and captures immediately in manual mode', async () => {
        mirror = new Widget2Canvas(target, {refreshMode: 'manual'})
        await mirror.init()
        child.textContent = 'next encoded frame'
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
        expect(rafCallbacks).toHaveLength(0)
    })

    it('suspends hidden captures and refreshes the current content on reappearance', async () => {
        let visible = false
        mirror = new Widget2Canvas(target, {isVisible: () => visible})
        await mirror.init()
        child.textContent = 'hidden update'
        await flushMicrotasks()
        expect(snapdomToCanvasMock).not.toHaveBeenCalled()
        expect(rafCallbacks).toHaveLength(0)
        visible = true
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(1)
        visible = false
        child.textContent = 'second hidden update'
        expect(await mirror.flush({onlyIfDirty: true})).toBe(false)
        visible = true
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
    })

    it('promotes a scheduled capture without waiting for rAF or doing duplicate work', async () => {
        mirror = new Widget2Canvas(target)
        await mirror.init()
        child.textContent = 'scheduled update'
        await flushMicrotasks()
        expect(rafCallbacks).toHaveLength(1)
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
    })

    it('reuses the raster when SnapDOM returns the same immutable result', async () => {
        const result = {
            toCanvas: vi.fn(async () => document.createElement('canvas')),
        }
        snapdomMock.mockResolvedValueOnce(result).mockResolvedValueOnce(result)
        mirror = new Widget2Canvas(target)
        await mirror.init()
        await mirror.flush()
        expect(result.toCanvas).toHaveBeenCalledTimes(1)
    })

    it('does not recreate a mirror destroyed during rasterization', async () => {
        let finishCapture
        snapdomMock.mockImplementationOnce(() => new Promise(resolve => {
            finishCapture = () => resolve({toCanvas: async () => document.createElement('canvas')})
        }))
        mirror = new Widget2Canvas(target, {widgetId: 'obsolete-widget'})
        const initialization = mirror.init()
        mirror.destroy()
        finishCapture()
        await initialization
        expect(mirror.getCanvas()).toBeNull()
        expect(Widget2Canvas.get('obsolete-widget')).toBeNull()
        expect(document.querySelector('.lgs-widget-canvas')).toBeNull()
        expect(rafCallbacks).toHaveLength(0)
    })

    it('keeps initialization alive when the widget becomes hidden before its first flush', async () => {
        const isVisible = vi.fn().mockReturnValueOnce(true).mockReturnValue(false)
        mirror = new Widget2Canvas(target, {widgetId: 'visibility-race-widget', isVisible})

        await expect(mirror.init()).resolves.toBeUndefined()
        expect(Widget2Canvas.get('visibility-race-widget')).toBe(mirror)
        expect(mirror.getCanvas()).toBeNull()

        isVisible.mockReturnValue(true)
        await expect(mirror.flush({onlyIfDirty: true})).resolves.toBe(true)
        expect(mirror.getCanvas()).toBeInstanceOf(HTMLCanvasElement)
    })

    it('recaptures changes made during capture before reporting export readiness', async () => {
        let finishCapture
        mirror = new Widget2Canvas(target, {refreshMode: 'manual'})
        await mirror.init()
        mirror.setFrameDriven(true)
        snapdomToCanvasMock.mockImplementationOnce(() => new Promise(resolve => {
            finishCapture = () => resolve(document.createElement('canvas'))
        }))
        child.textContent = 'first'
        const flush = mirror.flush({onlyIfDirty: true})
        await flushMicrotasks()
        child.textContent = 'latest'
        await flushMicrotasks()
        finishCapture()
        expect(await flush).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(3)
        expect(rafCallbacks).toHaveLength(0)
    })

    it('invalidates an unchanged DOM bitmap when its layout size changes', async () => {
        let width = 100
        Object.defineProperties(target, {
            offsetWidth: {configurable: true, get: () => width},
            offsetHeight: {configurable: true, value: 50},
        })
        target.getBoundingClientRect = () => ({left: 0, top: 0, width, height: 50})
        mirror = new Widget2Canvas(target, {refreshMode: 'manual', captureWholeWidget: true, scale: 1})
        await mirror.init()
        const captures = snapdomMock.mock.calls.length
        width = 120
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomMock).toHaveBeenCalledTimes(captures + 1)
        expect(mirror.getCanvas().width).toBe(120)
    })

    it('reports failed capture and retries on the next flush', async () => {
        mirror = new Widget2Canvas(target, {refreshMode: 'manual', widgetId: 'capture-error-widget'})
        await mirror.init()
        child.textContent = 'changed'
        const rasterError = new Error('Rasterization failed')
        snapdomMock.mockRejectedValueOnce(rasterError)
        expect(await mirror.flush({onlyIfDirty: true})).toBe(false)
        expect(mirror.getCaptureDiagnostics()).toMatchObject({
            widgetId: 'capture-error-widget',
            registered: true,
            visible: true,
            refreshError: rasterError,
        })
        expect(await mirror.flush({onlyIfDirty: true})).toBe(true)
        expect(snapdomToCanvasMock).toHaveBeenCalledTimes(2)
    })
})
