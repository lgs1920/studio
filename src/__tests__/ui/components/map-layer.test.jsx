/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: map-layer.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-25
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {cleanup, render} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('valtio', () => ({
    isProxyObject: value => Boolean(value && typeof value === 'object'),
    subscribe: vi.fn(() => () => {}),
    useSnapshot: value => value,
}))

vi.mock('@Utils/cesium/IonLayerUtils', () => ({
    IonLayerUtils: {
        imageryProviderFromLayer: vi.fn(),
        isIonDependentLayer: vi.fn(() => false),
    },
}))

vi.mock('cesium', async importOriginal => {
    const actual = await importOriginal()

    return {
        ...actual,
        ImageryLayer: class {
            constructor(imageryProvider) {
                this.imageryProvider = imageryProvider
            }
        },
        UrlTemplateImageryProvider: class {
            constructor(options) {
                this.options = options
            }
        },
    }
})

import {MapLayer, WAYBACK} from '@Components/cesium/MapLayer'
import {BASE_ENTITY, OVERLAY_ENTITY} from '@Core/constants'

/**
 * Create a minimal imagery collection for the layer mounting boundary.
 * @returns {{collection: object, layers: object[]}} Imagery collection and contents.
 */
const createImageryCollection = () => {
    const layers = []
    const collection = {
        get length() {
            return layers.length
        },
        add: vi.fn((layer, index) => {
            layers.splice(index, 0, layer)
            return layer
        }),
        contains: layer => layers.includes(layer),
        remove: vi.fn(layer => {
            const index = layers.indexOf(layer)
            if (index >= 0) {
                layers.splice(index, 1)
            }
            return index >= 0
        }),
    }

    return {collection, layers}
}

/**
 * Mount the selected 2D base with a configurable 3D globe fallback.
 * @param {boolean} showGlobe Whether the selected 3D base displays the globe.
 * @param {object} [baseLayer] Selected base imagery record.
 * @returns {object} The viewer imagery collection.
 */
const mountBaseLayer = (showGlobe, baseLayer = {
    id: 'base-2d',
    type: BASE_ENTITY,
    tile: WAYBACK,
    url: 'https://tiles.example/22869/',
}) => {
    const {collection} = createImageryCollection()
    const records = {
        [baseLayer.id]: baseLayer,
        'base-3d': {
            id: 'base-3d',
            base3d: {showGlobe},
        },
    }
    const manager = {getEntityProxy: id => records[id]}

    globalThis.__ = {layersAndTerrainManager: manager}
    globalThis.lgs = {
        settings: {layers: {base: baseLayer.id, base3d: 'base-3d', colorSettings: null}},
        stores: {ion: {source: 'user'}, main: {theLayer: null, theLayerOverlay: null}},
        viewer: {
            isDestroyed: () => false,
            imageryLayers: collection,
            scene: {requestRender: vi.fn()},
        },
    }

    render(<MapLayer type={BASE_ENTITY}/>)
    return collection
}

describe('MapLayer', () => {
    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
        delete globalThis.lgs
        delete globalThis.__
    })

    it('keeps the selected 2D base imagery beneath a visible 3D globe', () => {
        const collection = mountBaseLayer(true)

        expect(collection.add).toHaveBeenCalledOnce()
        expect(collection.add.mock.calls[0][0].imageryProvider.options.url).toBe('https://tiles.example/22869/{z}/{y}/{x}')
    })

    it('does not mount globe imagery when the selected 3D layer hides the globe', () => {
        const collection = mountBaseLayer(false)

        expect(collection.add).not.toHaveBeenCalled()
    })

    it('passes Mapterhorn XYZ tile dimensions and zoom limits to Cesium', () => {
        const collection = mountBaseLayer(true, {
            id: 'mapterhorn-imagery',
            type: BASE_ENTITY,
            tile: 'xyz',
            url: 'https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp',
            tileWidth: 512,
            tileHeight: 512,
            minimumLevel: 0,
            maximumLevel: 20,
        })

        expect(collection.add.mock.calls[0][0].imageryProvider.options).toMatchObject({
            url: 'https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp',
            tileWidth: 512,
            tileHeight: 512,
            minimumLevel: 0,
            maximumLevel: 20,
        })
    })

    it('applies overlay selections from Map Layers to the active 3D base and removes the previous selection', () => {
        const globeLayers = createImageryCollection()
        const base3dLayers = createImageryCollection()
        const records = {
            'overlay-a': {
                id: 'overlay-a',
                type: OVERLAY_ENTITY,
                tile: WAYBACK,
                url: 'https://tiles.example/overlay-a/',
            },
            'overlay-b': {
                id: 'overlay-b',
                type: OVERLAY_ENTITY,
                tile: WAYBACK,
                url: 'https://tiles.example/overlay-b/',
            },
            'base-3d': {id: 'base-3d'},
        }
        globalThis.__ = {layersAndTerrainManager: {getEntityProxy: id => records[id]}}
        globalThis.lgs = {
            settings: {
                layers: {base: '', overlay: 'overlay-a', base3d: 'base-3d', colorSettings: null},
            },
            stores: {
                ion: {source: 'user'},
                main: {theBase3DLayer: records['base-3d'], theLayerOverlay: null},
            },
            base3dTileset: {imageryLayers: base3dLayers.collection},
            viewer: {
                isDestroyed: () => false,
                imageryLayers: globeLayers.collection,
                scene: {requestRender: vi.fn()},
            },
        }

        const view = render(<MapLayer type={OVERLAY_ENTITY}/>)
        expect(base3dLayers.layers).toHaveLength(1)
        expect(base3dLayers.layers[0].imageryProvider.options.url).toBe('https://tiles.example/overlay-a/{z}/{y}/{x}')
        expect(globeLayers.layers).toHaveLength(0)

        globalThis.lgs.settings.layers.overlay = 'overlay-b'
        view.rerender(<MapLayer type={OVERLAY_ENTITY}/>)
        expect(base3dLayers.layers).toHaveLength(1)
        expect(base3dLayers.layers[0].imageryProvider.options.url).toBe('https://tiles.example/overlay-b/{z}/{y}/{x}')

        globalThis.lgs.settings.layers.overlay = ''
        view.rerender(<MapLayer type={OVERLAY_ENTITY}/>)
        expect(base3dLayers.layers).toHaveLength(0)
    })
})
