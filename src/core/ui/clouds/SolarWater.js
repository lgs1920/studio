/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: SolarWater.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-31
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {cloudDensityShader, solarDiskShader} from './CloudShader'

/** Match the disk shader's smooth angular falloff. */
const diskFalloff = (angle, limit) => {
    const t = Math.min(1, Math.abs(angle) / limit)
    return 1 - t * t * (3 - 2 * t)
}

const shadowRows = Array.from({length: 9}, (_, i) => 'waterShadow' + i)
const layerKeys = Array.from({length: 6}, (_, i) => ['a', 'b', 'c'].map(key => 'waterLayer' + key + i))

/** Track standalone water materials so snow never restores a retired renderer. */
const standalone = new WeakSet()

/** Keep external materials available for restoration when snow releases the globe. */
export const beforeSnow = material => standalone.has(material) ? undefined : material

/** Supply solar reflection controls to standalone and snow globe materials. */
export const waterUniforms = () => ({
    reflectionSun: {x: 0, y: 0, z: 1},
    reflectionPower: 0,
    reflectionBrilliance: 0,
    reflectionWarmth: 0,
    reflectionEvening: 0,
    reflectionTime: 0,
    waterBrightness: 1,
    ...Object.fromEntries(shadowRows.map(key => [key, {x: 1, y: 1, z: 1}])),
    u_noise: 'czm_defaultImage',
    u_time: 0,
    ...Object.fromEntries(layerKeys.flat().map(key => [key, {x: 0, y: 0, z: 0, w: 0}])),
})

/** Add a directional solar reflection over Cesium's native animated water surface. */
export const waterShader = `
uniform float reflectionPower;
uniform float reflectionBrilliance;
uniform float reflectionWarmth;
uniform float reflectionEvening;
uniform float reflectionTime;
uniform float waterBrightness;
uniform vec3 reflectionSun;
${solarDiskShader}
${shadowRows.map(key => 'uniform vec3 ' + key + ';').join('\n')}

// Interpolate the terrain visibility sampled along and across the reflected solar path.
float waterShadowAt(vec3 eye, vec3 sun, vec3 up, float dip) {
    vec3 side = cross(up, sun);
    if (dot(side, side) < 0.000001) return 1.0;
    side = normalize(side);
    float elevation = asin(clamp(dot(up, sun), -1.0, 1.0));
    float depression = asin(clamp(dot(eye, up), -1.0, 1.0));
    float start = max(dip, elevation - 0.18);
    float span = max(0.001, min(1.570796, max(start, elevation) + 0.24) - start);
    float row = clamp((depression - start) / span, 0.0, 1.0) * 8.0;
    vec3 samples[9] = vec3[9](${shadowRows.join(', ')});
    int index = min(7, int(row));
    vec3 light = mix(samples[index], samples[index + 1], row - float(index));
    float x = clamp(-dot(eye, side) / 0.025, -1.0, 1.0);
    return mix(light.y, x < 0.0 ? light.x : light.z, abs(x));
}
uniform sampler2D u_noise;
uniform float u_time;
${layerKeys.flat().map(key => 'uniform vec4 ' + key + ';').join('\n')}
${cloudDensityShader}

// Integrate only the cloud shells crossed by light reaching this patch of water.
float waterTransmission(vec3 origin, vec3 sun) {
    vec4 layers[6] = vec4[6](${layerKeys.map(keys => keys[0]).join(', ')});
    vec4 flow[6] = vec4[6](${layerKeys.map(keys => keys[1]).join(', ')});
    vec4 forms[6] = vec4[6](${layerKeys.map(keys => keys[2]).join(', ')});
    float tau = 0.0;
    for (int i = 0; i < 6; ++i) {
        vec4 layer = layers[i];
        if (forms[i].w < 0.5) continue;
        float pad = cloudEnvelopePadding(layer.y);
        float start = max(0.0, shellHit(origin, sun, max(0.0, layer.x - pad)).y);
        float endDistance = shellHit(origin, sun, layer.x + layer.y + pad).y;
        float ds = max(0.0, endDistance - start) / 5.0;
        for (int j = 0; j < 5; ++j) {
            vec3 p = origin + sun * (start + (float(j) + 0.5) * ds);
            tau += layerDensity(p, altitude(p), upAt(p), ds * 0.22, layer, flow[i], forms[i]) * VIEW_SIGMA * ds;
            if (tau > 5.0) return 0.0;
        }
    }
    return exp(-tau);
}

// Smooth random wavelets in angular coordinates, independent of terrain tessellation.
float waterHash(vec2 cell) {
    vec3 q = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float waterNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(waterHash(cell), waterHash(cell + vec2(1.0, 0.0)), f.x),
               mix(waterHash(cell + vec2(0.0, 1.0)), waterHash(cell + 1.0), f.x), f.y);
}

czm_material solarWater(czm_materialInput terrain, czm_material base) {
#ifdef HAS_WATER_MASK
    if (reflectionPower > 0.0 && terrain.waterMask > 0.0) {
        // The ellipsoid provides a continuous vertical even on heightmaps without vertex normals.
        vec3 world = (czm_inverseView * vec4(-terrain.positionToEyeEC, 1.0)).xyz;
        vec3 up = normalize(world * vec3(1.0, 1.0, 1.0067395));
        vec3 eye = normalize(czm_inverseViewRotation * terrain.positionToEyeEC);
        vec3 sun = normalize(reflectionSun);
        // Keep the selected sunrise or sunset reflection on its local side of the globe.
        vec3 localEast = vec3(-world.y, world.x, 0.0);
        localEast = length(localEast) > 0.01 ? normalize(localEast) : vec3(0.0, 1.0, 0.0);
        float eastwardSun = dot(sun, localEast);
        float selectedSolarPhase = mix(eastwardSun, -eastwardSun, reflectionEvening);
        float localSolarPhase = smoothstep(-0.05, 0.2, selectedSolarPhase);
        float elevation = dot(up, sun);
        vec3 mirrorRay = reflect(-eye, up);
        // Resolve the mirror error along and across the local solar meridian.
        // The tangent basis remains defined even with the Sun at the zenith.
        vec3 side = cross(up, sun);
        float horizontal = length(side);
        if (horizontal < 0.0001) {
            side = cross(up, abs(up.z) < 0.9 ? vec3(0,0,1) : vec3(1,0,0));
        }
        side = normalize(side);
        float lateral = dot(mirrorRay, side);
        // Measure the exposed circular segment from the upper limb at the camera horizon.
        vec3 camera = czm_viewerPositionWC;
        vec3 axes = vec3(1.0, 1.0, 6356752.314245 / 6378137.0);
        vec3 cameraUp = normalize(camera / (axes * axes));
        vec3 q = camera / 6378137.0 / axes;
        float heightRatio = max(0.0, (length(q) - 1.0) / max(length(q / axes), 0.00001));
        float dip = acos(1.0 / (1.0 + heightRatio));
        float apparent = asin(clamp(dot(cameraUp, sun), -1.0, 1.0)) + dip;
        vec3 shape = solarDiskShape(apparent, reflectionEvening);
        float radiusY = shape.x / sqrt(1.0 + shape.y * shape.y);
        float upperLimb = apparent + radiusY;
        float cut = clamp(1.0 - upperLimb / radiusY, -1.0, 1.0);
        float area = (acos(cut) - cut * sqrt(max(0.0, 1.0 - cut * cut))) / 3.14159265;
        // Preserve the last glints until the upper limb disappears. Apply exposure only once.
        float limbLight = 0.42 * sqrt(max(area, 0.0)) + 0.58 * area * area;
        // A low observer sees the bright limb reflected by grazing facets even
        // when the disk center is below the horizontal plane of nearby water.
        float exposedHeight = clamp(upperLimb, 0.0, 2.0 * radiusY);
        float lift = max(0.0, 0.5 * exposedHeight - elevation);
        vec3 incident = normalize(sun + up * lift);
        float vertical = dot(mirrorRay, cross(incident, side));
        // Use the same apparent horizon as the disk. Below it, only the exposed limb contributes.
        float riseDegrees = degrees(max(0.0, apparent));
        float brilliance = 0.06 + 0.94 * exp2(-riseDegrees / 10.0);
        float contrast = 1.0 / (0.4 + 0.6 * max(0.0, waterBrightness));
        float visibleSun = limbLight * contrast * brilliance * localSolarPhase;
        float facing = smoothstep(0.90, 0.995, dot(mirrorRay, incident));

        // Convert a pixel to radians and then to a footprint on the water.
        float pixel = 2.0 * abs(czm_inverseProjection[1][1]) / max(czm_viewport.w, 1.0);
        float range = length(terrain.positionToEyeEC);
        float incidence = max(0.015, dot(eye, up));
        float footprint = range * pixel / incidence;
        float low = exp2(-riseDegrees / 5.0);
        float zoom = clamp(abs(czm_inverseProjection[1][1]) / 0.48, 0.15, 1.0);
        float spread = sqrt(zoom);
        float distant = smoothstep(0.12, 0.8, footprint);
        float detail = sqrt(clamp(area, 0.0, 1.0));
        float width = mix(0.0085, 0.0065, low) * spread * mix(0.72, 1.0, detail);
        float reach = max(pixel, mix(0.009, 0.155, low) * spread);
        float along = vertical / reach;
        // Match the sky disk in the camera's angular frame at the depressed horizon.
        float depression = asin(clamp(dot(eye, cameraUp), -1.0, 1.0)) - dip;
        float horizon = 1.0 - smoothstep(shape.x, 6.0 * shape.x, depression);
        vec3 cameraSide = cross(cameraUp, sun);
        float diskOffset = dot(-eye, cameraSide) / max(length(cameraSide), 0.00001);
        lateral = mix(lateral, diskOffset, horizon);
        // Blend back into the wave-driven spread toward the foreground.
        width *= mix(1.0, clamp(1.0 + 0.32 * along, 0.55, 1.32), horizontal);
        width = max(1.25 * pixel, width * mix(1.0, 0.82, distant));
        width = mix(width, shape.x, horizon);
        float nearFade = smoothstep(0.0, 1.0, along) * (1.0 - low) * horizontal;
        float path = facing * exp(-along * along) * (1.0 - 0.85 * nearFade);
        if (visibleSun <= 0.0 || path < 0.001 || abs(lateral) > width * 10.0) return base;
        float ridgeTransmission = waterShadowAt(eye, sun, cameraUp, dip);
        if (ridgeTransmission < 0.001) return base;
        visibleSun *= ridgeTransmission * waterTransmission(world, incident);

        // Filter each wavelength before it falls below two samples per cycle.
        // Cross the wave trains slightly so their crests do not line up in a grid.
        vec3 delta = -(czm_inverseViewRotation * terrain.positionToEyeEC);
        vec2 uv = vec2(dot(delta, side), dot(delta, cross(side, up)));
        float t = reflectionTime;
        float longWave = waterNoise(vec2(uv.x * 0.024, uv.y * 0.092 + uv.x * 0.013)
            + vec2(0.04, -0.22) * t) - 0.5;
        longWave *= 1.0 - smoothstep(1.6, 5.2, footprint);
        float swell = waterNoise(vec2(uv.x * 0.14, uv.y * 0.52 - uv.x * 0.07)
            + vec2(-0.09, 0.42) * t + longWave) - 0.5;
        swell *= 1.0 - smoothstep(0.28, 0.94, footprint);
        float ripple = waterNoise(vec2(uv.x * 0.62, uv.y * 2.4 + uv.x * 0.31)
            + vec2(0.16, -0.83) * t + swell) - 0.5;
        ripple *= 1.0 - smoothstep(0.06, 0.20, footprint);
        float roughness = 0.45 * longWave + 0.72 * swell + ripple;
        float crest = smoothstep(0.02, 0.48, roughness);
        // A Gaussian half-maximum radius matches the solar limb without a hard outline.
        // Integrate unresolved highlights into a dimmer continuous sheen.
        float sigma = sqrt(width * width + 0.1155 * pixel * pixel);
        float offset = (lateral + width * roughness * 0.26 * detail) / sigma;
        float streak = path * exp(-0.693147 * offset * offset) * width / sigma;
        float halo = path * exp(-0.32 * offset * offset) * (1.0 - horizon);
        float sheen = mix(0.24, 0.68, smoothstep(0.3, 5.2, footprint));
        vec3 tint = mix(vec3(1.0, 0.48, 0.24), vec3(1.0, 0.29, 0.045), reflectionEvening);
        tint = mix(vec3(0.88, 0.84, 0.78), tint, reflectionWarmth);
        float distantCore = horizon * distant * exp(-offset * offset);
        float sparkle = (sheen + 2.45 * crest) * (1.0 + 0.22 * distantCore);
        sparkle *= 1.0 + reflectionBrilliance * low * (0.65 + 0.55 * crest);
        base.diffuse = mix(base.diffuse, tint, 0.85 + 0.15 * swell);
        base.diffuse += vec3(1.65, 1.14, 0.39) * sparkle;
        base.alpha = terrain.waterMask * min(1.0, visibleSun) * reflectionPower
            * (0.12 * halo + streak * (0.72 + 0.16 * crest));
    }
#endif
    return base;
}
`

/** Coordinate directional solar reflection and waves on Cesium's water mask. */
export const createSolarWater = Cesium => {
    let owned
    let active
    let globe
    let originalWaterEffect
    let speed = 0
    let time = 0

    /** Restore the native water setting when the solar effect releases a globe. */
    const release = target => {
        if (target && originalWaterEffect !== undefined) target.showWaterEffect = originalWaterEffect
        if (active) active.uniforms.reflectionPower = 0
        if (owned && target?.material === owned) target.material = undefined
        active = undefined
        globe = undefined
        originalWaterEffect = undefined
        speed = 0
    }

    /** Refresh solar reflection and wave motion for the current terrain provider. */
    const update = (target, state, enabled, motionEnabled = enabled, sun) => {
        if (globe !== target) {
            release(globe)
            globe = target
            originalWaterEffect = target?.showWaterEffect
        }

        const mode = state.sunEffectMode
        const hasWaterMask = target?.terrainProvider?.hasWaterMask === true
        const power = state[mode + 'Water'] * state[mode + 'Intensity']
        const solarActive = enabled && state.lightEffectEnabled && state.daylightEnabled
            && hasWaterMask && power > 0
        const waterMotionActive = motionEnabled && hasWaterMask

        speed = waterMotionActive ? state[mode + 'WaveSpeed'] : 0
        if (target && originalWaterEffect !== undefined) {
            target.showWaterEffect = waterMotionActive ? speed > 0 : originalWaterEffect
        }
        if (!solarActive) {
            if (active) active.uniforms.reflectionPower = 0
            active = undefined
            if (owned && target?.material === owned) target.material = undefined
            return
        }

        if (!target.material) {
            owned ??= new Cesium.Material({
                fabric: {
                    uniforms: waterUniforms(),
                    source: waterShader + `
                        czm_material czm_getMaterial(czm_materialInput terrain) {
                            czm_material base = czm_getDefaultMaterial(terrain);
                            base.alpha = 0.0;
                            return solarWater(terrain, base);
                        }
                    `,
                },
                translucent: false,
            })
            standalone.add(owned)
            target.material = owned
        }
        if (active && active !== target.material) active.uniforms.reflectionPower = 0
        active = target.material.uniforms?.reflectionPower !== undefined ? target.material : undefined
        if (!active) {
            return
        }

        Object.assign(active.uniforms, {
            reflectionSun: sun ?? active.uniforms.reflectionSun,
            reflectionPower: power,
            reflectionBrilliance: mode === 'sunset' ? state.sunsetBrilliance ?? 0 : 0,
            reflectionEvening: mode === 'sunset' ? 1 : 0,
            reflectionWarmth: state[mode + 'Warmth'],
            reflectionTime: time,
        })
    }

    let lastProbe = -Infinity
    let previousSun
    let previousOrigin
    let previousProvider
    const shadows = shadowRows.map(() => ({x: 1, y: 1, z: 1}))

    /** Probe sunlight from sea level along the reflection, so islands cast local shadows. */
    const ridgeLight = (scene, sun, evening) => {
        const {Cartesian3: V, Ray, IntersectionTests} = Cesium
        const {globe: surface, camera} = scene
        const origin = camera.positionWC
        const now = performance.now()
        if (previousSun === sun && previousProvider === surface.terrainProvider) {
            if (now - lastProbe < 120) return
            if (V.equals(origin, previousOrigin) && surface.tilesLoaded && now - lastProbe < 1000) return
        }
        previousProvider = surface.terrainProvider
        previousSun = sun
        previousOrigin = V.clone(origin, previousOrigin)
        lastProbe = now
        const ellipsoid = surface.ellipsoid
        const up = ellipsoid.geodeticSurfaceNormal(origin, new V())
        const dip = Math.acos(6378137 / (6378137 + Math.max(0, camera.positionCartographic.height)))
        const elevation = Math.asin(Math.min(1, Math.max(-1, V.dot(up, sun))))
        const side = V.cross(up, sun, new V())
        for (const row of shadows) row.x = row.y = row.z = 1
        if (elevation + dip < -0.01 || V.magnitudeSquared(side) < 1e-6) return
        V.normalize(side, side)
        const forward = V.cross(side, up, new V())
        const vertical = V.cross(sun, side, new V())
        const proximity = diskFalloff(elevation + dip, Cesium.Math.toRadians(12))
        const radius = Cesium.Math.toRadians(0.2666 * (1 + proximity * (evening ? 0.8 : 0.5)))
        const flattening = 0.55 * diskFalloff(elevation + dip, Cesium.Math.toRadians(2))
        const radiusY = radius / Math.hypot(1, flattening)
        const exposedHeight = Math.min(2 * radiusY, Math.max(0, elevation + dip + radiusY))
        const start = Math.max(dip, elevation - 0.18)
        const end = Math.min(Math.PI / 2, Math.max(start, elevation) + 0.24)
        const view = new Ray(origin, sun)
        const light = new Ray()
        const scratch = new V()
        const keys = ['x', 'y', 'z']
        for (let i = 0; i < shadows.length; i++) {
            const angle = Math.min(end, start + 0.00008 + (end - start) * i / (shadows.length - 1))
            for (let j = 0; j < keys.length; j++) {
                const dir = view.direction
                V.multiplyByScalar(forward, Math.cos(angle), dir)
                V.subtract(dir, V.multiplyByScalar(up, Math.sin(angle), scratch), dir)
                V.add(dir, V.multiplyByScalar(side, (j - 1) * 0.025, scratch), dir)
                V.normalize(dir, dir)
                const hit = IntersectionTests.rayEllipsoid(view, ellipsoid)
                if (!hit) continue
                Ray.getPoint(view, hit.start, light.origin)
                // Lift the ray just above the sea mesh to avoid self-intersections.
                const localUp = ellipsoid.geodeticSurfaceNormal(light.origin, new V())
                V.add(light.origin, V.multiplyByScalar(localUp, 1.5, scratch), light.origin)
                let clear = 0
                let visible = 0
                // Distribute probes over the remaining segment, even for a thin crescent.
                const localElevation = V.dot(localUp, sun)
                // The shader already accounts for the horizon. Probe the exposed
                // segment above the water tangent so only actual ridges block it.
                const lower = Math.max(0, localElevation - exposedHeight / 2) - localElevation
                for (const fraction of [0.16, 0.5, 0.84]) {
                    const rise = lower + exposedHeight * fraction
                    V.multiplyByScalar(vertical, rise, light.direction)
                    V.normalize(V.add(light.direction, sun, light.direction), light.direction)
                    if (V.dot(light.direction, localUp) <= 0) continue
                    visible++
                    if (!surface.pick(light, scene)) clear++
                }
                shadows[i][keys[j]] = visible ? clear / visible : 0
            }
        }
    }

    /** Share the active cloud atlas, wind time and terrain visibility with the water material. */
    const illuminate = (noise, layers, cloudTime, scene) => {
        if (!active) return
        const uniforms = active.uniforms
        uniforms.u_noise = noise
        uniforms.u_time = cloudTime
        const imagery = scene.globe.imageryLayers
        uniforms.waterBrightness = imagery?.length ? imagery.get(0).brightness ?? 1 : 1
        ridgeLight(scene, uniforms.reflectionSun, uniforms.reflectionEvening)
        shadowRows.forEach((key, index) => {
            uniforms[key] = shadows[index]
        })
        layerKeys.forEach((keys, i) => keys.forEach((key, j) => {
            uniforms[key] = layers[i][j]
        }))
    }

    /** Advance highlights in seconds independently of the cloud clock. */
    const advance = (seconds = 0) => {
        time += seconds * speed * 3
        if (active) active.uniforms.reflectionTime = time
        return speed
    }

    /** Restore only state owned by this renderer. */
    const destroy = target => {
        release(target === undefined ? globe : target)
        owned?.destroy()
        owned = undefined
    }

    return {update, advance, illuminate, destroy}
}
