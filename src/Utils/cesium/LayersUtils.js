/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: LayersUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2024-10-21
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    BASE_ENTITY, BASE_INDEX, DEFAULT_LAYERS_COLOR_SETTINGS, OVERLAY_ENTITY, OVERLAY_INDEX, TERRAIN_ENTITY,
}                       from '@Core/constants'

export class LayersUtils {
    static layerOrder = (layer, index) => {
        // During the layer change , the collection is reordered, so we need to manipulate it.
        // we read credit to see the layer type
        const type = layer.imageryProvider.credit.html
        if (index === 1 && type === BASE_ENTITY) {
            lgs.viewer.imageryLayers.lowerToBottom(layer)
        }
    }

    static getImageryLayer = (type) => {
        let index
        switch (type) {
            case TERRAIN_ENTITY:
                return false
            case BASE_ENTITY:
                index = BASE_INDEX
                break
            case OVERLAY_ENTITY:
                index = OVERLAY_INDEX
                break
            default:
                return false
        }

        if (index === undefined || !lgs.viewer?.imageryLayers) {
            return false
        }

        const layers = lgs.viewer.imageryLayers
        if (typeof layers.length === 'number' && index >= layers.length) {
            return false
        }

        try {
            return layers.get(index)
        }
        catch {
            return false
        }
    }
    static getImageryLayerSettings = (type) => {

        const layer = LayersUtils.getImageryLayer(type)
        if (!layer) {
            return false
        }
        return {
            brightness:            layer.brightness,
            contrast:              layer.contrast,
            alpha:                 layer.alpha,
            hue:                   layer.hue,
            saturation:            layer.saturation,
            gamma:                 layer.gamma,
            colorToAlpha:          layer.colorToAlpha,
            colorToAlphaThreshold: layer.colorToAlphaThreshold,
        }

    }

    static applySettings(settings, type, first) {
        const layer = LayersUtils.getImageryLayer(type)
        const applySettings = (target, settings, defaults) => {
            target.brightness = settings?.brightness ?? defaults.brightness
            target.contrast = settings?.contrast ?? defaults.contrast
            target.hue = settings?.hue ?? defaults.hue
            target.saturation = settings?.saturation ?? defaults.saturation
            target.gamma = settings?.gamma ?? defaults.gamma
            target.alpha = settings?.alpha ?? defaults.alpha
            //  target.colorToAlpha = new Color.fromCssColorString(settings.colorToAlpha?? defaults.colorToAlpha)
            //  target.colorToAlphaThreshold = settings.colorToAlphaThreshold ?? defaults.colorToAlphaThreshold
        }
        if (layer) {
            applySettings(layer, settings, DEFAULT_LAYERS_COLOR_SETTINGS)
        }

        if (first && lgs.theDefaultColorSettings) {
            applySettings(lgs.theDefaultColorSettings, settings, DEFAULT_LAYERS_COLOR_SETTINGS)
        }

        lgs.viewer?.scene?.requestRender?.()


    }

}
