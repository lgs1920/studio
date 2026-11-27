/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayVideoSettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-27
 * Last modified: 2026-11-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VideoRecordingSettingsMenuContent} from '@Components/MainUI/video/toolbox/VideoRecordingSettingsMenus'
import {VideoExportRenderOptions} from '@Components/MainUI/video/toolbox/VideoExportRenderOptions'
import {VIDEO_CROP_ZONE} from '@Core/constants'
import {WaDivider, WaIcon} from '@awesome.me/webawesome/dist/react'

/** Render Expert Replay video output controls within the preparation panel. */
export const JourneyReplayVideoSettings = () => {
    const $cropper = lgs.stores.ui.video.cropper

    return (
        <div className="replay-video-settings">
            <section className="replay-video-settings__section" aria-label="Quality">
                <h3 className="replay-video-settings__heading">
                    <WaIcon name="ranking-star" variant="regular" label=""/>
                    <span>{'Quality'}</span>
                </h3>
                <div className="replay-video-settings__controls">
                    <VideoRecordingSettingsMenuContent menu="preset"
                                                       context={$cropper}
                                                       cropzoneId={VIDEO_CROP_ZONE}
                                                       compactBasic
                                                       basicDrawer
                                                       idPrefix="expert-replay-video-preset"
                                                       mainTheme/>
                    <VideoExportRenderOptions basicReplay basicReplayGroup="quality"/>
                </div>
            </section>
            <WaDivider/>
            <section className="replay-video-settings__section" aria-label="Video format">
                <h3 className="replay-video-settings__heading">
                    <WaIcon name="crop-simple" variant="regular" label=""/>
                    <span>{'Video format'}</span>
                </h3>
                <div className="replay-video-settings__controls">
                    <VideoRecordingSettingsMenuContent menu="ratio"
                                                       context={$cropper}
                                                       cropzoneId={VIDEO_CROP_ZONE}
                                                       unifiedChoices
                                                       mainTheme/>
                    <VideoExportRenderOptions basicReplay basicReplayGroup="video"/>
                </div>
            </section>
            <WaDivider/>
            <section className="replay-video-settings__section" aria-label="Map export loading">
                <h3 className="replay-video-settings__heading">
                    <WaIcon name="spinner-scale" variant="regular" label=""/>
                    <span>{'Map loading'}</span>
                </h3>
                <VideoExportRenderOptions basicReplay basicReplayGroup="duration"/>
            </section>
        </div>
    )
}
