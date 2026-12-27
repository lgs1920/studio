/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudAnimationScheduler.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Keep animated volume passes below the browser's full display refresh rate. */
export const CLOUD_ANIMATION_FRAME_INTERVAL_MS = 67

/** Coalesce scene invalidations into a bounded cloud animation cadence. */
export const createCloudAnimationScheduler = (
    scene,
    intervalMs = CLOUD_ANIMATION_FRAME_INTERVAL_MS,
) => {
    let timer = null
    let destroyed = false

    const cancel = () => {
        if (timer !== null) {
            globalThis.clearTimeout(timer)
            timer = null
        }
    }

    return {
        request() {
            if (destroyed || timer !== null) {
                return false
            }

            timer = globalThis.setTimeout(() => {
                timer = null
                if (!destroyed) {
                    scene.requestRender()
                }
            }, intervalMs)
            return true
        },
        cancel,
        destroy() {
            destroyed = true
            cancel()
        },
    }
}
