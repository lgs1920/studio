/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyFogRenderer.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { Cartesian3, PostProcessStage } from 'cesium'
import {
    APP_FOG_CLOUD_EDGE_HEIGHT_RATIO, APP_FOG_CLOUD_EDGE_MAX_AMPLITUDE, APP_FOG_CLOUD_EDGE_MIN_AMPLITUDE,
    APP_FOG_GREY_LEVEL, APP_FOG_LOWER_BLUR_STRENGTH, normalizeAppFogSettings,
} from './AppFogSettings'

const JOURNEY_FOG_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform float fogMinHeight;
uniform float fogMaxHeight;
uniform float fogIntensity;
uniform float fogShade;
uniform float fogContinuity;
uniform float fogBottomFadeHeight;
uniform float fogTopFadeHeight;
uniform float fogUsesCustomSunDirection;
uniform vec3 fogCustomSunDirectionWC;
uniform vec3 fogMoonDirectionWC;
uniform float fogMoonIllumination;
uniform vec3 fogSunsetColor;
uniform float fogSunsetReflection;

in vec2 v_textureCoordinates;

float fogGeodeticHeight(vec3 positionWC) {
    const float semiMajorAxis = 6378137.0;
    const float semiMinorAxis = 6356752.314245;
    const float eccentricitySquared = 1.0 - (semiMinorAxis * semiMinorAxis) / (semiMajorAxis * semiMajorAxis);
    const float secondEccentricitySquared = (semiMajorAxis * semiMajorAxis) / (semiMinorAxis * semiMinorAxis) - 1.0;
    float horizontalRadius = length(positionWC.xy);
    if (horizontalRadius < 0.000001) {
        return abs(positionWC.z) - semiMinorAxis;
    }
    float theta = atan(positionWC.z * semiMajorAxis, horizontalRadius * semiMinorAxis);
    float sinTheta = sin(theta);
    float cosTheta = cos(theta);
    float latitude = atan(
        positionWC.z + secondEccentricitySquared * semiMinorAxis * sinTheta * sinTheta * sinTheta,
        horizontalRadius - eccentricitySquared * semiMajorAxis * cosTheta * cosTheta * cosTheta
    );
    float sinLatitude = sin(latitude);
    float cosLatitude = cos(latitude);
    float primeVerticalRadius = semiMajorAxis / sqrt(1.0 - eccentricitySquared * sinLatitude * sinLatitude);
    if (abs(cosLatitude) > abs(sinLatitude)) {
        return horizontalRadius / cosLatitude - primeVerticalRadius;
    }
    return positionWC.z / sinLatitude - primeVerticalRadius * (1.0 - eccentricitySquared);
}

vec3 fogGeodeticNormal(vec3 positionWC) {
    const float semiMajorAxis = 6378137.0;
    const float semiMinorAxis = 6356752.314245;
    return normalize(vec3(
        positionWC.x / (semiMajorAxis * semiMajorAxis),
        positionWC.y / (semiMajorAxis * semiMajorAxis),
        positionWC.z / (semiMinorAxis * semiMinorAxis)
    ));
}

float fogHash(vec3 coordinate) {
    vec3 hashCoordinate = fract(coordinate * vec3(0.1031, 0.1030, 0.0973));
    hashCoordinate += dot(hashCoordinate, hashCoordinate.yxz + 33.33);
    return fract((hashCoordinate.x + hashCoordinate.y) * hashCoordinate.z);
}

float fogValueNoise(vec3 coordinate) {
    vec3 cell = floor(coordinate);
    vec3 local = fract(coordinate);
    local = local * local * (3.0 - 2.0 * local);
    float lowerNear = mix(
        fogHash(cell),
        fogHash(cell + vec3(1.0, 0.0, 0.0)),
        local.x
    );
    float lowerFar = mix(
        fogHash(cell + vec3(0.0, 1.0, 0.0)),
        fogHash(cell + vec3(1.0, 1.0, 0.0)),
        local.x
    );
    float upperNear = mix(
        fogHash(cell + vec3(0.0, 0.0, 1.0)),
        fogHash(cell + vec3(1.0, 0.0, 1.0)),
        local.x
    );
    float upperFar = mix(
        fogHash(cell + vec3(0.0, 1.0, 1.0)),
        fogHash(cell + vec3(1.0, 1.0, 1.0)),
        local.x
    );
    float lower = mix(lowerNear, lowerFar, local.y);
    float upper = mix(upperNear, upperFar, local.y);
    return mix(lower, upper, local.z);
}

float fogCloudNoise(vec3 positionWC) {
    float broadClouds = fogValueNoise(positionWC / 2100.0);
    float fineClouds = fogValueNoise(positionWC / 720.0);
    return broadClouds * 0.72 + fineClouds * 0.28;
}

float fogCloudEdgeAmplitude() {
    return clamp(
        (fogMaxHeight - fogMinHeight) * ${APP_FOG_CLOUD_EDGE_HEIGHT_RATIO.toFixed(2)},
        ${APP_FOG_CLOUD_EDGE_MIN_AMPLITUDE.toFixed(1)},
        ${APP_FOG_CLOUD_EDGE_MAX_AMPLITUDE.toFixed(1)}
    );
}

vec2 fogIntersectHeightShell(vec3 originWC, vec3 rayDirectionWC, float altitude) {
    // Expanded ellipsoid shells approximate constant geodetic-altitude planes to within a few metres.
    float semiMajorAxis = 6378137.0 + altitude;
    float semiMinorAxis = 6356752.314245 + altitude;
    vec3 inverseRadiiSquared = vec3(
        1.0 / (semiMajorAxis * semiMajorAxis),
        1.0 / (semiMajorAxis * semiMajorAxis),
        1.0 / (semiMinorAxis * semiMinorAxis)
    );
    float quadratic = dot(rayDirectionWC * rayDirectionWC, inverseRadiiSquared);
    float linear = 2.0 * dot(originWC * rayDirectionWC, inverseRadiiSquared);
    float constant = dot(originWC * originWC, inverseRadiiSquared) - 1.0;
    float discriminant = linear * linear - 4.0 * quadratic * constant;
    if (discriminant < 0.0) {
        return vec2(-1.0);
    }

    float root = sqrt(discriminant);
    return vec2(
        (-linear - root) / (2.0 * quadratic),
        (-linear + root) / (2.0 * quadratic)
    );
}

vec2 fogRayInterval(vec3 originWC, vec3 rayDirectionWC, float rayLength) {
    vec2 outerShell = fogIntersectHeightShell(
        originWC,
        rayDirectionWC,
        fogMaxHeight + fogCloudEdgeAmplitude()
    );
    if (outerShell.y <= 0.0 || outerShell.x >= rayLength) {
        return vec2(-1.0);
    }

    float intervalStart = max(outerShell.x, 0.0);
    float intervalEnd = min(outerShell.y, rayLength);
    vec2 innerShell = fogIntersectHeightShell(originWC, rayDirectionWC, fogMinHeight);

    // Remove the volume below the minimum shell while retaining rays that start inside the fog band.
    if (innerShell.x >= 0.0) {
        intervalEnd = min(intervalEnd, innerShell.x);
    } else if (innerShell.y > 0.0) {
        intervalStart = max(intervalStart, innerShell.y);
    }

    if (intervalEnd <= intervalStart) {
        return vec2(-1.0);
    }
    return vec2(intervalStart, intervalEnd);
}

vec3 fogBlurColor(vec2 coordinates, vec3 centerColor) {
    vec2 pixelSize = 1.0 / czm_viewport.zw;
    vec2 horizontalStep = vec2(pixelSize.x * 2.0, 0.0);
    vec2 verticalStep = vec2(0.0, pixelSize.y * 2.0);
    vec3 adjacentColor = texture(colorTexture, coordinates - horizontalStep).rgb
        + texture(colorTexture, coordinates + horizontalStep).rgb
        + texture(colorTexture, coordinates - verticalStep).rgb
        + texture(colorTexture, coordinates + verticalStep).rgb;
    return centerColor * 0.5 + adjacentColor * 0.125;
}

void main() {
    vec4 sourceColor = texture(colorTexture, v_textureCoordinates);
    if (czm_sceneMode != czm_sceneMode3D) {
        out_FragColor = sourceColor;
        return;
    }

    float depthOrLogDepth = texture(depthTexture, v_textureCoordinates).r;
    if (depthOrLogDepth >= 1.0) {
        // Preserve sky pixels so the native or custom Sun remains visible above the fog.
        out_FragColor = sourceColor;
        return;
    }

    vec4 positionEC = czm_windowToEyeCoordinates(gl_FragCoord.xy, depthOrLogDepth);
    positionEC /= positionEC.w;
    vec3 positionWC = (czm_inverseView * positionEC).xyz;
    vec3 cameraWC = (czm_inverseView * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 cameraToSurface = positionWC - cameraWC;
    float rayLength = length(cameraToSurface);
    vec3 rayDirectionWC = cameraToSurface / max(rayLength, 0.0001);
    vec2 fogInterval = fogRayInterval(cameraWC, rayDirectionWC, rayLength);
    if (fogInterval.x < 0.0) {
        out_FragColor = sourceColor;
        return;
    }

    float segmentLength = (fogInterval.y - fogInterval.x) / 8.0;
    float bandHeight = max(fogMaxHeight - fogMinHeight, 60.0);
    float coverageThreshold = 0.56;
    float fogGrey = mix(1.0, ${APP_FOG_GREY_LEVEL.toFixed(2)}, fogShade);
    vec3 fogTint = vec3(fogGrey);
    float accumulatedOpticalDepth = 0.0;
    float accumulatedFogWeight = 0.0;
    float lowerBlurDepth = 0.0;
    float accumulatedAmbientLight = 0.0;
    vec3 accumulatedFogColor = vec3(0.0);
    vec3 sunDirectionWC = normalize(
        fogUsesCustomSunDirection > 0.5 ? fogCustomSunDirectionWC : czm_sunDirectionWC
    );

    // Sample only the altitude-bounded shell so the slab remains horizontal over changing terrain.
    for (int sampleIndex = 0; sampleIndex < 8; sampleIndex++) {
        float sampleDistance = fogInterval.x + (float(sampleIndex) + 0.5) * segmentLength;
        vec3 samplePositionWC = cameraWC + rayDirectionWC * sampleDistance;
        float height = fogGeodeticHeight(samplePositionWC);
        float bandPosition = clamp((height - fogMinHeight) / bandHeight, 0.0, 1.0);
        float bottomFadeHeight = fogMinHeight > 100.0 ? fogBottomFadeHeight : 0.0;
        float lowerFade = bottomFadeHeight > 0.0
            ? smoothstep(fogMinHeight, fogMinHeight + bottomFadeHeight, height)
            : 1.0;

        float cloudNoise = fogCloudNoise(samplePositionWC);
        float cloudOffset = (cloudNoise * 2.0 - 1.0) * fogCloudEdgeAmplitude();
        float localCloudTop = fogMaxHeight + cloudOffset;
        float upperFade = fogTopFadeHeight > 0.0
            ? 1.0 - smoothstep(localCloudTop - fogTopFadeHeight, localCloudTop, height)
            : step(height, localCloudTop);
        float patternedCoverage = smoothstep(coverageThreshold, coverageThreshold + 0.20, cloudNoise);
        // Keep a continuous mist base; continuity fills the remaining cloud-shaped gaps.
        float coverage = mix(0.55 + 0.45 * patternedCoverage, 1.0, fogContinuity);
        float upperCloudZone = smoothstep(0.35, 0.9, bandPosition);
        float upperVolumeVariation = mix(1.0, 0.985 + 0.03 * cloudNoise, upperCloudZone);
        float cloudDensity = coverage * lowerFade * upperFade * upperVolumeVariation;
        float sunwardCloudNoise = fogCloudNoise(samplePositionWC + sunDirectionWC * 240.0);
        float sunwardCoverage = smoothstep(coverageThreshold, coverageThreshold + 0.20, sunwardCloudNoise);
        float sunwardSlope = sunwardCloudNoise - cloudNoise;
        float bumpLight = -sunwardSlope * mix(0.25, 0.5, upperCloudZone);
        float cloudShadow = sunwardCoverage * mix(0.10, 0.14, upperCloudZone);
        vec3 localUp = fogGeodeticNormal(samplePositionWC);
        float sunElevation = asin(clamp(dot(localUp, sunDirectionWC), -1.0, 1.0));
        float daylight = smoothstep(radians(-14.0), radians(-6.0), sunElevation);
        float directSun = smoothstep(radians(-0.5), radians(7.0), sunElevation);
        // Blend the selected sunset palette into fog near the horizon while keeping daytime fog neutral.
        float sunsetWindow = smoothstep(radians(-12.0), radians(-3.0), sunElevation)
            * (1.0 - smoothstep(radians(5.0), radians(18.0), sunElevation));
        float sunsetReflectionAmount = fogSunsetReflection * sunsetWindow * 0.35;
        vec3 sampleFogTint = mix(fogTint, fogSunsetColor, sunsetReflectionAmount);
        float moonAboveHorizon = smoothstep(-0.04, 0.12, dot(localUp, fogMoonDirectionWC));
        float moonlight = fogMoonIllumination * (1.0 - daylight) * moonAboveHorizon;
        float ambientLight = mix(0.18, 0.68, daylight) + moonlight * 0.12;
        float directSunFill = directSun * mix(0.06, 0.18, upperCloudZone);
        float cloudLighting = clamp(
            (1.0 - cloudShadow + bumpLight + upperCloudZone * 0.08)
                * (ambientLight + directSunFill),
            0.12,
            1.12
        );
        float sampleOpticalDepth = cloudDensity
            * fogIntensity
            * (segmentLength / bandHeight)
            * 2.8;
        float sampleOpacity = 1.0 - exp(-sampleOpticalDepth);
        float sampleWeight = sampleOpacity * exp(-accumulatedOpticalDepth);

        accumulatedFogColor += sampleFogTint * cloudLighting * sampleWeight;
        accumulatedFogWeight += sampleWeight;
        accumulatedAmbientLight += ambientLight * sampleWeight;
        accumulatedOpticalDepth += sampleOpticalDepth;
        lowerBlurDepth += sampleOpticalDepth * (1.0 - smoothstep(0.22, 0.56, bandPosition));
    }

    float fogAmount = clamp(1.0 - exp(-accumulatedOpticalDepth), 0.0, 1.0);
    vec3 volumeFogColor = accumulatedFogColor / max(accumulatedFogWeight, 0.0001);
    float volumeAmbientLight = accumulatedAmbientLight / max(accumulatedFogWeight, 0.0001);
    float lowerBlur = clamp(
        (1.0 - exp(-lowerBlurDepth * 0.28)) * ${APP_FOG_LOWER_BLUR_STRENGTH.toFixed(2)},
        0.0,
        ${APP_FOG_LOWER_BLUR_STRENGTH.toFixed(2)}
    );
    vec3 softenedColor = mix(sourceColor.rgb, fogBlurColor(v_textureCoordinates, sourceColor.rgb), lowerBlur);
    float underFogAmbient = fogAmount * fogIntensity * volumeAmbientLight * 0.10;
    vec3 foggedColor = mix(softenedColor, volumeFogColor, fogAmount) + volumeFogColor * underFogAmbient;
    out_FragColor = vec4(foggedColor, sourceColor.a);
}`

/**
 * Create the screen-space stage that renders the altitude-bounded application fog.
 *
 * @param {Object} settings - Normalized application fog settings.
 * @param {Function|null} getFogLightingState - Provider for the current solar and lunar directions.
 * @returns {PostProcessStage} Fog, cloud-edge, and lower-band blur stage.
 */
export const createJourneyFogStage = (settings, getFogLightingState = null) => {
    const normalized = normalizeAppFogSettings(settings)
    /** Return a valid live lighting state or let the shader use its neutral defaults. */
    const getLightingState = () => {
        const state = getFogLightingState?.()
        return state && typeof state === 'object' ? state : null
    }

    return new PostProcessStage({
        fragmentShader: JOURNEY_FOG_FRAGMENT_SHADER,
        uniforms: {
            fogMinHeight: normalized.minHeight,
            fogMaxHeight: normalized.maxHeight,
            fogIntensity: normalized.intensity,
            fogShade: normalized.shade,
            fogContinuity: normalized.continuity,
            fogBottomFadeHeight: normalized.bottomFadeHeight,
            fogTopFadeHeight: normalized.topFadeHeight,
            fogUsesCustomSunDirection: () => getLightingState()?.useCustomSunDirection ? 1 : 0,
            fogCustomSunDirectionWC: () => getLightingState()?.sunDirectionWC ?? Cartesian3.UNIT_Z,
            fogMoonDirectionWC: () => getLightingState()?.moonDirectionWC ?? Cartesian3.UNIT_Z,
            fogMoonIllumination: () => getLightingState()?.moonIllumination ?? 0,
            fogSunsetColor: () => getLightingState()?.sunsetColor ?? Cartesian3.UNIT_Z,
            fogSunsetReflection: () => getLightingState()?.sunsetReflection ?? 0,
        },
    })
}

/**
 * Update the altitude and appearance uniforms on an existing application fog stage.
 *
 * @param {PostProcessStage|null} stage - Stage created by this module.
 * @param {Object} settings - Raw application fog settings.
 * @returns {boolean} Whether a stage was updated.
 */
export const updateJourneyFogStage = (stage, settings) => {
    if (!stage?.uniforms) {
        return false
    }

    const normalized = normalizeAppFogSettings(settings)
    stage.uniforms.fogMinHeight = normalized.minHeight
    stage.uniforms.fogMaxHeight = normalized.maxHeight
    stage.uniforms.fogIntensity = normalized.intensity
    stage.uniforms.fogShade = normalized.shade
    stage.uniforms.fogContinuity = normalized.continuity
    stage.uniforms.fogBottomFadeHeight = normalized.bottomFadeHeight
    stage.uniforms.fogTopFadeHeight = normalized.topFadeHeight
    return true
}
