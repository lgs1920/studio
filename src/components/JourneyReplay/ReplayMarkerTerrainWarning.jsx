/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayMarkerTerrainWarning.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-11
 * Last modified: 2026-12-11
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {WaButton, WaDialog, WaIcon} from '@awesome.me/webawesome/dist/react'
import {REPLAY_DRAWER, REPLAY_TERRAIN_CORRECTION_CONTROL_ID} from '@Core/constants'
import {UI_ACTIONS} from '@Core/ui/metadata/uiActionCatalog'
import {replayCameraUpdateCameraSettingsKey} from '@Core/ui/replay/JourneyReplayCameraUpdateCache'
import {REPLAY_USER_MODE_EXPERT, resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {useProxyValue} from '@Utils/ValtioUtils'
import {useEffect, useRef, useState} from 'react'
import {useSnapshot} from 'valtio'

const CAMERA_EDIT_SETTLE_MS = 250

/** Watch one preparation session and present its terrain warning. */
const ReplayMarkerTerrainCheck = ({journeySlug, cameraKey, editingInDrawer, expert}) => {
    const _lastChecked = useRef(cameraKey)
    const _openSettingsAfterHide = useRef(false)
    const [dragging, setDragging] = useState(false)
    const [warning, setWarning] = useState(null)

    useEffect(() => {
        const pointers = new Set()
        /** Defer the scan until pointer-driven camera controls have been released. */
        const start = event => {
            pointers.add(event.pointerId)
            setDragging(true)
        }
        /** Release only the pointer that ended. */
        const end = event => {
            pointers.delete(event.pointerId)
            setDragging(pointers.size > 0)
        }
        /** Reset the gesture if the window loses its pointer events. */
        const reset = () => {
            pointers.clear()
            setDragging(false)
        }
        window.addEventListener('pointerdown', start, true)
        window.addEventListener('pointerup', end, true)
        window.addEventListener('pointercancel', end, true)
        window.addEventListener('blur', reset)
        return () => {
            window.removeEventListener('pointerdown', start, true)
            window.removeEventListener('pointerup', end, true)
            window.removeEventListener('pointercancel', end, true)
            window.removeEventListener('blur', reset)
        }
    }, [])

    useEffect(() => {
        if (_lastChecked.current === cameraKey || dragging || editingInDrawer) {
            return
        }

        const controller = new AbortController()
        /** Scan the settled pose and discard results when preparation or the pose changes. */
        const scan = async () => {
            const {camera, marker} = lgs.stores.replay
            try {
                const hidden = await __.ui.replay?.scanMarkerTerrainVisibility?.({
                    journeySlug, camera, marker, signal: controller.signal,
                })
                if (!controller.signal.aborted) {
                    _lastChecked.current = cameraKey
                    setWarning(hidden ? {key: cameraKey, dismissed: false} : null)
                }
            }
            catch {
                // A failed terrain request cannot establish that the marker is hidden.
            }
        }
        const timer = setTimeout(scan, CAMERA_EDIT_SETTLE_MS)
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [cameraKey, dragging, editingInDrawer, journeySlug])

    /** Dismiss the warning for the current camera settings. */
    const dismiss = () => setWarning(current => current && {...current, dismissed: true})

    /** Close the modal before transferring focus to the settings drawer. */
    const openSettings = () => {
        _openSettingsAfterHide.current = true
        dismiss()
    }

    /** Navigate to the correction control once the dialog has released focus. */
    const handleAfterHide = () => {
        if (!_openSettingsAfterHide.current) return
        _openSettingsAfterHide.current = false
        __.ui.drawerManager.open(REPLAY_DRAWER, {
            stacked: true,
            navigation: {tab: 'runner', target: {id: REPLAY_TERRAIN_CORRECTION_CONTROL_ID}},
        })
    }

    if (!warning) return null

    const closeButton = (
        <WaButton slot={expert ? undefined : 'footer'} onClick={dismiss}>
            <WaIcon slot="start" {...UI_ACTIONS.closeReplayTerrainWarning.icon}/>
            {UI_ACTIONS.closeReplayTerrainWarning.label}
        </WaButton>
    )

    return (
        <WaDialog open={warning.key === cameraKey && !warning.dismissed} label="Visibilité du marqueur" withoutHeader onWaHide={dismiss} onWaAfterHide={handleAfterHide}>
            Attention, avec ces réglages, le marqueur ne sera pas visible par endroits.
            {expert ? (
                <>
                    <p>Vous pouvez gérer la détection automatique du relief dans les réglages du Replay.</p>
                    <div slot="footer" className="wa-split">
                        <WaButton variant="brand" appearance="outlined" onClick={openSettings}>
                            <WaIcon slot="start" {...UI_ACTIONS.openReplayTerrainSettings.icon}/>
                            {UI_ACTIONS.openReplayTerrainSettings.label}
                        </WaButton>
                        {closeButton}
                    </div>
                </>
            ) : closeButton}
        </WaDialog>
    )
}

/** Enable terrain checks while the Replay camera is being prepared. */
export const ReplayMarkerTerrainWarning = ({videoPreparation, capturing}) => {
    const drawer = useProxyValue(lgs.stores.ui, ui => ui.drawers.open, null)
    const journeySlug = useProxyValue(lgs.stores.main, main => main.theJourney?.slug ?? null, null)
    const replay = useSnapshot(lgs.stores.replay)
    if (!journeySlug || (!videoPreparation && drawer !== REPLAY_DRAWER) || capturing
        || replay.active || replay.playing || replay.paused || replay.clipSequenceActive) {
        return null
    }

    return (
        <ReplayMarkerTerrainCheck
            key={JSON.stringify([journeySlug, replay.userMode])}
            journeySlug={journeySlug}
            cameraKey={replayCameraUpdateCameraSettingsKey(replay.camera)}
            editingInDrawer={replay.cameraUpdateSource === 'drawer'}
            expert={resolveJourneyReplayUserMode({replay}) === REPLAY_USER_MODE_EXPERT}
        />
    )
}
