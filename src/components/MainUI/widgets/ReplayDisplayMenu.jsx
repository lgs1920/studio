/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayDisplayMenu.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {ReplayExpertGridControls} from '@Components/MainUI/widgets/ReplayExpertGridControls'
import {ReplayWidgetGuideDropdown} from '@Components/MainUI/widgets/ReplayWidgetGuideDropdown'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaIcon, WaPopover} from '@awesome.me/webawesome/dist/react'
import './ReplayDisplayMenu.css'

const DISPLAY_MENU_TRIGGER_ID = 'replay-display-menu-trigger'

/** Render the compact Replay menu for guides, grid visibility, grid size, snapping, and camera preview. */
export const ReplayDisplayMenu = ({placement = 'bottom-start'} = {}) => {
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {camPreviewVisible: true})
    const camPreviewVisible = replaySettings.camPreviewVisible !== false

    /** Toggle the Replay-only camera preview preference. */
    const toggleCamPreview = () => {
        lgs.settings.ui.replay ??= {}
        lgs.settings.ui.replay.camPreviewVisible = !camPreviewVisible
    }

    return (
        <div className="replay-display-menu">
            <WaButton
                id={DISPLAY_MENU_TRIGGER_ID}
                className="replay-display-menu__trigger"
                size="s"
                variant="brand"
                appearance="plain"
                aria-label={UI_ACTIONS.openReplayDisplayMenu.label}
            >
                <WaIcon slot="start" {...UI_ACTIONS.openReplayDisplayMenu.icon} aria-hidden="true"/>
                <span className="replay-display-menu__label">{UI_ACTIONS.openReplayDisplayMenu.label}</span>
                <WaIcon slot="end" name="chevron-down" variant="regular" aria-hidden="true"/>
            </WaButton>
            <WaPopover
                className="replay-display-menu__popover"
                for={DISPLAY_MENU_TRIGGER_ID}
                placement={placement}
                distance={4}
                withoutArrow
                aria-label={UI_ACTIONS.openReplayDisplayMenu.label}
            >
                <div className="replay-display-menu__content">
                    <ReplayWidgetGuideDropdown mode="submenu"/>
                    <ReplayExpertGridControls/>
                    <div className="replay-display-menu__option-row">
                        <WaButton
                            id="replay-cam-preview-toggle"
                            className="replay-display-menu__action"
                            size="s"
                            variant={camPreviewVisible ? 'brand' : 'neutral'}
                            appearance="plain"
                            aria-label={UI_ACTIONS.replayCamPreview.label}
                            aria-pressed={camPreviewVisible}
                            onClick={toggleCamPreview}
                        >
                            <WaIcon slot="start" {...UI_ACTIONS.replayCamPreview.icon} aria-hidden="true"/>
                            {UI_ACTIONS.replayCamPreview.label}
                        </WaButton>
                    </div>
                </div>
            </WaPopover>
        </div>
    )
}
