/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayVideoPreparationHeader.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {UI_ACTIONS, UI_ICONS} from '@Core/ui/metadata/uiActionCatalog'
import {WaButton, WaIcon, WaPopover, WaTooltip} from '@awesome.me/webawesome/dist/react'
import {useId} from 'react'
import {useSnapshot} from 'valtio'
import './ReplayVideoPreparationHeader.css'

/**
 * Render the shared video-preparation title, summary, actions, and optional secondary row.
 * @param {Object} props - Header content and layout options.
 * @param {string} props.title - Journey title shown in the header.
 * @param {import('react').ReactNode} [props.titleAction=null] - Optional action beside the title.
 * @param {Array<Object>} [props.summaryItems=[]] - Video settings displayed in the summary.
 * @param {import('react').ReactNode} [props.actions=null] - Mode-specific header actions.
 * @param {import('react').ReactNode} [props.secondaryContent=null] - Optional full-width second row.
 * @param {'flow'|'overlay'} [props.placement='flow'] - Whether the header participates in layout or overlays it.
 * @returns {JSX.Element} The accessible video preparation header.
 */
export const ReplayVideoPreparationHeader = ({
    title,
    titleAction = null,
    summaryItems = [],
    actions = null,
    secondaryContent = null,
    placement = 'flow',
}) => {
    const $replaySettings = globalThis.lgs.settings.ui.replay
    const replaySettings = useSnapshot($replaySettings)
    const headerPosition = replaySettings.preparationHeaderPosition === 'bottom' ? 'bottom' : 'top'
    const idPrefix = `replay-video-preparation-${useId().replaceAll(':', '')}`
    const titleId = `${idPrefix}-title`
    const infoTriggerId = `${idPrefix}-info`
    const positionButtonId = `${idPrefix}-position`
    const positionAction = headerPosition === 'top'
        ? UI_ACTIONS.moveReplayPreparationHeaderToBottom
        : UI_ACTIONS.moveReplayPreparationHeaderToTop
    const positionTooltipPlacement = headerPosition === 'top' ? 'bottom' : 'top'
    const headerClassName = [
        'replay-video-preparation-header',
        'wa-theme-lgs1920',
        `replay-video-preparation-header--${placement}`,
        `replay-video-preparation-header--position-${headerPosition}`,
        secondaryContent ? 'replay-video-preparation-header--with-secondary-row' : '',
    ].filter(Boolean).join(' ')

    /** Move the shared preparation header to the opposite viewport edge. */
    const movePreparationHeader = () => {
        $replaySettings.preparationHeaderPosition = headerPosition === 'top' ? 'bottom' : 'top'
    }

    return (
        <header className={headerClassName} data-capture-exclude="">
            <div className="replay-video-preparation-header__brand">
                <WaButton
                    id={positionButtonId}
                    className="replay-video-preparation-header__position-toggle"
                    size="s"
                    variant="neutral"
                    appearance="plain"
                    aria-label={positionAction.label}
                    onClick={movePreparationHeader}
                >
                    <WaIcon {...positionAction.icon} aria-hidden="true"/>
                </WaButton>
                <WaTooltip for={positionButtonId} placement={positionTooltipPlacement}>
                    {positionAction.label}
                </WaTooltip>
                <WaIcon {...UI_ICONS.journey} aria-hidden="true"/>
                <strong id={titleId}>{title}</strong>
                <WaTooltip for={titleId} placement="top">{title}</WaTooltip>
                {titleAction}
            </div>
            <div className="replay-video-preparation-header__summary replay-video-preparation-header__responsive-summary"
                 role="group"
                 aria-label="Video settings">
                {summaryItems.map(({key, icon, label, value, tooltip}) => {
                    const targetId = tooltip ? `${idPrefix}-${key}` : null

                    return (
                        <span key={key} className="replay-video-preparation-header__summary-item">
                            {tooltip && (
                                <WaTooltip for={targetId} placement="top">{tooltip}</WaTooltip>
                            )}
                            <span id={targetId ?? undefined}
                                  role="img"
                                  aria-label={`${label}: ${value ?? tooltip}`}>
                                {icon && <WaIcon name={icon} variant="regular" label=""/>}
                                {value && (
                                    <strong className="replay-video-preparation-header__summary-value">{value}</strong>
                                )}
                            </span>
                        </span>
                    )
                })}
                <WaButton
                    id={infoTriggerId}
                    className="replay-video-preparation-header__info-trigger"
                    size="s"
                    appearance="plain"
                    aria-label={UI_ACTIONS.openReplayVideoInfo.label}
                >
                    <WaIcon {...UI_ACTIONS.openReplayVideoInfo.icon} aria-hidden="true"/>
                </WaButton>
                <WaTooltip for={infoTriggerId} placement="top">
                    {UI_ACTIONS.openReplayVideoInfo.label}
                </WaTooltip>
                <WaPopover
                    className="replay-video-preparation-header__info-popover"
                    for={infoTriggerId}
                    placement="bottom"
                    distance={4}
                    withoutArrow
                    aria-label={UI_ACTIONS.openReplayVideoInfo.label}
                >
                    <dl className="replay-video-preparation-header__info-list">
                        {summaryItems.map(({key, label, value, tooltip}) => (
                            <div key={key} className="replay-video-preparation-header__info-row">
                                <dt>{label}</dt>
                                <dd>{value ?? tooltip ?? '--'}</dd>
                            </div>
                        ))}
                    </dl>
                </WaPopover>
            </div>
            <div className="replay-video-preparation-header__actions">{actions}</div>
            {secondaryContent && (
                <div className="replay-video-preparation-header__secondary">
                    {secondaryContent}
                </div>
            )}
        </header>
    )
}
