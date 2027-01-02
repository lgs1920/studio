/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayNightLighting.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-30
 * Last modified: 2027-01-02
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    BoundingSphere, Cartesian2, Cartesian3, Cartographic, Cartesian4, Color, createGuid, DirectionalLight, Ellipsoid,
    HeightReference, HorizontalOrigin, Intersect, JulianDate, Math as CesiumMath, Matrix4, PostProcessStage,
    SceneTransforms, Transforms, VerticalOrigin,
} from 'cesium'
import {cloudSunDirectionAt, createSolarLight} from '@Core/ui/clouds/CesiumClouds'
import {normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
import {POIUtils} from '@Utils/cesium/POIUtils'
import {
    EIFFEL_TOWER_BLUE, EIFFEL_TOWER_GROUND_HEIGHT_METERS, EIFFEL_TOWER_HEIGHT_METERS,
    EIFFEL_TOWER_LATITUDE, EIFFEL_TOWER_LONGITUDE, EIFFEL_TOWER_ORANGE, EIFFEL_TOWER_SPARKLE,
    JourneyReplayEiffelTowerLighting,
} from './JourneyReplayEiffelTowerLighting'
import {
    DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES,
    resolveJourneyReplayMoonPhaseForKey,
    resolveJourneyReplaySkyState,
} from './JourneyReplayMoonPhase'
import {normalizeJourneyReplayNightSettings} from './JourneyReplayProgressionStyle'
import {getVisibleReplayTilesets} from './ReplaySceneTileReadiness'

/** Additional scene light supplied by a full-power Replay projector. */
const NIGHT_REPLAY_BEAM_SCENE_GAIN = 2
/** Maximum number of screen-space POI color regions preserved by the lighting shader. */
const NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY = 64
/** Maximum number of Replay marker and trace colors preserved by the lighting shader. */
const NIGHT_REPLAY_OVERLAY_COLOR_CAPACITY = 8
const OFFSCREEN_POI_COLOR_BOUNDS = new Cartesian4(-2, -2, -1, -1)
const OFFSCREEN_POI_LIGHT_POINT = new Cartesian2(-2, -2)
const EMPTY_POI_COLOR = Color.TRANSPARENT
const REPLAY_POI_FRUSTUM_SPHERE = new BoundingSphere()
const REPLAY_POI_PIXEL_DIMENSIONS = new Cartesian2()

const NIGHT_REPLAY_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform vec2 lightCenter;
uniform vec2 lightEast;
uniform vec2 lightNorth;
uniform vec2 drawingBufferSize;
uniform vec2 poiLightCenter;
uniform vec2 poiLightSweepStart;
uniform vec2 poiLightSweepEnd;
uniform vec3 moonDirectionWC;
uniform float nightIntensity;
uniform float moonPhaseIntensity;
uniform float nightFactor;
uniform float moonIllumination;
uniform float moonIntensity;
uniform float moonElevation;
uniform float manualMoonPositionEnabled;
uniform float sceneBrightness;
uniform float beamIntensity;
uniform float poiLightEnabled;
uniform float poiLightExpanded;
uniform float poiLightDiameter;
uniform float poiSweepProgress;
uniform float poiSweepDirection;
uniform vec4 traceFillColor;
uniform float traceBrightness;
uniform int replayOverlayColorCount;
uniform vec4 replayOverlayColors[8];
uniform int poiColorRegionCount;
uniform vec4 poiColorRegionBounds[64];
uniform vec4 poiColorRegionValues[64];
uniform vec4 eiffelTowerBounds;
uniform vec4 eiffelTowerOrangeColor;
uniform vec4 eiffelTowerSparkleColor;
uniform vec4 eiffelTowerBlueColor;
uniform float eiffelTowerLightEnabled;
uniform vec2 eiffelBlueBeamStart;
uniform vec2 eiffelBlueBeamEnd;
uniform float eiffelBlueBeamEnabled;
in vec2 v_textureCoordinates;

float manualMoonVisibility() {
    float horizonVisibility = smoothstep(-1.0, 1.0, moonElevation);
    float depth = texture(depthTexture, v_textureCoordinates).r;
    if (depth >= 1.0) {
        return horizonVisibility;
    }

    vec4 positionEC = czm_windowToEyeCoordinates(gl_FragCoord.xy, depth);
    positionEC /= positionEC.w;
    vec3 positionWC = (czm_inverseView * positionEC).xyz;
    const float semiMajorAxis = 6378137.0;
    const float semiMinorAxis = 6356752.314245;
    vec3 surfaceNormal = normalize(vec3(
        positionWC.x / (semiMajorAxis * semiMajorAxis),
        positionWC.y / (semiMajorAxis * semiMajorAxis),
        positionWC.z / (semiMinorAxis * semiMinorAxis)
    ));
    float moonFacingSurface = smoothstep(-0.04, 0.12, dot(surfaceNormal, moonDirectionWC));
    return horizonVisibility * moonFacingSurface;
}

void main() {
    vec4 sceneColor = texture(colorTexture, v_textureCoordinates);
    vec2 fromLight = v_textureCoordinates - lightCenter;
    float beam = 0.0;
    float solarNightFactor = clamp(nightFactor, 0.0, 1.0);
    if (beamIntensity > 0.0 && solarNightFactor > 0.0) {
        float distanceFromLight = 2.0;
        float eastLength = length(lightEast);
        float northLength = length(lightNorth);

        if (eastLength > 0.0000000001 && northLength > 0.0000000001) {
            vec2 eastDirection = lightEast / eastLength;
            vec2 northDirection = lightNorth / northLength;
            float determinant = eastDirection.x * northDirection.y - eastDirection.y * northDirection.x;

            if (abs(determinant) > 0.00001) {
                float eastDistance = (fromLight.x * northDirection.y - fromLight.y * northDirection.x)
                    / determinant / eastLength;
                float northDistance = (eastDirection.x * fromLight.y - eastDirection.y * fromLight.x)
                    / determinant / northLength;
                distanceFromLight = length(vec2(eastDistance, northDistance));
            }
        }

        float lightFalloff = 1.0 - smoothstep(0.52, 1.0, distanceFromLight);
        beam = clamp(beamIntensity, 0.0, 1.0) * lightFalloff * solarNightFactor;
    }

    float effectiveNightIntensity = clamp(nightIntensity * moonPhaseIntensity * solarNightFactor, 0.0, 1.0);
    float moonPositionVisibility = 1.0;
    if (manualMoonPositionEnabled > 0.5) {
        moonPositionVisibility = manualMoonVisibility();
    }
    float moonLight = solarNightFactor * clamp(moonIllumination, 0.0, 1.0)
        * clamp(moonIntensity, 0.0, 1.0) * moonPositionVisibility * 0.12;
    vec3 nightColor = sceneColor.rgb * (1.0 - effectiveNightIntensity + moonLight);
    vec3 litColor = mix(nightColor, sceneColor.rgb, beam);
    litColor += sceneColor.rgb * beam * ${NIGHT_REPLAY_BEAM_SCENE_GAIN.toFixed(1)};
    if (poiLightEnabled > 0.5 && beamIntensity > 0.0 && solarNightFactor > 0.0) {
        float directedSweepProgress = poiSweepDirection < 0.0 ? 1.0 - poiSweepProgress : poiSweepProgress;
        vec2 poiLightTarget = poiLightCenter;
        if (poiLightExpanded > 0.5) {
            poiLightTarget = mix(poiLightSweepStart, poiLightSweepEnd, directedSweepProgress);
        }
        float poiLightDistance = length((v_textureCoordinates - poiLightTarget) * drawingBufferSize)
            / max(poiLightDiameter, 1.0);
        float poiLightCore = 1.0 - smoothstep(0.35, 1.2, poiLightDistance);
        float poiLightDiffusion = 0.22 * (1.0 - smoothstep(0.8, 2.4, poiLightDistance));
        float poiSweepFade = smoothstep(0.0, 0.12, poiSweepProgress)
            * (1.0 - smoothstep(0.88, 1.0, poiSweepProgress));
        float poiBeam = clamp(beamIntensity, 0.0, 1.0) * solarNightFactor
            * poiSweepFade * max(poiLightCore, poiLightDiffusion);
        float poiSpotlightMaximumChannel = max(max(sceneColor.r, sceneColor.g), sceneColor.b);
        float poiSpotlightBrightnessGain = 1.0 + ${NIGHT_REPLAY_BEAM_SCENE_GAIN.toFixed(1)};
        float poiSpotlightSceneBrightness = clamp(sceneBrightness, 0.0, 2.0);
        float poiSpotlightColorGain = min(
            poiSpotlightBrightnessGain,
            1.0 / max(poiSpotlightMaximumChannel * poiSpotlightSceneBrightness, 0.0001)
        );
        vec3 poiLitColor = sceneColor.rgb * poiSpotlightColorGain;
        litColor = mix(litColor, poiLitColor, poiBeam);
    }
    float traceColorMask = replayOverlayColorMaskFor(sceneColor.rgb);
    float traceLight = traceColorMask
        * clamp(traceBrightness, 0.0, 1.0)
        * step(0.001, effectiveNightIntensity);
    litColor += sceneColor.rgb * traceLight;
    if (eiffelTowerLightEnabled > 0.5 || eiffelBlueBeamEnabled > 0.5) {
        float insideEiffelBounds = step(eiffelTowerBounds.x, v_textureCoordinates.x)
            * step(eiffelTowerBounds.y, v_textureCoordinates.y)
            * step(v_textureCoordinates.x, eiffelTowerBounds.z)
            * step(v_textureCoordinates.y, eiffelTowerBounds.w);
        if (insideEiffelBounds > 0.5) {
            float orangeLightMask = 1.0 - smoothstep(0.05, 0.42, distance(sceneColor.rgb, eiffelTowerOrangeColor.rgb));
            float sparkleLightMask = 1.0 - smoothstep(0.06, 0.46, distance(sceneColor.rgb, eiffelTowerSparkleColor.rgb));
            float blueLightMask = 1.0 - smoothstep(0.05, 0.42, distance(sceneColor.rgb, eiffelTowerBlueColor.rgb));
            float eiffelLightMask = eiffelTowerLightEnabled
                * max(orangeLightMask, max(sparkleLightMask, blueLightMask));
            vec3 eiffelLightColor = min(
                sceneColor.rgb * (1.8 + sparkleLightMask * 0.8 + blueLightMask * 0.6),
                vec3(1.0)
            );
            litColor = mix(litColor, eiffelLightColor, eiffelLightMask);
            vec2 eiffelBeamSegment = eiffelBlueBeamEnd - eiffelBlueBeamStart;
            float eiffelBeamLengthSquared = max(dot(eiffelBeamSegment, eiffelBeamSegment), 0.0000001);
            float eiffelBeamRatio = clamp(
                dot(v_textureCoordinates - eiffelBlueBeamStart, eiffelBeamSegment) / eiffelBeamLengthSquared,
                0.0,
                1.0
            );
            float eiffelBeamDistance = distance(
                v_textureCoordinates,
                eiffelBlueBeamStart + eiffelBeamSegment * eiffelBeamRatio
            );
            float eiffelBeamShapeMask = 1.0 - smoothstep(0.0015, 0.006, eiffelBeamDistance);
            float eiffelBeamLightMask = eiffelTowerLightEnabled * eiffelBlueBeamEnabled
                * eiffelBeamShapeMask * blueLightMask;
            vec3 eiffelBlueBeamColor = min(sceneColor.rgb * 2.4 + vec3(0.0, 0.02, 0.08), vec3(1.0));
            litColor = mix(litColor, eiffelBlueBeamColor, eiffelBeamLightMask);
        }
    }
    float poiColorMask = 0.0;
    if (poiColorRegionCount > 0) {
        poiColorMask = poiColorPreservationMask(sceneColor.rgb);
    }
    vec3 outputColor = min(litColor * clamp(sceneBrightness, 0.0, 2.0), vec3(1.0));
    // Restore recognized Replay graphic pixels after lighting the surrounding scene.
    outputColor = mix(outputColor, sceneColor.rgb, poiColorMask);
    outputColor = mix(outputColor, sceneColor.rgb, traceColorMask);
    out_FragColor = vec4(outputColor, sceneColor.a);
}`

const REPLAY_TRACE_COLOR_MASK_GLSL = [
    'float traceColorMaskFor(vec3 sourceColor, vec3 requestedColor) {',
    '    vec3 linearRequestedColor = pow(max(requestedColor, vec3(0.0)), vec3(2.2));',
    '    float colorDistance = min(',
    '        distance(sourceColor, requestedColor),',
    '        distance(sourceColor, linearRequestedColor)',
    '    );',
    '    return 1.0 - smoothstep(0.04, 0.22, colorDistance);',
    '}',
    '',
    'float replayOverlayColorMaskFor(vec3 sourceColor) {',
    '    float colorMask = traceColorMaskFor(sourceColor, traceFillColor.rgb);',
    '    for (int index = 0; index < 8; index++) {',
    '        if (index >= replayOverlayColorCount) {',
    '            break;',
    '        }',
    '',
    '        colorMask = max(colorMask, traceColorMaskFor(sourceColor, replayOverlayColors[index].rgb));',
    '    }',
    '',
    '    return colorMask;',
    '}',
    '',
    'float poiColorPreservationMask(vec3 sourceColor) {',
    '    float colorMask = 0.0;',
    '    for (int index = 0; index < 64; index++) {',
    '        if (index >= poiColorRegionCount) {',
    '            break;',
    '        }',
    '',
    '        vec4 bounds = poiColorRegionBounds[index];',
    '        float inside = step(bounds.x, v_textureCoordinates.x)',
    '            * step(bounds.y, v_textureCoordinates.y)',
    '            * step(v_textureCoordinates.x, bounds.z)',
    '            * step(v_textureCoordinates.y, bounds.w);',
    '        if (inside > 0.5) {',
    '            vec3 requestedColor = poiColorRegionValues[index].rgb;',
    '            vec3 linearRequestedColor = pow(max(requestedColor, vec3(0.0)), vec3(2.2));',
    '            float colorDistance = min(',
    '                distance(sourceColor, requestedColor),',
    '                distance(sourceColor, linearRequestedColor)',
    '            );',
    '            colorMask = max(colorMask, 1.0 - smoothstep(0.025, 0.16, colorDistance));',
    '        }',
    '    }',
    '',
    '    return colorMask;',
    '}',
].join('\n')

const NIGHT_REPLAY_FRAGMENT_SHADER_WITH_COLOR_MASKS = NIGHT_REPLAY_FRAGMENT_SHADER.replace(
    'void main() {',
    REPLAY_TRACE_COLOR_MASK_GLSL + '\nvoid main() {',
)

/** Read a constant or Cesium property at the current scene time. */
const replayLightingPropertyValue = (property, time) => typeof property?.getValue === 'function'
    ? property.getValue(time)
    : property

/** Convert one simple CSS length into pixels using the document root font size. */
const replayCssLengthInPixels = (value, rootFontSize) => {
    const match = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(px|rem|em)?\s*$/i.exec(String(value ?? ''))
    if (!match) {
        return null
    }

    const amount = Number(match[1])
    const unit = String(match[2] ?? 'px').toLowerCase()
    return amount * (unit === 'px' ? 1 : rootFontSize)
}

/** Resolve the compact POI icon diameter from its shared CSS dimension. */
const replayPOIShrinkedDiameter = (scene, devicePixelScale, renderPixelScale) => {
    const document = scene?.canvas?.ownerDocument ?? globalThis.document
    const root = document?.documentElement
    const style = root ? document.defaultView?.getComputedStyle?.(root) : null
    const rootFontSize = Number.parseFloat(style?.fontSize) || 16
    const configuredDimension = replayCssLengthInPixels(
        style?.getPropertyValue('--poi-reduce-dimension'),
        rootFontSize,
    ) ?? replayCssLengthInPixels(style?.getPropertyValue('--lgs-dimension'), rootFontSize)
    const dimension = configuredDimension ?? DEFAULT_POI_DIMENSION_REM * rootFontSize
    return dimension * POI_SHRINK_DIMENSION_RATIO * devicePixelScale * renderPixelScale
}

/** Resolve the screen-space scale of a Cesium billboard from its distance scalar. */
const replayBillboardDistanceScale = (scaleByDistance, distance) => {
    if (!scaleByDistance) {
        return 1
    }

    const near = Number(scaleByDistance.near)
    const far = Number(scaleByDistance.far)
    const nearValue = Number(scaleByDistance.nearValue)
    const farValue = Number(scaleByDistance.farValue)
    if (![near, far, nearValue, farValue, distance].every(Number.isFinite) || far <= near) {
        return 1
    }

    const ratio = Math.max(0, Math.min(1, (distance - near) / (far - near)))
    return nearValue + ((farValue - nearValue) * ratio)
}

/** Project one world-space point into the active scene's drawing buffer. */
const replayProjectWorldPosition = (scene, position, result = new Cartesian2()) => {
    if (!scene || !position) {
        return null
    }

    return SceneTransforms.worldToDrawingBufferCoordinates(scene, position, result)
}

/** Resolve the current scene frustum without constructing one for each POI. */
const replayPOICullingVolume = (scene, viewer) => {
    const frameCullingVolume = scene?.frameState?.cullingVolume
    if (typeof frameCullingVolume?.computeVisibility === 'function') {
        return frameCullingVolume
    }

    const camera = viewer?.camera ?? scene?.camera
    if (!camera?.positionWC || !camera.directionWC || !camera.upWC
        || typeof camera.frustum?.computeCullingVolume !== 'function') {
        return null
    }

    return camera.frustum.computeCullingVolume(camera.positionWC, camera.directionWC, camera.upWC)
}

/** Resolve one visible POI billboard's projected anchor and rendered screen-space bounds. */
const replayProjectPOIBillboard = (scene, viewer, poi, entity, time, cullingVolume = null) => {
    const billboard = entity?.billboard
    const canvas = scene?.canvas ?? viewer?.canvas
    const bufferWidth = Number(canvas?.width)
    const bufferHeight = Number(canvas?.height)
    if (!poi?.id || !entity || entity.show === false || entity.isShowing === false
        || !billboard || replayLightingPropertyValue(billboard.show, time) === false
        || !Number.isFinite(bufferWidth) || !Number.isFinite(bufferHeight)
        || bufferWidth <= 0 || bufferHeight <= 0) {
        return null
    }

    const position = replayLightingPropertyValue(entity.position, time)
    if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) {
        return null
    }

    let projectedWorldPosition = position
    const heightReference = replayLightingPropertyValue(billboard.heightReference, time)
    if (heightReference === HeightReference.CLAMP_TO_GROUND
        || heightReference === HeightReference.CLAMP_TO_TERRAIN) {
        const cartographic = Cartographic.fromCartesian(position)
        const terrainHeight = Number(scene.globe?.getHeight?.(cartographic))
        if (Number.isFinite(terrainHeight)) {
            projectedWorldPosition = Cartesian3.fromRadians(
                cartographic.longitude,
                cartographic.latitude,
                terrainHeight,
            )
        }
    }

    const canvasBounds = canvas.getBoundingClientRect?.()
    const cssWidth = Number(canvas.clientWidth) > 0
        ? Number(canvas.clientWidth)
        : Number(canvasBounds?.width ?? bufferWidth)
    const cssHeight = Number(canvas.clientHeight) > 0
        ? Number(canvas.clientHeight)
        : Number(canvasBounds?.height ?? bufferHeight)
    const pixelScaleX = Number.isFinite(cssWidth) && cssWidth > 0 ? bufferWidth / cssWidth : 1
    const pixelScaleY = Number.isFinite(cssHeight) && cssHeight > 0 ? bufferHeight / cssHeight : 1
    const camera = viewer?.camera ?? scene.camera
    const cameraPosition = camera?.positionWC
    const cameraDistance = cameraPosition
        ? Cartesian3.distance(cameraPosition, projectedWorldPosition)
        : 0
    const scaleByDistance = replayLightingPropertyValue(billboard.scaleByDistance, time)
    const distanceScale = replayBillboardDistanceScale(scaleByDistance, cameraDistance)
    const billboardScale = Number(replayLightingPropertyValue(billboard.scale, time))
    const resolvedScale = (Number.isFinite(billboardScale) ? billboardScale : 1) * distanceScale
    const rawWidth = Number(replayLightingPropertyValue(billboard.width, time) ?? poi.image?.width)
    const rawHeight = Number(replayLightingPropertyValue(billboard.height, time) ?? poi.image?.height)
    if (![rawWidth, rawHeight, resolvedScale].every(Number.isFinite)
        || rawWidth <= 0 || rawHeight <= 0 || resolvedScale <= 0) {
        return null
    }

    const width = rawWidth * resolvedScale * pixelScaleX
    const height = rawHeight * resolvedScale * pixelScaleY
    const pixelOffset = replayLightingPropertyValue(billboard.pixelOffset, time) ?? Cartesian2.ZERO
    const pixelOffsetScaleByDistance = replayLightingPropertyValue(billboard.pixelOffsetScaleByDistance, time)
    const pixelOffsetScale = replayBillboardDistanceScale(pixelOffsetScaleByDistance, cameraDistance)
    const offsetX = (Number(pixelOffset.x) || 0) * pixelOffsetScale * pixelScaleX
    const offsetY = (Number(pixelOffset.y) || 0) * pixelOffsetScale * pixelScaleY
    if (cullingVolume) {
        const pixelDimensions = camera?.frustum?.getPixelDimensions?.(
            bufferWidth,
            bufferHeight,
            Math.max(cameraDistance, 1),
            1,
            REPLAY_POI_PIXEL_DIMENSIONS,
        )
        const metersPerPixelX = Number(pixelDimensions?.x)
        const metersPerPixelY = Number(pixelDimensions?.y)
        if (Number.isFinite(metersPerPixelX) && metersPerPixelX > 0
            && Number.isFinite(metersPerPixelY) && metersPerPixelY > 0) {
            REPLAY_POI_FRUSTUM_SPHERE.center = projectedWorldPosition
            REPLAY_POI_FRUSTUM_SPHERE.radius = Math.hypot(
                (width + Math.abs(offsetX)) * metersPerPixelX,
                (height + Math.abs(offsetY)) * metersPerPixelY,
            )
            if (cullingVolume.computeVisibility(REPLAY_POI_FRUSTUM_SPHERE) === Intersect.OUTSIDE) {
                return null
            }
        }
    }

    const windowPosition = replayProjectWorldPosition(scene, projectedWorldPosition)
    if (!windowPosition) {
        return null
    }

    const anchorX = windowPosition.x + offsetX
    const anchorY = windowPosition.y + offsetY
    const horizontalOrigin = replayLightingPropertyValue(billboard.horizontalOrigin, time) ?? HorizontalOrigin.CENTER
    const verticalOrigin = replayLightingPropertyValue(billboard.verticalOrigin, time) ?? VerticalOrigin.CENTER
    const left = horizontalOrigin === HorizontalOrigin.LEFT
        ? anchorX
        : horizontalOrigin === HorizontalOrigin.RIGHT
            ? anchorX - width
            : anchorX - width / 2
    const top = verticalOrigin === VerticalOrigin.TOP
        ? anchorY
        : verticalOrigin === VerticalOrigin.BOTTOM
            ? anchorY - height
            : anchorY - height / 2

    return {
        bufferWidth,
        bufferHeight,
        pixelScaleX,
        pixelScaleY,
        resolvedScale,
        width,
        height,
        left,
        top,
        centerX: left + width / 2,
        centerY: top + height / 2,
    }
}

/** Resolve a color value stored as a Cesium Color or CSS color string. */
const replayPOIOverlayColor = value => {
    if (value instanceof Color) {
        return Color.clone(value)
    }
    if (typeof value !== 'string') {
        return null
    }

    return Color.fromCssColorString(value) ?? null
}

/** Resolve the colors used by one POI icon, including its legacy and current field names. */
const replayPOIOverlayColors = poi => {
    const usesBackground = poi?.background !== false
    const candidates = [
        poi?.color,
        poi?.foregroundColor,
        poi?.borderColor,
        usesBackground ? poi?.bgColor : null,
        usesBackground ? poi?.backgroundColor : null,
        poi?.color ? null : globalThis.lgs?.colors?.poiDefault,
        usesBackground && !poi?.bgColor && !poi?.backgroundColor
            ? globalThis.lgs?.colors?.poiDefaultBackground
            : null,
    ]
    const colors = []
    candidates.forEach(candidate => {
        const color = replayPOIOverlayColor(candidate)
        if (!color || color.alpha <= 0.05
            || colors.some(current => Color.equals(current, color))) {
            return
        }
        colors.push(color)
    })

    return colors
}

const SOLAR_LIGHT_CESIUM_API = {Cartesian3, DirectionalLight, Math: CesiumMath, Matrix4, Transforms}
const OFFSCREEN_LIGHT_CENTER = new Cartesian2(-2, -2)
const ZERO_LIGHT_AXIS = new Cartesian2(0, 0)
const OFFSCREEN_EIFFEL_BOUNDS = new Cartesian4(-2, -2, -1, -1)
const REPLAY_LOW_VISIBILITY_FOG_THRESHOLD = 0.5
const POI_SHRINK_DIMENSION_RATIO = 0.8
const DEFAULT_POI_DIMENSION_REM = 2.4
const EIFFEL_TOWER_BASE_POSITION = Cartesian3.fromDegrees(
    EIFFEL_TOWER_LONGITUDE,
    EIFFEL_TOWER_LATITUDE,
    EIFFEL_TOWER_GROUND_HEIGHT_METERS,
)
/** Fade automatic nighttime lighting through the Sun's natural dusk transition. */
const resolveNightFactor = elevation => 1 - Math.min(1, Math.max(0, (Number(elevation) + 6) / 6))

/** Return whether a visible 3D Tileset covers the Eiffel Tower location. */
const hasVisibleEiffelTowerTileset = scene => getVisibleReplayTilesets(scene).some(tileset => {
    const center = tileset?.boundingSphere?.center
    const radius = Number(tileset?.boundingSphere?.radius)
    if (!center || !Number.isFinite(radius) || radius < 0) {
        return false
    }

    return Cartesian3.distanceSquared(center, EIFFEL_TOWER_BASE_POSITION) <= radius ** 2
})

/** Own the post-process darkness and ground spotlight for one Replay render target. */
export class JourneyReplayNightLighting {
    #scene
    #viewer = null
    #stage = null
    #settings = normalizeJourneyReplayNightSettings(null)
    #sample = null
    #traceColor = Color.WHITE
    #getPOILight = null
    #poiColorRegionCount = 0
    #poiColorRegionBounds = Array.from(
        {length: NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY},
        () => Cartesian4.clone(OFFSCREEN_POI_COLOR_BOUNDS),
    )
    #poiColorRegionValues = Array.from(
        {length: NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY},
        () => Color.clone(EMPTY_POI_COLOR),
    )
    #replayOverlayColorCount = 0
    #replayOverlayColors = Array.from(
        {length: NIGHT_REPLAY_OVERLAY_COLOR_CAPACITY},
        () => Color.clone(EMPTY_POI_COLOR),
    )
    #weather = null
    #journeyDate = null
    #replayActive = true
    #moonPhaseIntensity = DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES.fullMoon
    #moonDirectionWC = Cartesian3.UNIT_Z
    #moonElevation = 0
    #manualMoonPositionEnabled = false
    #skyState = null
    #cloudLightingSettings = normalizeAppWeatherSettings(null).cloud
    #eiffelTowerLighting = null
    #removePreRenderListener = null
    #syncSunlight = createSolarLight(SOLAR_LIGHT_CESIUM_API)
    #sunlightActive = false
    #originalGlobeLighting = null
    #baseSunlightIntensity = null
    #cachedFrameNumber = null
    #cachedSample = null
    #cachedDiameter = null
    #cachedProjection = null
    #cachedPOIFrameNumber = null
    #cachedPOISample = null
    #cachedPOIProjection = null
    #hasCachedPOIProjection = false

    /** Create a night lighting owner for one Cesium scene. */
    constructor(scene) {
        this.#scene = scene ?? null
    }

    /** Synchronize the effect with one resolved Replay sample and Journey configuration. */
    update = ({
        settings,
        sample,
        traceColor,
        viewer = null,
        getPOILight = null,
        replayOverlayColors = null,
        journeyDate = null,
        replayActive = true,
        weather = null,
    } = {}) => {
        this.#settings = normalizeJourneyReplayNightSettings(settings)
        this.#sample = sample ?? null
        this.#traceColor = traceColor instanceof Color ? traceColor : Color.WHITE
        this.#viewer = viewer
        if (typeof getPOILight === 'function') {
            this.#getPOILight = getPOILight
        }
        if (Array.isArray(replayOverlayColors)) {
            this.#syncReplayOverlayColors(replayOverlayColors)
        }
        this.#weather = weather
        this.#journeyDate = journeyDate
        this.#replayActive = replayActive
        this.#syncSkyState()
        this.#invalidateProjection()
        this.#syncPOIColorRegions()

        const longitude = Number(this.#sample?.longitude)
        const latitude = Number(this.#sample?.latitude)
        const hasMarker = Number.isFinite(longitude)
            && Number.isFinite(latitude)
            && latitude >= -90
            && latitude <= 90
        const postProcessStages = this.#scene?.postProcessStages
        const daylightEnabled = this.#isDaylightEnabled()
        const nightLightingEnabled = this.#isNightLightingEnabled()
        if (!hasMarker) {
            this.#removeStage()
            this.#removeEiffelTowerLighting()
            this.#stopPreRenderUpdates()
            this.#restoreSunlight()
            return false
        }
        this.#installPreRenderListener()
        if (!this.#cloudLightingSettings.lightEffectEnabled
            || (!daylightEnabled && !nightLightingEnabled)
            || (nightLightingEnabled && !postProcessStages)) {
            this.#removeStage()
            this.#removeEiffelTowerLighting()
            this.#restoreSunlight()
            return false
        }

        if (daylightEnabled) {
            this.#syncSceneSunlight()
        }
        else {
            this.#restoreSunlight()
        }

        if (!nightLightingEnabled) {
            this.#removeStage()
            this.#removeEiffelTowerLighting()
            return true
        }

        this.#syncEiffelTowerLighting()

        if (!this.#stage) {
            this.#stage = new PostProcessStage({
                name: `lgs1920-replay-night-${createGuid()}`,
                fragmentShader: NIGHT_REPLAY_FRAGMENT_SHADER_WITH_COLOR_MASKS,
                uniforms: {
                    lightCenter: () => this.#projection()?.center ?? OFFSCREEN_LIGHT_CENTER,
                    lightEast: () => this.#projection()?.east ?? ZERO_LIGHT_AXIS,
                    lightNorth: () => this.#projection()?.north ?? ZERO_LIGHT_AXIS,
                    drawingBufferSize: () => new Cartesian2(
                        Number(this.#scene?.canvas?.width) || 1,
                        Number(this.#scene?.canvas?.height) || 1,
                    ),
                    poiLightCenter: () => this.#poiProjection()?.center ?? OFFSCREEN_LIGHT_CENTER,
                    poiLightSweepStart: () => this.#poiProjection()?.sweepStart ?? OFFSCREEN_POI_LIGHT_POINT,
                    poiLightSweepEnd: () => this.#poiProjection()?.sweepEnd ?? OFFSCREEN_POI_LIGHT_POINT,
                    poiLightEnabled: () => this.#poiProjection() ? 1 : 0,
                    poiLightExpanded: () => this.#poiProjection()?.expanded ? 1 : 0,
                    poiLightDiameter: () => this.#poiProjection()?.diameter ?? 1,
                    poiSweepProgress: () => this.#poiProjection()?.progress ?? 0,
                    poiSweepDirection: () => this.#poiProjection()?.direction ?? 1,
                    nightIntensity: () => this.#settings.intensity / 100,
                    moonPhaseIntensity: () => this.#moonPhaseIntensity / 100,
                    nightFactor: () => resolveNightFactor(this.#skyState?.elevation),
                    moonIllumination: () => this.#skyState?.moonPhase?.illumination ?? 0,
                    moonIntensity: () => this.#cloudLightingSettings.moonIntensity,
                    moonDirectionWC: () => this.#moonDirectionWC,
                    moonElevation: () => this.#moonElevation,
                    manualMoonPositionEnabled: () => this.#manualMoonPositionEnabled ? 1 : 0,
                    sceneBrightness: () => this.#cloudLightingSettings.sceneBrightness,
                    beamIntensity: () => this.#settings.beamIntensity / 100,
                    traceFillColor: () => this.#traceColor,
                    traceBrightness: () => this.#settings.traceBrightness / 100,
                    replayOverlayColorCount: () => this.#replayOverlayColorCount,
                    replayOverlayColors: () => this.#replayOverlayColors,
                    poiColorRegionCount: () => this.#poiColorRegionCount,
                    poiColorRegionBounds: () => this.#poiColorRegionBounds,
                    poiColorRegionValues: () => this.#poiColorRegionValues,
                    eiffelTowerBounds: () => this.#eiffelTowerLighting?.screenBounds() ?? OFFSCREEN_EIFFEL_BOUNDS,
                    eiffelTowerOrangeColor: () => EIFFEL_TOWER_ORANGE,
                    eiffelTowerSparkleColor: () => EIFFEL_TOWER_SPARKLE,
                    eiffelTowerBlueColor: () => EIFFEL_TOWER_BLUE,
                    eiffelTowerLightEnabled: () => this.#eiffelTowerLighting?.isVisible() ? 1 : 0,
                    eiffelBlueBeamStart: () => this.#eiffelTowerLighting?.screenProjection()?.beamStart ?? OFFSCREEN_LIGHT_CENTER,
                    eiffelBlueBeamEnd: () => this.#eiffelTowerLighting?.screenProjection()?.beamEnd ?? OFFSCREEN_LIGHT_CENTER,
                    eiffelBlueBeamEnabled: () => this.#eiffelTowerLighting?.screenProjection()?.beamEnabled ? 1 : 0,
                },
            })
            postProcessStages.add(this.#stage)
        }
        return true
    }

    /** Remove the scene stage and release its cached Journey sample. */
    clear = () => {
        this.#removeStage()
        this.#removeEiffelTowerLighting()
        this.#stopPreRenderUpdates()
        this.#restoreSunlight()
        this.#sample = null
        this.#viewer = null
        this.#getPOILight = null
        this.#syncReplayOverlayColors([])
        this.#skyState = null
        this.#invalidateProjection()
    }

    /** Resolve Replay sky data and apply the shared Weather settings in Fixed mode. */
    #syncSkyState = () => {
        const skyState = resolveJourneyReplaySkyState({
            sample: this.#sample,
            journeyDate: this.#journeyDate,
            replayActive: this.#replayActive,
            progress: this.#sample?.progress,
            longitude: this.#sample?.longitude,
            latitude: this.#sample?.latitude,
            departureTimestamp: this.#settings.departureTimestamp,
        })
        const weather = this.#weather ?? globalThis.lgs?.settings?.ui?.weather
        this.#cloudLightingSettings = normalizeAppWeatherSettings(weather).cloud
        const moonPhase = this.#settings.lightingMode === 'auto' || this.#cloudLightingSettings.moonPhase === 'auto'
            ? skyState.moonPhase
            : resolveJourneyReplayMoonPhaseForKey(this.#cloudLightingSettings.moonPhase)
        this.#skyState = {...skyState, moonPhase}
        this.#moonPhaseIntensity = this.#settings.lightingMode === 'fixed'
            ? 100 - (this.#skyState.moonPhase.illumination * 70)
            : this.#settings.moonPhaseIntensities[this.#skyState.moonPhase.presetKey]
                ?? DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES[this.#skyState.moonPhase.presetKey]
        this.#syncMoonPosition()
    }

    /** Resolve the Moon direction from Replay time or the manual Fixed Weather position. */
    #syncMoonPosition = () => {
        const longitude = Number(this.#sample?.longitude)
        const latitude = Number(this.#sample?.latitude)
        const usesManualMoonPosition = this.#settings.lightingMode === 'fixed'
            && this.#cloudLightingSettings.moonPositionMode === 'manual'
        if (!usesManualMoonPosition) {
            this.#manualMoonPositionEnabled = false
            this.#moonElevation = 0
            this.#moonDirectionWC = Cartesian3.UNIT_Z
            return
        }

        const moonPosition = {
            azimuth: this.#cloudLightingSettings.moonAzimuth,
            elevation: this.#cloudLightingSettings.moonElevation,
        }
        const hasMoonPosition = [
            longitude,
            latitude,
            Number(moonPosition?.azimuth),
            Number(moonPosition?.elevation),
        ].every(Number.isFinite)

        this.#manualMoonPositionEnabled = usesManualMoonPosition && hasMoonPosition
        this.#moonElevation = hasMoonPosition ? Number(moonPosition.elevation) : 0
        this.#moonDirectionWC = hasMoonPosition
            ? cloudSunDirectionAt(
                SOLAR_LIGHT_CESIUM_API,
                longitude,
                latitude,
                Number(moonPosition.azimuth),
                this.#moonElevation,
            )
            : Cartesian3.UNIT_Z
    }

    /** Reapply automatic sky state and live Weather values during a paused Replay render. */
    #syncSceneState = () => {
        this.#syncSkyState()
        this.#syncPOIColorRegions()
        const daylightEnabled = this.#isDaylightEnabled()
        const nightLightingEnabled = this.#isNightLightingEnabled()
        if (!daylightEnabled && !nightLightingEnabled) {
            this.#removeStage()
            this.#removeEiffelTowerLighting()
            this.#restoreSunlight()
            return
        }

        if (daylightEnabled) {
            this.#syncSceneSunlight()
        }
        else {
            this.#restoreSunlight()
        }

        if (nightLightingEnabled) {
            this.#syncEiffelTowerLighting()
            if (!this.#stage) {
                this.update({
                    settings: this.#settings,
                    sample: this.#sample,
                    traceColor: this.#traceColor,
                    viewer: this.#viewer,
                    journeyDate: this.#journeyDate,
                    replayActive: this.#replayActive,
                    weather: this.#weather,
                })
            }
        }
        else {
            this.#removeStage()
            this.#removeEiffelTowerLighting()
        }
    }

    /** Resolve whether this Replay mode may render Weather daylight. */
    #isDaylightEnabled = () => this.#cloudLightingSettings.lightEffectEnabled
        && (this.#settings.lightingMode === 'auto' || this.#cloudLightingSettings.daylightEnabled)

    /** Resolve whether this Replay mode may render Weather night settings. */
    #isNightLightingEnabled = () => this.#cloudLightingSettings.lightEffectEnabled
        && (this.#settings.lightingMode === 'auto' || this.#cloudLightingSettings.nightViewEnabled)

    /** Rebuild bounded screen-space color regions for currently rendered POI billboards. */
    #syncPOIColorRegions = () => {
        const scene = this.#scene
        const viewer = this.#viewer
        const canvas = scene?.canvas ?? viewer?.canvas
        const bufferWidth = Number(canvas?.width)
        const bufferHeight = Number(canvas?.height)
        if (!scene || !viewer || !Number.isFinite(bufferWidth) || !Number.isFinite(bufferHeight)
            || bufferWidth <= 0 || bufferHeight <= 0) {
            this.#poiColorRegionCount = 0
            return
        }

        const replayNearbyPOIs = globalThis.lgs?.stores?.replay?.nearbyPois
        const poiManager = globalThis.__?.ui?.poiManager
        const candidatePOIs = Array.isArray(replayNearbyPOIs)
            ? replayNearbyPOIs.map(entry => entry?.poi ?? entry).filter(Boolean)
            : typeof poiManager?.list?.values === 'function'
                ? Array.from(poiManager.list.values())
                : []
        const time = viewer.clock?.currentTime ?? JulianDate.now()
        const cullingVolume = replayPOICullingVolume(scene, viewer)
        let regionCount = 0

        for (const poi of candidatePOIs) {
            if (!poi?.id || regionCount >= NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY) {
                if (regionCount >= NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY) {
                    break
                }
                continue
            }

            const entity = POIUtils.getEntityContainer(poi, viewer)?.getById?.(poi.id)
            const projection = replayProjectPOIBillboard(scene, viewer, poi, entity, time, cullingVolume)
            if (!projection) {
                continue
            }

            const marginX = 2 * projection.pixelScaleX
            const marginY = 2 * projection.pixelScaleY
            const minimumX = (projection.left - marginX) / projection.bufferWidth
            const maximumX = (projection.left + projection.width + marginX) / projection.bufferWidth
            const minimumY = 1 - (projection.top + projection.height + marginY) / projection.bufferHeight
            const maximumY = 1 - (projection.top - marginY) / projection.bufferHeight
            if (maximumX <= 0 || minimumX >= 1 || maximumY <= 0 || minimumY >= 1) {
                continue
            }

            const bounds = new Cartesian4(
                Math.max(0, minimumX),
                Math.max(0, minimumY),
                Math.min(1, maximumX),
                Math.min(1, maximumY),
            )
            for (const color of replayPOIOverlayColors(poi)) {
                if (regionCount >= NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY) {
                    break
                }

                Cartesian4.clone(bounds, this.#poiColorRegionBounds[regionCount])
                Color.clone(color, this.#poiColorRegionValues[regionCount])
                regionCount += 1
            }
        }

        for (let index = regionCount; index < NIGHT_REPLAY_POI_COLOR_REGION_CAPACITY; index += 1) {
            Cartesian4.clone(OFFSCREEN_POI_COLOR_BOUNDS, this.#poiColorRegionBounds[index])
            Color.clone(EMPTY_POI_COLOR, this.#poiColorRegionValues[index])
        }
        this.#poiColorRegionCount = regionCount
    }

    /** Cache marker, trace, border, and effect colors for chroma-preserving night lighting. */
    #syncReplayOverlayColors = colors => {
        let colorCount = 0
        for (const color of Array.isArray(colors) ? colors : []) {
            if (!(color instanceof Color)
                || color.alpha <= 0.05
                || this.#replayOverlayColors.slice(0, colorCount).some(current => Color.equals(current, color))) {
                continue
            }
            if (colorCount >= NIGHT_REPLAY_OVERLAY_COLOR_CAPACITY) {
                break
            }

            Color.clone(color, this.#replayOverlayColors[colorCount])
            colorCount += 1
        }

        for (let index = colorCount; index < NIGHT_REPLAY_OVERLAY_COLOR_CAPACITY; index += 1) {
            Color.clone(EMPTY_POI_COLOR, this.#replayOverlayColors[index])
        }
        this.#replayOverlayColorCount = colorCount
    }

    /** Apply Replay solar direction to the active render target's terrain light. */
    #syncSceneSunlight = () => {
        const scene = this.#scene
        const globe = scene?.globe
        const longitude = Number(this.#sample?.longitude)
        const latitude = Number(this.#sample?.latitude)
        const elevation = Number(this.#skyState?.elevation)
        const azimuth = Number(this.#skyState?.azimuth)
        if (!globe
            || ![longitude, latitude, elevation, azimuth].every(Number.isFinite)
            || latitude < -90
            || latitude > 90) {
            return
        }

        if (!this.#sunlightActive) {
            this.#sunlightActive = true
            this.#originalGlobeLighting = {
                globe,
                enableLighting: globe.enableLighting,
                dynamicAtmosphereLighting: globe.dynamicAtmosphereLighting,
                dynamicAtmosphereLightingFromSun: globe.dynamicAtmosphereLightingFromSun,
            }
            this.#baseSunlightIntensity = Number(scene.light?.intensity)
        }

        const direction = cloudSunDirectionAt(SOLAR_LIGHT_CESIUM_API, longitude, latitude, azimuth, elevation)
        this.#syncSunlight(scene, direction)
        globe.enableLighting = true
        globe.dynamicAtmosphereLighting = true
        globe.dynamicAtmosphereLightingFromSun = false

        const solarProfile = azimuth < 180 ? 'sunrise' : 'sunset'
        const configuredSunIntensity = this.#cloudLightingSettings[solarProfile + 'Intensity']
        const directSunlight = Math.max(0, Math.sin(CesiumMath.toRadians(elevation))) * configuredSunIntensity
        const lightIntensity = Number.isFinite(this.#baseSunlightIntensity)
            ? this.#baseSunlightIntensity * directSunlight
            : directSunlight
        if (scene.light && Number.isFinite(lightIntensity)) {
            scene.light.intensity = lightIntensity
        }
    }

    /** Restore scene-light and globe properties after Replay releases its render target. */
    #restoreSunlight = () => {
        if (!this.#sunlightActive) {
            return
        }

        this.#syncSunlight(this.#scene, null)
        if (this.#originalGlobeLighting?.globe === this.#scene?.globe) {
            this.#scene.globe.enableLighting = this.#originalGlobeLighting.enableLighting
            this.#scene.globe.dynamicAtmosphereLighting = this.#originalGlobeLighting.dynamicAtmosphereLighting
            this.#scene.globe.dynamicAtmosphereLightingFromSun = this.#originalGlobeLighting.dynamicAtmosphereLightingFromSun
        }
        this.#sunlightActive = false
        this.#originalGlobeLighting = null
        this.#baseSunlightIntensity = null
    }

    /** Remove the landmark geometry owned by this Replay lighting instance. */
    #removeEiffelTowerLighting = () => {
        this.#eiffelTowerLighting?.clear()
        this.#eiffelTowerLighting = null
    }

    /** Stop the scene listener that refreshes active lighting during paused Replay. */
    #stopPreRenderUpdates = () => {
        this.#removePreRenderListener?.()
        this.#removePreRenderListener = null
    }

    /** Keep landmark activation current when weather changes while Replay is paused. */
    #syncEiffelTowerLighting = () => {
        if (!hasVisibleEiffelTowerTileset(this.#scene)) {
            this.#eiffelTowerLighting?.clear()
            this.#eiffelTowerLighting = null
            return
        }

        const automaticTowerSkyState = resolveJourneyReplaySkyState({
            sample: this.#skyState?.timestamp === null || this.#skyState?.timestamp === undefined
                ? this.#sample
                : {timeMillis: this.#skyState.timestamp, progress: this.#sample?.progress},
            journeyDate: this.#journeyDate,
            replayActive: true,
            progress: this.#sample?.progress,
            longitude: EIFFEL_TOWER_LONGITUDE,
            latitude: EIFFEL_TOWER_LATITUDE,
        })
        const towerSkyState = this.#settings.lightingMode === 'fixed'
            && this.#cloudLightingSettings.moonPhase !== 'auto'
            ? {
                ...automaticTowerSkyState,
                moonPhase: resolveJourneyReplayMoonPhaseForKey(this.#cloudLightingSettings.moonPhase),
            }
            : automaticTowerSkyState
        const fog = normalizeAppWeatherSettings(
            this.#weather ?? globalThis.lgs?.settings?.ui?.weather,
        ).fog
        const fogReachesTower = fog.minHeight <= EIFFEL_TOWER_GROUND_HEIGHT_METERS + EIFFEL_TOWER_HEIGHT_METERS
            && fog.maxHeight >= EIFFEL_TOWER_GROUND_HEIGHT_METERS
        const lowVisibility = fog.enabled
            && fog.intensity >= REPLAY_LOW_VISIBILITY_FOG_THRESHOLD
            && fogReachesTower
        const towerLightsVisible = towerSkyState.night || towerSkyState.twilight || lowVisibility
        if (towerLightsVisible) {
            this.#eiffelTowerLighting ??= new JourneyReplayEiffelTowerLighting(this.#scene)
            this.#eiffelTowerLighting.update({visible: true, progress: this.#sample?.progress})
            return
        }

        this.#eiffelTowerLighting?.update({visible: false, progress: this.#sample?.progress})
    }

    /** Subscribe to scene renders so low-visibility changes apply during a paused Replay. */
    #installPreRenderListener = () => {
        if (this.#removePreRenderListener || typeof this.#scene?.preRender?.addEventListener !== 'function') {
            return
        }

        const removeListener = this.#scene.preRender.addEventListener(this.#syncSceneState)
        this.#removePreRenderListener = typeof removeListener === 'function' ? removeListener : null
    }

    /** Remove the owned stage safely when its render target is being disposed. */
    #removeStage = () => {
        if (!this.#stage) {
            return
        }

        try {
            this.#scene?.postProcessStages?.remove?.(this.#stage)
        }
        catch {
            // A disposed Cesium scene may already have destroyed its post-process collection.
        }

        this.#stage = null
    }

    /** Invalidate projection data when the marker, beam size, or target frame changes. */
    #invalidateProjection = () => {
        this.#cachedFrameNumber = null
        this.#cachedSample = null
        this.#cachedDiameter = null
        this.#cachedProjection = null
        this.#cachedPOIFrameNumber = null
        this.#cachedPOISample = null
        this.#cachedPOIProjection = null
        this.#hasCachedPOIProjection = false
    }

    /** Project the Journey-ground marker and metre-radius axes into the active scene buffer. */
    #projection = () => {
        const scene = this.#scene
        const frameNumber = scene?.frameState?.frameNumber
        const diameter = this.#settings.beamDiameterMeters
        if (frameNumber !== undefined
            && frameNumber === this.#cachedFrameNumber
            && this.#sample === this.#cachedSample
            && diameter === this.#cachedDiameter) {
            return this.#cachedProjection
        }

        const longitude = Number(this.#sample?.longitude)
        const latitude = Number(this.#sample?.latitude)
        const canvas = scene?.canvas
        const width = Number(canvas?.width)
        const height = Number(canvas?.height)
        if (!Number.isFinite(longitude)
            || !Number.isFinite(latitude)
            || !Number.isFinite(width)
            || !Number.isFinite(height)
            || width <= 0
            || height <= 0) {
            return null
        }

        const cartographic = Cartographic.fromDegrees(longitude, latitude)
        const terrainHeight = scene.globe?.getHeight?.(cartographic)
        const markerPosition = Cartesian3.fromRadians(
            cartographic.longitude,
            cartographic.latitude,
            Number.isFinite(terrainHeight) ? terrainHeight : 0,
        )
        const radius = diameter / 2
        const enu = Transforms.eastNorthUpToFixedFrame(
            markerPosition,
            scene.globe?.ellipsoid ?? Ellipsoid.WGS84,
            new Matrix4(),
        )
        const eastPosition = Matrix4.multiplyByPoint(
            enu,
            new Cartesian3(radius, 0, 0),
            new Cartesian3(),
        )
        const northPosition = Matrix4.multiplyByPoint(
            enu,
            new Cartesian3(0, radius, 0),
            new Cartesian3(),
        )
        const markerBufferPosition = replayProjectWorldPosition(scene, markerPosition)
        const eastBufferPosition = replayProjectWorldPosition(scene, eastPosition)
        const northBufferPosition = replayProjectWorldPosition(scene, northPosition)
        if (!markerBufferPosition || !eastBufferPosition || !northBufferPosition) {
            this.#cachedFrameNumber = frameNumber
            this.#cachedSample = this.#sample
            this.#cachedDiameter = diameter
            this.#cachedProjection = null
            return null
        }

        const projection = {
            center: new Cartesian2(
                markerBufferPosition.x / width,
                1 - markerBufferPosition.y / height,
            ),
            east: new Cartesian2(
                (eastBufferPosition.x - markerBufferPosition.x) / width,
                -(eastBufferPosition.y - markerBufferPosition.y) / height,
            ),
            north: new Cartesian2(
                (northBufferPosition.x - markerBufferPosition.x) / width,
                -(northBufferPosition.y - markerBufferPosition.y) / height,
            ),
        }

        this.#cachedFrameNumber = frameNumber
        this.#cachedSample = this.#sample
        this.#cachedDiameter = diameter
        this.#cachedProjection = projection
        return projection
    }

    /** Project the active POI icon or its panel sweep into the current drawing buffer. */
    #poiProjection = () => {
        const scene = this.#scene
        const frameNumber = scene?.frameState?.frameNumber
        if (this.#hasCachedPOIProjection
            && this.#cachedPOISample === this.#sample
            && (frameNumber === undefined || frameNumber === this.#cachedPOIFrameNumber)) {
            return this.#cachedPOIProjection
        }

        const presentation = this.#getPOILight?.()
        const poi = presentation?.poi
        const entity = presentation?.entity
        const cacheProjection = projection => {
            this.#cachedPOIFrameNumber = frameNumber
            this.#cachedPOISample = this.#sample
            this.#cachedPOIProjection = projection
            this.#hasCachedPOIProjection = true
            return projection
        }
        const time = this.#viewer?.clock?.currentTime ?? scene?.frameState?.time ?? JulianDate.now()
        const cullingVolume = replayPOICullingVolume(scene, this.#viewer)
        const billboardProjection = replayProjectPOIBillboard(
            scene,
            this.#viewer,
            poi,
            entity,
            time,
            cullingVolume,
        )
        if (!billboardProjection) {
            return cacheProjection(null)
        }

        const renderPixelScale = Number(presentation.renderPixelScale) > 0
            ? Number(presentation.renderPixelScale)
            : 1
        const compactDiameter = replayPOIShrinkedDiameter(
            scene,
            billboardProjection.pixelScaleX,
            renderPixelScale,
        ) * billboardProjection.resolvedScale
        const diameter = compactDiameter
        const sweepInset = Math.min(billboardProjection.height * 0.08, diameter * 0.3)
        const sweepY = billboardProjection.top + sweepInset
        const projection = {
            center: new Cartesian2(
                billboardProjection.centerX / billboardProjection.bufferWidth,
                1 - billboardProjection.centerY / billboardProjection.bufferHeight,
            ),
            sweepStart: new Cartesian2(
                billboardProjection.left / billboardProjection.bufferWidth,
                1 - sweepY / billboardProjection.bufferHeight,
            ),
            sweepEnd: new Cartesian2(
                (billboardProjection.left + billboardProjection.width) / billboardProjection.bufferWidth,
                1 - sweepY / billboardProjection.bufferHeight,
            ),
            diameter,
            expanded: presentation.expanded === true,
            progress: Math.max(0, Math.min(1, Number(presentation.progress) || 0)),
            direction: Number(presentation.direction) < 0 ? -1 : 1,
        }

        return cacheProjection(projection)
    }
}
