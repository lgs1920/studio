/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: BasicReplayVideoPreparationHeader.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VideoRecordingSettingsToolbar} from '@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar'
import {ReplayVideoPreparationHeader} from '@Components/JourneyReplay/ReplayVideoPreparationHeader'
import {ReplayDisplayMenu} from '@Components/MainUI/widgets/ReplayDisplayMenu'
import {resolveBasicReplayPreparationVideoSummary} from '@Core/ui/replay/ReplayVideoPreparationSummary'
import {fitReplayExpertPreview} from './replayExpertPreviewLayout'
import {requestSceneRender} from '@Utils/cesium/SceneRenderScheduler'
import {useOptionalSnapshot} from '@Utils/ValtioUtils'
import {useLayoutEffect} from 'react'

/**
 * Render the shared preparation header with the active Basic Replay settings and actions.
 * @returns {import('react').ReactElement|null} The Basic Replay preparation header when preparation is active.
 */
export const BasicReplayVideoPreparationHeader = () => {
    const app = globalThis.lgs
    const main = useOptionalSnapshot(app?.stores?.main)
    const replay = useOptionalSnapshot(app?.stores?.replay)
    const video = useOptionalSnapshot(app?.stores?.ui?.video)
    const uiSettings = useOptionalSnapshot(app?.settings?.ui)
    const replaySettings = uiSettings?.replay
    const videoSettings = uiSettings?.video

    const videoCaptureActive = video.preRecording === true
        || video.exporting === true
        || video.snapshot === true
        || video.finalizing === true
    const preparationHeaderVisible = video.editing === true
        && replay.basicPreparationActive === true
        && !videoCaptureActive
    const headerPosition = replaySettings?.preparationHeaderPosition === 'bottom' ? 'bottom' : 'top'

    useLayoutEffect(() => {
        if (!preparationHeaderVisible) {
            return undefined
        }

        const appContainer = document.getElementById('lgs1920-container')
        if (!appContainer) {
            return undefined
        }

        appContainer.classList.add('lgs-basic-replay-preparation-active')
        appContainer.classList.toggle(
            'lgs-basic-replay-preparation-header-bottom',
            headerPosition === 'bottom',
        )
        const body = document.body
        const viewer = globalThis.lgs?.viewer
        const surfaceElement = viewer?.container
        const canvas = viewer?.scene?.canvas
        const viewport = {width: canvas?.clientWidth, height: canvas?.clientHeight}
        const header = document.querySelector('.replay-video-preparation-header--overlay')
        const hadLayoutSurfaceAttribute = surfaceElement?.hasAttribute('data-widget-layout-surface') === true
        let resizeObserver = null
        let updatePreviewLayout = null

        if (surfaceElement && viewport.width > 0 && viewport.height > 0 && header) {
            body.classList.add('lgs-basic-replay-preparation-preview-active')
            surfaceElement.classList.add('lgs-basic-replay-preparation-preview-surface')
            surfaceElement.setAttribute('data-widget-layout-surface', '')

            /** Fit the fixed Cesium canvas and its overlays into the space left by the header. */
            updatePreviewLayout = () => {
                const headerBounds = header.getBoundingClientRect()

                const area = headerPosition === 'bottom'
                    ? {
                        left: 0,
                        top: 0,
                        width: window.innerWidth,
                        height: headerBounds.top,
                    }
                    : {
                        left: 0,
                        top: headerBounds.bottom,
                        width: window.innerWidth,
                        height: window.innerHeight - headerBounds.bottom,
                    }
                const layout = fitReplayExpertPreview(viewport, area, area.width / area.height)
                if (!layout) {
                    return
                }

                const transform = `translate(${layout.viewer.left}px, ${layout.viewer.top}px) scale(${layout.scale})`
                const clip = `inset(${layout.viewer.blockInset}px ${layout.viewer.inlineInset}px)`
                // Preserve logical dimensions for overlays and size Cesium to its displayed canvas bounds.
                body.style.setProperty('--lgs-basic-replay-preview-surface-width', `${viewport.width}px`)
                body.style.setProperty('--lgs-basic-replay-preview-surface-height', `${viewport.height}px`)
                body.style.setProperty('--lgs-basic-replay-preview-surface-transform', transform)
                body.style.setProperty('--lgs-basic-replay-preview-surface-clip', clip)
                body.style.setProperty('--lgs-basic-replay-preview-viewer-left', `${layout.viewer.left}px`)
                body.style.setProperty('--lgs-basic-replay-preview-viewer-top', `${layout.viewer.top}px`)
                body.style.setProperty('--lgs-basic-replay-preview-viewer-width', `${viewport.width * layout.scale}px`)
                body.style.setProperty('--lgs-basic-replay-preview-viewer-height', `${viewport.height * layout.scale}px`)
                body.style.setProperty(
                    '--lgs-basic-replay-preview-viewer-clip',
                    `inset(${layout.viewer.blockInset * layout.scale}px ${layout.viewer.inlineInset * layout.scale}px)`,
                )
                viewer?.forceResize?.()
            }

            updatePreviewLayout()
            resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(updatePreviewLayout) : null
            if (header) {
                resizeObserver?.observe(header)
            }
            window.addEventListener('resize', updatePreviewLayout)
        }

        return () => {
            resizeObserver?.disconnect()
            if (updatePreviewLayout) {
                window.removeEventListener('resize', updatePreviewLayout)
            }
            if (surfaceElement) {
                surfaceElement.classList.remove('lgs-basic-replay-preparation-preview-surface')
                if (!hadLayoutSurfaceAttribute) {
                    surfaceElement.removeAttribute('data-widget-layout-surface')
                }
            }
            for (const property of [
                '--lgs-basic-replay-preview-surface-width',
                '--lgs-basic-replay-preview-surface-height',
                '--lgs-basic-replay-preview-surface-transform',
                '--lgs-basic-replay-preview-surface-clip',
                '--lgs-basic-replay-preview-viewer-left',
                '--lgs-basic-replay-preview-viewer-top',
                '--lgs-basic-replay-preview-viewer-width',
                '--lgs-basic-replay-preview-viewer-height',
                '--lgs-basic-replay-preview-viewer-clip',
            ]) {
                body.style.removeProperty(property)
            }
            body.classList.remove('lgs-basic-replay-preparation-preview-active')
            appContainer.classList.remove('lgs-basic-replay-preparation-active')
            appContainer.classList.remove('lgs-basic-replay-preparation-header-bottom')
            if (viewer && !viewer.isDestroyed?.()) {
                viewer.forceResize?.()
                requestSceneRender(viewer.scene)
            }
        }
    }, [headerPosition, preparationHeaderVisible])

    if (!preparationHeaderVisible) {
        return null
    }

    const journey = main.theJourney ?? app?.theJourney ?? null
    const title = main.theTrack?.title
        ?? journey?.title
        ?? journey?.name
        ?? journey?.slug
        ?? 'Journey preview'
    const summary = resolveBasicReplayPreparationVideoSummary({
        journey,
        replay,
        video,
        videoSettings,
        replaySettings,
        videoFormats: app?.configuration?.videoFormats ?? [],
    })

    return (
        <ReplayVideoPreparationHeader
            title={title}
            placement="overlay"
            position={headerPosition}
            summaryItems={summary.summaryItems}
            actions={(
                <>
                    <ReplayDisplayMenu placement={headerPosition === 'bottom' ? 'top-start' : 'bottom-start'}/>
                    <VideoRecordingSettingsToolbar
                        mainTheme
                        mode="actions"
                        showReplaySummary={false}
                        showActionLabels
                    />
                </>
            )}
        />
    )
}
