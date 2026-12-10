/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-preparation-start-scheduler.test.js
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

import {scheduleReplayPreparationEntry} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {afterEach, describe, expect, it, vi} from 'vitest'

const originalApplication = globalThis.__

afterEach(() => {
    globalThis.__ = originalApplication
})

describe('Replay preparation start scheduler', () => {
    it('coalesces same-commit requests and chooses the latest applicable request', async () => {
        const enterReplayPreparation = vi.fn()
        const firstJourney = {slug: 'first'}
        const latestJourney = {slug: 'latest'}
        globalThis.__ = {ui: {replay: {enterReplayPreparation}}}

        scheduleReplayPreparationEntry({
            journey: firstJourney,
            shouldApply: () => true,
        })
        scheduleReplayPreparationEntry({
            journey: {slug: 'stale'},
            shouldApply: () => false,
        })
        scheduleReplayPreparationEntry({
            journey: latestJourney,
            shouldApply: () => true,
        })

        expect(enterReplayPreparation).not.toHaveBeenCalled()
        await Promise.resolve()

        expect(enterReplayPreparation).toHaveBeenCalledTimes(1)
        expect(enterReplayPreparation).toHaveBeenCalledWith(expect.objectContaining({journey: latestJourney}))
    })

    it('skips a request invalidated before the scheduled start', async () => {
        const enterReplayPreparation = vi.fn()
        globalThis.__ = {ui: {replay: {enterReplayPreparation}}}

        scheduleReplayPreparationEntry({shouldApply: () => false})
        await Promise.resolve()

        expect(enterReplayPreparation).not.toHaveBeenCalled()
    })
})
