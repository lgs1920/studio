/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayWidgetGuides.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-22
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VIDEO_WIDGETS_BOARD, WIDGET_LAYER_START} from '@Core/constants'
import {getReplayExpertCropZoneElement, getReplayExpertCropZoneScale} from '@Components/JourneyReplay/replayExpertCropBounds'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {
    journeyReplayExpertWidgetGuides,
    normalizeReplayWidgetGuides,
    nextReplayWidgetGuidePosition,
    replayWidgetGuidePositionFromPointer,
    setReplayWidgetGuidePlacement,
    setReplayWidgetGuides,
    snapReplayWidgetGuidePosition,
    syncJourneyReplayExpertWidgetGuides,
} from '@Core/ui/replay/ReplayWidgetGuideUtils'
import {REPLAY_USER_MODE_EXPERT, resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {isReplayVideoWidgetAllowed} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {getWidgetGridSettings} from '@Core/ui/widget-manager/widgetGridUtils'
import {WaIcon} from '@awesome.me/webawesome/dist/react'
import {useOptionalSnapshot, useProxyValue} from '@Utils/ValtioUtils'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {useSnapshot} from 'valtio'

const EMPTY_GRID = {enabled: false, snap: false, size: 30}
const GUIDE_SNAP_THRESHOLD = 16
const MAX_GUIDE_SNAP_THRESHOLD = 40
const GUIDE_GRID_SNAP_THRESHOLD_RATIO = 0.9
const GUIDE_DRAG_SHIFT_STEP = 10

/**
 * Compare the geometry used to position the guide overlay.
 *
 * @param {Object|null} a - Previous board rectangle.
 * @param {Object|null} b - Current board rectangle.
 * @returns {boolean} Whether both rectangles have identical geometry.
 */
const sameRect = (a, b) => a?.left === b?.left
    && a?.top === b?.top
    && a?.width === b?.width
    && a?.height === b?.height

/**
 * Read a usable viewport rectangle from the active Replay crop zone.
 *
 * @param {HTMLElement|null} board - Replay crop-zone element.
 * @returns {Object|null} Crop bounds or null when the crop has no area.
 */
const getBoardRect = board => {
    const rect = board?.getBoundingClientRect?.()
    if (!rect || rect.width <= 0 || rect.height <= 0) {
        return null
    }

    return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
    }
}

/** Create a unique identifier for a newly placed guide. */
const createGuideId = () => globalThis.crypto?.randomUUID?.()
    ?? `guide-${Date.now()}-${Math.random().toString(36).slice(2)}`

/**
 * Renders and edits crop-relative alignment guides during Basic and Expert Replay preparation.
 *
 * @returns {JSX.Element|null} The interactive guide overlay.
 */
export const ReplayWidgetGuides = () => {
    const replay = useSnapshot(lgs.stores.replay)
    const video = useSnapshot(lgs.stores.ui.video)
    const widgetList = useSnapshot(lgs.stores.ui.widget.list)
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, EMPTY_GRID)
    const grid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size, gridSnapshot.snap],
    )
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const isExpertPreview = video.replayExpertEditorActive === true
    const basicReplay = replay.basicPreparationActive === true
    const isActive = video.editing === true
        && (basicReplay || (
            replay.recordingSync === true
            && resolveJourneyReplayUserMode({replay, settings: lgs.settings?.ui?.replay}) === REPLAY_USER_MODE_EXPERT
        ))
    const [rect, setRect] = useState(null)
    const [menu, setMenu] = useState(null)
    const [dragCursor, setDragCursor] = useState(null)
    const [placementPreview, setPlacementPreview] = useState(null)
    const cropZoneRef = useRef(null)
    const dragRef = useRef(null)
    const menuElementRef = useRef(null)

    const journey = lgs.stores.main?.theJourney ?? lgs.theJourney
    const guides = normalizeReplayWidgetGuides(replay.alignmentGuides)

    /**
     * Normalize guides, update Replay runtime state, and save them to the Journey.
     *
     * @param {Array<Object>} nextGuides - Guide list to persist.
     * @returns {Array<Object>} Normalized guides saved to runtime state.
     */
    const persistGuides = useCallback(nextGuides => {
        const normalized = setReplayWidgetGuides(nextGuides)
        syncJourneyReplayExpertWidgetGuides(normalized, lgs.stores.main?.theJourney ?? lgs.theJourney)
    }, [])

    useEffect(() => {
        setReplayWidgetGuidePlacement(null)
        setMenu(null)
        setPlacementPreview(null)
        if (isActive) {
            setReplayWidgetGuides(journeyReplayExpertWidgetGuides(journey))
        }
        else {
            setReplayWidgetGuides([])
        }
    }, [isActive, journey, journeySlug])

    useEffect(() => {
        if (!isActive) {
            setRect(null)
            cropZoneRef.current = null
            setDragCursor(null)
            setPlacementPreview(null)
            return undefined
        }

        let frame = null
        let observedVideoBoard = null
        let observedCropZone = null
        let observedCropperContent = null
        let observedPreviewArea = null
        let resizeObserver = null
        /** Schedule a measured update of the active Replay crop bounds. */
        const updateRect = () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            frame = requestAnimationFrame(() => {
                frame = null
                const widgetManager = __.ui.widgetManager
                const videoBoard = widgetManager.resolveWidgetsBoardContainer(VIDEO_WIDGETS_BOARD)
                const cropZone = isExpertPreview
                    ? getReplayExpertCropZoneElement()
                    : widgetManager.resolveWidgetsBoardBoundsContainer?.(VIDEO_WIDGETS_BOARD)
                        ?? widgetManager.resolveWidgetsBoardContainer(VIDEO_WIDGETS_BOARD)
                const cropperContent = isExpertPreview
                    ? document.querySelector('.replay-expert-editor__cropper-content')
                    : document.querySelector('.crop-container')
                const previewArea = isExpertPreview
                    ? document.querySelector('.replay-expert-editor__preview-area')
                    : null
                if (videoBoard !== observedVideoBoard
                    || cropZone !== observedCropZone
                    || cropperContent !== observedCropperContent
                    || previewArea !== observedPreviewArea) {
                    resizeObserver?.disconnect()
                    observedVideoBoard = videoBoard
                    observedCropZone = cropZone
                    observedCropperContent = cropperContent
                    observedPreviewArea = previewArea
                    for (const element of new Set([videoBoard, cropZone, cropperContent, previewArea].filter(Boolean))) {
                        resizeObserver?.observe(element)
                    }
                }
                cropZoneRef.current = cropZone ?? null
                const nextRect = getBoardRect(cropZone)
                setRect(current => sameRect(current, nextRect) ? current : nextRect)
            })
        }

        resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateRect)
        updateRect()
        const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(updateRect)
        mutationObserver?.observe(document.body, {childList: true, subtree: true})
        const previewLayoutObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(updateRect)
        previewLayoutObserver?.observe(document.body, {attributes: true, attributeFilter: ['class', 'style']})
        window.addEventListener('resize', updateRect)
        window.addEventListener('scroll', updateRect, true)
        document.addEventListener('onCropUpdate', updateRect)

        return () => {
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            resizeObserver?.disconnect()
            mutationObserver?.disconnect()
            previewLayoutObserver?.disconnect()
            window.removeEventListener('resize', updateRect)
            window.removeEventListener('scroll', updateRect, true)
            document.removeEventListener('onCropUpdate', updateRect)
        }
    }, [isActive, isExpertPreview])

    useEffect(() => {
        if (menu) {
            menuElementRef.current?.querySelector('[role="menuitem"]')?.focus()
        }
    }, [menu])

    useEffect(() => {
        if (!isActive) {
            return undefined
        }

        /** Handle Escape by closing the menu or cancelling guide placement. */
        const handleKeyDown = event => {
            if (event.key === 'Escape') {
                if (menu) {
                    setMenu(null)
                }
                else {
                    setReplayWidgetGuidePlacement(null)
                    setPlacementPreview(null)
                }
            }
        }
        /** Close the guide menu when the user clicks outside it. */
        const handlePointerDown = event => {
            if (menu && !event.target.closest?.('.replay-widget-guide-context-menu')) {
                setMenu(null)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        window.addEventListener('pointerdown', handlePointerDown)
        return () => {
            window.removeEventListener('keydown', handleKeyDown)
            window.removeEventListener('pointerdown', handlePointerDown)
        }
    }, [isActive, menu])

    /**
     * Read visible Replay widgets as candidate guide snap targets.
     *
     * @returns {DOMRect[]} Bounds of visible peer widgets on the Replay board.
     */
    const readPeerWidgetRects = useCallback(() => {
        const cropZone = cropZoneRef.current
        if (!cropZone) {
            return []
        }
        const boardWidgets = new Set(Array.from(widgetList.entries())
            .filter(([id, entry]) => entry?.widgetsBoard === VIDEO_WIDGETS_BOARD
                && isReplayVideoWidgetAllowed(id, {basicReplay, entry}))
            .map(([id]) => id))
        return Array.from(document.querySelectorAll('.lgs-widget-container[data-widget] .lgs-widget'))
            .flatMap(element => {
                const widgetId = element.parentElement?.dataset.widget
                const config = widgetId ? __.ui.widgetManager.getWidgetConfig?.(widgetId) : null
                const entry = widgetId ? widgetList.get(widgetId) : null
                if (!boardWidgets.has(widgetId)
                    && (config?.widgetsBoard !== VIDEO_WIDGETS_BOARD
                        || !isReplayVideoWidgetAllowed(widgetId, {basicReplay, entry}))) {
                    return []
                }
                const widgetRect = element.getBoundingClientRect()
                return widgetRect.width > 0 && widgetRect.height > 0 ? [widgetRect] : []
            })
    }, [basicReplay, widgetList])

    /**
     * Convert a pointer coordinate to a crop-relative position and apply guide snapping.
     *
     * @param {'horizontal'|'vertical'} orientation - Guide orientation.
     * @param {number} clientCoordinate - Pointer coordinate along the guide axis.
     * @param {Object} [sourceRect=rect] - Crop board bounds.
     * @returns {number} Snapped crop-relative position.
     */
    const resolvePosition = useCallback((orientation, clientCoordinate, sourceRect = rect) => {
        const position = replayWidgetGuidePositionFromPointer(orientation, clientCoordinate, sourceRect)
        const cropScale = isExpertPreview ? getReplayExpertCropZoneScale() : {x: 1, y: 1}
        const scaledGridSize = {
            x: grid.size * cropScale.x,
            y: grid.size * cropScale.y,
        }
        const axisGridSize = orientation === 'horizontal' ? scaledGridSize.y : scaledGridSize.x
        const snapThreshold = grid.enabled && grid.snap
            ? Math.min(
                MAX_GUIDE_SNAP_THRESHOLD,
                Math.max(GUIDE_SNAP_THRESHOLD, axisGridSize * GUIDE_GRID_SNAP_THRESHOLD_RATIO),
            )
            : GUIDE_SNAP_THRESHOLD
        return snapReplayWidgetGuidePosition({
            orientation,
            position,
            rect: sourceRect,
            widgetRects: readPeerWidgetRects(),
            grid: {...grid, size: scaledGridSize},
            threshold: snapThreshold,
        })
    }, [grid, isExpertPreview, readPeerWidgetRects, rect])

    /** Preview the guide at the current pointer coordinate, snapping to nearby alignments. */
    const updatePlacementPreview = event => {
        const orientation = lgs.stores.replay.guidePlacementOrientation
        if (!orientation || !rect) {
            return
        }
        const coordinate = orientation === 'horizontal' ? event.clientY : event.clientX
        const position = resolvePosition(orientation, coordinate)
        setDragCursor(null)
        setPlacementPreview(current => current?.orientation === orientation && current.position === position
            ? current
            : {orientation, position})
    }

    /** Add a guide at the pointer position, falling back to its default slot if needed. */
    const addGuideAt = event => {
        const orientation = lgs.stores.replay.guidePlacementOrientation
        if (!orientation || !rect) {
            return
        }

        const position = nextReplayWidgetGuidePosition(orientation, guides)
        if (position === null) {
            setPlacementPreview(null)
            setReplayWidgetGuidePlacement(null)
            return
        }

        const coordinate = orientation === 'horizontal' ? event.clientY : event.clientX
        const axisStart = orientation === 'horizontal' ? rect.top : rect.left
        const axisEnd = axisStart + (orientation === 'horizontal' ? rect.height : rect.width)
        const hasPointerPosition = Number.isFinite(coordinate) && coordinate >= axisStart && coordinate <= axisEnd
        const resolvedPosition = hasPointerPosition
            ? resolvePosition(orientation, coordinate)
            : placementPreview?.orientation === orientation ? placementPreview.position : position
        const nextGuides = [...guides, {id: createGuideId(), orientation, position: resolvedPosition, blocked: false}]
        setPlacementPreview(null)
        setReplayWidgetGuidePlacement(null)
        persistGuides(nextGuides)
    }

    /**
     * Move a guide to the pointer's snapped crop-relative position.
     *
     * @param {Object} guide - Guide being moved.
     * @param {PointerEvent} event - Pointer event containing viewport coordinates.
     */
    const updateGuidePosition = (guide, event) => {
        if (!rect) {
            return null
        }
        const coordinate = guide.orientation === 'horizontal' ? event.clientY : event.clientX
        if (event.shiftKey) {
            const pointerPosition = replayWidgetGuidePositionFromPointer(guide.orientation, coordinate, rect)
            const cropRect = getBoardRect(cropZoneRef.current)
            const extent = guide.orientation === 'horizontal'
                ? cropRect?.height ?? rect.height
                : cropRect?.width ?? rect.width
            if (Number.isFinite(extent) && extent >= GUIDE_DRAG_SHIFT_STEP) {
                const maxStep = Math.floor(extent / GUIDE_DRAG_SHIFT_STEP)
                const roundedStep = Math.max(0, Math.min(maxStep, Math.round(pointerPosition * extent / GUIDE_DRAG_SHIFT_STEP)))
                const position = (roundedStep * GUIDE_DRAG_SHIFT_STEP) / extent
                setReplayWidgetGuides(guides.map(item => item.id === guide.id ? {...item, position} : item))
                return position
            }
        }
        const position = resolvePosition(guide.orientation, coordinate)
        setReplayWidgetGuides(guides.map(item => item.id === guide.id ? {...item, position} : item))
        return position
    }

    /**
     * Track the branded axis icon while a movable guide is under the pointer.
     *
     * @param {Object} guide - Guide currently under the pointer.
     * @param {PointerEvent} event - Pointer event containing viewport coordinates.
     */
    const updateGuideDragCursor = (guide, event, position = guide.position) => {
        if (guide.blocked || event.pointerType === 'touch') {
            setDragCursor(null)
            return
        }
        const isDragging = dragRef.current?.id === guide.id && dragRef.current.pointerId === event.pointerId
        const cropRect = isDragging ? getBoardRect(cropZoneRef.current) : null
        const extent = guide.orientation === 'horizontal'
            ? cropRect?.height ?? rect?.height
            : cropRect?.width ?? rect?.width
        const distance = isDragging && Number.isFinite(position) && Number.isFinite(extent)
            ? Math.round(position * extent)
            : null
        const readoutPlacement = guide.orientation === 'vertical'
            ? event.clientY < 40 ? 'bottom' : 'top'
            : event.clientX > (globalThis.innerWidth ?? 0) - 112 ? 'left' : 'right'
        setDragCursor({x: event.clientX, y: event.clientY, orientation: guide.orientation, distance, readoutPlacement})
    }

    /**
     * Handles movement over a guide and updates its position when a drag is active.
     * @param {Object} guide - Guide currently under the pointer.
     * @param {PointerEvent} event - Pointer event from the guide hit area.
    */
    const handleGuidePointerMove = (guide, event) => {
        const isDragging = dragRef.current?.id === guide.id && dragRef.current.pointerId === event.pointerId
        const position = isDragging ? updateGuidePosition(guide, event) : guide.position
        updateGuideDragCursor(guide, event, position)
    }

    /**
     * Begin dragging a movable guide and capture its pointer.
     *
     * @param {Object} guide - Guide receiving the pointer.
     * @param {PointerEvent} event - Pointer event from the guide hit area.
     */
    const handleGuidePointerDown = (guide, event) => {
        event.preventDefault()
        event.stopPropagation()
        if (guide.blocked || event.button !== 0) {
            return
        }
        dragRef.current = {id: guide.id, pointerId: event.pointerId}
        updateGuideDragCursor(guide, event, guide.position)
        event.currentTarget.setPointerCapture?.(event.pointerId)
    }

    /**
     * Finish the active guide drag and persist its final position.
     *
     * @param {Object} guide - Guide releasing the pointer.
     * @param {PointerEvent} event - Pointer event from the guide hit area.
     */
    const handleGuidePointerUp = (guide, event) => {
        if (dragRef.current?.id !== guide.id || dragRef.current.pointerId !== event.pointerId) {
            return
        }
        dragRef.current = null
        setDragCursor(null)
        persistGuides(lgs.stores.replay.alignmentGuides)
    }

    /**
     * Open the guide action menu at the pointer location.
     *
     * @param {Object} guide - Guide whose actions are requested.
     * @param {MouseEvent} event - Context menu event from the guide.
     */
    const handleGuideContextMenu = (guide, event) => {
        event.preventDefault()
        event.stopPropagation()
        setDragCursor(null)
        setMenu({
            guideId: guide.id,
            left: Math.min(event.clientX, window.innerWidth - 170),
            top: Math.min(event.clientY, window.innerHeight - 100),
        })
    }

    /**
     * Apply the selected block or remove action to the active guide.
     *
     * @param {'toggle'|'remove'} action - Guide action selected by the user.
     */
    const runGuideAction = action => {
        const selectedGuide = guides.find(guide => guide.id === menu?.guideId)
        if (!selectedGuide) {
            setMenu(null)
            return
        }

        const nextGuides = action === 'remove'
            ? guides.filter(guide => guide.id !== selectedGuide.id)
            : guides.map(guide => guide.id === selectedGuide.id ? {...guide, blocked: !guide.blocked} : guide)
        persistGuides(nextGuides)
        setMenu(null)
    }

    /**
     * Handles keyboard activation and navigation within the guide context menu.
     * @param {KeyboardEvent} event - Keyboard event from the menu.
     */
    const handleGuideMenuKeyDown = event => {
        const items = Array.from(menuElementRef.current?.querySelectorAll('[role="menuitem"]') ?? [])
        const currentIndex = items.indexOf(event.target.closest?.('[role="menuitem"]'))
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            items[currentIndex]?.click()
            return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const direction = event.key === 'ArrowDown' ? 1 : -1
            const nextIndex = (currentIndex + direction + items.length) % items.length
            items[nextIndex]?.focus()
        }
    }

    if (!isActive || !rect || typeof document === 'undefined') {
        return null
    }

    const placementOrientation = replay.guidePlacementOrientation
    const defaultPlacementPosition = placementOrientation
        ? nextReplayWidgetGuidePosition(placementOrientation, guides)
        : null
    const placementPosition = defaultPlacementPosition === null
        ? null
        : placementPreview?.orientation === placementOrientation ? placementPreview.position : defaultPlacementPosition

    return createPortal(
        <div
            className={`replay-widget-guides-overlay${placementOrientation ? ' is-placing' : ''}`}
            style={{
                left: `${rect.left}px`,
                top: `${rect.top}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                zIndex: WIDGET_LAYER_START + 1002,
                pointerEvents: placementOrientation ? 'auto' : 'none',
            }}
            onPointerMove={updatePlacementPreview}
            onClick={event => {
                if (event.target === event.currentTarget) {
                    addGuideAt(event)
                }
            }}
        >
            {placementOrientation && placementPosition !== null && (
                <div
                    className={`replay-widget-guide replay-widget-guide-${placementOrientation} is-placement-preview`}
                    style={placementOrientation === 'vertical'
                        ? {left: `${placementPosition * 100}%`}
                        : {top: `${placementPosition * 100}%`}}
                    aria-hidden="true"
                />
            )}
            {guides.map(guide => (
                <button
                    key={guide.id}
                    type="button"
                    className={`replay-widget-guide replay-widget-guide-${guide.orientation}${guide.blocked ? ' is-blocked' : ''}`}
                    style={guide.orientation === 'vertical'
                        ? {left: `${guide.position * 100}%`}
                        : {top: `${guide.position * 100}%`}}
                    aria-label={`${guide.orientation === 'horizontal' ? 'Horizontal' : 'Vertical'} guide${guide.blocked ? ', blocked' : ''}`}
                    aria-pressed={guide.blocked}
                    onClick={event => event.stopPropagation()}
                    onPointerEnter={event => updateGuideDragCursor(guide, event)}
                    onPointerDown={event => handleGuidePointerDown(guide, event)}
                    onPointerMove={event => handleGuidePointerMove(guide, event)}
                    onPointerLeave={() => {
                        if (dragRef.current?.id !== guide.id) {
                            setDragCursor(null)
                        }
                    }}
                    onPointerUp={event => handleGuidePointerUp(guide, event)}
                    onPointerCancel={event => handleGuidePointerUp(guide, event)}
                    onContextMenu={event => handleGuideContextMenu(guide, event)}
                    onKeyDown={event => {
                        if (event.key === 'Delete' || event.key === 'Backspace') {
                            event.preventDefault()
                            persistGuides(guides.filter(item => item.id !== guide.id))
                        }
                        else if (event.key === ' ') {
                            event.preventDefault()
                            persistGuides(guides.map(item => item.id === guide.id ? {...item, blocked: !item.blocked} : item))
                        }
                    }}
                />
            ))}
            {dragCursor && (
                <span
                    className="replay-widget-guide-drag-cursor"
                    style={{
                        left: `${dragCursor.x}px`,
                        top: `${dragCursor.y}px`,
                        transform: 'translate(-50%, -50%)',
                    }}
                    aria-hidden="true"
                >
                    <WaIcon
                        name={dragCursor.orientation === 'horizontal' ? 'arrows-up-down' : 'arrows-left-right'}
                        variant="solid"
                    />
                    {Number.isFinite(dragCursor.distance) && (
                        <span className={`replay-widget-guide-drag-readout is-${dragCursor.readoutPlacement}`}>
                            <WaIcon
                                name={dragCursor.orientation === 'horizontal' ? 'arrow-up' : 'arrow-left'}
                                variant="regular"
                            />
                            {dragCursor.distance} px
                        </span>
                    )}
                </span>
            )}
            {menu && (
                <div
                    ref={menuElementRef}
                    className="replay-widget-guide-context-menu lgs-context-menu visible lgs-card wa-theme-lgs1920-on-map"
                    role="menu"
                    aria-label="Guide actions"
                    style={{left: `${menu.left}px`, top: `${menu.top}px`}}
                    onPointerDown={event => event.stopPropagation()}
                    onKeyDown={handleGuideMenuKeyDown}
                >
                    <ul role="none">
                        <li
                            className="replay-widget-guide-context-menu-item"
                            role="menuitem"
                            aria-label={guides.find(guide => guide.id === menu.guideId)?.blocked ? 'Unblock' : 'Block'}
                            tabIndex={0}
                            onClick={() => runGuideAction('toggle')}
                        >
                            <WaIcon
                                name={guides.find(guide => guide.id === menu.guideId)?.blocked ? 'lock-open' : 'lock'}
                                variant="solid"
                                aria-hidden="true"
                            />
                            <span>{guides.find(guide => guide.id === menu.guideId)?.blocked ? 'Unblock' : 'Block'}</span>
                        </li>
                        <li
                            className="replay-widget-guide-context-menu-item"
                            role="menuitem"
                            aria-label="Remove"
                            tabIndex={0}
                            onClick={() => runGuideAction('remove')}
                        >
                            <WaIcon {...UI_ACTIONS.remove.icon} variant="solid" aria-hidden="true"/>
                            <span>{UI_ACTIONS.remove.label}</span>
                        </li>
                    </ul>
                </div>
            )}
        </div>,
        document.body,
    )
}
