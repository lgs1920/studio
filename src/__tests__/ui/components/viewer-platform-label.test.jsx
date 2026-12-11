/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: viewer-platform-label.test.jsx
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

import {act, cleanup, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {ViewerPlatformLabel} from '@Components/MainUI/ViewerPlatformLabel'

describe('ViewerPlatformLabel', () => {
    afterEach(() => {
        cleanup()
        vi.unstubAllGlobals()
    })

    it('shows the Git branch under the development version', async () => {
        const fetchBranch = vi.fn().mockResolvedValue({
            ok: true,
            json: vi.fn().mockResolvedValue({branch: 'feat/Replay-Editor'}),
        })
        vi.stubGlobal('fetch', fetchBranch)

        render(<ViewerPlatformLabel platform="development" version="1.2.3"/>)

        const label = screen.getByText('development-1.2.3')
        const branch = await screen.findByText('feat/Replay-Editor')
        expect(branch.previousElementSibling).toBe(label)
        expect(branch.classList.contains('wa-font-size-s')).toBe(true)
        expect(fetchBranch).toHaveBeenCalledWith('/branch.json', expect.objectContaining({cache: 'no-store'}))
    })

    it('keeps the development version visible when metadata is unavailable', async () => {
        const fetchBranch = vi.fn().mockRejectedValue(new Error('Unavailable'))
        vi.stubGlobal('fetch', fetchBranch)

        await act(async () => {
            render(<ViewerPlatformLabel platform="development" version="1.2.3"/>)
        })

        expect(screen.getByText('development-1.2.3').nextElementSibling).toBeNull()
    })

    it('keeps the staging label and hides the production label without fetching branch metadata', () => {
        const fetchBranch = vi.fn()
        vi.stubGlobal('fetch', fetchBranch)

        const {rerender} = render(<ViewerPlatformLabel platform="staging" version="1.2.3"/>)
        expect(screen.getByText('staging-1.2.3').nextElementSibling).toBeNull()

        rerender(<ViewerPlatformLabel platform="production" version="1.2.3"/>)
        expect(screen.queryByText('production-1.2.3')).toBeNull()
        expect(fetchBranch).not.toHaveBeenCalled()
    })
})
