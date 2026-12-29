/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: cartographic-cache.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-02
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import YAML from 'yaml'
import { createCartographicCache, TILE_CACHE_NAME, TILE_CACHE_METADATA_NAME } from '../../../../public/cartographic-cache.js'
import { buildTileCacheRules, DEFAULT_TILE_CACHE_BYTES, normalizeTileCacheBudget } from '@Core/cache/CartographicCachePolicy'
import {
    classifyTileRequest,
    DEFAULT_TILE_CACHE_BYTES as WORKER_DEFAULT_TILE_CACHE_BYTES,
    tileFreshnessDeadline,
} from '../../../../public/cartographic-cache-policy.js'

/** Create an isolated CacheStorage double that clones bodies at the browser boundary. */
const createStorage = () => {
    const caches = new Map()
    return {
        caches,
        open: vi.fn(async name => {
            if (!caches.has(name)) {
                const entries = new Map()
                caches.set(name, {
                    entries,
                    match: vi.fn(async request => entries.get(typeof request === 'string' ? request : request.url)?.clone()),
                    put: vi.fn(async (request, response) => { entries.set(typeof request === 'string' ? request : request.url, response.clone()) }),
                    delete: vi.fn(async request => entries.delete(typeof request === 'string' ? request : request.url)),
                    keys: vi.fn(async () => [...entries.keys()].map(url => new Request(url))),
                })
            }
            return caches.get(name)
        }),
        keys: vi.fn(async () => [...caches.keys()]),
        delete: vi.fn(async name => caches.delete(name)),
    }
}

/** Create a cache engine with deterministic time, hashing, storage, and network responses. */
const fixture = (options = {}) => {
    const storage = options.storage ?? createStorage()
    const network = options.network ?? vi.fn(async () => new Response('tile', {headers: {'Cache-Control': 'max-age=3600', ETag: 'version-1'}}))
    let time = 1000
    const engine = createCartographicCache({
        storage, network, origin: 'https://studio.example',
        now: () => time,
        digest: options.digest ?? (value => webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
        estimate: options.estimate ?? (() => undefined),
    })
    return {engine, network, storage, advance: value => { time += value }}
}

/** Create an authenticated Ion terrain request without using real credentials. */
const terrain = (name = 'tile', token = 'test-token') => new Request(`https://assets.ion.cesium.com/1/${name}.terrain`, {headers: {Authorization: `Bearer ${token}`}})

/** Create an explicitly cacheable tile response. */
const tileResponse = (body = 'tile', headers = {}) => new Response(body, {headers: {'Cache-Control': 'max-age=3600', ...headers}})

/** Flush observable deferred network work through a controlled promise. */
const deferred = () => {
    let resolve
    const promise = new Promise(done => { resolve = done })
    return {promise, resolve}
}

describe('cartographic routing and freshness', () => {
    const providers = YAML.parse(readFileSync('public/layers-terrains.yaml', 'utf8')).providers
    const rules = buildTileCacheRules(providers)

    it('keeps the app and static worker fallback cache budgets aligned', () => {
        expect(DEFAULT_TILE_CACHE_BYTES).toBe(WORKER_DEFAULT_TILE_CACHE_BYTES)
    })

    it('covers the default ArcGIS imagery, Re:Earth terrain, and direct 3D content', () => {
        expect(classifyTileRequest(new Request('https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/22869/12/123/456'), rules)?.kind).toBe('imagery')
        expect(classifyTileRequest(new Request('https://terrain.reearth.land/cesium-mesh/ellipsoid/1/2/3.terrain'), rules)?.kind).toBe('terrain')
        expect(classifyTileRequest(new Request('https://buildings.reearth.land/tileset.json'), rules)?.kind).toBe('tiles3d')
        expect(classifyTileRequest(new Request('https://buildings.reearth.land/tiles/1.glb'), rules)?.kind).toBe('tiles3d')
    })

    it('restricts WMS and WMTS to configured tile operations', () => {
        expect(classifyTileRequest(new Request('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&TILEMATRIXSET=PM'), rules)?.kind).toBe('imagery')
        expect(classifyTileRequest(new Request('https://data.geopf.fr/wmts?REQUEST=GetCapabilities'), rules)).toBeNull()
        const wmsRules = buildTileCacheRules([{layers: [{tile: 'wms', type: 'base', layer: 'public-map', url: 'https://wms.example/map'}]}])
        const source = 'https://wms.example/map?REQUEST=GetMap&LAYERS=public-map'
        expect(classifyTileRequest(new Request(`https://studio.example/proxy.php?csurl=${encodeURIComponent(source)}`, {credentials: 'omit'}), wmsRules)?.kind).toBe('imagery')
        expect(classifyTileRequest(new Request('https://wms.example/map?REQUEST=GetFeatureInfo&LAYERS=public-map'), wmsRules)).toBeNull()
    })

    it('routes Mapterhorn terrain and imagery XYZ WebP tiles through their cache categories', () => {
        expect(classifyTileRequest(new Request('https://tiles.mapterhorn.com/12/2112/1500.webp'), rules))
            .toMatchObject({kind: 'terrain', ion: false, provider: 'mapterhorn'})
        expect(classifyTileRequest(new Request('https://tiles.mapterhorn.com/imagery/12/2112/1500.webp'), rules))
            .toMatchObject({kind: 'imagery', ion: false, provider: 'mapterhorn'})
        expect(classifyTileRequest(new Request('https://tiles.mapterhorn.com/tilejson.json'), rules)).toBeNull()
        expect(classifyTileRequest(new Request('https://tiles.mapterhorn.com/logo.webp'), rules)).toBeNull()
        const heightmapRules = buildTileCacheRules([{id: 'heightmaps', layers: [
            {type: 'terrain', terrainType: 'url', url: 'https://heightmaps.example/elevation'},
        ]}])
        expect(classifyTileRequest(new Request('https://heightmaps.example/elevation/12/1220/1500.png'), heightmapRules))
            .toMatchObject({kind: 'terrain', provider: 'heightmaps'})
    })

    it('registers vector tiles, provider identity, and declared nested 3D resource hosts', () => {
        const providerRules = buildTileCacheRules([
            {
                id: 'vector-source',
                cacheHosts: ['https://nested.example/tiles/'],
                layers: [
                    {type: 'vector', url: 'https://vector.example/tiles/{z}/{x}/{y}.pbf'},
                    {type: 'tiles3d', url: 'https://models.example/scene/tileset.json'},
                ],
            },
        ])
        expect(classifyTileRequest(new Request('https://vector.example/tiles/1/2/3.pbf'), providerRules))
            .toMatchObject({kind: 'vector', provider: 'vector-source'})
        expect(classifyTileRequest(new Request('https://nested.example/tiles/content/1.glb'), providerRules))
            .toMatchObject({kind: 'tiles3d', provider: 'vector-source'})
    })

    it('excludes Google layers by identity and every Google Maps tile host', () => {
        const googleRules = buildTileCacheRules([{id: 'cesium', layers: [
            {id: 'google-photorealistic-3d', type: 'base3d', sceneKind: 'google-photorealistic', assetId: 2275207},
            {id: 'google-maps-2d-satellite', type: 'base', tile: 'ion', imageryKind: 'google2d', assetId: 3830182},
        ]}])
        expect(classifyTileRequest(new Request('https://assets.ion.cesium.com/2275207/root.json'), googleRules)).toMatchObject({kind: 'bypass'})
        expect(classifyTileRequest(new Request('https://assets.ion.cesium.com/3830182/0/0/0.png'), googleRules)).toMatchObject({kind: 'bypass'})
        for (const host of ['tile.googleapis.com', 'maps.googleapis.com', 'mt0.google.com']) {
            expect(classifyTileRequest(new Request(`https://${host}/v1/3dtiles/root.json`), googleRules)).toMatchObject({kind: 'bypass'})
        }
    })

    it('routes catalog opt-outs and same-origin cookie requests directly to network', () => {
        const optOutRules = buildTileCacheRules([{id: 'restricted', layers: [
            {type: 'base', tile: 'slippy', cache: false, url: 'https://restricted.example/tiles/{z}/{x}/{y}.png'},
        ]}])
        expect(classifyTileRequest(new Request('https://restricted.example/tiles/1/2/3.png'), optOutRules))
            .toMatchObject({kind: 'bypass'})

        const sameOriginRules = buildTileCacheRules([{id: 'self-hosted', layers: [
            {type: 'base', tile: 'slippy', url: 'https://studio.example/map-tiles/{z}/{x}/{y}.png'},
        ]}])
        expect(classifyTileRequest(new Request('https://studio.example/map-tiles/1/2/3.png'), sameOriginRules, 'https://studio.example'))
            .toMatchObject({kind: 'bypass'})
    })

    it('does not cache application data, Google tiles, ranges, or unknown endpoints', () => {
        for (const url of ['https://studio.example/journeys.json', 'https://studio.example/route.gpx', 'https://unknown.example/1/2/3.png', 'https://terrain.reearth.land/cesium-mesh/ellipsoid-other/1.terrain']) {
            expect(classifyTileRequest(new Request(url), rules)).toBeNull()
        }
        expect(classifyTileRequest(new Request('https://tile.googleapis.com/v1/2dtiles/1/2/3'), rules))
            .toMatchObject({kind: 'bypass', provider: 'google'})
        expect(classifyTileRequest(new Request(terrain(), {headers: {Range: 'bytes=0-100'}}), rules)).toMatchObject({kind: 'bypass'})
        expect(classifyTileRequest(new Request(terrain(), {cache: 'no-store'}), rules)).toMatchObject({kind: 'bypass'})
    })

    it('keeps provider credentials out of persisted routing rules', () => {
        const rulesWithKey = buildTileCacheRules([{layers: [{tile: 'maptiler', url: 'https://tiles.example/maps/{z}/{x}/{y}.png?key=private-test-key'}]}])
        expect(JSON.stringify(rulesWithKey)).not.toContain('private-test-key')
    })

    it('normalizes missing, unsupported, or corrupt budget preferences', () => {
        for (const value of [undefined, null, -1, 'broken', 20 * 1024 ** 3]) expect(normalizeTileCacheBudget(value)).toBe(512 * 1024 ** 2)
        expect(normalizeTileCacheBudget(String(1024 ** 3))).toBe(1024 ** 3)
    })

    it('honors freshness, age, no-store, no-cache, and partial response policies', () => {
        expect(tileFreshnessDeadline(tileResponse('tile', {'Cache-Control': 'max-age=60', Age: '10'}), 1000)).toBe(51000)
        for (const control of ['no-store', 'private, no-store', 'no-cache', 'max-age=0']) expect(tileFreshnessDeadline(tileResponse('tile', {'Cache-Control': control}), 1000)).toBeLessThanOrEqual(1000)
        expect(tileFreshnessDeadline(new Response('tile'), 1000)).toBe(0)
        expect(tileFreshnessDeadline(new Response('partial', {status: 206}), 1000)).toBe(0)
    })
})

describe('persistent cartographic payload cache', () => {
    it('returns a cold tile miss while the complete cache index is being restored', async () => {
        const {engine, storage} = fixture()
        await engine.status()
        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        const scan = deferred()
        const scanStarted = deferred()
        metadataCache.keys.mockClear()
        metadataCache.keys.mockImplementation(() => {
            scanStarted.resolve()
            return scan.promise
        })
        const network = vi.fn(async () => tileResponse())
        const restarted = fixture({storage, network})

        const loading = restarted.engine.handle(terrain())
        await scanStarted.promise
        expect(await (await loading).text()).toBe('tile')
        expect(network).toHaveBeenCalledOnce()

        scan.resolve([])
        await restarted.engine.status()
        expect(await restarted.engine.status()).toMatchObject({usage: 4, entries: 1})
    })

    it('applies startup provider rules without waiting for the saved tile index', async () => {
        const {engine, storage} = fixture()
        await engine.handle(terrain('existing'))
        await engine.status()

        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        const scan = deferred()
        const scanStarted = deferred()
        metadataCache.keys.mockClear()
        metadataCache.keys.mockImplementation(() => {
            scanStarted.resolve()
            return scan.promise
        })
        const network = vi.fn(async () => tileResponse())
        const restarted = fixture({storage, network})
        const rules = buildTileCacheRules([{id: 'imagery', layers: [{tile: 'slippy', url: 'https://tiles.example/'}]}])

        await restarted.engine.configure({rules})
        expect(metadataCache.keys).not.toHaveBeenCalled()

        const loading = restarted.engine.handle(new Request('https://tiles.example/1/2/3.png'))
        await scanStarted.promise
        expect(await (await loading).text()).toBe('tile')
        expect(network).toHaveBeenCalledOnce()

        scan.resolve([...metadataCache.entries.keys()].map(url => new Request(url)))
        await restarted.engine.status()
    })

    it('serves a fresh cached tile while the complete cache index is being restored', async () => {
        const {engine, storage, network} = fixture()
        await engine.handle(terrain())
        await engine.status()
        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        const scan = deferred()
        const scanStarted = deferred()
        metadataCache.keys.mockImplementation(() => {
            scanStarted.resolve()
            return scan.promise
        })
        const restarted = fixture({storage, network})

        const loading = restarted.engine.handle(terrain())
        await scanStarted.promise
        expect(await (await loading).text()).toBe('tile')
        expect(network).toHaveBeenCalledOnce()

        scan.resolve([...metadataCache.entries.keys()].map(url => new Request(url)))
        await restarted.engine.status()
    })

    it('reuses a fresh response, counts bytes, and restores usage after worker restart', async () => {
        const {engine, storage, network} = fixture()
        expect(await (await engine.handle(terrain())).text()).toBe('tile')
        expect(await (await engine.handle(terrain())).text()).toBe('tile')
        expect(network).toHaveBeenCalledTimes(1)
        expect(await engine.status()).toMatchObject({usage: 4, entries: 1})
        const restarted = fixture({storage, network})
        expect(await restarted.engine.status()).toMatchObject({usage: 4, entries: 1})
        await restarted.engine.handle(terrain())
        expect(network).toHaveBeenCalledTimes(1)
    })

    it('does not publish an LRU touch when its metadata write fails', async () => {
        const {engine, network, storage} = fixture()
        const olderRequest = terrain('older')
        const newerRequest = terrain('newer')
        await engine.handle(olderRequest)
        await engine.status()
        await engine.handle(newerRequest)
        await engine.status()

        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        metadataCache.put.mockRejectedValueOnce(new Error('Metadata write failed'))
        expect(await (await engine.handle(olderRequest)).text()).toBe('tile')
        await engine.status()

        await engine.configure({maxBytes: 4})
        expect(await engine.status()).toMatchObject({usage: 4, entries: 1})
        await engine.handle(newerRequest)
        expect(network).toHaveBeenCalledTimes(2)
        await engine.handle(olderRequest)
        expect(network).toHaveBeenCalledTimes(3)
    })

    it('rejects malformed rules and ignores malformed rules restored from storage', async () => {
        const storage = createStorage()
        const metadataCache = await storage.open(TILE_CACHE_METADATA_NAME)
        await metadataCache.put('https://studio.example/__lgs_tile_cache__/configuration', new Response(JSON.stringify({
            maxBytes: 16,
            rules: [null],
        })))
        const {engine, network} = fixture({storage})

        await expect(engine.configure({rules: [null]})).rejects.toThrow('Invalid tile cache rules')
        expect(await engine.status()).toMatchObject({maxBytes: 16})
        expect(await (await engine.handle(terrain())).text()).toBe('tile')
        expect(network).toHaveBeenCalledOnce()
    })

    it('trims the least recently used response immediately when the budget decreases', async () => {
        const {engine, network} = fixture()
        await engine.configure({maxBytes: 12})
        await engine.handle(terrain('old'))
        await engine.handle(terrain('middle'))
        await engine.handle(terrain('new'))
        await engine.handle(terrain('old'))
        await engine.configure({maxBytes: 8})
        expect(await engine.status()).toMatchObject({usage: 8, entries: 2})
        await engine.handle(terrain('old'))
        expect(network).toHaveBeenCalledTimes(3)
        await engine.handle(terrain('middle'))
        expect(network).toHaveBeenCalledTimes(4)
    })

    it('does not download anything when a budget increases', async () => {
        const {engine, network, storage} = fixture()
        await engine.configure({maxBytes: 1024 ** 3})
        expect(network).not.toHaveBeenCalled()
        const restarted = fixture({storage: storage})
        expect((await restarted.engine.status()).maxBytes).toBe(1024 ** 3)
    })

    it('does not persist no-store, opaque, partial, or oversized responses', async () => {
        const opaque = new Response('hidden')
        Object.defineProperty(opaque, 'type', {value: 'opaque'})
        const restrictedResponses = [
            tileResponse('tile', {'Cache-Control': 'no-store'}),
            tileResponse('tile', {Vary: '*'}),
            tileResponse('tile', {Vary: 'Cookie'}),
            new Response('partial', {status: 206}),
            new Response('failed', {status: 404}),
            opaque,
        ]
        for (const response of restrictedResponses) {
            const {engine} = fixture({network: vi.fn(async () => response)})
            await engine.handle(terrain())
            expect((await engine.status()).entries).toBe(0)
        }
        const {engine} = fixture()
        await engine.configure({maxBytes: 3})
        await engine.handle(terrain())
        expect((await engine.status()).entries).toBe(0)
    })

    it('keeps private responses only in an opaque credential-derived account partition', async () => {
        const rules = buildTileCacheRules([{id: 'private-provider', layers: [{tile: 'slippy', url: 'https://private.example/tiles/'}]}])
        const network = vi.fn(async () => tileResponse('private', {'Cache-Control': 'private, max-age=60'}))
        const {engine, storage} = fixture({network})
        await engine.configure({rules})
        await engine.handle(new Request('https://private.example/tiles/1/2/3.png'))
        expect((await engine.status()).entries).toBe(0)

        for (const token of ['private-account-one', 'private-account-two']) {
            await engine.handle(new Request('https://private.example/tiles/1/2/3.png', {
                headers: {Authorization: `Bearer ${token}`},
            }))
        }
        const status = await engine.status()
        const metadata = storage.caches.get(TILE_CACHE_METADATA_NAME)
        const records = await Promise.all([...metadata.entries.values()].map(response => response.clone().json()))
        const accountRecords = records.filter(record => record.key?.includes('/resource/'))
        expect(status.entries).toBe(2)
        expect(accountRecords.map(record => record.partition)).toHaveLength(2)
        expect(accountRecords.every(record => record.partition.startsWith('account-'))).toBe(true)
        expect(JSON.stringify(records)).not.toContain('private-account-')
    })

    it('stores eligible imagery, terrain, vector, and nested 3D Tiles under one byte budget', async () => {
        const rules = buildTileCacheRules([{
            id: 'mixed-provider',
            cacheHosts: ['https://nested-models.example/resources/'],
            layers: [
                {type: 'base', tile: 'slippy', url: 'https://imagery.example/tiles/{z}/{x}/{y}.png'},
                {type: 'terrain', terrainType: 'url', url: 'https://terrain.example/mesh'},
                {type: 'vector', url: 'https://vectors.example/tiles/{z}/{x}/{y}.pbf'},
                {type: 'tiles3d', url: 'https://models.example/tileset.json'},
            ],
        }])
        const {engine, storage} = fixture()
        await engine.configure({maxBytes: 128, rules})
        const requests = [
            new Request('https://imagery.example/tiles/1/2/3.png'),
            new Request('https://terrain.example/mesh/1/2/3.terrain'),
            new Request('https://vectors.example/tiles/1/2/3.pbf'),
            new Request('https://models.example/tileset.json'),
            new Request('https://nested-models.example/resources/content/1.glb'),
        ]
        for (const request of requests) await engine.handle(request)
        expect(await engine.status()).toMatchObject({usage: 20, entries: 5, maxBytes: 128})
        const metadata = storage.caches.get(TILE_CACHE_METADATA_NAME)
        const records = await Promise.all([...metadata.entries.values()].map(response => response.clone().json()))
        const resources = records.filter(record => record.kind)
        expect(resources.map(record => record.kind).sort()).toEqual(['imagery', 'terrain', 'tiles3d', 'tiles3d', 'vector'])
        expect(resources.every(record => record.provider === 'mixed-provider' && record.partition === 'public')).toBe(true)
    })

    it('bypasses both reads and writes for cached Google Photorealistic identities and hosts', async () => {
        const zeroDigest = async () => new Uint8Array(32).buffer
        const googleRules = buildTileCacheRules([{id: 'cesium', layers: [
            {id: 'google-photorealistic-3d', type: 'base3d', sceneKind: 'google-photorealistic', assetId: 2275207},
        ]}])
        const {engine, storage} = fixture({digest: zeroDigest})
        await engine.configure({rules: googleRules})
        const cachedRequest = new Request('https://tile.googleapis.com/v1/3dtiles/root.json?key=google-private-key')
        const cachedKey = `https://studio.example/__lgs_tile_cache__/resource/${'00'.repeat(32)}`
        const dataCache = await storage.open(TILE_CACHE_NAME)
        const metadataCache = await storage.open(TILE_CACHE_METADATA_NAME)
        await dataCache.put(cachedKey, tileResponse('previous-google-content'))
        await metadataCache.put(cachedKey, new Response(JSON.stringify({
            key: cachedKey,
            size: 23,
            expiresAt: 100000,
            lastAccess: 1,
            partition: `account-${'00'.repeat(32)}`,
            provider: 'google',
            kind: 'tiles3d',
            ion: false,
            freshness: {deadline: 100000, vary: []},
        })))
        const network = vi.fn(async () => tileResponse('network-google-content'))
        const restarted = fixture({storage, digest: zeroDigest, network})
        await restarted.engine.status()
        dataCache.match.mockClear()
        dataCache.put.mockClear()

        const direct = await restarted.engine.handle(cachedRequest)
        const ionIdentity = await restarted.engine.handle(new Request('https://assets.ion.cesium.com/2275207/root.json', {
            headers: {Authorization: 'Bearer google-private-key'},
        }))
        expect(await direct.text()).toBe('network-google-content')
        expect(await ionIdentity.text()).toBe('network-google-content')
        expect(dataCache.match).not.toHaveBeenCalled()
        expect(dataCache.put).not.toHaveBeenCalled()
        expect(network).toHaveBeenCalledTimes(2)
    })

    it('returns network tiles without waiting for background CacheStorage writes', async () => {
        const started = deferred()
        const write = deferred()
        const {engine, storage} = fixture()
        await engine.status()
        const dataCache = storage.caches.get(TILE_CACHE_NAME)
        dataCache.put.mockImplementation(async (request, response) => {
            started.resolve()
            await write.promise
            dataCache.entries.set(typeof request === 'string' ? request : request.url, response.clone())
        })
        const retained = []
        const responsePromise = engine.handle(terrain(), undefined, promise => retained.push(promise))
        const response = await responsePromise
        await started.promise
        expect(await response.text()).toBe('tile')
        expect(retained).toHaveLength(1)
        write.resolve()
        await Promise.all(retained)
        expect((await engine.status()).usage).toBe(4)
    })

    it('serves other cached and uncached tiles while a tile write is blocked', async () => {
        const {engine, storage, network} = fixture()
        const cached = terrain('cached')
        await engine.handle(cached)
        await engine.status()

        const started = deferred()
        const write = deferred()
        storage.caches.get(TILE_CACHE_NAME).put.mockImplementationOnce(async () => {
            started.resolve()
            await write.promise
        })
        await engine.handle(terrain('blocked-write'))
        await started.promise
        try {
            const responses = await Promise.all([
                engine.handle(cached),
                engine.handle(terrain('uncached')),
            ])
            expect(await Promise.all(responses.map(response => response.text()))).toEqual(['tile', 'tile'])
            expect(network).toHaveBeenCalledTimes(3)
        }
        finally {
            write.resolve()
            await engine.status()
        }
    })

    it('revalidates an expired response and applies a 304 freshness update', async () => {
        const {engine, network, advance} = fixture()
        network.mockResolvedValueOnce(tileResponse('original', {'Cache-Control': 'max-age=1', ETag: 'v1'}))
        await engine.handle(terrain())
        advance(2000)
        network.mockResolvedValueOnce(new Response(null, {status: 304, headers: {'Cache-Control': 'max-age=60'}}))
        expect(await (await engine.handle(terrain())).text()).toBe('original')
        expect(network.mock.calls[1][0].headers.get('If-None-Match')).toBe('v1')
        await engine.handle(terrain())
        expect(network).toHaveBeenCalledTimes(2)
    })

    it('retries the original request when a provider rejects conditional CORS headers', async () => {
        const {engine, network, advance} = fixture()
        const request = terrain()
        network.mockResolvedValueOnce(tileResponse('original', {'Cache-Control': 'max-age=1', ETag: 'v1'}))
        await engine.handle(request)
        advance(2000)
        network.mockRejectedValueOnce(new TypeError('Conditional preflight rejected'))
        network.mockResolvedValueOnce(tileResponse('updated'))
        expect(await (await engine.handle(request)).text()).toBe('updated')
        expect(network.mock.calls[1][0].headers.get('If-None-Match')).toBe('v1')
        expect(network.mock.calls[2][0]).toBe(request)
        await engine.handle(request)
        expect(network).toHaveBeenCalledTimes(3)
    })

    it('preserves network access when CacheStorage fails', async () => {
        const storage = createStorage()
        storage.open.mockRejectedValue(new Error('Storage disabled'))
        const {engine, network} = fixture({storage})
        expect(await (await engine.handle(terrain())).text()).toBe('tile')
        expect(network).toHaveBeenCalledTimes(1)
        expect((await engine.status()).available).toBe(false)
    })

    it('coalesces simultaneous misses while returning independently consumable responses', async () => {
        const started = deferred()
        const response = deferred()
        const {engine, network} = fixture({network: vi.fn(() => { started.resolve()
            return response.promise })})
        const first = engine.handle(terrain())
        await started.promise
        const second = engine.handle(terrain())
        response.resolve(tileResponse())
        const results = await Promise.all([first, second])
        expect(await Promise.all(results.map(result => result.text()))).toEqual(['tile', 'tile'])
        expect(network).toHaveBeenCalledTimes(1)
    })

    it('does not coalesce requests with different cache modes', async () => {
        const started = [deferred(), deferred()]
        const responses = [deferred(), deferred()]
        let calls = 0
        const network = vi.fn(request => {
            const index = calls++
            started[index].resolve(request.cache)
            return responses[index].promise
        })
        const {engine} = fixture({network})
        const request = terrain()
        const first = engine.handle(request)
        await started[0].promise
        const second = engine.handle(new Request(request, {cache: 'reload'}))
        await started[1].promise

        responses[0].resolve(tileResponse('default response'))
        responses[1].resolve(tileResponse('reload response'))
        const results = await Promise.all([first, second])
        expect(await Promise.all(results.map(result => result.text()))).toEqual(['default response', 'reload response'])
        expect(network).toHaveBeenCalledTimes(2)
    })

    it('serializes concurrent writes against the shared byte limit', async () => {
        const {engine} = fixture()
        await engine.configure({maxBytes: 8})
        await Promise.all([
            engine.handle(terrain('concurrent-a')),
            engine.handle(terrain('concurrent-b')),
        ])
        expect(await engine.status()).toMatchObject({usage: 8, entries: 2})
    })

    it('does not repopulate after clearing an in-flight download', async () => {
        const started = deferred()
        const response = deferred()
        const {engine} = fixture({network: vi.fn(() => { started.resolve()
            return response.promise })})
        const loading = engine.handle(terrain())
        await started.promise
        await engine.clear()
        response.resolve(tileResponse())
        expect(await (await loading).text()).toBe('tile')
        expect((await engine.status()).entries).toBe(0)
    })

    it('reconciles payload accounting when metadata deletion fails', async () => {
        const {engine, storage} = fixture()
        await engine.handle(terrain())
        await engine.status()
        const dataCache = storage.caches.get(TILE_CACHE_NAME)
        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        metadataCache.delete.mockRejectedValueOnce(new Error('Metadata deletion failed'))

        await expect(engine.clear('ion')).rejects.toThrow('Metadata deletion failed')
        expect(dataCache.entries.size).toBe(0)
        expect(await engine.status()).toMatchObject({usage: 0, entries: 0})

        const restarted = fixture({storage})
        expect(await restarted.engine.status()).toMatchObject({usage: 0, entries: 0})
        expect(metadataCache.entries.size).toBe(0)
    })

    it('bypasses new requests while app-data deletion is waiting for storage removal', async () => {
        const deletionStarted = deferred()
        const finishDeletion = deferred()
        const rules = buildTileCacheRules([{id: 'public-provider', layers: [{tile: 'slippy', url: 'https://tiles.example/'}]}])
        const {engine, storage, network} = fixture()
        await engine.configure({rules})
        storage.delete.mockImplementation(async name => {
            if (name === TILE_CACHE_NAME) {
                deletionStarted.resolve()
                await finishDeletion.promise
            }
            return storage.caches.delete(name)
        })
        const deletion = engine.clear('app-data')
        await deletionStarted.promise
        const response = await engine.handle(new Request('https://tiles.example/1/2/3.png'))
        expect(await response.text()).toBe('tile')
        finishDeletion.resolve()
        await deletion
        expect(network).toHaveBeenCalledOnce()
        expect((await engine.status()).entries).toBe(0)
    })

    it('partitions credentials and never persists raw tokens or authenticated URLs', async () => {
        const {engine, network, storage} = fixture()
        await engine.handle(terrain('tile', 'credential-one'))
        await engine.handle(terrain('tile', 'credential-two'))
        expect(network).toHaveBeenCalledTimes(2)
        for (const name of [TILE_CACHE_NAME, TILE_CACHE_METADATA_NAME]) {
            for (const [key, response] of storage.caches.get(name).entries) {
                expect(key).not.toContain('assets.ion')
                expect(`${key}${await response.clone().text()}`).not.toContain('credential-')
            }
        }
    })

    it('removes authenticated response URLs and sensitive response headers from storage', async () => {
        const response = tileResponse('tile', {'X-Provider-Credential': 'private-test-key'})
        Object.defineProperty(response, 'url', {value: 'https://assets.ion.cesium.com/1/tile.terrain?key=private-test-key'})
        const {engine, storage} = fixture({network: vi.fn(async () => response)})
        await engine.handle(terrain())
        await engine.status()
        const saved = [...storage.caches.get(TILE_CACHE_NAME).entries.values()][0]
        expect(saved.url).toBe('')
        expect(saved.headers.has('X-Provider-Credential')).toBe(false)
        expect(saved.headers.get('Cache-Control')).toBe('max-age=3600')
    })

    it('retains imagery and terrain reserves while 3D resources grow', async () => {
        const {engine, network} = fixture()
        await engine.configure({maxBytes: 20, rules: buildTileCacheRules([{layers: [{tile: 'slippy', url: 'https://tiles.example/'}]}])})
        const imagery = new Request('https://tiles.example/1/2/3.png')
        await engine.handle(imagery)
        await engine.handle(terrain())
        for (const id of [1, 2, 3, 4]) await engine.handle(new Request(`https://assets.ion.cesium.com/100/${id}.glb`))
        expect((await engine.status()).usage).toBe(20)
        await engine.handle(imagery)
        await engine.handle(terrain())
        expect(network).toHaveBeenCalledTimes(6)
    })

    it('keeps downloaded responses usable after a quota failure', async () => {
        const {engine, storage} = fixture()
        await engine.status()
        const error = new Error('Quota exceeded')
        error.name = 'QuotaExceededError'
        storage.caches.get(TILE_CACHE_NAME).put.mockRejectedValueOnce(error)
        expect(await (await engine.handle(terrain())).text()).toBe('tile')
        expect((await engine.status()).usage).toBe(0)
    })

    it('purges only Ion entries on token changes and preserves PWA caches', async () => {
        const {engine, storage} = fixture()
        const app = await storage.open('lgs-studio-existing')
        await app.put('https://studio.example/index.html', new Response('app'))
        await engine.configure({rules: buildTileCacheRules([{layers: [{tile: 'slippy', url: 'https://tiles.example/'}]}])})
        await engine.handle(terrain())
        await engine.handle(new Request('https://tiles.example/1/2/3.png'))
        await engine.status()
        await engine.clear('ion')
        expect((await engine.status()).entries).toBe(1)
        await engine.clear()
        expect((await engine.status()).entries).toBe(0)
        expect(await (await app.match('https://studio.example/index.html')).text()).toBe('app')
    })

    it('clears every private account partition before a provider credential changes', async () => {
        const rules = buildTileCacheRules([{id: 'private-provider', layers: [{tile: 'slippy', url: 'https://private.example/tiles/'}]}])
        const {engine} = fixture()
        await engine.configure({rules})
        await engine.handle(new Request('https://private.example/tiles/1/2/3.png', {headers: {Authorization: 'Bearer first'}}))
        await engine.handle(new Request('https://private.example/tiles/1/2/3.png'))
        expect((await engine.status()).entries).toBe(2)
        await engine.clear('private')
        expect((await engine.status()).entries).toBe(1)
        expect((await engine.status()).usage).toBe(4)
    })

    it('deletes every account entry and index before acknowledging app-data removal', async () => {
        const rules = buildTileCacheRules([{id: 'public-provider', layers: [{tile: 'slippy', url: 'https://tiles.example/'}]}])
        const {engine, storage, network} = fixture()
        const appCache = await storage.open('lgs-studio-static-assets')
        await appCache.put('https://studio.example/index.html', new Response('app-shell'))
        await engine.configure({rules})
        await engine.handle(new Request('https://tiles.example/1/2/3.png'))
        await engine.handle(new Request('https://tiles.example/1/2/3.png', {headers: {Authorization: 'Bearer another-account'}}))
        const result = await engine.clear('app-data')
        expect(result).toMatchObject({usage: 0, entries: 0, available: true})
        expect([...storage.caches.get(TILE_CACHE_METADATA_NAME).entries.keys()]).toEqual([])
        expect(await (await appCache.match('https://studio.example/index.html')).text()).toBe('app-shell')
        const cached = await engine.handle(new Request('https://tiles.example/1/2/3.png'))
        expect(await cached.text()).toBe('tile')
        expect(network).toHaveBeenCalledTimes(3)
        expect((await engine.status()).entries).toBe(0)

        await engine.configure({rules})
        await engine.handle(new Request('https://tiles.example/1/2/3.png'))
        expect((await engine.status()).entries).toBe(1)
    })

    it('reports indexed usage without rescanning tile responses', async () => {
        const {engine, storage} = fixture()
        await engine.handle(terrain())
        const dataCache = storage.caches.get(TILE_CACHE_NAME)
        const metadataCache = storage.caches.get(TILE_CACHE_METADATA_NAME)
        dataCache.keys.mockClear()
        dataCache.match.mockClear()
        metadataCache.keys.mockClear()
        metadataCache.match.mockClear()

        expect(await engine.status()).toMatchObject({usage: 4, entries: 1})
        expect(await engine.status()).toMatchObject({usage: 4, entries: 1})
        expect(dataCache.keys).not.toHaveBeenCalled()
        expect(dataCache.match).not.toHaveBeenCalled()
        expect(metadataCache.keys).not.toHaveBeenCalled()
    })

    it('reduces the effective budget under origin storage pressure', async () => {
        const {engine} = fixture({estimate: () => ({quota: 100 * 1024 ** 2, usage: 30 * 1024 ** 2})})
        const status = await engine.status()
        expect(status.effectiveMaxBytes).toBe(Math.floor(6 * 1024 ** 2 * 0.8))
        expect(status.maxBytes).toBe(512 * 1024 ** 2)
    })

    it('discards the legacy Ion cache without modifying unrelated storage', async () => {
        const storage = createStorage()
        await storage.open('cesium-ion-assets')
        await storage.open('unrelated-cache')
        const {engine} = fixture({storage})
        await engine.status()
        expect(await storage.keys()).not.toContain('cesium-ion-assets')
        expect(await storage.keys()).toContain('unrelated-cache')
    })
})
