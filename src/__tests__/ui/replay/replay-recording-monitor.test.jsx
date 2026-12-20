/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-recording-monitor.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-24
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {proxy} from 'valtio'

const widgetHarness = vi.hoisted(() => ({
    config: null,
    expandRequestKey: null,
}))

vi.mock('@Components/JourneyReplay/JourneyReplayProgressBar', () => ({
    JourneyReplayProgressBar: ({showSettings}) => (
        <div data-testid="replay-progress" data-show-settings={showSettings}/>
    ),
}))

const snapshotHarness = vi.hoisted(() => ({
    capture: vi.fn(),
}))

vi.mock('@Core/ui/ReplayCropSnapshot', () => ({
    captureReplayCropSnapshot: snapshotHarness.capture,
}))

vi.mock('@Components/MainUI/widgets/Widget', () => ({
    Widget: ({children, config, expandRequestKey}) => {
        widgetHarness.config = config
        widgetHarness.expandRequestKey = expandRequestKey
        return <div data-testid="widget">{children}</div>
    },
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({appearance, autofocus, children, size: _size, variant: _variant, ...props}) => (
        <button type="button" data-appearance={appearance} data-variant={_variant} autoFocus={autofocus} {...props}>{children}</button>
    ),
    WaCallout: ({children, size, variant}) => <div data-size={size} data-variant={variant}>{children}</div>,
    WaDetails: ({children, summary}) => <details><summary>{summary}</summary>{children}</details>,
    WaDialog: ({children, label, open, onWaAfterHide}) => open ? (
        <div role="dialog" aria-modal="true" aria-label={label} onClick={event => {
            if (event.target.closest('[data-dialog="close"]')) {
                onWaAfterHide?.()
            }
        }}>{children}</div>
    ) : null,
    WaIcon: ({animation, className, family, label, library, name, variant}) => <span className={className} data-animation={animation} data-icon={name} data-icon-family={family} data-icon-library={library} data-icon-variant={variant} data-label={label}/>,
    WaDivider: ({className}) => <hr className={className}/>,
    WaProgressBar: ({children, label, value, ...props}) => (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuenow={value}
            data-progress-value={value}
            {...props}
        >
            {children}
        </div>
    ),
    WaTooltip: ({children, for: _for, ...props}) => (
        <span aria-hidden="true" title={children} {...props}/>
    ),
}))

import {ReplayRecordingMonitorWidget} from '@Components/MainUI/video/ReplayRecordingMonitorWidget'
import {
    REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
    getReplayRecordingMonitorSnapshot,
    publishReplayRecordingMonitorFrame,
    startReplayRecordingMonitor,
    stopReplayRecordingMonitor,
    updateReplayRecordingMonitor,
} from '@Core/ui/replay/ReplayRecordingMonitor'

describe('ReplayRecordingMonitorWidget', () => {
    beforeEach(() => {
        widgetHarness.config = null
        widgetHarness.expandRequestKey = null
        snapshotHarness.capture.mockReset()
        globalThis.__ = {
        }
        globalThis.lgs = {
            gutter: {s: 8},
            settings: {ui: {toolbars: {opacity: 1}}},
            stores: {
                replay: proxy({
                    active: false,
                    playing: false,
                    paused: false,
                    toolbarVisible: true,
                    recordingSync: false,
                    mainUiHidden: false,
                }),
                ui: proxy({
                    video: proxy({
                        editing: false,
                        preRecording: false,
                        recording: false,
                        exporting: false,
                        snapshot: false,
                        finalizing: false,
                    }),
                }),
            },
        }
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
        stopReplayRecordingMonitor()
        globalThis.__ = undefined
        globalThis.lgs = undefined
        delete document.pictureInPictureEnabled
        delete globalThis.HTMLVideoElement?.prototype?.requestPictureInPicture
        globalThis.documentPictureInPicture = undefined
        document.pictureInPictureElement = null
        document.exitPictureInPicture = undefined
        document.head.querySelector('[data-replay-recording-pip-preload]')?.remove()
    })

    it('does not render an independent Replay transport widget', () => {
        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.queryByText('Replay')).toBeNull()
        expect(screen.queryByTestId('replay-progress')).toBeNull()
        expect(screen.queryByLabelText('Pause Journey Replay')).toBeNull()
        expect(screen.queryByLabelText('Start Journey Replay')).toBeNull()
    })

    it('preloads the Recording Picture-in-Picture bootstrap while recording', async () => {
        startReplayRecordingMonitor({mode: 'export'})

        render(<ReplayRecordingMonitorWidget/>)

        await waitFor(() => {
            expect(document.head.querySelector('[data-replay-recording-pip-preload]')).not.toBeNull()
        })
        expect(document.head.querySelector('[data-replay-recording-pip-preload]')?.getAttribute('rel'))
            .toBe('modulepreload')
    })

    it('hides normal replay transport while synchronized recording owns the surface', () => {
        globalThis.lgs.stores.replay.recordingSync = true

        const view = render(<ReplayRecordingMonitorWidget/>)

        expect(screen.queryByTestId('replay-progress')).toBeNull()

        globalThis.lgs.stores.replay.recordingSync = false
        globalThis.lgs.stores.ui.video.editing = true
        view.rerender(<ReplayRecordingMonitorWidget/>)

        expect(screen.queryByTestId('replay-progress')).toBeNull()
    })

    it('uses the Widget manager contract and routes icon-only recording actions', () => {
        const pauseExport = vi.fn()
        const stopExport = vi.fn()
        const abortExport = vi.fn()
        globalThis.lgs.stores.replay.deferredExportPlan = {
            runtime: {
                pauseExport,
                stopExport,
                abortExport,
            },
        }
        startReplayRecordingMonitor({
            mode: 'export',
            frameCount: 10,
            videoDurationMillis: 10000,
        })
        updateReplayRecordingMonitor({
            phase: 'encoding',
            progress: 0.4,
            processedFrames: 4,
            elapsedMillis: 3000,
            estimatedRemainingMillis: 7000,
            size: 1572864,
        })

        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.getByText('Recording')).not.toBeNull()
        expect(screen.getByText('00:07')).not.toBeNull()
        expect(screen.getByLabelText('Latest encoded recording frame')).not.toBeNull()
        expect(screen.getByText('00:04 / 00:10')).not.toBeNull()
        expect(screen.getByText('1.5 MB')).not.toBeNull()
        expect(screen.getByText('40%')).not.toBeNull()
        expect(screen.getByRole('progressbar', {name: 'Recording progress: 40%'})
            .getAttribute('aria-valuenow')).toBe('40')
        expect(screen.queryByText('Remaining time')).toBeNull()
        expect(document.querySelector('[data-icon="clapperboard-play"]')).toBeNull()
        expect(document.querySelector('[data-icon="stopwatch"]')).not.toBeNull()
        expect(screen.queryByText('4/10')).toBeNull()
        expect(document.querySelector('[data-icon="images"]')).toBeNull()
        expect(document.querySelector('[data-icon="films"]')).not.toBeNull()
        expect(document.querySelector('[data-icon="hard-drive"]')).not.toBeNull()
        expect(widgetHarness.config.icon).toBe('clapperboard-play')
        expect(widgetHarness.config.canReduce).toBe(true)
        expect(widgetHarness.config.resizable).toBe(true)
        expect(widgetHarness.config.ratio).toBe('0x0')
        expect(widgetHarness.config.showControlBox).toBe(true)
        expect(widgetHarness.config.attachTo).toBe('bottom-right')
        expect(widgetHarness.config.min).toEqual({width: 360, height: 280})
        expect(widgetHarness.config.contextMenu.canRemove).toBe(false)
        expect(widgetHarness.config.preserveChildrenWhenCollapsed).toBe(true)
        expect(screen.queryByRole('button', {name: 'Open recording monitor in Picture-in-Picture'})).toBeNull()
        expect(screen.getByRole('button', {name: 'Take replay snapshot'})).not.toBeNull()
        expect(document.querySelector('.replay-recording-monitor.wa-theme-lgs1920-on-map')).not.toBeNull()
        expect(Array.from(document.querySelectorAll('.replay-recording-monitor button'))
            .every(button => button.dataset.appearance === 'plain')).toBe(true)

        const header = document.querySelector('.replay-recording-monitor-header')
        expect(header.children[0].className).toContain('video-recorder-indicator')
        expect(header.children[1].className).toContain('replay-recording-monitor-title')
        expect(header.querySelector('#replay-monitor-cancel')).toBeNull()
        expect(header.querySelector('[data-icon="clapperboard-play"]')).toBeNull()

        const metrics = document.querySelector('.replay-recording-monitor-metrics')
        expect(metrics.querySelector('.replay-recording-monitor-metric-remaining')).not.toBeNull()
        expect(metrics.querySelector('.replay-recording-monitor-metric-size')).not.toBeNull()
        expect(metrics.querySelector('.replay-recording-monitor-metric-duration')).not.toBeNull()
        expect(document.querySelector('.replay-recording-monitor-divider')).toBeNull()
        expect(metrics.nextElementSibling?.className).toContain('replay-recording-progress')
        expect(metrics.nextElementSibling?.nextElementSibling?.className).toContain('replay-recording-monitor-controls')

        const controlGroups = document.querySelectorAll('.replay-recording-monitor-control-group')
        expect(controlGroups).toHaveLength(3)
        expect(controlGroups[0].querySelector('#replay-monitor-snapshot')).not.toBeNull()
        expect(controlGroups[1].querySelector('#replay-monitor-pause')).not.toBeNull()
        expect(controlGroups[1].querySelector('#replay-monitor-stop')).not.toBeNull()
        expect(controlGroups[1].querySelector('#replay-monitor-cancel')).not.toBeNull()
        expect(controlGroups[2].querySelector('#replay-monitor-pip')).toBeNull()

        const pauseButton = screen.getByRole('button', {name: 'Pause recording'})
        const stopButton = screen.getByRole('button', {name: 'Stop recording and save or share'})
        const cancelButton = screen.getByRole('button', {name: 'Cancel recording and return to preparation'})
        expect(pauseButton.textContent).toBe('')
        expect(stopButton.textContent).toBe('')
        expect(cancelButton.textContent).toBe('')
        expect(pauseButton.hasAttribute('title')).toBe(false)
        expect(stopButton.hasAttribute('title')).toBe(false)
        expect(cancelButton.hasAttribute('title')).toBe(false)
        expect(document.querySelector('#replay-monitor-pause')?.previousElementSibling?.getAttribute('title')).toBe('Pause')
        expect(document.querySelector('#replay-monitor-stop')?.previousElementSibling?.getAttribute('title')).toBe('Stop')
        expect(document.querySelector('#replay-monitor-cancel')?.previousElementSibling?.getAttribute('title')).toBe('Cancel')

        const dispatchEvent = vi.spyOn(globalThis.window, 'dispatchEvent')

        fireEvent.click(pauseButton)
        fireEvent.click(screen.getByRole('button', {name: 'Take replay snapshot'}))
        fireEvent.click(stopButton)
        expect(stopExport).toHaveBeenCalledTimes(1)
        expect(abortExport).not.toHaveBeenCalled()
        expect(getReplayRecordingMonitorSnapshot().active).toBe(true)
        fireEvent.click(cancelButton)

        expect(pauseExport).toHaveBeenCalledTimes(1)
        expect(abortExport).not.toHaveBeenCalled()
        expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
            detail: {returnToPreparation: true},
        }))
        expect(snapshotHarness.capture).toHaveBeenCalledTimes(1)
        expect(getReplayRecordingMonitorSnapshot().active).toBe(false)
    })

    it('uses blinking warning states for preparation and finalization', async () => {
        startReplayRecordingMonitor({mode: 'export'})
        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.getByText('Preparing')).not.toBeNull()
        expect(screen.getByText('Preparing').className).toContain('blinking')
        expect(document.querySelector('.video-recorder-indicator.preparing')).not.toBeNull()
        expect(document.querySelector('.video-recorder-indicator')?.dataset.animation).toBe('beat-fade')

        updateReplayRecordingMonitor({phase: 'finalizing', progress: 1})

        await waitFor(() => {
            expect(screen.getByText('Finalizing')).not.toBeNull()
            expect(screen.getByText('Finalizing').className).toContain('blinking')
            expect(document.querySelector('.video-recorder-indicator.finalizing')).not.toBeNull()
            expect(document.querySelector('.video-recorder-indicator')?.dataset.animation).toBe('beat-fade')
        })
    })

    it('labels Dry run progress and does not offer a partial-save stop action', () => {
        startReplayRecordingMonitor({
            mode: 'dry-run',
            frameCount: 9,
            videoDurationMillis: 10000,
        })
        updateReplayRecordingMonitor({
            phase: 'checking',
            progress: 4 / 9,
            processedFrames: 4,
            elapsedMillis: 4200,
            estimatedRemainingMillis: 6000,
        })

        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.getByText('Dry run')).not.toBeNull()
        expect(document.querySelector('.replay-recording-monitor-preview')).toBeNull()
        expect(widgetHarness.config.min).toEqual({width: 360, height: 120})
        expect(widgetHarness.config.resizeToContent).toEqual({
            target: '.replay-recording-monitor', height: true, minHeight: true,
        })
        expect(document.querySelector('.replay-recording-monitor.is-dry-run')).not.toBeNull()
        expect(document.querySelector('.video-recorder-indicator')?.getAttribute('data-icon')).toBe('bolt')
        expect(document.querySelector('.video-recorder-indicator')?.getAttribute('data-icon-variant')).toBe('regular')
        expect(document.querySelector('.video-recorder-indicator')?.hasAttribute('data-icon-family')).toBe(false)
        expect(screen.getByTitle('Frames checked percentage').parentElement.textContent).toBe('44%')
        expect(screen.queryByTitle('Dry run elapsed time')).toBeNull()
        expect(screen.queryByText('00:04')).toBeNull()
        expect(screen.getByTitle('Estimated time remaining').parentElement.textContent).toContain('00:06')
        expect(screen.getByText('4 / 9')).not.toBeNull()
        expect(screen.getByRole('progressbar', {name: 'Dry run progress: 44%'})).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Pause Dry run'})).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Cancel Dry run and return to preparation'})).not.toBeNull()
        expect(screen.queryByRole('button', {name: 'Stop recording and save or share'})).toBeNull()
        expect(screen.queryByText('Encoded size')).toBeNull()
    })

    it('updates the host sizing contract when switching between frame preview and Dry run', () => {
        startReplayRecordingMonitor({mode: 'export'})
        render(<ReplayRecordingMonitorWidget/>)
        const positionKey = widgetHarness.config.positionKey
        const widgetId = widgetHarness.config.id

        expect(widgetHarness.config.resizeToContent.height).toBe(false)
        expect(screen.getByLabelText('Latest encoded recording frame')).not.toBeNull()

        act(() => startReplayRecordingMonitor({mode: 'dry-run', frameCount: 9}))

        expect(widgetHarness.config.resizeToContent.height).toBe(true)
        expect(widgetHarness.config.positionKey).toBe(positionKey)
        expect(widgetHarness.config.id).toBe(widgetId)
        expect(screen.queryByLabelText('Latest encoded recording frame')).toBeNull()

        act(() => startReplayRecordingMonitor({mode: 'export'}))

        expect(widgetHarness.config.resizeToContent.height).toBe(false)
        expect(widgetHarness.config.resizeToContent.minHeight).toBe(true)
        expect(widgetHarness.config.positionKey).toBe(positionKey)
        expect(widgetHarness.config.min.height).toBe(280)
        expect(document.querySelector('.replay-recording-monitor.is-dry-run')).toBeNull()
        expect(screen.getByLabelText('Latest encoded recording frame')).not.toBeNull()
    })

    it('keeps the Dry run Picture-in-Picture window compact and progress-only', async () => {
        const externalDocument = document.implementation.createHTMLDocument('Dry run')
        const externalWindow = {
            document: externalDocument,
            close: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'dry-run', frameCount: 9})
        updateReplayRecordingMonitor({progress: 4 / 9, processedFrames: 4})

        render(<ReplayRecordingMonitorWidget/>)
        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))

        await waitFor(() => {
            expect(externalDocument.body.querySelector('.replay-recording-monitor')).not.toBeNull()
        })
        expect(globalThis.documentPictureInPicture.requestWindow).toHaveBeenCalledWith({width: 480, height: 160})
        expect(externalDocument.body.querySelector('canvas')).toBeNull()
        expect(externalDocument.body.querySelector('.replay-recording-monitor-metric-duration')?.textContent)
            .toContain('44%')
        expect(externalDocument.body.textContent).toContain('4 / 9')
    })

    it('shows the completion dialog after Dry run stops and dismisses it with Fermer', async () => {
        startReplayRecordingMonitor({mode: 'dry-run'})
        render(<ReplayRecordingMonitorWidget/>)
        expect(screen.queryByRole('dialog', {name: 'Dry run terminé'})).toBeNull()

        await act(() => stopReplayRecordingMonitor({dryRunCompleted: true}))

        const dialog = screen.getByRole('dialog', {name: 'Dry run complete'})
        expect(dialog.parentElement).toBe(document.body)
        expect(within(dialog).getByText(/No video was created/)).toBeTruthy()
        fireEvent.click(within(dialog).getByRole('button', {name: 'Close'}))
        expect(screen.queryByRole('dialog', {name: 'Dry run terminé'})).toBeNull()
    })

    it('opens a modal with collapsed tile diagnostics and focuses Resume before the first frame', async () => {
        const resumeExport = vi.fn(() => updateReplayRecordingMonitor({
            paused: false,
            tileReadinessError: null,
        }))
        globalThis.lgs.stores.replay.deferredExportPlan = {runtime: {resumeExport}}
        startReplayRecordingMonitor({mode: 'dry-run'})
        updateReplayRecordingMonitor({paused: true, tileReadinessError: 'Tile readiness timed out.'})

        render(<ReplayRecordingMonitorWidget/>)

        const dialog = screen.getByRole('dialog', {name: 'Dry run paused'})
        const details = within(dialog).getByText('More information').closest('details')
        expect(details.open).toBe(false)
        expect(within(dialog).getByText('Tile readiness timed out.').dataset).toMatchObject({
            size: 's',
            variant: 'warning',
        })
        const [stop, resume] = within(dialog).getAllByRole('button')
        expect(stop.textContent).toBe('Stop')
        expect(stop.dataset).toMatchObject({appearance: 'outlined', variant: 'brand'})
        expect(stop.disabled).toBe(false)
        expect(resume.textContent).toBe('Resume')
        expect(resume.dataset).toMatchObject({appearance: 'filled', variant: 'brand'})
        expect(document.activeElement).toBe(resume)

        fireEvent.click(resume)

        expect(resumeExport).toHaveBeenCalledOnce()
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(screen.getByRole('button', {name: 'Pause Dry run'})).toBeTruthy()

        await act(() => updateReplayRecordingMonitor({paused: true, tileReadinessError: 'Tiles still unavailable.'}))
        expect(screen.getByText('More information').closest('details').open).toBe(false)
        expect(screen.getByText('Tiles still unavailable.')).toBeTruthy()
    })

    it('uses the same recovery dialog for Dry run and stops before the first frame', async () => {
        const resumeExport = vi.fn(() => updateReplayRecordingMonitor({
            paused: false,
            tileReadinessError: null,
        }))
        const stopExport = vi.fn()
        globalThis.lgs.stores.replay.deferredExportPlan = {runtime: {resumeExport, stopExport}}
        const dispatchEvent = vi.spyOn(window, 'dispatchEvent')
        startReplayRecordingMonitor({mode: 'dry-run'})
        updateReplayRecordingMonitor({paused: true, tileReadinessError: 'Tile readiness timed out.'})

        render(<ReplayRecordingMonitorWidget/>)

        const dialog = screen.getByRole('dialog', {name: 'Dry run paused'})
        const resume = within(dialog).getByRole('button', {name: 'Resume'})
        expect(document.activeElement).toBe(resume)
        fireEvent.click(resume)
        expect(resumeExport).toHaveBeenCalledOnce()
        expect(screen.queryByRole('dialog')).toBeNull()

        await act(() => updateReplayRecordingMonitor({paused: true, tileReadinessError: 'Tile readiness timed out.'}))
        const stop = screen.getByRole('button', {name: 'Stop'})
        expect(stop.disabled).toBe(false)
        fireEvent.click(stop)
        expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
            detail: {returnToPreparation: true},
        }))
        expect(stopExport).not.toHaveBeenCalled()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('keeps a Recording Pending dialog in Picture-in-Picture and restores it when PiP closes', async () => {
        const externalDocument = document.implementation.createHTMLDocument('Recording')
        let pageHideHandler
        const externalWindow = {
            document: externalDocument,
            close: vi.fn(),
            addEventListener: vi.fn((type, handler) => {
                if (type === 'pagehide') {
                    pageHideHandler = handler
                }
            }),
            removeEventListener: vi.fn(),
        }
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        const focusWindow = vi.spyOn(window, 'focus').mockImplementation(() => undefined)
        startReplayRecordingMonitor({mode: 'export'})
        render(<ReplayRecordingMonitorWidget/>)

        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))
        await waitFor(() => expect(externalDocument.querySelector('#replay-monitor-pip-close')).not.toBeNull())

        await act(() => updateReplayRecordingMonitor({
            tileReadinessError: 'Tile readiness timed out.',
            processedFrames: 1,
        }))

        const pipDialog = externalDocument.querySelector('[role="dialog"]')
        expect(pipDialog).not.toBeNull()
        expect(pipDialog.textContent).toContain('Recording Pending')
        expect(document.querySelector('[role="dialog"]')).toBeNull()
        expect(externalWindow.close).not.toHaveBeenCalled()
        expect(focusWindow).not.toHaveBeenCalled()

        await act(() => pageHideHandler?.())

        const dialog = document.querySelector('[role="dialog"]')
        expect(dialog).not.toBeNull()
        expect(dialog.parentElement).toBe(document.body)
        expect(dialog.textContent).toContain('Recording Pending')
        expect(externalDocument.querySelector('[role="dialog"]')).toBeNull()
        expect(externalWindow.close).not.toHaveBeenCalled()
        expect(focusWindow).not.toHaveBeenCalled()
    })

    it('keeps Dry run recovery in Picture-in-Picture and leaves PiP open on resume', async () => {
        const externalDocument = document.implementation.createHTMLDocument('Dry run')
        const externalWindow = {
            document: externalDocument,
            close: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }
        const resumeExport = vi.fn(() => updateReplayRecordingMonitor({
            paused: false,
            tileReadinessError: null,
        }))
        globalThis.lgs.stores.replay.deferredExportPlan = {runtime: {resumeExport}}
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'dry-run'})
        render(<ReplayRecordingMonitorWidget/>)

        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))
        await waitFor(() => expect(externalDocument.querySelector('#replay-monitor-pip-close')).not.toBeNull())

        await act(() => updateReplayRecordingMonitor({
            paused: true,
            tileReadinessError: 'Tile readiness timed out.',
        }))

        const dialog = externalDocument.querySelector('[role="dialog"]')
        expect(dialog).not.toBeNull()
        expect(dialog.getAttribute('aria-label')).toBe('Dry run paused')
        expect(document.querySelector('[role="dialog"]')).toBeNull()
        expect(externalWindow.close).not.toHaveBeenCalled()

        const resumeButton = dialog.querySelectorAll('button')[1]
        expect(resumeButton?.textContent).toBe('Resume')
        await act(() => resumeButton.dispatchEvent(new Event('click', {bubbles: true})))

        expect(resumeExport).toHaveBeenCalledOnce()
        expect(externalDocument.querySelector('[role="dialog"]')).toBeNull()
        expect(externalDocument.querySelector('#replay-monitor-pip-close')).not.toBeNull()
        expect(externalWindow.close).not.toHaveBeenCalled()
    })

    it('keeps Replay export in Recording while the video store is finalizing', () => {
        globalThis.lgs.stores.ui.video.finalizing = true
        startReplayRecordingMonitor({mode: 'export'})
        updateReplayRecordingMonitor({phase: 'encoding', progress: 0.4})

        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.getByText('Recording')).not.toBeNull()
        expect(screen.queryByText('Finalizing')).toBeNull()
        expect(document.querySelector('.video-recorder-indicator.recording')).not.toBeNull()
    })

    it('calculates Replay export duration and remaining time from frame progress', () => {
        startReplayRecordingMonitor({
            mode: 'export',
            videoDurationMillis: 10000,
        })
        updateReplayRecordingMonitor({
            progress: 0.125,
            elapsedMillis: 1250,
        })

        render(<ReplayRecordingMonitorWidget/>)

        expect(screen.getByText('00:01 / 00:10')).not.toBeNull()
        expect(screen.getByText('00:08')).not.toBeNull()
        expect(screen.getByRole('progressbar', {name: 'Recording progress: 13%'})
            .getAttribute('aria-valuenow')).toBe('13')
        expect(screen.queryByTitle('Processed frames')).toBeNull()
    })

    it('closes the whole Recording Picture-in-Picture window on Stop', async () => {
        const stopExport = vi.fn()
        const abortExport = vi.fn()
        const externalDocument = document.implementation.createHTMLDocument('Recording')
        const externalWindow = {
            document: externalDocument,
            close:     vi.fn(),
            addEventListener:    vi.fn(),
            removeEventListener: vi.fn(),
        }
        globalThis.lgs.stores.replay.deferredExportPlan = {runtime: {stopExport, abortExport}}
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'export'})

        render(<ReplayRecordingMonitorWidget/>)
        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))

        await waitFor(() => {
            expect(externalDocument.body.querySelector('.replay-recording-monitor')).not.toBeNull()
            expect(externalDocument.body.querySelector('#replay-monitor-stop')).not.toBeNull()
            expect(externalDocument.body.querySelector('.replay-recording-monitor-preview canvas')).not.toBeNull()
        })

        externalDocument.body.querySelector('#replay-monitor-stop')
            .dispatchEvent(new Event('click', {bubbles: true}))

        await waitFor(() => expect(externalWindow.close).toHaveBeenCalledTimes(1))
        expect(stopExport).toHaveBeenCalledTimes(1)
        expect(abortExport).not.toHaveBeenCalled()
    })

    it('closes the Recording Picture-in-Picture window and dispatches cancellation from X', async () => {
        const abortExport = vi.fn()
        const externalDocument = document.implementation.createHTMLDocument('Recording')
        const externalWindow = {
            document: externalDocument,
            close:     vi.fn(),
            addEventListener:    vi.fn(),
            removeEventListener: vi.fn(),
        }
        const dispatchEvent = vi.spyOn(globalThis.window, 'dispatchEvent')
        globalThis.lgs.stores.replay.deferredExportPlan = {runtime: {abortExport}}
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'export'})

        render(<ReplayRecordingMonitorWidget/>)
        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))

        await waitFor(() => {
            expect(externalDocument.body.querySelector('#replay-monitor-cancel')).not.toBeNull()
        })
        externalDocument.body.querySelector('#replay-monitor-cancel')
            .dispatchEvent(new Event('click', {bubbles: true}))

        await waitFor(() => expect(externalWindow.close).toHaveBeenCalledTimes(1))
        expect(abortExport).not.toHaveBeenCalled()
        expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: REPLAY_DEFERRED_EXPORT_CANCEL_EVENT,
            detail: {returnToPreparation: true},
        }))
        expect(getReplayRecordingMonitorSnapshot().active).toBe(false)
    })

    it('opens the complete Recording surface in Document Picture-in-Picture', async () => {
        const externalDocument = document.implementation.createHTMLDocument('Recording')
        const externalWindow = {
            document: externalDocument,
            close:     vi.fn(),
            addEventListener:    vi.fn(),
            removeEventListener: vi.fn(),
        }
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'export'})
        render(<ReplayRecordingMonitorWidget/>)

        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))

        await waitFor(() => {
            expect(externalWindow.document.body.querySelector('.replay-recording-monitor-metrics')).not.toBeNull()
            expect(externalWindow.document.body.querySelector('.replay-recording-progress')).not.toBeNull()
            expect(externalWindow.document.body.querySelector('.replay-recording-monitor-controls')).not.toBeNull()
        })
        await waitFor(() => expect(externalWindow.document.documentElement.style.visibility).toBe(''))
        expect(globalThis.documentPictureInPicture.requestWindow).toHaveBeenCalledWith({width: 480, height: 400})
        expect(externalWindow.document.body.style.backgroundColor).toBe('transparent')
        expect(externalDocument.body.querySelector('#replay-monitor-pip')).toBeNull()
        const closePipButton = externalDocument.body.querySelector('#replay-monitor-pip-close')
        expect(closePipButton).not.toBeNull()
        expect(closePipButton?.querySelector('[data-icon="picture-in-picture-out"]')?.getAttribute('data-icon-library')).toBe('lgs1920')

        closePipButton?.dispatchEvent(new Event('click', {bubbles: true}))
        await waitFor(() => expect(externalWindow.close).toHaveBeenCalledTimes(1))
    })

    it('keeps the live preview connected through Picture-in-Picture and back inline', async () => {
        const externalDocument = document.implementation.createHTMLDocument('Recording')
        const externalWindow = {
            document: externalDocument,
            close:     vi.fn(),
            addEventListener:    vi.fn(),
            removeEventListener: vi.fn(),
        }
        const drawImageCalls = []
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
            const drawImage = vi.fn()
            drawImageCalls.push(drawImage)
            return {drawImage}
        })
        globalThis.documentPictureInPicture = {
            requestWindow: vi.fn().mockResolvedValue(externalWindow),
        }
        startReplayRecordingMonitor({mode: 'export'})
        render(<ReplayRecordingMonitorWidget/>)

        fireEvent.click(screen.getByRole('button', {name: 'Open Recording window in Picture-in-Picture'}))
        await waitFor(() => {
            expect(externalDocument.body.querySelector('.replay-recording-monitor-preview canvas')).not.toBeNull()
        })

        const pipCanvas = externalDocument.body.querySelector('.replay-recording-monitor-preview canvas')
        const sourceCanvas = document.createElement('canvas')
        sourceCanvas.width = 320
        sourceCanvas.height = 180
        publishReplayRecordingMonitorFrame({canvas: sourceCanvas, mode: 'export'})
        const stableFrame = getReplayRecordingMonitorSnapshot().frameCanvas
        expect(drawImageCalls.at(-1)?.mock.calls.at(-1)?.[0]).toBe(stableFrame)

        externalDocument.body.querySelector('#replay-monitor-pip-close')
            .dispatchEvent(new Event('click', {bubbles: true}))
        await waitFor(() => expect(externalWindow.close).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(document.querySelector('.replay-recording-monitor-preview canvas')).not.toBeNull())

        expect(document.querySelector('.replay-recording-monitor-preview canvas')).not.toBe(pipCanvas)
        expect(drawImageCalls.at(-1)?.mock.calls.at(-1)?.[0]).toBe(stableFrame)
    })
})
