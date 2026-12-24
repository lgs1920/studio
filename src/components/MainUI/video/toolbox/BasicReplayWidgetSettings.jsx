/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: BasicReplayWidgetSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-24
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplaySettingsRow} from '@Components/MainUI/video/toolbox/BasicReplaySettingsRow'
import {UI_ACTIONS, UI_LABELS} from '@Core/ui/metadata/uiActionCatalog'
import {WaSwitch} from '@awesome.me/webawesome/dist/react'

const BASIC_REPLAY_WIDGET_OPTIONS = Object.freeze([
    {id: 'basic-replay-show-compass', key: 'showCompass', action: UI_ACTIONS.showCompassWidget},
    {id: 'basic-replay-show-dynamic-stats', key: 'showDynamicStats', action: UI_ACTIONS.showDynamicStatsWidget},
    {id: 'basic-replay-show-profile', key: 'showProfile', action: UI_ACTIONS.showProfileWidget},
])

/**
 * Render the user-controlled widget visibility options for Basic Replay.
 * @param {Object} props - Basic Replay widget settings.
 * @param {{showCompass: boolean, showDynamicStats: boolean, showProfile: boolean}} props.visibility - Current Journey visibility.
 * @param {(key: string, event: Event) => void} props.onVisibilityChange - Visibility persistence callback.
 * @returns {JSX.Element} Basic Replay widget settings section.
 */
export const BasicReplayWidgetSettings = ({visibility, onVisibilityChange}) => (
    <section className="basic-replay-widget-settings" aria-label={UI_LABELS.widgets}>
        {BASIC_REPLAY_WIDGET_OPTIONS.map(({id, key, action}) => (
            <BasicReplaySettingsRow
                key={key}
                label={action.label}
                labelFor={id}
                icon={action.icon}
            >
                <WaSwitch
                    id={id}
                    className="basic-replay-widget-settings__switch"
                    size="xs"
                    aria-labelledby={`${id}-label`}
                    checked={visibility[key]}
                    onChange={event => onVisibilityChange(key, event)}
                />
            </BasicReplaySettingsRow>
        ))}
    </section>
)
