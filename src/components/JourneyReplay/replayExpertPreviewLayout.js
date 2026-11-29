/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replayExpertPreviewLayout.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-29
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/**
 * Fit the output crop of a fixed Cesium viewport inside the preview area.
 *
 * The crop is defined in unscaled canvas pixels. Changing the available area
 * only changes the display scale, so every crop corner keeps the same ray.
 *
 * @param {{width: number, height: number}} viewport - Original CSS canvas dimensions.
 * @param {DOMRect} area - Available preview bounds in window coordinates.
 * @param {number|null} aspectRatio - Output aspect ratio, or null for the original viewport ratio.
 * @returns {Object|null} Display layout for the viewer, output frame and mask.
 */
export const fitReplayExpertPreview = (viewport, area, aspectRatio) => {
    const dimensions = [viewport?.width, viewport?.height, area?.width, area?.height]
    if (dimensions.some(value => !Number.isFinite(value) || value <= 0)) {
        return null
    }

    const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0
        ? aspectRatio
        : viewport.width / viewport.height
    const width = Math.min(viewport.width, viewport.height * ratio)
    const height = Math.min(viewport.height, viewport.width / ratio)
    const scale = Math.min(area.width / width, area.height / height)
    const crop = {
        left:   Math.max(0, (area.width - width * scale) / 2),
        top:    Math.max(0, (area.height - height * scale) / 2),
        width:  width * scale,
        height: height * scale,
    }
    const viewer = {
        left:        area.left + (area.width - viewport.width * scale) / 2,
        top:         area.top + (area.height - viewport.height * scale) / 2,
        inlineInset: Math.max(0, (viewport.width - area.width / scale) / 2),
        blockInset:  Math.max(0, (viewport.height - area.height / scale) / 2),
    }

    return {width, height, scale, crop, viewer}
}
