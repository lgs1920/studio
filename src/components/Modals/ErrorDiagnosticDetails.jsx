/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ErrorDiagnosticDetails.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-19
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaCopyButton, WaDetails, WaIcon } from '@awesome.me/webawesome/dist/react'
import { useEffect, useRef, useState } from 'react'
import './style.css'

/**
 * Keep slotted copy control events from activating the surrounding details summary.
 * @param {Event} event - Native click or keyboard event from the copy control.
 */
const stopDetailsInteraction = event => {
    event.stopPropagation()
    if (event.type === 'click') {
        event.preventDefault()
    }
}

/**
 * Renders an expandable and copyable diagnostic report inside an error dialog.
 * @param {Object} props
 * @param {Object} props.diagnostic
 * @param {string} props.id
 * @param {string} [props.summary]
 * @returns {JSX.Element}
 */
export const ErrorDiagnosticDetails = ({diagnostic, id, summary = 'Complete diagnostic report'}) => {
    const [open, setOpen] = useState(false)
    const _copyBoundary = useRef(null)
    const details = diagnostic?.details ?? ''

    useEffect(() => {
        const element = _copyBoundary.current
        if (!open || !element) {
            return undefined
        }

        // Native listeners run at the slotted boundary before wa-details handles its shadow-root summary events.
        element.addEventListener('click', stopDetailsInteraction)
        element.addEventListener('keydown', stopDetailsInteraction)

        return () => {
            element.removeEventListener('click', stopDetailsInteraction)
            element.removeEventListener('keydown', stopDetailsInteraction)
        }
    }, [open])

    return (
        <WaDetails
            open={open}
            summary={summary}
            onWaShow={() => setOpen(true)}
            onWaHide={() => setOpen(false)}
            className="error-diagnostic-details"
        >
            <span slot="summary" className="error-diagnostic-summary">
                <span>{summary}</span>
                {open && (
                    <span ref={_copyBoundary}>
                        <WaCopyButton
                            from={id}
                            copyLabel={UI_ACTIONS.copyErrorDetails.label}
                            successLabel={UI_ACTIONS.errorDetailsCopied.label}
                            errorLabel={UI_ACTIONS.errorDetailsCopyFailed.label}
                        >
                            <WaIcon slot="copy-icon" size="s" {...UI_ACTIONS.copyErrorDetails.icon}/>
                            <WaIcon slot="success-icon" size="s" {...UI_ACTIONS.errorDetailsCopied.icon}/>
                            <WaIcon slot="error-icon" size="s" {...UI_ACTIONS.errorDetailsCopyFailed.icon}/>
                        </WaCopyButton>
                    </span>
                )}
            </span>
            <div className="error-diagnostic-report">
                <LGSScrollbars>
                    <pre id={id}>{details}</pre>
                </LGSScrollbars>
            </div>
        </WaDetails>
    )
}
