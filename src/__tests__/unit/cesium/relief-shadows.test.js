/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: relief-shadows.test.js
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

import {describe, expect, it, vi} from 'vitest'
import {frameSun} from '@Core/ui/clouds/FrameSun'
import * as Cesium from 'cesium'
import {applyAppReliefShadowSettings} from '@Utils/cesium/ReliefShadowUtils'
import {cloudSunDirectionAt, createSolarLight} from '@Core/ui/clouds/CesiumClouds'

describe('mountain shadows', () => {
    it('frames the eastern sun from a downward view without moving the observer', () => {
        const scene = {
            canvas: {clientWidth: 800, clientHeight: 480},
            drawingBufferWidth: 800, drawingBufferHeight: 480,
            ellipsoid: Cesium.Ellipsoid.WGS84, mapProjection: new Cesium.GeographicProjection(),
            mode: Cesium.SceneMode.SCENE3D, requestRender: vi.fn(),
        }
        const camera = scene.camera = new Cesium.Camera(scene)
        camera.update(scene.mode)
        camera.setView({
            destination: Cesium.Cartesian3.fromDegrees(6, 45, 2000),
            orientation: {heading: Math.PI / 4, pitch: -Math.PI / 6, roll: 0},
        })
        const start = Cesium.Cartesian3.clone(camera.positionWC)
        const cloud = {sunEffectMode: 'sunrise', sunriseIntensity: 0.7, sunriseDisk: 0.7, sunAzimuth: 90, sunElevation: 4}
        const manager = {syncPositionInformation: vi.fn()}
        expect(frameSun(scene, manager, cloud)).toBe('')
        expect(manager.syncPositionInformation).toHaveBeenCalledWith({skipTargetPick: true})
        expect(Cesium.Math.toDegrees(camera.heading)).toBeCloseTo(90, 6)
        const sun = cloudSunDirectionAt(Cesium, 6, 45, 90, 4)
        expect(Cesium.Cartesian3.dot(camera.directionWC, sun)).toBeCloseTo(1, 8)
        expect(Cesium.Cartesian3.distance(start, camera.positionWC)).toBeLessThan(0.001)
        expect(frameSun(scene, manager, {...cloud, sunElevation: 90})).toBe('')
        const zenith = cloudSunDirectionAt(Cesium, 6, 45, 270, 90)
        expect(Cesium.Cartesian3.dot(camera.directionWC, zenith)).toBeCloseTo(1, 8)
        scene.globe = {pick: () => start, ellipsoid: Cesium.Ellipsoid.WGS84}
        expect(frameSun(scene, {}, cloud)).toContain('Terrain')
        expect(frameSun(scene, {}, {...cloud, sunriseDisk: 0})).toContain('brightness')
    })

    it('enables the shadow map and darkens terrain as intensity increases', () => {
        const scene = {globe: {}, shadowMap: {enabled: false, maximumDistance: 5000}, requestRender: vi.fn()}
        applyAppReliefShadowSettings(scene, {enabled: true, intensityPercent: 30})
        expect(scene.globe.shadows).toBe(Cesium.ShadowMode.ENABLED)
        expect(scene.shadowMap).toMatchObject({enabled: true, fadingEnabled: false, darkness: 0.94, maximumDistance: 30000})
        applyAppReliefShadowSettings(scene, {enabled: true, intensityPercent: 100})
        expect(scene.shadowMap.darkness).toBe(0.8)
        applyAppReliefShadowSettings(scene, {enabled: true, intensityPercent: 0})
        expect(scene.shadowMap.enabled).toBe(false)
        applyAppReliefShadowSettings(scene, {enabled: false, intensityPercent: 90})
        expect(scene.globe.shadows).toBe(Cesium.ShadowMode.DISABLED)
        expect(scene.shadowMap.enabled).toBe(false)
        expect(scene.requestRender).toHaveBeenCalledTimes(4)
    })

    it('casts shadows away from the selected sun and releases the light on exit', () => {
        const original = new Cesium.SunLight()
        const scene = {light: original}
        const sync = createSolarLight(Cesium)
        for (const azimuth of [90, 270]) {
            const sun = cloudSunDirectionAt(Cesium, 6, 45, azimuth, 2)
            sync(scene, sun)
            expect(Cesium.Cartesian3.dot(scene.light.direction, sun)).toBeCloseTo(-1)
        }
        sync(scene)
        expect(scene.light).toBe(original)
        sync(scene, Cesium.Cartesian3.UNIT_Z)
        const replacement = new Cesium.SunLight()
        scene.light = replacement
        sync(scene)
        expect(scene.light).toBe(replacement)
    })
})
