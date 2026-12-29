/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudNoise.worker.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-29
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {buildCloudNoiseAtlas, cloudLatticeHash} from './CloudNoise'

/** Bake periodic convective domes and their radii into the spare atlas channels. */
const bakeWeather = () => {
    const {data, width} = buildCloudNoiseAtlas()
    for (let y = 0; y < width; y++) {
        for (let x = 0; x < width; x++) {
            const u = x * 32 / width
            const v = y * 32 / width
            let potential = -2
            let radius = 0
            for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
                for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
                    const a = i & 31
                    const b = j & 31
                    const dx = u - i - cloudLatticeHash(a, b, 7)
                    const dy = v - j - cloudLatticeHash(a, b, 13)
                    const r = 0.48 + 0.6 * cloudLatticeHash(a, b, 17)
                    const dome = 1 - (dx * dx + dy * dy) / (r * r)
                    if (dome > potential) {
                        potential = dome
                        radius = r
                    }
                }
            }
            const offset = (y * width + x) * 4
            data[offset + 1] = 128 + potential * 127
            data[offset + 2] = radius * 220
        }
    }
    self.postMessage(data.buffer, [data.buffer])
}

self.addEventListener('message', bakeWeather, {once: true})
