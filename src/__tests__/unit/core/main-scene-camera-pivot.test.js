/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: main-scene-camera-pivot.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-09
 * Last modified: 2026-12-09
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cartesian2, Cartesian3, Ellipsoid} from 'cesium'
import {describe, expect, it, vi} from 'vitest'
import {pickMainSceneWorldPosition} from '@Core/ui/MainSceneCameraPivot'

describe('main-scene camera pivot picking', () => {
    it('prefers rendered terrain over a higher depth-buffer surface', () => {
        const screenPosition = new Cartesian2(120, 80)
        const terrainPosition = Cartesian3.fromDegrees(7.3, 46.75, 80)
        const depthPosition = Cartesian3.fromDegrees(7.3, 46.75, 900)
        const ray = {direction: Cartesian3.UNIT_Z, origin: Cartesian3.ZERO}
        const globe = {
            ellipsoid: Ellipsoid.WGS84,
            pick: vi.fn(() => terrainPosition),
        }
        const scene = {
            ellipsoid: Ellipsoid.WGS84,
            globe,
            pickPosition: vi.fn(() => depthPosition),
            pickPositionSupported: true,
        }
        const camera = {
            getPickRay: vi.fn(() => ray),
            pickEllipsoid: vi.fn(),
        }

        const pickedPosition = pickMainSceneWorldPosition(scene, camera, screenPosition)

        expect(Cartesian3.equals(pickedPosition, terrainPosition)).toBe(true)
        expect(globe.pick).toHaveBeenCalledWith(ray, scene)
        expect(scene.pickPosition).not.toHaveBeenCalled()
        expect(camera.pickEllipsoid).not.toHaveBeenCalled()
    })

    it('uses depth-buffer and ellipsoid positions only when rendered terrain misses', () => {
        const screenPosition = new Cartesian2(120, 80)
        const depthPosition = Cartesian3.fromDegrees(7.3, 46.75, 900)
        const ellipsoidPosition = Cartesian3.fromDegrees(7.3, 46.75)
        const globe = {
            ellipsoid: Ellipsoid.WGS84,
            pick: vi.fn(() => undefined),
        }
        const camera = {
            getPickRay: vi.fn(() => ({direction: Cartesian3.UNIT_Z, origin: Cartesian3.ZERO})),
            pickEllipsoid: vi.fn(() => ellipsoidPosition),
        }
        const scene = {
            ellipsoid: Ellipsoid.WGS84,
            globe,
            pickPosition: vi.fn(() => depthPosition),
            pickPositionSupported: true,
        }

        expect(Cartesian3.equals(
            pickMainSceneWorldPosition(scene, camera, screenPosition),
            depthPosition,
        )).toBe(true)

        scene.pickPositionSupported = false
        expect(Cartesian3.equals(
            pickMainSceneWorldPosition(scene, camera, screenPosition),
            ellipsoidPosition,
        )).toBe(true)
        expect(camera.pickEllipsoid).toHaveBeenCalledWith(screenPosition, Ellipsoid.WGS84)
    })
})
