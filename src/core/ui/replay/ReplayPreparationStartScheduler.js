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
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

let pendingRequests = []
let flushScheduled = false

/**
 * Start one valid Replay preparation request after the current React commit.
 *
 * @param {object} request - Journey and stale-transition guard for preparation.
 */
export const scheduleReplayPreparationEntry = request => {
    pendingRequests.push(request)
    if (flushScheduled) {
        return
    }

    flushScheduled = true
    // Let same-commit effects start the drone renderer before Replay preparation proceeds.
    Promise.resolve().then(() => {
        flushScheduled = false
        const requests = pendingRequests
        pendingRequests = []
        const currentRequest = requests.reverse().find(candidate => {
            if (typeof candidate?.shouldApply !== 'function') {
                return true
            }
            try {
                return Boolean(candidate.shouldApply())
            }
            catch {
                return false
            }
        })

        if (!currentRequest) {
            return
        }

        try {
            const enterPreparation = globalThis.__?.ui?.replay?.enterReplayPreparation
            if (typeof enterPreparation !== 'function') {
                return
            }
            void Promise.resolve(enterPreparation(currentRequest)).catch(() => undefined)
        }
        catch {
            // Keep a fire-and-forget UI transition resilient to synchronous controller errors.
        }
    }).catch(() => undefined)
}
