/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-expert-dry-run-toggle.test.jsx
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

import {ReplayExpertDryRunToggle} from '@Components/JourneyReplay/ReplayExpertBasicSections'
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
import {proxy} from 'valtio'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/MainUI/video/toolbox/BasicReplayAppearanceSettings', () => ({
    BasicReplayAppearanceSettings: () => null,
}))

vi.mock('@Components/MainUI/video/toolbox/BasicReplaySamplingSettings', () => ({
    BasicReplaySamplingSettings: () => null,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, onClick, id, className, size, variant, appearance, 'aria-label': ariaLabel}) => (
        <button
            id={id}
            className={className}
            data-size={size}
            data-variant={variant}
            data-appearance={appearance}
            aria-label={ariaLabel}
            onClick={onClick}
        >
            {children}
        </button>
    ),
    WaIcon: ({name, variant, 'aria-hidden': ariaHidden}) => (
        <span data-icon={name} data-variant={variant} aria-hidden={ariaHidden}/>
    ),
    WaTooltip: ({children, for: targetId, placement}) => (
        <span data-testid={`tooltip-${targetId}`} data-for={targetId} data-placement={placement}>
            {children}
        </span>
    ),
}))

describe('Replay Expert Dry Run toggle', () => {
    let $video

    beforeEach(() => {
        $video = proxy({dryRunSelection: false})
        vi.stubGlobal('lgs', {stores: {ui: {video: $video}}})
    })

    afterEach(() => {
        cleanup()
        vi.unstubAllGlobals()
    })

    it('enables Dry Run with an icon-only toggle and the matching tooltip', async () => {
        render(<ReplayExpertDryRunToggle/>)

        const toggle = screen.getByRole('button', {name: 'Dry run'})
        const tooltip = screen.getByTestId('tooltip-replay-expert-dry-run-toggle')
        expect(toggle.textContent).toBe('')
        expect(toggle.querySelector('[data-icon="video-slash"][data-variant="regular"]')).not.toBeNull()
        expect(tooltip.textContent).toBe('Dry run')
        expect(tooltip.dataset.for).toBe(toggle.id)

        await act(async () => fireEvent.click(toggle))

        expect($video.dryRunSelection).toBe(true)
        const recordingToggle = screen.getByRole('button', {name: 'Enable record'})
        expect(recordingToggle.querySelector('[data-icon="video"][data-variant="regular"]')).not.toBeNull()
        expect(tooltip.textContent).toBe('Enable record')
    })

    it('returns to recording mode from Dry Run', async () => {
        $video.dryRunSelection = true
        render(<ReplayExpertDryRunToggle/>)

        const toggle = screen.getByRole('button', {name: 'Enable record'})
        expect(toggle.querySelector('[data-icon="video"][data-variant="regular"]')).not.toBeNull()
        expect(screen.getByTestId('tooltip-replay-expert-dry-run-toggle').textContent).toBe('Enable record')

        await act(async () => fireEvent.click(toggle))

        expect($video.dryRunSelection).toBe(false)
        expect(screen.getByRole('button', {name: 'Dry run'}).querySelector('[data-icon="video-slash"]')).not.toBeNull()
        expect(screen.getByTestId('tooltip-replay-expert-dry-run-toggle').textContent).toBe('Dry run')
    })
})
