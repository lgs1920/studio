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

import {
    notifyReplayPreparationMapStartSettled,
    resetReplayPreparationMapStart,
    scheduleReplayPreparationEntry,
} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {afterEach, describe, expect, it, vi} from 'vitest'

const originalApplication = globalThis.__

afterEach(() => {
    resetReplayPreparationMapStart()
    vi.useRealTimers()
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

    it('starts preparing immediately with a shared 400 ms limit for recentering', async () => {
        vi.useFakeTimers()
        const enterReplayPreparation = vi.fn()
        globalThis.__ = {ui: {replay: {enterReplayPreparation}}}
        const recenter = vi.fn()
        scheduleReplayPreparationEntry({waitForCubeMapStart: true})
        await Promise.resolve()
        const firstEntry = enterReplayPreparation.mock.calls[0][0]
        void firstEntry.cubeMapStart.then(recenter)

        await vi.advanceTimersByTimeAsync(399)
        expect(recenter).not.toHaveBeenCalled()
        scheduleReplayPreparationEntry({waitForCubeMapStart: true})
        await Promise.resolve()
        expect(enterReplayPreparation.mock.calls[1][0].cubeMapStart).toBe(firstEntry.cubeMapStart)
        await vi.advanceTimersByTimeAsync(1)
        expect(recenter).toHaveBeenCalledOnce()

        resetReplayPreparationMapStart()
        expect(firstEntry.shouldApply()).toBe(false)
    })

    it('retains a cube signal received before Replay preparation starts', async () => {
        vi.useFakeTimers()
        const enterReplayPreparation = vi.fn()
        globalThis.__ = {ui: {replay: {enterReplayPreparation}}}
        notifyReplayPreparationMapStartSettled()
        scheduleReplayPreparationEntry({waitForCubeMapStart: true})
        await Promise.resolve()

        await enterReplayPreparation.mock.calls[0][0].cubeMapStart
        expect(vi.getTimerCount()).toBe(0)
    })
})
