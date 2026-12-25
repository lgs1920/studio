/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: theme-selector.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-24
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import { attachMediaQueryChangeListener } from '@Utils/mediaQuery'
import { THEME_SETTINGS_TOGGLE_EVENT } from '@Core/events/themeSettings'

let systemMediaQuery

const themeMocks = vi.hoisted(() => {
    const resolveSeasonTheme = (seasonTheme = null, themeMode = null) => {
        const selectedSeason = seasonTheme || localStorage.getItem('onMapTheme') || 'default'
        const selectedMode = themeMode || localStorage.getItem('theme') || 'system'
        if (selectedSeason !== 'winter-light' && selectedSeason !== 'winter-dark') {
            return selectedSeason
        }

        const systemPrefersDark = selectedMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches
        const isDark = selectedMode === 'dark' || systemPrefersDark
        return isDark ? 'winter-dark' : 'winter-light'
    }

    return {
        THEME_STORAGE_KEY: 'theme',
        ON_MAP_THEME_STORAGE_KEY: 'onMapTheme',
        resolveBrandColor: vi.fn(() => 'yellow'),
        resolveOnMapTheme: vi.fn(resolveSeasonTheme),
        setTheme: vi.fn((theme, brandColor, seasonTheme) => resolveSeasonTheme(seasonTheme, theme)),
    }
})

vi.mock('@Utils/AppUtils', () => ({AppUtils: themeMocks}))

vi.mock('@Components/PopupDrawer', () => ({
    PopupDrawer: ({active, children}) => active ? <div className="lgs--theme-settings-popup">{children}</div> : null,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, onClick, id, 'aria-label': ariaLabel, 'aria-pressed': ariaPressed}) => (
        <button id={id} aria-label={ariaLabel} aria-pressed={ariaPressed} onClick={onClick}>{children}</button>
    ),
    WaDivider: () => null,
    WaIcon: () => null,
    WaTooltip: () => null,
}))

import {ThemeSettingsPopup} from '@Components/ThemeSelector'

/** Open the shared appearance popup from its drawer trigger. */
const openThemePopup = () => fireEvent(window, new CustomEvent(THEME_SETTINGS_TOGGLE_EVENT, {detail: {source: 'drawer'}}))

describe('attachMediaQueryChangeListener', () => {
    it('uses addEventListener when the media query list supports the modern API', () => {
        const callback = vi.fn()
        const mediaQuery = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }

        const cleanup = attachMediaQueryChangeListener(mediaQuery, callback)

        expect(mediaQuery.addEventListener).toHaveBeenCalledWith('change', callback)

        cleanup()

        expect(mediaQuery.removeEventListener).toHaveBeenCalledWith('change', callback)
    })

    it('falls back to addListener and removeListener for legacy Safari support', () => {
        const callback = vi.fn()
        const mediaQuery = {
            addListener: vi.fn(),
            removeListener: vi.fn(),
        }

        const cleanup = attachMediaQueryChangeListener(mediaQuery, callback)

        expect(mediaQuery.addListener).toHaveBeenCalledWith(callback)

        cleanup()

        expect(mediaQuery.removeListener).toHaveBeenCalledWith(callback)
    })
})

describe('winter seasonal options', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        localStorage.clear()
        localStorage.setItem('theme', 'light')
        localStorage.setItem('onMapTheme', 'winter-light')
        systemMediaQuery = {
            matches: false,
            addEventListener: vi.fn((eventName, listener) => {
                if (eventName === 'change') {
                    systemMediaQuery.listener = listener
                }
            }),
            removeEventListener: vi.fn(),
            listener: null,
        }
        vi.stubGlobal('matchMedia', vi.fn(() => systemMediaQuery))
    })

    afterEach(() => {
        cleanup()
        vi.unstubAllGlobals()
        localStorage.clear()
    })

    it('shows and selects the winter variant matching an explicit display mode', () => {
        render(<ThemeSettingsPopup/>)
        openThemePopup()

        expect(screen.getByRole('button', {name: 'Winter Light'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.queryByRole('button', {name: 'Winter Dark'})).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Dark'}))
        openThemePopup()

        expect(screen.getByRole('button', {name: 'Winter Dark'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.queryByRole('button', {name: 'Winter Light'})).toBeNull()
    })

    it('updates the visible winter variant when the system display mode changes', () => {
        localStorage.setItem('theme', 'system')
        render(<ThemeSettingsPopup/>)
        openThemePopup()

        expect(screen.getByRole('button', {name: 'Winter Light'}).getAttribute('aria-pressed')).toBe('true')

        act(() => {
            systemMediaQuery.matches = true
            systemMediaQuery.listener({matches: true})
        })

        expect(screen.getByRole('button', {name: 'Winter Dark'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.queryByRole('button', {name: 'Winter Light'})).toBeNull()
    })
})
