/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayNightSettingsControls.jsx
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
    DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES,
    JOURNEY_REPLAY_MOON_PHASE_PRESETS,
    resolveJourneyReplaySkyState,
} from '@Core/ui/replay/JourneyReplayMoonPhase'
import {normalizeJourneyReplayNightSettings} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {WaIcon, WaSlider, WaSwitch} from '@awesome.me/webawesome/dist/react'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'
import {memo, useEffect, useState} from 'react'
import './ReplayNightSettingsControls.css'

/** Read the checked state from a native Web Awesome change event. */
const getCheckedValue = event => Boolean(event?.currentTarget?.checked ?? event?.target?.checked)

/** Read a finite numeric value from the native Web Awesome slider event. */
const getNumericValue = event => {
    const rawValue = event?.currentTarget?.value ?? event?.target?.value ?? event?.detail?.value
    const value = Number(rawValue)
    return Number.isFinite(value) ? value : null
}

/** Render the shared night lighting controls used by Basic and Expert Replay drawers. */
export const ReplayNightSettingsControls = memo(({
    settings,
    disabled = false,
    sample = null,
    journeyDate = null,
    replayActive = false,
    longitude = 0,
    latitude = 0,
    onSettingsChange,
    onSettingsCommit,
}) => {
    const nightReplay = normalizeJourneyReplayNightSettings(settings)
    const [now, setNow] = useState(() => Date.now())
    const skySample = replayActive
        ? sample
        : {...(sample ?? {}), time: new Date(now), timeMillis: now}
    const skyState = resolveJourneyReplaySkyState({
        sample: skySample,
        journeyDate,
        replayActive: true,
        progress: replayActive ? sample?.progress : null,
        longitude: Number.isFinite(Number(sample?.longitude)) ? Number(sample.longitude) : longitude,
        latitude: Number.isFinite(Number(sample?.latitude)) ? Number(sample.latitude) : latitude,
        now,
    })
    const moonIntensity = nightReplay.moonPhaseIntensities[skyState.moonPhase.presetKey]
        ?? DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES[skyState.moonPhase.presetKey]
    const effectiveNightIntensity = Math.round(nightReplay.intensity * moonIntensity / 100)
    const skyLabel = skyState.night ? 'Night' : skyState.twilight ? 'Twilight' : 'Daylight'
    const timeLabel = new Date(skyState.timestamp).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
    })
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60000)
        return () => window.clearInterval(timer)
    }, [])

    /** Send a slider value only when its native input event contains a valid number. */
    const updateNumericSetting = (event, field) => {
        const value = getNumericValue(event)
        if (value !== null) {
            onSettingsChange?.({[field]: value})
        }
    }

    /** Commit the final slider value before persisting its Journey settings. */
    const commitNumericSetting = (event, field) => {
        updateNumericSetting(event, field)
        onSettingsCommit?.()
    }

    /** Save the latest setting as soon as a control interaction is committed. */
    const commitSetting = updates => {
        if (updates) {
            onSettingsChange?.(updates)
        }
        onSettingsCommit?.()
    }

    return (
        <section className="replay-style-subsection replay-night-settings" aria-label="Night replay settings">
            <WaSwitch
                className="replay-night-switch"
                size="xs"
                label-at-start
                width-auto
                checked={nightReplay.enabled}
                disabled={disabled}
                onChange={event => commitSetting({enabled: getCheckedValue(event)})}
            >
                {'Night replay'}
            </WaSwitch>
            {nightReplay.enabled && (
                <div className="replay-fieldset">
                    <div className={`replay-night-realtime-status replay-night-realtime-status--${skyState.night ? 'night' : skyState.twilight ? 'twilight' : 'day'}`} role="status" aria-live="polite">
                        <span className="replay-night-realtime-status__label">
                            {replayActive ? 'Replay time' : 'Real time'}
                        </span>
                        <span className="replay-night-realtime-status__phase">
                            <WaIcon
                                name={skyState.moonPhase.icon}
                                library={LGS1920_ICON_LIBRARY}
                                variant="regular"
                                label=""
                                aria-hidden="true"
                            />
                            <span>{`${skyLabel} · ${skyState.moonPhase.label} · ${timeLabel}`}</span>
                        </span>
                        <span>{`Night darkness ${effectiveNightIntensity}%`}</span>
                    </div>
                    <div className="replay-night-phase-presets" aria-label="Moon phase darkness presets">
                        {JOURNEY_REPLAY_MOON_PHASE_PRESETS.map(phase => (
                            <span key={phase.key}>
                                <WaIcon
                                    name={phase.icon}
                                    library={LGS1920_ICON_LIBRARY}
                                    variant="regular"
                                    label=""
                                    aria-hidden="true"
                                />
                                {`${phase.label} ${nightReplay.moonPhaseIntensities[phase.key]}%`}
                            </span>
                        ))}
                    </div>
                    <WaSlider
                        className="replay-night-slider"
                        label="Night intensity"
                        label-at-start
                        size="s"
                        min="0"
                        max="100"
                        step="1"
                        value={nightReplay.intensity}
                        disabled={disabled}
                        withTooltip
                        valueFormatter={value => `${Math.round(Number(value) || 0)}%`}
                        onInput={event => updateNumericSetting(event, 'intensity')}
                        onChange={event => commitNumericSetting(event, 'intensity')}
                    />
                    <WaSlider
                        className="replay-night-slider"
                        label="Projector intensity"
                        label-at-start
                        size="s"
                        min="0"
                        max="100"
                        step="1"
                        value={nightReplay.beamIntensity}
                        disabled={disabled}
                        withTooltip
                        valueFormatter={value => `${Math.round(Number(value) || 0)}%`}
                        onInput={event => updateNumericSetting(event, 'beamIntensity')}
                        onChange={event => commitNumericSetting(event, 'beamIntensity')}
                    />
                    <WaSlider
                        className="replay-night-slider"
                        label="Projector diameter (m)"
                        label-at-start
                        size="s"
                        min="10"
                        max="500"
                        step="10"
                        value={nightReplay.beamDiameterMeters}
                        disabled={disabled}
                        withTooltip
                        valueFormatter={value => `${Math.round(Number(value) || 10)} m`}
                        onInput={event => updateNumericSetting(event, 'beamDiameterMeters')}
                        onChange={event => commitNumericSetting(event, 'beamDiameterMeters')}
                    />
                </div>
            )}
        </section>
    )
})
