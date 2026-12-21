/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ReplaySceneTransition.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-21
 * Last modified: 2026-12-21
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

/** Delay unload feedback until asynchronous Replay exit work is visible to the user. */
const REPLAY_EXIT_OVERLAY_DELAY_MILLIS = 120

/** Resolve the transient Replay scene transition from the UI store. */
const getReplaySceneTransitionStore = () => {
    const videoStore = globalThis.lgs?.stores?.ui?.video
    if (!videoStore) {
        return null
    }

    if (!videoStore.replaySceneTransition) {
        videoStore.replaySceneTransition = {
            active: false,
            phase: null,
            mode: null,
            revision: 0,
            visible: false,
            widgetLoadingActive: false,
            widgetsReady: false,
            preparationReady: false,
            minimumVisibleUntil: 0,
            finishScheduled: false,
            stageMessage: 'Preparing Replay scene…',
            previousStageMessage: null,
            stageRevision: 0,
            widgetMessage: {current: null, previous: null, revision: 0},
        }
    }

    return videoStore.replaySceneTransition
}

/**
 * Begin a Replay scene transition and return its lifecycle revision.
 * @param {{phase?: 'loading'|'recording'|'unloading', mode?: string|null, message?: string|null}} [options] - Transition phase, Replay mode, and initial step.
 * @returns {number|null} Revision that owns the transition, or null when the store is unavailable.
 */
export const beginReplaySceneTransition = ({phase = 'loading', mode = null, message = null} = {}) => {
    const transition = getReplaySceneTransitionStore()
    if (!transition) {
        return null
    }

    const revision = (Number(transition.revision) || 0) + 1
    const transitionPhase = phase === 'unloading' ? 'unloading'
        : phase === 'recording' ? 'recording'
            : 'loading'
    Object.assign(transition, {
        active: true,
        phase: transitionPhase,
        mode,
        revision,
        visible: transitionPhase !== 'unloading',
        widgetLoadingActive: transitionPhase === 'loading',
        widgetsReady: false,
        preparationReady: false,
        minimumVisibleUntil: transitionPhase === 'unloading' ? 0 : Date.now() + 550,
        finishScheduled: false,
        stageMessage: message ?? (transitionPhase === 'unloading' ? 'Restoring the main scene…'
            : `Preparing ${mode ? `${mode} Replay` : 'Replay'}…`),
        previousStageMessage: null,
        stageRevision: 0,
        widgetMessage: {current: null, previous: null, revision: 0},
    })

    return revision
}

/**
 * Show or hide the widget detail line for a matching scene transition.
 * @param {number|null} revision - Transition revision that owns the widget phase.
 * @param {boolean} active - Whether widget loading is in progress.
 * @returns {boolean} Whether the matching transition was updated.
 */
export const setReplaySceneTransitionWidgetLoading = (revision, active) => {
    const transition = getReplaySceneTransitionStore()
    if (!transition?.active || transition.revision !== revision
        || !['loading', 'recording'].includes(transition.phase)) {
        return false
    }

    transition.widgetLoadingActive = active === true
    return true
}

/**
 * Begin the visible preparation phase for Basic or Expert recording.
 * @param {{mode?: string|null, message?: string|null}} [options] - Replay mode and initial recording step.
 * @returns {number|null} Revision that owns the transition, or null when the store is unavailable.
 */
export const beginReplaySceneRecordingTransition = ({mode = null, message = null} = {}) =>
    beginReplaySceneTransition({
        phase: 'recording',
        mode,
        message: message ?? `Preparing ${mode ? `${mode} ` : ''}Replay recording…`,
    })

/**
 * Start an exit transition that only appears when exit work remains pending.
 * @param {{mode?: string|null, message?: string}} [options] - Replay mode and initial exit step.
 * @returns {number|null} Revision that owns the transition, or null outside Replay preparation.
 */
export const beginReplaySceneExitTransition = ({mode = null, message = 'Restoring the main scene…'} = {}) => {
    const videoStore = globalThis.lgs?.stores?.ui?.video
    const replayStore = globalThis.lgs?.stores?.replay
    const basicPreparation = replayStore?.basicPreparationActive === true
    const replaySceneActive = videoStore?.timelinePreviewActive === true
        || basicPreparation || replayStore?.recordingSync === true
        || videoStore?.replayExpertEditorActive === true
    if (!replaySceneActive) {
        return null
    }

    const revision = beginReplaySceneTransition({
        phase: 'unloading',
        mode: mode ?? (basicPreparation ? 'Basic' : 'Expert'),
        message,
    })
    globalThis.setTimeout(() => {
        const transition = getReplaySceneTransitionStore()
        if (transition?.active === true && transition.phase === 'unloading'
            && transition.revision === revision) {
            transition.visible = true
        }
    }, REPLAY_EXIT_OVERLAY_DELAY_MILLIS)

    return revision
}

/**
 * Publish the active Replay widget load to the scene overlay.
 * @param {{current: string|null, previous: string|null, revision: number}} message - Current and previous animated names.
 * @returns {void} Nothing.
 */
export const updateReplaySceneWidgetMessage = message => {
    const transition = getReplaySceneTransitionStore()
    if (!transition?.active || !['loading', 'recording'].includes(transition.phase)) {
        return
    }

    transition.widgetMessage = {
        current: message?.current ? String(message.current) : null,
        previous: message?.previous ? String(message.previous) : null,
        revision: Number(message?.revision) || 0,
    }
}

/**
 * Roll the current Replay scene step from the previous line content.
 * @param {number|null} revision - Transition revision that owns the step.
 * @param {string} message - New visible scene step.
 * @returns {boolean} Whether the matching scene step changed.
 */
export const updateReplaySceneTransitionStep = (revision, message) => {
    const transition = getReplaySceneTransitionStore()
    if (!transition?.active || transition.revision !== revision || !message
        || transition.stageMessage === message) {
        return false
    }

    Object.assign(transition, {
        previousStageMessage: transition.stageMessage,
        stageMessage: String(message),
        stageRevision: transition.stageRevision + 1,
    })

    return true
}

/**
 * Finish the active Replay scene transition when its revision still owns it.
 * @param {number|null} revision - Transition revision to complete.
 * @param {{force?: boolean}} [options] - Complete immediately when force is true.
 * @returns {boolean} Whether the matching transition was completed.
 */
export const finishReplaySceneTransition = (revision, {force = false} = {}) => {
    const transition = getReplaySceneTransitionStore()
    if (!transition?.active || transition.revision !== revision) {
        return false
    }

    const remaining = Number(transition.minimumVisibleUntil) - Date.now()
    if (!force && transition.phase !== 'unloading' && remaining > 0) {
        if (!transition.finishScheduled) {
            transition.finishScheduled = true
            globalThis.setTimeout(() => {
                const currentTransition = getReplaySceneTransitionStore()
                if (currentTransition?.revision === revision) {
                    currentTransition.finishScheduled = false
                }
                finishReplaySceneTransition(revision)
            }, remaining)
        }
        return false
    }

    Object.assign(transition, {
        active: false,
        phase: null,
        mode: null,
        visible: false,
        widgetLoadingActive: false,
        widgetsReady: false,
        preparationReady: false,
        minimumVisibleUntil: 0,
        finishScheduled: false,
        stageMessage: '',
        previousStageMessage: null,
        stageRevision: 0,
        widgetMessage: {current: null, previous: null, revision: 0},
    })

    return true
}

/**
 * Record scene or widget readiness and finish a scene-loading transition when both entry stages are ready.
 * @param {number|null} revision - Transition revision that completed a stage.
 * @param {'widgets'|'preparation'} stage - Replay scene stage that became ready.
 * @returns {boolean} Whether the matching loading transition was updated.
 */
export const markReplaySceneTransitionReady = (revision, stage) => {
    const transition = getReplaySceneTransitionStore()
    if (!transition?.active || !['loading', 'recording'].includes(transition.phase)
        || transition.revision !== revision
        || (stage === 'preparation' && transition.phase !== 'loading')) {
        return false
    }

    const stageKey = stage === 'widgets' ? 'widgetsReady'
        : stage === 'preparation' ? 'preparationReady'
            : null
    if (!stageKey) {
        return false
    }

    transition[stageKey] = true
    if (stage === 'widgets') {
        transition.widgetLoadingActive = false
    }
    if (transition.phase === 'loading') {
        if (stage === 'preparation') {
            updateReplaySceneTransitionStep(
                revision,
                transition.widgetsReady ? 'Replay scene ready…' : 'Finishing Replay setup…',
            )
        }
        else if (transition.preparationReady) {
            updateReplaySceneTransitionStep(revision, 'Replay scene ready…')
        }
        if (transition.widgetsReady && transition.preparationReady) {
            finishReplaySceneTransition(revision)
        }
    }

    return true
}

/**
 * Keep the unload overlay visible through one painted frame after cleanup.
 * @param {number|null} revision - Unloading transition revision to complete later.
 * @returns {void} Nothing.
 */
export const finishReplaySceneTransitionAfterPaint = revision => {
    if (revision === null || revision === undefined) {
        return
    }

    if (typeof globalThis.requestAnimationFrame !== 'function') {
        globalThis.setTimeout(() => finishReplaySceneTransition(revision), 0)
        return
    }

    globalThis.requestAnimationFrame(() => {
        globalThis.requestAnimationFrame(() => finishReplaySceneTransition(revision))
    })
}
