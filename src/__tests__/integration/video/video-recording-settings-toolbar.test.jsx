/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: video-recording-settings-toolbar.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-06-05
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'
import {Children, cloneElement, useEffect, useRef} from 'react'
import {BASIC_REPLAY_SETTINGS_DRAWER} from '@Core/constants'

vi.mock('@Components/LGSPopup', () => ({
    LGSPopup: ({active, children, placement}) => active ? <div data-testid="settings-popup" data-placement={placement}>{children}</div> : null,
}))

vi.mock('@Components/WaDrawerNonModal', () => ({
    default: ({children, className, placement}) => (
        <div className={className} data-placement={placement}>{children}</div>
    ),
}))

vi.mock('@Components/PanelsActions', () => ({default: () => null}))
vi.mock('@Components/DrawerFooter', () => ({default: () => null}))

vi.mock('@Components/ToolsUI/cropper/widgets/CropRatioEditorToolbar', () => ({
    CropRatioEditorToolbar: ({mainTheme, unifiedChoices}) => <div data-testid="ratio-popup-content" data-main-theme={mainTheme} data-unified-choices={unifiedChoices}>Ratio choices</div>,
}))

vi.mock('@Components/MainUI/video/toolbox/VideoPresetToolbar', () => ({
    VideoPresetToolbar: ({compactBasic, inlineCustom, mainTheme}) => <div data-testid="preset-popup-content" data-compact-basic={compactBasic} data-inline-custom={inlineCustom} data-main-theme={mainTheme}>Preset, FPS and quality choices</div>,
}))

vi.mock('@awesome.me/webawesome/dist/react', () => ({
    WaButton: ({children, ...props}) => <button type="button" {...props}>{children}</button>,
    WaDivider: props => <hr {...props}/>,
    WaDropdown: ({children, className}) => <div className={className}>{children}</div>,
    WaDropdownItem: ({children, value}) => <div data-value={value}>{children}</div>,
    WaIcon: ({name, variant, id, slot}) => <span id={id} data-icon={name} data-variant={variant} data-slot={slot}/>,
    WaInput: ({className, label, onChange, onInput, onWaClear, type, value, disabled}) => (
        <label className={className}>
            {label}
            <input type={type} aria-label={label} value={value} disabled={disabled} onInput={onInput} onChange={onChange}/>
            <button type="button" aria-label={`Clear ${label}`} onClick={onWaClear}>Clear</button>
        </label>
    ),
    WaColorPicker: ({id, value, onInput, disabled, 'aria-label': ariaLabel}) => (
        <input id={id} aria-label={ariaLabel} value={value} onInput={onInput} disabled={disabled} readOnly/>
    ),
    WaSelect: ({children, className, value, onChange, 'aria-label': ariaLabel, label, 'label-at-start': labelAtStart}) => {
        const items = Children.toArray(children)
        const startItems = items.filter(item => item.props?.slot === 'start')
        const options = items.filter(item => item.props?.value !== undefined)

        return (
            <div className={className} data-label-at-start={labelAtStart ? 'true' : undefined}>
                {startItems}
                <select aria-label={ariaLabel ?? label} value={value} onChange={onChange}>{options}</select>
            </div>
        )
    },
    /** Render a native range input for Basic Replay slider interactions. */
    WaSlider: ({'aria-label': ariaLabel, disabled, label, max, min, onChange, onInput, step, value}) => {
        const _slider = useRef(null)

        useEffect(() => {
            const element = _slider.current
            if (!element || !onChange) {
                return undefined
            }
            element.addEventListener('change', onChange)
            return () => element.removeEventListener('change', onChange)
        }, [onChange])

        return (
            <input
                ref={_slider}
                type="range"
                aria-label={ariaLabel ?? label}
                disabled={disabled}
                max={max}
                min={min}
                step={step}
                value={value}
                onInput={onInput}
            />
        )
    },
    /** Render the tab navigation control for toolbar tests. */
    WaTab: ({children, panel, slot}) => (
        <button type="button" data-panel={panel} data-slot={slot}>{children}</button>
    ),
    /** Keep each tab panel in the test DOM so its settings remain queryable. */
    WaTabGroup: ({children, className, active}) => (
        <div className={className} data-active={active}>{children}</div>
    ),
    /** Render a named panel for the mocked tab group. */
    WaTabPanel: ({children, name, active}) => (
        <div data-name={name} data-active={active ? 'true' : undefined}>{children}</div>
    ),
    WaOption: ({children, value, label}) => {
        const items = Children.toArray(children)
        const icon = items.find(item => item.props?.name)
        return (
            <option value={value} data-icon={icon?.props.name} data-variant={icon?.props.variant}>
                {label ?? items.filter(item => typeof item === 'string').join('')}
            </option>
        )
    },
    WaRadioGroup: ({children, value, onChange, label, className}) => (
        <div role="radiogroup" aria-label={label} className={className}>
            {children.map(child => cloneElement(child, {checked: child.props.value === value, onChange}))}
        </div>
    ),
    WaRadio: ({children, id, value, checked, onChange, 'aria-label': ariaLabel}) => (
        <label id={id}>
            <input type="radio" aria-label={ariaLabel} checked={checked}
                   onChange={() => onChange({currentTarget: {value}})}/>
            {children}
        </label>
    ),
    /** Render an accessible checkbox compatible with Web Awesome switch events. */
    WaSwitch: ({children, checked, className, id, onChange, onInput, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, 'label-at-start': labelAtStart, 'width-auto': widthAuto}) => (
        <label className={className}
               data-label-at-start={labelAtStart ? 'true' : undefined}
               data-width-auto={widthAuto ? 'true' : undefined}>
            <input id={id} type="checkbox" aria-label={ariaLabel} aria-labelledby={ariaLabelledby}
                   checked={checked} onChange={onInput ?? onChange}/>
            {children}
        </label>
    ),
    WaNumberInput: ({className, value, label, min, max, step, onInput, 'aria-label': ariaLabel, 'label-at-start': labelAtStart, 'width-auto': widthAuto}) => (
        <input type="number" className={className} aria-label={ariaLabel ?? label} value={value} min={min} max={max} step={step}
               data-label-at-start={labelAtStart ? 'true' : undefined}
               data-width-auto={widthAuto ? 'true' : undefined}
               onInput={onInput}/>
    ),
    WaTooltip: ({children, for: targetId}) => <span data-tooltip-for={targetId}>{children}</span>,
}))

vi.mock('@Components/MainUI/video/videoEditingCleanup', () => ({
    cancelVideoEditing: vi.fn(),
    prepareVideoCaptureUi: vi.fn(),
    prepareVideoEditingUi: vi.fn(),
}))

import {
    cancelVideoEditing,
    prepareVideoCaptureUi,
    prepareVideoEditingUi,
} from '@Components/MainUI/video/videoEditingCleanup'
import { VideoSettingsInfo } from '@Components/MainUI/video/VideoSettingsInfo'
import { VideoRecordingSettingsToolbar } from '@Components/MainUI/video/toolbox/VideoRecordingSettingsToolbar'

describe('VideoRecordingSettingsToolbar', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        const $drawers = proxy({open: null})
        globalThis.__ = {
            ui: {
                drawerManager: {
                    close: vi.fn(() => { $drawers.open = null }),
                    isCurrent: vi.fn(id => $drawers.open === id),
                    open: vi.fn(id => { $drawers.open = id }),
                    toggle: vi.fn(id => { $drawers.open = $drawers.open === id ? null : id }),
                },
                cameraManager: {stopRotate: vi.fn(async () => {})},
                replay: {
                    prepareReplayCamera: vi.fn(async () => true),
                },
                widgetManager: {
                    windowResizing: false,
                    getElementById: vi.fn(() => document.createElement('div')),
                    syncCropDimensionsFromElement: vi.fn(async () => null),
                    toCenter: vi.fn(),
                },
            },
            mediaCapture: {},
        }

        globalThis.lgs = {
            theJourney: {slug: 'journey-a'},
            configuration: {
                videoFormats: [
                    {label: '16:9', value: '16x9', description: 'Landscape'},
                    {label: '4:5', value: '4x5', description: 'Portrait'},
                ],
            },
            settings: {
                ui: {
                    video: proxy({fps: 0, quality: 1, ratio: '16x9'}),
                    replay: proxy({basic: {duration: 15}}),
                    weather: proxy({cloud: {lightEffectEnabled: true, nightViewEnabled: true}}),
                },
            },
            stores: {
                ui: proxy({
                    drawers: $drawers,
                    device: proxy({mobile: false, tablet: false}),
                    video: proxy({
                        editing: true,
                        recording: false,
                        preRecording: false,
                        dryRunSelection: null,
                        snapshot: false,
                        finalizing: false,
                        fps: 0,
                        quality: 1,
                        ratio: '16x9',
                        cropper: proxy({}),
                    }),
                }),
                replay: proxy({
                    recordingSync: false,
                    basicPreparationActive: false,
                    active: false,
                    playing: false,
                    paused: false,
                    duration: 60,
                }),
            },
            editorSettingsProxy: {
                menu: proxy({drawer: 'right'}),
            },
        }
    })

    afterEach(() => {
        cleanup()
        vi.useRealTimers()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('keeps the current ratio and video values visible in one horizontal HUD', () => {
        render(<VideoRecordingSettingsToolbar/>)

        expect(prepareVideoEditingUi).toHaveBeenCalledTimes(1)
        const ratioButton = screen.getByRole('button', {name: 'Ratio: 16:9'})
        const qualityButton = screen.getByRole('button', {name: 'High · 30 FPS'})
        expect(ratioButton).not.toBeNull()
        expect(qualityButton).not.toBeNull()
        expect(ratioButton.querySelector('[data-icon="crop-simple"][data-slot="start"]')).not.toBeNull()
        expect(ratioButton.querySelector('[data-icon="chevron-down"][data-slot="end"]')).not.toBeNull()
        expect(qualityButton.querySelector('[data-icon="ranking-star"][data-slot="start"]')).not.toBeNull()
        expect(qualityButton.querySelector('[data-icon="chevron-down"][data-slot="end"]')).not.toBeNull()
        expect(screen.queryByRole('button', {name: 'Record'})).toBeNull()
        expect(screen.getByRole('button', {name: 'Cancel'})).not.toBeNull()
        expect(screen.getByRole('toolbar', {name: 'Video recording settings'})).not.toBeNull()
    })

    it('uses the main application theme when embedded in the timeline menu', () => {
        render(<VideoRecordingSettingsToolbar mainTheme/>)

        const toolbar = document.querySelector('.video-recording-settings-toolbar')
        expect(toolbar.classList).toContain('wa-theme-lgs1920')
        expect(toolbar.classList).not.toContain('wa-theme-lgs1920-on-map')
    })

    it('renders only ratio and quality controls in the timeline drawer mode', () => {
        render(<VideoRecordingSettingsToolbar mainTheme layout="timeline-drawer" mode="video-options"/>)

        expect(screen.getByRole('button', {name: 'Ratio: 16:9'})).not.toBeNull()
        expect(screen.getByRole('button', {name: 'High · 30 FPS'})).not.toBeNull()
        expect(screen.queryByRole('button', {name: 'Journey Replay Settings'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Record'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Cancel'})).toBeNull()
    })

    it('keeps only the cancel action in the linked timeline toolbar', () => {
        globalThis.lgs.stores.replay.recordingSync = true
        render(<VideoRecordingSettingsToolbar mainTheme mode="actions"/>)

        expect(screen.queryByRole('button', {name: 'Ratio: 16:9'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'High · 30 FPS'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Journey Replay Settings'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Create Replay video'})).toBeNull()
        expect(screen.getByRole('button', {name: 'Cancel'})).not.toBeNull()
    })

    it('shows Settings, Record, and Exit labels for the Basic preparation header', () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true

        render(<VideoRecordingSettingsToolbar mainTheme mode="actions" showActionLabels/>)

        const settingsButton = screen.getByRole('button', {name: 'Settings'})
        const recordButton = screen.getByRole('button', {name: 'Record'})
        const exitButton = screen.getByRole('button', {name: 'Exit'})
        expect(settingsButton.textContent).toContain('Settings')
        expect(recordButton.textContent).toContain('Record')
        expect(exitButton.textContent).toContain('Exit')
        expect(settingsButton.getAttribute('appearance')).toBe('plain')
        expect(recordButton.getAttribute('appearance')).toBe('filled')
        expect(exitButton.getAttribute('appearance')).toBe('outlined')
        expect(settingsButton.querySelector('[data-icon="sliders"][data-slot="start"]')?.parentElement).toBe(settingsButton)
        expect(recordButton.querySelector('[data-icon="clapperboard-play"][data-slot="start"]')?.parentElement).toBe(recordButton)
        expect(exitButton.querySelector('[data-icon="xmark"][data-slot="start"]')?.parentElement).toBe(exitButton)
        expect(document.querySelector('.video-recording-settings-toolbar--show-action-labels')).not.toBeNull()
    })

    it('uses filled appearance for Expert Record and Dry run actions', () => {
        globalThis.lgs.stores.ui.video.replayExpertEditorActive = true
        globalThis.lgs.stores.ui.video.dryRunSelection = true

        render(<VideoRecordingSettingsToolbar
            mainTheme
            mode="actions"
            timelineSettings
            recordingActionOnly
            showActionLabels
        />)

        const button = screen.getByRole('button', {name: 'Dry run'})
        expect(button.getAttribute('appearance')).toBe('filled')
        expect(button.getAttribute('variant')).toBe('brand')
        expect(button.textContent).toContain('Dry run')
        expect(button.querySelector('[data-icon="bolt"][data-slot="start"]')?.parentElement).toBe(button)
    })

    it('opens Ratio and Quality/FPS popups at the bottom end of their triggers', () => {
        render(<VideoRecordingSettingsToolbar/>)

        expect(screen.getByRole('button', {name: 'Ratio: 16:9'}).querySelector('[data-icon="chevron-down"]')).not.toBeNull()
        expect(screen.getByRole('button', {name: 'High · 30 FPS'}).querySelector('[data-icon="chevron-down"]')).not.toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Ratio: 16:9'}))
        expect(screen.getByTestId('ratio-popup-content')).not.toBeNull()
        expect(screen.getByTestId('settings-popup').dataset.placement).toBe('bottom-end')
        expect(screen.queryByTestId('fps-popup-content')).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'High · 30 FPS'}))
        expect(screen.queryByTestId('ratio-popup-content')).toBeNull()
        expect(screen.getByTestId('preset-popup-content')).not.toBeNull()
        expect(screen.getByTestId('settings-popup').dataset.placement).toBe('bottom-end')
    })

    it('passes the main application theme to custom-menu submenus', () => {
        render(<VideoRecordingSettingsToolbar mainTheme/>)

        fireEvent.click(screen.getByRole('button', {name: 'Ratio: 16:9'}))
        expect(screen.getByTestId('ratio-popup-content').dataset.mainTheme).toBe('true')

        fireEvent.click(screen.getByRole('button', {name: 'High · 30 FPS'}))
        expect(screen.getByTestId('preset-popup-content').dataset.mainTheme).toBe('true')
        expect(document.querySelector('.video-recording-settings-popup')?.classList).toContain('wa-theme-lgs1920')
        expect(document.querySelector('.video-recording-settings-popup')?.classList).not.toContain('wa-theme-lgs1920-on-map')
    })

    it('uses the Basic Replay drone in the settings drawer title', () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.drawers.open = BASIC_REPLAY_SETTINGS_DRAWER

        render(<VideoRecordingSettingsToolbar/>)

        expect(document.querySelector('.basic-replay-settings-drawer__title [data-icon="drone"]')).not.toBeNull()
    })

    it('opens the Basic Replay settings drawer and applies its selected duration', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        render(<VideoRecordingSettingsToolbar/>)

        expect(screen.getByText('16:9')).not.toBeNull()
        expect(screen.getByText('High · 30 FPS')).not.toBeNull()
        expect(screen.getByText('18s')).not.toBeNull()
        const settingsButton = screen.getByRole('button', {name: 'Replay settings'})
        expect(settingsButton.querySelector('[data-icon="sliders"]')).not.toBeNull()
        expect(settingsButton.querySelector('[data-icon="sliders"]')?.getAttribute('data-slot')).toBeNull()
        expect(document.querySelector('[data-tooltip-for="basic-replay-open-settings-toolbar"]')?.textContent).toBe('Replay settings')
        expect(document.querySelector('[data-tooltip-for="video-start-recording"]')?.textContent).toBe('Record')
        expect(document.querySelector('[data-tooltip-for="video-cancel-editing"]')?.textContent).toBe('Cancel')
        expect(document.querySelector('.basic-replay-settings-summary')?.nextElementSibling?.classList).toContain('video-recording-settings-separator')
        expect(screen.queryByRole('button', {name: 'Journey Replay Settings'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Ratio: 16:9'})).toBeNull()

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })
        expect(document.querySelector('.basic-replay-settings-drawer')?.dataset.placement).toBe('right')
        expect(screen.getByTestId('ratio-popup-content').dataset.unifiedChoices).toBe('true')
        expect(screen.getByText('Ratio')).not.toBeNull()
        expect(screen.getByText('Quality')).not.toBeNull()
        expect(screen.getAllByRole('group', {name: 'Duration'})).not.toHaveLength(0)
        expect(screen.getByRole('button', {name: '15s'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('preset-popup-content').dataset.inlineCustom).toBe('false')
        expect(screen.getByTestId('preset-popup-content').dataset.compactBasic).toBe('true')

        globalThis.lgs.settings.ui.replay.basic.camera = {
            altitude: 3454,
            pitch: -30,
            cameraAngle: 82,
        }
        fireEvent.click(screen.getByRole('button', {name: '20s'}))
        expect(globalThis.lgs.settings.ui.replay.basic.duration).toBe(20)
        expect(globalThis.lgs.settings.ui.replay.basic.camera).not.toHaveProperty('altitude')
        expect(globalThis.lgs.settings.ui.replay.basic.camera).not.toHaveProperty('pitch')
        expect(globalThis.lgs.settings.ui.replay.basic.camera.cameraAngle).toBe(0)
        expect(globalThis.lgs.settings.ui.replay).not.toHaveProperty('duration')
        expect(globalThis.lgs.stores.replay.duration).toBe(20)
    })

    it('shows Journey-owned lighting controls at the bottom of the Basic Replay settings drawer', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.drawers.open = BASIC_REPLAY_SETTINGS_DRAWER
        globalThis.lgs.theJourney.replay = {basic: {}}
        globalThis.lgs.stores.main = proxy({theJourney: globalThis.lgs.theJourney})
        let persistedReplay
        globalThis.lgs.theJourney.persistToDatabase = vi.fn(() => {
            persistedReplay = JSON.parse(JSON.stringify(globalThis.lgs.theJourney.replay))
            return Promise.resolve()
        })

        render(<VideoRecordingSettingsToolbar/>)

        const diameterSlider = screen.getByLabelText('Projector diameter (m)')
        expect(diameterSlider.min).toBe('10')
        expect(diameterSlider.max).toBe('500')
        expect(diameterSlider.step).toBe('10')
        fireEvent.input(screen.getByLabelText('Night intensity'), {target: {value: '82'}})
        fireEvent.input(screen.getByLabelText('Projector intensity'), {target: {value: '64'}})

        await act(async () => fireEvent.input(diameterSlider, {target: {value: '500'}}))
        await act(async () => fireEvent.input(diameterSlider, {target: {value: '230'}}))
        await act(async () => fireEvent.change(diameterSlider, {target: {value: '230'}}))

        expect(globalThis.lgs.theJourney.replay.nightReplay.beamDiameterMeters).toBe(230)
        expect(globalThis.lgs.theJourney.replay.nightReplay.intensity).toBe(82)
        expect(globalThis.lgs.theJourney.replay.nightReplay.beamIntensity).toBe(64)
        expect(globalThis.lgs.stores.replay.nightReplay.beamDiameterMeters).toBe(230)
        expect(globalThis.lgs.theJourney.persistToDatabase).toHaveBeenCalledTimes(1)
        expect(persistedReplay.nightReplay).toEqual({
            lightingMode: 'auto',
            departureTimestamp: null,
            intensity: 82,
            beamIntensity: 64,
            beamDiameterMeters: 230,
            traceBrightness: 60,
            moonPhaseIntensities: {newMoon: 100, firstQuarter: 65, fullMoon: 30, lastQuarter: 65},
        })
    })

    it('opens the shared global Weather controls in Basic Replay Fixed mode', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.ui.drawers.open = BASIC_REPLAY_SETTINGS_DRAWER
        globalThis.lgs.theJourney.replay = {basic: {}}
        globalThis.lgs.stores.main = proxy({theJourney: globalThis.lgs.theJourney})

        render(<VideoRecordingSettingsToolbar/>)
        fireEvent.change(screen.getByLabelText('Lighting mode'), {target: {value: 'fixed'}})
        expect(globalThis.__.ui.drawerManager.open).toHaveBeenCalledWith('weather-settings-drawer', {
            stacked: true,
            tab: 'sun',
            returnToReplay: true,
        })

        expect(globalThis.lgs.theJourney.replay.nightReplay).toMatchObject({
            lightingMode: 'fixed',
            departureTimestamp: null,
        })
        expect(globalThis.lgs.theJourney.replay.nightReplay).not.toHaveProperty('sun')
    })

    it('includes merged POI slowdowns in the Basic video duration shown before Record', () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.stores.replay.totalDistance = 1000
        globalThis.lgs.stores.replay.direction = 1
        globalThis.lgs.stores.replay.nearbyPois = [
            {projectedAbscissa: 500, poi: {id: 'first', type: 'poi', expanded: true, replay: {visible: true, animated: true}}},
            {projectedAbscissa: 550, poi: {id: 'second', type: 'poi', expanded: true, replay: {visible: true, animated: true}}},
        ]
        globalThis.lgs.settings.ui.replay.basic = {
            duration: 10,
            animatePoisDuringJourneyReplay: true,
            poiAnimationDurationSeconds: 2,
        }

        render(<VideoRecordingSettingsToolbar/>)

        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('16s')
    })

    it('shows themed sample levels with matching regular icons and saves the selection per Journey', async () => {
        vi.useFakeTimers()
        globalThis.lgs.stores.replay.basicPreparationActive = true
        const persistToDatabase = vi.fn()
        globalThis.lgs.theJourney.replay = {basic: {}}
        globalThis.lgs.theJourney.persistToDatabase = persistToDatabase
        globalThis.lgs.stores.main = proxy({theJourney: globalThis.lgs.theJourney})
        render(<VideoRecordingSettingsToolbar mainTheme/>)
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })
        expect(globalThis.__.ui.drawerManager.toggle).toHaveBeenCalledWith('basic-replay-settings-drawer')
        expect(globalThis.lgs.stores.ui.drawers.open).toBe('basic-replay-settings-drawer')

        const select = screen.getByRole('combobox', {name: 'Relay Sampling'})
        expect(select.value).toBe('1024')
        const samplingControl = document.querySelector('.basic-replay-sampling__select')
        expect(samplingControl).not.toBeNull()
        expect(document.querySelector('.basic-replay-sampling-control')?.classList).toContain('half-width')
        expect(document.querySelector('.basic-replay-settings-drawer')?.classList).toContain('wa-theme-lgs1920')
        expect(document.querySelector('.basic-replay-settings-row[aria-label="Dry Run"]')).toBeNull()
        expect(document.querySelector('.basic-replay-settings-row[aria-label="Hide other journeys"]')).not.toBeNull()
        expect(screen.getByRole('button', {name: 'Dry run'})).not.toBeNull()
        for (const label of ['Ratio', 'Duration']) {
            const settingsRow = document.querySelector(`.video-recording-settings-popup [role="group"][aria-label="${label}"]`)
            expect(settingsRow?.classList).toContain('basic-replay-settings-row--split')
            expect(settingsRow?.classList).not.toContain('half-width')
        }
        const presetRow = document.querySelector('.video-recording-settings-popup [role="group"][aria-label="Quality"]')
        if (presetRow) {
            expect(presetRow.classList).toContain('basic-replay-settings-row--split')
            expect(presetRow.classList).not.toContain('half-width')
        }
        expect(document.querySelector('.basic-replay-sampling__select > [data-icon]')?.getAttribute('data-icon')).toBe('square-b')
        expect(document.querySelector('[data-tooltip-for="basic-replay-sampling-selected-icon"]')?.textContent).toBe('1024 pts')
        const toolbarSamplingTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(toolbarSamplingTarget?.getAttribute('id')).toBeTruthy()
        expect(toolbarSamplingTarget?.getAttribute('aria-label')).toBe('Relay Sampling: Basic')
        expect(toolbarSamplingTarget?.querySelector('[data-icon="square-b"]')).not.toBeNull()
        expect(document.querySelector(`[data-tooltip-for="${toolbarSamplingTarget?.getAttribute('id')}"]`)?.textContent).toBe('Basic')
        for (const [value, icon] of [['512', 'square-l'], ['1024', 'square-b'], ['2048', 'square-m'], ['4096', 'square-h']]) {
            const option = select.querySelector(`option[value="${value}"]`)
            expect(option?.getAttribute('data-icon')).toBe(icon)
            expect(option?.getAttribute('data-variant')).toBe('regular')
            expect(document.querySelector(`[data-tooltip-for="basic-replay-sampling-option-${value}"]`)?.textContent).toBe(`${value} pts`)
        }
        expect(select.querySelector('option[value="512"]')?.textContent).toBe('Low')
        expect(select.querySelector('option[value="1024"]')?.textContent).toBe('Basic')
        expect(select.querySelector('option[value="2048"]')?.textContent).toBe('Medium')
        expect(select.querySelector('option[value="4096"]')?.textContent).toBe('High')
        for (const [value, icon, tooltip] of [
            ['interval-60', 'square-1', '1 point / min'],
            ['interval-30', 'square-2', '1 point / 30 s'],
        ]) {
            const option = select.querySelector(`option[value="${value}"]`)
            expect(option?.getAttribute('data-icon')).toBe(icon)
            expect(option?.getAttribute('data-variant')).toBe('regular')
            expect(document.querySelector(`[data-tooltip-for="basic-replay-sampling-option-${value}"]`)?.textContent)
                .toBe(tooltip)
        }
        expect(select.querySelector('option[value="interval-60"]')?.textContent).toBe('1/min')
        expect(select.querySelector('option[value="interval-30"]')?.textContent).toBe('2/min')

        await act(async () => fireEvent.change(select, {target: {value: '512'}}))
        expect(globalThis.lgs.settings.ui.replay.basic.sampleCount).toBe(512)
        expect(globalThis.lgs.theJourney.replay.basic.sampleCount).toBe(512)
        expect(document.querySelector('.basic-replay-sampling__select > [data-icon]')?.getAttribute('data-icon')).toBe('square-l')
        const lowToolbarTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(lowToolbarTarget?.getAttribute('aria-label')).toBe('Relay Sampling: Low')
        expect(document.querySelector(`[data-tooltip-for="${lowToolbarTarget?.getAttribute('id')}"]`)?.textContent).toBe('Low')

        await act(async () => fireEvent.change(select, {target: {value: '2048'}}))
        const mediumToolbarTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(mediumToolbarTarget?.getAttribute('aria-label')).toBe('Relay Sampling: Medium')
        expect(mediumToolbarTarget?.querySelector('[data-icon="square-m"]')).not.toBeNull()
        expect(document.querySelector(`[data-tooltip-for="${mediumToolbarTarget?.getAttribute('id')}"]`)?.textContent).toBe('Medium')

        await act(async () => fireEvent.change(select, {target: {value: '4096'}}))

        expect(globalThis.lgs.settings.ui.replay.basic.sampleCount).toBe(4096)
        expect(globalThis.lgs.theJourney.replay.basic.sampleCount).toBe(4096)
        expect(select.value).toBe('4096')
        expect(document.querySelector('.basic-replay-sampling__select > [data-icon]')?.getAttribute('data-icon')).toBe('square-h')
        expect(document.querySelector('[data-tooltip-for="basic-replay-sampling-selected-icon"]')?.textContent).toBe('4096 pts')
        const updatedToolbarSamplingTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(updatedToolbarSamplingTarget?.getAttribute('aria-label')).toBe('Relay Sampling: High')
        expect(updatedToolbarSamplingTarget?.querySelector('[data-icon="square-h"]')).not.toBeNull()
        expect(document.querySelector(`[data-tooltip-for="${updatedToolbarSamplingTarget?.getAttribute('id')}"]`)?.textContent).toBe('High')

        await act(async () => fireEvent.change(select, {target: {value: 'interval-60'}}))
        expect(globalThis.lgs.settings.ui.replay.basic).toMatchObject({
            sampleCount: 1024,
            sampleIntervalSeconds: 60,
        })
        expect(globalThis.lgs.theJourney.replay.basic).toMatchObject({
            sampleCount: 1024,
            sampleIntervalSeconds: 60,
        })
        expect(document.querySelector('.basic-replay-sampling__select > [data-icon]')?.getAttribute('data-icon'))
            .toBe('square-1')
        const onePerMinuteTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(onePerMinuteTarget?.getAttribute('aria-label')).toBe('Relay Sampling: 1/min')
        expect(document.querySelector(`[data-tooltip-for="${onePerMinuteTarget?.getAttribute('id')}"]`)?.textContent)
            .toBe('1/min')

        await act(async () => fireEvent.change(select, {target: {value: 'interval-30'}}))
        expect(globalThis.lgs.settings.ui.replay.basic.sampleIntervalSeconds).toBe(30)
        expect(globalThis.lgs.theJourney.replay.basic.sampleIntervalSeconds).toBe(30)
        expect(document.querySelector('.basic-replay-sampling__select > [data-icon]')?.getAttribute('data-icon'))
            .toBe('square-2')
        const twoPerMinuteTarget = document.querySelector('.basic-replay-settings-summary__sampling-target')
        expect(twoPerMinuteTarget?.getAttribute('aria-label')).toBe('Relay Sampling: 2/min')
        expect(twoPerMinuteTarget?.querySelector('[data-icon="square-2"]')).not.toBeNull()

        await act(async () => fireEvent.change(select, {target: {value: '4096'}}))
        expect(globalThis.lgs.settings.ui.replay.basic.sampleIntervalSeconds).toBeNull()
        expect(globalThis.lgs.theJourney.replay.basic.sampleIntervalSeconds).toBeNull()
        expect(persistToDatabase).not.toHaveBeenCalled()
        await act(async () => vi.advanceTimersByTime(250))
        expect(persistToDatabase).toHaveBeenCalledOnce()

        const dryRunSwitch = screen.getByRole('button', {name: 'Dry run'})
        await act(async () => fireEvent.click(dryRunSwitch))
        expect(screen.queryByRole('combobox', {name: 'Relay Sampling'})).toBeNull()
        expect(screen.getByText('Dry run · 15 FPS')).toBeTruthy()
        expect(document.querySelector('.basic-replay-settings-summary__sampling-target')?.getAttribute('aria-label'))
            .toBe('Relay Sampling: Low')
        expect(globalThis.lgs.theJourney.replay.basic.sampleCount).toBe(4096)

        await act(async () => fireEvent.click(dryRunSwitch))
        expect(screen.getByRole('combobox', {name: 'Relay Sampling'}).value).toBe('4096')
    })

    it('selects 45-second and one-minute durations for Basic playback and recording', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        render(<VideoRecordingSettingsToolbar/>)
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })
        for (const [label, duration] of [['45s', 45], ['1 min', 60]]) {
            await act(async () => fireEvent.click(screen.getByRole('button', {name: label})))
            expect(globalThis.lgs.settings.ui.replay.basic.duration).toBe(duration)
            expect(globalThis.lgs.stores.replay.duration).toBe(duration)
            expect(screen.getByRole('button', {name: label}).getAttribute('aria-pressed')).toBe('true')
            if (duration === 60) {
                expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('1 min 3s')
            }
        }
    })

    it('selects and updates a Journey duration without changing global Replay duration', async () => {
        vi.useFakeTimers()
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.settings.ui.replay.duration = 60
        globalThis.lgs.settings.ui.replay.basic.duration = 15
        const persistToDatabase = vi.fn()
        globalThis.lgs.theJourney.replay = {basic: {duration: 30}}
        globalThis.lgs.theJourney.persistToDatabase = persistToDatabase
        globalThis.lgs.stores.main = proxy({theJourney: globalThis.lgs.theJourney})
        render(<VideoRecordingSettingsToolbar/>)
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })

        expect(screen.getByRole('button', {name: '30s'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByRole('button', {name: '15s'}).getAttribute('aria-pressed')).toBe('false')
        await act(async () => fireEvent.click(screen.getByRole('button', {name: '45s'})))

        expect(globalThis.lgs.theJourney.replay.basic.duration).toBe(45)
        expect(globalThis.lgs.settings.ui.replay.basic.duration).toBe(15)
        expect(globalThis.lgs.settings.ui.replay.duration).toBe(60)
        expect(globalThis.lgs.stores.replay.duration).toBe(45)
        expect(screen.getByRole('button', {name: '45s'}).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByRole('button', {name: '30s'}).getAttribute('aria-pressed')).toBe('false')

        await act(async () => vi.advanceTimersByTime(250))
        expect(persistToDatabase).toHaveBeenCalledOnce()
    })

    it('shows equal-size appearance choices without pixel or color labels and persists them', async () => {
        vi.useFakeTimers()
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.theJourney.persistToDatabase = vi.fn()
        globalThis.__.ui.replay.refresh = vi.fn()
        render(<VideoRecordingSettingsToolbar/>)
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })
        expect(screen.queryByText('Border')).toBeNull()
        expect(screen.queryByText('Fill')).toBeNull()
        expect(screen.queryByText(/\d+(?:\.\d+)?\s*px/i)).toBeNull()
        const appearance = document.querySelector('.basic-replay-appearance')
        expect(appearance.querySelector('.basic-replay-settings-row__legend [data-icon]')?.getAttribute('data-icon')).toBe('paintbrush')
        expect(appearance.querySelector('.basic-replay-appearance__colors')).not.toBeNull()
        expect(appearance.querySelector('.basic-replay-appearance__border-mode')).not.toBeNull()
        expect(appearance.querySelector('.basic-replay-appearance__reset')).not.toBeNull()
        expect(appearance.querySelectorAll('[title]')).toHaveLength(0)
        for (const [targetId, text] of [
            ['basic-replay-border-color', 'Border Color'],
            ['basic-replay-fill-color', 'Fill Color'],
            ['basic-replay-with-border', 'With border'],
            ['basic-replay-without-border', 'No border'],
            ['basic-replay-appearance-reset', 'Reset Replay appearance to defaults'],
            ['basic-replay-size-thin', 'Thin'],
            ['basic-replay-size-small', 'Small'],
            ['basic-replay-size-medium', 'Medium'],
            ['basic-replay-size-large', 'Large'],
        ]) {
            expect(document.querySelector(`[data-tooltip-for="${targetId}"]`)?.textContent).toBe(text)
        }
        const colorModePreviews = appearance.querySelectorAll('.basic-replay-appearance__color-mode-preview')
        expect(colorModePreviews).toHaveLength(2)
        expect(colorModePreviews[0].querySelectorAll('rect')).toHaveLength(3)
        expect(colorModePreviews[1].querySelectorAll('rect')).toHaveLength(1)
        expect(appearance.querySelectorAll('.basic-replay-appearance__side-by-side-preview rect')).toHaveLength(2)
        const baselineRadius = Number(document.querySelector('.basic-replay-appearance__preview circle').getAttribute('r'))
        await act(async () => fireEvent.input(screen.getByLabelText('Replay fill color'), {target: {value: '#008000'}}))
        await act(async () => fireEvent.input(screen.getByLabelText('Replay border color'), {target: {value: '#0000ff'}}))
        for (const circle of document.querySelectorAll('.basic-replay-appearance__preview circle')) {
            expect(circle.getAttribute('fill')).toBe('#008000')
            expect(circle.getAttribute('stroke')).toBe('#0000ff')
        }
        const borderColorPicker = screen.getByLabelText('Replay border color')
        const withBorder = screen.getByRole('radio', {name: 'Trace with border'})
        const withoutBorder = screen.getByRole('radio', {name: 'Trace without border'})
        expect(withBorder.checked).toBe(true)
        await act(async () => fireEvent.click(withoutBorder))
        expect(withoutBorder.checked).toBe(true)
        expect(borderColorPicker.disabled).toBe(true)
        expect(globalThis.lgs.stores.replay.progression.border.opacity).toBe(0)
        for (const preview of document.querySelectorAll('.basic-replay-appearance__preview')) {
            expect(preview.querySelectorAll('line')).toHaveLength(1)
            expect(preview.querySelector('circle').getAttribute('stroke')).toBe('none')
        }
        await act(async () => fireEvent.click(withBorder))
        expect(borderColorPicker.disabled).toBe(false)
        expect(globalThis.lgs.stores.replay.progression.border.opacity).toBeGreaterThan(0)
        for (const [scale, sizeLabel, traceWidth, markerRadius] of [
            [0.65, 'thin', 1.95, 4],
            [1.5, 'medium', 4.5, 6],
            [2.3, 'large', 6.9, 9.2],
            [1, 'small', 3, 4],
        ]) {
            const radio = screen.getByRole('radio', {name: `Replay size ${sizeLabel}`})
            await act(async () => fireEvent.click(radio))
            expect(radio.checked).toBe(true)
            expect(globalThis.lgs.stores.replay.progression.sizeScale).toBe(scale)
            expect(globalThis.lgs.stores.replay.progression.markerSizeScale).toBe(scale === 0.65 ? 1 : scale)
            const preview = radio.parentElement.querySelector('svg')
            expect(preview.getAttribute('width')).toBe('36')
            expect(preview.getAttribute('height')).toBe('24')
            expect(preview.getAttribute('viewBox')).toBe('0 0 36 24')
            expect(Number(preview.querySelectorAll('line')[1].getAttribute('stroke-width'))).toBeCloseTo(traceWidth)
            expect(Number(preview.querySelector('circle').getAttribute('r'))).toBeCloseTo(markerRadius)
        }
        expect(Number(document.querySelector('.basic-replay-appearance__preview circle').getAttribute('r'))).toBe(baselineRadius)

        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Reset Replay appearance to defaults'})))
        expect(screen.getByLabelText('Replay fill color').value).toBe('#ff6a00')
        expect(screen.getByLabelText('Replay border color').value).toBe('#ffffff')
        expect(globalThis.lgs.stores.replay.progression.sizeScale).toBe(1)
        expect(globalThis.lgs.stores.replay.progression.markerSizeScale).toBe(1)
        expect(globalThis.lgs.theJourney.replay.basic.presentation).toMatchObject({
            sizeScale: 1, markerSizeScale: 1, borderEnabled: true,
            fillColor: '#ff6a00', borderColor: '#ffffff',
        })
        expect(globalThis.__.ui.replay.refresh).toHaveBeenCalledWith({camera: false})
        await act(async () => vi.advanceTimersByTime(250))
        expect(globalThis.lgs.theJourney.persistToDatabase).toHaveBeenCalledTimes(1)
    })

    it('persists Basic Replay Dry run and hides quality choices without changing video preferences', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        render(<><VideoRecordingSettingsToolbar/><VideoSettingsInfo/></>)

        expect(screen.getByText('High · 30 FPS')).not.toBeNull()
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })
        expect(screen.getByText('Quality')).not.toBeNull()

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Dry run'}))
            await Promise.resolve()
        })

        expect(globalThis.lgs.settings.ui.replay.basic.dryRun).toBe(true)
        expect(globalThis.lgs.settings.ui.video).toMatchObject({fps: 0, quality: 1})
        await vi.waitFor(() => {
            expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('Dry run')
            expect(document.querySelector('.video-settings-info')?.textContent).toContain('Mode : Dry run')
        })
        expect(document.querySelector('.basic-replay-settings-drawer')).not.toBeNull()
        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('Dry run · 15 FPS')
        expect(document.querySelector('.basic-replay-settings-summary [data-icon="bolt"]')?.getAttribute('data-variant')).toBe('regular')
        expect(screen.getByRole('button', {name: 'Enable record'})).not.toBeNull()
        expect(document.querySelector('[role="group"][aria-label="Quality"]')).toBeNull()
        expect(screen.queryByTestId('preset-popup-content')).toBeNull()
        expect(screen.getAllByText('Dry run')).not.toHaveLength(0)
        const settingsDrawer = document.querySelector('.basic-replay-settings-drawer')
        expect(settingsDrawer).not.toBeNull()
        expect(within(settingsDrawer).queryByRole('button', {name: 'Dry run'})).toBeNull()
        expect(within(settingsDrawer).queryByRole('checkbox', {name: 'Dry Run'})).toBeNull()
    })

    it('configures an optional Basic Replay end focus and persists its 1-to-5-second duration', async () => {
        vi.useFakeTimers()
        globalThis.lgs.stores.replay.basicPreparationActive = true
        __.ui.replay.refresh = vi.fn()
        const persistToDatabase = vi.fn()
        globalThis.lgs.theJourney.replay = {basic: {}}
        globalThis.lgs.theJourney.persistToDatabase = persistToDatabase
        globalThis.lgs.stores.main = proxy({theJourney: globalThis.lgs.theJourney})
        render(<VideoRecordingSettingsToolbar/>)
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Replay settings'}))
            await Promise.resolve()
        })

        const focusSwitch = screen.getByRole('checkbox', {name: 'End Focus'})
        const durationInput = screen.getByRole('spinbutton', {name: 'End Focus duration in seconds'})
        const focusControls = durationInput.closest('.basic-replay-settings-row')
        expect(focusSwitch.checked).toBe(true)
        expect(durationInput.value).toBe('3')
        expect(durationInput.min).toBe('1')
        expect(durationInput.max).toBe('5')
        expect(durationInput.classList).toContain('lgs--short-input')
        expect(focusControls?.getAttribute('aria-label')).toBe('Duration')
        expect(screen.getByRole('spinbutton', {name: 'End Focus duration in seconds'})).toBe(durationInput)
        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('18s')

        await act(async () => fireEvent.input(durationInput, {target: {value: '5'}}))
        expect(globalThis.lgs.settings.ui.replay.basic.endFocus).toEqual({enabled: true, duration: 5})
        expect(globalThis.lgs.theJourney.replay.basic.endFocus).toEqual({enabled: true, duration: 5})
        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('20s')

        await act(async () => fireEvent.click(focusSwitch))
        expect(globalThis.lgs.settings.ui.replay.basic.endFocus.enabled).toBe(false)
        expect(globalThis.lgs.theJourney.replay.basic.endFocus.enabled).toBe(false)
        expect(screen.queryByRole('spinbutton', {name: 'End Focus duration in seconds'})).toBeNull()
        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('15s')
        expect(globalThis.__.ui.replay.refresh).toHaveBeenCalledWith({camera: false})

        await act(async () => fireEvent.click(focusSwitch))
        const restoredDurationInput = screen.getByRole('spinbutton', {name: 'End Focus duration in seconds'})
        expect(restoredDurationInput.value).toBe('5')
        expect(globalThis.lgs.settings.ui.replay.basic.endFocus.enabled).toBe(true)
        expect(globalThis.lgs.theJourney.replay.basic.endFocus.enabled).toBe(true)
        expect(document.querySelector('.basic-replay-settings-summary')?.textContent).toContain('20s')
        await act(async () => vi.advanceTimersByTime(250))
        expect(persistToDatabase).toHaveBeenCalledOnce()
    })

    it('starts Basic Replay Dry run without requiring the media recorder', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        globalThis.lgs.settings.ui.replay.basic.dryRun = true
        delete globalThis.__.mediaCapture
        render(<VideoRecordingSettingsToolbar/>)

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Dry run'}))
        })

        await vi.waitFor(() => expect(globalThis.lgs.stores.ui.video.preRecording).toBe(true))
        expect(globalThis.lgs.stores.ui.video.dryRun).toBe(true)
        expect(globalThis.lgs.stores.ui.video).toMatchObject({fps: 0, quality: 1})
        expect(prepareVideoCaptureUi).toHaveBeenCalledOnce()
    })

    it('keeps the Expert video summary in the timeline and routes settings to the Replay drawer', () => {
        globalThis.lgs.stores.replay.recordingSync = true
        render(<VideoRecordingSettingsToolbar mainTheme mode="actions" timelineSettings/>)

        const summary = document.querySelector('.basic-replay-settings-summary')
        expect(summary.querySelector('button')).toBeNull()
        expect(screen.getByText('16:9')).not.toBeNull()
        expect(screen.getByText('High · 30 FPS')).not.toBeNull()
        expect(document.querySelector('[data-tooltip-for="open-replay-settings-from-timeline"]')?.textContent).toBe('Replay Settings')
        expect(document.querySelector('.basic-replay-settings-summary__separator')).toBeNull()
        expect(document.querySelector('.basic-replay-settings-summary')?.nextElementSibling?.classList).toContain('video-recording-settings-separator')
        const replaySettingsButton = screen.getByRole('button', {name: 'Replay Settings'})
        expect(replaySettingsButton.hasAttribute('title')).toBe(false)
        expect(screen.getByRole('button', {name: 'Record'})).not.toBeNull()
        expect(document.querySelector('[data-tooltip-for="video-start-recording"]')?.textContent).toBe('Record')
        expect(document.querySelector('[data-tooltip-for="video-cancel-editing"]')?.textContent).toBe('Cancel')
        expect(screen.queryByText('15s')).toBeNull()
        expect(screen.queryByText('Duration')).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Replay Settings'}))
        expect(globalThis.__.ui.drawerManager.toggle).toHaveBeenCalledWith('replay-drawer')

        expect(screen.queryByRole('button', {name: 'Video Settings'})).toBeNull()
        expect(screen.queryByTestId('settings-popup')).toBeNull()
        expect(screen.queryByText('Duration')).toBeNull()
    })

    it('ignores a pending recording start after closing preparation', async () => {
        lgs.stores.replay.basicPreparationActive = true
        let finishRotation
        __.ui.cameraManager.stopRotate.mockImplementation(() => new Promise(resolve => { finishRotation = resolve }))
        render(<VideoRecordingSettingsToolbar/>)
        fireEvent.click(screen.getByRole('button', {name: 'Record'}))
        await vi.waitFor(() => expect(__.ui.cameraManager.stopRotate).toHaveBeenCalledOnce())
        await act(async () => {
            lgs.stores.replay.basicPreparationActive = false
            Object.assign(lgs.stores.ui.video, {editing: false, mediaHandoffRevision: 1})
            finishRotation()
        })
        expect(__.ui.replay.prepareReplayCamera).not.toHaveBeenCalled()
        expect(lgs.stores.ui.video.preRecording).toBe(false)
    })

    it('waits for map rotation to stop before preparing a recording', async () => {
        lgs.stores.replay.basicPreparationActive = true
        let finishRotation
        __.ui.cameraManager.stopRotate.mockImplementation(() => new Promise(resolve => { finishRotation = resolve }))
        render(<VideoRecordingSettingsToolbar/>)
        fireEvent.click(screen.getByRole('button', {name: 'Record'}))
        await vi.waitFor(() => expect(__.ui.cameraManager.stopRotate).toHaveBeenCalledOnce())
        expect(__.ui.replay.prepareReplayCamera).not.toHaveBeenCalled()
        expect(lgs.stores.ui.video.preRecording).toBe(false)
        finishRotation()
        await vi.waitFor(() => expect(lgs.stores.ui.video.preRecording).toBe(true))
    })

    it('stops map rotation before preparing and entering Basic pre-recording', async () => {
        globalThis.lgs.stores.replay.basicPreparationActive = true
        render(<VideoRecordingSettingsToolbar/>)

        expect(screen.getByRole('button', {name: 'Record'})).not.toBeNull()
        expect(screen.queryByRole('button', {name: 'Create Replay video'})).toBeNull()

        fireEvent.click(screen.getByRole('button', {name: 'Record'}))

        await vi.waitFor(() => expect(globalThis.lgs.stores.ui.video.preRecording).toBe(true))
        expect(globalThis.lgs.stores.ui.video.editing).toBe(false)
        expect(prepareVideoCaptureUi).toHaveBeenCalledTimes(1)
        expect(__.ui.cameraManager.stopRotate).toHaveBeenCalledOnce()
        expect(__.ui.cameraManager.stopRotate.mock.invocationCallOrder[0]).toBeLessThan(__.ui.replay.prepareReplayCamera.mock.invocationCallOrder[0])
        expect(globalThis.__.ui.replay.prepareReplayCamera).toHaveBeenCalledWith({
            journey: globalThis.lgs.theJourney,
        })
    })

    it('exposes the same video launch action during the Expert timeline', async () => {
        globalThis.lgs.stores.replay.recordingSync = true
        render(<VideoRecordingSettingsToolbar mode="actions" timelineSettings/>)

        fireEvent.click(screen.getByRole('button', {name: 'Record'}))

        await vi.waitFor(() => expect(globalThis.lgs.stores.ui.video.preRecording).toBe(true))
        expect(prepareVideoCaptureUi).toHaveBeenCalledTimes(1)
    })

    it('disables video recording while linked interactive Replay is active or paused', async () => {
        globalThis.lgs.stores.replay.recordingSync = true
        globalThis.lgs.stores.replay.active = true
        globalThis.lgs.stores.replay.paused = true
        render(<VideoRecordingSettingsToolbar mode="actions" timelineSettings/>)

        const recordButton = screen.getByRole('button', {name: 'Record'})
        expect(recordButton.disabled).toBe(true)
        fireEvent.click(recordButton)
        expect(globalThis.__.ui.replay.prepareReplayCamera).not.toHaveBeenCalled()
        expect(prepareVideoCaptureUi).not.toHaveBeenCalled()
        expect(globalThis.lgs.stores.ui.video.preRecording).toBe(false)

        act(() => {
            globalThis.lgs.stores.replay.active = false
            globalThis.lgs.stores.replay.paused = false
        })
        await vi.waitFor(() => expect(recordButton.disabled).toBe(false))
    })

    it('waits for crop persistence before cancelling video setup', async () => {
        let resolveCropSync = null
        globalThis.__.ui.widgetManager.syncCropDimensionsFromElement = vi.fn(() => new Promise(resolve => {
            resolveCropSync = resolve
        }))
        render(<VideoRecordingSettingsToolbar/>)

        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}))
        expect(cancelVideoEditing).not.toHaveBeenCalled()

        resolveCropSync()
        await vi.waitFor(() => expect(cancelVideoEditing).toHaveBeenCalledTimes(1))
    })

    it('hides the HUD while video finalization is active', () => {
        globalThis.lgs.stores.ui.video.finalizing = true
        render(<VideoRecordingSettingsToolbar/>)

        expect(screen.queryByRole('toolbar', {name: 'Video recording settings'})).toBeNull()
        expect(prepareVideoEditingUi).not.toHaveBeenCalled()
    })
})
