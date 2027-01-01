/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: aurora-shader.test.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-01
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    AURORA_CURTAIN_LAYER_LIFT,
    auroraShader,
    getAuroraCurtainLayerLift,
} from '@Core/ui/clouds/AuroraShader'
import {describe, expect, it} from 'vitest'

describe('aurora curtain height distribution', () => {
    it('raises alternating curtains and leaves the layers between them near the horizon', () => {
        expect([0, 1, 2, 3, 4].map(getAuroraCurtainLayerLift)).toEqual([
            AURORA_CURTAIN_LAYER_LIFT,
            0,
            AURORA_CURTAIN_LAYER_LIFT,
            0,
            AURORA_CURTAIN_LAYER_LIFT,
        ])
        expect(getAuroraCurtainLayerLift(-1)).toBe(0)
        expect(getAuroraCurtainLayerLift(1.5)).toBe(0)
    })

    it('applies the alternating lift to each curtain base in the sky shader', () => {
        expect(auroraShader).toContain('return mod(layer, 2.0) < 0.5 ? 0.45 : 0.00;')
        expect(auroraShader).toContain('base += auroraCurtainLift(layer);')
    })
})
