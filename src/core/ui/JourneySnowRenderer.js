/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowRenderer.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { PostProcessStage } from 'cesium'
import {
    JOURNEY_SNOW_DETAIL_TINT_STRENGTH, JOURNEY_SNOW_MIN_DETAIL_LUMINANCE, JOURNEY_SNOW_TRANSITION_HEIGHT,
} from './JourneySnowSettings'

const JOURNEY_SNOW_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform float snowStartAltitude;
uniform float snowFullAltitude;

in vec2 v_textureCoordinates;

float snowGeodeticHeight(vec3 positionWC) {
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

void main() {
    vec4 sourceColor = texture(colorTexture, v_textureCoordinates);
    float depth = czm_readDepth(depthTexture, v_textureCoordinates);
    if (depth >= 1.0) {
        out_FragColor = sourceColor;
        return;
    }

    vec2 screenCoordinates = vec2(
        v_textureCoordinates.x * 2.0 - 1.0,
        (1.0 - v_textureCoordinates.y) * 2.0 - 1.0
    );
    vec4 positionEC = czm_inverseProjection * vec4(screenCoordinates, depth, 1.0);
    positionEC /= positionEC.w;
    vec3 positionWC = (czm_inverseView * positionEC).xyz;
    float height = snowGeodeticHeight(positionWC);
    float snow = smoothstep(snowStartAltitude, snowFullAltitude, height);

    float sourceLuminance = dot(sourceColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float snowLuminance = mix(${JOURNEY_SNOW_MIN_DETAIL_LUMINANCE.toFixed(2)}, 1.0, clamp(sourceLuminance, 0.0, 1.0));
    vec3 snowColor = vec3(snowLuminance)
        + (sourceColor.rgb - vec3(sourceLuminance)) * ${JOURNEY_SNOW_DETAIL_TINT_STRENGTH.toFixed(2)};
    sourceColor.rgb = mix(sourceColor.rgb, clamp(snowColor, 0.0, 1.0), snow);
    out_FragColor = sourceColor;
}`

/**
 * Create the screen-space stage that recolors terrain and 3D tile details as snow.
 *
 * @param {number} startAltitude - Altitude where the snow transition begins in metres.
 * @returns {PostProcessStage} Snow recoloring stage with a 100 metre transition.
 */
export const createJourneySnowStage = startAltitude => new PostProcessStage({
    fragmentShader: JOURNEY_SNOW_FRAGMENT_SHADER,
    uniforms: {
        snowStartAltitude: startAltitude,
        snowFullAltitude:  startAltitude + JOURNEY_SNOW_TRANSITION_HEIGHT,
    },
})

/**
 * Update the snowline uniforms on an existing post-process stage.
 *
 * @param {PostProcessStage|null} stage - Stage created by this module.
 * @param {number} startAltitude - Altitude where the snow transition begins in metres.
 * @returns {boolean} Whether a stage was updated.
 */
export const updateJourneySnowStage = (stage, startAltitude) => {
    if (!stage?.uniforms) {
        return false
    }

    stage.uniforms.snowStartAltitude = startAltitude
    stage.uniforms.snowFullAltitude = startAltitude + JOURNEY_SNOW_TRANSITION_HEIGHT
    return true
}
