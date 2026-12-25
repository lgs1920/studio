/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: DrawerExpertReplay.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {JourneyReplayDrawer} from '@Components/JourneyReplay/JourneyReplayDrawer'
import WaDrawer from '@Components/WaDrawerNonModal'
import {UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaIcon} from '@awesome.me/webawesome/dist/react'
import './DrawerExpertReplay.css'

/** Keep the mounted Expert drawer open until its editor unmounts it. */
const preventExpertDrawerHide = event => {
    if (event.target === event.currentTarget) {
        event.preventDefault()
    }
}

/**
 * Render Replay Expert settings in the configured side of the Expert editor.
 * Keep the drawer open while mounted; the editor closes it by unmounting this component.
 *
 * @param {Object} props - Expert Replay panel presentation options.
 * @param {'start'|'end'} props.panelSlot - Split-panel slot used by the settings panel.
 * @param {HTMLElement|null} [props.advancedCameraActionPortalTarget=null] - Header target for the advanced camera action.
 * @returns {JSX.Element} Replay Expert settings panel.
 */
export const DrawerExpertReplay = ({
    panelSlot,
    advancedCameraActionPortalTarget = null,
}) => (
    <WaDrawer
        slot={panelSlot}
        className="replay-expert-editor__left-panel drawer-expert-replay wa-theme-lgs1920"
        open
        label="Replay Expert"
        lightDismiss={false}
        placement={panelSlot}
        onWaHide={preventExpertDrawerHide}
    >
        <span slot="label" className="drawer-expert-replay__title">
            <WaIcon {...UI_ICONS.droneExpert} aria-hidden="true"/>
            {'Replay Expert'}
        </span>
        <JourneyReplayDrawer
            embedded
            embeddedPanel="expert"
            advancedCameraActionPortalTarget={advancedCameraActionPortalTarget}
        />
    </WaDrawer>
)
