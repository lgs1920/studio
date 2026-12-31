/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: FrameSun.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-31
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cartesian2, Math as CesiumMath, SceneMode} from 'cesium'
import {isCameraOwnedByReplay} from '../replay/ReplayCameraOwnership'
import {isReplayVideoPreparationActive} from '../replay/ReplayUserModeConstants'

/** Rotate the normal 3D view in place, keeping the sun at the center of the viewport. */
export const frameSun = (scene, manager, cloud) => {
    const camera = scene?.camera
    if (!camera || scene.mode !== SceneMode.SCENE3D) return 'Switch to the 3D view to find the sun.'
    if (isCameraOwnedByReplay(camera) || isReplayVideoPreparationActive()
        || manager?.isFlying?.() || manager?.isRotating?.()) {
        return 'Return to the stationary map view to find the sun.'
    }

    const mode = cloud.sunEffectMode
    if (!cloud[mode + 'Intensity'] || !cloud[mode + 'Disk']) {
        return 'Increase the sun intensity and disk brightness above zero.'
    }
    const {clientWidth, clientHeight} = scene.canvas
    camera.setView({
        orientation: {
            heading: CesiumMath.toRadians(cloud.sunAzimuth),
            pitch: CesiumMath.toRadians(cloud.sunElevation),
            roll: 0,
        },
    })
    // A sky-facing center has no terrain target. Refresh heading without losing the map pivot.
    manager?.syncPositionInformation?.({skipTargetPick: true})
    scene.requestRender()
    const ray = camera.getPickRay(new Cartesian2(clientWidth / 2, clientHeight / 2))
    if (ray && scene.globe?.pick(ray, scene)) {
        return 'Terrain blocks the sun. Raise Sun elevation and center again.'
    }
    return ''
}
