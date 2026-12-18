/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: arrowConfiguration.js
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

import { ARROW_DEFAULT_ELEMENT } from '@Components/Arrow/ArrowSvg'

/**
 * Persist one arrow field and keep the total and per-side shaft widths in sync.
 * @param {Object|null} $configuration - Mutable Valtio arrow configuration.
 * @param {string} instanceId - Unique arrow widget identifier.
 * @param {Object} element - Resolved current arrow configuration snapshot.
 * @param {string} key - Configuration field to update.
 * @param {unknown} value - New field value.
 * @returns {void}
 */
export const updateArrowInstanceConfiguration = ($configuration, instanceId, element, key, value) => {
    if (!$configuration || !instanceId) {
        return
    }

    if (!$configuration.elements) {
        $configuration.elements = {}
    }

    if (!$configuration.elements[instanceId]) {
        $configuration.elements[instanceId] = JSON.parse(JSON.stringify(element))
    }

    const $instance = $configuration.elements[instanceId]
    if (key === 'strokeWidth') {
        const totalWidth = Number(value)
        $instance.strokeWidth = totalWidth
        $instance.shaftWidthLeft = totalWidth / 2
        $instance.shaftWidthRight = totalWidth / 2
        return
    }

    if (key === 'shaftWidthLeft' || key === 'shaftWidthRight') {
        const fallbackWidth = Number($instance.strokeWidth ?? element.strokeWidth ?? ARROW_DEFAULT_ELEMENT.strokeWidth)
        const currentLeftWidth = Number($instance.shaftWidthLeft ?? fallbackWidth / 2)
        const currentRightWidth = Number($instance.shaftWidthRight ?? fallbackWidth / 2)
        const nextLeftWidth = key === 'shaftWidthLeft' ? Number(value) : currentLeftWidth
        const nextRightWidth = key === 'shaftWidthRight' ? Number(value) : currentRightWidth
        $instance.shaftWidthLeft = nextLeftWidth
        $instance.shaftWidthRight = nextRightWidth
        $instance.strokeWidth = nextLeftWidth + nextRightWidth
        return
    }

    $instance[key] = value
}
