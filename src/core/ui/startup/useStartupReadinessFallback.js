/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: useStartupReadinessFallback.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-27
 * Last modified: 2026-11-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {useEffect, useState} from 'react'

const STARTUP_READINESS_FALLBACK_DELAY = 5000

/**
 * Allow startup entry after a bounded wait for optional map and POI readiness.
 * @param {{active: boolean, ready: boolean}} options - Whether the final startup phase is active and its optional work is ready.
 * @returns {boolean} Whether the five-second startup readiness deadline elapsed.
 */
export const useStartupReadinessFallback = ({active, ready}) => {
    const [deadlineReached, setDeadlineReached] = useState(false)

    useEffect(() => {
        if (!active || ready || deadlineReached) {
            return undefined
        }

        const timeout = window.setTimeout(() => setDeadlineReached(true), STARTUP_READINESS_FALLBACK_DELAY)
        return () => window.clearTimeout(timeout)
    }, [active, deadlineReached, ready])

    return deadlineReached
}
