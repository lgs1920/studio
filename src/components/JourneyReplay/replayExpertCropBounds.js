/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replayExpertCropBounds.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VIDEO_WIDGETS_BOARD} from '@Core/constants'

/** Resolve the visible crop-zone element transformed with the Replay Expert preview. */
export const getReplayExpertCropZoneElement = () => {
    if (typeof document === 'undefined') {
        return null
    }

    const cropperContent = document.querySelector('.replay-expert-editor__cropper-content')
    return cropperContent?.querySelector(`[data-widget-id="${VIDEO_WIDGETS_BOARD}"] .crop-zone`)
        ?? cropperContent?.querySelector(`[data-widget-id="${VIDEO_WIDGETS_BOARD}"]`)
        ?? null
}

/** Read the display scale applied to the Expert crop zone. */
export const getReplayExpertCropZoneScale = () => {
    const cropZone = getReplayExpertCropZoneElement()
    const rect = cropZone?.getBoundingClientRect?.()
    const width = cropZone?.offsetWidth
    const height = cropZone?.offsetHeight

    if (!rect || !(width > 0) || !(height > 0)) {
        return {x: 1, y: 1}
    }

    const x = rect.width / width
    const y = rect.height / height
    return {
        x: Number.isFinite(x) && x > 0 ? x : 1,
        y: Number.isFinite(y) && y > 0 ? y : 1,
    }
}
