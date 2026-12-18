/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetsOrderingPanelContent.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-02-13
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { LGSScrollbars } from '@Components/MainUI/LGSScrollbars'
import {
    CREDITS_WIDGET, LOGO_WIDGET, REPLAY_TIMELINE_WIDGET, VIDEO_WIDGETS_BOARD, WIDGET_LAYER_START, WIDGET_LAYER_STEP,
} from '@Core/constants'
import {resolveReplayTimelineWidgetVisibility} from '@Core/ui/replay/ReplayOverlayResolver'
import {isReplayVideoWidgetAllowed} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {isJourneyReplayBasicMode} from '@Core/ui/replay/ReplayUserModeConstants'
import { WaCard, WaDivider }                        from '@awesome.me/webawesome/dist/react'
import classNames from 'classnames'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import Sortable              from 'sortablejs'
import { useSnapshot }       from 'valtio'
import { groupWidgetEntries } from '@Core/ui/widget-manager/WidgetGroupUtils'
import { SortableWidgetRow } from './SortableWidgetRow'
import { SortableWidgetGroupRow } from './SortableWidgetGroupRow'

const NO_EXCLUDED_WIDGET_TYPES = []
const CORE_FIXED_WIDGET_TYPES = [CREDITS_WIDGET, LOGO_WIDGET, REPLAY_TIMELINE_WIDGET]

/**
 * Render the widget ordering card with a local or inherited scroll viewport.
 * @param {Object} props
 * @param {string} props.widgetsBoard - Board whose widgets are shown.
 * @param {boolean} [props.externalScrollbar=false] - Use the parent panel's scrollbar.
 * @param {Array|null} [props.timelineTracks=null] - Tracks defining the Expert widget order.
 * @param {Function|null} [props.onActivateDisabledWidget=null] - Restores an Expert timeline row when a disabled widget is clicked.
 * @returns {JSX.Element}
 */
export const WidgetsOrderingPanelContent = ({
    widgetsBoard,
    excludedWidgetTypes = NO_EXCLUDED_WIDGET_TYPES,
    basicReplay = null,
    fillHeight = false,
    externalScrollbar = false,
    timelineTracks = null,
    onActivateDisabledWidget = null,
}) => {
    const _scroll = useRef(null)
    const _sortable = useRef(null)
    const _list = useRef(null)

    const $widget = lgs.stores.ui.widget
    const widget = useSnapshot($widget)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const expertReplay = video.replayExpertEditorActive === true
    const activeBasicReplay = widgetsBoard === VIDEO_WIDGETS_BOARD
        && (typeof basicReplay === 'boolean'
            ? basicReplay
            : !expertReplay && isJourneyReplayBasicMode())
    const canReorder = !(widgetsBoard === VIDEO_WIDGETS_BOARD && expertReplay)
    const excludedWidgetTypeSet = useMemo(() => new Set(excludedWidgetTypes), [excludedWidgetTypes])

    const activeWidgets = useMemo(() => {
        if (!widget.list) {
            return []
        }

        return Array.from(widget.list.entries())
            .filter(([id, entry]) => {
                const _widgetType = id.split('#')[0]
                return entry?.widgetsBoard === widgetsBoard &&
                    !CORE_FIXED_WIDGET_TYPES.includes(_widgetType) &&
                    !excludedWidgetTypeSet.has(_widgetType) &&
                    (widgetsBoard !== VIDEO_WIDGETS_BOARD
                        || isReplayVideoWidgetAllowed(id, {basicReplay: activeBasicReplay, entry}))
            })
            .map(([id, entry], index) => {
                const _widgetType = id.split('#')[0]
                const _instance = lgs.settings.widgets[_widgetType]
                if (!_instance) {
                    return null
                }

                const _cacheEntry = __.ui.widgetCache.get(id)
                const _currentZ = Number(entry?.zIndex ?? _cacheEntry?.zIndex)
                    || (WIDGET_LAYER_START + index * WIDGET_LAYER_STEP)
                const _elementConfig = _instance.configuration?.elements?.[id]
                    ?? _instance.configuration?.user
                    ?? _instance.configuration?.default
                const runtimeConfig = __.ui.widgetManager.getWidgetConfig(id)
                const canHide = (runtimeConfig?.canHide ?? _instance.canHide) === true
                    && runtimeConfig?.mandatory !== true
                    && _instance.mandatory !== true

                return {
                    id,
                    zIndex: parseInt(_currentZ, 10),
                    type:   _widgetType,
                    label:  _elementConfig?.text?.content ?? _instance.name ?? _widgetType,
                    stability: _instance.stability,
                    fixed:  _instance.fixedPosition ?? false,
                    canHide,
                    canRemove: __.ui.widgetManager.canRemoveWidget(id, {expertReplay}),
                    visible: entry?.visible !== false,
                    widgetGroup: entry?.widgetGroup ?? null,
                    widgetGroupLabel: entry?.widgetGroupLabel ?? null,
                }
            })
            .filter(Boolean)
            .sort((a, b) => b.zIndex - a.zIndex)
    }, [widget.list, widgetsBoard, excludedWidgetTypeSet, activeBasicReplay, expertReplay])

    const timelineOrder = useMemo(() => {
        if (!Array.isArray(timelineTracks)) {
            return null
        }

        const activeWidgetIds = new Set(activeWidgets.map(widget => widget.id))
        const order = new Map()
        timelineTracks.forEach((track, index) => {
            const trackWidgetIds = [
                track?.widgetId,
                ...(track?.widgetIds ?? []),
                ...(track?.members ?? []).map(member => member?.id),
                ...(track?.clips ?? []).flatMap(clip => [clip?.metadata?.widgetId, clip?.widgetId]),
            ].filter(widgetId => typeof widgetId === 'string')

            if (track?.id && activeWidgetIds.has(track.id)) {
                trackWidgetIds.push(track.id)
            }
            if (track?.widgetGroup) {
                activeWidgets
                    .filter(widget => widget.widgetGroup === track.widgetGroup)
                    .forEach(widget => trackWidgetIds.push(widget.id))
            }

            trackWidgetIds.forEach(widgetId => {
                if (activeWidgetIds.has(widgetId) && !order.has(widgetId)) {
                    order.set(widgetId, index)
                }
            })
        })

        return order
    }, [activeWidgets, timelineTracks])
    const timelineVisibilityReplay = useMemo(() => ({
        ...replay,
        preparationTimeline: {
            ...replay.preparationTimeline,
            ...(Array.isArray(timelineTracks) ? {tracks: timelineTracks} : {}),
        },
    }), [replay, timelineTracks])
    const orderedWidgets = useMemo(() => {
        const hasExpertTimeline = widgetsBoard === VIDEO_WIDGETS_BOARD
            && expertReplay
            && Array.isArray(timelineTracks)
        const widgets = activeWidgets.map(widget => {
            const isInTimeline = !hasExpertTimeline || timelineOrder?.has(widget.id) === true
            const timelineVisibility = hasExpertTimeline
                ? resolveReplayTimelineWidgetVisibility({widgetId: widget.id, replay: timelineVisibilityReplay})
                : null
            const isDisplayedAtCurrentTime = timelineVisibility !== false
            const hasSceneElement = Boolean(__.ui.widgetManager.getElementById(widget.id))
            return {
                ...widget,
                enabled: isInTimeline && isDisplayedAtCurrentTime && hasSceneElement,
                canActivateDisabled: hasExpertTimeline && (!isInTimeline || !isDisplayedAtCurrentTime || !hasSceneElement),
                disabledReason: !isInTimeline
                    ? 'Widget is not present in the Expert timeline'
                    : !isDisplayedAtCurrentTime
                        ? 'Widget is hidden, disabled, or outside its active time range in the Expert timeline'
                        : 'Widget is not present in the scene',
            }
        })

        if (!timelineOrder) {
            return widgets
        }

        return widgets.sort((left, right) => {
            const leftOrder = timelineOrder.get(left.id)
            const rightOrder = timelineOrder.get(right.id)
            if (leftOrder === undefined && rightOrder === undefined) {
                return right.zIndex - left.zIndex
            }
            if (leftOrder === undefined) {
                return 1
            }
            if (rightOrder === undefined) {
                return -1
            }
            return leftOrder - rightOrder || right.zIndex - left.zIndex
        })
    }, [activeWidgets, expertReplay, timelineOrder, timelineTracks, timelineVisibilityReplay, widgetsBoard])
    const widgetRows = useMemo(() => groupWidgetEntries(orderedWidgets), [orderedWidgets])
    const selectedWidgetId = widget.current?.id

    useEffect(() => {
        if (!selectedWidgetId || !_list.current) {
            return
        }

        const selectedRow = [..._list.current.querySelectorAll('[data-widget-id]')]
            .find(row => row.getAttribute('data-widget-id') === selectedWidgetId)
        selectedRow?.scrollIntoView?.({block: 'nearest'})
    }, [selectedWidgetId, widgetRows])

    const widgetList = (
        <div ref={_list} className="widget-sortable-list">
            {widgetRows.map(row => row.isGroup
                ? <SortableWidgetGroupRow
                    key={row.id}
                    group={row}
                    draggable={canReorder}
                    selectedWidgetId={selectedWidgetId}
                    onActivateDisabledWidget={onActivateDisabledWidget}
                />
                : <SortableWidgetRow
                    key={row.id}
                    widget={row}
                    draggable={canReorder}
                    selected={selectedWidgetId === row.id}
                    onActivateDisabledWidget={onActivateDisabledWidget}
                />
            )}
        </div>
    )

    /**
     * Finalizes the new order by updating all layers (state, store, cache, disk)
     */
    const finalizeReorder = useCallback(async newOrderedIds => {
        const orderedRows = newOrderedIds
            .map(id => widgetRows.find(row => row.id === id))
            .filter(Boolean)
        await __.ui.widgetManager.reorderWidgetLayers(orderedRows)
    }, [widgetRows])

    /**
     * SortableJS Initialization
     */
    useEffect(() => {
        if (!_list.current || widgetRows.length === 0 || !canReorder) {
            _sortable.current?.destroy()
            _sortable.current = null
            return
        }
        if (_sortable.current) {
            return
        }

        _sortable.current = new Sortable(_list.current, {
            animation:   150,
            forceFallback: true,
            dataIdAttr:  'data-id',
            handle:      '.widget-ordering-row, .widget-ordering-group-handle',
            filter:      '.widget-row-fixed',
            ghostClass:  'widget-row-ghost',
            chosenClass: 'widget-row-chosen',
            dragClass:   'widget-row-drag',
            onEnd:       () => {
                // We get the IDs from the DOM nodes as they are NOW
                const _newIds = _sortable.current.toArray()
                void finalizeReorder(_newIds)
            },
        })

        return () => {
            _sortable.current?.destroy()
            _sortable.current = null
        }
    }, [canReorder, widgetRows, finalizeReorder])

    return (
        <WaCard appearance="plain" className={classNames('widget-ordering-panel', {
            'widget-ordering-panel-fill': fillHeight,
            'widget-ordering-panel-external-scroll': externalScrollbar,
        })}>
            <div className="widget-list-container">
                {externalScrollbar ? widgetList : (
                    <LGSScrollbars ref={_scroll} autoHide>
                        {widgetList}
                    </LGSScrollbars>
                )}
            </div>
            <WaDivider/>
        </WaCard>
    )
}
