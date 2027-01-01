/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: weather-solar-timestamp-overlay.test.jsx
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
import {formatDynamicDate, formatDynamicTime} from '@Components/Stats/dynamicTimeWidgetUtils'
import { cleanup, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

let viewerContainer = null

afterEach(() => {
    cleanup()
    viewerContainer?.remove()
    viewerContainer = null
})

/** Add an attached host so React portal output can be queried by role. */
const createViewerContainer = () => {
    viewerContainer = document.createElement('div')
    document.body.appendChild(viewerContainer)
    return viewerContainer
}

describe('Weather solar timestamp overlay', () => {
    it('shows the localized date and time without a Preview label', () => {
        const container = createViewerContainer()
        const timestamp = Date.parse('2027-01-01T14:35:00Z')

        render(<WeatherSolarTimestampOverlay
            timestamp={timestamp}
            timeZone="Europe/Paris"
            viewerContainer={container}
        />)

        const dateLabel = formatDynamicDate(timestamp, 'Europe/Paris', 'shortWeekday')
        const timeLabel = formatDynamicTime(timestamp, '24', 'Europe/Paris')
        const overlay = within(container).getByRole('group', {name: `${dateLabel}, ${timeLabel}`})
        expect(overlay.classList.contains('wa-theme-lgs1920-on-map')).toBe(true)
        expect(overlay.textContent).toContain(dateLabel)
        expect(overlay.textContent).toContain(timeLabel)
        expect(overlay.textContent).not.toContain('Preview')
        expect(overlay.querySelector('time')?.dateTime).toBe('2027-01-01T14:35:00.000Z')
    })

    it('stays hidden without a valid preview timestamp or map container', () => {
        const container = createViewerContainer()

        render(<WeatherSolarTimestampOverlay
            timestamp={null}
            viewerContainer={container}
        />)

        expect(within(container).queryByRole('group')).toBeNull()
    })
})
