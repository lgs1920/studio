/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ToolsUI.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-08-19
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { CameraAndTargetPanel }     from '@Components/cesium/CameraAndTargetPanel/CameraAndTargetPanel'
import { VideoRecordingSettingsWidget } from '@Components/MainUI/video/toolbox/VideoRecordingSettingsWidget'
import { VideoSettingsInfo }    from '@Components/MainUI/video/VideoSettingsInfo'
import { WeatherSolarTimestampWidget } from '@Components/MainUI/widgets/list/WeatherSolarTimestampWidget'
import { SceneWidgetsRenderer } from '@Components/MainUI/widgets/SceneWidgetsRenderer'
import { DockedWidgetDrawer } from '@Components/MainUI/widgets/DockedWidgetDrawer'
import { DetachedWidgetPortal } from '@Components/MainUI/widgets/DetachedWidgetPortal'
import { WidgetContextMenu }    from '@Components/MainUI/widgets/WidgetContextMenu'
import { Cropper }           from '@Components/ToolsUI/cropper/Cropper'
import { VideoRecordingScreenArea } from '@Components/MainUI/video/VideoRecordingScreenArea'
import {VideoSceneWidgetsPortal} from '@Components/MainUI/video/VideoSceneWidgetsPortal'
import {ReplayWidgetGuides} from '@Components/MainUI/video/ReplayWidgetGuides'
import {WidgetGridOverlay} from '@Components/MainUI/widgets/WidgetGridOverlay'
import {BasicReplayPreparationCropperSurface} from '@Components/JourneyReplay/BasicReplayPreparationCropperSurface'
import {BasicReplayVideoPreparationHeader} from '@Components/JourneyReplay/BasicReplayVideoPreparationHeader'
import {ReplayExpertEditor} from '@Components/JourneyReplay/ReplayExpertEditor'
import {
    JOURNEY_TOOLBAR_WIDGET,
    VIDEO_WIDGETS_BOARD,
} from '@Core/constants'
import {isReplayExpertEditorOpen} from '@Core/ui/replay/ReplayUserModeConstants'
import {
    resetReplayPreparationMapStart,
    scheduleReplayPreparationEntry,
} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import {updateReplaySceneTransitionStep} from '@Core/ui/replay/ReplaySceneTransition'
import { JourneyToolbarWidget }     from '@Editor/JourneyToolbarWidget'
import { useEffect, useRef } from 'react'
import { useSnapshot }              from 'valtio'
import {hydrateDockedWidget} from '@Core/ui/widget-manager/WidgetDockManager'

export const ToolsUI = () => {
    const {usage} = useSnapshot(lgs.settings.ui.journeyToolbar)
    const {video} = useSnapshot(lgs.stores.ui)
    const replay = useSnapshot(lgs.stores.replay)
    const main = useSnapshot(lgs.stores.main)
    const $cropper = lgs.stores.ui.video.cropper
    const _journeyToolbarHiddenByVideoCapture = useRef(false)
    const _replayPreparationActive = useRef(false)
    const expertEditorOpen = isReplayExpertEditorOpen(video, replay)
    const videoWidgetsActive = video.editing || video.preRecording || video.exporting
        || video.snapshot || video.finalizing

    const preparationActive = video.editing
        && (replay.recordingSync === true || replay.basicPreparationActive === true)
        && !(video.preRecording || video.exporting || video.snapshot || video.finalizing)

    useEffect(() => {
        const captureActive = video.preRecording || video.exporting || video.recording || video.snapshot || video.finalizing
        const replayPlaying = replay.active || replay.playing || replay.paused

        if (captureActive && !_journeyToolbarHiddenByVideoCapture.current
            && !__.ui.replay?.isJourneyToolbarTemporarilyHidden?.()) {
            __.ui.replay?.hideJourneyToolbarVisibility?.()
            _journeyToolbarHiddenByVideoCapture.current = true
        }

        if (!captureActive && _journeyToolbarHiddenByVideoCapture.current && !replayPlaying) {
            __.ui.replay?.restoreJourneyToolbarVisibility?.()
            _journeyToolbarHiddenByVideoCapture.current = false
        }
    }, [replay.active, replay.paused, replay.playing, video.preRecording, video.exporting, video.recording, video.snapshot, video.finalizing])

    useEffect(() => {
        if (!preparationActive) {
            if (_replayPreparationActive.current) {
                resetReplayPreparationMapStart()
            }
            _replayPreparationActive.current = false
            return undefined
        }

        _replayPreparationActive.current = true
        let transitionActive = true
        const selectedJourney = lgs.stores.main?.theJourney ?? lgs.theJourney
        const sceneTransition = lgs.stores.ui.video.replaySceneTransition
        const sceneTransitionRevision = sceneTransition?.active === true && sceneTransition.phase === 'loading'
            ? sceneTransition.revision
            : null
        if (sceneTransitionRevision !== null) {
            updateReplaySceneTransitionStep(sceneTransitionRevision, 'Positioning Replay camera…')
        }
        scheduleReplayPreparationEntry({
            source: 'tools-ui',
            journey: selectedJourney,
            waitForCubeMapStart: true,
            sceneTransitionRevision,
            shouldApply: () => transitionActive
                           && (lgs.stores.main?.theJourney ?? lgs.theJourney) === selectedJourney
                           && lgs.stores.ui.video.editing === true
                           && !lgs.stores.ui.video.preRecording
                           && !lgs.stores.ui.video.exporting
                           && !lgs.stores.ui.video.snapshot
                           && !lgs.stores.ui.video.finalizing
                           && (lgs.stores.replay.recordingSync === true
                               || lgs.stores.replay.basicPreparationActive === true),
        })

        return () => {
            transitionActive = false
        }
    }, [preparationActive, main.theJourney?.slug])

    useEffect(() => {
        const appContainer = document.getElementById('lgs1920-container')
        if (!appContainer) {
            return undefined
        }

        const cropInputMode = video.editing
            || video.preRecording
            || video.exporting
            || video.snapshot
            || video.finalizing
        appContainer.classList.toggle('lgs-video-crop-input-mode', cropInputMode)

        return () => appContainer.classList.remove('lgs-video-crop-input-mode')
    }, [video.editing, video.preRecording, video.exporting, video.snapshot, video.finalizing])

    useEffect(() => {
        if (video.editing !== true || video.timelinePreviewActive !== true) {
            return
        }

        hydrateDockedWidget()
    }, [video.editing, video.timelinePreviewActive])

    return (
        <div id="lgs-tools-ui">
            {expertEditorOpen ? (
                <ReplayExpertEditor/>
            ) : video.editing ? (
                <>
                    {replay.basicPreparationActive === true ? (
                        <BasicReplayPreparationCropperSurface
                            key={main.theJourney?.slug ?? 'no-journey'}
                            context={$cropper}
                            source={lgs.canvas}
                        />
                    ) : (
                        <Cropper key={main.theJourney?.slug ?? 'no-journey'} overlay source={lgs.canvas}
                                 context={$cropper} className="video-cropper"
                                 renderRatioWidget={false}
                                 options={{infoComponent: <VideoSettingsInfo/>}}/>
                    )}
                    <ReplayWidgetGuides/>
                    {replay.basicPreparationActive === true && <WidgetGridOverlay widgetsBoard={VIDEO_WIDGETS_BOARD}/>}
                    {replay.basicPreparationActive === true && <BasicReplayVideoPreparationHeader/>}
                    {!(video.timelinePreviewActive === true && replay.recordingSync === true) && (
                        replay.basicPreparationActive !== true && (
                            <VideoRecordingSettingsWidget id="video-recording-settings-widget"/>
                        )
                    )}
                    <WidgetContextMenu/>
                </>
            ) : (

                <>
                    {(video.preRecording || video.exporting || video.snapshot || video.finalizing) &&
                        <VideoRecordingScreenArea/>}
                    <CameraAndTargetPanel/>
                    {usage && <JourneyToolbarWidget id={JOURNEY_TOOLBAR_WIDGET}/>}
                 </>
             )}

            {videoWidgetsActive && <VideoSceneWidgetsPortal context={$cropper}/>}
            {!expertEditorOpen && <SceneWidgetsRenderer/>}
            <WeatherSolarTimestampWidget/>
            {!expertEditorOpen && <DockedWidgetDrawer/>}
            {!expertEditorOpen && <DetachedWidgetPortal/>}
        </div>
    )
}
