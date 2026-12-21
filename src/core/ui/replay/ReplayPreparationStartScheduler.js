/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayPreparationStartScheduler.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    beginReplayPreparationEntryTrace,
    finishReplayPreparationEntryTrace,
    traceReplayPreparationEntryRequest,
} from './ReplayVideoTraceDebug'
import {markReplaySceneTransitionReady} from './ReplaySceneTransition'

let pendingRequests = []
let flushScheduled = false
const CUBE_MAP_START_TIMEOUT_MS = 400
let cubeMapStart = {settled: false}

const settleCubeMapStart = start => {
    start.settled = true
    if (start.timeout !== undefined) {
        globalThis.clearTimeout(start.timeout)
    }
    start.resolve?.()
}

/** Release pending callers and clear the signal when leaving preparation. */
export const resetReplayPreparationMapStart = () => {
    settleCubeMapStart(cubeMapStart)
    cubeMapStart = {settled: false}
}

/** Release recentering after the overhead view starts or becomes unavailable. */
export const notifyReplayPreparationMapStartSettled = () => settleCubeMapStart(cubeMapStart)

/** Start a single wait budget shared by the preparation entry requests. */
const waitForCubeMapStart = start => {
    if (start.settled) {
        return Promise.resolve()
    }
    start.promise ??= new Promise(resolve => {
        start.resolve = resolve
        start.timeout = globalThis.setTimeout(() => settleCubeMapStart(start), CUBE_MAP_START_TIMEOUT_MS)
    })
    return start.promise
}

const requestCanApply = request => {
    if (typeof request?.shouldApply !== 'function') {
        return true
    }
    try {
        return Boolean(request.shouldApply())
    }
    catch {
        return false
    }
}

/**
 * Start one valid Replay preparation request after the current React commit.
 *
 * @param {object} request - Journey and stale-transition guard for preparation.
 * @param {number|null} [request.sceneTransitionRevision] - Loading transition revision owned by this request.
 */
export const scheduleReplayPreparationEntry = request => {
    traceReplayPreparationEntryRequest({
        source: request?.source,
        journeySlug: request?.journey?.slug ?? null,
        waitForCubeMapStart: request?.waitForCubeMapStart === true,
    })
    pendingRequests.push(request)
    if (flushScheduled) {
        return
    }

    flushScheduled = true
    // Coalesce entry requests from the toolbar and timeline in the same commit.
    Promise.resolve().then(async () => {
        const requestCount = pendingRequests.length
        const requestSources = pendingRequests.map(pendingRequest => pendingRequest?.source ?? 'unknown')
        const request = pendingRequests.reverse().find(requestCanApply)
        pendingRequests = []
        flushScheduled = false

        const enterPreparation = globalThis.__?.ui?.replay?.enterReplayPreparation
        if (!request || typeof enterPreparation !== 'function') {
            if (request) {
                markReplaySceneTransitionReady(request.sceneTransitionRevision, 'preparation')
            }
            return
        }

        const entryTrace = beginReplayPreparationEntryTrace({
            requestCount,
            requestSources,
            selectedSource: request.source ?? 'unknown',
            journeySlug: request.journey?.slug ?? null,
        })
        const start = cubeMapStart
        try {
            const result = request.waitForCubeMapStart !== true
                ? await enterPreparation(request)
                : await enterPreparation({
                    ...request,
                    cubeMapStart: waitForCubeMapStart(start),
                    shouldApply: () => start === cubeMapStart && requestCanApply(request),
                })
            finishReplayPreparationEntryTrace(entryTrace, {succeeded: result === true})
            return result
        }
        catch (error) {
            finishReplayPreparationEntryTrace(entryTrace, {
                errorName: error?.name ?? null,
                errorMessage: error?.message ?? String(error),
            })
            throw error
        }
        finally {
            markReplaySceneTransitionReady(request.sceneTransitionRevision, 'preparation')
        }
    }).catch(() => undefined)
}
