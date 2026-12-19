#!/usr/bin/env bun
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: start-dev.mjs
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-19
 * Last modified: 2026-12-19
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {spawn} from 'node:child_process'
import {closeSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import process from 'node:process'
import {freeDevPort} from './free-dev-port.mjs'

const DEV_PORT = 5173
const PROJECT_ROOT = resolve(import.meta.dirname, '..')
const LOCK_PATH = join(tmpdir(), 'lgs1920-studio-dev-5173.lock')
const LOCK_INITIALIZATION_GRACE_MS = 1000
const LOCK_RETRY_INTERVAL_MS = 50
const LOCK_RETRY_LIMIT = 40

/** Check whether a process identifier is still active. */
const isProcessAlive = processId => {
    try {
        process.kill(processId, 0)
        return true
    }
    catch (error) {
        if (error?.code === 'ESRCH') return false
        if (error?.code === 'EPERM') return true
        throw error
    }
}

/** Read the owner and age of an existing development lock. */
const readLock = () => {
    try {
        const stats = statSync(LOCK_PATH)
        const processId = Number(readFileSync(LOCK_PATH, 'utf8').trim())
        return {age: Date.now() - stats.mtimeMs, processId}
    }
    catch (error) {
        if (error?.code === 'ENOENT') return null
        throw error
    }
}

/** Acquire an exclusive lock so parallel dev commands cannot race for port 5173. */
const acquireDevLock = async () => {
    for (let attempt = 0; attempt < LOCK_RETRY_LIMIT; attempt++) {
        try {
            const descriptor = openSync(LOCK_PATH, 'wx', 0o600)
            writeFileSync(descriptor, `${process.pid}\n`, 'utf8')
            return descriptor
        }
        catch (error) {
            if (error?.code !== 'EEXIST') throw error

            const lock = readLock()
            if (!lock) continue
            if (Number.isInteger(lock.processId) && lock.processId > 1 && isProcessAlive(lock.processId)) {
                return null
            }
            if (!Number.isInteger(lock.processId) && lock.age < LOCK_INITIALIZATION_GRACE_MS) {
                await Bun.sleep(LOCK_RETRY_INTERVAL_MS)
                continue
            }

            try {
                unlinkSync(LOCK_PATH)
            }
            catch (unlinkError) {
                if (unlinkError?.code !== 'ENOENT') throw unlinkError
            }
        }
    }

    throw new Error('Timed out while acquiring the development server lock')
}

/** Remove the lock after this process has stopped managing the dev server. */
const releaseDevLock = descriptor => {
    writeFileSync(descriptor, 'stopping\n', 'utf8')
    closeSync(descriptor)
    try {
        unlinkSync(LOCK_PATH)
    }
    catch (error) {
        if (error?.code !== 'ENOENT') throw error
    }
}

/** Start Vite on its configured fixed port using Bun. */
const startVite = () => new Promise((resolveExit, reject) => {
    const child = spawn(process.execPath, ['x', '--bun', 'vite', '--mode', 'development'], {
        cwd:   PROJECT_ROOT,
        stdio: 'inherit',
    })
    const forwardInterrupt = () => child.kill('SIGINT')
    const forwardTermination = () => child.kill('SIGTERM')
    process.on('SIGINT', forwardInterrupt)
    process.on('SIGTERM', forwardTermination)

    child.once('error', reject)
    child.once('exit', (code, signal) => {
        process.off('SIGINT', forwardInterrupt)
        process.off('SIGTERM', forwardTermination)
        resolveExit(code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1))
    })
})

/** Release a stale port owner, then start one managed Vite process. */
export const main = async () => {
    const lockDescriptor = await acquireDevLock()
    if (lockDescriptor === null) {
        console.log(`[dev] A LGS1920 Studio dev server is already starting or running on port ${DEV_PORT}.`)
        return
    }

    try {
        await freeDevPort(DEV_PORT)
        process.exitCode = await startVite()
    }
    finally {
        releaseDevLock(lockDescriptor)
    }
}

if (import.meta.main) {
    main().catch(error => {
        console.error(`[dev] ${error.message}`)
        process.exitCode = 1
    })
}
