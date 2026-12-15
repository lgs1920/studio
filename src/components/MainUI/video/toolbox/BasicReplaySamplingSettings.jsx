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
 * Last modified: 2026-12-15
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaIcon, WaOption, WaSelect, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {DEFAULT_REPLAY_SAMPLE_COUNT, getBasicReplaySettings, REPLAY_SAMPLE_OPTIONS, resolveReplayTraceSampleCount, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'
import {currentReplayJourney} from '@Core/ui/replay/ReplayUserModeConstants'
import {resolveBasicReplaySettings, syncJourneyBasicReplaySampling} from '@Core/ui/replay/ReplayUserModes'
import {MAX_RENDER_POINTS} from '@Utils/cesium/trackRenderSmoothing'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {useSnapshot} from 'valtio'

/**
 * Render Basic Replay's themed route-sampling selector and persist its choice.
 *
 * @param {Object} [props] - Sampling presentation options.
 * @param {boolean} [props.applyToActiveReplay=true] - Refresh the active Replay after saving.
 * @param {boolean} [props.labelAtStart=false] - Show the select label at the start of the row.
 * @param {string} [props.label='Sampling'] - Accessible label and optional visible label text.
 * @param {boolean} [props.expandMenu=false] - Expand the options menu to the available viewport width.
 * @returns {JSX.Element} Basic Replay sampling control.
 */
export const BasicReplaySamplingSettings = ({
    applyToActiveReplay = true,
    labelAtStart = false,
    label = 'Sampling',
    expandMenu = false,
} = {}) => {
    const settings = useSnapshot(lgs.settings.ui.replay)
    const main = useOptionalSnapshot(lgs.stores.main)
    const journey = main?.theJourney ?? currentReplayJourney()
    const selection = resolveBasicReplaySettings({
        user: getBasicReplaySettings(settings),
        journey: getBasicReplaySettings(journey?.replay),
    })
    const journeyDurationMillis = Number(journey?.metrics?.global?.duration) * 1000
    const samplingOptions = REPLAY_SAMPLE_OPTIONS.map(option => {
        const pointCount = option.sampleIntervalSeconds === null
            ? Math.min(MAX_RENDER_POINTS, option.sampleCount)
            : Math.min(MAX_RENDER_POINTS, resolveReplayTraceSampleCount({
                durationMillis: journeyDurationMillis,
                sampleCount: option.sampleCount,
                sampleIntervalSeconds: option.sampleIntervalSeconds,
            }))

        const optionLabel = option.label
        const formattedPointCount = pointCount.toLocaleString('en-US')

        return {
            ...option,
            label: `${optionLabel} [${formattedPointCount} pts]`,
            selectedLabel: optionLabel,
        }
    })
    const selectedOptionValue = selection.sampleIntervalSeconds === null
        ? String(selection.sampleCount)
        : `interval-${selection.sampleIntervalSeconds}`
    const selectedOption = samplingOptions.find(option => option.value === selectedOptionValue)
        ?? samplingOptions.find(option => option.value === String(DEFAULT_REPLAY_SAMPLE_COUNT))

    /** Persist the selected Basic Replay sample budget and optionally refresh it. */
    const changeSampling = event => {
        const nextOption = samplingOptions.find(option => option.value === event.currentTarget.value)
            ?? samplingOptions.find(option => option.value === String(DEFAULT_REPLAY_SAMPLE_COUNT))
        const sampling = {
            sampleCount: nextOption.sampleCount,
            sampleIntervalSeconds: nextOption.sampleIntervalSeconds,
        }
        const basic = getBasicReplaySettings(lgs.settings.ui.replay) ?? {}
        const nextBasic = Object.assign({}, basic, sampling)
        lgs.settings.ui.replay = writeBasicReplaySettings(lgs.settings.ui.replay, nextBasic)
        syncJourneyBasicReplaySampling(sampling)
        if (applyToActiveReplay) {
            __.ui.replay?.refresh?.({camera: false})
            lgs.scene?.requestRender?.()
        }
    }

    /** Expand the sampling options popup to fit its contents within the viewport. */
    const expandSamplingMenu = event => {
        const popup = event.currentTarget?.popup
        if (!popup) {
            return
        }

        popup.sync = ''
        popup.autoSize = 'both'
        popup.autoSizePadding = 16
        popup.shiftPadding = 16
    }

    const samplingSelect = (
        <WaSelect
            className="basic-replay-sampling__select"
            aria-label={label}
            label={labelAtStart ? label : undefined}
            label-at-start={labelAtStart || undefined}
            size="s"
            appearance="filled"
            value={selectedOptionValue}
            onChange={changeSampling}
            onWaShow={expandMenu ? expandSamplingMenu : undefined}
        >
            <WaIcon id="basic-replay-sampling-selected-icon"
                    slot="start" name={selectedOption.icon} variant="regular" label=""/>
            {samplingOptions.map(option => (
                <WaOption
                    key={option.value}
                    value={option.value}
                    label={option.selectedLabel}
                    aria-label={`${option.label}. ${option.description}`}
                >
                    <WaIcon id={`basic-replay-sampling-option-${option.value}`}
                            slot="start" name={option.icon} variant="regular" label=""/>
                    <span className="basic-replay-sampling__option-copy">
                        <span>{option.label}</span>
                        <span className="basic-replay-sampling__option-description">{option.description}</span>
                    </span>
                </WaOption>
            ))}
        </WaSelect>
    )

    return (
        <div className="basic-replay-sampling-control half-width">
            {labelAtStart
                ? <div className="replay-fieldset basic-replay-sampling__field">{samplingSelect}</div>
                : samplingSelect}
            <WaTooltip for="basic-replay-sampling-selected-icon">{selectedOption.tooltip}</WaTooltip>
            {samplingOptions.map(option => (
                <WaTooltip key={option.value} for={`basic-replay-sampling-option-${option.value}`}>
                    {option.tooltip}
                </WaTooltip>
            ))}
        </div>
    )
}
