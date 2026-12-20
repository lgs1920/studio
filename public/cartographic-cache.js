/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: cartographic-cache.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-02
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    DEFAULT_TILE_CACHE_BYTES,
    classifyTileRequest,
    tileCacheCredentialMaterial,
    tileFreshnessDeadline,
    tileVaryHeaders,
} from './cartographic-cache-policy.js'

/** Dedicated response cache, independent of journeys and the PWA shell. */
export const TILE_CACHE_NAME = 'lgs-cartographic-tiles-v2'
/** Dedicated small metadata records for byte accounting, routing, and LRU. */
export const TILE_CACHE_METADATA_NAME = 'lgs-cartographic-metadata-v2'
/** Maximum time a tile request may wait for persistent cache storage to open. */
const CACHE_OPEN_WAIT_LIMIT_MS = 100

/** Create a persistent cartographic cache with injectable browser boundaries. */
export const createCartographicCache = ({
    storage = globalThis.caches,
    network = request => fetch(request),
    digest = value => globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    estimate = () => globalThis.navigator?.storage?.estimate?.(),
    now = () => Date.now(),
    origin = globalThis.location?.origin ?? 'https://studio.invalid',
} = {}) => {
    let dataCache
    let metadataCache
    let opening
    let initialization
    let initialized = false
    let queue = Promise.resolve()
    let generation = 0
    let maxBytes = DEFAULT_TILE_CACHE_BYTES
    let effectiveMaxBytes = maxBytes
    let rules = []
    let available = true
    let accessSequence = 0
    let totalBytes = 0
    let lastEstimateAt = -Infinity
    let pressureLimit = Infinity
    let clearing = false
    let clearPromise = null
    let disabled = false
    const records = new Map()
    const pending = new Map()
    const backgroundWrites = new Set()
    const configurationKey = `${origin}/__lgs_tile_cache__/configuration`

    /** Serialize cache mutations while allowing network requests to run concurrently. */
    const serialize = operation => {
        const result = queue.then(operation)
        queue = result.catch(() => {})
        return result
    }

    /** Track background CacheStorage work for worker lifetime and accurate later status reads. */
    const trackBackground = (operation, keepAlive) => {
        let tracked
        tracked = Promise.resolve(operation).finally(() => backgroundWrites.delete(tracked))
        backgroundWrites.add(tracked)
        keepAlive(tracked)
        return tracked
    }

    /** Sum tracked response payload sizes without rereading binary contents. */
    const usage = () => totalBytes

    /** Return a monotonic access timestamp, including hits within the same millisecond. */
    const nextAccess = () => accessSequence = Math.max(now(), accessSequence + 1)

    /** Persist one small metadata record without rewriting a tile's binary payload. */
    const saveRecord = record => metadataCache.put(record.key, new Response(JSON.stringify(record)))

    /** Add or replace an indexed record without double-counting a concurrent direct cache hit. */
    const registerRecord = record => {
        const previous = records.get(record.key)
        const next = previous && previous.lastAccess > record.lastAccess
            ? {...record, lastAccess: previous.lastAccess}
            : record
        records.set(record.key, next)
        totalBytes += next.size - (previous?.size ?? 0)
        accessSequence = Math.max(accessSequence, next.lastAccess)
    }

    /** Persist an LRU touch before publishing it to the in-memory index. */
    const touchRecord = (key, startedGeneration, keepAlive) => {
        const lastAccess = nextAccess()
        return trackBackground(serialize(async () => {
            if (clearing || generation !== startedGeneration) return
            const current = records.get(key)
            if (!current || current.lastAccess >= lastAccess) return
            const touched = {...current, lastAccess}
            await saveRecord(touched)
            if (records.get(key) === current) registerRecord(touched)
        }).catch(() => { available = false }), keepAlive)
    }

    /** Validate one metadata record before either hydration or a direct cold-start lookup. */
    const isValidRecord = (record, key) => {
        const resourcePrefix = `${origin}/__lgs_tile_cache__/resource/`
        const validKey = typeof record?.key === 'string' && record.key.startsWith(resourcePrefix)
            && /^[a-f0-9]{64}$/.test(record.key.slice(resourcePrefix.length))
        const validPartition = record?.partition === 'public' || /^account-[a-f0-9]{64}$/.test(record?.partition ?? '')
        return validKey && record.key === key && Number.isSafeInteger(record.size) && record.size >= 0
            && Number.isFinite(record.lastAccess) && Number.isFinite(record.expiresAt)
            && ['imagery', 'terrain', 'vector', 'tiles3d'].includes(record.kind)
            && typeof record.provider === 'string' && Boolean(record.provider)
            && validPartition && record.freshness
            && Number.isFinite(record.freshness.deadline) && Array.isArray(record.freshness.vary)
            && typeof record.ion === 'boolean'
    }

    /** Validate one persisted provider rule before request classification can use it. */
    const isValidRule = rule => {
        if (!rule || typeof rule !== 'object' || Array.isArray(rule)
            || !['exclude', 'imagery', 'terrain', 'vector', 'tiles3d'].includes(rule.kind)
            || typeof rule.origin !== 'string' || typeof rule.path !== 'string'
            || !rule.path.startsWith('/') || /[?#]/.test(rule.path)) return false
        try {
            const url = new URL(rule.origin)
            if (!['http:', 'https:'].includes(url.protocol) || url.origin !== rule.origin) return false
        }
        catch { return false }
        if (rule.kind === 'exclude') return true
        return typeof rule.provider === 'string' && Boolean(rule.provider)
            && typeof rule.mode === 'string' && Boolean(rule.mode)
            && (rule.layer === undefined || typeof rule.layer === 'string')
            && (rule.matrixSet === undefined || typeof rule.matrixSet === 'string')
    }

    /** Read an exact resource's small metadata record without hydrating the complete tile index. */
    const readRecord = async key => {
        const saved = await metadataCache.match(key)
        if (!saved) return null
        try {
            const record = await saved.json()
            if (!isValidRecord(record, key)) throw new Error('Invalid cache record')
            return record
        }
        catch {
            await metadataCache.delete(key)
            return null
        }
    }

    /** Remove one resource and its accounting record together. */
    const remove = async record => {
        await dataCache.delete(record.key)
        const current = records.get(record.key)
        if (current && records.delete(record.key)) totalBytes -= current.size
        await metadataCache.delete(record.key)
    }

    /** Delete resource batches with bounded CacheStorage concurrency. */
    const removeRecords = async entries => {
        let offset = 0
        while (offset < entries.length) {
            await Promise.all(entries.slice(offset, offset + 32).map(remove))
            offset += 32
        }
    }

    /** Reserve origin storage for journeys and leave headroom for concurrent writes. */
    const resolveBudget = async (force = false) => {
        if (!force && now() - lastEstimateAt < 5000) return effectiveMaxBytes
        lastEstimateAt = now()
        effectiveMaxBytes = Math.min(maxBytes, pressureLimit)
        try {
            const storageEstimate = await estimate()
            if (Number.isFinite(storageEstimate?.quota) && Number.isFinite(storageEstimate?.usage)) {
                const otherUsage = Math.max(0, storageEstimate.usage - usage())
                const reserve = Math.max(64 * 1024 * 1024, Math.min(256 * 1024 * 1024, storageEstimate.quota * 0.05))
                effectiveMaxBytes = Math.min(maxBytes, pressureLimit, Math.max(0, Math.floor((storageEstimate.quota - otherUsage - reserve) * 0.8)))
            }
        }
        catch { /* Keep the configured cap when estimates are unavailable. */ }
        return effectiveMaxBytes
    }

    /** Evict expired resources first, then LRU resources with soft category reserves. */
    const trim = async (target = effectiveMaxBytes) => {
        await removeRecords([...records.values()].filter(record => record.expiresAt <= now()))
        const ordered = [...records.values()].sort((left, right) => left.lastAccess - right.lastAccess)
        const shares = {imagery: 0.2, terrain: 0.1, vector: 0.1}
        const totals = {imagery: 0, terrain: 0, vector: 0, tiles3d: 0}
        ordered.forEach(record => totals[record.kind] += record.size)
        const victims = []
        let total = usage()
        while (total > target && ordered.length) {
            const index = ordered.findIndex(record => record.kind === 'tiles3d'
                || totals[record.kind] - record.size >= Math.min(totals[record.kind], effectiveMaxBytes * shares[record.kind]))
            const [victim] = ordered.splice(index < 0 ? 0 : index, 1)
            victims.push(victim)
            totals[victim.kind] -= victim.size
            total -= victim.size
        }
        await removeRecords(victims)
    }

    /** Open caches and read routing configuration without scanning the tile index. */
    const openCaches = () => {
        if (opening) return opening
        opening = (async () => {
            dataCache = await storage.open(TILE_CACHE_NAME)
            metadataCache = await storage.open(TILE_CACHE_METADATA_NAME)
            const saved = await metadataCache.match(configurationKey)
            if (saved) {
                try {
                    const configuration = await saved.json()
                    const value = Number(configuration.maxBytes)
                    maxBytes = Number.isSafeInteger(value) && value > 0 && value <= 2 * 1024 ** 3 ? value : DEFAULT_TILE_CACHE_BYTES
                    rules = Array.isArray(configuration.rules) && configuration.rules.every(isValidRule)
                        ? configuration.rules
                        : []
                }
                catch { /* Use defaults when a configuration record is corrupt. */ }
            }
        })().catch(error => {
            opening = null
            dataCache = null
            metadataCache = null
            throw error
        })
        return opening
    }

    /** Let the network continue when a persistent cache operation stalls. */
    const waitForTileCacheOperation = operation => {
        let timeout
        return Promise.race([
            Promise.resolve(operation).then(value => ({ready: true, value}), () => ({ready: false})),
            new Promise(resolve => {
                timeout = setTimeout(() => resolve({ready: false}), CACHE_OPEN_WAIT_LIMIT_MS)
            }),
        ]).finally(() => clearTimeout(timeout))
    }

    /** Recover durable accounting and reconcile payloads after worker restarts. */
    const initialize = () => {
        if (initialization) return initialization
        initialization = (async () => {
            await openCaches()
            // Read small records in bounded batches instead of loading tile bodies.
            const keys = await metadataCache.keys()
            let offset = 0
            while (offset < keys.length) {
                await Promise.all(keys.slice(offset, offset + 32).map(async request => {
                    if (request.url === configurationKey) return
                    try {
                        const record = await (await metadataCache.match(request)).json()
                        if (!isValidRecord(record, request.url)) throw new Error('Invalid cache record')
                        registerRecord(record)
                    }
                    catch { await metadataCache.delete(request) }
                }))
                offset += 32
            }
            // Discard orphaned payloads and the old cache that lacked freshness metadata.
            const payloadKeys = await dataCache.keys()
            const payloadSet = new Set(payloadKeys.map(request => request.url))
            for (const record of records.values()) {
                if (!payloadSet.has(record.key)) await remove(record)
            }
            await Promise.all(payloadKeys.filter(request => !records.has(request.url)).map(request => dataCache.delete(request)))
            const cacheNames = await storage.keys()
            await Promise.all(cacheNames.filter(name => name === 'cesium-ion-assets'
                || name.startsWith('cesium-ion-assets-')
                || name === 'lgs-cartographic-tiles-v1'
                || name === 'lgs-cartographic-metadata-v1').map(name => storage.delete(name)))
            await resolveBudget()
            await trim()
            available = true
            initialized = true
        })().catch(error => {
            available = false
            initialization = null
            initialized = false
            records.clear()
            totalBytes = 0
            throw error
        })
        return initialization
    }

    /** Hash the complete request identity without persisting provider credentials. */
    const resourceKey = async (request, partition) => {
        const identity = JSON.stringify([request.url, [...request.headers].sort(([left], [right]) => left.localeCompare(right)), request.credentials, request.mode, partition])
        const hash = await digest(identity)
        const suffix = [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('')
        return `${origin}/__lgs_tile_cache__/resource/${suffix}`
    }

    /** Hash explicit request credentials into an opaque account partition. */
    const resolvePartition = async (request, classification) => {
        const material = tileCacheCredentialMaterial(request)
        if (!material) return 'public'
        const hash = await digest(`${classification.provider}:${material}`)
        const suffix = [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('')
        return `account-${suffix}`
    }

    /** Return tracked cache statistics and the effective storage-pressure limit. */
    const status = async () => {
        try {
            await initialize()
            await Promise.allSettled([...backgroundWrites])
            await serialize(async () => {
                await resolveBudget(true)
                if (usage() > effectiveMaxBytes) await trim()
            })
        }
        catch { available = false }
        return {usage: usage(), entries: records.size, maxBytes, effectiveMaxBytes, available}
    }

    /** Persist routing immediately and trim a reduced budget when accounting is ready. */
    const configure = async configuration => {
        await openCaches()
        return serialize(async () => {
            const nextRules = Array.isArray(configuration.rules)
                ? configuration.rules
                : rules
            if (Array.isArray(configuration.rules) && !configuration.rules.every(isValidRule)) {
                throw new TypeError('Invalid tile cache rules')
            }
            const value = Number(configuration.maxBytes)
            maxBytes = Number.isSafeInteger(value) && value > 0 && value <= 2 * 1024 ** 3 ? value : DEFAULT_TILE_CACHE_BYTES
            rules = nextRules
            disabled = false
            pressureLimit = Infinity
            await metadataCache.put(configurationKey, new Response(JSON.stringify({maxBytes, rules})))
            if (initialized) {
                await resolveBudget(true)
                await trim()
            }
            return {usage: usage(), entries: records.size, maxBytes, effectiveMaxBytes, available}
        })
    }

    /** Clear cartographic data while preventing requests from repopulating it mid-purge. */
    const clear = (scope = 'all') => {
        if (clearPromise) return clearPromise
        clearing = true
        generation++
        pending.clear()
        const operation = (async () => {
            await initialize()
            await serialize(async () => {
                if (scope === 'all' || scope === 'app-data') {
                    // Delete every account partition and both cache indexes in one acknowledged operation.
                    await Promise.all([storage.delete(TILE_CACHE_NAME), storage.delete(TILE_CACHE_METADATA_NAME)])
                    dataCache = await storage.open(TILE_CACHE_NAME)
                    metadataCache = await storage.open(TILE_CACHE_METADATA_NAME)
                    records.clear()
                    totalBytes = 0
                    if (scope === 'app-data') {
                        maxBytes = DEFAULT_TILE_CACHE_BYTES
                        effectiveMaxBytes = maxBytes
                        disabled = true
                    }
                    else {
                        await metadataCache.put(configurationKey, new Response(JSON.stringify({maxBytes, rules})))
                    }
                }
                else if (scope === 'ion') {
                    await removeRecords([...records.values()].filter(record => record.ion))
                }
                else if (scope === 'private') {
                    await removeRecords([...records.values()].filter(record => record.partition !== 'public'))
                }
            })
            return status()
        })()
        clearPromise = operation.finally(() => {
            clearing = false
            clearPromise = null
        })
        return clearPromise
    }

    /** Read or download a permitted resource without waiting for metadata writes. */
    const load = async (request, classification, key, partition, startedGeneration, keepAlive, knownMiss = false) => {
        let stale
        if (!knownMiss) {
            try {
                const record = records.get(key)
                if (record && !clearing && generation === startedGeneration) {
                    const response = await dataCache.match(key)
                    if (!clearing && generation === startedGeneration && records.get(key) === record) {
                        if (!response || record.expiresAt <= now()) {
                            void trackBackground(serialize(async () => {
                                if (!clearing && generation === startedGeneration && records.get(key) === record) {
                                    await remove(record)
                                }
                            }).catch(() => { available = false }), keepAlive)
                        }
                        if (response && record.expiresAt > now() && !['reload', 'no-cache'].includes(request.cache)) {
                            const touch = touchRecord(key, startedGeneration, keepAlive)
                            return {response, completion: touch}
                        }
                        stale = response
                    }
                }
            }
            catch { available = false }
        }

        let networkRequest = request
        if (stale?.headers.get('etag')) {
            const headers = new Headers(request.headers)
            headers.set('If-None-Match', stale.headers.get('etag'))
            networkRequest = new Request(request, {headers})
        }
        else if (stale?.headers.get('last-modified')) {
            const headers = new Headers(request.headers)
            headers.set('If-Modified-Since', stale.headers.get('last-modified'))
            networkRequest = new Request(request, {headers})
        }
        let response
        try { response = await network(networkRequest) }
        catch (error) {
            // Some providers do not allow conditional headers in their CORS preflight.
            if (networkRequest === request) throw error
            response = await network(request)
        }
        if (response.status === 304 && stale) {
            const headers = new Headers(stale.headers)
            response.headers.forEach((value, name) => headers.set(name, value))
            response = new Response(stale.body, {status: 200, headers})
        }
        const cacheControl = response.headers.get('cache-control') ?? ''
        const vary = tileVaryHeaders(request, response)
        const expiresAt = tileFreshnessDeadline(response, now())
        if (expiresAt <= now() || vary === null || /(?:^|,)\s*private\b/i.test(cacheControl) && partition === 'public') {
            return {response, completion: Promise.resolve()}
        }

        const write = (async () => {
            const size = (await response.clone().blob()).size
            await initialize()
            await serialize(async () => {
                if (clearing || generation !== startedGeneration) return
                await resolveBudget()
                if (size > effectiveMaxBytes) return
                // Evict before writing so a large tile cannot exceed the payload budget.
                if (records.has(key)) await remove(records.get(key))
                if (usage() + size > effectiveMaxBytes) await trim(Math.max(0, effectiveMaxBytes - size))
                // Persist only rendering and freshness headers, with no authenticated response URL.
                const headers = new Headers()
                for (const name of ['content-type', 'cache-control', 'etag', 'last-modified', 'date', 'expires', 'age', 'vary']) {
                    const value = response.headers.get(name)
                    if (value !== null) headers.set(name, value)
                }
                const storedResponse = new Response(response.clone().body, {status: 200, headers})
                try { await dataCache.put(key, storedResponse) }
                catch (error) {
                    if (error?.name !== 'QuotaExceededError') throw error
                    pressureLimit = Math.min(effectiveMaxBytes, Math.floor(usage() / 2))
                    effectiveMaxBytes = pressureLimit
                    await trim()
                    available = false
                    return
                }
                const record = {
                    key,
                    size,
                    expiresAt,
                    lastAccess: nextAccess(),
                    partition,
                    provider: classification.provider,
                    kind: classification.kind,
                    ion: classification.ion === true,
                    freshness: {
                        deadline: expiresAt,
                        etag: response.headers.get('etag'),
                        lastModified: response.headers.get('last-modified'),
                        vary,
                    },
                }
                try { await saveRecord(record) }
                catch (error) {
                    await dataCache.delete(key)
                    throw error
                }
                records.set(key, record)
                totalBytes += record.size
                available = true
            })
        })().catch(() => { available = false })
        const completion = trackBackground(write, keepAlive)
        return {response, completion}
    }

    /** Handle a request through the cache or the existing application fetch policy. */
    const handle = async (request, fallback = () => network(request), keepAlive = () => {}) => {
        const startedGeneration = generation
        if (clearing || disabled) {
            return classifyTileRequest(request, rules, origin) ? network(request) : fallback()
        }
        try {
            const cacheOpen = await waitForTileCacheOperation(openCaches())
            if (!cacheOpen.ready) return fallback()
        }
        catch { return fallback() }
        if (clearing || disabled || generation !== startedGeneration) return fallback()
        const classification = classifyTileRequest(request, rules, origin)
        if (!classification) return fallback()
        if (classification.kind === 'bypass') return network(request)
        let key
        let partition
        try {
            partition = await resolvePartition(request, classification)
            key = await resourceKey(request, partition)
        }
        catch { return fallback() }

        let knownMiss = false
        if (!initialized) {
            const recovery = initialize()
            keepAlive(recovery)
            try {
                const lookup = await waitForTileCacheOperation((async () => {
                    const record = await readRecord(key)
                    return {record, response: record ? await dataCache.match(key) : null}
                })())
                if (clearing || disabled || generation !== startedGeneration) return fallback()
                if (!lookup.ready) {
                    knownMiss = true
                }
                else {
                    const {record, response} = lookup.value
                    if (!record) knownMiss = true
                    else if (!response) {
                        await metadataCache.delete(key)
                        knownMiss = true
                    }
                    else {
                        registerRecord(record)
                        if (record.expiresAt > now() && !['reload', 'no-cache'].includes(request.cache)) {
                            void touchRecord(key, startedGeneration, keepAlive)
                            return response.clone()
                        }
                    }
                }
            }
            catch {
                available = false
                knownMiss = true
            }
        }
        const pendingKey = `${startedGeneration}:${request.cache}:${key}`
        if (!pending.has(pendingKey)) {
            const task = load(request, classification, key, partition, startedGeneration, keepAlive, knownMiss)
            pending.set(pendingKey, task)
            task.then(({completion}) => Promise.resolve(completion).finally(() => pending.delete(pendingKey)), () => pending.delete(pendingKey))
                .catch(() => {})
        }
        return (await pending.get(pendingKey)).response.clone()
    }

    return {handle, configure, clear, status}
}
