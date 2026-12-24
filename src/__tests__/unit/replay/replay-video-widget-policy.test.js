/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-widget-policy.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-25
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    filterReplayVideoWidgetKeys,
    getBasicReplayWidgetVisibility,
    getReplayVideoWidgetTypes,
    getReplayVideoWidgetKeys,
    getReplayVideoWidgetRegistrationId,
    isReplayVideoWidgetAllowed,
    resolveReplayVideoWidgetMode,
    scopeReplayVideoWidgetId,
    REPLAY_VIDEO_WIDGET_TYPES,
    REPLAY_VIDEO_BASIC_WIDGET_TYPES,
} from '@Core/ui/replay/ReplayVideoWidgetPolicy'
import {DYNAMIC_STATS_WIDGET} from '@Core/constants'
import {afterEach, describe, expect, it} from 'vitest'

describe('Replay video widget policy', () => {
    afterEach(() => {
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('requires Compass and Profile in Basic Replay and leaves them optional in Expert Replay', () => {
        expect(REPLAY_VIDEO_WIDGET_TYPES).toEqual([
            'credits-widget',
            'logo-widget',
        ])
        expect(REPLAY_VIDEO_BASIC_WIDGET_TYPES).toEqual([
            'compass-widget',
            'credits-widget',
            DYNAMIC_STATS_WIDGET,
            'logo-widget',
            'profile-widget',
        ])
        expect(getReplayVideoWidgetTypes({basicReplay: false})).toEqual(REPLAY_VIDEO_WIDGET_TYPES)
        expect(getReplayVideoWidgetTypes({basicReplay: true})).toEqual(REPLAY_VIDEO_BASIC_WIDGET_TYPES)
        expect(getReplayVideoWidgetTypes({
            basicReplay: true,
            widgetVisibility: {showCompass: true, showDynamicStats: false, showProfile: true},
        })).not.toContain(DYNAMIC_STATS_WIDGET)
    })

    it('defaults Dynamic Stats on and reads its visibility from the Journey', () => {
        expect(getBasicReplayWidgetVisibility({replay: {basic: {}}}).showDynamicStats).toBe(true)
        expect(getBasicReplayWidgetVisibility({replay: {basic: {showDynamicStats: false}}}).showDynamicStats).toBe(false)
    })

    it('keeps only one Compass instance visible in Basic Replay', () => {
        expect(filterReplayVideoWidgetKeys([
            'compass-widget#basic-replay#top',
            'journey-stats-widget#expert-replay#expert',
            'compass-widget#basic-replay#bottom',
            'credits-widget#basic-replay',
        ], {basicReplay: true})).toEqual([
            'compass-widget#basic-replay#top',
            'credits-widget#basic-replay',
        ])
    })

    it('keeps one Basic-owned Dynamic Stats instance only when enabled', () => {
        const widgetVisibility = {showCompass: true, showDynamicStats: true, showProfile: true}
        expect(filterReplayVideoWidgetKeys([
            `${DYNAMIC_STATS_WIDGET}#basic-replay#top`,
            `${DYNAMIC_STATS_WIDGET}#expert-replay#expert`,
            `${DYNAMIC_STATS_WIDGET}#basic-replay#bottom`,
        ], {basicReplay: true, widgetVisibility})).toEqual([
            `${DYNAMIC_STATS_WIDGET}#basic-replay#top`,
        ])
        expect(filterReplayVideoWidgetKeys([
            `${DYNAMIC_STATS_WIDGET}#basic-replay`,
        ], {basicReplay: true, widgetVisibility: {...widgetVisibility, showDynamicStats: false}})).toEqual([])
    })

    it('keeps one copy of the mandatory brand and attribution widgets in Expert Replay', () => {
        expect(filterReplayVideoWidgetKeys([
            'credits-widget#saved',
            'credits-widget#old',
            'logo-widget#saved',
            'logo-widget#old',
            'compass-widget#first',
            'compass-widget#second',
        ], {basicReplay: false})).toEqual([
            'credits-widget#saved',
            'logo-widget#saved',
            'compass-widget#first',
            'compass-widget#second',
        ])
    })

    it('selects the same lowest-layer Compass instance used for Replay capture', () => {
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'basic'}}},
            stores: {
                replay: {userMode: 'basic', basicPreparationActive: false},
                ui: {
                    widget: {
                        list: new Map([
                            ['compass-widget#basic-replay#top', {widgetsBoard: 'video-crop-zone', zIndex: 6000}],
                            ['compass-widget#basic-replay#bottom', {widgetsBoard: 'video-crop-zone', zIndex: 5000}],
                            ['credits-widget#basic-replay', {widgetsBoard: 'video-crop-zone', zIndex: 10000}],
                        ]),
                    },
                },
            },
        }

        expect(getReplayVideoWidgetKeys({basicReplay: true})).toEqual([
            'compass-widget#basic-replay#bottom',
            'credits-widget#basic-replay',
        ])
    })

    it('allows every content widget and excludes capture infrastructure', () => {
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            stores: {replay: {userMode: 'expert', basicPreparationActive: false}},
        }
        expect(filterReplayVideoWidgetKeys([
            'journey-stats-widget#expert-replay#1',
            'compass-widget#expert-replay#1',
            'credits-widget#expert-replay',
            'logo-widget#expert-replay',
            'text-widget#expert-replay#title',
            'video-crop-zone',
            'replay-timeline-widget',
            'compass-widget#expert-replay#1',
        ])).toEqual([
            'journey-stats-widget#expert-replay#1',
            'compass-widget#expert-replay#1',
            'credits-widget#expert-replay',
            'logo-widget#expert-replay',
            'text-widget#expert-replay#title',
        ])
        expect(isReplayVideoWidgetAllowed('credits-widget#expert-replay')).toBe(true)
        expect(isReplayVideoWidgetAllowed('compass-widget#expert-replay#1')).toBe(true)
        expect(isReplayVideoWidgetAllowed('logo-widget#expert-replay')).toBe(true)
        expect(isReplayVideoWidgetAllowed('journey-stats-widget#expert-replay#1')).toBe(true)
        expect(isReplayVideoWidgetAllowed('text-widget#expert-replay#title')).toBe(true)
        expect(filterReplayVideoWidgetKeys([
            'journey-stats-widget#expert-replay#1',
            'compass-widget#basic-replay#1',
            'credits-widget#basic-replay',
            'logo-widget#basic-replay',
            'profile-widget#basic-replay',
            'text-widget#expert-replay#title',
        ], {basicReplay: true})).toEqual([
            'compass-widget#basic-replay#1',
            'credits-widget#basic-replay',
            'logo-widget#basic-replay',
            'profile-widget#basic-replay',
        ])
        expect(isReplayVideoWidgetAllowed('journey-stats-widget#expert-replay#1', {basicReplay: true})).toBe(false)
        expect(isReplayVideoWidgetAllowed('text-widget#title', {basicReplay: true})).toBe(false)
        expect(isReplayVideoWidgetAllowed('video-crop-zone')).toBe(false)
        expect(isReplayVideoWidgetAllowed('replay-timeline-widget')).toBe(false)
    })

    it('collects every content widget registered on the video board', () => {
        globalThis.__ = {
            ui: {
                widgetCache: {
                    getAll: () => new Map([
                        ['journey-stats-widget', {widgetsBoard: 'video-crop-zone', zIndex: 6000}],
                        ['logo-widget', {widgetsBoard: 'video-crop-zone', zIndex: 10001}],
                        ['compass-widget#1', {widgetsBoard: 'video-crop-zone', zIndex: 5000}],
                        ['video-crop-zone', {widgetsBoard: 'video-crop-zone', zIndex: 1}],
                    ]),
                },
            },
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            stores: {
                replay: {userMode: 'basic', basicPreparationActive: false},
                ui: {
                    widget: {
                        list: new Map([
                            ['journey-stats-widget', {widgetsBoard: 'video-crop-zone', zIndex: 6000}],
                            ['text-widget#title', {widgetsBoard: 'video-crop-zone', zIndex: 4000}],
                        ]),
                    },
                },
            },
        }

        expect(getReplayVideoWidgetKeys({basicReplay: false})).toEqual([
            'text-widget#title',
            'compass-widget#1',
            'journey-stats-widget',
            'logo-widget',
        ])
    })

    it('orders mandatory composition widgets above content regardless of the supplied order', () => {
        expect(getReplayVideoWidgetKeys({
            widgetKeys: ['logo-widget', 'text-widget#cover', 'credits-widget'],
            basicReplay: false,
        })).toEqual([
            'text-widget#cover',
            'logo-widget',
            'credits-widget',
        ])
    })

    it('assigns every Replay video instance to exactly one mode', () => {
        const basicId = 'profile-widget#basic-replay#instance'
        const expertId = 'profile-widget#expert-replay#instance'
        const legacyExpertId = 'profile-widget#legacy-instance'

        expect(getReplayVideoWidgetRegistrationId('profile-widget', {basicReplay: true}))
            .toBe('profile-widget#basic-replay')
        expect(getReplayVideoWidgetRegistrationId(DYNAMIC_STATS_WIDGET, {basicReplay: true}))
            .toBe(`${DYNAMIC_STATS_WIDGET}#basic-replay`)
        expect(getReplayVideoWidgetRegistrationId('profile-widget', {basicReplay: false}))
            .toBe('profile-widget#expert-replay')
        expect(resolveReplayVideoWidgetMode(basicId)).toBe('basic')
        expect(resolveReplayVideoWidgetMode(expertId)).toBe('expert')
        expect(resolveReplayVideoWidgetMode(legacyExpertId)).toBe('expert')
        expect(scopeReplayVideoWidgetId(legacyExpertId, 'basic'))
            .toBe('profile-widget#basic-replay#legacy-instance')
        expect(filterReplayVideoWidgetKeys([basicId, expertId, legacyExpertId], {basicReplay: true}))
            .toEqual([basicId])
        expect(filterReplayVideoWidgetKeys([basicId, expertId, legacyExpertId], {basicReplay: false}))
            .toEqual([expertId, legacyExpertId])
    })
})
