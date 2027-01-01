/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: SceneWidgetsRenderer.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-12-13
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { DynamicWidget } from '@Components/MainUI/widgets/DynamicWidget'
import {
    REPLAY_TIMELINE_WIDGET,
    SCENE_WIDGETS_BOARD,
    WEATHER_SOLAR_TIMESTAMP_WIDGET,
} from '@Core/constants'
import { useMemo } from 'react'
import { useSnapshot }   from 'valtio'

/**
 * Renders all global widgets (widgets with global: true).
 * These widgets are displayed outside of any Cropper container.
 */
export const SceneWidgetsRenderer = () => {
    const $widget = lgs.stores.ui.widget
    const $video = lgs.stores.ui.video
    const {list, docked} = useSnapshot($widget)
    const video = useSnapshot($video)

    const isVideoSceneActive = video.editing || video.preRecording || video.exporting || video.snapshot || video.finalizing

    const sceneWidgets = useMemo(() => {
        return Array.from(list.entries()).filter(([, props]) => props?.widgetsBoard === SCENE_WIDGETS_BOARD)
            .filter(([id]) => ![REPLAY_TIMELINE_WIDGET, WEATHER_SOLAR_TIMESTAMP_WIDGET].includes(id.split('#')[0]))
            .filter(([id]) => id !== docked?.id)
    }, [docked?.id, list])

    if (isVideoSceneActive) {
        return null
    }

    return (
        <>
            {sceneWidgets.map(([key, props]) => (
                <DynamicWidget key={key} id={key} props={props}/>
            ))}
        </>
    )
}
