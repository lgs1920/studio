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
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, expect, it, vi} from 'vitest'
import {page, userEvent} from 'vitest/browser'
import {render} from 'vitest-browser-react'
import {Ellipsoid, Event as CesiumEvent} from 'cesium'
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

it('routes map and overlapping widget input by preview pixels and visual stacking', async () => {
    const map = createMapTarget()
    const onMapDown = vi.fn()
    const onMapMove = vi.fn()
    const onMapUp = vi.fn()
    const onMapClick = vi.fn()
    map.addEventListener('pointerdown', onMapDown)
    map.addEventListener('pointermove', onMapMove)
    map.addEventListener('pointerup', onMapUp)
    map.addEventListener('click', onMapClick)
    const onInteractionStart = vi.fn()
    const onInteractionEnd = vi.fn()
    let view
    let foreground
    let otherWidget
    try {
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

        await userEvent.dragAndDrop(mapLocator, mapLocator, {sourcePosition: transparent, targetPosition: opaque})
        expect(onMapDown).toHaveBeenCalledOnce()
        expect(onMapMove.mock.calls.some(([event]) => event.buttons === 1)).toBe(true)
        expect(onMapUp).toHaveBeenCalledOnce()
        expect(onInteractionStart).not.toHaveBeenCalled()
        onMapClick.mockClear()

        await userEvent.dragAndDrop(mapLocator, mapLocator, {sourcePosition: opaque, targetPosition: transparent})
        expect(onInteractionStart).toHaveBeenCalledOnce()
        expect(onInteractionEnd).toHaveBeenCalledOnce()
        expect(onMapDown).toHaveBeenCalledOnce()
        expect(onMapUp).toHaveBeenCalledOnce()
        expect(onMapClick).not.toHaveBeenCalled()

        const interactionElement = view.getByRole('group', {name: '3D camera orientation'}).element()
        const coveredPoint = await vi.waitFor(() => {
            const point = readOpaqueHitPoint(canvas, map, interactionElement.getBoundingClientRect())
            expect(point).not.toBeNull()
            return point
        }, {timeout: 10_000})
        const widgetBounds = {
            left: Math.min(transparent.x, coveredPoint.x) - 8,
            top: Math.min(transparent.y, coveredPoint.y) - 8,
            width: Math.abs(coveredPoint.x - transparent.x) + 16,
            height: Math.abs(coveredPoint.y - transparent.y) + 16,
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
            x: transparent.x - widgetBounds.left,
            y: transparent.y - widgetBounds.top,
        }})
        expect(onWidgetClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledOnce()

        await userEvent.click(widgetButton, {position: {
            x: coveredPoint.x - widgetBounds.left,
            y: coveredPoint.y - widgetBounds.top,
        }})
        expect(onWidgetClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledTimes(2)
        expect(onInteractionEnd).toHaveBeenCalledTimes(2)

        foreground = document.createElement('button')
        foreground.textContent = 'Foreground control'
        Object.assign(foreground.style, {
            position: 'fixed', left: opaque.x - 4 + 'px', top: opaque.y - 4 + 'px', zIndex: '20000',
        })
        document.body.append(foreground)
        const onForegroundClick = vi.fn()
        foreground.addEventListener('click', onForegroundClick)
        await userEvent.click(foreground, {position: {x: 4, y: 4}})
        expect(onForegroundClick).toHaveBeenCalledOnce()
        expect(onInteractionStart).toHaveBeenCalledTimes(2)
    }
    finally {
        await view?.unmount()
        foreground?.remove()
        otherWidget?.remove()
        map.remove()
    }
}, 25_000)
