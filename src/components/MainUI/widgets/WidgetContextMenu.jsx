/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetContextMenu.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-10-21
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    EDIT_WIDGET_ICON, REPLAY_RECORDING_MONITOR_WIDGET_ID, WIDGETS_CAPABILITIES, WIDGETS_EDITOR_DRAWER,
} from '@Core/constants'
import {canDockWidget, dockWidget, undockWidget} from '@Core/ui/widget-manager/WidgetDockManager'
import {requestWidgetCollapseToggle} from '@Core/ui/widget-manager/WidgetCollapseRequest'
import { UI_ACTIONS } from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { useEffect, useMemo } from 'react'
import { useSnapshot }           from 'valtio'

const PERCENTAGE = 0.1
const SCALE_ANCHOR_METHODS = {
    center:         'toCenter',
    top:            'toTop',
    left:           'toLeft',
    right:          'toRight',
    bottom:         'toBottom',
    'top-left':     'toTopLeft',
    'top-right':    'toTopRight',
    'bottom-left':  'toBottomLeft',
    'bottom-right': 'toBottomRight',
}

/**
 * Render an icon-only widget context action.
 *
 * @param {Object} props - Button content and click behavior.
 * @returns {JSX.Element} Web Awesome context action button.
 */
const WidgetContextIconButton = ({id, icon, label, onClick}) => (
    <WaButton
        id={id}
        className="context-menu-icon-button widget-context-icon-button square-button"
        aria-label={label}
        appearance="outlined"
        variant="neutral"
        onClick={onClick}
    >
        <WaIcon name={icon} variant="regular"/>
    </WaButton>
)

/**
 * Render the widget context menu items shared by widget and drone menus.
 *
 * @param {Object} props
 * @param {string|number} props.targetId - Unique ID of the targeted widget
 */
export const WidgetContextMenuItems = ({targetId}) => {
    // Shared store state
    const drawers = useSnapshot(lgs.stores.ui.drawers)
    const widget = useSnapshot(lgs.stores.ui.widget)
    const video = useSnapshot(lgs.stores.ui.video)

    // Core widget data
    const element = __.ui.widgetManager.getElementById(targetId)
    const config = __.ui.widgetManager.getWidgetConfig(targetId)
    const managedInActiveReplayMode = __.ui.widgetManager.isWidgetManagedInActiveReplayMode?.(targetId) !== false
    const expertReplay = video.replayExpertEditorActive === true
    const canRemove = managedInActiveReplayMode && __.ui.widgetManager.canRemoveWidget(targetId, {expertReplay})
    const canClone = config?.contextMenu?.canClone === true
    const canCloneNow = canClone && __.ui.widgetManager.canCloneWidget?.(targetId) === true
    const isReplayRecordingMonitor = targetId === REPLAY_RECORDING_MONITOR_WIDGET_ID
    const canLock = config?.canLock ?? true
    const isLocked = canLock && Boolean(config?.locked)
    const canReduce = config?.canReduce === true
    const isCollapsed = Boolean(widget.list.get(targetId)?.collapsed ?? config?.collapsed)
    const canHide = config?.canHide === true
    const isVisible = widget.list.get(targetId)?.visible !== false
    const isDocked = widget.docked?.id === targetId
    const isDetached = widget.undocked?.id === targetId
    const canDockable = config?.contextMenu?.canDockable === true
    const canDock = canDockable && !isDocked && canDockWidget(targetId)
    const canDetach = config?.contextMenu?.canDetach === true
    const canDetachWidget = canDetach && Boolean(__.ui.widgetWindowManager?.canDetachWidget?.(targetId))

    // Memoized capabilities for performance
    const capabilities = useMemo(() => {
        if (!config?.contextMenu) {
            return {
                hasAny:      canLock || canReduce || canRemove,
                canClone:    false,
                canReset:    false,
                canEdit:     false,
                canRemove,
                canPosition: false,
                canDockable: false,
                canDetach:   false,
            }
        }
        return {
            hasAny:      canLock || canReduce || canHide || canDockable || canDetach || canClone || canRemove
                || __.ui.widgetManager.hasCapabilities(config.contextMenu, WIDGETS_CAPABILITIES),
            canReset:    config.contextMenu.canReset,
            canEdit:     config.contextMenu.canEdit,
            canRemove,
            canPosition: config.contextMenu.canPosition && !isDocked,
            canSnapshot: config.contextMenu.canSnapshot,
            canClone,
            canDockable,
            canDetach,
        }
    }, [canClone, canDetach, canDockable, canHide, canLock, canReduce, canRemove, config, isDocked])

    useEffect(() => {
        if ((isDocked || isDetached) && lgs.stores.ui.contextMenu?.visible) {
            __.ui.contextMenu.hide()
        }
    }, [isDetached, isDocked])

    // Early return if widget is invalid
    if (!element || !config || !managedInActiveReplayMode || isDocked || isDetached || !capabilities.hasAny) {
        return null
    }

    /** Close the shared context menu after a completed action. */
    const closeMenu = () => __.ui.contextMenu.hide()

    /**
     * Remove the targeted widget and clean up its managed state.
     *
     * @returns {void}
     */
    const removeWidget = () => {
        void __.ui.widgetManager.removeWidget(targetId)
    }

    /**
     * Clone the targeted widget through the shared widget manager.
     *
     * @returns {Promise<void>} Completion of the clone request.
     */
    const cloneWidget = () => {
        if (!managedInActiveReplayMode || !canCloneNow) {
            return
        }

        void __.ui.widgetManager.cloneWidget(targetId)
            .then(cloned => {
                if (cloned) {
                    closeMenu()
                }
            })
            .catch(closeMenu)
    }

    /**
     * Save a snapshot of the targeted widget.
     *
     * @returns {void}
     */
    const snapWidget = () => {
        void __.ui.widgetManager.snapWidget(targetId)
    }

    /**
     * Toggle the editor drawer for the targeted widget.
     *
     * @returns {void}
     */
    const editWidget = () => {
        __.ui.widgetManager.editWidget(targetId, {toggle: true})
        closeMenu()
    }

    /**
     * Ask the widget host to run its existing collapse or expansion transition.
     *
     * @returns {void}
     */
    const toggleCollapsed = () => {
        if (!managedInActiveReplayMode || !canReduce || isLocked) {
            return
        }

        requestWidgetCollapseToggle(element)
        closeMenu()
    }

    /**
     * Toggle widget locking and persist the updated interaction state.
     *
     * @returns {void}
     */
    const toggleLocked = () => {
        if (!managedInActiveReplayMode) {
            return
        }
        const widgetConfig = __.ui.widgetManager.getWidgetConfig(targetId)
        if (!widgetConfig || widgetConfig.canLock === false) {
            return
        }

        const nextLocked = !widgetConfig.locked
        widgetConfig.locked = nextLocked
        __.ui.widgetManager.setConfig(targetId, widgetConfig)
        const currentEntry = lgs.stores.ui.widget.list.get(targetId) ?? {}
        lgs.stores.ui.widget.list.set(targetId, {...currentEntry, locked: nextLocked})

        if (nextLocked && lgs.stores.ui.widget.current?.id === targetId) {
            lgs.stores.ui.widget.current = {id: null}
        }
        else if (!nextLocked) {
            lgs.stores.ui.widget.current = {id: targetId}
        }

        if (widgetConfig.persist) {
            void __.ui.widgetManager.saveWidgetPosition(targetId, widgetConfig)
        }

        closeMenu()
    }

    /**
     * Toggle visibility through the shared widget manager.
     *
     * @returns {void}
     */
    const toggleVisibility = () => {
        __.ui.widgetManager.toggleWidgetVisibility(targetId)
        closeMenu()
    }

    /**
     * Toggle docking for the targeted widget.
     *
     * @returns {void}
     */
    const toggleDock = () => {
        if (!managedInActiveReplayMode) {
            return
        }
        const changed = isDocked ? undockWidget(targetId) : dockWidget(targetId)
        if (changed) {
            closeMenu()
        }
    }

    /**
     * Detach the widget into its own window when that operation is available.
     *
     * @returns {void}
     */
    const detachWidget = () => {
        if (!managedInActiveReplayMode || !canDetachWidget) {
            return
        }

        void __.ui.widgetWindowManager.detachWidget(targetId).finally(closeMenu)
    }

    /**
     * Apply a relative scale adjustment or reset the widget scale.
     *
     * @param {number} factor - Scale multiplier or 1 for reset.
     * @returns {void}
     */
    const resetSize = (factor) => {
        if (!managedInActiveReplayMode) {
            return
        }
        const widgetConfig = __.ui.widgetManager.getWidgetConfig(targetId)
        if (!widgetConfig) {
            return
        }
        const elementId = __.ui.widgetManager.retrieveElementId(element)
        const container = (widgetConfig.boundsContainer ?? widgetConfig.container).getBoundingClientRect()

        if (factor === 1) {
            widgetConfig.scale = {x: 1, y: 1}
        }
        else {
            widgetConfig.scale = __.ui.widgetManager.clampScale(
                {
                    x: widgetConfig.scale.x * (1 + factor),
                    y: widgetConfig.scale.y * (1 + factor),
                },
                widgetConfig,
            )
        }

        widgetConfig.scale = __.ui.widgetManager.adaptScaleToContainer(widgetConfig, container)

        __.ui.widgetManager.setScale(element, widgetConfig.scale.x, widgetConfig.scale.y)

        const anchorMethod = SCALE_ANCHOR_METHODS[widgetConfig.anchorOnScale]
        if (anchorMethod && typeof __.ui.widgetManager[anchorMethod] === 'function') {
            __.ui.widgetManager[anchorMethod](element, widgetConfig.margin)
        }
        else {
            widgetConfig.position = __.ui.widgetManager.adaptPositionToContainer(widgetConfig, container)
            __.ui.widgetManager.applyPosition(element, widgetConfig.position)
        }

        if (widgetConfig.persist) {
            __.ui.widgetManager.saveWidgetPosition(elementId, widgetConfig)
        }

        if (factor === 1) {
            closeMenu()
        }
    }

    /**
     * Move the widget to a named position anchor.
     *
     * @param {string} methodName - Widget manager position method.
     * @returns {void}
     */
    const moveTo = (methodName) => {
        if (!managedInActiveReplayMode) {
            return
        }
        __.ui.widgetManager[methodName](element, lgs.gutter.xs)
        closeMenu()
    }

    return (
        <>
                {/* Size controls */}
                {capabilities.canReset && (
                    <li className="widget-grid-one-line widget-no-hover buttons-bar-on-map">
                        <WaTooltip placement="top" for="compress-widget-context">{'Reset size'}</WaTooltip>
                        <WidgetContextIconButton
                            id="compress-widget-context"
                            icon="compress"
                            label="Reset size"
                            onClick={() => resetSize(1)}
                        />


                        <WaTooltip placement="top"
                                   for="shrink-widget-context">{`Shrink -${PERCENTAGE * 100}%`}</WaTooltip>
                        <WidgetContextIconButton
                            id="shrink-widget-context"
                            icon={isReplayRecordingMonitor ? 'monitor-waveform' : 'arrow-down-left-and-arrow-up-right-to-center'}
                            label={`Shrink -${PERCENTAGE * 100}%`}
                            onClick={() => resetSize(-PERCENTAGE)}
                        />


                        <WaTooltip placement="top"
                                   for="expand-widget-context">{`Expand +${PERCENTAGE * 100}%`}</WaTooltip>
                        <WidgetContextIconButton
                            id="expand-widget-context"
                            icon="arrow-up-right-and-arrow-down-left-from-center"
                            label={`Expand +${PERCENTAGE * 100}%`}
                            onClick={() => resetSize(PERCENTAGE)}
                        />

                    </li>
                )}

                {canReduce && (
                    <li
                        className={isLocked ? 'widget-context-menu-action-disabled' : ''}
                        aria-disabled={isLocked}
                        onClick={toggleCollapsed}
                    >
                        <WaIcon {...(isCollapsed ? UI_ACTIONS.expand.icon : UI_ACTIONS.reduce.icon)}/>
                        <span>{isCollapsed ? UI_ACTIONS.expand.label : UI_ACTIONS.reduce.label}</span>
                    </li>
                )}

                {canLock && (
                    <li onClick={toggleLocked}>
                        <WaIcon {...(isLocked ? UI_ACTIONS.unlockWidget.icon : UI_ACTIONS.lockWidget.icon)}/>
                        <span>{isLocked ? UI_ACTIONS.unlockWidget.label : UI_ACTIONS.lockWidget.label}</span>
                    </li>
                )}

                {canHide && (
                    <li onClick={toggleVisibility}>
                        <WaIcon name={isVisible ? 'eye-slash' : 'eye'} variant="regular"/>
                        <span>{isVisible ? 'Hide' : 'Show'}</span>
                    </li>
                )}

                {capabilities.canDockable && (
                    <li
                        className={!isDocked && !canDock ? 'widget-context-menu-action-disabled' : ''}
                        aria-disabled={!isDocked && !canDock}
                        onClick={toggleDock}
                    >
                        <WaIcon name={isDocked ? 'arrow-up-from-bracket' : 'arrow-down-to-bracket'} variant="regular"/>
                        <span>{isDocked ? 'Undock' : 'Dock to bottom'}</span>
                    </li>
                )}

                {capabilities.canDetach && (
                    <li
                        className={canDetachWidget ? '' : 'widget-context-menu-action-disabled'}
                        aria-disabled={!canDetachWidget}
                        onClick={detachWidget}
                    >
                        <WaIcon name="picture-in-picture" variant="regular"/>
                        <span>{'Detach into window'}</span>
                    </li>
                )}

                {/* Edit action - Only show if not already being edited in the current entity context */}
                {capabilities.canEdit && (drawers.open !== WIDGETS_EDITOR_DRAWER || drawers.entity !== targetId) && (
                    <li onClick={editWidget}>
                        <WaIcon name={EDIT_WIDGET_ICON} variant="regular"/>
                        <WaTooltip content="Edit Widget" placement="left"></WaTooltip>
                        <span>Edit</span>

                    </li>
                )}

                {/* Snap action */}
                {capabilities.canSnapshot && (
                    <li onClick={snapWidget}><WaIcon name="camera" variant="regular"/>{'Snap'}</li>
                )}

                {capabilities.canClone && (
                    <li
                        className={canCloneNow ? '' : 'widget-context-menu-action-disabled'}
                        aria-disabled={!canCloneNow}
                        onClick={cloneWidget}
                    >
                        <WaIcon {...UI_ACTIONS.cloneWidget.icon}/>
                        <span>{UI_ACTIONS.cloneWidget.label}</span>
                    </li>
                )}

                {/* Remove action */}
                {capabilities.canRemove && (
                    <li onClick={removeWidget}><WaIcon {...UI_ACTIONS.remove.icon}/>{UI_ACTIONS.remove.label}</li>
                )}

                {/* Positioning Grid */}
                {capabilities.canPosition && (
                    <li className="widget-grid-position widget-no-hover buttons-bar-on-map">
                        <WidgetContextIconButton icon="arrow-up-left" label="Move to top left"
                                                 onClick={() => moveTo('toTopLeft')}/>

                        <WidgetContextIconButton icon="arrow-up" label="Move to top"
                                                 onClick={() => moveTo('toTop')}/>

                        <WidgetContextIconButton icon="arrow-up-right" label="Move to top right"
                                                 onClick={() => moveTo('toTopRight')}/>

                        <WidgetContextIconButton icon="arrow-left" label="Move to left"
                                                 onClick={() => moveTo('toLeft')}/>

                        <WidgetContextIconButton icon="plus" label="Move to center"
                                                 onClick={() => moveTo('toCenter')}/>

                        <WidgetContextIconButton icon="arrow-right" label="Move to right"
                                                 onClick={() => moveTo('toRight')}/>

                        <WidgetContextIconButton icon="arrow-down-left" label="Move to bottom left"
                                                 onClick={() => moveTo('toBottomLeft')}/>

                        <WidgetContextIconButton icon="arrow-down" label="Move to bottom"
                                                 onClick={() => moveTo('toBottom')}/>

                        <WidgetContextIconButton icon="arrow-down-right" label="Move to bottom right"
                                                 onClick={() => moveTo('toBottomRight')}/>

                    </li>
                )}
        </>
    )
}

/**
 * Render the context menu for a widget.
 *
 * @param {Object} props - Context menu properties.
 * @param {string|number} props.targetId - Unique ID of the targeted widget.
 * @param {React.RefObject} props.menuRef - Ref for the menu container.
 * @returns {JSX.Element} Widget context menu.
 */
export const WidgetContextMenu = ({targetId, menuRef}) => {
    const toolbars = useSnapshot(lgs.settings.ui.toolbars)

    return (
        <div
            className="lgs-context-menu widget-context-menu poi-on-map-menu lgs-card wa-theme-lgs1920-on-map"
            ref={menuRef}
            style={{'--lgs-on-map-ui-opacity': toolbars.opacity}}
        >
            <ul>
                <WidgetContextMenuItems targetId={targetId}/>
            </ul>
        </div>
    )
}
