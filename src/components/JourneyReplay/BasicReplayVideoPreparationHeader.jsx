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
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {VideoRecordingSettingsToolbar} from '@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar'
import {ReplayVideoPreparationHeader} from '@Components/JourneyReplay/ReplayVideoPreparationHeader'
import {ReplayDisplayMenu} from '@Components/MainUI/widgets/ReplayDisplayMenu'
import {resolveBasicReplayPreparationVideoSummary} from '@Core/ui/replay/ReplayVideoPreparationSummary'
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
    const replaySettings = useOptionalSnapshot(app?.settings?.ui?.replay)
    const videoSettings = useOptionalSnapshot(app?.settings?.ui?.video)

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

        return () => {
            appContainer.classList.remove('lgs-basic-replay-preparation-active')
            appContainer.classList.remove('lgs-basic-replay-preparation-header-bottom')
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
