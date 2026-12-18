/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertGridControls.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {DEFAULT_WIDGET_GRID_SETTINGS, getWidgetGridSettings, normalizeWidgetGridSize} from '@Core/ui/widget-manager/widgetGridUtils'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {WidgetGridSizeInput} from '@Components/MainUI/widgets/WidgetGridSizeInput'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaIcon, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {useMemo} from 'react'

const GRID_TOGGLE_ID = 'replay-expert-grid-toggle'
const GRID_SNAP_TOGGLE_ID = 'replay-expert-grid-snap-toggle'
const GRID_SIZE_SETTINGS_ID = 'replay-expert-grid-size-settings'

/** Ensure settings created from older profiles include every grid preference. */
const ensureGridSettings = () => {
    lgs.settings.ui.widgets ??= {}
    lgs.settings.ui.widgets.grid ??= {...DEFAULT_WIDGET_GRID_SETTINGS}
    lgs.settings.ui.widgets.grid.enabled ??= DEFAULT_WIDGET_GRID_SETTINGS.enabled
    lgs.settings.ui.widgets.grid.size ??= DEFAULT_WIDGET_GRID_SETTINGS.size
    lgs.settings.ui.widgets.grid.snap ??= DEFAULT_WIDGET_GRID_SETTINGS.snap
    return lgs.settings.ui.widgets.grid
}

/** Render compact grid visibility, size, and snapping controls inside the display menu. */
export const ReplayExpertGridControls = () => {
    const gridSnapshot = useOptionalSnapshot(lgs.settings?.ui?.widgets?.grid, DEFAULT_WIDGET_GRID_SETTINGS)
    const grid = useMemo(
        () => getWidgetGridSettings(gridSnapshot),
        [gridSnapshot.enabled, gridSnapshot.size, gridSnapshot.snap],
    )

    /** Apply a partial update to the shared widget-grid preferences. */
    const updateGridSettings = updates => {
        Object.assign(ensureGridSettings(), updates)
    }

    /** Normalize and save a size entered through the grid menu. */
    const updateGridSize = event => {
        updateGridSettings({size: normalizeWidgetGridSize(event.target.value, grid.size)})
    }

    const gridAction = grid.enabled ? UI_ACTIONS.hideWidgetGrid : UI_ACTIONS.showWidgetGrid
    const snapEnabled = grid.enabled && grid.snap
    const snapAction = snapEnabled ? UI_ACTIONS.disableWidgetGridSnap : UI_ACTIONS.enableWidgetGridSnap

    return (
        <div className="replay-expert-display-menu__grid-controls">
            <div className="replay-expert-display-menu__option-row" role="group" aria-label="Grid">
                <span className="replay-expert-display-menu__option-label">Grid</span>
                <WaTooltip for={GRID_TOGGLE_ID} placement="bottom">{gridAction.label}</WaTooltip>
                <WaButton
                    id={GRID_TOGGLE_ID}
                    className="replay-expert-display-menu__action"
                    size="xs"
                    variant={grid.enabled ? 'brand' : 'neutral'}
                    appearance="plain"
                    aria-label={gridAction.label}
                    aria-pressed={grid.enabled}
                    aria-expanded={grid.enabled}
                    aria-controls={grid.enabled ? GRID_SIZE_SETTINGS_ID : undefined}
                    onClick={() => updateGridSettings({enabled: !grid.enabled, snap: false})}
                >
                    <WaIcon {...gridAction.icon} aria-hidden="true"/>
                </WaButton>
            </div>
            {grid.enabled && (
                <div
                    id={GRID_SIZE_SETTINGS_ID}
                    className="replay-expert-display-menu__grid-size"
                    role="group"
                    aria-label="Grid size settings"
                >
                    <WidgetGridSizeInput
                        className="replay-expert-display-menu__grid-size-input"
                        value={grid.size}
                        labelAtStart
                        onInput={updateGridSize}
                    />
                </div>
            )}
            <div className="replay-expert-display-menu__option-row" role="group" aria-label="Snapping">
                <span className="replay-expert-display-menu__option-label">Snapping</span>
                <WaTooltip for={GRID_SNAP_TOGGLE_ID} placement="bottom">{snapAction.label}</WaTooltip>
                <WaButton
                    id={GRID_SNAP_TOGGLE_ID}
                    className="replay-expert-display-menu__action"
                    size="xs"
                    variant={snapEnabled ? 'brand' : 'neutral'}
                    appearance="plain"
                    disabled={!grid.enabled}
                    aria-label={snapAction.label}
                    aria-pressed={snapEnabled}
                    onClick={() => updateGridSettings({snap: !grid.snap})}
                >
                    <WaIcon {...snapAction.icon} aria-hidden="true"/>
                </WaButton>
            </div>
        </div>
    )
}
