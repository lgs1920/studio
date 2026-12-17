/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ArrowSvg.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-17
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { useId } from 'react'

export const ARROW_VIEWBOX_WIDTH = 280
export const ARROW_VIEWBOX_HEIGHT = 64

export const ARROW_DEFAULT_ELEMENT = Object.freeze({
    strokeColor:     '#ffffff',
    headFillColor:   '#ffffff',
    headGradientEnd: '#55d6ff',
    opacity:         1,
    strokeWidth:     6,
    headLength:      30,
    headWidth:       32,
    startCap:        'none',
    endCap:          'arrow',
    headFillStyle:   'solid',
    lineCap:         'round',
    tipRoundness:    0,
})

const ARROW_CENTER_Y = ARROW_VIEWBOX_HEIGHT / 2
const ARROW_INSET_X = 10

/**
 * Clamp a numeric arrow setting to its supported range.
 * @param {unknown} value - Candidate setting value.
 * @param {number} minimum - Minimum supported value.
 * @param {number} maximum - Maximum supported value.
 * @param {number} fallback - Value used when the candidate is invalid.
 * @returns {number} Sanitized setting value.
 */
const clampNumber = (value, minimum, maximum, fallback) => {
    if (value === null || value === undefined || value === '') {
        return fallback
    }

    const number = Number(value)
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback
}

/**
 * Resolve a CSS color value, falling back when it is missing or invalid.
 * @param {unknown} value - Candidate CSS color.
 * @param {string} fallback - Color used when the candidate is invalid.
 * @returns {string} Supported CSS color value.
 */
const resolveColor = (value, fallback) => {
    if (typeof value !== 'string' || value.trim() === '') {
        return fallback
    }

    const color = value.trim()
    return globalThis.CSS?.supports?.('color', color) === false ? fallback : color
}

/**
 * Format a coordinate for a compact, stable SVG path string.
 * @param {number} value - Coordinate value.
 * @returns {string} Coordinate rounded to two decimal places.
 */
const formatCoordinate = value => Number(value.toFixed(2)).toString()

/**
 * Build a mirrored arrowhead path for the requested side of the shaft.
 * @param {Object} options - Arrowhead geometry options.
 * @param {'start'|'end'} options.side - Shaft side occupied by the arrowhead.
 * @param {number} options.length - Distance from arrow tip to arrow base.
 * @param {number} options.width - Width of the arrowhead at its base.
 * @param {number} options.roundness - Distance used to round the arrow tip.
 * @param {boolean} options.open - Whether to leave the arrowhead unfilled.
 * @returns {string} SVG path data for the arrowhead.
 */
const buildArrowHeadPath = ({side, length, width, roundness, open}) => {
    const direction = side === 'start' ? 1 : -1
    const tipX = side === 'start' ? ARROW_INSET_X : ARROW_VIEWBOX_WIDTH - ARROW_INSET_X
    const baseX = tipX + (direction * length)
    const halfWidth = width / 2
    const topY = ARROW_CENTER_Y - halfWidth
    const bottomY = ARROW_CENTER_Y + halfWidth
    const radius = clampNumber(roundness, 0, Math.min(length, halfWidth), 0)
    const vectorLength = Math.hypot(baseX - tipX, halfWidth)
    const offsetRatio = vectorLength > 0 ? Math.min(0.85, radius / vectorLength) : 0
    const nearTopX = tipX + ((baseX - tipX) * offsetRatio)
    const nearTopY = ARROW_CENTER_Y + ((topY - ARROW_CENTER_Y) * offsetRatio)
    const nearBottomX = tipX + ((baseX - tipX) * offsetRatio)
    const nearBottomY = ARROW_CENTER_Y + ((bottomY - ARROW_CENTER_Y) * offsetRatio)
    const topBase = `${formatCoordinate(baseX)} ${formatCoordinate(topY)}`
    const bottomBase = `${formatCoordinate(baseX)} ${formatCoordinate(bottomY)}`
    const tip = `${formatCoordinate(tipX)} ${formatCoordinate(ARROW_CENTER_Y)}`

    if (radius <= 0) {
        return open
            ? `M ${topBase} L ${tip} L ${bottomBase}`
            : `M ${tip} L ${topBase} L ${bottomBase} Z`
    }

    const nearTop = `${formatCoordinate(nearTopX)} ${formatCoordinate(nearTopY)}`
    const nearBottom = `${formatCoordinate(nearBottomX)} ${formatCoordinate(nearBottomY)}`

    return open
        ? `M ${topBase} L ${nearTop} Q ${tip} ${nearBottom} L ${bottomBase}`
        : `M ${nearTop} L ${topBase} L ${bottomBase} L ${nearBottom} Q ${tip} ${nearTop} Z`
}

/**
 * Render a native SVG arrow using sanitized instance appearance settings.
 * @param {Object} props - Arrow rendering properties.
 * @param {Object} [props.element] - Resolved per-instance appearance settings.
 * @param {string} [props.className] - Optional CSS class for the root SVG.
 * @param {string} [props.instanceId] - Unique arrow identifier used to scope SVG definitions.
 * @returns {import('react').ReactElement} SVG arrow annotation.
 */
export const ArrowSvg = ({element = ARROW_DEFAULT_ELEMENT, className = '', instanceId = ''}) => {
    const generatedId = useId()
    const idSource = instanceId || generatedId
    const gradientId = `arrow-gradient-${idSource.replace(/[^a-zA-Z0-9_-]/g, '-')}`
    const strokeWidth = clampNumber(element.strokeWidth, 1, 12, ARROW_DEFAULT_ELEMENT.strokeWidth)
    const headLength = clampNumber(element.headLength, 8, 80, ARROW_DEFAULT_ELEMENT.headLength)
    const headWidth = clampNumber(element.headWidth, 8, 52, ARROW_DEFAULT_ELEMENT.headWidth)
    const tipRoundness = clampNumber(element.tipRoundness, 0, 10, ARROW_DEFAULT_ELEMENT.tipRoundness)
    const opacity = clampNumber(element.opacity, 0, 1, ARROW_DEFAULT_ELEMENT.opacity)
    const strokeColor = resolveColor(element.strokeColor, ARROW_DEFAULT_ELEMENT.strokeColor)
    const headFillColor = resolveColor(element.headFillColor, ARROW_DEFAULT_ELEMENT.headFillColor)
    const headGradientEnd = resolveColor(element.headGradientEnd, ARROW_DEFAULT_ELEMENT.headGradientEnd)
    const startCap = ['none', 'arrow'].includes(element.startCap) ? element.startCap : ARROW_DEFAULT_ELEMENT.startCap
    const endCap = ['none', 'arrow'].includes(element.endCap) ? element.endCap : ARROW_DEFAULT_ELEMENT.endCap
    const headFillStyle = ['transparent', 'solid', 'gradient'].includes(element.headFillStyle)
        ? element.headFillStyle
        : ARROW_DEFAULT_ELEMENT.headFillStyle
    const lineCap = ['round', 'square'].includes(element.lineCap) ? element.lineCap : ARROW_DEFAULT_ELEMENT.lineCap
    const leftBaseX = ARROW_INSET_X + headLength
    const rightBaseX = ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - headLength
    const isOpenHead = headFillStyle === 'transparent'
    const effectiveTipRoundness = Math.min(tipRoundness, headLength, headWidth / 2)
    const roundTipInset = effectiveTipRoundness * headLength / Math.hypot(headLength, headWidth / 2) / 2
    const shaftStartX = startCap === 'arrow'
        ? (isOpenHead ? ARROW_INSET_X + roundTipInset : leftBaseX)
        : ARROW_INSET_X
    const shaftEndX = endCap === 'arrow'
        ? (isOpenHead ? ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - roundTipInset : rightBaseX)
        : ARROW_VIEWBOX_WIDTH - ARROW_INSET_X
    const headFill = headFillStyle === 'gradient' ? `url(#${gradientId})` : headFillColor
    const startPath = startCap === 'arrow'
        ? buildArrowHeadPath({side: 'start', length: headLength, width: headWidth, roundness: tipRoundness, open: isOpenHead})
        : null
    const endPath = endCap === 'arrow'
        ? buildArrowHeadPath({side: 'end', length: headLength, width: headWidth, roundness: tipRoundness, open: isOpenHead})
        : null

    return (
        <svg
            className={className}
            width={ARROW_VIEWBOX_WIDTH}
            height={ARROW_VIEWBOX_HEIGHT}
            viewBox={`0 0 ${ARROW_VIEWBOX_WIDTH} ${ARROW_VIEWBOX_HEIGHT}`}
            role="img"
            aria-label="Arrow annotation"
            focusable="false"
        >
            {headFillStyle === 'gradient' && (
                <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={headFillColor}/>
                        <stop offset="100%" stopColor={headGradientEnd}/>
                    </linearGradient>
                </defs>
            )}
            <g opacity={opacity}>
                <line
                    x1={shaftStartX}
                    y1={ARROW_CENTER_Y}
                    x2={shaftEndX}
                    y2={ARROW_CENTER_Y}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap={lineCap}
                />
                {[startPath, endPath].map((path, index) => path && (
                    <path
                        key={index === 0 ? 'start' : 'end'}
                        d={path}
                        fill={isOpenHead ? 'none' : headFill}
                        stroke={isOpenHead ? strokeColor : 'none'}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                ))}
            </g>
        </svg>
    )
}
