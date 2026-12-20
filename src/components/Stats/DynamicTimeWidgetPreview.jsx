/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: DynamicTimeWidgetPreview.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { DynamicTimeWidgetContent } from '@Components/Stats/DynamicTimeWidgetContent'
import { DYNAMIC_TIME_WIDGET } from '@Core/constants'
import {
    formatDynamicDate,
    formatDynamicDateParts,
    formatDynamicTime,
    resolveDynamicTimeTimestamp,
    useJourneyTimeZone,
} from '@Components/Stats/dynamicTimeWidgetUtils'
import { useOptionalSnapshot, useProxyValue } from '@Utils/ValtioUtils'
import { useMemo } from 'react'
import { useSnapshot } from 'valtio'

/**
 * Preview the configured clock at the journey departure time.
 * @param {Object} props - Widget instance identity supplied by the editor.
 * @param {string} props.entity - Unique widget instance identifier.
 * @returns {import('react').ReactElement} Styled departure clock preview.
 */
export const DynamicTimeWidgetPreview = ({entity}) => {
    const journey = lgs.theJourney
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const $journeyMetrics = journey?.metrics ?? lgs.stores.main.components.journeyStats
    const journeyMetrics = useSnapshot($journeyMetrics)
    const journeyDate = useMemo(() => journeySlug && journeyMetrics?.points
        ? journey?.getDate?.() ?? {}
        : {}, [journey, journeyMetrics?.points, journeySlug])
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: journeyDate.startCoordinates})
    const configuration = useOptionalSnapshot(
        lgs.settings.widgets?.[DYNAMIC_TIME_WIDGET]?.configuration
        ?? __.widgets.get(DYNAMIC_TIME_WIDGET)?.configuration
        ?? null,
        {default: {}, user: {}, elements: {}},
    )
    const element = useMemo(() => (
        configuration.elements?.[entity] ?? configuration.user ?? configuration.default ?? {}
    ), [configuration, entity])
    const timestamp = resolveDynamicTimeTimestamp({journeyDate, progress: 0})
    const hourFormat = element.hourFormat === '12' ? '12' : '24'
    const timeText = formatDynamicTime(timestamp, hourFormat, timeZone)
    const dateText = formatDynamicDate(timestamp, timeZone, element.dateFormat)
    const dateParts = element.dateAlignment === 'vertical'
        ? formatDynamicDateParts(timestamp, timeZone, element.dateFormat)
        : null

    return <DynamicTimeWidgetContent element={element} timeText={timeText} dateText={dateText} dateParts={dateParts}/>
}
