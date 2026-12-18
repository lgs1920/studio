/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgetCloneUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-18
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Clamp a number to an inclusive interval.
 *
 * @param {number} value - Value to constrain.
 * @param {number} minimum - Lower interval bound.
 * @param {number} maximum - Upper interval bound.
 * @returns {number} Constrained value.
 */
const clamp = (value, minimum, maximum) => Math.min(Math.max(value, minimum), maximum)

/**
 * Create a detached JSON-compatible copy of widget configuration data.
 *
 * @param {Object} value - Widget configuration value to clone.
 * @returns {Object|null} Detached configuration, or null when it cannot be serialized.
 */
export const cloneSerializableWidgetValue = value => {
    try {
        return JSON.parse(JSON.stringify(value))
    }
    catch {
        return null
    }
}

/**
 * Shift persisted widget geometry so a clone appears beside its source when the board has room.
 *
 * @param {Object} positionData - Persisted widget geometry with center ratios.
 * @param {{width: number, height: number}|null} bounds - Board dimensions used by the source widget.
 * @param {number} [offset=24] - Desired offset in CSS pixels.
 * @returns {Record<string, unknown>} Position data with adjusted center ratios.
 */
export const offsetWidgetPositionData = (positionData, bounds, offset = 24) => {
    const width = Number(positionData?.width)
    const height = Number(positionData?.height)
    const boundsWidth = Number(bounds?.width)
    const boundsHeight = Number(bounds?.height)
    const leftRatio = Number(positionData?.leftRatio)
    const topRatio = Number(positionData?.topRatio)

    if (!Number.isFinite(width) || width <= 0
        || !Number.isFinite(height) || height <= 0
        || !Number.isFinite(boundsWidth) || boundsWidth <= 0
        || !Number.isFinite(boundsHeight) || boundsHeight <= 0
        || !Number.isFinite(leftRatio) || !Number.isFinite(topRatio)
        || !Number.isFinite(offset) || offset <= 0) {
        return Object.assign({}, positionData)
    }

    const scaleX = Number(positionData.scale?.x) || 1
    const scaleY = Number(positionData.scale?.y) || 1
    const rotation = (Number(positionData.rotate) || 0) * (Math.PI / 180)
    const rotatedWidth = (Math.abs(width * scaleX * Math.cos(rotation))
        + Math.abs(height * scaleY * Math.sin(rotation)))
    const rotatedHeight = (Math.abs(width * scaleX * Math.sin(rotation))
        + Math.abs(height * scaleY * Math.cos(rotation)))
    const edgeMargin = 4
    const minLeftRatio = Math.min(50, ((rotatedWidth / 2 + edgeMargin) / boundsWidth) * 100)
    const maxLeftRatio = Math.max(50, 100 - minLeftRatio)
    const minTopRatio = Math.min(50, ((rotatedHeight / 2 + edgeMargin) / boundsHeight) * 100)
    const maxTopRatio = Math.max(50, 100 - minTopRatio)

    /**
     * Move away from the source, reversing direction when the board edge blocks the preferred side.
     *
     * @param {number} center - Current center ratio.
     * @param {number} minimum - Lower center ratio bound.
     * @param {number} maximum - Upper center ratio bound.
     * @param {number} delta - Preferred ratio offset.
     * @returns {number} Adjusted center ratio.
     */
    const shiftCenter = (center, minimum, maximum, delta) => {
        const forward = clamp(center + delta, minimum, maximum)
        return forward === center ? clamp(center - delta, minimum, maximum) : forward
    }

    return Object.assign({}, positionData, {
        leftRatio: shiftCenter(leftRatio, minLeftRatio, maxLeftRatio, (offset / boundsWidth) * 100),
        topRatio: shiftCenter(topRatio, minTopRatio, maxTopRatio, (offset / boundsHeight) * 100),
    })
}
