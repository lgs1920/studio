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
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { useId, useRef } from 'react'

export const ARROW_VIEWBOX_WIDTH = 280
export const ARROW_VIEWBOX_HEIGHT = 160

export const ARROW_DEFAULT_ELEMENT = Object.freeze({
    shaftType:       'line',
    shaftColor:      '#ffffff',
    fillColor:       '#ffffff',
    gradientEnd:     '#55d6ff',
    borderColor:     '#000000',
    borderWidth:     1,
    opacity:         1,
    strokeWidth:     6,
    headLength:      30,
    headWidth:       32,
    startCap:        'none',
    endCap:          'arrow',
    fillStyle:       'solid',
    lineCap:         'round',
    tipRoundness:    0,
    taperStartRatio: 0.2,
    controlPoints:   [],
})

const ARROW_CENTER_Y = ARROW_VIEWBOX_HEIGHT / 2
const ARROW_INSET_X = 10
const MAX_CONTROL_POINTS = 64
const SAMPLES_PER_SEGMENT = 32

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
 * Normalize saved curve points to finite coordinates inside the SVG workspace.
 * @param {unknown} points - Saved control point collection.
 * @returns {Array<{x: number, y: number}>} Usable curve points.
 */
const normalizeControlPoints = points => {
    if (!Array.isArray(points)) {
        return []
    }

    return points
        .filter(point => Number.isFinite(Number(point?.x)) && Number.isFinite(Number(point?.y)))
        .slice(0, MAX_CONTROL_POINTS)
        .map(point => ({
            x: clampNumber(point.x, ARROW_INSET_X + 4, ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - 4, ARROW_VIEWBOX_WIDTH / 2),
            y: clampNumber(point.y, 4, ARROW_VIEWBOX_HEIGHT - 4, ARROW_CENTER_Y),
        }))
}

/**
 * Build a smooth Catmull-Rom path as a sampled native SVG line.
 * @param {Array<{x: number, y: number}>} controlPoints - Interior anchor points.
 * @returns {{points: Array<{x: number, y: number}>, segmentIndexes: number[], pathData: string}} Sampled path, segment mapping, and native SVG curve.
 */
const sampleSmoothPath = controlPoints => {
    const anchors = [
        {x: ARROW_INSET_X, y: ARROW_CENTER_Y},
        ...controlPoints,
        {x: ARROW_VIEWBOX_WIDTH - ARROW_INSET_X, y: ARROW_CENTER_Y},
    ]
    const points = []
    const segmentIndexes = []
    const pathCommands = [`M ${formatCoordinate(anchors[0].x)} ${formatCoordinate(anchors[0].y)}`]

    for (let segmentIndex = 0; segmentIndex < anchors.length - 1; segmentIndex++) {
        const point0 = anchors[Math.max(0, segmentIndex - 1)]
        const point1 = anchors[segmentIndex]
        const point2 = anchors[segmentIndex + 1]
        const point3 = anchors[Math.min(anchors.length - 1, segmentIndex + 2)]
        const control1 = {
            x: point1.x + ((point2.x - point0.x) / 6),
            y: point1.y + ((point2.y - point0.y) / 6),
        }
        const control2 = {
            x: point2.x - ((point3.x - point1.x) / 6),
            y: point2.y - ((point3.y - point1.y) / 6),
        }
        pathCommands.push(
            `C ${formatCoordinate(control1.x)} ${formatCoordinate(control1.y)} `
            + `${formatCoordinate(control2.x)} ${formatCoordinate(control2.y)} `
            + `${formatCoordinate(point2.x)} ${formatCoordinate(point2.y)}`,
        )

        for (let sampleIndex = 0; sampleIndex <= SAMPLES_PER_SEGMENT; sampleIndex++) {
            if (segmentIndex > 0 && sampleIndex === 0) {
                continue
            }

            const progress = sampleIndex / SAMPLES_PER_SEGMENT
            const inverse = 1 - progress
            const inverseSquared = inverse * inverse
            const progressSquared = progress * progress
            points.push({
                x: (inverseSquared * inverse * point1.x)
                   + (3 * inverseSquared * progress * control1.x)
                   + (3 * inverse * progressSquared * control2.x)
                   + (progressSquared * progress * point2.x),
                y: (inverseSquared * inverse * point1.y)
                   + (3 * inverseSquared * progress * control1.y)
                   + (3 * inverse * progressSquared * control2.y)
                   + (progressSquared * progress * point2.y),
            })
            segmentIndexes.push(segmentIndex)
        }
    }

    return {points, segmentIndexes, pathData: pathCommands.join(' ')}
}

/**
 * Convert a sampled path into an SVG path string.
 * @param {Array<{x: number, y: number}>} points - Ordered path coordinates.
 * @param {boolean} [close=false] - Whether to close the path.
 * @returns {string} SVG path data.
 */
const buildPathData = (points, close = false) => {
    if (points.length === 0) {
        return ''
    }

    const commands = points.map((point, index) => (
        `${index === 0 ? 'M' : 'L'} ${formatCoordinate(point.x)} ${formatCoordinate(point.y)}`
    ))
    return `${commands.join(' ')}${close ? ' Z' : ''}`
}

/**
 * Find the closest original anchor segment to an SVG-space point.
 * @param {Array<{x: number, y: number}>} points - Sampled path coordinates.
 * @param {number[]} segmentIndexes - Anchor segment for each sample.
 * @param {{x: number, y: number}} target - Pointer position in SVG coordinates.
 * @returns {number} Anchor segment index for the new control point.
 */
const findClosestSegmentIndex = (points, segmentIndexes, target) => {
    let closestDistance = Number.POSITIVE_INFINITY
    let closestIndex = 0

    for (let index = 0; index < points.length - 1; index++) {
        const start = points[index]
        const end = points[index + 1]
        const deltaX = end.x - start.x
        const deltaY = end.y - start.y
        const segmentLengthSquared = (deltaX * deltaX) + (deltaY * deltaY)
        const projection = segmentLengthSquared > 0
            ? clampNumber((((target.x - start.x) * deltaX) + ((target.y - start.y) * deltaY)) / segmentLengthSquared, 0, 1, 0)
            : 0
        const distanceX = target.x - (start.x + (projection * deltaX))
        const distanceY = target.y - (start.y + (projection * deltaY))
        const distance = (distanceX * distanceX) + (distanceY * distanceY)

        if (distance < closestDistance) {
            closestDistance = distance
            closestIndex = segmentIndexes[index + 1] ?? segmentIndexes[index] ?? 0
        }
    }

    return closestIndex
}

/**
 * Find the total length of a sampled polyline.
 * @param {Array<{x: number, y: number}>} points - Ordered path coordinates.
 * @returns {number} Total logical pixel length.
 */
const getPolylineLength = points => points.slice(1).reduce((length, point, index) => {
    const previous = points[index]
    return length + Math.hypot(point.x - previous.x, point.y - previous.y)
}, 0)

/**
 * Resolve a point at a distance from the beginning of a polyline.
 * @param {Array<{x: number, y: number}>} points - Ordered path coordinates.
 * @param {number} distance - Distance from the first point.
 * @returns {{x: number, y: number}} Point at the requested distance.
 */
const getPointAtDistance = (points, distance) => {
    let remaining = Math.max(0, distance)

    for (let index = 0; index < points.length - 1; index++) {
        const start = points[index]
        const end = points[index + 1]
        const deltaX = end.x - start.x
        const deltaY = end.y - start.y
        const segmentLength = Math.hypot(deltaX, deltaY)

        if (segmentLength === 0) {
            continue
        }

        if (remaining <= segmentLength) {
            const ratio = remaining / segmentLength
            return {x: start.x + (deltaX * ratio), y: start.y + (deltaY * ratio)}
        }

        remaining -= segmentLength
    }

    const last = points.at(-1) ?? {x: ARROW_VIEWBOX_WIDTH - ARROW_INSET_X, y: ARROW_CENTER_Y}
    return last
}

/**
 * Slice a sampled path between cap offsets.
 * @param {Array<{x: number, y: number}>} points - Full sampled centerline.
 * @param {number} startOffset - Distance removed from the start.
 * @param {number} endOffset - Distance removed from the end.
 * @returns {Array<{x: number, y: number}>} Visible shaft centerline.
 */
const trimPolyline = (points, startOffset, endOffset) => {
    const totalLength = getPolylineLength(points)
    const safeStart = Math.min(Math.max(0, startOffset), totalLength * 0.45)
    const safeEnd = Math.min(Math.max(0, endOffset), Math.max(0, totalLength - safeStart - 1))
    const visibleStartDistance = safeStart
    const visibleEndDistance = totalLength - safeEnd
    const visiblePoints = [getPointAtDistance(points, visibleStartDistance)]
    let traversed = 0

    for (let index = 0; index < points.length - 1; index++) {
        const start = points[index]
        const end = points[index + 1]
        traversed += Math.hypot(end.x - start.x, end.y - start.y)

        if (traversed > visibleStartDistance && traversed < visibleEndDistance) {
            visiblePoints.push(end)
        }
    }

    visiblePoints.push(getPointAtDistance(points, visibleEndDistance))
    return visiblePoints
}

/**
 * Build an outline polygon around a sampled path.
 * @param {Array<{x: number, y: number}>} points - Ordered centerline points.
 * @param {number} startWidth - Width at the start of the path.
 * @param {number} endWidth - Width at the end of the path.
 * @returns {string} Closed SVG path data for the filled shaft.
 */
const buildRibbonPath = (points, startWidth, endWidth) => {
    if (points.length < 2) {
        return ''
    }

    const totalLength = getPolylineLength(points) || 1
    let traversed = 0
    const leftSide = []
    const rightSide = []

    points.forEach((point, index) => {
        const previous = points[Math.max(0, index - 1)]
        const next = points[Math.min(points.length - 1, index + 1)]
        const tangentX = next.x - previous.x
        const tangentY = next.y - previous.y
        const tangentLength = Math.hypot(tangentX, tangentY) || 1
        const normalX = -tangentY / tangentLength
        const normalY = tangentX / tangentLength
        const progress = index > 0
            ? (traversed += Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y)) / totalLength
            : 0
        const halfWidth = (startWidth + ((endWidth - startWidth) * progress)) / 2

        leftSide.push({x: point.x + (normalX * halfWidth), y: point.y + (normalY * halfWidth)})
        rightSide.push({x: point.x - (normalX * halfWidth), y: point.y - (normalY * halfWidth)})
    })

    return buildPathData([...leftSide, ...rightSide.reverse()], true)
}

/**
 * Build a mirrored arrowhead outline around a local tip at the origin.
 * @param {Object} options - Arrowhead settings.
 * @param {number} options.length - Distance from tip to base.
 * @param {number} options.width - Width of the arrowhead at its base.
 * @param {number} options.roundness - Distance used to round the arrow tip.
 * @param {boolean} options.open - Whether to leave the head unfilled.
 * @returns {string} SVG path data in local coordinates pointing to the right.
 */
const buildArrowHeadPath = ({length, width, roundness, open}) => {
    const halfWidth = width / 2
    const baseX = -length
    const topY = -halfWidth
    const bottomY = halfWidth
    const radius = clampNumber(roundness, 0, Math.min(length, halfWidth), 0)
    const vectorLength = Math.hypot(length, halfWidth)
    const offsetRatio = vectorLength > 0 ? Math.min(0.85, radius / vectorLength) : 0
    const nearTopX = baseX * offsetRatio
    const nearTopY = topY * offsetRatio
    const nearBottomX = baseX * offsetRatio
    const nearBottomY = bottomY * offsetRatio
    const topBase = `${formatCoordinate(baseX)} ${formatCoordinate(topY)}`
    const bottomBase = `${formatCoordinate(baseX)} ${formatCoordinate(bottomY)}`

    if (radius <= 0) {
        return open
            ? `M ${topBase} L 0 0 L ${bottomBase}`
            : `M 0 0 L ${topBase} L ${bottomBase} Z`
    }

    const nearTop = `${formatCoordinate(nearTopX)} ${formatCoordinate(nearTopY)}`
    const nearBottom = `${formatCoordinate(nearBottomX)} ${formatCoordinate(nearBottomY)}`

    return open
        ? `M ${topBase} L ${nearTop} Q 0 0 ${nearBottom} L ${bottomBase}`
        : `M ${nearTop} L ${topBase} L ${bottomBase} L ${nearBottom} Q 0 0 ${nearTop} Z`
}

/**
 * Convert pointer coordinates into the arrow SVG coordinate system.
 * @param {PointerEvent} event - Pointer event to convert.
 * @param {SVGSVGElement} svgElement - Root SVG element.
 * @returns {{x: number, y: number}|null} Pointer point in viewBox coordinates.
 */
const getSvgPoint = (event, svgElement) => {
    try {
        const matrix = svgElement.getScreenCTM?.()
        if (matrix) {
            const point = svgElement.createSVGPoint()
            point.x = event.clientX
            point.y = event.clientY
            const transformed = point.matrixTransform(matrix.inverse())
            if (Number.isFinite(transformed.x) && Number.isFinite(transformed.y)) {
                return {x: transformed.x, y: transformed.y}
            }
        }
    }
    catch {
        // Use the bounding rectangle when the browser cannot invert the SVG transform.
    }

    const rect = svgElement.getBoundingClientRect()
    if (!rect.width || !rect.height) {
        return null
    }

    return {
        x: ((event.clientX - rect.left) / rect.width) * ARROW_VIEWBOX_WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * ARROW_VIEWBOX_HEIGHT,
    }
}

/**
 * Render a native SVG arrow with selectable shaft styles and editable curve points.
 * @param {Object} props - Arrow rendering properties.
 * @param {Object} [props.element] - Resolved per-instance appearance and path settings.
 * @param {string} [props.className] - Optional CSS class for the root SVG.
 * @param {string} [props.instanceId] - Unique arrow identifier used to scope SVG definitions.
 * @param {boolean} [props.editable=false] - Whether path points can be added and dragged.
 * @param {(points: Array<{x: number, y: number}>) => void} [props.onControlPointsChange] - Save callback for curve points.
 * @returns {import('react').ReactElement} SVG arrow annotation.
 */
export const ArrowSvg = ({
    element = ARROW_DEFAULT_ELEMENT,
    className = '',
    instanceId = '',
    editable = false,
    onControlPointsChange,
}) => {
    const generatedId = useId()
    const _drag = useRef(null)
    const idSource = instanceId || generatedId
    const gradientId = `arrow-gradient-${idSource.replace(/[^a-zA-Z0-9_-]/g, '-')}`
    const strokeWidth = clampNumber(element.strokeWidth, 1, 12, ARROW_DEFAULT_ELEMENT.strokeWidth)
    const borderWidth = clampNumber(element.borderWidth ?? element.outlineWidth, 0, 4, ARROW_DEFAULT_ELEMENT.borderWidth)
    const headLength = clampNumber(element.headLength, 8, 80, ARROW_DEFAULT_ELEMENT.headLength)
    const headWidth = clampNumber(element.headWidth, 8, 52, ARROW_DEFAULT_ELEMENT.headWidth)
    const tipRoundness = clampNumber(element.tipRoundness, 0, 10, ARROW_DEFAULT_ELEMENT.tipRoundness)
    const opacity = clampNumber(element.opacity, 0, 1, ARROW_DEFAULT_ELEMENT.opacity)
    const taperStartRatio = clampNumber(element.taperStartRatio, 0.1, 1, ARROW_DEFAULT_ELEMENT.taperStartRatio)
    const shaftColor = resolveColor(element.shaftColor ?? element.strokeColor, ARROW_DEFAULT_ELEMENT.shaftColor)
    const fillColor = resolveColor(element.fillColor ?? element.headFillColor, ARROW_DEFAULT_ELEMENT.fillColor)
    const gradientEnd = resolveColor(element.gradientEnd ?? element.headGradientEnd, ARROW_DEFAULT_ELEMENT.gradientEnd)
    const borderColor = resolveColor(element.borderColor ?? element.outlineColor, ARROW_DEFAULT_ELEMENT.borderColor)
    const shaftType = ['line', 'surface', 'tapered'].includes(element.shaftType)
        ? element.shaftType
        : ARROW_DEFAULT_ELEMENT.shaftType
    const startCap = ['none', 'arrow', 'circle', 'bar'].includes(element.startCap)
        ? element.startCap
        : ARROW_DEFAULT_ELEMENT.startCap
    const endCap = ['none', 'arrow', 'circle', 'bar'].includes(element.endCap)
        ? element.endCap
        : ARROW_DEFAULT_ELEMENT.endCap
    const fillStyleValue = element.fillStyle ?? element.headFillStyle
    const fillStyle = ['transparent', 'solid', 'gradient'].includes(fillStyleValue)
        ? fillStyleValue
        : ARROW_DEFAULT_ELEMENT.fillStyle
    const lineCap = ['round', 'square'].includes(element.lineCap) ? element.lineCap : ARROW_DEFAULT_ELEMENT.lineCap
    const controlPoints = normalizeControlPoints(element.controlPoints)
    const sampledPath = sampleSmoothPath(controlPoints)
    const pathData = sampledPath.pathData
    const isOpenHead = fillStyle === 'transparent'
    const startOffset = startCap === 'arrow' && !isOpenHead
        ? headLength
        : startCap === 'circle'
            ? headWidth / 2
            : 0
    const endOffset = endCap === 'arrow' && !isOpenHead
        ? headLength
        : endCap === 'circle'
            ? headWidth / 2
            : 0
    const shaftPoints = trimPolyline(sampledPath.points, startOffset, endOffset)
    const shaftPathData = buildPathData(shaftPoints)
    const startTip = sampledPath.points[0]
    const endTip = sampledPath.points.at(-1)
    const startTangent = sampledPath.points.length > 1
        ? {
            x: sampledPath.points[1].x - startTip.x,
            y: sampledPath.points[1].y - startTip.y,
        }
        : {x: 1, y: 0}
    const lastPoint = sampledPath.points.at(-2) ?? {x: endTip.x - 1, y: endTip.y}
    const endTangent = {x: endTip.x - lastPoint.x, y: endTip.y - lastPoint.y}
    const startAngle = (Math.atan2(startTangent.y, startTangent.x) * 180 / Math.PI) + 180
    const endAngle = Math.atan2(endTangent.y, endTangent.x) * 180 / Math.PI
    const ribbonStartWidth = shaftType === 'tapered' ? strokeWidth * taperStartRatio : strokeWidth
    const ribbonPathData = buildRibbonPath(
        shaftPoints,
        ribbonStartWidth,
        strokeWidth,
    )
    const headPathData = buildArrowHeadPath({
        length: headLength,
        width: headWidth,
        roundness: tipRoundness,
        open: isOpenHead,
    })
    const surfaceFill = fillStyle === 'transparent'
        ? 'none'
        : fillStyle === 'gradient'
            ? `url(#${gradientId})`
            : fillColor

    /**
     * Begin a new curve point or drag an existing point.
     * @param {PointerEvent} event - Pointer event from the path or point handle.
     * @param {number|null} pointIndex - Existing point index, or null to insert one.
     * @returns {void}
     */
    const beginPointDrag = (event, pointIndex = null) => {
        if (!editable || event.button !== 0 || !onControlPointsChange) {
            return
        }

        const svgElement = event.currentTarget.ownerSVGElement ?? event.currentTarget.closest('svg')
        const location = svgElement ? getSvgPoint(event, svgElement) : null
        if (!svgElement || !location) {
            return
        }

        event.preventDefault()
        event.stopPropagation()

        let nextPoints = controlPoints
        let dragPointIndex = pointIndex

        if (pointIndex === null) {
            if (controlPoints.length >= MAX_CONTROL_POINTS) {
                return
            }

            dragPointIndex = findClosestSegmentIndex(
                sampledPath.points,
                sampledPath.segmentIndexes,
                location,
            )
            nextPoints = [...controlPoints]
            nextPoints.splice(dragPointIndex, 0, {
                x: clampNumber(location.x, ARROW_INSET_X + 4, ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - 4, ARROW_VIEWBOX_WIDTH / 2),
                y: clampNumber(location.y, 4, ARROW_VIEWBOX_HEIGHT - 4, ARROW_CENTER_Y),
            })
            onControlPointsChange(nextPoints)
        }

        _drag.current = {pointerId: event.pointerId, pointIndex: dragPointIndex}
        try {
            svgElement.setPointerCapture(event.pointerId)
        }
        catch {
            // The pointer can still be tracked by the root SVG without capture.
        }
    }

    /**
     * Insert a point by keyboard at the midpoint of the current path.
     * @param {KeyboardEvent} event - Keyboard event from the add-point path.
     * @returns {void}
     */
    const handleAddPointKeyDown = event => {
        if (!['Enter', ' '].includes(event.key) || controlPoints.length >= MAX_CONTROL_POINTS) {
            return
        }

        event.preventDefault()
        const midpoint = sampledPath.points[Math.floor(sampledPath.points.length / 2)]
        const pointIndex = findClosestSegmentIndex(sampledPath.points, sampledPath.segmentIndexes, midpoint)
        const nextPoints = [...controlPoints]
        nextPoints.splice(pointIndex, 0, {
            x: clampNumber(midpoint.x, ARROW_INSET_X + 4, ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - 4, ARROW_VIEWBOX_WIDTH / 2),
            y: clampNumber(midpoint.y, 4, ARROW_VIEWBOX_HEIGHT - 4, ARROW_CENTER_Y),
        })
        onControlPointsChange?.(nextPoints)
    }

    /**
     * Move the active curve point while the pointer is captured by the SVG.
     * @param {PointerEvent} event - Pointer move event.
     * @returns {void}
     */
    const handlePointerMove = event => {
        const drag = _drag.current
        if (!editable || !drag || drag.pointerId !== event.pointerId) {
            return
        }

        const location = getSvgPoint(event, event.currentTarget)
        if (!location) {
            return
        }

        event.preventDefault()
        const nextPoints = [...controlPoints]
        nextPoints[drag.pointIndex] = {
            x: clampNumber(location.x, ARROW_INSET_X + 4, ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - 4, ARROW_VIEWBOX_WIDTH / 2),
            y: clampNumber(location.y, 4, ARROW_VIEWBOX_HEIGHT - 4, ARROW_CENTER_Y),
        }
        onControlPointsChange?.(nextPoints)
    }

    /**
     * End the active pointer drag and release capture when available.
     * @param {PointerEvent} event - Pointer completion event.
     * @returns {void}
     */
    const handlePointerEnd = event => {
        if (_drag.current?.pointerId !== event.pointerId) {
            return
        }

        _drag.current = null
        try {
            event.currentTarget.releasePointerCapture(event.pointerId)
        }
        catch {
            // The browser may already have released pointer capture.
        }
    }

    /**
     * Move or remove a focused curve point using the keyboard.
     * @param {KeyboardEvent} event - Keyboard event from a curve point.
     * @param {number} pointIndex - Index of the selected control point.
     * @returns {void}
     */
    const handleControlPointKeyDown = (event, pointIndex) => {
        if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            const nextPoints = [...controlPoints]
            nextPoints.splice(pointIndex, 1)
            onControlPointsChange?.(nextPoints)
            return
        }

        const step = event.shiftKey ? 5 : 1
        const offsets = {
            ArrowLeft: {x: -step, y: 0},
            ArrowRight: {x: step, y: 0},
            ArrowUp: {x: 0, y: -step},
            ArrowDown: {x: 0, y: step},
        }
        const offset = offsets[event.key]
        if (!offset) {
            return
        }

        event.preventDefault()
        const nextPoints = [...controlPoints]
        nextPoints[pointIndex] = {
            x: clampNumber(controlPoints[pointIndex].x + offset.x, ARROW_INSET_X + 4, ARROW_VIEWBOX_WIDTH - ARROW_INSET_X - 4, ARROW_VIEWBOX_WIDTH / 2),
            y: clampNumber(controlPoints[pointIndex].y + offset.y, 4, ARROW_VIEWBOX_HEIGHT - 4, ARROW_CENTER_Y),
        }
        onControlPointsChange?.(nextPoints)
    }

    /**
     * Render one endpoint marker with the same outline behavior as the shaft.
     * @param {string} cap - Endpoint marker style.
     * @param {{x: number, y: number}} point - Endpoint position.
     * @param {number} angle - Marker rotation in degrees.
     * @param {string} key - Stable endpoint key.
     * @returns {import('react').ReactElement|null} Endpoint marker SVG elements.
     */
    const renderCap = (cap, point, angle, key) => {
        if (cap === 'none') {
            return null
        }

        const transform = `translate(${formatCoordinate(point.x)} ${formatCoordinate(point.y)}) rotate(${formatCoordinate(angle)})`
        const outerStrokeWidth = strokeWidth + (2 * borderWidth)
        const markerShape = cap === 'arrow' ? (
            <path
                d={headPathData}
                fill={isOpenHead ? 'none' : surfaceFill}
                stroke={borderWidth > 0 ? borderColor : 'none'}
                strokeWidth={isOpenHead ? outerStrokeWidth : (2 * borderWidth)}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        ) : cap === 'circle' ? (
            <circle
                cx="0"
                cy="0"
                r={headWidth / 2}
                fill={surfaceFill}
                stroke={borderWidth > 0 ? borderColor : 'none'}
                strokeWidth={isOpenHead ? outerStrokeWidth : (2 * borderWidth)}
            />
        ) : (
            <path
                d={`M 0 ${formatCoordinate(-headWidth / 2)} L 0 ${formatCoordinate(headWidth / 2)}`}
                fill="none"
                stroke={borderWidth > 0 ? borderColor : 'none'}
                strokeWidth={outerStrokeWidth}
                strokeLinecap={lineCap}
            />
        )

        return (
            <g key={key} transform={transform}>
                {markerShape}
                {isOpenHead && cap === 'arrow' && (
                    <path
                        d={headPathData}
                        fill="none"
                        stroke={shaftColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
                {isOpenHead && cap === 'circle' && (
                    <circle
                        cx="0"
                        cy="0"
                        r={headWidth / 2}
                        fill="none"
                        stroke={shaftColor}
                        strokeWidth={strokeWidth}
                    />
                )}
                {cap === 'bar' && (
                    <path
                        d={`M 0 ${formatCoordinate(-headWidth / 2)} L 0 ${formatCoordinate(headWidth / 2)}`}
                        fill="none"
                        stroke={shaftColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap={lineCap}
                    />
                )}
            </g>
        )
    }

    const rootClassName = [className, editable ? 'lgs-widget-no-drag arrow-path-editing' : ''].filter(Boolean).join(' ')
    const outlineStrokeWidth = strokeWidth + (2 * borderWidth)

    return (
        <svg
            className={rootClassName}
            width={ARROW_VIEWBOX_WIDTH}
            height={ARROW_VIEWBOX_HEIGHT}
            viewBox={`0 0 ${ARROW_VIEWBOX_WIDTH} ${ARROW_VIEWBOX_HEIGHT}`}
            role={editable ? 'group' : 'img'}
            aria-label={editable ? 'Editable arrow path' : 'Arrow annotation'}
            focusable={editable ? 'true' : 'false'}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
        >
            {fillStyle === 'gradient' && (
                <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={fillColor}/>
                        <stop offset="100%" stopColor={gradientEnd}/>
                    </linearGradient>
                </defs>
            )}
            <g opacity={opacity}>
                {shaftType === 'line' ? (
                    <>
                        {borderWidth > 0 && (
                            <path
                                d={shaftPathData}
                                fill="none"
                                stroke={borderColor}
                                strokeWidth={outlineStrokeWidth}
                                strokeLinecap={lineCap}
                                strokeLinejoin="round"
                            />
                        )}
                        <path
                            d={shaftPathData}
                            fill="none"
                            stroke={shaftColor}
                            strokeWidth={strokeWidth}
                            strokeLinecap={lineCap}
                            strokeLinejoin="round"
                        />
                    </>
                ) : (
                    <path
                        d={ribbonPathData}
                        fill={surfaceFill}
                        stroke={borderWidth > 0 ? borderColor : 'none'}
                        strokeWidth={2 * borderWidth}
                        strokeLinejoin="round"
                    />
                )}
                {renderCap(startCap, startTip, startAngle, 'start-cap')}
                {renderCap(endCap, endTip, endAngle, 'end-cap')}
            </g>
            {editable && (
                <g className="arrow-path-edit-overlay" aria-label="Arrow curve points">
                    <path
                        className="arrow-path-hit-target lgs-widget-no-drag"
                        d={pathData}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(18, outlineStrokeWidth)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="stroke"
                        role="button"
                        tabIndex={0}
                        aria-label={UI_ACTIONS.addArrowCurvePoint.label}
                        onPointerDown={event => beginPointDrag(event)}
                        onKeyDown={handleAddPointKeyDown}
                    />
                    {controlPoints.map((point, index) => (
                        <g
                            key={`curve-point-${index}`}
                            className="arrow-path-edit-handle lgs-widget-no-drag"
                            transform={`translate(${formatCoordinate(point.x)} ${formatCoordinate(point.y)})`}
                            role="button"
                            tabIndex={0}
                            aria-label={`${UI_ACTIONS.moveArrowCurvePoint.label} ${index + 1}`}
                            onPointerDown={event => beginPointDrag(event, index)}
                            onKeyDown={event => handleControlPointKeyDown(event, index)}
                        >
                            <circle className="arrow-path-edit-hit-area" cx="0" cy="0" r="10"/>
                            <circle className="arrow-path-edit-point" cx="0" cy="0" r="5"/>
                        </g>
                    ))}
                </g>
            )}
        </svg>
    )
}
