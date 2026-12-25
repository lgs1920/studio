/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: settings-section.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-05-02
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {writeReplayExpertEditorSplitPositions}              from '@Components/JourneyReplay/replayExpertEditorLayoutStore'
import { SETTINGS_STORE }                                  from '@Core/constants'
import { Settings }                                       from '@Core/settings/Settings'
import { SettingsSection }                                 from '@Core/settings/SettingsSection'
import { Track }                                           from '@Core/Track'
import {readFileSync}                                      from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {parse}                                             from 'yaml'

/**
 * Let the Valtio subscription queue flush without waiting on wall-clock time.
 *
 * @returns {Promise<void>} Promise resolved after the subscription microtasks.
 */
const waitForSubscription = async () => {
    await Promise.resolve()
    await Promise.resolve()
}

vi.mock('@Utils/UIToast', () => ({
    UIToast: {
        DURATION: 5000,
        error:    vi.fn(),
        notify:   vi.fn(),
        success:  vi.fn(),
        warning:  vi.fn(),
    },
    LGS_ERROR_TOAST:       'danger',
    LGS_INFORMATION_TOAST: 'primary',
    LGS_SUCCESS_TOAST:     'success',
    LGS_WARNING_TOAST:     'warning',
}))

describe('SettingsSection', () => {
    beforeEach(() => {
        vi.stubGlobal('lgs', {
            configuration: {
                ui: {
                    profile: {
                        liveData: false,
                    },
                },
                widgets: {
                    'journey-stats-widget': {
                        configuration: {
                            default: {
                                title: 'Journey Stats',
                            },
                            user: {},
                            elements: {},
                        },
                    },
                    'dynamic-stats-widget': {
                        configuration: {
                            default: {
                                title: 'Dynamic Stats',
                            },
                            user: {},
                            elements: {},
                        },
                    },
                },
                journey: {
                    hideOtherJourneys: false,
                    activity: {
                        default: 'trek',
                        types: [
                            {
                                id:       'trek',
                                label:    'Trek',
                                icon:         'person-hiking',
                                minSegmentDuration: 2,
                                minSegmentDistance: 3,
                                maxAltitudeJump: 10,
                                altitudeSmoothingWindow: 3,
                                maxSpeed: 3,
                                maxPace: 0,
                                maxSpeedDelta: 0,
                                stopDuration: 60,
                            },
                        ],
                    },
                },
            },
            savedConfiguration: {
                ui: {
                    profile: {
                        liveData: false,
                    },
                },
                widgets: {
                    'journey-stats-widget': {
                        configuration: {
                            default: {
                                title: 'Journey Stats',
                            },
                            user: {},
                            elements: {},
                        },
                    },
                    'dynamic-stats-widget': {
                        configuration: {
                            default: {
                                title: 'Dynamic Stats',
                            },
                            user: {},
                            elements: {},
                        },
                    },
                },
                journey: {
                    hideOtherJourneys: false,
                    activity: {
                        default: 'trek',
                        types:   [
                            {
                                id:             'trek',
                                label:          'Trek',
                                icon:           'person-hiking',
                                minSegmentDuration: 2,
                                minSegmentDistance: 3,
                                maxAltitudeJump: 10,
                                altitudeSmoothingWindow: 3,
                                maxSpeed:       3,
                                maxClimbRate:   1.5,
                                maxDescentRate: 2.5,
                                maxPace:        0,
                                maxSpeedDelta:  0,
                                stopDuration:   60,
                                stopSpeedLimit: 0.2,
                            },
                        ],
                    },
                },
            },
            db: {
                settings: {
                    get: vi.fn(async () => null),
                    put: vi.fn(async () => undefined),
                },
            },
        })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('persists nested journey activity threshold changes', async () => {
        const section = new SettingsSection('journey')
        await section.init()
        lgs.db.settings.put.mockClear()

        section.content.activity.types[0].maxSpeed = 4.25
        await waitForSubscription()

        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'journey',
            expect.objectContaining({
                activity: expect.objectContaining({
                    types: [
                        expect.objectContaining({
                            id:       'trek',
                            maxSpeed: 4.25,
                        }),
                    ],
                }),
            }),
            SETTINGS_STORE,
        )
    })

    it('awaits persistence for an explicitly requested settings section', async () => {
        const previousInstance = Settings.instance
        Settings.instance = null
        vi.stubGlobal('__', {app: {camelCase: () => 'getUi'}})

        try {
            const settings = new Settings()
            const save = vi.fn(async () => undefined)
            settings.add({key: 'ui', content: {}, save})

            await expect(settings.persist('ui')).resolves.toBe(true)
            await expect(settings.persist('missing')).resolves.toBe(false)
            expect(save).toHaveBeenCalledOnce()
        }
        finally {
            Settings.instance = previousInstance
        }
    })

    it('persists and reloads Replay Expert split positions through the UI settings section', async () => {
        const previousInstance = Settings.instance
        Settings.instance = null
        vi.stubGlobal('__', {app: {camelCase: () => 'getUi'}})

        const defaults = {
            profile: {liveData: false},
            replayExpertEditor: {
                splitPositions: {timeline: 30, settings: 25, widgets: 32},
            },
        }
        let persistedSettings = JSON.parse(JSON.stringify(defaults))
        lgs.configuration.ui = JSON.parse(JSON.stringify(defaults))
        lgs.db.settings.get.mockImplementation(async () => persistedSettings)
        lgs.db.settings.put.mockImplementation(async (_key, value) => {
            persistedSettings = JSON.parse(JSON.stringify(value))
        })

        try {
            const section = new SettingsSection('ui')
            await section.init()
            const settings = new Settings()
            settings.add(section)
            lgs.settings = settings

            const positions = {timeline: 41, settings: 36, widgets: 47}
            await expect(writeReplayExpertEditorSplitPositions(positions)).resolves.toEqual(positions)
            await waitForSubscription()
            expect(persistedSettings.replayExpertEditor.splitPositions).toEqual(positions)

            const reopenedSection = new SettingsSection('ui')
            await reopenedSection.init()
            expect(reopenedSection.content.replayExpertEditor.splitPositions).toEqual(positions)
        }
        finally {
            Settings.instance = previousInstance
        }
    })

    it('persists split positions through the settings database when the Settings singleton is stale', async () => {
        lgs.settings = {
            ui: {
                replay: {},
                replayExpertEditor: {
                    splitPositions: {timeline: 30, settings: 25, widgets: 32},
                },
            },
        }

        const positions = {timeline: 41, settings: 36, widgets: 47}
        await expect(writeReplayExpertEditorSplitPositions(positions)).resolves.toEqual(positions)

        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'ui',
            expect.objectContaining({
                replayExpertEditor: {splitPositions: positions},
            }),
            SETTINGS_STORE,
        )
        expect(lgs.configuration.ui.replayExpertEditor.splitPositions).toEqual(positions)
    })

    it('keeps persisted journey activity thresholds on restart', async () => {
        lgs.db.settings.get.mockResolvedValue({
                                                  activity: {
                                                      default: 'trek',
                                                      types:   [
                                                          {
                                                              id:             'trek',
                                                              label:          'Trek',
                                                              icon:           'person-hiking',
                                                              maxSpeed:       4.25,
                                                              maxClimbRate:   1.5,
                                                              maxDescentRate: 2.5,
                                                              stopDuration:   60,
                                                              stopSpeedLimit: 0.2,
                                                          },
                                                      ],
                                                  },
                                              })

        const section = new SettingsSection('journey')
        await section.init()

        expect(section.content.activity.types[0].maxSpeed).toBe(4.25)
        expect(lgs.configuration.journey.activity.types[0].maxSpeed).toBe(4.25)
    })

    it('keeps the persisted hide other journeys preference on restart', async () => {
        lgs.db.settings.get.mockResolvedValue({
            hideOtherJourneys: true,
        })

        const section = new SettingsSection('journey')
        await section.init()

        expect(section.content.hideOtherJourneys).toBe(true)
        expect(lgs.configuration.journey.hideOtherJourneys).toBe(true)
        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'journey',
            expect.objectContaining({hideOtherJourneys: true}),
            SETTINGS_STORE,
        )
    })

    it('removes the retired Fix Path section length preference during settings sync', () => {
        const section = new SettingsSection('journey')
        const storedJourney = {
            ...JSON.parse(JSON.stringify(lgs.configuration.journey)),
            fixPathMaxSegmentMeters: 500,
        }

        const migrated = section.update(storedJourney, lgs.configuration.journey)

        expect(migrated).not.toHaveProperty('fixPathMaxSegmentMeters')
    })

    it('adds CamBall defaults for existing profiles and keeps both user choices after reload', async () => {
        const {camBall} = parse(readFileSync('public/settings.yaml', 'utf8')).ui
        expect(camBall).toEqual({visible: true, followPitch: false})
        let saved = {profile: {liveData: false}}
        lgs.configuration.ui.camBall = {...camBall}
        lgs.db.settings.get.mockImplementation(async () => saved)
        lgs.db.settings.put.mockImplementation(async (_, value) => { saved = value })

        const section = new SettingsSection('ui')
        await section.init()
        expect(section.content.camBall).toEqual(camBall)
        section.content.camBall.visible = false
        section.content.camBall.followPitch = true
        await waitForSubscription()
        expect(saved.camBall).toEqual({visible: false, followPitch: true})

        lgs.configuration.ui.camBall = {...camBall}
        const reopened = new SettingsSection('ui')
        await reopened.init()
        expect(reopened.content.camBall).toEqual({visible: false, followPitch: true})
    })

    it('migrates persisted joystick preferences to CamBall settings', async () => {
        lgs.configuration.ui.camBall = {visible: true, followPitch: false}
        let saved = {
            profile: {liveData: false},
            joystick: {visible: false, followPitch: true},
        }
        lgs.db.settings.get.mockImplementation(async () => saved)
        lgs.db.settings.put.mockImplementation(async (_, value) => { saved = value })

        const section = new SettingsSection('ui')
        await section.init()

        expect(section.content.camBall).toEqual({visible: false, followPitch: true})
        expect(section.content).not.toHaveProperty('joystick')
        expect(saved.camBall).toEqual({visible: false, followPitch: true})
        expect(saved).not.toHaveProperty('joystick')
    })

    it('keeps user replay settings while adding new default keys', () => {
        const section = new SettingsSection('ui')
        const merged = section.update(
            {
                replay: {
                    duration:    240,
                    loop:        true,
                    progression: {
                        fill: {
                            color:   '#123456',
                            opacity: 0.4,
                            width:   7,
                        },
                    },
                },
            },
            {
                replay: {
                    duration:    60,
                    loop:        false,
                    progression: {
                        fill: {
                            color:   '#ff6a00',
                            opacity: 1,
                            width:   2,
                            profileMarker: 8,
                        },
                        border: {
                            profileMarker: 2,
                        },
                    },
                    profileInfo: {
                        color:         '#ffffff',
                        useTrackStyle: false,
                    },
                },
            },
        )

        expect(merged.replay.duration).toBe(240)
        expect(merged.replay.loop).toBe(true)
        expect(merged.replay.progression.fill.color).toBe('#123456')
        expect(merged.replay.progression.fill.opacity).toBe(0.4)
        expect(merged.replay.progression.fill.width).toBe(7)
        expect(merged.replay.progression.fill.profileMarker).toBeUndefined()
        expect(merged.replay.progression.border?.profileMarker).toBeUndefined()
        expect(merged.replay.profileInfo).toBeUndefined()
    })

    it('adds widget grid settings to existing UI settings', () => {
        const section = new SettingsSection('ui')
        const merged = section.update(
            {
                toolbars: {
                    opacity: 0.7,
                },
            },
            {
                toolbars: {
                    opacity: 0.9,
                },
                widgets: {
                    grid: {
                        enabled: false,
                        size:    30,
                        snap:    true,
                    },
                },
            },
        )

        expect(merged.widgets.grid).toEqual({
            enabled: false,
            size:    30,
            snap:    true,
        })
    })

    it('preserves the user widget grid settings when the UI template changes', () => {
        const section = new SettingsSection('ui')
        const merged = section.update(
            {
                widgets: {
                    grid: {
                        enabled: true,
                        size:    50,
                        snap:    false,
                    },
                },
            },
            {
                widgets: {
                    grid: {
                        enabled: false,
                        size:    30,
                        snap:    true,
                    },
                },
            },
        )

        expect(merged.widgets.grid).toEqual({
            enabled: true,
            size:    50,
            snap:    false,
        })
    })

    it('preserves the widget dock presentation when the UI template changes', () => {
        const section = new SettingsSection('ui')
        const merged = section.update(
            {
                widgets: {
                    dock: {
                        id:         'replay-timeline-widget',
                        size:       540,
                        dimensions: {width: 620, height: 280},
                    },
                },
            },
            {
                widgets: {
                    dock: {
                        id:   null,
                        mode: 'scene',
                        size: 320,
                    },
                },
            },
        )

        expect(merged.widgets.dock).toEqual({
            id:         'replay-timeline-widget',
            size:       540,
            dimensions: {width: 620, height: 280},
        })
    })

    it('restores saved video export choices over UI template defaults', async () => {
        const section = new SettingsSection('ui')
        const savedVideo = {
            fps: 1,
            quality: 1,
            ratio: '16x9',
            renderHostMode: 'isolated',
            resolutionProfile: '4k-uhd',
            customDimensions: {width: 3840, height: 2160},
            renderQuality: 'maximum',
            readinessPolicy: 'strict',
        }
        lgs.configuration.ui = {
            profile: {liveData: false},
            video: {
                fps: 1,
                quality: 1,
                ratio: '16x9',
                renderHostMode: 'visible',
                resolutionProfile: 'automatic',
                customDimensions: {width: 1920, height: 1080},
                renderQuality: 'standard',
            },
        }
        lgs.db.settings.get.mockResolvedValue({
            profile: {liveData: false},
            video: savedVideo,
        })

        await section.init()

        expect(section.content.video).toEqual(savedVideo)
        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'ui',
            expect.objectContaining({video: savedVideo}),
            SETTINGS_STORE,
        )
    })

    it('keeps replay excluded but still syncs its clips subtree', () => {
        const section = new SettingsSection('ui')
        const merged = section.update(
            {
                replay: {
                    camera: {
                        altitude: 900,
                    },
                    clips: {
                        catalog: {
                            'take-off': {
                                label: 'Custom take-off',
                            },
                        },
                    },
                },
            },
            {
                replay: {
                    camera: {
                        altitude: 1200,
                        pitch:    -65,
                    },
                    clips: {
                        catalog: {
                            'take-off': {
                                label: 'TakeOff',
                                slots: ['start'],
                            },
                            landing: {
                                label: 'Landing',
                                slots: ['stop'],
                            },
                        },
                    },
                },
            },
        )

        expect(merged.replay.camera.altitude).toBe(900)
        expect(merged.replay.camera.pitch).toBeUndefined()
        expect(merged.replay.clips.catalog['take-off'].label).toBe('TakeOff')
        expect(merged.replay.clips.catalog['take-off'].slots).toEqual(['start'])
        expect(merged.replay.clips.catalog.landing).toEqual({
            label: 'Landing',
            slots: ['stop'],
        })
    })

    it('migrates persisted Replay UI settings from the legacy key to Basic', async () => {
        const legacySettings = {duration: 20, dryRun: true}
        lgs.db.settings.get.mockResolvedValue({
            profile: {liveData: false},
            replay: {
                userMode: 'basic',
                simple: legacySettings,
            },
        })

        const section = new SettingsSection('ui')
        await section.init()

        expect(section.content.replay.basic).toEqual(legacySettings)
        expect(section.content.replay).not.toHaveProperty('simple')
        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'ui',
            expect.objectContaining({
                replay: expect.objectContaining({
                    userMode: 'basic',
                    basic: legacySettings,
                }),
            }),
            SETTINGS_STORE,
        )
        const persistedReplay = lgs.db.settings.put.mock.calls.at(-1)[1].replay
        expect(persistedReplay).not.toHaveProperty('simple')
    })

    it('adds missing excluded primitive defaults without overwriting existing user choices', () => {
        const section = new SettingsSection('layers')
        const merged = section.update(
            {
                base:    'custom-base',
                overlay: null,
                terrain: 'cesium-world',
            },
            {
                base:    'arcgis-normal',
                base3d:  null,
                tiles3d: null,
                overlay: null,
                terrain: 'cesium-world',
            },
        )

        expect(merged.base).toBe('custom-base')
        expect(merged.base3d).toBeNull()
        expect(merged.tiles3d).toBeNull()
    })

    it('persists a burst of synchronous writes once and cancels pending work on unsubscribe', async () => {
        const section = new SettingsSection('ui')
        section.content = {profile: {liveData: false}}
        const stop = section.subscribeToChange()
        try {
            section.content.profile.liveData = true
            section.content.profile.liveData = false
            await waitForSubscription()
            expect(lgs.db.settings.put).toHaveBeenCalledExactlyOnceWith(
                'ui', {profile: {liveData: false}}, SETTINGS_STORE,
            )
            section.content.profile.liveData = true
        }
        finally {
            stop()
        }
        await waitForSubscription()
        expect(lgs.db.settings.put).toHaveBeenCalledOnce()
    })

    it('persists profile UI settings changes', async () => {
        const section = new SettingsSection('ui')
        await section.init()
        lgs.db.settings.put.mockClear()

        section.content.profile.liveData = true
        await waitForSubscription()

        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'ui',
            expect.objectContaining({
                                        profile: expect.objectContaining({
                                                                             liveData: true,
                                                                         }),
                                    }),
            SETTINGS_STORE,
        )
    })

    it('hydrates and persists the full activity catalog when only partial values exist', async () => {
        const section = new SettingsSection('journey')
        await section.init()
        lgs.settings = {
            journey: section.content,
        }
        section.content.activity.types = [
            {
                id:       'trek',
                maxSpeed: 4.25,
            },
        ]
        await waitForSubscription()
        lgs.db.settings.put.mockClear()

        const catalog = Track.ensureActivityCatalogPersistence()
        await waitForSubscription()

        expect(catalog).toEqual({
                                    default: 'trek',
                                    types:   [
                                        expect.objectContaining({
                                                                    id:             'trek',
                                                                    label:          'Trek',
                                                                    icon:           'person-hiking',
                                                                    maxSpeed:       4.25,
                                                                    maxClimbRate:   1.5,
                                                                    maxDescentRate: 2.5,
                                                                    stopDuration:   60,
                                                                    stopSpeedLimit: 0.2,
                                                                }),
                                    ],
                                })
        expect(lgs.db.settings.put).toHaveBeenCalledWith(
            'journey',
            expect.objectContaining({
                                        activity: expect.objectContaining({
                                                                              default: 'trek',
                                                                              types:   [
                                                                                  expect.objectContaining({
                                                                                                              id:             'trek',
                                                                                                              label:          'Trek',
                                                                                                              icon:           'person-hiking',
                                                                                                              maxSpeed:       4.25,
                                                                                                              maxClimbRate:   1.5,
                                                                                                              maxDescentRate: 2.5,
                                                                                                              stopDuration:   60,
                                                                                                              stopSpeedLimit: 0.2,
                                                                                                          }),
                                                                              ],
                                                                          }),
                                    }),
            SETTINGS_STORE,
        )
    })

    it('adds new widget definitions from the template when widgets are persisted', async () => {
        lgs.db.settings.get.mockResolvedValue({
            'journey-stats-widget': {
                configuration: {
                    default: {
                        title: 'Persisted Journey Stats',
                    },
                    user: {},
                    elements: {},
                },
            },
        })

        const section = new SettingsSection('widgets')
        await section.init()

        expect(section.content['journey-stats-widget'].configuration.default.title).toBe('Persisted Journey Stats')
        expect(section.content['dynamic-stats-widget']).toBeDefined()
        expect(section.content['dynamic-stats-widget'].configuration.default.title).toBe('Dynamic Stats')
        expect(lgs.configuration.widgets['dynamic-stats-widget']).toBeDefined()
    })

    it('migrates legacy scalar widget text values into nested text content objects', () => {
        const section = new SettingsSection('widgets')
        const merged = section.update(
            {
                'text-widget': {
                    configuration: {
                        default: {
                            text: 'Legacy text value',
                        },
                    },
                },
            },
            {
                'text-widget': {
                    configuration: {
                        default: {
                            text: {
                                content: 'Enter text here',
                                color:   '#ffffff',
                                opacity: 1,
                            },
                        },
                    },
                },
            },
        )

        expect(merged['text-widget'].configuration.default.text).toEqual({
            content: 'Legacy text value',
            color:   '#ffffff',
            opacity: 1,
        })
    })
})
