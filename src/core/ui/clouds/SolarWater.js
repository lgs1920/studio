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
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Track standalone water materials so snow never restores a retired renderer. */
const standalone = new WeakSet()

/** Keep external materials available for restoration when snow releases the globe. */
export const beforeSnow = material => standalone.has(material) ? undefined : material

/** Supply the same water uniforms to standalone and snow globe materials. */
export const waterUniforms = () => ({
    reflectionSun: {x: 0, y: 0, z: 1},
    reflectionPower: 0,
    reflectionWarmth: 0,
    reflectionEvening: 0,
    reflectionTime: 0,
})

/** Shade only pixels identified as water by the current terrain tile. */
export const waterShader = `
uniform vec3 reflectionSun;
uniform float reflectionPower;
uniform float reflectionWarmth;
uniform float reflectionEvening;
uniform float reflectionTime;

czm_material solarWater(czm_materialInput terrain, czm_material base) {
#ifdef HAS_WATER_MASK
    if (reflectionPower > 0.0 && terrain.waterMask > 0.0) {
        vec3 world = (czm_inverseView * vec4(-terrain.positionToEyeEC, 1.0)).xyz;
        vec3 up = normalize(world * vec3(1.0, 1.0, 1.0067395));
        vec3 eye = normalize(czm_inverseViewRotation * terrain.positionToEyeEC);
        float elevation = dot(up, reflectionSun);
        float grazing = 1.0 - clamp(dot(eye, up), 0.0, 1.0);
        float twilight = smoothstep(-0.2, -0.035, elevation) * (1.0 - smoothstep(0.09, 0.38, elevation));
        // Broaden the specular path along the viewing direction at grazing angles.
        vec3 mirrorRay = reflect(-eye, up);
        float lateral = dot(mirrorRay, cross(up, reflectionSun));
        float vertical = dot(mirrorRay - reflectionSun, up);
        float alignment = smoothstep(0.65, 0.98, dot(mirrorRay, reflectionSun));
        float streak = exp(-lateral * lateral * 480.0 - vertical * vertical * 22.0)
          * alignment * smoothstep(-0.012, 0.018, elevation);
        float ripple = sin(dot(world, vec3(0.027, 0.039, 0.061)) + reflectionTime * 1.6)
          * sin(dot(world, vec3(-0.036, 0.017, 0.046)) - reflectionTime);
        vec3 dawnTint = mix(vec3(1.0, 0.55, 0.48), vec3(1.0, 0.84, 0.46), smoothstep(-0.02, 0.09, elevation));
        vec3 tint = mix(dawnTint, vec3(1.0, 0.38, 0.09), reflectionEvening);
        vec3 sky = mix(vec3(0.24, 0.42, 0.65), tint, reflectionWarmth * (0.32 + 0.68 * alignment));
        float glint = streak * (0.7 + 0.3 * ripple);
        // Break the sunset path into bright crests and dark troughs, fading subpixel waves.
        float phase = dot(world, vec3(0.084, -0.21, 0.16)) + ripple * 2.8 + reflectionTime;
        float detail = 1.0 - smoothstep(8.0, 65.0, length(terrain.positionToEyeEC) * 0.001);
        float crest = smoothstep(-0.4, 0.65, ripple + 0.55 * sin(phase));
        float glitter = mix(0.55, 0.12 + 0.88 * crest, detail);
        glint = mix(glint, streak * glitter, mix(0.55, 1.0, reflectionEvening));
        sky = mix(sky, vec3(0.055, 0.085, 0.19), reflectionEvening * (0.68 - 0.36 * alignment));
        base.diffuse = mix(sky, mix(vec3(1.0), tint, reflectionWarmth * 0.6) * 1.6, glint);
        base.alpha = terrain.waterMask * reflectionPower * twilight * min(1.0, 0.28 * grazing + glint);
    }
#endif
    return base;
}
`

/** Coordinate the globe slot with the snow filter and leave unrelated materials alone. */
export const createSolarWater = Cesium => {
    let owned
    let active

    /** Release the current target without overwriting a replacement material. */
    const clear = globe => {
        if (active) active.uniforms.reflectionPower = 0
        if (owned && globe?.material === owned) globe.material = undefined
        active = undefined
    }

    /** Refresh the active globe material after a light, terrain or snow change. */
    const update = (globe, state, sun, time, enabled) => {
        const mode = state.sunEffectMode
        const power = state[mode + 'Water'] * state[mode + 'Intensity']
        if (!enabled || !state.lightEffectEnabled || !state.daylightEnabled || !power
            || !globe?.terrainProvider?.hasWaterMask) {
            clear(globe)
            return
        }

        if (!globe.material) {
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
            globe.material = owned
        }
        if (active && active !== globe.material) active.uniforms.reflectionPower = 0
        active = globe.material.uniforms?.reflectionSun ? globe.material : undefined
        if (active) {
            Object.assign(active.uniforms, {
                reflectionPower: power,
                reflectionSun: sun,
                reflectionEvening: mode === 'sunset' ? 1 : 0,
                reflectionWarmth: state[mode + 'Warmth'],
                reflectionTime: time,
            })
        }
    }

    /** Free only the material created by this renderer. */
    const destroy = globe => {
        clear(globe)
        owned?.destroy()
        owned = undefined
    }

    return {update, destroy}
}
