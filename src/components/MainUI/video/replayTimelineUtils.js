/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replayTimelineUtils.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-29
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    REPLAY_CLIP_SLOT_POST_REPLAY,
    REPLAY_CLIP_SLOT_PRE_REPLAY,
} from '@Core/ui/replay/JourneyReplayClips'
import {REPLAY_PREPARATION_TRACK_REPLAY} from '@Core/ui/replay/ReplayPreparationTimeline'

/**
 * Shared UI helpers for the Replay preparation timeline.
 */

export const REPLAY_TIMELINE_UI = Object.freeze({
    headerHeight: 42,
    horizontalScrollbarHeight: 8,
    minWidth: 352,
    minHeight: 156,
    layoutMinHeight: 74,
    maxWidth: 3840,
    maxHeight: 2160,
    minimumVisibleDurationSeconds: 5,
    minimumVisibleTrackCount: 1,
    maximumVisibleTrackCount: 3,
    previewTopHeight: 56,
    outerPadding: 24,
    outerBorderWidth: 2,
    legendResizerWidth: 6,
    scaleOffset: 20,
    scrubThrottleMillis: 50,
    legendMaxWidth: 250,
    legendMinWidth: 50,
    legendWidth: 150,
    rowHeight: 24,
    scaleIntervalMillis: 200,
    scaleSplitCount: 5,
    scaleWidth: 40,
    horizontalScrollDurationRatio: 0.2,
})

/**
 * Build pale red background zones for Replay intro and outro clips.
 *
 * Zones follow displayed Replay clip ranges and target only widget tracks
 * whose clips are all bounded to Replay.
 *
 * @param {Object} options - Displayed timeline tracks.
 * @param {Array} options.tracks - Displayed timeline tracks.
 * @returns {Array} Controlled Timeline background zone definitions.
 */
export const buildReplayClipBackgroundZones = ({tracks = []} = {}) => {
    if (!Array.isArray(tracks)) {
        return []
    }

    const replayTrack = tracks.find(track => track?.id === REPLAY_PREPARATION_TRACK_REPLAY)
    const replayClips = Array.isArray(replayTrack?.clips) ? replayTrack.clips : []
    const replayBoundTrackIds = tracks
        .filter(track => track?.id !== REPLAY_PREPARATION_TRACK_REPLAY
            && Array.isArray(track?.widgetIds)
            && track.widgetIds.length > 0
            && Array.isArray(track?.clips)
            && track.clips.length > 0
            && track.clips.every(clip => clip?.relativeTo != null && clip?.bounds === 'parent'))
        .map(track => track.id)
        .filter(trackId => trackId !== null && trackId !== undefined)

    if (replayBoundTrackIds.length === 0) {
        return []
    }

    const zones = []
    for (const clip of replayClips) {
        const startMillis = Number(clip?.startMillis ?? Number(clip?.start) * 1000)
        const endMillis = Number(clip?.endMillis ?? Number(clip?.end) * 1000)
        const isEndpointClip = clip?.kind === REPLAY_CLIP_SLOT_PRE_REPLAY
            || clip?.kind === REPLAY_CLIP_SLOT_POST_REPLAY

        if (!isEndpointClip
            || !Number.isFinite(startMillis)
            || !Number.isFinite(endMillis)
            || endMillis <= startMillis) {
            continue
        }

        zones.push({
            trackIds: [...replayBoundTrackIds],
            startMillis: Math.round(startMillis),
            durationMillis: Math.round(endMillis - startMillis),
            style: {
                backgroundColor: 'var(--wa-color-warning-40)',
                backgroundImage: 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--wa-color-warning-70) 45%, transparent) 0 2px, transparent 2px 7px)',
            },
        })
    }

    return zones
}

/**
 * Define the Replay color choices exposed by the application timeline.
 *
 * The Web Component consumes this palette but does not own its visual colors.
 */
export const REPLAY_TIMELINE_COLOR_SWATCHES = Object.freeze([
    Object.freeze({color: '#ef4444', label: 'Red', palette: 'red'}),
    Object.freeze({color: '#f97316', label: 'Orange', palette: 'orange'}),
    Object.freeze({color: '#eab308', label: 'Yellow', palette: 'yellow'}),
    Object.freeze({color: '#22c55e', label: 'Green', palette: 'green'}),
    Object.freeze({color: '#06b6d4', label: 'Cyan', palette: 'cyan'}),
    Object.freeze({color: '#3b82f6', label: 'Blue', palette: 'blue'}),
    Object.freeze({color: '#6366f1', label: 'Indigo', palette: 'indigo'}),
    Object.freeze({color: '#a855f7', label: 'Purple', palette: 'purple'}),
    Object.freeze({color: '#ec4899', label: 'Pink', palette: 'pink'}),
    Object.freeze({color: '#6b7280', label: 'Gray', palette: 'gray'}),
])

/**
 * Define the supported timeline zoom range and increment.
 */
export const REPLAY_TIMELINE_ZOOM = Object.freeze({
    defaultPercent: 0,
    maxPercent:     500,
    minPercent:     -50,
    stepPercent:    20,
})

/**
 * Define the major and minor time units used by the timeline ruler.
 *
 * Every major unit has at most five subdivisions. The major unit becomes
 * shorter as the zoom increases so the secondary graduation reaches 50 ms.
 */
export const REPLAY_TIMELINE_TIME_UNITS = Object.freeze([
    Object.freeze({
        id:             'two-seconds',
        majorSeconds:   2,
        minorMillis:    400,
        scaleSplitCount: 5,
        maxZoomPercent: -1,
    }),
    Object.freeze({
        id:             'second',
        majorSeconds:   1,
        minorMillis:    200,
        scaleSplitCount: 5,
        maxZoomPercent: 99,
    }),
    Object.freeze({
        id:             'half-second',
        majorSeconds:   0.5,
        minorMillis:    100,
        scaleSplitCount: 5,
        maxZoomPercent: 299,
    }),
    Object.freeze({
        id:             'quarter-second',
        majorSeconds:   0.25,
        minorMillis:    50,
        scaleSplitCount: 5,
        maxZoomPercent: REPLAY_TIMELINE_ZOOM.maxPercent,
    }),
])

/**
 * Clamp a timeline zoom percentage to the supported range.
 *
 * @param {number} zoomPercent - Requested zoom percentage.
 * @returns {number} Clamped zoom percentage.
 */
export const clampReplayTimelineZoom = zoomPercent => {
    const numericZoom = Number(zoomPercent)
    const safeZoom = Number.isFinite(numericZoom)
        ? numericZoom
        : REPLAY_TIMELINE_ZOOM.defaultPercent
    return Math.min(
        REPLAY_TIMELINE_ZOOM.maxPercent,
        Math.max(REPLAY_TIMELINE_ZOOM.minPercent, safeZoom),
    )
}

/**
 * Move the timeline zoom by one configured increment.
 *
 * @param {number} zoomPercent - Current zoom percentage.
 * @param {number} direction - Positive or negative movement direction.
 * @returns {number} Next clamped zoom percentage.
 */
export const stepReplayTimelineZoom = (zoomPercent, direction) => {
    const numericDirection = Number(direction)
    const sign = numericDirection < 0 ? -1 : numericDirection > 0 ? 1 : 0
    return clampReplayTimelineZoom(
        clampReplayTimelineZoom(zoomPercent) + (sign * REPLAY_TIMELINE_ZOOM.stepPercent),
    )
}

/**
 * Resolve the ruler unit for a timeline zoom percentage.
 *
 * @param {number} zoomPercent - Current zoom percentage.
 * @returns {Object} Major and minor ruler unit configuration.
 */
export const resolveReplayTimelineScale = zoomPercent => {
    const normalizedZoom = clampReplayTimelineZoom(zoomPercent)
    return REPLAY_TIMELINE_TIME_UNITS.find(unit => normalizedZoom <= unit.maxZoomPercent)
        ?? REPLAY_TIMELINE_TIME_UNITS[REPLAY_TIMELINE_TIME_UNITS.length - 1]
}

/**
 * Resolve the natural height of the Replay timeline surface.
 *
 * @param {number} rowCount - Number of visible timeline rows.
 * @returns {number} Timeline height in pixels.
 */
export const resolveReplayTimelineHeight = rowCount => REPLAY_TIMELINE_UI.previewTopHeight
    + REPLAY_TIMELINE_UI.outerPadding
    + REPLAY_TIMELINE_UI.outerBorderWidth
    + resolveReplayTimelineLayoutHeight(rowCount)

/**
 * Resolve the minimum height of the timeline layout inside its outer host.
 *
 * @param {number} rowCount - Number of timeline rows.
 * @returns {number} Timeline layout height in pixels.
 */
export const resolveReplayTimelineLayoutHeight = rowCount => REPLAY_TIMELINE_UI.headerHeight
    + REPLAY_TIMELINE_UI.horizontalScrollbarHeight
    + (Math.min(
        REPLAY_TIMELINE_UI.maximumVisibleTrackCount,
        Math.max(REPLAY_TIMELINE_UI.minimumVisibleTrackCount, Math.floor(Number(rowCount) || 0)),
    ) * REPLAY_TIMELINE_UI.rowHeight)

/**
 * Resolve the minimum outer width required to show five seconds of the ruler.
 *
 * @returns {number} Minimum timeline width in pixels.
 */
export const resolveReplayTimelineMinimumWidth = () => REPLAY_TIMELINE_UI.minWidth

/**
 * Resolve the minimum outer dimensions required by the floating timeline.
 *
 * @param {number} rowCount - Number of timeline rows.
 * @returns {{width: number, height: number, layoutHeight: number}} Minimum dimensions.
 */
export const resolveReplayTimelineMinimumDimensions = rowCount => ({
    width:        resolveReplayTimelineMinimumWidth(),
    height:       resolveReplayTimelineHeight(rowCount),
    layoutHeight: resolveReplayTimelineLayoutHeight(rowCount),
})

/**
 * Resolve the row height used when the timeline receives additional vertical space.
 * The horizontal scrollbar consumes part of that space in the package-owned grid.
 *
 * @param {Object} options - Timeline layout dimensions.
 * @param {number} options.height - Available timeline height in pixels.
 * @param {number} options.rowCount - Number of timeline rows.
 * @returns {number} Vertical row height in pixels.
 */
export const resolveReplayTimelineRowHeight = ({height, rowCount}) => {
    const safeHeight = Number(height)
    const safeRowCount = Math.max(1, Math.floor(Number(rowCount) || 0))
    const availableRowsHeight = (Number.isFinite(safeHeight) ? safeHeight : resolveReplayTimelineLayoutHeight(0))
        - REPLAY_TIMELINE_UI.headerHeight
        - REPLAY_TIMELINE_UI.horizontalScrollbarHeight
    return Math.max(
        REPLAY_TIMELINE_UI.rowHeight,
        Math.floor(availableRowsHeight / safeRowCount),
    )
}

/**
 * Resolve the number of ruler units required to cover both the Replay duration
 * and the available horizontal timeline surface.
 *
 * @param {Object} options - Timeline scale dimensions.
 * @param {number} options.durationSeconds - Replay duration in seconds.
 * @param {number} options.majorSeconds - Duration represented by one major unit.
 * @param {number} [options.width=0] - Available timeline width in pixels.
 * @param {number} [options.durationPaddingRatio=0] - Additional duration reserved for horizontal scrolling.
 * @returns {number} Number of major ruler units.
 */
export const resolveReplayTimelineScaleCount = ({durationSeconds, majorSeconds, width = 0, durationPaddingRatio = 0}) => {
    const safeDuration = Math.max(0, Number(durationSeconds) || 0)
    const safeMajorSeconds = Math.max(Number.EPSILON, Number(majorSeconds) || 0)
    const safePaddingRatio = Math.max(0, Number(durationPaddingRatio) || 0)
    const durationScaleCount = Math.ceil((safeDuration * (1 + safePaddingRatio)) / safeMajorSeconds)
    const widthScaleCount = Math.ceil(Math.max(0, Number(width) || 0) / REPLAY_TIMELINE_UI.scaleWidth)
    return Math.max(1, durationScaleCount, widthScaleCount)
}

/**
 * Add stable row selectors used by the external timeline legend.
 *
 * @param {Array} editorData - Timeline editor rows.
 * @returns {Array} Editor rows decorated with stable row selectors.
 */
export const decorateReplayTimelineEditorData = editorData => (editorData ?? []).map((row, index) => ({
    ...row,
    classNames: [
        ...(row.classNames ?? []),
        `replay-timeline-row-index-${index}`,
    ],
}))

/**
 * Resolve the CSS transform used to align the external legend with the rows.
 *
 * @param {number} scrollTop - Current timeline vertical scroll offset.
 * @returns {string} CSS translation for the legend rows.
 */
export const resolveReplayTimelineLegendTransform = scrollTop => {
    const normalizedScrollTop = Number(scrollTop)
    const safeScrollTop = Number.isFinite(normalizedScrollTop) ? Math.max(0, normalizedScrollTop) : 0
    return `translateY(-${safeScrollTop}px)`
}
