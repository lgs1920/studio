// @vitest-environment jsdom
/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: map-poi-projected-tooltip.test.jsx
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

import {act, cleanup, render, screen} from '@testing-library/react'
import {proxy} from 'valtio'
import {proxyMap} from 'valtio/utils'
import {afterEach, describe, expect, it, vi} from 'vitest'

vi.mock('@Components/MainUI/MapPOI/MapPOIContent', () => ({
    MapPOIContent: () => <div data-testid="poi-preview-content"/>,
}))
vi.mock('@Core/ui/replay/JourneyReplayPOISettings', () => ({
    normalizeJourneyReplayPOISettings: () => ({visible: true}),
    resolveReplayPOIPresentation: () => ({active: false, visible: true}),
}))
vi.mock('@Components/MainUI/MapPOI/replayPOISelectorStore', () => ({
    useReplayPOISelector: () => null,
}))
vi.mock('@Utils/cesium/POIUtils', () => ({
    POIUtils: {adaptScaleToDistance: () => ({scale: 1, tooFar: false})},
}))

import {MapPOI} from '@Components/cesium/MapPOI'
import {
    clearPOIHoverTitlePreview,
    showPOIHoverTitlePreview,
} from '@Components/MainUI/MapPOI/poiHoverPreviewStore'

afterEach(() => {
    cleanup()
    clearPOIHoverTitlePreview()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('projected POI hover tooltip', () => {
    it('places the tooltip at the scaled canvas projection in client coordinates', async () => {
        const $poi = proxy({
            id: 'poi-tooltip',
            title: 'Summit',
            latitude: 46.7,
            longitude: 7.25,
            visible: true,
            expanded: false,
            replay: {visible: true},
        })
        const canvas = document.createElement('canvas')
        Object.defineProperties(canvas, {
            clientWidth: {value: 800},
            clientHeight: {value: 600},
        })
        canvas.getBoundingClientRect = () => ({left: 100, top: 50, width: 400, height: 300})
        const $list = proxyMap([[$poi.id, $poi]])
        const sceneManager = {
            degreesToPixelsCoordinates: vi.fn(async () => ({visible: true, x: 400, y: 300})),
        }
        vi.stubGlobal('lgs', {
            colors: {poiDefault: 'blue', poiDefaultBackground: 'white'},
            scene: {canvas},
            viewer: {scene: {canvas}},
            stores: {
                main: {components: {pois: {list: $list, visibleList: proxyMap([[$poi.id, 4]])}}},
                replay: proxy({active: false, playing: false, paused: false}),
            },
        })
        vi.stubGlobal('__', {
            ui: {sceneManager},
            requestAnimationFrame: vi.fn(() => 1),
            cancelAnimationFrame: vi.fn(),
        })
        showPOIHoverTitlePreview($poi)

        render(<MapPOI point={$poi.id}/>)
        await act(async () => {
            await Promise.resolve()
        })

        const tooltip = screen.getByRole('tooltip')
        expect(tooltip.textContent).toBe('Summit')
        expect(tooltip.style.left).toBe('300px')
        expect(tooltip.style.top).toBe('183px')
    })
})
