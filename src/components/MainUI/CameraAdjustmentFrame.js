/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentFrame.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-20
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {BASE_ENTITY} from '@Core/constants'
import {layerCreditText, resolveLayerCredit} from '@Core/ui/layerCredits'
import {
    CanvasTexture, DoubleSide, Group, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping,
    SRGBColorSpace, Vector3,
} from 'three'

const GROUND_PLANE_SIZE = 3.9
const MAP_EDGE_ROUND_RADIUS = 0.025
const MAP_EDGE_ROUND_SEGMENTS = 12
const INSCRIPTION_CANVAS_WIDTH = 4096
const INSCRIPTION_CANVAS_HEIGHT = 128
const INSCRIPTION_MAX_FONT_SIZE = 40
const INSCRIPTION_MIN_FONT_SIZE = 24
const INSCRIPTION_LOGO_HEIGHT = 84
const INSCRIPTION_TEXT_BASELINE = INSCRIPTION_CANVAS_HEIGHT / 2
const MAP_SIDE_INSCRIPTION_HEIGHT = 0.11
const MAP_SIDE_INSCRIPTION_BOTTOM_GAP = 0.005
const COMMUNE_FIELDS = ['city', 'town', 'village', 'municipality', 'hamlet']
const LOCALITY_FIELDS = ['locality', 'suburb', 'neighbourhood', 'quarter', 'hamlet', 'name']

export const CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH = 0.14

/**
 * Build a rounded top edge and a uniform vertical wall beneath it.
 * @param {number} top - Sampled terrain height at the map edge.
 * @param {number} base - Lowest terrain height on the map.
 * @returns {{bevel: Array<[number, number]>, wall: Array<[number, number]>}} Edge profiles.
 */
export const cameraAdjustmentSideProfile = (top, base) => {
    const radius = Math.min(MAP_EDGE_ROUND_RADIUS, Math.max(0, (top - base) / 2))
    const bevel = Array.from({length: MAP_EDGE_ROUND_SEGMENTS + 1}, (_, index) => {
        const angle = Math.PI / 2 * index / MAP_EDGE_ROUND_SEGMENTS
        return [radius * Math.sin(angle), top - radius * (1 - Math.cos(angle))]
    })
    const wall = [
        bevel.at(-1),
        [radius, base],
    ]

    return {bevel, wall}
}

/**
 * Resolve the concise name of the active map provider.
 * @param {Object} layerSettings - Active layer settings.
 * @returns {{map: string}} Provider label.
 */
export const resolveCameraAdjustmentProviderLabels = layerSettings => {
    const resolveProviderName = type => {
        const layerId = layerSettings?.[type]
        const provider = layerSettings?.providers?.find(candidate =>
            candidate?.layers?.some(layer => layer?.id === layerId),
        )
        const layer = provider?.layers?.find(candidate => candidate?.id === layerId)
        const credit = resolveLayerCredit(layer, provider)
        return provider?.name || provider?.fullname || layer?.name || layerCreditText(credit) || layerId || ''
    }

    return {
        map: resolveProviderName(BASE_ENTITY),
    }
}

/**
 * Resolve commune, locality and country labels from a reverse-geocoded map feature.
 * @param {Object|null} feature - Reverse-geocoded feature.
 * @returns {{commune: string, locality: string, country: string}} Place labels.
 */
export const resolveCameraAdjustmentPlaceLabels = feature => {
    const properties = feature?.properties ?? {}
    const address = properties.address ?? {}
    const readName = fields => fields
        .map(field => properties[field] ?? address[field])
        .find(value => typeof value === 'string' && value.trim())?.trim() ?? ''
    const commune = readName(COMMUNE_FIELDS)
    const locality = readName(LOCALITY_FIELDS)
    const country = readName(['country'])

    return {
        commune,
        locality: locality.toLocaleLowerCase() === commune.toLocaleLowerCase() ? '' : locality,
        country,
    }
}

/**
 * Fit provider or place text into a narrow map-side inscription.
 * @param {CanvasRenderingContext2D} context - Canvas drawing context.
 * @param {string} text - Inscription to draw.
 * @param {number} left - Left edge of the available text area.
 * @param {number} maximumWidth - Maximum text width.
 * @param {CanvasTextAlign} align - Horizontal text alignment.
 * @param {number} baseline - Vertical text position.
 * @returns {boolean} Whether the inscription fits and was drawn.
 */
const drawFittedText = (context, text, left, maximumWidth, align = 'left', baseline = INSCRIPTION_CANVAS_HEIGHT / 2) => {
    if (!text) {
        return false
    }

    for (let fontSize = INSCRIPTION_MAX_FONT_SIZE; fontSize >= INSCRIPTION_MIN_FONT_SIZE; fontSize -= 2) {
        context.font = `600 ${fontSize}px system-ui, sans-serif`
        if (context.measureText(text).width <= maximumWidth) {
            context.textAlign = align
            const textX = align === 'center' ? left + maximumWidth / 2 : align === 'right' ? left + maximumWidth : left
            context.fillText(text, textX, baseline)
            return true
        }
    }

    return false
}

/**
 * Create transparent labels positioned on the vertical map sides.
 * @param {Document} document - Owner document for canvas and logo image.
 * @param {Object} providerLabels - Base-map provider name.
 * @param {Object} placeLabels - Commune, locality and country names.
 * @param {Function} onTextureUpdate - Request a scene render after labels update.
 * @returns {{group: Group, update: Function, setSideBaseHeight: Function, dispose: Function}} Map-side label resources.
 */
export const createCameraAdjustmentMapSideLabels = (document, providerLabels, placeLabels, onTextureUpdate) => {
    const group = new Group()
    group.name = 'replay-map-side-inscriptions'
    let disposed = false
    const logo = new document.defaultView.Image()
    const sideLabels = []

    const createSideLabel = (name, position, widthAxis, normalAxis, draw, width = GROUND_PLANE_SIZE - 0.12) => {
        const canvas = document.createElement('canvas')
        canvas.width = INSCRIPTION_CANVAS_WIDTH
        canvas.height = INSCRIPTION_CANVAS_HEIGHT
        const context = canvas.getContext('2d', {willReadFrequently: true})
        if (!context) {
            return
        }

        const texture = new CanvasTexture(canvas)
        texture.colorSpace = SRGBColorSpace
        texture.wrapT = RepeatWrapping
        texture.minFilter = LinearFilter
        texture.generateMipmaps = false
        const bumpCanvas = document.createElement('canvas')
        bumpCanvas.width = INSCRIPTION_CANVAS_WIDTH
        bumpCanvas.height = INSCRIPTION_CANVAS_HEIGHT
        const bumpContext = bumpCanvas.getContext('2d')
        const bumpTexture = new CanvasTexture(bumpCanvas)
        bumpTexture.wrapT = RepeatWrapping
        bumpTexture.minFilter = LinearFilter
        bumpTexture.generateMipmaps = false
        const material = new MeshStandardMaterial({
            map: texture,
            bumpMap: bumpTexture,
            bumpScale: 0.0025,
            color: 0xffffff,
            transparent: true,
            depthWrite: false,
            metalness: 0,
            roughness: 0.92,
            side: DoubleSide,
            toneMapped: false,
        })
        const sideLabel = new Mesh(new PlaneGeometry(
            width,
            MAP_SIDE_INSCRIPTION_HEIGHT,
        ), material)
        sideLabel.name = name
        sideLabel.position.set(...position)
        const orientation = new Matrix4().makeBasis(widthAxis, new Vector3(0, 0, 1), normalAxis)
        sideLabel.quaternion.setFromRotationMatrix(orientation)
        sideLabel.userData.inscriptionRows = 1
        sideLabel.renderOrder = 4
        group.add(sideLabel)
        sideLabels.push(sideLabel)

        const redraw = () => {
            context.clearRect(0, 0, canvas.width, canvas.height)
            context.shadowColor = 'rgba(0, 0, 0, 0.55)'
            context.shadowBlur = 2
            context.shadowOffsetX = 1
            context.shadowOffsetY = 1
            context.fillStyle = '#17120c'
            context.textBaseline = 'middle'
            draw(context)
            if (bumpContext) {
                const colorPixels = context.getImageData(0, 0, canvas.width, canvas.height)
                const bumpPixels = bumpContext.createImageData(canvas.width, canvas.height)
                for (let index = 0; index < colorPixels.data.length; index += 4) {
                    const depth = Math.round(colorPixels.data[index + 3] * 0.2)
                    const height = 150 - depth
                    bumpPixels.data[index] = height
                    bumpPixels.data[index + 1] = height
                    bumpPixels.data[index + 2] = height
                    bumpPixels.data[index + 3] = 255
                }
                bumpContext.putImageData(bumpPixels, 0, 0)
                bumpTexture.needsUpdate = true
            }
            texture.needsUpdate = true
            onTextureUpdate()
        }
        redraw()
        return redraw
    }

    const redraws = []
    const redrawAll = () => {
        redraws.forEach(redraw => redraw?.())
    }
    const drawInscription = context => {
        if (logo.complete && logo.naturalWidth > 0) {
            const logoHeight = INSCRIPTION_LOGO_HEIGHT
            const logoWidth = logoHeight * logo.naturalWidth / logo.naturalHeight
            context.drawImage(logo, 24, (INSCRIPTION_CANVAS_HEIGHT - logoHeight) / 2, logoWidth, logoHeight)
        }

        const mapLayer = providerLabels?.map ? `Map Layer : ${providerLabels.map}` : ''
        const place = [placeLabels?.locality, placeLabels?.commune, placeLabels?.country]
            .filter(Boolean)
            .join('  ·  ')
        const logoWidth = logo.complete && logo.naturalWidth > 0
            ? INSCRIPTION_LOGO_HEIGHT * logo.naturalWidth / logo.naturalHeight
            : INSCRIPTION_LOGO_HEIGHT
        const textLeft = 24 + logoWidth + 32
        const availableTextWidth = INSCRIPTION_CANVAS_WIDTH - textLeft - 24
        drawFittedText(context, mapLayer, textLeft, availableTextWidth, 'left', INSCRIPTION_TEXT_BASELINE)
        drawFittedText(context, place, textLeft, availableTextWidth, 'right', INSCRIPTION_TEXT_BASELINE)
    }
    const halfPlane = GROUND_PLANE_SIZE / 2
    const sideOffset = halfPlane + MAP_EDGE_ROUND_RADIUS + 0.001
    const sideDefinitions = [
        ['north', [0, sideOffset, 0], new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
        ['south', [0, -sideOffset, 0], new Vector3(1, 0, 0), new Vector3(0, -1, 0)],
        ['east', [sideOffset, 0, 0], new Vector3(0, 1, 0), new Vector3(1, 0, 0)],
        ['west', [-sideOffset, 0, 0], new Vector3(0, -1, 0), new Vector3(-1, 0, 0)],
    ]
    sideDefinitions.forEach(([name, position, widthAxis, normalAxis]) => {
        const redraw = createSideLabel(
            `replay-map-side-${String(name)}-inscription`, position, widthAxis, normalAxis, drawInscription,
        )
        redraws.push(redraw)
    })

    logo.onload = () => {
        if (!disposed) {
            redrawAll()
        }
    }
    logo.onerror = () => {
        if (!disposed) {
            console.warn('Unable to load the LGS1920 logo for the camera-adjustment map sides')
        }
    }
    logo.src = '/assets/logo/logo.svg'

    /** Redraw provider and place labels when their source data changes. */
    const update = (nextProviderLabels, nextPlaceLabels) => {
        providerLabels = nextProviderLabels
        placeLabels = nextPlaceLabels
        redrawAll()
    }

    /** Place one side inscription near the bottom of the sampled vertical wall. */
    const setSideBaseHeight = (baseHeight, groundGeometry) => {
        const grid = groundGeometry?.userData?.reliefGrid
        const {heights, segments} = grid ?? {heights: [], segments: 0}
        const stride = segments + 1
        const edgeIndices = [
            Array.from({length: stride}, (_, index) => segments * stride + index),
            Array.from({length: stride}, (_, index) => index),
            Array.from({length: stride}, (_, index) => index * stride + segments),
            Array.from({length: stride}, (_, index) => index * stride),
        ]
        sideLabels.forEach((label, index) => {
            const edgeHeights = edgeIndices[index].map(vertex => heights[vertex]).filter(Number.isFinite)
            const top = edgeHeights.length ? Math.min(...edgeHeights) : baseHeight + CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH
            const wallBottom = baseHeight + MAP_SIDE_INSCRIPTION_BOTTOM_GAP
            const wallTop = top - MAP_EDGE_ROUND_RADIUS
            const availableHeight = Math.max(0, wallTop - wallBottom)
            const inscriptionHeight = Math.min(MAP_SIDE_INSCRIPTION_HEIGHT, availableHeight)
            label.scale.y = inscriptionHeight / MAP_SIDE_INSCRIPTION_HEIGHT
            label.userData.inscriptionRows = 1
            label.material.map.repeat.y = 1
            label.material.bumpMap.repeat.y = 1
            label.position.z = wallBottom + inscriptionHeight / 2
        })
    }

    setSideBaseHeight(-CAMERA_ADJUSTMENT_MAP_SIDE_DEPTH)

    /** Stop pending logo callbacks; scene teardown releases the GPU textures. */
    const dispose = () => {
        disposed = true
        logo.onload = null
        logo.onerror = null
        logo.src = ''
    }

    return {group, update, setSideBaseHeight, dispose}
}
