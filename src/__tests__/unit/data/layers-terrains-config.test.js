/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: layers-terrains-config.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-13
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { existsSync, readFileSync } from 'node:fs'
import YAML             from 'yaml'
import { describe, expect, it } from 'vitest'

const loadLayersTerrains = () => YAML.parse(readFileSync('public/layers-terrains.yaml', 'utf8'))

const indexLayersById = config => new Map(
    config.providers.flatMap(provider => provider.layers.map(layer => [layer.id, {
        ...layer,
        provider: provider.id,
    }])),
)

describe('layers-terrains configuration', () => {
    it('uses non-Ion defaults for a new profile', () => {
        const config = loadLayersTerrains()

        expect(config.base).toBe('arcgis-normal')
        expect(config.terrain).toBe('reearth-world')
    })

    it('classifies Ion-dependent layers as freemium and the ellipsoid as free', () => {
        const layersById = indexLayersById(loadLayersTerrains())

        expect(layersById.get('cesium-world').usage.type).toBe('freemium')
        expect(layersById.get('google-photorealistic-3d').usage.type).toBe('freemium')
        expect(layersById.get('google-maps-2d-satellite').usage.type).toBe('freemium')
        expect(layersById.get('cesium-ellipsoid').usage.type).toBe('free')
    })

    it('keeps active layer ids resolvable', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)

        for (const key of ['base', 'base3d', 'tiles3d', 'overlay', 'terrain']) {
            const layerId = config[key]
            if (!layerId) {
                continue
            }

            expect(layersById.has(layerId), `${key}: ${layerId}`).toBe(true)
        }
    })

    it('declares Re:Earth Buildings as a direct 3D Tiles overlay with an error label', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)
        const layer = layersById.get('reearth-buildings')

        expect(config).toHaveProperty('tiles3d')
        expect(layer).toMatchObject({
            provider: 'reearth',
            type:     'tiles3d',
            tiles3d:  {
                kind:                       'url',
                url:                        'https://buildings.reearth.land/tileset.json',
                errorLabel:                 'Re:Earth Buildings server error',
                errorLabelPerTileMaxHeight: 5000,
            },
        })
    })

    it('keeps the IGN Plan HD layer disabled', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)

        expect(layersById.has('ign-plan-hd')).toBe(false)
    })

    it('keeps the IGN LiDAR HD plans disabled', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)

        expect(layersById.has('ign-plan-lidar-terrain')).toBe(false)
        expect(layersById.has('ign-plan-lidar-sursol')).toBe(false)
    })

    it('declares dedicated Google Maps credits for both Google 2D imagery layers', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)
        const expectedCredit = {
            credits:  'Google Maps',
            logo:     '/assets/images/layers/logos/google-maps.png',
            logoText: 'Google Maps',
            url:      'https://www.google.com/maps',
        }

        expect(layersById.get('google-maps-2d-satellite')).toMatchObject(expectedCredit)
        expect(layersById.get('google-maps-2d-satellite-labels')).toMatchObject(expectedCredit)
    })

    it('declares a Google Maps credit for Google Photorealistic 3D Tiles', () => {
        const config = loadLayersTerrains()
        const layersById = indexLayersById(config)

        expect(layersById.get('google-photorealistic-3d')).toMatchObject({
            credits:  'Google Maps',
            logo:     '/assets/images/layers/logos/google-maps.png',
            logoText: 'Google Maps',
            url:      'https://www.google.com/maps',
        })
    })

    it('declares free Mapterhorn terrain with local branding and source attribution', () => {
        const config = loadLayersTerrains()
        const provider = config.providers.find(candidate => candidate.id === 'mapterhorn')
        const layer = indexLayersById(config).get('mapterhorn-world')

        expect(layer).toMatchObject({
            provider: 'mapterhorn',
            type: 'terrain',
            terrainType: 'mapterhorn',
            url: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
            maximumLevel: 17,
            heightmapResolution: 65,
            usage: {type: 'free'},
        })
        expect(provider.credits).toBe('Terrain data © Mapterhorn and its source data providers')
        expect(provider.url).toBe('https://mapterhorn.com/attribution/')
        expect(existsSync(`public${provider.logo}`)).toBe(true)
        expect(existsSync(`public/assets/images/layers/thumbnails/${layer.image}`)).toBe(true)
        expect(readFileSync('src/assets/credits/credits-map-providers.md', 'utf8')).toContain('https://mapterhorn.com/attribution/')
    })

    it('declares free Mapterhorn imagery with 512-pixel XYZ tiles and source attribution', () => {
        const config = loadLayersTerrains()
        const provider = config.providers.find(candidate => candidate.id === 'mapterhorn')
        const layer = indexLayersById(config).get('mapterhorn-imagery')

        expect(layer).toMatchObject({
            provider: 'mapterhorn',
            type: 'base',
            tile: 'xyz',
            url: 'https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp',
            tileWidth: 512,
            tileHeight: 512,
            minimumLevel: 0,
            maximumLevel: 20,
            credits: 'Imagery data © Mapterhorn and its source data providers',
            usage: {type: 'free'},
        })
        expect(provider.url).toBe('https://mapterhorn.com/attribution/')
        expect(existsSync(`public/assets/images/layers/thumbnails/${layer.image}`)).toBe(true)
        expect(readFileSync('src/assets/credits/credits-map-providers.md', 'utf8'))
            .toContain('https://download.mapterhorn.com/imagery/attribution.json')
    })
})
