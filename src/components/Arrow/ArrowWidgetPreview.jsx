/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ArrowWidgetPreview.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-17
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ArrowSvg, ARROW_DEFAULT_ELEMENT } from '@Components/Arrow/ArrowSvg'
import { ARROW_WIDGET } from '@Core/constants'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import './style.css'

const ARROW_WIDGET_CONFIGURATION_FALLBACK = {default: ARROW_DEFAULT_ELEMENT, user: null, elements: {}}

/**
 * Preview the selected arrow instance in the widget editor.
 * @param {Object} props - Widget preview properties.
 * @param {string} props.entity - Unique widget instance identifier.
 * @returns {import('react').ReactElement} Preview of the configured SVG arrow.
 */
export const ArrowWidgetPreview = ({entity}) => {
    const $configuration = lgs.settings.widgets?.[ARROW_WIDGET]?.configuration
    const configuration = useOptionalSnapshot($configuration, ARROW_WIDGET_CONFIGURATION_FALLBACK)
    const element = configuration.elements?.[entity]
                     ?? configuration.user
                     ?? configuration.default
                     ?? ARROW_DEFAULT_ELEMENT

    return (
        <div className="arrow-widget-preview-area">
            <ArrowSvg element={element} instanceId={`${entity}-preview`}/>
        </div>
    )
}
