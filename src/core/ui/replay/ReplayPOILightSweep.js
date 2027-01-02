/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplayPOILightSweep.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2027-01-02
 * Last modified: 2027-01-02
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

/** Convert one input into a finite number or null. */
const finiteNumber = value => {
    if (value === null || value === undefined || value === '') {
        return null
    }

    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/** Clamp one number to an inclusive range. */
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value))

/** Hash one presentation identity into a stable, visually random sweep direction. */
const sweepDirectionFor = key => {
    let hash = 2166136261
    for (const character of String(key)) {
        hash ^= character.charCodeAt(0)
        hash = Math.imul(hash, 16777619)
    }

    return (hash >>> 0) % 2 === 0 ? 1 : -1
}

/** Select the visible animated POI nearest to the current route sample. */
const resolveActivePOI = ({
    poiIds,
    entries,
    poiForId,
    presentationWindows = [],
    endpointType = null,
    routeMillis = null,
    routeDistance = null,
}) => {
    const candidates = []
    for (const poiId of poiIds) {
        const entry = entries.find(candidate => (candidate?.poi ?? candidate)?.id === poiId)
        const poi = poiForId?.(poiId) ?? entry?.poi ?? entry
        if (!poi?.id || (endpointType && poi.type !== endpointType)) {
            continue
        }

        const presentationWindow = presentationWindows.find(window => window.poiId === poiId
            && (routeMillis === null
                || (routeMillis >= window.routeStartMillis && routeMillis <= window.routeEndMillis)))
        if (routeMillis !== null && presentationWindows.length > 0 && !presentationWindow && !endpointType) {
            continue
        }

        const passagePosition = presentationWindow
            ? entry?.projectedPassages?.[presentationWindow.passageIndex]?.projectedAbscissa
            : null
        const projectedDistance = finiteNumber(passagePosition ?? entry?.projectedAbscissa)
        candidates.push({
            poi,
            entry,
            presentationWindow,
            distanceFromSample: projectedDistance !== null && routeDistance !== null
                ? Math.abs(projectedDistance - routeDistance)
                : 0,
        })
    }

    candidates.sort((first, second) => first.distanceFromSample - second.distanceFromSample
        || String(first.poi.id).localeCompare(String(second.poi.id)))
    return candidates[0] ?? null
}

/** Resolve one POI beam pass from the canonical Replay frame and active presentation. */
export const resolveReplayPOILightSweep = ({
    sample = null,
    phase = null,
    poiCameraFreeze = false,
    replay = null,
    poiForId = null,
} = {}) => {
    const poiIds = Array.isArray(replay?.animatedPOIIds) ? replay.animatedPOIIds : []
    if (poiIds.length === 0) {
        return null
    }

    const entries = Array.isArray(replay?.nearbyPois) ? replay.nearbyPois : []
    const replayDirection = Number(replay?.direction) < 0 ? -1 : 1
    let activePOI = null
    let progress = null
    let presentationKey = null
    let passageIndex = 0

    if (phase?.endpointPause === 'start' || phase?.endpointPause === 'end') {
        const isStartPause = phase.endpointPause === 'start'
        const pauseDuration = isStartPause
            ? finiteNumber(phase.startPOIPauseMillis)
            : finiteNumber(phase.endPOIPauseMillis)
        if (pauseDuration === null || pauseDuration <= 0) {
            return null
        }

        const localMillis = finiteNumber(phase.localMillis)
        if (localMillis === null) {
            return null
        }

        const endpointType = (isStartPause === (replayDirection > 0)) ? 'start' : 'stop'
        activePOI = resolveActivePOI({
            poiIds,
            entries,
            poiForId,
            endpointType,
        })
        if (!activePOI) {
            return null
        }

        const pauseStartMillis = isStartPause
            ? 0
            : (finiteNumber(phase.startPOIPauseMillis) ?? 0) + (finiteNumber(phase.routeDurationMillis) ?? 0)
        progress = clamp((localMillis - pauseStartMillis) / pauseDuration, 0, 1)
        presentationKey = `${activePOI.poi.id}:endpoint:${phase.endpointPause}`
    }
    else {
        if (poiCameraFreeze !== true && phase?.poiCameraFreeze !== true) {
            return null
        }

        const playbackMillis = finiteNumber(phase?.routeLocalMillis)
        const profile = replay?.poiPlaybackProfile
        const profileSegments = Array.isArray(profile?.segments) ? profile.segments : []
        const crawlSegmentIndex = profileSegments.findIndex(segment => segment.poiCrawl === true
            && playbackMillis !== null
            && playbackMillis >= segment.playbackStartMillis
            && playbackMillis < segment.playbackEndMillis)
        if (crawlSegmentIndex < 0) {
            return null
        }

        let firstCrawlSegmentIndex = crawlSegmentIndex
        let lastCrawlSegmentIndex = crawlSegmentIndex
        while (firstCrawlSegmentIndex > 0) {
            const previous = profileSegments[firstCrawlSegmentIndex - 1]
            const current = profileSegments[firstCrawlSegmentIndex]
            if (previous.poiCrawl !== true
                || Math.abs(previous.playbackEndMillis - current.playbackStartMillis) > 0.5) {
                break
            }
            firstCrawlSegmentIndex -= 1
        }
        while (lastCrawlSegmentIndex < profileSegments.length - 1) {
            const current = profileSegments[lastCrawlSegmentIndex]
            const next = profileSegments[lastCrawlSegmentIndex + 1]
            if (next.poiCrawl !== true
                || Math.abs(current.playbackEndMillis - next.playbackStartMillis) > 0.5) {
                break
            }
            lastCrawlSegmentIndex += 1
        }

        const crawlStartMillis = finiteNumber(profileSegments[firstCrawlSegmentIndex]?.playbackStartMillis)
        const crawlEndMillis = finiteNumber(profileSegments[lastCrawlSegmentIndex]?.playbackEndMillis)
        const routeDurationMillis = finiteNumber(profile?.routeDurationMillis)
        const routeProgress = finiteNumber(sample?.progress)
        if (crawlStartMillis === null || crawlEndMillis === null || crawlEndMillis <= crawlStartMillis
            || routeDurationMillis === null || routeDurationMillis <= 0 || routeProgress === null) {
            return null
        }

        const traversalProgress = replayDirection < 0 ? 1 - routeProgress : routeProgress
        const routeMillis = clamp(traversalProgress, 0, 1) * routeDurationMillis
        const routeDistance = finiteNumber(sample?.distanceFromStart)
        activePOI = resolveActivePOI({
            poiIds,
            entries,
            poiForId,
            presentationWindows: profile?.poiPresentationWindows ?? [],
            routeMillis,
            routeDistance,
        })
        if (!activePOI) {
            return null
        }

        progress = clamp((playbackMillis - crawlStartMillis) / (crawlEndMillis - crawlStartMillis), 0, 1)
        passageIndex = finiteNumber(activePOI.presentationWindow?.passageIndex) ?? 0
        presentationKey = `${activePOI.poi.id}:${passageIndex}:${activePOI.presentationWindow?.routeStartMillis ?? 'crawl'}`
    }

    return {
        poiId: activePOI.poi.id,
        expanded: activePOI.poi.expanded === true,
        progress,
        direction: sweepDirectionFor(presentationKey),
        presentationKey,
        passageIndex,
    }
}
