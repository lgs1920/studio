/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replayTimelineWidgetInstances.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-15
 * Last modified: 2026-12-16
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {isReplayVideoWidgetAllowed, resolveReplayVideoWidgetMode} from '@Core/ui/replay/ReplayVideoWidgetPolicy'

/** Return a detached JSON-compatible copy, or null when the value cannot be cloned. */
const cloneSerializableValue = value => {
    try {
        return JSON.parse(JSON.stringify(value))
    }
    catch {
        return null
    }
}

/**
 * Prepare a registered video widget clone request without changing widget state.
 *
 * @param {Object} options - Clone request inputs.
 * @param {string} options.sourceWidgetId - Existing widget instance ID.
 * @param {Object} options.sourceEntry - Registered widget store or cache entry.
 * @param {string} options.group - Widget catalogue group.
 * @param {Object} options.renderer - Dynamic widget renderer.
 * @returns {Object|null} Prepared clone request, or null when a clone is unavailable.
 */
export const prepareReplayTimelineWidgetClone = ({
    sourceWidgetId,
    sourceEntry,
    group,
    renderer,
} = {}) => {
    if (typeof sourceWidgetId !== 'string'
        || sourceWidgetId.trim() === ''
        || typeof group !== 'string'
        || group.trim() === ''
        || typeof renderer?.canRenderWidget !== 'function') {
        return null
    }

    const widgetType = sourceWidgetId.split('#')[0]
    const replayMode = resolveReplayVideoWidgetMode(sourceWidgetId, sourceEntry)
    if (!isReplayVideoWidgetAllowed(sourceWidgetId, {
        basicReplay: replayMode === 'basic',
        entry: sourceEntry,
    })) {
        return null
    }

    const admission = renderer.canRenderWidget(group, widgetType, {
        widgetsBoard: VIDEO_WIDGETS_BOARD,
        replayMode,
    })
    if (admission?.canRender !== true
        || typeof admission.widgetId !== 'string'
        || admission.widgetId === sourceWidgetId) {
        return null
    }

    return {
        sourceWidgetId,
        widgetId: admission.widgetId,
        sourceEntry: cloneSerializableValue(sourceEntry) ?? {},
        group,
        replayMode,
    }
}

/**
 * Create an independent Replay widget instance from a prepared clone request.
 *
 * @param {Object} options - Clone dependencies.
 * @param {Object} options.request - Prepared clone request.
 * @param {Object} options.widgetSettings - Widget settings keyed by widget type.
 * @param {Object} options.widgetManager - Canonical widget manager interface.
 * @param {Object} options.renderer - Dynamic widget renderer.
 * @returns {Promise<boolean>} Whether the new widget was registered.
 */
export const cloneReplayTimelineWidgetInstance = async ({
    request,
    widgetSettings,
    widgetManager,
    renderer,
} = {}) => {
    if (!request?.sourceWidgetId || !request.widgetId || !request.group
        || typeof renderer?.renderWidget !== 'function') {
        return false
    }

    const widgetType = request.sourceWidgetId.split('#')[0]
    const definitionSettings = widgetSettings?.[widgetType]
    const elements = definitionSettings?.configuration?.elements
    if (elements && Object.prototype.hasOwnProperty.call(elements, request.sourceWidgetId)) {
        const sourceConfiguration = cloneSerializableValue(elements[request.sourceWidgetId])
        if (sourceConfiguration === null) {
            return false
        }
        elements[request.widgetId] = sourceConfiguration
    }

    const sourceConfig = widgetManager?.getWidgetConfig?.(request.sourceWidgetId)
    // The clone has no DOM target yet. Copy the source's serialized geometry before mounting.
    if (sourceConfig && typeof widgetManager?.saveWidgetPosition === 'function') {
        if (typeof widgetManager.getWidgetPosition === 'function') {
            await widgetManager.saveWidgetPosition(request.sourceWidgetId, sourceConfig)
            const position = await widgetManager.getWidgetPosition(request.sourceWidgetId)
            if (position) {
                await widgetManager.saveWidgetPosition(request.widgetId, {
                    ...position,
                    id: request.widgetId,
                    group: request.group,
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    replayMode: request.replayMode,
                }, false)
            }
        }
        else {
            await widgetManager.saveWidgetPosition(request.widgetId, sourceConfig)
        }
    }

    const renderProps = {...request.sourceEntry}
    delete renderProps.id
    delete renderProps.group
    delete renderProps.widgetsBoard
    delete renderProps.replayMode
    delete renderProps.forceRefresh
    delete renderProps.mounted

    const result = await renderer.renderWidget(request.group, request.widgetId, {
        ...renderProps,
        widgetsBoard: VIDEO_WIDGETS_BOARD,
        replayMode: request.replayMode,
        forceRefresh: true,
    })

    return result !== null && result !== undefined
}
