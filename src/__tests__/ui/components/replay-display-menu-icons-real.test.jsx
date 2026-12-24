/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-display-menu-icons-real.test.jsx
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

import {cleanup, render, waitFor} from '@testing-library/react'
import '@awesome.me/webawesome/dist/components/button/button.js'
import '@awesome.me/webawesome/dist/components/icon/icon.js'
import {afterEach, describe, expect, it} from 'vitest'
import {getIconLibrary, registerIconLibrary, unregisterIconLibrary} from '@awesome.me/webawesome/dist/components/icon/library.js'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {registerLGS1920IconLibrary} from '@Utils/LGS1920IconLibrary'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'

const defaultIconLibrary = getIconLibrary('default')

afterEach(() => {
    cleanup()
    unregisterIconLibrary(LGS1920_ICON_LIBRARY)
    registerIconLibrary('default', defaultIconLibrary)
})

describe('Replay display menu icons with the Web Awesome renderer', () => {
    it('resolves normal and slash icons in the Web Awesome button start slots', async () => {
        registerLGS1920IconLibrary()
        const view = render(<div/>)
        const iconProps = [
            UI_ACTIONS.replayCamPreview.icon,
            UI_ACTIONS.replayCamPreview.iconWhenVisible,
            UI_ACTIONS.replayCamBall.icon,
            UI_ACTIONS.replayCamBall.iconWhenVisible,
        ]
        const buttons = iconProps.map(props => {
            const button = document.createElement('wa-button')
            const icon = document.createElement('wa-icon')
            icon.slot = 'start'
            Object.entries(props).forEach(([name, value]) => icon.setAttribute(name, value))
            button.append(icon)
            button.append(props.name)
            view.container.append(button)
            return {button, icon}
        })

        expect(buttons.map(({icon}) => icon.name)).toEqual([
            'drone', 'drone-slash', 'circle-dot', 'circle-dot-slash',
        ])
        expect(buttons[1].icon.library).toBe(LGS1920_ICON_LIBRARY)
        expect(buttons[3].icon.library).toBe(LGS1920_ICON_LIBRARY)
        const iconSources = await Promise.all(iconProps.map(async props => {
            const library = getIconLibrary(props.library ?? 'default')
            return library.resolver(props.name, props.family, props.variant)
        }))

        expect(iconSources.every(source => source.startsWith('data:image/svg+xml,'))).toBe(true)
        expect(iconSources.map(source => decodeURIComponent(source).includes('<path'))).toEqual([
            true, true, true, true,
        ])

        await waitFor(() => {
            buttons.forEach(({button, icon}) => {
                expect(button.shadowRoot?.querySelector('slot[name="start"]')?.assignedElements().includes(icon)).toBe(true)
            })
        })
    })
})
