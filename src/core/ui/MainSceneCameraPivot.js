/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: MainSceneCameraPivot.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-24
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {Cartesian2, Cartesian3, Matrix4, SceneMode} from 'cesium'

const pivotsByScene = new WeakMap()
const billboardsByScene = new WeakMap()

/** Register the scene's visual pivot marker so captures can mask its canvas rendering. */
export const registerMainSceneCameraPivotBillboard = (scene, camera, entity) => {
    if (!scene || !camera || !entity) return null
    const state = {
        camera,
        entity,
        visible: entity.show === true,
        captureDepth: 0,
        registered: true,
    }
    const updateVisibility = () => {
        if (!state.registered || billboardsByScene.get(scene) !== state) return
        const visible = state.visible && state.captureDepth === 0
        entity.show = visible
        if (entity.billboard) entity.billboard.show = visible
        scene.requestRender?.()
    }
    billboardsByScene.set(scene, state)

    return {
        setVisible: visible => {
            state.visible = visible === true
            updateVisibility()
        },
        unregister: () => {
            state.registered = false
            if (billboardsByScene.get(scene) === state) billboardsByScene.delete(scene)
        },
    }
}

/** Hide the Cesium pivot marker while a canvas capture is rendered. */
export const withMainSceneCameraPivotBillboardHidden = async (scene, capture) => {
    const state = scene && billboardsByScene.get(scene)
    if (!state?.registered) return capture()
    state.captureDepth++
    const visible = state.visible && state.captureDepth === 0
    state.entity.show = visible
    if (state.entity.billboard) state.entity.billboard.show = visible
    scene.requestRender?.()
    try {
        return await capture()
    }
    finally {
        state.captureDepth = Math.max(0, state.captureDepth - 1)
        if (state.registered && billboardsByScene.get(scene) === state) {
            const restoredVisible = state.visible && state.captureDepth === 0
            state.entity.show = restoredVisible
            if (state.entity.billboard) state.entity.billboard.show = restoredVisible
            scene.requestRender?.()
        }
    }
}

/**
 * Keep the selected map pivot with the Cesium scene rather than a UI widget.
 * @param {Object} scene - Cesium scene that owns the pivot.
 * @param {Object} camera - Cesium camera that owns the pivot.
 * @param {Cartesian3} position - World-space pivot position.
 * @param {Object} [options] - Marker placement and saved screen-position options.
 * @param {Cartesian2|null} [options.screenPosition] - Canvas position to retain during camera adjustments.
 * @param {boolean} [options.snapMarker=false] - Skip the marker's CSS position transition once.
 * @returns {boolean} Whether the pivot was stored.
 */
export const setMainSceneCameraPivot = (scene, camera, position, {screenPosition = null, snapMarker = false} = {}) => {
    if (!scene || !camera || !position) return false
    const pivot = Cartesian3.clone(position)
    if (!pivot) return false
    const savedScreenPosition = screenPosition
        && Number.isFinite(screenPosition.x)
        && Number.isFinite(screenPosition.y)
        ? Cartesian2.clone(screenPosition)
        : null
    pivotsByScene.set(scene, {
        camera,
        position: pivot,
        screenPosition: savedScreenPosition,
        snapMarker: snapMarker === true,
    })
    scene.requestRender?.()
    return true
}

/** Consume a pending request to place the pivot marker without its CSS transition. */
export const consumeMainSceneCameraPivotSnap = (scene, camera) => {
    const state = scene && pivotsByScene.get(scene)
    if (state?.camera !== camera || state.snapMarker !== true) return false
    state.snapMarker = false
    return true
}

/** Return a copy of the pivot only while its original scene camera is active. */
export const getMainSceneCameraPivot = (scene, camera) => {
    const state = scene && pivotsByScene.get(scene)
    return state?.camera === camera ? Cartesian3.clone(state.position) : null
}

/** Return the screen point that the selected pivot should keep during camera adjustments. */
export const getMainSceneCameraPivotScreenPosition = (scene, camera) => {
    const state = scene && pivotsByScene.get(scene)
    return state?.camera === camera && state.screenPosition
        ? Cartesian2.clone(state.screenPosition)
        : null
}

/** Keep an existing pivot, or capture the current viewport center before the camera moves. */
export const ensureMainSceneCameraPivot = (scene, camera) => {
    const currentPivot = getMainSceneCameraPivot(scene, camera)
    if (currentPivot) return currentPivot
    const canvas = scene?.canvas
    const bounds = canvas?.getBoundingClientRect?.()
    const width = canvas?.clientWidth || bounds?.width
    const height = canvas?.clientHeight || bounds?.height
    if (!(width > 0 && height > 0)) return null
    const position = pickMainSceneWorldPosition(scene, camera, new Cartesian2(width / 2, height / 2))
    return position && setMainSceneCameraPivot(scene, camera, position) ? position : null
}

/**
 * Move the active scene pivot to a nearby canvas position without changing its world position.
 * @param {Object} scene - Cesium scene that owns the camera and pivot.
 * @param {Object} camera - Cesium camera that owns the pivot.
 * @param {{x: number, y: number}} offset - Canvas-pixel displacement from the current pivot projection.
 * @returns {boolean} Whether the camera was translated to the new pivot screen position.
 */
export const nudgeMainSceneCameraPivot = (scene, camera, offset) => {
    if (!scene || !camera || scene.mode !== SceneMode.SCENE3D
        || !Number.isFinite(offset?.x) || !Number.isFinite(offset?.y)) return false

    const pivot = getMainSceneCameraPivot(scene, camera)
    const canvas = scene.canvas
    const width = canvas?.clientWidth ?? 0
    const height = canvas?.clientHeight ?? 0
    if (!pivot || !(width > 0 && height > 0)) return false

    const projectedPosition = scene.cartesianToCanvasCoordinates?.(pivot)
    const storedPosition = getMainSceneCameraPivotScreenPosition(scene, camera)
    const currentPosition = projectedPosition
        && Number.isFinite(projectedPosition.x)
        && Number.isFinite(projectedPosition.y)
        ? projectedPosition
        : storedPosition
    if (!currentPosition) return false

    /** Keep the projected target inside the active canvas. */
    const clamp = (value, maximum) => Math.min(maximum, Math.max(0, value))
    const targetPosition = new Cartesian2(
        clamp(currentPosition.x + offset.x, width),
        clamp(currentPosition.y + offset.y, height),
    )
    return recenterMainSceneCameraPivot(scene, camera, targetPosition)
}

/**
 * Pick rendered terrain before depth-buffer surfaces, with depth and ellipsoid fallbacks.
 * @param {Object} scene - Cesium scene.
 * @param {Object} camera - Cesium camera.
 * @param {Cartesian2} screenPosition - Window position to pick.
 * @param {Object|null} [pickRay] - Reusable world-space ray through the window position.
 * @returns {Cartesian3|null} Picked world position, or null when no surface is available.
 */
export const pickMainSceneWorldPosition = (scene, camera, screenPosition, pickRay = null) => {
    if (!scene || !camera || !screenPosition) return null
    const ray = pickRay ?? camera.getPickRay(screenPosition)
    const ellipsoid = scene.globe?.ellipsoid ?? scene.ellipsoid
    let picked = null

    if (ray && scene.globe?.pick) {
        try {
            picked = scene.globe.pick(ray, scene)
        }
        catch {
            picked = null
        }
    }

    if (scene.pickPositionSupported) {
        if (!picked) {
            try {
                picked = scene.pickPosition(screenPosition)
            }
            catch {
                picked = null
            }
        }
    }

    picked ??= camera.pickEllipsoid(screenPosition, ellipsoid)
    return picked && ellipsoid ? Cartesian3.clone(picked) : null
}

/**
 * Translate the camera so its selected world pivot lies on a chosen viewer screen position.
 * @param {Object} scene - Cesium scene that owns the camera and canvas.
 * @param {Object} camera - Cesium camera that owns the stored pivot.
 * @param {Cartesian2|null} [screenPosition=null] - Canvas-local position for the pivot.
 * @returns {boolean} Whether the camera was translated.
 */
export const recenterMainSceneCameraPivot = (scene, camera, screenPosition = null) => {
    if (!scene || !camera || scene.mode !== SceneMode.SCENE3D) return false
    const pivot = getMainSceneCameraPivot(scene, camera)
    const canvas = scene.canvas
    const width = canvas?.clientWidth ?? 0
    const height = canvas?.clientHeight ?? 0
    if (!pivot || !(width > 0 && height > 0)) return false
    const targetScreenPosition = screenPosition ?? new Cartesian2(width / 2, height / 2)
    if (!Number.isFinite(targetScreenPosition.x) || !Number.isFinite(targetScreenPosition.y)) return false
    const targetRay = camera.getPickRay?.(targetScreenPosition)
    const cameraDirection = camera.directionWC
    if (!targetRay?.origin || !targetRay?.direction || !cameraDirection) return false
    const rayDirectionDepth = Cartesian3.dot(targetRay.direction, cameraDirection)
    if (Math.abs(rayDirectionDepth) <= 1e-8) return false
    const pivotFromRayOrigin = Cartesian3.subtract(pivot, targetRay.origin, new Cartesian3())
    const pivotDepth = Cartesian3.dot(pivotFromRayOrigin, cameraDirection) / rayDirectionDepth
    if (!Number.isFinite(pivotDepth) || pivotDepth <= 0) return false
    const targetRayPoint = Cartesian3.add(
        targetRay.origin,
        Cartesian3.multiplyByScalar(targetRay.direction, pivotDepth, new Cartesian3()),
        new Cartesian3(),
    )
    const cameraPosition = camera.positionWC ?? camera.position
    if (!cameraPosition) return false
    const displacement = Cartesian3.subtract(pivot, targetRayPoint, new Cartesian3())
    const state = pivotsByScene.get(scene)
    if (state?.camera === camera) {
        state.screenPosition = Cartesian2.clone(targetScreenPosition, state.screenPosition ?? new Cartesian2())
    }
    if (Cartesian3.magnitudeSquared(displacement) <= 1e-8) return false
    const destination = Cartesian3.add(cameraPosition, displacement, new Cartesian3())
    Matrix4.multiplyByPoint(camera.inverseTransform, destination, camera.position)
    scene.requestRender?.()
    return true
}

/** Clear one scene's pivot when its camera lifecycle is replaced. */
export const clearMainSceneCameraPivot = (scene, camera) => {
    const state = scene && pivotsByScene.get(scene)
    if (!state || (camera && state.camera !== camera)) return false
    pivotsByScene.delete(scene)
    return true
}
