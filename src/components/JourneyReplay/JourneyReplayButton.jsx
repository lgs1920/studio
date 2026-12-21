/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyReplayButton.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-05-05
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { REPLAY_DRAWER } from '@Core/constants'
import { REPLAY_LABEL, REPLAY_INITIAL_CAMERA_ANGLE, toGlobalReplayCameraSettings } from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {getBasicReplaySettings, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'
import {beginReplayExpertPreparationTrace} from '@Core/ui/replay/ReplayVideoTraceDebug'
import {beginReplaySceneTransition} from '@Core/ui/replay/ReplaySceneTransition'
import {
    hasExpertReplayConfiguration,
    initializeExpertReplayFromBasic,
    normalizeExpertReplayCamera,
    REPLAY_USER_MODE_BASIC,
    REPLAY_USER_MODE_EXPERT,
    resolveBasicReplaySettings,
} from '@Core/ui/replay/ReplayUserModes'
import { TunnelTooltip } from '@Components/Tunnel/Tunnel'
import { WaButton, WaIcon, WaTooltip } from '@awesome.me/webawesome/dist/react'
import {useProxyValue} from '@Utils/ValtioUtils'
import { useCallback } from 'react'
import { useSnapshot } from 'valtio'

/**
 * Let the full-screen loading overlay paint before Replay setup begins.
 * @returns {Promise<void>} Resolves after one browser frame has been painted.
 */
const waitForLoadingOverlayFrame = () => new Promise(resolve => {
    if (typeof globalThis.requestAnimationFrame === 'function') {
        // The second frame runs only after the overlay had a paint opportunity.
        globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))
        return
    }

    globalThis.setTimeout(resolve, 0)
})

export const JourneyReplayButton = (props) => {
    const $video = lgs.stores.ui.video
    const replay = useSnapshot(lgs.stores.replay)
    const video = useSnapshot($video)
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const {
        id = 'launch-the-replay-editor',
        tooltip = 'right',
        className = 'square-button',
              tooltipText = `${REPLAY_LABEL} Settings`,
        tooltipPlacement = tooltip,
        variant = 'brand',
        appearance = 'Filled',
        size,
        showOnlyWhenLinked = false,
        tooltipStyle = 'wa',
        selected,
        onClick = null,
        mode = null,
        ariaLabel   = `${REPLAY_LABEL} Settings`,
    } = props ?? {}
    const isLinked = replay.recordingSync === true
    const isDrawerOpen = selected !== undefined ? selected : __.ui.drawerManager?.isCurrent?.(REPLAY_DRAWER) === true
    const currentJourney = lgs.stores.main?.theJourney ?? lgs.theJourney
    const visible = Boolean(journeySlug ?? currentJourney?.slug)
                  && !video.exporting
                  && !video.preRecording
                  && !video.snapshot
                  && (!showOnlyWhenLinked || isLinked)
    const buttonClassName = isDrawerOpen ? `${className} is-selected`.trim() : className
    const isBasicMode = mode === REPLAY_USER_MODE_BASIC
    const isBasicPreparationActive = isBasicMode && replay.basicPreparationActive === true
    const buttonAriaLabel = isBasicPreparationActive ? 'Start Basic Replay' : ariaLabel
    const buttonTooltipText = isBasicPreparationActive ? 'Start Basic Replay' : tooltipText
    const handleClick = useCallback(async () => {
        const applicationStore = globalThis.lgs
        const stores = applicationStore?.stores
        const videoStore = stores?.ui?.video
        const journey = stores?.main?.theJourney ?? applicationStore?.theJourney
        if (!journey) {
            return
        }
        if (typeof onClick === 'function') {
            onClick()
            return
        }
        if (mode === REPLAY_USER_MODE_BASIC) {
            const sceneTransitionRevision = beginReplaySceneTransition({phase: 'loading', mode: 'Basic'})
            await waitForLoadingOverlayFrame()
            if (globalThis.lgs !== applicationStore
                || applicationStore?.stores !== stores
                || stores?.ui?.video !== videoStore) {
                return
            }
            if (sceneTransitionRevision !== null
                && videoStore?.replaySceneTransition?.revision !== sceneTransitionRevision) {
                return
            }
            const basicSettings = resolveBasicReplaySettings({
                journey: getBasicReplaySettings(journey.replay),
                user: getBasicReplaySettings(lgs.settings.ui.replay),
            })
            const journeyReplay = journey.replay ?? {}
            const journeyBasic = getBasicReplaySettings(journeyReplay) ?? {}
            const journeyBasicCamera = journeyBasic.camera ?? {}
            const hasSavedBasicAngle = journeyBasicCamera.cameraAngle !== null
                && journeyBasicCamera.cameraAngle !== undefined
                && Number.isFinite(Number(journeyBasicCamera.cameraAngle))
            const hasLegacyBasicAngle = ['ahead', 'behind'].includes(journeyBasicCamera.positionMode)
            if (!hasSavedBasicAngle) {
                journey.replay = writeBasicReplaySettings(journeyReplay, {
                    ...journeyBasic,
                    camera: {
                        ...journeyBasicCamera,
                        cameraAngle: hasLegacyBasicAngle
                            ? basicSettings.camera.cameraAngle
                            : REPLAY_INITIAL_CAMERA_ANGLE,
                    },
                })
                void journey.persistToDatabase?.()
            }
            lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_BASIC
            lgs.stores.replay.userMode = REPLAY_USER_MODE_BASIC
            lgs.settings.ui.replay = writeBasicReplaySettings(lgs.settings.ui.replay, {
                ...basicSettings,
                camera: toGlobalReplayCameraSettings(basicSettings.camera),
            })
            lgs.settings.ui.replay.camera = toGlobalReplayCameraSettings(basicSettings.camera)
            lgs.stores.replay.camera = basicSettings.camera
            lgs.stores.replay.duration = basicSettings.duration
            lgs.stores.replay.profileInfo = basicSettings.presentation.profileInfo
            lgs.stores.replay.basicPreparationActive = true
            lgs.settings.ui.replay.recordingSync = false
            lgs.stores.replay.recordingSync = false
            if (lgs.stores.ui.video.cropper) {
                Object.assign(lgs.stores.ui.video.cropper, {
                    ratioEditor:  true,
                    widgetEditor: false,
                    draggable:    true,
                    resizable:    true,
                })
            }
            lgs.stores.ui.video.editing = true
            return
        }
        if (mode === REPLAY_USER_MODE_EXPERT) {
            const sceneTransitionRevision = beginReplaySceneTransition({phase: 'loading', mode: 'Expert'})
            await waitForLoadingOverlayFrame()
            if (globalThis.lgs !== applicationStore
                || applicationStore?.stores !== stores
                || stores?.ui?.video !== videoStore) {
                return
            }
            if (sceneTransitionRevision !== null
                && videoStore?.replaySceneTransition?.revision !== sceneTransitionRevision) {
                return
            }
            beginReplayExpertPreparationTrace({journeySlug: journey.slug ?? null})
            lgs.stores.replay.basicPreparationActive = false
            lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
            lgs.stores.replay.userMode = REPLAY_USER_MODE_EXPERT
            let shouldPersistExpertCamera = false
            if (journey && !hasExpertReplayConfiguration(journey)) {
                const basicSettings = resolveBasicReplaySettings({
                    journey: getBasicReplaySettings(journey.replay),
                    user: getBasicReplaySettings(lgs.settings.ui.replay),
                })
                const replay = initializeExpertReplayFromBasic(journey, basicSettings)
                journey.replay = replay
                shouldPersistExpertCamera = true
            }
            const expertReplay = journey?.replay?.expert
            const expertCamera = normalizeExpertReplayCamera(expertReplay?.camera)
            if (expertReplay) {
                const savedCamera = expertReplay.camera ?? {}
                const hasSavedAngle = savedCamera.cameraAngle !== null
                    && savedCamera.cameraAngle !== undefined
                    && Number.isFinite(Number(savedCamera.cameraAngle))
                const hasLegacyAngle = ['ahead', 'behind'].includes(savedCamera.positionMode)
                const persistedCamera = {...expertCamera}
                if (savedCamera.altitude === null || savedCamera.altitude === undefined) {
                    delete persistedCamera.altitude
                }
                if (savedCamera.pitch === null || savedCamera.pitch === undefined) {
                    delete persistedCamera.pitch
                }
                persistedCamera.cameraAngle = hasSavedAngle
                    ? expertCamera.cameraAngle
                    : hasLegacyAngle ? expertCamera.cameraAngle : REPLAY_INITIAL_CAMERA_ANGLE
                shouldPersistExpertCamera = shouldPersistExpertCamera
                                          || (!hasSavedAngle && !hasLegacyAngle)
                                          || expertReplay.camera?.positionMode !== undefined
                                          || expertReplay.camera?.headingOffset !== undefined
                                          || expertReplay.camera?.heading !== undefined
                expertReplay.camera = persistedCamera
            }
            if (shouldPersistExpertCamera) {
                void journey?.persistToDatabase?.()
            }
            if (expertCamera) {
                lgs.settings.ui.replay.camera = toGlobalReplayCameraSettings(expertCamera)
                lgs.stores.replay.camera = expertCamera
            }
            lgs.stores.replay.duration = lgs.settings.ui.replay.duration
            if (expertReplay) {
                lgs.settings.ui.replay.progression = expertReplay.progression
                lgs.settings.ui.replay.profileInfo = expertReplay.profileInfo
                lgs.stores.replay.progression = expertReplay.progression
                lgs.stores.replay.profileInfo = expertReplay.profileInfo
            }
            lgs.settings.ui.replay.recordingSync = true
            lgs.stores.replay.recordingSync = true
            lgs.stores.ui.video.timelinePreviewActive = true
            if (lgs.stores.ui.video.cropper) {
                Object.assign(lgs.stores.ui.video.cropper, {
                    ratioEditor:  true,
                    widgetEditor: true,
                    draggable:    true,
                    resizable:    true,
                })
            }
            lgs.stores.ui.video.editing = true
            return
        }
        __.ui.drawerManager.open(REPLAY_DRAWER)
    }, [mode, onClick])

    const button = (
        <WaButton
            className={buttonClassName}
            id={id}
            onClick={handleClick}
            variant={variant}
            appearance={appearance}
            size={size}
            aria-label={buttonAriaLabel}
            aria-pressed={isDrawerOpen}
        >
            <WaIcon
                name={isBasicMode ? 'video-down-to-line' : 'drone'}
                rotate={isBasicMode ? 45 : 0}
                variant="regular"
            />
        </WaButton>
    )

    if (!visible) {
        return null
    }

    return tooltipStyle === 'tunnel'
        ? (
            <TunnelTooltip
                anchorId={id}
                tooltip={buttonTooltipText}
                icon={isBasicMode ? 'video-down-to-line' : 'drone'}
                placement={tooltipPlacement}
            >
                {button}
            </TunnelTooltip>
        )
        : (
            <>
                <WaTooltip for={id} placement={tooltipPlacement}>{buttonTooltipText}</WaTooltip>
                {button}
            </>
        )
}
