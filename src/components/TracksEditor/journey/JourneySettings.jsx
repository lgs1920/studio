/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneySettings.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2024-04-17
 * Last modified: 2026-12-26
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    LGSScrollbars,
}                                     from '@Components/MainUI/LGSScrollbars'
import {
    MapPOIEditListActions,
}                                     from '@Components/MainUI/MapPOI/MapPOIEditListActions'
import {
    MapPOIList,
}                                     from '@Components/MainUI/MapPOI/MapPOIList'
import {
    useConfirm,
}                                     from '@Components/Modals/ConfirmUI'
import { LGSPopup }                   from '@Components/LGSPopup'
import {
    ToggleStateIcon,
}                                     from '@Components/ToggleStateIcon'
import {
    CURRENT_JOURNEY, DRAWING_FROM_UI, EDIT_JOURNEY_ICON, JOURNEY_EDITOR_DRAWER, NO_FOCUS, ORIGIN_STORE, REMOVE_JOURNEY_IN_EDIT,
    SIMULATE_ALTITUDE,
    UPDATE_JOURNEY_SILENTLY,
} from '@Core/constants'
import {
    ElevationServer,
}                                     from '@Core/Elevation/ElevationServer'
import { Journey }                    from '@Core/Journey'
import { Export }                     from '@Core/ui/Export'
import { UI_ACTIONS, UI_ICONS, UI_LABELS } from '@Core/ui/metadata/uiActionCatalog'
import {
    RemoveJourney,
}                                     from '@Editor/journey/RemoveJourney'
import { JourneyGroupsInfo }          from '@Editor/groups/JourneyGroupsInfo'
import {
    TrackData,
}                                     from '@Editor/track/TrackData'
import {
    TrackPoints,
}                                     from '@Editor/track/TrackPoints'
import { TrackSettings }              from '@Editor/track/TrackSettings'
import {
    TrackStyleSettings,
}                                     from '@Editor/track/TrackStyleSettings'
import { Utils }                      from '@Editor/Utils'
import { TrackUtils }                 from '@Utils/cesium/TrackUtils'
import { applyFixPathCorrections }    from '@Utils/cesium/fixPathCorrections'
import {
    defaultBasicReplaySettings,
    normalizeBasicReplaySettings,
}                                     from '@Core/ui/replay/ReplayUserModes'
import {getBasicReplaySettings, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'
import {
    applyElevationCoordinatesToFeature, flattenFeatureGeometryCoordinates, prepareJourneyElevationCoordinates,
}                                     from '@Utils/cesium/elevationCoordinateUtils'
import {
    exportJourneyToGeoJSON, exportJourneyToGPX, getExportableJourneyPOIs, getJourneyExportBaseName,
    JOURNEY_EXPORT_FORMAT_LABELS, JOURNEY_EXPORT_FORMATS, JOURNEY_EXPORT_MIME_TYPES,
    normalizeJourneyExportBaseName, normalizeJourneyExportFileName,
}                                     from '@Utils/JourneyGpxUtils'
import {
    exportJourneyToHTMLZip, exportJourneyToPDF,
}                                     from '@Utils/ExportAsReport'
import {
    UIToast,
}                                     from '@Utils/UIToast'
import { useProxyValue }               from '@Utils/ValtioUtils'
import { getGlobalHideOtherJourneys, refreshJourneyVisibility } from '@Core/ui/JourneyVisibility'
import { decodeHTMLEntities }         from '@Utils/TextUtils'
import {
    WaButton, WaCard, WaDetails, WaIcon, WaInput, WaOption, WaSelect, WaSwitch, WaTab, WaTabGroup, WaTabPanel,
    WaTextarea, WaTooltip,
}                                     from '@awesome.me/webawesome/dist/react'
import { useEffect, useRef, useState } from 'react'
import { sprintf }                    from 'sprintf-js'
import { useSnapshot }                from 'valtio'
import {
    ElevationProfile,
}                                     from '../../MainUI/ElevationProfile'
import { JourneyData }                from './JourneyData'
import { FixPathEditorButton }         from '../../MainUI/FixPathEditorButton'

const PANELS = {
    DATA:   'tab-data',
    EDIT:   'tab-edit',
    POINTS: 'tab-points',
    POIS:   'tab-pois',
}

const {DATA, EDIT, POINTS, POIS} = PANELS

const EXPORT_DIALOG_FORMATS = {
    FILE: [
        {value: JOURNEY_EXPORT_FORMATS.GPX, label: 'gpx'},
        {value: JOURNEY_EXPORT_FORMATS.GEOJSON, label: 'geojson'},
    ],
    REPORT: [
        {value: JOURNEY_EXPORT_FORMATS.PDF, label: 'pdf'},
        {value: JOURNEY_EXPORT_FORMATS.HTML, label: 'html'},
    ],
}

/** Build an export-only Journey copy with saved path corrections applied to its tracks. */
const journeyWithAppliedPathCorrections = journey => {
    const correctionsByTrack = journey?.fixPathCorrectionData?.tracks
    if (!journey?.tracks || !correctionsByTrack) return journey

    let changed = false
    const tracks = new Map(Array.from(journey.tracks, ([slug, track]) => {
        const corrections = correctionsByTrack[track?.slug ?? slug]
        if (!Array.isArray(corrections) || corrections.length === 0 || !track?.content) {
            return [slug, track]
        }

        const result = applyFixPathCorrections(track.content, corrections)
        if (!result.changed) return [slug, track]
        changed = true
        return [slug, {...track, content: result.content}]
    }))

    return changed ? Object.assign({}, journey, {tracks}) : journey
}

const REPORT_EXPORT_STAGES = {
    SNAPSHOTS: 'snapshots',
    WRITING:   'writing',
}

const REPORT_EXPORT_STAGE_ICONS = {
    [REPORT_EXPORT_STAGES.SNAPSHOTS]: {
        name:      'camera',
        animation: 'report-fade',
    },
    [REPORT_EXPORT_STAGES.WRITING]: {
        name:      'pencil',
        animation: 'beat-fade',
    },
}

const journeyEditorStore = () => lgs.stores.journeyEditor

const setJourneyEditorElevationServer = (value) => {
    journeyEditorStore().journey.elevationServer = value
}

const setJourneyEditorProcessing = (value) => {
    journeyEditorStore().isProcessing = value
}

const setJourneyEditorActivity = (activity) => {
    const editor = journeyEditorStore()
    editor.journey.activity = activity
    editor.journey.activitySettings = Journey.activityProfile(activity)
}

const setJourneyEditorJourneyVisible = (value) => {
    journeyEditorStore().journey.visible = value
}

const setJourneyEditorPOIsVisible = (value) => {
    journeyEditorStore().journey.POIsVisible = value
}

const setJourneyEditorTabState = (tabName, eventType = 'wa-tab-show') => {
    const editor = journeyEditorStore()
    editor.activeTab = tabName
    editor.showPOIsFilter = tabName === POIS && eventType === 'wa-tab-show'
}

const initializeJourneyEditorTab = (tabName) => {
    const editor = journeyEditorStore()
    if (!editor.activeTab) {
        editor.activeTab = tabName
    }
}

const ReportExportAnimation = ({animation}) => {
    const stage = typeof animation === 'string' ? animation : animation?.stage
    const icon = REPORT_EXPORT_STAGE_ICONS[stage]
    if (!icon) {
        return null
    }

    return (
        <div className={`journey-report-export-animation is-${stage}`} aria-hidden="true">
            <WaIcon key={animation?.id ?? stage} name={icon.name} variant="light" animation={icon.animation}/>
        </div>
    )
}

/**
 * Main journey settings component
 */
export const JourneySettings = ({hideOtherJourneys = false, onToggleHideOtherJourneys}) => {
    // Proxies
    const $journeyEditor = lgs.stores.journeyEditor
    const $uiRotate = lgs.stores.ui.mainUI.rotate
    const $drawers = lgs.stores.ui.drawers

    // Read only the small editor state needed to rerender this panel. A full snapshot
    // would clone the journey geometry and metrics before the drawer can appear.
    const journeyRevision = useProxyValue($journeyEditor, editor => {
        const journey = editor?.journey

        return [
            editor?.activeTab ?? '',
            editor?.isProcessing === true,
            journey?.slug ?? '',
            journey?.title ?? '',
            journey?.description ?? '',
            journey?.activity ?? '',
            journey?.elevationServer ?? '',
            journey?.visible !== false,
            journey?.POIsVisible !== false,
            journey?.fixPathEnabled === true,
            journey?.fixPathCorrectionData?.revision ?? 0,
            journey?.tracks?.size ?? 0,
            journey?.pois?.size ?? 0,
            JSON.stringify(getBasicReplaySettings(journey?.replay) ?? null),
        ].join('|')
    }, '')
    void journeyRevision
    const journey = $journeyEditor.journey
    const {running, target} = useSnapshot($uiRotate)
    const {open} = useSnapshot($drawers)
    const journeySlug = journey?.slug ?? null
    const basicReplay = normalizeBasicReplaySettings(getBasicReplaySettings(journey?.replay))

    const _title = useRef(null)
    const _description = useRef(null)
    const _manualRotate = useRef(null)
    const _tabGroup = useRef(null)
    const _elevationRequestId = useRef(0)
    const _exportFormat = useRef(JOURNEY_EXPORT_FORMATS.GPX)
    const _exportFileName = useRef('')
    const _applyPathCorrectionsToExport = useRef(true)

    const [exportFormat, setExportFormatState] = useState(JOURNEY_EXPORT_FORMATS.GPX)
    const [exportFileName, setExportFileNameState] = useState('')
    const [applyPathCorrectionsToExport, setApplyPathCorrectionsToExport] = useState(true)
    const [exportChoiceOpen, setExportChoiceOpen] = useState(false)
    const [reportExportAnimation, setReportExportAnimation] = useState(null)

    const serverList = (() => {
        const list = []
        if (journey?.hasElevation === false) {
            list.push(ElevationServer.FAKE_SERVERS.get(journey?.elevationServer === ElevationServer.NONE ? ElevationServer.NONE : ElevationServer.CLEAR))
        }
        else {
            list.push(
                ElevationServer.FAKE_SERVERS.get(ElevationServer.CLEAR),
                ElevationServer.FAKE_SERVERS.get(ElevationServer.FILE_CONTENT),
            )
        }
        return list.concat(Array.from(ElevationServer.SERVERS.values()))
    })()

    const activityList = Journey.activityProfiles()

    /**
     * Coordinates preparation logic
     */
    const prepareCoordinates = (journeyData, originData) => prepareJourneyElevationCoordinates(journeyData.geoJson, originData)

    /**
     * Update Journey logic after elevation fetch
     */
    const updateJourneyWithElevation = async (coordinates, journeyData) => {
        const updated = Journey.deserialize({object: Journey.unproxify(journeyData)})
        let counter = 0
        updated.geoJson.features.forEach((feature, index, features) => {
            const len = flattenFeatureGeometryCoordinates(feature.geometry).length
            const chunk = coordinates.slice(counter, counter + len)
            counter += len

            applyElevationCoordinatesToFeature(features[index], chunk)
        })

        updated.getTracksFromGeoJson(true)
        await updated.getPOIsFromGeoJson()
        await updated.extractMetrics()
        updated.addToContext()
        await updated.persistToDatabase()
        await Utils.updateJourney(SIMULATE_ALTITUDE)
        Utils.updateJourneyEditor(updated.slug, {})
        __.ui.profiler.draw()
    }

    /**
     * Elevation computation handler
     */
    const computeElevation = async (event) => {
        const newServer = event?.detail?.value ?? event?.target?.value
        const previousServer = journey.elevationServer

        if (!newServer || newServer === previousServer) {
            return
        }

        const requestId = ++_elevationRequestId.current
        setJourneyEditorElevationServer(newServer)
        setJourneyEditorProcessing(newServer !== ElevationServer.NONE)
        const server = new ElevationServer(newServer)

        try {
            const originData = JSON.parse(await lgs.db.lgs1920.get(journey.slug, ORIGIN_STORE))
            const {coordinates, origins} = prepareCoordinates(lgs.theJourney, originData)

            const results = await server.getElevation(coordinates, origins)
            if (requestId !== _elevationRequestId.current) {
                return
            }

            if (results.errors) {
                throw results.errors
            }

            await updateJourneyWithElevation(results.coordinates, lgs.theJourney)
            if (requestId !== _elevationRequestId.current) {
                return
            }
            setJourneyEditorElevationServer(newServer)

            UIToast.success({
                                caption: 'Elevation data modified',
                                text:    `Source: ${ElevationServer.getServer(newServer).label}`,
                            })
        }
        catch (error) {
            if (requestId === _elevationRequestId.current) {
                setJourneyEditorElevationServer(previousServer)
                UIToast.error({
                                  caption: 'Calculation failed',
                                  text:    'Changes aborted.',
                                  errors:  error.errors ?? error,
                              })
            }
        }
        finally {
            if (requestId === _elevationRequestId.current) {
                setJourneyEditorProcessing(false)
            }
        }
    }

    const setTitle = __.tools.debounce(async (e) => {
        const val = e.target.value
        if (!val) {
            return
        }
        $journeyEditor.journey.title = $journeyEditor.journey.singleTitle(val)
        if (lgs.theJourney.hasOneTrack()) {
            const [slug, track] = lgs.theJourney.tracks.entries().next().value
            track.title = $journeyEditor.journey.title
            $journeyEditor.journey.tracks.set(slug, track)
            track.addToEditor()
            __.ui.profiler.updateTitle()
        }
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY)
        Utils.renderJourneysList()
    }, 300)

    const setDescription = __.tools.debounce(async (e) => {
        const val = decodeHTMLEntities(e.target.value)
        if (!val) {
            return
        }
        $journeyEditor.journey.description = val
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY)
    }, 300)

    const setActivity = async (event) => {
        const activity = event.target.value
        if (!activity || activity === $journeyEditor.journey.activity) {
            return
        }

        setJourneyEditorActivity(activity)
        const updated = await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY)
        updated.addToContext()
        const track = updated.tracks.get($journeyEditor.track?.slug) ?? Array.from(updated.tracks.values())[0]
        track?.addToContext()
        track?.addToEditor()
        Utils.renderJourneySettings()
        __.ui.profiler.draw()
    }

    /**
     * Persist one Basic Replay camera setting for the edited journey.
     *
     * @param {string} key - Camera setting name.
     * @param {number} value - New numeric value.
     * @returns {Promise<void>} Resolves after the journey update.
     */
    const setBasicReplayCamera = async (key, value) => {
        const replay = $journeyEditor.journey.replay ?? {}
        const basic = getBasicReplaySettings(replay)
        const savedCamera = basic?.camera ?? {}
        const current = normalizeBasicReplaySettings(basic)
        const hasStoredNumber = candidate => candidate !== null
            && candidate !== undefined
            && Number.isFinite(Number(candidate))
        const camera = {
            ...current.camera,
            [key]: value,
            altitudeMode: 'constant',
        }
        if (key !== 'altitude' && !hasStoredNumber(savedCamera.altitude ?? savedCamera.groundOffset)) {
            delete camera.altitude
        }
        if (key !== 'pitch' && !hasStoredNumber(savedCamera.pitch)) {
            delete camera.pitch
        }
        $journeyEditor.journey.replay = writeBasicReplaySettings(replay, {
            ...current,
            camera,
        })
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY, {focus: false})
    }

    /** Persist the Journey path-correction switch and refresh its metrics once. */
    const setFixPathEnabled = async event => {
        const enabled = event?.target?.checked === true
        if (!journey || journey.fixPathEnabled === enabled) {
            return
        }

        const previous = journey.fixPathEnabled === true
        journey.fixPathEnabled = enabled
        const contextualJourney = lgs.getJourneyBySlug?.(journeySlug)
        if (contextualJourney && contextualJourney !== journey) {
            contextualJourney.fixPathEnabled = enabled
        }

        let persisted = false
        try {
            const updated = await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY, {focus: false})
            persisted = true
            await (updated ?? contextualJourney ?? journey).draw?.({
                action: DRAWING_FROM_UI,
                mode:   NO_FOCUS,
            })
        }
        catch (error) {
            if (!persisted) {
                journey.fixPathEnabled = previous
                if (contextualJourney && contextualJourney !== journey) {
                    contextualJourney.fixPathEnabled = previous
                }
            }
            console.error('[JourneySettings] Failed to update Fix Path state:', error)
            UIToast.error({
                caption: 'Fix Path update failed',
                text:    'The Journey could not be updated with the selected correction state.',
                errors:  error,
            })
        }
    }

    /**
     * Restore product defaults for the edited journey's Basic Replay.
     *
     * @returns {Promise<void>} Resolves after the journey update.
     */
    const resetBasicReplay = async () => {
        $journeyEditor.journey.replay = writeBasicReplaySettings(
            $journeyEditor.journey.replay,
            defaultBasicReplaySettings(),
        )
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY, {focus: false})
    }

    const setJourneyVisibility = async (v) => {
        await stopRotate()
        setJourneyEditorJourneyVisible(v)
        lgs.theJourney.updateVisibility(v)
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY, {focus: false})
        if (getGlobalHideOtherJourneys()) {
            await refreshJourneyVisibility({
                hideOtherJourneys: true,
                currentJourney:    lgs.theJourney,
            })
        }
        Utils.renderJourneySettings()
    }

    const setAllPOIsVisibility = async (v) => {
        setJourneyEditorPOIsVisible(v)
        TrackUtils.updatePOIsVisibility(lgs.theJourney, v)
        await Utils.updateJourney(UPDATE_JOURNEY_SILENTLY, {focus: false})
        Utils.renderJourneySettings()
    }

    const stopRotate = async () => {
        if ($uiRotate.running) {
            await __.ui.cameraManager.stopRotate()
        }
    }

    const focusOnJourney = async ({rotate: shouldRotate = false} = {}) => {
        await stopRotate()
        await setJourneyVisibility(true)
        await lgs.theJourney.focus({
                                      resetCamera: true,
                                      rotate: shouldRotate,
                                  })
    }

    const maybeRotate = async () => {
        if (running) {
            await stopRotate()
            await focusOnJourney({rotate: false})
            return
        }
        await focusOnJourney({rotate: false})
    }

    const forceRotate = async () => {
        if ($uiRotate.running) {
            await stopRotate()
            return
        }

        await focusOnJourney({rotate: true})
    }

    const initTab = (e) => {
        const tabName = e.detail.name
        __.ui.drawerManager.tab = tabName
        setJourneyEditorTabState(tabName, e.type)
    }

    const setExportFormatValue = (format) => {
        _exportFormat.current = format
        setExportFormatState(format)
    }

    const setExportFileNameValue = (fileName) => {
        _exportFileName.current = fileName
        setExportFileNameState(fileName)
    }

    const resetExportDialog = (currentJourney, format = JOURNEY_EXPORT_FORMATS.GPX) => {
        setExportFormatValue(format)
        setExportFileNameValue(getJourneyExportBaseName(currentJourney))
        _applyPathCorrectionsToExport.current = true
        setApplyPathCorrectionsToExport(true)
    }

    const handlePathCorrectionsExportChange = event => {
        const checked = event.target.checked === true
        _applyPathCorrectionsToExport.current = checked
        setApplyPathCorrectionsToExport(checked)
    }

    const handleExportFileNameChange = (event) => {
        event.stopPropagation()
        setExportFileNameValue(event.target.value)
    }

    const handleExportFormatChange = (event) => {
        event.stopPropagation()
        const format = event.target.value || JOURNEY_EXPORT_FORMATS.GPX
        setExportFormatValue(format)
        setExportFileNameValue(normalizeJourneyExportBaseName(_exportFileName.current, lgs.theJourney))
    }

    const keepExportFormatPopoverInDialog = (event) => {
        event.stopPropagation()
    }

    const ExportJourneyMessage = ({formats = EXPORT_DIALOG_FORMATS.FILE, kind = 'file'} = {}) => {
        const poiCount = getExportableJourneyPOIs(lgs.theJourney).length
        const formatLabel = JOURNEY_EXPORT_FORMAT_LABELS[exportFormat] ?? JOURNEY_EXPORT_FORMAT_LABELS.gpx
        const itemLabel = kind === 'report' ? 'report' : 'file'
        return (
            <div className="journey-export-dialog-content">
                <p>{`Export ${formatLabel} ${itemLabel} with ${journey?.tracks?.size ?? 0} track(s) and ${poiCount} associated POI(s).`}</p>
                <div className="journey-export-controls">
                    <WaInput appearance="filled"
                        aria-label="Export file name"
                        className="journey-export-file-name"
                        value={exportFileName}
                        size="s"
                        onInput={handleExportFileNameChange}
                    />
                    <WaSelect appearance="filled"
                        aria-label="Export format"
                        className="journey-export-format"
                        value={exportFormat}
                        size="s"
                        onChange={handleExportFormatChange}
                        onWaShow={keepExportFormatPopoverInDialog}
                        onWaAfterShow={keepExportFormatPopoverInDialog}
                        onWaHide={keepExportFormatPopoverInDialog}
                        onWaAfterHide={keepExportFormatPopoverInDialog}
                    >
                        {formats.map(format => (
                            <WaOption key={format.value} value={format.value}>{format.label}</WaOption>
                        ))}
                    </WaSelect>
                </div>
                {kind === 'file' && (
                    <WaSwitch
                        size="xs"
                        label-at-start
                        checked={applyPathCorrectionsToExport}
                        onChange={handlePathCorrectionsExportChange}
                    >
                        {'Apply path corrections'}
                    </WaSwitch>
                )}
            </div>
        )
    }

    const ExportFileMessage = () => (
        <ExportJourneyMessage formats={EXPORT_DIALOG_FORMATS.FILE} kind="file"/>
    )

    const ExportReportMessage = () => (
        <ExportJourneyMessage formats={EXPORT_DIALOG_FORMATS.REPORT} kind="report"/>
    )

    const [ConfirmExportFileDialog, confirmExportFile] = useConfirm(
        `${'Export File'}&nbsp;<strong>${journey?.title}</strong> ?`,
        ExportFileMessage,
        {
            icon:            'route',
            text:            `Export ${JOURNEY_EXPORT_FORMAT_LABELS[exportFormat] ?? JOURNEY_EXPORT_FORMAT_LABELS.gpx}`,
            dialogClassName: 'journey-export-dialog',
        },
    )

    const [ConfirmExportReportDialog, confirmExportReport] = useConfirm(
        `${'Export Report'}&nbsp;<strong>${journey?.title}</strong> ?`,
        ExportReportMessage,
        {
            icon:            'file-lines',
            text:            `Export ${JOURNEY_EXPORT_FORMAT_LABELS[exportFormat] ?? JOURNEY_EXPORT_FORMAT_LABELS.pdf}`,
            dialogClassName: 'journey-export-dialog',
        },
    )

    const exportJourney = async (event) => {
        event?.stopPropagation()
        if (!lgs.theJourney) {
            return
        }
        setExportChoiceOpen(open => !open)
    }

    const notifyExportInProgress = () => {
        UIToast.notify({
                           caption: 'Export in progress',
                           text:    'It will take few seconds.',
                       }, 5000)
    }

    const waitForExportToastPaint = () => new Promise(resolve => {
        if (typeof requestAnimationFrame !== 'function') {
            setTimeout(resolve, 0)
            return
        }

        requestAnimationFrame(() => requestAnimationFrame(resolve))
    })

    const openExportFileDialog = async () => {
        const currentJourney = lgs.theJourney
        if (!currentJourney) {
            return
        }
        resetExportDialog(currentJourney)
        setExportChoiceOpen(false)

        const confirmed = await confirmExportFile()
        if (!confirmed) {
            return
        }

        try {
            notifyExportInProgress()
            await waitForExportToastPaint()
            const pois = getExportableJourneyPOIs(currentJourney)
            const format = _exportFormat.current
            const fileName = normalizeJourneyExportFileName(_exportFileName.current, format, currentJourney)
            const journeyToExport = _applyPathCorrectionsToExport.current
                ? journeyWithAppliedPathCorrections(currentJourney)
                : currentJourney
            const content = format === JOURNEY_EXPORT_FORMATS.GEOJSON
                            ? exportJourneyToGeoJSON(journeyToExport, {pois})
                            : exportJourneyToGPX(journeyToExport, {pois})
            await Export.toFile(content, fileName, JOURNEY_EXPORT_MIME_TYPES[format])

            UIToast.success({
                                caption: 'Export success',
                                text:    `${fileName}<br/>${pois.length} POI(s) exported.`,
                            })
        }
        catch (error) {
            UIToast.error({
                              caption: 'Export failed',
                              text:    'The journey export could not be generated.',
                              errors:  error,
                          })
        }
    }

    const openExportReportDialog = async () => {
        const currentJourney = lgs.theJourney
        if (!currentJourney) {
            return
        }
        resetExportDialog(currentJourney, JOURNEY_EXPORT_FORMATS.PDF)
        setExportChoiceOpen(false)

        const confirmed = await confirmExportReport()
        if (!confirmed) {
            return
        }

        const format = _exportFormat.current
        let reportExportActive = true
        const setCurrentReportExportStage = payload => {
            if (!reportExportActive) {
                return
            }

            const stage = typeof payload === 'string' ? payload : payload?.stage

            const animation = {
                stage,
                id:   typeof payload === 'object' && payload?.id ? payload.id : `${stage}-${Date.now()}`,
            }

            setReportExportAnimation(animation)
        }

        try {
            notifyExportInProgress()
            await waitForExportToastPaint()
            const fileName = normalizeJourneyExportFileName(_exportFileName.current, format, currentJourney)
            const reportOptions = {
                fileName,
                onReportStage: setCurrentReportExportStage,
            }
            const result = format === JOURNEY_EXPORT_FORMATS.HTML
                           ? await exportJourneyToHTMLZip(currentJourney, reportOptions)
                           : await exportJourneyToPDF(currentJourney, reportOptions)

            UIToast.success({
                                caption: 'Export success',
                                text:    `${fileName}<br/>${result.poiCount} POI(s) exported.`,
                            })
        }
        catch (error) {
            UIToast.error({
                              caption: 'Export failed',
                              text:    'The report could not be generated.',
                              errors:  error,
                          })
        }
        finally {
            reportExportActive = false
            setReportExportAnimation(null)
        }
    }

    useEffect(() => {
        if (!journeyEditorStore().activeTab) {
            initializeJourneyEditorTab(DATA)
            __.ui.drawerManager.tab = DATA
        }
        lgs.stores.ui.mainUI.removeJourneyDialog.active.set(REMOVE_JOURNEY_IN_EDIT, false)
        return () => lgs.stores.ui.mainUI.removeJourneyDialog.active.set(REMOVE_JOURNEY_IN_EDIT, false)
    }, [])

    const drawerIsOpen = open === JOURNEY_EDITOR_DRAWER
    const shouldRender = journey && drawerIsOpen
    const textVisibilityJourney = sprintf('%s %s', journey?.visible ? UI_ACTIONS.hide.label : UI_ACTIONS.show.label, UI_LABELS.journey)
    const textVisibilityPOIs = sprintf('%s %s', journey?.POIsVisible ? UI_ACTIONS.hide.label : UI_ACTIONS.show.label, UI_LABELS.pois)

    return (
        <>
            {drawerIsOpen && (
                <div id="journey-settings" key={journey?.slug ?? 'journey-empty'}>
                    <div className="lgs--journey-toolbar-row">
                        <WaSwitch
                            label-at-start
                            size="xs"
                            checked={hideOtherJourneys === true}
                            onChange={onToggleHideOtherJourneys}
                        >
                            {UI_ACTIONS.hideOtherJourneys.label}
                        </WaSwitch>
                        {journey && (
                            <div className="lgs--journey-toolbar-actions">
                                {journey.visible && (
                                    <>
                                        <div className="lgs--journey-toolbar-action">
                                            <WaTooltip placement="bottom" for="rotation-in-settings">
                                                {running && target?.instanceOf?.(CURRENT_JOURNEY)
                                                    ? UI_ACTIONS.stopOrbit.label
                                                    : UI_ACTIONS.startOrbit.label}
                                            </WaTooltip>
                                            <WaButton
                                                size="s"
                                                onClick={forceRotate}
                                                ref={_manualRotate}
                                                id="rotation-in-settings"
                                                aria-label={running && target?.instanceOf?.(CURRENT_JOURNEY)
                                                    ? UI_ACTIONS.stopOrbit.label
                                                    : UI_ACTIONS.startOrbit.label}
                                                variant="brand"
                                                appearance="plain"
                                            >
                                                <WaIcon {...(running && target?.instanceOf?.(CURRENT_JOURNEY)
                                                    ? UI_ACTIONS.stopOrbit.icon
                                                    : UI_ACTIONS.startOrbit.icon)}
                                                />
                                            </WaButton>
                                        </div>
                                        <div className="lgs--journey-toolbar-action">
                                            <WaTooltip placement="bottom" for="auto-rotate-in-settings">
                                                {UI_ACTIONS.focusJourney.label}
                                            </WaTooltip>
                                            <WaButton
                                                id="auto-rotate-in-settings"
                                                size="s"
                                                onClick={maybeRotate}
                                                aria-label={UI_ACTIONS.focusJourney.label}
                                                variant="brand"
                                                appearance="plain"
                                            >
                                                <WaIcon {...UI_ACTIONS.focusJourney.icon}/>
                                            </WaButton>
                                        </div>
                                    </>
                                )}
                                <div className="lgs--journey-toolbar-action">
                                    <WaTooltip placement="bottom" for="journey-visibility-in-settings">
                                        {textVisibilityJourney}
                                    </WaTooltip>
                                    <ToggleStateIcon
                                        id="journey-visibility-in-settings"
                                        aria-label={textVisibilityJourney}
                                        onChange={setJourneyVisibility}
                                        initial={journey.visible}
                                        icons={{shown: UI_ACTIONS.show.icon.name, hidden: UI_ACTIONS.hide.icon.name}}
                                    />
                                </div>
                                {journey.pois.size > 1 && (
                                    <div className="lgs--journey-toolbar-action">
                                        <WaTooltip for="pois-visibility-in-settings" placement="bottom">
                                            {textVisibilityPOIs}
                                        </WaTooltip>
                                        <ToggleStateIcon
                                            onChange={setAllPOIsVisibility}
                                            initial={journey.POIsVisible}
                                            id="pois-visibility-in-settings"
                                            aria-label={textVisibilityPOIs}
                                            icons={{
                                                shown: UI_ICONS.pointOfInterest.name,
                                                hidden: UI_ICONS.pointOfInterestHidden.name,
                                            }}
                                        />
                                    </div>
                                )}
                                <div className="lgs--journey-toolbar-action">
                                    <WaTooltip placement="bottom" for="export-journey-in-settings">
                                        {UI_ACTIONS.exportJourney.label}
                                    </WaTooltip>
                                    <WaButton
                                        onClick={exportJourney}
                                        id="export-journey-in-settings"
                                        size="s"
                                        appearance="plain"
                                        aria-label={UI_ACTIONS.exportJourney.label}
                                        variant="brand"
                                    >
                                        <WaIcon {...UI_ACTIONS.exportJourney.icon}/>
                                    </WaButton>
                                    <LGSPopup
                                        active={exportChoiceOpen}
                                        anchor="export-journey-in-settings"
                                        onRequestClose={() => setExportChoiceOpen(false)}
                                        placement="bottom-end"
                                        strategy="fixed"
                                        distance={lgs.gutter?.xs ?? 4}
                                        flip
                                        shift
                                    >
                                        <div className="journey-export-choice-content">
                                            <WaTooltip placement="bottom" for="export-journey-file-choice">
                                                {UI_ACTIONS.exportRoute.label}
                                            </WaTooltip>
                                            <WaButton
                                                id="export-journey-file-choice"
                                                className="journey-export-choice-button"
                                                variant="brand"
                                                appearance="plain"
                                                aria-label={UI_ACTIONS.exportRoute.label}
                                                onClick={openExportFileDialog}
                                            >
                                                <WaIcon slot="start" {...UI_ACTIONS.exportRoute.icon}/>
                                                <span>{UI_ACTIONS.exportRoute.label}</span>
                                            </WaButton>
                                            <WaTooltip placement="bottom" for="export-journey-report-choice">
                                                {UI_ACTIONS.createJourneyReport.label}
                                            </WaTooltip>
                                            <WaButton
                                                id="export-journey-report-choice"
                                                className="journey-export-choice-button"
                                                variant="brand"
                                                appearance="plain"
                                                aria-label={UI_ACTIONS.createJourneyReport.label}
                                                onClick={openExportReportDialog}
                                            >
                                                <WaIcon slot="start" {...UI_ACTIONS.createJourneyReport.icon}/>
                                                <span>{UI_ACTIONS.createJourneyReport.label}</span>
                                            </WaButton>
                                        </div>
                                    </LGSPopup>
                                    <RemoveJourney tooltip="left-start" name={REMOVE_JOURNEY_IN_EDIT}/>
                                </div>
                            </div>
                        )}
                    </div>
                    {shouldRender && (
                    <div className="settings-panel">
                        <WaTabGroup className="menu-panel" ref={_tabGroup} onWaTabShow={initTab} onWaTabHide={initTab}>
                            <WaTab slot="nav" panel={DATA} active={__.ui.drawerManager.tabActive(DATA)}>
                                <WaIcon name="rectangle-list" variant="regular"/> Data
                            </WaTab>
                            <WaTab slot="nav" panel={EDIT} active={__.ui.drawerManager.tabActive(EDIT)}>
                                <WaIcon name={EDIT_JOURNEY_ICON} variant="regular"/> Style
                            </WaTab>
                            <WaTab slot="nav" panel={POIS} active={__.ui.drawerManager.tabActive(POIS)}>
                                <WaIcon {...UI_ICONS.pointOfInterest}/> {UI_LABELS.pois}
                            </WaTab>

                            {/* Data Panel */}
                            <WaTabPanel name={DATA}>
                                <LGSScrollbars>
                                    <WaCard className="lgs--track-data" appearance="plain">
                                        <ElevationProfile
                                            default={journey.elevationServer}
                                            label={'Elevation Source:'}
                                            onChange={computeElevation}
                                            servers={serverList}
                                            showWidgetControls={false}
                                        />
                                        {journey.tracks.size === 1
                                            ? <TrackData compactAfterProfile showWidgetControls={false}/>
                                            : <JourneyData/>
                                        }
                                        <div className="lgs--journey-activity-section">
                                            <h3 className="track-data-title">
                                                <WaIcon name="user-tag" variant="regular"/>
                                                <span>Activity</span>
                                            </h3>
                                            <WaSelect appearance="filled"
                                                className="lgs--journey-activity-select"
                                                aria-label="Activity"
                                                value={journey.activity ?? Journey.defaultActivity()}
                                                onChange={setActivity}
                                            >
                                                {activityList.map(activity => (
                                                    <WaOption key={activity.id} value={activity.id}>
                                                        {activity.icon && <WaIcon slot="start" name={activity.icon} variant="regular"/>}
                                                        {activity.label}
                                                    </WaOption>
                                                ))}
                                            </WaSelect>
                                        </div>
                                        <div className="lgs--journey-fix-path-setting">
                                            <FixPathEditorButton
                                                id="journey-settings-fix-path-open"
                                                className="lgs--journey-fix-path-open"
                                                journey={journey}
                                                size="s"
                                                appearance="outlined"
                                            />
                                            <WaSwitch
                                                size="xs"
                                                label-at-start
                                                checked={journey.fixPathEnabled === true}
                                                disabled={!journey || !Object.values(journey.fixPathCorrectionData?.tracks ?? {})
                                                    .some(corrections => corrections.length > 0)}
                                                onChange={setFixPathEnabled}
                                            >
                                                {'Apply path corrections'}
                                            </WaSwitch>
                                        </div>
                                        <h3 className="track-data-title">
                                            <WaIcon name="pen-swirl" variant="regular"/>
                                            <span>Details</span>
                                        </h3>
                                        <WaCard className="lgs--journey-details-card" appearance="plain">
                                            <WaInput appearance="filled"
                                                label={journey.tracks.size === 1 ? 'Title' : 'Journey Title'}
                                                id={'journey-title-in-settings'}
                                                ref={_title}
                                                value={journey.title}
                                                onChange={setTitle}
                                            />

                                            <JourneyGroupsInfo journey={journey}/>

                                            <WaTextarea appearance="filled"
                                                label={journey.tracks.size === 1 ? 'Description' : 'Journey Description'}
                                                ref={_description}
                                                rows={3}
                                                value={decodeHTMLEntities(journey.description)}
                                                onChange={setDescription}
                                            />
                                        </WaCard>
                                        <TrackSettings/>
                                        <WaDetails className="lgs--details-hoverable" name="basic-replay-settings">
                                            <span slot="summary"><WaIcon {...UI_ICONS.drone} aria-hidden="true"/> Basic Replay</span>
                                            <p>Basic Replay uses these journey defaults before user defaults.</p>
                                            <WaInput
                                                appearance="filled"
                                                type="number"
                                                label="Camera angle"
                                                value={basicReplay.camera.cameraAngle}
                                                min={-180}
                                                max={180}
                                                onChange={event => setBasicReplayCamera('cameraAngle', Number(event.target.value))}
                                            />
                                            <WaInput
                                                appearance="filled"
                                                type="number"
                                                label="Pitch"
                                                value={basicReplay.camera.pitch}
                                                min={-89}
                                                max={-5}
                                                onChange={event => setBasicReplayCamera('pitch', Number(event.target.value))}
                                            />
                                            <WaInput
                                                appearance="filled"
                                                type="number"
                                                label="Fixed height"
                                                value={basicReplay.camera.altitude}
                                                min={10}
                                                onChange={event => setBasicReplayCamera('altitude', Number(event.target.value))}
                                            />
                                            <WaButton appearance="outlined" onClick={resetBasicReplay}>Reset Basic Replay</WaButton>
                                        </WaDetails>
                                    </WaCard>
                                </LGSScrollbars>
                            </WaTabPanel>

                            {/* Edit Panel */}
                            <WaTabPanel name={EDIT}>
                                <LGSScrollbars>
                                    <WaCard className="lgs--track-data lgs--journey-edit-card" appearance="plain">
                                        <div className="lgs--details-list lgs--journey-edit-details-list">
                                            <WaCard className="lgs--journey-track-style-card" appearance="plain">
                                                {journey.tracks.size === 1 && <TrackStyleSettings showTitle={false}/>}
                                                <TrackSettings/>
                                            </WaCard>
                                        </div>
                                    </WaCard>
                                </LGSScrollbars>
                            </WaTabPanel>

                            {/* POIs Panel */}
                            <WaTabPanel name={POIS}>
                                <div className="panel-wrapper journey-pois-panel">
                                    <MapPOIEditListActions/>
                                    <LGSScrollbars><MapPOIList/></LGSScrollbars>
                                </div>
                            </WaTabPanel>

                            {/* Points Panel */}
                            <WaTabPanel name={POINTS}>
                                <TrackPoints/>
                            </WaTabPanel>
                        </WaTabGroup>
                    </div>
                    )}
                </div>
            )}
            <ConfirmExportFileDialog/>
            <ConfirmExportReportDialog/>
            <ReportExportAnimation animation={reportExportAnimation}/>
        </>
    )
}
