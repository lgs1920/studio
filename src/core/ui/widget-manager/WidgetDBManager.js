/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetDBManager.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-10-14
 * Last modified: 2026-12-19
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { HOUR, WIDGETS_STORE } from '@Core/constants'

export const WIDGET_DEFINITION_METADATA_KEYS = Object.freeze(['name', 'icon', 'color', 'timelineColor'])

/**
 * Removes catalog metadata from widget position data before persistence.
 *
 * @param {Object} positionData - Widget position data to sanitize
 * @returns {Object} Clone containing only persistence-owned fields
 */
export const stripWidgetDefinitionMetadata = positionData => {
    if (!positionData || typeof positionData !== 'object') {
        return positionData
    }

    return Object.fromEntries(
        Object.entries(positionData).filter(([key]) => !WIDGET_DEFINITION_METADATA_KEYS.includes(key)),
    )
}

export class WidgetDBManager {

    static #instance = null
    TTL = 6 * HOUR

    /**
     * Creates or returns the singleton instance of WidgetCropper.
     * @param WidgetManager
     */
    constructor(WidgetManager) {
        if (WidgetDBManager.#instance) {
            return WidgetDBManager.#instance
        }
        WidgetDBManager.#instance = this
    }

    /**
     * Saves widget position and dimensions to the widgets DB.
     *
     * UPDATE: This class remains storage-agnostic and only stores data.
     * Pixel-to-ratio conversions are handled by WidgetCore.preparePositionDataForStorage().
     *
     * Stored data now contains:
     * - leftRatio: Left position as a percentage (%) of the container
     * - topRatio: Top position as a percentage (%) of the container
     * - Instead of left/top in pixels as before
     *
     * @param {string} widgetId - The widget ID
     * @param {Object} positionData - Position data to store (already formatted with ratios)
     * @returns {Promise<void>}
     */
    saveWidgetPosition = async (widgetId, positionData) => {
        const sanitizedPositionData = stripWidgetDefinitionMetadata(positionData)
        await lgs.db.lgs1920.put(widgetId, sanitizedPositionData, WIDGETS_STORE, sanitizedPositionData.ttl)
    }

    /**
     * Retrieves widget position from the widgets DB if not expired.
     * @param {string} widgetId - The widget ID
     * @returns {Promise<Object|null>} Position data or null if not found/expired
     */
    getWidgetPosition = async widgetId => {
        return await lgs.db.lgs1920.get(widgetId, WIDGETS_STORE)
    }

    /**
     * Retrieves all widget positions for a given group from the widgets DB if not expired.
     * @param {string} groupId - The group ID
     * @returns {Promise<Object[]>} Array of position data for the group
     */
    getWidgetsByGroup = async groupId => {
        return await lgs.db.lgs1920.findByIndex('group', groupId, WIDGETS_STORE)
    }

    /**
     * Deletes all widget positions for a given group from the widgets DB.
     * @param {string} groupId - The group ID
     * @returns {Promise<void>}
     */
    deleteWidgetsByGroup = async groupId => {
        const data = await lgs.db.lgs1920.findByIndex('group', groupId, WIDGETS_STORE)
        for (const id of data) {
            await lgs.db.lgs1920.delete(id, WIDGETS_STORE)
        }
    }

    /**
     * Deletes a single widget position from the widgets DB.
     * @param {string} widgetId - The widget ID
     * @returns {Promise<void>}
     */
    deleteWidgetPosition = async widgetId => {
        await lgs.db.lgs1920.delete(widgetId, WIDGETS_STORE)
    }
}
