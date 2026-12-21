/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: camera-adjustment-preview-input.browser.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, expect, it, vi} from 'vitest'
import {page, userEvent} from 'vitest/browser'
import {render} from 'vitest-browser-react'
import {Ellipsoid, Event as CesiumEvent, ScreenSpaceEventHandler, ScreenSpaceEventType} from 'cesium'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {CameraAdjustmentCube} from '@Components/MainUI/CameraAdjustmentCube'
import {WidgetManager} from '@Core/ui/widget-manager/WidgetManager'
import '@awesome.me/webawesome/dist/styles/webawesome.css'
import '@Assets/css/theme.css'

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

/** Mount a pointer target with the same viewport bounds as the map. */
const createMapTarget = () => {
    const element = document.createElement('div')
    element.id = 'camera-adjustment-test-map'
    Object.assign(element.style, {position: 'fixed', inset: '0', zIndex: '0', touchAction: 'none'})
    document.body.append(element)
    return element
}

/** Supply local scene and widget services without fetching raster imagery. */
const installPreviewServices = canvas => {
    const squareRatio = {value: '1x1', aspectRatio: 1, locked: true}
    const postRender = new CesiumEvent()
    vi.stubGlobal('lgs', {
        canvas,
        scene: {
            globe: {ellipsoid: Ellipsoid.WGS84, getHeight: () => 0},
            postRender,
            requestRender: () => postRender.raiseEvent(),
        },
        gutter: {xs: 5},
        configuration: {
            widgetRatio: squareRatio,
            videoFormats: [squareRatio, {value: '0x0', aspectRatio: 0, locked: false}],
        },
        settings: {
            ui: {toolbars: proxy({})},
            unitSystem: proxy({current: 0}),
            layers: proxy({base: '', terrain: '', providers: []}),
        },
        stores: {
            replay: proxy({}),
            ui: {
                drawers: proxy({}),
                video: proxy({editing: true}),
                widget: proxy({current: {id: null}, list: proxyMap()}),
            },
        },
    })
    const manager = new WidgetManager()
    vi.spyOn(manager, 'getWidgetPosition').mockResolvedValue(null)
    vi.spyOn(manager, 'saveWidgetPosition').mockResolvedValue(undefined)
    vi.spyOn(manager, 'deleteWidgetPosition').mockResolvedValue(undefined)
    vi.stubGlobal('__', {
        app: {parsePx: Number.parseFloat},
        widgets: new Map(),
        ui: {
            widgetManager: manager,
            widgetCache: {mount: vi.fn()},
        },
    })
}

/** Find stable opaque and transparent points in the actual rendered frame. */
const readHitPoints = (canvas, map) => {
    const context = canvas.getContext('webgl2')
    if (!context?.drawingBufferWidth || !context.drawingBufferHeight) {
        return null
    }

    const {drawingBufferWidth: width, drawingBufferHeight: height} = context
    const bounds = canvas.getBoundingClientRect()
    const pixels = new Uint8Array(width * height * 4)
    context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels)

    let opaque = null
    let transparent = null
    for (let x = 20; x < bounds.width - 20; x += 20) {
        for (let y = 20; y < bounds.height - 20; y += 20) {
            const point = {x: x + bounds.left, y: y + bounds.top}
            if (document.elementFromPoint(point.x, point.y) !== map) {
                continue
            }
            const column = Math.floor(x * width / bounds.width)
            const row = height - 1 - Math.floor(y * height / bounds.height)
            const alpha = pixels[(row * width + column) * 4 + 3]
            if (alpha === 255) {
                opaque = point
            }
            if (alpha === 0 && !transparent) {
                transparent = point
            }
        }
    }
    return opaque && transparent ? {opaque, transparent} : null
}

/**
 * Find a painted preview point inside the widget's visible interaction bounds.
 * @param {HTMLCanvasElement} canvas - The rendered preview canvas.
 * @param {HTMLElement} map - The element underneath transparent preview pixels.
 * @param {DOMRect} area - The widget area to search.
 * @returns {{x: number, y: number}|null} A painted viewport point, when available.
 */
const readOpaqueHitPoint = (canvas, map, area) => {
    const context = canvas.getContext('webgl2')
    if (!context?.drawingBufferWidth || !context.drawingBufferHeight) {
        return null
    }

    const {drawingBufferWidth: width, drawingBufferHeight: height} = context
    const bounds = canvas.getBoundingClientRect()
    const pixels = new Uint8Array(width * height * 4)
    context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels)
    const left = Math.max(20, Math.ceil((area.left - bounds.left) / 20) * 20)
    const right = Math.min(bounds.width - 20, Math.floor((area.right - bounds.left) / 20) * 20)
    const top = Math.max(20, Math.ceil((area.top - bounds.top) / 20) * 20)
    const bottom = Math.min(bounds.height - 20, Math.floor((area.bottom - bounds.top) / 20) * 20)

    for (let y = top; y <= bottom; y += 20) {
        for (let x = left; x <= right; x += 20) {
            const point = {x: x + bounds.left, y: y + bounds.top}
            if (document.elementFromPoint(point.x, point.y) !== map) {
                continue
            }
            const column = Math.floor(x * width / bounds.width)
            const row = height - 1 - Math.floor(y * height / bounds.height)
            if (pixels[(row * width + column) * 4 + 3] > 0) {
                return point
            }
        }
    }

    return null
}

/** Find a painted preview point outside the current widget rectangle. */
const readOpaqueHitPointOutsideBounds = (canvas, map, excludedArea) => {
    const context = canvas.getContext('webgl2')
    if (!context?.drawingBufferWidth || !context.drawingBufferHeight) {
        return null
    }

    const {drawingBufferWidth: width, drawingBufferHeight: height} = context
    const bounds = canvas.getBoundingClientRect()
    const pixels = new Uint8Array(width * height * 4)
    context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels)

    for (let y = 20; y < bounds.height - 20; y += 20) {
        for (let x = 20; x < bounds.width - 20; x += 20) {
            const point = {x: x + bounds.left, y: y + bounds.top}
            if (point.x >= excludedArea.left && point.x <= excludedArea.right
                && point.y >= excludedArea.top && point.y <= excludedArea.bottom) {
                continue
            }
            if (document.elementFromPoint(point.x, point.y) !== map) {
                continue
            }

            const column = Math.floor(x * width / bounds.width)
            const row = height - 1 - Math.floor(y * height / bounds.height)
            if (pixels[(row * width + column) * 4 + 3] > 0) {
                return point
            }
        }
    }

    return null
}

it('routes Cesium and enlarged preview input by painted pixels and visual stacking', async () => {
    const map = createMapTarget()
    const onMapDown = vi.fn()
    const onMapMove = vi.fn()
    const onMapUp = vi.fn()
    const onMapClick = vi.fn()
    const onCesiumDown = vi.fn()
    const onCesiumMove = vi.fn()
    const onCesiumUp = vi.fn()
    const onCesiumClick = vi.fn()
    const onCesiumWheel = vi.fn()
    map.addEventListener('pointerdown', onMapDown)
    map.addEventListener('pointermove', onMapMove)
    map.addEventListener('pointerup', onMapUp)
    map.addEventListener('click', onMapClick)
    const onInteractionStart = vi.fn()
    const onInteractionEnd = vi.fn()
    let view
    let cesiumHandler
    let foreground
    let otherWidget
    try {
        cesiumHandler = new ScreenSpaceEventHandler(map)
        cesiumHandler.setInputAction(onCesiumDown, ScreenSpaceEventType.LEFT_DOWN)
        cesiumHandler.setInputAction(onCesiumMove, ScreenSpaceEventType.MOUSE_MOVE)
        cesiumHandler.setInputAction(onCesiumUp, ScreenSpaceEventType.LEFT_UP)
        cesiumHandler.setInputAction(onCesiumClick, ScreenSpaceEventType.LEFT_CLICK)
        cesiumHandler.setInputAction(onCesiumWheel, ScreenSpaceEventType.WHEEL)
        installPreviewServices(map)
        view = await render(<CameraAdjustmentCube
            isVisible
            heightAboveGround={72}
            formattedHeight="72 m"
            pitchDegrees={-30}
            yawDegrees={0}
            rollDegrees={0}
            onInteractionStart={onInteractionStart}
            onInteractionEnd={onInteractionEnd}
        />)
        const canvas = view.getByRole('img', {name: /drone view/i}).element()
        await expect.poll(() => getComputedStyle(canvas).pointerEvents).toBe('none')
        const {opaque, transparent} = await vi.waitFor(() => {
            const points = readHitPoints(canvas, map)
            expect(points).not.toBeNull()
            return points
        }, {timeout: 10_000})
        const mapLocator = page.elementLocator(map)
        const dispatchMapPointer = (type, point, buttons, pointerId) => map.dispatchEvent(new PointerEvent(type, {
            bubbles: true,
            button: 0,
            buttons,
            cancelable: true,
            clientX: point.x,
            clientY: point.y,
            pointerId,
            pointerType: 'mouse',
        }))
        const dragOnMap = (source, target, pointerId) => {
            dispatchMapPointer('pointerdown', source, 1, pointerId)
            dispatchMapPointer('pointermove', target, 1, pointerId)
            dispatchMapPointer('pointerup', target, 0, pointerId)
        }
        const dragOnMapWithBrowserInput = async (source, target) => {
            const bounds = map.getBoundingClientRect()
            const offset = point => ({x: point.x - bounds.left, y: point.y - bounds.top})
            const targetPosition = offset(target)
            await userEvent.pointer([
                {target: mapLocator, coords: offset(source), keys: '[MouseLeft>]'},
                {target: mapLocator, coords: targetPosition},
                {target: mapLocator, coords: targetPosition, keys: '[/MouseLeft]'},
            ])
        }

        await dragOnMapWithBrowserInput(transparent, opaque)
        expect(onMapDown).toHaveBeenCalledOnce()
        expect(onMapMove.mock.calls.some(([event]) => event.buttons === 1)).toBe(true)
        expect(onMapUp).toHaveBeenCalledOnce()
        expect(onCesiumDown).toHaveBeenCalledOnce()
        expect(onCesiumMove).toHaveBeenCalled()
        expect(onCesiumUp).toHaveBeenCalledOnce()
        const mapBounds = map.getBoundingClientRect()
        await userEvent.click(mapLocator, {position: {
            x: transparent.x - mapBounds.left,
            y: transparent.y - mapBounds.top,
        }})
        expect(onMapClick).toHaveBeenCalledOnce()
        expect(onCesiumClick).toHaveBeenCalledOnce()
        const mapDownCountAfterClick = onMapDown.mock.calls.length
        const cesiumDownCountAfterClick = onCesiumDown.mock.calls.length
        const cesiumUpCountAfterClick = onCesiumUp.mock.calls.length
        const mapDragMoveCountAfterClick = onMapMove.mock.calls.filter(([event]) => event.buttons === 1).length
        expect(onInteractionStart).not.toHaveBeenCalled()

        const interactionElement = view.getByRole('group', {name: '3D camera orientation'}).element()
        const previewBounds = interactionElement.getBoundingClientRect()
        const zoomArea = {
            left: previewBounds.left + 20,
            top: previewBounds.top + previewBounds.height * 0.68,
            right: previewBounds.right - 20,
            bottom: previewBounds.bottom - 20,
        }
        const zoomPoint = await vi.waitFor(() => {
            const point = readOpaqueHitPoint(canvas, map, zoomArea)
            expect(point).not.toBeNull()
            return point
        }, {timeout: 10_000})
        map.dispatchEvent(new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: zoomPoint.x,
            clientY: zoomPoint.y,
            deltaY: -10_000,
        }))
        expect(onCesiumWheel).not.toHaveBeenCalled()
        const enlargedHit = await vi.waitFor(() => {
            const point = readOpaqueHitPointOutsideBounds(canvas, map, interactionElement.getBoundingClientRect())
            expect(point).not.toBeNull()
            return point
        }, {timeout: 10_000})
        const {transparent: expandedTransparent} = await vi.waitFor(() => {
            const points = readHitPoints(canvas, map)
            expect(points).not.toBeNull()
            return points
        }, {timeout: 10_000})
        dragOnMap(enlargedHit, expandedTransparent, 42)
        expect(onInteractionStart).toHaveBeenCalledOnce()
        expect(onInteractionEnd).toHaveBeenCalledOnce()
        expect(onMapMove.mock.calls.filter(([event]) => event.buttons === 1)).toHaveLength(mapDragMoveCountAfterClick)
        expect(onMapDown).toHaveBeenCalledTimes(mapDownCountAfterClick)
        expect(onCesiumDown).toHaveBeenCalledTimes(cesiumDownCountAfterClick)
        expect(onCesiumUp).toHaveBeenCalledTimes(cesiumUpCountAfterClick)
        expect(onMapClick).toHaveBeenCalledOnce()
        expect(onCesiumClick).toHaveBeenCalledOnce()
        expect(onCesiumWheel).not.toHaveBeenCalled()

        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const rotatedHitPoints = readHitPoints(canvas, map)
        expect(rotatedHitPoints).not.toBeNull()
        const {opaque: rotatedOpaque, transparent: rotatedTransparent} = rotatedHitPoints
        map.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true,
            button: 0,
            buttons: 1,
            cancelable: true,
            clientX: rotatedOpaque.x,
            clientY: rotatedOpaque.y,
            pointerId: 71,
            pointerType: 'mouse',
        }))
        expect(onInteractionStart).toHaveBeenCalledTimes(2)
        window.dispatchEvent(new PointerEvent('lostpointercapture', {
            bubbles: true,
            pointerId: 71,
            pointerType: 'mouse',
        }))
        expect(onInteractionEnd).toHaveBeenCalledTimes(2)
        dragOnMap(rotatedOpaque, rotatedTransparent, 43)
        expect(onInteractionStart).toHaveBeenCalledTimes(3)
        expect(onInteractionEnd).toHaveBeenCalledTimes(3)
        expect(onMapMove.mock.calls.filter(([event]) => event.buttons === 1)).toHaveLength(mapDragMoveCountAfterClick)
        expect(onMapDown).toHaveBeenCalledTimes(mapDownCountAfterClick)
        expect(onCesiumDown).toHaveBeenCalledTimes(cesiumDownCountAfterClick)
        expect(onCesiumUp).toHaveBeenCalledTimes(cesiumUpCountAfterClick)

        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const finalHitPoints = readHitPoints(canvas, map)
        expect(finalHitPoints).not.toBeNull()
        const {opaque: finalOpaque, transparent: finalTransparent} = finalHitPoints
        const widgetBounds = {
            left: Math.min(finalTransparent.x, finalOpaque.x) - 8,
            top: Math.min(finalTransparent.y, finalOpaque.y) - 8,
            width: Math.abs(finalOpaque.x - finalTransparent.x) + 16,
            height: Math.abs(finalOpaque.y - finalTransparent.y) + 16,
        }
        otherWidget = document.createElement('div')
        otherWidget.className = 'lgs-widget-container'
        otherWidget.dataset.widget = 'camera-adjustment-test-control'
        Object.assign(otherWidget.style, {
            position: 'fixed',
            left: `${widgetBounds.left}px`,
            top: `${widgetBounds.top}px`,
            width: `${widgetBounds.width}px`,
            height: `${widgetBounds.height}px`,
            zIndex: '4000',
        })
        const widgetButton = document.createElement('button')
        widgetButton.type = 'button'
        widgetButton.textContent = 'Other widget action'
        Object.assign(widgetButton.style, {width: '100%', height: '100%', padding: 0})
        otherWidget.append(widgetButton)
        document.body.append(otherWidget)
        const onWidgetClick = vi.fn()
        widgetButton.addEventListener('click', onWidgetClick)
        await userEvent.click(widgetButton, {position: {
            x: finalTransparent.x - widgetBounds.left,
            y: finalTransparent.y - widgetBounds.top,
        }})
        expect(onWidgetClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledTimes(3)

        await userEvent.click(widgetButton, {position: {
            x: finalOpaque.x - widgetBounds.left,
            y: finalOpaque.y - widgetBounds.top,
        }})
        expect(onWidgetClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledTimes(4)
        expect(onInteractionEnd).toHaveBeenCalledTimes(4)

        foreground = document.createElement('button')
        foreground.textContent = 'Foreground control'
        Object.assign(foreground.style, {
            position: 'fixed', left: finalOpaque.x - 4 + 'px', top: finalOpaque.y - 4 + 'px', zIndex: '20000',
        })
        document.body.append(foreground)
        const onForegroundClick = vi.fn()
        foreground.addEventListener('click', onForegroundClick)
        await userEvent.click(foreground, {position: {x: 4, y: 4}})
        expect(onForegroundClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledTimes(4)
    }
    finally {
        await view?.unmount()
        foreground?.remove()
        otherWidget?.remove()
        cesiumHandler?.destroy()
        map.remove()
    }
}, 90_000)
