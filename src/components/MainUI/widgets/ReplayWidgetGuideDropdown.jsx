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
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {REPLAY_USER_MODE_EXPERT, resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {nextReplayWidgetGuidePosition, setReplayWidgetGuidePlacement} from '@Core/ui/replay/ReplayWidgetGuideUtils'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {WaButton, WaDropdown, WaDropdownItem, WaIcon} from '@awesome.me/webawesome/dist/react'
import {useSnapshot} from 'valtio'

/**
 * Add an alignment guide from either the widget catalog or the Expert editor toolbar.
 *
 * @param {{toolbar?: boolean}} props
 * @returns {JSX.Element|null}
 */
export const ReplayWidgetGuideDropdown = ({toolbar = false}) => {
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useOptionalSnapshot(lgs.stores?.replay, {recordingSync: false, basicPreparationActive: false})
    const replaySettings = useOptionalSnapshot(lgs.settings?.ui?.replay, {userMode: 'basic'})
    const canAddReplayGuide = video.editing === true
        && replay.recordingSync === true
        && replay.basicPreparationActive !== true
        && resolveJourneyReplayUserMode({replay, settings: replaySettings}) === REPLAY_USER_MODE_EXPERT
    const canAddHorizontalGuide = nextReplayWidgetGuidePosition('horizontal', replay.alignmentGuides) !== null
    const canAddVerticalGuide = nextReplayWidgetGuidePosition('vertical', replay.alignmentGuides) !== null

    if (!canAddReplayGuide) {
        return null
    }

    const handleGuideOrientationSelection = event => {
        const orientation = event.detail?.item?.value
        if (orientation === 'horizontal' || orientation === 'vertical') {
            setReplayWidgetGuidePlacement(orientation)
        }
    }

    const dropdown = (
        <WaDropdown
            className={`replay-guide-dropdown${toolbar ? ' replay-guide-dropdown--toolbar' : ''}`}
            size={toolbar ? 's' : undefined}
            placement={toolbar ? 'bottom-end' : 'right-start'}
            distance={4}
            onWaSelect={handleGuideOrientationSelection}
        >
            {toolbar ? (
                <WaButton slot="trigger" size="s" appearance="plain" aria-haspopup="menu">
                    <WaIcon slot="start" {...UI_ACTIONS.addReplayWidgetGuide.icon} aria-hidden="true"/>
                    {UI_ACTIONS.addReplayWidgetGuide.label}
                    <WaIcon slot="end" name="chevron-down" variant="regular" aria-hidden="true"/>
                </WaButton>
            ) : (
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
            )}
            <WaDropdownItem value="horizontal" disabled={!canAddHorizontalGuide}>
                <WaIcon slot="icon" name="grip-lines" variant="regular"/>
                Horizontal
            </WaDropdownItem>
            <WaDropdownItem value="vertical" disabled={!canAddVerticalGuide}>
                <WaIcon slot="icon" name="grip-lines-vertical" variant="regular"/>
                Vertical
            </WaDropdownItem>
        </WaDropdown>
    )

    return toolbar ? dropdown : (
        <ul className="widget-group replay-guide-menu">
            <li className="replay-guide-menu-entry">{dropdown}</li>
        </ul>
    )
}
