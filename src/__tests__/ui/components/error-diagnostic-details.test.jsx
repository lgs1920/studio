/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: error-diagnostic-details.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/MainUI/LGSScrollbars', () => ({
    LGSScrollbars: ({children}) => <>{children}</>,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    /** Render the custom trigger as an accessible native button. */
    WaButton: ({children, ...props}) => <button type="button" {...props}>{children}</button>,
    /** Model the copy event bubbling from a custom trigger inside the component. */
    WaCopyButton: ({children, slot, value}) => (
        <div
            data-copy-value={value}
            slot={slot}
            onClick={() => navigator.clipboard.writeText(value)}
        >
            {children}
        </div>
    ),
    /** Model Web Awesome's native summary handlers before React's delegated handlers. */
    WaDetails: ({children, onWaHide, onWaShow, open, summary: detailsSummary, ...props}) => {
        const childElements = Array.isArray(children) ? children : [children]
        const summaryElement = childElements.find(child => child?.props?.slot === 'summary')
        const contentElements = childElements.filter(child => child !== summaryElement)
        /** Toggle the mock details panel from its native summary boundary. */
        const toggle = () => open ? onWaHide?.() : onWaShow?.()

        return (
            <div {...props} data-open={open}>
                <div
                    data-testid="error-diagnostic-summary"
                    ref={element => {
                        if (!element) {
                            return
                        }

                        element.onclick = toggle
                        element.onkeydown = event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                toggle()
                            }
                        }
                    }}
                >
                    {summaryElement ?? detailsSummary}
                </div>
                {open && <div data-testid="error-diagnostic-content">{contentElements}</div>}
            </div>
        )
    },
    /** Close only when a dialog action explicitly requests dismissal. */
    WaDialog: ({children, label, onWaHide, open}) => (
        <div
            aria-label={label}
            data-open={open}
            onClick={event => {
                if (event.target.closest('[data-drawer="close"]')) {
                    onWaHide?.()
                }
            }}
            role="dialog"
        >
            {children}
        </div>
    ),
    /** Render the named icon slot for action assertions. */
    WaIcon: ({name, slot}) => <span data-icon={name} data-slot={slot}/>,
}))

import {ErrorDiagnosticCopyButton, ErrorDiagnosticDetails} from '@Components/Modals/ErrorDiagnosticDetails'
import {WaDialog} from '@awesome.me/webawesome/dist/react'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'

describe('ErrorDiagnosticDetails', () => {
    let originalClipboardDescriptor

    beforeEach(() => {
        originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    })

    afterEach(() => {
        cleanup()
        if (originalClipboardDescriptor) {
            Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor)
        } else {
            delete navigator.clipboard
        }
    })

    it('copies from the dialog header and leaves the dialog open', () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        const onWaHide = vi.fn()
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value:        {writeText},
        })

        render(
            <WaDialog label="Error details" onWaHide={onWaHide} open>
                <ErrorDiagnosticCopyButton diagnostic={{details: 'The diagnostic stack trace'}}/>
                <ErrorDiagnosticDetails
                    diagnostic={{details: 'The diagnostic stack trace'}}
                    id="error-diagnostic-details"
                />
            </WaDialog>,
        )

        const copyButton = screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label})
        expect(copyButton.parentElement?.getAttribute('slot')).toBe('header-actions')
        expect(copyButton.parentElement?.getAttribute('data-copy-value')).toBe('The diagnostic stack trace')
        fireEvent.click(copyButton)

        expect(writeText).toHaveBeenCalledWith('The diagnostic stack trace')
        expect(screen.getByRole('dialog').dataset.open).toBe('true')
        expect(onWaHide).not.toHaveBeenCalled()
    })
})
