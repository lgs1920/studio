/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetStabilityIcon.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-18
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaIcon} from '@awesome.me/webawesome/dist/react'

/**
 * Render the plain warning flask beside an experimental widget name.
 * @param {Object} props - Widget status icon properties.
 * @param {string} props.stability - Catalog stability status.
 * @param {string} [props.slot] - Optional Web Awesome slot name.
 * @param {string} [props.label] - Accessible label.
 * @param {string} [props.tooltip] - Optional tooltip text.
 * @returns {import('react').ReactElement|null} Flask indicator for experimental widgets.
 */
export const WidgetStabilityIcon = ({stability, slot, label = 'Experimental widget', tooltip = label}) => {
    if (stability !== 'experimental') {
        return null
    }

    return (
        <WaIcon
            library="lgs1920"
            name="flask"
            variant="solid"
            className="widget-experimental-icon"
            aria-label={label}
            title={tooltip}
            slot={slot}
        />
    )
}
