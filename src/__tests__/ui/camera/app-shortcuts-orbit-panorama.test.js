/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: app-shortcuts-orbit-panorama.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-06-14
 * Last modified: 2026-11-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CURRENT_JOURNEY }                               from '@Core/constants'
import { proxy } from 'valtio'

const SHORTCUTS_YAML = `
- action: Toggle orbit
  description: Starts or stops map orbit around the current target.
  id: orbit-toggle
  keys:
    - Alt+Shift+O
  scope: App
- action: Toggle Orbit widget
  description: Shows or hides the Orbit widget while Orbit is running.
  id: orbit-widget-toggle
  keys:
    - Alt+O
  scope: Orbit mode
- action: Toggle panorama
  description: Starts or stops panorama mode around the current target.
  id: panorama-toggle
  keys:
    - Alt+Shift+P
  scope: App
- action: Toggle Panorama widget
  description: Shows or hides the Panorama widget while Panorama is active.
  id: panorama-widget-toggle
  keys:
    - Alt+P
  scope: Panorama mode
`

const makeEvent = () => ({
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    stopImmediatePropagation: vi.fn(),
})

describe('app orbit and panorama shortcuts', () => {
    let installedShortcutRemovers = []

    beforeEach(() => {
        vi.resetModules()
        vi.stubGlobal('fetch', vi.fn(async () => ({
            text: async () => SHORTCUTS_YAML,
        })))

        globalThis.lgs = {
            camera: {},
            settings: {
                camera: {
                    heading: 0,
                    pitch:   0,
                    range:   1000,
                    roll:    0,
                },
                scene: {
                    mode: {
                        value: '3d',
                    },
                },
                ui: {
                    replay: proxy({}),
                    journeyToolbar: proxy({
                        show:  true,
                        usage: true,
                    }),
                    menu: proxy({
                        toolBar: {
                            fromStart: false,
                        },
                    }),
                },
            },
            stores: {
                main: proxy({
                    components: proxy({
                        camera: proxy({
                            position: {
                                heading: 0,
                                pitch:   0,
                                range:   1000,
                                roll:    0,
                            },
                            target: null,
                        }),
                        pois: proxy({
                            current: null,
                            list:    new Map(),
                        }),
                    }),
                }),
                ui: proxy({
                    mainUI: proxy({
                        panorama: proxy({
                            active:  false,
                            target:  null,
                            visible: true,
                            rpm:     1,
                        }),
                        rotate: proxy({
                            direction: 1,
                            running:   false,
                            target:    null,
                            visible:   true,
                            rpm:       1,
                        }),
                    }),
                    drawers: proxy({
                        open: null,
                    }),
                    video: proxy({
                        editing: false,
                        recording: false,
                        preRecording: false,
                        snapshot: false,
                        finalizing: false,
                    }),
                    widget: proxy({
                        current: {id: null},
                        list:    new Map(),
                    }),
                }),
                replay: proxy({
                    active:  false,
                    playing: false,
                    paused:  false,
                }),
            },
        }

        globalThis.__ = {
            ui: {
                cameraManager: {
                    isRotating: vi.fn(() => false),
                    updatePositionInformation: vi.fn(async () => undefined),
                    stopRotate: vi.fn(async () => undefined),
                },
                poiManager: {
                    stopRotationAndSync: vi.fn(async () => undefined),
                    updatePOI: vi.fn(async () => undefined),
                },
                sceneManager: {
                    focus: vi.fn(async () => undefined),
                    target: {
                        element: 'map-point',
                        latitude: 48,
                        longitude: 2,
                        height: 120,
                    },
                },
            },
        }
    })

    afterEach(() => {
        installedShortcutRemovers.forEach(remove => remove())
        installedShortcutRemovers = []
        globalThis.lgs = undefined
        globalThis.__ = undefined
        vi.unstubAllGlobals()
    })

    it('allows application modules to load when the shortcut response body stalls', async () => {
        const bodyRead = Promise.withResolvers()
        const controller = new AbortController()
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
        const text = vi.fn(() => new Promise((resolve, reject) => {
            controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {once: true})
            bodyRead.resolve()
        }))
        globalThis.fetch.mockResolvedValue({text})

        try {
            const applicationModule = import('@Core/events/appShortcuts')
            await bodyRead.promise
            controller.abort()

            expect(timeout).toHaveBeenCalledWith(5000)
            expect(globalThis.fetch).toHaveBeenCalledWith(
                expect.objectContaining({pathname: '/shortcuts.yaml'}),
                {cache: 'no-store', signal: controller.signal},
            )
            await expect(applicationModule).resolves.toMatchObject({SHORTCUTS: []})
        }
        finally {
            timeout.mockRestore()
        }
    })

    it('registers the updated launch shortcuts', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }

        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        expect(callbacks.has('Alt+Shift+O')).toBe(true)
        expect(callbacks.has('Alt+Shift+P')).toBe(true)
        expect(callbacks.has('Alt+O')).toBe(true)
        expect(callbacks.has('Alt+P')).toBe(true)
    })

    it('starts orbit with the launch shortcut and stops it when already running', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }

        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        const callback = callbacks.get('Alt+Shift+O')
        expect(callback).toBeTypeOf('function')

        const event = makeEvent()

        await callback(event)
        expect(globalThis.__.ui.sceneManager.focus).toHaveBeenCalled()
        expect(globalThis.__.ui.sceneManager.focus.mock.calls[0][1]).toMatchObject({
            flyingTime:   0,
            preserveView: true,
            rotate:       true,
        })

        globalThis.lgs.stores.ui.mainUI.rotate.running = true
        await callback(event)
        expect(globalThis.__.ui.poiManager.stopRotationAndSync).toHaveBeenCalled()
    })

    it('keeps rotation and panorama shortcuts available while the Replay Expert mockup is open', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        installedShortcutRemovers = installAppShortcuts({
            addShortcut: (target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            },
        })

        lgs.stores.ui.video.replayExpertMockupActive = true
        await callbacks.get('Alt+Shift+O')(makeEvent())
        await callbacks.get('Alt+Shift+P')(makeEvent())

        expect(__.ui.sceneManager.focus).toHaveBeenCalledOnce()
        expect(__.ui.cameraManager.updatePositionInformation).toHaveBeenCalledTimes(2)
        expect(lgs.stores.ui.mainUI.panorama.active).toBe(true)
    })

    it('reuses the latest mode-specific rotation speed when the target has no stored setting', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }

        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        globalThis.lgs.stores.ui.mainUI.rotate.rpm = 1.7
        globalThis.lgs.stores.ui.mainUI.panorama.rpm = 0.6

        await callbacks.get('Alt+Shift+O')(makeEvent())
        expect(globalThis.__.ui.sceneManager.focus).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({rpm: 1.7}),
        )

        await callbacks.get('Alt+Shift+P')(makeEvent())
        expect(globalThis.lgs.stores.ui.mainUI.panorama.rpm).toBe(0.6)
    })

    it('uses persisted journey settings when the focused centroid is represented by map coordinates', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }
        const journey = {
            element:  CURRENT_JOURNEY,
            slug:     'journey-a',
            rotation: {rpm: 0.6},
            panorama: {rpm: 0.7},
        }
        globalThis.lgs.theJourney = journey
        globalThis.lgs.stores.main.components.camera.target = {
            latitude:  48,
            longitude: 2,
            height:    120,
        }
        globalThis.__.ui.sceneManager.target = journey
        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        await callbacks.get('Alt+Shift+O')(makeEvent())
        expect(globalThis.__.ui.sceneManager.focus.mock.calls[0][1]).toMatchObject({
                                                                                rpm:    0.6,
                                                                                target: journey,
                                                                            })

        await callbacks.get('Alt+Shift+P')(makeEvent())
        expect(globalThis.lgs.stores.ui.mainUI.panorama.rpm).toBe(0.7)
        expect(globalThis.lgs.stores.ui.mainUI.panorama.target).toMatchObject({
                                                                                 element: CURRENT_JOURNEY,
                                                                                 slug:    journey.slug,
                                                                             })
    })

    it('toggles orbit widget visibility only while orbit is running', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }

        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        const callback = callbacks.get('Alt+O')
        expect(callback).toBeTypeOf('function')

        const event = makeEvent()

        globalThis.lgs.stores.ui.mainUI.rotate.running = true
        globalThis.lgs.stores.ui.mainUI.rotate.visible = true

        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.rotate.visible).toBe(false)

        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.rotate.visible).toBe(true)

        globalThis.lgs.stores.ui.mainUI.rotate.running = false
        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.rotate.visible).toBe(true)
    })

    it('toggles panorama widget visibility only while panorama is active', async () => {
        const {installAppShortcuts} = await import('@Core/events/appShortcuts')
        const callbacks = new Map()
        const shortcutManager = {
            addShortcut: vi.fn((target, keys, callback) => {
                callbacks.set(keys.join(','), callback)
                return vi.fn()
            }),
        }

        installedShortcutRemovers = installAppShortcuts(shortcutManager)

        const callback = callbacks.get('Alt+P')
        expect(callback).toBeTypeOf('function')

        const event = makeEvent()

        globalThis.lgs.stores.ui.mainUI.panorama.active = true
        globalThis.lgs.stores.ui.mainUI.panorama.visible = true

        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.panorama.visible).toBe(false)

        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.panorama.visible).toBe(true)

        globalThis.lgs.stores.ui.mainUI.panorama.active = false
        await callback(event)
        expect(globalThis.lgs.stores.ui.mainUI.panorama.visible).toBe(true)
    })
})
