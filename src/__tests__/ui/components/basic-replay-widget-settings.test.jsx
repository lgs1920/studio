// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: basic-replay-widget-settings.test.jsx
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

import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaIcon: ({name}) => <span data-icon={name}/>,
    WaSwitch: ({checked, id, onChange}) => (
        <input
            id={id}
            type="checkbox"
            checked={checked}
            onChange={event => onChange({currentTarget: {checked: event.currentTarget.checked}})}
        />
    ),
}))

import {BasicReplayWidgetSettings} from '@Components/MainUI/video/toolbox/BasicReplayWidgetSettings'

describe('BasicReplayWidgetSettings', () => {
    afterEach(() => cleanup())

    it('shows the Basic widget visibility settings and forwards Dynamic Stats changes', () => {
        const onVisibilityChange = vi.fn()
        render(
            <BasicReplayWidgetSettings
                visibility={{showCompass: true, showDynamicStats: true, showProfile: false}}
                onVisibilityChange={onVisibilityChange}
            />,
        )

        expect(screen.getByRole('checkbox', {name: 'Show Compass'}).checked).toBe(true)
        const dynamicStatsSwitch = screen.getByRole('checkbox', {name: 'Show Dynamic Stats'})
        expect(dynamicStatsSwitch.checked).toBe(true)
        expect(screen.getByRole('checkbox', {name: 'Show Profile'}).checked).toBe(false)

        fireEvent.click(dynamicStatsSwitch)

        expect(onVisibilityChange).toHaveBeenCalledWith('showDynamicStats', {
            currentTarget: {checked: false},
        })
    })
})
