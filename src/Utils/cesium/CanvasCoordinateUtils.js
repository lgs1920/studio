/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CanvasCoordinateUtils.js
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

/** Convert a canvas-local CSS coordinate to browser client coordinates. */
export const canvasToClientCoordinates = (canvas, position) => {
    const rect = canvas?.getBoundingClientRect?.()
    const width = Number(canvas?.clientWidth) || Number(rect?.width)
    const height = Number(canvas?.clientHeight) || Number(rect?.height)
    if (!rect || !(rect.width > 0) || !(rect.height > 0) || !(width > 0) || !(height > 0)
        || !Number.isFinite(position?.x) || !Number.isFinite(position?.y)) {
        return null
    }

    return {
        x: rect.left + position.x * rect.width / width,
        y: rect.top + position.y * rect.height / height,
    }
}

/** Convert browser client coordinates to the canvas-local CSS space Cesium expects. */
export const clientToCanvasCoordinates = (canvas, position) => {
    const rect = canvas?.getBoundingClientRect?.()
    const width = Number(canvas?.clientWidth) || Number(rect?.width)
    const height = Number(canvas?.clientHeight) || Number(rect?.height)
    if (!rect || !(rect.width > 0) || !(rect.height > 0) || !(width > 0) || !(height > 0)
        || !Number.isFinite(position?.x) || !Number.isFinite(position?.y)) {
        return null
    }

    return {
        x: (position.x - rect.left) * width / rect.width,
        y: (position.y - rect.top) * height / rect.height,
    }
}
