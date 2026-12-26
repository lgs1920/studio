/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-scene-loading-overlay-layout.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-25
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it} from 'vitest'

const overlaySource = readFileSync(resolve('src/components/MainUI/video/ReplaySceneLoadingOverlay.jsx'), 'utf8')
const videoStyles = readFileSync(resolve('src/components/MainUI/video/style.css'), 'utf8')
const routeFallbackSource = readFileSync(resolve('src/components/MainUI/WelcomeHeroRoute.jsx'), 'utf8')
const routeWorkerSource = readFileSync(resolve('src/components/MainUI/WelcomeHeroRoute.worker.js'), 'utf8')

describe('Replay scene loading overlay layout', () => {
    it('keeps the overlay full-page and places status text before the route animation', () => {
        const statusPosition = overlaySource.indexOf('className="replay-scene-loading-steps"')
        const routePosition = overlaySource.indexOf('className="replay-scene-loading-route-frame"')

        expect(videoStyles).toMatch(/\.replay-scene-loading-overlay\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/)
        expect(statusPosition).toBeGreaterThanOrEqual(0)
        expect(routePosition).toBeGreaterThan(statusPosition)
    })

    it('caps the route animation at 400 pixels and lets it pass behind the text without side clipping', () => {
        const stepsStyles = videoStyles.match(/\.replay-scene-loading-steps\s*\{([^}]*)\}/)?.[1] ?? ''
        const routeFrameStyles = videoStyles.match(/\.replay-scene-loading-route-frame\s*\{([\s\S]*?)& > \.welcome-hero-route/)
            ?.[1] ?? ''

        expect(routeFrameStyles).toMatch(/width:\s*min\(400px,/)
        expect(routeFrameStyles).toMatch(/overflow:\s*visible;/)
        expect(routeFrameStyles).toMatch(/margin-block-start:\s*calc\(0px\s*-\s*var\(--wa-space-m/)
        expect(routeFrameStyles).toMatch(/z-index:\s*0;/)
        expect(routeFrameStyles).toMatch(/opacity:\s*0;/)
        expect(routeFrameStyles).toMatch(/transition:\s*opacity\s+260ms\s+ease;/)
        expect(stepsStyles).toMatch(/z-index:\s*1;/)
        expect(videoStyles).toMatch(/\.replay-scene-loading-overlay\.is-active \.replay-scene-loading-route-frame\s*\{[^}]*opacity:\s*1;/)
        expect(videoStyles).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\.replay-scene-loading-route-frame\s*\{?[^}]*transition-duration:\s*1ms;/)
        expect(overlaySource).toMatch(/<WelcomeHeroRoute[\s\S]*?fitRouteInsideCanvas/)
        expect(routeFallbackSource).toContain('const edgeOffset = fitRouteInsideCanvas ? -ROUTE_EDGE_INSET_PX : ROUTE_EDGE_OVERSHOOT_PX')
        expect(routeWorkerSource).toContain('const edgeOffset = fitRouteInsideCanvas ? -ROUTE_EDGE_INSET_PX : ROUTE_EDGE_OVERSHOOT_PX')
        expect(routeFallbackSource).toContain('sceneRoot.position.y = fitRouteInsideCanvas ? 0.05 : isMobile ? -1.5 : 0.05')
        expect(routeWorkerSource).toContain('sceneRoot.position.y = fitRouteInsideCanvas ? 0.05 : isMobile ? -1.5 : 0.05')
    })
})
