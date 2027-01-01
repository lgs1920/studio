/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: settings-exclusions.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {describe, expect, it} from 'vitest'
import {isSettingPathExcluded, shouldTraverseSettingPath} from '@Core/settings/settingsExclusions'

describe('camera positioning setting exclusions', () => {
    it('keeps global positioning visibility in the user settings', () => {
        expect(isSettingPathExcluded('ui.cameraPositioning.visible')).toBe(true)
    })

    it('allows per-mode Replay positioning visibility through the Replay exclusion', () => {
        expect(isSettingPathExcluded('ui.replay.cameraPositioningVisibility.basic')).toBe(false)
        expect(shouldTraverseSettingPath('ui.replay.cameraPositioningVisibility')).toBe(true)
    })
})
