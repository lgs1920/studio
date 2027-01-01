/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: ui.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2025-06-30
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
    DEFAULT_ORBIT_RPM,
    DEFAULT_PANORAMA_HEIGHT_OFFSET,
    DEFAULT_PANORAMA_PITCH,
} from '@Core/OrbitSettings'
import { proxyMap } from 'valtio/utils'

/**
 * UI Store - Manages all user interface state
 * Separated from main store to avoid conflicts and improve performance
 */
export const ui = {
    device: {
        portrait:  false,
        landscape: false,
        tablet:    false,
        mobile:    false,
        desktop:   false,
    },
    drawers: {
        open:                null,
        over:                false,
        action:              null,
        entity:              null,
        options:             null,
        navigation:          null,
        suppressFocusOnOpen: false,
    },
    /** Active solar timestamp preview shared by the map widget and Weather settings drawer. */
    weatherSolarPreview: null,
    /** Journey that owns the active Weather solar preview timestamp. */
    weatherSolarPreviewJourneySlug: null,
    /** Temporary Sunrise, Sunset, or Night selection derived from the active preview time. */
    weatherSolarMode: null,
    /** Baseline Cesium clock time retained while Weather previews temporarily change it. */
    weatherSceneTimestamp: null,
    /** Temporary global light mode used by the Weather tab Test buttons. */
    weatherLightTestMode: null,

    modals: {
        altitudeChoice: {
            show:  false,
            model: 'terrain',
        },
    },

    mainUI: {
        show:                false,
        journeyLoader:       {visible: false},
        support:             {visible: false},
        callForActions: {
            active:      false,
            initialized: false,
        },
        journeyMenu:         {timeout: 0, active: false},
        removeJourneyDialog: {active: proxyMap()},
        rotate:              {
            running:   false,
            target:    false,
            rpm:       DEFAULT_ORBIT_RPM,
            direction: 1,
            visible:   true,
        },
        cameraFlight:        {
            running: false,
        },
        panorama:            {
            active:       false,
            target:       false,
            heightOffset: DEFAULT_PANORAMA_HEIGHT_OFFSET,
            pitch:        DEFAULT_PANORAMA_PITCH,
            heading:      0,
            rpm:          DEFAULT_ORBIT_RPM,
            direction:    1,
            visible:      true,
        },
    },

    informationPanel: {
        tab: null,
    },

    video: {
        quality: null,
        ratio:   null,
        fps:     null,
        captureMode: 'speed',
        renderHostMode: 'visible',
        resolutionProfile: 'automatic',
        customDimensions: {width: 1920, height: 1080},
        renderQuality: 'standard',
        url:     null,
        editing:         false,
        replayExpertEditorActive: false,
        replaySceneTransition: {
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
        },
        timelinePreviewActive: false,
        exporting:     false,
        preRecording: false,
        dryRun:        false,
        dryRunSelection: null,
        snapshot: false,
        paused:          false,
        finalizing: false,
        // Transient capture identity survives capture-surface remounts and is never a saved video preference.
        mediaHandoffRevision: 0,
        size:       0,
        toolbarPosition: {},
        step:    null,
        cropper: {
            ratioEditor: true,
            presetEditor: true,
            draggable:   true,
            resizable:   true,
            qualityEditor: true,
            fpsEditor: true,
            widgetEditor: false,
            widgetsBoard: null,
            resizing:    false,
            forceEven: true,
            id:        'video-crop-zone',
        },
    },

    widget: {
        current: {
            id:                    null,
        },
        list:    proxyMap(),
        cache: proxyMap(),
        restrictions: proxyMap(),
        docked: {
            id:   null,
            size: 320,
        },
        undocked: {
            id:   null,
            mode: null,
        },
        reattachSelection: {
            id:      null,
            request: 0,
        },
    },

    journeyGroups: {
        list: {},
        ready: false,
        version: 0,
    },

    appUpdate: {
        isInstallPromptAvailable: false,
        isUpdateAvailable:        false,
        isUpdateApplying:         false,
        updateApplyError:         null,
        isAutomaticUpdateInProgress: false,
        isUpdateCheckPending:     false,
        automaticUpdateError:     null,
        tag:                      null,
        version:                  null,
        build:                    null,
        installOutcome:           null,
        promptInstall:            null,
        applyUpdate:              null,
    },

    contextMenu: {
        visible:  false,
        type:     null,        // 'widget' | 'poi' | 'camera-adjustment' | ...
        targetId: null,
        position: null,
    },
}
