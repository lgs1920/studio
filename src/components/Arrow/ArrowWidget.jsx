/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ArrowWidget.jsx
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

import { Widget } from '@Components/MainUI/widgets/Widget'
import { WidgetPreviewContext } from '@Components/MainUI/widgets/WidgetContexts'
import { ARROW_DEFAULT_ELEMENT, ARROW_VIEWBOX_HEIGHT, ARROW_VIEWBOX_WIDTH, ArrowSvg } from '@Components/Arrow/ArrowSvg'
import { ARROW_WIDGET, ARROW_WIDGET_ICON, JOURNEY_WIDGETS, LGS_VISUAL_WIDGET, SCENE_WIDGETS, SCENE_WIDGETS_BOARD, VIDEO_WIDGETS_BOARD } from '@Core/constants'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useCallback, useContext, useMemo } from 'react'
import { useSnapshot } from 'valtio'
import './style.css'

const ARROW_WIDGET_CONTEXT_FALLBACK = {widgetsBoard: ''}
const ARROW_WIDGET_CONFIGURATION_FALLBACK = {default: {}, user: null, elements: {}}

/**
 * Render an editable SVG arrow through the shared widget host.
 * @param {Object} props - Widget identity, board, and registration properties.
 * @param {string} props.id - Unique widget instance identifier.
 * @param {Object} [props.context] - Optional widget renderer context.
 * @param {number} [props.zIndex] - Widget stack position.
 * @param {string} [props.widgetsBoard] - Persisted scene or video board identifier.
 * @returns {import('react').ReactElement|null} Hosted arrow widget.
 */
export const ArrowWidget = ({id, context, zIndex, widgetsBoard: persistedWidgetsBoard}) => {
    const contextState = useOptionalSnapshot(context, ARROW_WIDGET_CONTEXT_FALLBACK)
    const video = useSnapshot(lgs.stores.ui.video)
    const widget = useSnapshot(lgs.stores.ui.widget)
    const previewOnly = useContext(WidgetPreviewContext)
    const isVideoEditing = video.editing || video.preRecording || video.exporting || video.snapshot || video.finalizing
    const isPathEditing = widget.current?.id === id && widget.current?.pathEditing === true
    const isVideoCapture = video.preRecording || video.exporting || video.snapshot || video.finalizing
    const canEditPath = isPathEditing && !previewOnly && !isVideoCapture
    const widgetsBoard = contextState.widgetsBoard
                         || persistedWidgetsBoard
                         || (isVideoEditing ? VIDEO_WIDGETS_BOARD : SCENE_WIDGETS_BOARD)
    const $configuration = lgs.settings.widgets?.[ARROW_WIDGET]?.configuration
    const configuration = useOptionalSnapshot($configuration, ARROW_WIDGET_CONFIGURATION_FALLBACK)
    const element = configuration.elements?.[id]
                     ?? configuration.user
                     ?? configuration.default
                     ?? ARROW_DEFAULT_ELEMENT
    /**
     * Persist path edits on this arrow instance.
     * @param {Array<{x: number, y: number}>} controlPoints - Updated local curve points.
     * @returns {void}
     */
    const updateControlPoints = useCallback((controlPoints) => {
        if (!$configuration || !id) {
            return
        }

        if (!$configuration.elements) {
            $configuration.elements = {}
        }

        if (!$configuration.elements[id]) {
            $configuration.elements[id] = JSON.parse(JSON.stringify(element))
        }

        $configuration.elements[id].controlPoints = controlPoints
    }, [$configuration, element, id])
    const container = useMemo(
        () => __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard) ?? lgs.canvas,
        [widgetsBoard],
    )
    const config = useMemo(() => ({
        container,
        contextMenu: {
            canReset: true,
            canEdit: true,
            canClone: true,
            canRemove: true,
            canPosition: true,
            canSnapshot: true,
            canDetach: true,
        },
        width: ARROW_VIEWBOX_WIDTH,
        height: ARROW_VIEWBOX_HEIGHT,
        icon: ARROW_WIDGET_ICON,
        top: '20%',
        left: '20%',
        type: LGS_VISUAL_WIDGET,
        group: widgetsBoard === SCENE_WIDGETS_BOARD ? SCENE_WIDGETS : JOURNEY_WIDGETS,
        margin: 0,
        attachTo: 'top-left',
        ratio: {aspectRatio: ARROW_VIEWBOX_WIDTH / ARROW_VIEWBOX_HEIGHT, locked: true},
        scalable: true,
        rotatable: true,
        id,
        min: {width: 64},
        max: {width: 1200},
        persist: true,
        transient: true,
        mandatory: false,
        stopPropagation: false,
        snap: false,
        captureWholeWidget: true,
        captureExclude: ['.arrow-path-edit-overlay'],
        widgetsBoard,
        zIndex,
    }), [container, id, widgetsBoard, zIndex])

    if (!widgetsBoard || !container) {
        return null
    }

    return (
        <Widget isVisible={true} config={config}>
            <div className="arrow-widget-content">
                <ArrowSvg
                    element={element}
                    instanceId={id}
                    editable={canEditPath}
                    onControlPointsChange={updateControlPoints}
                />
            </div>
        </Widget>
    )
}
