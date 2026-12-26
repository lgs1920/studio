/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: journey-settings-focus.test.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-08-19
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import { JourneySettings } from '@Editor/journey/JourneySettings'
import { Utils } from '@Editor/Utils'
import { DRAWING_FROM_UI, NO_FOCUS, UPDATE_JOURNEY_SILENTLY } from '@Core/constants'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from 'valtio'

const trackDataMock = vi.hoisted(() => vi.fn())
const elevationProfileMock = vi.hoisted(() => vi.fn())

vi.mock('@Components/MainUI/LGSScrollbars', () => ({LGSScrollbars: ({children}) => <div>{children}</div>}))
vi.mock('@Components/MainUI/MapPOI/MapPOIEditListActions', () => ({MapPOIEditListActions: () => null}))
vi.mock('@Components/MainUI/MapPOI/MapPOIList', () => ({MapPOIList: () => null}))
vi.mock('@Components/Modals/ConfirmUI', () => ({useConfirm: () => [() => null, vi.fn(async () => false)]}))
vi.mock('@Components/LGSPopup', () => ({LGSPopup: () => null}))
vi.mock('@Components/ToggleStateIcon', () => ({
    ToggleStateIcon: ({id, 'aria-label': ariaLabel}) => <button type="button" id={id} aria-label={ariaLabel}/>,
}))
vi.mock('@Core/Elevation/ElevationServer', () => {
    class ElevationServer {}

    ElevationServer.CLEAR = 'clear'
    ElevationServer.FILE_CONTENT = 'file-content'
    ElevationServer.NONE = 'none'
    ElevationServer.FAKE_SERVERS = new Map([
        [ElevationServer.CLEAR, {label: 'Clear'}],
        [ElevationServer.FILE_CONTENT, {label: 'File'}],
        [ElevationServer.NONE, {label: 'None'}],
    ])
    ElevationServer.SERVERS = new Map()
    ElevationServer.getServer = () => ({label: 'Server'})

    return {ElevationServer}
})
vi.mock('@Core/Journey', () => ({
    Journey: {
        activityProfiles: () => [],
        defaultActivity: () => 'hiking',
    },
}))
vi.mock('@Core/ui/Export', () => ({Export: {toFile: vi.fn()}}))
vi.mock('@Editor/journey/RemoveJourney', () => ({RemoveJourney: () => null}))
vi.mock('@Editor/groups/JourneyGroupsInfo', () => ({JourneyGroupsInfo: () => null}))
vi.mock('@Editor/track/TrackData', () => ({
    TrackData: props => {
        trackDataMock(props)
        return null
    },
}))
vi.mock('@Editor/track/TrackPoints', () => ({TrackPoints: () => null}))
vi.mock('@Editor/track/TrackSettings', () => ({TrackSettings: () => null}))
vi.mock('@Editor/track/TrackStyleSettings', () => ({TrackStyleSettings: () => null}))
vi.mock('@Editor/Utils', () => ({
    Utils: {
        renderJourneySettings: vi.fn(),
        updateJourney: vi.fn(async () => undefined),
    },
}))
vi.mock('@Utils/cesium/TrackUtils', () => ({TrackUtils: {
    updatePOIsVisibility: vi.fn(),
}}))
vi.mock('@Utils/cesium/elevationCoordinateUtils', () => ({
    applyElevationCoordinatesToFeature: vi.fn(),
    flattenFeatureGeometryCoordinates: vi.fn(() => []),
    prepareJourneyElevationCoordinates: vi.fn(),
}))
vi.mock('@Utils/JourneyGpxUtils', () => ({
    exportJourneyToGeoJSON: vi.fn(),
    exportJourneyToGPX: vi.fn(),
    getExportableJourneyPOIs: vi.fn(() => []),
    getJourneyExportBaseName: vi.fn(() => 'journey'),
    JOURNEY_EXPORT_FORMAT_LABELS: {gpx: 'gpx', geojson: 'geojson', pdf: 'pdf', html: 'html'},
    JOURNEY_EXPORT_FORMATS: {GPX: 'gpx', GEOJSON: 'geojson', PDF: 'pdf', HTML: 'html'},
    JOURNEY_EXPORT_MIME_TYPES: {gpx: 'application/gpx+xml', geojson: 'application/json', pdf: 'application/pdf', html: 'text/html'},
    normalizeJourneyExportBaseName: vi.fn(value => value),
    normalizeJourneyExportFileName: vi.fn(() => 'journey.gpx'),
}))
vi.mock('@Utils/ExportAsReport', () => ({
    exportJourneyToHTMLZip: vi.fn(),
    exportJourneyToPDF: vi.fn(),
}))
vi.mock('@Utils/UIToast', () => ({UIToast: {error: vi.fn(), notify: vi.fn(), success: vi.fn()}}))
vi.mock('@Utils/TextUtils', () => ({decodeHTMLEntities: value => value}))
vi.mock('@Components/MainUI/ElevationProfile', () => ({
    ElevationProfile: props => {
        elevationProfileMock(props)
        return null
    },
}))
vi.mock('@Editor/journey/JourneyData', () => ({JourneyData: () => null}))
vi.mock('@awesome.me/webawesome/dist/react', () => {
    const Container = ({children, ...props}) => <div {...props}>{children}</div>
    const Button = ({children, ...props}) => <button type="button" {...props}>{children}</button>
    const Icon = ({name, animation, ...props}) => <span data-animation={animation} data-icon={name} {...props}/>
    const Divider = () => <hr role="separator"/>
    const ProgressBar = ({children, label, value, ...props}) => (
        <div role="progressbar" aria-label={label} aria-valuenow={value} {...props}>{children}</div>
    )
    const Switch = ({checked, disabled, onChange, children, ...props}) => (
        <label data-width-auto={props['width-auto'] === true ? 'true' : 'false'}>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange}/>
            {children}
        </label>
    )
    const NumberInput = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )
    const Slider = ({label, value, onChange, min, max, step}) => (
        <label>
            {label}
            <input type="range" aria-label={label} value={value} min={min} max={max} step={step} onChange={onChange}/>
        </label>
    )

    return {
        WaButton: Button,
        WaCard: Container,
        WaDetails: Container,
        WaDivider: Divider,
        WaIcon: Icon,
        WaInput: Container,
        WaNumberInput: NumberInput,
        WaOption: Container,
        WaProgressBar: ProgressBar,
        WaSelect: Container,
        WaSlider: Slider,
        WaSwitch: Switch,
        WaTab: Container,
        WaTabGroup: Container,
        WaTabPanel: Container,
        WaTextarea: Container,
        WaTooltip: () => null,
    }
})

describe('JourneySettings focus control', () => {
    beforeEach(() => {
        trackDataMock.mockReset()
        elevationProfileMock.mockReset()
        const journey = {
            fixPathEnabled: false,
            fixPathCorrectionData: null,
            activity:       'hiking',
            description:    '',
            elevationServer: 'none',
            hasElevation:   false,
            POIsVisible:    true,
            pois:           new Map(),
            slug:           'journey-1',
            title:          'Journey 1',
            tracks:         new Map([['track-1', {}]]),
            visible:        true,
        }
        const journeyEditor = proxy({
            activeTab: null,
            isProcessing: false,
            journey,
            showPOIsFilter: false,
        })

        globalThis.__ = {
            tools: {
                debounce: callback => callback,
            },
            ui: {
                cameraManager: {
                    stopRotate: vi.fn(async () => {
                        globalThis.lgs.stores.ui.mainUI.rotate.running = false
                    }),
                },
                drawerManager: {
                    tabActive: () => true,
                },
                geocoder: null,
                profiler: {
                    draw: vi.fn(),
                    updateTitle: vi.fn(),
                },
            },
        }
        globalThis.lgs = {
            getJourneyBySlug: vi.fn(() => globalThis.lgs.theJourney),
            settings: {
                journey: {
                    hideOtherJourneys: false,
                },
                ui: {
                    camera: proxy({
                        start: proxy({
                            rotate: proxy({journey: true}),
                        }),
                    }),
                },
            },
            stores: {
                journeyEditor,
                ui: proxy({
                    drawers: {
                        open: 'journey-editor-drawer',
                    },
                    mainUI: {
                        removeJourneyDialog: {
                            active: {
                                set: vi.fn(),
                            },
                        },
                        rotate: {
                            running: true,
                            target: {
                                instanceOf: () => true,
                            },
                        },
                    },
                }),
            },
            theJourney: {
                element: 'journey',
                focus: vi.fn(async () => undefined),
                slug: 'journey-1',
                updateVisibility: vi.fn(),
            },
        }
        Utils.updateJourney.mockReset()
    })

    afterEach(() => {
        cleanup()
        globalThis.__ = undefined
        globalThis.lgs = undefined
    })

    it('suppresses Profile and Data widget controls in the Track Editor', () => {
        const {container} = render(<JourneySettings/>)

        expect(elevationProfileMock).toHaveBeenCalledWith(expect.objectContaining({showWidgetControls: false}))
        expect(trackDataMock).toHaveBeenCalledWith(expect.objectContaining({
            compactAfterProfile: true,
            showWidgetControls:   false,
        }))
        expect(screen.getByText('Style', {exact: true})).toBeTruthy()
        expect(screen.getByText('Details', {exact: true})).toBeTruthy()
        expect(screen.getByRole('checkbox', {name: /Apply path corrections/}).checked).toBe(false)
        expect(screen.getByRole('checkbox', {name: /Apply path corrections/}).disabled).toBe(true)
        expect(screen.getByRole('button', {name: /Fix Path/})).toBeTruthy()
        expect(container.querySelector('.lgs--journey-fix-path-setting')).toBeTruthy()
        expect(container.querySelector('.lgs--journey-activity-select')).toBeTruthy()
        expect(container.querySelector('.lgs--journey-details-card')).toBeTruthy()
        expect(container.querySelector('.lgs--details-hoverable [data-icon="drone"]')).toBeTruthy()
        expect(container.querySelector('.lgs--journey-edit-details .lgs--journey-details-card')).toBeNull()
    })

    it('keeps global weather controls out of the Journey editor', () => {
        const {container} = render(<JourneySettings/>)
        const stylePanel = container.querySelector('[name="tab-edit"]')

        expect(container.querySelector('[panel="tab-environment"]')).toBeNull()
        expect(screen.queryByRole('checkbox', {name: /Enable snow/})).toBeNull()
        expect(screen.queryByRole('checkbox', {name: /Enable fog/})).toBeNull()
        expect(stylePanel.querySelector('.lgs--journey-track-style-card')).toBeTruthy()
    })

    it('places the Journey action menu beside Hide other journeys in the 50 percent toolbar row', () => {
        const onToggleHideOtherJourneys = vi.fn()
        const {container} = render(
            <JourneySettings hideOtherJourneys onToggleHideOtherJourneys={onToggleHideOtherJourneys}/>,
        )
        const row = container.querySelector('.lgs--journey-toolbar-row')

        expect(row.children).toHaveLength(2)
        expect(row.children[0].querySelector('input').checked).toBe(true)
        expect(row.children[1].classList.contains('lgs--journey-toolbar-actions')).toBe(true)
        expect(row.querySelector('#rotation-in-settings')).toBeTruthy()
        expect(row.querySelector('#journey-visibility-in-settings')).toBeTruthy()
        expect(row.querySelector('#export-journey-in-settings')).toBeTruthy()
        expect(container.querySelector('.lgs--tabs-right-menu')).toBeNull()

        fireEvent.click(screen.getByRole('checkbox', {name: 'Hide other journeys'}))
        expect(onToggleHideOtherJourneys).toHaveBeenCalledOnce()
    })

    it('opens the interactive editor from the Fix Path action', () => {
        render(<JourneySettings/>)

        fireEvent.click(screen.getByRole('button', {name: /Fix Path/}))

        expect(globalThis.lgs.stores.journeyEditor.fixPathEditorOpen).toBe(true)
    })

    it('persists the global correction switch and redraws the Journey', async () => {
        const redraw = vi.fn(async () => {})
        const updated = {draw: redraw, tracks: new Map()}
        const journey = globalThis.lgs.stores.journeyEditor.journey
        journey.fixPathCorrectionData = {revision: 1, tracks: {'track-1': [{id: 'correction-a'}]}}
        Utils.updateJourney.mockResolvedValue(updated)
        render(<JourneySettings/>)

        const toggle = screen.getByRole('checkbox', {name: /Apply path corrections/})
        expect(toggle.checked).toBe(false)
        expect(toggle.disabled).toBe(false)
        fireEvent.click(toggle)

        await waitFor(() => expect(Utils.updateJourney).toHaveBeenCalledWith(UPDATE_JOURNEY_SILENTLY, {focus: false}))
        await waitFor(() => expect(redraw).toHaveBeenCalledWith({
            action: DRAWING_FROM_UI,
            mode: NO_FOCUS,
        }))
        expect(journey.fixPathEnabled).toBe(true)
        expect(globalThis.lgs.theJourney.fixPathEnabled).toBe(true)
    })

    it('restores the previous correction switch when persistence fails', async () => {
        const journey = globalThis.lgs.stores.journeyEditor.journey
        journey.fixPathCorrectionData = {revision: 1, tracks: {'track-1': [{id: 'correction-a'}]}}
        Utils.updateJourney.mockRejectedValue(new Error('database unavailable'))
        render(<JourneySettings/>)

        const toggle = screen.getByRole('checkbox', {name: /Apply path corrections/})
        fireEvent.click(toggle)

        await waitFor(() => expect(Utils.updateJourney).toHaveBeenCalledWith(UPDATE_JOURNEY_SILENTLY, {focus: false}))
        await waitFor(() => expect(toggle.checked).toBe(false))
        expect(journey.fixPathEnabled).toBe(false)
        expect(globalThis.lgs.theJourney.fixPathEnabled).toBe(false)
    })

    it('stops the running orbit and focuses the journey without relaunching rotation', async () => {
        render(<JourneySettings/>)

        expect(document.querySelector('#rotation-in-settings')).toBeTruthy()
        expect(document.querySelector('#rotation-in-settings [data-icon="arrows-rotate"][data-animation="spin"]')).toBeTruthy()
        expect(document.querySelector('#auto-rotate-in-settings')).toBeTruthy()
        fireEvent.click(document.querySelector('#auto-rotate-in-settings'))

        await waitFor(() => expect(globalThis.__.ui.cameraManager.stopRotate).toHaveBeenCalled())
        await waitFor(() => expect(globalThis.lgs.theJourney.focus).toHaveBeenCalledWith({
            resetCamera: true,
            rotate:      false,
        }))
    })

    it('stops the running orbit from the rotation control without relaunching it', async () => {
        render(<JourneySettings/>)

        fireEvent.click(document.querySelector('#rotation-in-settings'))

        await waitFor(() => expect(globalThis.__.ui.cameraManager.stopRotate).toHaveBeenCalled())
        expect(globalThis.lgs.theJourney.focus).not.toHaveBeenCalled()
        expect(globalThis.lgs.stores.ui.mainUI.rotate.running).toBe(false)
    })

    it('focuses without starting an orbit when the focus control is clicked while idle', async () => {
        globalThis.lgs.stores.ui.mainUI.rotate.running = false
        render(<JourneySettings/>)

        fireEvent.click(document.querySelector('#auto-rotate-in-settings'))

        await waitFor(() => expect(globalThis.lgs.theJourney.focus).toHaveBeenCalledWith({
            resetCamera: true,
            rotate:      false,
        }))
    })
})
