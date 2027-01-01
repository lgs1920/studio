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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {Camera, Cartesian2, Cartesian3, Ellipsoid, GeographicProjection, HeadingPitchRange, Matrix4, SceneMode} from 'cesium'
import {describe, expect, it, vi} from 'vitest'
import {
    ensureMainSceneCameraPivot,
    getMainSceneCameraPivot,
    getMainSceneCameraPivotScreenPosition,
    nudgeMainSceneCameraPivot,
    pickMainSceneWorldPosition,
    recenterMainSceneCameraPivot,
    setMainSceneCameraPivot,
} from '@Core/ui/MainSceneCameraPivot'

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

    it('recenters a real Cesium camera on the stored scene pivot', () => {
        const canvas = {clientWidth: 800, clientHeight: 600}
        const scene = {
            canvas,
            drawingBufferHeight: 600,
            drawingBufferWidth: 800,
            ellipsoid: Ellipsoid.WGS84,
            frameState: {mode: SceneMode.SCENE3D},
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            pickPositionSupported: false,
            requestRender: vi.fn(),
        }
        const camera = new Camera(scene)
        scene.camera = camera
        camera.update(SceneMode.SCENE3D)
        camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
        camera.lookAtTransform(Matrix4.IDENTITY)
        const pivot = Cartesian3.fromDegrees(7.3, 46.75, 500)
        const center = new Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2)
        const before = camera.pickEllipsoid(center, Ellipsoid.WGS84)
        setMainSceneCameraPivot(scene, camera, pivot)

        expect(recenterMainSceneCameraPivot(scene, camera)).toBe(true)

        const after = camera.pickEllipsoid(center, Ellipsoid.WGS84)
        expect(after).not.toBeNull()
        expect(Cartesian3.distance(after, pivot)).toBeLessThan(Cartesian3.distance(before, pivot))
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), pivot)).toBe(true)
        expect(scene.requestRender).toHaveBeenCalled()
    })

    it('recenters a real Cesium camera on a specified canvas position without moving the stored pivot', () => {
        const canvas = {clientWidth: 800, clientHeight: 600}
        const scene = {
            canvas,
            drawingBufferHeight: 600,
            drawingBufferWidth: 800,
            ellipsoid: Ellipsoid.WGS84,
            frameState: {mode: SceneMode.SCENE3D},
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            pickPositionSupported: false,
            requestRender: vi.fn(),
        }
        const camera = new Camera(scene)
        scene.camera = camera
        camera.update(SceneMode.SCENE3D)
        camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
        camera.lookAtTransform(Matrix4.IDENTITY)
        const pivot = Cartesian3.fromDegrees(7.3, 46.75, 500)
        const screenPosition = new Cartesian2(260, 220)
        const before = camera.pickEllipsoid(screenPosition, Ellipsoid.WGS84)
        setMainSceneCameraPivot(scene, camera, pivot)

        expect(recenterMainSceneCameraPivot(scene, camera, screenPosition)).toBe(true)

        const targetRay = camera.getPickRay(screenPosition)
        const pivotFromRayOrigin = Cartesian3.subtract(pivot, targetRay.origin, new Cartesian3())
        const pivotDistanceAlongRay = Cartesian3.dot(pivotFromRayOrigin, targetRay.direction)
        const projectedPivot = Cartesian3.add(
            targetRay.origin,
            Cartesian3.multiplyByScalar(targetRay.direction, pivotDistanceAlongRay, new Cartesian3()),
            new Cartesian3(),
        )
        expect(Cartesian3.distance(projectedPivot, pivot)).toBeLessThan(1e-5)
        const after = camera.pickEllipsoid(screenPosition, Ellipsoid.WGS84)
        expect(after).not.toBeNull()
        expect(Cartesian3.distance(after, pivot)).toBeLessThan(Cartesian3.distance(before, pivot))
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), pivot)).toBe(true)
    })

    it('nudges a real Cesium camera pivot by the requested canvas pixels', () => {
        const canvas = {clientWidth: 800, clientHeight: 600}
        const scene = {
            canvas,
            drawingBufferHeight: 600,
            drawingBufferWidth: 800,
            ellipsoid: Ellipsoid.WGS84,
            frameState: {mode: SceneMode.SCENE3D},
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            pickPositionSupported: false,
            requestRender: vi.fn(),
            cartesianToCanvasCoordinates: vi.fn(() => new Cartesian2(400, 300)),
        }
        const camera = new Camera(scene)
        scene.camera = camera
        camera.update(SceneMode.SCENE3D)
        camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
        camera.lookAtTransform(Matrix4.IDENTITY)
        const pivot = Cartesian3.fromDegrees(7.3, 46.75, 500)
        const originalCameraPosition = Cartesian3.clone(camera.position)
        setMainSceneCameraPivot(scene, camera, pivot)

        expect(nudgeMainSceneCameraPivot(scene, camera, {x: -50, y: 0})).toBe(true)

        expect(getMainSceneCameraPivotScreenPosition(scene, camera)).toEqual(new Cartesian2(350, 300))
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), pivot)).toBe(true)
        expect(Cartesian3.equals(camera.position, originalCameraPosition)).toBe(false)
    })

    it('seeds a missing pivot from the viewer and keeps it fixed when recentering in the crop zone', () => {
        const canvas = {clientWidth: 800, clientHeight: 600}
        const scene = {
            canvas,
            drawingBufferHeight: 600,
            drawingBufferWidth: 800,
            ellipsoid: Ellipsoid.WGS84,
            frameState: {mode: SceneMode.SCENE3D},
            mapProjection: new GeographicProjection(),
            mode: SceneMode.SCENE3D,
            pixelRatio: 1,
            pickPositionSupported: false,
            requestRender: vi.fn(),
        }
        const camera = new Camera(scene)
        scene.camera = camera
        camera.update(SceneMode.SCENE3D)
        camera.lookAt(Cartesian3.fromDegrees(7.25, 46.7), new HeadingPitchRange(0.7, -0.8, 17000))
        camera.lookAtTransform(Matrix4.IDENTITY)
        const cropCenter = new Cartesian2(220, 180)
        const before = camera.pickEllipsoid(cropCenter, Ellipsoid.WGS84)

        const seededPivot = ensureMainSceneCameraPivot(scene, camera)

        expect(seededPivot).not.toBeNull()
        expect(recenterMainSceneCameraPivot(scene, camera, cropCenter)).toBe(true)

        const after = camera.pickEllipsoid(cropCenter, Ellipsoid.WGS84)
        expect(after).not.toBeNull()
        expect(Cartesian3.distance(after, seededPivot)).toBeLessThan(Cartesian3.distance(before, seededPivot))
        expect(Cartesian3.equals(getMainSceneCameraPivot(scene, camera), seededPivot)).toBe(true)
    })
})
