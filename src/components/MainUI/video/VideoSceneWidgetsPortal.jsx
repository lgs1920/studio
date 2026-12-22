/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: VideoSceneWidgetsPortal.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-04-28
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { DynamicWidget } from '@Components/MainUI/widgets/DynamicWidget'
import { WidgetPreviewContext } from '@Components/MainUI/widgets/WidgetContexts'
import { MapOverlaySurface } from '@Components/MainUI/MapOverlaySurface'
import { WaSpinner } from '@awesome.me/webawesome/dist/react'
import {CREDITS_WIDGET, LOGO_WIDGET, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {hasVideoBoardArea} from '@Core/ui/widget-manager/widgetLayoutRect'
import { WidgetDynamicRenderer } from '@Core/ui/widget-manager/dynamic-render/WidgetDynamicRender'
import { resolveWidgetCatalogGroup } from '@Core/ui/widget-manager/resolveWidgetCatalogGroup'
import {
    filterReplayVideoWidgetKeys,
    getBasicReplayWidgetVisibility,
    REPLAY_VIDEO_MODE_BASIC,
    REPLAY_VIDEO_MODE_EXPERT,
    getReplayVideoWidgetRegistrationId,
    getReplayVideoWidgetTypes,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {isJourneyReplayBasicMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {
    markReplaySceneTransitionReady,
    updateReplaySceneWidgetMessage,
} from '@Core/ui/replay/ReplaySceneTransition'
import {
    normalizeReplayTimelineWidgetIds,
    resolveReplayTimelineWidgetClipIds,
    resolveReplayTimelineWidgetIds,
} from '@Core/ui/replay/ReplayTimelinePersistence'
import { useOptionalSnapshot } from '@Utils/ValtioUtils'
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSnapshot } from 'valtio'

const VIDEO_WIDGETS_CONTEXT_FALLBACK = {resizing: false}

/** Roll the previous widget label away as the next loading widget arrives. */
const RollingWidgetName = ({current, previous, revision}) => (
    <span className="video-widget-loading-name-roller" aria-hidden="true">
        {previous !== null && (
            <span key={`previous-${revision}`}
                  className="video-widget-loading-name-roller__label video-widget-loading-name-roller__label-out">
                {previous}
            </span>
        )}
        <span key={`current-${revision}`}
              className="video-widget-loading-name-roller__label video-widget-loading-name-roller__label-in">
            {current}
        </span>
    </span>
)

export const VideoSceneWidgetsPortal = memo(({context, hidden = false}) => {
    const list = useSnapshot(lgs.stores.ui.widget.list)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const main = useOptionalSnapshot(lgs.stores.main)
    const cropperState = useOptionalSnapshot(context, VIDEO_WIDGETS_CONTEXT_FALLBACK)
    // The editor can stay open while the video widgets are shown in preview.
    // Rehydration and invalidation must only run while an actual capture phase
    // is active, otherwise the portal loops during normal editor use.
    const videoCaptureActive = video.preRecording === true
                              || video.exporting === true
                              || video.snapshot === true
                              || video.finalizing === true
    const synchronizedRecording = video.exporting === true
                                  && replay.recordingSync === true
    const expertPreview = video.replayExpertEditorActive === true
    const basicPreparationPreview = !expertPreview
        && video.editing === true
        && replay.basicPreparationActive === true
        && !videoCaptureActive
    const basicReplay = !expertPreview && isJourneyReplayBasicMode({replay})
    const replayMode = basicReplay ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT
    const widgetVisibility = getBasicReplayWidgetVisibility(main?.theJourney)
    const showBasicCompass = widgetVisibility.showCompass
    const showBasicProfile = widgetVisibility.showProfile
    const previewOnly = videoCaptureActive || synchronizedRecording
    const _rehydrateKey = useRef('')
    const allWidgetEntries = Array.from(list.entries())
        .filter(([, props]) => props?.widgetsBoard === VIDEO_WIDGETS_BOARD)
        .sort(([, a], [, b]) => (b.zIndex || 0) - (a.zIndex || 0))
    const widgetEntryById = new Map(allWidgetEntries)
    const widgetIdsForPolicy = [...allWidgetEntries]
        .sort(([, a], [, b]) => (a.zIndex || 0) - (b.zIndex || 0))
        .map(([widgetId]) => widgetId)
    const allowedWidgetIds = new Set(filterReplayVideoWidgetKeys(
        widgetIdsForPolicy,
        {
            basicReplay,
            widgetVisibility: {showCompass: showBasicCompass, showProfile: showBasicProfile},
            widgetEntries: widgetEntryById,
        },
    ))
    const widgetEntries = allWidgetEntries
        .filter(([key]) => allowedWidgetIds.has(key))
    const widgetIds = widgetEntries.map(([key]) => key).join('|')
    const savedTimeline = main?.theJourney?.replay?.videoTimeline ?? lgs.theJourney?.replay?.videoTimeline
    const preparedTimeline = replay.preparationTimeline
    const timeline = expertPreview && preparedTimeline?.journeySlug !== main?.theJourney?.slug
        ? savedTimeline
        : preparedTimeline ?? savedTimeline
    const rawSavedTimelineWidgetIds = normalizeReplayTimelineWidgetIds([
        ...(timeline?.widgetManifest ?? []),
        ...resolveReplayTimelineWidgetIds(timeline?.tracks),
    ])
    const timelineWidgetIds = filterReplayVideoWidgetKeys(expertPreview
        ? normalizeReplayTimelineWidgetIds([
            ...resolveReplayTimelineWidgetClipIds(timeline),
            ...rawSavedTimelineWidgetIds.filter(widgetId => (
                [CREDITS_WIDGET, LOGO_WIDGET].includes(widgetId.split('#')[0])
            )),
        ])
        : rawSavedTimelineWidgetIds, {
        basicReplay,
        widgetVisibility: {showCompass: showBasicCompass, showProfile: showBasicProfile},
        widgetEntries: widgetEntryById,
    }).join('|')
    const registeredIds = new Set(widgetIds.split('|').filter(Boolean))
    const registeredTypes = new Set([...registeredIds].map(widgetId => widgetId.split('#')[0]))
    const savedTimelineWidgetIds = timelineWidgetIds.split('|').filter(Boolean)
    const requiredWidgetTypes = getReplayVideoWidgetTypes({
        basicReplay,
        widgetVisibility: {showCompass: showBasicCompass, showProfile: showBasicProfile},
    })
    const missingRequiredWidgetIds = requiredWidgetTypes.filter(type => !registeredTypes.has(type))
        .map(type => savedTimelineWidgetIds.find(id => id.split('#')[0] === type)
                     ?? getReplayVideoWidgetRegistrationId(type, {basicReplay}))
    const missingExpertWidgetIds = expertPreview
        ? savedTimelineWidgetIds.filter(id => !requiredWidgetTypes.includes(id.split('#')[0])
                                              && !registeredIds.has(id)
                                              && (id.includes('#') || !registeredTypes.has(id)))
        : []
    const missingWidgetIds = [...new Set([...missingRequiredWidgetIds, ...missingExpertWidgetIds])]
    const missingWidgetIdsKey = missingWidgetIds.join('|')

    const [boardElement, setBoardElement] = useState(null)
    const [widgetsMounted, setWidgetsMounted] = useState(false)
    const [boardReady, setBoardReady] = useState(false)
    const [portalHost] = useState(() => typeof document === 'undefined' ? null : document.createElement('div'))
    const [loadingState, setLoadingState] = useState(() => ({widgets: new Map(), current: null, previous: null, revision: 0}))
    const [boardCenter, setBoardCenter] = useState(null)
    const sceneTransition = video.replaySceneTransition
    /** Keep a single centered status while handing off between pending widgets. */
    const handleWidgetLoadingChange = useCallback((widgetId, widgetName) => {
        setLoadingState(current => {
            const widgets = new Map(current.widgets)
            widgets.delete(widgetId)
            if (widgetName) {
                widgets.set(widgetId, widgetName)
            }
            const nextName = Array.from(widgets.values()).at(-1) ?? null
            const changed = nextName !== current.current
            return {
                widgets,
                current: nextName,
                previous: changed ? current.current : current.previous,
                revision: changed ? current.revision + 1 : current.revision,
            }
        })
    }, [])
    const {widgets: pendingWidgetLoads, current: activeLoadingWidget, previous: previousLoadingWidget, revision: loadingRevision} = loadingState

    useEffect(() => {
        if (sceneTransition?.active !== true || !['loading', 'recording'].includes(sceneTransition.phase)) {
            return
        }

        updateReplaySceneWidgetMessage({
            current: activeLoadingWidget,
            previous: previousLoadingWidget,
            revision: loadingRevision,
        })
    }, [activeLoadingWidget, loadingRevision, previousLoadingWidget, sceneTransition?.active, sceneTransition?.phase])

    useLayoutEffect(() => {
        if (!portalHost || hidden) {
            setBoardElement(null)
            setBoardReady(false)
            setWidgetsMounted(false)
            return undefined
        }

        let board
        let frame = null
        /** Recheck transformed bounds after crop updates and editor handoffs. */
        const measure = () => {
            frame = null
            const ready = portalHost.isConnected && board?.isConnected === true
                && hasVideoBoardArea(board.getBoundingClientRect())
            setBoardReady(ready)
            if (ready) {
                // A temporary collapse during a handoff must not destroy live mirrors.
                setWidgetsMounted(true)
            }
        }
        /** Coalesce layout reads during cropper drags. */
        const scheduleMeasure = () => {
            frame ??= requestAnimationFrame(measure)
        }
        const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleMeasure)
        const styles = new MutationObserver(scheduleMeasure)
        /** Move the existing portal when React replaces the preview or crop board. */
        const resolveBoard = () => {
            const target = expertPreview ? document.querySelector('.replay-expert-editor') : document.body
            if (target && portalHost.parentElement !== target) {
                target.append(portalHost)
            }
            const resolved = globalThis.__?.ui?.widgetManager?.resolveWidgetsBoardBoundsContainer?.(VIDEO_WIDGETS_BOARD)
            const next = resolved?.isConnected ? resolved : document.querySelector(`#${VIDEO_WIDGETS_BOARD}.defined`)
            if (next !== board) {
                resize?.disconnect()
                styles.disconnect()
                board = next
                setBoardElement(board)
                if (board) {
                    resize?.observe(board)
                    for (let node = board; node; node = node.parentElement) {
                        styles.observe(node, {attributes: true, attributeFilter: ['class', 'style']})
                    }
                }
            }
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            measure()
        }
        const boardSelector = `#${VIDEO_WIDGETS_BOARD}, [data-replay-expert-preview-video-board]`
        const observer = new MutationObserver(records => {
            if (!board?.isConnected || !portalHost.isConnected || records.some(record =>
                record.target.id === VIDEO_WIDGETS_BOARD || record.target === board
                || Array.from(record.addedNodes).some(node => node.nodeType === 1
                    && (node.matches(boardSelector) || node.querySelector(boardSelector))))) {
                resolveBoard()
            }
        })
        observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'class']})
        document.addEventListener('onCropUpdate', scheduleMeasure)
        window.addEventListener('resize', scheduleMeasure)
        resolveBoard()

        return () => {
            observer.disconnect()
            styles.disconnect()
            resize?.disconnect()
            document.removeEventListener('onCropUpdate', scheduleMeasure)
            window.removeEventListener('resize', scheduleMeasure)
            if (frame !== null) {
                cancelAnimationFrame(frame)
            }
            portalHost.remove()
        }
    }, [expertPreview, hidden, portalHost])

    useEffect(() => {
        if (!boardElement || pendingWidgetLoads.size === 0) {
            return undefined
        }

        /** Keep the status overlay centered on the live crop bounds. */
        const updateBoardCenter = () => {
            const rect = boardElement.getBoundingClientRect?.()
            if (!rect || rect.width <= 0 || rect.height <= 0) {
                setBoardCenter(null)
                return
            }

            const nextCenter = {left: rect.left + rect.width / 2, top: rect.top + rect.height / 2}
            setBoardCenter(current => current?.left === nextCenter.left && current?.top === nextCenter.top
                ? current
                : nextCenter)
        }

        const initialFrame = requestAnimationFrame(updateBoardCenter)

        const resizeObserver = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(updateBoardCenter)
            : null
        resizeObserver?.observe(boardElement)
        document.addEventListener('onCropUpdate', updateBoardCenter)
        window.addEventListener('resize', updateBoardCenter)
        window.addEventListener('scroll', updateBoardCenter, true)

        return () => {
            resizeObserver?.disconnect()
            cancelAnimationFrame(initialFrame)
            document.removeEventListener('onCropUpdate', updateBoardCenter)
            window.removeEventListener('resize', updateBoardCenter)
            window.removeEventListener('scroll', updateBoardCenter, true)
        }
    }, [boardElement, pendingWidgetLoads.size])

    useEffect(() => {
        if (hidden || sceneTransition?.active !== true || sceneTransition.phase !== 'loading'
            || !boardReady || !widgetsMounted || pendingWidgetLoads.size > 0 || missingWidgetIdsKey) {
            return undefined
        }

        // Let child fallback effects publish before completing the shared scene transition.
        const revision = sceneTransition.revision
        const frame = requestAnimationFrame(() => {
            const currentTransition = lgs.stores.ui.video.replaySceneTransition
            if (currentTransition?.active === true && currentTransition.phase === 'loading'
                && currentTransition.revision === revision) {
                markReplaySceneTransitionReady(revision, 'widgets')
            }
        })

        return () => cancelAnimationFrame(frame)
    }, [boardReady, hidden, missingWidgetIdsKey, pendingWidgetLoads.size, sceneTransition?.active,
        sceneTransition?.phase, sceneTransition?.revision, widgetsMounted])

    useEffect(() => {
        if (hidden || typeof document === 'undefined') {
            return
        }

        const renderer = WidgetDynamicRenderer.instance
        for (const widgetId of missingWidgetIdsKey.split('|').filter(Boolean)) {
            const group = resolveWidgetCatalogGroup(widgetId, {widgetsBoard: VIDEO_WIDGETS_BOARD})
            if (!group) {
                console.error(`[LGS1920][ReplayWidgets] No catalogue group found for ${widgetId}`)
                continue
            }
            void renderer.renderWidget(group, widgetId, {
                widgetsBoard: VIDEO_WIDGETS_BOARD,
                replayMode,
                forceRefresh: true,
            }).catch(error => {
                console.error(`[LGS1920][ReplayWidgets] Failed to mount ${widgetId}`, error)
            })
        }
    }, [hidden, missingWidgetIdsKey, replayMode])

    useEffect(() => {
        if (!boardReady || hidden || !videoCaptureActive || !widgetIds) {
            return
        }

        // Keep mounted widget runtimes intact while refreshing persisted positions once per capture.
        if (_rehydrateKey.current) {
            return
        }
        _rehydrateKey.current = 'active'

        void __.ui.widgetManager.rehydrateWidgetsByBoard(VIDEO_WIDGETS_BOARD, replayMode)
    }, [boardReady, hidden, replayMode, videoCaptureActive, widgetIds])

    useEffect(() => {
        if (!videoCaptureActive) {
            _rehydrateKey.current = ''
        }
    }, [videoCaptureActive])

    if (hidden || !portalHost || widgetEntries.length === 0 || !widgetsMounted) {
        return null
    }

    return createPortal(
        <WidgetPreviewContext.Provider value={previewOnly}>
            <div
            className={`video-scene-widgets-portal${previewOnly ? ' video-scene-widgets-portal-preview' : ''}${videoCaptureActive ? ' video-scene-widgets-portal-capture' : ''}${synchronizedRecording ? ' video-scene-widgets-portal-input-blocked' : ''}${cropperState.resizing ? ' video-scene-widgets-portal-resizing' : ''}`}
            data-widgets-board={VIDEO_WIDGETS_BOARD}
            data-widget-layout-surface={expertPreview || basicPreparationPreview ? '' : undefined}
            style={{
                position: expertPreview ? 'absolute' : 'fixed',
                left: '0',
                top: '0',
                width: expertPreview
                    ? 'var(--replay-expert-preview-surface-width, 100vw)'
                    : basicPreparationPreview
                        ? 'var(--lgs-basic-replay-preview-surface-width, 100vw)'
                        : '100vw',
                height: expertPreview
                    ? 'var(--replay-expert-preview-surface-height, 100vh)'
                    : basicPreparationPreview
                        ? 'var(--lgs-basic-replay-preview-surface-height, 100vh)'
                        : '100vh',
                pointerEvents: 'none',
                zIndex: 'var(--lgs-video-widgets-zindex)',
                transform: expertPreview
                    ? 'var(--replay-expert-preview-surface-transform, none)'
                    : basicPreparationPreview
                        ? 'var(--lgs-basic-replay-preview-surface-transform, none)'
                        : 'none',
                transformOrigin: 'top left',
                clipPath: expertPreview
                    ? 'var(--replay-expert-preview-surface-clip, inset(50%))'
                    : basicPreparationPreview
                        ? 'var(--lgs-basic-replay-preview-surface-clip, inset(50%))'
                        : 'none',
            }}
        >
            {widgetEntries.map(([key, props]) => (
                <div
                    key={key}
                    style={{pointerEvents: previewOnly ? 'none' : 'auto'}}
                >
                    <DynamicWidget
                        id={key}
                        props={props}
                        onLoadingChange={handleWidgetLoadingChange}
                    />
                </div>
            ))}
            {activeLoadingWidget && boardCenter && sceneTransition?.active !== true && (
                <MapOverlaySurface className="video-widget-loading-indicator lgs-on-map-theme-vars"
                     style={{left: `${boardCenter.left}px`, top: `${boardCenter.top}px`}}
                     role="status"
                     aria-live="polite"
                     aria-busy="true"
                     aria-label={`Loading ${String(activeLoadingWidget)} ...`}>
                    <WaSpinner aria-hidden="true"/>
                    <span className="video-widget-loading-message" aria-hidden="true">
                        <span>{'Loading '}</span>
                        <RollingWidgetName current={String(activeLoadingWidget)}
                            previous={previousLoadingWidget}
                            revision={loadingRevision}/>
                        <span>{' ...'}</span>
                    </span>
                </MapOverlaySurface>
            )}
            </div>
        </WidgetPreviewContext.Provider>,
        portalHost,
    )
})

VideoSceneWidgetsPortal.displayName = 'VideoSceneWidgetsPortal'
