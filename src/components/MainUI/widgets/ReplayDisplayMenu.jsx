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
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {ReplayExpertGridControls} from '@Components/MainUI/widgets/ReplayExpertGridControls'
import {ReplayWidgetGuideDropdown} from '@Components/MainUI/widgets/ReplayWidgetGuideDropdown'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaIcon, WaPopover} from '@awesome.me/webawesome/dist/react'
import './ReplayDisplayMenu.css'

const DISPLAY_MENU_TRIGGER_ID = 'replay-display-menu-trigger'

/**
 * Render the compact Replay menu for guides, grid visibility, snapping, CamBall, and drone preview.
 * @param {Object} props - Menu placement and mode-specific visibility options.
 * @param {string} [props.placement='bottom-start'] - Popover placement relative to its trigger.
 * @param {boolean} [props.showCamPreview=true] - Whether to show the drone-preview control.
 * @returns {JSX.Element} Replay display menu.
 */
export const ReplayDisplayMenu = ({placement = 'bottom-start', showCamPreview = true} = {}) => {
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {})
    const replay = useOptionalSnapshot(lgs.stores?.replay, {})
    const replayUserMode = resolveJourneyReplayUserMode({settings: replaySettings, replay})
    const camBallVisibility = replaySettings.camBallVisibility?.[replayUserMode] !== false
    const cameraPositioningVisible = replaySettings.cameraPositioningVisibility?.[replayUserMode] !== false
    const camPreviewVisible = replaySettings.camPreviewVisible !== false

    /** Toggle the CamBall visibility preference for the active Replay mode. */
    const toggleCamBall = () => {
        lgs.settings.ui.replay ??= {}
        lgs.settings.ui.replay.camBallVisibility ??= {}
        lgs.settings.ui.replay.camBallVisibility[replayUserMode] =
            lgs.settings.ui.replay.camBallVisibility[replayUserMode] === false
    }

    /** Toggle the Replay pivot-positioning pad for the active preparation mode. */
    const toggleCameraPositioning = () => {
        lgs.settings.ui.replay ??= {}
        lgs.settings.ui.replay.cameraPositioningVisibility ??= {}
        lgs.settings.ui.replay.cameraPositioningVisibility[replayUserMode] = !cameraPositioningVisible
    }

    /** Toggle the Replay-only camera preview preference. */
    const toggleCamPreview = () => {
        lgs.settings.ui.replay ??= {}
        lgs.settings.ui.replay.camPreviewVisible = lgs.settings.ui.replay.camPreviewVisible === false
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
                <WaIcon
                    slot="end"
                    name={placement === 'top-start' ? 'chevron-up' : 'chevron-down'}
                    variant="regular"
                    aria-hidden="true"
                />
            </WaButton>
            <WaPopover
                className="replay-display-menu__popover"
                for={DISPLAY_MENU_TRIGGER_ID}
                placement={placement}
                distance={0}
                withoutArrow
                aria-label={UI_ACTIONS.openReplayDisplayMenu.label}
            >
                <div className="replay-display-menu__content">
                    <ReplayWidgetGuideDropdown mode="submenu"/>
                    <ReplayExpertGridControls/>
                    <div className="replay-display-menu__option-row">
                        <WaButton
                            id="replay-cam-ball-toggle"
                            className="replay-display-menu__action"
                            size="s"
                            variant={camBallVisibility ? 'brand' : 'neutral'}
                            appearance="plain"
                            aria-label={UI_ACTIONS.replayCamBall.label}
                            aria-pressed={camBallVisibility}
                            onClick={toggleCamBall}
                        >
                            <WaIcon
                                key={camBallVisibility ? 'cam-ball-visible' : 'cam-ball-hidden'}
                                slot="start"
                                {...(camBallVisibility
                                    ? UI_ACTIONS.replayCamBall.iconWhenVisible
                                    : UI_ACTIONS.replayCamBall.icon)}
                                aria-hidden="true"
                            />
                            {UI_ACTIONS.replayCamBall.label}
                        </WaButton>
                    </div>
                    <div className="replay-display-menu__option-row">
                        <WaButton
                            id="replay-camera-positioning-toggle"
                            className="replay-display-menu__action"
                            size="s"
                            variant={cameraPositioningVisible ? 'brand' : 'neutral'}
                            appearance="plain"
                            aria-label={UI_ACTIONS.replayCameraPositioning.label}
                            aria-pressed={cameraPositioningVisible}
                            onClick={toggleCameraPositioning}
                        >
                            <WaIcon
                                key={cameraPositioningVisible ? 'camera-positioning-visible' : 'camera-positioning-hidden'}
                                slot="start"
                                {...(cameraPositioningVisible
                                    ? UI_ACTIONS.replayCameraPositioning.iconWhenVisible
                                    : UI_ACTIONS.replayCameraPositioning.icon)}
                                aria-hidden="true"
                            />
                            {UI_ACTIONS.replayCameraPositioning.label}
                        </WaButton>
                    </div>
                    {showCamPreview && (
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
                                <WaIcon
                                    key={camPreviewVisible ? 'cam-preview-visible' : 'cam-preview-hidden'}
                                    slot="start"
                                    {...(camPreviewVisible
                                        ? UI_ACTIONS.replayCamPreview.iconWhenVisible
                                        : UI_ACTIONS.replayCamPreview.icon)}
                                    aria-hidden="true"
                                />
                                {UI_ACTIONS.replayCamPreview.label}
                            </WaButton>
                        </div>
                    )}
                </div>
            </WaPopover>
        </div>
    )
}
