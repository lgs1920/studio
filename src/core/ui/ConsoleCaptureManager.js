/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ConsoleCaptureManager.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-21
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {DEBUG_STORE, WEEK} from '@Core/constants'

const CONSOLE_METHODS = [
    'assert', 'count', 'countReset', 'debug', 'dir', 'dirxml', 'error', 'group', 'groupCollapsed', 'groupEnd',
    'info', 'log', 'table', 'time', 'timeEnd', 'timeLog', 'trace', 'warn',
]
const FLUSH_DELAY_MS = 200
const MAX_SERIALIZED_DEPTH = 5
const MAX_SERIALIZED_ITEMS = 100
const MAX_SNAPSHOT_NODES = 1000

/** Convert one console argument to a bounded, structured-clone-safe snapshot. */
const serializeConsoleValue = (value, context = {seen: new WeakSet(), remaining: {value: MAX_SNAPSHOT_NODES}}, depth = 0) => {
    if (context.remaining.value <= 0) {
        return '[Snapshot truncated]'
    }
    context.remaining.value -= 1
    if (value === null || typeof value === 'string' || typeof value === 'boolean') {
        return value
    }
    if (typeof value === 'undefined') {
        return {type: 'undefined'}
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : String(value)
    }
    if (typeof value === 'bigint') {
        return `${value}n`
    }
    if (typeof value === 'symbol') {
        return String(value)
    }
    if (typeof value === 'function') {
        return `[Function ${value.name || 'anonymous'}]`
    }
    if (context.seen.has(value)) {
        return '[Circular]'
    }
    context.seen.add(value)

    if (value instanceof Error || Object.prototype.toString.call(value) === '[object Error]') {
        return {
            type: 'Error',
            name: value.name || 'Error',
            message: value.message || '',
            stack: value.stack || null,
            ...(value.cause === undefined ? {} : {cause: serializeConsoleValue(value.cause, context, depth + 1)}),
        }
    }
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString()
    }
    if (typeof Element !== 'undefined' && value instanceof Element) {
        return {
            type: 'Element',
            tagName: value.tagName.toLowerCase(),
            id: value.id || null,
            className: typeof value.className === 'string' ? value.className : null,
        }
    }
    if (ArrayBuffer.isView(value)) {
        const totalValues = value instanceof DataView ? value.byteLength : value.length
        const values = value instanceof DataView
            ? Array.from(new Uint8Array(value.buffer, value.byteOffset, Math.min(value.byteLength, MAX_SERIALIZED_ITEMS)))
            : Array.from(value.slice(0, MAX_SERIALIZED_ITEMS), item => serializeConsoleValue(item, context, depth + 1))
        return {
            type: value.constructor?.name ?? 'TypedArray',
            length: totalValues,
            values,
            ...(totalValues > values.length ? {truncated: totalValues - values.length} : {}),
        }
    }
    if (value instanceof ArrayBuffer) {
        return {
            type: 'ArrayBuffer',
            byteLength: value.byteLength,
            values: Array.from(new Uint8Array(value, 0, Math.min(value.byteLength, MAX_SERIALIZED_ITEMS))),
            ...(value.byteLength > MAX_SERIALIZED_ITEMS ? {truncated: value.byteLength - MAX_SERIALIZED_ITEMS} : {}),
        }
    }
    if (depth >= MAX_SERIALIZED_DEPTH) {
        return `[${Object.prototype.toString.call(value)}]`
    }
    if (Array.isArray(value)) {
        const items = value.slice(0, MAX_SERIALIZED_ITEMS).map(item => serializeConsoleValue(item, context, depth + 1))
        if (value.length > MAX_SERIALIZED_ITEMS) {
            items.push(`[${value.length - MAX_SERIALIZED_ITEMS} more items]`)
        }
        return items
    }
    if (value instanceof Map) {
        const entries = []
        const iterator = value.entries()
        for (let index = 0; index < MAX_SERIALIZED_ITEMS; index += 1) {
            const next = iterator.next()
            if (next.done) {
                break
            }
            entries.push([
                serializeConsoleValue(next.value[0], context, depth + 1),
                serializeConsoleValue(next.value[1], context, depth + 1),
            ])
        }
        return {
            type: 'Map',
            entries,
            ...(value.size > entries.length ? {truncated: value.size - entries.length} : {}),
        }
    }
    if (value instanceof Set) {
        const values = []
        const iterator = value.values()
        for (let index = 0; index < MAX_SERIALIZED_ITEMS; index += 1) {
            const next = iterator.next()
            if (next.done) {
                break
            }
            values.push(serializeConsoleValue(next.value, context, depth + 1))
        }
        return {
            type: 'Set',
            values,
            ...(value.size > values.length ? {truncated: value.size - values.length} : {}),
        }
    }

    const serialized = {}
    let propertyCount = 0
    let truncated = false
    for (const key in value) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) {
            continue
        }
        if (propertyCount >= MAX_SERIALIZED_ITEMS) {
            truncated = true
            break
        }
        try {
            serialized[key] = serializeConsoleValue(value[key], context, depth + 1)
        }
        catch {
            serialized[key] = '[Unreadable property]'
        }
        propertyCount += 1
    }
    if (truncated) {
        serialized.__truncatedProperties = true
    }
    return serialized
}

/** Build a sortable IndexedDB key for one buffered console batch. */
const createBatchKey = (timestamp, sequence) => {
    const suffix = globalThis.crypto?.randomUUID?.() ?? `${sequence}-${Math.random().toString(16).slice(2)}`
    return `${String(timestamp).padStart(13, '0')}-${suffix}`
}

/** Capture application console output and retain a short local diagnostic history. */
export class ConsoleCaptureManager {
    #database
    #enabled = false
    #originalMethods = new Map()
    #pendingEntries = []
    #inFlightEntries = []
    #flushTimer = null
    #flushInProgress = false
    #sequence = 0
    #listeners = new Set()
    #nativeConsole
    #nativeError

    /** Create a console capture manager for the application database. */
    constructor(database) {
        this.#database = database
        this.#nativeConsole = globalThis.console
        this.#nativeError = this.#nativeConsole?.error?.bind(this.#nativeConsole)
    }

    /** Rebind the manager after application settings and databases are hydrated. */
    configure = (database, enabled = false) => {
        if (this.#database !== database) {
            this.setEnabled(false)
            this.#database = database
        }
        this.setEnabled(enabled)
    }

    /** Enable or disable persistence while preserving the original DevTools output. */
    setEnabled = enabled => {
        const nextEnabled = enabled === true
        if (this.#enabled === nextEnabled) {
            return
        }

        this.#enabled = nextEnabled
        if (nextEnabled) {
            this.#installConsoleMethods()
            return
        }

        this.#restoreConsoleMethods()
        if (this.#flushTimer !== null) {
            globalThis.clearTimeout(this.#flushTimer)
            this.#flushTimer = null
        }
        void this.#flushPendingEntries()
    }

    /** Subscribe to persisted console batch updates and return an unsubscribe function. */
    subscribe = listener => {
        if (typeof listener !== 'function') {
            return () => undefined
        }

        this.#listeners.add(listener)
        return () => this.#listeners.delete(listener)
    }

    /** Read unexpired console entries and include batches still waiting to persist. */
    getEntries = async () => {
        if (!this.#database) {
            return []
        }

        const keys = await this.#database.keys(DEBUG_STORE)
        const batches = await Promise.all(keys.map(key => this.#database.get(key, DEBUG_STORE)))
        const cutoff = Date.now() - WEEK * 1000
        const entries = batches.flatMap(batch => Array.isArray(batch?.entries) ? batch.entries : [])
            .filter(entry => Number.isFinite(entry?.timestamp) && entry.timestamp >= cutoff)
        const combined = [...entries, ...this.#inFlightEntries, ...this.#pendingEntries]
        return Array.from(new Map(combined.map(entry => [entry.id, entry])).values())
            .filter(entry => entry.timestamp >= cutoff)
            .sort((left, right) => left.timestamp - right.timestamp)
    }

    /** Install wrappers for console methods that produce visible output. */
    #installConsoleMethods = () => {
        for (const method of CONSOLE_METHODS) {
            const original = this.#nativeConsole?.[method]
            if (typeof original !== 'function' || this.#originalMethods.has(method)) {
                continue
            }

            /** Forward the call and queue a local snapshot of its arguments. */
            const wrapped = (...args) => {
                original.apply(this.#nativeConsole, args)
                if (method === 'assert' && Boolean(args[0])) {
                    return
                }
                try {
                    this.#queueEntry(method, args)
                }
                catch (error) {
                    this.#nativeError?.('[ConsoleCaptureManager] Failed to snapshot console output.', error)
                }
            }
            try {
                this.#nativeConsole[method] = wrapped
                if (this.#nativeConsole[method] === wrapped) {
                    this.#originalMethods.set(method, {original, wrapped})
                }
            }
            catch {
                continue
            }
        }
    }

    /** Restore console methods only when this manager still owns each wrapper. */
    #restoreConsoleMethods = () => {
        for (const [method, {original, wrapped}] of this.#originalMethods) {
            if (this.#nativeConsole?.[method] === wrapped) {
                this.#nativeConsole[method] = original
            }
        }
        this.#originalMethods.clear()
    }

    /** Snapshot a console call and schedule a grouped IndexedDB write. */
    #queueEntry = (level, args) => {
        const timestamp = Date.now()
        const remaining = {value: MAX_SNAPSHOT_NODES}
        const capturedArguments = args.slice(0, MAX_SERIALIZED_ITEMS)
            .map(value => serializeConsoleValue(value, {seen: new WeakSet(), remaining}))
        if (args.length > MAX_SERIALIZED_ITEMS) {
            capturedArguments.push(`[${args.length - MAX_SERIALIZED_ITEMS} more arguments]`)
        }
        if (level === 'trace') {
            capturedArguments.push(serializeConsoleValue(new Error(), {seen: new WeakSet(), remaining}))
        }
        this.#pendingEntries.push({
            id: globalThis.crypto?.randomUUID?.() ?? `${timestamp}-${this.#sequence++}`,
            timestamp,
            level,
            arguments: capturedArguments,
        })
        this.#scheduleFlush()
    }

    /** Debounce log persistence so bursts share one IndexedDB record. */
    #scheduleFlush = () => {
        if (this.#flushTimer !== null || this.#flushInProgress || this.#pendingEntries.length === 0) {
            return
        }

        this.#flushTimer = globalThis.setTimeout(() => {
            this.#flushTimer = null
            void this.#flushPendingEntries()
        }, FLUSH_DELAY_MS)
    }

    /** Persist the pending console batch with the one-week LocalDB TTL. */
    #flushPendingEntries = async () => {
        if (this.#flushInProgress || this.#pendingEntries.length === 0 || !this.#database) {
            return
        }

        const entries = this.#pendingEntries.splice(0)
        this.#inFlightEntries = entries
        this.#flushInProgress = true
        let persisted = false
        try {
            await this.#database.put(
                createBatchKey(entries[0].timestamp, this.#sequence++),
                {entries},
                DEBUG_STORE,
                WEEK,
            )
            persisted = true
        }
        catch (error) {
            this.#nativeError?.('[ConsoleCaptureManager] Failed to persist console output.', error)
        }
        finally {
            this.#inFlightEntries = []
            this.#flushInProgress = false
            if (persisted) {
                this.#notifyListeners(entries)
            }
            if (this.#pendingEntries.length > 0) {
                this.#scheduleFlush()
            }
        }
    }

    /** Notify settings views that a console batch was stored. */
    #notifyListeners = entries => {
        for (const listener of this.#listeners) {
            try {
                listener(entries)
            }
            catch (error) {
                this.#nativeError?.('[ConsoleCaptureManager] A diagnostics listener failed.', error)
            }
        }
    }
}
