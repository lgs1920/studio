/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: MapPointContextMenu.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-04-27
 * Last modified: 2026-12-24
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    CURRENT_MAP_POINT, JOURNEY_EDITOR_DRAWER, POI_NEW_BADGE_DURATION, POI_STANDARD_TYPE, POIS_EDITOR_DRAWER,
    SCENE_WIDGETS_BOARD, VIDEO_CROP_ZONE,
} from '@Core/constants'
import { requestCameraTargetPivotCompletionAnimation } from '@Components/MainUI/CameraTarget'
import { openPOIEditor } from '@Components/MainUI/MapPOI/openPOIEditor'
import { focusPOIInOpenList } from '@Components/MainUI/MapPOI/focusPOIInOpenList'
import { POICreationToastContent } from '@Components/MainUI/MapPOI/POICreationToastContent'
import { showPOICreationDuplicateToast } from '@Components/MainUI/MapPOI/showPOICreationDuplicateToast'
import {
    getManageableWidgets,
    openWidgetManagementDrawer,
}                                                                                  from '@Components/MainUI/widgets/openWidgetManagementDrawer'
import { getReplayExpertCropZoneElement }                                            from '@Components/JourneyReplay/replayExpertCropBounds'
import { getOrbitSettings, setOrbitStoreSettings }                                 from '@Core/OrbitSettings'
import {
    ensureMainSceneCameraPivot,
    recenterMainSceneCameraPivot,
    setMainSceneCameraPivot,
}                                                                                  from '@Core/ui/MainSceneCameraPivot'
import { UI_ACTIONS }                                                              from '@Core/ui/metadata/uiActionCatalog'
import { clientToCanvasCoordinates }                                               from '@Utils/cesium/CanvasCoordinateUtils'
import { ELEVATION_UNITS, UnitUtils }                                              from '@Utils/UnitUtils'
import { POIUtils }                                                                from '@Utils/cesium/POIUtils'
import { UIToast }                                                                 from '@Utils/UIToast'
import { useProxyValue }                                                            from '@Utils/ValtioUtils'
import { WaButton, WaCopyButton, WaDivider, WaIcon }                                from '@awesome.me/webawesome/dist/react'
import { Cartesian2, Cartesian3 }                                                  from 'cesium'
import { useCallback, useMemo }                                                     from 'react'
import { useSnapshot }                                                             from 'valtio'

const DEFAULT_POI_TITLE = 'Point Of Interest'

export const MapPointContextMenu = ({target, menuRef, hideVideoActions = false, replayPreparationActive = false}) => {
    const toolbars = useSnapshot(lgs.settings.ui.toolbars)
    const rotateState = useSnapshot(lgs.stores.ui.mainUI.rotate)
    const panoramaState = useSnapshot(lgs.stores.ui.mainUI.panorama)
    const widget = useSnapshot(lgs.stores.ui.widget)
    const coordinateSystem = lgs.settings.coordinateSystem.current
    const unitSystem = lgs.settings.unitSystem.current
    const canManageSceneWidgets = useMemo(
        () => getManageableWidgets(SCENE_WIDGETS_BOARD, widget.list).length > 0,
        [widget.list],
    )
    const canFixPath = useProxyValue(
        lgs.stores.journeyEditor,
        editor => editor?.fixPathEditorOpen !== true && (editor?.journey?.tracks?.size ?? 0) > 0,
        false,
    )
    const showFixPath = !replayPreparationActive && canFixPath

    const hideMenu = useCallback(() => __.ui.contextMenu.hide(), [])
    const openFixPathEditor = useCallback(() => {
        lgs.stores.journeyEditor.fixPathEditorOpen = true
        hideMenu()
    }, [hideMenu])
    const openEditDrawer = useCallback(async (poiId) => {
        if (!poiId) {
            return
        }

        await openPOIEditor(poiId)
    }, [])

    const createPOI = useCallback(async () => {
        if (!target) {
            return
        }

        const poi = __.ui.poiManager.createPOI({
            category:        POI_STANDARD_TYPE,
            height:          null,
            latitude:        target.latitude,
            longitude:       target.longitude,
            simulatedHeight: target.simulatedHeight ?? target.height ?? 0,
            title:           DEFAULT_POI_TITLE,
            type:            POI_STANDARD_TYPE,
            newBadgeExpiresAt: Date.now() + POI_NEW_BADGE_DURATION,
        })

        const createdPoi = await __.ui.poiManager.add(poi)
        if (!createdPoi) {
            const nearbyPOI = __.ui.poiManager.findNearestPOIWithinDistance(poi)
            showPOICreationDuplicateToast(nearbyPOI, {beforeEdit: hideMenu})
            hideMenu()
            return
        }

        if (lgs.viewer?.entities) {
            // Put an identity-preserving marker on the map while the rich canvas capture is queued.
            void POIUtils.drawPlaceholder(createdPoi).catch(error => {
                console.error(`[MapPointContextMenu] Unable to draw the new POI placeholder ${createdPoi.id}:`, error)
            })
        }

        if (lgs.stores.ui.drawers.open === JOURNEY_EDITOR_DRAWER) {
            await openPOIEditor(createdPoi.id)
        }
        else {
            focusPOIInOpenList(createdPoi.id)
        }

        /** Fill the default title and empty description when reverse geocoding returns a place. */
        const enrichPOIPresentation = async () => {
            const geocoder = __.ui.geocoder
            if (!geocoder?.getPOIPresentationDetails) {
                return
            }

            const details = await geocoder.getPOIPresentationDetails(createdPoi)
            await __.ui.poiManager.ensurePOILocation?.(createdPoi.id)
            const currentPOI = __.ui.poiManager.get(createdPoi.id)
            if (!currentPOI) {
                return
            }

            const updates = {}
            const coordinateLabel = `${currentPOI.latitude}, ${currentPOI.longitude}`
            const title = details?.title || currentPOI.location || coordinateLabel
            if (String(currentPOI.title ?? '').trim().toLowerCase() === DEFAULT_POI_TITLE.toLowerCase() && title) {
                updates.title = title
            }
            if (!String(currentPOI.description ?? '').trim()) {
                updates.description = details?.description || coordinateLabel
            }

            if (Object.keys(updates).length > 0) {
                await __.ui.poiManager.updatePOI(createdPoi.id, updates, {immediate: true})
            }
        }

        void enrichPOIPresentation().catch(error => {
            console.warn('[MapPointContextMenu] Reverse geocoding failed for the created POI:', error)
        })

        const canEditFromToast = lgs.stores.ui.drawers.open !== POIS_EDITOR_DRAWER
        UIToast.success({
                            caption: 'POI created.',
                            text:    <POICreationToastContent
                                         poi={createdPoi}
                                         canEdit={canEditFromToast}
                                         onEdit={() => openEditDrawer(createdPoi.id)}
                                     />,
                        })
        hideMenu()
    }, [hideMenu, openEditDrawer, target])

    /** Show confirmation and close the context menu after Web Awesome copies the coordinates. */
    const handleCoordinatesCopied = useCallback(() => {
        UIToast.success({
                            caption: UI_ACTIONS.mapPointDetails.label,
                            text:    'Coordinates copied to clipboard<br/>Format: latitude, longitude',
                        })
        hideMenu()
    }, [hideMenu])

    /** Activate the location-details row with Enter while retaining its menu-row appearance. */
    const handleLocationInfoKeyDown = useCallback((event) => {
        if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault()
            event.currentTarget.click()
        }
        else if (event.key === ' ') {
            event.preventDefault()
        }
    }, [])

    /** Activate the location-details row with Space after its key is released. */
    const handleLocationInfoKeyUp = useCallback((event) => {
        if (event.key === ' ' && !event.repeat) {
            event.preventDefault()
            event.currentTarget.click()
        }
    }, [])

    /** Set the map camera pivot to the point selected by the context menu. */
    const setMapPivotHere = useCallback(() => {
        if (!target) {
            return
        }

        const longitude = Number(target.longitude)
        const latitude = Number(target.latitude)
        const height = Number(target.simulatedHeight ?? target.height ?? 0)
        if (![longitude, latitude, height].every(Number.isFinite)) {
            return
        }

        const scene = lgs.scene ?? lgs.viewer?.scene
        const camera = lgs.camera ?? lgs.viewer?.camera
        const position = Cartesian3.fromDegrees(longitude, latitude, height)
        if (!setMainSceneCameraPivot(scene, camera, position)) {
            return
        }

        __.ui.cameraManager?.retargetActiveRotationToMapPivot?.(position)
        if (!replayPreparationActive) {
            void __.ui.cameraManager?.persistMainSceneCameraPivot?.(scene, camera)
        }
        requestCameraTargetPivotCompletionAnimation(scene, camera)
        hideMenu()
    }, [hideMenu, replayPreparationActive, target])

    /** Center the existing camera pivot in the crop zone without changing its world position. */
    const focusMapPivot = useCallback(() => {
        const scene = lgs.scene ?? lgs.viewer?.scene
        const camera = lgs.camera ?? lgs.viewer?.camera
        const cropZone = getReplayExpertCropZoneElement()
            ?? __.ui.widgetManager.getElementById?.(VIDEO_CROP_ZONE)?.querySelector?.('.crop-zone')
        const bounds = cropZone?.getBoundingClientRect?.()
        if (bounds?.width > 0 && bounds?.height > 0) {
            const cropCenter = clientToCanvasCoordinates(scene?.canvas, {
                x: bounds.left + bounds.width / 2,
                y: bounds.top + bounds.height / 2,
            })
            const pivot = cropCenter && ensureMainSceneCameraPivot(scene, camera)
            if (pivot) {
                if (recenterMainSceneCameraPivot(scene, camera, new Cartesian2(cropCenter.x, cropCenter.y))) {
                    requestCameraTargetPivotCompletionAnimation(scene, camera)
                }
                if (!replayPreparationActive) {
                    void __.ui.cameraManager?.persistMainSceneCameraPivot?.(scene, camera)
                }
                __.ui.replay?.syncPreparationCameraComposition?.()
            }
        }
        hideMenu()
    }, [hideMenu, replayPreparationActive])

    const rotateAroundPoint = useCallback(async () => {
        if (!target) {
            return
        }

        const orbitSettings = getOrbitSettings(target, 'rotation', rotateState)
        setOrbitStoreSettings(lgs.stores.ui.mainUI.rotate, orbitSettings)
        lgs.stores.ui.mainUI.rotate.visible = true

        await __.ui.sceneManager.focus(target, {
            direction:  orbitSettings.direction,
            flyingTime: 0,
            heading:    lgs.stores.main.components.camera.position.heading,
            infinite:   true,
            pitch:      lgs.stores.main.components.camera.position.pitch,
            preserveView: true,
            range:      lgs.stores.main.components.camera.position.range,
            roll:       lgs.stores.main.components.camera.position.roll,
            rotate:     true,
            rpm:        orbitSettings.rpm,
            target,
        })
        hideMenu()
    }, [hideMenu, rotateState, target])

    const startPanoramic = useCallback(async () => {
        if (!target) {
            return
        }

        if (__.ui.cameraManager.isRotating()) {
            await __.ui.poiManager.stopRotationAndSync()
        }

        const panorama = lgs.stores.ui.mainUI.panorama
        const panoramaSettings = getOrbitSettings(target, 'panorama', panoramaState)
        panorama.visible = true
        panorama.target = target
        panorama.heading = lgs.stores.main.components.camera.position.heading ?? 0
        panorama.pitch = Number.isFinite(panorama.pitch) ? panorama.pitch : -12
        panorama.heightOffset = Number.isFinite(panorama.heightOffset) ? panorama.heightOffset : 1000
        setOrbitStoreSettings(panorama, panoramaSettings)
        panorama.active = true
        hideMenu()
    }, [hideMenu, panoramaState, target])

    const stopOrbit = useCallback(async () => {
        await __.ui.poiManager.stopRotationAndSync()
        hideMenu()
    }, [hideMenu])

    const isPointRotating = target
        && rotateState.running
        && rotateState.target?.element === CURRENT_MAP_POINT
        && rotateState.target?.slug === target.slug

    const isPointPanoramic = target
        && panoramaState.active
        && panoramaState.target?.element === CURRENT_MAP_POINT
        && panoramaState.target?.slug === target.slug

    const latitudeLabel = useMemo(
        () => target ? UnitUtils.formatCoordinate(target.latitude, coordinateSystem) : '',
        [coordinateSystem, target],
    )
    const longitudeLabel = useMemo(
        () => target ? UnitUtils.formatCoordinate(target.longitude, coordinateSystem) : '',
        [coordinateSystem, target],
    )
    const estimatedAltitude = useMemo(() => {
        if (!target) {
            return ''
        }

        const meters = target.simulatedHeight ?? target.height ?? 0
        const value = UnitUtils.convert(meters).to(ELEVATION_UNITS[unitSystem])
        return `${Math.round(value)} ${ELEVATION_UNITS[unitSystem]}`
    }, [target, unitSystem])

    if (!target) {
        return null
    }

    return (
        <div
            ref={menuRef}
            className="lgs-context-menu map-point-context-menu poi-on-map-menu lgs-card wa-theme-lgs1920-on-map"
            style={{'--lgs-on-map-ui-opacity': toolbars.opacity}}
            onContextMenu={(event) => event.preventDefault()}
        >
            <ul>
                <li
                    id="map-point-details-trigger"
                    role="button"
                    tabIndex={0}
                    onKeyDown={handleLocationInfoKeyDown}
                    onKeyUp={handleLocationInfoKeyUp}
                >
                    <WaIcon {...UI_ACTIONS.mapPointDetails.icon}/>{UI_ACTIONS.mapPointDetails.label}
                    <wa-popover
                        className="map-point-context-menu-details-popup"
                        for="map-point-details-trigger"
                        placement="right-start"
                        without-arrow
                    >
                        <div className="map-point-context-menu-summary">
                            <div className="map-point-context-menu-row">
                                <span>{'Latitude'}</span>
                                <strong>{latitudeLabel}</strong>
                            </div>
                            <div className="map-point-context-menu-row">
                                <span>{'Longitude'}</span>
                                <strong>{longitudeLabel}</strong>
                            </div>
                            <div className="map-point-context-menu-row">
                                <span>{'Estimated Alt.'}</span>
                                <strong>{estimatedAltitude}</strong>
                            </div>
                        </div>
                        <WaDivider/>
                        <WaCopyButton
                            className="map-point-context-menu-copy-button"
                            value={`${latitudeLabel}, ${longitudeLabel}`}
                            copyLabel={UI_ACTIONS.copyMapPointCoordinates.label}
                            tooltip="copy"
                            onWaCopy={handleCoordinatesCopied}
                        >
                            <WaButton
                                appearance="plain"
                                variant="neutral"
                            >
                                <WaIcon slot="start" {...UI_ACTIONS.copyMapPointCoordinates.icon}/>
                                {UI_ACTIONS.copyMapPointCoordinates.label}
                            </WaButton>
                        </WaCopyButton>
                    </wa-popover>
                </li>
                {replayPreparationActive && (
                    <li onClick={focusMapPivot}>
                        <WaIcon {...UI_ACTIONS.focusMapPivot.icon}/>{UI_ACTIONS.focusMapPivot.label}
                    </li>
                )}
                {!hideVideoActions && !replayPreparationActive && (
                    <li onClick={setMapPivotHere}>
                        <WaIcon {...UI_ACTIONS.setMapPivotHere.icon}/>{UI_ACTIONS.setMapPivotHere.label}
                    </li>
                )}
                {!hideVideoActions && (
                    <>
                        <li onClick={createPOI}>
                            <WaIcon {...UI_ACTIONS.createPOI.icon}/>{UI_ACTIONS.createPOI.label}
                        </li>
                        {isPointRotating || isPointPanoramic ? (
                            <li onClick={stopOrbit}>
                                <WaIcon {...UI_ACTIONS.stopMotion.icon}/>
                                {`${UI_ACTIONS.stopMotion.label} ${isPointPanoramic ? 'Panorama' : 'Orbit'}`}
                            </li>
                        ) : (
                             <>
                                 <li onClick={rotateAroundPoint}>
                                     <WaIcon {...UI_ACTIONS.orbit.icon}/>{UI_ACTIONS.orbit.label}
                                 </li>
                                 <li onClick={startPanoramic}>
                                     <WaIcon {...UI_ACTIONS.panoramic.icon}/>{UI_ACTIONS.panoramic.label}
                                 </li>
                             </>
                         )}
                    </>
                )}
                {(canManageSceneWidgets || showFixPath) && (
                    <>
                        <li className="widget-no-hover">
                            <WaDivider/>
                        </li>
                        {canManageSceneWidgets && (
                            <li onClick={() => {
                                openWidgetManagementDrawer()
                                hideMenu()
                            }}>
                                <WaIcon name="layer" variant="regular"/>
                                <span>{'Manage widgets'}</span>
                            </li>
                        )}
                        {showFixPath && (
                            <li className="fix-path-context-menu-item" onClick={openFixPathEditor}>
                                <WaIcon name="draw-polygon" variant="regular"/>
                                <span>{'Fix Path'}</span>
                            </li>
                        )}
                    </>
                )}
            </ul>
        </div>
    )
}
