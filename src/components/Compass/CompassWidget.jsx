/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CompassWidget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-07-14
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { Compass }                                        from '@Components/MainUI/compass/Compass'
import { Widget }                                         from '@Components/MainUI/widgets/Widget'
import { HOUR, LGS_VISUAL_WIDGET, MULTI_PURPOSE_WIDGETS, VIDEO_WIDGETS_BOARD } from '@Core/constants'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useMemo }             from 'react'
import { useSnapshot }         from 'valtio'

const COMPASS_WIDGET_CONTEXT_FALLBACK = {widgetEditor: false, widgetsBoard: ''}

/**
 * CompassWidget component to display a compass in the widget editor
 * @param {Object} props - Component props
 * @param {string} props.id - Unique identifier for the widget
 * @param {Object} props.context - Valtio proxy context containing widgetsBoard and widgetEditor
 * @returns {JSX.Element|null} The compass widget or null if not in editor mode or container is not ready
 */
export const CompassWidget = ({id, context, zIndex, widgetsBoard: persistedWidgetsBoard, detached = false}) => {
    // Get snapshot of context
    const contextState = useOptionalSnapshot(context, COMPASS_WIDGET_CONTEXT_FALLBACK)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const widgetEditor = contextState.widgetEditor || detached
    const widgetsBoard = contextState.widgetsBoard || persistedWidgetsBoard || ''
    const isVideoBoard = widgetsBoard === VIDEO_WIDGETS_BOARD
    const basicReplay = !video.replayExpertEditorActive && replay.basicPreparationActive === true
    const container = useMemo(() => __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard), [widgetsBoard])

    // Memoize widget configuration
    const config = useMemo(() => {
        return {
            container,
            contextMenu:  {
                canReset:    !basicReplay,
                canClone:    true,
                canPosition: true,
                canRemove:   !basicReplay,
                canEdit:     true,
                canDetach:   !isVideoBoard,
            },
            canHide:      !basicReplay,
            canLock:      !basicReplay,
            top:          '0px',
            left:         isVideoBoard ? '0px' : '100%',
            type:         LGS_VISUAL_WIDGET,
            group:        MULTI_PURPOSE_WIDGETS,
            attachTo:     isVideoBoard ? 'top-left' : 'right',
            positionKey:  isVideoBoard ? 'video-crop-top-left-v2' : undefined,
            draggable:    true,
            resizable:    true,
            scalable:     !isVideoBoard && !basicReplay,
            rotatable:    !isVideoBoard && !basicReplay,
            snappable:    !basicReplay,
            showControlBox: true,
            id,
            persist:      true,
            transient:    true,
            dynamic:      true,
            ttl:          HOUR,
            // The video compass is resized through dimensions rather than a stored scale.
            minScale:     isVideoBoard ? 1 : undefined,
            maxScale:     isVideoBoard ? 1 : undefined,
            min:          {width: 50},
            max:          {width: 300},
            snap:         'svg',
            captureMode:  'parts',
            margin:       isVideoBoard ? (lgs.gutter?.s ?? 8) : (lgs.gutter?.xs ?? 5),
            widgetsBoard: widgetsBoard,
            zIndex:       zIndex,
        }
    }, [container, isVideoBoard, id, basicReplay, widgetsBoard, zIndex])

    if ((!isVideoBoard && !widgetEditor) || !container) {
        return null
    }

    return (
        <Widget isVisible={true} className="lgs-compass-widget" config={config}>
            <Compass inWidget entity={id} syncGlobalCompass={isVideoBoard}/>
        </Widget>
    )
}
