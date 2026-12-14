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
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplayAppearanceSettings} from '@Components/MainUI/video/toolbox/BasicReplayAppearanceSettings'
import {BasicReplaySamplingSettings} from '@Components/MainUI/video/toolbox/BasicReplaySamplingSettings'
import {
    getBasicReplaySettings,
    normalizeBasicReplayEndFocus,
    writeBasicReplaySettings,
} from '@Core/ui/replay/ReplayModeSettings'
import {currentReplayJourney} from '@Core/ui/replay/ReplayUserModeConstants'
import {
    resolveBasicReplaySettings,
    syncJourneyBasicReplayEndFocus,
} from '@Core/ui/replay/ReplayUserModes'
import {WaNumberInput, WaSwitch} from '@awesome.me/webawesome/dist/react'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {useSnapshot} from 'valtio'

/** Resolve the Basic Replay end-focus settings for the selected Journey. */
const resolveEndFocusSettings = ({settings, journey}) => normalizeBasicReplayEndFocus(
    resolveBasicReplaySettings({
        user: getBasicReplaySettings(settings),
        journey: getBasicReplaySettings(journey?.replay),
    }).endFocus,
)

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
    <section className="replay-expert-basic-section" aria-label="Replay Sampling">
        <BasicReplaySamplingSettings applyToActiveReplay={false} labelAtStart label="Replay Sampling"/>
    </section>
)

/** Render Basic Replay's appearance controls inside the Expert workspace. */
export const ReplayExpertAppearanceSettings = () => (
    <section className="replay-expert-basic-section" aria-label="Basic Replay appearance">
        <h4>{'Basic Replay appearance'}</h4>
        <BasicReplayAppearanceSettings applyToActiveReplay={false}/>
    </section>
)

/** Render and persist Basic Replay's optional trace end-focus settings. */
export const ReplayExpertEndFocusSettings = () => {
    const $settings = lgs.settings.ui.replay
    const settings = useSnapshot($settings)
    const main = useOptionalSnapshot(lgs.stores.main)
    const journey = main?.theJourney ?? currentReplayJourney()
    const endFocus = resolveEndFocusSettings({settings, journey})

    /** Save the Basic preference and current Journey without changing Expert playback. */
    const updateEndFocus = updates => {
        const currentJourney = currentReplayJourney()
        const userSettings = getBasicReplaySettings(lgs.settings.ui.replay) ?? {}
        const currentSettings = resolveEndFocusSettings({
            settings: lgs.settings.ui.replay,
            journey: currentJourney,
        })
        const nextEndFocus = normalizeBasicReplayEndFocus({...currentSettings, ...updates})
        lgs.settings.ui.replay = writeBasicReplaySettings(lgs.settings.ui.replay, {
            ...userSettings,
            endFocus: nextEndFocus,
        })
        syncJourneyBasicReplayEndFocus(nextEndFocus, currentJourney)
    }

    return (
        <section className="replay-expert-basic-section replay-expert-basic-end-focus" aria-label="Basic Replay end focus">
            <h4>{'Basic Replay end focus'}</h4>
            <WaSwitch
                size="xs"
                label-at-start
                width-auto
                checked={endFocus.enabled}
                onChange={event => updateEndFocus({
                    enabled: Boolean(event.currentTarget?.checked ?? event.target?.checked),
                })}
            >
                {'End Focus'}
            </WaSwitch>
            {endFocus.enabled && (
                <WaNumberInput
                    className="replay-expert-basic-end-focus__duration half-width"
                    label="Duration (s)"
                    size="s"
                    appearance="filled"
                    min={1}
                    max={5}
                    step={1}
                    value={endFocus.duration}
                    label-at-start
                    onInput={event => {
                        const value = event.currentTarget?.value ?? event.target?.value
                        if (`${value ?? ''}`.trim() !== '') {
                            updateEndFocus({duration: value})
                        }
                    }}
                />
            )}
        </section>
    )
}
