/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyFogPreview.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2026-12-27
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

const journeyFogPreviewListeners = new Set()
let activeJourneyFogPreview = null

/** Publish temporary fog input values to active scene preview listeners. */
export const previewJourneyFogSettings = settings => {
    activeJourneyFogPreview = {...settings}
    journeyFogPreviewListeners.forEach(listener => listener(activeJourneyFogPreview))
}

/** End a committed fog preview while the persisted settings update propagates. */
export const finishJourneyFogPreview = () => {
    activeJourneyFogPreview = null
}

/** Cancel a fog preview and tell renderers to restore their persisted settings. */
export const cancelJourneyFogPreview = () => {
    if (activeJourneyFogPreview === null) {
        return false
    }

    activeJourneyFogPreview = null
    journeyFogPreviewListeners.forEach(listener => listener(null))
    return true
}

/** Subscribe a live scene to temporary fog preview values. */
export const subscribeJourneyFogPreview = listener => {
    if (typeof listener !== 'function') {
        throw new TypeError('A fog preview listener is required.')
    }

    journeyFogPreviewListeners.add(listener)
    return () => journeyFogPreviewListeners.delete(listener)
}
