/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: DynamicTimeWidgetContent.jsx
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

import { DateTimeDisplay } from '@Components/DateTimeDisplay'
import { WIDGET_RADIUS, WIDGET_SYSTEM_FONT_STACK } from '@Core/constants'
import { Fragment, useMemo } from 'react'
import './DynamicTimeWidgetContent.css'

const DEFAULT_TEXT_SHADOW_SIZES = {
    small:  [0, 1, 2],
    normal: [0, 2, 4],
    large:  [0, 4, 8],
}

/**
 * Return a finite numeric value or its display fallback.
 * @param {*} value - Candidate numeric value.
 * @param {number} fallback - Value used when the candidate is invalid.
 * @returns {number} Finite numeric value.
 */
const finiteValue = (value, fallback) => {
    const number = Number(value)
    return Number.isFinite(number) ? number : fallback
}

/**
 * Resolve the live visual style from one widget configuration layer.
 * @param {Object} element - Resolved widget configuration.
 * @param {boolean} isVisible - Whether the Replay timeline currently shows this widget.
 * @returns {Object} Inline styles for the time display.
 */
const resolveDynamicTimeStyle = (element, isVisible) => {
    const shadowSize = DEFAULT_TEXT_SHADOW_SIZES[element.text?.shadow?.value] ?? DEFAULT_TEXT_SHADOW_SIZES.normal
    const shadowColor = __.ui.ui.resolveItemColor(element.text?.shadow, true)
    const radius = WIDGET_RADIUS.get(element.border?.radius ?? 'none')?.value ?? '0'
    const fontFamily = element.fontFamily === 'System' ? WIDGET_SYSTEM_FONT_STACK : element.fontFamily
    const padding = element.padding ?? {}
    const fontSize = Math.min(144, Math.max(8, finiteValue(element.size, 40)))
    const daySize = Math.min(fontSize, Math.max(8, finiteValue(element.daySize, fontSize)))

    return {
        alignItems:     'center',
        backdropFilter: element.background?.show && element.background?.blur ? 'blur(var(--lgs-blur-s))' : 'none',
        background:     element.background?.show
                        ? __.ui.ui.resolveItemColor(element.background, true)
                        : 'transparent',
        border:         element.border?.show
                        ? `${finiteValue(element.border?.thickness, 1)}px solid ${__.ui.ui.resolveItemColor(element.border, true)}`
                        : 'none',
        borderRadius:   element.border?.show ? radius : '0',
        boxSizing:      'border-box',
        color:          __.ui.ui.resolveItemColor(element.text, true),
        display:        'inline-flex',
        ...(element.dateAlignment === 'vertical'
            ? {'--dynamic-time-widget-day-size': `${daySize}px`}
            : {}),
        fontFamily:     fontFamily || WIDGET_SYSTEM_FONT_STACK,
        fontSize:       `${fontSize}px`,
        fontStyle:      element.style ?? 'normal',
        fontWeight:     element.weight ?? 'normal',
        justifyContent: 'center',
        lineHeight:     1,
        padding:        `${finiteValue(padding.top, 8)}px ${finiteValue(padding.right, 12)}px ${finiteValue(padding.bottom, 8)}px ${finiteValue(padding.left, 12)}px`,
        pointerEvents:  isVisible ? undefined : 'none',
        textShadow:     element.text?.shadow?.show
                        ? `${shadowSize[0]}px ${shadowSize[1]}px ${shadowSize[2]}px ${shadowColor}`
                        : 'none',
        visibility:    isVisible ? undefined : 'hidden',
        whiteSpace:     'nowrap',
    }
}

/**
 * Render the shared clock surface used by the live widget and its editor preview.
 * @param {Object} props - Widget configuration and formatted date and clock text.
 * @param {Object} props.element - Resolved widget style configuration.
 * @param {string} props.timeText - Minute-resolution clock text.
 * @param {string|null} [props.dateText=null] - Localized date for the same clock instant.
 * @param {Array<{type: string, value: string}>|null} [props.dateParts=null] - Locale-ordered parts for styling the day number.
 * @param {boolean} [props.isVisible=true] - Whether Replay currently shows this widget.
 * @param {boolean} [props.isVideoBoard=false] - Whether to publish video visibility metadata.
 * @returns {import('react').ReactElement} Configured dynamic clock surface.
 */
export const DynamicTimeWidgetContent = ({element, timeText, dateText = null, dateParts = null, isVisible = true, isVideoBoard = false}) => {
    const style = useMemo(() => resolveDynamicTimeStyle(element, isVisible), [element, isVisible])
    const displayText = timeText || '--:--'
    const showDate = element.date === true && Boolean(dateText)
    const dateAlignment = element.dateAlignment === 'vertical' ? 'vertical' : 'horizontal'
    const formattedDate = dateAlignment === 'vertical' && dateParts?.length
        ? dateParts.map((part, index) => part.type === 'day'
            ? <span className="dynamic-time-widget-day" key={`${part.type}-${index}`}>{part.value}</span>
            : <Fragment key={`${part.type}-${index}`}>{part.value}</Fragment>)
        : dateText
    const ariaLabel = showDate
                      ? `Current journey date and time ${dateText}, ${displayText}`
                      : `Current journey time ${displayText}`

    return (
        <div
            className="dynamic-time-widget"
            style={style}
            aria-hidden={!isVisible}
            data-video-overlay-visible={isVideoBoard ? String(isVisible) : undefined}
        >
            <span className="dynamic-widget-part" role="timer" aria-label={ariaLabel}>
                {showDate
                 ? <DateTimeDisplay
                       className="dynamic-time-widget-date"
                       items={[{date: formattedDate, time: displayText}]}
                       stackDateTime={dateAlignment === 'vertical'}
                   />
                 : displayText}
            </span>
        </div>
    )
}
