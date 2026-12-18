/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayVideoTraceDebug.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-16
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

const TRACE_BUFFER_LIMIT = 1000
const TRACE_GLOBAL_KEY = '__lgsReplayVideoTrace'
let expertPreparationSessionSequence = 0
let recordingTraceSequence = 0
let activeExpertPreparationSession = null
let activeRecordingTrace = null

/** Read the monotonic clock used to correlate Replay startup trace entries. */
const traceNow = () => globalThis.performance?.now?.() ?? Date.now()

const safeValue = (value, depth = 0) => {
    if (value === null || value === undefined) {
        return value
    }

    if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
        return value
    }

    if (typeof value === 'function') {
        return '[function]'
    }

    if (typeof HTMLCanvasElement !== 'undefined' && value instanceof HTMLCanvasElement) {
        return {
            type:   'canvas',
            width:  value.width,
            height: value.height,
        }
    }

    if (depth >= 2) {
        return '[object]'
    }

    if (Array.isArray(value)) {
        return value.slice(0, 12).map(item => safeValue(item, depth + 1))
    }

    if (typeof value === 'object') {
        const result = {}
        Object.entries(value).slice(0, 32).forEach(([key, item]) => {
            result[key] = safeValue(item, depth + 1)
        })
        return result
    }

    return `${value}`
}

export const replayVideoTraceDebug = (event, payload = {}) => {
    const root = globalThis
    const buffer = Array.isArray(root[TRACE_GLOBAL_KEY])
                   ? root[TRACE_GLOBAL_KEY]
                   : (root[TRACE_GLOBAL_KEY] = [])
    const previous = buffer.at?.(-1)
    const time = root.performance?.now?.() ?? Date.now()
    const entry = {
        index: Number.isFinite(Number(previous?.index)) ? previous.index + 1 : 0,
        time,
        event,
        data:  safeValue(payload),
    }

    buffer.push(entry)
    while (buffer.length > TRACE_BUFFER_LIMIT) {
        buffer.shift()
    }

    return entry
}

/** Begin one diagnostic session for an Expert preparation opened from its launch button. */
export const beginReplayExpertPreparationTrace = ({journeySlug = null} = {}) => {
    if (activeExpertPreparationSession) {
        replayVideoTraceDebug('expert-preparation.session.finished', {
            preparationSessionId: activeExpertPreparationSession.id,
            journeySlug: activeExpertPreparationSession.journeySlug,
            requestCount: activeExpertPreparationSession.requestCount,
            entryCount: activeExpertPreparationSession.entryCount,
            reason: 'superseded',
        })
        activeExpertPreparationSession = null
    }

    const session = {
        id: ++expertPreparationSessionSequence,
        journeySlug,
        requestCount: 0,
        entryCount: 0,
        startedAt: traceNow(),
    }
    activeExpertPreparationSession = session
    replayVideoTraceDebug('expert-preparation.session.started', {
        preparationSessionId: session.id,
        journeySlug,
    })
    return session.id
}

/** Record an Expert editor opening milestone relative to the launch click. */
export const traceReplayExpertPreparationStage = (stage, payload = {}) => {
    const session = activeExpertPreparationSession
    if (!session) {
        return
    }

    replayVideoTraceDebug('expert-preparation.stage', {
        preparationSessionId: session.id,
        journeySlug: session.journeySlug,
        stage,
        elapsedSinceLaunchClickMillis: Math.max(0, traceNow() - session.startedAt),
        ...payload,
    })
}

/** Record one preparation request before the scheduler coalesces same-commit callers. */
export const traceReplayPreparationEntryRequest = ({
    source = 'unknown',
    journeySlug = null,
    waitForCubeMapStart = false,
} = {}) => {
    const session = activeExpertPreparationSession
    if (!session) {
        return null
    }

    session.requestCount += 1
    replayVideoTraceDebug('expert-preparation.entry.requested', {
        preparationSessionId: session.id,
        requestIndex: session.requestCount,
        source,
        journeySlug,
        waitForCubeMapStart,
    })
    return session.requestCount
}

/** Start timing one scheduler flush that enters Replay preparation. */
export const beginReplayPreparationEntryTrace = ({
    requestCount = 1,
    requestSources = [],
    selectedSource = 'unknown',
    journeySlug = null,
} = {}) => {
    const session = activeExpertPreparationSession
    if (!session) {
        return null
    }

    session.entryCount += 1
    const entryTrace = {
        preparationSessionId: session.id,
        entryIndex: session.entryCount,
        startedAt: traceNow(),
    }
    replayVideoTraceDebug('expert-preparation.entry.started', {
        ...entryTrace,
        requestCount,
        requestSources,
        selectedSource,
        journeySlug,
    })
    return entryTrace
}

/** Finish one timed preparation entry without changing its result. */
export const finishReplayPreparationEntryTrace = (entryTrace, {
    succeeded = false,
    errorName = null,
    errorMessage = null,
} = {}) => {
    if (!entryTrace) {
        return
    }

    replayVideoTraceDebug('expert-preparation.entry.finished', {
        preparationSessionId: entryTrace.preparationSessionId,
        entryIndex: entryTrace.entryIndex,
        elapsedMillis: Math.max(0, traceNow() - entryTrace.startedAt),
        succeeded,
        errorName,
        errorMessage,
    })
}

/** Close the active Expert preparation trace when its editor exits. */
export const endReplayExpertPreparationTrace = (reason = 'closed') => {
    const session = activeExpertPreparationSession
    if (!session) {
        return
    }

    replayVideoTraceDebug('expert-preparation.session.finished', {
        preparationSessionId: session.id,
        journeySlug: session.journeySlug,
        requestCount: session.requestCount,
        entryCount: session.entryCount,
        reason,
    })
    activeExpertPreparationSession = null
}

/** Start measuring a recording attempt from the Start Record action. */
export const beginReplayRecordingTrace = ({journeySlug = null, dryRun = false} = {}) => {
    if (activeRecordingTrace) {
        const previousTrace = activeRecordingTrace
        replayVideoTraceDebug('replay-recording.start.finished', {
            recordingTraceId: previousTrace.id,
            preparationSessionId: previousTrace.preparationSessionId,
            elapsedSinceRecordClickMillis: Math.max(0, traceNow() - previousTrace.startedAt),
            status: 'superseded',
        })
        activeRecordingTrace = null
    }

    const trace = {
        id: ++recordingTraceSequence,
        preparationSessionId: activeExpertPreparationSession?.id ?? null,
        journeySlug,
        dryRun,
        startedAt: traceNow(),
    }
    activeRecordingTrace = trace
    replayVideoTraceDebug('replay-recording.start.clicked', {
        recordingTraceId: trace.id,
        preparationSessionId: trace.preparationSessionId,
        journeySlug,
        dryRun,
    })
    return trace.id
}

/** Return the active recording identifiers and click-relative elapsed time for a trace event. */
export const getReplayRecordingTraceContext = () => {
    const trace = activeRecordingTrace
    if (!trace) {
        return {}
    }

    return {
        recordingTraceId: trace.id,
        preparationSessionId: trace.preparationSessionId,
        elapsedSinceRecordClickMillis: Math.max(0, traceNow() - trace.startedAt),
    }
}

/** Record a named recording startup boundary with time relative to the click. */
export const traceReplayRecordingStage = (stage, payload = {}) => {
    const trace = activeRecordingTrace
    if (!trace) {
        return
    }

    replayVideoTraceDebug('replay-recording.start.stage', {
        ...getReplayRecordingTraceContext(),
        stage,
        ...payload,
    })
}

/** Finish startup timing at the first rendered or encoder-submitted frame, or on an early exit. */
export const finishReplayRecordingTrace = ({status = 'failed', ...payload} = {}) => {
    const trace = activeRecordingTrace
    if (!trace) {
        return
    }

    replayVideoTraceDebug('replay-recording.start.finished', {
        ...getReplayRecordingTraceContext(),
        status,
        ...payload,
    })
    activeRecordingTrace = null
}
