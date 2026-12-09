/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay-preparation-appearance.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-09-30
 * Last modified: 2026-12-09
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {describe, expect, it, vi} from 'vitest'
import {Color, ConstantProperty, EntityCollection, PolylineOutlineMaterialProperty} from 'cesium'
import {fadeJourneyForReplayPreparation} from '@Core/ui/replay/JourneyReplayPreparationAppearance'

describe('replay preparation appearance', () => {
    it('fades journey line materials to 20 percent opacity and restores their properties', () => {
        const color = new ConstantProperty(Color.RED)
        const outlineColor = new ConstantProperty(Color.WHITE)
        const material = new PolylineOutlineMaterialProperty({color, outlineColor})
        const dataSource = {entities: {values: [{polyline: {material}}]}}
        const viewer = {
            dataSources: {getByName: () => [dataSource]},
            scene: {requestRender: vi.fn()},
        }
        const journey = {tracks: new Map([['track-a', {slug: 'track-a'}]])}

        const restore = fadeJourneyForReplayPreparation(viewer, journey)
        expect(material.color.getValue().alpha).toBeCloseTo(0.2)
        expect(material.outlineColor.getValue().alpha).toBeCloseTo(0.2)
        expect(viewer.scene.requestRender).toHaveBeenCalledOnce()

        restore()
        expect(material.color).toBe(color)
        expect(material.outlineColor).toBe(outlineColor)
        expect(viewer.scene.requestRender).toHaveBeenCalledTimes(2)
    })

    it('fades shared dash materials and refreshed underlays until preparation ends', () => {
        const entities = new EntityCollection()
        const dashColor = Color.RED.withAlpha(0.5)
        const dashMaterial = new PolylineOutlineMaterialProperty({color: dashColor})
        entities.add({polyline: {material: dashMaterial}})
        entities.add({polyline: {material: dashMaterial}})
        const underlay = entities.add({polyline: {material: new PolylineOutlineMaterialProperty({color: Color.WHITE})}})
        const viewer = {dataSources: {getByName: () => [{entities}]}}
        const journey = {tracks: new Map([['track-a', {slug: 'track-a'}]])}
        const restore = fadeJourneyForReplayPreparation(viewer, journey)

        expect(dashMaterial.color.getValue().alpha).toBeCloseTo(0.1)
        expect(underlay.polyline.material.color.getValue().alpha).toBeCloseTo(0.2)

        const refreshedMaterial = new PolylineOutlineMaterialProperty({color: Color.BLUE.withAlpha(0.8)})
        underlay.polyline.material = refreshedMaterial
        expect(refreshedMaterial.color.getValue().alpha).toBeCloseTo(0.16)

        restore()
        expect(dashMaterial.color.getValue()).toEqual(dashColor)
        expect(refreshedMaterial.color.getValue().alpha).toBeCloseTo(0.8)
        const newMaterial = new PolylineOutlineMaterialProperty({color: Color.WHITE})
        entities.add({polyline: {material: newMaterial}})
        expect(newMaterial.color.getValue().alpha).toBe(1)
    })

})
