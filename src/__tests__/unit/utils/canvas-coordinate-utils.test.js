/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: canvas-coordinate-utils.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-22
 * Last modified: 2026-12-22
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {describe, expect, it} from 'vitest'
import {canvasToClientCoordinates, clientToCanvasCoordinates} from '@Utils/cesium/CanvasCoordinateUtils'

describe('canvas coordinate conversion', () => {
    it('converts between canvas-local and client coordinates when the canvas is scaled', () => {
        const canvas = {
            clientWidth: 800,
            clientHeight: 600,
            getBoundingClientRect: () => ({left: 140, top: 70, width: 400, height: 300}),
        }

        expect(canvasToClientCoordinates(canvas, {x: 400, y: 300})).toEqual({x: 340, y: 220})
        expect(clientToCanvasCoordinates(canvas, {x: 340, y: 220})).toEqual({x: 400, y: 300})
    })

    it('returns null when the canvas has no measurable bounds', () => {
        const canvas = {clientWidth: 0, clientHeight: 0, getBoundingClientRect: () => ({width: 0, height: 0})}

        expect(canvasToClientCoordinates(canvas, {x: 1, y: 1})).toBeNull()
        expect(clientToCanvasCoordinates(canvas, {x: 1, y: 1})).toBeNull()
    })
})
