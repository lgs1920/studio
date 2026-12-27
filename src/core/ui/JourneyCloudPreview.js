/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: JourneyCloudPreview.js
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

const journeyCloudPreviewListeners = new Set()
let activeJourneyCloudPreview = null

/** Publish temporary cloud input values to active scene preview listeners. */
export const previewJourneyCloudSettings = settings => {
    activeJourneyCloudPreview = {...settings}
    journeyCloudPreviewListeners.forEach(listener => listener(activeJourneyCloudPreview))
}

/** End a committed cloud preview while persisted settings propagate. */
export const finishJourneyCloudPreview = () => {
    activeJourneyCloudPreview = null
}

/** Cancel a cloud preview and ask renderers to restore persisted settings. */
export const cancelJourneyCloudPreview = () => {
    if (activeJourneyCloudPreview === null) {
        return false
    }

    activeJourneyCloudPreview = null
    journeyCloudPreviewListeners.forEach(listener => listener(null))
    return true
}

/** Subscribe an active scene to temporary cloud preview settings. */
export const subscribeJourneyCloudPreview = listener => {
    if (typeof listener !== 'function') {
        throw new TypeError('A cloud preview listener is required.')
    }

    journeyCloudPreviewListeners.add(listener)
    return () => journeyCloudPreviewListeners.delete(listener)
}
