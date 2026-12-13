/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayExpertPreviewBackdrop.jsx
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-13
 * Last modified: 2026-12-13
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {useEffect, useRef} from 'react'

const REPLAY_EXPERT_BACKDROP_MAX_WIDTH = 1280
const REPLAY_EXPERT_BACKDROP_REFRESH_INTERVAL_MS = 200

/** Copy the current Cesium frame into a bounded-size 2D canvas for the blurred backdrop. */
const copyReplayExpertBackdropFrame = (source, target) => {
    if (!source || !target || source === target || !(source.width > 0) || !(source.height > 0)) return false

    const scale = Math.min(1, REPLAY_EXPERT_BACKDROP_MAX_WIDTH / source.width)
    const width = Math.max(1, Math.round(source.width * scale))
    const height = Math.max(1, Math.round(source.height * scale))
    if (target.width !== width) target.width = width
    if (target.height !== height) target.height = height

    try {
        const context = target.getContext('2d')
        if (!context) return false
        context.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, height)
        return true
    }
    catch {
        return false
    }
}

/** Maintain a low-resolution copy of the active Cesium frame without creating another playback clock. */
export const ReplayExpertPreviewBackdrop = () => {
    const _canvas = useRef(null)

    useEffect(() => {
        const scene = globalThis.lgs?.scene ?? globalThis.lgs?.viewer?.scene
        const source = globalThis.lgs?.canvas ?? scene?.canvas
        const target = _canvas.current
        const postRender = scene?.postRender
        if (!source || !target || !postRender?.addEventListener) return undefined

        let lastCaptureTime = -Infinity
        const copyCurrentFrame = () => {
            const now = globalThis.performance?.now?.() ?? Date.now()
            if (now - lastCaptureTime < REPLAY_EXPERT_BACKDROP_REFRESH_INTERVAL_MS) return
            lastCaptureTime = now
            copyReplayExpertBackdropFrame(source, target)
        }
        const removePostRenderListener = postRender.addEventListener(copyCurrentFrame)
        scene.requestRender?.()

        return () => removePostRenderListener?.()
    }, [])

    return (
        <div className="replay-expert-editor__frame-backdrop" data-capture-exclude="" aria-hidden="true">
            <canvas ref={_canvas}/>
        </div>
    )
}
