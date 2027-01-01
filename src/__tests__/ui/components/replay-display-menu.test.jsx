/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-display-menu.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, waitFor} from '@testing-library/react'
import '@awesome.me/webawesome/dist/components/icon/icon.js'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {getIconLibrary, registerIconLibrary, unregisterIconLibrary} from '@awesome.me/webawesome/dist/components/icon/library.js'
import {registerLGS1920IconLibrary} from '@Utils/LGS1920IconLibrary'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'
import {proxy} from 'valtio'
import {readFileSync} from 'node:fs'
import {ReplayDisplayMenu} from '@Components/MainUI/widgets/ReplayDisplayMenu'

vi.mock('@Components/MainUI/widgets/ReplayWidgetGuideDropdown', () => ({ReplayWidgetGuideDropdown: () => null}))
vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, id, className, onClick, 'aria-label': ariaLabel, 'aria-pressed': ariaPressed}) => (
        <button id={id} className={className} aria-label={ariaLabel} aria-pressed={ariaPressed} onClick={onClick}>
            {children}
        </button>
    ),
    WaTooltip: () => null,
    WaNumberInput: ({value, onInput}) => <input type="number" value={value} onInput={onInput} readOnly/>,
    WaIcon: props => <wa-icon {...props}/>,
    WaPopover: ({children}) => <div>{children}</div>,
}))

const initialLgs = globalThis.lgs
const defaultIconLibrary = getIconLibrary('default')

beforeEach(() => {
    registerLGS1920IconLibrary()
    vi.stubGlobal('fetch', async source => {
        const sourceUrl = String(source)
        if (!sourceUrl.startsWith('data:image/svg+xml,')) {
            return {ok: false, status: 404, text: async () => ''}
        }

        const encodedSvg = sourceUrl.slice('data:image/svg+xml,'.length)
        return {ok: true, text: async () => decodeURIComponent(encodedSvg)}
    })
})

afterEach(() => {
    cleanup()
    globalThis.lgs = initialLgs
    vi.unstubAllGlobals()
    unregisterIconLibrary(LGS1920_ICON_LIBRARY)
    registerIconLibrary('default', defaultIconLibrary)
})

describe('ReplayDisplayMenu', () => {
    it('shows the size field only while the Grid option is pressed', async () => {
        const grid = proxy({enabled: false, snap: false, size: 20})
        globalThis.lgs = {
            settings: {ui: {widgets: {grid}, replay: proxy({})}},
            stores: {replay: proxy({})},
        }
        const view = render(<ReplayDisplayMenu/>)
        const toggle = view.getByText('Grid')
        expect(view.getByRole('button', {name: 'View'}).classList.contains('replay-display-menu__trigger')).toBe(true)
        expect(toggle.classList.contains('replay-display-menu__action')).toBe(true)
        expect(view.queryByRole('spinbutton')).toBeNull()

        await act(async () => fireEvent.click(toggle))
        expect(toggle.getAttribute('aria-pressed')).toBe('true')
        expect(view.getByRole('spinbutton').value).toBe('20')

        await act(async () => fireEvent.click(toggle))
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        expect(view.queryByRole('spinbutton')).toBeNull()
    })

    it.each(['basic', 'expert'])('keeps the CamBall and drone preview toggles independent in %s mode', async mode => {
        const otherMode = mode === 'basic' ? 'expert' : 'basic'
        const replaySettings = proxy({
            userMode: mode,
            camBallVisibility: {basic: true, expert: true},
            camPreviewVisible: true,
        })
        globalThis.lgs = {
            settings: {ui: {replay: replaySettings}},
            stores: {replay: proxy({})},
        }

        const view = render(<ReplayDisplayMenu/>)
        const camBallButton = view.getByRole('button', {name: 'CamBall'})
        const camPreviewButton = view.getByRole('button', {name: 'Cam preview'})
        /** Return the real Web Awesome icon rendered inside a Replay visibility control. */
        const getIcon = button => button.querySelector('wa-icon')
        const getIconName = button => getIcon(button)?.name
        const getIconPath = button => getIcon(button)?.shadowRoot?.querySelector('svg[part="svg"] path[d]')
            ?.getAttribute('d')

        await Promise.all([camBallButton, camPreviewButton].map(button => waitFor(() => {
            expect(getIconPath(button)).toBeTruthy()
        })))

        expect(camBallButton.getAttribute('aria-pressed')).toBe('true')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('true')
        expect(getIconName(camBallButton)).toBe('circle-dot-slash')
        expect(getIconName(camPreviewButton)).toBe('drone-slash')
        expect(getIcon(camBallButton)?.library).toBe(LGS1920_ICON_LIBRARY)
        expect(getIcon(camPreviewButton)?.library).toBe(LGS1920_ICON_LIBRARY)
        const visibleCamBallIcon = getIcon(camBallButton)
        const visibleCamPreviewIcon = getIcon(camPreviewButton)
        const visibleCamBallPath = getIconPath(camBallButton)
        const visibleCamPreviewPath = getIconPath(camPreviewButton)

        await act(async () => fireEvent.click(camBallButton))

        expect(replaySettings.camBallVisibility[mode]).toBe(false)
        expect(replaySettings.camBallVisibility[otherMode]).toBe(true)
        expect(replaySettings.camPreviewVisible).toBe(true)
        expect(camBallButton.getAttribute('aria-pressed')).toBe('false')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('true')
        expect(getIconName(camBallButton)).toBe('circle-dot')
        expect(getIconName(camPreviewButton)).toBe('drone-slash')
        expect(getIcon(camBallButton)).not.toBe(visibleCamBallIcon)
        expect(getIcon(camPreviewButton)).toBe(visibleCamPreviewIcon)
        await waitFor(() => {
            expect(getIconPath(camBallButton)).not.toBe(visibleCamBallPath)
        })
        expect(getIconPath(camPreviewButton)).toBe(visibleCamPreviewPath)

        await act(async () => fireEvent.click(camPreviewButton))

        expect(replaySettings.camBallVisibility[mode]).toBe(false)
        expect(replaySettings.camPreviewVisible).toBe(false)
        expect(camBallButton.getAttribute('aria-pressed')).toBe('false')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('false')
        expect(getIconName(camBallButton)).toBe('circle-dot')
        expect(getIconName(camPreviewButton)).toBe('drone')
        expect(getIcon(camPreviewButton)).not.toBe(visibleCamPreviewIcon)
        await waitFor(() => {
            expect(getIconPath(camPreviewButton)).not.toBe(visibleCamPreviewPath)
        })

        await act(async () => fireEvent.click(camBallButton))

        expect(replaySettings.camBallVisibility[mode]).toBe(true)
        expect(replaySettings.camPreviewVisible).toBe(false)
        expect(camBallButton.getAttribute('aria-pressed')).toBe('true')
        expect(camPreviewButton.getAttribute('aria-pressed')).toBe('false')
        expect(getIconName(camBallButton)).toBe('circle-dot-slash')
        expect(getIconName(camPreviewButton)).toBe('drone')

        await act(async () => fireEvent.click(camPreviewButton))

        expect(replaySettings.camBallVisibility[mode]).toBe(true)
        expect(replaySettings.camPreviewVisible).toBe(true)
        expect(getIconName(camBallButton)).toBe('circle-dot-slash')
        expect(getIconName(camPreviewButton)).toBe('drone-slash')
        await waitFor(() => {
            expect(getIconPath(camBallButton)).toBe(visibleCamBallPath)
            expect(getIconPath(camPreviewButton)).toBe(visibleCamPreviewPath)
        })
    })

    it.each(['basic', 'expert'])('stores positioning-pad visibility independently for %s mode', async mode => {
        const otherMode = mode === 'basic' ? 'expert' : 'basic'
        const replaySettings = proxy({
            userMode: mode,
            cameraPositioningVisibility: {[mode]: true, [otherMode]: true},
        })
        globalThis.lgs = {
            settings: {ui: {replay: replaySettings}},
            stores: {replay: proxy({})},
        }

        const view = render(<ReplayDisplayMenu/>)
        const positioningButton = view.getByRole('button', {name: 'Pivot positioning'})

        expect(positioningButton.getAttribute('aria-pressed')).toBe('true')

        await act(async () => fireEvent.click(positioningButton))

        expect(replaySettings.cameraPositioningVisibility[mode]).toBe(false)
        expect(replaySettings.cameraPositioningVisibility[otherMode]).toBe(true)
        expect(positioningButton.getAttribute('aria-pressed')).toBe('false')

        await act(async () => fireEvent.click(positioningButton))

        expect(replaySettings.cameraPositioningVisibility[mode]).toBe(true)
        expect(replaySettings.cameraPositioningVisibility[otherMode]).toBe(true)
    })
})

it('keeps Display and select rows equally spaced across branded hover and selection states', () => {
    const theme = readFileSync('src/assets/css/theme.css', 'utf8')
    const mapTheme = readFileSync('src/assets/css/themes/wa-lgs1920-on-map.css', 'utf8')
    const styles = theme.slice(theme.indexOf('wa-option,\n.replay-display-menu__content'))
    const rows = styles.slice(0, styles.indexOf('@media'))
    expect(rows).toContain('--lgs-select-option-hover-bg-color: color-mix(in oklab, var(--wa-color-brand-fill-loud)')
    expect(rows).toContain('--lgs-select-option-current-bg-color: var(--wa-color-brand-fill-normal)')
    expect(rows).toContain('--lgs-select-option-current-color: var(--wa-color-brand-on-normal)')
    expect(rows).toContain('margin-block: 1px')
    expect(rows).toContain('padding-block: 0.375em')
    const selected = styles.slice(styles.indexOf('wa-option[aria-selected="true"]')).split('}')[0]
    expect(selected).toContain('background-color: var(--lgs-select-option-current-bg-color)')
    expect(selected).not.toContain('margin-block')
    expect(mapTheme).toContain(':not(.replay-display-menu__action, .replay-display-menu__guide-trigger)')
    expect(mapTheme).not.toMatch(/(?:wa-option|\.replay-display-menu :is\(\.replay-display-menu__action)[^{\n]*:hover[^{}]*\{[^}]*--lgs-card-on-map-hover-bg-color/)
})
