/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertBasicSections.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-14
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplayAppearanceSettings} from '@Components/MainUI/video/toolbox/BasicReplayAppearanceSettings'
import {BasicReplaySamplingSettings} from '@Components/MainUI/video/toolbox/BasicReplaySamplingSettings'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaButton, WaIcon, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {useSnapshot} from 'valtio'

const REPLAY_EXPERT_DRY_RUN_TOGGLE_ID = 'replay-expert-dry-run-toggle'

/** Render the icon-only Dry Run mode toggle for Expert video recording. */
export const ReplayExpertDryRunToggle = () => {
    const $video = lgs.stores.ui.video
    const video = useSnapshot($video)
    const action = video.dryRunSelection === true
        ? UI_ACTIONS.enableReplayRecording
        : UI_ACTIONS.enableReplayDryRun

    return (
        <>
            <WaButton
                id={REPLAY_EXPERT_DRY_RUN_TOGGLE_ID}
                className="replay-expert-dry-run-toggle"
                size="s"
                variant="brand"
                appearance="plain"
                aria-label={action.label}
                onClick={() => {
                    $video.dryRunSelection = video.dryRunSelection !== true
                }}
            >
                <WaIcon {...action.icon} aria-hidden="true"/>
            </WaButton>
            <WaTooltip for={REPLAY_EXPERT_DRY_RUN_TOGGLE_ID} placement="top">
                {action.label}
            </WaTooltip>
        </>
    )
}

/** Render Basic Replay's sampling preference inside the Expert workspace. */
export const ReplayExpertSamplingSettings = () => (
    <section className="replay-expert-basic-section" aria-label="Sampling">
        <BasicReplaySamplingSettings applyToActiveReplay={false} labelAtStart expandMenu/>
    </section>
)

/** Render Basic Replay's appearance controls inside the Expert workspace. */
export const ReplayExpertAppearanceSettings = () => (
    <section className="replay-expert-basic-section" aria-label="Basic Replay appearance">
        <h4>{'Basic Replay appearance'}</h4>
        <BasicReplayAppearanceSettings applyToActiveReplay={false}/>
    </section>
)
