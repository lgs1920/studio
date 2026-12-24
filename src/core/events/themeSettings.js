/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: themeSettings.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Fixed viewport anchor used for the keyboard-opened appearance popup. */
export const THEME_SETTINGS_SHORTCUT_ANCHOR_ID = 'lgs-theme-settings-shortcut-anchor'
/** Window event used by drawer buttons and the T shortcut to toggle the popup. */
export const THEME_SETTINGS_TOGGLE_EVENT = 'lgs1920:theme-settings-toggle'

/**
 * Request that the shared theme settings popup toggles its visibility.
 *
 * @param {{source: 'drawer'|'shortcut'}} detail - Popup trigger.
 * @returns {boolean} Whether a listener canceled the dispatched request.
 */
export const dispatchThemeSettingsToggle = detail => {
    const target = globalThis.window
    const EventClass = globalThis.CustomEvent

    if (!target?.dispatchEvent || typeof EventClass !== 'function') {
        return false
    }

    return target.dispatchEvent(new EventClass(THEME_SETTINGS_TOGGLE_EVENT, {detail}))
}
