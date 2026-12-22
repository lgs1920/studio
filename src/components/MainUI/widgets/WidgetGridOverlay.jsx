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
 * Last modified: 2026-12-22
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
import {getReplayExpertCropZoneElement} from '@Components/JourneyReplay/replayExpertCropBounds'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {useSnapshot} from 'valtio'

const EMPTY_RECT = null
const IDENTITY_SCALE = {x: 1, y: 1}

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

const resolveGridBoundsElement = (widgetsBoard, isReplayExpertEditorActive) => (
    isReplayExpertEditorActive && widgetsBoard === VIDEO_WIDGETS_BOARD
        ? getReplayExpertCropZoneElement()
        : __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
)

const readBoardRect = (widgetsBoard, isReplayExpertEditorActive) => {
    const board = resolveGridBoundsElement(widgetsBoard, isReplayExpertEditorActive)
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

const readBoardScale = (widgetsBoard, isReplayExpertEditorActive) => {
    const board = resolveGridBoundsElement(widgetsBoard, isReplayExpertEditorActive)
    const rect = board?.getBoundingClientRect?.()
    if (!rect || !(board.offsetWidth > 0) || !(board.offsetHeight > 0)) {
        return IDENTITY_SCALE
    }

    return {
        x: rect.width / board.offsetWidth,
        y: rect.height / board.offsetHeight,
    }
}

export const WidgetGridOverlay = ({widgetsBoard}) => {
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, DEFAULT_WIDGET_GRID_SETTINGS)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const isReplayExpertEditorActive = video.replayExpertEditorActive === true
    const isReplayPreparationActive = isReplayExpertEditorActive || replay.basicPreparationActive === true
    const grid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size],
    )
    const [rect, setRect] = useState(() => readBoardRect(widgetsBoard, isReplayExpertEditorActive))
    const [gridScale, setGridScale] = useState(() => (
        widgetsBoard === VIDEO_WIDGETS_BOARD
            ? readBoardScale(widgetsBoard, isReplayExpertEditorActive)
            : IDENTITY_SCALE
    ))

    useEffect(() => {
        if (!grid.enabled) {
            setRect(EMPTY_RECT)
            return
        }
        if (isReplayExpertEditorActive && widgetsBoard === VIDEO_WIDGETS_BOARD) {
            setRect(EMPTY_RECT)
        }

        let frame = null
        let resizeObserver = null
        let observedElements = []
        const updateRect = () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            frame = requestAnimationFrame(() => {
                frame = null
                const boundsElement = resolveGridBoundsElement(widgetsBoard, isReplayExpertEditorActive)
                const board = __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
                const previewArea = isReplayExpertEditorActive && widgetsBoard === VIDEO_WIDGETS_BOARD
                    ? document.querySelector('.replay-expert-editor__preview-area')
                    : null
                const nextElements = Array.from(new Set([board, boundsElement, previewArea].filter(Boolean)))
                if (nextElements.length !== observedElements.length
                    || nextElements.some(element => !observedElements.includes(element))) {
                    resizeObserver?.disconnect()
                    observedElements = nextElements
                    observedElements.forEach(element => resizeObserver?.observe(element))
                }

                const next = readBoardRect(widgetsBoard, isReplayExpertEditorActive)
                setRect(current => sameRect(current, next) ? current : next)
                const nextScale = widgetsBoard === VIDEO_WIDGETS_BOARD
                    ? readBoardScale(widgetsBoard, isReplayExpertEditorActive)
                    : IDENTITY_SCALE
                setGridScale(current => sameScale(current, nextScale) ? current : nextScale)
            })
        }

        resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateRect) : null
        updateRect()

        const cropperDomObserver = isReplayPreparationActive && typeof MutationObserver !== 'undefined'
            ? new MutationObserver(updateRect)
            : null
        cropperDomObserver?.observe(document.body, {childList: true, subtree: true})
        const previewLayoutObserver = isReplayPreparationActive && typeof MutationObserver !== 'undefined'
            ? new MutationObserver(updateRect)
            : null
        previewLayoutObserver?.observe(document.body, {attributes: true, attributeFilter: ['class', 'style']})
        document.addEventListener('onCropUpdate', updateRect)
        window.addEventListener('resize', updateRect)
        window.addEventListener('scroll', updateRect, true)

        return () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            resizeObserver?.disconnect()
            cropperDomObserver?.disconnect()
            previewLayoutObserver?.disconnect()
            document.removeEventListener('onCropUpdate', updateRect)
            window.removeEventListener('resize', updateRect)
            window.removeEventListener('scroll', updateRect, true)
        }
    }, [grid.enabled, isReplayExpertEditorActive, isReplayPreparationActive, widgetsBoard])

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
