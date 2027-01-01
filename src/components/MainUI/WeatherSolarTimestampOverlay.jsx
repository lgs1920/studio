/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WeatherSolarTimestampOverlay.jsx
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

import { MapOverlaySurface } from '@Components/MainUI/MapOverlaySurface'
import {formatDynamicDate, formatDynamicTime} from '@Components/Stats/dynamicTimeWidgetUtils'
import { createPortal } from 'react-dom'
import './WeatherSolarTimestampOverlay.css'

/** Render the active Weather preview date and time inline or through a map portal. */
export const WeatherSolarTimestampOverlay = ({
    timestamp,
    timeZone = 'UTC',
    viewerContainer,
    inline = false,
}) => {
    if (timestamp === null || timestamp === undefined || timestamp === '') {
        return null
    }

    const milliseconds = Number(timestamp)
    if (!Number.isFinite(milliseconds)) {
        return null
    }

    const dateLabel = formatDynamicDate(milliseconds, timeZone, 'shortWeekday')
    const timeLabel = formatDynamicTime(milliseconds, '24', timeZone)
    if (!dateLabel || !timeLabel) {
        return null
    }

    const dateTimeValue = new Date(milliseconds).toISOString()
    const display = <div
        className="weather-solar-timestamp-display wa-theme-lgs1920-on-map"
        role="group"
        aria-live="off"
        aria-label={`${dateLabel}, ${timeLabel}`}
    >
        <time dateTime={dateTimeValue}>{dateLabel}</time>
        <time dateTime={dateTimeValue}>{timeLabel}</time>
    </div>

    if (inline) {
        return display
    }

    if (!viewerContainer) {
        return null
    }

    return createPortal(
        <MapOverlaySurface
            className="weather-solar-timestamp-overlay"
        >
            {display}
        </MapOverlaySurface>,
        viewerContainer,
    )
}
