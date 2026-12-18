/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: WidgetEditorPanel.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-12-20
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import DrawerFooter                                                                           from '@Components/DrawerFooter'
import {
    EditorSkeleton,
}                                                                                             from '@Components/MainUI/widgets/editor/EditorSkeleton'
import {
    WidgetsOrderingPanelContent,
}                                                                                             from '@Components/MainUI/widgets/ordering/WidgetsOrderingPanelContent'
import {WidgetStabilityIcon}                                                                  from '@Components/MainUI/widgets/WidgetStabilityIcon'
import PanelActions
    from '@Components/PanelsActions'
import {
    COMPASS_WIDGET, CREDITS_WIDGET, LOGO_WIDGET, REPLAY_TIMELINE_WIDGET, SCENE_WIDGETS_BOARD, SETTINGS_EDITOR_DRAWER,
    VIDEO_WIDGETS_BOARD, WIDGET_LAYER_START, WIDGET_LAYER_STEP, WIDGETS_EDITOR_DRAWER,
}   from '@Core/constants'
import {
    WidgetRegistry,
}   from '@Core/ui/widget-manager/registry/WidgetRegistry'
import {
    isReplayVideoWidgetAllowed,
    isReplayVideoWidgetOwnedByMode,
    REPLAY_VIDEO_MODE_BASIC,
    REPLAY_VIDEO_MODE_EXPERT,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {isJourneyReplayBasicMode} from '@Core/ui/replay/ReplayUserModeConstants'

import WaDrawer from '@Components/WaDrawerNonModal'
import {
    WaIcon,
    WaTab,
    WaTabGroup,
    WaTabPanel,
}                                                                     from '@awesome.me/webawesome/dist/react'
import { useOptionalSnapshot }                                        from '@Utils/ValtioUtils'
import { useManagedStylesheet }                                        from '@Utils/useManagedStylesheet'
import classNames                                                     from 'classnames'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal }                                               from 'react-dom'
import { useSnapshot }                                                from 'valtio'
import widgetEditorStylesheetHref                                      from './style.css?url'

const OPEN_COMPASS_SETTINGS_ACTION = 'open-compass-settings'
const WIDGET_EDITOR_STYLESHEET_ID = 'widget-editor-panel'
const WIDGET_CONFIGURATION_FALLBACK = {elements: {}, user: null, default: {}, fallbackPreset: null}

const buildCanvasPreviewBackground = ({renderScene = true} = {}) => {
    try {
        const source = lgs.canvas
        if (!source?.width || !source?.height) {
            return null
        }

        if (renderScene) {
            lgs.scene?.render?.()
        }
        const width = Math.min(source.width, 1024)
        const height = Math.max(1, Math.round(width * source.height / source.width))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d')?.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, height)
        return canvas.toDataURL('image/webp', 0.8)
    }
    catch {
        return null
    }
}

/**
 * Dynamic widget editor panel.
 * Orchestrates dynamic component loading and provides preview and ordering
 * controls for widgets.
 */
export const WidgetEditorPanel = () => {
    const $ui = lgs.stores.ui
    const $drawers = $ui.drawers
    const $video = $ui.video
    const $widget = lgs.stores.ui.widget

    const ui = useSnapshot($ui)
    const drawers = useSnapshot($drawers)
    const video = useSnapshot($video)
    const widget = useSnapshot($widget)
    const replaySettings = useSnapshot(lgs.settings.ui.replay)
    const replay = useSnapshot(lgs.stores.replay)
    const menuSettings = useSnapshot(lgs.editorSettingsProxy.menu)
    const expertPreview = video.replayExpertEditorActive === true
    const basicReplay = !expertPreview && isJourneyReplayBasicMode({settings: replaySettings, replay})

    const [widgetPosition, setWidgetPosition] = useState(null)
    const [data, setData] = useState({name: '', description: '', icon: '', rawIcon: null, type: ''})
    const [EditorComponent, setEditorComponent] = useState(null)
    const [PreviewComponent, setPreviewComponent] = useState(null)
    const [canvasPreviewBg, setCanvasPreviewBg] = useState({entity: null, image: null})

    const cached = ui.widget.cache.get(drawers.entity)
    const _widgetRegistry = useMemo(() => new WidgetRegistry(), [])
    const widgetType = drawers.entity?.split('#')[0] ?? null
    const activeReplayMode = basicReplay ? REPLAY_VIDEO_MODE_BASIC : REPLAY_VIDEO_MODE_EXPERT
    const ownsActiveReplayMode = cached?.widgetsBoard !== VIDEO_WIDGETS_BOARD
        || isReplayVideoWidgetOwnedByMode(drawers.entity, activeReplayMode, cached)
    const widgetConfiguration = useOptionalSnapshot(
        lgs.settings.widgets?.[widgetType]?.configuration,
        WIDGET_CONFIGURATION_FALLBACK,
    )

    const isVisible = drawers.open === WIDGETS_EDITOR_DRAWER && (
        video.editing || cached?.widgetsBoard === SCENE_WIDGETS_BOARD
        || (expertPreview && cached?.widgetsBoard === VIDEO_WIDGETS_BOARD)
    ) && ownsActiveReplayMode
    useManagedStylesheet(WIDGET_EDITOR_STYLESHEET_ID, isVisible ? widgetEditorStylesheetHref : null)

    // Check stacked state via manager instead of snapshot property
    const isStacked = __.ui.drawerManager.isStacked(WIDGETS_EDITOR_DRAWER)
    const editGlobalCompass = drawers.action === 'edit-global-compass'
    const syncGlobalCompass = editGlobalCompass
        || (widgetType === COMPASS_WIDGET && cached?.widgetsBoard === VIDEO_WIDGETS_BOARD)
    const drawerPlacement = menuSettings.drawer
    const currentSnapshotImage = widget.currentSnapshot?.entity === drawers.entity ? widget.currentSnapshot.image : null
    const previewRotation = Number.isFinite(Number(widgetPosition?.rotate)) ? Number(widgetPosition.rotate) : 0
    const previewBg = widgetType === 'profile'
                      ? null
                      : (currentSnapshotImage ||
                         (canvasPreviewBg.entity === drawers.entity ? canvasPreviewBg.image : null))
    const widgetPresetKey = useMemo(() => {
        const element = widgetConfiguration.elements?.[drawers.entity]
        const preset = element
                       ? (element.preset ?? '')
                       : (widgetConfiguration.user?.preset
                          ?? widgetConfiguration.default?.preset
                          ?? widgetConfiguration.fallbackPreset
                          ?? '')

        return `${drawers.entity ?? 'widget'}:${preset}`
    }, [drawers.entity, widgetConfiguration])

    /**
     * Closes the editor and handles the stack via the manager.
     */
    const closeEditorWithManager = useCallback(() => {
        if (editGlobalCompass) {
            __.ui.drawerManager.open(SETTINGS_EDITOR_DRAWER, {
                action: OPEN_COMPASS_SETTINGS_ACTION,
                tab:    'tab-ui',
            })
            if (!expertPreview) {
                window.dispatchEvent(new Event('resize'))
            }
            return
        }

        if (__.ui.drawerManager.isCurrent(WIDGETS_EDITOR_DRAWER)) {
            __.ui.drawerManager.close()
        }
        else if (!isStacked) {
            $drawers.open = null
        }

        if (!expertPreview) {
            window.dispatchEvent(new Event('resize'))
        }
    }, [isStacked, $drawers, editGlobalCompass, expertPreview])

    const closeEditor = useCallback((event) => {
        if (event && event.target.tagName !== 'WA-DRAWER') {
            return
        }
        if (!__.ui.drawerManager.isCurrent(WIDGETS_EDITOR_DRAWER)) {
            return
        }

        closeEditorWithManager()
    }, [closeEditorWithManager])

    /**
     * Prevents default shoelace close behavior to let the manager handle it.
     */
    const handleRequestClose = useCallback((event) => {
        const src = event.detail?.source
        if (src === 'close-button' || src === 'keyboard') {
            closeEditor()
            return
        }
        event.preventDefault()
    }, [closeEditor])

    useEffect(() => {
        let isCurrent = true
        if (drawers.entity && isVisible && cached) {
            const entity = drawers.entity
            const type = entity.split('#')[0]
            const theWidget = __.widgets.get(cached.group).widgets.get(type)
            setData({
                type,
                name: theWidget.name,
                description: theWidget.description,
                icon: theWidget.icon,
                stability: theWidget.stability,
                rawIcon: theWidget.icon,
            })

            const widgetConfig = __.ui.widgetManager.getWidgetConfig(entity)
            setWidgetPosition(widgetConfig ? {rotate: widgetConfig.rotate} : null)

            const editorName = __.app.pascalCase(`${type}Editor`)
            const LazyEditor = _widgetRegistry.getLazyComponent(editorName)
            setEditorComponent(() => LazyEditor || null)

            const previewName = __.app.pascalCase(`${type}Preview`)
            const LazyPreview = _widgetRegistry.getLazyComponent(previewName)
            setPreviewComponent(() => LazyPreview || null)

            void __.ui.widgetManager.getWidgetPosition(entity).then(position => {
                if (isCurrent && position) {
                    setWidgetPosition(position)
                }
            })
        }

        return () => {
            isCurrent = false
        }
    }, [drawers.entity, isVisible, _widgetRegistry, ui.widget.cache, cached])

    useEffect(() => {
        if (!isVisible || currentSnapshotImage) {
            return
        }

        const entity = drawers.entity
        const frame = requestAnimationFrame(() => {
            setCanvasPreviewBg({
                                   entity,
                                   image: buildCanvasPreviewBackground({renderScene: !expertPreview}),
                               })
        })

        return () => cancelAnimationFrame(frame)
    }, [drawers.entity, expertPreview, isVisible, currentSnapshotImage])

    /**
     * @description Retrieves and formats the list of active widgets for the current board
     * @returns {Array} Sorted list of active widget objects
     */
    const activeWidgetsList = useCallback(() => {
        // Safety check: if list or cached data is missing, return empty array
        if (!widget.list || !cached) {
            return []
        }

        return Array.from(widget.list.entries())
            .filter(([id, entry]) => {
                const _widgetType = id.split('#')[0]
                // Safe comparison with the current board
                return entry?.widgetsBoard === cached.widgetsBoard
                    && _widgetType !== CREDITS_WIDGET
                    && _widgetType !== LOGO_WIDGET
                    && (cached.widgetsBoard !== VIDEO_WIDGETS_BOARD
                        || isReplayVideoWidgetAllowed(id, {basicReplay, entry}))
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

                return {
                    id,
                    zIndex: parseInt(_currentZ, 10),
                    type:   _widgetType,
                    fixed:  _instance.fixedPosition ?? false,
                }
            })
            .filter(Boolean)
            .sort((a, b) => b.zIndex - a.zIndex)
    }, [widget.list, cached, basicReplay]) // Use 'cached' as a dependency to react to any change

    const excludedOrderingWidgetTypes = useMemo(
        () => cached?.widgetsBoard === SCENE_WIDGETS_BOARD
            ? [COMPASS_WIDGET, LOGO_WIDGET, REPLAY_TIMELINE_WIDGET]
            : [LOGO_WIDGET],
        [cached?.widgetsBoard],
    )
    const activeWidgets = useMemo(() => activeWidgetsList(), [activeWidgetsList])
    const hasBoardWidgets = activeWidgets.some(widgetEntry => !excludedOrderingWidgetTypes.includes(widgetEntry.type))

    if (!isVisible) {
        return null
    }

    /**
     * Fallback UI for preview loading
     */
    const PreviewLoadingFallback = (
        <div className="lgs-preview-loader-container">
            {data.rawIcon && (
                <WaIcon name={data.rawIcon} beatFade className="lgs-loader-beating-white"/>
            )}
        </div>
    )
    const widgetPreviewPanel = (
        <section
            className="editor-preview-zone lgs-widget-preview"
            data-widget-preview-entity={drawers.entity}
            style={{'--lgs-widget-preview-bg': previewBg ? `url(${previewBg})` : 'none'}}
        >
            <div
                className="lgs-widget-preview-rotation-stage"
                data-widget-preview-rotation-stage
                data-widget-preview-rotation={previewRotation}
                style={{transform: `rotate(${previewRotation}deg)`}}
            >
                <Suspense fallback={PreviewLoadingFallback}>
                    {PreviewComponent ? (
                        <PreviewComponent
                            key={`preview:${widgetPresetKey}`}
                            entity={drawers.entity}
                            data={data}
                            syncGlobalCompass={syncGlobalCompass}
                        />
                    ) : (
                        <div className="default-preview">
                            <WaIcon library="fa" name={data.icon}/>
                        </div>
                    )}
                </Suspense>
            </div>
        </section>
    )
    const widgetOrderingPanel = hasBoardWidgets && (
        <section className="editor-ordering-zone">
            <WidgetsOrderingPanelContent
                widgetsBoard={cached.widgetsBoard}
                excludedWidgetTypes={excludedOrderingWidgetTypes}
                basicReplay={basicReplay}
            />
        </section>
    )

    const drawerRoot = __.ui.drawerManager.drawerRoot
    const content = (
        <WaDrawer
            id={WIDGETS_EDITOR_DRAWER}
            label={data.name}
            open={isVisible}
            modal={false}
            className={classNames({'drawer-is-stacked': isStacked})}
            placement={drawerPlacement}
            onWaAfterHide={handleRequestClose}
            onWaHide={closeEditor}
        >
            {(lgs.stores.ui.widget.list.size > 1 || data.stability === 'experimental') &&
                <div slot="label" className="drawer-header-title">
                    <WaIcon name={data.icon ?? 'square'} variant="regular"/>
                    <span>{data.name}</span>
                    <WidgetStabilityIcon stability={data.stability}/>
                </div>
            }
            <PanelActions stackedPanel={isStacked} onBack={isStacked ? closeEditorWithManager : null}/>

            <div className="drawer-content lgs-editor-layout">
                <div className="editor-header-zones">
                    {expertPreview ? widgetPreviewPanel : (
                        <WaTabGroup className="editor-tabs">
                            <WaTab slot="nav" panel="preview">
                                <WaIcon size="s" name="image"/> Preview
                            </WaTab>

                            {hasBoardWidgets && (
                                <WaTab slot="nav" panel="ordering">
                                    <WaIcon size="s" name="layer"/> Widgets
                                </WaTab>
                            )}

                            <WaTabPanel name="preview">
                                {widgetPreviewPanel}
                            </WaTabPanel>
                            {hasBoardWidgets && (
                                <WaTabPanel name="ordering">
                                    {widgetOrderingPanel}
                                </WaTabPanel>
                            )}
                        </WaTabGroup>
                    )}
                </div>

                <div className="editor-body-zone">
                    <div className="editor-form-content">
                        <Suspense fallback={<EditorSkeleton type="preview"/>}>
                            {EditorComponent ? (
                                <EditorComponent
                                    key={`editor:${widgetPresetKey}`}
                                    entity={drawers.entity}
                                    widgetData={data}
                                    position={widgetPosition}
                                    syncGlobalCompass={syncGlobalCompass}
                                />
                            ) : (
                                 <div className="error-placeholder">
                                     Component for "{data.type}" not found.
                                 </div>
                             )}
                        </Suspense>
                    </div>
                </div>
            </div>
            <DrawerFooter slot="footer"/>
        </WaDrawer>
    )
    return drawerRoot ? createPortal(content, drawerRoot) : content

}
