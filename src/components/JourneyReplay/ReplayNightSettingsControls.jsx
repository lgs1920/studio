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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES,
    JOURNEY_REPLAY_MOON_PHASE_PRESETS,
    resolveJourneyReplayMoonPhaseForKey,
    resolveJourneyReplaySkyState,
} from '@Core/ui/replay/JourneyReplayMoonPhase'
import {normalizeJourneyReplayNightSettings} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {normalizeAppWeatherSettings} from '@Core/ui/AppWeatherSettings'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {
    formatReplayDateTimeInput,
    normalizeReplayDepartureTimestamp,
    parseReplayDateTimeInput,
} from '@Core/ui/replay/ReplayDateTime'
import {WEATHER_SETTINGS_DRAWER} from '@Core/constants'
import {WaButton, WaIcon, WaInput, WaOption, WaSelect, WaSlider} from '@awesome.me/webawesome/dist/react'
import {useJourneyTimeZone} from '@Components/Stats/dynamicTimeWidgetUtils'
import {LGS1920_ICON_LIBRARY} from '@Utils/useWebAwesomeKits'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {memo, useEffect, useState} from 'react'
import './ReplayNightSettingsControls.css'

const EMPTY_WEATHER_SETTINGS = Object.freeze({})

/** Read a finite numeric value from the native Web Awesome slider event. */
const getNumericValue = event => {
    const rawValue = event?.currentTarget?.value ?? event?.target?.value ?? event?.detail?.value
    const value = Number(rawValue)
    return Number.isFinite(value) ? value : null
}

/** Read a string value from a native Web Awesome input event. */
const getStringValue = event => String(event?.currentTarget?.value ?? event?.target?.value ?? '')

/** Render the shared night lighting controls used by Basic and Expert Replay drawers. */
export const ReplayNightSettingsControls = memo(({
    settings,
    disabled = false,
    sample = null,
    journeyDate = null,
    replayActive = false,
    journeySlug = null,
    departureCoordinates = null,
    longitude = 0,
    latitude = 0,
    onSettingsChange,
    onSettingsCommit,
}) => {
    const nightReplay = normalizeJourneyReplayNightSettings(settings)
    const weatherSnapshot = useOptionalSnapshot(lgs.settings.ui.weather, EMPTY_WEATHER_SETTINGS)
    const globalCloudLighting = normalizeAppWeatherSettings(weatherSnapshot).cloud
    const lightEffectsEnabled = globalCloudLighting.lightEffectEnabled
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: departureCoordinates})
    const [now, setNow] = useState(() => Date.now())
    const departureTimestamp = normalizeReplayDepartureTimestamp(nightReplay.departureTimestamp)
    const sourceDepartureTimestamp = normalizeReplayDepartureTimestamp(journeyDate?.start)
    const departureInputKey = `${departureTimestamp ?? ''}:${sourceDepartureTimestamp ?? ''}:${timeZone}`
    const [departureDraft, setDepartureDraft] = useState(null)
    const formattedDepartureTimestamp = formatReplayDateTimeInput(
        departureTimestamp ?? sourceDepartureTimestamp,
        timeZone,
    )
    const departureInputValue = departureDraft?.key === departureInputKey
        ? departureDraft.value
        : formattedDepartureTimestamp
    const currentSkySample = !replayActive && departureTimestamp === null
        ? {time: new Date(now), timeMillis: now}
        : sample
    const automaticSkyState = resolveJourneyReplaySkyState({
        sample: currentSkySample,
        journeyDate,
        replayActive: true,
        progress: replayActive ? sample?.progress : null,
        longitude: Number.isFinite(Number(sample?.longitude)) ? Number(sample.longitude) : longitude,
        latitude: Number.isFinite(Number(sample?.latitude)) ? Number(sample.latitude) : latitude,
        now,
        departureTimestamp,
    })
    const configuredMoonPhase = nightReplay.lightingMode === 'auto' || globalCloudLighting.moonPhase === 'auto'
        ? automaticSkyState.moonPhase
        : resolveJourneyReplayMoonPhaseForKey(globalCloudLighting.moonPhase)
    const skyState = {...automaticSkyState, moonPhase: configuredMoonPhase}
    const moonPhaseIntensity = (nightReplay.lightingMode === 'fixed'
        ? 100 - (skyState.moonPhase.illumination * 70)
        : nightReplay.moonPhaseIntensities[skyState.moonPhase.presetKey])
        ?? DEFAULT_JOURNEY_REPLAY_MOON_PHASE_INTENSITIES[skyState.moonPhase.presetKey]
    const automaticNightFactor = Math.min(1, Math.max(0, 1 - ((Number(skyState.elevation) + 6) / 6)))
    const nightFactor = nightReplay.lightingMode === 'fixed'
        ? Number(globalCloudLighting.nightViewEnabled) * automaticNightFactor
        : automaticNightFactor
    const effectiveNightIntensity = Math.round(
        nightReplay.intensity
        * moonPhaseIntensity / 100
        * nightFactor
        * globalCloudLighting.moonIntensity,
    )
    const skyLabel = skyState.night ? 'Night' : skyState.twilight ? 'Twilight' : 'Daylight'
    const moonPositionLabel = globalCloudLighting.moonPositionMode === 'manual'
        ? `Manual ${Math.round(globalCloudLighting.moonAzimuth)}° / ${Math.round(globalCloudLighting.moonElevation)}°`
        : 'Follow scene time'
    const timeLabel = new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
    }).format(new Date(skyState.timestamp))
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

    /** Commit a date and time in the departure location's time zone. */
    const commitDepartureDateTime = event => {
        const value = getStringValue(event)
        setDepartureDraft({key: departureInputKey, value})
        if (!value) {
            commitSetting({departureTimestamp: null})
            return
        }

        const timestamp = parseReplayDateTimeInput(value, timeZone)
        if (timestamp !== null) {
            commitSetting({departureTimestamp: timestamp})
        }
    }

    /** Restore the original Journey departure timestamp in Replay and the Date widget. */
    const clearDepartureDateTime = () => {
        setDepartureDraft({
            key: departureInputKey,
            value: formatReplayDateTimeInput(sourceDepartureTimestamp, timeZone),
        })
        commitSetting({departureTimestamp: null})
    }

    /** Open the shared global Weather settings above the active Replay drawer. */
    const openFixedLightingSettings = () => {
        globalThis.__?.ui?.drawerManager?.open?.(WEATHER_SETTINGS_DRAWER, {
            stacked: true,
            tab: 'sun',
            returnToReplay: true,
        })
    }

    /** Store the selected Replay lighting mode and open Weather controls for Fixed. */
    const changeLightingMode = event => {
        const lightingMode = getStringValue(event)
        commitSetting({lightingMode})
        if (lightingMode === 'fixed') {
            openFixedLightingSettings()
        }
    }

    return (
        <section className="replay-style-subsection replay-night-settings" aria-label="Replay lighting settings">
            <WaInput
                className="replay-night-departure-input"
                type="datetime-local"
                label="Replay departure date and time"
                label-at-start
                size="s"
                value={departureInputValue}
                disabled={disabled}
                withClear
                onInput={event => setDepartureDraft({key: departureInputKey, value: getStringValue(event)})}
                onChange={commitDepartureDateTime}
                onWaClear={clearDepartureDateTime}
            />
            <div className="replay-fieldset">
                <WaSelect
                    className="replay-night-mode-select"
                    label="Lighting mode"
                    label-at-start
                    size="s"
                    value={nightReplay.lightingMode}
                    disabled={disabled || !lightEffectsEnabled}
                    onChange={changeLightingMode}
                >
                    <WaOption value="auto">Auto</WaOption>
                    <WaOption value="fixed">Fixed</WaOption>
                </WaSelect>
                {lightEffectsEnabled && (
                    <div
                        className={`replay-night-realtime-status replay-night-realtime-status--${skyState.night ? 'night' : skyState.twilight ? 'twilight' : 'day'}`}
                        role="status"
                        aria-live="polite"
                    >
                        <span className="replay-night-realtime-status__label">
                            {nightReplay.lightingMode === 'fixed'
                                ? 'Replay time + Weather settings'
                                : replayActive || departureTimestamp !== null ? 'Replay time' : 'Current time'}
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
                        <span>{`Moon illumination ${Math.round(skyState.moonPhase.illumination * 100)}% · Night darkness ${effectiveNightIntensity}%`}</span>
                    </div>
                )}
                {lightEffectsEnabled && nightReplay.lightingMode === 'auto' && (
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
                )}
                {lightEffectsEnabled && nightReplay.lightingMode === 'fixed' && (
                    <div className="replay-night-fixed-controls" aria-label="Global Weather and lighting">
                        <span>{`Replay Sun ${Math.round(skyState.azimuth)}° / ${Math.round(skyState.elevation)}° · ${skyState.moonPhase.label} from Weather · Moon ${Math.round(globalCloudLighting.moonIntensity * 100)}% · Moon position ${moonPositionLabel} · Brightness ${Math.round(globalCloudLighting.sceneBrightness * 100)}%`}</span>
                        <WaButton
                            size="s"
                            appearance="outlined"
                            disabled={disabled || !lightEffectsEnabled}
                            aria-label={UI_ACTIONS.openWeatherLighting.label}
                            onClick={openFixedLightingSettings}
                        >
                            <WaIcon slot="start" {...UI_ACTIONS.openWeatherLighting.icon}/>
                            {UI_ACTIONS.openWeatherLighting.label}
                        </WaButton>
                    </div>
                )}
            </div>
            <div className="replay-fieldset">
                <WaSlider
                    className="replay-night-slider"
                    label="Night intensity"
                    label-at-start
                    size="s"
                    min="0"
                    max="100"
                    step="1"
                    value={nightReplay.intensity}
                    disabled={disabled || !lightEffectsEnabled}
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
                    disabled={disabled || !lightEffectsEnabled}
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
                    disabled={disabled || !lightEffectsEnabled}
                    withTooltip
                    valueFormatter={value => `${Math.round(Number(value) || 10)} m`}
                    onInput={event => updateNumericSetting(event, 'beamDiameterMeters')}
                    onChange={event => commitNumericSetting(event, 'beamDiameterMeters')}
                />
            </div>
        </section>
    )
})
