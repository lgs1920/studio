/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgetLayoutRect.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-29
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Read widget geometry in the same coordinates as its unscaled bounds.
 * A preview surface is positioned at the logical canvas origin before it is translated and scaled for display.
 * @param {HTMLElement|null} element - Widget or overlay element to measure.
 * @returns {DOMRect|Object|null} Rectangle in the widget manager's layout coordinates.
 */
export const readWidgetLayoutRect = element => {
    const rect = element?.getBoundingClientRect?.()
    const surface = element?.closest?.('[data-widget-layout-surface]')
    if (!rect || !surface || surface.offsetWidth <= 0) {
        return rect ?? null
    }

    const surfaceRect = surface.getBoundingClientRect()
    const scale = surfaceRect.width / surface.offsetWidth
    if (!(scale > 0)) {
        return rect
    }

    const left = (rect.left - surfaceRect.left) / scale
    const top = (rect.top - surfaceRect.top) / scale
    const width = rect.width / scale
    const height = rect.height / scale
    return {x: left, y: top, left, top, width, height, right: left + width, bottom: top + height}
}
