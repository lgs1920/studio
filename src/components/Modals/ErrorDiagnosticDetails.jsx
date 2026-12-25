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
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaCopyButton, WaDetails, WaIcon } from '@awesome.me/webawesome/dist/react'
import { useState } from 'react'
import './style.css'

/**
 * Renders a copy action in the containing error dialog's header.
 * @param {Object} props
 * @param {Object} props.diagnostic
 * @returns {JSX.Element}
 */
export const ErrorDiagnosticCopyButton = ({diagnostic}) => {
    const details = diagnostic?.details ?? ''

    return (
        <WaCopyButton
            className="error-diagnostic-copy-button"
            slot="header-actions"
            value={details}
            copyLabel={UI_ACTIONS.copyErrorDetails.label}
            successLabel={UI_ACTIONS.errorDetailsCopied.label}
            errorLabel={UI_ACTIONS.errorDetailsCopyFailed.label}
        >
            <WaButton
                appearance="plain"
                size="s"
                aria-label={UI_ACTIONS.copyErrorDetails.label}
            >
                <WaIcon size="s" {...UI_ACTIONS.copyErrorDetails.icon}/>
            </WaButton>
        </WaCopyButton>
    )
}

/**
 * Renders an expandable diagnostic report inside an error dialog.
 * @param {Object} props
 * @param {Object} props.diagnostic
 * @param {string} props.id
 * @param {string} [props.summary]
 * @returns {JSX.Element}
 */
export const ErrorDiagnosticDetails = ({diagnostic, id, summary = 'Complete diagnostic report'}) => {
    const [open, setOpen] = useState(false)
    const details = diagnostic?.details ?? ''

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
            </span>
            <div className="error-diagnostic-report">
                <LGSScrollbars>
                    <pre id={id}>{details}</pre>
                </LGSScrollbars>
            </div>
        </WaDetails>
    )
}
