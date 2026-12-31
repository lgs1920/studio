/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayDurationControls.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-23
 * Last modified: 2026-12-31
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BASIC_REPLAY_DURATIONS} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {WaButton, WaIcon, WaNumberInput} from '@awesome.me/webawesome/dist/react'
import {useCallback, useEffect, useRef, useState} from 'react'

/** Wait for the number field to settle before updating the Replay session. */
const DURATION_INPUT_DEBOUNCE_MS = 400

/**
 * Render Replay duration controls with an immediately responsive draft field.
 * @param {Object} props - Replay duration control properties.
 * @param {number|string} props.duration - Applied Replay duration in seconds.
 * @param {boolean} props.durationLocked - Whether Replay prevents duration edits.
 * @param {(duration: number|string) => void} props.onDurationChange - Apply a duration to Replay.
 * @returns {JSX.Element} Interactive Replay duration controls.
 */
export const ReplayDurationControls = ({duration, durationLocked, onDurationChange}) => {
    const [durationDraft, setDurationDraft] = useState(null)
    const _durationCommitTimer = useRef(null)
    const _pendingDuration = useRef(null)
    const _onDurationChange = useRef(onDurationChange)
    _onDurationChange.current = onDurationChange

    /** Clear the pending duration commit timer. */
    const clearDurationCommitTimer = useCallback(() => {
        if (_durationCommitTimer.current !== null) {
            globalThis.clearTimeout(_durationCommitTimer.current)
            _durationCommitTimer.current = null
        }
    }, [])

    /** Apply the pending field value or an explicitly selected duration. */
    const commitDuration = useCallback((value = _pendingDuration.current) => {
        clearDurationCommitTimer()
        _pendingDuration.current = null
        setDurationDraft(null)
        if (value !== null && value !== undefined) {
            _onDurationChange.current?.(value)
        }
    }, [clearDurationCommitTimer])

    /** Keep the field responsive while restarting its 400-millisecond commit delay. */
    const handleDurationInput = useCallback(event => {
        if (durationLocked) {
            return
        }

        const nextDuration = event.currentTarget?.value ?? event.target?.value ?? ''
        _pendingDuration.current = nextDuration
        setDurationDraft(nextDuration)
        clearDurationCommitTimer()
        _durationCommitTimer.current = globalThis.setTimeout(() => {
            commitDuration()
        }, DURATION_INPUT_DEBOUNCE_MS)
    }, [clearDurationCommitTimer, commitDuration, durationLocked])

    /** Apply a Basic Replay duration preset and discard any pending field edit. */
    const selectDurationPreset = useCallback(value => {
        if (!durationLocked) {
            commitDuration(value)
        }
    }, [commitDuration, durationLocked])

    useEffect(() => {
        if (durationLocked && _pendingDuration.current !== null) {
            commitDuration()
        }
    }, [commitDuration, durationLocked])

    useEffect(() => () => {
        const pendingDuration = _pendingDuration.current
        clearDurationCommitTimer()
        _pendingDuration.current = null
        if (pendingDuration !== null) {
            _onDurationChange.current?.(pendingDuration)
        }
    }, [clearDurationCommitTimer])

    const visibleDuration = durationDraft ?? duration

    return (
        <div className="replay-fieldset replay-expert-duration-controls">
            <WaNumberInput
                className="replay-duration-input half-width"
                size="s"
                appearance="filled"
                min="1"
                step="1"
                value={visibleDuration}
                disabled={durationLocked}
                onInput={handleDurationInput}
                label-at-start
            >
                <span slot="label" className="replay-expert-duration-label">
                    <WaIcon name="clock" variant="regular" label=""/>
                    <span>{'Duration (s)'}</span>
                </span>
            </WaNumberInput>
            <div
                className="replay-expert-duration-presets"
                role="group"
                aria-label="Duration presets"
            >
                {BASIC_REPLAY_DURATIONS.map(presetDuration => {
                    const isSelected = Number(visibleDuration) === presetDuration
                    return (
                        <WaButton
                            key={presetDuration}
                            size="s"
                            variant="neutral"
                            appearance={isSelected ? 'outlined' : 'plain'}
                            aria-pressed={isSelected ? 'true' : 'false'}
                            disabled={durationLocked}
                            onClick={() => selectDurationPreset(presetDuration)}
                        >
                            {presetDuration === 60 ? '1 min' : `${presetDuration}s`}
                        </WaButton>
                    )
                })}
            </div>
        </div>
    )
}
