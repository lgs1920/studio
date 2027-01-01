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
import { useJourneyTimeZone } from '@Components/Stats/dynamicTimeWidgetUtils'
import {
    JOURNEY_WIDGETS,
    LGS_VISUAL_WIDGET,
    SCENE_WIDGETS_BOARD,
    WEATHER_SOLAR_TIMESTAMP_WIDGET,
} from '@Core/constants'
import { createWeatherSolarPreview } from '@Core/ui/clouds/SolarPosition'
import { useOptionalSnapshot, useProxyValue } from '@Utils/ValtioUtils'
import { useEffect, useMemo } from 'react'

const EMPTY_JOURNEY_METRICS = Object.freeze({points: []})

/** Render the non-removable Weather preview time on the active Journey map. */
export const WeatherSolarTimestampWidget = () => {
    const journey = lgs.theJourney
    const journeySlug = useProxyValue(
        lgs.stores.main,
        main => main.theJourney?.slug ?? null,
        journey?.slug ?? null,
    )
    const journeyMetrics = useOptionalSnapshot(
        journey?.metrics ?? lgs.stores.main.components.journeyStats,
        EMPTY_JOURNEY_METRICS,
    )
    const journeyDate = useMemo(
        () => journeySlug && journeyMetrics.points.length > 0 ? journey?.getDate?.() ?? {} : {},
        [journey, journeyMetrics.points, journeySlug],
    )
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: journeyDate.startCoordinates})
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
            if (ui.weatherSolarPreview !== null) {
                ui.weatherSolarPreview = null
            }
            if (ui.weatherSolarPreviewJourneySlug !== null) {
                ui.weatherSolarPreviewJourneySlug = null
            }
            return
        }

        if (ui.weatherSolarPreviewJourneySlug !== journeySlug
            || !Number.isFinite(Number(ui.weatherSolarPreview?.timestamp))) {
            ui.weatherSolarPreview = createWeatherSolarPreview(journeyDate)
            ui.weatherSolarPreviewJourneySlug = journeySlug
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

    const timestamp = solarPreviewJourneySlug === journeySlug
        ? Number(solarPreview?.timestamp)
        : defaultPreview.timestamp
    const container = useMemo(
        () => __.ui.widgetManager.resolveWidgetsBoardContainer(SCENE_WIDGETS_BOARD) ?? lgs.canvas,
        [journeySlug],
    )
    const config = useMemo(() => ({
        canHide: false,
        canLock: true,
        container,
        draggable: true,
        group: JOURNEY_WIDGETS,
        id: WEATHER_SOLAR_TIMESTAMP_WIDGET,
        left: '0%',
        locked: true,
        mandatory: true,
        margin: lgs.gutter?.xs ?? 5,
        resizable: false,
        rotatable: false,
        scalable: false,
        top: '86%',
        type: LGS_VISUAL_WIDGET,
        persist: true,
        widgetsBoard: SCENE_WIDGETS_BOARD,
        width: 250,
    }), [container])

    if (!journeySlug || !journey || !Number.isFinite(timestamp)) {
        return null
    }

    return <Widget isVisible config={config} className="weather-solar-timestamp-widget-shell">
        <WeatherSolarTimestampOverlay timestamp={timestamp} timeZone={timeZone} inline/>
    </Widget>
}
