/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: Widget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-09-19
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { usePointerInteractions } from '@Components/MainUI/context-menu/usePointerInteractions'
import {
    LGS_ANIMATION_DRAGGING, LGS_ANIMATION_RESIZING, LGS_TOOLBAR, LGS_VISUAL_WIDGET, LGS_WIDGET,
    LGS_WIDGET_SCALE_BASE,
    REPLAY_RECORDING_MONITOR_WIDGET_ID,
    SCENE_WIDGETS_BOARD,
    VIDEO_WIDGETS_BOARD,
    WIDGET_EDITOR_PRE_RENDER_EVENT,
    WIDGETS_CAPABILITIES, WIDGETS_EDITOR_DRAWER,
} from '@Core/constants'
import {
    Widget2Canvas,
}                                 from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'
import {
    resolveReplayTimelineWidgetVisibility,
    resolveVideoOverlayVisibility,
} from '@Core/ui/replay/ReplayOverlayResolver'
import {REPLAY_USER_MODE_EXPERT, resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {
    buildCenteredGridLines,
    DEFAULT_WIDGET_GRID_SETTINGS,
    getWidgetGridSettings,
}                                 from '@Core/ui/widget-manager/widgetGridUtils'
import {resolveWidgetResizeLimits} from '@Core/ui/widget-manager/widgetResizeUtils'
import {hasVideoBoardArea, readWidgetLayoutRect} from '@Core/ui/widget-manager/widgetLayoutRect'
import {WIDGET_COLLAPSE_TOGGLE_EVENT} from '@Core/ui/widget-manager/WidgetCollapseRequest'
import { useOptionalSnapshot }     from '@Utils/ValtioUtils'
import { WaIcon, WaTooltip }      from '@awesome.me/webawesome/dist/react'
import classNames                 from 'classnames'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {createPortal}             from 'react-dom'
import Moveable                   from 'react-moveable'
import { useSnapshot }            from 'valtio'
import { WidgetContentOnlyContext, WidgetPreviewContext } from '@Components/MainUI/widgets/WidgetContexts'
import {getReplayExpertCropZoneScale} from '@Components/JourneyReplay/replayExpertCropBounds'
import { resolveActiveWidgetZIndex } from './widgetZIndex'

const COLLAPSED_WIDGET_SIZE = 40
const DEFAULT_COLLAPSED_WIDGET_ICON = 'sliders'
const DRAG_THRESHOLD = {touch: 30, mouse: 5}
const LOCKED_FLASH_TIMEOUT = 650
const LOCKED_HINT_ICON = 'thumbtack'
const LOCKED_HINT_TIMEOUT = 2000
const ORBIT_CAMERA_ADJUSTMENT_WIDGET = 'orbit-camera-adjustment-widget'
const SUPPRESS_DOUBLE_CLICK_MS = 350
const SNAPSHOT_MAX_SIZE = 1024
const SNAPSHOT_MIN_SIZE = 240
const SNAPSHOT_MIN_PADDING = 80
const SNAPSHOT_MAX_PADDING = 220
const WIDGET_SNAP_GRID_GUIDELINE_CLASS = 'lgs-widget-snap-grid-guideline'
const WIDGET_SNAP_ALIGNMENT_GUIDELINE_CLASS = 'lgs-widget-snap-alignment-guideline'
const WIDGET_SNAP_CENTER_GUIDELINE_CLASS = 'lgs-widget-snap-center-guideline'
const WIDGET_SNAP_ELEMENT_GUIDELINE_CLASS = 'lgs-widget-snap-element-guideline'
const EMPTY_REPLAY_ALIGNMENT_GUIDES = []
const EMPTY_WIDGET_GUIDELINES = {verticalGuidelines: [], horizontalGuidelines: []}
const CROP_RESIZE_DIRECTIONS = Object.freeze(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])

/**
 * Converts numeric positions into Moveable guidelines with a visual class.
 * @param {number[]} positions - Guideline positions in viewport pixels
 * @param {string} className - Class applied to rendered Moveable guidelines
 * @returns {Array<{pos: number, className: string}>} Styled Moveable guidelines
 */
const createStyledGuidelines = (positions, className) => positions.map(pos => ({pos, className}))

/**
 * Merges Moveable guidelines while keeping the first style for duplicate positions.
 * @param {...Array<{pos: number, className: string}>} guidelineGroups - Guideline groups
 * @returns {Array<{pos: number, className: string}>} Unique styled guidelines
 */
const mergeStyledGuidelines = (...guidelineGroups) => {
    const seenPositions = new Set()
    return guidelineGroups.flat().filter(guideline => {
        if (seenPositions.has(guideline.pos)) {
            return false
        }
        seenPositions.add(guideline.pos)
        return true
    }).sort((a, b) => a.pos - b.pos)
}

/**
 * Resolves the rendered widgets that can be used as Moveable snap targets.
 * @param {Object} options - Resolution options
 * @param {HTMLElement|null} options.board - Active widget board
 * @param {string} options.currentWidgetId - ID of the widget being moved
 * @param {string|null|undefined} options.widgetsBoard - Active board ID
 * @param {Object} options.widgetListSnapshot - Reactive widget list snapshot
 * @returns {HTMLElement[]} Rendered widgets on the active board
 */
const resolveWidgetElementGuidelines = ({board, currentWidgetId, widgetsBoard, widgetListSnapshot}) => {
    if (!board || typeof document === 'undefined') {
        return []
    }

    const boardWidgetIds = new Set(Array.from(widgetListSnapshot.entries())
        .filter(([, entry]) => entry?.widgetsBoard === widgetsBoard || (!entry?.widgetsBoard && !widgetsBoard && board === lgs.canvas))
        .map(([id]) => id))

    return Array.from(document.querySelectorAll('.lgs-widget-container[data-widget] .lgs-widget'))
        .filter(element => {
            const widgetId = element.parentElement?.dataset.widget
            const runtimeConfig = widgetId ? __.ui.widgetManager.getWidgetConfig(widgetId) : null
            const belongsToBoard = boardWidgetIds.has(widgetId) || runtimeConfig?.widgetsBoard === widgetsBoard
            return element !== board && widgetId !== currentWidgetId && belongsToBoard
        })
}

/**
 * Builds independent center guidelines for widgets on the active board.
 * @param {HTMLElement[]} widgetElements - Rendered peer widgets
 * @returns {{verticalGuidelines: Array<{pos: number, className: string}>, horizontalGuidelines: Array<{pos: number, className: string}>}}
 */
const buildWidgetCenterGuidelines = widgetElements => widgetElements.reduce((result, element) => {
    const rect = readWidgetLayoutRect(element)
    if (rect.width <= 0 || rect.height <= 0) {
        return result
    }

    result.verticalGuidelines.push({
        pos: rect.left + (rect.width / 2),
        className: WIDGET_SNAP_ELEMENT_GUIDELINE_CLASS,
    })
    result.horizontalGuidelines.push({
        pos: rect.top + (rect.height / 2),
        className: WIDGET_SNAP_ELEMENT_GUIDELINE_CLASS,
    })
    return result
}, {verticalGuidelines: [], horizontalGuidelines: []})

/**
 * Render widget content in the external-window host without scene controls.
 *
 * @param {Object} props - Widget host properties.
 * @param {React.ReactNode} props.children - Widget visual content.
 * @returns {JSX.Element} Detached widget host.
 */
const DetachedWidgetHost = ({children}) => (
    <div className="lgs-detached-widget-host">
        {children}
    </div>
)

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const normalizeWidgetIcon = icon => {
    if (typeof icon !== 'string') {
        return null
    }
    const normalized = icon.trim()
    return normalized.length > 0 ? normalized : null
}

const resolveCollapsedWidgetIcon = (...icons) => icons
    .map(normalizeWidgetIcon)
    .find(Boolean) ?? DEFAULT_COLLAPSED_WIDGET_ICON

const resolveSnapshotPreviewerRect = (widgetId) => {
    if (typeof document === 'undefined') {
        return null
    }

    const previewers = Array.from(document.querySelectorAll('.editor-preview-zone.lgs-widget-preview'))
        .map(element => ({element, rect: element.getBoundingClientRect()}))
        .filter(({rect}) => rect.width > 0 && rect.height > 0)

    const exactPreviewer = previewers.find(({element}) => element.dataset.widgetPreviewEntity === widgetId)
    return exactPreviewer?.rect ?? previewers[0]?.rect ?? null
}

const fitSnapshotRectToCanvas = (width, height, aspect, canvasRect) => {
    let nextWidth = width
    let nextHeight = height

    if (aspect && nextWidth / nextHeight < aspect) {
        nextWidth = nextHeight * aspect
    }
    else if (aspect) {
        nextHeight = nextWidth / aspect
    }

    if (nextWidth > canvasRect.width) {
        nextWidth = canvasRect.width
        nextHeight = aspect ? nextWidth / aspect : nextHeight
    }

    if (nextHeight > canvasRect.height) {
        nextHeight = canvasRect.height
        nextWidth = aspect ? nextHeight * aspect : nextWidth
    }

    return {
        width:  clamp(nextWidth, 1, canvasRect.width),
        height: clamp(nextHeight, 1, canvasRect.height),
    }
}

const finiteDimension = (value, fallback) => Number.isFinite(value) && value > 0 ? value : fallback

const readLogicalDimensions = (element, config, fallback = COLLAPSED_WIDGET_SIZE) => {
    const computedStyle = element ? window.getComputedStyle(element) : null
    const styledWidth = parseFloat(element?.style?.width || computedStyle?.width || '')
    const styledHeight = parseFloat(element?.style?.height || computedStyle?.height || '')
    const rect = element?.getBoundingClientRect?.()
    const scaleX = config?.scale?.x ?? 1
    const scaleY = config?.scale?.y ?? 1

    return {
        width:  finiteDimension(
            styledWidth,
            finiteDimension(
                config?.dimensions?.width,
                finiteDimension(rect?.width && scaleX > 0 ? rect.width / scaleX : NaN, fallback),
            ),
        ),
        height: finiteDimension(
            styledHeight,
            finiteDimension(
                config?.dimensions?.height,
                finiteDimension(rect?.height && scaleY > 0 ? rect.height / scaleY : NaN, fallback),
            ),
        ),
    }
}

const readLogicalPosition = (element, config) => {
    const liveLeft = parseFloat(element?.style?.left || '')
    const liveTop = parseFloat(element?.style?.top || '')

    return {
        left: Number.isFinite(liveLeft) ? liveLeft : (config?.position?.left ?? 0),
        top:  Number.isFinite(liveTop) ? liveTop : (config?.position?.top ?? 0),
    }
}

const readInlineDimensions = (element) => ({
    width:  element?.style?.width ?? '',
    height: element?.style?.height ?? '',
})

const isPrimaryLeftPointer = (event) => {
    if (event?.isPrimary === false) {
        return false
    }
    return event?.pointerType !== 'mouse' || event?.button === 0
}

const resizeWidgetAroundCenter = (element, config, nextDimensions) => {
    if (!element || !config) {
        return
    }

    const currentDimensions = readLogicalDimensions(element, config)
    const currentPosition = readLogicalPosition(element, config)
    const centerX = currentPosition.left + (currentDimensions.width / 2)
    const centerY = currentPosition.top + (currentDimensions.height / 2)
    const width = finiteDimension(nextDimensions?.width, COLLAPSED_WIDGET_SIZE)
    const height = finiteDimension(nextDimensions?.height, COLLAPSED_WIDGET_SIZE)
    const position = {
        left: centerX - (width / 2),
        top:  centerY - (height / 2),
    }

    element.style.width = `${width}px`
    element.style.height = `${height}px`
    element.style.left = `${position.left}px`
    element.style.top = `${position.top}px`
    config.dimensions = {width, height}
    config.position = position
}

/** Restore the widget's expanded size around its current visual center. */
const expandWidgetAroundCenter = (element, config) => {
    if (!element || !config) {
        return
    }

    const currentDimensions = readLogicalDimensions(element, config)
    const currentPosition = readLogicalPosition(element, config)
    const centerX = currentPosition.left + (currentDimensions.width / 2)
    const centerY = currentPosition.top + (currentDimensions.height / 2)
    const width = finiteDimension(config.expandedDimensions?.width, finiteDimension(config.dimensions?.width, COLLAPSED_WIDGET_SIZE))
    const height = finiteDimension(config.expandedDimensions?.height, finiteDimension(config.dimensions?.height, COLLAPSED_WIDGET_SIZE))
    const position = {
        left: centerX - (width / 2),
        top:  centerY - (height / 2),
    }
    const inlineDimensions = config.expandedInlineDimensions
    const isToolbar = config.type === LGS_TOOLBAR

    element.style.left = `${position.left}px`
    element.style.top = `${position.top}px`
    element.style.width = isToolbar ? `${width}px` : (inlineDimensions ? inlineDimensions.width : `${width}px`)
    element.style.height = isToolbar ? `${height}px` : (inlineDimensions ? inlineDimensions.height : `${height}px`)
    config.dimensions = {width, height}
    config.position = position
}

const resolveSnapshotRect = (canvasRect, widgetRect, previewerRect = null) => {
    const widgetLeft = widgetRect.left - canvasRect.left
    const widgetTop = widgetRect.top - canvasRect.top
    const widgetWidth = widgetRect.width || SNAPSHOT_MIN_SIZE
    const widgetHeight = widgetRect.height || SNAPSHOT_MIN_SIZE
    const widgetCenterX = widgetLeft + (widgetWidth / 2)
    const widgetCenterY = widgetTop + (widgetHeight / 2)
    const padding = clamp(Math.max(widgetWidth, widgetHeight) * 0.2, SNAPSHOT_MIN_PADDING, SNAPSHOT_MAX_PADDING)
    const previewerAspect = previewerRect?.width > 0 && previewerRect?.height > 0
                            ? previewerRect.width / previewerRect.height
                            : null
    const preferredWidth = Math.max(widgetWidth + (padding * 2), previewerRect?.width ?? SNAPSHOT_MIN_SIZE)
    const preferredHeight = Math.max(widgetHeight + (padding * 2), previewerRect?.height ?? SNAPSHOT_MIN_SIZE)
    const {width, height} = fitSnapshotRectToCanvas(preferredWidth, preferredHeight, previewerAspect, canvasRect)
    const left = clamp(widgetCenterX - (width / 2), 0, Math.max(0, canvasRect.width - width))
    const top = clamp(widgetCenterY - (height / 2), 0, Math.max(0, canvasRect.height - height))

    return {left, top, width, height}
}

const createWidgetSnapshot = (sourceCanvas, canvasRect, widgetRect, previewerRect = null) => {
    const sourceRect = resolveSnapshotRect(canvasRect, widgetRect, previewerRect)
    const scaleX = canvasRect.width > 0 ? (sourceCanvas.width / canvasRect.width) : 1
    const scaleY = canvasRect.height > 0 ? (sourceCanvas.height / canvasRect.height) : 1
    const outputScale = Math.min(
        1,
        SNAPSHOT_MAX_SIZE / Math.max(sourceRect.width, sourceRect.height),
        previewerRect?.width > 0 ? previewerRect.width / sourceRect.width : 1,
        previewerRect?.height > 0 ? previewerRect.height / sourceRect.height : 1,
    )
    const snapshotCanvas = document.createElement('canvas')

    snapshotCanvas.width = Math.max(1, Math.round(sourceRect.width * outputScale))
    snapshotCanvas.height = Math.max(1, Math.round(sourceRect.height * outputScale))
    snapshotCanvas.getContext('2d').drawImage(
        sourceCanvas,
        sourceRect.left * scaleX,
        sourceRect.top * scaleY,
        sourceRect.width * scaleX,
        sourceRect.height * scaleY,
        0,
        0,
        snapshotCanvas.width,
        snapshotCanvas.height,
    )

    return {
        image:     snapshotCanvas.toDataURL('image/webp', 0.8),
        sourceRect,
        widgetPos: {x: widgetRect.left - canvasRect.left, y: widgetRect.top - canvasRect.top},
    }
}

/**
 * Render only the widget content when the surrounding renderer requests it.
 *
 * @param {Object} props - Widget properties.
 * @param {React.ReactNode} props.children - Widget visual content.
 * @returns {JSX.Element|null} Widget host or content-only output.
 */
export const Widget = props => {
    const renderContext = useContext(WidgetContentOnlyContext)
    if (renderContext?.detached) {
        return <DetachedWidgetHost>{props.children}</DetachedWidgetHost>
    }
    if (renderContext?.contentOnly || renderContext === true) {
        return props.children ?? null
    }

    return <WidgetHost {...props}/>
}

/**
 * Draggable, resizable and scalable widget with full pointer interaction support.
 * Synchronized with Valtio store for reactive zIndex and state management.
 *
 * @param {Object} props
 * @param {boolean} props.isVisible                 - Controls mounting of the widget
 * @param {string}  [props.className='']            - Additional CSS classes
 * @param {string}  [props.moveableClassName='']    - Additional CSS classes for the Moveable control box
 * @param {string}  [props.containerClassName='']   - Additional CSS classes for the widget container
 * @param {React.ReactNode} props.children          - Widget visual content
 * @param {React.ReactNode} [props.overlay]         - Visual layer outside the widget's transform and layout
 * @param {Object} props.config                     - Complete widget configuration object
 * @param {boolean} [props.config.contextMenuEnabled=true] - Whether this widget can open its context menu
 * @param {string} [props.config.contextMenuType='widget'] - Context menu renderer selected by this widget
 * @param {'regular'|'solid'|undefined} [props.config.iconVariant='regular'] - Variant for the collapsed icon
 * @param {React.RefObject} [props.childRef]        - Optional forwarded ref to inner content
 * @param {string[]} [props.resizeDirections]       - Optional subset of resize handles to expose
 * @param {number|string|null} [props.expandRequestKey=null] - Changes request host-managed expansion
 * @param {number} [props.selectionRequestKey=0]    - Changes request cropper selection
 * @returns {JSX.Element|null}
 */
const WidgetHost = ({
    isVisible,
    className = '',
    moveableClassName = '',
    containerClassName = '',
    children,
    overlay,
    config,
    childRef,
    resizeDirections,
    expandRequestKey = null,
    selectionRequestKey = 0,
}) => {
    // Core DOM references
    const _widget = useRef(null)
    const _moveable = useRef(null)
    const _controlBoxTimer = useRef(null)
    const _fallbackChildren = useRef(null)
    const _children = childRef ?? _fallbackChildren
    const _dragConfirmed = useRef(false)
    const _dragStart = useRef({x: 0, y: 0})
    const _shiftDrag = useRef(false)
    const _initialized = useRef(false)
    const _lastPointerDown = useRef({time: 0, x: 0, y: 0, pointerType: ''})
    const _lockedHintTimer = useRef(null)
    const _prevRotate = useRef(0)
    const _suppressClickUntil = useRef(0)
    const _w2c = useRef(null)
    const _initialCropDimensionsApplied = useRef(false)
    const _initializedConfig = useRef(null)
    const _resizeRefresh = useRef({frame: null, pending: null})
    const previewOnly = useContext(WidgetPreviewContext)

    // UI state
    const [bounds, setBounds] = useState({left: 0, top: 0, right: 0, bottom: 0})
    const [, setPosition] = useState({left: 0, top: 0})
    const [controlBox, setControlBox] = useState({renderDirections: [], zoom: 0, opacity: 0})
    const [guidelines, setGuidelines] = useState({verticalGuidelines: [], horizontalGuidelines: []})
    const [guidelineRevision, setGuidelineRevision] = useState(0)
    const [isMouseOver, setIsMouseOver] = useState(false)
    const [isDragging, setIsDragging] = useState(false)
    const [shiftDragArmed, setShiftDragArmed] = useState(false)
    const [boardContainer, setBoardContainer] = useState(null)
    const [replayExpertPreviewScale, setReplayExpertPreviewScale] = useState(1)
    const [collapsed, setCollapsed] = useState(false)
    const [locked, setLocked] = useState(false)
    const [collapsedIconFallback, setCollapsedIconFallback] = useState(false)
    const [showLockedHint, setShowLockedHint] = useState(false)
    const [contentResizeLimits, setContentResizeLimits] = useState(null)
    const [initializationRevision, setInitializationRevision] = useState(0)
    const [captureTargetRevision, setCaptureTargetRevision] = useState(0)

    // Global stores (valtio)
    const $widget = lgs.stores.ui.widget
    const widget = useSnapshot($widget)
    const widgetListSnapshot = useSnapshot($widget.list)
    const $drawers = lgs.stores.ui.drawers
    const drawers = useSnapshot($drawers)
    const $toolbars = lgs.settings.ui.toolbars
    const toolbars = useSnapshot($toolbars)
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, DEFAULT_WIDGET_GRID_SETTINGS)
    const widgetGrid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size, gridSnapshot.snap],
    )
    const $video = lgs.stores.ui.video
    const video = useSnapshot($video)
    const replay = useSnapshot(lgs.stores.replay, {sync: video.exporting === true})
    const replayPlaybackActive = replay.active === true
                                 || replay.playing === true
                                 || replay.paused === true
                                 || replay.clipSequenceActive === true

    const throttleRotate = 0
    const [widgetId] = useState(() => {
        const id = config.id
        return id && id.includes('#') ? id : __.ui.widgetManager.defineElementId(config.group, id)
    })
    const collapsedTooltipId = `widget-collapsed-${String(widgetId).replace(/[^\w-]/g, '-')}`
    const selectedId = widget.current?.id ?? null
    const isSelected = selectedId === widgetId
                       || Boolean(config.isCropper
                                  && typeof selectedId === 'string'
                                  && selectedId.split('#')[0] === widgetId?.split('#')[0])
    const reattachSelection = widget.reattachSelection
    const shouldRestoreSelection = reattachSelection?.id === widgetId
    const keyboardUpdate = widget.current?.keyboardUpdate ?? 0
    const widgetTypeId = widgetId?.split('#')[0] ?? widgetId
    const isReplayRecordingMonitor = widgetId === REPLAY_RECORDING_MONITOR_WIDGET_ID
    const isDocked = config.docked === true
    const isTargetingBoard = Boolean(!isDocked && config.widgetsBoard && config.widgetsBoard !== SCENE_WIDGETS_BOARD)
    const sceneContainer = useMemo(() => {
        return isTargetingBoard
               ? null
               : (config.container ?? __.ui.widgetManager.resolveWidgetsBoardContainer(config.widgetsBoard))
    }, [config.container, config.widgetsBoard, isTargetingBoard])
    const actualContainer = isTargetingBoard ? boardContainer : sceneContainer
    /** Keep widget handles at their design size inside the scaled Replay Expert preview. */
    const updateReplayExpertPreviewScale = useCallback(() => {
        const scale = !config.isCropper
            && config.widgetsBoard === VIDEO_WIDGETS_BOARD
            && video.replayExpertEditorActive === true
            ? getReplayExpertCropZoneScale().x
            : 1
        setReplayExpertPreviewScale(current => current === scale ? current : scale)
    }, [config.isCropper, config.widgetsBoard, video.replayExpertEditorActive])
    const widgetDefinition = useMemo(() => {
        const definition = config.group ? __.widgets.get(config.group)?.widgets?.get(widgetTypeId) : null
        return definition ?? null
    }, [config.group, widgetTypeId])
    const widgetEntry = widgetListSnapshot.get(widgetId)
    const canHide = config.canHide ?? widgetDefinition?.canHide ?? false
    const isWidgetVisible = !canHide || widgetEntry?.visible !== false
    const hasReplayWidgetTimeline = Array.isArray(replay.preparationTimeline?.tracks)
    const replayTimelineVisibility = config.widgetsBoard === VIDEO_WIDGETS_BOARD && hasReplayWidgetTimeline
        ? resolveReplayTimelineWidgetVisibility({widgetId, replay})
        : null
    const renderedWidgetVisible = replayTimelineVisibility ?? isWidgetVisible
    const collapsedIcon = useMemo(
        () => resolveCollapsedWidgetIcon(config.icon, widgetDefinition?.icon),
        [config.icon, widgetDefinition?.icon],
    )
    const renderedCollapsedIcon = collapsedIconFallback ? DEFAULT_COLLAPSED_WIDGET_ICON : collapsedIcon
    const isVisualWidget = config.type === LGS_VISUAL_WIDGET
    const canLock = config.canLock ?? true
    const canReduce = !isVisualWidget && (config.canReduce ?? true)
    const effectiveCollapsed = canReduce && collapsed
    const effectiveLocked = canLock && locked
    const suppressLockedOverlay = widgetId === ORBIT_CAMERA_ADJUSTMENT_WIDGET
    const isCollapsedToolbar = effectiveCollapsed && config.type === LGS_TOOLBAR
    const isOnMapWidget = !isTargetingBoard && !isDocked
    const showLockedOverlay = effectiveLocked && showLockedHint && !suppressLockedOverlay
    const liveOpacity = config.type === LGS_TOOLBAR
                        ? (effectiveCollapsed ? 1 : (toolbars.opacity ?? config.opacity ?? 1))
                        : (config.opacity ?? 1)
    const displayOpacity = liveOpacity

    // Reactive depth resolution: priority to Store, fallback to initial Config.
    // Credits and Logo are composition infrastructure and must stay above ordinary widgets.
    const activeZIndex = resolveActiveWidgetZIndex({widgetId, widgetListSnapshot, config, widgetDefinition})
    /**
     * Ensures Moveable handles are correctly layered when zIndex changes.
     */
    useEffect(() => {
        if (_moveable.current) {
            _moveable.current.updateRect()
        }
    }, [activeZIndex])

    useEffect(() => {
        const frameId = requestAnimationFrame(() => {
            setCollapsedIconFallback(false)
        })
        return () => cancelAnimationFrame(frameId)
    }, [collapsedIcon])

    useEffect(() => {
        return () => {
            if (_lockedHintTimer.current) {
                clearTimeout(_lockedHintTimer.current)
            }
        }
    }, [])

    useEffect(() => {
        const entry = widgetListSnapshot.get(widgetId)
        if (!entry) {
            return
        }
        const frameId = requestAnimationFrame(() => {
            if (entry.collapsed !== undefined) {
                setCollapsed(Boolean(entry.collapsed))
            }
            if (entry.locked !== undefined) {
                setLocked(Boolean(entry.locked))
            }
        })
        return () => cancelAnimationFrame(frameId)
    }, [widgetId, widgetListSnapshot])

    useEffect(() => {
        if (!effectiveLocked) {
            clearTimeout(_lockedHintTimer.current)
            _lockedHintTimer.current = null
            const frameId = requestAnimationFrame(() => setShowLockedHint(false))
            return () => cancelAnimationFrame(frameId)
        }
        clearTimeout(_controlBoxTimer.current)
        const frameId = requestAnimationFrame(() => {
            setControlBox({renderDirections: [], zoom: 0, opacity: 0})
            if (lgs.stores.ui.widget.current?.id === widgetId) {
                lgs.stores.ui.widget.current = {id: null}
            }
        })
        return () => cancelAnimationFrame(frameId)
    }, [effectiveLocked, widgetId])

    /**
     * Target board/container detection logic.
     */
    useEffect(() => {
        const {widgetsBoard} = config
        if (!isTargetingBoard) {
            return
        }

        const updateTarget = () => {
            const _el = __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard)
            setBoardContainer(current => current !== _el ? (_el ?? null) : current)
        }

        const frameId = requestAnimationFrame(updateTarget)

        const _observer = new MutationObserver(() => {
            updateTarget()
        })

        _observer.observe(document.body, {
            childList:  true,
            subtree:    true,
            attributes: true,
            attributeFilter: ['class', 'style', 'id'],
        })

        return () => {
            cancelAnimationFrame(frameId)
            _observer.disconnect()
        }
    }, [config.widgetsBoard, isTargetingBoard])

    useLayoutEffect(() => {
        const scaleFrame = requestAnimationFrame(updateReplayExpertPreviewScale)
        if (config.isCropper
            || config.widgetsBoard !== VIDEO_WIDGETS_BOARD
            || video.replayExpertEditorActive !== true) {
            return () => cancelAnimationFrame(scaleFrame)
        }

        const previewArea = document.querySelector('.replay-expert-editor__preview-area')
        const resizeObserver = typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(updateReplayExpertPreviewScale)
        const styleObserver = typeof MutationObserver === 'undefined'
            ? null
            : new MutationObserver(updateReplayExpertPreviewScale)

        if (previewArea) {
            resizeObserver?.observe(previewArea)
        }
        styleObserver?.observe(document.body, {attributes: true, attributeFilter: ['style']})
        document.addEventListener('onCropUpdate', updateReplayExpertPreviewScale)
        window.addEventListener('resize', updateReplayExpertPreviewScale)

        return () => {
            cancelAnimationFrame(scaleFrame)
            resizeObserver?.disconnect()
            styleObserver?.disconnect()
            document.removeEventListener('onCropUpdate', updateReplayExpertPreviewScale)
            window.removeEventListener('resize', updateReplayExpertPreviewScale)
        }
    }, [config.isCropper, config.widgetsBoard, updateReplayExpertPreviewScale, video.replayExpertEditorActive])

    const synchronizedRecording = video.exporting === true
                                  && globalThis.lgs?.stores?.replay?.recordingSync === true
    const interactionLocked = previewOnly
                              || (((video.preRecording && !config.isCropper) || video.exporting || video.snapshot || video.finalizing)
                                  && config.type === LGS_VISUAL_WIDGET)
    const inputBlocked = previewOnly
                         || ((synchronizedRecording || video.snapshot || video.finalizing)
                             && config.type === LGS_VISUAL_WIDGET)
    // The crop surface is visual only. Moveable renders its handles in a
    // separate sibling control box, so the empty crop area can reach Cesium.
    const cropPassThrough = Boolean(config.isCropper)
    // During playback, the crop frame blocks map input while its controls stay available.
    const cropInputShield = replayPlaybackActive && cropPassThrough
    const canInteract = !effectiveLocked
                        && (!interactionLocked || isReplayRecordingMonitor)
                        && (!replayPlaybackActive || !config.isCropper || config.allowInteractionDuringReplay === true)
    const canDrag = canInteract && (config?.draggable ?? true)
    const shiftDragEnabled = config?.shiftDragEnabled !== false
    const canResize = canInteract && !effectiveCollapsed && (config?.resizable ?? false)
    const canScale = canInteract && !effectiveCollapsed && (config?.scalable ?? false)
    const canRotate = canInteract && !effectiveCollapsed && (config?.rotatable ?? false)
    const forceControlBox = config?.forceControlBox === true && !effectiveLocked
    const showMoveableControls = canInteract && renderedWidgetVisible && config.showControlBox !== false
        && (isSelected || forceControlBox) && (!config.isCropper || canResize)
    const availableResizeDirections = config.isCropper && showMoveableControls
        ? CROP_RESIZE_DIRECTIONS
        : controlBox.renderDirections
    const visibleResizeDirections = resizeDirections
        ? availableResizeDirections.filter(direction => resizeDirections.includes(direction))
        : availableResizeDirections

    // Snapping logic
    const snapSettings = useMemo(() => {
        const s = config?.snapSensitivity ?? 'medium'
        return s === 'low' ? {threshold: 40, gap: true} : s === 'high' ? {threshold: 20, gap: false} : {
            threshold: 30,
            gap:       true,
        }
    }, [config?.snapSensitivity])
    const {gap: snapGap} = snapSettings
    const canSnapWidget = isVisualWidget && (config?.snappable ?? true)
    // Moveable's Snappable engine also enforces bounds, independently of alignment snapping.
    const useBoundsEngine = canSnapWidget || canDrag || canResize || canScale || canRotate
    const canSnapCenter = canSnapWidget && !config.isCropper
    const gridSnapEnabled = canSnapWidget && widgetGrid.enabled && widgetGrid.snap
    const snapThreshold = gridSnapEnabled
        ? Math.min(snapSettings.threshold, widgetGrid.size * 0.9)
        : snapSettings.threshold
    const replayAlignmentGuides = Array.isArray(replay.alignmentGuides) ? replay.alignmentGuides : EMPTY_REPLAY_ALIGNMENT_GUIDES
    const replayAlignmentGuidesActive = config.widgetsBoard === VIDEO_WIDGETS_BOARD
        && !config.isCropper
        && video.editing === true
        && (replay.basicPreparationActive === true || (
            replay.recordingSync === true
            && replay.basicPreparationActive !== true
            && resolveJourneyReplayUserMode({replay, settings: lgs.settings?.ui?.replay}) === REPLAY_USER_MODE_EXPERT
        ))
    const guidelineTargetActive = isSelected || forceControlBox || isMouseOver

    const peerWidgets = useMemo(() => {
        if (!canSnapWidget || !guidelineTargetActive || config.isCropper) {
            return []
        }

        const board = actualContainer ?? lgs.canvas
        return resolveWidgetElementGuidelines({
            board,
            currentWidgetId: widgetId,
            widgetsBoard: config.widgetsBoard,
            widgetListSnapshot,
        })
    }, [actualContainer, canSnapWidget, config.isCropper, config.widgetsBoard, guidelineRevision, guidelineTargetActive, widgetId, widgetListSnapshot])

    const elementGuidelines = useMemo(() => {
        if (!canSnapWidget || !guidelineTargetActive) {
            return []
        }

        const board = actualContainer ?? lgs.canvas
        const elementGuidelines = peerWidgets.map(element => ({
            element,
            className: WIDGET_SNAP_ELEMENT_GUIDELINE_CLASS,
            refresh: true,
        }))
        return board ? [board, ...elementGuidelines] : elementGuidelines
    }, [actualContainer, canSnapWidget, guidelineTargetActive, peerWidgets])

    const buildGuidelines = useCallback(() => {
        const container = actualContainer ?? lgs.canvas
        if (!container) {
            return {verticalGuidelines: [], horizontalGuidelines: []}
        }
        const rect = container.getBoundingClientRect()
        const centerGuidelines = canSnapCenter
                                  ? {
                                      verticalGuidelines:   createStyledGuidelines([rect.left + (rect.width / 2)], WIDGET_SNAP_CENTER_GUIDELINE_CLASS),
                                      horizontalGuidelines: createStyledGuidelines([rect.top + (rect.height / 2)], WIDGET_SNAP_CENTER_GUIDELINE_CLASS),
                                  }
                                  : {verticalGuidelines: [], horizontalGuidelines: []}
        const peerCenterGuidelines = buildWidgetCenterGuidelines(peerWidgets)
        const gridGuidelines = gridSnapEnabled && !config.isCropper
                               ? buildCenteredGridLines(rect, widgetGrid.size)
                               : {verticalGuidelines: [], horizontalGuidelines: []}
        const localGridGuidelines = canSnapWidget && !config.isCropper && config?.snapGrid
                                    ? buildCenteredGridLines(rect, config.snapGrid)
                                    : {verticalGuidelines: [], horizontalGuidelines: []}
        const alignmentGuidelines = (replayAlignmentGuidesActive ? replayAlignmentGuides : []).reduce((result, guide) => {
            const position = Number(guide?.position)
            if (!Number.isFinite(position)) {
                return result
            }
            if (guide.orientation === 'vertical') {
                result.verticalGuidelines.push(rect.left + (Math.min(1, Math.max(0, position)) * rect.width))
            }
            else if (guide.orientation === 'horizontal') {
                result.horizontalGuidelines.push(rect.top + (Math.min(1, Math.max(0, position)) * rect.height))
            }
            return result
        }, {verticalGuidelines: [], horizontalGuidelines: []})
        const verticalGuidelines = mergeStyledGuidelines(
                centerGuidelines.verticalGuidelines,
                peerCenterGuidelines.verticalGuidelines,
                createStyledGuidelines(alignmentGuidelines.verticalGuidelines, WIDGET_SNAP_ALIGNMENT_GUIDELINE_CLASS),
                createStyledGuidelines(gridGuidelines.verticalGuidelines, WIDGET_SNAP_GRID_GUIDELINE_CLASS),
                createStyledGuidelines(localGridGuidelines.verticalGuidelines, WIDGET_SNAP_GRID_GUIDELINE_CLASS),
            )
        const horizontalGuidelines = mergeStyledGuidelines(
                centerGuidelines.horizontalGuidelines,
                peerCenterGuidelines.horizontalGuidelines,
                createStyledGuidelines(alignmentGuidelines.horizontalGuidelines, WIDGET_SNAP_ALIGNMENT_GUIDELINE_CLASS),
                createStyledGuidelines(gridGuidelines.horizontalGuidelines, WIDGET_SNAP_GRID_GUIDELINE_CLASS),
                createStyledGuidelines(localGridGuidelines.horizontalGuidelines, WIDGET_SNAP_GRID_GUIDELINE_CLASS),
            )

        return {
            verticalGuidelines,
            horizontalGuidelines,
        }
    }, [actualContainer, canSnapCenter, canSnapWidget, config.isCropper, config.snapGrid, config.widgetsBoard, gridSnapEnabled, peerWidgets, replayAlignmentGuides, replayAlignmentGuidesActive, widgetGrid.size])

    useLayoutEffect(() => {
        const shouldBuildGuidelines = guidelineTargetActive
            && ((canSnapWidget && !config.isCropper) || replayAlignmentGuidesActive)
        if (!shouldBuildGuidelines) {
            setGuidelines(current => current.horizontalGuidelines.length || current.verticalGuidelines.length
                ? EMPTY_WIDGET_GUIDELINES
                : current)
            return undefined
        }

        const update = () => {
            setGuidelines(buildGuidelines())
            _moveable.current?.updateRect()
        }
        update()
        const container = actualContainer ?? lgs.canvas
        if (!container) {
            return
        }
        const observer = new ResizeObserver(update)
        observer.observe(container)
        const containsWidget = node => node.nodeType === 1
            && (node.matches('.lgs-widget') || node.querySelector('.lgs-widget'))
        const widgetsObserver = !canSnapWidget || config.isCropper || typeof MutationObserver === 'undefined'
            ? null : new MutationObserver(eventRecords => {
            if (eventRecords.some(record => Array.from(record.addedNodes).some(containsWidget)
                || Array.from(record.removedNodes).some(containsWidget))) {
                setGuidelineRevision(revision => revision + 1)
            }
        })
        widgetsObserver?.observe(document.body, {childList: true, subtree: true})
        return () => {
            observer.unobserve(container)
            widgetsObserver?.disconnect()
        }
    }, [actualContainer, buildGuidelines, canSnapWidget, config.isCropper, guidelineTargetActive, replayAlignmentGuidesActive])

    // Pre-render snapshotting
    useEffect(() => {
        const handlePreRender = (event) => {
            const {entity} = event.detail
            if (entity !== widgetId) {
                return
            }
            const _sourceCanvas = lgs.canvas
            const _element = _widget.current
            if (_element && _sourceCanvas) {
                // The Expert preview already has a current canvas frame; a synchronous render would block opening the editor.
                if (lgs.stores.ui.video.replayExpertEditorActive !== true) {
                    lgs.scene.render()
                }
                const _canvasRect = _sourceCanvas.getBoundingClientRect()
                const _widgetRect = _element.getBoundingClientRect()
                if (!_canvasRect.width || !_canvasRect.height || !_sourceCanvas.width || !_sourceCanvas.height) {
                    return
                }
                const _previewerRect = resolveSnapshotPreviewerRect(widgetId)
                const snapshot = createWidgetSnapshot(_sourceCanvas, _canvasRect, _widgetRect, _previewerRect)
                $widget.currentSnapshot = {
                    entity:     widgetId,
                    image:      snapshot.image,
                    offset:     {x: snapshot.sourceRect.left, y: snapshot.sourceRect.top},
                    sourceRect: snapshot.sourceRect,
                    widgetPos:  snapshot.widgetPos,
                }
            }
        }
        window.addEventListener(WIDGET_EDITOR_PRE_RENDER_EVENT, handlePreRender)
        return () => window.removeEventListener(WIDGET_EDITOR_PRE_RENDER_EVENT, handlePreRender)
    }, [widgetId])

    const hasDrawerInPath = (event) => event.composedPath().some(target => target.tagName?.toLowerCase() === 'wa-drawer')
    const hasNoDragInPath = (event) => {
        const ElementClass = globalThis.Element
        if (!ElementClass) {
            return false
        }

        const nativeEvent = event?.nativeEvent ?? event
        const path = nativeEvent?.composedPath?.()
            ?? event?.composedPath?.()
            ?? [event?.target]
        return path.some(target => target instanceof ElementClass && Boolean(target.closest?.('.lgs-widget-no-drag')))
    }

    const selectWidget = useCallback(() => {
        if (!canInteract) {
            return
        }
        const drawerEntity = typeof drawers.entity === 'string' ? drawers.entity : ''
        const drawerBase = drawerEntity.split('#')[0],
              widgetBase = typeof widgetId === 'string' ? widgetId.split('#')[0] : ''
        if (drawers.open === WIDGETS_EDITOR_DRAWER && drawerBase && drawerBase !== widgetBase) {
            __.ui.drawerManager.close()
        }
        if (drawers.open === WIDGETS_EDITOR_DRAWER && drawerBase && drawerBase === widgetBase && drawers.entity !== widgetId) {
            lgs.stores.ui.drawers.entity = widgetId
        }
        const currentRotation = lgs.stores.ui.widget.current?.id === widgetId
                                ? Number(lgs.stores.ui.widget.current?.rotate)
                                : Number.NaN
        const configRotation = Number(__.ui.widgetManager.getWidgetConfig(widgetId)?.rotate)
        lgs.stores.ui.widget.current = {
            ...(lgs.stores.ui.widget.current ?? {}),
            id: widgetId,
            rotate: Number.isFinite(currentRotation)
                    ? currentRotation
                    : (Number.isFinite(configRotation) ? configRotation : 0),
        }
        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)
    }, [widgetId, drawers.entity, drawers.open, canInteract])

    useEffect(() => {
        if (!canDrag || !shiftDragEnabled) {
            setShiftDragArmed(false)
            return undefined
        }

        const handleKeyDown = event => {
            if (event.key === 'Shift' && _widget.current?.matches(':hover')) {
                setShiftDragArmed(true)
            }
        }
        const handleKeyUp = event => {
            if (event.key === 'Shift') {
                setShiftDragArmed(false)
            }
        }
        const clearShiftDrag = () => setShiftDragArmed(false)

        window.addEventListener('keydown', handleKeyDown, true)
        window.addEventListener('keyup', handleKeyUp, true)
        window.addEventListener('blur', clearShiftDrag)

        return () => {
            window.removeEventListener('keydown', handleKeyDown, true)
            window.removeEventListener('keyup', handleKeyUp, true)
            window.removeEventListener('blur', clearShiftDrag)
        }
    }, [canDrag, shiftDragEnabled])

    /**
     * Updates the reactive widget entry only when a persisted field changes.
     * @param {Object} patch - Reactive fields to merge into the widget entry
     */
    const updateWidgetStoreEntry = useCallback((patch) => {
        const currentEntry = $widget.list.get(widgetId) ?? {}
        const hasChanges = Object.entries(patch).some(([key, value]) => currentEntry[key] !== value)
        if (!hasChanges) {
            return
        }
        $widget.list.set(widgetId, {...currentEntry, ...patch})
    }, [$widget.list, widgetId])

    const showLockedHoverHint = useCallback(() => {
        if (!effectiveLocked || suppressLockedOverlay) {
            return
        }

        if (_lockedHintTimer.current) {
            clearTimeout(_lockedHintTimer.current)
        }

        setShowLockedHint(true)
        const timeout = effectiveCollapsed || isVisualWidget ? LOCKED_HINT_TIMEOUT : LOCKED_FLASH_TIMEOUT
        _lockedHintTimer.current = setTimeout(() => {
            setShowLockedHint(false)
            _lockedHintTimer.current = null
        }, timeout)
    }, [effectiveCollapsed, effectiveLocked, isVisualWidget, suppressLockedOverlay])

    const hideLockedHoverHint = useCallback(() => {
        if (_lockedHintTimer.current) {
            clearTimeout(_lockedHintTimer.current)
            _lockedHintTimer.current = null
        }
        setShowLockedHint(false)
    }, [])

    const handleCollapsedIconError = useCallback(() => {
        if (renderedCollapsedIcon !== DEFAULT_COLLAPSED_WIDGET_ICON) {
            setCollapsedIconFallback(true)
        }
    }, [renderedCollapsedIcon])

    const persistInteractionState = useCallback((widgetConfig, patch) => {
        widgetConfig.icon = collapsedIcon
        __.ui.widgetManager.setConfig(widgetId, widgetConfig)
        updateWidgetStoreEntry({icon: widgetConfig.icon, ...patch})
        if (widgetConfig.persist) {
            void __.ui.widgetManager.saveWidgetPosition(widgetId, widgetConfig)
        }
        _moveable.current?.updateRect()
        requestAnimationFrame(() => _moveable.current?.updateRect())
    }, [collapsedIcon, updateWidgetStoreEntry, widgetId])

    const blockDoubleClick = useCallback((event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        event?.nativeEvent?.stopImmediatePropagation?.()
        event?.stopImmediatePropagation?.()
        _suppressClickUntil.current = performance.now() + SUPPRESS_DOUBLE_CLICK_MS
    }, [])

    const openEditorFromDoubleClick = useCallback((event) => {
        if (!isVisualWidget || interactionLocked || effectiveLocked || !__.ui.widgetManager.canEditWidget(widgetId)) {
            return false
        }

        event?.preventDefault?.()
        event?.stopPropagation?.()
        event?.nativeEvent?.stopImmediatePropagation?.()
        event?.stopImmediatePropagation?.()
        __.ui.widgetManager.editWidget(widgetId)
        return true
    }, [effectiveLocked, interactionLocked, isVisualWidget, widgetId])

    const toggleCollapsed = useCallback(() => {
        if (!canReduce || interactionLocked || effectiveLocked
            || __.ui.widgetManager.isWidgetManagedInActiveReplayMode?.(widgetId) === false) {
            return
        }

        setShowLockedHint(false)
        const element = _widget.current
        const widgetConfig = __.ui.widgetManager.getWidgetConfig(widgetId)
        if (!element || !widgetConfig) {
            return
        }

        const nextCollapsed = !effectiveCollapsed
        if (nextCollapsed) {
            widgetConfig.expandedDimensions = readLogicalDimensions(element, widgetConfig)
            widgetConfig.expandedInlineDimensions = readInlineDimensions(element)
            resizeWidgetAroundCenter(element, widgetConfig, {
                width:  COLLAPSED_WIDGET_SIZE,
                height: COLLAPSED_WIDGET_SIZE,
            })
            if (config.type === LGS_TOOLBAR) {
                element.style.opacity = '1'
                element.style.color = 'var(--lgs-text-on-color, var(--lgs-light-color))'
                widgetConfig.opacity = 1
            }
        }
        else {
            expandWidgetAroundCenter(element, widgetConfig)
        }

        widgetConfig.collapsed = nextCollapsed
        setCollapsed(nextCollapsed)
        persistInteractionState(widgetConfig, {
            collapsed:          nextCollapsed,
            expandedDimensions: widgetConfig.expandedDimensions,
            expandedInlineDimensions: widgetConfig.expandedInlineDimensions,
        })
    }, [canReduce, config.type, effectiveCollapsed, effectiveLocked, interactionLocked, persistInteractionState, widgetId])

    useEffect(() => {
        const widgetElement = _widget.current
        if (!widgetElement || !canReduce) {
            return undefined
        }

        /** Reuse the host's collapse transition when an external menu requests it. */
        const handleCollapseToggleRequest = () => toggleCollapsed()
        widgetElement.addEventListener(WIDGET_COLLAPSE_TOGGLE_EVENT, handleCollapseToggleRequest)
        return () => widgetElement.removeEventListener(WIDGET_COLLAPSE_TOGGLE_EVENT, handleCollapseToggleRequest)
    }, [canReduce, toggleCollapsed])

    useEffect(() => {
        if (expandRequestKey === null || expandRequestKey === undefined || !effectiveCollapsed) {
            return
        }

        const frameId = requestAnimationFrame(toggleCollapsed)
        return () => cancelAnimationFrame(frameId)
    }, [effectiveCollapsed, expandRequestKey, toggleCollapsed])

    useEffect(() => {
        if (effectiveCollapsed || config.type !== LGS_TOOLBAR || !_initialized.current || !_widget.current) {
            return
        }

        const frameId = requestAnimationFrame(() => {
            const element = _widget.current
            const widgetConfig = __.ui.widgetManager.getWidgetConfig(widgetId)
            if (!element || !widgetConfig || widgetConfig.collapsed) {
                return
            }

            const previousDimensions = readLogicalDimensions(element, widgetConfig)
            const previousPosition = readLogicalPosition(element, widgetConfig)
            const centerX = previousPosition.left + (previousDimensions.width / 2)
            const centerY = previousPosition.top + (previousDimensions.height / 2)

            element.style.width = ''
            element.style.height = ''

            const dimensions = readLogicalDimensions(element, widgetConfig)
            const position = {
                left: centerX - (dimensions.width / 2),
                top:  centerY - (dimensions.height / 2),
            }

            element.style.left = `${position.left}px`
            element.style.top = `${position.top}px`
            widgetConfig.position = position
            widgetConfig.dimensions = dimensions
            widgetConfig.expandedDimensions = dimensions
            widgetConfig.expandedInlineDimensions = {width: '', height: ''}
            __.ui.widgetManager.setConfig(widgetId, widgetConfig)
            updateWidgetStoreEntry({
                                       expandedDimensions:       dimensions,
                                       expandedInlineDimensions: widgetConfig.expandedInlineDimensions,
                                   })
            if (widgetConfig.persist) {
                void __.ui.widgetManager.saveWidgetPosition(widgetId, widgetConfig)
            }
            _moveable.current?.updateRect()
        })

        return () => cancelAnimationFrame(frameId)
    }, [config.type, effectiveCollapsed, updateWidgetStoreEntry, widgetId])

    const toggleLocked = useCallback(() => {
        if (interactionLocked || !canLock
            || __.ui.widgetManager.isWidgetManagedInActiveReplayMode?.(widgetId) === false) {
            return
        }

        const widgetConfig = __.ui.widgetManager.getWidgetConfig(widgetId)
        if (!widgetConfig) {
            return
        }

        const nextLocked = !locked
        widgetConfig.locked = nextLocked
        setLocked(nextLocked)

        if (nextLocked) {
            setIsMouseOver(false)
            setIsDragging(false)
            setControlBox({renderDirections: [], zoom: 0, opacity: 0})
            if (lgs.stores.ui.widget.current?.id === widgetId) {
                lgs.stores.ui.widget.current = {id: null}
            }
        }
        else {
            const currentRotation = lgs.stores.ui.widget.current?.id === widgetId
                                    ? Number(lgs.stores.ui.widget.current?.rotate)
                                    : Number.NaN
            const configRotation = Number(__.ui.widgetManager.getWidgetConfig(widgetId)?.rotate)
            lgs.stores.ui.widget.current = {
                ...(lgs.stores.ui.widget.current ?? {}),
                id: widgetId,
                rotate: Number.isFinite(currentRotation)
                        ? currentRotation
                        : (Number.isFinite(configRotation) ? configRotation : 0),
            }
        }

        persistInteractionState(widgetConfig, {locked: nextLocked})
    }, [canLock, interactionLocked, locked, persistInteractionState, widgetId])

    const handleMouseEnter = useCallback((event) => {
        showLockedHoverHint()
        setShiftDragArmed(Boolean(event.shiftKey && canDrag && shiftDragEnabled))
        if (!canInteract || (selectedId && !isSelected)) {
            return
        }
        setIsMouseOver(true)
        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, false, true)
    }, [canDrag, canInteract, isSelected, selectedId, shiftDragEnabled, showLockedHoverHint])

    const handleMouseLeave = useCallback((event) => {
        setShiftDragArmed(false)
        if (effectiveLocked) {
            hideLockedHoverHint()
            return
        }
        if (!canInteract || _dragConfirmed.current || (selectedId && !isSelected)) {
            return
        }
        const rect = _widget.current?.getBoundingClientRect()
        if (rect && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) {
            return
        }
        setIsMouseOver(false)
        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, false, false)
    }, [canInteract, effectiveLocked, hideLockedHoverHint, isSelected, selectedId])

    const handleDragStart = useCallback((event) => {
        const input = event?.inputEvent
        const shiftDrag = Boolean(input?.shiftKey && shiftDragEnabled)
        if (!canDrag || !input || hasDrawerInPath(input) || (input.shiftKey && !shiftDragEnabled)
            || (hasNoDragInPath(input) && !shiftDrag)) {
            _shiftDrag.current = false
            event.stopDrag()
            return
        }
        _shiftDrag.current = shiftDrag
        setIsDragging(false)
        _dragConfirmed.current = false
        _dragStart.current = {
            x: input.touches?.[0]?.clientX ?? input.clientX ?? 0,
            y: input.touches?.[0]?.clientY ?? input.clientY ?? 0,
        }
        _children.current?.onDragStart?.(event)
        __.ui.widgetManager.onDragStart(event)
        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, isMouseOver)
    }, [canDrag, isMouseOver, shiftDragEnabled, _children])

    const handleDrag = useCallback((event) => {
        const input = event.inputEvent
        if (!canDrag || !input || hasDrawerInPath(input) || (!shiftDragEnabled && input.shiftKey)
            || (hasNoDragInPath(input) && !_shiftDrag.current)) {
            event.stopDrag()
            return
        }
        const threshold = input.pointerType === 'touch' ? DRAG_THRESHOLD.touch : DRAG_THRESHOLD.mouse
        const clientX = input.touches?.[0]?.clientX ?? input.clientX ?? 0
        const clientY = input.touches?.[0]?.clientY ?? input.clientY ?? 0
        if (!_dragConfirmed.current && (Math.abs(clientX - _dragStart.current.x) >= threshold || Math.abs(clientY - _dragStart.current.y) >= threshold)) {
            _dragConfirmed.current = true
            setIsDragging(true)
        }
        // Crop drag handling clamps the Moveable translation before the target is transformed.
        __.ui.widgetManager.onDrag(event)
        const element = _widget.current
        if (element) {
            const {scale, rotate} = __.ui.widgetManager.getTransform(element)
            const translateX = Number.isFinite(event.translate?.[0]) ? event.translate[0] : 0
            const translateY = Number.isFinite(event.translate?.[1]) ? event.translate[1] : 0
            const transform = `translate(${translateX}px, ${translateY}px) rotate(${rotate}deg) scale(${scale.x}, ${scale.y})`

            element.style.transform = transform
            event.target.style.transform = transform

            const config = __.ui.widgetManager.getWidgetConfig(__.ui.widgetManager.retrieveElementId(element))
            if (config) {
                config.translate = {x: translateX, y: translateY}
                config.transform = transform
            }
        }
        _children.current?.handleDrag?.(event)
    }, [canDrag, shiftDragEnabled, _children])

    const handleDragEnd = useCallback(async (event) => {
        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, false, isMouseOver)
        setIsDragging(false)
        _dragConfirmed.current = false
        _shiftDrag.current = false
        _children.current?.onDragEnd?.(event)
        await __.ui.widgetManager.onDragEnd(event)
        _moveable.current?.updateRect()
    }, [isMouseOver, _children])

    const handleDoubleClick = useCallback((event) => {
        if (hasNoDragInPath(event)) {
            return
        }

        if (!canReduce) {
            openEditorFromDoubleClick(event)
            return
        }
        blockDoubleClick(event)
        toggleCollapsed()
    }, [blockDoubleClick, canReduce, openEditorFromDoubleClick, toggleCollapsed])

    const handlePointerDownCapture = useCallback((event) => {
        // Interactive elements keep their own gestures unless the Shift overlay is armed.
        const shiftDrag = Boolean(shiftDragEnabled && event.shiftKey && canDrag && !event.ctrlKey && isPrimaryLeftPointer(event))
        if (hasNoDragInPath(event) && !shiftDrag) {
            return
        }

        if (isPrimaryLeftPointer(event) && !event.ctrlKey) {
            selectWidget()
        }

        if (shiftDrag || !canReduce || !isPrimaryLeftPointer(event) || event.ctrlKey) {
            return
        }

        const now = performance.now()
        const previous = _lastPointerDown.current
        const x = event.clientX ?? 0
        const y = event.clientY ?? 0
        const pointerType = event.pointerType ?? 'mouse'
        const isDoublePointerDown = previous.time > 0
            && now - previous.time < 300
            && previous.pointerType === pointerType
            && Math.hypot(x - previous.x, y - previous.y) < 12

        _lastPointerDown.current = isDoublePointerDown
                                   ? {time: 0, x: 0, y: 0, pointerType: ''}
                                   : {time: now, x, y, pointerType}

        if (!isDoublePointerDown) {
            return
        }

        blockDoubleClick(event)
        toggleCollapsed()
    }, [blockDoubleClick, canDrag, canReduce, selectWidget, shiftDragEnabled, toggleCollapsed])

    const handleDoubleClickCapture = useCallback((event) => {
        if (hasNoDragInPath(event)) {
            return
        }

        if (!canReduce) {
            return
        }
        blockDoubleClick(event)
    }, [blockDoubleClick, canReduce])

    const handleClickCapture = useCallback((event) => {
        if (hasNoDragInPath(event)) {
            return
        }

        if (performance.now() <= _suppressClickUntil.current) {
            event.preventDefault()
            event.stopPropagation()
            event.nativeEvent?.stopImmediatePropagation?.()
            return
        }

        if (event.detail <= 1) {
            return
        }

        if (canReduce) {
            blockDoubleClick(event)
            toggleCollapsed()
        }
    }, [blockDoubleClick, canReduce, toggleCollapsed])

    const openContextMenu = useCallback((event) => {
        if (config.contextMenuEnabled === false || hasNoDragInPath(event)) {
            return
        }

        event?.preventDefault?.()
        event?.stopPropagation?.()
        event?.nativeEvent?.stopImmediatePropagation?.()
        event?.stopImmediatePropagation?.()
        if ((config.docked === true || lgs.stores.ui.widget.undocked?.id === widgetId)
            || (interactionLocked && !isReplayRecordingMonitor)) {
            return
        }
        const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0
        const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0
        lgs.stores.ui.contextMenu.visible = true
        lgs.stores.ui.contextMenu.type = config.contextMenuType ?? 'widget'
        lgs.stores.ui.contextMenu.targetId = widgetId
        lgs.stores.ui.contextMenu.position = {x: clientX, y: clientY}
    }, [config.contextMenuEnabled, config.contextMenuType, config.docked, interactionLocked, isReplayRecordingMonitor, widgetId])

    const pointerInteractionsRef = usePointerInteractions({
                                                              onDoubleTap:           handleDoubleClick,
                                                              onLongTapOrRightClick: openContextMenu,
                                                              longTapDelay:          600,
                                                              preventContextMenu:    true,
                                                          })

    const handleScale = useCallback((event) => {
        if (!canScale) {
            return
        }
        __.ui.widgetManager.onScale(event, {
            widget: _widget,
            child:  _children,
        }, setPosition)
    }, [canScale])

    const handleScaleStart = useCallback((event) => {
        if (!canScale) {
            return
        }
        _children.current?.onScaleStart?.(event)
        __.ui.widgetManager.onScaleStart(event)
    }, [canScale])

    const handleScaleEnd = useCallback(async (event) => {
        if (!canScale) {
            return
        }
        _children.current?.onScaleEnd?.(event)
        await __.ui.widgetManager.onScaleEnd(event)
        if (_widget.current === event.target) {
            _moveable.current?.updateRect()
        }
    }, [canScale])

    const flushResizeRefresh = useCallback(() => {
        const queued = _resizeRefresh.current
        if (queued.frame !== null) {
            cancelAnimationFrame(queued.frame)
            queued.frame = null
        }
        const pending = queued.pending
        queued.pending = null
        if (!pending) {
            return
        }

        pending.setPosition?.(pending.position)
        pending.childRef?.current?.handleResize?.(pending.dimensions)
        if (_moveable.current?.target === pending.target) {
            _moveable.current.updateRect()
        }
    }, [])

    const scheduleResizeRefresh = useCallback(update => {
        const queued = _resizeRefresh.current
        queued.pending = update
        if (queued.frame !== null) {
            return
        }
        if (typeof requestAnimationFrame !== 'function') {
            flushResizeRefresh()
            return
        }
        queued.frame = requestAnimationFrame(() => {
            queued.frame = null
            flushResizeRefresh()
        })
    }, [flushResizeRefresh])

    useEffect(() => () => {
        const queued = _resizeRefresh.current
        if (queued.frame !== null) {
            cancelAnimationFrame(queued.frame)
        }
        queued.frame = null
        queued.pending = null
    }, [])

    const handleResize = useCallback((event) => {
        if (!canResize) {
            return
        }
        __.ui.widgetManager.onResize(event, {
            widget: _widget,
            child: _children,
            scheduleResizeUpdate: scheduleResizeRefresh,
        }, setPosition)
    }, [canResize, scheduleResizeRefresh, _children])

    const handleResizeStart = useCallback((event) => {
        if (!canResize) {
            return
        }
        _children.current?.onResizeStart?.(event)
        __.ui.widgetManager.onResizeStart(event)
    }, [canResize])

    const handleResizeEnd = useCallback(async (event) => {
        if (!canResize) {
            return
        }
        flushResizeRefresh()
        _children.current?.onResizeEnd?.(event)
        await __.ui.widgetManager.onResizeEnd(event)
        if (_widget.current === event.target) {
            _moveable.current?.updateRect()
            __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)
        }
    }, [canResize, flushResizeRefresh, _children])

    const handleRotateStart = useCallback((event) => {
        if (!canRotate) {
            return
        }
        _children.current?.onRotateStart?.(event)
        __.ui.widgetManager.onRotateStart(event)
        _moveable.current?.updateRect()
    }, [canRotate])

    const handleRotate = useCallback((event) => {
        if (!canRotate) {
            return
        }
        _children.current?.onRotate?.(event)
        __.ui.widgetManager.onRotate(event, {_prevRotate})
        lgs.stores.ui.widget.current.rotate = event.rotate
    }, [canRotate])

    const handleRotateEnd = useCallback((event) => {
        if (!canRotate) {
            return
        }
        _children.current?.onRotateEnd?.(event)
        __.ui.widgetManager.onRotateEnd(event)
        _moveable.current?.updateRect()
        if (event.lastEvent) {
            lgs.stores.ui.widget.current.rotate = event.lastEvent.rotate
        }
    }, [canRotate])

    /**
     * Displays the cropper resize handles independently of manager registry state.
     *
     * @returns {boolean} Whether Moveable was ready and the handles were requested.
     */
    const showCropperControlBox = useCallback(() => {
        if (!config.isCropper || !_moveable.current?.target) {
            return false
        }

        setControlBox({
            renderDirections: CROP_RESIZE_DIRECTIONS,
            zoom:             1,
            opacity:          1,
        })
        _moveable.current.updateRect()
        return true
    }, [config.isCropper])

    const handlePointerDown = useCallback((event) => {
        if (hasNoDragInPath(event)) {
            return
        }

        if (event.ctrlKey && canLock) {
            event.preventDefault()
            event.stopPropagation()
            toggleLocked()
            return
        }
        selectWidget()
    }, [canLock, selectWidget, toggleLocked])

    /**
     * Resolves a drag handle inside the current widget element.
     *
     * @returns {HTMLElement|null} The scoped drag handle or the widget itself.
     */
    const resolveDragTarget = useCallback(() => {
        const element = _widget.current
        if (!element) {
            return null
        }

        if (typeof config?.handle === 'string') {
            return element.querySelector(config.handle) ?? element
        }

        return config?.handle ?? element
    }, [config.handle])

    /**
     * Starts a Moveable drag from the temporary Shift overlay.
     * @param {Object} event - Shift-modified mouse event from the overlay.
     */
    const handleShiftDragMouseDown = useCallback((event) => {
        if (!shiftDragEnabled || !event.shiftKey || event.button !== 0 || event.ctrlKey
            || !canDrag || !config.handle) {
            return
        }

        event.preventDefault()
        _moveable.current?.dragStart(event.nativeEvent ?? event, resolveDragTarget())
    }, [canDrag, config.handle, resolveDragTarget, shiftDragEnabled])

    const handleBound = useCallback(() => __.ui.widgetManager.setBoundStatus(_widget.current), [])

    useEffect(() => {
        if (!config.isCropper || selectionRequestKey === 0) {
            return undefined
        }

        let cancelled = false
        let frameId = 0
        let attempts = 0
        let selectionRequested = false

        /**
         * Confirms cropper selection after the selected state has rendered.
         */
        const confirmSelection = () => {
            if (!cancelled && _moveable.current?.target) {
                selectWidget()
                showCropperControlBox()
            }
        }

        /**
         * Waits for Moveable to attach its target before selecting the cropper.
         */
        const selectWhenReady = () => {
            if (cancelled) {
                return
            }

            if (_moveable.current?.target) {
                selectWidget()
                showCropperControlBox()
                frameId = requestAnimationFrame(confirmSelection)
                return
            }

            if (!selectionRequested) {
                selectionRequested = true
                selectWidget()
                showCropperControlBox()
            }

            attempts += 1
            if (attempts < 60) {
                frameId = requestAnimationFrame(selectWhenReady)
            }
        }

        frameId = requestAnimationFrame(selectWhenReady)
        return () => {
            cancelled = true
            cancelAnimationFrame(frameId)
        }
    }, [config.isCropper, selectWidget, selectionRequestKey, showCropperControlBox])

    // Refresh after layout and preview transforms, including widgets mounted after their board.
    useLayoutEffect(() => {
        const element = _widget.current
        if (!element || !showMoveableControls) {
            clearTimeout(_controlBoxTimer.current)
            _controlBoxTimer.current = null
            return undefined
        }

        let frameId = null
        /** Measure the final transformed target once per frame. */
        const refreshControls = () => {
            // Resize events already refresh Moveable once per frame.
            if (element.classList.contains('resizing')) {
                return
            }
            if (frameId !== null) {
                return
            }
            frameId = requestAnimationFrame(() => {
                frameId = null
                if (_moveable.current?.target !== element || !element.isConnected || element.classList.contains('resizing')) {
                    return
                }
                _moveable.current.updateRect()
                if (!config.isCropper) {
                    __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)
                }
            })
        }

        refreshControls()
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refreshControls)
        observer?.observe(element)
        return () => {
            if (frameId !== null) {
                cancelAnimationFrame(frameId)
            }
            observer?.disconnect()
        }
    }, [actualContainer, config.isCropper, initializationRevision, isVisible, replayExpertPreviewScale, showMoveableControls, widgetId])

    useEffect(() => {
        const resizeToContent = config?.constrainResizeToContent === false
            ? null
            : config?.resizeToContent
        const element = _widget.current
        if (!element || config?.isCropper || !resizeToContent || typeof ResizeObserver === 'undefined') {
            setContentResizeLimits(null)
            return undefined
        }

        const content = typeof resizeToContent === 'object' && resizeToContent.target
            ? (typeof resizeToContent.target === 'string'
                ? element.querySelector(resizeToContent.target)
                : resizeToContent.target)
            : element.firstElementChild

        if (!content) {
            setContentResizeLimits(null)
            return undefined
        }

        const originalMaxWidth = element.style.maxWidth
        const originalMaxHeight = element.style.maxHeight
        const originalMinWidth = element.style.minWidth
        const originalMinHeight = element.style.minHeight

        const updateLimits = () => {
            const runtimeConfig = __.ui.widgetManager.getWidgetConfig(widgetId) ?? config
            const limits = resolveWidgetResizeLimits(runtimeConfig, element)
            const limitsWidth = resizeToContent === true || resizeToContent?.width === true
            const limitsHeight = resizeToContent === true || resizeToContent?.height === true

            if (limitsWidth && Number.isFinite(limits.maxWidth)) {
                element.style.maxWidth = `${limits.maxWidth}px`
            }
            if (limitsHeight && Number.isFinite(limits.maxHeight)) {
                element.style.maxHeight = `${limits.maxHeight}px`
            }
            const minimumWidth = resizeToContent?.minWidth === true || resizeToContent?.min?.width === true
            const minimumHeight = resizeToContent?.minHeight === true || resizeToContent?.min?.height === true
            if (minimumWidth && Number.isFinite(limits.minWidth)) {
                element.style.minWidth = `${limits.minWidth}px`
            }
            if (minimumHeight && Number.isFinite(limits.minHeight)) {
                element.style.minHeight = `${limits.minHeight}px`
            }

            setContentResizeLimits(previous => previous?.minWidth === limits.minWidth
                && previous?.minHeight === limits.minHeight
                && previous?.maxWidth === limits.maxWidth
                && previous?.maxHeight === limits.maxHeight
                ? previous
                : {
                    minWidth:  limits.minWidth,
                    minHeight: limits.minHeight,
                    maxWidth:  limits.maxWidth,
                    maxHeight: limits.maxHeight,
                })
            _moveable.current?.updateRect()
        }

        updateLimits()
        const observer = new ResizeObserver(updateLimits)
        observer.observe(content)

        return () => {
            observer.disconnect()
            element.style.maxWidth = originalMaxWidth
            element.style.maxHeight = originalMaxHeight
            element.style.minWidth = originalMinWidth
            element.style.minHeight = originalMinHeight
        }
    }, [config, config?.constrainResizeToContent, config?.isCropper, config?.resizeToContent, widgetId])

    useEffect(() => {
        if (!isSelected || keyboardUpdate === 0) {
            return
        }

        __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)
        const frameId = requestAnimationFrame(() => {
            _moveable.current?.updateRect()
            __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)
        })

        return () => cancelAnimationFrame(frameId)
    }, [isSelected, keyboardUpdate])

    useEffect(() => {
        if (!isSelected) {
            return
        }
        const handleOutsidePointerDown = (event) => {
            const target = event.target
            const widgetEl = _widget.current
            if (!widgetEl || !target) {
                return
            }
            const isInDrawer = (() => {
                const path = event.composedPath ? event.composedPath() : [target]
                const elements = path.filter(node => node instanceof HTMLElement)
                return elements.some(el => el.closest?.('wa-drawer') || el.getRootNode?.()?.host?.tagName === 'WA-DRAWER' || el.classList?.contains('sl-backdrop'))
            })()
            if (isInDrawer) {
                return
            }
            const elementTarget = target instanceof Element ? target : target.parentElement
            const isMoveableControl = elementTarget?.closest('.lgs-widget-control-box') || elementTarget?.closest('.moveable-control') || elementTarget?.closest('.moveable-line')
            if (elementTarget && (widgetEl.contains(elementTarget) || isMoveableControl)) {
                return
            }
            lgs.stores.ui.widget.current = {id: null}
        }
        document.addEventListener('pointerdown', handleOutsidePointerDown, true)
        return () => document.removeEventListener('pointerdown', handleOutsidePointerDown, true)
    }, [isSelected])

    /**
     * Component Lifecycle: Initialization and Persistence synchronization.
     */
    useEffect(() => {
        _initializedConfig.current = null
        if (!isVisible || !config || !actualContainer) {
            return
        }

        const isTargetingBoard = !config.docked && config.widgetsBoard && config.widgetsBoard !== SCENE_WIDGETS_BOARD
        if (isTargetingBoard && !actualContainer) {
            return
        }

        let cancelled = false

        const init = async () => {
            if (cancelled || !_widget.current) {
                return
            }

            if (isTargetingBoard || config.isCropper) {
                const boardRect = actualContainer?.getBoundingClientRect?.()
                if (!boardRect || boardRect.width <= 0 || boardRect.height <= 0
                    || ((config.isCropper || config.widgetsBoard === VIDEO_WIDGETS_BOARD) && !hasVideoBoardArea(boardRect))) {
                    requestAnimationFrame(init)
                    return
                }
            }

            const fullConfig = {
                animationWhenDragging: config.animationWhenDragging ?? config.type === LGS_TOOLBAR,
                anchorOnScale:  config.anchorOnScale ?? null,
                attachTo:       config.attachTo ?? 'top-left',
                // A board can replace its crop DOM without replacing the widget instance.
                container: isTargetingBoard ? actualContainer : (config.container ?? actualContainer),
                boundsContainer: isTargetingBoard ? actualContainer : (config.boundsContainer ?? actualContainer),
                canHide:        canHide,
                canLock:        config.canLock ?? true,
                canReduce:      isVisualWidget ? false : (config.canReduce ?? true),
                collapsed:      isVisualWidget ? false : (config.collapsed ?? false),
                constrainResizeToContent: config.constrainResizeToContent ?? true,
                contextMenu:    __.ui.widgetManager.cloneContext(config?.contextMenu ?? {}, WIDGETS_CAPABILITIES),
                cropDimensions: config.cropDimensions ?? {left: 0, top: 0, width: 0, height: 0},
                dynamic:        config.dynamic ?? false,
                draggable:      config.draggable ?? true,
                edgeMargins: config.edgeMargins ?? null,
                expandedDimensions: config.expandedDimensions ?? null,
                expandedInlineDimensions: config.expandedInlineDimensions ?? null,
                fitContentWidth: config.fitContentWidth ?? false,
                forceEven:      config.forceEven ?? false,
                group:          config.group ?? null,
                widgetGroup:    config.widgetGroup ?? null,
                handle:         config.handle ?? null,
                icon:           collapsedIcon,
                id: widgetId,
                isCropper:      config.isCropper ?? false,
                left:           config.left,
                locked:         config.locked ?? false,
                margin:         config.margin ?? 0,
                min:            {width: config?.min?.width ?? 10, height: config?.min?.height ?? 10},
                max:            {width: config?.max?.width ?? 500, height: config?.max?.height ?? 500},
                mandatory:      config.mandatory ?? false,
                maxScale:       config.maxScale ?? null,
                minScale:       config.minScale ?? null,
                opacity: displayOpacity,
                outsideOverlay: config.outsideOverlay ?? false,
                positionKey:    config.positionKey,
                persist:        config.persist ?? false,
                preserveGeometryOnBoundsChange: config.preserveGeometryOnBoundsChange ?? false,
                ratio:          config.ratio ?? null,
                resizeFromCenter: config.resizeFromCenter ?? false,
                resizable:      config.resizable ?? false,
                resizeToContent: config.resizeToContent ?? null,
                rotatable:      config.rotatable ?? false,
                scale:          config.scale ?? {x: 1, y: 1},
                scalable:       config.scalable ?? false,
                showControlBox: config.showControlBox ?? true,
                snap:           config.snap ?? false,
                snappable:      isVisualWidget ? (config.snappable ?? true) : false,
                stopPropagation: config.stopPropagation ?? false,
                top:            config.top,
                transient:      config.transient ?? false,
                ttl:            config.ttl ?? null,
                type:           config.type ?? LGS_WIDGET,
                visible:        isWidgetVisible,
                onRemove:       config.onRemove ?? null,
                preserveChildrenWhenCollapsed: config.preserveChildrenWhenCollapsed ?? false,
                widgetsBoard:   config.widgetsBoard || null,
                width:          config.width,
                height:         config.isCropper ? undefined : config.height,
                zIndex:         activeZIndex, // Inject the reactive value immediately
            }

            const resolved = await __.ui.widgetManager.retrieveConfig(_widget.current, fullConfig)
            if (cancelled) {
                return
            }

            // Critical: Force the reactive zIndex over retrieved stale persistence during launch
            resolved.zIndex = activeZIndex
            resolved.showControlBox = fullConfig.showControlBox
            resolved.icon = collapsedIcon


            const success = await __.ui.widgetManager.setupElement(_widget.current, resolved, setBounds, setPosition, _moveable)
            if (cancelled) {
                return
            }

            if (success) {
                _initialized.current = true
                _initializedConfig.current = config
                setInitializationRevision(revision => revision + 1)
                resolved.icon = collapsedIcon
                __.ui.widgetManager.setConfig(widgetId, resolved)
                __.ui.widgetCache.mount(widgetId)
                setCollapsed(Boolean(resolved.collapsed))
                setLocked(Boolean(resolved.locked))

                // Synchronize store entry if missing
                if (!$widget.list.has(widgetId)) {
                    const widgetEntry = {
                        zIndex:      activeZIndex,
                        collapsed:   Boolean(resolved.collapsed),
                        visible:     resolved.visible !== false,
                        icon:        collapsedIcon,
                        locked:      Boolean(resolved.locked),
                        widgetGroup: resolved.widgetGroup ?? null,
                        widgetsBoard: resolved.widgetsBoard,
                    }
                    if (!resolved.isCropper) {
                        Object.assign(widgetEntry, {
                            dimensions: resolved.dimensions,
                            position:   resolved.position,
                            ratio:      resolved.ratio,
                        })
                    }
                    $widget.list.set(widgetId, widgetEntry)
                }
                else {
                    const widgetEntry = {
                        collapsed:   Boolean(resolved.collapsed),
                        visible:     resolved.visible !== false,
                        icon:        collapsedIcon,
                        locked:      Boolean(resolved.locked),
                        widgetGroup: resolved.widgetGroup ?? null,
                        widgetsBoard: resolved.widgetsBoard,
                    }
                    if (!resolved.isCropper) {
                        Object.assign(widgetEntry, {
                            dimensions: resolved.dimensions,
                            position:   resolved.position,
                            ratio:      resolved.ratio,
                        })
                    }
                    updateWidgetStoreEntry(widgetEntry)
                }

                _widget.current.style.opacity = liveOpacity
                lgs.stores.ui.widget.current.rotate = resolved.rotate
            }
            else if (!cancelled) {
                requestAnimationFrame(init)
            }
        }
        requestAnimationFrame(init)

        if (config.type === LGS_VISUAL_WIDGET && !$widget.list.has(widgetId)) {
            $widget.list.set(widgetId, {
                zIndex:      activeZIndex,
                collapsed:   false,
                visible:     config.visible !== false,
                icon:        config.icon ?? collapsedIcon,
                locked:      Boolean(config.locked),
                widgetGroup: config.widgetGroup ?? null,
                widgetsBoard: config.widgetsBoard,
            })
        }

        return () => {
            cancelled = true
            _initializedConfig.current = null
            clearTimeout(_controlBoxTimer.current)
            if (_initialized.current && _widget.current && !config?.persist) {
                try {
                    __.ui.widgetManager.disposeElement(_widget.current)
                }
                catch {
                    // Ignore dispose errors during unmount; the DOM node may already be gone.
                }
                _initialized.current = false
            }
        }
    }, [isVisible, config, widgetId, actualContainer])

    useEffect(() => {
        if (!isVisible || !interactionLocked || !_initialized.current
            || _initializedConfig.current !== config || !_widget.current) {
            return undefined
        }

        let cancelled = false
        let mirror = null
        const moveable = _moveable.current
        // Capture the content root, never the mirror canvas or preview controls.
        const resolveTarget = () => _widget.current?.querySelector(
            ':scope > :not(.lgs-widget-inner-overlay, .lgs-widget-canvas, .lgs-widget-preview-forbidden, .lgs-widget-lock-overlay, .lgs-widget-shift-drag-overlay)',
        )
        let target = resolveTarget()
        const observer = new MutationObserver(() => {
            if (!cancelled && resolveTarget() !== target) {
                setCaptureTargetRevision(revision => revision + 1)
            }
        })
        observer.observe(_widget.current, {childList: true})
        const initializeMirror = async () => {
            if (cancelled || !_widget.current) {
                return
            }

            target = resolveTarget()
            if (!target) {
                return
            }
            mirror = new Widget2Canvas(target, {
                embedFonts:      true,
                exclude:         config.captureExclude ?? [],
                excludeMode:     'remove',
                captureMode: config.captureMode
                    ?? (config.captureWholeWidget === true ? 'whole' : 'parts'),
                // Pin SnapDOM's DPR so its scale is the physical capture density.
                scale:           LGS_WIDGET_SCALE_BASE,
                dpr:             1,
                type:            config.snap ?? false,
                outerTransforms: true,
                outerShadows:    true,
                widgetId,
                isVisible: () => {
                    const entry = lgs.stores.ui.widget.list.get(widgetId)
                    if (config.widgetsBoard === VIDEO_WIDGETS_BOARD) {
                        return resolveVideoOverlayVisibility({widgetId, widgetEl: _widget.current})
                    }
                    if (entry?.visible === false && config.canHide !== false) {
                        return false
                    }
                    return true
                },
                debugTiming: false,//config.refreshMode === 'both',
                refreshMode:     config.refreshMode ?? 'live',
            })
            _w2c.current = mirror
            try {
                await mirror.init()
            }
            catch (error) {
                const captureDiagnostics = mirror.getCaptureDiagnostics?.()
                const canRetryVideoCapture = !cancelled
                    && error?.name !== 'AbortError'
                    && config.widgetsBoard === VIDEO_WIDGETS_BOARD
                    && captureDiagnostics?.originalConnected === true
                    && captureDiagnostics?.registered === true
                    && captureDiagnostics?.destroyed !== true
                if (canRetryVideoCapture) {
                    console.warn(
                        `[Widget] Initial capture failed; retaining the Replay mirror for retry for "${widgetId}":`,
                        error,
                        captureDiagnostics,
                    )
                    const canvas = mirror.getCanvas?.()
                    if (canvas) {
                        canvas.style.visibility = 'hidden'
                    }
                }
                else {
                    if (error?.name !== 'AbortError') {
                        console.error(`[Widget] Failed to initialize capture mirror for "${widgetId}":`, error)
                    }
                    mirror.destroy()
                    if (_w2c.current === mirror) {
                        _w2c.current = null
                    }
                }
                if (_widget.current) {
                    _widget.current.style.visibility = 'visible'
                }
                return
            }

            if (cancelled || _w2c.current !== mirror) {
                mirror.destroy()
                return
            }
            const canvas = mirror.getCanvas?.()
            if (canvas) {
                canvas.style.visibility = 'hidden'
            }
            if (_widget.current) {
                _widget.current.style.visibility = 'visible'
            }
        }

        const frameId = requestAnimationFrame(initializeMirror)
        return () => {
            cancelled = true
            observer.disconnect()
            cancelAnimationFrame(frameId)
            if (mirror) {
                mirror.destroy()
                if (_w2c.current === mirror) {
                    _w2c.current = null
                }
            }
            moveable?.updateRect()
        }
    }, [actualContainer, captureTargetRevision, config, initializationRevision, interactionLocked, isVisible, widgetId])

    useEffect(() => {
        if (!isVisible || !shouldRestoreSelection) {
            return undefined
        }

        const frame = requestAnimationFrame(() => {
            if (lgs.stores.ui.widget.undocked?.id) {
                return
            }

            const runtimeConfig = __.ui.widgetManager.getWidgetConfig(widgetId)
            const rotation = Number(runtimeConfig?.rotate)
            lgs.stores.ui.widget.current = {
                ...(lgs.stores.ui.widget.current ?? {}),
                id:     widgetId,
                rotate: Number.isFinite(rotation) ? rotation : 0,
            }
            __.ui.widgetManager.manageControlBox(_moveable, setControlBox, _controlBoxTimer, true, true)

            const currentRequest = lgs.stores.ui.widget.reattachSelection
            if (currentRequest?.id === reattachSelection.id
                && currentRequest.request === reattachSelection.request) {
                lgs.stores.ui.widget.reattachSelection = {id: null, request: 0}
            }
        })

        return () => cancelAnimationFrame(frame)
    }, [isVisible, reattachSelection?.id, reattachSelection?.request, shouldRestoreSelection, widgetId])

    useEffect(() => {
        if (!_initialized.current || !_widget.current) {
            return
        }

        _widget.current.style.opacity = displayOpacity

        const elementId = __.ui.widgetManager.retrieveElementId(_widget.current) ?? widgetId
        const storedConfig = __.ui.widgetManager.getWidgetConfig(elementId)

        if (!previewOnly && storedConfig && storedConfig.opacity !== liveOpacity) {
            __.ui.widgetManager.setConfig(elementId, {...storedConfig, opacity: liveOpacity})
        }
    }, [widgetId, displayOpacity, liveOpacity, previewOnly])

    useEffect(() => {
        const canvas = _w2c.current?.getCanvas?.()
        if (canvas) {
            canvas.style.visibility = 'hidden'
        }
        if (_widget.current) {
            _widget.current.style.visibility = 'visible'
        }
    }, [interactionLocked])

    useLayoutEffect(() => {
        if (!config.isCropper || _initialCropDimensionsApplied.current || !_widget.current) {
            return
        }

        const crop = config.cropDimensions
        if (!crop || !(crop.width > 0) || !(crop.height > 0)) {
            return
        }

        _initialCropDimensionsApplied.current = true
        _widget.current.style.left = `${crop.left}px`
        _widget.current.style.top = `${crop.top}px`
        _widget.current.style.width = `${crop.width}px`
        _widget.current.style.height = `${crop.height}px`
        _moveable.current?.updateRect()
    }, [config.cropDimensions?.height, config.cropDimensions?.left, config.cropDimensions?.top, config.cropDimensions?.width, config.isCropper, widgetId])

    const moveableRootContainer = typeof document !== 'undefined'
        && (config.isCropper || config.widgetsBoard === VIDEO_WIDGETS_BOARD)
        ? document.body
        : undefined
    // Keep Expert crop controls inside the clipped preview stacking context.
    const moveablePortalTarget = config.isCropper
        ? config.allowInteractionDuringReplay === true && video.replayExpertEditorActive === true
            ? document.querySelector('.replay-expert-editor__cropper-surface') ?? moveableRootContainer
            : moveableRootContainer
        : null
    const moveableControlBox = (
        <Moveable
            className={classNames('lgs-widget-control-box', moveableClassName, {
                'lgs-widget-control-box-hidden': !showMoveableControls,
                'replay-expert-crop-moveable-portal': config.isCropper && config.allowInteractionDuringReplay === true,
            })}
            container={moveablePortalTarget ?? undefined}
            rootContainer={moveableRootContainer}
            origin={false}
            ref={_moveable}
            target={_widget}
            dragTarget={effectiveCollapsed ? _widget : (config.handle ? resolveDragTarget : _widget)}
            draggable={canDrag}
            edgeDraggable={showMoveableControls && canDrag}
            edge={showMoveableControls && (canResize || canScale) ? resizeDirections ?? ['w', 'e', 's', 'n'] : false}
            onDrag={handleDrag}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            throttleDrag={1}
            onBound={handleBound}
            preventDefault={false}
            stopPropagation={true}
            keepRatio={Boolean(__.ui.widgetManager.getWidgetConfig(widgetId)?.ratio?.locked ?? config?.ratio?.locked)}
            resizable={canResize}
            minWidth={canResize && !config.isCropper ? contentResizeLimits?.minWidth ?? config?.min?.width : undefined}
            minHeight={canResize && !config.isCropper ? contentResizeLimits?.minHeight ?? config?.min?.height : undefined}
            maxWidth={canResize && !config.isCropper ? contentResizeLimits?.maxWidth ?? config?.max?.width : undefined}
            maxHeight={canResize && !config.isCropper ? contentResizeLimits?.maxHeight ?? config?.max?.height : undefined}
            onResize={handleResize}
            onResizeStart={handleResizeStart}
            onResizeEnd={handleResizeEnd}
            throttleResize={config?.throttleResize ?? 2}
            scalable={canScale}
            onScale={handleScale}
            onScaleStart={handleScaleStart}
            onScaleEnd={handleScaleEnd}
            onBeforeScale={(event) => event.inputEvent.shiftKey && event.setFixedDirection([0, 0])}
            rotatable={canRotate}
            throttleRotate={throttleRotate}
            onRotateStart={handleRotateStart}
            onRotate={handleRotate}
            onRotateEnd={handleRotateEnd}
            rotationPosition={'bottom'}
            bounds={bounds}
            elementGuidelines={elementGuidelines}
            horizontalGuidelines={guidelines.horizontalGuidelines}
            verticalGuidelines={guidelines.verticalGuidelines}
            snapCenter={canSnapCenter}
            snapElement={canSnapWidget}
            snapGap={snapGap}
            snapThreshold={snapThreshold}
            snapRotationThreshold={5}
            snapRotationDegrees={canSnapWidget ? [0, -30, -45, -60, -90, -120, -135, -150, -180] : []}
            snappable={useBoundsEngine}
            snapDirections={canSnapWidget ? {top: true, right: true, bottom: true, left: true, center: canSnapCenter, middle: canSnapCenter} : false}
            elementSnapDirections={canSnapWidget ? {top: true, left: true, bottom: true, right: true, center: canSnapCenter, middle: canSnapCenter} : false}
            maxSnapElementGuidelineDistance={canSnapWidget ? 30 : 0}
            renderDirections={showMoveableControls ? visibleResizeDirections : []}
            zoom={config.isCropper && showMoveableControls
                ? 1
                : controlBox.zoom / replayExpertPreviewScale}
            onRender={(event) => !config.isCropper && (event.target.style.cssText += event.cssText)}
            useMutationObserver={false}
            useResizeObserver={Boolean(config.isCropper)}
        />
    )

    if (!isVisible) {
        return null
    }

    return (
        <div
            className={classNames('lgs-widget-container', containerClassName, {
                'replay-crop-zone-input-shield': cropInputShield,
            })}
            data-widget={widgetId}
            style={{
                zIndex:        activeZIndex,
                pointerEvents: !renderedWidgetVisible ? 'none' : (cropPassThrough && !cropInputShield ? 'none' : 'auto'),
            }}
        >
            <div
                className={classNames(LGS_WIDGET, {
                    [className]:    !!className && !effectiveCollapsed,
                    [config?.type]: config?.type && config?.type !== LGS_WIDGET && !effectiveCollapsed,
                    [LGS_ANIMATION_DRAGGING]: config.animationWhenDragging,
                    [LGS_ANIMATION_RESIZING]: config.animationWhenResizing,
                    dragging: isDragging,
                    'lgs-widget-collapsed': effectiveCollapsed,
                    'lgs-widget-collapsed-toolbar': isCollapsedToolbar,
                    'lgs-widget-locked': effectiveLocked,
                    'lgs-widget-lock-hint-active': showLockedOverlay,
                    'lgs-one-line-card': effectiveCollapsed,
                    'wa-theme-lgs1920-on-map': effectiveCollapsed,
                    'crop-pass-through': cropPassThrough,
                    'recording-locked': inputBlocked,
                    'lgs-widget-preview-only': previewOnly,
                    'lgs-widget-user-hidden': !renderedWidgetVisible,
                    'lgs-widget-docked': isDocked,
                })}
                ref={(el) => {
                    _widget.current = el
                    pointerInteractionsRef(el)
                }}
                onClickCapture={handleClickCapture}
                onContextMenuCapture={openContextMenu}
                onDoubleClickCapture={handleDoubleClickCapture}
                onDoubleClick={handleDoubleClick}
                onPointerDownCapture={handlePointerDownCapture}
                onPointerDown={handlePointerDown}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                {effectiveCollapsed && (
                    <>
                        <div
                            id={collapsedTooltipId}
                            className="lgs-widget-collapsed-icon"
                            data-collapsed-icon={renderedCollapsedIcon}
                            data-widget-type={config.type}
                        >
                            <WaIcon
                                key={renderedCollapsedIcon}
                                name={renderedCollapsedIcon}
                                variant={config.iconVariant ?? 'regular'}
                                label={showLockedOverlay ? '' : (effectiveLocked ? 'Locked widget' : 'Collapsed widget')}
                                onWaError={handleCollapsedIconError}
                                aria-hidden={showLockedOverlay}
                            />
                        </div>
                        <WaTooltip for={collapsedTooltipId} placement="top">
                            {effectiveLocked ? 'Locked widget' : 'Collapsed widget'}
                        </WaTooltip>
                    </>
                )}
                {config.preserveChildrenWhenCollapsed
                 ? (
                     <div className={classNames('lgs-widget-preserved-content', {
                         'lgs-widget-collapsed-preserved-content': effectiveCollapsed,
                     })}>
                         {children}
                     </div>
                 )
                 : (!effectiveCollapsed ? children : null)}
                {effectiveLocked && !suppressLockedOverlay && (
                    <div className={classNames('lgs-widget-lock-overlay', {'is-visible': showLockedOverlay})}
                         aria-hidden={!showLockedOverlay}>
                        <div className={classNames('lgs-widget-lock-badge', {'lgs-widget-lock-badge-on-map': isOnMapWidget})}>
                            <WaIcon name={LOCKED_HINT_ICON} variant="regular"/>
                        </div>
                    </div>
                )}
                {previewOnly && (
                    <div className="lgs-widget-preview-forbidden" aria-hidden="true">
                        <WaIcon name="ban" variant="regular"/>
                    </div>
                )}
                {shiftDragArmed && canDrag && (
                    <div
                        className="lgs-widget-shift-drag-overlay"
                        aria-hidden="true"
                        onMouseDown={handleShiftDragMouseDown}
                    />
                )}
            </div>

            {overlay}
            {moveablePortalTarget
                ? createPortal(moveableControlBox, moveablePortalTarget)
                : moveableControlBox}
        </div>
    )
}
