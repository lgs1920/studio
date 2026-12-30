/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: replay.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-05-06
 * Last modified: 2026-12-30
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
    defaultJourneyReplayNightSettings,
    defaultJourneyReplaySettings,
} from '@Core/ui/replay/JourneyReplayProgressionStyle'

const defaults = defaultJourneyReplaySettings()

export const replay = {
    ...defaults,
    nightReplay: defaultJourneyReplayNightSettings(),
    active:        false,
    playing:       false,
    paused:        false,
    nearbyPois:    [],
    // Active animation IDs are transient scene state, never persisted POI preferences.
    animatedPOIIds: [],
    journeySlug:    null,
    // Journey whose animation lists are mirrored in the reactive clips field.
    clipsJourneySlug: null,
    trackSlug:      null,
    progress:       0,
    elapsedMillis:  null,
    durationMillis: null,
    sample:         null,
    resolvedFrameState: null,
    hoverSample:    null,
    metricOverlay:  {
        visible:   false,
        source:    null,
        anchor:    null,
        sample:    null,
        expiresAt: 0,
    },
    markerRadius:   35,
    totalDistance:  0,
    toolbarVisible: false,
    mainUiHidden:   false,
    clipSequenceActive: false,
    recordingSync:  false,
    deferredExportPlan: null,
    preparationTimeline: null,
    timeline: {},
    videoCropRect:  null,
    readiness:      {...defaults.readiness},
    orbitAllowed:   true,
    basicPreparationActive: false,
    poiPresentationPreparationActive: false,
    alignmentGuides: [],
    guidePlacementOrientation: null,
}
