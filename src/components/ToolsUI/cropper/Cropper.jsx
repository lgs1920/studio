/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: Cropper.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-07-14
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { WidgetsPanel } from '@Components/MainUI/widgets/WidgetsPanel'
import { CropRatioEditorWidget } from '@Components/ToolsUI/cropper/widgets/CropRatioEditorWidget'
/**
 * Cropper component for interactive crop region selection over canvas, video, or image elements.
 * Provides a draggable and resizable crop area with visual feedback and center alignment guides.
 * @component
 * @param {Object} props - Component properties
 * @param {HTMLCanvasElement|HTMLVideoElement|HTMLImageElement} props.source - Element to crop
 * @param {HTMLElement} [props.container] - Container for bounds (defaults to source)
 * @param {HTMLElement|null} [props.boundsContainer=null] - Optional unscaled crop bounds container.
 * @param {string} [props.className=''] - Additional CSS classes for crop zone
 * @param {Object} props.store - Valtio store for cropper state
 * @param {Object} [props.options={}] - Configuration options for CropperHandler
 * @param {JSX.Element|string} [props.children] - Additional UI elements (e.g., CTA buttons)
 * @param {boolean} [props.renderRatioWidget=true] - Whether to render the standalone ratio widget.
 * @param {boolean} [props.forceInteractiveCrop=false] - Whether to render and enable the resizable crop widget outside editing mode.
 * @param {boolean} [props.blockOutsideCrop=true] - Whether to block pointer input outside the crop window.
 * @returns {JSX.Element|null} Cropper UI or null if source is not loaded
 */
import { DefinedCropZone }                                                                  from '@Components/ToolsUI/cropper/widgets/DefinedCropZone'
import { JOURNEY_WIDGETS, MULTI_PURPOSE_WIDGETS } from '@Core/constants'
import { memo, useEffect, useRef, useState } from 'react'
import { useSnapshot } from 'valtio'
import { buildCropOverlayBlockers } from './cropOverlayBlockers'
import { CropZoneWidget }        from './widgets/CropZoneWidget'
import { CropZoneInfoPopup }     from './widgets/CropZoneInfoPopup'
import './style.css'

export const Cropper = memo(({overlay = false, hideWidgetPanel = false, basicPreparationActive = false, className = '', context, options = {}, children, renderRatioWidget = true, boundsContainer = null, forceInteractiveCrop = false, blockOutsideCrop = true}) => {

    const _cropperContainer = useRef(null)
    const _overlay = useRef(null)
    const cropper = useSnapshot(context)
    const video = useSnapshot(lgs.stores.ui.video)
    const replay = useSnapshot(lgs.stores.replay)
    const [overlayElement, setOverlayElement] = useState(null)
    const [crop, setCrop] = useState(() => {
        const config = __.ui.widgetManager.getWidgetConfig(context.id)
        return config?.cropDimensions
               ? {...config.cropDimensions}
               : {left: 0, top: 0, width: 0, height: 0}
    })
    const captureActive = Boolean(video.preRecording || video.exporting || video.snapshot || video.finalizing)
    const interactiveCrop = forceInteractiveCrop
                            || cropper.ratioEditor === true
                            || basicPreparationActive === true
                            || (video.editing === true && replay.recordingSync === true)

    useEffect(() => {
        if (_overlay.current) {
            setOverlayElement(_overlay.current)
        }
    }, [overlay])

    useEffect(() => {
        const syncCrop = () => {
            const config = __.ui.widgetManager.getWidgetConfig(context.id)
            const next = config?.cropDimensions
                         ? {...config.cropDimensions}
                         : {left: 0, top: 0, width: 0, height: 0}
            setCrop(current => (
                                   current.left === next.left &&
                                   current.top === next.top &&
                                   current.width === next.width &&
                                   current.height === next.height
                               ) ? current : next)
        }

        syncCrop()

        const handleCropUpdate = (event) => {
            if (!event?.detail || event.detail.id === context.id) {
                syncCrop()
            }
        }

        document.addEventListener('onCropUpdate', handleCropUpdate)
        return () => document.removeEventListener('onCropUpdate', handleCropUpdate)
    }, [context.id])

    const cropOverlayBlockers = blockOutsideCrop ? buildCropOverlayBlockers(crop) : []

    return (
        <>
            {overlayElement && cropper.ratioEditor && renderRatioWidget &&
                <CropRatioEditorWidget context={context} id="crop-ratio-editor"/>
            }

            <div
                ref={_cropperContainer}
                className="crop-container lgs-on-map-theme-vars"
                style={{
                    // Keep the cropper pass-through so Cesium only receives input inside the crop window.
                    pointerEvents: 'none',
                }}
            >
            {overlayElement && !interactiveCrop && (
                    <DefinedCropZone
                        className={[className, cropper.ratioEditor ? 'defined-crop-zone-hidden' : ''].filter(Boolean).join(' ')}
                        infoPosition={options.infoPosition}
                        infoComponent={options.infoComponent}
                        overlay={overlayElement}
                        context={context}>
                    </DefinedCropZone>
                )}
            {overlayElement && interactiveCrop && (
                        <CropZoneWidget
                            className={className}
                            containerClassName="crop-moveable-container-on-map"
                            moveableClassName="lgs-on-map-theme-vars crop-moveable-on-map"
                            infoPosition={options.infoPosition}
                            infoComponent={options.infoComponent}
                            overlay={overlayElement}
                            context={context}
                            boundsContainer={boundsContainer}
                            allowInteractionDuringReplay={forceInteractiveCrop}
                            cropDimensions={crop}
                            selectionRequestKey={cropper.selectionRequestKey ?? 0}
                        />
                )}
                {overlay && (
                    <div
                        className="crop-overlay wa-theme-lgs1920-on-map"
                        ref={_overlay}
                        style={{
                            // The overlay remains visual only. Transparent blockers handle hit-testing outside the crop.
                            pointerEvents: 'none',
                        }}
                    />
                )}
                {overlay && cropOverlayBlockers.length > 0 && (
                    <div className="crop-overlay-blockers" aria-hidden="true">
                        {cropOverlayBlockers.map(blocker => (
                            <div key={blocker.className} className={blocker.className} style={blocker.style}/>
                        ))}
                    </div>
                )}
                {children}
                {!captureActive && !hideWidgetPanel && !basicPreparationActive && (
                    <WidgetsPanel id="widget-deck" context={context} groups={[MULTI_PURPOSE_WIDGETS, JOURNEY_WIDGETS]}/>
                )}
            </div>
            {(options.infoPosition || options.infoComponent) && (
                <CropZoneInfoPopup id={context.id} infoComponent={options.infoComponent} showDimensions={options.infoPosition}/>
            )}
        </>
    )
})
