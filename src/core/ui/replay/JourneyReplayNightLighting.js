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
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    Cartesian2, Cartesian3, Cartographic, Color, createGuid, Ellipsoid, Matrix4, PostProcessStage,
    SceneTransforms, Transforms,
} from 'cesium'
import {DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES, resolveJourneyReplaySkyState} from './JourneyReplayMoonPhase'
import {normalizeJourneyReplayNightSettings} from './JourneyReplayProgressionStyle'

/** Additional scene light supplied by a full-power Replay projector. */
const NIGHT_REPLAY_BEAM_SCENE_GAIN = 2
/** Neutral lift that keeps dark terrain readable inside the projector beam. */
const NIGHT_REPLAY_BEAM_WHITE_GAIN = 0.18

const NIGHT_REPLAY_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform vec2 lightCenter;
uniform vec2 lightEast;
uniform vec2 lightNorth;
uniform float nightIntensity;
uniform float moonPhaseIntensity;
uniform float beamIntensity;
uniform vec4 traceFillColor;
uniform float traceBrightness;
in vec2 v_textureCoordinates;

void main() {
    vec4 sceneColor = texture(colorTexture, v_textureCoordinates);
    vec2 fromLight = v_textureCoordinates - lightCenter;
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
    float beam = clamp(beamIntensity, 0.0, 1.0) * lightFalloff;
    float effectiveNightIntensity = clamp(nightIntensity * moonPhaseIntensity, 0.0, 1.0);
    vec3 nightColor = sceneColor.rgb * (1.0 - effectiveNightIntensity);
    vec3 litColor = mix(nightColor, sceneColor.rgb, beam);
    litColor += sceneColor.rgb * beam * ${NIGHT_REPLAY_BEAM_SCENE_GAIN.toFixed(1)};
    litColor += vec3(1.0) * beam * ${NIGHT_REPLAY_BEAM_WHITE_GAIN.toFixed(2)};
    vec3 linearTraceColor = pow(traceFillColor.rgb, vec3(2.2));
    float traceColorDistance = min(
        distance(sceneColor.rgb, traceFillColor.rgb),
        distance(sceneColor.rgb, linearTraceColor)
    );
    float traceColorMask = 1.0 - smoothstep(0.04, 0.42, traceColorDistance);
    float traceLight = traceColorMask
        * clamp(traceBrightness, 0.0, 1.0)
        * step(0.001, effectiveNightIntensity);
    litColor = mix(litColor, vec3(1.0), traceLight);
    out_FragColor = vec4(min(litColor, vec3(1.0)), sceneColor.a);
}`

const OFFSCREEN_LIGHT_CENTER = new Cartesian2(-2, -2)
const ZERO_LIGHT_AXIS = new Cartesian2(0, 0)

/** Own the post-process darkness and ground spotlight for one Replay render target. */
export class JourneyReplayNightLighting {
    #scene
    #stage = null
    #settings = normalizeJourneyReplayNightSettings(null)
    #sample = null
    #traceColor = Color.WHITE
    #moonPhaseIntensity = DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES.fullMoon
    #cachedFrameNumber = null
    #cachedSample = null
    #cachedDiameter = null
    #cachedProjection = null

    /** Create a night lighting owner for one Cesium scene. */
    constructor(scene) {
        this.#scene = scene ?? null
    }

    /** Synchronize the effect with one resolved Replay sample and Journey configuration. */
    update = ({settings, sample, traceColor, journeyDate = null, replayActive = true} = {}) => {
        this.#settings = normalizeJourneyReplayNightSettings(settings)
        this.#sample = sample ?? null
        this.#traceColor = traceColor instanceof Color ? traceColor : Color.WHITE
        const skyState = resolveJourneyReplaySkyState({
            sample: this.#sample,
            journeyDate,
            replayActive,
            progress: this.#sample?.progress,
            longitude: this.#sample?.longitude,
            latitude: this.#sample?.latitude,
        })
        this.#moonPhaseIntensity = this.#settings.moonPhaseIntensities[skyState.moonPhase.presetKey]
            ?? DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES[skyState.moonPhase.presetKey]
        this.#invalidateProjection()

        const longitude = Number(this.#sample?.longitude)
        const latitude = Number(this.#sample?.latitude)
        const hasMarker = Number.isFinite(longitude)
            && Number.isFinite(latitude)
            && latitude >= -90
            && latitude <= 90
        const postProcessStages = this.#scene?.postProcessStages
        if (!this.#settings.enabled || !hasMarker || !postProcessStages) {
            this.#removeStage()
            return false
        }

        if (!this.#stage) {
            this.#stage = new PostProcessStage({
                name: `lgs1920-replay-night-${createGuid()}`,
                fragmentShader: NIGHT_REPLAY_FRAGMENT_SHADER,
                uniforms: {
                    lightCenter: () => this.#projection()?.center ?? OFFSCREEN_LIGHT_CENTER,
                    lightEast: () => this.#projection()?.east ?? ZERO_LIGHT_AXIS,
                    lightNorth: () => this.#projection()?.north ?? ZERO_LIGHT_AXIS,
                    nightIntensity: () => this.#settings.intensity / 100,
                    moonPhaseIntensity: () => this.#moonPhaseIntensity / 100,
                    beamIntensity: () => this.#settings.beamIntensity / 100,
                    traceFillColor: () => this.#traceColor,
                    traceBrightness: () => this.#settings.traceBrightness / 100,
                },
            })
            postProcessStages.add(this.#stage)
        }

        return true
    }

    /** Remove the scene stage and release its cached Journey sample. */
    clear = () => {
        this.#removeStage()
        this.#sample = null
        this.#invalidateProjection()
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
        const markerBufferPosition = SceneTransforms.worldToDrawingBufferCoordinates(scene, markerPosition, new Cartesian2())
        const eastBufferPosition = SceneTransforms.worldToDrawingBufferCoordinates(scene, eastPosition, new Cartesian2())
        const northBufferPosition = SceneTransforms.worldToDrawingBufferCoordinates(scene, northPosition, new Cartesian2())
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
}
