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
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { ToggleStateIcon }                    from '@Components/ToggleStateIcon'
import { EDIT_WIDGET_ICON }                   from '@Core/constants'
import { UI_ACTIONS }                          from '@Core/ui/metadata/uiActionCatalog'
import { WaButton, WaCard, WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import { useId, useMemo }                      from 'react'
import { useSnapshot }    from 'valtio'

/**
 * Render a sortable widget row with management actions.
 * @param {Object} props - Component properties.
 * @param {Object} props.widget - Widget data object.
 * @param {boolean} [props.draggable=true] - Whether the row can be reordered.
 * @returns {JSX.Element}
 */
export const SortableWidgetRow = ({widget, draggable = true}) => {
    /** @type {string} Extract widget base type from id */
    const widgetType = widget.id.split('#')[0]
    const widgetNameTooltipId = `sortable-widget-name-${useId()}`
    const widgetVisibilityTooltipId = `sortable-widget-visibility-${useId()}`
    const visibilityActionLabel = widget.visible ? 'Hide widget' : 'Show widget'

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
        __.ui.widgetManager.toggleWidgetVisibility(widget.id, nextVisible)
    }

    /**
     * Updates global UI state and forces Moveable refresh.
     * @param {string} id - Widget identifier.
     */
    const selectWidget = (id) => {
        lgs.stores.ui.widget.selected = id

        // Ensure Moveable updates after DOM cycle
        setTimeout(() => {
            const _moveable = __.ui.widgetManager.getMoveable(id)
            if (_moveable?.current) {
                _moveable.current.updateRect()
            }
        }, 0)
    }

    const centerWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()

        const element = __.ui.widgetManager.getElementById(widget.id)
        if (!element) {
            return
        }

        __.ui.widgetManager.toCenter(element, lgs.gutter.xs ?? 0)
    }

    const removeWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        await __.ui.widgetManager.removeWidget(widget.id)
    }

    const editWidget = async (event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        __.ui.widgetManager.editWidget(widget.id, {stacked: true})
    }

    return (
        <WaCard appearance="outlined"
                onClick={() => selectWidget(widget.id)}
                className={`lgs--card-hoverable ${draggable ? 'widget-ordering-row' : 'widget-ordering-child'} ${widget.fixed ? 'widget-row-fixed' : ''}`}
                data-id={draggable ? widget.id : undefined}
        >
            {draggable && <><WaIcon name="grip-dots-vertical" variant="solid" className="icon-widget"/>&nbsp;</>}
            <WaIcon name={instance.icon} variant="regular" className="icon-widget"/>
            <div id={widgetNameTooltipId} className="sortable-widget-info">
                {displayName}
            </div>
            <div className="widget-ordering-actions">
                <WaTooltip for={widgetNameTooltipId} placement="top">{fullName}</WaTooltip>
                {widget.canHide && (
                    <div onClick={event => event.stopPropagation()}>
                        <WaTooltip placement="top" for={widgetVisibilityTooltipId}>{visibilityActionLabel}</WaTooltip>
                        <ToggleStateIcon
                            id={widgetVisibilityTooltipId}
                            initial={widget.visible}
                            size="s"
                            appearance="plain"
                            buttonVariant="neutral"
                            aria-label={visibilityActionLabel}
                            onChange={toggleVisibility}
                        />
                    </div>
                )}
                <WaTooltip placement="top" for={`center-widget-${widget.id}`}>{UI_ACTIONS.recenter.label}</WaTooltip>
                <WaButton
                    id={`center-widget-${widget.id}`}
                    size="s"
                    appearance="plain"
                    variant="neutral"
                    className="widget-ordering-action-button"
                    aria-label={UI_ACTIONS.recenter.label}
                    disabled={!__.ui.widgetManager.getElementById(widget.id)}
                    onClick={centerWidget}
                >
                    <WaIcon {...UI_ACTIONS.recenter.icon}/>
                </WaButton>

                <WaTooltip placement="top" for={`edit-widget-${widget.id}`}>{'Edit'}</WaTooltip>
                <WaButton
                    id={`edit-widget-${widget.id}`}
                    appearance="plain"
                    variant="brand"
                    className="widget-ordering-action-button"
                    aria-label="Edit"
                    onClick={editWidget}
                    size="s"
                >
                    <WaIcon name={EDIT_WIDGET_ICON} variant="regular"/>
                </WaButton>

                {widget.canRemove && (
                    <>
                        <WaTooltip placement="top" for={`remove-widget-${widget.id}`}>{UI_ACTIONS.remove.label}</WaTooltip>
                        <WaButton
                            id={`remove-widget-${widget.id}`}
                            appearance="plain"
                            variant="danger"
                            className="widget-ordering-action-button"
                            aria-label={UI_ACTIONS.remove.label}
                            onClick={removeWidget}
                            size="s"
                        >
                            <WaIcon {...UI_ACTIONS.remove.icon}/>
                        </WaButton>
                    </>
                )}
            </div>
        </WaCard>
    )
}
