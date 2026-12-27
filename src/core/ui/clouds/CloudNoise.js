/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudNoise.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Number of lattice samples along each noise-atlas dimension. */
export const CLOUD_NOISE_SIZE = 64
/** Number of pixels reserved for each padded noise-atlas tile. */
export const CLOUD_NOISE_TILE_SIZE = 66
/** Width and height of the packed noise atlas. */
export const CLOUD_NOISE_ATLAS_SIZE = CLOUD_NOISE_TILE_SIZE * 8

/** Return a repeatable scalar hash for one integer lattice coordinate. */
export const cloudLatticeHash = (x, y, z) => {
    let hash = Math.imul(x & 63, 374761393)
        ^ Math.imul(y & 63, 668265263)
        ^ Math.imul(z & 63, 1274126177)
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177)
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295
}

/** Build a tileable 64-cubed lattice packed into padded two-dimensional slices. */
export const buildCloudNoiseAtlas = () => {
    const data = new Uint8ClampedArray(CLOUD_NOISE_ATLAS_SIZE * CLOUD_NOISE_ATLAS_SIZE * 4)

    for (let z = 0; z < CLOUD_NOISE_SIZE; z++) {
        const originX = (z % 8) * CLOUD_NOISE_TILE_SIZE
        const originY = Math.floor(z / 8) * CLOUD_NOISE_TILE_SIZE

        for (let y = -1; y <= CLOUD_NOISE_SIZE; y++) {
            for (let x = -1; x <= CLOUD_NOISE_SIZE; x++) {
                const value = Math.round(cloudLatticeHash(x, y, z) * 255)
                const index = ((originY + y + 1) * CLOUD_NOISE_ATLAS_SIZE + originX + x + 1) * 4
                data[index] = value
                data[index + 1] = value
                data[index + 2] = value
                data[index + 3] = 255
            }
        }
    }

    return {width: CLOUD_NOISE_ATLAS_SIZE, height: CLOUD_NOISE_ATLAS_SIZE, data}
}

/** Create a canvas texture from the deterministic cloud noise atlas. */
export const createCloudNoiseCanvas = () => {
    const atlas = buildCloudNoiseAtlas()
    const canvas = document.createElement('canvas')
    canvas.width = atlas.width
    canvas.height = atlas.height

    const context = canvas.getContext('2d')
    context.putImageData(new ImageData(atlas.data, atlas.width, atlas.height), 0, 0)
    return canvas
}
