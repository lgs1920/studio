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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    Cartesian2, Cartesian3, Cartographic, Cartesian4, Color, createGuid, DirectionalLight, Ellipsoid, Math as CesiumMath,
    Matrix4, PostProcessStage, SceneTransforms, Transforms,
} from 'cesium'
import {cloudSunDirectionAt, createSolarLight} from '@Core/ui/clouds/CesiumClouds'
import {normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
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
/** Neutral lift that keeps dark terrain readable inside the projector beam. */
const NIGHT_REPLAY_BEAM_WHITE_GAIN = 0.18

const NIGHT_REPLAY_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform vec2 lightCenter;
uniform vec2 lightEast;
uniform vec2 lightNorth;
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
uniform vec4 traceFillColor;
uniform float traceBrightness;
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
    float solarNightFactor = clamp(nightFactor, 0.0, 1.0);
    float beam = clamp(beamIntensity, 0.0, 1.0) * lightFalloff * solarNightFactor;
    float effectiveNightIntensity = clamp(nightIntensity * moonPhaseIntensity * solarNightFactor, 0.0, 1.0);
    float moonPositionVisibility = manualMoonPositionEnabled > 0.5 ? manualMoonVisibility() : 1.0;
    float moonLight = solarNightFactor * clamp(moonIllumination, 0.0, 1.0)
        * clamp(moonIntensity, 0.0, 1.0) * moonPositionVisibility * 0.12;
    vec3 nightColor = sceneColor.rgb * (1.0 - effectiveNightIntensity + moonLight);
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
    float insideEiffelBounds = step(eiffelTowerBounds.x, v_textureCoordinates.x)
        * step(eiffelTowerBounds.y, v_textureCoordinates.y)
        * step(v_textureCoordinates.x, eiffelTowerBounds.z)
        * step(v_textureCoordinates.y, eiffelTowerBounds.w);
    float orangeLightMask = 1.0 - smoothstep(0.05, 0.42, distance(sceneColor.rgb, eiffelTowerOrangeColor.rgb));
    float sparkleLightMask = 1.0 - smoothstep(0.06, 0.46, distance(sceneColor.rgb, eiffelTowerSparkleColor.rgb));
    float blueLightMask = 1.0 - smoothstep(0.05, 0.42, distance(sceneColor.rgb, eiffelTowerBlueColor.rgb));
    float eiffelLightMask = eiffelTowerLightEnabled * insideEiffelBounds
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
    out_FragColor = vec4(min(litColor * clamp(sceneBrightness, 0.0, 2.0), vec3(1.0)), sceneColor.a);
}`

const SOLAR_LIGHT_CESIUM_API = {Cartesian3, DirectionalLight, Math: CesiumMath, Matrix4, Transforms}
const OFFSCREEN_LIGHT_CENTER = new Cartesian2(-2, -2)
const ZERO_LIGHT_AXIS = new Cartesian2(0, 0)
const OFFSCREEN_EIFFEL_BOUNDS = new Cartesian4(-2, -2, -1, -1)
const REPLAY_LOW_VISIBILITY_FOG_THRESHOLD = 0.5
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
    #stage = null
    #settings = normalizeJourneyReplayNightSettings(null)
    #sample = null
    #traceColor = Color.WHITE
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

    /** Create a night lighting owner for one Cesium scene. */
    constructor(scene) {
        this.#scene = scene ?? null
    }

    /** Synchronize the effect with one resolved Replay sample and Journey configuration. */
    update = ({settings, sample, traceColor, journeyDate = null, replayActive = true, weather = null} = {}) => {
        this.#settings = normalizeJourneyReplayNightSettings(settings)
        this.#sample = sample ?? null
        this.#traceColor = traceColor instanceof Color ? traceColor : Color.WHITE
        this.#weather = weather
        this.#journeyDate = journeyDate
        this.#replayActive = replayActive
        this.#syncSkyState()
        this.#invalidateProjection()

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
                fragmentShader: NIGHT_REPLAY_FRAGMENT_SHADER,
                uniforms: {
                    lightCenter: () => this.#projection()?.center ?? OFFSCREEN_LIGHT_CENTER,
                    lightEast: () => this.#projection()?.east ?? ZERO_LIGHT_AXIS,
                    lightNorth: () => this.#projection()?.north ?? ZERO_LIGHT_AXIS,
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
