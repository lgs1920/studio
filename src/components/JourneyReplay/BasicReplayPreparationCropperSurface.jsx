/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: BasicReplayPreparationCropperSurface.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {Cropper} from '@Components/ToolsUI/cropper/Cropper'
import {useState} from 'react'

/** Keep Basic Replay crop coordinates in the same logical canvas as the fitted scene surface. */
export const BasicReplayPreparationCropperSurface = ({context, source}) => {
    const [boundsContainer, setBoundsContainer] = useState(null)

    return (
        <div className="lgs-basic-replay-preparation-cropper-surface">
            <div
                className="lgs-basic-replay-preparation-cropper-bounds"
                ref={setBoundsContainer}
                aria-hidden="true"
            />
            {boundsContainer && (
                <div
                    className="lgs-basic-replay-preparation-cropper-content"
                    data-widget-layout-surface=""
                >
                    <Cropper
                        context={context}
                        source={source}
                        boundsContainer={boundsContainer}
                        overlay
                        hideWidgetPanel
                        basicPreparationActive
                        renderRatioWidget={false}
                        className="video-cropper"
                    />
                </div>
            )}
        </div>
    )
}
