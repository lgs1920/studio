/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: BasicReplaySamplingSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-10-23
 * Last modified: 2026-12-14
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaIcon, WaOption, WaSelect, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {DEFAULT_REPLAY_SAMPLE_COUNT, getBasicReplaySettings, REPLAY_SAMPLE_OPTIONS, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'
import {currentReplayJourney} from '@Core/ui/replay/ReplayUserModeConstants'
import {resolveBasicReplaySettings, syncJourneyBasicReplaySampling} from '@Core/ui/replay/ReplayUserModes'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {useSnapshot} from 'valtio'

/** Render Basic Replay's themed route-sampling selector and persist its choice. */
export const BasicReplaySamplingSettings = () => {
    const settings = useSnapshot(lgs.settings.ui.replay)
    const main = useOptionalSnapshot(lgs.stores.main)
    const journey = main?.theJourney ?? currentReplayJourney()
    const selection = resolveBasicReplaySettings({
        user: getBasicReplaySettings(settings),
        journey: getBasicReplaySettings(journey?.replay),
    })
    const selectedOptionValue = selection.sampleIntervalSeconds === null
        ? String(selection.sampleCount)
        : `interval-${selection.sampleIntervalSeconds}`
    const selectedOption = REPLAY_SAMPLE_OPTIONS.find(option => option.value === selectedOptionValue)
        ?? REPLAY_SAMPLE_OPTIONS.find(option => option.value === String(DEFAULT_REPLAY_SAMPLE_COUNT))

    /** Save the global preference and Journey override before refreshing the active Replay. */
    const changeSampling = event => {
        const nextOption = REPLAY_SAMPLE_OPTIONS.find(option => option.value === event.currentTarget.value)
            ?? REPLAY_SAMPLE_OPTIONS.find(option => option.value === String(DEFAULT_REPLAY_SAMPLE_COUNT))
        const sampling = {
            sampleCount: nextOption.sampleCount,
            sampleIntervalSeconds: nextOption.sampleIntervalSeconds,
        }
        const basic = getBasicReplaySettings(lgs.settings.ui.replay) ?? {}
        const nextBasic = Object.assign({}, basic, sampling)
        lgs.settings.ui.replay = writeBasicReplaySettings(lgs.settings.ui.replay, nextBasic)
        syncJourneyBasicReplaySampling(sampling)
        __.ui.replay?.refresh?.({camera: false})
        lgs.scene?.requestRender?.()
    }

    return (
        <div className="basic-replay-sampling-control half-width">
            <WaSelect className="basic-replay-sampling__select"
                      aria-label="Sampling"
                      size="s" appearance="filled"
                      value={selectedOptionValue} onChange={changeSampling}>
                <WaIcon id="basic-replay-sampling-selected-icon"
                        slot="start" name={selectedOption.icon} variant="regular" label=""/>
                {REPLAY_SAMPLE_OPTIONS.map(option => (
                    <WaOption key={option.value} value={option.value}>
                        <WaIcon id={`basic-replay-sampling-option-${option.value}`}
                                slot="start" name={option.icon} variant="regular" label=""/>
                        {option.label}
                    </WaOption>
                ))}
            </WaSelect>
            <WaTooltip for="basic-replay-sampling-selected-icon">{selectedOption.tooltip}</WaTooltip>
            {REPLAY_SAMPLE_OPTIONS.map(option => (
                <WaTooltip key={option.value} for={`basic-replay-sampling-option-${option.value}`}>
                    {option.tooltip}
                </WaTooltip>
            ))}
        </div>
    )
}
