/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetGridSizeInput.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    MAX_WIDGET_GRID_SIZE,
    MIN_WIDGET_GRID_SIZE,
    WIDGET_GRID_SIZE_STEP,
} from '@Core/ui/widget-manager/widgetGridUtils'
import {WaNumberInput} from '@awesome.me/webawesome/dist/react'

/** Render the shared grid-size control used by the widget panel and Replay Expert toolbar. */
export const WidgetGridSizeInput = ({
    value,
    onInput,
    className = 'widget-grid-size-input',
    labelAtStart = false,
}) => (
    <WaNumberInput
        className={className}
        size="s"
        appearance="filled"
        aria-label={labelAtStart ? undefined : 'Grid size'}
        label={labelAtStart ? 'Grid size' : undefined}
        label-at-start={labelAtStart}
        min={MIN_WIDGET_GRID_SIZE}
        max={MAX_WIDGET_GRID_SIZE}
        step={WIDGET_GRID_SIZE_STEP}
        value={`${value}`}
        onInput={onInput}
    >
        <span slot="end">px</span>
    </WaNumberInput>
)
