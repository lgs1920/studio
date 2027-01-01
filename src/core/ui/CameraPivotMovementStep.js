/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraPivotMovementStep.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

/**
 * Resolve the requested pixel step, giving Ctrl precision precedence over Shift.
 * @param {{ctrlKey?: boolean, shiftKey?: boolean}} [event] - Modifier state for a button activation.
 * @returns {number} Requested canvas-pixel step.
 */
export const cameraPivotMovementStep = ({ctrlKey = false, shiftKey = false} = {}) =>
    ctrlKey ? 1 : shiftKey ? 50 : 10
