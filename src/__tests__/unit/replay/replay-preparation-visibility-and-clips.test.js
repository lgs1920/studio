/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-preparation-visibility-and-clips.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-30
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {afterEach, describe, expect, it, vi} from 'vitest'
import {hideJourneyReplayPOIsForPreparation, restoreJourneyReplayPOIVisibility} from '@Core/ui/replay/JourneyReplayVisibilityController'
import {enterReplayPreparation} from '@Core/ui/replay/JourneyReplaySessionPlaybackController'
import {clipListForSlot} from '@Core/ui/replay/JourneyReplayClipController'
import {createBasicReplayTraceFocusClips} from '@Core/ui/replay/JourneyReplayBasicFocus'
import {JOURNEY_REPLAY_INTERNAL_CALL, JOURNEY_REPLAY_INTERNAL_STATE} from '@Core/ui/replay/JourneyReplayInternal'
import {REPLAY_CLIP_SLOT_START, REPLAY_CLIP_SLOT_STOP} from '@Core/ui/replay/JourneyReplayClips'
import {REPLAY_USER_MODE_BASIC, REPLAY_USER_MODE_EXPERT} from '@Core/ui/replay/ReplayUserModeConstants'

afterEach(() => vi.unstubAllGlobals())

describe('Replay preparation visibility and clip rules', () => {
    it('applies the configured Basic end-focus duration at one revolution every five seconds', () => {
        expect(createBasicReplayTraceFocusClips({}, {enabled: true, duration: 5}).stop[0].params)
            .toMatchObject({duration: 5, rpm: 12, focusTarget: 'trace-centroid'})
        expect(createBasicReplayTraceFocusClips({}, {enabled: false, duration: 5}).stop).toEqual([])
    })

    it('omits the end-focus clip from interactive Basic Replay when disabled for the current Journey', () => {
        const journey = {replay: {basic: {endFocus: {enabled: false, duration: 5}}}}
        vi.stubGlobal('lgs', {
            settings: {ui: {replay: {userMode: REPLAY_USER_MODE_BASIC}}},
            stores: {
                main: {theJourney: journey},
                replay: {userMode: REPLAY_USER_MODE_BASIC, basicPreparationActive: false},
            },
        })
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: {},
            [JOURNEY_REPLAY_INTERNAL_CALL]: {},
        }

        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_STOP)).toEqual([])
    })

    it('hides POIs during preparation and restores their saved visibility', () => {
        const poi = {id: 'poi-a', visible: true, entityVisible: true}
        const state = {replayPOIVisibilityState: new Map()}
        const call = {
            replayPOICandidates: () => [poi],
            isPOIVisibleBeforePlayback: () => poi.entityVisible,
            setPOIEntityVisibility: (item, visible) => {
                item.entityVisible = visible
            },
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: call,
        }
        vi.stubGlobal('lgs', {
            stores: {main: {components: {pois: {list: new Map([[poi.id, poi]])}}}},
        })

        hideJourneyReplayPOIsForPreparation(mode)
        expect(poi.entityVisible).toBe(false)
        expect(state.replayPOIVisibilityState.get(poi.id)).toEqual({visible: true})

        restoreJourneyReplayPOIVisibility(mode)
        expect(poi.entityVisible).toBe(true)
        expect(state.replayPOIVisibilityState.size).toBe(0)
    })

    it('keeps POIs hidden when camera preparation is not ready yet', async () => {
        const poi = {id: 'poi-pending-camera', visible: true, entityVisible: true}
        const state = {
            preparationTransitionToken: 0,
            replayPOIVisibilityState: new Map(),
            sceneRestorePromise: null,
        }
        const call = {
            configure: vi.fn(() => ({})),
            replayPOICandidates: () => [poi],
            isPOIVisibleBeforePlayback: () => poi.entityVisible,
            setPOIEntityVisibility: (item, visible) => {
                item.entityVisible = visible
            },
        }
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: state,
            [JOURNEY_REPLAY_INTERNAL_CALL]: call,
        }
        vi.stubGlobal('lgs', {
            settings: {ui: {replay: {userMode: REPLAY_USER_MODE_EXPERT}}},
            stores: {
                main: {components: {pois: {list: new Map([[poi.id, poi]])}}},
                replay: {basicPreparationActive: false},
            },
            scene: {requestRender: vi.fn()},
        })

        await expect(enterReplayPreparation(mode, {journey: {}})).resolves.toBe(false)
        expect(poi.entityVisible).toBe(false)
        expect(state.replayPOIVisibilityState.get(poi.id)).toEqual({visible: true})

        restoreJourneyReplayPOIVisibility(mode)
        expect(poi.entityVisible).toBe(true)
    })

    it('uses the trace-focus outro in Basic mode while keeping Expert clips', () => {
        const startClips = [{id: 'start'}]
        const stopClips = [{id: 'stop'}]
        const mode = {
            [JOURNEY_REPLAY_INTERNAL_STATE]: {},
            [JOURNEY_REPLAY_INTERNAL_CALL]: {
                clipSettings: () => ({start: startClips, stop: stopClips}),
            },
        }

        vi.stubGlobal('lgs', {
            settings: {ui: {replay: {userMode: REPLAY_USER_MODE_BASIC}}},
            stores:   {replay: {userMode: REPLAY_USER_MODE_EXPERT, basicPreparationActive: false}},
        })
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_START)).toEqual([])
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_STOP)).toMatchObject([expect.objectContaining({
            id: 'simple-trace-focus',
            clipId: 'focus',
            params: expect.objectContaining({duration: 3, focusTarget: 'trace-centroid', heightDelta: 2000, rpm: 12}),
        })])

        lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
        lgs.stores.replay.basicPreparationActive = true
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_START)).toEqual([])
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_STOP)).toMatchObject([expect.objectContaining({
            id: 'simple-trace-focus',
            clipId: 'focus',
            params: expect.objectContaining({duration: 3, focusTarget: 'trace-centroid', heightDelta: 2000, rpm: 12}),
        })])

        lgs.stores.replay.basicPreparationActive = false
        lgs.stores.replay.userMode = REPLAY_USER_MODE_BASIC
        lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_BASIC
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_START)).toEqual([])
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_STOP)).toMatchObject([expect.objectContaining({
            id: 'simple-trace-focus',
            clipId: 'focus',
            params: expect.objectContaining({duration: 3, focusTarget: 'trace-centroid', heightDelta: 2000, rpm: 12}),
        })])

        lgs.stores.replay.userMode = REPLAY_USER_MODE_EXPERT
        lgs.settings.ui.replay.userMode = REPLAY_USER_MODE_EXPERT
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_START).map(clip => clip.id))
            .toEqual(startClips.map(clip => clip.id))
        expect(clipListForSlot(mode, REPLAY_CLIP_SLOT_STOP).map(clip => clip.id))
            .toEqual(stopClips.map(clip => clip.id))
    })
})
