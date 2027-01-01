/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WeatherSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-26
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import DrawerFooter from '@Components/DrawerFooter'
import { CloudControls, CloudSunControls } from '@Components/MainUI/CloudControls'
import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import { WidgetStabilityIcon } from '@Components/MainUI/widgets/WidgetStabilityIcon'
import PanelActions from '@Components/PanelsActions'
import WaDrawer from '@Components/WaDrawerNonModal'
import {frameSun, orientCameraNorth} from '@Core/ui/clouds/FrameSun'
import { normalizeAppCloudSettings } from '@Core/ui/AppCloudSettings'
import { normalizeAppFogSettings } from '@Core/ui/AppFogSettings'
import { WEATHER_SETTINGS_DRAWER } from '@Core/constants'
import {
    createWeatherSolarPreview,
    resolveJourneyMoonPosition,
    resolveJourneySolarPosition,
    resolveWeatherSolarMode,
    resolveWeatherSolarPreviewTimestamp,
} from '@Core/ui/clouds/SolarPosition'
import {
    formatReplayDateTimeInput,
    parseReplayDateTimeInput,
} from '@Core/ui/replay/ReplayDateTime'
import {
    APP_RELIEF_SHADOW_INTENSITY_RANGE_PERCENT, APP_RELIEF_SHADOW_INTENSITY_STEP_PERCENT,
    APP_FOG_BLEND_STEP, APP_FOG_FADE_HEIGHT_RANGE_M, APP_FOG_FADE_HEIGHT_STEP_M, APP_FOG_HEIGHT_RANGE_M,
    APP_FOG_HEIGHT_STEP_M, APP_FOG_MIN_BAND_HEIGHT, getAppFogFadeLimits,
    APP_SNOW_COVERAGE_RANGE_PERCENT, APP_SNOW_COVERAGE_STEP_PERCENT,
    APP_SNOW_LIGHT_RANGE_PERCENT, APP_SNOW_LIGHT_STEP_PERCENT,
    APP_SNOW_LINE_RANGE_M, APP_SNOW_LINE_STEP_M,
    APP_SNOW_MAX_SLOPE_RANGE_DEG, APP_SNOW_MAX_SLOPE_STEP_DEG, APP_SNOW_TRANSITION_HEIGHT_RANGE_M,
    APP_SNOW_SHADOW_RANGE_PERCENT, APP_SNOW_SHADOW_STEP_PERCENT, APP_SNOW_TRANSITION_HEIGHT_STEP_M,
    normalizeAppSnowSettings, normalizeAppWeatherSettings, snowCoveragePercentToDepthCm,
    snowDepthCmToCoveragePercent,
} from '@Core/ui/AppWeatherSettings'
import { UI_ACTIONS, UI_ICONS } from '@Core/ui/metadata/uiActionCatalog'
import {applyAppReliefShadowSettings} from '@Utils/cesium/ReliefShadowUtils'
import {
    cancelJourneySnowPreview, finishJourneySnowPreview, previewJourneySnowSettings,
} from '@Core/ui/JourneySnowFilter'
import {
    cancelJourneyFogPreview, finishJourneyFogPreview, previewJourneyFogSettings,
} from '@Core/ui/JourneyFogPreview'
import {
    cancelJourneyCloudPreview, finishJourneyCloudPreview, previewJourneyCloudSettings,
} from '@Core/ui/JourneyCloudPreview'
import { ELEVATION_UNITS, INTERNATIONAL, UnitUtils } from '@Utils/UnitUtils'
import {useJourneyTimeZone} from '@Components/Stats/dynamicTimeWidgetUtils'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import {
    WaButton, WaCallout, WaCard, WaDivider, WaIcon, WaInput, WaNumberInput, WaOption, WaSelect, WaSlider,
    WaSwitch, WaTab, WaTabGroup, WaTabPanel, WaTooltip,
} from '@awesome.me/webawesome/dist/react'
import * as Cesium from 'cesium'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSnapshot } from 'valtio'

import './WeatherSettings.css'

const TabGroup = WaTabGroup ?? 'wa-tab-group'
const Tab = WaTab ?? 'wa-tab'
const TabPanel = WaTabPanel ?? 'wa-tab-panel'
const EMPTY_JOURNEY_METRICS = Object.freeze({points: []})
const WEATHER_SOLAR_DATE_LABELS = Object.freeze({
    start: 'Start',
    end: 'Stop',
    median: 'Median',
    custom: 'Define',
})

/** Read the active Cesium clock time for an unpinned Weather preview. */
const getWeatherSceneTimestamp = viewer => {
    const currentTime = viewer?.clock?.currentTime
    if (!currentTime) {
        return Date.now()
    }

    const timestamp = Cesium.JulianDate.toDate(currentTime).getTime()
    return Number.isFinite(timestamp) ? timestamp : Date.now()
}

/** Read the string value from a native Web Awesome select or input event. */
const getWeatherControlString = event => String(event?.detail?.value ?? event?.currentTarget?.value ?? event?.target?.value ?? '')

/** Format a weather slider value with its visible unit. */
const formatWeatherValue = (value, unit) => {
    const formatted = new Intl.NumberFormat('en-US').format(Number(value) || 0)
    return ['°', '%'].includes(unit) ? `${formatted}${unit}` : `${formatted} ${unit}`
}

/** Read a finite numeric value from a Web Awesome weather control event. */
const getWeatherControlNumber = event => {
    const rawValue = event?.detail?.value ?? event?.target?.value
    if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
        return null
    }

    return Number(rawValue)
}

/** Return the selected white-to-gray tint mix for the slider tooltip background. */
const getFogTintTooltipColor = shade => {
    const grayMixPercent = Math.min(100, Math.max(0, Number(shade) * 100))
    return `color-mix(in oklab, var(--wa-color-gray-95) ${100 - grayMixPercent}%, var(--wa-color-gray-70) ${grayMixPercent}%)`
}

/** Render a weather switch in the shared half-label, half-control drawer row. */
const WeatherEnableSwitch = ({id, label, checked, onChange, experimental = false}) => {
    const labelId = `${id}-label`

    /** Forward the visible label click to the Web Awesome switch. */
    const activateSwitch = event => {
        const control = document.getElementById(id)
        if (!control) {
            return
        }

        event.preventDefault()
        control.click()
    }

    return (
        <div className="drawer-horizontal-line two-columns weather-settings-toggle-row">
            <label
                id={labelId}
                className="weather-settings-indicated-label"
                htmlFor={id}
                onClick={activateSwitch}
            >
                {label}
                {experimental && (
                    <WidgetStabilityIcon
                        stability="experimental"
                        label="Experimental feature"
                        tooltip="Experimental feature"
                    />
                )}
            </label>
            <div className="weather-settings-toggle-control">
                <WaSwitch
                    id={id}
                    aria-labelledby={labelId}
                    className="drawer-align-right"
                    size="xs"
                    checked={checked}
                    onChange={onChange}
                >
                    <span className="screen-reader-only">
                        {label}{experimental ? ' (experimental)' : ''}
                    </span>
                </WaSwitch>
            </div>
        </div>
    )
}

/** Render and persist the application-wide weather controls. */
export const WeatherControls = ({returnToReplay = false}) => {
    const weather = useSnapshot(lgs.settings.ui.weather)
    const journey = useProxyValue(
        lgs.stores?.main,
        main => main.theJourney,
        globalThis.lgs?.theJourney ?? null,
    )
    const journeyMetrics = useOptionalSnapshot(journey?.metrics, EMPTY_JOURNEY_METRICS)
    const journeyDate = useMemo(
        () => journeyMetrics.points.length > 0 ? journey?.getDate?.() ?? {} : {},
        [journey, journeyMetrics.points],
    )
    const journeySlug = journey?.slug ?? null
    const hasJourney = Boolean(journeySlug)
    const replay = useOptionalSnapshot(lgs.stores?.replay)
    const replayFrame = replay.dynamicFrameState
    const replayActive = Boolean(
        replayFrame?.active || replay.active || replay.playing || replay.paused || replay.clipSequenceActive,
    )
    const replayAuto = replayActive && replay.nightReplay?.lightingMode !== 'fixed'
    const replaySample = replayFrame?.sample ?? replay.sample ?? replay.liveSample ?? null
    const replayProgress = replayFrame?.progress ?? replay.progress ?? null
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: journeyDate.startCoordinates})
    const globe = lgs.scene?.globe
    const [waterMask, setWaterMask] = useState(globe?.terrainProvider?.hasWaterMask)
    useEffect(() => {
        /** Keep water availability in sync when the terrain provider changes. */
        const refresh = () => setWaterMask(globe?.terrainProvider?.hasWaterMask)
        refresh()
        return globe?.terrainProviderChanged?.addEventListener?.(refresh)
    }, [globe])
    const settings = normalizeAppWeatherSettings(weather)
    const unitSystem = Number(useSnapshot(lgs.settings.unitSystem).current ?? INTERNATIONAL)
    const elevationUnit = ELEVATION_UNITS[unitSystem] ?? ELEVATION_UNITS[INTERNATIONAL]
    const elevationScale = UnitUtils.convert(1).to(elevationUnit)
    const displayElevation = value => Math.round(UnitUtils.convert(value ?? 0).to(elevationUnit))
    const displayElevationStep = value => Math.max(1, Math.round(value * elevationScale))
    const [localSolarPreview, setLocalSolarPreview] = useState(() => createWeatherSolarPreview(journeyDate))
    const solarPreview = useProxyValue(
        lgs.stores?.ui,
        ui => ui.weatherSolarPreview ?? localSolarPreview,
        localSolarPreview,
    )
    const lightTestMode = useProxyValue(
        lgs.stores?.ui,
        ui => ui.weatherLightTestMode,
        null,
    )
    const storedSolarMode = useProxyValue(lgs.stores?.ui, ui => ui.weatherSolarMode, null)
    const storedSceneTimestamp = useProxyValue(lgs.stores?.ui, ui => ui.weatherSceneTimestamp, null)
    const [customDateTimeDraft, setCustomDateTimeDraft] = useState(null)
    const cameraPosition = lgs.viewer?.camera?.positionCartographic
    const routeLongitude = Number(replaySample?.longitude)
    const routeLatitude = Number(replaySample?.latitude)
    const journeyLongitude = Number(journeyDate.startCoordinates?.longitude)
    const journeyLatitude = Number(journeyDate.startCoordinates?.latitude)
    const cameraLongitude = Number(cameraPosition?.longitude) * 180 / Math.PI
    const cameraLatitude = Number(cameraPosition?.latitude) * 180 / Math.PI
    const longitude = Number.isFinite(cameraLongitude)
        ? cameraLongitude
        : Number.isFinite(routeLongitude) ? routeLongitude : Number.isFinite(journeyLongitude) ? journeyLongitude : 0
    const latitude = Number.isFinite(cameraLatitude)
        ? cameraLatitude
        : Number.isFinite(routeLatitude) ? routeLatitude : Number.isFinite(journeyLatitude) ? journeyLatitude : 0
    const usesSceneClock = solarPreview?.mode === 'none'
    const hasStoredSceneTimestamp = storedSceneTimestamp !== null && Number.isFinite(Number(storedSceneTimestamp))
    const sceneTimestamp = usesSceneClock && !replayActive
        ? (hasStoredSceneTimestamp ? Number(storedSceneTimestamp) : getWeatherSceneTimestamp(lgs.viewer))
        : null
    const previewTimestamp = usesSceneClock ? sceneTimestamp : solarPreview?.timestamp
    const solarJourneyDate = usesSceneClock && !replayActive ? null : journeyDate
    const solarPosition = useMemo(() => resolveJourneySolarPosition({
        sample: replaySample,
        journeyDate: solarJourneyDate,
        replayActive,
        progress: replayProgress,
        longitude,
        latitude,
        previewTimestamp,
        previewOverridesReplay: lightTestMode !== null,
    }), [
        previewTimestamp,
        solarJourneyDate,
        latitude,
        lightTestMode,
        longitude,
        replayActive,
        replayProgress,
        replaySample,
    ])
    const moonPosition = useMemo(() => resolveJourneyMoonPosition({
        timestamp: solarPosition.timestamp,
        longitude,
        latitude,
    }), [latitude, longitude, solarPosition.timestamp])
    const weatherTimePreview = solarPreview !== null && solarPreview?.mode !== 'none' && !replayActive
    const followsSolarTime = lightTestMode === null && (replayActive || weatherTimePreview)
    const followsAutomaticLighting = lightTestMode === null && (replayAuto || weatherTimePreview)
    const derivedSolarMode = resolveWeatherSolarMode(solarPosition)
    const previewSolarMode = storedSolarMode ?? derivedSolarMode

    const selectedSolarDateMode = solarPreview?.mode === 'none' || hasJourney || ['now', 'custom'].includes(solarPreview?.mode)
        ? solarPreview?.mode ?? 'now'
        : 'now'
    const selectedSolarDate = ['now', 'none'].includes(selectedSolarDateMode)
        ? ''
        : formatReplayDateTimeInput(solarPreview?.timestamp, timeZone)

    /** Store a temporary solar date without changing persisted Replay settings. */
    const updateSolarPreview = preview => {
        setLocalSolarPreview(preview)
        if (lgs.stores?.ui) {
            lgs.stores.ui.weatherSolarPreview = preview
            lgs.stores.ui.weatherSolarPreviewJourneySlug = journeySlug
            lgs.stores.ui.weatherSolarMode = null
        }
    }

    /** Resolve a selected date preset and send its timestamp to the cloud renderer. */
    const selectSolarDateMode = event => {
        const mode = getWeatherControlString(event)
        if (!['none', 'now', 'start', 'end', 'median', 'custom'].includes(mode)) {
            return
        }

        if (mode === 'none') {
            setCustomDateTimeDraft(null)
            updateSolarPreview({mode, timestamp: null})
            return
        }

        if (mode === 'custom') {
            const timestamp = solarPreview?.mode === 'custom'
                ? solarPreview.timestamp
                : Date.now()
            setCustomDateTimeDraft({raw: null, timestamp})
            updateSolarPreview({mode, timestamp})
            return
        }

        setCustomDateTimeDraft(null)
        const timestamp = resolveWeatherSolarPreviewTimestamp({
            mode,
            journeyDate,
            now: Date.now(),
        })
        if (timestamp === null) {
            return
        }

        updateSolarPreview({mode, timestamp})
    }

    /** Preview one valid custom date and time while preserving incomplete input drafts. */
    const updateCustomDateTime = event => {
        const value = getWeatherControlString(event)
        const timestamp = parseReplayDateTimeInput(value, timeZone)
        setCustomDateTimeDraft({raw: value, timestamp: timestamp ?? solarPreview?.timestamp ?? null})
        if (timestamp !== null) {
            updateSolarPreview({mode: 'custom', timestamp})
        }
    }

    useEffect(() => {
        if (!['start', 'end', 'median'].includes(solarPreview?.mode)) {
            return
        }

        const timestamp = resolveWeatherSolarPreviewTimestamp({mode: solarPreview.mode, journeyDate})
        if (timestamp === null) {
            if (lgs.stores?.ui) {
                const defaultPreview = createWeatherSolarPreview(journeyDate)
                lgs.stores.ui.weatherSolarPreview = defaultPreview
                lgs.stores.ui.weatherSolarPreviewJourneySlug = defaultPreview.mode === 'none' ? null : journeySlug
            }
            return
        }

        if (timestamp !== solarPreview.timestamp && lgs.stores?.ui) {
            lgs.stores.ui.weatherSolarPreview = {...solarPreview, timestamp}
            lgs.stores.ui.weatherSolarPreviewJourneySlug = journeySlug
        }
    }, [journeyDate, journeySlug, solarPreview])

    const [activeTab, setActiveTab] = useState(() => {
        if (returnToReplay) {
            return 'sun'
        }
        if (settings.fog.enabled) {
            return 'fog'
        }
        if (settings.cloud.enabled) {
            return 'cloud'
        }
        if (settings.cloud.lightEffectEnabled) {
            return 'sun'
        }
        return settings.snow.enabled ? 'snow' : 'fog'
    })
    const activeTabRef = useRef(activeTab)
    activeTabRef.current = activeTab

    useEffect(() => {
        if (!lgs.stores?.ui || derivedSolarMode === null) {
            return
        }

        if (lgs.stores.ui.weatherSolarMode !== derivedSolarMode) {
            lgs.stores.ui.weatherSolarMode = derivedSolarMode
        }
    }, [
        derivedSolarMode,
        lightTestMode,
        replaySample?.timeMillis,
        solarPreview?.mode,
        solarPreview?.timestamp,
    ])

    useEffect(() => {
        if (!settings.cloud.lightEffectEnabled
            || lightTestMode !== null
            || (activeTabRef.current !== 'sun' && activeTabRef.current !== 'night')) {
            return
        }

        const solarTab = previewSolarMode === 'night' ? 'night' : 'sun'
        setActiveTab(solarTab)
    }, [lightTestMode, previewSolarMode, settings.cloud.lightEffectEnabled])
    const [tintPreview, setTintPreview] = useState(null)
    const pendingSnowPreview = useRef(null)
    const snowPreviewFrame = useRef(null)
    const pendingFogPreview = useRef(null)
    const fogPreviewFrame = useRef(null)
    const pendingCloudPreview = useRef(null)
    const cloudPreviewFrame = useRef(null)

    /** Normalize and store one weather section through the application settings proxy. */
    const updateSettings = (kind, patch) => {
        const currentSettings = normalizeAppWeatherSettings(lgs.settings.ui.weather)
        const nextSettings = {
            ...currentSettings,
            [kind]: {...currentSettings[kind], ...patch},
        }
        const normalizedSettings = normalizeAppWeatherSettings(nextSettings)
        lgs.settings.ui.weather[kind] = normalizedSettings[kind]
    }

    /** Persist the enabled state of one weather effect. */
    const setEnabled = kind => event => {
        const enabled = event?.target?.checked === true
        if (kind === 'fog' && !enabled) {
            clearFogInputPreview()
        }
        if (kind === 'cloud' && !enabled) {
            clearCloudInputPreview()
        }
        if (enabled) {
            setLightTestMode(null)
            setActiveTab(kind)
        }
        updateSettings(kind, {enabled})
    }

    /** Toggle the solar light effects independently from cloud volume rendering. */
    const setLightEffectEnabled = event => {
        const enabled = event?.target?.checked === true
        updateSettings('cloud', {lightEffectEnabled: enabled})
        if (enabled) {
            if (activeTab !== 'sun') setLightTestMode(null)
            setActiveTab('sun')
        } else if (activeTab === 'sun' || activeTab === 'night') {
            setLightTestMode(null)
            if (fog.enabled) {
                setActiveTab('fog')
            } else if (settings.cloud.enabled) {
                setActiveTab('cloud')
            } else if (snow.enabled) {
                setActiveTab('snow')
            } else {
                setActiveTab('fog')
            }
        }
    }

    /** Persist the global daylight mode and turn off night mode when selected. */
    const setDaylightEnabled = event => {
        const enabled = event?.target?.checked === true
        updateSettings('cloud', {
            daylightEnabled: enabled,
            ...(enabled ? {nightViewEnabled: false} : {}),
        })
    }

    /** Persist the global night mode and turn off daylight mode when selected. */
    const setNightModeEnabled = event => {
        const enabled = event?.target?.checked === true
        updateSettings('cloud', {
            nightViewEnabled: enabled,
            ...(enabled ? {daylightEnabled: false} : {}),
        })
    }

    /** Toggle a temporary Daylight or Night time test without persisting its mode. */
    const setLightTestMode = mode => {
        cancelJourneyCloudPreview()
        if (lgs.stores?.ui) {
            lgs.stores.ui.weatherLightTestMode = mode
        }
    }

    /** Keep manual solar profile selection temporary while the Weather drawer is open. */
    const setPreviewSolarMode = mode => {
        if (mode === 'sunrise' || mode === 'sunset') {
            if (lgs.stores?.ui) {
                lgs.stores.ui.weatherSolarMode = mode
            }
        }
    }

    /** Persist one relief-shadow setting and apply it to the active Cesium scene. */
    const updateReliefShadowSettings = patch => {
        updateSettings('reliefShadows', patch)
        applyAppReliefShadowSettings(
            lgs.scene,
            normalizeAppWeatherSettings(lgs.settings.ui.weather).reliefShadows,
        )
    }

    /** Restore the persisted relief-shadow settings after cancelling slider input. */
    const restoreReliefShadowSettings = () => applyAppReliefShadowSettings(
        lgs.scene,
        normalizeAppWeatherSettings(lgs.settings.ui.weather).reliefShadows,
    )

    /** Preview relief-shadow strength without persisting an unfinished slider edit. */
    const previewReliefShadowIntensity = event => {
        const intensityPercent = getWeatherControlNumber(event)
        if (intensityPercent === null) {
            restoreReliefShadowSettings()
            return
        }

        applyAppReliefShadowSettings(lgs.scene, {
            ...settings.reliefShadows,
            intensityPercent,
        })
    }

    /** Commit relief-shadow strength after the slider value changes. */
    const setReliefShadowIntensity = event => {
        const intensityPercent = getWeatherControlNumber(event)
        if (intensityPercent === null) {
            restoreReliefShadowSettings()
            return
        }

        updateReliefShadowSettings({intensityPercent})
    }

    /** Toggle terrain relief shadows independently from cloud sunlight effects. */
    const setReliefShadowsEnabled = event => {
        updateReliefShadowSettings({enabled: event?.target?.checked === true})
    }

    /** Restore the current shadow strength when Escape cancels slider input. */
    const handleReliefShadowIntensityKeyDown = event => {
        if (event.key === 'Escape') {
            restoreReliefShadowSettings()
        }
    }

    /** Cancel a queued snow preview frame without changing persisted settings. */
    const cancelScheduledSnowPreview = () => {
        if (snowPreviewFrame.current !== null) {
            window.cancelAnimationFrame(snowPreviewFrame.current)
        }
        snowPreviewFrame.current = null
        pendingSnowPreview.current = null
    }

    /** Restore the current persisted snow appearance after an interrupted edit. */
    const clearSnowInputPreview = () => {
        cancelScheduledSnowPreview()
        cancelJourneySnowPreview()
    }

    /** Coalesce live snow values to at most one shader update per animation frame. */
    const scheduleSnowPreview = nextSnow => {
        pendingSnowPreview.current = nextSnow
        if (snowPreviewFrame.current !== null) {
            return
        }

        snowPreviewFrame.current = window.requestAnimationFrame(() => {
            snowPreviewFrame.current = null
            const latestSnow = pendingSnowPreview.current
            pendingSnowPreview.current = null
            if (latestSnow) {
                previewJourneySnowSettings(latestSnow)
            }
        })
    }

    /** Cancel a queued fog preview frame without changing persisted settings. */
    const cancelScheduledFogPreview = () => {
        if (fogPreviewFrame.current !== null) {
            window.cancelAnimationFrame(fogPreviewFrame.current)
        }
        fogPreviewFrame.current = null
        pendingFogPreview.current = null
    }

    /** Restore the current persisted fog appearance after an interrupted edit. */
    const clearFogInputPreview = () => {
        cancelScheduledFogPreview()
        cancelJourneyFogPreview()
        setTintPreview(null)
    }

    /** Coalesce live fog values to at most one shader update per animation frame. */
    const scheduleFogPreview = (nextFog, key) => {
        pendingFogPreview.current = {
            settings: nextFog,
            tintShade: key === 'shade' ? nextFog.shade : undefined,
        }
        if (fogPreviewFrame.current !== null) {
            return
        }

        fogPreviewFrame.current = window.requestAnimationFrame(() => {
            fogPreviewFrame.current = null
            const latestFog = pendingFogPreview.current
            pendingFogPreview.current = null
            if (latestFog) {
                previewJourneyFogSettings(latestFog.settings)
                if (latestFog.tintShade !== undefined) {
                    setTintPreview(latestFog.tintShade)
                }
            }
        })
    }

    /** Cancel a queued cloud preview frame without changing persisted settings. */
    const cancelScheduledCloudPreview = () => {
        if (cloudPreviewFrame.current !== null) {
            window.cancelAnimationFrame(cloudPreviewFrame.current)
        }
        cloudPreviewFrame.current = null
        pendingCloudPreview.current = null
    }

    /** Restore the current persisted cloud appearance after an interrupted edit. */
    const clearCloudInputPreview = () => {
        cancelScheduledCloudPreview()
        cancelJourneyCloudPreview()
    }

    /** Coalesce live cloud values to at most one renderer update per animation frame. */
    const scheduleCloudPreview = nextCloud => {
        pendingCloudPreview.current = nextCloud
        if (cloudPreviewFrame.current !== null) {
            return
        }

        cloudPreviewFrame.current = window.requestAnimationFrame(() => {
            cloudPreviewFrame.current = null
            const latestCloud = pendingCloudPreview.current
            pendingCloudPreview.current = null
            if (latestCloud) {
                previewJourneyCloudSettings(latestCloud)
            }
        })
    }

    /** Preview a cloud patch while leaving persisted settings unchanged. */
    const previewCloudInput = patch => {
        if (!patch || typeof patch !== 'object') {
            clearCloudInputPreview()
            return
        }

        const currentCloud = normalizeAppCloudSettings(lgs.settings.ui.weather.cloud)
        scheduleCloudPreview(normalizeAppCloudSettings({...currentCloud, ...patch}))
    }

    /** Commit a cloud patch after cancelling its pending preview update. */
    const commitCloudInput = patch => {
        cancelScheduledCloudPreview()
        updateSettings('cloud', patch)
        finishJourneyCloudPreview()
    }

    /** Build temporary input handlers that commit a fog setting only on change. */
    const createFogInputHandlers = (key, convertValue = value => value) => {
        const getPatch = event => {
            const rawValue = event?.detail?.value ?? event?.target?.value
            if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
                return null
            }

            return {[key]: convertValue(Number(rawValue))}
        }

        return {
            onInput: event => {
                const patch = getPatch(event)
                if (!patch) {
                    clearFogInputPreview()
                    return
                }

                const currentFog = normalizeAppFogSettings(lgs.settings.ui.weather.fog)
                scheduleFogPreview(normalizeAppFogSettings({...currentFog, ...patch}), key)
            },
            onChange: event => {
                const patch = getPatch(event)
                cancelScheduledFogPreview()
                if (!patch) {
                    cancelJourneyFogPreview()
                    setTintPreview(null)
                    return
                }

                updateSettings('fog', patch)
                finishJourneyFogPreview()
                setTintPreview(null)
            },
            onBlur: clearFogInputPreview,
            onPointerCancel: clearFogInputPreview,
            onKeyDown: event => {
                if (event.key === 'Escape') {
                    clearFogInputPreview()
                }
            },
        }
    }

    /** Build temporary input handlers that commit a snow setting only on change. */
    const createSnowInputHandlers = (key, convertValue = value => value) => {
        const getPatch = event => {
            const rawValue = event?.detail?.value ?? event?.target?.value
            if (rawValue === '' || rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
                return null
            }

            return {[key]: convertValue(Number(rawValue))}
        }

        return {
            onInput: event => {
                const patch = getPatch(event)
                if (!patch) {
                    clearSnowInputPreview()
                    return
                }

                const currentSnow = normalizeAppSnowSettings(lgs.settings.ui.weather.snow)
                scheduleSnowPreview(normalizeAppSnowSettings({...currentSnow, ...patch}))
            },
            onChange: event => {
                const patch = getPatch(event)
                cancelScheduledSnowPreview()
                if (!patch) {
                    cancelJourneySnowPreview()
                    return
                }

                updateSettings('snow', patch)
                finishJourneySnowPreview()
            },
            onBlur: clearSnowInputPreview,
            onPointerCancel: clearSnowInputPreview,
            onKeyDown: event => {
                if (event.key === 'Escape') {
                    clearSnowInputPreview()
                }
            },
        }
    }

    useEffect(() => () => clearSnowInputPreview(), [])
    useEffect(() => () => clearFogInputPreview(), [])
    useEffect(() => () => clearCloudInputPreview(), [])

    const snow = settings.snow
    const fog = settings.fog
    const fogFadeLimits = getAppFogFadeLimits(fog)
    const tintColor = getFogTintTooltipColor(tintPreview ?? fog.shade)
    const snowCoverageHandlers = createSnowInputHandlers('depthCm', snowCoveragePercentToDepthCm)
    const snowLimitHandlers = createSnowInputHandlers('snowLineM', value => value / elevationScale)
    const snowTransitionHandlers = createSnowInputHandlers('transitionHeightM', value => value / elevationScale)
    const snowSlopeHandlers = createSnowInputHandlers('maxSlopeDeg')
    const snowLightHandlers = createSnowInputHandlers('lightPercent')
    const snowShadowHandlers = createSnowInputHandlers('shadowPercent')
    const fogMinHeightHandlers = createFogInputHandlers('minHeight', value => value / elevationScale)
    const fogMaxHeightHandlers = createFogInputHandlers('maxHeight', value => value / elevationScale)
    const fogBottomFadeHandlers = createFogInputHandlers('bottomFadeHeight', value => value / elevationScale)
    const fogTopFadeHandlers = createFogInputHandlers('topFadeHeight', value => value / elevationScale)
    const fogIntensityHandlers = createFogInputHandlers('intensity', value => value / 100)
    const fogContinuityHandlers = createFogInputHandlers('continuity', value => value / 100)
    const fogTintHandlers = createFogInputHandlers('shade', value => value / 100)

    useEffect(() => {
        if (!fog.enabled) {
            clearFogInputPreview()
        }
    }, [fog.enabled])

    useEffect(() => {
        if (!settings.cloud.enabled) {
            clearCloudInputPreview()
        }
    }, [settings.cloud.enabled])

    /** Keep the controlled tab selection aligned with Web Awesome's native tab events. */
    const handleTabShow = event => {
        const name = event.detail?.name
        if (name === 'snow' || name === 'fog' || name === 'cloud' || name === 'sun' || name === 'night') {
            if (name !== activeTab) setLightTestMode(null)
            setActiveTab(name)
        }
    }

    useEffect(() => {
        if (returnToReplay) {
            return
        }

        if (fog.enabled && !settings.cloud.enabled) {
            setActiveTab('fog')
        } else if (settings.cloud.enabled && !fog.enabled) {
            setActiveTab('cloud')
        }
    }, [returnToReplay, fog.enabled, settings.cloud.enabled])

    useEffect(() => {
        const activeTabIsDisabled = (activeTab === 'snow' && !snow.enabled)
            || ((activeTab === 'sun' || activeTab === 'night') && !settings.cloud.lightEffectEnabled)
        if (!activeTabIsDisabled) {
            return
        }

        if (fog.enabled) {
            setActiveTab('fog')
        } else if (settings.cloud.enabled) {
            setActiveTab('cloud')
        } else if (snow.enabled) {
            setActiveTab('snow')
        } else {
            setActiveTab('fog')
        }
    }, [activeTab, snow.enabled, fog.enabled, settings.cloud.enabled, settings.cloud.lightEffectEnabled])

    return (
        <div className="weather-settings-content weather-settings-panel">
            {returnToReplay && <div className="weather-settings-replay-back">
                <WaButton
                    size="s"
                    appearance="plain"
                    aria-label={UI_ACTIONS.backToReplay.label}
                    onClick={() => __.ui.drawerManager.close()}
                >
                    <WaIcon slot="start" {...UI_ACTIONS.backToReplay.icon}/>
                    {UI_ACTIONS.backToReplay.label}
                </WaButton>
            </div>}
            <div className="weather-settings-date-controls">
                <WaSelect
                    className="weather-settings-date-select"
                    label="Preview date"
                    label-at-start
                    size="s"
                    value={selectedSolarDateMode}
                    onChange={selectSolarDateMode}
                >
                    <WaOption value="now">Now</WaOption>
                    <WaOption value="none">None</WaOption>
                    <WaOption value="custom">Define</WaOption>
                    {hasJourney && <>
                        <WaDivider/>
                        <WaOption value="journey-section" disabled>Journey</WaOption>
                        <WaOption
                            value="start"
                            disabled={resolveWeatherSolarPreviewTimestamp({mode: 'start', journeyDate}) === null}
                        >
                            Start
                        </WaOption>
                        <WaOption
                            value="median"
                            disabled={resolveWeatherSolarPreviewTimestamp({mode: 'median', journeyDate}) === null}
                        >
                            Median
                        </WaOption>
                        <WaOption
                            value="end"
                            disabled={resolveWeatherSolarPreviewTimestamp({mode: 'end', journeyDate}) === null}
                        >
                            Stop
                        </WaOption>
                    </>}
                </WaSelect>
                {!['now', 'none'].includes(selectedSolarDateMode) && <div
                    className="weather-settings-date-preview"
                    aria-live="polite"
                >
                    <span>{WEATHER_SOLAR_DATE_LABELS[selectedSolarDateMode]}</span>
                    <time dateTime={selectedSolarDate}>{selectedSolarDate}</time>
                </div>}
                {selectedSolarDateMode === 'custom' && <WaInput
                    className="weather-settings-date-input"
                    type="datetime-local"
                    label="Preview date and time"
                    label-at-start
                    size="s"
                    value={customDateTimeDraft?.raw
                        ?? formatReplayDateTimeInput(customDateTimeDraft?.timestamp ?? solarPreview?.timestamp, timeZone)}
                    onInput={updateCustomDateTime}
                />}
                {replayActive && <p className="weather-settings-mode-note" role="status">
                    Replay follows its route time and Sun position except during a Weather Test. Tests use the selected preview time, or the default scene time when Preview date is None.
                </p>}
            </div>
            <div className="weather-settings-toggles">
                <WeatherEnableSwitch
                    id="weather-enable-snow"
                    label={UI_ACTIONS.enableSnow.label}
                    checked={snow.enabled}
                    onChange={setEnabled('snow')}
                />
                <WeatherEnableSwitch
                    id="weather-enable-fog"
                    label={UI_ACTIONS.enableFog.label}
                    checked={fog.enabled}
                    onChange={setEnabled('fog')}
                />
                <WeatherEnableSwitch
                    id="weather-enable-clouds"
                    label={UI_ACTIONS.enableClouds.label}
                    checked={settings.cloud.enabled}
                    onChange={setEnabled('cloud')}
                    experimental
                />
                <WeatherEnableSwitch
                    id="weather-enable-light-effect"
                    label={UI_ACTIONS.enableLightEffect.label}
                    checked={settings.cloud.lightEffectEnabled}
                    onChange={setLightEffectEnabled}
                />
                {settings.cloud.lightEffectEnabled && <>
                    <WeatherEnableSwitch
                        id="weather-enable-daylight-mode"
                        label={UI_ACTIONS.enableDayMode.label}
                        checked={settings.cloud.daylightEnabled}
                        onChange={setDaylightEnabled}
                    />
                    <WeatherEnableSwitch
                        id="weather-enable-night-mode"
                        label={UI_ACTIONS.enableNightMode.label}
                        checked={settings.cloud.nightViewEnabled}
                        onChange={setNightModeEnabled}
                    />
                </>}
                {replayAuto && lightTestMode === null && settings.cloud.lightEffectEnabled && <p className="weather-settings-mode-note" role="status">
                    Auto Replay follows route time. These switches apply to Weather outside Replay and to Fixed Replay.
                </p>}
                <WaDivider className="weather-settings-divider"/>
                <WeatherEnableSwitch
                    id="weather-enable-relief-shadows"
                    label={UI_ACTIONS.enableReliefShadows.label}
                    checked={settings.reliefShadows.enabled}
                    onChange={setReliefShadowsEnabled}
                />
                <WaSlider
                    className="weather-settings-slider"
                    label="Shadow intensity"
                    label-at-start
                    size="s"
                    min={APP_RELIEF_SHADOW_INTENSITY_RANGE_PERCENT[0]}
                    max={APP_RELIEF_SHADOW_INTENSITY_RANGE_PERCENT[1]}
                    step={APP_RELIEF_SHADOW_INTENSITY_STEP_PERCENT}
                    value={settings.reliefShadows.intensityPercent}
                    disabled={!settings.reliefShadows.enabled}
                    withTooltip
                    tooltipPlacement="top"
                    valueFormatter={value => formatWeatherValue(value, '%')}
                    onInput={previewReliefShadowIntensity}
                    onChange={setReliefShadowIntensity}
                    onBlur={restoreReliefShadowSettings}
                    onPointerCancel={restoreReliefShadowSettings}
                    onKeyDown={handleReliefShadowIntensityKeyDown}
                />
                <WaDivider className="weather-settings-divider"/>
            </div>
            <TabGroup className="weather-settings-tabs" active={activeTab} onWaTabShow={handleTabShow}>
                <Tab slot="nav" panel="snow" disabled={!snow.enabled}>Snow</Tab>
                <Tab
                    slot="nav"
                    panel="fog"
                >
                    Fog
                </Tab>
                <Tab
                    slot="nav"
                    panel="cloud"
                >
                    <span className="weather-settings-indicated-label">
                        Clouds
                        <WidgetStabilityIcon
                            stability="experimental"
                            label="Experimental feature"
                            tooltip="Experimental feature"
                        />
                    </span>
                </Tab>
                <Tab slot="nav" panel="sun" disabled={!settings.cloud.lightEffectEnabled}>Daylight</Tab>
                <Tab slot="nav" panel="night" disabled={!settings.cloud.lightEffectEnabled}>Night time</Tab>
                <TabPanel name="snow">
                    <div className="weather-settings-tab-scroll">
                        <LGSScrollbars>
                            <WaCard className="weather-settings-card" appearance="plain">
                                <div className="weather-settings-controls">
                                    {snow.enabled ? (
                                        <>
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Coverage"
                                                label-at-start
                                                size="s"
                                                min={APP_SNOW_COVERAGE_RANGE_PERCENT[0]}
                                                max={APP_SNOW_COVERAGE_RANGE_PERCENT[1]}
                                                step={APP_SNOW_COVERAGE_STEP_PERCENT}
                                                value={snowDepthCmToCoveragePercent(snow.depthCm)}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, '%')}
                                                onInput={snowCoverageHandlers.onInput}
                                                onChange={snowCoverageHandlers.onChange}
                                                onBlur={snowCoverageHandlers.onBlur}
                                                onPointerCancel={snowCoverageHandlers.onPointerCancel}
                                                onKeyDown={snowCoverageHandlers.onKeyDown}
                                            />
                                            <WaNumberInput
                                                appearance="filled"
                                                className="weather-settings-input half-width"
                                                label="Limit"
                                                label-at-start
                                                size="s"
                                                min={displayElevation(APP_SNOW_LINE_RANGE_M[0])}
                                                max={displayElevation(APP_SNOW_LINE_RANGE_M[1])}
                                                step={displayElevationStep(APP_SNOW_LINE_STEP_M)}
                                                value={displayElevation(snow.snowLineM)}
                                                onInput={snowLimitHandlers.onInput}
                                                onChange={snowLimitHandlers.onChange}
                                                onBlur={snowLimitHandlers.onBlur}
                                                onPointerCancel={snowLimitHandlers.onPointerCancel}
                                                onKeyDown={snowLimitHandlers.onKeyDown}
                                            >
                                                <span slot="end">{elevationUnit}</span>
                                            </WaNumberInput>
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Brightness"
                                                label-at-start
                                                size="s"
                                                min={APP_SNOW_LIGHT_RANGE_PERCENT[0]}
                                                max={APP_SNOW_LIGHT_RANGE_PERCENT[1]}
                                                step={APP_SNOW_LIGHT_STEP_PERCENT}
                                                value={snow.lightPercent}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, '%')}
                                                onInput={snowLightHandlers.onInput}
                                                onChange={snowLightHandlers.onChange}
                                                onBlur={snowLightHandlers.onBlur}
                                                onPointerCancel={snowLightHandlers.onPointerCancel}
                                                onKeyDown={snowLightHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Relief shadows"
                                                label-at-start
                                                size="s"
                                                min={APP_SNOW_SHADOW_RANGE_PERCENT[0]}
                                                max={APP_SNOW_SHADOW_RANGE_PERCENT[1]}
                                                step={APP_SNOW_SHADOW_STEP_PERCENT}
                                                value={snow.shadowPercent}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, '%')}
                                                onInput={snowShadowHandlers.onInput}
                                                onChange={snowShadowHandlers.onChange}
                                                onBlur={snowShadowHandlers.onBlur}
                                                onPointerCancel={snowShadowHandlers.onPointerCancel}
                                                onKeyDown={snowShadowHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Transition height"
                                                label-at-start
                                                size="s"
                                                min={displayElevation(APP_SNOW_TRANSITION_HEIGHT_RANGE_M[0])}
                                                max={displayElevation(APP_SNOW_TRANSITION_HEIGHT_RANGE_M[1])}
                                                step={displayElevationStep(APP_SNOW_TRANSITION_HEIGHT_STEP_M)}
                                                value={displayElevation(snow.transitionHeightM)}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, elevationUnit)}
                                                onInput={snowTransitionHandlers.onInput}
                                                onChange={snowTransitionHandlers.onChange}
                                                onBlur={snowTransitionHandlers.onBlur}
                                                onPointerCancel={snowTransitionHandlers.onPointerCancel}
                                                onKeyDown={snowTransitionHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Max slope"
                                                label-at-start
                                                size="s"
                                                min={APP_SNOW_MAX_SLOPE_RANGE_DEG[0]}
                                                max={APP_SNOW_MAX_SLOPE_RANGE_DEG[1]}
                                                step={APP_SNOW_MAX_SLOPE_STEP_DEG}
                                                value={snow.maxSlopeDeg}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, '°')}
                                                onInput={snowSlopeHandlers.onInput}
                                                onChange={snowSlopeHandlers.onChange}
                                                onBlur={snowSlopeHandlers.onBlur}
                                                onPointerCancel={snowSlopeHandlers.onPointerCancel}
                                                onKeyDown={snowSlopeHandlers.onKeyDown}
                                            />
                                        </>
                                    ) : (
                                        <p className="weather-settings-empty-state">
                                            Snow is disabled. Turn it on above to adjust its settings.
                                        </p>
                                    )}
                                </div>
                            </WaCard>
                        </LGSScrollbars>
                    </div>
                </TabPanel>
                <TabPanel name="fog">
                    <div className="weather-settings-tab-scroll">
                        <LGSScrollbars>
                            <WaCard className="weather-settings-card" appearance="plain">
                                <div className="weather-settings-controls weather-settings-fog-controls">
                                    {fog.enabled ? (
                                        <>
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label={`Minimum fog altitude (${elevationUnit})`}
                                                label-at-start
                                                size="s"
                                                min={displayElevation(APP_FOG_HEIGHT_RANGE_M[0])}
                                                max={displayElevation(fog.maxHeight - APP_FOG_MIN_BAND_HEIGHT)}
                                                step={displayElevationStep(APP_FOG_HEIGHT_STEP_M)}
                                                value={displayElevation(fog.minHeight)}
                                                disabled={fog.maxHeight <= APP_FOG_MIN_BAND_HEIGHT}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, elevationUnit)}
                                                onInput={fogMinHeightHandlers.onInput}
                                                onChange={fogMinHeightHandlers.onChange}
                                                onBlur={fogMinHeightHandlers.onBlur}
                                                onPointerCancel={fogMinHeightHandlers.onPointerCancel}
                                                onKeyDown={fogMinHeightHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label={`Maximum fog altitude (${elevationUnit})`}
                                                label-at-start
                                                size="s"
                                                min={displayElevation(fog.minHeight + APP_FOG_MIN_BAND_HEIGHT)}
                                                max={displayElevation(APP_FOG_HEIGHT_RANGE_M[1])}
                                                step={displayElevationStep(APP_FOG_HEIGHT_STEP_M)}
                                                value={displayElevation(fog.maxHeight)}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, elevationUnit)}
                                                onInput={fogMaxHeightHandlers.onInput}
                                                onChange={fogMaxHeightHandlers.onChange}
                                                onBlur={fogMaxHeightHandlers.onBlur}
                                                onPointerCancel={fogMaxHeightHandlers.onPointerCancel}
                                                onKeyDown={fogMaxHeightHandlers.onKeyDown}
                                            />
                                            {fog.minHeight > 100 && (
                                                <WaSlider
                                                    className="weather-settings-slider half-width"
                                                    label={`Bottom fade length (${elevationUnit})`}
                                                    label-at-start
                                                    size="s"
                                                    min={displayElevation(APP_FOG_FADE_HEIGHT_RANGE_M[0])}
                                                    max={displayElevation(fogFadeLimits.bottomFadeHeight)}
                                                    step={displayElevationStep(APP_FOG_FADE_HEIGHT_STEP_M)}
                                                    value={displayElevation(fog.bottomFadeHeight)}
                                                    disabled={fogFadeLimits.bottomFadeHeight === 0}
                                                    withTooltip
                                                    tooltipPlacement="top"
                                                    valueFormatter={value => formatWeatherValue(value, elevationUnit)}
                                                    onInput={fogBottomFadeHandlers.onInput}
                                                    onChange={fogBottomFadeHandlers.onChange}
                                                    onBlur={fogBottomFadeHandlers.onBlur}
                                                    onPointerCancel={fogBottomFadeHandlers.onPointerCancel}
                                                    onKeyDown={fogBottomFadeHandlers.onKeyDown}
                                                />
                                            )}
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label={`Top fade length (${elevationUnit})`}
                                                label-at-start
                                                size="s"
                                                min={displayElevation(APP_FOG_FADE_HEIGHT_RANGE_M[0])}
                                                max={displayElevation(fogFadeLimits.topFadeHeight)}
                                                step={displayElevationStep(APP_FOG_FADE_HEIGHT_STEP_M)}
                                                value={displayElevation(fog.topFadeHeight)}
                                                disabled={fogFadeLimits.topFadeHeight === 0}
                                                withTooltip
                                                tooltipPlacement="top"
                                                valueFormatter={value => formatWeatherValue(value, elevationUnit)}
                                                onInput={fogTopFadeHandlers.onInput}
                                                onChange={fogTopFadeHandlers.onChange}
                                                onBlur={fogTopFadeHandlers.onBlur}
                                                onPointerCancel={fogTopFadeHandlers.onPointerCancel}
                                                onKeyDown={fogTopFadeHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Intensity"
                                                label-at-start
                                                size="s"
                                                min={0}
                                                max={100}
                                                step={APP_FOG_BLEND_STEP * 100}
                                                value={fog.intensity * 100}
                                                withTooltip
                                                valueFormatter={value => formatWeatherValue(value, '%')}
                                                onInput={fogIntensityHandlers.onInput}
                                                onChange={fogIntensityHandlers.onChange}
                                                onBlur={fogIntensityHandlers.onBlur}
                                                onPointerCancel={fogIntensityHandlers.onPointerCancel}
                                                onKeyDown={fogIntensityHandlers.onKeyDown}
                                            />
                                            <WaSlider
                                                className="weather-settings-slider half-width"
                                                label="Cloud continuity"
                                                label-at-start
                                                size="s"
                                                min={0}
                                                max={100}
                                                step={APP_FOG_BLEND_STEP * 100}
                                                value={fog.continuity * 100}
                                                withTooltip
                                                valueFormatter={value => formatWeatherValue(value, '%')}
                                                onInput={fogContinuityHandlers.onInput}
                                                onChange={fogContinuityHandlers.onChange}
                                                onBlur={fogContinuityHandlers.onBlur}
                                                onPointerCancel={fogContinuityHandlers.onPointerCancel}
                                                onKeyDown={fogContinuityHandlers.onKeyDown}
                                            />
                                            <div className="weather-settings-tint-control">
                                                <WaSlider
                                                    className="weather-settings-slider weather-settings-tint-slider half-width"
                                                    label="Tint"
                                                    label-at-start
                                                    size="s"
                                                    min={0}
                                                    max={100}
                                                    step={APP_FOG_BLEND_STEP * 100}
                                                    value={(tintPreview ?? fog.shade) * 100}
                                                    withTooltip
                                                    valueFormatter={value => formatWeatherValue(value, '%')}
                                                    style={{
                                                        '--weather-settings-tint-color': tintColor,
                                                    }}
                                                    onInput={fogTintHandlers.onInput}
                                                    onChange={fogTintHandlers.onChange}
                                                    onBlur={fogTintHandlers.onBlur}
                                                    onPointerCancel={fogTintHandlers.onPointerCancel}
                                                    onKeyDown={fogTintHandlers.onKeyDown}
                                                />
                                                <span
                                                    className="weather-settings-tint-swatch"
                                                    role="img"
                                                    aria-label="Current fog tint"
                                                    style={{backgroundColor: tintColor}}
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <p className="weather-settings-empty-state">
                                            Fog is disabled. Turn it on above to adjust its settings.
                                        </p>
                                    )}
                                </div>
                            </WaCard>
                        </LGSScrollbars>
                    </div>
                </TabPanel>
                <TabPanel name="cloud">
                    <div className="weather-settings-tab-scroll weather-settings-tab-scroll--cloud">
                        <LGSScrollbars>
                            <WaCallout
                                className="weather-settings-warning-callout"
                                open
                                size="s"
                                variant="warning"
                                appearance="outlined"
                            >
                                <WaIcon slot="icon" {...UI_ICONS.warning}/>
                                {'This feature is experimental and may change in the future.'}
                            </WaCallout>
                            <CloudControls
                                cloud={settings.cloud}
                                onInput={previewCloudInput}
                                onUpdate={commitCloudInput}
                                onCancelInput={clearCloudInputPreview}
                                unitSystem={unitSystem}
                            />
                        </LGSScrollbars>
                    </div>
                </TabPanel>
                <TabPanel name="sun">
                    <div className="weather-settings-tab-scroll">
                        <LGSScrollbars>
                            <CloudSunControls
                                panel="daylight"
                                waterMask={waterMask}
                                onFrameSun={cloud => frameSun(lgs.scene, __.ui.cameraManager, cloud)}
                                onOrientNorth={() => orientCameraNorth(lgs.scene, __.ui.cameraManager)}
                                cloud={{
                                    ...settings.cloud,
                                    ...(followsSolarTime ? {
                                        sunAzimuth: solarPosition.azimuth,
                                        sunElevation: solarPosition.elevation,
                                    } : {}),
                                    ...(followsAutomaticLighting ? {
                                        daylightEnabled: true,
                                        nightViewEnabled: solarPosition.elevation <= 0,
                                    } : {}),
                                    ...(previewSolarMode === 'sunrise' || previewSolarMode === 'sunset'
                                        ? {sunEffectMode: previewSolarMode}
                                        : {}),
                                }}
                                disabled={!settings.cloud.lightEffectEnabled}
                                onInput={previewCloudInput}
                                onUpdate={commitCloudInput}
                                onCancelInput={clearCloudInputPreview}
                                testMode={lightTestMode}
                                onTestModeChange={setLightTestMode}
                                previewSolarMode={previewSolarMode}
                                onPreviewSolarModeChange={setPreviewSolarMode}
                                replayDynamicSun={followsSolarTime}
                                replayAuto={replayAuto}
                            />
                        </LGSScrollbars>
                    </div>
                </TabPanel>
                <TabPanel name="night">
                    <div className="weather-settings-tab-scroll">
                        <LGSScrollbars>
                            <CloudSunControls
                                panel="night"
                                waterMask={waterMask}
                                onFrameSun={cloud => frameSun(lgs.scene, __.ui.cameraManager, cloud)}
                                onOrientNorth={() => orientCameraNorth(lgs.scene, __.ui.cameraManager)}
                                cloud={{
                                    ...settings.cloud,
                                    ...(followsSolarTime ? {
                                        sunAzimuth: solarPosition.azimuth,
                                        sunElevation: solarPosition.elevation,
                                    } : {}),
                                    ...(followsAutomaticLighting ? {
                                        daylightEnabled: true,
                                        nightViewEnabled: solarPosition.elevation <= 0,
                                    } : {}),
                                }}
                                moonPosition={moonPosition}
                                disabled={!settings.cloud.lightEffectEnabled}
                                onInput={previewCloudInput}
                                onUpdate={commitCloudInput}
                                onCancelInput={clearCloudInputPreview}
                                testMode={lightTestMode}
                                onTestModeChange={setLightTestMode}
                                replayAuto={replayAuto}
                            />
                        </LGSScrollbars>
                    </div>
                </TabPanel>
            </TabGroup>
        </div>
    )
}

/** Render the Main UI weather settings trigger. */
export const WeatherSettings = ({tooltip}) => {
    const drawers = useSnapshot(lgs.stores.ui.drawers)
    const isOpen = drawers.open === WEATHER_SETTINGS_DRAWER

    return (
        <>
            <WaTooltip for="open-weather-settings" placement={tooltip}>{UI_ACTIONS.openWeatherSettings.label}</WaTooltip>
            <WaButton
                id="open-weather-settings"
                className="square-button"
                variant="brand"
                appearance="filled"
                aria-label={UI_ACTIONS.openWeatherSettings.label}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                onClick={() => __.ui.drawerManager.toggle(WEATHER_SETTINGS_DRAWER)}
            >
                <WaIcon {...UI_ACTIONS.openWeatherSettings.icon}/>
            </WaButton>
        </>
    )
}

/** Keep the weather settings drawer mounted while Replay preparation hides Main UI. */
export const WeatherSettingsDrawer = () => {
    const drawers = useSnapshot(lgs.stores.ui.drawers)
    const returnToReplay = drawers.options?.returnToReplay === true
    const drawerPlacement = useSnapshot(lgs.editorSettingsProxy.menu).drawer
    const drawerRoot = __.ui.drawerManager.drawerRoot
    const isOpen = drawers.open === WEATHER_SETTINGS_DRAWER

    useEffect(() => {
        if (lgs.stores?.ui) {
            const journey = globalThis.lgs?.theJourney ?? null
            const journeySlug = journey?.slug ?? null
            if (!journeySlug) {
                if (lgs.stores.ui.weatherSolarPreviewJourneySlug !== null
                    || lgs.stores.ui.weatherSolarPreview === null) {
                    lgs.stores.ui.weatherSolarPreview = {mode: 'none', timestamp: null}
                }
                lgs.stores.ui.weatherSolarPreviewJourneySlug = null
            }
            else if (lgs.stores.ui.weatherSolarPreviewJourneySlug !== journeySlug
                || !Number.isFinite(Number(lgs.stores.ui.weatherSolarPreview?.timestamp))) {
                const defaultPreview = createWeatherSolarPreview(journey.getDate?.() ?? null)
                lgs.stores.ui.weatherSolarPreview = defaultPreview
                lgs.stores.ui.weatherSolarPreviewJourneySlug = defaultPreview.mode === 'none' ? null : journeySlug
            }
            lgs.stores.ui.weatherSolarMode = null
            const lightTestWasActive = ['daylight', 'night'].includes(lgs.stores.ui.weatherLightTestMode)
            lgs.stores.ui.weatherLightTestMode = null
            if (!isOpen && lightTestWasActive) {
                cancelJourneyCloudPreview()
            }
        }
    }, [isOpen])

    /** Close the drawer through the shared drawer manager after its animation. */
    const handleAfterHide = event => {
        if (event.target !== event.currentTarget) {
            return
        }

        if (__.ui.drawerManager.isCurrent(WEATHER_SETTINGS_DRAWER)) {
            __.ui.drawerManager.close()
        }
    }

    const drawer = isOpen && (
        <WaDrawer
            id={WEATHER_SETTINGS_DRAWER}
            open
            modal="false"
            placement={drawerPlacement}
            className="lgs-theme weather-settings-drawer"
            onWaAfterHide={handleAfterHide}
        >
            <span slot="label">
                <WaIcon {...UI_ACTIONS.openWeatherSettings.icon}/>
                {UI_ACTIONS.openWeatherSettings.label}
            </span>
            <PanelActions/>
            <WeatherControls returnToReplay={returnToReplay}/>
            <DrawerFooter/>
        </WaDrawer>
    )

    return drawer && drawerRoot ? createPortal(drawer, drawerRoot) : drawer
}
