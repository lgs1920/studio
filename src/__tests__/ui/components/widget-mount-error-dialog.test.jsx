/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-mount-error-dialog.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-19
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    /** Render the custom trigger with its accessible action label. */
    WaButton: ({children, onClick, slot, variant, ...props}) => (
        <button data-slot={slot} data-variant={variant} onClick={onClick} {...props}>{children}</button>
    ),
    WaCallout: ({children}) => <div>{children}</div>,
    /** Render the copy host in the dialog's header-actions slot. */
    WaCopyButton: ({children, slot, value}) => <div data-copy-value={value} slot={slot}>{children}</div>,
    WaDetails: ({children}) => <div>{children}</div>,
    WaDialog: ({children, className, label, onWaHide, open}) => (
        <div aria-label={label} className={className} data-open={open} role="dialog">
            <button aria-label="Close dialog" onClick={onWaHide}/>
            {children}
        </div>
    ),
    WaIcon: ({name, slot}) => <span data-icon={name} data-slot={slot}/>,
    WaTextarea: () => null,
}))

vi.mock('@Components/MainUI/LGSScrollbars', () => ({
    LGSScrollbars: ({children}) => <>{children}</>,
}))

import { WidgetMountErrorDialog } from '@Components/MainUI/video/WidgetMountErrorDialog'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'

describe('WidgetMountErrorDialog', () => {
    afterEach(() => cleanup())

    it('uses the application Web Awesome theme for the timeout dialog', () => {
        render(
            <WidgetMountErrorDialog
                open
                error={{missing: ['stats-widget'], timeoutMs: 5000}}
                action="record"
                onConfirm={vi.fn()}
                onCancel={vi.fn()}
            />,
        )

        const dialog = screen.getByRole('dialog', {name: 'Widgets not mounted'})
        expect(dialog.dataset.open).toBe('true')
        expect(dialog.className).toContain('wa-theme-lgs1920')
        expect(dialog.className).toContain('widget-mount-error-dialog')
        expect(screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label}).parentElement?.getAttribute('slot')).toBe('header-actions')
        expect(screen.getByText('Complete diagnostic report')).not.toBeNull()
        expect(screen.getByText('stats-widget', {exact: true})).not.toBeNull()
    })

    it('routes dialog and action button clicks to their callbacks', () => {
        const onConfirm = vi.fn()
        const onCancel = vi.fn()
        render(
            <WidgetMountErrorDialog
                open
                error={{missing: ['stats-widget'], timeoutMs: 5000}}
                action="record"
                onConfirm={onConfirm}
                onCancel={onCancel}
            />,
        )

        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}))
        fireEvent.click(screen.getByRole('button', {name: 'Record anyway'}))
        fireEvent.click(screen.getByRole('button', {name: UI_ACTIONS.copyErrorDetails.label}))
        fireEvent.click(screen.getByRole('button', {name: 'Close dialog'}))

        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).toHaveBeenCalledTimes(2)
    })

    it('portals the dialog outside a pointer-events-disabled tools container', () => {
        const onConfirm = vi.fn()
        const onCancel = vi.fn()
        const {container} = render(
            <div id="lgs-tools-ui" style={{pointerEvents: 'none'}}>
                <WidgetMountErrorDialog
                    open
                    error={{missing: ['stats-widget'], timeoutMs: 5000}}
                    action="record"
                    onConfirm={onConfirm}
                    onCancel={onCancel}
                />
            </div>,
        )

        const dialog = screen.getByRole('dialog', {name: 'Widgets not mounted'})
        expect(container.querySelector('#lgs-tools-ui').contains(dialog)).toBe(false)
        expect(dialog.parentElement).toBe(document.body)

        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}))
        fireEvent.click(screen.getByRole('button', {name: 'Record anyway'}))

        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })
})
