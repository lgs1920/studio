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
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { CameraAndTargetPanel }     from '@Components/cesium/CameraAndTargetPanel/CameraAndTargetPanel'
import { VideoRecordingSettingsWidget } from '@Components/MainUI/video/toolbox/VideoRecordingSettingsWidget'
import { DynamicWidget } from '@Components/MainUI/widgets/DynamicWidget'
import { VideoSettingsInfo }    from '@Components/MainUI/video/VideoSettingsInfo'
import { SceneWidgetsRenderer } from '@Components/MainUI/widgets/SceneWidgetsRenderer'
import { DockedWidgetDrawer } from '@Components/MainUI/widgets/DockedWidgetDrawer'
import { DetachedWidgetPortal } from '@Components/MainUI/widgets/DetachedWidgetPortal'
import { WidgetContextMenu }    from '@Components/MainUI/widgets/WidgetContextMenu'
import { Cropper }           from '@Components/ToolsUI/cropper/Cropper'
import { VideoRecordingScreenArea } from '@Components/MainUI/video/VideoRecordingScreenArea'
import {VideoSceneWidgetsPortal} from '@Components/MainUI/video/VideoSceneWidgetsPortal'
import {ReplayWidgetGuides} from '@Components/MainUI/video/ReplayWidgetGuides'
import {ReplayExpertEditorMockup} from '@Components/JourneyReplay/ReplayExpertEditorMockup'
import {
    JOURNEY_TOOLBAR_WIDGET, JOURNEY_WIDGETS, REPLAY_TIMELINE_WIDGET, SCENE_WIDGETS_BOARD,
} from '@Core/constants'
import {hydrateDockedWidget} from '@Core/ui/widget-manager/WidgetDockManager'
import {
    resetReplayPreparationMapStart,
    scheduleReplayPreparationEntry,
} from '@Core/ui/replay/ReplayPreparationStartScheduler'
import { JourneyToolbarWidget }     from '@Editor/JourneyToolbarWidget'
import { useEffect, useRef, useState } from 'react'
import { useSnapshot }              from 'valtio/index'

export const ToolsUI = () => {
    const {usage} = useSnapshot(lgs.settings.ui.journeyToolbar)
    const {video} = useSnapshot(lgs.stores.ui)
    const replay = useSnapshot(lgs.stores.replay)
    const main = useSnapshot(lgs.stores.main)
    const widget = useSnapshot(lgs.stores.ui.widget)
    const $cropper = lgs.stores.ui.video.cropper
    const _journeyToolbarHiddenByVideoCapture = useRef(false)
    const _replayPreparationActive = useRef(false)
    const [replayExpertMockupVisible, setReplayExpertMockupVisible] = useState(() => (
        typeof window !== 'undefined'
        && new URLSearchParams(window.location.search).get('replay-expert-mockup') === '1'
    ))
    const videoWidgetsActive = video.editing || video.preRecording || video.exporting
        || video.snapshot || video.finalizing

    const renderLinkedTimeline = video.editing === true
        && video.timelinePreviewActive === true
        && replay.recordingSync === true
        && widget.docked?.id?.split('#')[0] !== REPLAY_TIMELINE_WIDGET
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
        if (renderLinkedTimeline) {
            hydrateDockedWidget()
        }
    }, [renderLinkedTimeline])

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
        scheduleReplayPreparationEntry({
            journey: selectedJourney,
            waitForCubeMapStart: true,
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

    return (
        <div id="lgs-tools-ui">
            {replayExpertMockupVisible ? (
                <ReplayExpertEditorMockup onClose={() => setReplayExpertMockupVisible(false)}/>
            ) : video.editing ? (
                <>
                    <Cropper key={main.theJourney?.slug ?? 'no-journey'} overlay source={lgs.canvas}
                             context={$cropper} className="video-cropper"
                             hideWidgetPanel={replay.basicPreparationActive === true}
                             basicPreparationActive={replay.basicPreparationActive === true}
                             renderRatioWidget={false}
                             options={{infoComponent: <VideoSettingsInfo/>}}/>
                    <ReplayWidgetGuides/>
                    {!(video.timelinePreviewActive === true && replay.recordingSync === true) && (
                        <VideoRecordingSettingsWidget id="video-recording-settings-widget"/>
                    )}
                    {renderLinkedTimeline && (
                        <DynamicWidget
                            id="replay-timeline-widget"
                            props={{
                                group:        JOURNEY_WIDGETS,
                                widgetsBoard: SCENE_WIDGETS_BOARD,
                            }}
                        />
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

            {(replayExpertMockupVisible || videoWidgetsActive) && <VideoSceneWidgetsPortal context={$cropper}/>}
            {!replayExpertMockupVisible && <SceneWidgetsRenderer/>}
            {!replayExpertMockupVisible && <DockedWidgetDrawer/>}
            {!replayExpertMockupVisible && <DetachedWidgetPortal/>}
        </div>
    )
}
