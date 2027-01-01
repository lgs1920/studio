/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayProgressionStyle.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-03
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { defaultJourneyReplayClips, normalizeJourneyReplayClips } from './JourneyReplayClips'
import {
    TRACK_RENDER_SMOOTHING_MAX_STEP, TRACK_RENDER_SMOOTHING_MIN_STEP, normalizeTrackRenderSmoothing,
} from '@Utils/cesium/trackRenderSmoothing'
import {
    REPLAY_USER_MODE_BASIC,
    REPLAY_USER_MODE_EXPERT,
    currentReplayJourney,
    resolveJourneyReplayUserMode,
} from './ReplayUserModeConstants'
import {
    DEFAULT_REPLAY_SAMPLE_COUNT,
    DEFAULT_BASIC_REPLAY_END_FOCUS,
    getBasicReplaySettings,
    normalizeBasicReplayEndFocus,
    normalizeReplaySampleCount,
    normalizeReplaySampleIntervalSeconds,
    resolveReplaySampleSelection,
} from './ReplayModeSettings'
import {normalizeReplayPOIBehavior} from './JourneyReplayPOISettings'
import {DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES} from './JourneyReplayMoonPhase'
import {normalizeReplayDepartureTimestamp} from './ReplayDateTime'

export const REPLAY_PROGRESSION_FILL_MIN_WIDTH = 1
export const REPLAY_PROGRESSION_FILL_MAX_WIDTH = 10
export const REPLAY_PROGRESSION_BORDER_MIN_WIDTH = 0
export const REPLAY_PROGRESSION_BORDER_MAX_WIDTH = 4
export const REPLAY_PROFILE_MARKER_FILL_MIN_SIZE = 2
export const REPLAY_PROFILE_MARKER_FILL_MAX_SIZE = 32
export const REPLAY_PROFILE_MARKER_BORDER_MIN_WIDTH = 0
export const REPLAY_PROFILE_MARKER_BORDER_MAX_WIDTH = 12
export const REPLAY_LABEL = 'Journey Replay'
export const DEFAULT_REPLAY_SCOPE = 'all-tracks'
export const DEFAULT_REPLAY_DURATION = 60
/** Default duration in seconds for the compact Basic Replay workflow. */
export const DEFAULT_BASIC_REPLAY_DURATION = 15
/** Supported duration choices in seconds for the compact Basic Replay workflow. */
export const BASIC_REPLAY_DURATIONS = Object.freeze([10, 15, 20, 30, 45, 60])
/** Supported Basic Replay trace scale factors. */
export const BASIC_REPLAY_SIZE_SCALES = Object.freeze([0.65, 1, 1.5, 2.3])
/** Draw the first color inside a contrasting outline. */
export const BASIC_REPLAY_COLOR_MODE_WITH_BORDER = 'with-border'
/** Draw only the first color. */
export const BASIC_REPLAY_COLOR_MODE_NO_BORDER = 'no-border'
/** Draw both colors as contiguous halves across the trace width. */
export const BASIC_REPLAY_COLOR_MODE_SIDE_BY_SIDE = 'side-by-side'
const BASIC_REPLAY_COLOR_MODES = Object.freeze([
    BASIC_REPLAY_COLOR_MODE_WITH_BORDER,
    BASIC_REPLAY_COLOR_MODE_NO_BORDER,
    BASIC_REPLAY_COLOR_MODE_SIDE_BY_SIDE,
])
/** Minimum rendered width in pixels for a Basic Replay trace. */
export const REPLAY_MIN_TRACE_WIDTH = 3

/** Normalize a Basic Replay size choice without compounding its base dimensions. */
export const normalizeBasicReplaySizeScale = value => BASIC_REPLAY_SIZE_SCALES.includes(Number(value))
    ? Number(value)
    : 1
export const DEFAULT_REPLAY_POI_DISTANCE = 10000
export const REPLAY_TRACE_MODE_PROGRESSIVE = 'progressive'
export const REPLAY_TRACE_MODE_FULL = 'full'
export const REPLAY_MARKER_MODE_TRACE = 'trace'
export const REPLAY_MARKER_MODE_NAVIGATION = 'navigation'
export const REPLAY_MARKER_MODE_HYSTERESIS = 'hysteresis'
export const REPLAY_CAMERA_ALTITUDE_CONSTANT = 'constant'
export const REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET = 'ground-offset'
export const REPLAY_CAMERA_POSITION_BEHIND = 'behind'
export const REPLAY_CAMERA_POSITION_AHEAD = 'ahead'
export const REPLAY_CAMERA_POSITION_SYSTEM = 'system'
export const REPLAY_CAMERA_PREVIEW_MODE_TERRAIN = 'terrain'
export const REPLAY_CAMERA_HEADING_OFFSET_MIN = -180
export const REPLAY_CAMERA_HEADING_OFFSET_MAX = 180
export const REPLAY_CAMERA_ANGLE_MIN = -180
export const REPLAY_CAMERA_ANGLE_MAX = 180
/** Initial azimuth for a Replay camera before the Journey stores its own angle. */
export const REPLAY_INITIAL_CAMERA_ANGLE = 0
const REPLAY_CAMERA_KEYBOARD_PITCH_STEP_DEGREES = 1
export const REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES = Object.freeze({
    normal: 10,
    shift: 5,
    control: 1,
})
export const REPLAY_CAMERA_PRESET_CUSTOM = 'custom'
export const REPLAY_CAMERA_PRESET_DEFAULT = 'default'
export const REPLAY_CAMERA_PRESET_ULTRA_SMOOTH = 'ultra-smooth'
export const REPLAY_HYSTERESIS_MARGIN_RATIO_MIN = 0.05
export const REPLAY_HYSTERESIS_MARGIN_RATIO_MAX = 0.45
export const REPLAY_HYSTERESIS_EASING_MIN = 0.02
export const REPLAY_HYSTERESIS_EASING_MAX = 0.5
export const REPLAY_HYSTERESIS_LOOKAHEAD_PROGRESS = 0.025
export const REPLAY_SMOOTHING_MIN_STEP = TRACK_RENDER_SMOOTHING_MIN_STEP
export const REPLAY_SMOOTHING_MAX_STEP = TRACK_RENDER_SMOOTHING_MAX_STEP
export const REPLAY_CAMERA_SENSITIVITY_MIN = 0
export const REPLAY_CAMERA_SENSITIVITY_MAX = 1
export const REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MIN_MS = 0
export const REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MAX_MS = 3000
export const REPLAY_READINESS_POLICY_OFF = 'off'
export const REPLAY_READINESS_POLICY_ADAPTIVE = 'adaptive'
export const REPLAY_READINESS_POLICY_STRICT = 'strict'
export const REPLAY_READINESS_POLICY_CUSTOM = 'custom'
export const REPLAY_EFFECT_NONE = 'none'
export const REPLAY_EFFECT_GLOW = 'glow'
export const REPLAY_EFFECT_NEON = 'neon'

export const REPLAY_EFFECT_MODES = Object.freeze([
    {key: REPLAY_EFFECT_NONE, label: 'No effect'},
    {key: REPLAY_EFFECT_GLOW, label: 'Glow'},
    {key: REPLAY_EFFECT_NEON, label: 'Neon'},
])

/**
 * Normalize a Basic Replay duration to the supported product choices.
 *
 * @param {*} value - Candidate duration in seconds.
 * @returns {number} Supported Basic Replay duration in seconds.
 */
export const normalizeBasicReplayDuration = value => {
    const duration = Number(value)
    return BASIC_REPLAY_DURATIONS.includes(duration) ? duration : DEFAULT_BASIC_REPLAY_DURATION
}

export const DEFAULT_REPLAY_PROGRESSION = {
    effect: {mode: REPLAY_EFFECT_NONE},
    fill:   {
        color:   '#ff6a00',
        opacity: 1,
        width:   2,
        profileMarker: 8,
    },
    border: {
        color:   '#ffffff',
        opacity: 1,
        width:   0.75,
        profileMarker: 2,
    },
}

export const DEFAULT_REPLAY_PROFILE_INFO = {
    color:         '#ffffff',
    useTrackStyle: false,
}

export const DEFAULT_REPLAY_TRACE = {
    mode:      REPLAY_TRACE_MODE_PROGRESSIVE,
    remaining: {
        useDefinedTrackStyle: true,
        color:                '#6f7d8c',
        opacity:              0.45,
    },
}

export const DEFAULT_REPLAY_SMOOTHING = {
    enabled: true,
    step:    2,
}

export const DEFAULT_REPLAY_MARKER = {
    mode: REPLAY_MARKER_MODE_TRACE,
    position: null,
}

export const DEFAULT_REPLAY_CAMERA = {
    altitudeMode:  REPLAY_CAMERA_ALTITUDE_CONSTANT,
    // Single persisted altitude value.
    // In fixed mode it is an absolute altitude; in ground-offset mode it is
    // the offset above the rendered replay marker.
    altitude:      1200,
    cameraAngle:  180,
    debug:         false,
    canDrift:      true,
    canFixHiddenMarker: true,
    canRoll:       true,
    driftSensitivity:           1,
    rollSensitivity:            1,
    pitchCorrectionSensitivity: 1,
    previewMode:    REPLAY_CAMERA_PREVIEW_MODE_TERRAIN,
    playback:       {
        tilePreloadHorizonMs: 1000,
    },
    pitch:         -65,
    hysteresis:    {
        // Keep the beta.2 tolerance envelope: a wide inner zone prevents
        // small route changes from starting a new camera correction.
        marginRatio:   0.12,
        zone:        {
            top:    0,
            left:   0,
            width:  1,
            height: 1,
        },
        easing:        0.18,
    },
}

export const DEFAULT_REPLAY_READINESS = {
    enabled: true,
    policy: REPLAY_READINESS_POLICY_ADAPTIVE,
    knownFootprintTimeoutMs: 250,
    movingTimeoutMs:         1000,
    settledTimeoutMs:        5000,
    prewarmEnabled:          true,
}

/** Defaults for Journey-owned night lighting shared by Basic and Expert Replay. */
export const DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS = Object.freeze({
    lightingMode: 'auto',
    departureTimestamp: null,
    intensity: 60,
    beamIntensity: 100,
    beamDiameterMeters: 300,
    traceBrightness: 60,
    moonPhaseIntensities: {...DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES},
})

const REPLAY_CAMERA_PRESET_HYSTERESIS = {
    [REPLAY_CAMERA_PRESET_DEFAULT]: {
        marginRatio:   DEFAULT_REPLAY_CAMERA.hysteresis.marginRatio,
        easing:        DEFAULT_REPLAY_CAMERA.hysteresis.easing,
    },
    [REPLAY_CAMERA_PRESET_ULTRA_SMOOTH]: {
        marginRatio:   0.2,
        easing:        0.3,
    },
}

export const defaultJourneyReplayProgressionStyle = () => ({
    effect: {...DEFAULT_REPLAY_PROGRESSION.effect},
    fill:   {...DEFAULT_REPLAY_PROGRESSION.fill},
    border: {...DEFAULT_REPLAY_PROGRESSION.border},
})

export const defaultJourneyReplayProfileInfoStyle = () => ({...DEFAULT_REPLAY_PROFILE_INFO})
export const defaultJourneyReplayTraceStyle = () => ({
    mode:      DEFAULT_REPLAY_TRACE.mode,
    remaining: {...DEFAULT_REPLAY_TRACE.remaining},
})
export const defaultJourneyReplaySmoothing = () => ({...DEFAULT_REPLAY_SMOOTHING})
export const defaultJourneyReplayMarkerStyle = () => ({...DEFAULT_REPLAY_MARKER})
export const defaultJourneyReplayCameraStyle = () => ({...DEFAULT_REPLAY_CAMERA})
export const defaultJourneyReplayReadiness = () => ({...DEFAULT_REPLAY_READINESS})

/** Return a fresh copy of the Journey Replay night lighting defaults. */
export const defaultJourneyReplayNightSettings = () => ({
    ...DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS,
    moonPhaseIntensities: {...DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS.moonPhaseIntensities},
})

/** Normalize Journey-owned night lighting controls to supported ranges. */
export const normalizeJourneyReplayNightSettings = settings => {
    const diameter = clampJourneyReplayNumber(
        settings?.beamDiameterMeters,
        DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS.beamDiameterMeters,
        10,
        500,
    )

    return {
        lightingMode: settings?.lightingMode === 'fixed' ? 'fixed' : 'auto',
        departureTimestamp: normalizeReplayDepartureTimestamp(settings?.departureTimestamp),
        intensity: Math.round(clampJourneyReplayNumber(
            settings?.intensity,
            DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS.intensity,
            0,
            100,
        )),
        beamIntensity: Math.round(clampJourneyReplayNumber(
            settings?.beamIntensity,
            DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS.beamIntensity,
            0,
            100,
        )),
        beamDiameterMeters: Math.round(diameter / 10) * 10,
        traceBrightness: Math.round(clampJourneyReplayNumber(
            settings?.traceBrightness,
            DEFAULT_JOURNEY_REPLAY_NIGHT_SETTINGS.traceBrightness,
            0,
            100,
        )),
        moonPhaseIntensities: Object.fromEntries(
            Object.entries(DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES).map(([phase, defaultIntensity]) => [
                phase,
                Math.round(clampJourneyReplayNumber(
                    settings?.moonPhaseIntensities?.[phase],
                    defaultIntensity,
                    0,
                    100,
                )),
            ]),
        ),
    }
}

/**
 * Resolve Basic Replay product defaults from the replay YAML settings.
 *
 * @returns {Object} Basic Replay defaults layered over normalization fallbacks.
 */
export const defaultJourneyReplayBasicSettings = () => {
    const replayDefaults = globalThis.lgs?.savedConfiguration?.ui?.replay ?? {}
    const basicDefaults = getBasicReplaySettings(replayDefaults) ?? {}
    const progressionDefaults = defaultJourneyReplayProgressionStyle()
    const replayProgression = replayDefaults.progression ?? {}
    const basicProgression = basicDefaults.presentation?.progression ?? {}
    const replayProfileInfo = replayDefaults.profileInfo ?? {}
    const basicProfileInfo = basicDefaults.presentation?.profileInfo ?? {}

    return {
        ...basicDefaults,
        ...normalizeReplayPOIBehavior(basicDefaults),
        duration: basicDefaults.duration ?? DEFAULT_BASIC_REPLAY_DURATION,
        endFocus: normalizeBasicReplayEndFocus(
            basicDefaults.endFocus ?? DEFAULT_BASIC_REPLAY_END_FOCUS,
        ),
        sampleCount: normalizeReplaySampleCount(basicDefaults.sampleCount ?? DEFAULT_REPLAY_SAMPLE_COUNT),
        sampleIntervalSeconds: normalizeReplaySampleIntervalSeconds(basicDefaults.sampleIntervalSeconds),
        camera: {
            ...defaultJourneyReplayCameraStyle(),
            ...(replayDefaults.camera ?? {}),
            ...(basicDefaults.camera ?? {}),
            canDrift: basicDefaults.camera?.canDrift ?? false,
            canRoll: basicDefaults.camera?.canRoll ?? false,
            altitudeMode: basicDefaults.camera?.altitudeMode
                ?? replayDefaults.camera?.altitudeMode
                ?? REPLAY_CAMERA_ALTITUDE_CONSTANT,
            cameraAngle: REPLAY_INITIAL_CAMERA_ANGLE,
        },
        marker: {
            ...defaultJourneyReplayMarkerStyle(),
            ...(replayDefaults.marker ?? {}),
            ...(basicDefaults.marker ?? {}),
            mode: basicDefaults.marker?.mode ?? REPLAY_MARKER_MODE_NAVIGATION,
        },
        trace: {
            ...defaultJourneyReplayTraceStyle(),
            ...(replayDefaults.trace ?? {}),
            ...(basicDefaults.trace ?? {}),
            mode: basicDefaults.trace?.mode ?? REPLAY_TRACE_MODE_PROGRESSIVE,
        },
        presentation: {
            progression: {
                ...progressionDefaults,
                ...replayProgression,
                ...basicProgression,
                fill: {
                    ...progressionDefaults.fill,
                    ...(replayProgression.fill ?? {}),
                    ...(basicProgression.fill ?? {}),
                },
                border: {
                    ...progressionDefaults.border,
                    ...(replayProgression.border ?? {}),
                    ...(basicProgression.border ?? {}),
                },
            },
            profileInfo: {
                ...defaultJourneyReplayProfileInfoStyle(),
                ...replayProfileInfo,
                ...basicProfileInfo,
            },
        },
    }
}

/**
 * Project a Replay camera onto the persistent global settings shape.
 * Journey-owned pose values stay in the Journey; global settings retain the
 * other camera controls and the fixed initial azimuth.
 *
 * @param {Object} camera - Candidate Replay camera settings.
 * @returns {Object} Global Replay camera settings without Journey-owned pose values.
 */
export const toGlobalReplayCameraSettings = (camera = {}) => {
    const projected = {
        ...camera,
        cameraAngle: REPLAY_INITIAL_CAMERA_ANGLE,
        ...(camera?.playback ? {playback: {...camera.playback}} : {}),
        ...(camera?.hysteresis ? {
            hysteresis: {
                ...camera.hysteresis,
                ...(camera.hysteresis.zone ? {zone: {...camera.hysteresis.zone}} : {}),
            },
        } : {}),
    }
    delete projected.altitude
    delete projected.pitch
    delete projected.groundOffset
    return projected
}

export const REPLAY_CAMERA_PRESETS = Object.freeze([
    {
        key:    REPLAY_CAMERA_PRESET_DEFAULT,
        label:  'Default',
        camera: {
            hysteresis: {...REPLAY_CAMERA_PRESET_HYSTERESIS[REPLAY_CAMERA_PRESET_DEFAULT]},
        },
    },
    {
        key:    REPLAY_CAMERA_PRESET_ULTRA_SMOOTH,
        label:  'Ultra smooth',
        camera: {
            hysteresis: {...REPLAY_CAMERA_PRESET_HYSTERESIS[REPLAY_CAMERA_PRESET_ULTRA_SMOOTH]},
        },
    },
])

export const defaultJourneyReplaySettings = () => ({
    userMode:   REPLAY_USER_MODE_BASIC,
    basic:      null,
    duration:    DEFAULT_REPLAY_DURATION,
    poiDistance: DEFAULT_REPLAY_POI_DISTANCE,
    hideAllPoisDuringJourneyReplay: false,
    animateAllPoisDuringJourneyReplay: false,
    recordingSync: false,
    direction:   1,
    loop:        false,
    scope:       DEFAULT_REPLAY_SCOPE,
    hideOtherJourneys: true,
    inheritHideOtherJourneys: true,
    progression: defaultJourneyReplayProgressionStyle(),
    profileInfo: defaultJourneyReplayProfileInfoStyle(),
    trace:       defaultJourneyReplayTraceStyle(),
    smoothing:   defaultJourneyReplaySmoothing(),
    marker:      defaultJourneyReplayMarkerStyle(),
    camera:      {
        ...defaultJourneyReplayCameraStyle(),
        cameraAngle: REPLAY_INITIAL_CAMERA_ANGLE,
    },
    readiness:   defaultJourneyReplayReadiness(),
    clips:       (() => {
        const clips = defaultJourneyReplayClips()
        return {
            ...clips,
        }
    })(),
})

/**
 * Wrap an angle inside its complete rotation range.
 *
 * @param {number} currentAngle - Current angle in degrees.
 * @param {number} delta - Requested change in degrees.
 * @param {number} minimum - Inclusive lower bound in degrees.
 * @param {number} maximum - Inclusive upper bound in degrees.
 * @returns {number} Wrapped angle in degrees.
 */
const wrappedReplayAngle = (currentAngle, delta, minimum, maximum) => {
    const nextAngle = currentAngle + delta
    if (nextAngle >= minimum && nextAngle <= maximum) {
        return nextAngle
    }

    const range = maximum - minimum
    return ((nextAngle - minimum) % range + range) % range + minimum
}

const wrappedReplayCameraAngle = value => {
    const angle = finiteNumber(value)
    if (angle === null) {
        return DEFAULT_REPLAY_CAMERA.cameraAngle
    }
    const wrapped = ((angle + 180) % 360 + 360) % 360 - 180
    return wrapped === -180 && angle > 0 ? 180 : wrapped
}

const replayCameraAngleFromJourney = camera => {
    const explicitAngle = finiteNumber(camera?.cameraAngle)
    if (explicitAngle !== null) {
        return explicitAngle
    }
    if (camera?.positionMode === REPLAY_CAMERA_POSITION_AHEAD
        || camera?.positionMode === REPLAY_CAMERA_POSITION_BEHIND) {
        return normalizeJourneyReplayCamera(camera).cameraAngle
    }
    return null
}

const finiteNumber = value => {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

export const clampJourneyReplayNumber = (value, fallback, min, max, rounded = false) => {
    const number = Math.min(max, Math.max(min, finiteNumber(value) ?? fallback))
    return rounded ? Math.ceil(number) : number
}

const normalizeJourneyReplayToleranceZone = (zone = {}, fallback = DEFAULT_REPLAY_CAMERA.hysteresis.zone) => {
    const top = clampJourneyReplayNumber(zone?.top, fallback.top, 0, 1)
    const left = clampJourneyReplayNumber(zone?.left, fallback.left, 0, 1)
    const width = clampJourneyReplayNumber(zone?.width, fallback.width, REPLAY_HYSTERESIS_MARGIN_RATIO_MIN, 1)
    const height = clampJourneyReplayNumber(zone?.height, fallback.height, REPLAY_HYSTERESIS_MARGIN_RATIO_MIN, 1)
    return {
        top,
        left,
        width:  Math.min(width, 1 - left),
        height: Math.min(height, 1 - top),
    }
}

const normalizeJourneyReplayHysteresisMarginRatio = (zone, value, fallback = DEFAULT_REPLAY_CAMERA.hysteresis.marginRatio) => {
    const explicit = finiteNumber(value)
    if (explicit !== null) {
        return clampJourneyReplayNumber(explicit, fallback, REPLAY_HYSTERESIS_MARGIN_RATIO_MIN, REPLAY_HYSTERESIS_MARGIN_RATIO_MAX)
    }

    const margins = [
        zone.left,
        zone.top,
        1 - (zone.left + zone.width),
        1 - (zone.top + zone.height),
    ]
    const edgeMargin = margins.reduce((minimum, value) => Math.min(minimum, value), 1)
    if (edgeMargin <= 0) {
        return fallback
    }

    return clampJourneyReplayNumber(edgeMargin, fallback, REPLAY_HYSTERESIS_MARGIN_RATIO_MIN, REPLAY_HYSTERESIS_MARGIN_RATIO_MAX)
}

/** Normalize baseline trace dimensions and preserve the optional Basic size choice. */
export const normalizeJourneyReplayProgressionStyle = (progression = {}) => {
    const effect = progression?.effect ?? {}
    const fill = progression?.fill ?? {}
    const border = progression?.border ?? {}

    return {
        ...(progression?.sizeScale !== undefined ? {sizeScale: normalizeBasicReplaySizeScale(progression.sizeScale)} : {}),
        ...(progression?.markerSizeScale !== undefined ? {markerSizeScale: normalizeBasicReplaySizeScale(progression.markerSizeScale)} : {}),
        effect: {
            mode: effect.mode === REPLAY_EFFECT_GLOW || effect.mode === REPLAY_EFFECT_NEON
                  ? effect.mode
                  : REPLAY_EFFECT_NONE,
        },
        fill:   {
            color:   fill.color ?? DEFAULT_REPLAY_PROGRESSION.fill.color,
            opacity: clampJourneyReplayNumber(fill.opacity, DEFAULT_REPLAY_PROGRESSION.fill.opacity, 0, 1),
            width:   clampJourneyReplayNumber(
                fill.width,
                DEFAULT_REPLAY_PROGRESSION.fill.width,
                REPLAY_PROGRESSION_FILL_MIN_WIDTH,
                REPLAY_PROGRESSION_FILL_MAX_WIDTH,
            ),
            profileMarker: clampJourneyReplayNumber(
                fill.profileMarker,
                DEFAULT_REPLAY_PROGRESSION.fill.profileMarker,
                REPLAY_PROFILE_MARKER_FILL_MIN_SIZE,
                REPLAY_PROFILE_MARKER_FILL_MAX_SIZE,
            ),
        },
        border: {
            color:   border.color ?? DEFAULT_REPLAY_PROGRESSION.border.color,
            opacity: clampJourneyReplayNumber(border.opacity, DEFAULT_REPLAY_PROGRESSION.border.opacity, 0, 1),
            width:   clampJourneyReplayNumber(
                border.width,
                DEFAULT_REPLAY_PROGRESSION.border.width,
                REPLAY_PROGRESSION_BORDER_MIN_WIDTH,
                REPLAY_PROGRESSION_BORDER_MAX_WIDTH,
            ),
            profileMarker: clampJourneyReplayNumber(
                border.profileMarker,
                DEFAULT_REPLAY_PROGRESSION.border.profileMarker,
                REPLAY_PROFILE_MARKER_BORDER_MIN_WIDTH,
                REPLAY_PROFILE_MARKER_BORDER_MAX_WIDTH,
            ),
        },
    }
}

/**
 * Resolve Basic presentation controls while preserving its Replay profile style.
 *
 * @param {Object} presentation - User or Journey presentation values.
 * @param {Object} defaults - Product presentation defaults.
 * @returns {Object} Normalized Basic presentation settings.
 */
export const resolveBasicReplayPresentation = (presentation = {}, defaults = defaultJourneyReplayBasicSettings().presentation) => {
    const baseline = normalizeJourneyReplayProgressionStyle(defaults?.progression)
    const sizeScale = normalizeBasicReplaySizeScale(presentation?.sizeScale)
    const markerSizeScale = normalizeBasicReplaySizeScale(presentation?.markerSizeScale ?? sizeScale)
    const colorMode = BASIC_REPLAY_COLOR_MODES.includes(presentation?.colorMode)
        ? presentation.colorMode
        : presentation?.borderEnabled === false
            ? BASIC_REPLAY_COLOR_MODE_NO_BORDER
            : BASIC_REPLAY_COLOR_MODE_WITH_BORDER
    const borderEnabled = colorMode !== BASIC_REPLAY_COLOR_MODE_NO_BORDER
    const fillColor = presentation?.fillColor ?? presentation?.progression?.fill?.color ?? baseline.fill.color
    const borderColor = presentation?.borderColor ?? presentation?.progression?.border?.color ?? baseline.border.color
    return {
        sizeScale,
        markerSizeScale,
        borderEnabled,
        colorMode,
        fillColor,
        borderColor,
        profileInfo: normalizeJourneyReplayProfileInfo({
            ...defaultJourneyReplayProfileInfoStyle(),
            ...(defaults?.profileInfo ?? {}),
            ...(presentation?.profileInfo ?? {}),
        }),
        progression: normalizeJourneyReplayProgressionStyle({
            ...baseline,
            sizeScale,
            markerSizeScale,
            fill: {...baseline.fill, color: fillColor},
            border: {
                ...baseline.border,
                color: borderColor,
                opacity: borderEnabled ? baseline.border.opacity : 0,
            },
        }),
    }
}

export const normalizeJourneyReplayProfileInfo = (profileInfo = {}) => ({
    color:         profileInfo?.color ?? DEFAULT_REPLAY_PROFILE_INFO.color,
    useTrackStyle: profileInfo?.useTrackStyle === true,
})

export const normalizeJourneyReplayTrace = (trace = {}) => {
    const remaining = trace?.remaining ?? {}
    return {
        mode:      trace?.mode === REPLAY_TRACE_MODE_FULL
                   ? REPLAY_TRACE_MODE_FULL
                   : REPLAY_TRACE_MODE_PROGRESSIVE,
        remaining: {
            useDefinedTrackStyle: remaining.useDefinedTrackStyle !== false,
            color:                remaining.color ?? DEFAULT_REPLAY_TRACE.remaining.color,
            opacity:              clampJourneyReplayNumber(
                remaining.opacity,
                DEFAULT_REPLAY_TRACE.remaining.opacity,
                0,
                1,
            ),
        },
    }
}

export const normalizeJourneyReplaySmoothing = (smoothing = {}) => normalizeTrackRenderSmoothing(
    smoothing,
    DEFAULT_REPLAY_SMOOTHING,
)

/**
 * Normalizes the FT marker mode and optional override position.
 * The runtime uses this shape directly to keep the drawer, store, and Cesium in sync.
 */
export const normalizeJourneyReplayMarker = (marker = {}) => ({
    mode: marker?.mode === REPLAY_MARKER_MODE_NAVIGATION
          ? REPLAY_MARKER_MODE_NAVIGATION
          : marker?.mode === REPLAY_MARKER_MODE_HYSTERESIS || marker?.mode === 'centered'
            ? REPLAY_MARKER_MODE_HYSTERESIS
            : REPLAY_MARKER_MODE_TRACE,
    position: marker?.position && Number.isFinite(Number(marker.position.longitude)) && Number.isFinite(Number(marker.position.latitude))
              ? {
                  longitude: Number(marker.position.longitude),
                  latitude:  Number(marker.position.latitude),
                  altitude:  Number.isFinite(Number(marker.position.altitude ?? marker.position.height))
                             ? Number(marker.position.altitude ?? marker.position.height)
                             : null,
              }
              : null,
})

/**
 * Normalizes the FT camera payload used by the drawer and the Cesium runtime.
 *
 * `altitudeMode` switches how the single persisted altitude is interpreted:
 * - `constant`: absolute camera altitude.
 * - `ground-offset`: altitude above the rendered replay marker/terrain at the
 *   marker position, never above the terrain below the displaced camera.
 *
 * `hysteresis` drives the Dynamic mode:
 * - `marginRatio`: inner safe zone width/height margin on each side.
 * - `zone`: outer viewport crop rectangle, expressed as normalized top/left/width/height.
 * - `easing`: smoothness of the recenter flight.
 *
 * `cameraAngle` is the camera's position azimuth relative to the route tangent.
 * The camera view always faces back toward the replay anchor.
 * `canDrift`, `canFixHiddenMarker`, and `canRoll` gate the corresponding
 * replay camera behaviours while keeping them enabled by default. Sensitivity
 * values scale the corresponding motion without changing the default output.
 *
 */
export const normalizeJourneyReplayCamera = (camera = {}) => ({
    cameraAngle: wrappedReplayCameraAngle(
        finiteNumber(camera?.cameraAngle) !== null
            ? camera.cameraAngle
            : camera?.positionMode === REPLAY_CAMERA_POSITION_AHEAD
                ? clampJourneyReplayNumber(
                    camera?.headingOffset,
                    0,
                    REPLAY_CAMERA_HEADING_OFFSET_MIN,
                    REPLAY_CAMERA_HEADING_OFFSET_MAX,
                )
                : camera?.positionMode === REPLAY_CAMERA_POSITION_BEHIND
                    ? 180 + clampJourneyReplayNumber(
                        camera?.headingOffset,
                        0,
                        REPLAY_CAMERA_HEADING_OFFSET_MIN,
                        REPLAY_CAMERA_HEADING_OFFSET_MAX,
                    )
                    : DEFAULT_REPLAY_CAMERA.cameraAngle,
    ),
    altitudeMode: camera?.altitudeMode === REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET
                  ? REPLAY_CAMERA_ALTITUDE_GROUND_OFFSET
                  : REPLAY_CAMERA_ALTITUDE_CONSTANT,
    altitude:     clampJourneyReplayNumber(
        camera?.altitude ?? camera?.groundOffset,
        DEFAULT_REPLAY_CAMERA.altitude,
        10,
        100000,
        true,
    ),
    pitch:        clampJourneyReplayNumber(camera?.pitch, DEFAULT_REPLAY_CAMERA.pitch, -89, -5, true),
    debug:         camera?.debug === true,
    canDrift:      camera?.canDrift !== false,
    canFixHiddenMarker: camera?.canFixHiddenMarker !== false,
    canRoll:       camera?.canRoll !== false,
    driftSensitivity: clampJourneyReplayNumber(
        camera?.driftSensitivity,
        DEFAULT_REPLAY_CAMERA.driftSensitivity,
        REPLAY_CAMERA_SENSITIVITY_MIN,
        REPLAY_CAMERA_SENSITIVITY_MAX,
    ),
    rollSensitivity: clampJourneyReplayNumber(
        camera?.rollSensitivity,
        DEFAULT_REPLAY_CAMERA.rollSensitivity,
        REPLAY_CAMERA_SENSITIVITY_MIN,
        REPLAY_CAMERA_SENSITIVITY_MAX,
    ),
    pitchCorrectionSensitivity: clampJourneyReplayNumber(
        camera?.pitchCorrectionSensitivity,
        DEFAULT_REPLAY_CAMERA.pitchCorrectionSensitivity,
        REPLAY_CAMERA_SENSITIVITY_MIN,
        REPLAY_CAMERA_SENSITIVITY_MAX,
    ),
    previewMode:   REPLAY_CAMERA_PREVIEW_MODE_TERRAIN,
    playback:      {
        tilePreloadHorizonMs: clampJourneyReplayNumber(
            camera?.playback?.tilePreloadHorizonMs,
            DEFAULT_REPLAY_CAMERA.playback.tilePreloadHorizonMs,
            REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MIN_MS,
            REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MAX_MS,
            true,
        ),
    },
    hysteresis:   (() => {
        const zone = normalizeJourneyReplayToleranceZone(camera?.hysteresis?.zone, DEFAULT_REPLAY_CAMERA.hysteresis.zone)
        return {
            zone,
            marginRatio:   normalizeJourneyReplayHysteresisMarginRatio(
                zone,
                camera?.hysteresis?.marginRatio,
                clampJourneyReplayNumber(
                    camera?.hysteresis?.marginRatio,
                    DEFAULT_REPLAY_CAMERA.hysteresis.marginRatio,
                    REPLAY_HYSTERESIS_MARGIN_RATIO_MIN,
                    REPLAY_HYSTERESIS_MARGIN_RATIO_MAX,
                ),
            ),
            easing:        clampJourneyReplayNumber(
                camera?.hysteresis?.easing,
                DEFAULT_REPLAY_CAMERA.hysteresis.easing,
                REPLAY_HYSTERESIS_EASING_MIN,
                REPLAY_HYSTERESIS_EASING_MAX,
            ),
        }
    })(),
})

/**
 * Apply one arrow-key adjustment to replay camera settings.
 *
 * Left/right change the camera position azimuth. Up/down adjust camera pitch.
 *
 * @param {Object} camera - Current replay camera settings.
 * @param {string} key - Browser keyboard key.
 * @param {number} rotationStepDegrees - Azimuth adjustment in degrees.
 * @returns {Object|null} Updated normalized camera settings, or null when the key is unrelated.
 */
export const replayCameraSettingsFromArrowKey = (
    camera,
    key,
    rotationStepDegrees = REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.normal,
) => {
    const current = normalizeJourneyReplayCamera(camera)
    const next = {...current}
    const rotationStep = Number.isFinite(rotationStepDegrees) && rotationStepDegrees > 0
        ? rotationStepDegrees
        : REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.normal
    switch (key) {
        case 'ArrowUp':
            next.pitch = clampJourneyReplayNumber(current.pitch + REPLAY_CAMERA_KEYBOARD_PITCH_STEP_DEGREES, current.pitch, -89, -5)
            break
        case 'ArrowDown':
            next.pitch = clampJourneyReplayNumber(current.pitch - REPLAY_CAMERA_KEYBOARD_PITCH_STEP_DEGREES, current.pitch, -89, -5)
            break
        case 'ArrowRight':
            next.cameraAngle = wrappedReplayAngle(current.cameraAngle, rotationStep, REPLAY_CAMERA_ANGLE_MIN, REPLAY_CAMERA_ANGLE_MAX)
            break
        case 'ArrowLeft':
            next.cameraAngle = wrappedReplayAngle(current.cameraAngle, -rotationStep, REPLAY_CAMERA_ANGLE_MIN, REPLAY_CAMERA_ANGLE_MAX)
            break
        default:
            return null
    }
    return normalizeJourneyReplayCamera(next)
}

export const normalizeJourneyReplayReadiness = (readiness = {}) => {
    const policy = [
        REPLAY_READINESS_POLICY_OFF,
        REPLAY_READINESS_POLICY_ADAPTIVE,
        REPLAY_READINESS_POLICY_STRICT,
        REPLAY_READINESS_POLICY_CUSTOM,
    ].includes(readiness?.policy)
        ? readiness.policy
        : DEFAULT_REPLAY_READINESS.policy

    return {
        enabled: readiness?.enabled !== false,
        policy,
        knownFootprintTimeoutMs: clampJourneyReplayNumber(
            readiness?.knownFootprintTimeoutMs,
            DEFAULT_REPLAY_READINESS.knownFootprintTimeoutMs,
            0,
            1000,
            true,
        ),
        movingTimeoutMs: clampJourneyReplayNumber(
            readiness?.movingTimeoutMs,
            DEFAULT_REPLAY_READINESS.movingTimeoutMs,
            0,
            5000,
            true,
        ),
        settledTimeoutMs: clampJourneyReplayNumber(
            readiness?.settledTimeoutMs,
            DEFAULT_REPLAY_READINESS.settledTimeoutMs,
            0,
            10000,
            true,
        ),
        prewarmEnabled: readiness?.prewarmEnabled !== false,
    }
}

export const normalizeJourneyReplaySettings = (settings = {}) => {
    const userMode = settings?.userMode === REPLAY_USER_MODE_EXPERT
        ? REPLAY_USER_MODE_EXPERT
        : REPLAY_USER_MODE_BASIC
    const duration = finiteNumber(settings?.duration) ?? DEFAULT_REPLAY_DURATION
    const clips = normalizeJourneyReplayClips(settings?.clips)
    const timelineSettings = settings?.timeline && typeof settings.timeline === 'object'
        ? settings.timeline
        : null
    const camBallVisibility = {
        ...(typeof settings?.camBallVisibility?.basic === 'boolean'
            ? {basic: settings.camBallVisibility.basic}
            : {}),
        ...(typeof settings?.camBallVisibility?.expert === 'boolean'
            ? {expert: settings.camBallVisibility.expert}
            : {}),
    }
    const cameraPositioningVisibility = {
        ...(typeof settings?.cameraPositioningVisibility?.basic === 'boolean'
            ? {basic: settings.cameraPositioningVisibility.basic}
            : {}),
        ...(typeof settings?.cameraPositioningVisibility?.expert === 'boolean'
            ? {expert: settings.cameraPositioningVisibility.expert}
            : {}),
    }

    return {
        userMode,
        preparationHeaderPosition: settings?.preparationHeaderPosition === 'bottom' ? 'bottom' : 'top',
        ...(Object.keys(camBallVisibility).length > 0 ? {camBallVisibility} : {}),
        ...(Object.keys(cameraPositioningVisibility).length > 0 ? {cameraPositioningVisibility} : {}),
        ...(typeof settings?.camPreviewVisible === 'boolean'
            ? {camPreviewVisible: settings.camPreviewVisible}
            : {}),
        basic:      getBasicReplaySettings(settings)
                    ? JSON.parse(JSON.stringify(getBasicReplaySettings(settings)))
                    : null,
        duration:    Math.max(1, duration),
        poiDistance: clampJourneyReplayNumber(
            settings?.poiDistance,
            DEFAULT_REPLAY_POI_DISTANCE,
            1,
            100000,
            true,
        ),
        direction:   Number(settings?.direction) < 0 ? -1 : 1,
        loop:        settings?.loop === true,
        scope:       typeof settings?.scope === 'string' && settings.scope.trim() !== ''
                     ? settings.scope
                     : DEFAULT_REPLAY_SCOPE,
        hideOtherJourneys: settings?.hideOtherJourneys === true,
        inheritHideOtherJourneys: settings?.inheritHideOtherJourneys !== false,
        hideAllPoisDuringJourneyReplay: settings?.hideAllPoisDuringJourneyReplay === true,
        animateAllPoisDuringJourneyReplay: settings?.animateAllPoisDuringJourneyReplay === true,
        sampleCount: normalizeReplaySampleCount(settings?.sampleCount),
        sampleIntervalSeconds: normalizeReplaySampleIntervalSeconds(settings?.sampleIntervalSeconds),
        recordingSync: settings?.recordingSync === true,
        includeHiddenTracks: settings?.includeHiddenTracks === true,
        readiness:   normalizeJourneyReplayReadiness(settings?.readiness),
        ...(settings?.nightReplay !== undefined ? {
            nightReplay: normalizeJourneyReplayNightSettings(settings.nightReplay),
        } : {}),
        progression: normalizeJourneyReplayProgressionStyle(settings?.progression),
        profileInfo: normalizeJourneyReplayProfileInfo(settings?.profileInfo),
        trace:       normalizeJourneyReplayTrace(settings?.trace),
        smoothing:   normalizeJourneyReplaySmoothing(settings?.smoothing),
        marker:      normalizeJourneyReplayMarker(settings?.marker),
        camera:      normalizeJourneyReplayCamera({
            ...(settings?.camera ?? {}),
        }),
        clips:       clips,
        ...(timelineSettings ? {
            timeline: {
                zoomPercent: Number.isFinite(Number(timelineSettings.zoomPercent))
                    ? Number(timelineSettings.zoomPercent)
                    : 0,
                verticalScrollTop: Math.max(
                    0,
                    Number.isFinite(Number(timelineSettings.verticalScrollTop))
                        ? Number(timelineSettings.verticalScrollTop)
                        : 0,
                ),
                currentTimeMillis: Math.max(
                    0,
                    Number.isFinite(Number(timelineSettings.currentTimeMillis))
                        ? Number(timelineSettings.currentTimeMillis)
                        : 0,
                ),
            },
        } : {}),
    }
}

const resolveReplayBasicSettingsForRuntime = ({journey, user} = {}) => {
    const product = defaultJourneyReplayBasicSettings()
    const cameraSettings = {
        ...product.camera,
        ...(user?.camera ?? {}),
        ...(journey?.camera ?? {}),
        altitude: finiteNumber(journey?.camera?.altitude ?? journey?.camera?.groundOffset)
            ?? product.camera.altitude,
        pitch: finiteNumber(journey?.camera?.pitch) ?? product.camera.pitch,
        cameraAngle: replayCameraAngleFromJourney(journey?.camera) ?? REPLAY_INITIAL_CAMERA_ANGLE,
        canDrift: false,
        canRoll: false,
    }
    const camera = normalizeJourneyReplayCamera(cameraSettings)
    const marker = normalizeJourneyReplayMarker({
        ...product.marker,
        ...(user?.marker ?? {}),
        ...(journey?.marker ?? {}),
    })
    const trace = normalizeJourneyReplayTrace({
        ...product.trace,
        ...(user?.trace ?? {}),
        ...(journey?.trace ?? {}),
    })
    const presentation = resolveBasicReplayPresentation({
        ...(user?.presentation ?? {}),
        ...(journey?.presentation ?? {}),
    }, product.presentation)

    return {
        ...normalizeReplayPOIBehavior({
            ...product,
            ...(user ?? {}),
            ...(journey ?? {}),
        }),
        duration: normalizeBasicReplayDuration(journey?.duration ?? user?.duration ?? product.duration),
        endFocus: normalizeBasicReplayEndFocus({
            ...(product.endFocus ?? {}),
            ...(user?.endFocus ?? {}),
            ...(journey?.endFocus ?? {}),
        }),
        sampleCount: normalizeReplaySampleCount(
            journey?.sampleCount ?? user?.sampleCount ?? product.sampleCount ?? DEFAULT_REPLAY_SAMPLE_COUNT,
        ),
        ...resolveReplaySampleSelection({journey, user, product}),
        includeHiddenTracks: false,
        readiness: {
            ...product.readiness,
            ...(user?.readiness ?? {}),
            ...(journey?.readiness ?? {}),
            enabled: false,
            prewarmEnabled: false,
        },
        camera,
        marker,
        trace,
        presentation,
    }
}

const cameraPresetKeyFromHysteresis = hysteresis => REPLAY_CAMERA_PRESETS.find(preset => {
    const presetHysteresis = preset.camera?.hysteresis ?? {}
    return presetHysteresis.marginRatio === hysteresis?.marginRatio
        && presetHysteresis.easing === hysteresis?.easing
})?.key ?? REPLAY_CAMERA_PRESET_CUSTOM

export const getJourneyReplayCameraPresetKey = (camera = {}) => {
    const normalized = normalizeJourneyReplayCamera(camera)
    return cameraPresetKeyFromHysteresis(normalized.hysteresis)
}

export const getJourneyReplayCameraPresetUpdates = presetKey => {
    const preset = REPLAY_CAMERA_PRESETS.find(item => item.key === presetKey)
    return preset ? {
        hysteresis: {
            ...preset.camera.hysteresis,
        },
    } : null
}

export const getJourneyReplaySettings = ({journey = currentReplayJourney()} = {}) => normalizeJourneyReplaySettings(
    (() => {
        const replaySource = globalThis.lgs?.settings?.ui?.replay
            ?? globalThis.lgs?.configuration?.ui?.replay
        const settings = normalizeJourneyReplaySettings(
            {
                ...(replaySource ?? {}),
                userMode: resolveJourneyReplayUserMode({
                    settings: replaySource,
                    replay: globalThis.lgs?.stores?.replay,
                }),
            },
        )
        const journeyReplay = journey?.replay
        const nightReplay = normalizeJourneyReplayNightSettings(journeyReplay?.nightReplay)
        const basic = resolveReplayBasicSettingsForRuntime({
            journey: getBasicReplaySettings(journeyReplay),
            user: getBasicReplaySettings(settings),
        })
        if (settings.userMode === REPLAY_USER_MODE_BASIC) {
            return {
                ...settings,
                basic,
                nightReplay,
                duration: basic.duration,
                sampleCount: basic.sampleCount,
                sampleIntervalSeconds: basic.sampleIntervalSeconds,
                includeHiddenTracks: basic.includeHiddenTracks,
                readiness: normalizeJourneyReplayReadiness(basic.readiness),
                camera: {...basic.camera, debug: true},
                marker: basic.marker,
                trace: basic.trace,
                progression: basic.presentation.progression,
                profileInfo: basic.presentation.profileInfo,
            }
        }

        const expert = journeyReplay?.expert
        const expertCamera = expert?.camera ?? journeyReplay?.camera ?? {}
        const camera = normalizeJourneyReplayCamera({
            ...settings.camera,
            ...expertCamera,
            altitude: finiteNumber(expertCamera.altitude ?? expertCamera.groundOffset)
                ?? DEFAULT_REPLAY_CAMERA.altitude,
            pitch: finiteNumber(expertCamera.pitch) ?? DEFAULT_REPLAY_CAMERA.pitch,
            cameraAngle: replayCameraAngleFromJourney(expertCamera)
                ?? REPLAY_INITIAL_CAMERA_ANGLE,
        })
        return {
            ...settings,
            nightReplay,
            camera,
            ...(expert ? {
                progression: expert.progression ?? settings.progression,
                profileInfo: expert.profileInfo ?? settings.profileInfo,
            } : {}),
        }
    })(),
)

export const ensureJourneyReplaySettings = ({resetTransient = false} = {}) => {
    const ui = globalThis.lgs?.settings?.ui
    if (!ui) {
        return defaultJourneyReplaySettings()
    }

    const replay = normalizeJourneyReplaySettings(ui.replay)
    replay.camera = toGlobalReplayCameraSettings(replay.camera)
    if (replay.basic?.camera && typeof replay.basic.camera === 'object') {
        replay.basic.camera = toGlobalReplayCameraSettings(replay.basic.camera)
    }
    ui.replay = replay
    if (resetTransient) {
        ui.replay.recordingSync = false
    }
    return ui.replay
}
