/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: BasicReplaySettingsRow.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaIcon} from '@awesome.me/webawesome/dist/react'
import '../style.css'

/** Forward a visible Basic Replay label click to its Web Awesome control. */
const activateBasicReplayControl = (event, controlId) => {
    const control = document.getElementById(controlId)
    if (!control) {
        return
    }

    event.preventDefault()
    control.click()
}

/**
 * Render a Basic Replay setting with equal legend and value columns.
 * @param {Object} props - Setting row properties.
 * @param {string} props.label - Visible label and accessible group name.
 * @param {string} [props.labelFor] - ID of a control activated and named by the visible label.
 * @param {string|Object} [props.icon] - Optional legend icon or catalog icon properties.
 * @param {boolean} [props.iconSpacer=false] - Reserve the icon column without rendering an icon.
 * @param {string} [props.valueClassName] - Optional modifier for the value column.
 * @param {React.ReactNode} props.children - Setting value controls.
 * @returns {JSX.Element} A two-column setting row.
 */
export const BasicReplaySettingsRow = ({label, labelFor, icon, iconSpacer = false, valueClassName, children}) => (
    <div className="basic-replay-settings-row basic-replay-settings-row--split" role="group" aria-label={label}>
        <div className="basic-replay-settings-row__legend">
            {icon && <WaIcon {...(typeof icon === 'string' ? {name: icon, variant: 'regular'} : icon)} label=""/>}
            {!icon && iconSpacer && <span className="basic-replay-settings-row__legend-icon-spacer" aria-hidden="true"/>}
            {labelFor ? (
                <label
                    id={`${labelFor}-label`}
                    htmlFor={labelFor}
                    onClick={event => activateBasicReplayControl(event, labelFor)}
                >
                    {label}
                </label>
            ) : <span>{label}</span>}
        </div>
        <div className={`basic-replay-settings-row__value${valueClassName ? ` ${valueClassName}` : ''}`}>
            {children}
        </div>
    </div>
)
