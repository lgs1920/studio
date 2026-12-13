/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgetGridUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-16
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

export const DEFAULT_WIDGET_GRID_SIZE = 30
export const MIN_WIDGET_GRID_SIZE = 10
export const MAX_WIDGET_GRID_SIZE = 100
export const WIDGET_GRID_SIZE_STEP = 5
export const DEFAULT_WIDGET_GRID_SETTINGS = {
    enabled: false,
    size:    DEFAULT_WIDGET_GRID_SIZE,
    snap:    true,
}

const toFiniteNumber = value => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

export const normalizeWidgetGridSize = (value, fallback = DEFAULT_WIDGET_GRID_SIZE) => {
    const number = toFiniteNumber(value)
    const resolved = number ?? fallback
    const snapped = Math.round(resolved / WIDGET_GRID_SIZE_STEP) * WIDGET_GRID_SIZE_STEP
    return Math.min(Math.max(snapped, MIN_WIDGET_GRID_SIZE), MAX_WIDGET_GRID_SIZE)
}

export const getWidgetGridSettings = (settings = DEFAULT_WIDGET_GRID_SETTINGS) => {
    const enabled = Boolean(settings?.enabled)
    const snap = settings?.snap === undefined ? DEFAULT_WIDGET_GRID_SETTINGS.snap : Boolean(settings.snap)
    return {
        enabled,
        size: normalizeWidgetGridSize(settings?.size),
        snap: enabled && snap,
    }
}

const normalizeGridAxisSize = (size, axis) => {
    if (size && typeof size === 'object') {
        return normalizeWidgetGridSize(size[axis])
    }
    return normalizeWidgetGridSize(size)
}

const buildAxisLines = (center, min, max, size) => {
    if (!Number.isFinite(center) || !Number.isFinite(min) || !Number.isFinite(max) || size <= 0 || max <= min) {
        return []
    }

    const lines = []
    for (let position = center; position <= max; position += size) {
        if (position >= min) {
            lines.push(position)
        }
    }
    for (let position = center - size; position >= min; position -= size) {
        if (position <= max) {
            lines.push(position)
        }
    }

    return lines.sort((a, b) => a - b)
}

/**
 * Build grid lines centered on the target rectangle.
 * @param {Object|null} rect - Target rectangle in the same coordinates as the rendered lines.
 * @param {number|{x: number, y: number}} [size=DEFAULT_WIDGET_GRID_SIZE] - Grid spacing for each axis.
 * @param {Object} [options] - Grid line calculation options.
 * @param {boolean} [options.normalizeSize=true] - Normalize spacing to widget grid settings limits.
 * @returns {{verticalGuidelines: number[], horizontalGuidelines: number[]}} Centered grid positions.
 */
export const buildCenteredGridLines = (rect, size = DEFAULT_WIDGET_GRID_SIZE, options = {}) => {
    const normalizeSize = options?.normalizeSize !== false
    const rawGridSizeX = size && typeof size === 'object' ? size.x : size
    const rawGridSizeY = size && typeof size === 'object' ? size.y : size
    const gridSizeX = normalizeSize ? normalizeGridAxisSize(size, 'x') : (toFiniteNumber(rawGridSizeX) ?? 0)
    const gridSizeY = normalizeSize ? normalizeGridAxisSize(size, 'y') : (toFiniteNumber(rawGridSizeY) ?? 0)
    if (!rect || rect.width <= 0 || rect.height <= 0) {
        return {verticalGuidelines: [], horizontalGuidelines: []}
    }

    const centerX = rect.left + (rect.width / 2)
    const centerY = rect.top + (rect.height / 2)

    return {
        verticalGuidelines:   buildAxisLines(centerX, rect.left, rect.right, gridSizeX),
        horizontalGuidelines: buildAxisLines(centerY, rect.top, rect.bottom, gridSizeY),
    }
}
