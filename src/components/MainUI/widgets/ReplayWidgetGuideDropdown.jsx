/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayWidgetGuideDropdown.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    REPLAY_USER_MODE_BASIC,
    REPLAY_USER_MODE_EXPERT,
    resolveJourneyReplayUserMode,
} from '@Core/ui/replay/ReplayUserModeConstants'
import {nextReplayWidgetGuidePosition, setReplayWidgetGuidePlacement} from '@Core/ui/replay/ReplayWidgetGuideUtils'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaDropdown, WaDropdownItem, WaIcon} from '@awesome.me/webawesome/dist/react'
import {useSnapshot} from 'valtio'

/**
 * Add an alignment guide from the widget catalog or the Expert display menu.
 *
 * @param {{mode?: 'dropdown'|'submenu'}} [props]
 * @returns {JSX.Element|null}
 */
export const ReplayWidgetGuideDropdown = ({mode = 'dropdown'} = {}) => {
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useOptionalSnapshot(lgs.stores?.replay, {recordingSync: false, basicPreparationActive: false})
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {userMode: 'basic'})
    const userMode = resolveJourneyReplayUserMode({replay, settings: replaySettings})
    const canAddReplayGuide = video.editing === true
        && (
            (replay.basicPreparationActive === true && userMode === REPLAY_USER_MODE_BASIC)
            || (replay.basicPreparationActive !== true
                && replay.recordingSync === true
                && userMode === REPLAY_USER_MODE_EXPERT)
        )
    const canAddHorizontalGuide = nextReplayWidgetGuidePosition('horizontal', replay.alignmentGuides) !== null
    const canAddVerticalGuide = nextReplayWidgetGuidePosition('vertical', replay.alignmentGuides) !== null

    if (!canAddReplayGuide) {
        return null
    }

    /** Set the active placement orientation after a menu selection. */
    const setGuideOrientation = orientation => {
        if (orientation === 'horizontal' || orientation === 'vertical') {
            setReplayWidgetGuidePlacement(orientation)
        }
    }

    /** Handle selection from the Web Awesome dropdown menu. */
    const handleGuideOrientationSelection = event => {
        const orientation = event.detail?.item?.value
        setGuideOrientation(orientation)
    }

    const guideActions = [
        {
            orientation: 'horizontal',
            action: UI_ACTIONS.addHorizontalReplayWidgetGuide,
            available: canAddHorizontalGuide,
        },
        {
            orientation: 'vertical',
            action: UI_ACTIONS.addVerticalReplayWidgetGuide,
            available: canAddVerticalGuide,
        },
    ]

    if (mode === 'submenu') {
        return (
            <WaDropdown
                className="replay-guide-dropdown replay-display-menu__guide-submenu"
                size="s"
                placement="right-start"
                distance={4}
                onWaSelect={handleGuideOrientationSelection}
            >
                <WaButton
                    slot="trigger"
                    className="replay-display-menu__guide-trigger"
                    size="s"
                    appearance="plain"
                    aria-haspopup="menu"
                >
                    <WaIcon slot="start" {...UI_ACTIONS.addReplayWidgetGuide.icon} aria-hidden="true"/>
                    {UI_ACTIONS.addReplayWidgetGuide.label}
                    <WaIcon slot="end" name="chevron-right" variant="regular" aria-hidden="true"/>
                </WaButton>
                {guideActions.map(({orientation, action, available}) => (
                    <WaDropdownItem
                        key={orientation}
                        value={orientation}
                        disabled={!available}
                        data-popover="close"
                    >
                        <WaIcon slot="icon" {...action.icon} aria-hidden="true"/>
                        {action.label}
                    </WaDropdownItem>
                ))}
            </WaDropdown>
        )
    }

    const dropdown = (
        <WaDropdown
            className="replay-guide-dropdown"
            placement="right-start"
            distance={4}
            onWaSelect={handleGuideOrientationSelection}
        >
            <button
                type="button"
                slot="trigger"
                aria-haspopup="menu"
                className="widget-deck-entry widget-deck-item small replay-guide-menu-trigger"
                onMouseDown={event => event.stopPropagation()}
                onTouchStart={event => event.stopPropagation()}
            >
                <WaIcon {...UI_ACTIONS.addReplayWidgetGuide.icon}/>
                <span className="widget-name">{UI_ACTIONS.addReplayWidgetGuide.label}</span>
                <WaIcon name="chevron-right" variant="regular"/>
            </button>
            {guideActions.map(({orientation, action, available}) => (
                <WaDropdownItem key={orientation} value={orientation} disabled={!available}>
                    <WaIcon slot="icon" {...action.icon}/>
                    {action.label}
                </WaDropdownItem>
            ))}
        </WaDropdown>
    )

    return (
        <ul className="widget-group replay-guide-menu">
            <li className="replay-guide-menu-entry">{dropdown}</li>
        </ul>
    )
}
