/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widgetZIndex.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-21
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {resolveReplayVideoWidgetMode} from '@Core/ui/replay/ReplayVideoWidgetPolicy'

const ALWAYS_ON_TOP_WIDGET_TYPES = new Set(['credits-widget', 'logo-widget'])
const TOPMOST_WIDGET_TYPES = new Set(['replay-timeline-widget'])

/**
 * Resolve the live widget layer while reserving the Replay video composition's top tiers.
 * @param {Object} options - Widget layer inputs.
 * @param {string} options.widgetId - Widget instance identifier.
 * @param {Map} options.widgetListSnapshot - Current widget list snapshot.
 * @param {Object} options.config - Resolved widget configuration.
 * @param {Object} [options.widgetDefinition] - Catalogue definition for the widget.
 * @returns {number|string|undefined} Effective z-index for the widget.
 */
export const resolveActiveWidgetZIndex = ({widgetId, widgetListSnapshot, config, widgetDefinition}) => {
    const widgetType = widgetId?.split('#')[0]
    const storedZIndex = widgetListSnapshot.get(widgetId)?.zIndex ?? config.zIndex
    const currentZIndex = Number(storedZIndex)
    const resolvedCurrentZIndex = Number.isFinite(currentZIndex) ? currentZIndex : 0
    const isTopmost = TOPMOST_WIDGET_TYPES.has(widgetType)
    const isAlwaysOnTop = widgetDefinition?.alwaysOnTop === true || ALWAYS_ON_TOP_WIDGET_TYPES.has(widgetType)
    const isReplayVideoBoardWidget = config.widgetsBoard === VIDEO_WIDGETS_BOARD

    if (isReplayVideoBoardWidget && (ALWAYS_ON_TOP_WIDGET_TYPES.has(widgetType) || isTopmost)) {
        const videoLayers = Array.from(widgetListSnapshot.entries()).reduce((layers, [id, entry]) => {
            if (id === widgetId || entry?.widgetsBoard !== VIDEO_WIDGETS_BOARD
                || resolveReplayVideoWidgetMode(id, entry) !== resolveReplayVideoWidgetMode(widgetId, config)) {
                return layers
            }

            const entryType = id.split('#')[0]
            if (TOPMOST_WIDGET_TYPES.has(entryType)) {
                return layers
            }

            const zIndex = Number(entry?.zIndex)
            if (!Number.isFinite(zIndex)) {
                return layers
            }

            if (ALWAYS_ON_TOP_WIDGET_TYPES.has(entryType)) {
                layers.structural = Math.max(layers.structural, zIndex)
            }
            else {
                layers.content = Math.max(layers.content, zIndex)
            }

            return layers
        }, {content: 0, structural: 0})

        if (ALWAYS_ON_TOP_WIDGET_TYPES.has(widgetType)) {
            return Math.max(resolvedCurrentZIndex, videoLayers.content + 1)
        }

        return Math.max(
            resolvedCurrentZIndex,
            videoLayers.content + 2,
            videoLayers.structural + 1,
        )
    }

    if (!isAlwaysOnTop && !isTopmost) {
        return storedZIndex
    }

    const highestRegularZIndex = Array.from(widgetListSnapshot.entries()).reduce((highest, [id, entry]) => {
        const entryType = id.split('#')[0]
        if (ALWAYS_ON_TOP_WIDGET_TYPES.has(entryType) || TOPMOST_WIDGET_TYPES.has(entryType)) {
            return highest
        }

        const zIndex = Number(entry?.zIndex)
        return Number.isFinite(zIndex) ? Math.max(highest, zIndex) : highest
    }, 0)

    const regularTopZIndex = Math.max(resolvedCurrentZIndex, highestRegularZIndex + 1)

    if (isTopmost) {
        const highestOtherZIndex = Array.from(widgetListSnapshot.entries()).reduce((highest, [id, entry]) => {
            if (id === widgetId) {
                return highest
            }

            const zIndex = Number(entry?.zIndex)
            return Number.isFinite(zIndex) ? Math.max(highest, zIndex) : highest
        }, 0)

        return Math.max(resolvedCurrentZIndex, highestOtherZIndex + 1)
    }

    const hasTopmostWidget = Array.from(widgetListSnapshot.keys()).some(id => TOPMOST_WIDGET_TYPES.has(id.split('#')[0]))
    if (!hasTopmostWidget) {
        return regularTopZIndex
    }

    const topmostPersistedZIndex = Array.from(widgetListSnapshot.entries()).reduce((highest, [id, entry]) => {
        if (!TOPMOST_WIDGET_TYPES.has(id.split('#')[0])) {
            return highest
        }

        const zIndex = Number(entry?.zIndex)
        return Number.isFinite(zIndex) ? Math.max(highest, zIndex) : highest
    }, 0)
    const highestBelowTopmost = Array.from(widgetListSnapshot.entries()).reduce((highest, [id, entry]) => {
        if (TOPMOST_WIDGET_TYPES.has(id.split('#')[0])) {
            return highest
        }

        const zIndex = Number(entry?.zIndex)
        return Number.isFinite(zIndex) ? Math.max(highest, zIndex) : highest
    }, 0)
    const topmostZIndex = Math.max(topmostPersistedZIndex, highestBelowTopmost + 1)

    return Math.min(regularTopZIndex, topmostZIndex - 1)
}
