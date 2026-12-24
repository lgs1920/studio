/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetGridOverlay.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-16
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    buildCenteredGridLines,
    DEFAULT_WIDGET_GRID_SETTINGS,
    getWidgetGridSettings,
} from '@Core/ui/widget-manager/widgetGridUtils'
import {VIDEO_WIDGETS_BOARD, WIDGET_LAYER_START} from '@Core/constants'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {useSnapshot} from 'valtio'

const EMPTY_RECT = null
const IDENTITY_SCALE = {x: 1, y: 1}

/** Compare viewport rectangles without triggering redundant grid renders. */
const sameRect = (a, b) => (
    a?.left === b?.left &&
    a?.top === b?.top &&
    a?.width === b?.width &&
    a?.height === b?.height &&
    a?.right === b?.right &&
    a?.bottom === b?.bottom
)

/** Compare horizontal and vertical preview scale values. */
const sameScale = (a, b) => a?.x === b?.x && a?.y === b?.y

/** Read the board bounds in viewport coordinates. */
const readBoardRect = (widgetsBoard) => {
    const board = __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
    const rect = board?.getBoundingClientRect?.()
    if (!rect || rect.width <= 0 || rect.height <= 0) {
        return EMPTY_RECT
    }

    return {
        left:   rect.left,
        top:    rect.top,
        right:  rect.right,
        bottom: rect.bottom,
        width:  rect.width,
        height: rect.height,
    }
}

/** Read the rendered-to-logical scale for a video widget board. */
const readBoardScale = (widgetsBoard) => {
    const board = __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
    const rect = board?.getBoundingClientRect?.()
    if (!rect || !(board.offsetWidth > 0) || !(board.offsetHeight > 0)) {
        return IDENTITY_SCALE
    }

    return {
        x: rect.width / board.offsetWidth,
        y: rect.height / board.offsetHeight,
    }
}

/** Render the configured alignment grid over its active widget board. */
export const WidgetGridOverlay = ({widgetsBoard}) => {
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, DEFAULT_WIDGET_GRID_SETTINGS)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const expert = video.replayExpertEditorActive === true
    if (widgetsBoard === VIDEO_WIDGETS_BOARD && (expert || replay.basicPreparationActive)) {
        return gridSnapshot.enabled
            ? <PreparationGrid key={String(expert)} expert={expert} size={getWidgetGridSettings(gridSnapshot).size}/>
            : null
    }

    return <BoardGrid widgetsBoard={widgetsBoard} gridSnapshot={gridSnapshot}/>
}

/** Let the browser resize the grid with the interactive crop, including preview transforms. */
const PreparationGrid = ({expert, size}) => {
    const [layout, setLayout] = useState(null)
    useEffect(() => {
        const surface = expert ? '.replay-expert-editor__cropper-content' : '.lgs-basic-replay-preparation-cropper-content'
        let observedHost = null
        const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure())
        /** Freeze logical spacing during the gesture and restore snapping coordinates on release. */
        const measure = () => {
            const zone = document.querySelector(surface + ' .video-crop-zone-widget .crop-zone')
            const host = zone?.closest('.video-crop-zone-widget')
            if (host !== observedHost) {
                resizeObserver?.disconnect()
                observedHost = host
                if (host) resizeObserver?.observe(host)
            }
            if (!host) {
                setLayout(null)
                return
            }
            if (host.classList.contains('resizing')) return
            const width = host.offsetWidth
            const height = host.offsetHeight
            setLayout(current => {
                if (current?.host === host && current.width === width && current.height === height) {
                    return current
                }
                return width && height ? {host, width, height} : null
            })
        }
        const observer = new MutationObserver(measure)
        observer.observe(document.body, {childList: true, subtree: true})
        document.addEventListener('onCropResize', measure)
        document.addEventListener('onCropUpdate', measure)
        window.addEventListener('resize', measure)
        measure()
        return () => {
            observer.disconnect()
            resizeObserver?.disconnect()
            document.removeEventListener('onCropResize', measure)
            document.removeEventListener('onCropUpdate', measure)
            window.removeEventListener('resize', measure)
        }
    }, [expert])

    if (!layout) return null
    const {host, width, height} = layout
    const lines = buildCenteredGridLines({left: 0, top: 0, width, height, right: width, bottom: height}, size)
    return createPortal(
        <div className="lgs-widget-grid-overlay" aria-hidden="true" style={{position: 'absolute', inset: 0, zIndex: 0}}>
            {lines.verticalGuidelines.map(x => (
                <span key={`v-${x}`} className="lgs-widget-grid-overlay-line lgs-widget-grid-overlay-line-vertical"
                      style={{left: `${100 * x / width}%`}}/>
            ))}
            {lines.horizontalGuidelines.map(y => (
                <span key={`h-${y}`} className="lgs-widget-grid-overlay-line lgs-widget-grid-overlay-line-horizontal"
                      style={{top: `${100 * y / height}%`}}/>
            ))}
        </div>,
        host,
    )
}

/** Render a screen-space grid outside Replay preparation. */
const BoardGrid = ({widgetsBoard, gridSnapshot}) => {
    const grid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size],
    )
    const [rect, setRect] = useState(() => readBoardRect(widgetsBoard))
    const [gridScale, setGridScale] = useState(() => (
        widgetsBoard === VIDEO_WIDGETS_BOARD
            ? readBoardScale(widgetsBoard)
            : IDENTITY_SCALE
    ))
    useEffect(() => {
        if (!grid.enabled) {
            setRect(EMPTY_RECT)
            return
        }
        let frame = null
        let resizeObserver = null
        let observedElements = []
        /** Queue a coalesced measurement of the board's rendered bounds. */
        const updateRect = () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            frame = requestAnimationFrame(() => {
                frame = null
                const board = __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
                const nextElements = board ? [board] : []
                if (nextElements.length !== observedElements.length
                    || nextElements.some(element => !observedElements.includes(element))) {
                    resizeObserver?.disconnect()
                    observedElements = nextElements
                    observedElements.forEach(element => resizeObserver?.observe(element))
                }

                const next = readBoardRect(widgetsBoard)
                setRect(current => sameRect(current, next) ? current : next)
                const nextScale = widgetsBoard === VIDEO_WIDGETS_BOARD
                    ? readBoardScale(widgetsBoard)
                    : IDENTITY_SCALE
                setGridScale(current => sameScale(current, nextScale) ? current : nextScale)
            })
        }

        resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateRect) : null
        updateRect()

        document.addEventListener('onCropUpdate', updateRect)
        window.addEventListener('resize', updateRect)
        window.addEventListener('scroll', updateRect, true)

        return () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            resizeObserver?.disconnect()
            document.removeEventListener('onCropUpdate', updateRect)
            window.removeEventListener('resize', updateRect)
            window.removeEventListener('scroll', updateRect, true)
        }
    }, [grid.enabled, widgetsBoard])

    const lineSizeX = grid.size * (widgetsBoard === VIDEO_WIDGETS_BOARD ? gridScale.x : 1)
    const lineSizeY = grid.size * (widgetsBoard === VIDEO_WIDGETS_BOARD ? gridScale.y : 1)
    const lines = useMemo(
        () => rect
            ? buildCenteredGridLines(rect, {x: lineSizeX, y: lineSizeY}, {normalizeSize: false})
            : {verticalGuidelines: [], horizontalGuidelines: []},
        [lineSizeX, lineSizeY, rect],
    )

    if (!grid.enabled || !rect || typeof document === 'undefined') {
        return null
    }

    const zIndex = WIDGET_LAYER_START - 1

    return createPortal(
        <div
            className="lgs-widget-grid-overlay"
            aria-hidden="true"
            style={{
                left: `${rect.left}px`,
                top: `${rect.top}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                zIndex,
            }}
        >
            {lines.verticalGuidelines.map((x) => (
                <span
                    key={`v-${x}`}
                    className="lgs-widget-grid-overlay-line lgs-widget-grid-overlay-line-vertical"
                    style={{left: `${x - rect.left}px`}}
                />
            ))}
            {lines.horizontalGuidelines.map((y) => (
                <span
                    key={`h-${y}`}
                    className="lgs-widget-grid-overlay-line lgs-widget-grid-overlay-line-horizontal"
                    style={{top: `${y - rect.top}px`}}
                />
            ))}
        </div>,
        document.body,
    )
}
