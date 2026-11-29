/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: appShortcuts.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-05-02
 * Last modified: 2026-11-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    CURRENT_MAP_POINT, CURRENT_POI, REPLAY_DRAWER, SETTINGS_EDITOR_DRAWER, SHORTCUTS_CATALOG,
}                                                       from '@Core/constants'
import {isReplayExpertMockupActive}                      from '@Core/events/CesiumInputGate'
import { hasActiveAppShortcutBlocker }                  from '@Core/events/shortcutBlockers'
import { MapTarget }                                    from '@Core/MapTarget'
import { getOrbitSettings, setOrbitStoreSettings }      from '@Core/OrbitSettings'
import { getGlobalHideOtherJourneys, setGlobalHideOtherJourneys } from '@Core/ui/JourneyVisibility'
import {getMainSceneCameraPivot}                         from '@Core/ui/MainSceneCameraPivot'
import {
    REPLAY_MARKER_MODE_TRACE,
    REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES,
    normalizeJourneyReplayMarker,
    replayCameraSettingsFromArrowKey,
    toGlobalReplayCameraSettings,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'
import {
    REPLAY_USER_MODE_BASIC,
    REPLAY_USER_MODE_EXPERT,
    syncJourneyExpertReplayCamera,
    syncJourneyBasicReplayCamera,
} from '@Core/ui/replay/ReplayUserModes'
import {resolveJourneyReplayUserMode} from '@Core/ui/replay/ReplayUserModeConstants'
import {getBasicReplaySettings, writeBasicReplaySettings} from '@Core/ui/replay/ReplayModeSettings'
import {
    hasManageableWidgets,
    openWidgetManagementDrawer,
}                                                        from '@Components/MainUI/widgets/openWidgetManagementDrawer'
import { Cartesian2, Cartographic, Math as CesiumMath } from 'cesium'
import YAML                                             from 'yaml'

const MAP_POINT_PRECISION = 6
const APP_SHORTCUT_TARGET = () => globalThis.window ?? globalThis.document
const JOURNEY_GROUPS_DRAWER = 'journey-groups-drawer'
const MIN_MAP_TARGET_HEIGHT = -12000
const WIDGET_MOVE_STEP = 2
const WIDGET_FAST_MOVE_STEP = 20
const WIDGET_SCALE_STEP = 0.01
const WIDGET_FAST_SCALE_STEP = 0.1
const TIMELINE_ARROW_KEYS = Object.freeze(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
const WIDGET_SHORTCUT_EDITABLE_SELECTOR = [
    'input',
    'textarea',
    'select',
    'wa-input',
    'wa-textarea',
    'wa-select',
    '[contenteditable=""]',
    '[contenteditable="true"]',
    '[role="textbox"]',
].join(',')

const finiteNumber = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

const isWidgetShortcutEditableTarget = target => {
    const ElementClass = globalThis.Element
    return ElementClass && target instanceof ElementClass && Boolean(target.closest(WIDGET_SHORTCUT_EDITABLE_SELECTOR))
}

/**
 * Check whether replay camera preparation owns the arrow keys.
 *
 * @returns {boolean} Whether replay camera preparation is active.
 */
const isReplayCameraPreparationActive = () => {
    const video = lgs.stores.ui?.video
    const replay = lgs.stores.replay
    const replayPlaybackActive = Boolean(replay?.playing || replay?.paused)
    if (replayPlaybackActive) {
        return false
    }
    if (lgs.settings?.ui?.replay?.userMode !== REPLAY_USER_MODE_EXPERT) {
        return false
    }

    const videoPreparationActive = video?.editing === true
        && !video.preRecording
        && !video.exporting
        && !video.snapshot
        && !video.finalizing
    const replayDrawerOpen = lgs.stores.ui?.drawers?.open === REPLAY_DRAWER
    return videoPreparationActive || replayDrawerOpen
}

/**
 * Normalize a native or legacy arrow-key event for replay camera preparation.
 *
 * @param {KeyboardEvent} event - Browser keyboard event.
 * @returns {string|null} Canonical arrow key or null when unrelated.
 */
const replayCameraArrowKeyFrom = event => {
    const supportedKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
    if (supportedKeys.includes(event?.key)) {
        return event.key
    }
    if (supportedKeys.includes(event?.code)) {
        return event.code
    }

    return {
        37: 'ArrowLeft',
        38: 'ArrowUp',
        39: 'ArrowRight',
        40: 'ArrowDown',
    }[event?.keyCode] ?? null
}

const mapTargetHeight = value => {
    const height = finiteNumber(value)
    return height !== null && height >= MIN_MAP_TARGET_HEIGHT ? height : null
}

const normalizedFocusPoint = point => {
    const longitude = finiteNumber(point?.longitude)
    const latitude = finiteNumber(point?.latitude)
    const pointHeight = mapTargetHeight(point?.height)
    const simulatedHeight = mapTargetHeight(point?.simulatedHeight)
    const height = simulatedHeight ?? pointHeight

    if ([longitude, latitude, height].some(value => value === null)) {
        return null
    }

    const normalizedPoint = {
        ...point,
        longitude,
        latitude,
        height: pointHeight ?? height,
    }

    if (simulatedHeight !== null) {
        normalizedPoint.simulatedHeight = simulatedHeight
    }
    else {
        delete normalizedPoint.simulatedHeight
    }

    return normalizedPoint
}

const explicitTargetOf = target => target?.element ? target : null

const resolveCurrentPoiId = () => {
    const pois = lgs.stores.main.components.pois
    const current = pois?.current
    const poiId = typeof current === 'string' ? current : (current?.slug ?? current?.id)
    return poiId && pois?.list?.has(poiId) ? poiId : null
}

const resolveCurrentPoiTarget = () => {
    const poiId = resolveCurrentPoiId()
    const poi = poiId ? lgs.stores.main.components.pois.list.get(poiId) : null

    if (!poi) {
        return null
    }

    return {
        ...poi,
        element: CURRENT_POI,
        slug:    poi.slug ?? poi.id ?? poiId,
    }
}

const buildMapPointId = ({longitude, latitude}) => {
    return `${CURRENT_MAP_POINT}:${longitude.toFixed(MAP_POINT_PRECISION)}:${latitude.toFixed(MAP_POINT_PRECISION)}`
}

/** Convert the explicitly selected camera pivot into a map target. */
const resolveSelectedPivotTarget = () => {
    const scene = lgs.scene ?? lgs.viewer?.scene
    const camera = lgs.camera ?? lgs.viewer?.camera
    const pivot = getMainSceneCameraPivot(scene, camera)
    const cartographic = pivot ? Cartographic.fromCartesian(pivot) : null
    if (!cartographic) return null
    const longitude = CesiumMath.toDegrees(cartographic.longitude)
    const latitude = CesiumMath.toDegrees(cartographic.latitude)
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null
    const height = __.ui.sceneManager?.noRelief?.() ? 0 : (mapTargetHeight(cartographic.height) ?? 0)
    const target = new MapTarget(CURRENT_MAP_POINT, {
        height,
        id: buildMapPointId({longitude, latitude}),
        latitude,
        longitude,
    })
    target.simulatedHeight = height
    target.title = 'Map pivot'
    return target
}

const resolveMapCenterTarget = () => {
    const selectedPivot = resolveSelectedPivotTarget()
    if (selectedPivot) return selectedPivot
    const canvas = lgs.canvas ?? lgs.viewer?.canvas
    const scene = lgs.scene ?? lgs.viewer?.scene
    const camera = lgs.camera ?? lgs.viewer?.camera

    if (!canvas || !scene || !camera) {
        return null
    }

    const center = new Cartesian2(
        Math.round(canvas.clientWidth / 2),
        Math.round(canvas.clientHeight / 2),
    )
    const pickRay = camera.getPickRay?.(center)
    const globe = scene.globe
    let cartesian = pickRay ? globe?.pick?.(pickRay, scene) : null

    if (!cartesian) {
        cartesian = camera.pickEllipsoid?.(center, globe?.ellipsoid)
    }
    if (!cartesian) {
        return null
    }

    const cartographic = Cartographic.fromCartesian(cartesian)
    if (!cartographic) {
        return null
    }

    const longitude = CesiumMath.toDegrees(cartographic.longitude)
    const latitude = CesiumMath.toDegrees(cartographic.latitude)
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
        return null
    }

    const height = __.ui.sceneManager?.noRelief?.() ? 0 : (mapTargetHeight(cartographic.height) ?? 0)
    const target = new MapTarget(CURRENT_MAP_POINT, {
        height,
        id: buildMapPointId({longitude, latitude}),
        latitude,
        longitude,
    })
    target.simulatedHeight = height
    target.title = 'Map center'
    return target
}

const resolvePanoramaFocus = () => {
    const selectedPivotTarget = resolveSelectedPivotTarget()
    const sceneTarget = __.ui.sceneManager?.target
    const cameraTarget = lgs.stores.main.components.camera.target
    const explicitTarget = explicitTargetOf(sceneTarget)
    const scenePoint = normalizedFocusPoint(explicitTarget)
        ?? normalizedFocusPoint(cameraTarget)
    const explicitSceneTarget = explicitTarget && scenePoint
        ? {
            ...scenePoint,
            element: explicitTarget.element,
            id:      explicitTarget.id,
            slug:    explicitTarget.slug ?? explicitTarget.id,
        }
        : null
    const explicitPoiTarget = explicitSceneTarget?.element === CURRENT_POI ? explicitSceneTarget : null
    const cameraPoiTarget = cameraTarget?.element === CURRENT_POI
        ? normalizedFocusPoint(cameraTarget)
        : null
    const otherSceneTarget = explicitPoiTarget ? null : explicitSceneTarget
    const currentPoiTarget = normalizedFocusPoint(resolveCurrentPoiTarget())
    const centerTarget = resolveMapCenterTarget()
    const rotateTarget = lgs.stores.ui.mainUI.rotate.target
    const panoramaTarget = lgs.stores.ui.mainUI.panorama.target

    return [
        currentPoiTarget,
        explicitPoiTarget,
        cameraPoiTarget,
        selectedPivotTarget,
        otherSceneTarget,
        centerTarget,
        panoramaTarget,
        rotateTarget,
        cameraTarget,
    ]
        .map(normalizedFocusPoint)
        .find(Boolean) ?? null
}

const currentCameraOrbitOptions = () => {
    const position = lgs.stores.main.components.camera.position ?? {}
    return {
        heading: finiteNumber(position.heading) ?? lgs.settings.camera.heading,
        pitch:   finiteNumber(position.pitch) ?? lgs.settings.camera.pitch,
        roll:    finiteNumber(position.roll) ?? lgs.settings.camera.roll,
        range:   finiteNumber(position.range) ?? lgs.settings.camera.range,
    }
}

const toggleJourneyToolbar = () => {
    if (lgs.stores?.replay?.active || lgs.stores?.replay?.playing || lgs.stores?.replay?.paused) {
        return false
    }

    const toolbar = lgs.settings.ui.journeyToolbar
    toolbar.usage = true
    toolbar.show = true
    return true
}

const toggleHideOtherJourneys = async () => {
    const nextEnabled = !getGlobalHideOtherJourneys()
    await setGlobalHideOtherJourneys(nextEnabled, {
        currentJourney: lgs.theJourney,
    })
    return true
}

const replayRotationIsAllowed = () => {
    const replay = lgs.settings?.ui?.replay
    const marker = normalizeJourneyReplayMarker(replay?.marker)
    return marker.mode === REPLAY_MARKER_MODE_TRACE
}

const openJourneyImporter = () => {
    const mainUI = lgs.stores.ui.mainUI
    mainUI.callForActions.active = false
    mainUI.journeyLoader.visible = true
    return true
}

/**
 * Open Fix Path when the current Journey contains editable tracks.
 *
 * @returns {boolean} Whether Fix Path was opened.
 */
const openFixPathEditor = () => {
    const journeyEditor = lgs.stores?.journeyEditor
    if (!journeyEditor?.journey?.tracks?.size) {
        return false
    }

    journeyEditor.fixPathEditorOpen = true
    return true
}

const openJourneyGroups = () => {
    lgs.stores.ui.mainUI.callForActions.active = false
    __.ui.drawerManager?.open?.(JOURNEY_GROUPS_DRAWER, {
        entity: lgs.theJourney?.slug ?? null,
    })
    return true
}

const openJourneyReplayManagement = () => {
    if (!(lgs.stores.main?.theJourney ?? lgs.theJourney)) {
        return false
    }
    lgs.stores.ui.mainUI.callForActions.active = false
    __.ui.drawerManager?.open?.(REPLAY_DRAWER)
    return true
}

const openWidgetManagement = () => {
    lgs.stores.ui.mainUI.callForActions.active = false
    const board = openWidgetManagementDrawer()
    if (!board || !hasManageableWidgets(board)) {
        return false
    }
    return true
}

const openUserProfileSettings = () => {
    lgs.stores.ui.mainUI.callForActions.active = false
    __.ui.drawerManager?.open?.(SETTINGS_EDITOR_DRAWER, {
        tab: 'manage-user-profile',
    })
    return true
}

const setPoiAnimated = async (target, animated) => {
    if (target?.element !== CURRENT_POI) {
        return
    }

    const poiId = target.slug ?? target.id
    if (!poiId) {
        return
    }

    const poi = lgs.stores.main.components.pois.list.get(poiId)
    if (poi?.animated !== animated) {
        await __.ui.poiManager.updatePOI(poiId, {animated}, {markAsEdited: true})
    }
}

const toggleRotation = () => {
    if (isReplayExpertMockupActive()) {
        return false
    }

    const rotate = lgs.stores.ui.mainUI.rotate
    const panorama = lgs.stores.ui.mainUI.panorama
    const replay = lgs.stores.replay

    if (!rotate.running && !panorama.active
        && (replay?.active || replay?.playing || replay?.paused)
        && !replayRotationIsAllowed()) {
        return false
    }

    if (panorama.active || rotate.running) {
        return __.ui.poiManager.stopRotationAndSync().then(() => true)
    }

    return (async () => {
        const poiId = resolveCurrentPoiId()
        if (poiId) {
            return __.ui.poiManager.rotateAroundPOI(poiId)
        }

        await __.ui.cameraManager.updatePositionInformation?.()
        const sceneTarget = explicitTargetOf(__.ui.sceneManager?.target)
        const explicitPoiTarget = sceneTarget?.element === CURRENT_POI ? sceneTarget : null
        const selectedPivotTarget = explicitPoiTarget ? null : resolveSelectedPivotTarget()
        const centerTarget = normalizedFocusPoint(explicitPoiTarget ?? selectedPivotTarget ?? resolveMapCenterTarget())
        const target = centerTarget
            ?? normalizedFocusPoint(sceneTarget)
            ?? normalizedFocusPoint(lgs.stores.ui.mainUI.rotate.target)
            ?? normalizedFocusPoint(lgs.stores.main.components.camera.target)

        if (!target) {
            console.warn('Cannot start map rotation without a valid target', {sceneTarget})
            return false
        }

        const focusTarget = explicitPoiTarget ?? selectedPivotTarget ?? sceneTarget ?? target
        const rotationSettings = getOrbitSettings(focusTarget, 'rotation', rotate)
        setOrbitStoreSettings(rotate, rotationSettings)
        await __.ui.sceneManager.focus(target, {
            direction:  rotationSettings.direction,
            flyingTime: 0,
            ...currentCameraOrbitOptions(),
            infinite: true,
            preserveView: true,
            rotate:   true,
            rpm:      rotationSettings.rpm,
            target: focusTarget,
        })
        return true
    })()
}

const togglePanorama = () => {
    if (isReplayExpertMockupActive()) {
        return false
    }

    const panorama = lgs.stores.ui.mainUI.panorama

    if (panorama.active) {
        return __.ui.poiManager.stopRotationAndSync().then(() => true)
    }

    return (async () => {
        await __.ui.cameraManager.updatePositionInformation?.()
        const focusPoint = resolvePanoramaFocus()
        if (!focusPoint) {
            console.warn('Cannot start panorama without a valid target')
            return false
        }

        if (__.ui.cameraManager.isRotating()) {
            await __.ui.poiManager.stopRotationAndSync()
        }
        if (isReplayExpertMockupActive()) {
            return false
        }

        const storedPanorama = {
            ...(focusPoint.panorama ?? {}),
            ...getOrbitSettings(focusPoint, 'panorama', panorama),
        }

        panorama.visible = true
        panorama.target = focusPoint
        panorama.heading = lgs.stores.main.components.camera.position.heading ?? 0
        panorama.pitch = storedPanorama.pitch ?? panorama.pitch ?? -12
        panorama.heightOffset = storedPanorama.heightOffset ?? panorama.heightOffset ?? 1000
        setOrbitStoreSettings(panorama, storedPanorama)
        panorama.active = true
        await setPoiAnimated(focusPoint, true)
        return true
    })()
}

const toggleOrbitWidgetVisibility = () => {
    const rotate = lgs.stores.ui.mainUI.rotate
    if (!rotate.running) {
        return false
    }

    rotate.visible = rotate.visible === false
    return true
}

const togglePanoramaWidgetVisibility = () => {
    const panorama = lgs.stores.ui.mainUI.panorama
    if (!panorama.active) {
        return false
    }

    panorama.visible = panorama.visible === false
    return true
}

const removeSelectedWidget = () => {
    const widgetId = lgs.stores.ui.widget.current?.id
    if (!__.ui.widgetManager.canRemoveWidget(widgetId)) {
        return false
    }

    return __.ui.widgetManager.removeWidget(widgetId).then(() => true)
}

const takeWidgetSnapshot = () => {
    const widgetId = lgs.stores.ui.widget.current?.id

    return __.ui.widgetManager.snapWidget(widgetId).then(() => true)
}

const editSelectedWidget = () => {
    const widgetId = lgs.stores.ui.widget.current?.id
    if (!__.ui.widgetManager.canEditWidget(widgetId)) {
        return false
    }

    return __.ui.widgetManager.editWidget(widgetId)
}

const selectedWidgetContext = () => {
    const video = lgs.stores?.ui?.video

    if (video?.preRecording || video?.exporting || video?.snapshot || video?.finalizing) {
        return null
    }

    const widgetId = lgs.stores.ui.widget.current?.id
    const element = widgetId ? __.ui.widgetManager.getElementById(widgetId) : null
    const config = widgetId ? __.ui.widgetManager.getWidgetConfig(widgetId) : null

    if (!widgetId || !element || !config || (config.canLock !== false && config.locked)) {
        return null
    }

    return {config, element, widgetId}
}

const isTimelineKeyboardZoomTarget = event => {
    if (!TIMELINE_ARROW_KEYS.includes(event?.key)) {
        return false
    }
    if (!lgs.stores?.ui?.widget) {
        return false
    }
    const path = event?.composedPath?.() ?? []
    if (path.some(target => target?.localName === 'lgs1920-timeline')) {
        return true
    }

    const context = selectedWidgetContext()
    return Boolean(context?.element?.querySelector?.('lgs1920-timeline[data-keyboard-zoom-active]'))
}

const widgetBoundsRect = config => (config.boundsContainer ?? config.container ?? lgs.canvas)?.getBoundingClientRect?.() ?? null

const isWidgetReduced = config => config.canReduce !== false && config.collapsed

const syncCropperKeyboardMove = (config) => {
    if (!config.isCropper || !config.cropDimensions) {
        return
    }

    const width = Number(config.cropDimensions.width)
    const height = Number(config.cropDimensions.height)

    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return
    }

    config.cropDimensions = {
        left: config.position.left,
        top:  config.position.top,
        width,
        height,
    }
    config.dimensions = {width, height}

    if (config.resizeFromCenter) {
        const containerRect = config.container?.getBoundingClientRect?.()
        if (containerRect?.width > 0 && containerRect?.height > 0) {
            config.centerRatio = {
                x: (config.position.left - containerRect.left + width / 2) / containerRect.width,
                y: (config.position.top - containerRect.top + height / 2) / containerRect.height,
            }
        }
    }

    __.ui.widgetManager.applyCropToOverlay(config)
    __.ui.widgetManager.dispatchCropUpdate(config, 'keyboard-move')
}

const persistWidgetKeyboardChange = async (widgetId, config) => {
    __.ui.widgetManager.setConfig(widgetId, config)
    __.ui.widgetManager.getMoveable(widgetId)?.current?.updateRect()
    __.ui.widgetManager.refreshEditorPreviewSnapshot(widgetId)
    lgs.stores.ui.widget.current = {
        ...(lgs.stores.ui.widget.current ?? {}),
        id: widgetId,
        keyboardUpdate: ((lgs.stores.ui.widget.current?.keyboardUpdate ?? 0) + 1),
    }

    if (config.persist) {
        await __.ui.widgetManager.saveWidgetPosition(widgetId, config)
    }
}

const moveSelectedWidget = async (dx, dy) => {
    const context = selectedWidgetContext()

    if (!context || context.config.draggable === false) {
        return false
    }

    const {config, element, widgetId} = context
    const position = config.position ?? {
        left: parseFloat(element.style.left || '0') || 0,
        top:  parseFloat(element.style.top || '0') || 0,
    }

    config.position = {
        left: position.left + dx,
        top:  position.top + dy,
    }

    const boundsRect = widgetBoundsRect(config)
    if (boundsRect) {
        config.position = __.ui.widgetManager.adaptPositionToContainer(config, boundsRect)
    }

    __.ui.widgetManager.applyPosition(element, config.position)
    syncCropperKeyboardMove(config)
    await persistWidgetKeyboardChange(widgetId, config)

    return true
}

const resizeSelectedWidget = async (factor) => {
    const context = selectedWidgetContext()

    if (!context || isWidgetReduced(context.config) || (!context.config.scalable && !context.config.contextMenu?.canReset)) {
        return false
    }

    const {config, element, widgetId} = context
    const currentScale = config.scale ?? {x: 1, y: 1}
    const nextScale = __.ui.widgetManager.clampScale({
                                                         x: currentScale.x * (1 + factor),
                                                         y: currentScale.y * (1 + factor),
                                                     }, config)
    const boundsRect = widgetBoundsRect(config)

    config.scale = boundsRect ? __.ui.widgetManager.adaptScaleToContainer({
                                                                              ...config,
                                                                              scale: nextScale,
                                                                          }, boundsRect) : nextScale
    config.position = boundsRect ? __.ui.widgetManager.adaptPositionToContainer(config, boundsRect) : config.position

    __.ui.widgetManager.setScale(element, config.scale.x, config.scale.y)
    __.ui.widgetManager.applyPosition(element, config.position)
    await persistWidgetKeyboardChange(widgetId, config)

    return true
}

const isPlusKey = event => event.key === '+'
    || event.code === 'NumpadAdd'
    || event.key?.toLowerCase() === 'plus'
    || (event.code === 'Equal' && (event.ctrlKey || event.shiftKey))

const isMinusKey = event => event.key === '-'
    || event.code === 'Minus'
    || event.code === 'NumpadSubtract'
    || event.key?.toLowerCase() === 'minus'

const widgetKeyboardShortcutAction = event => {
    if (lgs.stores.ui.mainUI.panorama.active
        || lgs.stores.ui.mainUI.rotate.running
        || hasActiveAppShortcutBlocker()
        || isWidgetShortcutEditableTarget(event.target)
        || event.altKey
        || event.metaKey) {
        return null
    }

    const context = selectedWidgetContext()
    if (!context) {
        return null
    }

    const ctrl = event.ctrlKey
    const key = event.key
    const moveStep = ctrl ? WIDGET_FAST_MOVE_STEP : WIDGET_MOVE_STEP
    const scaleStep = ctrl ? WIDGET_FAST_SCALE_STEP : WIDGET_SCALE_STEP

    switch (key) {
        case 'ArrowUp':
            if (event.shiftKey || context.config.draggable === false) {
                return null
            }
            return () => moveSelectedWidget(0, -moveStep)
        case 'ArrowDown':
            if (event.shiftKey || context.config.draggable === false) {
                return null
            }
            return () => moveSelectedWidget(0, moveStep)
        case 'ArrowLeft':
            if (event.shiftKey || context.config.draggable === false) {
                return null
            }
            return () => moveSelectedWidget(-moveStep, 0)
        case 'ArrowRight':
            if (event.shiftKey || context.config.draggable === false) {
                return null
            }
            return () => moveSelectedWidget(moveStep, 0)
    }

    if (isPlusKey(event)) {
        if (isWidgetReduced(context.config) || (!context.config.scalable && !context.config.contextMenu?.canReset)) {
            return null
        }
        return () => resizeSelectedWidget(scaleStep)
    }

    if (isMinusKey(event)) {
        if (event.shiftKey || isWidgetReduced(context.config) || (!context.config.scalable && !context.config.contextMenu?.canReset)) {
            return null
        }
        return () => resizeSelectedWidget(-scaleStep)
    }

    return null
}

/**
 * Build the replay-camera keyboard action when the Cesium map owns focus.
 *
 * @param {KeyboardEvent} event - Browser keyboard event.
 * @returns {Function|null} Replay action, no-op blocker, or null when unrelated.
 */
const replayCameraKeyboardAction = event => {
    const key = replayCameraArrowKeyFrom(event)
    if (!key
        || event.altKey
        || event.metaKey
        || hasActiveAppShortcutBlocker()) {
        return null
    }

    if (!isReplayCameraPreparationActive()) {
        return null
    }

    const replaySettings = lgs.settings?.ui?.replay
    if (!replaySettings?.camera) {
        return () => {
        }
    }

    const camera = lgs.stores.replay?.camera ?? replaySettings.camera
    const rotationStepDegrees = event.ctrlKey
        ? REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.control
        : event.shiftKey
            ? REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.shift
            : REPLAY_CAMERA_KEYBOARD_ROTATION_STEP_DEGREES.normal
    const nextCamera = replayCameraSettingsFromArrowKey(camera, key, rotationStepDegrees)
    if (!nextCamera) {
        return () => {
        }
    }

    return () => {
        lgs.settings.ui.replay.camera = toGlobalReplayCameraSettings(nextCamera)
        const userMode = resolveJourneyReplayUserMode({
            settings: replaySettings,
            replay: lgs.stores.replay,
        })
        if (userMode === REPLAY_USER_MODE_BASIC) {
            lgs.settings.ui.replay = writeBasicReplaySettings(lgs.settings.ui.replay, {
                ...(getBasicReplaySettings(lgs.settings.ui.replay) ?? {}),
                camera: toGlobalReplayCameraSettings(nextCamera),
            })
            syncJourneyBasicReplayCamera(nextCamera)
        }
        else if (userMode === REPLAY_USER_MODE_EXPERT) {
            syncJourneyExpertReplayCamera(nextCamera)
        }
        if (lgs.stores.replay) {
            lgs.stores.replay.camera = nextCamera
            lgs.stores.replay.cameraUpdateSource = 'keyboard'
            lgs.stores.replay.cameraUserAdjusted = true
        }
        return __.ui.replay?.refreshCamera?.({
            preparation:        true,
            suppressMoveEvents: true,
            source:             'keyboard',
        })
    }
}

const installWidgetKeyboardShortcuts = () => {
    const target = APP_SHORTCUT_TARGET()

    if (!target?.addEventListener) {
        return () => {
        }
    }

    const listener = event => {
        const composedPath = event.composedPath?.() ?? []
        // The focused CamBall owns both arrow axes without changing Replay azimuth.
        if (event.target?.closest?.('.replay-camera-cam-ball-pad')
            || composedPath.some(target => target?.closest?.('.replay-camera-cam-ball-pad'))) {
            return
        }
        if ((event.key === 'ArrowUp'
            || event.key === 'ArrowDown'
            || event.key === 'PageUp'
            || event.key === 'PageDown')
            && (event.target?.closest?.('.fix-path-correction-points-list')
                || composedPath.some(target => target?.matches?.('.fix-path-correction-points-list')))) {
            return
        }

        const action = isTimelineKeyboardZoomTarget(event)
            ? null
            : replayCameraKeyboardAction(event) ?? widgetKeyboardShortcutAction(event)

        if (!action) {
            return
        }

        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation?.()

        Promise.resolve(action()).catch(error => {
            console.error('Widget keyboard shortcut failed', error)
        })
    }

    target.addEventListener('keydown', listener, {capture: true})
    return () => target.removeEventListener('keydown', listener, {capture: true})
}

const SHORTCUT_CATALOG_TIMEOUT_MS = 5000

/** Load optional shortcut bindings with a deadline for both headers and body. */
const loadShortcutCatalog = async () => {
    let catalogUrl = null
    let response = null

    try {
        catalogUrl = new URL(
            `/${SHORTCUTS_CATALOG}`,
            globalThis.location?.origin ?? globalThis.document?.baseURI ?? 'http://localhost',
        )
        response = await fetch(catalogUrl, {
            cache:  'no-store',
            signal: AbortSignal.timeout(SHORTCUT_CATALOG_TIMEOUT_MS),
        })
        if (response.ok === false) {
            throw new Error(`Shortcut catalog request failed with HTTP ${response.status}.`)
        }

        const parsed = YAML.parse(await response.text())
        if (!Array.isArray(parsed)) {
            throw new TypeError(`Shortcut catalog must contain a YAML list; received ${parsed === null ? 'null' : typeof parsed}.`)
        }
        const invalidShortcutIndex = parsed.findIndex(shortcut => !shortcut
            || typeof shortcut !== 'object'
            || typeof shortcut.id !== 'string'
            || !Array.isArray(shortcut.keys))
        if (invalidShortcutIndex !== -1) {
            throw new TypeError(`Shortcut catalog entry ${invalidShortcutIndex + 1} must include an ID and a key list.`)
        }

        console.log('[LGS1920][Shortcuts] Shortcut catalog loaded.', {
            url: catalogUrl.toString(),
            count: parsed.length,
        })
        return parsed
    }
    catch (error) {
        console.log('[LGS1920][Shortcuts] Shortcut catalog load failed; shortcuts are disabled for this session.', {
            url: response?.url || catalogUrl?.toString() || SHORTCUTS_CATALOG,
            status: response?.status ?? null,
            contentType: response?.headers?.get?.('content-type') ?? null,
            error,
            message: error?.message ?? String(error),
            stack: error?.stack ?? null,
            cause: error?.cause ?? null,
        })
        return []
    }
}

/** Validated shortcut definitions shared by registration and the information panel. */
export const SHORTCUTS = await loadShortcutCatalog()

const SHORTCUT_ACTIONS = {
    'journey-import':       openJourneyImporter,
    'journey-groups-show':  openJourneyGroups,
    'journey-toolbar-show': toggleJourneyToolbar,
    'journey-hide-others-toggle': toggleHideOtherJourneys,
    'profile-settings-show': openUserProfileSettings,
    'fix-path-show':        openFixPathEditor,
    'replay-management-show': openJourneyReplayManagement,
    'widget-management-show': openWidgetManagement,
    'video-recording':      openJourneyReplayManagement,
    'orbit-toggle':         toggleRotation,
    'orbit-widget-toggle':  toggleOrbitWidgetVisibility,
    'panorama-toggle':      togglePanorama,
    'panorama-widget-toggle': togglePanoramaWidgetVisibility,
    'widget-edit':          editSelectedWidget,
    'widget-remove':        removeSelectedWidget,
    'widget-snapshot': takeWidgetSnapshot,
}

export const installAppShortcuts = (shortcutManager) => {
    if (!shortcutManager) {
        return []
    }

    const removers = SHORTCUTS.filter(shortcut => SHORTCUT_ACTIONS[shortcut.id]).map(shortcut => {
        const action = SHORTCUT_ACTIONS[shortcut.id]

        return shortcutManager.addShortcut(APP_SHORTCUT_TARGET(), shortcut.keys, async (event) => {
            if (hasActiveAppShortcutBlocker()) {
                return
            }

            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation?.()

            try {
                const handled = action?.(event)
                if (!handled) {
                    return
                }
                await handled
            }
            catch (error) {
                console.error(`Shortcut "${shortcut.id}" failed`, error)
            }
        }, {
            focusOnPointerDown: false,
            preventDefault:     false,
            stopPropagation:    false,
        })
    })

    removers.push(installWidgetKeyboardShortcuts())
    return removers
}
