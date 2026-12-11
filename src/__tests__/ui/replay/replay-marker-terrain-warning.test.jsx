/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-marker-terrain-warning.test.jsx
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

import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'
import {useEffect} from 'react'
import {REPLAY_DRAWER, REPLAY_TERRAIN_CORRECTION_CONTROL_ID} from '@Core/constants'
import {ReplayMarkerTerrainWarning} from '@Components/JourneyReplay/ReplayMarkerTerrainWarning'

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, onClick, variant, appearance}) => (
        <button onClick={onClick} data-variant={variant} data-appearance={appearance}>{children}</button>
    ),
    WaDialog: ({children, label, open, onWaAfterHide}) => {
        useEffect(() => {
            if (!open) onWaAfterHide()
        }, [onWaAfterHide, open])
        return open ? <div role="dialog" aria-label={label}>{children}</div> : null
    },
    WaIcon: ({name}) => <span data-icon={name}/>,
}))

afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

it('scans the final camera pose after release and lets the user dismiss a terrain warning', async () => {
    vi.useFakeTimers()
    const replay = proxy({camera: {pitch: -65}})
    const scanMarkerTerrainVisibility = vi.fn().mockResolvedValue({progress: 0.5})
    vi.stubGlobal('lgs', {stores: {
        replay,
        ui: proxy({drawers: {open: null}}),
        main: proxy({theJourney: {slug: 'route'}}),
    }})
    vi.stubGlobal('__', {ui: {replay: {scanMarkerTerrainVisibility}}})
    render(<ReplayMarkerTerrainWarning videoPreparation capturing={false}/>)

    await act(async () => vi.advanceTimersByTimeAsync(500))
    expect(scanMarkerTerrainVisibility).not.toHaveBeenCalled()

    fireEvent.pointerDown(window)
    await act(async () => {
        replay.camera.pitch = -40
    })
    await act(async () => vi.advanceTimersByTimeAsync(500))
    expect(scanMarkerTerrainVisibility).not.toHaveBeenCalled()

    fireEvent.pointerUp(window)
    await act(async () => vi.advanceTimersByTimeAsync(500))

    expect(scanMarkerTerrainVisibility).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        journeySlug: 'route', camera: expect.objectContaining({pitch: -40}),
    }))
    expect(screen.getByRole('dialog').textContent).toContain(
        'Attention, avec ces réglages, le marqueur ne sera pas visible par endroits.',
    )
    expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull()
    fireEvent.click(screen.getByRole('button', {name: 'Fermer'}))
    expect(screen.queryByRole('dialog')).toBeNull()
})

it('offers a branded outlined shortcut to terrain correction in Expert Replay', async () => {
    vi.useFakeTimers()
    const replay = proxy({userMode: 'expert', camera: {pitch: -65}})
    const scanMarkerTerrainVisibility = vi.fn().mockResolvedValue({progress: 0.5})
    const open = vi.fn()
    vi.stubGlobal('lgs', {stores: {
        replay,
        ui: proxy({drawers: {open: null}}),
        main: proxy({theJourney: {slug: 'route'}}),
    }})
    vi.stubGlobal('__', {ui: {replay: {scanMarkerTerrainVisibility}, drawerManager: {open}}})
    render(<ReplayMarkerTerrainWarning videoPreparation capturing={false}/>)

    await act(async () => {
        replay.camera.pitch = -40
    })
    await act(async () => vi.advanceTimersByTimeAsync(500))

    expect(screen.getByText('Vous pouvez gérer la détection automatique du relief dans les réglages du Replay.')).toBeTruthy()
    const [settings, close] = screen.getAllByRole('button')
    expect(settings.textContent).toBe('Settings')
    expect(settings.dataset.variant).toBe('brand')
    expect(settings.dataset.appearance).toBe('outlined')
    expect(settings.querySelector('[data-icon="gear"]')).toBeTruthy()
    expect(close.textContent).toBe('Fermer')

    fireEvent.click(settings)

    expect(open).toHaveBeenCalledWith(REPLAY_DRAWER, {
        stacked: true,
        navigation: {tab: 'runner', target: {id: REPLAY_TERRAIN_CORRECTION_CONTROL_ID}},
    })
    expect(screen.queryByRole('dialog')).toBeNull()
})
