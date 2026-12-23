/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertPreviewCropZone.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-30
 * Last modified: 2026-12-23
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VideoSettingsInfo} from '@Components/MainUI/video/VideoSettingsInfo'
import {Cropper} from '@Components/ToolsUI/cropper/Cropper'
import {VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {useCallback, useEffect, useRef, useState} from 'react'

/**
 * Mount the production Cropper and the live video-widget board in the Expert preview.
 * Cropper coordinates remain in the original viewer's logical pixel space while
 * the visual layer follows the viewer's preview transform.
 * @param {Object} props - Preview crop-zone properties.
 * @param {Object} props.context - Cropper Valtio context.
 * @returns {JSX.Element} Interactive crop layer and its video-widget bounds.
 */
export const ReplayExpertPreviewCropZone = ({context}) => {
    const [boundsContainer, setBoundsContainer] = useState(null)
    const _cropperSurface = useRef(null)
    const _videoWidgetBounds = useRef(null)

    /** Keep the production Cropper mounted only after its logical bounds exist. */
    const setBoundsContainerElement = useCallback(element => {
        setBoundsContainer(current => current === element ? current : element)
    }, [])

    useEffect(() => {
        const board = _videoWidgetBounds.current
        const cropperSurface = _cropperSurface.current
        if (!board || !cropperSurface) {
            return undefined
        }

        /** Mirror the production crop dimensions onto the video widget board. */
        const updateBounds = (crop = globalThis.__?.ui?.widgetManager?.getWidgetConfig?.(context.id)?.cropDimensions) => {
            if (!crop || !(crop.width > 0) || !(crop.height > 0)) {
                return
            }

            const nextStyles = {
                left: `${crop.left}px`,
                top: `${crop.top}px`,
                width: `${crop.width}px`,
                height: `${crop.height}px`,
            }
            if (Object.entries(nextStyles).some(([property, value]) => board.style[property] !== value)) {
                Object.assign(board.style, nextStyles)
            }
        }

        /** Publish a committed or in-progress crop to the dependent video widgets. */
        const handleCropUpdate = event => {
            if (event?.detail?.id === context.id) {
                updateBounds(event.detail.crop)
            }
        }

        const observer = new MutationObserver(() => updateBounds())
        observer.observe(cropperSurface, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style'],
        })
        document.addEventListener('onCropUpdate', handleCropUpdate)
        updateBounds()

        return () => {
            observer.disconnect()
            document.removeEventListener('onCropUpdate', handleCropUpdate)
        }
    }, [boundsContainer, context.id])

    return (
        <>
            <div className="replay-expert-editor__cropper-surface">
                <div
                    className="replay-expert-editor__cropper-bounds"
                    ref={setBoundsContainerElement}
                    aria-hidden="true"
                />
                {boundsContainer && (
                    <div
                        className="replay-expert-editor__cropper-content"
                        data-widget-layout-surface=""
                        ref={_cropperSurface}
                    >
                        <Cropper
                            context={context}
                            boundsContainer={boundsContainer}
                            overlay
                            blockOutsideCrop={false}
                            forceInteractiveCrop
                            hideWidgetPanel
                            renderRatioWidget={false}
                            className="video-cropper"
                            options={{infoComponent: <VideoSettingsInfo/>}}
                        />
                    </div>
                )}
            </div>
            <div className="replay-expert-editor__viewer-frame" aria-hidden="true">
                <span className="replay-expert-editor__viewer-frame-edge replay-expert-editor__viewer-frame-edge--top" data-viewer-frame-edge="top"/>
                <span className="replay-expert-editor__viewer-frame-edge replay-expert-editor__viewer-frame-edge--right" data-viewer-frame-edge="right"/>
                <span className="replay-expert-editor__viewer-frame-edge replay-expert-editor__viewer-frame-edge--bottom" data-viewer-frame-edge="bottom"/>
                <span className="replay-expert-editor__viewer-frame-edge replay-expert-editor__viewer-frame-edge--left" data-viewer-frame-edge="left"/>
            </div>
            <div
                className="replay-expert-editor__video-widget-bounds defined"
                data-replay-expert-preview-video-board={VIDEO_WIDGETS_BOARD}
                ref={_videoWidgetBounds}
                aria-hidden="true"
            />
        </>
    )
}
