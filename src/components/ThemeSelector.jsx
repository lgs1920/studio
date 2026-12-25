/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ThemeSelector.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-03-08
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { PopupDrawer } from '@Components/PopupDrawer'
import { UI_ACTIONS, UI_LABELS } from '@Core/ui/metadata/uiActionCatalog'
import {
    dispatchThemeSettingsToggle,
    THEME_SETTINGS_SHORTCUT_ANCHOR_ID,
    THEME_SETTINGS_TOGGLE_EVENT,
} from '@Core/events/themeSettings'
import { AppUtils } from '@Utils/AppUtils'
import { attachMediaQueryChangeListener } from '@Utils/mediaQuery'
import { WaButton, WaDivider, WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { useEffect, useId, useState } from 'react'

const BRAND_OPTIONS = [
    {value: 'yellow', label: 'Yellow', swatch: 'var(--wa-color-yellow)'},
    {value: 'orange', label: 'Orange', swatch: 'var(--wa-color-orange)'},
    {value: 'red', label: 'Red', swatch: 'var(--wa-color-red-40)'},
    {value: 'pink', label: 'Pink', swatch: 'var(--wa-color-pink-70)'},
    {value: 'purple', label: 'Purple', swatch: 'var(--wa-color-purple)'},
    {value: 'blue', label: 'Blue', swatch: 'var(--wa-color-blue)'},
    {value: 'green', label: 'Green', swatch: 'var(--wa-color-green-90)'},
    {value: 'gray', label: 'Gray', swatch: 'var(--wa-color-gray)'},
]

const THEME_OPTIONS = [
    {value: 'light', label: 'Light', icon: 'sun-bright'},
    {value: 'dark', label: 'Dark', icon: 'moon-stars'},
    {value: 'system', label: 'System', icon: 'desktop'},
]

const ON_MAP_THEME_OPTIONS = [
    {value: 'spring', label: 'Spring', swatch: '#7bf1a8'},
    {value: 'default', label: 'Summer', swatch: 'var(--wa-color-green-60)'},
    {value: 'fall', label: 'Fall', swatch: '#c56e12'},
    {value: 'winter', label: 'Winter', swatch: '#dbeafe'},
    {value: 'winter-light', label: 'Winter Light', swatch: 'var(--wa-color-blue-95)', mode: 'light'},
    {value: 'winter-dark', label: 'Winter Dark', swatch: 'var(--wa-color-blue-30)', mode: 'dark'},
]

/**
 * Render the palette action placed in drawer headers and the welcome hero.
 *
 * @returns {JSX.Element} Palette trigger and its tooltip.
 */
export const ThemeSelector = () => {
    const triggerId = 'lgs-theme-settings-trigger-' + useId().replaceAll(':', '')

    /**
     * Toggle the shared theme settings popup from this trigger.
     *
     * @returns {void} No return value.
     */
    const handleTriggerClick = () => {
        dispatchThemeSettingsToggle({source: 'drawer'})
    }

    return (
        <div className="lgs--theme-controls">
            <WaButton
                id={triggerId}
                className="lgs--theme-selector-trigger"
                appearance="plain"
                variant="neutral"
                size="s"
                aria-label={UI_ACTIONS.toggleThemeSettings.label}
                aria-keyshortcuts="T"
                onClick={handleTriggerClick}
            >
                <WaIcon {...UI_ACTIONS.toggleThemeSettings.icon} aria-hidden="true"/>
            </WaButton>
            <WaTooltip for={triggerId} placement="top">
                {UI_ACTIONS.toggleThemeSettings.label}
            </WaTooltip>
        </div>
    )
}

/**
 * Render and manage the shared appearance popup opened by a drawer action or T.
 *
 * @returns {JSX.Element} The popup anchor and appearance settings panel.
 */
export const ThemeSettingsPopup = () => {
    const [theme, setTheme] = useState(localStorage.getItem(AppUtils.THEME_STORAGE_KEY) || 'system')
    const [brandColor, setBrandColor] = useState(AppUtils.resolveBrandColor())
    const [onMapTheme, setOnMapTheme] = useState(AppUtils.resolveOnMapTheme())
    const [systemPrefersDark, setSystemPrefersDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
    const [popup, setPopup] = useState({open: false, hasHeader: false})
    const effectiveThemeMode = theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme
    const effectiveOnMapTheme = AppUtils.resolveOnMapTheme(onMapTheme, effectiveThemeMode)

    useEffect(() => {
        /**
         * Apply the selected application and on-map themes.
         *
         * @returns {void} No return value.
         */
        const applyCurrentTheme = () => {
            const resolvedOnMapTheme = AppUtils.setTheme(theme, brandColor, onMapTheme)
            localStorage.setItem(AppUtils.ON_MAP_THEME_STORAGE_KEY, resolvedOnMapTheme)
        }

        applyCurrentTheme()
        localStorage.setItem(AppUtils.THEME_STORAGE_KEY, theme)
        localStorage.setItem(AppUtils.BRAND_COLOR_STORAGE_KEY, brandColor)
        localStorage.setItem(AppUtils.ON_MAP_THEME_STORAGE_KEY, AppUtils.resolveOnMapTheme(onMapTheme, theme))

        if (theme === 'system') {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
            /**
             * Follow system display mode and apply the matching winter variant.
             *
             * @param {MediaQueryListEvent} event - Updated system color-scheme preference.
             * @returns {void} No return value.
             */
            const handleSystemThemeChange = event => {
                setSystemPrefersDark(event.matches)
                applyCurrentTheme()
            }

            return attachMediaQueryChangeListener(mediaQuery, handleSystemThemeChange)
        }
    }, [theme, brandColor, onMapTheme])

    useEffect(() => {
        /**
         * Toggle the popup and choose its header from the request source.
         *
         * @param {CustomEvent} event - Popup toggle request.
         * @returns {void} No return value.
         */
        const handleToggleRequest = event => {
            setPopup(current => {
                if (current.open) {
                    return {...current, open: false, hasHeader: false}
                }

                const openedByShortcut = event.detail?.source === 'shortcut'
                return {
                    open: true,
                    hasHeader: openedByShortcut,
                }
            })
        }

        window.addEventListener(THEME_SETTINGS_TOGGLE_EVENT, handleToggleRequest)
        return () => window.removeEventListener(THEME_SETTINGS_TOGGLE_EVENT, handleToggleRequest)
    }, [])

    useEffect(() => {
        if (!popup.open) {
            return undefined
        }

        /**
         * Close the popup for outside clicks while allowing palette triggers to toggle it.
         *
         * @param {PointerEvent} event - Outside pointer event.
         * @returns {void} No return value.
         */
        const handleOutsidePointerDown = event => {
            const path = event.composedPath?.() ?? [event.target]
            const clickedPopup = path.some(target => target?.matches?.('.lgs--theme-settings-popup'))
            const clickedTrigger = path.some(target => target?.matches?.('.lgs--theme-selector-trigger'))

            if (!clickedPopup && !clickedTrigger) {
                setPopup(current => ({...current, open: false, hasHeader: false}))
            }
        }

        document.addEventListener('pointerdown', handleOutsidePointerDown, true)
        return () => document.removeEventListener('pointerdown', handleOutsidePointerDown, true)
    }, [popup.open])

    /**
     * Close the shared appearance popup.
     *
     * @returns {void} No return value.
     */
    const closePopup = () => {
        setPopup(current => ({...current, open: false, hasHeader: false}))
    }

    /**
     * Apply a brand color and close the popup.
     *
     * @param {string} value - Selected brand color.
     * @returns {void} No return value.
     */
    const handleBrandSelect = value => {
        setBrandColor(value)
        closePopup()
    }

    /**
     * Apply a seasonal palette and close the popup.
     *
     * @param {string} value - Selected seasonal palette.
     * @returns {void} No return value.
     */
    const handleSeasonSelect = value => {
        setOnMapTheme(value)
        closePopup()
    }

    /**
     * Apply an application theme mode and close the popup.
     *
     * @param {string} value - Selected theme mode.
     * @returns {void} No return value.
     */
    const handleThemeSelect = value => {
        const resolvedOnMapTheme = AppUtils.resolveOnMapTheme(onMapTheme, value)
        setTheme(value)
        if (value === 'system') {
            setSystemPrefersDark(window.matchMedia('(prefers-color-scheme: dark)').matches)
        }
        if (resolvedOnMapTheme !== onMapTheme) {
            setOnMapTheme(resolvedOnMapTheme)
        }
        closePopup()
    }

    return (
        <>
            <span
                id={THEME_SETTINGS_SHORTCUT_ANCHOR_ID}
                className="lgs--theme-settings-anchor"
                aria-hidden="true"
            />
            <PopupDrawer
                active={popup.open}
                anchor={THEME_SETTINGS_SHORTCUT_ANCHOR_ID}
                onRequestClose={closePopup}
                closeOnOutsidePointerDown={false}
                popupProps={{placement: 'bottom-end', distance: 8}}
                header={popup.hasHeader ? UI_LABELS.colorsAndTheme : null}
                headerActions={popup.hasHeader ? (
                    <WaButton
                        id="lgs-theme-settings-close"
                        appearance="plain"
                        slot="header-actions"
                        aria-label={UI_ACTIONS.close.label}
                        onClick={closePopup}
                    >
                        <WaIcon size="s" {...UI_ACTIONS.close.icon}/>
                    </WaButton>
                ) : null}
                cardClassName="lgs--theme-settings-popup"
            >
                <div className="lgs--theme-settings-layout">
                    <section className="lgs--theme-settings-group lgs--theme-settings-brand-group">
                        <h3>{'Brand'}</h3>
                        <div className="lgs--theme-settings-options">
                            {BRAND_OPTIONS.map(option => (
                                <WaButton
                                    key={option.value}
                                    size="s"
                                    variant={option.value === brandColor ? 'brand' : 'neutral'}
                                    appearance={option.value === brandColor ? 'outlined' : 'plain'}
                                    aria-pressed={option.value === brandColor}
                                    onClick={() => handleBrandSelect(option.value)}
                                >
                                    <span className="lgs--brand-option">
                                        <span className="lgs-brand-color-swatch" style={{'--swatch-color': option.swatch}}/>
                                        <span>{option.label}</span>
                                    </span>
                                </WaButton>
                            ))}
                        </div>
                    </section>
                    <WaDivider
                        className="lgs--theme-settings-column-divider"
                        orientation="vertical"
                    />
                    <WaDivider className="lgs--theme-settings-mobile-divider"/>
                    <section className="lgs--theme-settings-group lgs--theme-settings-season-group">
                        <h3>{'Season'}</h3>
                        <div className="lgs--theme-settings-options">
                            {ON_MAP_THEME_OPTIONS
                                .filter(option => !option.mode || option.mode === effectiveThemeMode)
                                .map(option => (
                                    <WaButton
                                        key={option.value}
                                        size="s"
                                        variant={option.value === effectiveOnMapTheme ? 'brand' : 'neutral'}
                                        appearance={option.value === effectiveOnMapTheme ? 'outlined' : 'plain'}
                                        aria-pressed={option.value === effectiveOnMapTheme}
                                        onClick={() => handleSeasonSelect(option.value)}
                                    >
                                        <span className="lgs--brand-option">
                                            <span className="lgs-theme-color-swatch" style={{'--swatch-color': option.swatch}}/>
                                            <span>{option.label}</span>
                                        </span>
                                    </WaButton>
                                ))}
                        </div>
                        <WaDivider className="lgs--theme-settings-section-divider"/>
                        <h3>{'Theme'}</h3>
                        <div className="lgs--theme-settings-options">
                            {THEME_OPTIONS.map(option => (
                                <WaButton
                                    key={option.value}
                                    size="s"
                                    variant={option.value === theme ? 'brand' : 'neutral'}
                                    appearance={option.value === theme ? 'outlined' : 'plain'}
                                    aria-pressed={option.value === theme}
                                    onClick={() => handleThemeSelect(option.value)}
                                >
                                    <WaIcon
                                        name={option.icon}
                                        variant="regular"
                                        aria-hidden="true"
                                    />
                                    <span>{option.label}</span>
                                </WaButton>
                            ))}
                        </div>
                    </section>
                </div>
            </PopupDrawer>
            {popup.hasHeader && (
                <WaTooltip for="lgs-theme-settings-close" placement="left">
                    {UI_ACTIONS.close.label}
                </WaTooltip>
            )}
        </>
    )
}
