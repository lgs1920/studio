/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: StartupOrbitCoordinator.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Hold the startup orbit until every startup and camera ownership gate is ready. */
export class StartupOrbitCoordinator {
    #pendingOrbit = null

    /** Queue the single orbit requested after the initial camera focus. */
    queue(callback) {
        if (typeof callback !== 'function') return false
        this.#pendingOrbit = callback
        return true
    }

    /** Return the queued orbit once the visible map is ready and its camera is idle. */
    takeWhenReady({appVisible, mapReady, cameraBusy, replayActive} = {}) {
        if (!this.#pendingOrbit || !appVisible || !mapReady || cameraBusy || replayActive) {
            return null
        }

        const callback = this.#pendingOrbit
        this.#pendingOrbit = null
        return callback
    }
}
