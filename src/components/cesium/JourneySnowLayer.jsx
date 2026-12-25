/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowLayer.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    createJourneySnowStage, updateJourneySnowStage,
} from '@Core/ui/JourneySnowRenderer'
import { normalizeJourneySnowSettings } from '@Core/ui/JourneySnowSettings'
import { useProxyValue } from '@Utils/ValtioUtils'
import { useEffect, useRef } from 'react'

/** Apply the selected Journey's snowline to globe terrain and model-backed 3D tiles. */
export const JourneySnowLayer = () => {
    const editorStore = lgs.stores.journeyEditor
    const journeyKey = useProxyValue(editorStore, editor => editor?.journey?.slug ?? '', '')
    const enabled = useProxyValue(editorStore, editor => editor?.journey?.snow?.enabled === true, false)
    const height = useProxyValue(editorStore, editor => normalizeJourneySnowSettings(editor?.journey?.snow).height, 1000)
    const snowStage = useRef(null)

    useEffect(() => {
        const scene = lgs.scene
        const stageCollection = scene?.postProcessStages
        if (!enabled || !stageCollection || scene?.isDestroyed?.() === true) {
            return undefined
        }

        const startAltitude = normalizeJourneySnowSettings(lgs.stores.journeyEditor.journey?.snow).height
        const stage = createJourneySnowStage(startAltitude)
        stageCollection.add(stage)
        snowStage.current = stage
        scene.requestRender()

        return () => {
            if (scene.isDestroyed?.() !== true) {
                stageCollection.remove(stage)
                scene.requestRender()
            }
            if (snowStage.current === stage) {
                snowStage.current = null
            }
        }
    }, [enabled, journeyKey])

    useEffect(() => {
        const settings = normalizeJourneySnowSettings(lgs.stores.journeyEditor.journey?.snow)
        updateJourneySnowStage(snowStage.current, settings.height)
        lgs.scene?.requestRender()
    }, [enabled, height, journeyKey])

    return null
}
