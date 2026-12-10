/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CameraAdjustmentDrone.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-10
 * Last modified: 2026-12-10
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry,
    Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Path, Shape,
    SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const PETROL_FINISHES = [0x4f8190, 0x365966].map(hex => new Color(hex).getHSL({}, SRGBColorSpace))
const PETROL_LOGO_COLOR = 0x4f8190
const DRONE_CANOPY_WIDTH = 0.27
const DRONE_CANOPY_DEPTH = 0.31
const DRONE_CAMERA_GIMBAL_LIMIT = Math.PI / 4

/**
 * Resolve the body and gimbal yaw needed to keep the camera aimed at a route-relative target.
 * @param {number} cameraBearing - Bearing from the target to the drone, in radians from +X.
 * @param {number} routeHeading - Route direction, in radians from +X.
 * @returns {{bodyYaw: number, cameraGimbalYaw: number}} Three.js yaw angles for the body and camera.
 */
export const resolveDroneCameraOrientation = (cameraBearing, routeHeading = 0) => {
    const relativeSightAngle = Math.atan2(
        Math.sin(cameraBearing - routeHeading),
        Math.cos(cameraBearing - routeHeading),
    )
    // Let the gimbal carry the first 45 degrees, then turn the body through the remaining sight angle.
    const gimbalAngle = Math.max(
        -DRONE_CAMERA_GIMBAL_LIMIT,
        Math.min(DRONE_CAMERA_GIMBAL_LIMIT, relativeSightAngle),
    )
    const reverseRouteYaw = Math.atan2(-Math.cos(routeHeading), -Math.sin(routeHeading))
    const bodyYaw = reverseRouteYaw - (relativeSightAngle - gimbalAngle)

    return {
        bodyYaw: Math.atan2(Math.sin(bodyYaw), Math.cos(bodyYaw)),
        cameraGimbalYaw: -gimbalAngle,
    }
}

/** Match the petrol finishes in saturation and lightness while rotating to the brand complement. */
const applyAccentColors = (materials, brandColor, brandFamily) => {
    const {h: hue, s: saturation} = brandColor.getHSL({}, SRGBColorSpace)
    const neutral = brandFamily === 'gray' || saturation < 0.05
    // Anonymous custom colors still use the original pairing when they are gold.
    const keepPetrol = brandFamily === 'yellow' || (!brandFamily && !neutral && hue >= 1 / 12 && hue <= 1 / 6)
    materials.forEach((material, index) => {
        const {h, s, l} = PETROL_FINISHES[index]
        material.color.setHSL(keepPetrol ? h : hue + 0.5, neutral && !keepPetrol ? 0 : s, l, SRGBColorSpace)
    })
}

/** Loft a swept arm with a rounded leading edge and a tapered trailing edge. */
const createArmGeometry = (motorX, motorZ) => {
    const side = Math.sign(motorX)
    const end = Math.sign(motorZ)
    const centerline = new CatmullRomCurve3([
        new Vector3(side * 0.075, 0.004, end * 0.055),
        new Vector3(side * 0.142, 0.012, end * 0.092),
        new Vector3(motorX * 0.71, 0.017, motorZ * 0.49),
        new Vector3(motorX * 0.88, 0.024, motorZ * 0.77),
        new Vector3(motorX, 0.038, motorZ),
        new Vector3(motorX + side * 0.035, 0.042, motorZ + end * 0.031),
    ])
    const sections = new CatmullRomCurve3([
        new Vector3(0.076, 0.029, 0),
        new Vector3(0.058, 0.020, 0),
        new Vector3(0.034, 0.014, 0),
        new Vector3(0.029, 0.011, 0),
        new Vector3(0.048, 0.016, 0),
        new Vector3(0.006, 0.004, 0),
    ])
    const rows = 30
    const sides = 16
    const positions = []
    const indices = []
    const geometry = new BufferGeometry()
    const sectionAngles = Array.from({length: sides}, (_, segment) => segment * Math.PI * 2 / sides)

    let row = 0
    while (row <= rows) {
        const progress = row / rows
        const center = centerline.getPoint(progress)
        const direction = centerline.getTangent(progress).setY(0).normalize()
        const {x: halfWidth, y: halfHeight} = sections.getPoint(progress)
        sectionAngles.forEach((angle, segment) => {
            const chordPosition = Math.cos(angle)
            const aft = (1 + side * chordPosition) / 2
            const across = halfWidth * chordPosition
            const up = halfHeight * Math.sin(angle) * (1.3 - 0.75 * aft)
            positions.push(center.x + across * direction.z, center.y + up, center.z - across * direction.x)
            if (row < rows) {
                const first = row * sides + segment
                const next = row * sides + ((segment + 1) % sides)
                indices.push(first, next, first + sides, next, next + sides, first + sides)
            }
        })
        row += 1
    }

    // Both gold bands follow the arm surface at the same stations on all four arms.
    const indicesPerRow = sides * 6
    const bandEnds = [12, 14, 16, 18, rows]
    let start = 0
    bandEnds.forEach((endRow, band) => {
        geometry.addGroup(start * indicesPerRow, (endRow - start) * indicesPerRow, band % 2)
        start = endRow
    })

    const capStart = indices.length
    let segment = 1
    while (segment < sides - 1) {
        indices.push(0, segment + 1, segment)
        indices.push(rows * sides, rows * sides + segment, rows * sides + segment + 1)
        segment += 1
    }
    geometry.addGroup(capStart, indices.length - capStart, 0)
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
}

/** Prepare the canopy finish and a transparent, petrol-blue logo overlay. */
const createCanopyMaterial = bodyMaterial => {
    const material = bodyMaterial.clone()
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) {
        return {logoMaterial: null, material}
    }

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    const logoCanvas = document.createElement('canvas')
    logoCanvas.width = canvas.width
    logoCanvas.height = canvas.height
    const logoContext = logoCanvas.getContext('2d')
    const logoTexture = new CanvasTexture(logoCanvas)
    logoTexture.colorSpace = SRGBColorSpace
    logoTexture.anisotropy = 4
    const logoMaterial = new MeshStandardMaterial({
        color: 0xffffff,
        map: logoTexture,
        transparent: true,
        metalness: 0.18,
        roughness: 0.46,
        bumpScale: -0.002,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
    })
    const bumpCanvas = document.createElement('canvas')
    bumpCanvas.width = canvas.width
    bumpCanvas.height = canvas.height
    const bumpContext = bumpCanvas.getContext('2d')
    if (bumpContext) {
        bumpContext.fillStyle = '#a0a0a0'
        bumpContext.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height)
    }
    const bumpTexture = new CanvasTexture(bumpCanvas)
    bumpTexture.anisotropy = 4
    logoMaterial.bumpMap = bumpTexture
    material.map = texture
    material.emissiveMap = texture
    material.bumpMap = bumpTexture
    material.bumpScale = 0.003

    const image = new Image()
    /** Detach image callbacks after loading or scene disposal. */
    const releaseImage = () => {
        image.onload = null
        image.onerror = null
        texture.removeEventListener('dispose', releaseImage)
        logoTexture.removeEventListener('dispose', releaseImage)
        bumpTexture.removeEventListener('dispose', releaseImage)
    }
    texture.addEventListener('dispose', releaseImage)
    logoTexture.addEventListener('dispose', releaseImage)
    bumpTexture.addEventListener('dispose', releaseImage)
    image.onerror = releaseImage
    image.onload = () => {
        const height = canvas.height * 0.4
        const width = height * canvas.width / canvas.height * DRONE_CANOPY_DEPTH / DRONE_CANOPY_WIDTH
        const x = (canvas.width - width) / 2
        const y = (canvas.height - height) / 2
        logoContext?.drawImage(image, x, y, width, height)

        const logoPixels = logoContext?.getImageData(0, 0, canvas.width, canvas.height)
        if (logoPixels && logoContext) {
            const red = (PETROL_LOGO_COLOR >> 16) & 0xff
            const green = (PETROL_LOGO_COLOR >> 8) & 0xff
            const blue = PETROL_LOGO_COLOR & 0xff
            for (let index = 0; index < logoPixels.data.length; index += 4) {
                const sourceRed = logoPixels.data[index]
                const sourceGreen = logoPixels.data[index + 1]
                const sourceBlue = logoPixels.data[index + 2]
                if (logoPixels.data[index + 3] > 0 && sourceRed > sourceGreen * 1.25 && sourceGreen > sourceBlue * 1.35) {
                    logoPixels.data[index] = red
                    logoPixels.data[index + 1] = green
                    logoPixels.data[index + 2] = blue
                } else {
                    logoPixels.data[index] = 0
                    logoPixels.data[index + 1] = 0
                    logoPixels.data[index + 2] = 0
                    logoPixels.data[index + 3] = 0
                }
            }
            logoContext.putImageData(logoPixels, 0, 0)
            logoTexture.needsUpdate = true
        }

        if (bumpContext) {
            const silhouette = document.createElement('canvas')
            silhouette.width = canvas.width
            silhouette.height = canvas.height
            const silhouetteContext = silhouette.getContext('2d')
            if (silhouetteContext && logoContext) {
                silhouetteContext.drawImage(logoCanvas, 0, 0)
                silhouetteContext.globalCompositeOperation = 'source-in'
                silhouetteContext.fillStyle = '#555555'
                silhouetteContext.fillRect(0, 0, silhouette.width, silhouette.height)
                bumpContext.fillStyle = '#a0a0a0'
                bumpContext.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height)
                bumpContext.drawImage(silhouette, 0, 0)
                bumpTexture.needsUpdate = true
            }
        }
        releaseImage()
    }
    image.src = '/assets/logo/logo.svg'
    return {logoMaterial, material}
}

/** Project the logo straight down onto the curved upper surface of the canopy. */
const createDroneCanopy = (material, logoMaterial) => {
    const geometry = new SphereGeometry(1, 32, 24)
    geometry.scale(0.135, 0.065, 0.155)
    const positions = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    let index = 0
    while (index < positions.count) {
        uv.setXY(index,
            0.5 + positions.getX(index) / DRONE_CANOPY_WIDTH,
            0.5 - positions.getZ(index) / DRONE_CANOPY_DEPTH,
        )
        index += 1
    }
    const canopy = new Mesh(geometry, material)
    canopy.name = 'drone-canopy'
    canopy.position.set(0, 0.045, 0.045)
    if (logoMaterial) {
        const logoGeometry = geometry.clone()
        logoGeometry.scale(1.006, 1.006, 1.006)
        const logo = new Mesh(logoGeometry, logoMaterial)
        logo.name = 'drone-canopy-logo'
        logo.renderOrder = 1
        canopy.add(logo)
    }
    return canopy
}

/** Create a slim swept landing frame with rounded transitions into the runner. */
const createLandingSkid = side => {
    // The profile is drawn in the longitudinal plane before being splayed outward.
    const profile = new Shape()
    profile.moveTo(-0.112, -0.024)
    profile.bezierCurveTo(-0.134, -0.031, -0.131, -0.052, -0.141, -0.071)
    profile.bezierCurveTo(-0.151, -0.099, -0.168, -0.144, -0.183, -0.17)
    profile.quadraticCurveTo(-0.195, -0.19, -0.166, -0.191)
    profile.lineTo(0.166, -0.191)
    profile.quadraticCurveTo(0.195, -0.19, 0.183, -0.17)
    profile.bezierCurveTo(0.168, -0.144, 0.151, -0.099, 0.141, -0.071)
    profile.bezierCurveTo(0.131, -0.052, 0.134, -0.031, 0.112, -0.024)
    profile.closePath()

    const opening = new Path()
    opening.moveTo(-0.096, -0.047)
    opening.lineTo(0.096, -0.047)
    opening.quadraticCurveTo(0.11, -0.048, 0.119, -0.077)
    opening.bezierCurveTo(0.133, -0.109, 0.147, -0.147, 0.159, -0.164)
    opening.quadraticCurveTo(0.165, -0.173, 0.149, -0.173)
    opening.lineTo(-0.149, -0.173)
    opening.quadraticCurveTo(-0.165, -0.173, -0.159, -0.164)
    opening.bezierCurveTo(-0.147, -0.147, -0.133, -0.109, -0.119, -0.077)
    opening.quadraticCurveTo(-0.11, -0.048, -0.096, -0.047)
    opening.closePath()
    profile.holes.push(opening)

    const depth = 0.017
    const geometry = new ExtrudeGeometry(profile, {
        bevelThickness: 0.0035,
        bevelSize: 0.003,
        bevelSegments: 2,
        curveSegments: 6,
        depth,
    })
    geometry.translate(0, 0, -depth / 2)
    geometry.rotateY(-Math.PI / 2)
    const vertices = geometry.getAttribute('position')
    let index = 0
    while (index < vertices.count) {
        const splay = (-0.024 - vertices.getY(index)) * 0.64
        vertices.setX(index, vertices.getX(index) + side * (0.117 + splay))
        index += 1
    }
    geometry.computeVertexNormals()
    return geometry
}

/** Build a shaded quadcopter model whose nose points along its local +Z axis. */
export const createDroneModel = (brandColor, brandFamily) => {
    const drone = new Group()
    drone.name = 'replay-drone'
    drone.rotation.order = 'YXZ'
    drone.scale.setScalar(0.7)
    const visualGroup = new Group()
    visualGroup.name = 'drone-visual-model'
    drone.add(visualGroup)
    const bodyMaterial = new MeshStandardMaterial({metalness: 0.62, roughness: 0.24})
    bodyMaterial.emissiveIntensity = 0.045
    const frameMaterial = new MeshStandardMaterial({color: 0x27343e, metalness: 0.25, roughness: 0.48})
    const accentMaterial = new MeshStandardMaterial({metalness: 0.58, roughness: 0.25})
    const motorMaterial = new MeshStandardMaterial({metalness: 0.32, roughness: 0.46})
    const rotorMaterial = new MeshStandardMaterial({color: 0xd8e2e8, metalness: 0.72, roughness: 0.18})
    const ringSupportMaterial = new MeshStandardMaterial({color: brandColor, metalness: 0, roughness: 0.96})
    const lensMaterial = new MeshStandardMaterial({color: 0x16212b, metalness: 0.5, roughness: 0.18})
    const ringSupportGeometry = new RoundedBoxGeometry(0.102, 0.012, 0.018, 3, 0.003)

    const body = new Mesh(new RoundedBoxGeometry(0.35, 0.09, 0.25, 4, 0.035), bodyMaterial)
    body.name = 'drone-body'
    visualGroup.add(body)

    for (const side of [-1, 1]) {
        const sideStripe = new Mesh(new RoundedBoxGeometry(0.24, 0.025, 0.014, 3, 0.006), accentMaterial)
        sideStripe.name = 'drone-body-side-stripe'
        sideStripe.position.set(0, -0.005, side * 0.126)
        visualGroup.add(sideStripe)
    }

    const {logoMaterial, material: canopyMaterial} = createCanopyMaterial(bodyMaterial)
    visualGroup.add(createDroneCanopy(canopyMaterial, logoMaterial))

    const padGeometry = new RoundedBoxGeometry(0.029, 0.009, 0.049, 3, 0.004)
    const landingBandGeometry = new TorusGeometry(0.013, 0.011, 6, 16)
    const landingFootPaths = [-1, 1].map(side => new CatmullRomCurve3([
        new Vector3(side * 0.13, -0.045, 0.129),
        new Vector3(side * 0.145, -0.085, 0.148),
        new Vector3(side * 0.17, -0.13, 0.168),
    ]))
    const landingBandPositions = [0.64, 0.86]
    for (const side of [-1, 1]) {
        const skid = new Mesh(createLandingSkid(side), accentMaterial)
        skid.name = 'drone-landing-skid'
        visualGroup.add(skid)

        for (const end of [-1, 1]) {
            const pad = new Mesh(padGeometry, frameMaterial)
            pad.name = 'drone-landing-pad'
            pad.position.set(side * 0.224, -0.192, end * 0.143)
            visualGroup.add(pad)
        }

        const frontFootPath = landingFootPaths[side > 0 ? 1 : 0]
        landingBandPositions.forEach(progress => {
            const band = new Mesh(landingBandGeometry, bodyMaterial)
            band.name = 'drone-landing-foot-band'
            band.position.copy(frontFootPath.getPoint(progress))
            band.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), frontFootPath.getTangent(progress).normalize())
            visualGroup.add(band)
        })
    }

    const propellerShape = new Shape()
    propellerShape.moveTo(-0.008, 0.016)
    propellerShape.bezierCurveTo(-0.012, 0.045, -0.022, 0.092, -0.041, 0.145)
    propellerShape.bezierCurveTo(-0.048, 0.163, -0.043, 0.171, -0.032, 0.164)
    propellerShape.bezierCurveTo(-0.004, 0.139, 0.014, 0.091, 0.022, 0.046)
    propellerShape.bezierCurveTo(0.025, 0.029, 0.018, 0.018, 0.008, 0.016)
    propellerShape.quadraticCurveTo(0.002, 0.013, -0.008, 0.016)
    const propellerGeometry = new ExtrudeGeometry(propellerShape, {
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.0015,
        bevelThickness: 0.001,
        curveSegments: 8,
        depth: 0.005,
        steps: 1,
    })
    propellerGeometry.rotateX(Math.PI / 2)

    const motorPositions = [
        [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3],
    ]
    const armMaterials = [accentMaterial, bodyMaterial]
    motorPositions.forEach(([x, z], rotorIndex) => {
        const arm = new Mesh(createArmGeometry(x, z), armMaterials)
        arm.name = 'drone-frame-arm'
        visualGroup.add(arm)

        const motor = new Mesh(new CylinderGeometry(0.052, 0.06, 0.075, 12), motorMaterial)
        motor.name = 'drone-motor'
        motor.position.set(x, 0.045, z)
        visualGroup.add(motor)

        const propellerHeight = 0.104
        const rotationDirection = rotorIndex % 2 === 0 ? 1 : -1
        const motorShaft = new Mesh(new CylinderGeometry(0.018, 0.018, 0.046, 12), rotorMaterial)
        motorShaft.name = 'drone-motor-shaft'
        motorShaft.position.set(x, 0.097, z)
        visualGroup.add(motorShaft)

        const rotorHub = new Mesh(new SphereGeometry(0.027, 16, 12), accentMaterial)
        rotorHub.name = 'drone-rotor-hub'
        rotorHub.position.set(x, 0.112, z)
        visualGroup.add(rotorHub)

        for (const bladeIndex of [0, 1]) {
            const propeller = new Mesh(propellerGeometry, rotorMaterial)
            propeller.name = 'drone-propeller'
            propeller.position.set(x, propellerHeight, z)
            const rotationPhase = bladeIndex * Math.PI + rotorIndex * Math.PI / 4
            propeller.rotation.y = rotationPhase
            propeller.userData.rotationPhase = rotationPhase
            propeller.userData.rotationDirection = rotationDirection
            visualGroup.add(propeller)
        }

        const rotorRing = new Mesh(new TorusGeometry(0.16, 0.006, 5, 24), bodyMaterial)
        rotorRing.name = 'drone-rotor-ring'
        rotorRing.rotation.x = Math.PI / 2
        rotorRing.position.set(x, 0.07, z)
        visualGroup.add(rotorRing)

        const armAngle = Math.atan2(z, x)
        const ringCenter = new Vector3(x, 0.07, z)
        for (const supportOffset of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
            const supportAngle = armAngle + Math.PI + supportOffset
            const supportDirection = new Vector3(Math.cos(supportAngle), 0, Math.sin(supportAngle))
            const ringSupport = new Mesh(ringSupportGeometry, ringSupportMaterial)
            ringSupport.name = 'drone-rotor-ring-support'
            ringSupport.position.copy(ringCenter).addScaledVector(supportDirection, 0.103)
            ringSupport.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), supportDirection)
            ringSupport.castShadow = true
            ringSupport.receiveShadow = true
            visualGroup.add(ringSupport)
        }
    })

    const gimbal = new Mesh(new SphereGeometry(0.045, 12, 10), frameMaterial)
    gimbal.scale.set(1, 0.8, 1)
    const cameraGimbal = new Group()
    cameraGimbal.rotation.order = 'YXZ'
    cameraGimbal.position.set(0, -0.075, 0.13)
    cameraGimbal.add(gimbal)
    const cameraLens = new Mesh(new SphereGeometry(0.022, 12, 10), lensMaterial)
    cameraLens.name = 'drone-camera-lens'
    cameraLens.position.set(0, 0, 0.04)
    cameraGimbal.add(cameraLens)
    visualGroup.add(cameraGimbal)

    const brandMaterials = [bodyMaterial, canopyMaterial]
    const accents = [accentMaterial, motorMaterial]

    /** Recolor the existing shell, stripes and accent parts when the active theme changes. */
    const updateBrandColor = (color, family) => {
        for (const material of brandMaterials) {
            material.color.copy(color)
            material.emissive.copy(color)
        }
        ringSupportMaterial.color.copy(color)
        applyAccentColors(accents, color, family)
    }

    updateBrandColor(brandColor, brandFamily)
    return {cameraGimbal, cameraLens, drone, droneVisual: visualGroup, updateBrandColor}
}
