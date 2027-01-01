/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: uiActionCatalog.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-11-03
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

const iconProps = (name, variant = 'regular', extraProps = {}) => Object.freeze({name, variant, ...extraProps})
const JOURNEY_ICON = iconProps('route')
const POINT_OF_INTEREST_ICON = iconProps('location-dot')
const POINT_OF_INTEREST_MARKER_ICON = iconProps('location-pin')

/** Reused entity icons that appear across navigation, lists, and detail panels. */
export const UI_ICONS = Object.freeze({
    journey: JOURNEY_ICON,
    pointOfInterest: POINT_OF_INTEREST_ICON,
    pointOfInterestMarker: POINT_OF_INTEREST_MARKER_ICON,
    pointOfInterestHidden: iconProps('location-dot-slash'),
    location: POINT_OF_INTEREST_ICON,
    journeyGroup: iconProps('folder'),
    mapLocation: iconProps('map-location-dot'),
    close: iconProps('xmark'),
    success: iconProps('check'),
    error: iconProps('xmark'),
    warning: iconProps('triangle-exclamation'),
    info: iconProps('circle-info'),
    diagnostics: iconProps('bug'),
    gpuLoad: iconProps('microchip', 'solid'),
    refresh: iconProps('arrows-rotate'),
    remove: iconProps('trash-can'),
    reset: iconProps('arrow-rotate-left'),
    edit: iconProps('pen-to-square'),
    copyCoordinates: iconProps('copy'),
    paste: iconProps('paste'),
    compass: iconProps('compass'),
    windDirection: iconProps('location-arrow-up'),
    drone: iconProps('drone', 'solid'),
    droneExpert: iconProps('drone-star', 'solid', {library: 'lgs1920'}),
    elevationProfile: iconProps('chart-fft'),
    add: iconProps('plus'),
    orbit: iconProps('arrows-rotate'),
    panoramic: iconProps('panorama'),
    show: iconProps('eye'),
    hide: iconProps('eye-slash'),
    hidePOIs: iconProps('mask', 'solid'),
    expand: iconProps('arrows-from-line'),
    reduce: iconProps('arrows-to-line'),
    resetFilter: iconProps('filter-circle-xmark'),
    clearCache: iconProps('trash'),
    clone: iconProps('clone'),
    alreadyImported: iconProps('xmark'),
    removed: iconProps('trash-can'),
})

/** Shared entity labels for navigation and panel headings. */
export const UI_LABELS = Object.freeze({
    journey: 'Journey',
    pointsOfInterest: 'Points of Interest',
    pois: 'POIs',
    widgets: 'Widgets',
    cloudLayer: 'Cloud layer',
    colorsAndTheme: 'Colors and Theme',
    replayTimelinePosition: 'Replay timeline position',
    clips: 'Clips',
    introOutro: 'Intro / Outro',
})

/** Shared semantic labels and Web Awesome icon props for user actions and controls. */
export const UI_ACTIONS = Object.freeze({
    close: {
        label: 'Close',
        icon: UI_ICONS.close,
    },
    toggleThemeSettings: {
        label: 'Choose colors and theme settings',
        icon: iconProps('palette'),
    },
    openWeatherSettings: {
        label: 'Weather & lighting',
        icon: iconProps('sun-cloud'),
    },
    backToReplay: {
        label: 'Back to Replay',
        icon: iconProps('arrow-left'),
    },
    openWeatherLighting: {
        label: 'Open Weather & lighting',
        icon: iconProps('sun-cloud'),
    },
    openReplayTerrainSettings: {
        label: 'Settings',
        icon: {name: 'gear'},
    },
    openReplaySettings: {
        label: 'Journey Replay Settings',
        icon: UI_ICONS.drone,
    },
    openBasicReplay: {
        label: 'Basic Replay',
        icon: UI_ICONS.drone,
    },
    startBasicReplay: {
        label: 'Start Basic Replay',
        icon: UI_ICONS.drone,
    },
    openExpertReplay: {
        label: 'Expert Replay',
        icon: UI_ICONS.droneExpert,
    },
    openReplayVideoInfo: {
        label: 'Video settings',
        icon: UI_ICONS.info,
    },
    moveReplayPreparationHeaderToBottom: {
        label: 'Move Replay preparation header to bottom',
        icon: iconProps('chevron-down', 'solid'),
    },
    moveReplayPreparationHeaderToTop: {
        label: 'Move Replay preparation header to top',
        icon: iconProps('chevron-up', 'solid'),
    },
    closeReplayTerrainWarning: {
        label: 'Close',
        icon: UI_ICONS.close,
    },
    resumeRecording: {
        label: 'Resume recording',
        icon: {name: 'play'},
    },
    abortRecord: {
        label: 'Abort Record',
        icon: iconProps('stop'),
    },
    closeDryRunCompletion: {
        label: 'Close',
        icon: UI_ICONS.close,
    },
    resumeRecordingAfterTileError: {
        label: 'Resume',
        icon: {name: 'play'},
    },
    stopRecordingAfterTileError: {
        label: 'Stop',
        icon: {name: 'stop'},
    },
    pauseRecording: {
        label: 'Pause recording',
        icon: {name: 'pause'},
    },
    recordReplayVideo: {
        label: 'Record',
        icon: iconProps('clapperboard-play'),
    },
    resumeDryRun: {
        label: 'Resume Dry run',
        icon: {name: 'play'},
    },
    pauseDryRun: {
        label: 'Pause Dry run',
        icon: {name: 'pause'},
    },
    acknowledgeClose: {
        label: 'Close',
        icon: UI_ICONS.success,
    },
    cancel: {
        label: 'Cancel',
        icon: UI_ICONS.close,
    },
    continue: {
        label: 'Continue',
        icon: {name: 'play', variant: 'regular'},
    },
    add: {
        label: 'Add',
        icon: UI_ICONS.add,
    },
    cloneWidget: {
        label: 'Clone',
        icon: UI_ICONS.clone,
    },
    editArrowPath: {
        label: 'Edit arrow path',
        icon: UI_ICONS.edit,
    },
    editArrowPreview: {
        label: 'Edit preview',
        icon: UI_ICONS.edit,
    },
    finishArrowPreviewEdit: {
        label: 'Finish preview editing',
        icon: UI_ICONS.success,
    },
    addArrowCurvePoint: {
        label: 'Add curve point',
        icon: UI_ICONS.add,
    },
    moveArrowCurvePoint: {
        label: 'Move curve point',
        icon: UI_ICONS.edit,
    },
    removeArrowCurvePoint: {
        label: 'Remove point',
        icon: UI_ICONS.remove,
    },
    makeArrowPointCorner: {
        label: 'Make angular',
        icon: UI_ICONS.edit,
    },
    makeArrowPointSmooth: {
        label: 'Make smooth',
        icon: UI_ICONS.edit,
    },
    resizeArrowShaftWidth: {
        label: 'Resize shaft side',
        icon: UI_ICONS.edit,
    },
    resizeArrowHead: {
        label: 'Resize arrowhead',
        icon: UI_ICONS.edit,
    },
    addVideoTags: {
        label: 'Add Tags',
        icon: UI_ICONS.add,
    },
    addVideoWidget: {
        label: 'Add widget',
        icon: UI_ICONS.add,
    },
    addReplayAnimation: {
        label: 'Add animation',
        icon: UI_ICONS.add,
    },
    removeReplayAnimation: {
        label: 'Remove animation',
        icon: UI_ICONS.remove,
    },
    moveReplayAnimationUp: {
        label: 'Move animation up',
        icon: iconProps('arrow-up'),
    },
    moveReplayAnimationDown: {
        label: 'Move animation down',
        icon: iconProps('arrow-down'),
    },
    addReplayExpertWidgets: {
        label: 'Widgets',
        icon: iconProps('box'),
    },
    addReplayExpertWidget: {
        label: 'Add',
        icon: iconProps('circle-plus'),
    },
    replayDryRun: {
        label: 'Dry run',
        icon: iconProps('bolt'),
    },
    enableReplayRecording: {
        label: 'Enable record',
        icon: iconProps('video'),
    },
    enableReplayDryRun: {
        label: 'Dry run',
        icon: iconProps('video-slash'),
    },
    addReplayWidgetGuide: {
        label: 'Guides',
        icon: iconProps('ruler'),
    },
    openReplayDisplayMenu: {
        label: 'View',
        icon: iconProps('frame', 'regular', {family: 'classic', library: 'lgs1920'}),
    },
    addHorizontalReplayWidgetGuide: {
        label: 'Horizontal',
        icon: iconProps('grip-lines'),
    },
    addVerticalReplayWidgetGuide: {
        label: 'Vertical',
        icon: iconProps('grip-lines-vertical'),
    },
    showWidgetGrid: {
        label: 'Show grid',
        icon: iconProps('frame', 'regular', {family: 'classic', library: 'lgs1920'}),
    },
    hideWidgetGrid: {
        label: 'Hide grid',
        icon: iconProps('frame-slash', 'regular', {family: 'classic', library: 'lgs1920'}),
    },
    enableWidgetGridSnap: {
        label: 'Enable snap to grid',
        icon: iconProps('magnet', 'regular', {family: 'classic', library: 'lgs1920'}),
    },
    disableWidgetGridSnap: {
        label: 'Disable snap to grid',
        icon: iconProps('magnet-slash', 'regular', {family: 'classic', library: 'lgs1920'}),
    },
    exportReplayVideo: {
        label: 'Export video',
        icon: iconProps('file-export'),
    },
    addPOIToLibrary: {
        label: 'Add',
        icon: iconProps('circle-plus'),
    },
    addPOIToLibraryFromEditor: {
        label: 'Add it',
        icon: iconProps('circle-plus'),
    },
    recenter: {
        label: 'Recenter',
        icon: UI_ICONS.add,
    },
    addJourney: {
        label: 'Add journey',
        icon: UI_ICONS.journey,
    },
    enableSnow: {
        label: 'Enable snow',
        icon: iconProps('snowflake'),
    },
    enableFog: {
        label: 'Enable fog',
        icon: iconProps('cloud'),
    },
    enableClouds: {
        label: 'Enable clouds',
        icon: iconProps('cloud'),
    },
    frameSunriseEast: {
        label: 'Set sunrise due east (90°) and center',
        icon: iconProps('sun'),
    },
    frameSunsetWest: {
        label: 'Set sunset due west (270°) and center',
        icon: iconProps('sun'),
    },
    frameSun: {
        label: 'Center sun in view',
        icon: iconProps('sun'),
    },
    northOrientation: {
        label: 'North orientation',
        icon: UI_ICONS.compass,
    },
    enableLightEffect: {
        label: 'Enable Light effects',
        icon: iconProps('sun'),
    },
    enableDayMode: {
        label: 'Force day mode',
        icon: iconProps('sun'),
    },
    enableNightMode: {
        label: 'Force night mode',
        icon: iconProps('moon'),
    },
    testDaylightSettings: {
        label: 'Test',
        ariaLabel: 'Test Daylight settings',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'none'}),
    },
    stopDaylightSettingsTest: {
        label: 'Stop test',
        ariaLabel: 'Stop Daylight test',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'spin'}),
    },
    testNightSettings: {
        label: 'Test',
        ariaLabel: 'Test Night time settings',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'none'}),
    },
    stopNightSettingsTest: {
        label: 'Stop test',
        ariaLabel: 'Stop Night time test',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'spin'}),
    },
    enableReliefShadows: {
        label: 'Enable relief shadows',
        icon: iconProps('mountain-sun'),
    },
    addCloudLayer: {
        label: 'Add cloud layer',
        icon: UI_ICONS.add,
    },
    removeCloudLayer: {
        label: 'Remove cloud layer',
        icon: UI_ICONS.remove,
    },
    cloneCloudLayer: {
        label: 'Clone cloud layer',
        icon: UI_ICONS.clone,
    },
    enableSelectedCloudLayer: {
        label: 'Enable selected cloud layer',
        icon: UI_ICONS.show,
    },
    animateClouds: {
        label: 'Animate clouds',
        icon: iconProps('wind'),
    },
    enableCloudShadows: {
        label: 'Enable cloud shadows',
        icon: iconProps('cloud-sun'),
    },
    focusJourney: {
        label: 'Focus on Journey',
        icon: iconProps('crosshairs-simple'),
    },
    exportJourney: {
        label: 'Export Journey',
        icon: iconProps('download', 'regular'),
    },
    createJourneyReport: {
        label: 'Create report',
        icon: iconProps('file-lines', 'regular'),
    },
    addJourneyGroup: {
        label: 'Add group',
        icon: UI_ICONS.journeyGroup,
    },
    addJourneys: {
        label: 'Add journeys',
        icon: UI_ICONS.journey,
    },
    editJourney: {
        label: 'Edit Journey',
        icon: UI_ICONS.journey,
    },
    exportRoute: {
        label: 'Export as Route',
        icon: UI_ICONS.journey,
    },
    exit: {
        label: 'Exit',
        icon: UI_ICONS.close,
    },
    stop: {
        label: 'Stop',
        icon: UI_ICONS.close,
    },
    stopMotion: {
        label: 'Stop',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'spin'}),
    },
    selectAction: {
        label: 'Select an action',
        icon: UI_ICONS.pointOfInterest,
    },
    show: {
        label: 'Show',
        icon: UI_ICONS.show,
    },
    hide: {
        label: 'Hide',
        icon: UI_ICONS.hide,
    },
    hideOtherJourneys: {
        label: 'Hide other journeys',
        icon: UI_ICONS.hide,
    },
    hidePOIs: {
        label: 'Hide',
        icon: UI_ICONS.hidePOIs,
    },
    showCompassWidget: {
        label: 'Show Compass',
        icon: UI_ICONS.compass,
    },
    showCamBall: {
        label: 'Show CamBall',
        icon: UI_ICONS.show,
    },
    showCameraPositioningControls: {
        label: 'Show camera positioning controls',
        icon: UI_ICONS.show,
    },
    replayCameraPositioning: {
        label: 'Pivot positioning',
        icon: iconProps('eye', 'solid'),
        iconWhenVisible: iconProps('eye-slash', 'solid'),
    },
    moveCameraPivotUp: {
        label: 'Move map pivot up',
        icon: iconProps('chevron-up', 'solid'),
    },
    moveCameraPivotDown: {
        label: 'Move map pivot down',
        icon: iconProps('chevron-down', 'solid'),
    },
    moveCameraPivotLeft: {
        label: 'Move map pivot left',
        icon: iconProps('chevron-left', 'solid'),
    },
    moveCameraPivotRight: {
        label: 'Move map pivot right',
        icon: iconProps('chevron-right', 'solid'),
    },
    replayCamPreview: {
        label: 'Cam preview',
        icon: iconProps('drone', 'solid', {library: 'lgs1920'}),
        iconWhenVisible: iconProps('drone-slash', 'solid', {library: 'lgs1920'}),
    },
    replayCamBall: {
        label: 'CamBall',
        icon: iconProps('circle-dot', 'regular', {library: 'lgs1920'}),
        iconWhenVisible: iconProps('circle-dot-slash', 'regular', {library: 'lgs1920'}),
    },
    camBallFollowPitch: {
        label: 'Follow camera pitch',
        icon: UI_ICONS.orbit,
    },
    camBallPitchUp: {
        label: 'Tilt camera up',
        icon: iconProps('circle-up', 'solid'),
    },
    camBallPitchDown: {
        label: 'Tilt camera down',
        icon: iconProps('circle-down', 'solid'),
    },
    camBallZoomIn: {
        label: 'Zoom in',
        icon: iconProps('circle-plus', 'solid'),
    },
    camBallZoomOut: {
        label: 'Zoom out',
        icon: iconProps('circle-minus', 'solid'),
    },
    droneYawMinus45: {
        label: 'Set Replay camera angle to -45°',
        icon: iconProps('chevron-right', 'solid'),
    },
    droneYawZero: {
        label: 'Set Replay camera angle to 0°',
        icon: iconProps('chevron-down', 'solid'),
    },
    droneYawPlus45: {
        label: 'Set Replay camera angle to +45°',
        icon: iconProps('chevron-right', 'solid'),
    },
    droneYawMinus90: {
        label: 'Set Replay camera angle to -90°',
        icon: iconProps('chevron-right', 'solid'),
    },
    droneYawPlus90: {
        label: 'Set Replay camera angle to +90°',
        icon: iconProps('chevron-left', 'solid'),
    },
    droneYawMinus135: {
        label: 'Set Replay camera angle to -135°',
        icon: iconProps('chevron-right', 'solid'),
    },
    droneYaw180: {
        label: 'Set Replay camera angle to +180°',
        icon: iconProps('chevron-up', 'solid'),
    },
    droneYawPlus135: {
        label: 'Set Replay camera angle to +135°',
        icon: iconProps('chevron-right', 'solid'),
    },
    droneRouteSimulation: {
        label: 'Run preview',
        icon: iconProps('drone', 'solid'),
    },
    enlargeDronePreview: {
        label: 'Enlarge drone preview',
        icon: iconProps('arrow-up-right-and-arrow-down-left-from-center'),
    },
    showProfileWidget: {
        label: 'Show Profile',
        icon: UI_ICONS.elevationProfile,
    },
    showDynamicStatsWidget: {
        label: 'Show Dynamic Stats',
        icon: UI_ICONS.elevationProfile,
    },
    expand: {
        label: 'Expand',
        icon: UI_ICONS.expand,
    },
    reduce: {
        label: 'Reduce',
        icon: UI_ICONS.reduce,
    },
    lockWidget: {
        label: 'Lock',
        icon: iconProps('thumbtack'),
    },
    unlockWidget: {
        label: 'Unlock',
        icon: iconProps('thumbtack-slash'),
    },
    showReplayExpertScene: {
        label: 'Scene',
        icon: UI_ICONS.panoramic,
    },
    openReplayExpertSceneSettings: {
        label: 'Settings',
        icon: iconProps('sliders', 'regular'),
    },
    openReplayExpertEditor: {
        label: 'Edit',
        icon: UI_ICONS.edit,
    },
    edit: {
        label: 'Edit',
        icon: UI_ICONS.edit,
    },
    editPOI: {
        label: 'Edit',
        icon: {name: 'location-pen', variant: 'regular'},
    },
    editNearbyPOI: {
        label: 'Edit nearby POI',
        icon: UI_ICONS.edit,
    },
    poiDetails: {
        label: 'Details',
        icon: UI_ICONS.edit,
    },
    movePOI: {
        label: 'Move',
        icon: {name: 'location-dot', variant: 'solid'},
    },
    createPOI: {
        label: 'Create POI',
        icon: UI_ICONS.pointOfInterest,
    },
    managePOIs: {
        label: 'Edit POIs',
        icon: UI_ICONS.pointOfInterest,
    },
    searchLocation: {
        label: 'Search location',
        icon: UI_ICONS.mapLocation,
    },
    mapPointDetails: {
        label: 'Location Info',
        icon: iconProps('location-question', 'solid'),
    },
    focusMapPivot: {
        label: 'Focus',
        icon: iconProps('bullseye', 'solid'),
    },
    setMapPivotHere: {
        label: 'Map Pivot here',
        icon: iconProps('bullseye', 'solid'),
    },
    setAsStarter: {
        label: 'Set as Starter',
        icon: {name: 'flag', variant: 'regular'},
    },
    remove: {
        label: 'Remove',
        icon: UI_ICONS.remove,
    },
    delete: {
        label: 'Delete',
        icon: UI_ICONS.remove,
    },
    reset: {
        label: 'Reset',
        icon: UI_ICONS.reset,
    },
    linkPOITextAndBorderColors: {
        label: 'Link Text and Border colors',
        icon: iconProps('link-simple'),
    },
    unlinkPOITextAndBorderColors: {
        label: 'Unlink Text and Border colors',
        icon: iconProps('link-simple-slash'),
    },
    reversePOIColors: {
        label: 'Reverse color',
        icon: iconProps('arrow-right-arrow-left'),
    },
    resetReplayAppearance: {
        label: 'Reset Replay appearance to defaults',
        icon: UI_ICONS.reset,
    },
    resetFilter: {
        label: 'Reset',
        icon: UI_ICONS.resetFilter,
    },
    restore: {
        label: 'Restore',
        icon: UI_ICONS.reset,
    },
    undo: {
        label: 'Undo',
        icon: UI_ICONS.reset,
    },
    redo: {
        label: 'Redo',
        icon: {name: 'arrow-rotate-right', variant: 'regular'},
    },
    camBallGripRing: {
        label: 'Rotate camera with the grip ring',
        icon: UI_ICONS.orbit,
    },
    clearCartographicCache: {
        label: 'Clear cartographic cache',
        icon: UI_ICONS.clearCache,
    },
    resetProfile: {
        label: 'Reset Profile',
        icon: UI_ICONS.refresh,
    },
    restoreDefaults: {
        label: 'Reset to default',
        icon: UI_ICONS.refresh,
    },
    update: {
        label: 'Update',
        icon: UI_ICONS.refresh,
    },
    later: {
        label: 'Later',
        icon: {name: 'hourglass-half', variant: 'regular'},
    },
    install: {
        label: 'Install',
        icon: {name: 'desktop-arrow-down', variant: 'regular'},
    },
    relaunchStudio: {
        label: 'Relaunch Studio',
        icon: UI_ICONS.refresh,
    },
    retry: {
        label: 'Retry',
        icon: UI_ICONS.refresh,
    },
    contactSupport: {
        label: 'Contact Support',
        icon: {name: 'envelope', variant: 'regular'},
    },
    sendConsoleDiagnosticsToSupport: {
        label: 'Send to support',
        icon: {name: 'envelope', variant: 'regular'},
    },
    viewConsoleDiagnostics: {
        label: 'View',
        icon: {name: 'eye', variant: 'regular'},
    },
    copyConsoleEntry: {
        label: 'Copy console entry',
        icon: UI_ICONS.copyCoordinates,
    },
    consoleEntryCopied: {
        label: 'Console entry copied',
        icon: UI_ICONS.success,
    },
    consoleEntryCopyFailed: {
        label: 'Unable to copy console entry',
        icon: UI_ICONS.error,
    },
    filterConsoleLogsByLevel: {
        label: 'Filter levels',
        icon: {name: 'filter', variant: 'regular'},
    },
    allConsoleLogLevels: {
        label: 'All',
        icon: UI_ICONS.show,
    },
    debugConsoleLogLevel: {
        label: 'Debug',
        icon: {name: 'bug', variant: 'regular'},
    },
    errorConsoleLogLevel: {
        label: 'Error',
        icon: UI_ICONS.error,
    },
    infoConsoleLogLevel: {
        label: 'Info',
        icon: UI_ICONS.info,
    },
    warnConsoleLogLevel: {
        label: 'Warn',
        icon: UI_ICONS.warning,
    },
    tableConsoleLogLevel: {
        label: 'Table',
        icon: iconProps('table', 'solid'),
    },
    save: {
        label: 'Save',
        icon: UI_ICONS.success,
    },
    validate: {
        label: 'Validate',
        icon: UI_ICONS.success,
    },
    confirm: {
        label: 'Confirm',
        icon: UI_ICONS.success,
    },
    startOrbit: {
        label: 'Start orbit',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'none'}),
    },
    stopOrbit: {
        label: 'Stop orbit',
        icon: iconProps(UI_ICONS.orbit.name, UI_ICONS.orbit.variant, {animation: 'spin'}),
    },
    orbit: {
        label: 'Orbit',
        icon: UI_ICONS.orbit,
    },
    panoramic: {
        label: 'Panoramic',
        icon: UI_ICONS.panoramic,
    },
    copyCoordinates: {
        label: 'Copy Coords',
        icon: UI_ICONS.copyCoordinates,
    },
    copyMapPointCoordinates: {
        label: 'Copy Coords',
        icon: iconProps('clipboard', 'solid'),
    },
    copyToastMessage: {
        label: 'Copy error message',
        icon: UI_ICONS.copyCoordinates,
    },
    toastMessageCopied: {
        label: 'Error message copied',
        icon: UI_ICONS.success,
    },
    toastMessageCopyFailed: {
        label: 'Could not copy error message',
        icon: UI_ICONS.error,
    },
    copyErrorDetails: {
        label: 'Copy error details',
        icon: UI_ICONS.copyCoordinates,
    },
    errorDetailsCopied: {
        label: 'Error details copied',
        icon: UI_ICONS.success,
    },
    errorDetailsCopyFailed: {
        label: 'Unable to copy error details',
        icon: UI_ICONS.error,
    },
    copyPOIStyle: {
        label: 'Copy POI style',
        icon: UI_ICONS.copyCoordinates,
    },
    pastePOIStyle: {
        label: 'Paste POI style',
        icon: UI_ICONS.paste,
    },
})

/** Icons and labels for the direction currently used by rotating scene widgets. */
export const UI_ROTATION_DIRECTIONS = Object.freeze({
    actionLabel: 'Change direction',
    clockwise: {
        label: 'Clockwise',
        icon: iconProps('arrow-rotate-left', 'regular', {animation: 'spin-reverse'}),
    },
    antiClockwise: {
        label: 'Anti-clockwise',
        icon: iconProps('arrow-rotate-right', 'regular', {animation: 'spin'}),
    },
})
