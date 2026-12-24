/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetResizable.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-10-12
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Singleton class that manages resizable functionality for widgets.
 */
import { LGS_ANIMATION_RESIZING, VIDEO_CROP_ZONE } from '@Core/constants'
import { constrainWidgetDimensions, fitWidgetDimensionsToBounds } from './widgetResizeUtils'
import {constrainCropResizeDimensions, resolveCropResizeLimits} from './widgetCropBounds'
import {readWidgetLayoutRect} from './widgetLayoutRect'

/**
 * Resolve the maximum dimensions allowed by the active widget bounds for one
 * resize direction.
 *
 * @param {Object} options - Resize geometry options.
 * @param {Object} options.config - Widget runtime configuration.
 * @param {Array<number>} options.direction - Moveable resize direction.
 * @param {number} options.left - Current absolute left position.
 * @param {number} options.top - Current absolute top position.
 * @param {number} options.width - Current widget width.
 * @param {number} options.height - Current widget height.
 * @returns {{maxWidth?: number, maxHeight?: number}} Directional bounds.
 */
const resolveDirectionalResizeBounds = ({config, direction, left, top, width, height}) => {
    const bounds = config?.bounds
    if (!bounds) {
        return {}
    }

    const [directionX, directionY] = direction
    const margin = Math.max(0, Number(config.margin) || 0)
    const leftBound = Number(bounds.left) + margin
    const rightBound = Number(bounds.right) - margin
    const topBound = Number(bounds.top) + margin
    const bottomBound = Number(bounds.bottom) - margin
    const result = {}

    if (directionX !== 0 && Number.isFinite(leftBound) && Number.isFinite(rightBound)) {
        result.maxWidth = directionX < 0
            ? (left + width) - leftBound
            : rightBound - left
    }

    if (directionY !== 0 && Number.isFinite(topBound) && Number.isFinite(bottomBound)) {
        result.maxHeight = directionY < 0
            ? (top + height) - topBound
            : bottomBound - top
    }

    return result
}

/**
 * Resolve the widget's current logical dimension before applying a resize event.
 *
 * @param {HTMLElement} target - Widget element being resized.
 * @param {Object} config - Runtime widget configuration.
 * @param {'width'|'height'} dimension - Dimension to resolve.
 * @param {DOMRect} renderedBounds - Current rendered bounds of the widget.
 * @param {number} fallback - Requested dimension used when no current size is available.
 * @returns {number} Current logical dimension.
 */
const resolveCurrentDimension = (target, config, dimension, renderedBounds, fallback) => {
    const inlineDimension = __.app.parsePx(target.style[dimension] || '0')
    if (inlineDimension > 0) {
        return inlineDimension
    }

    const configuredDimension = Number(config.dimensions?.[dimension])
    if (Number.isFinite(configuredDimension) && configuredDimension > 0) {
        return configuredDimension
    }

    const scaleAxis = dimension === 'width' ? 'x' : 'y'
    const configuredScale = Number(config.scale?.[scaleAxis])
    const scale = Number.isFinite(configuredScale) && configuredScale > 0 ? configuredScale : 1
    const renderedDimension = Number(renderedBounds?.[dimension]) / scale
    if (Number.isFinite(renderedDimension) && renderedDimension > 0) {
        return renderedDimension
    }

    return fallback
}

/**
 * Check whether a dimension can be resolved without measuring the rendered element.
 * @param {HTMLElement} target - Widget element being resized.
 * @param {Object} config - Runtime widget configuration.
 * @param {'width'|'height'} dimension - Dimension to resolve.
 * @returns {boolean} True when inline or configured dimensions are available.
 */
const hasCurrentDimension = (target, config, dimension) => {
    const inlineDimension = __.app.parsePx(target.style[dimension] || '0')
    const configuredDimension = Number(config.dimensions?.[dimension])
    return inlineDimension > 0 || (Number.isFinite(configuredDimension) && configuredDimension > 0)
}

export class WidgetResizable {
    // Singleton instance
    static #instance = null

    /** @type {WidgetManager} Reference to WidgetManager instance */
    #widgetManager

    /** @type {WidgetCropper} Reference to WidgetCropper instance */
    #widgetCropper

    #cardinalDirections = {
        '0,-1':  'n',
        '0,1':   's',
        '1,0':   'e',
        '-1,0':  'w',
        '1,-1':  'ne',
        '-1,-1': 'nw',
        '1,1':   'se',
        '-1,1':  'sw',
    }

    #resizeDirection = ''
    #resizeStartPosition = {left: 0, top: 0}
    #resizeStartDimensions = null
    #resizeStartCropDimensions = null
    #resizeStartContainerRect = null
    #pendingCropUpdateFrame = null
    #pendingCropUpdateConfig = null
    /**
     * Creates or returns the singleton instance of WidgetResizable.
     * @param {WidgetManager} widgetManager - The WidgetManager instance
     * @param {WidgetCropper} widgetCropper - The WidgetCropper instance
     */
    constructor(widgetManager, widgetCropper) {
        if (WidgetResizable.#instance) {
            return WidgetResizable.#instance
        }
        this.#widgetManager = widgetManager
        this.#widgetCropper = widgetCropper
        WidgetResizable.#instance = this
    }

    /** Apply the latest crop overlay geometry once per animation frame. */
    #runPendingCropUpdate = () => {
        this.#pendingCropUpdateFrame = null
        const config = this.#pendingCropUpdateConfig
        this.#pendingCropUpdateConfig = null

        if (!config?.isCropper || !config.cropDimensions) {
            return
        }

        // Keep the outside overlay responsive without dispatching a crop event
        // that could feed geometry back into Moveable during the same gesture.
        this.#widgetCropper.applyCropToOverlay(config)
    }

    /** Queue a crop overlay update without repeating layout work in one frame. */
    #schedulePendingCropUpdate = config => {
        this.#pendingCropUpdateConfig = config
        if (this.#pendingCropUpdateFrame !== null) {
            return
        }
        this.#pendingCropUpdateFrame = requestAnimationFrame(this.#runPendingCropUpdate)
    }

    /** Apply any queued crop overlay update before the resize ends. */
    #flushPendingCropUpdate = () => {
        if (!this.#pendingCropUpdateConfig) {
            return
        }
        if (this.#pendingCropUpdateFrame !== null) {
            cancelAnimationFrame(this.#pendingCropUpdateFrame)
        }
        this.#runPendingCropUpdate()
    }

    /** Cancel a queued crop overlay update when a new gesture starts. */
    #clearPendingCropUpdate = () => {
        if (this.#pendingCropUpdateFrame !== null) {
            cancelAnimationFrame(this.#pendingCropUpdateFrame)
        }
        this.#pendingCropUpdateFrame = null
        this.#pendingCropUpdateConfig = null
    }

    /** Notify live crop consumers after an in-progress crop geometry change. */
    #dispatchCropResize = (config, previousCrop) => {
        if (typeof document === 'undefined' || typeof CustomEvent === 'undefined') {
            return
        }

        document.dispatchEvent(new CustomEvent('onCropResize', {
            detail: {
                id:          config.id,
                crop:        {...config.cropDimensions},
                previousCrop: {...previousCrop},
            },
        }))
    }

    /**
     * Handles resize operations and keeps the DOM in sync with Moveable.
     * @private
     * @param {Object} event - Resize event
     * @param {HTMLElement} target - Target element
     * @param {Function} setPosition - Function to set position
     * @param {Object} childRef - Child reference
     * @param {Function} [scheduleResizeUpdate] - Queues UI refresh work for the next animation frame.
     */
    #handleResize = (event, target, setPosition, childRef, scheduleResizeUpdate) => {
        if (!target || !event) {
            return
        }
        this.#widgetManager.isResizing = true
        const config = this.#widgetManager.getWidgetConfig(this.#widgetManager.retrieveElementId(target))
        if (!config) {
            return
        }

        const direction = Array.isArray(event.direction) ? event.direction : [1, 1]
        const requestedWidth = Math.round(event.width)
        const requestedHeight = Math.round(event.height)
        const baseLeft = __.app.parsePx(target.style.left || '0')
        const baseTop = __.app.parsePx(target.style.top || '0')
        const needsRenderedBounds = !config.isCropper
            && (!hasCurrentDimension(target, config, 'width') || !hasCurrentDimension(target, config, 'height'))
        const renderedBounds = needsRenderedBounds ? readWidgetLayoutRect(target) : null
        const currentWidth = config.isCropper
            ? config.cropDimensions?.width || requestedWidth
            : resolveCurrentDimension(target, config, 'width', renderedBounds, requestedWidth)
        const currentHeight = config.isCropper
            ? config.cropDimensions?.height || requestedHeight
            : resolveCurrentDimension(target, config, 'height', renderedBounds, requestedHeight)
        const directionalBounds = resolveDirectionalResizeBounds({
            config,
            direction,
            left:   baseLeft,
            top:    baseTop,
            width:  currentWidth,
            height: currentHeight,
        })
        const preferredAxis = direction[0] === 0 && direction[1] !== 0 ? 'height' : 'width'
        const cropStart = this.#resizeStartCropDimensions ?? {
            left: baseLeft,
            top: baseTop,
            width: currentWidth,
            height: currentHeight,
        }
        const cropBounds = config.isCropper
            ? resolveCropResizeLimits({
                bounds: config.bounds,
                crop: cropStart,
                direction,
                resizeFromCenter: config.resizeFromCenter,
                margin: config.margin,
            })
            : directionalBounds
        const constrainedDimensions = config.isCropper
            ? constrainCropResizeDimensions({
                config,
                width: requestedWidth,
                height: requestedHeight,
                preferredAxis,
                ...cropBounds,
            })
            : constrainWidgetDimensions({
                config,
                element: target,
                width: requestedWidth,
                height: requestedHeight,
                preferredAxis,
                maxWidth: directionalBounds.maxWidth,
                maxHeight: directionalBounds.maxHeight,
            })
        const dimensions = config.preserveGeometryOnBoundsChange
            ? fitWidgetDimensionsToBounds({
                config,
                element: target,
                dimensions: constrainedDimensions,
                bounds: {
                    width: config.bounds.right - config.bounds.left,
                    height: config.bounds.bottom - config.bounds.top,
                },
            })
            : constrainedDimensions
        const width = Math.round(dimensions.width)
        const height = Math.round(dimensions.height)
        const prevCropDimensions = config.isCropper ? {...config.cropDimensions} : {}
        let finalLeft
        let finalTop

        // Adjust position for center-based resizing
        if (config?.resizeFromCenter) {
            finalLeft = Math.round(cropStart.left + ((cropStart.width - width) / 2))
            finalTop = Math.round(cropStart.top + ((cropStart.height - height) / 2))
            const container = this.#resizeStartContainerRect ?? config.container.getBoundingClientRect()
            config.centerRatio = {
                x: (finalLeft - container.left + width / 2) / container.width,
                y: (finalTop - container.top + height / 2) / container.height,
            }
        }
        else {
            const [dx, dy] = direction
            const directionMap = {
                '1,1':   {left: baseLeft, top: baseTop},
                '1,-1':  {left: baseLeft, top: baseTop + (currentHeight - height)},
                '-1,1':  {left: baseLeft + (currentWidth - width), top: baseTop},
                '-1,-1': {left: baseLeft + (currentWidth - width), top: baseTop + (currentHeight - height)},
                '-1,0':  {left: baseLeft + (currentWidth - width), top: baseTop},
                '1,0':   {left: baseLeft, top: baseTop},
                '0,1':   {left: baseLeft, top: baseTop},
                '0,-1':  {left: baseLeft, top: baseTop + (currentHeight - height)},
            }
            const k = `${dx},${dy}`
            const d = directionMap[k] || directionMap['1,1']
            finalLeft = d.left
            finalTop = d.top
        }

        // Constrain the full crop rectangle, including its resize margin, to the viewer.
        const boundsMargin = config.isCropper ? Math.max(0, Number(config.margin) || 0) : 0
        const minLeft = config.bounds.left + boundsMargin
        const minTop = config.bounds.top + boundsMargin
        const maxLeft = Math.max(minLeft, config.bounds.right - boundsMargin - width)
        const maxTop = Math.max(minTop, config.bounds.bottom - boundsMargin - height)
        finalLeft = Math.min(Math.max(finalLeft, minLeft), maxLeft)
        finalTop = Math.min(Math.max(finalTop, minTop), maxTop)

        // Apply styles
        target.style.left = `${finalLeft}px`
        target.style.top = `${finalTop}px`
        target.style.width = `${width}px`
        target.style.height = `${height}px`
        target.style.transform = 'none'

        // Update config.position and crop dimensions
        config.position = {left: finalLeft, top: finalTop}
        config.runtimeReady = true
        if (config.isCropper) {
            const after = {left: finalLeft, top: finalTop, width, height}
            config.cropDimensions = after
            if (config.id === VIDEO_CROP_ZONE && this.#resizeStartCropDimensions &&
                (width !== this.#resizeStartCropDimensions.width || height !== this.#resizeStartCropDimensions.height)) {
                const cropperState = globalThis.lgs?.stores?.ui?.video?.cropper
                if (cropperState) {
                    cropperState.resizing = true
                }
            }
            if (!prevCropDimensions ||
                prevCropDimensions.left !== after.left ||
                prevCropDimensions.top !== after.top ||
                prevCropDimensions.width !== after.width ||
                prevCropDimensions.height !== after.height) {
                this.#schedulePendingCropUpdate(config)
                this.#dispatchCropResize(config, prevCropDimensions)
            }
        }
        else {
            config.dimensions = {width, height}
        }

        const resizeUpdate = {
            target,
            position:  {left: finalLeft, top: finalTop},
            dimensions: {left: finalLeft, top: finalTop, width, height},
            childRef,
            setPosition: config.isCropper ? null : setPosition,
        }
        if (scheduleResizeUpdate) {
            scheduleResizeUpdate(resizeUpdate)
        }
        else {
            resizeUpdate.setPosition?.(resizeUpdate.position)
            resizeUpdate.childRef?.current?.handleResize?.(resizeUpdate.dimensions)
        }
    }

    /**
     * Handles the start of a resize event.
     * @param {Object} event - Resize event
     */
    onResizeStart = event => {
        this.#widgetManager.isResizing = true
        this.#clearPendingCropUpdate()
        this.#resizeDirection = event.direction
        this.#resizeStartContainerRect = null
        this.#resizeStartPosition = {
            left: __.app.parsePx(event.target.style.left || '0'),
            top:  __.app.parsePx(event.target.style.top || '0'),
        }
        const config = this.#widgetManager.getWidgetConfig(this.#widgetManager.retrieveElementId(event.target))
        this.#resizeStartDimensions = config?.preserveGeometryOnBoundsChange ? {...config.dimensions} : null
        this.#resizeStartContainerRect = config?.resizeFromCenter
            ? config.container?.getBoundingClientRect?.() ?? null
            : null

        if (config?.isCropper && config.id === VIDEO_CROP_ZONE) {
            const initialWidth = Number(config.cropDimensions?.width)
            const initialHeight = Number(config.cropDimensions?.height)
            this.#resizeStartCropDimensions = {
                ...this.#resizeStartPosition,
                width: Number.isFinite(initialWidth)
                    ? Math.round(initialWidth)
                    : Math.round(__.app.parsePx(event.target.style.width || '0')),
                height: Number.isFinite(initialHeight)
                    ? Math.round(initialHeight)
                    : Math.round(__.app.parsePx(event.target.style.height || '0')),
            }
        }
        else {
            this.#resizeStartCropDimensions = null
        }

        if (config?.resizeFromCenter) {
            event.setFixedDirection?.([0, 0])
        }

        event.target.classList.add('resizing', `direction-${this.#cardinalDirections[this.#resizeDirection]}`)

        if (config?.animationWhenResizing) {
            event.target.classList.add(LGS_ANIMATION_RESIZING)
        }
    }

    /**
     * Handles resize events, updating element dimensions and position.
     * @param {Object} event - Resize event
     * @param {Object} refs - References object
     * @param {Function} setPosition - Function to set position
     */
    onResize = (event, refs, setPosition) => {
        this.#handleResize(event, refs.widget.current, setPosition, refs.child, refs.scheduleResizeUpdate)
    }

    /**
     * Handles the end of a resize event.
     * @param {Object} event - Resize event
     */
    onResizeEnd = async event => {
        this.#widgetManager.isResizing = false
        this.#resizeStartPosition = {left: 0, top: 0}
        const previousDimensions = this.#resizeStartDimensions
        this.#resizeStartDimensions = null
        this.#resizeStartContainerRect = null
        const previousCrop = this.#resizeStartCropDimensions
        this.#resizeStartCropDimensions = null
        this.#flushPendingCropUpdate()

        event.target.classList.remove('resizing', LGS_ANIMATION_RESIZING, `direction-${this.#cardinalDirections[this.#resizeDirection]}`)
        const widgetId = this.#widgetManager.retrieveElementId(event.target)
        const config = this.#widgetManager.getWidgetConfig(widgetId)
                     ?? await this.#widgetManager.retrieveConfig(event.target)
        config.runtimeReady = true
        if (config?.isCropper) {
            config.element = event.target
            const left = __.app.parsePx(event.target.style.left || '0')
            const top = __.app.parsePx(event.target.style.top || '0')
            const width = __.app.parsePx(event.target.style.width || '0') || event.target.getBoundingClientRect().width || 200
            const height = __.app.parsePx(event.target.style.height || '0') || event.target.getBoundingClientRect().height || 200
            config.position = {left, top}
            config.cropDimensions = {left, top, width, height}
            this.#widgetCropper.applyCropToOverlay(config)
            this.#widgetCropper.dispatchCropUpdate(config, 'end', previousCrop)
            if (config.id === VIDEO_CROP_ZONE) {
                const cropperState = globalThis.lgs?.stores?.ui?.video?.cropper
                if (cropperState) {
                    // The cropper queued its final widget reposition first, so release the mask afterward.
                    if (typeof requestAnimationFrame === 'function') {
                        requestAnimationFrame(() => {
                            cropperState.resizing = false
                        })
                    }
                    else {
                        cropperState.resizing = false
                    }
                }
            }
            this.#persistWidgetsForBoard(config.id)
        }
        else {
            const width = __.app.parsePx(event.target.style.width || '0') || event.target.getBoundingClientRect().width || config.dimensions?.width || 0
            const height = __.app.parsePx(event.target.style.height || '0') || event.target.getBoundingClientRect().height || config.dimensions?.height || 0
            config.dimensions = {width, height}
            const widthChanged = previousDimensions && width !== previousDimensions.width
            const heightChanged = previousDimensions && height !== previousDimensions.height
            if (widthChanged || heightChanged) {
                // Preserve an axis temporarily fitted to the board if the gesture did not resize it.
                config.preferredDimensions = {
                    width: widthChanged ? width : config.preferredDimensions?.width ?? width,
                    height: heightChanged ? height : config.preferredDimensions?.height ?? height,
                }
                config.savedRatios = {
                    leftRatio: widthChanged ? null : config.savedRatios?.leftRatio,
                    topRatio: heightChanged ? null : config.savedRatios?.topRatio,
                }
            }
        }

        const widgetList = globalThis.lgs?.stores?.ui?.widget?.list
        if (!config.isCropper && widgetList?.get && widgetList?.set) {
            const entry = widgetList.get(config.id) ?? {}
            const nextEntry = {
                ...entry,
                dimensions: config.dimensions,
                position:   config.position,
            }
            widgetList.set(config.id, nextEntry)
        }

        if (config.persist) {
            await this.#widgetManager.saveWidgetPosition(config.id, config)
        }

        __.ui.widgetManager.setConfig(config.id, config)

    }

    #persistWidgetsForBoard = (boardId) => {
        const widgets = __.ui.widgetCache?.getAll({widgetsBoard: boardId})
        if (!widgets || widgets.size === 0) {
            return
        }
        for (const [id] of widgets) {
            if (id === boardId) {
                continue
            }
            const config = this.#widgetManager.getWidgetConfig(id)
            if (config?.persist) {
                this.#widgetManager.saveWidgetPosition(id, config)
            }
        }
    }
}
