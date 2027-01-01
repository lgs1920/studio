/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: dynamic-time-widget.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-20
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {act, cleanup, render, waitFor} from '@testing-library/react'
import {DateTime} from 'luxon'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

const widgetMocks = vi.hoisted(() => ({config: null}))

vi.mock('@Components/MainUI/widgets/Widget', () => ({
    Widget: ({children, config}) => {
        widgetMocks.config = config
        return <div data-testid="widget-host">{children}</div>
    },
}))

vi.mock('@Core/ui/replay/ReplayOverlayResolver', () => ({
    isVideoWidgetEditorPhase: video => video.editing === true,
    resolveReplayDynamicFrameState: replay => ({
        active: replay?.active === true,
        progress: replay?.progress ?? 0,
        sample: replay?.sample ?? null,
    }),
    resolveReplayTimelineWidgetVisibility: () => true,
}))

vi.mock('@Core/ui/replay/ReplayWidgetFrameRenderers', () => ({
    registerReplayWidgetFrameRenderer: vi.fn(() => () => {}),
}))

vi.mock('@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas', () => ({
    Widget2Canvas: {refresh: vi.fn(async () => {})},
}))

vi.mock('@Components/Stats/dynamicTimeWidgetUtils', async importOriginal => {
    const actual = await importOriginal()
    return {
        ...actual,
        useJourneyTimeZone: () => 'Europe/Paris',
    }
})

import {DynamicTimeWidget} from '@Components/Stats/DynamicTimeWidget'
import {DynamicTimeWidgetPreview} from '@Components/Stats/DynamicTimeWidgetPreview'
import {DYNAMIC_TIME_WIDGET, VIDEO_WIDGETS_BOARD} from '@Core/constants'
import {Widget2Canvas} from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'

const JOURNEY_START = '2026-01-14T22:30:00Z'
const JOURNEY_STOP = '2026-01-16T22:30:00Z'
const NEXT_DAY_SAME_CLOCK = '2026-01-15T22:30:00Z'
const DYNAMIC_TIME_ID = `${DYNAMIC_TIME_WIDGET}#clock`

let originalRequestAnimationFrame
let originalCancelAnimationFrame
let frameCallbacks
let nextFrameId

/**
 * Installs a journey and widget configuration shared by the preview and live Replay tests.
 * @param {Object} [options={}] - Widget and video state overrides.
 */
const installGlobals = ({
    date = true,
    dateAlignment = 'horizontal',
    dateFormat = 'long',
    daySize,
    editing = false,
    sampleTime = JOURNEY_START,
} = {}) => {
    const metrics = proxy({points: [{time: JOURNEY_START}, {time: JOURNEY_STOP}]})
    const journey = {
        hasTime: true,
        metrics,
        getDate: () => ({
            start: JOURNEY_START,
            stop: JOURNEY_STOP,
            startCoordinates: {longitude: 2.3522, latitude: 48.8566},
            stopCoordinates: {longitude: 2.3522, latitude: 48.8566},
        }),
    }
    const configuration = proxy({
        default: {date: false, hourFormat: '24', size: 40},
        user: null,
        elements: {
            [DYNAMIC_TIME_ID]: {date, dateAlignment, dateFormat, daySize, hourFormat: '24', size: 40},
        },
    })

    globalThis.lgs = {
        canvas: document.body,
        gutter: {xs: 5},
        theJourney: journey,
        settings: {
            widgets: {
                [DYNAMIC_TIME_WIDGET]: {configuration},
            },
        },
        stores: {
            main: proxy({
                theJourney: {slug: 'journey-a'},
                components: {journeyStats: metrics},
            }),
            replay: proxy({
                active: true,
                progress: 0.5,
                sample: {time: sampleTime},
            }),
            ui: {
                video: proxy({
                    editing,
                    exporting: false,
                    finalizing: false,
                    preRecording: false,
                    snapshot: false,
                }),
            },
        },
    }
    globalThis.__ = {
        ui: {
            ui: {resolveItemColor: () => '#ffffff'},
            widgetManager: {
                resolveWidgetsBoardContainer: vi.fn(() => document.body),
            },
        },
    }
}

/**
 * Returns the localized date shown for an instant in the journey time zone.
 * @param {string} timestamp - ISO instant to format.
 * @returns {string} Localized date label.
 */
const journeyDateLabel = (timestamp, dateFormat = 'long') => {
    const format = {
        short: DateTime.DATE_SHORT,
        shortWeekday: {...DateTime.DATE_SHORT, weekday: 'short'},
        long: DateTime.DATE_FULL,
        longWeekday: DateTime.DATE_HUGE,
    }[dateFormat]

    return DateTime.fromISO(timestamp, {zone: 'UTC'})
                   .setZone('Europe/Paris')
                   .toLocaleString(format)
}

/**
 * Returns the localized clock shown for an instant in the journey time zone.
 * @param {string} timestamp - ISO instant to format.
 * @returns {string} Minute-resolution 24-hour time.
 */
const journeyTimeLabel = timestamp => DateTime.fromISO(timestamp, {zone: 'UTC'})
                                                   .setZone('Europe/Paris')
                                                   .toFormat('HH:mm')

beforeEach(() => {
    widgetMocks.config = null
    originalRequestAnimationFrame = globalThis.requestAnimationFrame
    originalCancelAnimationFrame = globalThis.cancelAnimationFrame
    frameCallbacks = new Map()
    nextFrameId = 0
    globalThis.requestAnimationFrame = vi.fn(callback => {
        nextFrameId += 1
        frameCallbacks.set(nextFrameId, callback)
        return nextFrameId
    })
    globalThis.cancelAnimationFrame = vi.fn()
    Widget2Canvas.refresh.mockClear()
})

afterEach(() => {
    cleanup()
    globalThis.lgs = undefined
    globalThis.__ = undefined
    globalThis.requestAnimationFrame = originalRequestAnimationFrame
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame
})

/**
 * Runs pending animation-frame callbacks inside React's update boundary.
 */
const flushAnimationFrames = () => {
    const callbacks = Array.from(frameCallbacks.values())
    frameCallbacks.clear()
    callbacks.forEach(callback => callback())
}

describe('Dynamic Time widget', () => {
    it('shows the departure date and time in its editor preview', () => {
        installGlobals({date: true})

        const {container} = render(<DynamicTimeWidgetPreview entity={DYNAMIC_TIME_ID}/>)

        expect(container.querySelector('.lgs-date-time-display-date')?.textContent).toBe(journeyDateLabel(JOURNEY_START))
        expect(container.querySelector('.lgs-date-time-display-time')?.textContent).toBe(journeyTimeLabel(JOURNEY_START))
        expect(container.querySelector('.lgs-date-time-display')?.dataset.dateTimeStacked).toBe('false')
    })

    it('sizes the complete localized date vertically while keeping the clock at Text size', () => {
        installGlobals({date: true, dateAlignment: 'vertical', dateFormat: 'longWeekday', daySize: 28})

        const {container} = render(<DynamicTimeWidgetPreview entity={DYNAMIC_TIME_ID}/>)
        const widget = container.querySelector('.dynamic-time-widget')
        const display = container.querySelector('.lgs-date-time-display')

        expect(container.querySelector('.lgs-date-time-display-date')?.textContent).toBe(
            journeyDateLabel(JOURNEY_START, 'longWeekday'),
        )
        expect(container.querySelector('.lgs-date-time-display-time')?.textContent).toBe(journeyTimeLabel(JOURNEY_START))
        expect(display?.dataset.dateTimeStacked).toBe('true')
        expect(widget?.style.getPropertyValue('--dynamic-time-widget-date-size')).toBe('28px')
        expect(widget?.style.fontSize).toBe('40px')
    })

    it('updates the displayed date and raster when the date changes but the clock time stays the same', async () => {
        installGlobals({date: true, editing: true, sampleTime: JOURNEY_START})

        const {container} = render(<DynamicTimeWidget id={DYNAMIC_TIME_ID} widgetsBoard={VIDEO_WIDGETS_BOARD}/>)
        expect(widgetMocks.config.captureMode).toBe('parts')
        act(() => flushAnimationFrames())

        expect(container.querySelector('.lgs-date-time-display-date')?.textContent).toBe(journeyDateLabel(JOURNEY_START))
        expect(container.querySelector('.lgs-date-time-display-time')?.textContent).toBe(journeyTimeLabel(JOURNEY_START))

        act(() => {
            lgs.stores.replay.sample.time = NEXT_DAY_SAME_CLOCK
        })

        await waitFor(() => {
            expect(container.querySelector('.lgs-date-time-display-date')?.textContent).toBe(journeyDateLabel(NEXT_DAY_SAME_CLOCK))
            expect(container.querySelector('.lgs-date-time-display-time')?.textContent).toBe(journeyTimeLabel(NEXT_DAY_SAME_CLOCK))
        })
        act(() => flushAnimationFrames())
        expect(Widget2Canvas.refresh).toHaveBeenCalledTimes(2)
    })

    it('uses the Replay departure override and preserves the sample time offset', () => {
        installGlobals({date: true, editing: true, sampleTime: '2026-01-15T00:30:00Z'})
        lgs.stores.replay.nightReplay = {
            departureTimestamp: Date.parse('2026-03-29T00:30:00.000Z'),
        }

        const {container} = render(<DynamicTimeWidget id={DYNAMIC_TIME_ID} widgetsBoard={VIDEO_WIDGETS_BOARD}/>)
        const shiftedTimestamp = '2026-03-29T02:30:00Z'

        expect(container.querySelector('.lgs-date-time-display-date')?.textContent).toBe(journeyDateLabel(shiftedTimestamp))
        expect(container.querySelector('.lgs-date-time-display-time')?.textContent).toBe(journeyTimeLabel(shiftedTimestamp))
    })

    it('keeps the existing clock-only output when Date-Time is disabled', () => {
        installGlobals({date: false})

        const {container} = render(<DynamicTimeWidgetPreview entity={DYNAMIC_TIME_ID}/>)

        expect(container.querySelector('.lgs-date-time-display')).toBeNull()
        expect(container.querySelector('[role="timer"]')?.textContent).toBe(journeyTimeLabel(JOURNEY_START))
    })
})
