/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: POISurfaceHeightCache.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-31
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Resolve a configured terrain layer ID from a layer ID or layer definition. */
const terrainLayerId = terrain => {
    const value = typeof terrain === 'string' ? terrain : terrain?.id
    const normalized = String(value ?? '').trim()
    return normalized || null
}

/** Convert a persisted height value to a finite number. */
const finiteHeight = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    const height = Number(value)
    return Number.isFinite(height) ? height : null
}

/** Normalize persisted surface heights while dropping invalid terrain IDs and elevations. */
export const normalizePOISurfaceHeightCache = cache => {
    const entries = cache instanceof Map
        ? Array.from(cache.entries())
        : cache && typeof cache === 'object' && !Array.isArray(cache)
            ? Object.entries(cache)
            : []
    const normalized = {}

    for (const [terrain, value] of entries) {
        const id = terrainLayerId(terrain)
        const height = finiteHeight(value)
        if (!id || height === null) {
            continue
        }

        Object.defineProperty(normalized, id, {
            configurable: true,
            enumerable: true,
            value: height,
            writable: true,
        })
    }

    return normalized
}

/** Read the surface height sampled for one terrain layer. */
export const getPOISurfaceHeightForTerrain = (poi, terrain) => {
    const id = terrainLayerId(terrain)
    if (!id) {
        return null
    }

    const cache = normalizePOISurfaceHeightCache(poi?.simulatedHeightsByTerrain)
    return Object.hasOwn(cache, id) ? cache[id] : null
}

/** Return a normalized surface-height cache with one terrain elevation replaced or added. */
export const setPOISurfaceHeightForTerrain = (poi, terrain, value) => {
    const id = terrainLayerId(terrain)
    const height = finiteHeight(value)
    const cache = normalizePOISurfaceHeightCache(poi?.simulatedHeightsByTerrain)
    if (!id || height === null) {
        return cache
    }

    Object.defineProperty(cache, id, {
        configurable: true,
        enumerable: true,
        value: height,
        writable: true,
    })
    return cache
}
