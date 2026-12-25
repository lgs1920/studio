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
 * Last modified: 2026-12-25
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {SETTINGS_STORE} from '@Core/constants'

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

/** Apply saved values to the native split panel properties after React mounts them. */
export const applyReplayExpertEditorSplitPositions = (layout, positions) => {
    const normalized = normalizeReplayExpertEditorSplitPositions(positions)
    const splitPanels = layout?.querySelectorAll('wa-split-panel[data-replay-expert-split]')
    splitPanels?.forEach(splitPanel => {
        const splitKey = splitPanel.dataset.replayExpertSplit
        if (Object.hasOwn(normalized, splitKey) && Number(splitPanel.position) !== normalized[splitKey]) {
            splitPanel.position = normalized[splitKey]
        }
    })

    return normalized
}

/** Attach a native reposition listener to every split panel in one editor layout. */
export const listenForReplayExpertEditorSplitReposition = (layout, onReposition) => {
    const splitPanels = layout?.querySelectorAll('wa-split-panel[data-replay-expert-split]')
    if (!splitPanels?.length || typeof onReposition !== 'function') {
        return undefined
    }

    /** Ignore bubbled events from nested split panels at their ancestor panels. */
    const handleReposition = event => {
        if (event.target === event.currentTarget) {
            onReposition(event)
        }
    }
    splitPanels.forEach(splitPanel => {
        splitPanel.addEventListener('wa-reposition', handleReposition)
    })

    return () => {
        splitPanels.forEach(splitPanel => {
            splitPanel.removeEventListener('wa-reposition', handleReposition)
        })
    }
}

/** Persist normalized split positions and wait for the UI settings database write. */
export const writeReplayExpertEditorSplitPositions = async positions => {
    const normalized = normalizeReplayExpertEditorSplitPositions(positions)
    const settings = globalThis.lgs?.settings
    const uiSettings = settings?.ui
    if (uiSettings) {
        uiSettings.replayExpertEditor = {
            ...uiSettings.replayExpertEditor,
            splitPositions: normalized,
        }

        const persisted = await settings.persist?.('ui')
        if (persisted !== true && typeof globalThis.lgs?.db?.settings?.put === 'function') {
            const snapshot = JSON.parse(JSON.stringify(uiSettings))
            await globalThis.lgs.db.settings.put('ui', snapshot, SETTINGS_STORE)
            if (globalThis.lgs.configuration) {
                globalThis.lgs.configuration.ui = snapshot
            }
        }
    }

    return normalized
}
