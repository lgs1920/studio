/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: drawer-expert-replay.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {DrawerExpertReplay} from '@Components/JourneyReplay/DrawerExpertReplay'
import {cleanup, render, screen, within} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

const drawerHarness = vi.hoisted(() => ({props: null}))

vi.mock('@Components/WaDrawerNonModal', () => ({
    default: props => {
        drawerHarness.props = props
        return <wa-drawer {...props}>{props.children}</wa-drawer>
    },
}))

vi.mock('@Components/JourneyReplay/JourneyReplayDrawer', () => ({
    JourneyReplayDrawer: ({embedded, embeddedPanel, advancedCameraActionPortalTarget}) => (
        <div data-testid="replay-settings-content"
             data-embedded={String(embedded)}
             data-embedded-panel={embeddedPanel}
             data-camera-action-target={advancedCameraActionPortalTarget?.id ?? ''}/>
    ),
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaIcon: ({name, variant, library, 'aria-hidden': ariaHidden}) => (
        <wa-icon name={name} variant={variant} library={library} aria-hidden={ariaHidden}/>
    ),
}))

describe('DrawerExpertReplay', () => {
    afterEach(() => {
        cleanup()
        drawerHarness.props = null
    })

    it('blocks drawer close requests and uses its configured split slot', () => {
        const actionTarget = document.createElement('div')
        actionTarget.id = 'advanced-camera-actions'

        const {rerender} = render(
            <DrawerExpertReplay
                panelSlot="end"
                advancedCameraActionPortalTarget={actionTarget}
            />,
        )

        const panel = screen.getByTestId('replay-settings-content').parentElement
        const drawer = panel?.closest('wa-drawer')
        expect(drawer?.slot).toBe('end')
        expect(drawer?.classList.contains('drawer-expert-replay')).toBe(true)
        expect(drawer?.classList.contains('wa-theme-lgs1920')).toBe(true)
        const title = drawer.querySelector('.drawer-expert-replay__title')
        expect(title?.textContent).toBe('Replay Expert')
        expect(title.querySelector('wa-icon')?.getAttribute('name')).toBe('drone-expert')
        expect(title.querySelector('wa-icon')?.getAttribute('variant')).toBe('solid')
        expect(title.querySelector('wa-icon')?.getAttribute('library')).toBe('lgs1920')

        const drawerProps = drawerHarness.props
        expect(drawerProps).toMatchObject({
            open: true,
            label: 'Replay Expert',
            lightDismiss: false,
            placement: 'end',
        })
        expect(drawerProps.withoutHeader).not.toBe(true)
        const preventDefault = vi.fn()
        drawerProps.onWaHide({preventDefault})
        expect(preventDefault).toHaveBeenCalledOnce()

        const content = within(drawer).getByTestId('replay-settings-content')
        expect(content.dataset).toMatchObject({
            embedded: 'true',
            embeddedPanel: 'expert',
            cameraActionTarget: 'advanced-camera-actions',
        })

        const updatedActionTarget = document.createElement('div')
        updatedActionTarget.id = 'updated-advanced-camera-actions'
        rerender(
            <DrawerExpertReplay
                panelSlot="start"
                advancedCameraActionPortalTarget={updatedActionTarget}
            />,
        )

        const updatedDrawer = screen.getByTestId('replay-settings-content').closest('wa-drawer')
        expect(updatedDrawer?.slot).toBe('start')
        expect(drawerHarness.props.placement).toBe('start')
        expect(screen.getByTestId('replay-settings-content').dataset.cameraActionTarget)
            .toBe('updated-advanced-camera-actions')
    })
})
