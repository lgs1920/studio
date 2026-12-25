/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-video-overlay-composer.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-07-22
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    buildReplayVideoComposerOverlays,
    flushReplayVideoOverlayCanvases,
    getReplayVideoOverlayMetrics,
    isReplayVideoWidgetReady,
    resolveReplayVideoWidgetScale,
} from '@Core/ui/replay/ReplayVideoOverlayComposer'
import { buildReplayVideoRenderSpec } from '@Core/ui/replay/ReplayVideoRenderSpec'
import { Widget2Canvas } from '@Core/ui/widget-manager/widget-2-canvas/Widget2Canvas'
import { registerReplayWidgetFrameRenderer } from '@Core/ui/replay/ReplayWidgetFrameRenderers'

describe('getReplayVideoOverlayMetrics', () => {
    beforeEach(() => {
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getShadowMargins: vi.fn((x, y, blur, spread = 0) => ({
                        top:    Math.max(0, blur + spread - y),
                        right:  Math.max(0, blur + spread + x),
                        bottom: Math.max(0, blur + spread + y),
                        left:   Math.max(0, blur + spread - x),
                    })),
                },
            },
        }
    })

    afterEach(() => {
        vi.restoreAllMocks()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('does not derive widget scale from a rotated bounding box', () => {
        const widget = document.createElement('div')
        widget.style.width = '100px'
        widget.style.height = '40px'
        widget.style.transform = 'rotate(45deg)'
        widget.getBoundingClientRect = () => ({width: 100, height: 100})

        expect(resolveReplayVideoWidgetScale(widget, 1)).toEqual({x: 1, y: 1})
    })

    it('reads scale from a CSS matrix when DOMMatrix is unavailable', () => {
        const widget = document.createElement('div')
        widget.style.transform = 'matrix(2, 0, 0, 3, 0, 0)'
        vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({transform: widget.style.transform})

        expect(resolveReplayVideoWidgetScale(widget, 1)).toEqual({x: 2, y: 3})
    })

    it('does not turn text shadows into overlay margins', () => {
        const element = {children: []}
        const originalGetComputedStyle = globalThis.getComputedStyle
        globalThis.getComputedStyle = vi.fn(() => ({
            backdropFilter: 'none',
            borderRadius:    '0px',
            borderWidth:     '0px',
            boxShadow:       'none',
            textShadow:      'rgba(0, 0, 0, 0.5) 0px 4px 8px',
        }))

        expect(getReplayVideoOverlayMetrics(element).margins).toEqual({top: 0, right: 0, bottom: 0, left: 0})

        globalThis.getComputedStyle = originalGetComputedStyle
    })

    it('does not include hidden replay diagnostics canvases in the video', () => {
        const container = document.createElement('div')
        const diagnosticsCanvas = document.createElement('canvas')
        diagnosticsCanvas.hidden = true
        diagnosticsCanvas.dataset.replayVideoOverlayCanvas = 'true'
        container.appendChild(diagnosticsCanvas)

        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            viewer: {
                container,
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['unused-widget'],
        })

        expect(composer.beginUpdate).toHaveBeenCalledOnce()
        expect(composer.addOverlay).not.toHaveBeenCalled()
        expect(composer.endUpdate).toHaveBeenCalledOnce()
    })

    it('includes visible replay diagnostics canvases in the video', () => {
        const container = document.createElement('div')
        const diagnosticsCanvas = document.createElement('canvas')
        diagnosticsCanvas.dataset.replayVideoOverlayCanvas = 'true'
        container.appendChild(diagnosticsCanvas)

        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            viewer: {
                container,
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['unused-widget'],
        })

        expect(composer.addOverlay).toHaveBeenCalledWith(
            diagnosticsCanvas,
            expect.objectContaining({
                w: 320,
                h: 180,
            }),
        )
    })

    it('can bypass replay widget visibility filtering during Replay export', () => {
        const widgetEl = document.createElement('div')
        widgetEl.hidden = true
        const widgetCanvas = document.createElement('canvas')
        widgetCanvas.className = 'lgs-widget-canvas'
        widgetCanvas.width = 160
        widgetCanvas.height = 90
        widgetEl.appendChild(widgetCanvas)

        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {
                container: document.createElement('div'),
            },
        }
        globalThis.__ = {
            ui: {
                widgetCache: {
                    getAll: vi.fn(() => new Map([
                    ['compass-widget', {mounted: true}],
                    ])),
                },
                widgetManager: {
                    getElementById: vi.fn(() => widgetEl),
                    getWidgetConfig: vi.fn(() => ({
                        position: {left: 12, top: 24},
                    })),
                },
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['compass-widget'],
            skipVisibilityChecks: true,
        })

        expect(composer.beginUpdate).toHaveBeenCalledOnce()
        expect(composer.addOverlay).toHaveBeenCalledOnce()
        expect(composer.endUpdate).toHaveBeenCalledOnce()
        expect(composer.addOverlay).toHaveBeenCalledWith(
            widgetCanvas,
            expect.objectContaining({
                x: 12,
                y: 24,
                w: 160,
                h: 90,
            }),
        )
    })

    it('composes Basic Dynamic Stats during Record despite an older Expert timeline', async () => {
        const widgetId = 'dynamic-stats-widget#basic-replay'
        const widgetEl = document.createElement('div')
        const widgetCanvas = document.createElement('canvas')
        widgetCanvas.className = 'lgs-widget-canvas'
        widgetCanvas.width = 160
        widgetCanvas.height = 90
        widgetCanvas.style.width = '160px'
        widgetCanvas.style.height = '90px'
        widgetEl.appendChild(widgetCanvas)
        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }
        globalThis.lgs = {
            theJourney: {
                slug: 'journey-basic-record',
                replay: {basic: {showDynamicStats: true}},
            },
            settings: {ui: {replay: {userMode: 'basic'}}},
            stores: {
                ui: {
                    video: {exporting: true},
                    widget: {
                        list: new Map([[widgetId, {
                            widgetsBoard: 'video-crop-zone',
                            replayMode: 'basic',
                            zIndex: 1,
                        }]]),
                    },
                },
                replay: {
                    recordingSync: false,
                    basicPreparationActive: true,
                    preparationTimeline: {
                        widgetManifest: ['dynamic-stats-widget#expert-replay'],
                        tracks: [],
                    },
                    dynamicFrameState: {
                        active: true,
                        frameTimeMs: 2000,
                        phase: {kind: 'post-replay', slot: 'post-replay'},
                    },
                    clipSequenceActive: true,
                },
            },
            viewer: {container: document.createElement('div')},
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(id => id === widgetId ? widgetEl : null),
                    getWidgetConfig: vi.fn(() => ({position: {left: 12, top: 24}})),
                },
            },
        }
        vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)

        const visibleWidgetKeys = await flushReplayVideoOverlayCanvases({
            widgetKeys: [widgetId],
            replay: globalThis.lgs.stores.replay,
        })
        expect(visibleWidgetKeys).toEqual([widgetId])

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: visibleWidgetKeys,
        })

        expect(composer.addOverlay).toHaveBeenCalledWith(
            widgetCanvas,
            expect.objectContaining({x: 12, y: 24, w: 160, h: 90}),
        )
    })

    it('maps crop-relative widget geometry into an isolated host viewport', () => {
        const widgetEl = document.createElement('div')
        const widgetCanvas = document.createElement('canvas')
        widgetCanvas.className = 'lgs-widget-canvas'
        widgetCanvas.width = 100
        widgetCanvas.height = 40
        widgetCanvas.style.width = '100px'
        widgetCanvas.style.height = '40px'
        widgetEl.appendChild(widgetCanvas)
        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {container: document.createElement('div')},
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(() => widgetEl),
                    getWidgetConfig: vi.fn(() => ({position: {left: 30, top: 50}})),
                },
            },
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(null)

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 10, top: 20, width: 320, height: 180},
            coordinateScale: {x: 2, y: 0.5},
            widgetKeys: ['compass-widget'],
            skipVisibilityChecks: true,
        })

        expect(composer.addOverlay).toHaveBeenCalledWith(
            widgetCanvas,
            expect.objectContaining({
                x: 40,
                y: 15,
                w: 200,
                h: 20,
            }),
        )
    })

    it('uses the latest SnapDOM capture geometry for the overlay size', () => {
        const widgetEl = document.createElement('div')
        const widgetCanvas = document.createElement('canvas')
        widgetCanvas.className = 'lgs-widget-canvas'
        widgetCanvas.style.width = '100px'
        widgetCanvas.style.height = '40px'
        widgetEl.appendChild(widgetCanvas)
        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {container: document.createElement('div')},
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(() => widgetEl),
                    getWidgetConfig: vi.fn(() => ({
                        dimensions: {width: 100, height: 60},
                        position: {left: 30, top: 50},
                    })),
                },
            },
        }

        const captureGeometrySpy = vi.spyOn(Widget2Canvas, 'get').mockReturnValue({
            getCaptureGeometry: () => ({width: 100, height: 60, offsetX: 4, offsetY: 6}),
        })

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['compass-widget'],
            skipVisibilityChecks: true,
        })

        expect(composer.addOverlay).toHaveBeenCalledWith(
            widgetCanvas,
            expect.objectContaining({
                x: 26,
                y: 44,
                w: 100,
                h: 60,
            }),
        )

        captureGeometrySpy.mockRestore()
    })

    it('uses the shared visibility resolver unless an explicit bypass is requested', () => {
        const widgetEl = document.createElement('div')
        widgetEl.dataset.videoOverlayVisible = 'false'
        const widgetCanvas = document.createElement('canvas')
        widgetCanvas.className = 'lgs-widget-canvas'
        widgetEl.appendChild(widgetCanvas)

        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {
                container: document.createElement('div'),
            },
            stores: {
                replay: {
                    recordingSync: true,
                    dynamicFrameState: null,
                },
            },
        }
        globalThis.__ = {
            ui: {
                widgetCache: {
                    getAll: vi.fn(() => new Map([
                        ['custom-widget', {mounted: true}],
                    ])),
                },
                widgetManager: {
                    getElementById: vi.fn(() => widgetEl),
                    getWidgetConfig: vi.fn(() => ({})),
                },
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['custom-widget'],
        })

        expect(composer.beginUpdate).toHaveBeenCalledOnce()
        expect(composer.addOverlay).not.toHaveBeenCalled()
        expect(composer.endUpdate).toHaveBeenCalledOnce()
    })
})

describe('Replay video widget capture density', () => {
    it('derives logical-to-physical density from the selected 1080p and 4K output dimensions', () => {
        const cropRect = {left: 0, top: 0, width: 1920, height: 1080}
        const video1080p = buildReplayVideoRenderSpec({cropRect, dimensions: {width: 1920, height: 1080}})
        const video4k = buildReplayVideoRenderSpec({cropRect, dimensions: {width: 3840, height: 2160}})

        expect(video1080p).toMatchObject({dimensions: {width: 1920, height: 1080}, outputDpr: 1})
        expect(video4k).toMatchObject({dimensions: {width: 3840, height: 2160}, outputDpr: 2})
    })
})

describe('Replay video widget capture canvas resolution', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('resolves the Widget2Canvas sibling used by mounted widgets', () => {
        const container = document.createElement('div')
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 160
        captureCanvas.height = 90
        container.append(captureCanvas, widgetElement)

        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {
                container: document.createElement('div'),
            },
        }
        globalThis.__ = {
            ui: {
                widgetCache: {
                    isMounted: vi.fn(() => true),
                },
                widgetManager: {
                    getElementById: vi.fn(() => widgetElement),
                    getWidgetConfig: vi.fn(() => ({position: {left: 12, top: 24}})),
                },
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['credits-widget#video'],
        })

        expect(isReplayVideoWidgetReady('credits-widget#video')).toBe(true)
        expect(composer.addOverlay).toHaveBeenCalledWith(
            captureCanvas,
            expect.objectContaining({
                x: 12,
                y: 24,
                w: 160,
                h: 90,
            }),
        )
    })

    it('composes compass frame rotation around the SVG transform origin', () => {
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 400
        captureCanvas.height = 400
        captureCanvas.style.width = '100px'
        captureCanvas.style.height = '100px'
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('viewBox', '4.5 0 122 122')
        const transformElement = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        transformElement.dataset.replayCaptureTransform = 'true'
        transformElement.dataset.replayCaptureRotationOrigin = '65.5 60'
        svg.appendChild(transformElement)
        widgetElement.append(captureCanvas, svg)
        const vectorSource = document.createElement('img')
        vectorSource.width = 400
        vectorSource.height = 400
        const mirror = {
            getCaptureGeometry: () => ({width: 100, height: 100}),
            getReplayCaptureSource: () => vectorSource,
            getReplayFrameRotationDelta: () => 45,
        }
        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            viewer: {container: document.createElement('div')},
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(() => widgetElement),
                    getWidgetConfig: vi.fn(() => ({position: {left: 12, top: 24}})),
                },
            },
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: ['compass-widget#video'],
            skipVisibilityChecks: true,
        })

        expect(composer.addOverlay).toHaveBeenCalledWith(vectorSource, expect.objectContaining({
            frameRotate: 45,
            frameRotationOrigin: {x: 50, y: (60 / 122) * 100},
        }))
    })

    it('composes the Basic Profile instance while excluding the Expert Profile instance', () => {
        const basicId = 'profile-widget#basic-replay'
        const expertId = 'profile-widget#expert-replay#saved'
        const basicElement = document.createElement('div')
        const basicCanvas = document.createElement('canvas')
        basicCanvas.className = 'lgs-widget-canvas'
        basicCanvas.width = 200
        basicCanvas.height = 80
        basicElement.appendChild(basicCanvas)
        const expertElement = document.createElement('div')
        const expertCanvas = document.createElement('canvas')
        expertCanvas.className = 'lgs-widget-canvas'
        expertCanvas.width = 500
        expertCanvas.height = 200
        expertElement.appendChild(expertCanvas)
        const elements = new Map([[basicId, basicElement], [expertId, expertElement]])
        const composer = {
            addOverlay: vi.fn(),
            beginUpdate: vi.fn(),
            endUpdate: vi.fn(),
        }

        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'basic'}}},
            viewer: {container: document.createElement('div')},
            stores: {
                replay: {basicPreparationActive: true, recordingSync: true},
                ui: {
                    widget: {
                        list: new Map([
                            [basicId, {widgetsBoard: 'video-crop-zone', replayMode: 'basic'}],
                            [expertId, {widgetsBoard: 'video-crop-zone', replayMode: 'expert'}],
                        ]),
                    },
                },
            },
        }
        globalThis.__ = {
            ui: {
                widgetManager: {
                    getElementById: vi.fn(widgetId => elements.get(widgetId)),
                    getWidgetConfig: vi.fn(widgetId => ({
                        position: widgetId === basicId ? {left: 10, top: 20} : {left: 30, top: 40},
                    })),
                },
            },
        }

        buildReplayVideoComposerOverlays({
            composer,
            cropRect: {left: 0, top: 0, width: 320, height: 180},
            widgetKeys: [expertId, basicId],
        })

        expect(composer.addOverlay).toHaveBeenCalledOnce()
        expect(composer.addOverlay).toHaveBeenCalledWith(basicCanvas, expect.objectContaining({x: 10, y: 20}))
        expect(composer.addOverlay).not.toHaveBeenCalledWith(expertCanvas, expect.anything())
        expect(isReplayVideoWidgetReady(basicId)).toBe(true)
    })

    it('does not block on hidden clips and waits for an active widget mount', () => {
        const widgetId = 'text-widget#later'
        const container = document.createElement('div')
        const element = document.createElement('div')
        container.append(element)
        let mounted = false
        const replay = {
            recordingSync: true,
            timeline: {currentTimeMillis: 0},
            preparationTimeline: {tracks: [{
                id: widgetId,
                clips: [{start: 5, end: 10, metadata: {widgetId}}],
            }]},
        }
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            stores: {replay},
        }
        globalThis.__ = {ui: {
            widgetCache: {isMounted: () => mounted},
            widgetManager: {getElementById: () => element},
        }}

        expect(isReplayVideoWidgetReady(widgetId)).toBe(true)
        mounted = true
        expect(isReplayVideoWidgetReady(widgetId)).toBe(true)
        replay.timeline.currentTimeMillis = 5000
        mounted = false
        expect(isReplayVideoWidgetReady(widgetId)).toBe(false)
        mounted = true
        expect(isReplayVideoWidgetReady(widgetId)).toBe(true)
    })
})

describe('Replay widget frame capture', () => {
    const unregister = []

    beforeEach(() => {
        globalThis.__ = {ui: {widgetManager: {getElementById: vi.fn(), getWidgetConfig: vi.fn()}}}
        globalThis.lgs = {
            settings: {ui: {replay: {userMode: 'expert'}}},
            stores: {replay: {recordingSync: true, active: true, playing: true}},
        }
    })

    afterEach(() => {
        unregister.splice(0).forEach(cleanup => cleanup())
        vi.restoreAllMocks()
        vi.useRealTimers()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('flushes and composes the same visible set across the final replay boundary', async () => {
        const elements = new Map(['dynamic-stats-widget#video', 'journey-stats-widget#video'].map(widgetId => {
            const element = document.createElement('div')
            const canvas = document.createElement('canvas')
            canvas.className = 'lgs-widget-canvas'
            element.append(canvas)
            return [widgetId, element]
        }))
        __.ui.widgetManager.getElementById.mockImplementation(widgetId => elements.get(widgetId))
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        const dynamicRender = vi.fn()
        const journeyRender = vi.fn()
        unregister.push(registerReplayWidgetFrameRenderer('dynamic-stats-widget#video', dynamicRender))
        unregister.push(registerReplayWidgetFrameRenderer('journey-stats-widget#video', journeyRender))
        const composer = {beginUpdate: vi.fn(), addOverlay: vi.fn(), endUpdate: vi.fn()}
        for (const [frameNumber, replayFrameIndex] of [4, 8, 4].entries()) {
            lgs.stores.replay.framePhase = {kind: 'replay', replayFrameIndex, replayFrameCount: 10}
            const keys = await flushReplayVideoOverlayCanvases({widgetKeys: [...elements.keys()], strict: true})
            const expected = [...elements.keys()]
            expect(keys).toEqual(expected)
            expect(flush).toHaveBeenNthCalledWith(frameNumber * 2 + 1, expected[0], {onlyIfDirty: true})
            expect(flush).toHaveBeenNthCalledWith(frameNumber * 2 + 2, expected[1], {onlyIfDirty: true})
            buildReplayVideoComposerOverlays({composer, widgetKeys: keys})
            expect(composer.addOverlay).toHaveBeenCalledTimes((frameNumber + 1) * 2)
        }
        expect(flush).toHaveBeenCalledTimes(6)
        expect(dynamicRender).toHaveBeenCalledTimes(3)
        expect(journeyRender).toHaveBeenCalledTimes(3)
    })

    it('keeps a higher initialized raster density when flushing for a smaller output DPR', async () => {
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        const mirror = {
            getCapturePixelRatio: () => 4,
            setCapturePixelRatio: vi.fn(),
            setFrameDriven: vi.fn(),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        const captureMirrors = new Set()

        await flushReplayVideoOverlayCanvases({
            widgetKeys: ['custom-widget'],
            outputDpr: 2,
            captureMirrors,
            strict: true,
        })

        expect(mirror.setCapturePixelRatio).not.toHaveBeenCalled()
        expect(mirror.setFrameDriven).toHaveBeenCalledWith(true)
        expect(captureMirrors.has(mirror)).toBe(true)
        expect(Widget2Canvas.flush).toHaveBeenCalledWith('custom-widget', {onlyIfDirty: true})
    })

    it('raises a low-density capture to the physical output density before flushing', async () => {
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        let pixelRatio = 1
        const mirror = {
            getCapturePixelRatio: () => pixelRatio,
            setCapturePixelRatio: vi.fn(value => { pixelRatio = Math.min(4, value) }),
            setFrameDriven: vi.fn(),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)

        await flushReplayVideoOverlayCanvases({
            widgetKeys: ['custom-widget'],
            outputDpr: 2.25,
            captureMirrors: new Set(),
            strict: true,
        })

        expect(mirror.setCapturePixelRatio).toHaveBeenCalledWith(2.25)
        expect(pixelRatio).toBe(2.25)
        expect(Widget2Canvas.flush).toHaveBeenCalledWith('custom-widget', {onlyIfDirty: true})
    })

    it('fails clearly when a widget capture density cap cannot meet the output density', async () => {
        const widgetElement = document.createElement('div')
        widgetElement.append(document.createElement('canvas'))
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        let pixelRatio = 4
        const mirror = {
            getCapturePixelRatio: () => pixelRatio,
            setCapturePixelRatio: vi.fn(value => { pixelRatio = Math.min(4, value) }),
            setFrameDriven: vi.fn(),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)

        await expect(flushReplayVideoOverlayCanvases({
            widgetKeys: ['custom-widget'],
            outputDpr: 5,
            captureMirrors: new Set(),
            strict: true,
        })).rejects.toThrow('Replay widget custom-widget can be captured at 4 pixels per CSS pixel')

        expect(flush).not.toHaveBeenCalled()
    })

    it('does no capture or discovery for an explicitly empty widget set', async () => {
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        expect(await flushReplayVideoOverlayCanvases({widgetKeys: []})).toEqual([])
        expect(flush).not.toHaveBeenCalled()
        expect(__.ui.widgetManager.getElementById).not.toHaveBeenCalled()
    })

    it('respects user-hidden widgets before a positive overlay visibility hint', async () => {
        const element = document.createElement('div')
        element.dataset.videoOverlayVisible = 'true'
        __.ui.widgetManager.getElementById.mockReturnValue(element)
        lgs.stores.ui = {widget: {list: new Map([['custom-widget', {visible: false}]])}}
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        expect(await flushReplayVideoOverlayCanvases({widgetKeys: ['custom-widget']})).toEqual([])
        expect(flush).not.toHaveBeenCalled()
    })

    it('rejects a timed-out visible capture instead of encoding stale pixels', async () => {
        vi.useFakeTimers()
        __.ui.widgetManager.getElementById.mockReturnValue(document.createElement('div'))
        vi.spyOn(Widget2Canvas, 'flush').mockReturnValue(new Promise(() => {}))
        const capture = flushReplayVideoOverlayCanvases({widgetKeys: ['custom-widget'], strict: true, timeoutMs: 100})
        const rejection = expect(capture).rejects.toMatchObject({
            message: expect.stringContaining('(capture surface missing): custom-widget'),
            captureDiagnostics: {
                widgetId: 'custom-widget',
                outcome: 'timeout',
                flushResult: null,
                timeoutMs: 100,
                mirror: {registered: false},
            },
        })
        await vi.advanceTimersByTimeAsync(100)
        await rejection
        expect(vi.getTimerCount()).toBe(0)
    })

    it('reuses a committed canvas after a stalled refresh and skips later waits while it remains pending', async () => {
        vi.useFakeTimers()
        const widgetId = 'dynamic-stats-widget#a2b68112-1f70-4504-87bb-e0c7fa193998'
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 800
        captureCanvas.height = 600
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        const mirror = {
            getCapturePixelRatio: () => 1,
            setFrameDriven: vi.fn(),
            getCaptureDiagnostics: () => ({
                widgetId,
                registered: true,
                destroyed: false,
                originalConnected: true,
                visible: true,
                pendingRefresh: true,
                refreshing: true,
                dirty: true,
            }),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockReturnValue(new Promise(() => {}))

        try {
            const firstCapture = flushReplayVideoOverlayCanvases({
                widgetKeys: [widgetId],
                strict: true,
                timeoutMs: 100,
            })
            await vi.advanceTimersByTimeAsync(100)
            await expect(firstCapture).resolves.toEqual([widgetId])

            await expect(flushReplayVideoOverlayCanvases({
                widgetKeys: [widgetId],
                strict: true,
                timeoutMs: 100,
            })).resolves.toEqual([widgetId])

            expect(flush).toHaveBeenCalledOnce()
            expect(vi.getTimerCount()).toBe(0)
        }
        finally {
            vi.useRealTimers()
        }
    })

    it('uses the mirror capture pixel ratio when setting the strict timeout', async () => {
        vi.useFakeTimers()
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 1188
        captureCanvas.height = 900
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        const mirror = {
            getCapturePixelRatio: () => 4,
            getCaptureDiagnostics: () => ({visible: true, dirty: false, destroyed: false}),
            setFrameDriven: vi.fn(),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        vi.spyOn(Widget2Canvas, 'flush').mockImplementation(() => new Promise(resolve => {
            setTimeout(() => resolve(true), 1500)
        }))

        const capture = flushReplayVideoOverlayCanvases({
            widgetKeys: ['dynamic-stats-widget'],
            outputDpr: 1,
            captureMirrors: new Set(),
            strict: true,
        })

        await vi.advanceTimersByTimeAsync(1500)
        await expect(capture).resolves.toEqual(['dynamic-stats-widget'])
        expect(vi.getTimerCount()).toBe(0)
    })

    it('caps the high-DPR capture deadline at ten seconds', async () => {
        vi.useFakeTimers()
        __.ui.widgetManager.getElementById.mockReturnValue(document.createElement('div'))
        vi.spyOn(Widget2Canvas, 'flush').mockReturnValue(new Promise(() => {}))

        const capture = flushReplayVideoOverlayCanvases({
            widgetKeys: ['custom-widget'],
            outputDpr: 100,
            strict: true,
        })
        const rejection = expect(capture).rejects.toMatchObject({
            captureDiagnostics: {
                outcome: 'timeout',
                timeoutMs: 10000,
            },
        })

        await vi.advanceTimersByTimeAsync(10000)
        await rejection
        expect(vi.getTimerCount()).toBe(0)
    })

    it('preserves the mirror raster error when a strict flush returns false', async () => {
        vi.useFakeTimers()
        __.ui.widgetManager.getElementById.mockReturnValue(document.createElement('div'))
        const rasterError = new Error('Logo SVG rasterization failed')
        const mirror = {
            setFrameDriven: vi.fn(),
            getCaptureDiagnostics: vi.fn(() => ({
                widgetId: 'logo-widget',
                registered: true,
                visible: true,
                refreshError: rasterError,
            })),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(false)

        const capture = flushReplayVideoOverlayCanvases({widgetKeys: ['logo-widget'], strict: true, timeoutMs: 16})
        const rejection = expect(capture).rejects.toMatchObject({
            message: expect.stringContaining('logo-widget'),
            cause: rasterError,
            captureDiagnostics: {
                widgetId: 'logo-widget',
                outcome: 'timeout',
                flushResult: false,
                mirror: {visible: true, refreshError: rasterError},
            },
        })
        await vi.advanceTimersByTimeAsync(16)
        await rejection
        expect(flush).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('rejects a successful flush that produced no usable capture surface', async () => {
        vi.useFakeTimers()
        const widgetElement = document.createElement('div')
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        const mirror = {
            getCanvas: () => null,
            getCaptureDiagnostics: () => ({registered: true, visible: true, canvasConnected: false}),
        }
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue(mirror)
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)

        const capture = flushReplayVideoOverlayCanvases({widgetKeys: ['dynamic-stats-widget'], strict: true, timeoutMs: 16})
        const rejection = expect(capture).rejects.toMatchObject({
            message: expect.stringContaining('(capture surface missing): dynamic-stats-widget'),
            captureDiagnostics: {
                widgetId: 'dynamic-stats-widget',
                outcome: 'missing-surface',
                flushResult: true,
                captureSurface: {ready: false, width: 0, height: 0},
            },
        })
        await vi.advanceTimersByTimeAsync(16)
        await rejection
        expect(flush).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('retries a stale hidden mirror until its capture is current', async () => {
        vi.useFakeTimers()
        vi.setSystemTime(0)
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 100
        captureCanvas.height = 100
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockReturnValue(widgetElement)
        const getCaptureDiagnostics = vi.fn()
            .mockReturnValueOnce({visible: false, dirty: true})
            .mockReturnValue({visible: true, dirty: false})
        vi.spyOn(Widget2Canvas, 'get').mockReturnValue({getCaptureDiagnostics})
        const flush = vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        const capture = flushReplayVideoOverlayCanvases({
            widgetKeys: ['dynamic-stats-widget'],
            strict: true,
            timeoutMs: 100,
        })

        await vi.advanceTimersByTimeAsync(16)
        await expect(capture).resolves.toEqual(['dynamic-stats-widget'])
        expect(flush).toHaveBeenCalledTimes(2)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('waits for a visible widget DOM node and mirror to register during Replay startup', async () => {
        vi.useFakeTimers()
        vi.setSystemTime(0)
        const widgetElement = document.createElement('div')
        const captureCanvas = document.createElement('canvas')
        captureCanvas.className = 'lgs-widget-canvas'
        captureCanvas.width = 100
        captureCanvas.height = 100
        widgetElement.append(captureCanvas)
        __.ui.widgetManager.getElementById.mockImplementation(() => Date.now() >= 16 ? widgetElement : null)
        const mirror = {setFrameDriven: vi.fn()}
        vi.spyOn(Widget2Canvas, 'get').mockImplementation(() => Date.now() >= 16 ? mirror : null)
        const flush = vi.spyOn(Widget2Canvas, 'flush')
            .mockResolvedValueOnce(false)
            .mockResolvedValue(true)
        const captureMirrors = new Set()
        const capture = flushReplayVideoOverlayCanvases({
            widgetKeys: ['logo-widget'], strict: true, timeoutMs: 100, captureMirrors,
        })

        await vi.advanceTimersByTimeAsync(16)

        await expect(capture).resolves.toEqual(['logo-widget'])
        expect(flush).toHaveBeenCalledTimes(2)
        expect(mirror.setFrameDriven).toHaveBeenCalledWith(true)
        expect(captureMirrors).toEqual(new Set([mirror]))
        expect(vi.getTimerCount()).toBe(0)
    })

    it('aborts an in-flight widget capture and releases its timeout', async () => {
        vi.useFakeTimers()
        __.ui.widgetManager.getElementById.mockReturnValue(document.createElement('div'))
        const controller = new AbortController()
        vi.spyOn(Widget2Canvas, 'flush').mockImplementation(() => {
            controller.abort()
            return new Promise(() => {})
        })
        await expect(flushReplayVideoOverlayCanvases({
            widgetKeys: ['custom-widget'], strict: true, signal: controller.signal,
        })).rejects.toMatchObject({name: 'AbortError'})
        expect(vi.getTimerCount()).toBe(0)
    })

    it('preserves a replacement renderer when an obsolete component unmounts', async () => {
        const obsolete = vi.fn()
        const replacement = vi.fn()
        const releaseObsolete = registerReplayWidgetFrameRenderer('custom-widget', obsolete)
        unregister.push(registerReplayWidgetFrameRenderer('custom-widget', replacement))
        releaseObsolete()
        __.ui.widgetManager.getElementById.mockReturnValue(document.createElement('div'))
        vi.spyOn(Widget2Canvas, 'flush').mockResolvedValue(true)
        await flushReplayVideoOverlayCanvases({widgetKeys: ['custom-widget'], frameState: {index: 7}})
        expect(obsolete).not.toHaveBeenCalled()
        expect(replacement).toHaveBeenCalledWith({index: 7})
    })
})
