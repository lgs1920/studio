/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertDisplayMenu.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-18
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertGridControls} from '@Components/MainUI/widgets/ReplayExpertGridControls'
import {ReplayWidgetGuideDropdown} from '@Components/MainUI/widgets/ReplayWidgetGuideDropdown'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaButton, WaDivider, WaIcon, WaPopover} from '@awesome.me/webawesome/dist/react'
import './ReplayExpertDisplayMenu.css'

const DISPLAY_MENU_TRIGGER_ID = 'replay-expert-display-menu-trigger'

/** Render the compact Replay Expert menu for guides, grid visibility, grid size, and snapping. */
export const ReplayExpertDisplayMenu = () => (
    <div className="replay-expert-display-menu">
        <WaButton
            id={DISPLAY_MENU_TRIGGER_ID}
            className="replay-expert-display-menu__trigger"
            size="s"
            appearance="plain"
            aria-label={UI_ACTIONS.openReplayDisplayMenu.label}
        >
            <WaIcon {...UI_ACTIONS.openReplayDisplayMenu.icon} aria-hidden="true"/>
            {UI_ACTIONS.openReplayDisplayMenu.label}
            <WaIcon name="chevron-down" variant="regular" aria-hidden="true"/>
        </WaButton>
        <WaPopover
            className="replay-expert-display-menu__popover"
            for={DISPLAY_MENU_TRIGGER_ID}
            placement="bottom-end"
            distance={4}
            withoutArrow
            aria-label={UI_ACTIONS.openReplayDisplayMenu.label}
        >
            <div className="replay-expert-display-menu__content">
                <ReplayWidgetGuideDropdown mode="buttons"/>
                <WaDivider/>
                <ReplayExpertGridControls/>
            </div>
        </WaPopover>
    </div>
)
