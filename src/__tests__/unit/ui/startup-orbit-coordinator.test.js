/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: startup-orbit-coordinator.test.js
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

import {StartupOrbitCoordinator} from '@Core/ui/startup/StartupOrbitCoordinator'
import {describe, expect, it, vi} from 'vitest'

describe('startup orbit coordinator', () => {
    it('keeps the orbit queued until focus, map visibility, readiness, and camera ownership gates clear', () => {
        const coordinator = new StartupOrbitCoordinator()
        const startOrbit = vi.fn()

        expect(coordinator.queue(startOrbit)).toBe(true)
        expect(coordinator.takeWhenReady({
            appVisible: true,
            mapReady: true,
            cameraBusy: true,
            replayActive: false,
        })).toBeNull()
        expect(coordinator.takeWhenReady({
            appVisible: true,
            mapReady: true,
            cameraBusy: false,
            replayActive: true,
        })).toBeNull()
        expect(coordinator.takeWhenReady({
            appVisible: true,
            mapReady: false,
            cameraBusy: false,
            replayActive: false,
        })).toBeNull()
        expect(coordinator.takeWhenReady({
            appVisible: false,
            mapReady: true,
            cameraBusy: false,
            replayActive: false,
        })).toBeNull()
        expect(startOrbit).not.toHaveBeenCalled()

        expect(coordinator.takeWhenReady({
            appVisible: true,
            mapReady: true,
            cameraBusy: false,
            replayActive: false,
        })).toBe(startOrbit)
        expect(coordinator.takeWhenReady({
            appVisible: true,
            mapReady: true,
            cameraBusy: false,
            replayActive: false,
        })).toBeNull()
    })

    it('accepts a focus callback queued after every readiness gate has already changed', () => {
        const coordinator = new StartupOrbitCoordinator()
        const startOrbit = vi.fn()
        const ready = {
            appVisible: true,
            mapReady: true,
            cameraBusy: false,
            replayActive: false,
        }

        expect(coordinator.takeWhenReady(ready)).toBeNull()
        expect(coordinator.queue(startOrbit)).toBe(true)
        expect(coordinator.takeWhenReady(ready)).toBe(startOrbit)
    })
})
