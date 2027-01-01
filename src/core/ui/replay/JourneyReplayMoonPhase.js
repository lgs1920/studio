/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayMoonPhase.js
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

import {resolveJourneySolarPosition} from '@Core/ui/clouds/SolarPosition'

const MEAN_LUNAR_CYCLE_MILLIS = 29.530588853 * 86400000
const KNOWN_NEW_MOON_TIMESTAMP = Date.UTC(2000, 0, 6, 18, 14)
const MILLIS_PER_DAY = 86400000
const NIGHT_REPLAY_TWILIGHT_ELEVATION = -6

export const JOURNEY_REPLAY_MOON_PHASE_PRESETS = Object.freeze([
    {key: 'newMoon', label: 'New moon', icon: 'moon-new'},
    {key: 'firstQuarter', label: 'First quarter', icon: 'moon-first-quarter'},
    {key: 'fullMoon', label: 'Full moon', icon: 'moon-full'},
    {key: 'lastQuarter', label: 'Last quarter', icon: 'moon-last-quarter'},
])

export const JOURNEY_REPLAY_MOON_PHASES = Object.freeze([
    {key: 'newMoon', presetKey: 'newMoon', label: 'New moon', icon: 'moon-new'},
    {key: 'waxingCrescent', presetKey: 'firstQuarter', label: 'Waxing crescent', icon: 'moon-waxing-crescent'},
    {key: 'firstQuarter', presetKey: 'firstQuarter', label: 'First quarter', icon: 'moon-first-quarter'},
    {key: 'waxingGibbous', presetKey: 'fullMoon', label: 'Waxing gibbous', icon: 'moon-waxing-gibbous'},
    {key: 'fullMoon', presetKey: 'fullMoon', label: 'Full moon', icon: 'moon-full'},
    {key: 'waningGibbous', presetKey: 'lastQuarter', label: 'Waning gibbous', icon: 'moon-waning-gibbous'},
    {key: 'lastQuarter', presetKey: 'lastQuarter', label: 'Last quarter', icon: 'moon-last-quarter'},
    {key: 'waningCrescent', presetKey: 'newMoon', label: 'Waning crescent', icon: 'moon-waning-crescent'},
])

/** Default darkness values for the four Replay moon phases, before global intensity scaling. */
export const DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES = Object.freeze({
    newMoon: 100,
    firstQuarter: 65,
    fullMoon: 30,
    lastQuarter: 65,
})

const JOURNEY_REPLAY_MOON_PHASE_ILLUMINATION = Object.freeze({
    newMoon: 0,
    waxingCrescent: 0.146,
    firstQuarter: 0.5,
    waxingGibbous: 0.854,
    fullMoon: 1,
    waningGibbous: 0.854,
    lastQuarter: 0.5,
    waningCrescent: 0.146,
})

/** Resolve the nearest principal lunar phase for one absolute timestamp. */
export const resolveJourneyReplayMoonPhase = timestamp => {
    const safeTimestamp = Number(timestamp)
    const effectiveTimestamp = Number.isFinite(safeTimestamp) ? safeTimestamp : Date.now()
    const daysSinceNewMoon = ((effectiveTimestamp - KNOWN_NEW_MOON_TIMESTAMP) / MILLIS_PER_DAY)
    const cycleFraction = ((daysSinceNewMoon / (MEAN_LUNAR_CYCLE_MILLIS / MILLIS_PER_DAY)) % 1 + 1) % 1
    const phaseIndex = Math.floor((cycleFraction * JOURNEY_REPLAY_MOON_PHASES.length) + 0.5)
        % JOURNEY_REPLAY_MOON_PHASES.length
    const phase = JOURNEY_REPLAY_MOON_PHASES[phaseIndex]

    return {
        ...phase,
        cycleFraction,
        illumination: (1 - Math.cos(cycleFraction * Math.PI * 2)) / 2,
    }
}

/** Resolve one named lunar phase and its representative illumination. */
export const resolveJourneyReplayMoonPhaseForKey = phaseKey => {
    const phase = JOURNEY_REPLAY_MOON_PHASES.find(candidate => candidate.key === phaseKey)
        ?? JOURNEY_REPLAY_MOON_PHASES.find(candidate => candidate.key === 'fullMoon')

    return {...phase, illumination: JOURNEY_REPLAY_MOON_PHASE_ILLUMINATION[phase.key] ?? 0}
}

/** Resolve replay-time Sun elevation and the corresponding lunar phase at one location. */
export const resolveJourneyReplaySkyState = ({
    sample = null,
    journeyDate = null,
    replayActive = false,
    progress = null,
    longitude = 0,
    latitude = 0,
    now = Date.now(),
    departureTimestamp = null,
} = {}) => {
    const solarPosition = resolveJourneySolarPosition({
        sample,
        journeyDate,
        replayActive,
        progress,
        longitude,
        latitude,
        now,
        departureTimestamp,
    })

    return {
        ...solarPosition,
        moonPhase: resolveJourneyReplayMoonPhase(solarPosition.timestamp),
        daylight: solarPosition.elevation > 0,
        twilight: solarPosition.elevation <= 0 && solarPosition.elevation > NIGHT_REPLAY_TWILIGHT_ELEVATION,
        night: solarPosition.elevation <= NIGHT_REPLAY_TWILIGHT_ELEVATION,
    }
}
