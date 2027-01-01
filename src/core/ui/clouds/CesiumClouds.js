/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CesiumClouds.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {createSolarWater} from './SolarWater'
import { CLOUD_NOISE_ATLAS_SIZE, createCloudNoiseCanvas } from './CloudNoise'
import { createCloudAnimationScheduler } from './CloudAnimationScheduler'
import { packCloudLayer, volumeShader, compositeShader } from './CloudShader'
import {
    CLOUD_AURORA_COLOR_MODES, CLOUD_ENVELOPE_MIN_PADDING, CLOUD_ENVELOPE_PADDING_RATIO,
    CLOUD_MOON_PHASE_ILLUMINATION, CLOUD_QUALITY,
    CLOUD_RENDER_BUDGET, SOLAR_FIELDS, CLOUD_SUN_EFFECT_MODES, CLOUD_SUNSET_MIX_COLORS, CLOUD_SUNSET_TONES,
    MAX_ACTIVE_CLOUD_LAYERS, cloneCloudState, resolveCloudSceneBrightness,
    makeCloudScene, normalizeCloudState,
} from './CloudState'

const EARTH_SEMI_MAJOR_AXIS = 6378137
let cloudInstanceId = 0

/** Resolve lunar position, phase, and apparent radius for one Cesium clock time. */
const getMoonLighting = (Cesium, time) => {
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
    const phase = Math.max(0, Math.min(1, (1 + Cesium.Cartesian3.dot(moonToSun, moonToEarth)) / 2))
    const distance = Cesium.Cartesian3.magnitude(moonPositionInertial)

    return {
        position: moonPosition,
        phase,
        angularRadius: Math.asin(Cesium.Ellipsoid.MOON.maximumRadius / distance),
    }
}

/** Return the vertical padding used to extend one cloud layer into a soft envelope. */
const getCloudEnvelopePadding = thickness => Math.max(
    CLOUD_ENVELOPE_MIN_PADDING,
    thickness * CLOUD_ENVELOPE_PADDING_RATIO,
)

/** Calculate a fixed world-space celestial direction from local north and elevation. */
export const cloudSunDirectionAt = (Cesium, longitude, latitude, azimuth, elevation) => {
    const origin = Cesium.Cartesian3.fromDegrees(longitude, latitude, 0)
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(origin)
    const azimuthRadians = Cesium.Math.toRadians(azimuth)
    const elevationRadians = Cesium.Math.toRadians(elevation)
    const localDirection = new Cesium.Cartesian3(
        Math.sin(azimuthRadians) * Math.cos(elevationRadians),
        Math.cos(azimuthRadians) * Math.cos(elevationRadians),
        Math.sin(elevationRadians),
    )
    const worldDirection = Cesium.Matrix4.multiplyByPointAsVector(frame, localDirection, new Cesium.Cartesian3())
    return Cesium.Cartesian3.normalize(worldDirection, worldDirection)
}

/** Align terrain shadows with the rendered sun and restore the scene light on release. */
export const createSolarLight = Cesium => {
    let light
    let previous

    return (scene, sun) => {
        if (!sun) {
            if (light && scene.light === light) scene.light = previous
            light = undefined
            previous = undefined
            return
        }
        if (!light) {
            previous = scene.light
            light = new Cesium.DirectionalLight({
                direction: Cesium.Cartesian3.negate(sun, new Cesium.Cartesian3()),
                color: previous?.color,
                intensity: previous?.intensity,
            })
            scene.light = light
        } else {
            Cesium.Cartesian3.negate(sun, light.direction)
        }
    }
}

/** Add and manage procedural, georeferenced cloud volumes in a Cesium 3D Viewer. */
export class CesiumClouds {
    #Cesium
    #viewer
    #id
    #state
    #anchor
    #originalSunVisibility
    #originalMoon
    #originalMoonVisibility
    #createdMoon = null
    #time = 0
    #lastTime
    #camera
    #rotation
    #sun
    #moonPosition = null
    #moonDirection
    #manualMoonDirection = null
    #moonTime = null
    #moonPhase = 0
    #moonAngularRadius = 0
    #moonAvailable = false
    #water
    #solarLight
    #sunsetColor
    #sunsetRose
    #sunsetOrange
    #sunsetYellowOrange
    #sunsetDarkOrange
    #packedLayers
    #minimumBase = 0
    #maximumTop = 0
    #volumeScale = 0
    #noise
    #worker
    #animationScheduler
    #destroyed = false
    #stage
    #removeUpdate

    /** Create the cloud post-process pipeline for the supplied Viewer. */
    constructor(Cesium, viewer, options = {}) {
        if (!Cesium || !viewer?.scene?.postProcessStages) {
            throw new Error('Cesium and a Viewer are required to render cloud volumes.')
        }

        this.#Cesium = Cesium
        this.#viewer = viewer
        this.#water = createSolarWater(Cesium)
        this.#solarLight = createSolarLight(Cesium)
        this.#id = `studioClouds${++cloudInstanceId}`
        this.#state = normalizeCloudState(options.state || makeCloudScene())
        this.#anchor = Array.isArray(options.sunAnchor) ? options.sunAnchor : [5.85, 45.25]
        this.#originalSunVisibility = viewer.scene.sun?.show
        this.#originalMoon = viewer.scene.moon
        this.#originalMoonVisibility = this.#originalMoon?.show
        this.#lastTime = performance.now()
        this.#camera = new Cesium.Cartesian3()
        this.#rotation = new Cesium.Matrix3()
        this.#sun = new Cesium.Cartesian3()
        this.#moonDirection = new Cesium.Cartesian3()
        this.#sunsetColor = new Cesium.Cartesian3()
        this.#sunsetRose = new Cesium.Cartesian3(...CLOUD_SUNSET_MIX_COLORS.rose)
        this.#sunsetOrange = new Cesium.Cartesian3(...CLOUD_SUNSET_MIX_COLORS.orange)
        this.#sunsetYellowOrange = new Cesium.Cartesian3(...CLOUD_SUNSET_MIX_COLORS.yellowOrange)
        this.#sunsetDarkOrange = new Cesium.Cartesian3(...CLOUD_SUNSET_MIX_COLORS.darkOrange)
        this.#animationScheduler = createCloudAnimationScheduler(viewer.scene)
        this.#refresh()
        this.#syncNativeMoonVisibility()
        const worker = new Worker(new URL('./CloudNoise.worker.js', import.meta.url), {type: 'module'})
        this.#worker = worker
        /** Upload the complete texture once, after the map is visible. */
        const install = event => {
            worker.terminate()
            if (this.#destroyed || viewer.isDestroyed?.() || this.#noise) return
            const size = CLOUD_NOISE_ATLAS_SIZE
            // Fall back to the base atlas if the worker cannot bake cellular detail.
            this.#noise = event.type === 'message'
                ? createCloudNoiseCanvas({width: size, height: size, data: new Uint8ClampedArray(event.data)})
                : createCloudNoiseCanvas()
            this.#build()
            this.#removeUpdate = viewer.scene.preUpdate.addEventListener(() => this.#tick())
            viewer.scene.requestRender()
        }
        worker.addEventListener('message', install, {once: true})
        worker.addEventListener('error', install, {once: true})
        worker.addEventListener('messageerror', install, {once: true})
        worker.postMessage(null)
    }

    /** Recompute the packed cloud layers and the active altitude interval. */
    #refresh = () => {
        const Cesium = this.#Cesium
        const activeLayers = this.#state.layers
            .filter(layer => layer.enabled && layer.coverage > 0 && layer.density > 0)
            .slice(0, MAX_ACTIVE_CLOUD_LAYERS)

        this.#sun = cloudSunDirectionAt(
            Cesium,
            this.#anchor[0],
            this.#anchor[1],
            this.#state.sunAzimuth,
            this.#state.sunElevation,
        )
        this.#manualMoonDirection = this.#state.moonPositionMode === 'manual'
            ? cloudSunDirectionAt(
                Cesium,
                this.#anchor[0],
                this.#anchor[1],
                this.#state.moonAzimuth,
                this.#state.moonElevation,
            )
            : null
        this.#refreshMoon()
        this.#sunsetColor = new Cesium.Cartesian3(...CLOUD_SUNSET_TONES[this.#state.sunsetTone].color)
        this.#packedLayers = Array.from(
            {length: MAX_ACTIVE_CLOUD_LAYERS},
            (_, index) => packCloudLayer(Cesium, activeLayers[index]),
        )
        this.#minimumBase = activeLayers.length
            ? Math.max(0, Math.min(...activeLayers.map(layer => layer.base - getCloudEnvelopePadding(layer.thickness))))
            : 0
        this.#maximumTop = activeLayers.length
            ? Math.max(...activeLayers.map(layer => layer.base + layer.thickness + getCloudEnvelopePadding(layer.thickness)))
            : 0
    }

    /** Refresh lunar uniforms when the Cesium clock advances or seeks. */
    #refreshMoon = () => {
        const Cesium = this.#Cesium
        const time = this.#viewer.clock?.currentTime ?? Cesium.JulianDate.now()
        if (this.#moonTime && Cesium.JulianDate.equals(this.#moonTime, time)) {
            return false
        }

        this.#moonTime = Cesium.JulianDate.clone(time, this.#moonTime ?? new Cesium.JulianDate())
        const moon = getMoonLighting(Cesium, time)
        this.#moonAvailable = Boolean(moon)
        this.#moonPosition = moon?.position ?? null
        this.#moonPhase = moon?.phase ?? 0
        this.#moonAngularRadius = moon?.angularRadius ?? 0
        return true
    }

    /** Return a viewport-aware quality profile within the fixed cloud workload budget. */
    #getRenderQuality = () => {
        const quality = CLOUD_QUALITY[this.#state.quality]
        const canvas = this.#viewer.scene.canvas
        const drawingPixels = Math.max(1, canvas.width * canvas.height)
        const cameraHeight = Math.max(0, this.#viewer.camera.positionCartographic?.height ?? 0)
        const activeLayerCount = this.#state.layers.reduce(
            (count, layer) => count + (layer.enabled && layer.coverage > 0 && layer.density > 0 ? 1 : 0),
            0,
        )
        const pixelLimit = activeLayerCount > 4 ? 1250000 : 1400000
        const budgetScale = Math.sqrt(Math.min(pixelLimit, CLOUD_RENDER_BUDGET.maxVolumePixels) / drawingPixels)
        const maxDistance = Math.min(
            CLOUD_RENDER_BUDGET.maxDistance,
            Math.max(quality.maxDistance, 300000 + cameraHeight * 4),
        )

        return {
            scale: Math.min(quality.scale, budgetScale),
            steps: Math.min(quality.steps, CLOUD_RENDER_BUDGET.maxSteps),
            stepSize: Math.min(350, quality.stepSize),
            maxDistance,
            shadowSteps: Math.min(quality.shadowSteps, CLOUD_RENDER_BUDGET.maxShadowSteps),
        }
    }

    /** Build the two cloud render passes as one removable Cesium stage. */
    #build = () => {
        const Cesium = this.#Cesium
        const collection = this.#viewer.scene.postProcessStages
        const quality = this.#getRenderQuality()
        if (this.#stage) {
            collection.remove(this.#stage)
        }

        const volume = new Cesium.PostProcessStage({
            name: `${this.#id}_volume`,
            fragmentShader: volumeShader,
            textureScale: quality.scale,
            uniforms: this.#uniforms(),
        })
        const composite = new Cesium.PostProcessStage({
            name: `${this.#id}_composite`,
            fragmentShader: compositeShader,
            uniforms: {...this.#uniforms(), u_volume: volume.name},
        })

        this.#stage = collection.add(new Cesium.PostProcessStageComposite({
            name: `${this.#id}_pipeline`,
            stages: [volume, composite],
            inputPreviousStageTexture: false,
        }))
        this.#volumeScale = quality.scale
        this.#updateStageEnabled()
        this.#syncNativeSunVisibility()
        this.#syncNativeMoonVisibility()
    }

    /** Create callbacks for uniforms that change with the camera or cloud state. */
    #uniforms = () => {
        const Cesium = this.#Cesium

        /** Resolve the current bounded quality profile for the shader callbacks. */
        const getQuality = () => this.#getRenderQuality()

        return {
            u_noise: this.#noise,
            u_camera: () => Cesium.Cartesian3.divideByScalar(
                this.#viewer.camera.positionWC,
                EARTH_SEMI_MAJOR_AXIS,
                this.#camera,
            ),
            u_eyeToWorld: () => Cesium.Matrix4.getRotation(this.#viewer.camera.inverseViewMatrix, this.#rotation),
            u_sun: () => this.#sun,
            u_moonDirection: () => {
                if (this.#manualMoonDirection) {
                    return this.#manualMoonDirection
                }
                if (!this.#moonAvailable || !this.#moonPosition) {
                    return Cesium.Cartesian3.UNIT_Z
                }

                Cesium.Cartesian3.subtract(this.#moonPosition, this.#viewer.camera.positionWC, this.#moonDirection)
                return Cesium.Cartesian3.normalize(this.#moonDirection, this.#moonDirection)
            },
            u_moonPhase: () => this.#state.moonPhase === 'auto'
                ? this.#moonPhase
                : CLOUD_MOON_PHASE_ILLUMINATION[this.#state.moonPhase] ?? this.#moonPhase,
            u_moonIntensity: () => this.#state.lightEffectEnabled && this.#state.nightViewEnabled && this.#moonAvailable
                ? this.#state.moonIntensity
                : 0,
            u_moonAngularRadius: () => this.#moonAngularRadius,
            u_lightEffectEnabled: () => this.#state.lightEffectEnabled ? 1 : 0,
            u_lightBrightness: () => resolveCloudSceneBrightness(this.#state),
            u_daylightEffectEnabled: () => this.#state.lightEffectEnabled && this.#state.daylightEnabled ? 1 : 0,
            u_nightViewEnabled: () => this.#state.lightEffectEnabled && this.#state.nightViewEnabled ? 1 : 0,
            u_sunEffectMode: () => CLOUD_SUN_EFFECT_MODES[this.#state.sunEffectMode].shaderValue,
            ...Object.fromEntries(SOLAR_FIELDS.filter(field => !field.water).map(({suffix}) => [
                'u_solar' + suffix,
                () => this.#state[this.#state.sunEffectMode + suffix],
            ])),
            u_auroraIntensity: () => this.#state.lightEffectEnabled
                && this.#state.nightViewEnabled && this.#state.auroraEnabled
                ? this.#state.auroraIntensity
                : 0,
            u_auroraColorMode: () => CLOUD_AURORA_COLOR_MODES[this.#state.auroraColor].shaderValue,
            u_auroraLayerCount: () => this.#state.auroraLayerCount,
            u_sunsetColor: () => this.#sunsetColor,
            u_sunsetMix: () => CLOUD_SUNSET_TONES[this.#state.sunsetTone].mix ? 1 : 0,
            u_sunsetRose: () => this.#sunsetRose,
            u_sunsetOrange: () => this.#sunsetOrange,
            u_sunsetYellowOrange: () => this.#sunsetYellowOrange,
            u_sunsetDarkOrange: () => this.#sunsetDarkOrange,
            u_iridescence: () => this.#state.lightEffectEnabled && this.#state.daylightEnabled
                ? this.#state.iridescence
                : 0,
            u_time: () => this.#time,
            u_minBase: () => this.#minimumBase,
            u_maxTop: () => this.#maximumTop,
            u_maxDistance: () => getQuality().maxDistance,
            u_steps: () => getQuality().steps,
            u_stepSize: () => getQuality().stepSize,
            u_shadows: () => this.#state.shadows ? 1 : 0,
            u_shadowSteps: () => getQuality().shadowSteps,
            ...Object.fromEntries(
                Array.from({length: MAX_ACTIVE_CLOUD_LAYERS}, (_, index) => [
                    [`u_a${index}`, () => this.#packedLayers[index][0]],
                    [`u_b${index}`, () => this.#packedLayers[index][1]],
                    [`u_c${index}`, () => this.#packedLayers[index][2]],
                ]).flat(),
            ),
        }
    }

    /** Advance animation time and keep stage visibility aligned with the scene. */
    #tick = () => {
        const scene = this.#viewer.scene
        const now = performance.now()
        const deltaSeconds = Math.min(0.25, Math.max(0, (now - this.#lastTime) / 1000))
        this.#lastTime = now

        this.#refreshMoon()

        if (Math.abs(this.#getRenderQuality().scale - this.#volumeScale) > 0.002) {
            this.#build()
        }

        const movingClouds = this.#state.playing && this.#state.visible && this.#state.speed > 0
        if (movingClouds) this.#time += deltaSeconds * this.#state.speed
        this.#updateStageEnabled()
        const waterSpeed = this.#water.advance(deltaSeconds)
        const cloudAnimationActive = this.#stage?.enabled && movingClouds
        if (scene.requestRenderMode && (cloudAnimationActive || waterSpeed > 0)) {
            this.#animationScheduler.request(waterSpeed > 0 ? 40 : undefined)
        } else {
            this.#animationScheduler.cancel()
        }
        this.#syncNativeMoonVisibility()
    }

    /** Apply visibility and 3D-mode constraints to the cloud post-process stage. */
    #updateStageEnabled = () => {
        if (this.#stage) {
            this.#stage.enabled = this.#state.visible
                && this.#viewer.scene.mode === this.#Cesium.SceneMode.SCENE3D
            const daylight = this.#stage.enabled && this.#state.lightEffectEnabled && this.#state.daylightEnabled
            this.#solarLight(this.#viewer.scene, daylight ? this.#sun : undefined)
            this.#water.update(
                this.#viewer.scene.globe,
                this.#state,
                this.#stage.enabled,
                this.#viewer.scene.mode === this.#Cesium.SceneMode.SCENE3D,
                this.#sun,
            )
            this.#water.illuminate(this.#noise, this.#packedLayers, this.#time, this.#viewer.scene)
            if (!this.#stage.enabled && !this.#water.advance()) {
                this.#animationScheduler.cancel()
            }
        }
    }

    /** Keep Cesium's native Sun hidden only while the shader draws its configured Sun. */
    #syncNativeSunVisibility = () => {
        const sun = this.#viewer.scene.sun
        if (sun && typeof this.#originalSunVisibility === 'boolean') {
            sun.show = this.#state.lightEffectEnabled && this.#state.daylightEnabled && this.#stage?.enabled
                ? false
                : this.#originalSunVisibility
        }
    }

    /** Show the native Moon only while the custom lighting effect owns its intensity. */
    #syncNativeMoonVisibility = () => {
        const scene = this.#viewer.scene
        const effectOwnsMoon = this.#state.lightEffectEnabled && this.#state.nightViewEnabled
            && this.#stage?.enabled === true
        const shouldShowMoon = effectOwnsMoon
            && this.#state.moonIntensity > 0
            && this.#state.moonPositionMode !== 'manual'
            && this.#moonAvailable

        if (this.#originalMoon && scene.moon === this.#originalMoon) {
            this.#originalMoon.show = effectOwnsMoon ? shouldShowMoon : this.#originalMoonVisibility
            return
        }

        if (shouldShowMoon && !scene.moon) {
            this.#createdMoon ??= new this.#Cesium.Moon()
            scene.moon = this.#createdMoon
        }
        if (this.#createdMoon && scene.moon === this.#createdMoon) {
            this.#createdMoon.show = shouldShowMoon
        }
    }

    /** Return a detached copy of the active cloud state. */
    getState = () => cloneCloudState(this.#state)

    /** Return the current normalized sunlight direction in world coordinates. */
    getSunDirection = () => this.#Cesium.Cartesian3.clone(this.#sun)

    /** Update the location that defines local solar azimuth and elevation. */
    setSunAnchor = (longitude, latitude) => {
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
            return this
        }

        this.#anchor = [longitude, latitude]
        this.#refresh()
        this.#viewer.scene.requestRender()
        return this
    }

    /** Replace the full cloud state and rebuild the pipeline when quality changes. */
    setState = state => {
        if (this.#destroyed) {
            throw new Error('Cloud renderer has been destroyed.')
        }

        const previousQuality = this.#state.quality
        this.#state = normalizeCloudState(state)
        this.#refresh()
        if (this.#noise && previousQuality !== this.#state.quality) {
            this.#build()
        }
        this.#updateStageEnabled()
        this.#syncNativeSunVisibility()
        this.#syncNativeMoonVisibility()
        this.#viewer.scene.requestRender()
        return this
    }

    /** Update top-level cloud options without replacing the existing layers. */
    update = patch => this.setState({...this.#state, ...patch})

    /** Update one layer and mark its preset as a custom scene. */
    updateLayer = (id, patch) => this.update({
        scene: 'custom',
        layers: this.#state.layers.map(layer => layer.id === id ? {...layer, ...patch, id: layer.id} : layer),
    })

    /** Reset animation time to zero and request a new scene frame. */
    resetTime = () => {
        this.#time = 0
        this.#lastTime = performance.now()
        this.#viewer.scene.requestRender()
    }

    /** Remove the render stages and the update listener before the Viewer closes. */
    destroy = () => {
        if (this.#destroyed) {
            return
        }

        this.#destroyed = true
        this.#worker?.terminate()
        this.#animationScheduler.destroy()
        this.#removeUpdate?.()
        const viewerAlive = !this.#viewer.isDestroyed?.()
        if (viewerAlive) this.#solarLight(this.#viewer.scene)
        this.#water.destroy(viewerAlive ? this.#viewer.scene.globe : null)
        if (viewerAlive && this.#viewer.scene.sun && typeof this.#originalSunVisibility === 'boolean') {
            this.#viewer.scene.sun.show = this.#originalSunVisibility
        }
        if (viewerAlive && this.#originalMoon && this.#viewer.scene.moon === this.#originalMoon
            && typeof this.#originalMoonVisibility === 'boolean') {
            this.#originalMoon.show = this.#originalMoonVisibility
        }
        if (viewerAlive && this.#createdMoon) {
            if (this.#viewer.scene.moon === this.#createdMoon) {
                this.#viewer.scene.moon = undefined
            }
            this.#createdMoon.destroy()
            this.#createdMoon = null
        }
        if (viewerAlive && this.#stage) {
            this.#viewer.scene.postProcessStages.remove(this.#stage)
            this.#viewer.scene.requestRender()
        }
        this.#stage = undefined
        this.#noise = undefined
    }
}
