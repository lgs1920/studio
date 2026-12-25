/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySnowSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    DEFAULT_JOURNEY_SNOW_HEIGHT, JOURNEY_SNOW_HEIGHT_STEP, JOURNEY_SNOW_MAX_HEIGHT, JOURNEY_SNOW_MIN_HEIGHT,
    normalizeJourneySnowSettings,
} from '@Core/ui/JourneySnowSettings'
import { WaCard, WaNumberInput, WaSwitch } from '@awesome.me/webawesome/dist/react'

/** Render the snow controls and forward changes to the Journey drawer. */
export const JourneySnowSettings = ({journey, onChange}) => {
    const settings = normalizeJourneySnowSettings(journey?.snow)

    /** Send the switch state to the Journey drawer's persistence handler. */
    const setEnabled = event => onChange?.({enabled: event?.target?.checked === true})

    /** Send the numeric snowline altitude to the Journey drawer's persistence handler. */
    const setHeight = event => {
        const value = event?.detail?.value ?? event?.target?.value
        if (value === '' || !Number.isFinite(Number(value))) {
            return
        }
        return onChange?.({height: Number(value)})
    }

    return (
        <WaCard className="lgs--journey-snow-card" appearance="plain">
            <WaSwitch
                size="xs"
                label-at-start
                width-auto
                checked={settings.enabled}
                onChange={setEnabled}
            >
                Add snow
            </WaSwitch>
            {settings.enabled && (
                <WaNumberInput
                    appearance="filled"
                    className="lgs--journey-snow-height"
                    label="Snow altitude"
                    label-at-start
                    min={JOURNEY_SNOW_MIN_HEIGHT}
                    max={JOURNEY_SNOW_MAX_HEIGHT}
                    step={JOURNEY_SNOW_HEIGHT_STEP}
                    value={settings.height}
                    hint={`Snow details turn white over the next 100 m (default ${DEFAULT_JOURNEY_SNOW_HEIGHT} m).`}
                    onChange={setHeight}
                />
            )}
        </WaCard>
    )
}
