/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: SortableWidgetRow.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-02-13
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ToggleStateIcon }                    from '@Components/ToggleStateIcon'
import {WidgetStabilityIcon} from '@Components/MainUI/widgets/WidgetStabilityIcon'
import { UI_ACTIONS }                          from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaCard, WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { useId, useMemo }                      from 'react'
import { useSnapshot }    from 'valtio'

/**
 * Render a sortable widget row with management actions.
 * @param {Object} props - Component properties.
 * @param {Object} props.widget - Widget data object.
 * @param {boolean} [props.draggable=true] - Whether the row can be reordered.
 * @param {boolean} [props.selected=false] - Whether the widget is selected in the scene.
 * @param {Function|null} [props.onActivateDisabledWidget=null] - Restores a disabled timeline row when possible.
 * @returns {JSX.Element}
 */
export const SortableWidgetRow = ({
    widget,
    draggable = true,
    selected = false,
    onActivateDisabledWidget = null,
}) => {
    /** @type {string} Extract widget base type from id */
    const widgetType = widget.id.split('#')[0]
    const widgetRowId = useId()
    const widgetNameTooltipId = `sortable-widget-name-${widgetRowId}`
    const widgetVisibilityTooltipId = `sortable-widget-action-visibility-${widgetRowId}`
    const widgetCenterTooltipId = `sortable-widget-action-center-${widgetRowId}`
    const widgetEditTooltipId = `sortable-widget-action-edit-${widgetRowId}`
    const widgetRemoveTooltipId = `sortable-widget-action-remove-${widgetRowId}`
    const visibilityActionLabel = widget.visible ? `${UI_ACTIONS.hide.label} widget` : `${UI_ACTIONS.show.label} widget`
    const widgetElement = __.ui.widgetManager.getElementById(widget.id)
    const enabled = widget.enabled !== false && Boolean(widgetElement)
    const disabledReason = widget.disabledReason
        ?? 'Widget is not present in the scene'

    /** @type {Object} Valtio proxy reference */
    const $instance = lgs.settings.widgets[widgetType]

    /** @type {Object} Local snapshot for reactivity */
    const instance = useSnapshot($instance)

    /** @type {Object} Resolved element configuration from snapshot */
    const elementConfig = instance?.configuration?.elements?.[widget.id]
        ?? instance?.configuration?.user
        ?? instance?.configuration?.default

    /**
     * Resolves name by looking into the reactive configuration.
     * Prevents re-computation unless specific snapshot values change.
     */
    const fullName = elementConfig?.text?.content
        ?? instance?.name
        ?? widget.type
    const displayName = useMemo(
        () => fullName.length > 25 ? `${fullName.slice(0, 25)}...` : fullName,
        [fullName],
    )

    /**
     * Toggles the visibility of the current widget through the shared manager action.
     *
     * @param {boolean} nextVisible - Requested visibility state
     * @param {Event} event - Toggle button event
     */
    const toggleVisibility = (nextVisible, event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        if (widget.enabled === false || !__.ui.widgetManager.getElementById(widget.id)) {
            return
        }
        __.ui.widgetManager.toggleWidgetVisibility(widget.id, nextVisible)
    }

    /**
     * Updates global UI state and forces Moveable refresh.
     * @param {string} id - Widget identifier.
     */
    const selectWidget = (id, {allowDisabled = false} = {}) => {
        if ((!allowDisabled && !enabled) || !__.ui.widgetManager.getElementById(id)) {
            return
        }
        const current = lgs.stores.ui.widget.current ?? {}
        const currentRotation = current.id === id ? Number(current.rotate) : Number.NaN
        const configRotation = Number(__.ui.widgetManager.getWidgetConfig(id)?.rotate)
        lgs.stores.ui.widget.current = {
            ...current,
            id,
            rotate: Number.isFinite(currentRotation)
                ? currentRotation
                : (Number.isFinite(configRotation) ? configRotation : 0),
        }

        // Ensure Moveable updates after DOM cycle
        setTimeout(() => {
            const _moveable = __.ui.widgetManager.getMoveable(id)
            if (_moveable?.current) {
                _moveable.current.updateRect()
            }
        }, 0)
    }

    /**
     * Select an available widget or ask the timeline adapter to restore a missing row.
     *
     * @returns {void} Nothing.
     */
    const handleRowClick = () => {
        if (enabled) {
            selectWidget(widget.id)
            return
        }

        const restored = onActivateDisabledWidget?.(widget.id)
        if (restored && widgetElement) {
            selectWidget(widget.id, {allowDisabled: true})
        }
    }

    const centerWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()

        const element = __.ui.widgetManager.getElementById(widget.id)
        if (widget.enabled === false || !element) {
            return
        }

        __.ui.widgetManager.toCenter(element, lgs.gutter.xs ?? 0)
    }

    const removeWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        if (widget.enabled === false || !__.ui.widgetManager.getElementById(widget.id)) {
            return
        }
        await __.ui.widgetManager.removeWidget(widget.id)
    }

    const editWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        if (widget.enabled === false || !__.ui.widgetManager.getElementById(widget.id)) {
            return
        }
        __.ui.widgetManager.editWidget(widget.id, {stacked: true})
    }

    return (
        <WaCard appearance="outlined"
                onClick={handleRowClick}
                className={`lgs--card-hoverable ${draggable ? 'widget-ordering-row' : 'widget-ordering-child'} ${widget.fixed ? 'widget-row-fixed' : ''}${enabled ? '' : ' widget-row-disabled'}${widget.canActivateDisabled ? ' widget-row-restorable' : ''}${selected ? ' lgs--card-selected' : ''}`}
                data-id={draggable ? widget.id : undefined}
                data-widget-id={widget.id}
        >
            {draggable && <><WaIcon name="grip-dots-vertical" variant="solid" className="icon-widget"/>&nbsp;</>}
            <WaIcon name={instance.icon} variant="regular" className="icon-widget"/>
            <div id={widgetNameTooltipId} className="sortable-widget-info">
                {displayName}
            </div>
            <WidgetStabilityIcon stability={widget.stability}/>
            <div className="widget-ordering-actions">
                <WaTooltip for={widgetNameTooltipId} placement="top">{fullName}</WaTooltip>
                {widget.canHide && (
                    <div id={widgetVisibilityTooltipId}
                         className="widget-ordering-action"
                         onClick={event => event.stopPropagation()}
                    >
                        <WaTooltip placement="top" for={widgetVisibilityTooltipId}>
                            {enabled ? visibilityActionLabel : `${visibilityActionLabel} unavailable: ${disabledReason}`}
                        </WaTooltip>
                        <ToggleStateIcon
                            disabled={!enabled}
                            initial={widget.visible}
                            size="s"
                            appearance="plain"
                            buttonVariant="neutral"
                            aria-label={visibilityActionLabel}
                            onChange={toggleVisibility}
                        />
                    </div>
                )}
                <div id={widgetCenterTooltipId}
                     className="widget-ordering-action"
                     onClick={event => event.stopPropagation()}
                >
                    <WaTooltip placement="top" for={widgetCenterTooltipId}>
                        {enabled ? UI_ACTIONS.recenter.label : `${UI_ACTIONS.recenter.label} unavailable: ${disabledReason}`}
                    </WaTooltip>
                    <WaButton
                        size="s"
                        appearance="plain"
                        variant="neutral"
                        className="widget-ordering-action-button"
                        aria-label={UI_ACTIONS.recenter.label}
                        disabled={!enabled}
                        onClick={centerWidget}
                    >
                        <WaIcon {...UI_ACTIONS.recenter.icon}/>
                    </WaButton>
                </div>

                <div id={widgetEditTooltipId}
                     className="widget-ordering-action"
                     onClick={event => event.stopPropagation()}
                >
                    <WaTooltip placement="top" for={widgetEditTooltipId}>
                        {enabled ? UI_ACTIONS.edit.label : `${UI_ACTIONS.edit.label} unavailable: ${disabledReason}`}
                    </WaTooltip>
                    <WaButton
                        appearance="plain"
                        variant="brand"
                        className="widget-ordering-action-button"
                        aria-label={UI_ACTIONS.edit.label}
                        disabled={!enabled}
                        onClick={editWidget}
                        size="s"
                    >
                        <WaIcon {...UI_ACTIONS.edit.icon}/>
                    </WaButton>
                </div>

                {widget.canRemove && (
                    <div id={widgetRemoveTooltipId}
                         className="widget-ordering-action"
                         onClick={event => event.stopPropagation()}
                    >
                        <WaTooltip placement="top" for={widgetRemoveTooltipId}>
                            {enabled ? UI_ACTIONS.remove.label : `${UI_ACTIONS.remove.label} unavailable: ${disabledReason}`}
                        </WaTooltip>
                        <WaButton
                            appearance="plain"
                            variant="danger"
                            className="widget-ordering-action-button"
                            aria-label={UI_ACTIONS.remove.label}
                            disabled={!enabled}
                            onClick={removeWidget}
                            size="s"
                        >
                            <WaIcon {...UI_ACTIONS.remove.icon}/>
                        </WaButton>
                    </div>
                )}
            </div>
        </WaCard>
    )
}
