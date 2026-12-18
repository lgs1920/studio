/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetsPanelContent.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-11-07
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    CREDITS_WIDGET, LOGO_WIDGET, SCENE_WIDGETS_BOARD, VIDEO_WIDGETS_BOARD, LGS_VISUAL_WIDGET, TEXT_WIDGET, WIDGET_LAYER_START, WIDGET_LAYER_STEP,
}                                from '@Core/constants'
import { getNextTextWidgetPosition } from '@Components/Text/textWidgetPosition'
import {
    getManageableWidgets,
    openWidgetManagementDrawer,
} from '@Components/MainUI/widgets/openWidgetManagementDrawer'
import { WidgetGridOverlay }     from '@Components/MainUI/widgets/WidgetGridOverlay'
import { WidgetDynamicRenderer } from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'
import {
    DEFAULT_WIDGET_GRID_SETTINGS,
    getWidgetGridSettings,
    normalizeWidgetGridSize,
}                                from '@Core/ui/widget-manager/widgetGridUtils'
import { isWidgetAvailable }     from '@Core/ui/widget-manager/widgetAvailability'
import { getWidgetInstanceStats } from '@Core/ui/widget-manager/widgetInstancePolicy'
import {
    getActiveReplayVideoMode,
    isReplayVideoWidgetAllowed,
    REPLAY_VIDEO_MODE_BASIC,
    resolveReplayVideoWidgetMode,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {ReplayWidgetGuideDropdown} from '@Components/MainUI/widgets/ReplayWidgetGuideDropdown'
import {WidgetGridSizeInput} from '@Components/MainUI/widgets/WidgetGridSizeInput'
import { useOptionalSnapshot }    from '@Utils/ValtioUtils'
import { WaDivider, WaIcon, WaSwitch } from '@awesome.me/webawesome/dist/react'
import classNames                from 'classnames'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSnapshot }           from 'valtio'

/**
 * Widget panel that shows available widgets grouped by category.
 * Handles event propagation to avoid conflicts with draggable parent containers.
 *
 * @param {Object} props
 * @param {boolean} [props.embedded=false] - The active widget list is already beside the catalog.
 * @param {Iterable<string>} props.groups - Group IDs to show in the panel
 * @param {string} [props.themeClassName='wa-theme-lgs1920-on-map'] - Theme class applied to the panel
 * @returns {JSX.Element | null}
 */
export const WidgetsPanelContent = ({
    groups,
    themeClassName = 'wa-theme-lgs1920-on-map',
    embedded = false,
    showGridOverlay = true,
}) => {
    const _widgetDeckPanel = useRef(null)
    const widgetDynamicRenderer = WidgetDynamicRenderer.instance
    const widget = useSnapshot(lgs.stores.ui.widget)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, DEFAULT_WIDGET_GRID_SETTINGS)
    const grid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size, gridSnapshot.snap],
    )
    const [isInitialized, setIsInitialized] = useState(false)
    const isVideoBoardContext = video.editing
        || video.preRecording
        || video.exporting
        || video.snapshot
        || video.finalizing
        || video.replayExpertEditorActive
        || video.cropper?.widgetEditor === true
        || video.cropper?.ratioEditor === true
    const widgetsBoard = isVideoBoardContext ? VIDEO_WIDGETS_BOARD : SCENE_WIDGETS_BOARD
    const replayMode = widgetsBoard === VIDEO_WIDGETS_BOARD
        ? (video.replayExpertEditorActive === true
            ? getActiveReplayVideoMode()
            : (replay.basicPreparationActive === true || lgs.settings?.ui?.replay?.userMode === REPLAY_VIDEO_MODE_BASIC
                ? REPLAY_VIDEO_MODE_BASIC
                : getActiveReplayVideoMode()))
        : null
    // Counter to ensure new widgets are placed on top of the stack
    const _widgetIndex = useRef(WIDGET_LAYER_START)
    const availableGroups = useMemo(() => widgetDynamicRenderer.theGroups(groups), [groups, widgetDynamicRenderer])
    const canManageVideoWidgets = useMemo(
        () => getManageableWidgets(VIDEO_WIDGETS_BOARD, widget.list).length > 0,
        [widget.list],
    )

    /**
     * Synchronizes the global store map order with the zIndex values.
     * Required for consistent rendering order in Valtio snapshots.
     */
    const sortWidgetStore = useCallback(() => {
        const $list = lgs.stores.ui.widget.list
        const sortedEntries = Array.from($list.entries())
            .sort(([, a], [, b]) => (a.zIndex || 0) - (b.zIndex || 0))

        $list.clear()
        for (const [id, data] of sortedEntries) {
            $list.set(id, data)
        }
    }, [])

    /**
     * Resolve the next z-index above every regular widget on the active board.
     * Logo and Credits keep their dedicated fixed-layer ordering.
     *
     * @returns {number} Z-index for a newly created widget.
     */
    const nextWidgetZIndex = useCallback(() => {
        const currentMax = Array.from(lgs.stores.ui.widget.list.entries())
            .filter(([id, entry]) => {
                const type = id.split('#')[0]
                return entry?.widgetsBoard === widgetsBoard
                    && (widgetsBoard !== VIDEO_WIDGETS_BOARD
                        || resolveReplayVideoWidgetMode(id, entry) === replayMode)
                    && type !== CREDITS_WIDGET
                    && type !== LOGO_WIDGET
            })
            .reduce((maximum, [, entry]) => {
                const zIndex = Number(entry?.zIndex)
                return Number.isFinite(zIndex) ? Math.max(maximum, zIndex) : maximum
            }, WIDGET_LAYER_START - WIDGET_LAYER_STEP)
        const zIndex = Math.max(_widgetIndex.current, currentMax + WIDGET_LAYER_STEP)
        _widgetIndex.current = zIndex + WIDGET_LAYER_STEP
        return zIndex
    }, [replayMode, widgetsBoard])

    /**
     * Adds a new instance of a widget to the map.
     * @param {string} group
     * @param {string} key
     * @param {Object} [props={}] - Existing widget properties (e.g. from DB)
     */
    const addWidget = useCallback((group, key, props = {}) => {
        const id = !/#/.test(key) ? __.ui.widgetManager.defineElementId(group, key) : key

        // Fetch definition to determine if zIndex is applicable
        const groupsMap = widgetDynamicRenderer.theGroups([group])
        const groupDef = groupsMap.get(group)
        const widgetDef = groupDef?.widgets.get(key.split('#')[0])

        if (!widgetDef || !isWidgetAvailable(widgetDef, {widgetsBoard})) {
            return
        }

        const isNewTextWidget = key === TEXT_WIDGET && props.left === undefined && props.top === undefined
        const textWidgetPosition = isNewTextWidget ? getNextTextWidgetPosition() : {}

        const additionalProps = {}

        // Only apply zIndex to visual components
        if (widgetDef?.type === LGS_VISUAL_WIDGET) {
            // Preserve imported positions while placing new widgets above the current stack.
            additionalProps.zIndex = props.zIndex ?? nextWidgetZIndex()
        }

        widgetDynamicRenderer.renderWidget(group, id, {
            ...props,
            ...textWidgetPosition,
            widgetsBoard,
            replayMode,
            forceRefresh: true,
            ...additionalProps,
        })

        // Ensure the global list Map is ordered correctly after insertion
        sortWidgetStore()
    }, [nextWidgetZIndex, replayMode, sortWidgetStore, widgetDynamicRenderer, widgetsBoard])

    /**
     * Stops event propagation for both mouse and touch interactions.
     * @param {MouseEvent|TouchEvent} e
     */
    const handleInteraction = (e) => {
        e.stopPropagation()
    }

    const handleKeyboardAction = (event, action) => {
        if (event.key !== 'Enter' && event.key !== ' ') {
            return
        }

        event.preventDefault()
        event.stopPropagation()
        action()
    }

    /**
     * Resolve board-aware instance availability from the shared widget policy.
     * @param {string} groupKey - Catalog group containing the widget.
     * @param {string} widgetKey - Catalog widget ID or concrete instance ID.
     * @param {Object|null} [widgetDef=null] - Optional resolved catalog definition.
     * @returns {{count: number, max: number, remaining: number, maxReached: boolean}} Instance statistics.
     */
    const getWidgetStats = (groupKey, widgetKey, widgetDef = null) => {
        const baseKey = widgetKey.split('#')[0]
        const definition = widgetDef ?? __.widgets.get(groupKey)?.widgets?.get(baseKey)
        return getWidgetInstanceStats({
            widgetId: baseKey,
            widgetDefinition: definition,
            widgetCache: widget.cache,
            widgetsBoard,
            replayMode,
        })
    }

    const getRemainingLabel = stats =>
        stats.max > 1 && stats.remaining > 0 && stats.remaining < 5 ? `(${stats.remaining})` : ''

    const ensureGridSettings = () => {
        lgs.settings.ui.widgets ??= {}
        lgs.settings.ui.widgets.grid ??= {...DEFAULT_WIDGET_GRID_SETTINGS}
        lgs.settings.ui.widgets.grid.enabled ??= DEFAULT_WIDGET_GRID_SETTINGS.enabled
        lgs.settings.ui.widgets.grid.size ??= DEFAULT_WIDGET_GRID_SETTINGS.size
        lgs.settings.ui.widgets.grid.snap ??= DEFAULT_WIDGET_GRID_SETTINGS.snap
        return lgs.settings.ui.widgets.grid
    }

    const updateGridSettings = (updates) => {
        Object.assign(ensureGridSettings(), updates)
    }

    const updateGridEnabled = (event) => {
        updateGridSettings({enabled: event.target.checked, snap: false})
    }

    const updateGridSize = (event) => {
        updateGridSettings({size: normalizeWidgetGridSize(event.target.value, grid.size)})
    }

    const updateGridSnap = (event) => {
        updateGridSettings({snap: event.target.checked})
    }

    useEffect(() => {
        /**
         * Load widgets already existing in the state/database.
         */
        const displayWidgetsInBase = async () => {
            for (const [groupId] of availableGroups.entries()) {
                const widgets = await __.ui.widgetManager.getWidgetsByGroup(groupId)
                for (const widgetToRender of widgets) {
                    if (widgetToRender?.widgetsBoard !== widgetsBoard) {
                        continue
                    }
                    if (widgetsBoard === VIDEO_WIDGETS_BOARD
                        && !isReplayVideoWidgetAllowed(widgetToRender.id, {
                            basicReplay: replayMode === REPLAY_VIDEO_MODE_BASIC,
                            entry: widgetToRender,
                        })) {
                        continue
                    }
                    // Pass existing widget data to preserve its original zIndex
                    addWidget(groupId, widgetToRender.id, widgetToRender)
                }
            }
        }

        /**
         * Trigger rendering for mandatory widgets not yet present in the list.
         */
        const displayMandatoryWidgets = () => {
            for (const [groupId, group] of availableGroups.entries()) {
                for (const [widgetId, widgetDef] of group.widgets) {
                    const existingMandatory = Array.from(lgs.stores.ui.widget.list.entries()).some(([id, entry]) => {
                        return id.split('#')[0] === widgetId
                            && entry?.widgetsBoard === widgetsBoard
                            && (widgetsBoard !== VIDEO_WIDGETS_BOARD
                                || isReplayVideoWidgetAllowed(id, {
                                    basicReplay: replayMode === REPLAY_VIDEO_MODE_BASIC,
                                    entry,
                                }))
                    })
                    if (widgetDef.mandatory && !existingMandatory && isWidgetAvailable(widgetDef, {widgetsBoard})) {
                        addWidget(groupId, widgetId)
                    }
                }
            }
        }

        const initializePanel = async () => {
            await displayWidgetsInBase()
            displayMandatoryWidgets()
            setIsInitialized(true)
        }

        initializePanel()
    }, [addWidget, availableGroups, replayMode, widgetsBoard])

    if (!isInitialized) {
        return null
    }

    const hasJourney = Boolean(lgs.theJourney)

    return (
        <div
            className={`lgs-widget-menu widget-deck-panel lgs-card ${themeClassName}`}
            ref={_widgetDeckPanel}
            onMouseDown={handleInteraction}
            onTouchStart={handleInteraction}
        >
            {showGridOverlay && <WidgetGridOverlay widgetsBoard={widgetsBoard}/>}

            <div className="widget-deck-entry widget-deck-title">
                <WaIcon name="box"/>
                <span>Widgets</span>
            </div>

            <ul className="widget-group widget-grid-settings">
                <li className="widget-deck-entry widget-grid-setting widget-no-hover lgs-widget-no-drag">
                    <WaSwitch
                        className="widget-grid-switch"
                        size="xs"
                        label-at-start
                        checked={grid.enabled}
                        onInput={updateGridEnabled}
                    >
                        <span className="widget-grid-switch-label">
                            <WaIcon name="frame" variant="regular"/>
                            <span>Grid</span>
                        </span>
                    </WaSwitch>

                    {grid.enabled && (
                        <div className="widget-grid-setting-content">
                            <div className="widget-grid-setting-row">
                                <WidgetGridSizeInput value={grid.size} onInput={updateGridSize}/>
                            </div>
                            <div className="widget-grid-setting-row">
                                <WaSwitch
                                    className="widget-grid-switch"
                                    size="xs"
                                    label-at-start
                                    checked={grid.snap}
                                    onInput={updateGridSnap}
                                >
                                    <span className="widget-grid-switch-label">
                                        <WaIcon name="magnet" variant="regular"/>
                                        <span>Snap to grid</span>
                                    </span>
                                </WaSwitch>
                            </div>
                        </div>
                    )}
                </li>
            </ul>

            <ReplayWidgetGuideDropdown/>

            {[...availableGroups.entries()].map(([groupKey, groupValue]) => (
                <ul key={groupKey} className="widget-group">
                    {[...groupValue.widgets.entries()].map(([widgetKey, widgetDef]) => {
                        if (widgetDef.mandatory
                            || (widgetKey === 'journey-stats-widget' && !hasJourney)
                            || !isWidgetAvailable(widgetDef, {widgetsBoard})) {
                            return null
                        }
                        const stats = getWidgetStats(groupKey, widgetKey, widgetDef)
                        const isDisabled = stats.maxReached
                        const remainingLabel = getRemainingLabel(stats)

                        return (
                            <li
                                key={`${groupKey}-${widgetKey}`}
                                role="button"
                                tabIndex={isDisabled ? -1 : 0}
                                aria-disabled={isDisabled}
                                onClick={() => !isDisabled && addWidget(groupKey, widgetKey)}
                                onMouseDown={handleInteraction}
                                onTouchStart={handleInteraction}
                                onKeyDown={(event) => !isDisabled && handleKeyboardAction(event, () => addWidget(groupKey, widgetKey))}
                                className={classNames(
                                    'widget-deck-entry', 'widget-deck-item', 'small',
                                    {'widget-menu-disabled': isDisabled},
                                )}
                            >
                                <WaIcon name={widgetDef.icon} variant="regular"/>
                                <span className="widget-name">{widgetDef.name}</span>
                                {widgetDef.stability === 'experimental' && (
                                    <WaIcon
                                        library="fa"
                                        name="flask"
                                        variant="solid"
                                        className="widget-experimental-icon"
                                        aria-label="Experimental widget"
                                        title="Experimental widget"
                                    />
                                )}
                                {remainingLabel && <span className="widget-remaining">{remainingLabel}</span>}
                            </li>
                        )
                    })}
                </ul>
            ))}

            {canManageVideoWidgets && !embedded && (
                <ul className="widget-group widget-group-management">
                    <li className="widget-deck-entry widget-deck-divider widget-no-hover">
                        <WaDivider/>
                    </li>
                    <li
                        role="button"
                        tabIndex={0}
                        className={classNames('widget-deck-entry', 'widget-deck-item', 'small', 'widget-deck-management')}
                        onClick={() => openWidgetManagementDrawer(VIDEO_WIDGETS_BOARD)}
                        onKeyDown={(event) => handleKeyboardAction(event, () => openWidgetManagementDrawer(VIDEO_WIDGETS_BOARD))}
                        onMouseDown={handleInteraction}
                        onTouchStart={handleInteraction}
                    >
                        <WaIcon name="layer" variant="regular"/>
                        <span className="widget-name">{'Manage widgets'}</span>
                    </li>
                </ul>
            )}
        </div>
    )
}
