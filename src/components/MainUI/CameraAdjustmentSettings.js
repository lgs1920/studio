/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentSettings.js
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
    isJourneyReplayCameraActive,
    currentJourneyReplayCameraSettings,
} from '@Core/ui/replay/JourneyReplayRuntime'
import {
    normalizeJourneyReplayCamera,
    toGlobalReplayCameraSettings,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {
    REPLAY_USER_MODE_BASIC,
    REPLAY_USER_MODE_EXPERT,
    syncJourneyBasicReplayCamera,
    syncJourneyExpertReplayCamera,
} from '@Core/ui/replay/ReplayUserModes'
import {REPLAY_CAMERA_ANGLE_GUIDE_CHANGE_EVENT} from '@Core/ui/replay/JourneyReplayCameraAngleGuide'
import {getBasicReplaySettings, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'

export const CAMERA_ADJUSTMENT_SIMULATION_EVENT = 'lgs:camera-adjustment-simulation'
export const CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT = 'lgs:camera-adjustment-drone-size'
export const CAMERA_ADJUSTMENT_DRONE_REAL_SIZE_SCALE_RATIO = 5

/**
 * Persist a camera adjustment and refresh the Replay preparation pose when available.
 *
 * @param {Object} updates - Normalized camera settings to apply.
 * @returns {boolean} Whether the adjustment was accepted.
 */
export const applyCameraAdjustmentSettings = updates => {
    const settings = globalThis.lgs?.settings?.ui?.replay
    const replayStore = globalThis.lgs?.stores?.replay
    if (!settings?.camera || !replayStore || isJourneyReplayCameraActive(replayStore)) {
        return false
    }

    const nextCamera = normalizeJourneyReplayCamera(
        Object.assign({}, currentJourneyReplayCameraSettings(), updates),
    )
    const globalCamera = toGlobalReplayCameraSettings(nextCamera)
    settings.camera = globalCamera

    if (settings.userMode === REPLAY_USER_MODE_BASIC) {
        globalThis.lgs.settings.ui.replay = writeBasicReplaySettings(settings, Object.assign(
            {}, getBasicReplaySettings(settings) ?? {}, {camera: globalCamera},
        ))
        syncJourneyBasicReplayCamera(nextCamera)
    }
    else if (settings.userMode === REPLAY_USER_MODE_EXPERT) {
        syncJourneyExpertReplayCamera(nextCamera)
    }

    replayStore.camera = nextCamera

    const video = globalThis.lgs?.stores?.ui?.video
    if (video?.editing === true || video?.replayExpertMockupActive === true) {
        globalThis.__?.ui?.replay?.refreshCamera?.({
            sample: replayStore.sample ?? null,
            suppressMoveEvents: true,
            source: 'camera-adjustment-cube',
            preparation: true,
        })
    }

    globalThis.window?.dispatchEvent?.(new Event(REPLAY_CAMERA_ANGLE_GUIDE_CHANGE_EVENT))
    return true
}
