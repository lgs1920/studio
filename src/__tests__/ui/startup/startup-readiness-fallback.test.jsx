/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: startup-readiness-fallback.test.jsx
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

import {act, cleanup, renderHook} from '@testing-library/react'
import {useStartupReadinessFallback} from '@Core/ui/startup/useStartupReadinessFallback'
import {afterEach, describe, expect, it, vi} from 'vitest'

afterEach(() => {
    cleanup()
    vi.useRealTimers()
})

describe('startup readiness fallback', () => {
    it('expires after five seconds while the final scene is still loading', async () => {
        vi.useFakeTimers()
        const {result} = renderHook(({active, ready}) => useStartupReadinessFallback({active, ready}), {
            initialProps: {active: true, ready: false},
        })

        await act(async () => vi.advanceTimersByTime(4999))
        expect(result.current).toBe(false)

        await act(async () => vi.advanceTimersByTime(1))
        expect(result.current).toBe(true)
    })

    it('cancels the fallback when optional map and POI readiness completes first', async () => {
        vi.useFakeTimers()
        const {result, rerender} = renderHook(
            ({active, ready}) => useStartupReadinessFallback({active, ready}),
            {initialProps: {active: true, ready: false}},
        )

        await act(async () => vi.advanceTimersByTime(4000))
        rerender({active: true, ready: true})
        await act(async () => vi.advanceTimersByTime(5000))

        expect(result.current).toBe(false)
    })

    it('starts only in the final startup phase and clears the timer when that phase ends', async () => {
        vi.useFakeTimers()
        const {result, rerender} = renderHook(
            ({active, ready}) => useStartupReadinessFallback({active, ready}),
            {initialProps: {active: false, ready: false}},
        )

        await act(async () => vi.advanceTimersByTime(5000))
        expect(result.current).toBe(false)

        rerender({active: true, ready: false})
        await act(async () => vi.advanceTimersByTime(4000))
        rerender({active: false, ready: false})
        await act(async () => vi.advanceTimersByTime(1000))

        expect(result.current).toBe(false)
    })
})
