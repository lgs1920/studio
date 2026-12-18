/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: widget-clone-utils.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-18
 * Last modified: 2026-12-18
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {describe, expect, it} from 'vitest'
import {cloneSerializableWidgetValue, offsetWidgetPositionData} from '@Core/ui/widget-manager/widgetCloneUtils'

describe('widget clone utilities', () => {
    it('creates detached JSON-compatible configuration copies', () => {
        const source = {text: {content: 'Source'}}
        const clone = cloneSerializableWidgetValue(source)

        clone.text.content = 'Clone'

        expect(source.text.content).toBe('Source')
        expect(clone).toEqual({text: {content: 'Clone'}})
    })

    it('offsets copied geometry while keeping the widget inside the board', () => {
        const source = {
            leftRatio: 50,
            topRatio: 50,
            width: 120,
            height: 80,
            scale: {x: 1, y: 1},
            rotate: 0,
        }

        const clone = offsetWidgetPositionData(source, {width: 800, height: 600})
        const edgeClone = offsetWidgetPositionData({...source, leftRatio: 96, topRatio: 96}, {width: 800, height: 600})

        expect(clone.leftRatio).toBeGreaterThan(source.leftRatio)
        expect(clone.topRatio).toBeGreaterThan(source.topRatio)
        expect(edgeClone.leftRatio).toBeLessThan(96)
        expect(edgeClone.topRatio).toBeLessThan(96)
        expect(source.leftRatio).toBe(50)
        expect(source.topRatio).toBe(50)
    })

    it('leaves geometry unchanged when dimensions are unavailable', () => {
        const source = {leftRatio: 42, topRatio: 37}

        expect(offsetWidgetPositionData(source, {width: 800, height: 600})).toEqual(source)
    })

    it('returns null when configuration data cannot be serialized', () => {
        const source = {}
        source.self = source

        expect(cloneSerializableWidgetValue(source)).toBeNull()
    })
})
