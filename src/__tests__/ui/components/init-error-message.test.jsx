/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: init-error-message.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-07
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@Components/MainUI/LGSScrollbars', () => ({
    LGSScrollbars: ({children}) => <>{children}</>,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <a {...props}>{children}</a>,
    WaCallout: ({children}) => <div>{children}</div>,
    /** Render the diagnostic copy action in its parent dialog's header slot. */
    WaCopyButton: ({copyLabel, slot, value}) => (
        <button aria-label={copyLabel} data-copy-value={value} slot={slot} type="button"/>
    ),
    WaDetails: ({children}) => <div>{children}</div>,
    WaDialog: ({children}) => <div role="dialog">{children}</div>,
    WaIcon: () => null,
    WaTextarea: () => null,
}))

import { InitErrorMessage } from '@Components/InitErrorMessage'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'

describe('InitErrorMessage', () => {
    afterEach(() => {
        cleanup()
        globalThis.lgs = undefined
    })

    it('provides a backend support mailto link with the expected subject', () => {
        globalThis.lgs = {
            servers: {
                studio: {
                    name: 'LGS1920 Studio',
                },
            },
        }

        render(<InitErrorMessage error={{
            message: 'Backend server is unreachable',
            stack: 'Backend stack trace',
        }}/>)

        expect(screen.getByRole('link', {name: 'Contact Support'}).getAttribute('href')).toBe(
            `mailto:studio@lgs1920.fr?subject=${encodeURIComponent('[Studio] Backend stopped')}&body=${encodeURIComponent('Error: Backend server is unreachable\n\nDetails:\nBackend stack trace')}`,
        )
    })

    it('renders safe HTML in the error callout', () => {
        const {container} = render(<InitErrorMessage error={{message: '<strong>Backend failed</strong><script>alert(1)</script>'}}/>)

        expect(container.querySelector('strong')?.textContent).toBe('Backend failed')
        expect(container.querySelector('script')).toBeNull()
    })

    it('keeps the initialization error dialog open when its header copy action is clicked', () => {
        render(<InitErrorMessage error={{message: 'Backend server is unreachable', stack: 'Backend stack trace'}}/>)

        const dialog = screen.getByRole('dialog')
        const copyButton = screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label})
        expect(copyButton.getAttribute('slot')).toBe('header-actions')
        expect(copyButton.getAttribute('data-copy-value')).toContain('Backend server is unreachable')
        fireEvent.click(copyButton)

        expect(screen.getByRole('dialog')).toBe(dialog)
    })
})
