/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentContextMenu.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    applyCameraAdjustmentSettings,
    CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT,
    CAMERA_ADJUSTMENT_SIMULATION_EVENT,
} from '@Components/MainUI/CameraAdjustmentSettings'
import {WidgetContextMenuItems} from '@Components/MainUI/widgets/WidgetContextMenu'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaButton, WaIcon, WaSwitch, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {useEffect, useState} from 'react'
import {useSnapshot} from 'valtio'

/** Fixed Replay yaw presets in the preview's 3-by-3 compass layout. */
const CAMERA_CONTEXT_MENU_CELLS = [
    [
        {angle: -45, action: UI_ACTIONS.droneYawMinus45, id: 'drone-yaw-minus-45', tooltipPlacement: 'top'},
        {angle: 0, action: UI_ACTIONS.droneYawZero, id: 'drone-yaw-zero', tooltipPlacement: 'top'},
        {angle: 45, action: UI_ACTIONS.droneYawPlus45, id: 'drone-yaw-plus-45', tooltipPlacement: 'top'},
    ],
    [
        {angle: -90, action: UI_ACTIONS.droneYawMinus90, id: 'drone-yaw-minus-90', tooltipPlacement: 'left'},
        {action: UI_ACTIONS.droneRouteSimulation, id: 'drone-yaw-simulate', tooltipPlacement: 'top'},
        {angle: 90, action: UI_ACTIONS.droneYawPlus90, id: 'drone-yaw-plus-90', tooltipPlacement: 'right'},
    ],
    [
        {angle: -135, action: UI_ACTIONS.droneYawMinus135, id: 'drone-yaw-minus-135', tooltipPlacement: 'bottom'},
        {angle: 180, action: UI_ACTIONS.droneYaw180, id: 'drone-yaw-180', tooltipPlacement: 'bottom'},
        {angle: 135, action: UI_ACTIONS.droneYawPlus135, id: 'drone-yaw-plus-135', tooltipPlacement: 'bottom'},
    ],
]

/**
 * Render one compact, accessible yaw preset button.
 *
 * @param {Object} props - Button properties.
 * @param {Object} props.preset - Camera angle, catalog action, and target ID.
 * @param {Function} props.onSelect - Selects the preset camera angle.
 * @returns {JSX.Element} Button and its grid cell.
 */
const CameraYawPresetButton = ({preset, onSelect}) => {
    /**
     * Select this button's fixed camera angle.
     *
     * @returns {void}
     */
    const handleClick = () => onSelect(preset.angle)

    return (
        <div className="camera-adjustment-yaw-cell">
            <WaButton
                id={preset.id}
                className="camera-adjustment-yaw-button square-button small"
                size="s"
                aria-label={preset.action.label}
                appearance="outlined"
                variant="neutral"
                onClick={handleClick}
            >
                <WaIcon {...preset.action.icon}/>
            </WaButton>
        </div>
    )
}

/**
 * Render preset tooltips outside the list's grid layout.
 *
 * @param {Object} preset - Angle preset or route preview action.
 * @returns {JSX.Element} Tooltip associated with a preset button.
 */
const renderCameraPresetTooltip = preset => {
    const label = typeof preset.angle === 'number'
        ? `${preset.angle > 0 ? '+' : ''}${preset.angle}°`
        : preset.action.label

    return (
        <WaTooltip
            className="wa-theme-lgs1920-on-map"
            key={`${preset.id}-tooltip`}
            for={preset.id}
            placement={preset.tooltipPlacement}
        >
            {label}
        </WaTooltip>
    )
}

/**
 * Render Replay camera controls that can share a widget context menu.
 *
 * @param {Object} props - Context menu properties.
 * @param {string} props.targetId - Preview widget that opened the menu.
 * @returns {JSX.Element} Camera controls as context menu items.
 */
export const CameraAdjustmentContextMenuControls = ({targetId}) => {
    const [droneExpanded, setDroneExpanded] = useState(true)

    useEffect(() => {
        const handleDroneSizeMode = event => {
            const detail = event.detail
            if (detail?.targetId === targetId && detail.action === 'state') {
                setDroneExpanded(detail.mode !== 'real')
            }
        }

        window.addEventListener(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, handleDroneSizeMode)
        window.dispatchEvent(new CustomEvent(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, {
            detail: {action: 'get', targetId},
        }))

        return () => window.removeEventListener(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, handleDroneSizeMode)
    }, [targetId])

    /**
     * Persist the selected yaw through the Replay camera adjustment flow.
     *
     * @param {number} angle - Fixed Replay camera angle in degrees.
     * @returns {void}
     */
    const handleSelectAngle = angle => {
        applyCameraAdjustmentSettings({cameraAngle: angle})
        __.ui.contextMenu.hide()
    }

    /**
     * Start the preview route animation without changing saved Replay settings.
     *
     * @returns {void}
     */
    const handleSimulateRoute = () => {
        window.dispatchEvent(new CustomEvent(CAMERA_ADJUSTMENT_SIMULATION_EVENT, {
            detail: {targetId},
        }))
        __.ui.contextMenu.hide()
    }

    /**
     * Match the preview drone size to the switch's selected value.
     *
     * @param {Event} event - Web Awesome switch change event.
     * @returns {void}
     */
    const handleDroneExpandedChange = event => {
        const expanded = event.target.checked
        setDroneExpanded(expanded)
        window.dispatchEvent(new CustomEvent(CAMERA_ADJUSTMENT_DRONE_SIZE_EVENT, {
            detail: {action: 'set', mode: expanded ? 'enlarged' : 'real', targetId},
        }))
    }

    /**
     * Render one angle button or the route simulation action.
     *
     * @param {Object} preset - Angle preset or route simulation action to render.
     * @returns {JSX.Element} The matching context menu button cell.
     */
    const renderPresetCell = preset => {
        if (typeof preset.angle === 'number') {
            return <CameraYawPresetButton key={preset.id} preset={preset} onSelect={handleSelectAngle}/>
        }

        return (
            <div key={preset.id} className="camera-adjustment-yaw-cell">
                <WaButton
                    id={preset.id}
                    className="camera-adjustment-yaw-button square-button small"
                    size="s"
                    aria-label={preset.action.label}
                    appearance="outlined"
                    variant="neutral"
                    onClick={handleSimulateRoute}
                >
                    <WaIcon {...preset.action.icon}/>
                </WaButton>
            </div>
        )
    }

    return (
        <>
            <li className="camera-adjustment-yaw-grid">
                {CAMERA_CONTEXT_MENU_CELLS.flat().map(renderPresetCell)}
            </li>
            <li className="camera-adjustment-drone-size-cell">
                <WaSwitch
                    className="camera-adjustment-drone-size-switch"
                    label-at-start
                    width-auto
                    size="xs"
                    checked={droneExpanded}
                    onChange={handleDroneExpandedChange}
                >
                    {UI_ACTIONS.enlargeDronePreview.label}
                </WaSwitch>
            </li>
        </>
    )
}

/**
 * Render the standalone on-map context menu for Replay camera controls.
 *
 * @param {Object} props - Context menu properties.
 * @param {string} props.targetId - Preview widget that opened the menu.
 * @param {React.RefObject} props.menuRef - Ref for context menu positioning.
 * @returns {JSX.Element} Compact yaw preset grid.
 */
export const CameraAdjustmentContextMenu = ({menuRef, targetId}) => {
    const toolbars = useSnapshot(lgs.settings.ui.toolbars)

    return (
        <div
            className="lgs-context-menu widget-context-menu poi-on-map-menu lgs-card wa-theme-lgs1920-on-map drone-camera-context-menu"
            ref={menuRef}
            style={{'--lgs-on-map-ui-opacity': toolbars.opacity}}
        >
            <ul aria-label="Replay camera and widget controls">
                <CameraAdjustmentContextMenuControls targetId={targetId}/>
                <WidgetContextMenuItems targetId={targetId}/>
            </ul>
            {CAMERA_CONTEXT_MENU_CELLS.flat().map(renderCameraPresetTooltip)}
        </div>
    )
}
