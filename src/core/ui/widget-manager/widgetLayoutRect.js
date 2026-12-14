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
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** A video board must exceed the widget host's default 10 px minimum on both axes. */
export const hasVideoBoardArea = rect => Number.isFinite(rect?.width) && Number.isFinite(rect?.height)
    && rect.width > 10 && rect.height > 10

/** Detect saved video widgets fitted into a border-only crop before scale limits were applied. */
export const hasCollapsedVideoGeometry = saved => saved?.width > 0 && saved.height > 0
    && Math.max(saved.width * (saved.scale?.x ?? 1), saved.height * (saved.scale?.y ?? 1)) <= 10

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
