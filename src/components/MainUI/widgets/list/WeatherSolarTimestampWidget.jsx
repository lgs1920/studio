/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WeatherSolarTimestampWidget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { WeatherSolarTimestampOverlay } from '@Components/MainUI/WeatherSolarTimestampOverlay'
import { Widget } from '@Components/MainUI/widgets/Widget'
import {
    resolveDynamicTimeTimestamp,
    useJourneyTimeZone,
} from '@Components/Stats/dynamicTimeWidgetUtils'
import {
    JOURNEY_WIDGETS,
    LGS_VISUAL_WIDGET,
    SCENE_WIDGETS_BOARD,
    WEATHER_SOLAR_TIMESTAMP_WIDGET,
} from '@Core/constants'
import { createWeatherSolarPreview } from '@Core/ui/clouds/SolarPosition'
import { resolveReplayDynamicFrameState } from '@Core/ui/replay/ReplayOverlayResolver'
import { useOptionalSnapshot, useProxyValue } from '@Utils/ValtioUtils'
import { useEffect, useMemo } from 'react'

const EMPTY_JOURNEY_METRICS = Object.freeze({points: []})
const EMPTY_REPLAY_STATE = Object.freeze({})

/** Render the non-removable Weather preview time on the active Journey map. */
export const WeatherSolarTimestampWidget = () => {
    const journey = useProxyValue(
        lgs.stores.main,
        main => main.theJourney ?? null,
        lgs.theJourney ?? null,
    )
    const journeySlug = useProxyValue(
        lgs.stores.main,
        main => main.theJourney?.slug ?? null,
        journey?.slug ?? null,
    )
    const journeyReplayDepartureTimestamp = useProxyValue(
        lgs.stores.main,
        main => main.theJourney?.replay?.nightReplay?.departureTimestamp ?? null,
        null,
    )
    const journeyMetrics = useOptionalSnapshot(
        journey?.metrics ?? lgs.stores.main.components?.journeyStats,
        EMPTY_JOURNEY_METRICS,
    )
    const journeyDate = useMemo(
        () => journeySlug && journeyMetrics.points.length > 0 ? journey?.getDate?.() ?? {} : {},
        [journey, journeyMetrics.points, journeySlug],
    )
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: journeyDate.startCoordinates})
    const replay = useOptionalSnapshot(lgs.stores.replay, EMPTY_REPLAY_STATE)
    const dynamicFrameState = resolveReplayDynamicFrameState(replay)
    const replayActive = Boolean(
        dynamicFrameState?.active
        || replay?.active
        || replay?.playing
        || replay?.paused
        || replay?.clipSequenceActive,
    )
    const replaySample = replayActive
        ? (dynamicFrameState?.sample
            ?? replay?.sample
            ?? replay?.liveSample
            ?? globalThis.__?.ui?.replay?.controller?.currentSample?.()
            ?? null)
        : null
    const replayTimestamp = useMemo(() => replayActive ? resolveDynamicTimeTimestamp({
        sample: replaySample,
        journeyDate,
        progress: dynamicFrameState?.progress ?? replay?.progress,
        departureTimestamp: replay?.nightReplay?.departureTimestamp ?? journeyReplayDepartureTimestamp,
    }) : null, [
        dynamicFrameState?.progress,
        journeyDate,
        journeyReplayDepartureTimestamp,
        replay?.nightReplay?.departureTimestamp,
        replay?.progress,
        replayActive,
        replaySample,
    ])
    const solarPreview = useProxyValue(lgs.stores.ui, ui => ui.weatherSolarPreview, null)
    const solarPreviewJourneySlug = useProxyValue(
        lgs.stores.ui,
        ui => ui.weatherSolarPreviewJourneySlug,
        null,
    )
    const defaultPreview = useMemo(() => createWeatherSolarPreview(journeyDate), [journeyDate])

    useEffect(() => {
        const ui = lgs.stores?.ui
        if (!ui) {
            return
        }

        if (!journeySlug) {
            if (ui.weatherSolarPreviewJourneySlug !== null || ui.weatherSolarPreview === null) {
                ui.weatherSolarPreview = {mode: 'none', timestamp: null}
            }
            if (ui.weatherSolarPreviewJourneySlug !== null) {
                ui.weatherSolarPreviewJourneySlug = null
            }
            return
        }

        const previewHasNoDate = ui.weatherSolarPreview?.mode === 'none'
        if (ui.weatherSolarPreviewJourneySlug !== journeySlug
            || (!previewHasNoDate && !Number.isFinite(Number(ui.weatherSolarPreview?.timestamp)))) {
            const defaultPreview = createWeatherSolarPreview(journeyDate)
            ui.weatherSolarPreview = defaultPreview
            ui.weatherSolarPreviewJourneySlug = defaultPreview.mode === 'none' ? null : journeySlug
            ui.weatherSolarMode = null
        }
    }, [journeyDate, journeySlug])

    useEffect(() => {
        if (!journeySlug || solarPreviewJourneySlug !== journeySlug || solarPreview?.mode !== 'now') {
            return undefined
        }

        const interval = window.setInterval(() => {
            const ui = lgs.stores?.ui
            if (ui?.weatherSolarPreviewJourneySlug === journeySlug && ui.weatherSolarPreview?.mode === 'now') {
                ui.weatherSolarPreview = {mode: 'now', timestamp: Date.now()}
            }
        }, 60000)

        return () => window.clearInterval(interval)
    }, [journeySlug, solarPreview?.mode, solarPreviewJourneySlug])

    const previewTimestamp = solarPreview?.mode === 'none'
        ? null
        : solarPreviewJourneySlug === journeySlug
        ? Number(solarPreview?.timestamp)
        : defaultPreview.timestamp
    const timestamp = replayActive && Number.isFinite(replayTimestamp)
        ? replayTimestamp
        : previewTimestamp
    const container = globalThis.__?.ui?.widgetManager?.resolveWidgetsBoardContainer?.(SCENE_WIDGETS_BOARD)
        ?? lgs.canvas
        ?? null
    const config = useMemo(() => ({
        canHide: false,
        canLock: true,
        container,
        draggable: true,
        attachTo: 'bottom-left',
        fitContentWidth: true,
        group: JOURNEY_WIDGETS,
        id: WEATHER_SOLAR_TIMESTAMP_WIDGET,
        left: '0%',
        locked: false,
        lockStateVersion: 1,
        mandatory: true,
        margin: lgs.gutter?.xs ?? 5,
        resizable: false,
        rotatable: false,
        scalable: false,
        showControlBox: false,
        positionStateVersion: 1,
        top: '100%',
        type: LGS_VISUAL_WIDGET,
        persist: true,
        widgetsBoard: SCENE_WIDGETS_BOARD,
    }), [container])

    if (!journeySlug || !journey || !Number.isFinite(timestamp)) {
        return null
    }

    return <Widget isVisible config={config} className="weather-solar-timestamp-widget-shell">
        <WeatherSolarTimestampOverlay timestamp={timestamp} timeZone={timeZone} inline/>
    </Widget>
}
