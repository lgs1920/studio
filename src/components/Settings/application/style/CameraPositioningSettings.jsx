/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraPositioningSettings.jsx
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

import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaDivider, WaSwitch} from '@awesome.me/webawesome/dist/react'

/** Edit the shared map camera-positioning control visibility preference. */
export const CameraPositioningSettings = () => {
    const $ui = lgs.settings.ui
    const ui = useOptionalSnapshot($ui)
    const cameraPositioning = ui.cameraPositioning

    /** Persist the control visibility preference through the shared UI settings proxy. */
    const setVisibility = event => {
        $ui.cameraPositioning ??= {visible: true}
        $ui.cameraPositioning.visible = Boolean(event.currentTarget?.checked ?? event.target?.checked)
    }

    return (
        <>
            <span slot="summary">Camera positioning</span>
            <WaDivider/>
            <div className="wa-stack wa-gap-s">
                <WaSwitch
                    size="xs"
                    label-at-start
                    width-auto
                    checked={cameraPositioning?.visible !== false}
                    onChange={setVisibility}
                >
                    {UI_ACTIONS.showCameraPositioningControls.label}
                </WaSwitch>
            </div>
        </>
    )
}
