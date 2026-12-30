/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyFogLighting.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-30
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { normalizeAppWeatherSettings } from './AppWeatherSettings'
import { cloudSunDirectionAt } from './clouds/CesiumClouds'
import * as Cesium from 'cesium'

/** Resolve the Moon's world position and illuminated phase for one Cesium time. */
const getFogMoonLighting = time => {
    const date = time ?? Cesium.JulianDate.now()
    const moonPositionInertial = Cesium.Simon1994PlanetaryPositions.computeMoonPositionInEarthInertialFrame(
        date,
        new Cesium.Cartesian3(),
    )
    const sunPositionInertial = Cesium.Simon1994PlanetaryPositions.computeSunPositionInEarthInertialFrame(
        date,
        new Cesium.Cartesian3(),
    )
    const icrfToFixed = Cesium.Transforms.computeIcrfToFixedMatrix(date, new Cesium.Matrix3())
        ?? Cesium.Transforms.computeTemeToPseudoFixedMatrix(date, new Cesium.Matrix3())
    if (!icrfToFixed) {
        return null
    }

    const moonPosition = Cesium.Matrix3.multiplyByVector(
        icrfToFixed,
        moonPositionInertial,
        new Cesium.Cartesian3(),
    )
    const moonToSun = Cesium.Cartesian3.normalize(
        Cesium.Cartesian3.subtract(sunPositionInertial, moonPositionInertial, new Cesium.Cartesian3()),
        new Cesium.Cartesian3(),
    )
    const moonToEarth = Cesium.Cartesian3.normalize(
        Cesium.Cartesian3.negate(moonPositionInertial, new Cesium.Cartesian3()),
        new Cesium.Cartesian3(),
    )

    return {
        position: moonPosition,
        phase: Math.max(0, Math.min(1, (1 + Cesium.Cartesian3.dot(moonToSun, moonToEarth)) / 2)),
    }
}

/** Create a cached provider for the solar and lunar directions used by fog shading. */
export const createJourneyFogLightingStateProvider = (
    getViewer = () => globalThis.lgs?.viewer,
    getWeather = () => globalThis.lgs?.settings?.ui?.weather,
) => {
    let cachedKey = null
    let cachedState = null

    return () => {
        const viewer = getViewer()
        const cameraPositionWC = viewer?.camera?.positionWC
        if (!viewer || viewer.isDestroyed?.() === true || !cameraPositionWC) {
            return null
        }

        const cloud = normalizeAppWeatherSettings(getWeather()).cloud
        const cameraCartographic = Cesium.Cartographic.fromCartesian(cameraPositionWC)
        if (!cameraCartographic) {
            return null
        }

        const longitude = Cesium.Math.toDegrees(cameraCartographic.longitude)
        const latitude = Cesium.Math.toDegrees(cameraCartographic.latitude)
        const time = viewer.clock?.currentTime ?? null
        const timeKey = time ? `${time.dayNumber}:${time.secondsOfDay}` : 'current'
        const key = [
            cloud.lightEffectEnabled,
            cloud.sunAzimuth,
            cloud.sunElevation,
            cloud.moonIntensity,
            cameraPositionWC.x,
            cameraPositionWC.y,
            cameraPositionWC.z,
            longitude,
            latitude,
            timeKey,
        ].join('|')
        if (key === cachedKey && cachedState) {
            return cachedState
        }

        const sunDirectionWC = cloud.lightEffectEnabled
            ? cloudSunDirectionAt(Cesium, longitude, latitude, cloud.sunAzimuth, cloud.sunElevation)
            : Cesium.Cartesian3.UNIT_Z
        const moon = cloud.lightEffectEnabled ? getFogMoonLighting(time) : null
        const moonDirectionWC = moon
            ? Cesium.Cartesian3.normalize(
                Cesium.Cartesian3.subtract(moon.position, cameraPositionWC, new Cesium.Cartesian3()),
                new Cesium.Cartesian3(),
            )
            : Cesium.Cartesian3.UNIT_Z

        cachedKey = key
        cachedState = {
            useCustomSunDirection: cloud.lightEffectEnabled,
            sunDirectionWC,
            moonDirectionWC,
            moonIllumination: moon ? cloud.moonIntensity * moon.phase : 0,
        }
        return cachedState
    }
}
