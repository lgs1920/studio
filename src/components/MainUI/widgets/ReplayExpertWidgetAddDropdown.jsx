/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertWidgetAddDropdown.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {getNextTextWidgetPosition} from '@Components/Text/textWidgetPosition'
import {WidgetStabilityIcon} from '@Components/MainUI/widgets/WidgetStabilityIcon'
import {
    CREDITS_WIDGET,
    JOURNEY_WIDGETS,
    LGS_VISUAL_WIDGET,
    LOGO_WIDGET,
    MULTI_PURPOSE_WIDGETS,
    TEXT_WIDGET,
    VIDEO_WIDGETS_BOARD,
    WIDGET_LAYER_START,
    WIDGET_LAYER_STEP,
} from '@Core/constants'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {isWidgetAvailable} from '@Core/ui/widget-manager/widgetAvailability'
import {getWidgetInstanceStats} from '@Core/ui/widget-manager/widgetInstancePolicy'
import {WidgetDynamicRenderer} from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'
import {
    REPLAY_VIDEO_MODE_EXPERT,
    resolveReplayVideoWidgetMode,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {WaButton, WaDropdown, WaDropdownItem, WaIcon} from '@awesome.me/webawesome/dist/react'
import {useCallback, useMemo, useRef} from 'react'
import {useSnapshot} from 'valtio'

const DEFAULT_GROUPS = [MULTI_PURPOSE_WIDGETS, JOURNEY_WIDGETS]
const EXCLUDED_WIDGETS = new Set([CREDITS_WIDGET, LOGO_WIDGET])

/**
 * Add an available Replay Expert widget from a contextual toolbar.
 * @param {Object} props
 * @param {Iterable<string>} [props.groups=DEFAULT_GROUPS] - Widget catalog groups to include.
 * @param {Object} [props.triggerAction=UI_ACTIONS.addReplayExpertWidgets] - Trigger label and icon.
 * @param {'brand'|'neutral'|'success'|'warning'|'danger'} [props.triggerVariant] - Optional trigger button variant.
 * @param {'plain'|'filled'} [props.triggerAppearance='plain'] - Trigger button appearance.
 * @param {'bottom-end'|'right-start'} [props.placement='bottom-end'] - Preferred menu placement.
 * @returns {JSX.Element}
 */
export const ReplayExpertWidgetAddDropdown = ({
    groups = DEFAULT_GROUPS,
    triggerAction = UI_ACTIONS.addReplayExpertWidgets,
    triggerVariant,
    triggerAppearance = 'plain',
    placement = 'bottom-end',
}) => {
    const widgetDynamicRenderer = WidgetDynamicRenderer.instance
    const widgetCache = useSnapshot(lgs.stores.ui.widget.cache)
    const widgetList = useSnapshot(lgs.stores.ui.widget.list)
    const widgetListRevision = JSON.stringify(Array.from(widgetList.keys()))
    const main = useSnapshot(lgs.stores.main)
    const replay = useSnapshot(lgs.stores.replay)
    const availableGroups = useMemo(() => widgetDynamicRenderer.theGroups(groups), [groups, widgetDynamicRenderer])
    const _widgetIndex = useRef(WIDGET_LAYER_START)
    const hasJourney = Boolean(main.theJourney ?? lgs.theJourney)

    const options = useMemo(() => [...availableGroups.entries()].flatMap(([groupKey, group]) => (
        [...group.widgets.entries()].flatMap(([widgetKey, widgetDefinition]) => {
            if (widgetDefinition.mandatory
                || EXCLUDED_WIDGETS.has(widgetKey)
                || (widgetKey === 'journey-stats-widget' && !hasJourney)
                || !isWidgetAvailable(widgetDefinition, {widgetsBoard: VIDEO_WIDGETS_BOARD})) {
                return []
            }

            const stats = getWidgetInstanceStats({
                widgetId: widgetKey,
                widgetDefinition,
                widgetCache,
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                replayMode: REPLAY_VIDEO_MODE_EXPERT,
            })
            const canRender = widgetDynamicRenderer.canRenderWidget(groupKey, widgetKey, {
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                replayMode: REPLAY_VIDEO_MODE_EXPERT,
            }).canRender

            return [{
                groupKey,
                widgetKey,
                value: `${groupKey}:${widgetKey}`,
                name: widgetDefinition.name,
                icon: widgetDefinition.icon,
                stability: widgetDefinition.stability,
                disabled: stats.maxReached || !canRender,
                remaining: stats.max > 1 && stats.remaining > 0 && stats.remaining < 5
                    ? `(${stats.remaining})`
                    : '',
            }]
        })
    )), [availableGroups, hasJourney, replay.recordingSync, widgetCache, widgetDynamicRenderer, widgetListRevision])

    const nextWidgetZIndex = useCallback(() => {
        const currentMax = Array.from(lgs.stores.ui.widget.list.entries())
            .filter(([id, entry]) => {
                const widgetType = id.split('#')[0]
                return entry?.widgetsBoard === VIDEO_WIDGETS_BOARD
                    && resolveReplayVideoWidgetMode(id, entry) === REPLAY_VIDEO_MODE_EXPERT
                    && widgetType !== CREDITS_WIDGET
                    && widgetType !== LOGO_WIDGET
            })
            .reduce((maximum, [, entry]) => {
                const zIndex = Number(entry?.zIndex)
                return Number.isFinite(zIndex) ? Math.max(maximum, zIndex) : maximum
            }, WIDGET_LAYER_START - WIDGET_LAYER_STEP)
        const zIndex = Math.max(_widgetIndex.current, currentMax + WIDGET_LAYER_STEP)
        _widgetIndex.current = zIndex + WIDGET_LAYER_STEP
        return zIndex
    }, [])

    const sortWidgetStore = useCallback(() => {
        const widgetList = lgs.stores.ui.widget.list
        const sortedEntries = Array.from(widgetList.entries())
            .sort(([, a], [, b]) => (a.zIndex || 0) - (b.zIndex || 0))

        widgetList.clear()
        for (const [id, data] of sortedEntries) {
            widgetList.set(id, data)
        }
    }, [])

    const addWidget = useCallback((groupKey, widgetKey) => {
        const widgetDefinition = availableGroups.get(groupKey)?.widgets.get(widgetKey)
        if (!widgetDefinition
            || !isWidgetAvailable(widgetDefinition, {widgetsBoard: VIDEO_WIDGETS_BOARD})
                || !widgetDynamicRenderer.canRenderWidget(groupKey, widgetKey, {
                    widgetsBoard: VIDEO_WIDGETS_BOARD,
                    replayMode: REPLAY_VIDEO_MODE_EXPERT,
                }).canRender) {
            return
        }

        const widgetId = __.ui.widgetManager.defineElementId(groupKey, widgetKey)
        const textWidgetPosition = widgetKey === TEXT_WIDGET ? getNextTextWidgetPosition() : {}
        const additionalProps = widgetDefinition.type === LGS_VISUAL_WIDGET
            ? {zIndex: nextWidgetZIndex()}
            : {}

        void widgetDynamicRenderer.renderWidget(groupKey, widgetId, {
            ...textWidgetPosition,
            widgetsBoard: VIDEO_WIDGETS_BOARD,
            replayMode: REPLAY_VIDEO_MODE_EXPERT,
            forceRefresh: true,
            ...additionalProps,
        })
        sortWidgetStore()
    }, [availableGroups, nextWidgetZIndex, sortWidgetStore, widgetDynamicRenderer])

    const handleWidgetSelection = event => {
        const selected = options.find(option => option.value === event.detail?.item?.value)
        if (selected && !selected.disabled) {
            addWidget(selected.groupKey, selected.widgetKey)
        }
    }

    return (
        <WaDropdown
            className="replay-expert-widget-add-dropdown"
            size="s"
            placement={placement}
            distance={4}
            onWaSelect={handleWidgetSelection}
        >
            <WaButton slot="trigger" size="s" variant={triggerVariant} appearance={triggerAppearance} aria-haspopup="menu" withCaret>
                <WaIcon slot="start" {...triggerAction.icon} aria-hidden="true"/>
                {triggerAction.label}
            </WaButton>
            {options.map(option => (
                <WaDropdownItem key={option.value} value={option.value} disabled={option.disabled}>
                    <WaIcon slot="icon" name={option.icon} variant="regular" aria-hidden="true"/>
                    {option.name} {option.remaining}
                    <WidgetStabilityIcon stability={option.stability} slot="details"/>
                </WaDropdownItem>
            ))}
        </WaDropdown>
    )
}
