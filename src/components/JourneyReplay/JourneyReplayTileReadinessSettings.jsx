/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayTileReadinessSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-27
 * Last modified: 2026-11-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MAX_MS,
    REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MIN_MS,
    REPLAY_READINESS_POLICY_ADAPTIVE,
    REPLAY_READINESS_POLICY_CUSTOM,
    REPLAY_READINESS_POLICY_OFF,
    REPLAY_READINESS_POLICY_STRICT,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {WaNumberInput, WaOption, WaSelect, WaSwitch} from '@awesome.me/webawesome/dist/react'

/**
 * Render replay tile readiness and initial camera preload settings.
 *
 * @param {Object} props - Readiness settings and update callbacks.
 * @param {Object} props.readiness - Current replay tile readiness settings.
 * @param {number|string} props.tilePreloadHorizonMs - Initial camera tile preload horizon.
 * @param {Function} props.onReadinessChange - Persist a partial readiness update.
 * @param {Function} props.onReadinessEnabledChange - Handle the readiness switch.
 * @param {Function} props.onTilePreloadHorizonChange - Handle preload horizon changes.
 * @returns {JSX.Element} Map readiness controls.
 */
export const JourneyReplayTileReadinessSettings = ({
    readiness,
    tilePreloadHorizonMs,
    onReadinessChange,
    onReadinessEnabledChange,
    onTilePreloadHorizonChange,
}) => (
    <section className="replay-style-subsection replay-tile-readiness" aria-label="Replay tile readiness">
        <h4 className="replay-style-subtitle">{'Replay tile readiness'}</h4>
        <div className="replay-fieldset">
            <WaSwitch
                className="replay-readiness-switch half-width"
                size="xs"
                label-at-start
                checked={readiness.enabled}
                onChange={onReadinessEnabledChange}
            >
                {'Wait for visible tiles'}
            </WaSwitch>
            {readiness.enabled && (
                <>
                    <WaSelect
                        appearance="filled"
                        label="Readiness policy"
                        hint="Adaptive uses shorter budgets while the camera is moving."
                        label-at-start
                        size="s"
                        value={String(readiness.policy)}
                        onChange={event => onReadinessChange({policy: event.target.value})}
                        className="half-width"
                    >
                        <WaOption value={REPLAY_READINESS_POLICY_ADAPTIVE}>{'Adaptive'}</WaOption>
                        <WaOption value={REPLAY_READINESS_POLICY_STRICT}>{'Strict'}</WaOption>
                        <WaOption value={REPLAY_READINESS_POLICY_CUSTOM}>{'Custom'}</WaOption>
                        <WaOption value={REPLAY_READINESS_POLICY_OFF}>{'Off'}</WaOption>
                    </WaSelect>
                    {readiness.policy === REPLAY_READINESS_POLICY_CUSTOM && (
                        <div className="replay-style-field-grid is-single">
                            <WaNumberInput
                                label="Moving wait (ms)"
                                hint="Maximum tile wait while the camera is moving."
                                className="half-width"
                                size="s"
                                appearance="filled"
                                min="0"
                                max="5000"
                                step="50"
                                value={readiness.movingTimeoutMs}
                                onInput={event => onReadinessChange({movingTimeoutMs: event.target.value})}
                                label-at-start
                            />
                            <WaNumberInput
                                label="Settled wait (ms)"
                                hint="Maximum tile wait after the camera settles."
                                className="half-width"
                                size="s"
                                appearance="filled"
                                min="0"
                                max="10000"
                                step="100"
                                value={readiness.settledTimeoutMs}
                                onInput={event => onReadinessChange({settledTimeoutMs: event.target.value})}
                                label-at-start
                            />
                        </div>
                    )}
                    <WaSelect
                        appearance="filled"
                        label="Camera tile preloading"
                        hint="Preload initial camera views before Replay export starts."
                        label-at-start
                        size="s"
                        value={String(tilePreloadHorizonMs)}
                        onChange={onTilePreloadHorizonChange}
                        className="half-width"
                    >
                        <WaOption value={String(REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MIN_MS)}>{'Off'}</WaOption>
                        <WaOption value="500">{'500 ms'}</WaOption>
                        <WaOption value="1000">{'1 s'}</WaOption>
                        <WaOption value="2000">{'2 s'}</WaOption>
                        <WaOption value={String(REPLAY_CAMERA_TILE_PRELOAD_HORIZON_MAX_MS)}>{'3 s'}</WaOption>
                    </WaSelect>
                </>
            )}
        </div>
    </section>
)
