/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: seasonTheme.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Resolve a winter season variant to match the selected application display mode.
 *
 * @param {string} seasonTheme - Selected seasonal theme.
 * @param {string} themeMode - Selected light, dark, or system display mode.
 * @param {boolean} systemPrefersDark - Current system preference when system mode is selected.
 * @returns {string} The season theme variant matching the effective display mode.
 */
export const resolveWinterSeasonTheme = (seasonTheme, themeMode, systemPrefersDark = false) => {
    if (seasonTheme !== 'winter-light' && seasonTheme !== 'winter-dark') {
        return seasonTheme
    }

    const isDark = themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark)
    return isDark ? 'winter-dark' : 'winter-light'
}
