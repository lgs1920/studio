/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgetCropBounds.js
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

/**
 * Check whether viewer bounds contain four finite edges.
 *
 * @param {Object} bounds - Viewer rectangle.
 * @returns {boolean} Whether all viewer edges are finite.
 */
const isValidBounds = bounds => [bounds?.left, bounds?.top, bounds?.right, bounds?.bottom]
    .every(Number.isFinite)

/**
 * Normalize the requested crop margin to a non-negative finite value.
 *
 * @param {number} margin - Requested edge margin.
 * @returns {number} Safe edge margin.
 */
const resolveMargin = margin => Number.isFinite(Number(margin)) ? Math.max(0, Number(margin)) : 0

/**
 * Clamp a crop drag translation so the crop stays inside its active viewer bounds.
 *
 * @param {Object} options - Crop drag geometry.
 * @param {{left: number, top: number, right: number, bottom: number}} options.bounds - Viewer bounds.
 * @param {{left: number, top: number, width: number, height: number}} options.crop - Crop geometry at drag start.
 * @param {[number, number]} options.translate - Requested drag translation.
 * @param {number} [options.margin=0] - Minimum gap between the crop and viewer edges.
 * @returns {[number, number]} Constrained translation.
 */
export const constrainCropTranslation = ({bounds, crop, translate = [0, 0], margin = 0}) => {
    const [translateX = 0, translateY = 0] = translate
    if (!isValidBounds(bounds) || ![crop?.left, crop?.top, crop?.width, crop?.height].every(Number.isFinite)) {
        return [translateX, translateY]
    }

    const safeMargin = resolveMargin(margin)
    /**
     * Clamp one crop axis while preserving its size and viewer margin.
     *
     * @param {number} position - Starting coordinate.
     * @param {number} size - Crop size on this axis.
     * @param {number} minimum - Minimum viewer edge.
     * @param {number} maximum - Maximum viewer edge.
     * @param {number} delta - Requested translation.
     * @returns {number} Constrained translation for this axis.
     */
    const clampAxis = (position, size, minimum, maximum, delta) => {
        const minimumPosition = minimum + safeMargin
        const maximumPosition = Math.max(minimumPosition, maximum - safeMargin - size)
        const nextPosition = Math.min(Math.max(position + delta, minimumPosition), maximumPosition)
        return nextPosition - position
    }

    return [
        clampAxis(crop.left, crop.width, bounds.left, bounds.right, translateX),
        clampAxis(crop.top, crop.height, bounds.top, bounds.bottom, translateY),
    ]
}

/**
 * Resolve the maximum crop dimensions available from the active viewer bounds.
 *
 * @param {Object} options - Crop resize geometry.
 * @param {{left: number, top: number, right: number, bottom: number}} options.bounds - Viewer bounds.
 * @param {{left: number, top: number, width: number, height: number}} options.crop - Crop geometry at resize start.
 * @param {[number, number]} options.direction - Moveable resize direction.
 * @param {boolean} [options.resizeFromCenter=false] - Whether the crop expands around its center.
 * @param {number} [options.margin=0] - Minimum gap between the crop and viewer edges.
 * @returns {{maxWidth: number, maxHeight: number}} Maximum available dimensions.
 */
export const resolveCropResizeLimits = ({bounds, crop, direction = [1, 1], resizeFromCenter = false, margin = 0}) => {
    if (!isValidBounds(bounds) || ![crop?.left, crop?.top, crop?.width, crop?.height].every(Number.isFinite)) {
        return {maxWidth: Infinity, maxHeight: Infinity}
    }

    const safeMargin = resolveMargin(margin)
    const leftBound = bounds.left + safeMargin
    const rightBound = bounds.right - safeMargin
    const topBound = bounds.top + safeMargin
    const bottomBound = bounds.bottom - safeMargin
    const [directionX = 1, directionY = 1] = direction

    if (resizeFromCenter) {
        const centerX = crop.left + (crop.width / 2)
        const centerY = crop.top + (crop.height / 2)
        return {
            maxWidth: Math.max(1, 2 * Math.min(centerX - leftBound, rightBound - centerX)),
            maxHeight: Math.max(1, 2 * Math.min(centerY - topBound, bottomBound - centerY)),
        }
    }

    return {
        maxWidth: Math.max(1, directionX < 0 ? crop.left + crop.width - leftBound : rightBound - crop.left),
        maxHeight: Math.max(1, directionY < 0 ? crop.top + crop.height - topBound : bottomBound - crop.top),
    }
}

/**
 * Clamp a requested crop size to its available viewer space, preserving a locked ratio.
 *
 * @param {Object} options - Requested crop dimensions and limits.
 * @param {Object} options.config - Cropper configuration.
 * @param {number} options.width - Requested width.
 * @param {number} options.height - Requested height.
 * @param {'width'|'height'} [options.preferredAxis='width'] - Axis that drives a locked-ratio resize.
 * @param {number} [options.maxWidth=Infinity] - Maximum available width.
 * @param {number} [options.maxHeight=Infinity] - Maximum available height.
 * @returns {{width: number, height: number}} Crop dimensions within the viewer bounds.
 */
export const constrainCropResizeDimensions = ({
    config,
    width,
    height,
    preferredAxis = 'width',
    maxWidth = Infinity,
    maxHeight = Infinity,
}) => {
    const requestedWidth = Number(width)
    const requestedHeight = Number(height)
    const safeWidth = Number.isFinite(requestedWidth) && requestedWidth > 0 ? requestedWidth : 1
    const safeHeight = Number.isFinite(requestedHeight) && requestedHeight > 0 ? requestedHeight : 1
    const widthLimit = Number.isFinite(Number(maxWidth)) ? Math.max(1, Number(maxWidth)) : Infinity
    const heightLimit = Number.isFinite(Number(maxHeight)) ? Math.max(1, Number(maxHeight)) : Infinity
    const ratio = config?.ratio?.locked === true ? Number(config.ratio.aspectRatio) : null

    if (Number.isFinite(ratio) && ratio > 0) {
        const maximumRatioWidth = Math.max(1, Math.min(widthLimit, heightLimit * ratio))
        const requestedRatioWidth = preferredAxis === 'height' ? safeHeight * ratio : safeWidth
        const constrainedWidth = Math.min(requestedRatioWidth, maximumRatioWidth)
        return {width: constrainedWidth, height: constrainedWidth / ratio}
    }

    return {
        width: Math.min(safeWidth, widthLimit),
        height: Math.min(safeHeight, heightLimit),
    }
}
