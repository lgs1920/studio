/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplaySceneLoadingOverlay.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-21
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {memo} from 'react'
import {createPortal} from 'react-dom'
import {useSnapshot} from 'valtio'
import {WelcomeHeroRoute} from '@Components/MainUI/WelcomeHeroRoute'
import './style.css'

/**
 * Render the current splash-style line and roll its previous text upward.
 * @param {{current: string, previous: string|null, revision: number, className?: string}} props - Current line content and animation state.
 * @returns {import('react').ReactElement} Splash-style rolling label.
 */
const RollingSplashLabels = ({current, previous, revision, className = ''}) => (
    <span className={`replay-scene-loading-roller${className ? ` ${className}` : ''}`}>
        {previous !== null && previous !== undefined && (
            <span
                key={`previous-${revision}`}
                className="replay-scene-loading-roller__label replay-scene-loading-roller__label-out"
            >
                {previous}
            </span>
        )}
        <span
            key={`current-${revision}`}
            className="replay-scene-loading-roller__label replay-scene-loading-roller__label-in"
        >
            {current}
        </span>
    </span>
)

/** Cover the Replay view while its scene or widgets are loading or unloading. */
export const ReplaySceneLoadingOverlay = memo(() => {
    const video = useSnapshot(lgs.stores.ui.video)
    const transition = video.replaySceneTransition
    if (typeof document === 'undefined' || !document.body) {
        return null
    }

    const isVisible = Boolean(transition?.active && transition.visible !== false)
    const isUnloading = transition?.phase === 'unloading'
    const stageMessage = transition?.stageMessage ?? 'Preparing Replay scene…'
    const previousStageMessage = transition?.previousStageMessage
    const stageRevision = transition?.stageRevision ?? 0
    const widgetMessage = transition?.widgetMessage
    const currentWidget = widgetMessage?.current
    const previousWidget = widgetMessage?.previous
    const widgetRevision = widgetMessage?.revision ?? 0
    const showWidgetLoading = !isUnloading
        && transition?.widgetLoadingActive === true
        && Boolean(currentWidget)
    const accessibilityStatus = isUnloading || !showWidgetLoading ? stageMessage
        : `${stageMessage} Loading ${currentWidget}…`

    return createPortal(
        <div
            className={`replay-scene-loading-overlay${isVisible ? ' is-active' : ''}`}
            role={isVisible ? 'status' : undefined}
            aria-live={isVisible ? 'polite' : undefined}
            aria-busy={isVisible ? 'true' : undefined}
            aria-label={isVisible ? accessibilityStatus : undefined}
            aria-hidden={!isVisible}
        >
            <div className="replay-scene-loading-content">
                <div className="replay-scene-loading-steps" aria-hidden="true">
                    <p className="replay-scene-loading-line replay-scene-loading-step">
                        <RollingSplashLabels
                            current={stageMessage}
                            previous={previousStageMessage}
                            revision={stageRevision}
                        />
                    </p>
                    {showWidgetLoading && (
                        <p className="replay-scene-loading-line replay-scene-loading-widget-step">
                            <span>Loading</span>
                            <RollingSplashLabels
                                current={currentWidget}
                                previous={previousWidget}
                                revision={widgetRevision}
                                className="replay-scene-loading-widget-name"
                            />
                            <span>…</span>
                        </p>
                    )}
                </div>
                <div className="replay-scene-loading-route-frame">
                    <WelcomeHeroRoute
                        active={isVisible}
                        fitRouteInsideCanvas
                        markerScale={0.65}
                        showPoiMarkers={false}
                    />
                </div>
            </div>
        </div>,
        document.body,
    )
})

ReplaySceneLoadingOverlay.displayName = 'ReplaySceneLoadingOverlay'
