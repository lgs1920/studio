/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExportFrameReadiness.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-07
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Read the monotonic browser clock, falling back to wall-clock time. */
const defaultNow = () => globalThis.performance?.now?.() ?? Date.now()

/**
 * Wait for bounded Cesium frame readiness under an adaptive or strict policy.
 *
 * @param {Object} options - Readiness adapter and policy.
 * @param {Function} options.prepareForCapture - Bounded scene-readiness operation.
 * @param {'adaptive'|'strict'} [options.policy='adaptive'] - Timeout policy.
 * @param {number} [options.maxMillis=5000] - Total wait limit shared across attempts.
 * @param {number} [options.maxRetries=2] - Additional strict attempts after timeout.
 * @param {AbortSignal|null} [options.signal=null] - Export cancellation signal.
 * @param {Function} [options.now=defaultNow] - Monotonic clock used to enforce the total limit.
 * @returns {Promise<Object>} Readiness status, attempt count and optional error.
 */
export const qualifyReplayExportFrameReadiness = async ({
    prepareForCapture,
    policy = 'adaptive',
    maxMillis = 5000,
    maxRetries = 2,
    signal = null,
    settled = false,
    speedLevel = 'normal',
    now = defaultNow,
} = {}) => {
    const strict = policy === 'strict'
    const retryLimit = strict ? Math.max(0, Math.trunc(Number(maxRetries) || 0)) : 0
    const requestedBudget = Number(maxMillis)
    const totalBudgetMillis = Number.isFinite(requestedBudget) ? Math.max(0, requestedBudget) : 5000
    const startedAt = now()
    let attempts = 0
    let timeouts = 0
    const cancellationError = () => {
        const error = new Error('Replay frame readiness was cancelled.')
        error.name = 'AbortError'
        return error
    }

    while (attempts <= retryLimit) {
        attempts += 1
        if (signal?.aborted) {
            return {status: 'cancelled', attempts, timeouts, error: signal.reason ?? cancellationError()}
        }

        const remainingAttempts = Math.max(1, retryLimit - attempts + 2)
        const elapsedMillis = Math.max(0, now() - startedAt)
        const remainingBudgetMillis = Math.max(0, totalBudgetMillis - elapsedMillis)
        const attemptBudgetMillis = remainingAttempts > 1
            ? Math.ceil(remainingBudgetMillis / remainingAttempts)
            : remainingBudgetMillis

        try {
            const ready = await prepareForCapture?.({
                maxMillis: attemptBudgetMillis,
                signal,
                settled,
                speedLevel,
            })
            if (signal?.aborted) {
                return {status: 'cancelled', attempts, timeouts, error: signal.reason ?? cancellationError()}
            }
            if (ready === true) {
                return {status: 'ready', attempts, timeouts, error: null}
            }
            timeouts += 1
        }
        catch (error) {
            return {
                status: error?.name === 'AbortError' || signal?.aborted ? 'cancelled' : 'failed',
                attempts,
                timeouts,
                error: error ?? cancellationError(),
            }
        }

        if (now() - startedAt >= totalBudgetMillis) {
            break
        }
    }

    return {status: 'timeout', attempts, timeouts, error: null}
}
