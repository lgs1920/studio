/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudControlUnits.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    ELEVATION_UNITS, IMPERIAL, INTERNATIONAL, SPEED_UNITS, UnitUtils,
} from '@Utils/UnitUtils'

/** Resolve one cloud slider's display units, value scale, and converted bounds. */
export const resolveCloudControlUnits = (field, unitSystem = INTERNATIONAL) => {
    const activeUnitSystem = Number(unitSystem) === IMPERIAL ? IMPERIAL : INTERNATIONAL
    const usesElevation = field.unit === 'm'
    const usesSpeed = field.unit === 'm/s'
    const unit = usesElevation
        ? ELEVATION_UNITS[activeUnitSystem]
        : usesSpeed ? SPEED_UNITS[activeUnitSystem] : field.unit
    const unitScale = usesElevation || usesSpeed ? UnitUtils.convert(1).to(unit) : 1

    return {
        unit,
        valueScale: field.scale * unitScale,
        minimum: field.minimum * unitScale,
        maximum: field.maximum * unitScale,
        step: field.step * unitScale,
    }
}
