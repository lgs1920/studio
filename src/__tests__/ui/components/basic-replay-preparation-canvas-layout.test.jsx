// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: basic-replay-preparation-canvas-layout.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-23
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, render} from '@testing-library/react'
import {proxy} from 'valtio'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/JourneyReplay/ReplayVideoPreparationHeader', () => ({
    ReplayVideoPreparationHeader: ({position}) => (
        <div
            className="replay-video-preparation-header--overlay"
            data-position={position}
            ref={element => {
                if (element) {
                    element.getBoundingClientRect = () => new DOMRect(0, 0, 1024, 100)
                }
            }}
        />
    ),
}))
vi.mock('@Core/ui/replay/ReplayVideoPreparationSummary', () => ({
    resolveBasicReplayPreparationVideoSummary: () => ({summaryItems: []}),
}))
vi.mock('@Utils/cesium/SceneRenderScheduler', () => ({requestSceneRender: vi.fn()}))

import {BasicReplayVideoPreparationHeader} from '@Components/JourneyReplay/BasicReplayVideoPreparationHeader'

afterEach(() => {
    cleanup()
    document.body.replaceChildren()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('Basic Replay preparation canvas layout', () => {
    it('follows header-position changes while sizing Cesium to the displayed canvas', async () => {
        const appContainer = document.createElement('div')
        appContainer.id = 'lgs1920-container'
        const viewerContainer = document.createElement('div')
        viewerContainer.id = 'cesium-viewer'
        const canvas = document.createElement('canvas')
        Object.defineProperties(canvas, {
            clientWidth: {value: 1280},
            clientHeight: {value: 720},
        })
        viewerContainer.append(canvas)
        document.body.append(appContainer, viewerContainer)
        const viewer = {container: viewerContainer, scene: {canvas}, forceResize: vi.fn()}
        const stores = {
            main: proxy({theJourney: null, theTrack: null}),
            replay: proxy({basicPreparationActive: true}),
            ui: {video: proxy({editing: true})},
        }
        const settings = {ui: proxy({replay: {preparationHeaderPosition: 'top'}, video: {}})}
        vi.stubGlobal('lgs', {
            viewer,
            stores,
            settings,
        })
        const view = render(<BasicReplayVideoPreparationHeader/>)
        const expectedScale = (window.innerHeight - 100) / 720
        const previewTransform = document.body.style.getPropertyValue('--lgs-basic-replay-preview-surface-transform')
        const actualScale = Number.parseFloat(previewTransform.match(/scale\(([^)]+)\)/)?.[1])

        expect(actualScale).toBeCloseTo(expectedScale)
        expect(Number.parseFloat(document.body.style.getPropertyValue('--lgs-basic-replay-preview-viewer-width')))
            .toBeCloseTo(1280 * expectedScale)
        expect(Number.parseFloat(document.body.style.getPropertyValue('--lgs-basic-replay-preview-viewer-height')))
            .toBeCloseTo(720 * expectedScale)
        expect(viewer.forceResize).toHaveBeenCalledOnce()

        await act(async () => {
            settings.ui.replay = proxy({preparationHeaderPosition: 'bottom'})
            await Promise.resolve()
        })
        expect(document.querySelector('.replay-video-preparation-header--overlay').dataset.position).toBe('bottom')
        expect(appContainer.classList.contains('lgs-basic-replay-preparation-header-bottom')).toBe(true)

        view.unmount()
        expect(document.body.style.getPropertyValue('--lgs-basic-replay-preview-viewer-width')).toBe('')
        expect(viewer.forceResize).toHaveBeenCalledTimes(3)
    })
})
