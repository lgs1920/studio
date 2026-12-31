/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: MapterhornTerrainProvider.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-14
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {HeightmapTerrainData} from 'cesium'
import {MapterhornTerrainProvider as UpstreamMapterhornTerrainProvider} from '@bertt/cesium-mapterhorn-provider'

/** Create a canvas that works in both workers and the main browser thread. */
const createCanvas = (width, height) => {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
}

/** Decode Terrarium RGB into meters above mean sea level. */
const decodeTerrarium = (red, green, blue) => red * 256 + green + blue / 256 - 32768

/** Attribution shared by the terrain provider and the layer catalogue. */
export const MAPTERHORN_TERRAIN_CREDIT = 'Terrain data © <a href="https://mapterhorn.com/attribution/">Mapterhorn and its source data providers</a>'

/**
 * Adapt the upstream provider to Mapterhorn's partial high-resolution coverage.
 * Missing detailed tiles leave Cesium free to upsample their available parents.
 */
export class MapterhornTerrainProvider extends UpstreamMapterhornTerrainProvider {
    #unavailableTiles = new Set()

    /** Global tiles stop at level 12, which is safe for altitude sampling without availability metadata. */
    samplingLevel = 12

    /**
     * Create a provider with linked source attribution and the upstream grid defaults.
     *
     * @param {object} options - Upstream terrain URL, zoom, and heightmap options.
     */
    constructor(options = {}) {
        super({credit: MAPTERHORN_TERRAIN_CREDIT, ...options})
    }

    /** Mapterhorn heights are relative to sea level, so decoded tiles can supply a water mask. */
    get hasWaterMask() {
        return true
    }

    /** Decode terrain heights and mark samples at or below sea level as water. */
    async _decodeTileBlob(blob, level) {
        const bitmap = await createImageBitmap(blob, {
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
        })
        const size = bitmap.width
        const canvas = createCanvas(size, size)
        const context = canvas.getContext('2d', {willReadFrequently: true})
        context.drawImage(bitmap, 0, 0)
        bitmap.close?.()
        const pixels = context.getImageData(0, 0, size, size).data
        const n = this._resolution
        const heights = new Float32Array(n * n)
        const waterMask = new Uint8Array(n * n)
        let waterSamples = 0
        const last = size - 1
        const height = (x, y) => {
            const index = (y * size + x) * 4
            return decodeTerrarium(pixels[index], pixels[index + 1], pixels[index + 2])
        }

        // Keep terrain and mask on the same resampled grid so shorelines track the mesh.
        for (let row = 0; row < n; row++) {
            const fy = row / (n - 1) * last
            const y0 = Math.floor(fy)
            const y1 = Math.min(y0 + 1, last)
            const ty = fy - y0
            for (let column = 0; column < n; column++) {
                const fx = column / (n - 1) * last
                const x0 = Math.floor(fx)
                const x1 = Math.min(x0 + 1, last)
                const tx = fx - x0
                const top = height(x0, y0) * (1 - tx) + height(x1, y0) * tx
                const bottom = height(x0, y1) * (1 - tx) + height(x1, y1) * tx
                const index = row * n + column
                heights[index] = top * (1 - ty) + bottom * ty
                waterMask[index] = heights[index] <= 0 ? 255 : 0
                waterSamples += waterMask[index] > 0 ? 1 : 0
            }
        }
        const tileWaterMask = waterSamples === 0
            ? new Uint8Array([0])
            : waterSamples === n * n ? new Uint8Array([1]) : waterMask

        return new HeightmapTerrainData({
            buffer: heights,
            width: n,
            height: n,
            childTileMask: level < this._maxLevel ? 15 : 0,
            waterMask: tileWaterMask,
        })
    }

    /**
     * Reject descendants of detailed tiles that the server has confirmed are absent.
     *
     * @param {number} x - Tile column.
     * @param {number} y - Tile row.
     * @param {number} level - Tile zoom level.
     * @returns {boolean} Whether this tile may be requested.
     */
    getTileDataAvailable = (x, y, level) => {
        if (!super.getTileDataAvailable(x, y, level)) {
            return false
        }
        for (let ancestorLevel = level; ancestorLevel > this.samplingLevel; ancestorLevel--) {
            const scale = 2 ** (level - ancestorLevel)
            if (this.#unavailableTiles.has(`${ancestorLevel}/${Math.floor(x / scale)}/${Math.floor(y / scale)}`)) {
                return false
            }
        }
        return true
    }

    /**
     * Preserve synchronous request deferral and remember missing detailed terrain.
     *
     * @param {number} x - Tile column.
     * @param {number} y - Tile row.
     * @param {number} level - Tile zoom level.
     * @param {object} request - Cesium request scheduler context.
     * @returns {Promise<object>|undefined} Terrain geometry or synchronous deferral.
     */
    requestTileGeometry = (x, y, level, request) => {
        const pending = super.requestTileGeometry(x, y, level, request)
        return pending?.catch(error => {
            // The global archive covers levels 0–12. A 404 above it denotes a
            // coverage hole, while network failures remain eligible for retry.
            if (level > this.samplingLevel && error?.statusCode === 404) {
                this.#unavailableTiles.add(`${level}/${x}/${y}`)
            }
            throw error
        })
    }
}
