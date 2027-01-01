/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudState.js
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

/** Maximum number of cloud layers that can contribute to one render pass. */
export const MAX_ACTIVE_CLOUD_LAYERS = 6
/** Maximum number of cloud layers stored in one cloud scene. */
export const MAX_TOTAL_CLOUD_LAYERS = 10
/** Minimum vertical padding added around a cloud layer to soften transitions between overlapping volumes. */
export const CLOUD_ENVELOPE_MIN_PADDING = 450
/** Fraction of configured layer thickness used for vertical envelope padding. */
export const CLOUD_ENVELOPE_PADDING_RATIO = 0.12
/** Default geometry and wind settings for each supported cloud kind. */
export const CLOUD_KINDS = Object.freeze({
    cumulus: {
        label: 'Cumulus', description: 'Puffy clouds with rounded tops', base: 1200, thickness: 1900, coverage: 0.52,
        density: 0.78, scale: 1.1, erosion: 0.18, windSpeed: 8, windDirection: 90, shear: 0.1,
    },
    stratocumulus: {
        label: 'Stratocumulus', description: 'Broad banks of low-altitude clouds', base: 850, thickness: 950, coverage: 0.76,
        density: 0.63, scale: 1.25, erosion: 0.17, windSpeed: 7, windDirection: 90, shear: 0.05,
    },
    stratus: {
        label: 'Stratus', description: 'Low, continuous cloud layer', base: 350, thickness: 700, coverage: 0.92,
        density: 0.57, scale: 1.6, erosion: 0.08, windSpeed: 5, windDirection: 90, shear: 0.03,
    },
    altocumulus: {
        label: 'Altocumulus', description: 'Banks of mid-altitude clouds', base: 3800, thickness: 850, coverage: 0.55,
        density: 0.52, scale: 0.9, erosion: 0.16, windSpeed: 14, windDirection: 90, shear: 0.15,
    },
    cirrus: {
        label: 'Cirrus', description: 'Thin wisps of high-altitude clouds', base: 8500, thickness: 900, coverage: 0.46,
        density: 0.27, scale: 1.5, erosion: 0.37, windSpeed: 23, windDirection: 90, shear: 0.3,
    },
    cumulonimbus: {
        label: 'Cumulonimbus', description: 'Thunderstorm cloud with strong vertical growth and an anvil shape',
        base: 1400, thickness: 11200, coverage: 0.32,
        density: 0.95, scale: 1.3, erosion: 0.21, windSpeed: 11, windDirection: 90, shear: 0.85,
    },
})
/** Supported cloud-kind identifiers in their stable shader order. */
export const CLOUD_KIND_KEYS = Object.freeze(Object.keys(CLOUD_KINDS))
/** Eight compass directions represented as bearings from which wind blows. */
export const CLOUD_WIND_DIRECTIONS = Object.freeze([
    {label: 'N', degrees: 0},
    {label: 'NE', degrees: 45},
    {label: 'E', degrees: 90},
    {label: 'SE', degrees: 135},
    {label: 'S', degrees: 180},
    {label: 'SW', degrees: 225},
    {label: 'W', degrees: 270},
    {label: 'NW', degrees: 315},
])
/** Render quality limits and labels for the volumetric shader. */
export const CLOUD_QUALITY = Object.freeze({
    eco: {label: 'Economy', scale: 0.45, steps: 28, stepSize: 1000, lightSteps: 1, shadowSteps: 4, maxDistance: 800000},
    balanced: {label: 'Balanced', scale: 0.68, steps: 44, stepSize: 750, lightSteps: 1, shadowSteps: 4, maxDistance: 1600000},
    high: {label: 'Detailed', scale: 0.8, steps: 60, stepSize: 500, lightSteps: 2, shadowSteps: 6, maxDistance: 3000000},
})
/** Linear RGB colors used to blend warm low-sun cloud light. */
export const CLOUD_SUNSET_MIX_COLORS = Object.freeze({
    rose: Object.freeze([1, 0.1, 0.34]),
    orange: Object.freeze([1, 0.32, 0.012]),
    yellowOrange: Object.freeze([1, 0.68, 0.045]),
    darkOrange: Object.freeze([0.78, 0.075, 0.004]),
})
/** Supported low-sun cloud color tones. */
export const CLOUD_SUNSET_TONES = Object.freeze({
    mixed: Object.freeze({label: 'Rose+Orange mix', color: CLOUD_SUNSET_MIX_COLORS.orange, mix: true}),
    rose: Object.freeze({label: 'Rose', color: CLOUD_SUNSET_MIX_COLORS.rose}),
    darkOrange: Object.freeze({label: 'Dark orange', color: CLOUD_SUNSET_MIX_COLORS.darkOrange}),
})
/** Solar elevation in degrees from astronomical twilight to the zenith. */
export const SUN_ELEVATION = Object.freeze({min: -18, max: 90})
/** Full geometric elevation range used by time-derived Sun and Moon positions. */
export const CELESTIAL_ELEVATION = Object.freeze({min: -90, max: 90})

/** Supported global Moon phase settings, including the clock-driven option. */
export const CLOUD_MOON_PHASES = Object.freeze([
    {key: 'auto', label: 'Follow scene time', illumination: null, icon: 'clock'},
    {key: 'newMoon', label: 'New moon', illumination: 0, icon: 'moon-new'},
    {key: 'waxingCrescent', label: 'Waxing crescent', illumination: 0.146, icon: 'moon-waxing-crescent'},
    {key: 'firstQuarter', label: 'First quarter', illumination: 0.5, icon: 'moon-first-quarter'},
    {key: 'waxingGibbous', label: 'Waxing gibbous', illumination: 0.854, icon: 'moon-waxing-gibbous'},
    {key: 'fullMoon', label: 'Full moon', illumination: 1, icon: 'moon-full'},
    {key: 'waningGibbous', label: 'Waning gibbous', illumination: 0.854, icon: 'moon-waning-gibbous'},
    {key: 'lastQuarter', label: 'Last quarter', illumination: 0.5, icon: 'moon-last-quarter'},
    {key: 'waningCrescent', label: 'Waning crescent', illumination: 0.146, icon: 'moon-waning-crescent'},
])
/** Lookup table used by the cloud shader for manually selected Moon phases. */
export const CLOUD_MOON_PHASE_ILLUMINATION = Object.freeze(Object.fromEntries(
    CLOUD_MOON_PHASES.filter(phase => phase.illumination !== null)
        .map(({key, illumination}) => [key, illumination]),
))

/** Resolve cloud lighting and celestial positions for one Replay or Weather time preview. */
export const resolveCloudRenderState = (
    settings,
    solarPosition = null,
    replayLightingMode = null,
    lightingTestMode = null,
    weatherTimePreview = false,
) => {
    const testingDaylight = lightingTestMode === 'daylight'
    const testingNight = lightingTestMode === 'night'
    const testingLighting = testingDaylight || testingNight
    const replayAuto = replayLightingMode === 'auto'
    const replayTimeline = replayLightingMode === 'auto' || replayLightingMode === 'fixed'
    const replaySkyActive = replayTimeline && !testingLighting
    const automaticReplay = replayAuto && !testingLighting
    const solarElevation = Number(solarPosition?.elevation)
    const solarAzimuth = Number(solarPosition?.azimuth)
    const followsTime = (replaySkyActive || (weatherTimePreview && !testingLighting))
        && Number.isFinite(solarAzimuth) && Number.isFinite(solarElevation)
    const followsWeatherPreview = weatherTimePreview && !testingLighting

    return {
        ...settings,
        sunAzimuth: followsTime ? solarAzimuth : settings.sunAzimuth,
        sunElevation: followsTime ? solarElevation : settings.sunElevation,
        sunEffectMode: followsTime
            ? solarAzimuth < 180 ? 'sunrise' : 'sunset'
            : settings.sunEffectMode,
        daylightEnabled: testingLighting
            ? testingDaylight
            : automaticReplay || followsWeatherPreview || settings.daylightEnabled,
        nightViewEnabled: testingLighting
            ? testingNight
            : automaticReplay || followsWeatherPreview
                ? Number.isFinite(solarElevation) && solarElevation <= 0
                : settings.nightViewEnabled,
        moonPhase: replayAuto ? 'auto' : settings.moonPhase,
        moonPositionMode: replayAuto ? 'auto' : settings.moonPositionMode,
        layers: settings.enabled ? settings.layers : [],
        visible: settings.enabled || settings.lightEffectEnabled,
    }
}

/** Apply the global brightness only while at least one lighting mode is active. */
export const resolveCloudSceneBrightness = settings => settings.lightEffectEnabled
    && (settings.daylightEnabled || settings.nightViewEnabled)
    ? settings.sceneBrightness
    : 1

/** Supported daylight appearance modes and their stable shader identifiers. */
export const CLOUD_SUN_EFFECT_MODES = Object.freeze({
    sunrise: Object.freeze({label: 'Sunrise', shaderValue: 0, azimuth: 90, elevation: 4}),
    sunset: Object.freeze({label: 'Sunset', shaderValue: 1, azimuth: 270, elevation: 2}),
})
/** Shared percentage controls with separate dawn and dusk defaults. */
export const SOLAR_FIELDS = Object.freeze([
    {suffix: 'Intensity', label: 'intensity', sunrise: 0.7, sunset: 0.9},
    {suffix: 'Warmth', label: 'warmth', sunrise: 0.55, sunset: 0.9},
    {suffix: 'BlueSky', label: 'blue sky', sunsetOnly: true, sunrise: 0, sunset: 0},
    {suffix: 'Brilliance', label: 'brilliance', sunsetOnly: true, sunrise: 0, sunset: 0},
    {suffix: 'Halo', label: 'halo intensity', sunrise: 0.35, sunset: 0.75},
    {suffix: 'Spread', label: 'halo radius', sunrise: 0.35, sunset: 0.6},
    {suffix: 'Haze', label: 'haze', sunrise: 0.45, sunset: 0.3},
    {suffix: 'Disk', label: 'disk brightness', sunrise: 0.7, sunset: 0.95},
    {suffix: 'Terrain', propagation: true, label: 'Terrain illumination', sunrise: 0.55, sunset: 0.9},
    {suffix: 'Cloud', propagation: true, label: 'Cloud illumination', sunrise: 0.65, sunset: 0.9},
    {suffix: 'Water', water: true, propagation: true, label: 'Water reflection', sunrise: 0.45, sunset: 0.8},
    {suffix: 'WaveSpeed', water: true, propagation: true, label: 'Wave speed', sunrise: 0.35, sunset: 0.55},
    {suffix: 'Scattering', propagation: true, label: 'Atmospheric scattering', sunrise: 0.5, sunset: 0.75},
])

/** Resolve the stored position for one mode, including legacy shared coordinates. */
export const solarPositionForMode = (source, mode) => {
    const defaults = CLOUD_SUN_EFFECT_MODES[mode]
    // Older preferences shared one position, even when sunrise was selected in the west.
    const shared = source.sunriseAzimuth == null && source.sunsetAzimuth == null
    const legacyDefault = shared && source.sunAzimuth === 225 && source.sunElevation === 32
    const selected = source.sunEffectMode === 'sunrise' ? 'sunrise' : 'sunset'
    const owner = shared && source.sunAzimuth > 180 ? 'sunset' : selected
    const active = mode === owner && !legacyDefault
    const azimuth = active ? source.sunAzimuth : undefined
    const elevation = active ? source.sunElevation : undefined
    return {
        sunAzimuth: clampCloudNumber(azimuth ?? source[mode + 'Azimuth'], 0, 360, defaults.azimuth),
        sunElevation: clampCloudNumber(elevation ?? source[mode + 'Elevation'],
            CELESTIAL_ELEVATION.min, CELESTIAL_ELEVATION.max, defaults.elevation),
    }
}

/** Persist both positions and retain the original warmth fallback for legacy settings. */
export const solarSettings = (source = {}) => Object.fromEntries(
    Object.keys(CLOUD_SUN_EFFECT_MODES).flatMap(mode => {
        const {sunAzimuth, sunElevation} = solarPositionForMode(source, mode)
        const controls = SOLAR_FIELDS.map(field => {
            const key = mode + field.suffix
            const value = source[key] ?? (key === 'sunsetIntensity' ? source.sunsetWarmth : undefined)
            return [key, clampCloudNumber(value, 0, 1, field[mode])]
        })
        return [[mode + 'Azimuth', sunAzimuth], [mode + 'Elevation', sunElevation], ...controls]
    }),
)

/** Supported aurora palettes and their stable shader mode identifiers. */
export const CLOUD_AURORA_COLOR_MODES = Object.freeze({
    green: Object.freeze({label: 'Monochrome green', shaderValue: 0}),
    redViolet: Object.freeze({label: 'Dark red-violet', shaderValue: 1}),
    mixed: Object.freeze({label: 'Green + dark red-violet mix', shaderValue: 2}),
})
/** Bound the cloud volume workload across viewport sizes and saved quality presets. */
export const CLOUD_RENDER_BUDGET = Object.freeze({
    maxVolumePixels: 1400000,
    maxSteps: 20,
    maxDistance: 3000000,
    maxShadowSteps: 1,
})
/** Available cloud scenes and the cloud kinds used by each preset. */
export const CLOUD_SCENES = Object.freeze({
    all: {label: 'All cloud types', kinds: CLOUD_KIND_KEYS},
    stratocumulus: {label: 'Stratocumulus', kinds: ['stratocumulus']},
    mixed: {label: 'Mixed sky', kinds: ['cumulus', 'altocumulus', 'cirrus']},
    fair: {label: 'Fair weather', kinds: ['cumulus', 'cirrus']},
    overcast: {label: 'Overcast', kinds: ['stratus', 'altocumulus']},
    storm: {label: 'Storm', kinds: ['cumulonimbus', 'stratocumulus', 'cirrus']},
    veil: {label: 'High cloud veil', kinds: ['cirrus', 'altocumulus']},
})

/** Clamp a numeric value to the requested range or use its fallback. */
export const clampCloudNumber = (value, minimum, maximum, fallback) => {
    const number = Number(value)
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback
}

/** Snap a stored wind-from bearing to the nearest supported compass direction. */
export const normalizeCloudWindDirection = (value, fallback = 0) => {
    const direction = clampCloudNumber(value, 0, 360, fallback)
    const normalized = ((direction % 360) + 360) % 360
    const index = Math.round(normalized / 45) % CLOUD_WIND_DIRECTIONS.length
    return CLOUD_WIND_DIRECTIONS[index].degrees
}

/** Create a cloud layer with the defaults for its kind and a unique seed. */
export const makeCloudLayer = (kind = 'cumulus', seed = 1) => {
    const selectedKind = Object.hasOwn(CLOUD_KINDS, kind) ? kind : 'cumulus'
    const {label, description, ...values} = CLOUD_KINDS[selectedKind]
    return {id: `layer-${seed}`, kind: selectedKind, enabled: true, seed, ...values}
}

/** Normalize one persisted cloud layer and keep every shader value bounded. */
export const normalizeCloudLayer = (raw = {}, index = 0) => {
    const source = raw && typeof raw === 'object' ? raw : {}
    const kind = Object.hasOwn(CLOUD_KINDS, source.kind) ? source.kind : 'cumulus'
    const seed = Math.round(clampCloudNumber(source.seed, 1, 9999, index + 1))
    const defaults = makeCloudLayer(kind, seed)

    return {
        id: typeof source.id === 'string' && source.id.length <= 64 ? source.id : defaults.id,
        kind,
        seed,
        enabled: source.enabled !== false,
        base: clampCloudNumber(source.base, 0, 18000, defaults.base),
        thickness: clampCloudNumber(source.thickness, 100, 16000, defaults.thickness),
        coverage: clampCloudNumber(source.coverage, 0, 1, defaults.coverage),
        density: clampCloudNumber(source.density, 0, 1.5, defaults.density),
        scale: clampCloudNumber(source.scale, 0.3, 4, defaults.scale),
        erosion: clampCloudNumber(source.erosion, 0, 0.8, defaults.erosion),
        windSpeed: clampCloudNumber(source.windSpeed, 0, 60, defaults.windSpeed),
        windDirection: normalizeCloudWindDirection(source.windDirection, defaults.windDirection),
        shear: clampCloudNumber(source.shear, 0, 1, defaults.shear),
    }
}

/** Return a stable copy of cloud layers ordered by minimum altitude. */
export const sortCloudLayersByBase = layers => {
    if (!Array.isArray(layers)) {
        return []
    }

    return layers
        .map((layer, index) => ({layer, index}))
        .sort((first, second) => {
            const firstBase = Number.isFinite(first.layer?.base) ? first.layer.base : Number.POSITIVE_INFINITY
            const secondBase = Number.isFinite(second.layer?.base) ? second.layer.base : Number.POSITIVE_INFINITY
            return (firstBase - secondBase) || (first.index - second.index)
        })
        .map(({layer}) => layer)
}

/** Create one named cloud scene with its default layers and rendering options. */
export const makeCloudScene = (name = 'mixed') => {
    const selectedScene = Object.hasOwn(CLOUD_SCENES, name) ? name : 'mixed'
    const scene = CLOUD_SCENES[selectedScene]

    return {
        version: 1,
        scene: selectedScene,
        layers: sortCloudLayersByBase(scene.kinds.map((kind, index) => {
            const layer = makeCloudLayer(kind, index + 1)
            if (selectedScene === 'all') {
                layer.coverage = {stratus: 0.22, stratocumulus: 0.78, cumulus: 0.42,
                    altocumulus: 0.38, cirrus: 0.4, cumulonimbus: 0.21}[kind]
            }
            if (selectedScene === 'mixed' && kind === 'cirrus') {
                // Blend sparse high wisps into the mid-level volume instead of forming a detached sheet.
                layer.base = 5000
                layer.thickness = 2200
                layer.coverage = 0.3
                layer.density = 0.22
            }
            return layer
        })),
        quality: 'balanced',
        visible: true,
        shadows: false,
        playing: true,
        speed: 1,
        ...solarPositionForMode({}, 'sunset'),
        daylightEnabled: true,
        sunEffectMode: 'sunset',
        nightViewEnabled: false,
        auroraEnabled: false,
        ...solarSettings(),
        sunsetTone: 'mixed',
        iridescence: 0.35,
        auroraColor: 'green',
        auroraIntensity: 0.65,
        auroraLayerCount: 3,
        moonIntensity: 0.5,
        moonPhase: 'auto',
        moonPositionMode: 'auto',
        moonAzimuth: 0,
        moonElevation: 0,
        sceneBrightness: 1,
    }
}

/** Normalize saved cloud state, enforce layer limits, and repair duplicate identifiers. */
export const normalizeCloudState = (raw = {}) => {
    const source = raw && typeof raw === 'object' ? raw : {}
    const defaults = makeCloudScene()
    const layers = sortCloudLayersByBase(
        (Array.isArray(source.layers) ? source.layers.slice(0, MAX_TOTAL_CLOUD_LAYERS) : defaults.layers)
            .map((layer, index) => normalizeCloudLayer(layer, index)),
    )
    const usedIds = new Set()
    let activeLayerCount = 0

    for (const layer of layers) {
        if (layer.enabled) {
            activeLayerCount += 1
            if (activeLayerCount > MAX_ACTIVE_CLOUD_LAYERS) {
                layer.enabled = false
            }
        }
        while (usedIds.has(layer.id)) {
            layer.id += '-x'
        }
        usedIds.add(layer.id)
    }

    const sunEffectMode = source.sunEffectMode === 'sunrise' ? 'sunrise' : 'sunset'
    const nightViewEnabled = source.nightViewEnabled === true
    const daylightEnabled = source.daylightEnabled === undefined ? !nightViewEnabled : source.daylightEnabled === true

    return {
        version: 1,
        scene: Object.hasOwn(CLOUD_SCENES, source.scene) ? source.scene : 'custom',
        layers,
        quality: Object.hasOwn(CLOUD_QUALITY, source.quality) ? source.quality : defaults.quality,
        visible: source.visible !== false,
        lightEffectEnabled: source.lightEffectEnabled === true,
        shadows: source.shadows === true,
        playing: source.playing !== false,
        speed: clampCloudNumber(source.speed, 0, 30, defaults.speed),
        ...solarPositionForMode(source, sunEffectMode),
        daylightEnabled,
        sunEffectMode,
        nightViewEnabled,
        auroraEnabled: source.auroraEnabled === true,
        ...solarSettings(source),
        sunsetTone: Object.hasOwn(CLOUD_SUNSET_TONES, source.sunsetTone) ? source.sunsetTone : defaults.sunsetTone,
        iridescence: clampCloudNumber(source.iridescence, 0, 1, defaults.iridescence),
        auroraColor: Object.hasOwn(CLOUD_AURORA_COLOR_MODES, source.auroraColor)
            ? source.auroraColor
            : defaults.auroraColor,
        auroraIntensity: clampCloudNumber(source.auroraIntensity, 0, 1, defaults.auroraIntensity),
        auroraLayerCount: Math.round(clampCloudNumber(source.auroraLayerCount, 1, 5, defaults.auroraLayerCount)),
        moonIntensity: clampCloudNumber(source.moonIntensity, 0, 1, defaults.moonIntensity),
        moonPhase: CLOUD_MOON_PHASES.some(phase => phase.key === source.moonPhase)
            ? source.moonPhase
            : defaults.moonPhase,
        moonPositionMode: source.moonPositionMode === 'manual' ? 'manual' : 'auto',
        moonAzimuth: clampCloudNumber(source.moonAzimuth, 0, 360, defaults.moonAzimuth),
        moonElevation: clampCloudNumber(
            source.moonElevation,
            CELESTIAL_ELEVATION.min,
            CELESTIAL_ELEVATION.max,
            defaults.moonElevation,
        ),
        sceneBrightness: clampCloudNumber(source.sceneBrightness, 0, 2, defaults.sceneBrightness),
    }
}

/** Find the next available layer seed without reusing an existing layer id. */
export const nextCloudLayerSeed = layers => {
    const taken = new Set(layers.flatMap(layer => [layer.seed, Number(layer.id?.replace('layer-', ''))]))
    for (let seed = 1; seed <= 9999; seed++) {
        if (!taken.has(seed)) {
            return seed
        }
    }
    return 1
}

/** Return a detached copy of one normalized cloud state object. */
export const cloneCloudState = state => JSON.parse(JSON.stringify(state))
