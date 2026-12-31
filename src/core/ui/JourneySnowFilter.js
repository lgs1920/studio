/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowFilter.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {beforeSnow, waterShader, waterUniforms} from './clouds/SolarWater'
import {
    APP_SNOW_DEPTH_RANGE_CM, APP_SNOW_LINE_RANGE_M, APP_SNOW_MAX_SLOPE_RANGE_DEG,
    APP_SNOW_LIGHT_RANGE_PERCENT, APP_SNOW_SHADOW_RANGE_PERCENT, APP_SNOW_TRANSITION_HEIGHT_RANGE_M,
    DEFAULT_APP_SNOW_DEPTH_CM, DEFAULT_APP_SNOW_LINE_M, DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
    DEFAULT_APP_SNOW_LIGHT_PERCENT, DEFAULT_APP_SNOW_SHADOW_PERCENT, DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
} from './AppWeatherSettings'

/** Default filter settings shared by the globe and 3D Tiles content. */
export const DEFAULT_SNOW_OPTIONS = Object.freeze({
    depthCm: DEFAULT_APP_SNOW_DEPTH_CM,
    snowLineM: DEFAULT_APP_SNOW_LINE_M,
    transitionHeightM: DEFAULT_APP_SNOW_TRANSITION_HEIGHT_M,
    maxSlopeDeg: DEFAULT_APP_SNOW_MAX_SLOPE_DEG,
    lightPercent: DEFAULT_APP_SNOW_LIGHT_PERCENT,
    shadowPercent: DEFAULT_APP_SNOW_SHADOW_PERCENT,
})

const journeySnowPreviewListeners = new Set()
let activeJourneySnowPreview = null

/** Publish temporary snow input values to active scene preview listeners. */
export const previewJourneySnowSettings = settings => {
    activeJourneySnowPreview = {...settings}
    journeySnowPreviewListeners.forEach(listener => listener(activeJourneySnowPreview))
}

/** End a committed snow preview while the persisted settings update propagates. */
export const finishJourneySnowPreview = () => {
    activeJourneySnowPreview = null
}

/** Cancel a snow preview and tell renderers to restore their persisted settings. */
export const cancelJourneySnowPreview = () => {
    if (activeJourneySnowPreview === null) {
        return false
    }

    activeJourneySnowPreview = null
    journeySnowPreviewListeners.forEach(listener => listener(null))
    return true
}

/** Subscribe a live scene to temporary snow preview values. */
export const subscribeJourneySnowPreview = listener => {
    if (typeof listener !== 'function') {
        throw new TypeError('A snow preview listener is required.')
    }

    journeySnowPreviewListeners.add(listener)
    return () => journeySnowPreviewListeners.delete(listener)
}

/** Maximum snow blend when the coverage control is fully raised. */
export const MAX_SNOW_SURFACE_BLEND = 1.0

/** Supported ranges for the GPU filter uniforms. */
const SNOW_OPTION_LIMITS = {
    depthCm: APP_SNOW_DEPTH_RANGE_CM,
    snowLineM: APP_SNOW_LINE_RANGE_M,
    transitionHeightM: APP_SNOW_TRANSITION_HEIGHT_RANGE_M,
    maxSlopeDeg: APP_SNOW_MAX_SLOPE_RANGE_DEG,
    lightPercent: APP_SNOW_LIGHT_RANGE_PERCENT,
    shadowPercent: APP_SNOW_SHADOW_RANGE_PERCENT,
}

/** Normalize partial shader options and reject non-finite supplied values. */
export const normalizeSnowOptions = (options = {}, base = DEFAULT_SNOW_OPTIONS) => {
    const source = options && typeof options === 'object' ? options : {}
    const result = {...base}

    for (const [key, [minimum, maximum]] of Object.entries(SNOW_OPTION_LIMITS)) {
        if (source[key] === undefined) {
            continue
        }
        if (typeof source[key] !== 'number' || !Number.isFinite(source[key])) {
            throw new TypeError(`${key} must be a finite number.`)
        }
        result[key] = Math.min(maximum, Math.max(minimum, source[key]))
    }

    return result
}

/** Build the local east and north axes used to keep snow texture scale stable. */
export const createSnowFrame = (Cesium, origin) => {
    const center = Cesium.Cartesian3.fromDegrees(origin.longitude, origin.latitude, 0)
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(center)
    const east = Cesium.Matrix4.multiplyByPointAsVector(frame, Cesium.Cartesian3.UNIT_X, new Cesium.Cartesian3())
    const north = Cesium.Matrix4.multiplyByPointAsVector(frame, Cesium.Cartesian3.UNIT_Y, new Cesium.Cartesian3())

    return {center, east, north}
}

/** Build matching globe and tileset snow hillshade functions with brightness-adaptive relief. */
const snowHillshade = `
    float snowBrightnessExponent(float lightPercent) {
      return exp2((100.0 - clamp(lightPercent, 50.0, 250.0)) / 75.0);
    }

    vec3 snowLightColor(vec3 color, float lightPercent) {
      float brightnessExponent = snowBrightnessExponent(lightPercent);
      return pow(max(color, vec3(0.0)), vec3(brightnessExponent));
    }

    float snowReliefNormalization(float lightPercent) {
      float brightnessExponent = snowBrightnessExponent(lightPercent);
      float brightnessSensitivity = brightnessExponent * pow(0.86, brightnessExponent - 1.0);
      return 0.15 * max(brightnessSensitivity, 0.25);
    }

    vec3 snowHillshade(
      vec3 surfaceEC, vec3 upWC, vec3 eastWC, vec3 northWC,
      float lightPercent, float shadowPercent
    ) {
      // Keep light direction independent of the contrast response.
      vec3 keyEC = normalize(czm_viewRotation * (northWC - eastWC + upWC));
      vec3 verticalEC = normalize(czm_viewRotation * upWC);
      // Measure exposure relative to flat snow, preserving small changes around level ground.
      vec3 tilt = surfaceEC - verticalEC;
      float exposure = dot(tilt, keyEC);
      // Narrow the relief response as brightness gamma compresses shadow contrast.
      float reliefNormalization = snowReliefNormalization(lightPercent);
      float relief = exposure * inversesqrt(
        reliefNormalization * reliefNormalization + exposure * exposure
      );
      relief *= clamp(shadowPercent, 0.0, 500.0) / 100.0;
      float baseLight = 0.60 + 0.16 * dot(verticalEC, keyEC);
      float sunlight = baseLight + (relief > 0.0 ? 1.0 - baseLight : 1.05 * baseLight) * relief;
      vec3 snow = mix(vec3(0.70, 0.79, 0.90), vec3(0.91, 0.95, 0.99), clamp(sunlight, 0.0, 1.0));
      return snowLightColor(snow, lightPercent);
    }

    vec3 snowEdgeHillshade(
      vec3 surfaceEC, vec3 upWC, vec3 eastWC, vec3 northWC, float altitude,
      float lightPercent, float shadowPercent
    ) {
      vec3 hillshade = snowHillshade(surfaceEC, upWC, eastWC, northWC, lightPercent, shadowPercent);
      vec3 neutralSnow = snowLightColor(vec3(0.86, 0.91, 0.97), lightPercent);
      // Fade normal-driven contrast near the transition so coarse facets read more softly.
      float reliefWeight = mix(0.55, 1.0, smoothstep(0.15, 0.85, altitude));
      return mix(neutralSnow, hillshade, reliefWeight);
    }
`

/** Build the globe material that colors snow while leaving the existing imagery visible. */
export const createSnowMaterial = (Cesium, {origin, options, enabled}) => {
    const {center, east, north} = createSnowFrame(Cesium, origin)
    const source = `
    uniform float depthCm;
    uniform float lineM;
    uniform float transitionHeightM;
    uniform float limitDeg;
    uniform float snowEnabled;
    uniform float hasTerrainNormals;
    uniform float lightPercent;
    uniform float shadowPercent;
    uniform vec3 originWC;
    uniform vec3 axisEast;
    uniform vec3 axisNorth;

    ${waterShader}
    ${snowHillshade}

    float snowHash(vec2 q) {
      vec2 p = fract(q * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float snowNoise(vec2 q) {
      vec2 i = floor(q);
      vec2 f = fract(q);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x),
                 mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0)), f.x), f.y);
    }

    float snowGrain(vec2 xy, float footprint) {
      float medium = snowNoise(xy / 85.0 + vec2(8.0, 19.0));
      float fine = snowNoise(xy / 22.0 + vec2(31.0, 7.0));
      float mediumWeight = 1.0 - smoothstep(30.0, 130.0, footprint);
      float fineWeight = 1.0 - smoothstep(8.0, 42.0, footprint);
      return 0.25 * mix(0.5, medium, mediumWeight)
           + 0.75 * mix(0.5, fine, fineWeight);
    }

    czm_material czm_getMaterial(czm_materialInput terrain) {
      czm_material material = czm_getDefaultMaterial(terrain);
      vec3 world = (czm_inverseView * vec4(-terrain.positionToEyeEC, 1.0)).xyz;
      vec3 upWC = normalize(world * vec3(1.0, 1.0, 1.0067395));
      vec3 eastWC = cross(vec3(0.0, 0.0, 1.0), upWC);
      eastWC = length(eastWC) > 0.00001 ? normalize(eastWC) : vec3(0.0, 1.0, 0.0);
      vec3 northWC = normalize(cross(upWC, eastWC));
      vec3 upEC = normalize(czm_viewRotation * upWC);
      vec3 northEC = normalize(czm_viewRotation * northWC);
      float terrainNormalLength = length(terrain.normalEC);
      vec3 normalEC = hasTerrainNormals > 0.5 && terrainNormalLength > 0.00001
        ? terrain.normalEC / terrainNormalLength
        : upEC;
      if (dot(normalEC, upEC) < 0.0) {
        normalEC = -normalEC;
      }
      float angle = degrees(acos(clamp(dot(normalEC, upEC), 0.0, 1.0)));
      float northness = hasTerrainNormals > 0.5 ? dot(normalEC, northEC) : 0.0;
      // Shade with a mostly geodetic normal to avoid exposing terrain triangle facets in snow.
      vec3 shadeNormalEC = normalize(mix(upEC, normalEC, 0.18));
      vec3 delta = world - originWC;
      vec2 xy = vec2(dot(delta, axisEast), dot(delta, axisNorth));
      float footprint = max(length(dFdx(xy)), length(dFdy(xy)));
      float grain = snowGrain(xy, footprint);
      float altitude = smoothstep(lineM, lineM + max(transitionHeightM, 1.0), terrain.height);
      float slopeHold = 1.0 - smoothstep(limitDeg - 18.0, limitDeg + 24.0, angle);
      // Keep most snow on steep faces so coarse terrain facets do not become triangular cutouts.
      float hold = 0.65 + 0.35 * slopeHold;
      float depth = (1.0 - exp(-max(depthCm, 0.0) / 8.0)) * (0.98 + 0.02 * grain);
      float retained = altitude * hold * (0.99 + 0.01 * northness);
      // Fully cover eligible terrain while preserving relief through the snow hillshade.
      float cover = snowEnabled * retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)};
      vec3 ice = mix(vec3(0.88, 0.92, 0.97), vec3(0.96, 0.98, 1.0), 0.55 + 0.40 * grain);
      ice *= mix(0.97, 1.0, clamp(depthCm / 45.0, 0.0, 1.0));
      material.diffuse = ice * snowEdgeHillshade(
        shadeNormalEC, upWC, eastWC, northWC, altitude, lightPercent, shadowPercent
      );
      material.alpha = cover;
      return solarWater(terrain, material);
    }
  `

    return new Cesium.Material({
        fabric: {
            uniforms: {
                ...waterUniforms(),
                depthCm: options.depthCm,
                lineM: options.snowLineM,
                transitionHeightM: options.transitionHeightM,
                limitDeg: options.maxSlopeDeg,
                snowEnabled: enabled ? 1 : 0,
                hasTerrainNormals: 1,
                lightPercent: options.lightPercent,
                shadowPercent: options.shadowPercent,
                originWC: center,
                axisEast: east,
                axisNorth: north,
            },
            source,
        },
        translucent: false,
    })
}

/** Build the shader used by model and Gaussian Splat content in a Cesium3DTileset. */
export const createSnowTilesetShader = (Cesium, {origin, options}) => {
    const {center, east, north} = createSnowFrame(Cesium, origin)
    /** Create a Cesium custom-shader uniform descriptor. */
    const uniform = (type, value) => ({type, value})

    return new Cesium.CustomShader({
        uniforms: {
            u_snowDepth: uniform(Cesium.UniformType.FLOAT, options.depthCm),
            u_snowLine: uniform(Cesium.UniformType.FLOAT, options.snowLineM),
            u_snowTransitionHeight: uniform(Cesium.UniformType.FLOAT, options.transitionHeightM),
            u_snowSlope: uniform(Cesium.UniformType.FLOAT, options.maxSlopeDeg),
            u_snowLightPercent: uniform(Cesium.UniformType.FLOAT, options.lightPercent),
            u_snowShadowPercent: uniform(Cesium.UniformType.FLOAT, options.shadowPercent),
            u_snowOrigin: uniform(Cesium.UniformType.VEC3, center),
            u_snowEast: uniform(Cesium.UniformType.VEC3, east),
            u_snowNorth: uniform(Cesium.UniformType.VEC3, north),
        },
        fragmentShaderText: `
    ${snowHillshade}

      float snowTileHash(vec2 q) {
        vec2 p = fract(q * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float snowTileNoise(vec2 q) {
        vec2 i = floor(q);
        vec2 f = fract(q);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(snowTileHash(i), snowTileHash(i + vec2(1.0, 0.0)), f.x),
                   mix(snowTileHash(i + vec2(0.0, 1.0)), snowTileHash(i + vec2(1.0)), f.x), f.y);
      }

      float snowTileGrain(vec2 xy, float footprint) {
        float medium = snowTileNoise(xy / 85.0 + vec2(8.0, 19.0));
        float fine = snowTileNoise(xy / 22.0 + vec2(31.0, 7.0));
        float mediumWeight = 1.0 - smoothstep(30.0, 130.0, footprint);
        float fineWeight = 1.0 - smoothstep(8.0, 42.0, footprint);
        return 0.25 * mix(0.5, medium, mediumWeight)
             + 0.75 * mix(0.5, fine, fineWeight);
      }

      void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {
        vec3 world = fsInput.attributes.positionWC;
        vec3 upWC = normalize(world * vec3(1.0, 1.0, 1.0067395));
        vec3 eastWC = cross(vec3(0.0, 0.0, 1.0), upWC);
        eastWC = length(eastWC) > 0.00001 ? normalize(eastWC) : vec3(0.0, 1.0, 0.0);
        vec3 northWC = normalize(cross(upWC, eastWC));
        vec3 normalEC = normalize(fsInput.attributes.normalEC);
        vec3 upEC = normalize(czm_viewRotation * upWC);
        // Gaussian splat tiles provide a camera-facing placeholder instead of terrain normals.
        float hasSurfaceNormal = step(0.0001, length(normalEC - vec3(0.0, 0.0, 1.0)));
        vec3 surfaceNormalEC = hasSurfaceNormal > 0.5 ? normalEC : upEC;
        float angle = hasSurfaceNormal > 0.5
          ? degrees(acos(clamp(dot(surfaceNormalEC, upEC), 0.0, 1.0)))
          : 0.0;
        float northness = hasSurfaceNormal > 0.5
          ? dot(surfaceNormalEC, normalize(czm_viewRotation * northWC))
          : 0.0;
        vec3 delta = world - u_snowOrigin;
        vec2 xy = vec2(dot(delta, u_snowEast), dot(delta, u_snowNorth));
        float footprint = max(length(dFdx(xy)), length(dFdy(xy)));
        // Blend out most model facets while retaining a soft indication of terrain relief.
        vec3 shadeNormalEC = normalize(mix(upEC, surfaceNormalEC, 0.18));
        float grain = snowTileGrain(xy, footprint);
        float detail = mix(0.5, snowTileNoise(xy / 5.0 + vec2(17.0, 3.0)),
          1.0 - smoothstep(0.9, 3.0, footprint));
        float elevation = (length(world * vec3(1.0 / 6378137.0, 1.0 / 6378137.0, 1.0 / 6356752.314)) - 1.0) * 6371000.0;
        float altitude = smoothstep(u_snowLine, u_snowLine + max(u_snowTransitionHeight, 1.0), elevation);
        float slopeHold = 1.0 - smoothstep(u_snowSlope - 18.0, u_snowSlope + 24.0, angle);
        float hold = 0.65 + 0.35 * slopeHold;
        float depth = (1.0 - exp(-max(u_snowDepth, 0.0) / 8.0)) * (0.98 + 0.02 * grain);
        float retained = altitude * hold * (0.99 + 0.01 * northness);
        // Fully cover eligible terrain while preserving relief through the snow hillshade.
        float cover = retained * depth * ${MAX_SNOW_SURFACE_BLEND.toFixed(2)};
        vec3 ice = mix(vec3(0.88, 0.92, 0.97), vec3(0.96, 0.98, 1.0), 0.55 + 0.40 * grain);
        ice *= 0.98 + 0.04 * detail;
        float luminance = dot(material.diffuse, vec3(0.2126, 0.7152, 0.0722));
        // Preserve monochrome texture cues on photogrammetry without exposing its original hue.
        vec3 litIce = ice * snowEdgeHillshade(
          shadeNormalEC, upWC, eastWC, northWC, altitude, u_snowLightPercent, u_snowShadowPercent
        );
        litIce *= 0.88 + 0.12 * sqrt(clamp(luminance, 0.0, 1.0));
        material.diffuse = mix(material.diffuse, litIce, cover);
        material.normalEC = normalize(mix(material.normalEC, shadeNormalEC, cover));
        material.specular = mix(material.specular, vec3(0.04), cover);
        material.roughness = mix(material.roughness, 0.95, cover);
      }
    `,
    })
}

/** Request a render after a snow filter changes a scene resource. */
const requestRender = scene => {
    try {
        scene?.requestRender?.()
    }
    catch {
        // A scene can be torn down while the filter is being cleaned up.
    }
}

/** Return whether a tileset is still available for shader ownership changes. */
const isAlive = target => {
    try {
        return target?.isDestroyed?.() !== true
    }
    catch {
        return false
    }
}

/** Create a filter that safely owns and restores a globe material or tile shader. */
export const createSnowFilter = ({
    Cesium, scene, tileset, surface = 'globe', origin = {longitude: 0, latitude: 0}, options = {},
}) => {
    if (!Cesium) {
        throw new TypeError('A Cesium instance is required.')
    }
    if (!['globe', 'tileset'].includes(surface)) {
        throw new TypeError('Unknown snow surface.')
    }
    if (surface === 'globe' && !scene?.globe) {
        throw new TypeError('A Cesium scene with a globe is required.')
    }
    if (surface === 'tileset' && (!tileset || !('customShader' in tileset))) {
        throw new TypeError('A Cesium3DTileset is required.')
    }
    if (surface === 'tileset' && (!Cesium.CustomShader || !Cesium.UniformType)) {
        throw new TypeError('This Cesium version does not provide CustomShader.')
    }
    if (!Number.isFinite(origin.longitude) || !Number.isFinite(origin.latitude)
        || Math.abs(origin.longitude) > 180 || Math.abs(origin.latitude) > 90) {
        throw new TypeError('The origin must contain longitude and latitude in degrees.')
    }

    let values = normalizeSnowOptions(options)
    let enabled = false
    let destroyed = false
    let previous
    let removeTerrainProviderListener
    const material = surface === 'globe'
        ? createSnowMaterial(Cesium, {origin, options: values, enabled})
        : undefined
    const shader = surface === 'tileset'
        ? createSnowTilesetShader(Cesium, {origin, options: values})
        : undefined

    /** Update the normal fallback when the selected terrain provider changes. */
    const updateTerrainNormals = () => {
        if (material?.uniforms) {
            material.uniforms.hasTerrainNormals = scene.globe.terrainProvider?.hasVertexNormals === true ? 1 : 0
            requestRender(scene)
        }
    }

    /** Remove the provider listener without depending on the scene remaining alive. */
    const removeTerrainListener = () => {
        removeTerrainProviderListener?.()
        removeTerrainProviderListener = undefined
    }

    /** Keep all exposed shader uniforms aligned with the normalized filter settings. */
    const updateUniforms = () => {
        if (material) {
            material.uniforms.depthCm = values.depthCm
            material.uniforms.lineM = values.snowLineM
            material.uniforms.transitionHeightM = values.transitionHeightM
            material.uniforms.limitDeg = values.maxSlopeDeg
            material.uniforms.lightPercent = values.lightPercent
            material.uniforms.shadowPercent = values.shadowPercent
        }
        if (shader) {
            shader.setUniform('u_snowDepth', values.depthCm)
            shader.setUniform('u_snowLine', values.snowLineM)
            shader.setUniform('u_snowTransitionHeight', values.transitionHeightM)
            shader.setUniform('u_snowSlope', values.maxSlopeDeg)
            shader.setUniform('u_snowLightPercent', values.lightPercent)
            shader.setUniform('u_snowShadowPercent', values.shadowPercent)
        }
        requestRender(scene)
    }

    const filter = {
        /** Return the filter material while it is alive. */
        get material() {
            if (destroyed) {
                throw new Error('This snow filter has been destroyed.')
            }
            return material
        },
        /** Return the filter shader while it is alive. */
        get shader() {
            if (destroyed) {
                throw new Error('This snow filter has been destroyed.')
            }
            return shader
        },
        /** Return whether the filter currently owns its rendering target. */
        get enabled() {
            return enabled
        },
        /** Return a copy of the active snow settings. */
        getOptions() {
            return {...values}
        },
        /** Update the GPU uniforms without recreating the material or shader. */
        update(patch) {
            if (destroyed) {
                throw new Error('This snow filter has been destroyed.')
            }
            values = normalizeSnowOptions(patch, values)
            updateUniforms()
            return filter
        },
        /** Attach the filter to its surface and begin tracking terrain normal support. */
        enable() {
            if (destroyed) {
                throw new Error('This snow filter has been destroyed.')
            }
            if (enabled) {
                return filter
            }
            if (surface === 'globe') {
                previous = beforeSnow(scene.globe.material)
                updateTerrainNormals()
                scene.globe.material = material
                material.uniforms.snowEnabled = 1
                const event = scene.globe.terrainProviderChanged
                if (event?.addEventListener) {
                    removeTerrainProviderListener = event.addEventListener(updateTerrainNormals)
                }
            }
            if (surface === 'tileset') {
                previous = tileset.customShader
                tileset.customShader = shader
            }
            enabled = true
            requestRender(scene)
            return filter
        },
        /** Restore the surface resource only while this filter still owns it. */
        disable() {
            if (!enabled) {
                return filter
            }
            removeTerrainListener()
            if (surface === 'globe' && isAlive(scene.globe) && scene.globe.material === material) {
                scene.globe.material = previous
            }
            if (surface === 'tileset' && isAlive(tileset) && tileset.customShader === shader) {
                tileset.customShader = previous
            }
            previous = undefined
            enabled = false
            if (material?.uniforms) {
                material.uniforms.snowEnabled = 0
            }
            requestRender(scene)
            return filter
        },
        /** Release owned GPU resources and detach the filter when its target is alive. */
        destroy() {
            if (destroyed) {
                return
            }
            filter.disable()
            if (shader && shader.isDestroyed?.() !== true) {
                shader.destroy()
            }
            if (material && material.isDestroyed?.() !== true) {
                material.destroy()
            }
            destroyed = true
        },
    }

    return filter
}

/** Manage application snow filters across the globe and dynamically added scene primitives. */
export const createJourneySnowFilterController = ({
    Cesium, scene, origin = {longitude: 0, latitude: 0},
}) => {
    if (!scene?.globe || !scene?.primitives) {
        throw new TypeError('A Cesium scene with a globe and primitive collection is required.')
    }

    let settings = {enabled: false, ...DEFAULT_SNOW_OPTIONS}
    let globeFilter = null
    let destroyed = false
    const tileFilters = new Map()
    const watchedCollections = new Map()
    const primitiveCollection = scene.primitives

    /** Return whether an object is a Cesium primitive collection with public lifecycle events. */
    const isPrimitiveCollection = primitive => Boolean(
        primitive
        && typeof primitive.get === 'function'
        && Number.isInteger(primitive.length)
        && typeof primitive.primitiveAdded?.addEventListener === 'function'
        && typeof primitive.primitiveRemoved?.addEventListener === 'function',
    )

    let attachPrimitive
    let detachPrimitive

    /** Watch nested collections and attach filters to their current and future children. */
    const watchCollection = collection => {
        let state = watchedCollections.get(collection)
        if (!state) {
            state = {children: new Set()}
            state.onAdded = primitive => {
                state.children.add(primitive)
                attachPrimitive(primitive)
            }
            state.onRemoved = primitive => {
                state.children.delete(primitive)
                detachPrimitive(primitive)
            }
            state.removeAdded = collection.primitiveAdded.addEventListener(state.onAdded)
            state.removeRemoved = collection.primitiveRemoved.addEventListener(state.onRemoved)
            watchedCollections.set(collection, state)
        }

        for (let index = 0; index < collection.length; index += 1) {
            const primitive = collection.get(index)
            state.children.add(primitive)
            attachPrimitive(primitive)
        }
    }

    /** Stop watching a removed collection and release filters owned by its children. */
    const unwatchCollection = collection => {
        const state = watchedCollections.get(collection)
        if (!state) {
            return
        }

        if (typeof state.removeAdded === 'function') {
            state.removeAdded()
        }
        else {
            collection.primitiveAdded.removeEventListener(state.onAdded)
        }
        if (typeof state.removeRemoved === 'function') {
            state.removeRemoved()
        }
        else {
            collection.primitiveRemoved.removeEventListener(state.onRemoved)
        }
        watchedCollections.delete(collection)
        Array.from(state.children).forEach(detachPrimitive)
    }

    /** Attach a tile filter or recursively watch a nested primitive collection. */
    attachPrimitive = primitive => {
        if (!primitive) {
            return
        }
        if (isPrimitiveCollection(primitive)) {
            watchCollection(primitive)
            return
        }
        if (!settings.enabled || !('customShader' in primitive) || tileFilters.has(primitive)) {
            return
        }

        let filter
        try {
            filter = createSnowFilter({Cesium, scene, tileset: primitive, surface: 'tileset', origin, options: settings})
            filter.enable()
            tileFilters.set(primitive, filter)
        }
        catch (error) {
            filter?.destroy()
            console.warn('[AppSnow] Unable to apply snow to a 3D model primitive.', error)
        }
    }

    /** Release a tile shader or stop listening to a removed nested collection. */
    detachPrimitive = primitive => {
        if (watchedCollections.has(primitive)) {
            unwatchCollection(primitive)
            return
        }

        const filter = tileFilters.get(primitive)
        if (!filter) {
            return
        }
        tileFilters.delete(primitive)
        filter.destroy()
    }

    /** Apply current settings to all shader-capable primitives in the scene tree. */
    const attachExistingPrimitives = () => watchCollection(primitiveCollection)

    /** Attach snow to terrain and model surfaces before scene entities are rendered. */
    const enable = () => {
        if (globeFilter) {
            return
        }
        globeFilter = createSnowFilter({Cesium, scene, origin, options: settings})
        globeFilter.enable()
        attachExistingPrimitives()
    }

    /** Restore globe and tile resources owned by this scene's snow filters. */
    const disable = () => {
        tileFilters.forEach(filter => filter.destroy())
        tileFilters.clear()
        globeFilter?.destroy()
        globeFilter = null
        requestRender(scene)
    }

    watchCollection(primitiveCollection)

    return {
        /** Update the application snow state and refresh active shader uniforms. */
        setSettings(nextSettings) {
            if (destroyed) {
                return false
            }

            const next = {
                enabled: nextSettings?.enabled === true,
                ...normalizeSnowOptions(nextSettings),
            }
            const wasEnabled = settings.enabled
            settings = next

            if (!wasEnabled && next.enabled) {
                enable()
            }
            else if (wasEnabled && !next.enabled) {
                disable()
            }
            else if (next.enabled) {
                globeFilter?.update(next)
                tileFilters.forEach(filter => filter.update(next))
            }
            return true
        },
        /** Remove scene listeners and restore every filter-owned resource. */
        destroy() {
            if (destroyed) {
                return
            }
            Array.from(watchedCollections.keys()).forEach(unwatchCollection)
            disable()
            destroyed = true
        },
    }
}
