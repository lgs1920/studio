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
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ArrowSvg, ARROW_DEFAULT_ELEMENT } from '@Components/Arrow/ArrowSvg'
import { updateArrowInstanceConfiguration } from '@Components/Arrow/arrowConfiguration'
import { ARROW_WIDGET } from '@Core/constants'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaIcon } from '@awesome.me/webawesome/dist/react'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useCallback, useState } from 'react'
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
    const [previewEditing, setPreviewEditing] = useState(false)

    /**
     * Toggle direct editing on the arrow preview.
     * @returns {void}
     */
    const handlePreviewEditToggle = useCallback(() => {
        setPreviewEditing(editing => !editing)
    }, [])

    /**
     * Persist preview edits on this arrow instance.
     * @param {string} key - Configuration field to update.
     * @param {unknown} value - New field value.
     * @returns {void}
     */
    const updateElement = useCallback((key, value) => {
        updateArrowInstanceConfiguration($configuration, entity, element, key, value)
    }, [$configuration, element, entity])

    return (
        <div className={`arrow-widget-preview-area${previewEditing ? ' is-editing' : ''}`}>
            <div className="arrow-widget-preview-toolbar">
                <WaButton
                    size="s"
                    appearance="outlined"
                    variant={previewEditing ? 'brand' : 'neutral'}
                    onClick={handlePreviewEditToggle}
                >
                    <WaIcon
                        slot="start"
                        {...(previewEditing ? UI_ACTIONS.finishArrowPreviewEdit.icon : UI_ACTIONS.editArrowPreview.icon)}
                    />
                    {previewEditing ? UI_ACTIONS.finishArrowPreviewEdit.label : UI_ACTIONS.editArrowPreview.label}
                </WaButton>
            </div>
            <ArrowSvg
                element={element}
                instanceId={`${entity}-preview`}
                editable={previewEditing}
                onElementChange={updateElement}
            />
            {previewEditing && (
                <p className="arrow-widget-preview-hint">
                    Drag the shaft to add points or move them. Right-click a point to remove it or toggle between smooth and angular. Drag either shaft handle to resize that side independently.
                </p>
            )}
        </div>
    )
}
