/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: DynamicTimeWidget.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { Widget } from '@Components/MainUI/widgets/Widget'
import { DynamicTimeWidgetContent } from '@Components/Stats/DynamicTimeWidgetContent'
import { DYNAMIC_TIME_WIDGET, JOURNEY_WIDGETS, LGS_VISUAL_WIDGET, VIDEO_WIDGETS_BOARD } from '@Core/constants'
import {
    isVideoWidgetEditorPhase,
    resolveReplayDynamicFrameState,
    resolveReplayTimelineWidgetVisibility,
} from '@Core/ui/replay/ReplayOverlayResolver'
import { registerReplayWidgetFrameRenderer } from '@Core/ui/replay/ReplayWidgetFrameRenderers'
import { Widget2Canvas } from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'
import {
    formatDynamicDate,
    formatDynamicTime,
    resolveDynamicTimeTimestamp,
    useJourneyTimeZone,
} from '@Components/Stats/dynamicTimeWidgetUtils'
import { useOptionalSnapshot, useProxyValue } from '@Utils/ValtioUtils'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useSnapshot } from 'valtio'

const DYNAMIC_TIME_WIDGET_CONTEXT_FALLBACK = {widgetsBoard: ''}

/**
 * Render the live journey clock on the Replay video board.
 * @param {Object} props - Widget identity, board, and registration properties.
 * @returns {import('react').ReactElement|null} Hosted clock widget when a journey is active.
 */
export const DynamicTimeWidget = ({
    id,
    context,
    zIndex,
    widgetsBoard: persistedWidgetsBoard,
}) => {
    const contextState = useOptionalSnapshot(context, DYNAMIC_TIME_WIDGET_CONTEXT_FALLBACK)
    const video = useSnapshot(lgs.stores.ui.video)
    const widgetsBoard = contextState.widgetsBoard
                         || persistedWidgetsBoard
                         || (video.editing || video.preRecording || video.exporting || video.snapshot || video.finalizing
                             ? VIDEO_WIDGETS_BOARD
                             : '')
    const isVideoBoard = widgetsBoard === VIDEO_WIDGETS_BOARD
    const journey = lgs.theJourney
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const journeyReplayDepartureTimestamp = useProxyValue(
        lgs.stores.main,
        main => main.theJourney?.replay?.nightReplay?.departureTimestamp ?? null,
        null,
    )
    const $journeyMetrics = journey?.metrics ?? lgs.stores.main.components.journeyStats
    const journeyMetrics = useSnapshot($journeyMetrics)
    const journeyDate = useMemo(() => journeySlug && journeyMetrics?.points
        ? journey?.getDate?.() ?? {}
        : {}, [journey, journeyMetrics?.points, journeySlug])
    const timeZone = useJourneyTimeZone({journeySlug, coordinates: journeyDate.startCoordinates})
    const configuration = useOptionalSnapshot(
        lgs.settings.widgets?.[DYNAMIC_TIME_WIDGET]?.configuration
        ?? __.widgets.get(DYNAMIC_TIME_WIDGET)?.configuration
        ?? null,
        {default: {}, user: {}, elements: {}},
    )
    const element = useMemo(() => (
        configuration.elements?.[id] ?? configuration.user ?? configuration.default ?? {}
    ), [configuration, id])
    const replay = useOptionalSnapshot(
        isVideoBoard ? lgs.stores.replay : undefined,
    )
    const dynamicFrameState = resolveReplayDynamicFrameState(replay)
    const editorPhase = isVideoWidgetEditorPhase(video)
    const isReplayActive = Boolean(
        dynamicFrameState?.active
        || replay?.active
        || replay?.playing
        || replay?.paused
        || replay?.clipSequenceActive,
    )
    const shouldUseReplaySample = isReplayActive || (!editorPhase && (
        video.exporting || video.finalizing || video.snapshot
    ))
    const replayController = __.ui?.replay?.controller ?? null
    const sample = useMemo(() => {
        if (!shouldUseReplaySample) {
            return null
        }

        return dynamicFrameState?.sample
               ?? replay?.sample
               ?? replay?.liveSample
               ?? replayController?.currentSample?.()
               ?? null
    }, [dynamicFrameState, replay, replayController, shouldUseReplaySample])
    const timestamp = useMemo(() => resolveDynamicTimeTimestamp({
        sample,
        journeyDate,
        progress: shouldUseReplaySample ? dynamicFrameState?.progress ?? replay?.progress : 0,
        departureTimestamp: isVideoBoard
            ? replay?.nightReplay?.departureTimestamp ?? journeyReplayDepartureTimestamp
            : null,
    }), [
        dynamicFrameState?.progress,
        isVideoBoard,
        journeyDate,
        journeyReplayDepartureTimestamp,
        replay?.nightReplay?.departureTimestamp,
        replay?.progress,
        sample,
        shouldUseReplaySample,
    ])
    const hourFormat = element.hourFormat === '12' ? '12' : '24'
    const timeText = useMemo(
        () => formatDynamicTime(timestamp, hourFormat, timeZone),
        [hourFormat, timeZone, timestamp],
    )
    const dateText = useMemo(
        () => formatDynamicDate(timestamp, timeZone, element.dateFormat),
        [element.dateFormat, timeZone, timestamp],
    )
    const timelineVisibility = useMemo(() => (
        isVideoBoard ? resolveReplayTimelineWidgetVisibility({widgetId: id, replay}) : null
    ), [id, isVideoBoard, replay])
    const contentVisible = !isVideoBoard || editorPhase || timelineVisibility !== false
    const container = useMemo(
        () => __.ui.widgetManager.resolveWidgetsBoardContainer(widgetsBoard) ?? lgs.canvas,
        [widgetsBoard],
    )
    const config = useMemo(() => ({
        container,
        contextMenu: {
            canReset: true,
            canEdit: true,
            canClone: true,
            canRemove: true,
            canPosition: true,
            canSnapshot: true,
            canDetach: true,
        },
        width: 250,
        top: '0%',
        left: '50%',
        type: LGS_VISUAL_WIDGET,
        group: JOURNEY_WIDGETS,
        margin: lgs.gutter?.xs ?? 5,
        attachTo: 'top',
        scalable: true,
        rotatable: true,
        id,
        min: {width: 80},
        max: {width: 1000},
        persist: true,
        transient: true,
        mandatory: false,
        stopPropagation: false,
        snap: false,
        captureMode: 'parts',
        refreshMode: isVideoBoard ? 'manual' : undefined,
        widgetsBoard,
        zIndex,
    }), [container, id, isVideoBoard, widgetsBoard, zIndex])
    const refreshFrameRef = useRef(null)

    /**
     * Refresh the rasterized widget surface after React commits the current time.
     * @returns {Promise<void>} Completion of the widget canvas refresh.
     */
    const refreshWidgetCanvas = useCallback(async () => {
        await Widget2Canvas.refresh(id, {onlyIfDirty: true})
    }, [id])

    useLayoutEffect(() => {
        if (!isVideoBoard || !id) {
            return undefined
        }

        if (video.exporting) {
            void refreshWidgetCanvas()
            return undefined
        }

        refreshFrameRef.current = requestAnimationFrame(() => {
            refreshFrameRef.current = null
            void refreshWidgetCanvas()
        })

        return () => {
            if (refreshFrameRef.current !== null) {
                cancelAnimationFrame(refreshFrameRef.current)
                refreshFrameRef.current = null
            }
        }
    }, [dateText, element, id, isVideoBoard, refreshWidgetCanvas, timeText, video.exporting])

    useEffect(() => {
        if (!isVideoBoard || !id) {
            return undefined
        }

        return registerReplayWidgetFrameRenderer(id, refreshWidgetCanvas)
    }, [id, isVideoBoard, refreshWidgetCanvas])

    useEffect(() => () => {
        if (refreshFrameRef.current !== null) {
            cancelAnimationFrame(refreshFrameRef.current)
            refreshFrameRef.current = null
        }
    }, [])

    if (!journeySlug || !journey || !widgetsBoard) {
        return null
    }

    return (
        // Keep the host and its mirror alive across cuts. Only the clock content follows the clip.
        <Widget isVisible={true} config={config} key={journeySlug}>
            <DynamicTimeWidgetContent
                element={element}
                timeText={timeText}
                dateText={dateText}
                isVisible={contentVisible}
                isVideoBoard={isVideoBoard}
            />
        </Widget>
    )
}
