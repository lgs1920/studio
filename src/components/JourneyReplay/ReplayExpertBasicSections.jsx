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
 * Last modified: 2026-12-17
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplayAppearanceSettings} from '@Components/MainUI/video/toolbox/BasicReplayAppearanceSettings'
import {BasicReplaySamplingSettings} from '@Components/MainUI/video/toolbox/BasicReplaySamplingSettings'
import {WaSwitch} from '@awesome.me/webawesome/dist/react'
import {useSnapshot} from 'valtio'

/** Render the temporary Dry Run switch for Expert video recording. */
export const ReplayExpertDryRunToggle = () => {
    const $video = lgs.stores.ui.video
    const video = useSnapshot($video)

    return (
        <WaSwitch
            className="replay-expert-dry-run-switch"
            size="xs"
            label-at-start
            width-auto
            checked={video.dryRunSelection === true}
            onChange={event => {
                $video.dryRunSelection = Boolean(event.currentTarget?.checked ?? event.target?.checked)
            }}
        >
            {'Dry Run'}
        </WaSwitch>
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
