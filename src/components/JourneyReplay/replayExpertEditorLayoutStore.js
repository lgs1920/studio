/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replayExpertEditorLayoutStore.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-28
 * Last modified: 2026-11-28
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Default split positions in Web Awesome's percentage-based position units. */
const DEFAULT_SPLIT_POSITIONS = Object.freeze({
    timeline: 30,
    settings: 25,
    widgets: 32,
})

/** Normalize one stored split position while preserving its configured fallback. */
const normalizeSplitPosition = (value, fallback) => {
    if (value === null || value === undefined || value === '') {
        return fallback
    }

    const position = Number(value)
    return Number.isFinite(position)
        ? Math.min(100, Math.max(0, position))
        : fallback
}

/** Validate persisted panel positions and replace invalid fields with defaults. */
const normalizeReplayExpertEditorSplitPositions = positions => {
    const candidate = positions && typeof positions === 'object' && !Array.isArray(positions)
        ? positions
        : {}

    return {
        timeline: normalizeSplitPosition(candidate.timeline, DEFAULT_SPLIT_POSITIONS.timeline),
        settings: normalizeSplitPosition(candidate.settings, DEFAULT_SPLIT_POSITIONS.settings),
        widgets: normalizeSplitPosition(candidate.widgets, DEFAULT_SPLIT_POSITIONS.widgets),
    }
}

/** Read normalized split positions from the IndexedDB-backed UI settings. */
export const readReplayExpertEditorSplitPositions = () => {
    try {
        const stored = globalThis.lgs?.settings?.ui?.replayExpertEditor?.splitPositions
        return normalizeReplayExpertEditorSplitPositions(stored)
    }
    catch {
        return {...DEFAULT_SPLIT_POSITIONS}
    }
}

/** Persist split positions through the existing settings subscription to IndexedDB. */
export const writeReplayExpertEditorSplitPositions = positions => {
    const normalized = normalizeReplayExpertEditorSplitPositions(positions)
    try {
        const uiSettings = globalThis.lgs?.settings?.ui
        if (uiSettings) {
            uiSettings.replayExpertEditor = {
                ...uiSettings.replayExpertEditor,
                splitPositions: normalized,
            }
        }
    }
    catch {
        // Keep the editor usable when settings have not finished hydrating.
    }

    return normalized
}
