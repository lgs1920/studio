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
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BasicReplaySettingsRow} from '@Components/MainUI/video/toolbox/BasicReplaySettingsRow'
import {VideoRecordingSettingsMenuContent} from '@Components/MainUI/video/toolbox/VideoRecordingSettingsMenus'
import {VideoExportRenderOptions} from '@Components/MainUI/video/toolbox/VideoExportRenderOptions'
import {VIDEO_CROP_ZONE} from '@Core/constants'
import {WaDivider} from '@awesome.me/webawesome/dist/react'

/** Render Expert Replay video output controls within the preparation panel. */
export const JourneyReplayVideoSettings = () => {
    const $cropper = lgs.stores.ui.video.cropper

    return (
        <div className="basic-replay-settings-drawer wa-theme-lgs1920">
            <div className="video-recording-settings-popup video-recording-settings-popup--basic lgs-card wa-theme-lgs1920">
                <div className="basic-replay-settings-scroll-content">
                    <div className="basic-replay-settings-core">
                        <section className="basic-replay-settings-video" aria-label="Video settings">
                            <BasicReplaySettingsRow label="Ratio" icon="crop-simple">
                                <VideoRecordingSettingsMenuContent menu="ratio"
                                                                   context={$cropper}
                                                                   cropzoneId={VIDEO_CROP_ZONE}
                                                                   unifiedChoices
                                                                   mainTheme/>
                            </BasicReplaySettingsRow>
                            <VideoExportRenderOptions basicReplay basicReplayGroup="video"/>
                        </section>
                        <WaDivider className="basic-replay-settings-divider"/>
                        <div className="basic-replay-settings-quality">
                            <BasicReplaySettingsRow label="Quality" icon="ranking-star">
                                <VideoRecordingSettingsMenuContent menu="preset"
                                                                   context={$cropper}
                                                                   cropzoneId={VIDEO_CROP_ZONE}
                                                                   compactBasic
                                                                   basicDrawer
                                                                   idPrefix="expert-replay-video-preset"
                                                                   mainTheme/>
                            </BasicReplaySettingsRow>
                            <VideoExportRenderOptions basicReplay basicReplayGroup="duration"/>
                            <VideoExportRenderOptions basicReplay basicReplayGroup="quality"/>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
