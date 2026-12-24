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
 * Last modified: 2026-12-24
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
    /** Render a deterministic copy control with the installed component's source lookup contract. */
    WaCopyButton: ({children, copyLabel, from}) => (
        <button
            aria-label={copyLabel}
            data-copy-from={from}
            ref={element => {
                if (!element) {
                    return
                }

                element.onclick = () => navigator.clipboard.writeText(document.getElementById(from)?.textContent ?? '')
            }}
            type="button"
        >
            {children}
        </button>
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
    /** Render the named icon slot for action assertions. */
    WaIcon: ({name, slot}) => <span data-icon={name} data-slot={slot}/>,
}))

import {ErrorDiagnosticDetails} from '@Components/Modals/ErrorDiagnosticDetails'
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

    it('copies the diagnostic and keeps details open when the copy button is clicked', () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value:        {writeText},
        })

        render(<ErrorDiagnosticDetails
            diagnostic={{details: 'The diagnostic stack trace'}}
            id="error-diagnostic-details"
        />)

        const summary = screen.getByTestId('error-diagnostic-summary')
        fireEvent.click(summary)
        const clickWasNotPrevented = fireEvent.click(screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label}))

        expect(clickWasNotPrevented).toBe(false)
        expect(writeText).toHaveBeenCalledWith('The diagnostic stack trace')
        expect(summary.parentElement.dataset.open).toBe('true')
    })

    it('keeps details open when keyboard events reach the copy control', () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value:        {writeText},
        })

        render(<ErrorDiagnosticDetails
            diagnostic={{details: 'The diagnostic stack trace'}}
            id="error-diagnostic-details"
        />)

        const summary = screen.getByTestId('error-diagnostic-summary')
        fireEvent.click(summary)
        fireEvent.keyDown(screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label}), {key: 'Enter'})

        expect(summary.parentElement.dataset.open).toBe('true')
        expect(writeText).not.toHaveBeenCalled()
    })
})
