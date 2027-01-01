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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { normalizeAppWeatherSettings } from './AppWeatherSettings'
import { CLOUD_SUNSET_TONES } from './clouds/CloudState'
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

/** Create a cached provider for the solar, lunar, and sunset color used by fog shading.
 * @param {Function} getViewer - Returns the current Cesium viewer.
 * @param {Function} getWeather - Returns the saved application weather settings.
 * @param {Function} getWeatherSolarMode - Returns the temporary Weather solar profile.
 * @returns {Function} Cached live fog lighting state provider.
 */
export const createJourneyFogLightingStateProvider = (
    getViewer = () => globalThis.lgs?.viewer,
    getWeather = () => globalThis.lgs?.settings?.ui?.weather,
    getWeatherSolarMode = () => globalThis.lgs?.stores?.ui?.weatherSolarMode,
    getReplay = () => globalThis.lgs?.stores?.replay,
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
        const replay = getReplay()
        const replayActive = Boolean(
            replay?.dynamicFrameState?.active
            || replay?.active
            || replay?.playing
            || replay?.paused
            || replay?.clipSequenceActive,
        )
        const replayAuto = replayActive && replay?.nightReplay?.lightingMode !== 'fixed'
        const usesManualMoonPosition = cloud.moonPositionMode === 'manual' && !replayAuto
        const weatherSolarMode = getWeatherSolarMode()
        const sunEffectMode = weatherSolarMode === 'sunrise' || weatherSolarMode === 'sunset'
            ? weatherSolarMode
            : cloud.sunEffectMode
        const sunAzimuth = sunEffectMode === 'sunrise' ? cloud.sunriseAzimuth : cloud.sunsetAzimuth
        const sunElevation = sunEffectMode === 'sunrise' ? cloud.sunriseElevation : cloud.sunsetElevation
        const sunsetTone = CLOUD_SUNSET_TONES[cloud.sunsetTone] ?? CLOUD_SUNSET_TONES.mixed
        const sunsetReflection = cloud.lightEffectEnabled
            && cloud.daylightEnabled
            && weatherSolarMode !== 'night'
            && sunEffectMode === 'sunset'
            ? cloud.sunsetWarmth * cloud.sunsetCloud
            : 0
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
            sunEffectMode,
            sunAzimuth,
            sunElevation,
            cloud.moonIntensity,
            usesManualMoonPosition,
            cloud.moonAzimuth,
            cloud.moonElevation,
            cloud.sunsetTone,
            cloud.sunsetWarmth,
            cloud.sunsetCloud,
            weatherSolarMode,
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
            ? cloudSunDirectionAt(Cesium, longitude, latitude, sunAzimuth, sunElevation)
            : Cesium.Cartesian3.UNIT_Z
        const moon = cloud.lightEffectEnabled ? getFogMoonLighting(time) : null
        const moonDirectionWC = usesManualMoonPosition && cloud.lightEffectEnabled
            ? cloudSunDirectionAt(Cesium, longitude, latitude, cloud.moonAzimuth, cloud.moonElevation)
            : moon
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
            sunsetColor: new Cesium.Cartesian3(...sunsetTone.color),
            sunsetReflection,
        }
        return cachedState
    }
}
