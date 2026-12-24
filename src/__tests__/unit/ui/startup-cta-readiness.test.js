/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: startup-cta-readiness.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-22
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {readFileSync} from 'node:fs'
import {describe, expect, it} from 'vitest'

const lgs1920Source = readFileSync('src/components/LGS1920.jsx', 'utf8')

describe('startup CTA readiness', () => {
    it('does not block Enter Studio while a webapp update check is only pending', () => {
        const appReadyDefinition = lgs1920Source.match(/const appReady =[\s\S]*?const revealApp/u)?.[0] ?? ''

        expect(appReadyDefinition).toContain('!appUpdate.isAutomaticUpdateInProgress')
        expect(appReadyDefinition).not.toContain('isUpdateCheckPending')
    })

    it('uses the five-second readiness fallback while deferred POIs continue loading', () => {
        const appReadyDefinition = lgs1920Source.match(/const appReady =[\s\S]*?const revealApp/u)?.[0] ?? ''
        const deferredEffect = lgs1920Source.match(/if \(deferredJourneyDataStarted\.current[\s\S]*?initializeDeferredJourneyData\(\)\.catch/u)?.[0] ?? ''

        expect(lgs1920Source).toContain('useStartupReadinessFallback({')
        expect(appReadyDefinition).toContain('(startupSceneReady || startupReadinessFallback)')
        expect(appReadyDefinition).not.toContain('&& deferredJourneyDataReady')
        expect(deferredEffect).toContain('(!initialMapAvailable && !startupReadinessFallback)')
        expect(deferredEffect).not.toContain('!appReady')
    })

    it('keeps real map readiness independent from the Enter fallback', () => {
        const appSurfaceRender = lgs1920Source.match(/<AppSurface[\s\S]*?\/>/u)?.[0] ?? ''
        const appReadyDefinition = lgs1920Source.match(/const appReady =[\s\S]*?const revealApp/u)?.[0] ?? ''

        expect(appSurfaceRender).toContain('initialMapTilesReady={initialMapAvailable}')
        expect(appSurfaceRender).toContain('allowPOIDisplayBeforeMapReady={appVisible && startupReadinessFallback}')
        expect(appReadyDefinition).toContain('(startupSceneReady || startupReadinessFallback)')
        expect(appReadyDefinition).not.toContain('&& initialTilesReady')
    })

    it('shows one warning when the readiness deadline expires before map and POIs are ready', () => {
        const warningEffect = lgs1920Source.match(/if \(!startupReadinessFallback[\s\S]*?\}, \[appUpdate\.isAutomaticUpdateInProgress, startupReadinessFallback, startupSceneReady\]\)/u)?.[0] ?? ''

        expect(warningEffect).toContain('startupReadinessWarningShown.current')
        expect(warningEffect).toContain('UIToast.warning({')
    })

    it('starts the startup orbit when the map or its startup fallback is available', () => {
        const orbitEffect = lgs1920Source.match(/const startOrbit = startupOrbitCoordinator\.takeWhenReady\([\s\S]*?startupOrbitRevision,[\s\S]*?\]\)/u)?.[0] ?? ''

        expect(orbitEffect).toContain('mapReady: initialMapAvailable || startupReadinessFallback')
        expect(orbitEffect).toContain('startupOrbitRevision')
        expect(orbitEffect).toContain('initialMapAvailable,')
        expect(orbitEffect).toContain('startupReadinessFallback,')
    })

    it('starts the startup orbit from the restored map pivot', () => {
        expect(lgs1920Source).toContain('getMainSceneCameraPivotTarget?.()')
        expect(lgs1920Source).not.toContain('rotateAround(point')
    })
})
