# Replay Implementation Status

Status: current implementation inventory

Date: 2027-01-01

## Purpose

This document separates delivered replay capabilities from partial and planned
work. It must be updated when replay architecture changes. Detailed rationale
and target behavior belong in the current architecture and focused TODO specs.

## Replay user modes

Basic and Expert are user-facing configuration modes for the same Replay
session, frame resolver, and camera/runtime. They do not select separate replay
engines. Basic applies a restricted preparation and widget policy and uses the
guided camera configuration; Expert exposes the additional camera, clip, and
Replay controls. The linked preparation Timeline is available in Expert; Basic
Replay has no Timeline. In Expert editing, removing a widget clip or track
removes its associated video-board widget instance and clears its saved timeline
references. Both preparation headers expose a shared View menu for video-board
grid visibility and size, grid snapping, crop-relative alignment guides, and a
persistent Replay-only camera preview toggle independent of the normal map
CamBall preference.

Basic and Expert share the same Journey-owned Replay lighting settings. Auto
derives Sun and Moon state from the route sample time and location, ignores the
Weather day and night activation switches, and uses the configured Weather Sun
appearance, Moon intensity, and scene brightness. Auto always follows the lunar
phase calculated from Replay time. Fixed follows the route's changing Sun
position and selects its Sunrise or Sunset profile, while keeping Weather
appearance values fixed and honoring both Weather activation switches. Fixed
uses the configured Weather Moon phase; when that setting is Follow scene time,
it follows Replay time. An optional Journey
departure-time override preserves route elapsed time and updates the video
board's Dynamic Time display. Choosing Fixed opens the existing Weather drawer
on the `Daylight` tab and provides a Back to Replay action. The
`Night time` tab contains the night activation switch and Moon controls. Both
lighting tabs are disabled while the global Light effects switch is off, and
day/night switch changes leave the active tab unchanged. Auto and Fixed apply
an internal twilight fade to nighttime darkness and the projector without
exposing an elevation range control. Each lighting tab has a temporary Test action that
previews its configured mode without changing the saved Daylight or Night
switches; the preview ends when its tab or the Weather drawer closes. The Date
preview defaults to Median Journey when available and to Now otherwise. Replay
keeps its route time while the Weather drawer is open, and Weather Test actions
can temporarily use the selected preview date. Replay has no duplicate night
activation switch. Weather preview selects Sunrise, Sunset, or Night time from
the Sun position without changing the saved Day or Night switches.

The Replay scene transition overlay keeps a compact WelcomeHeroRoute worker
initialized while hidden, then shows the route animation under its status text
for visible preparation transitions. Its canvas is capped at 400 CSS pixels,
uses the active Brand color for its neon path and glow, and omits the location
annotations. Its moving point is scaled to 65% of the welcome animation's
default size. A full-window container centers a canvas no wider than 400 CSS
pixels without clipping its overflow.

Basic preparation uses those guides for the same widget alignment snapping as
Expert. Both modes use the active mode's normalized
camera settings for interactive preparation/playback and the same deterministic
Replay export path. Pitch sets the viewing angle and configured camera height
determines the target-relative range used as zoom. The single `cameraAngle` is
measured from the route tangent:
`0°` is along the trace, `+90°` right, `-90°` left, and `±180°` behind. The
camera always looks back toward the replay anchor. During Basic or Expert
preparation, the guide anchor and bearing follow the current Cesium projection.
The cone has a fixed nominal CSS-pixel length independent of map zoom and
Replay camera height. Its sides, rounded base, and angle arc use the same
projected local map-plane axes as the camera icon, preserving the scene's
foreshortening under pitch and heading changes. A final screen-space
layout fits its rounded base, tip, and camera icon inside the live crop. It
preserves the departure anchor when enough room remains and otherwise moves
the display into the crop instead of collapsing its length. Passive layout
changes do not move the Cesium camera or alter persisted Replay settings. During
video preparation, dragging the camera-angle guide applies the selected angle
and altitude to Cesium live while consuming the mouse gesture so Cesium's
navigation controller does not also act on it. The normal camera snapshot is
retained and restored when preparation closes. During video preparation, the
simulated route is fixed to the first 25% of total journey distance across
ordered track segments. It has no pointer or keyboard length control and no
arrowhead. Cesium draws 10-metre dashes with 5-metre gaps and a width of 3 pixels.
The lines sit 1.5 metres above the resolved terrain height and are depth-tested
against the scene. The preparation trace is removed before Record and when
preparation closes. No drone icon is shown at the departure.

When a camera edit settles, Replay checks the nominal camera-to-marker line of
sight across all route segments, including the departure, arrival, and both
sides of track breaks. Samples are spaced at most 25 metres apart on ordinary
routes and spread farther apart on long routes to bound the number of checks.
Terrain is queried from the active provider, so the scan covers locations off
screen. The first detected obstruction stops the scan and opens a dismissible
warning. In Expert Replay, the warning links directly to the advanced camera
control for automatic hidden-marker correction. New edits, leaving preparation,
and starting capture cancel pending checks. The estimate uses sampled terrain and the configured camera pose before
runtime tracking corrections.
Replay preparation and overhead map startup run in parallel. The main viewer
frames the departure once the overhead view renders with an active source,
reports that it is unavailable, or reaches the 400 ms startup deadline.
Preview tiles can continue loading after the recentering.
Mounting and crop-element replacement resolve the live crop even when React
has not yet supplied its element reference.
The simulated departure trace uses sampled terrain height and is reprojected whenever Cesium's
view or frustum changes, keeping it aligned to terrain. The trace, departure marker, and activity icon ease to their new
positions over a short animation. Changing the Cesium camera orientation also
refreshes the guide projection to keep the camera icon aligned to the trace
without changing `cameraAngle`; Cesium navigation cannot write camera settings.
The camera icon follows the local map plane. The journey activity icon stands
perpendicular to that plane and faces the angle camera marker at the cone tip;
both follow the scene projection.
Only dragging the camera icon adjusts its azimuth, preserving the prepared
height even when the pointer moves toward or away from the cone anchor. The
cone tip alone adjusts height. During preparation, the displayed source-trace
distance is fixed to 25% of the journey length. It has no resize control or
arrowhead. Cesium draws 10-metre dashes separated by 5-metre gaps at a 3-pixel
width, 1.5 metres above resolved terrain, and depth-tests them against the
scene so visible route sections remain when other sections are occluded.
Basic and Expert video preparation also mount a transient on-map camera
joystick: vertical input changes pitch, horizontal input changes height/zoom,
and diagonal input combines them without changing azimuth. Held deflection sets
the adjustment rate: a displaced thumb continues changing the pose until release
or return to center. Upward input and ArrowUp raise pitch toward the horizon;
downward input and ArrowDown lower it toward the ground. Rightward input and
ArrowRight zoom in; leftward input and ArrowLeft zoom out. Elapsed animation-frame
time keeps the rate independent of display frequency and bounds catch-up after
browser suspension. The handle springs back on release while retaining the
prepared pose. Its session API rejects writes during playback and capture.
Pointer cancellation, window blur, Journey replacement, and unmount cancel
pending input frames. The transparent card host leaves the surrounding map
visible. Three.js draws a smaller movable, concave on-map cuvette over a rounded
on-map ball. The cuvette conforms to the ball's spherical surface and fades
slightly near its edge. The wider seat ring has no base fill; broad, graded black
shadows and a diffuse white highlight on the light-facing inner slope define its
concavity. Both effects fade before its outer edge, which meets the map at ground
level, while unshaded areas leave the map fully visible. A second, three-pixel
contact ring with 0.8 alpha adds a dark seam at the ball's edge. Neutral
directional lighting shades the seat's concave normals without tinting the other
surfaces. The ball and cuvette share a slightly darkened tint blended from the
on-map surface, Brand, and active seasonal accent; their vertex shading remains
independent to preserve their different relief. A soft canvas shadow seats them
into the map surface. Mesh depth, normals, perspective, and directional lighting
provide relief to the ball and cuvette.
The thumb keeps an on-map CSS fallback
until WebGL is ready and whenever its context is unavailable. Focused arrow keys
offer the same controls without
visible buttons, labels, or measurements.
The circular pad moves the widget; dragging the thumb alone adjusts the
camera. Ctrl selects the initial dominant horizontal or vertical axis and
retains it until released, without jumping when free movement resumes.
Real Cesium camera tests cover Journey persistence, prepared-view updates,
capture rejection, and return-view restoration;
rendered browser validation remains pending.
The complete DOM guide is hidden while either route endpoint is outside the
viewport or terrain-occluded outside preparation. During preparation, Cesium
clips the depth-tested route to the viewport and hides only occluded sections.
Basic Replay disables camera diagnostics and adds a configurable-duration
trace-centroid focus phase after playback, rotating at one turn every five
seconds. Expert Replay exposes the camera diagnostics setting and uses configured
start/stop clips that can override the camera for their own phases.

Basic and Expert Replay recording use the deferred MP4 exporter, publish
deterministic frame progress to the Replay monitor, and hand the completed MP4
to the standard preview and sharing dialog. All video files are created by
Replay MP4 export. `ReplayMediaCapture` handles still screenshots and media
handoff; it does not encode video.

Basic Replay additionally has an opt-in Dry run setting. It walks the complete
configured timeline at 15 FPS with Low trace sampling (512 points) and the
Standard render host. It updates the camera, trace, and logical widgets. Tile
prewarming remains enabled, with readiness checks bounded to 250 ms at phase
boundaries and final frames. Intermediate frames do not synchronously flush
Cesium or wait for tiles. Widget capture readiness,
bitmap capture, output image composition, and encoding are skipped. Its compact
monitor displays integer progress and frame counts without an image preview.
Saved Record sampling, video quality, FPS, and render-host preferences remain unchanged.
Product export and Dry run apply each controller seek through the guarded frame
callback rather than also invoking the interactive scrub listener beforehand.
Supplied trace guides are converted once per installation instead of once per
property evaluation. A CPU-only 5,000-point, 421-frame synthetic scenario with
the production controller, renderer, and a real Cesium Camera reduced the
profiled Dry-run frame-work interval from 22.9 s to 2.0 s. This excludes WebGL
rendering, tile loading, bitmap capture, and encoding; it is not an end-to-end
recording benchmark or visual validation.
The Basic settings popup also exposes border/fill colors, a border toggle, four
fixed trace/marker presets, and a global POI inclusion switch with a 50–500 metre
distance slider. Global POI settings default to included at 500 metres and
persist with application defaults and Journey settings. Changing the filter
refreshes nearby POIs and recomputes the Replay timing profile and duration.
These controls have reactive previews and Journey persistence.
Its Widgets section provides Show Compass, Show Dynamic Stats, and Show Profile
switches, enabled by default and written to the active Journey's `replay.basic`
settings rather than application-wide Replay defaults. The Basic Replay widget
policy uses them for preparation preview and video composition.
The thin preset reduces the trace scale to 0.65 while keeping the marker at the
small preset's baseline. Its duration choices include 45 seconds and one minute.

Basic/Expert support is present but incomplete:

- Expert camera and progression settings are initialized from Basic settings
  on first entry. Camera edits from the drawer and direct map interaction, plus
  progression edits from the drawer, synchronize with `journey.replay.expert`
  and persist after editing settles. Profile-info edits still need a matching
  journey writeback.
- Replay mode resolution keeps Basic authoritative while its preparation is active,
  then prefers the saved mode over the runtime store's default. Remaining
  render-plan and context signatures still need to include the effective
  mode/configuration consistently. Replay now resolves the selected journey
  from the main store before the legacy global reference and keeps the live
  camera pitch when Basic preparation rebuilds its sampler.
- Basic defaults differ between runtime normalization and
  `public/replay.yaml`; align the defaults so imported and freshly-created
  settings resolve consistently.

## Implemented on `refactor/replay-architecture`

- Opt-in Basic Replay Dry run over the complete deterministic timeline, with
  camera/trace/widget-state updates, tile prewarming and bounded tile readiness.
  It skips widget bitmap capture, image composition, and media output; its
  compact monitor reports progress and frame counts without a preview. Record
  and Dry run share worker-prepared route samples in frame order, with small
  batches allowing frame rendering to start before the full route is sampled.
- Versioned replay definition, render plan, frame intent, and frame result
  contracts.
- Shared frame resolution and publication boundaries for Replay playback,
  capture, and scrub.
- Canonical renderer-independent camera definitions and commands.
- Deterministic Cesium camera command application.
- Real-time progress slider with coalesced latest-request-wins scrubbing.
- Asynchronous cancellable settled-frame qualification.
- Explicit replay session ownership and guarded cleanup.
- Canonical camera-command continuity across transitions and clips.
- Explicit owner-scoped viewer, scene, and canvas render targets.
- Standard / Fast remains the default MP4 path: it uses the visible Cesium
  canvas, automatic resolution, adaptive tile readiness, and allocates no extra
  WebGL context. Native HQ is an explicit second path that creates one isolated
  no-loop `Viewer` per export, with its own `DataSourceDisplay` for reconstructed
  scene entities. It renders at the requested physical drawing-buffer size,
  applies the export SSE policy, and leaves the interactive camera alone.
- Native HQ supports Automatic, 720p, 1080p, 1440p, 4K UHD, and custom output
  bounds. Explicit profiles are independent of FPS, keep the crop aspect ratio,
  verify the actual Cesium drawing-buffer dimensions and reject visible-canvas
  upscaling. Scene descriptors recreate terrain, imagery, configured 3D layers,
  supported atmosphere and lighting values, visible background tracks, eligible
  POIs, and target-owned Replay trace/marker entities. Unsupported active scene
  content fails with a compatibility explanation.
- Native HQ defaults to strict readiness for every exported frame: visible tile
  resources and a completed Cesium `postRender` boundary are checked on the
  isolated viewer, which has its own tile requests and cache. The prepared
  isolated camera is explicitly rendered before widget preparation so those
  requests begin early. After a bounded readiness timeout or tile failure,
  Record continues with the available frame instead of ending or pausing. The
  cancellable `Recording Pending` dialog stays visible while initial tiles load
  and clears when the scene first reports ready. Standard keeps its existing
  best-effort cadence and adaptive readiness settings.
- The existing performance report now identifies export mode, requested and
  actual render/composition resolution, codec, FPS, LOD, readiness outcomes,
  tile events, stage percentiles, total export wall time, and sampled heap use
  where the browser exposes it. Browser-wide WebGL inventory, GPU utilization,
  GPU memory, exact request counts, and cache misses remain unavailable.
- The compositor allocates its full-frame blur surface only when a blurred
  overlay is present, avoiding an unused output-sized canvas in ordinary exports.
- Basic and Expert product MP4 recording keeps the main Cesium scene visible,
  temporarily suspends its default render loop, and updates the viewer's entity
  visualizers before explicitly rendering each capture. Pending terrain/3D Tiles
  waits advance the same driver on bounded browser tasks. Success, cancellation,
  and encoding failure restore the original render-loop setting. The video
  composer copies this main canvas. A real Chromium WebGL regression exports a
  six-frame, 320-by-180 MP4 with a 4,096-point ground polyline and moving marker;
  inspected first/final captures retain the expected progression. This synthetic
  ellipsoid scene does not establish hardware export throughput or replace the
  pending fixed-provider reference-journey and covered-window validations.
- Deterministic Replay MP4 export at fixed frame timestamps, with monitor
  pause/cancel controls and preview/share handoff.
- Deferred MP4 export follows the Replay preparation timeline's selected start
  and end range while keeping frame timestamps local to the output and phase
  resolution anchored to the canonical source timeline.
- Unified transient Replay transport and export monitor hosted by
  the generic Widget manager. It retains normal replay scrubbing, playback,
  snapshot, and settings controls, then switches to the exact composed encoder
  frame, progress, dynamic duration/remaining-time metrics, icon-only lifecycle
  actions, inline fallback, and Picture-in-Picture cleanup.
- Logical crop viewport and physical output scaling for export and widgets.
- Visibility-aware widget capture with dirty bitmap reuse, synchronous export
  preparation for Stats/Compass/Profile, bounded cancellable capture, and
  lifecycle restoration of mirror scheduling. Export composition draws directly
  into the working frame with no autonomous compositor loop or intermediate
  full-frame copy. Browser regression scenarios cover real SnapDOM, Cesium
  crop pixel parity, and deterministic MP4 encoding, but complete browser
  validation remains pending: Chromium WebGL initialization is unavailable
  in the current environment. Reference-journey export validation and total
  export-time benchmarks for Standard and Native HQ have not been completed;
  see the [Native HQ performance report](CORE-REPLAY-NATIVE-HQ-PERFORMANCE-REPORT.md).
- Crop-aware isolated export camera frustums and readiness identity for 2D,
  terrain, and 3D Tiles capture.
- Frame-accurate export trace updates and deterministic Navigation camera updates.
- Shared Replay camera-motion smoothing for Basic and Expert playback and
  export. Heading anticipation and a short camera-anchor smoothing window scale
  with Replay duration. The smoothing-pass offset stays within one quarter of
  the projected crop width; the trace, marker, and visibility constraints use
  the original route sample. Tight alternating turns still use the separate
  camera-only chord rule when their cross-track spread is below half the
  projected crop width. Basic has a minimum Ease of `0.3`; Expert uses its
  saved Ease. Long untimed journeys at short playback durations still need
  visual export validation.
- Dynamic tracking confirms a sustained exit with two future route projections
  and starts its correction before the marker reaches the trigger boundary.
  Navigation retains its confirmed predictive collision check with a
  3-second base transition horizon. Live tolerance and visibility corrections
  use a cubic ease-in/out camera flight of at least 3 seconds, preserving any
  longer duration from the active camera Ease. Deterministic Basic Replay
  capture interpolates hard Navigation corrections for at least 3 replay-time
  seconds. Normal frame tracking and clip timing keep their existing behavior.
- Tracking anticipation uses the selected Replay duration for both timed and
  untimed GPX routes. Navigation confirms beyond its predicted exit. Production
  export invokes camera-anchor smoothing explicitly. Navigation transitions
  interpolate orientation through the canonical Cesium command adapter instead
  of rotating to the final target on their first frame. Real-Cesium-camera
  regression tests inspect every frame of a three-second correction; real video
  validation remains pending while the automated browser cannot create WebGL.
- Navigation capture preserves its held camera pose between corrections and
  reserves the final three Replay seconds for a smooth exact endpoint. Camera
  timing follows Replay progress independently of GPX recording duration and
  absolute clip-offset timestamps. A numerical run of the supplied 9,566-point,
  178.7 km untimed route at 30 FPS measured maximum direction changes of 0.67
  degrees per sample for a 10-second Replay and 0.75 degrees for a 30-second
  Replay with flat terrain, height 3454 m, pitch -30 degrees, and angle 65 degrees.
  This camera-only measurement is not a rendered video validation.
- Crop containment remains active through Navigation transitions and held
  poses. Tracking anticipation now includes the Replay height/pitch-derived
  visible ground span and route speed. Candidate projections distinguish the
  full CSS canvas from an offset crop. Safety corrections translate without
  changing orientation, frustum or geodetic height. A camera-only numerical
  check of the 9,566-point reference route at heights 539, 3454 and 7000 m,
  pitch -30 degrees, and an offset 640-by-480 crop inside a 1000-by-800 canvas
  found no off-crop marker positions at either 10 or 30 seconds and 30 FPS.
  This is not rendered Dry run or video validation.
- Widget buttons remain interactive during ordinary Replay playback. Replay
  no longer applies the visual-recording input lock to every widget; crop
  framing and layout interaction policies remain in effect.
- Moving clip readiness separated from settled waits.
- Linked-video Replay preparation timeline with a normalized transient
  multi-track projection, controlled playhead and scrubbing, widget visibility
  tracks and event ranges, widget-row ordering, a Journey-scoped snapshot,
  pre-Replay and post-Replay clip duration edits handed back to the existing
  Journey clip configuration, a resizable track-title legend, bounded ruler
  zoom, and throttled transient scrubbing. Playback and deferred export read the
  updated clip configuration; Replay's shared overlay resolver applies widget
  event visibility on the active frame.
- Expert interactive Replay now rebuilds trace geometry during playback at the
  renderer's normal geometry cadence and forces exact geometry at start and
  pause. Dry run applies trace updates through its deterministic frame path,
  while keeping its lower-cost geometry cadence between exact boundary frames.
  See
  [Replay timeline preparation implementation](CORE-REPLAY-TIMELINE-IMPLEMENTATION.md).

These items describe the current branch, not a released version. They remain
subject to the validation gates below.

## Partial implementation

- Start opens when Replay starts and Stop opens at route arrival when global and
  per-POI animation settings allow; a Start flag also opens at arrival when its
  `tooClose` Stop is hidden. Enabled endpoint animations now hold the shared
  Replay clock for one second at departure and arrival. Paused POI display
  windows and complete paired endpoint data presentation remain tracked in the
  POI animation TODO.
- The canonical frame contract coexists with mutable session controllers and
  compatibility store projections.
- Camera qualification still uses parts of the reactive runtime correction
  stack instead of a fully compiled qualified trajectory.
- The trace still uses Cesium entities and dynamic geometry rather than one
  benchmark-selected immutable capture representation.
- Scene descriptor replication covers the active supported environment but is
  not yet a generic clone of every possible Cesium primitive or provider.
- Automated tests cover contracts and routing, but fixed visual reference
  journeys and video artifact comparison are not complete.
- `JourneyReplayRunner` remains in the application for compatibility consumers.
- The delivered timeline is a transient preparation projection. Persisted
  editable timeline authoring, domain-level item trimming and overlap
  validation, and complete timeline-driven Replay authoring remain future
  work.

## TODO roadmap

| Status | Target | Work item | Detailed specification |
| --- | --- | --- | --- |
| PARTIAL / TODO | 1.0.0 | Complete synchronized replay-start camera editing while preserving the implemented canonical camera and clip continuity | [Start camera editor](../../todo/CORE-REPLAY-START-CAMERA-EDITOR-SPEC.md) |
| PARTIAL / TODO | 1.0.0 | Validate Basic Replay Dry run visually on a real reference journey and confirm completion and cancellation cleanup in a WebGL browser | [Dry run issue #533](https://github.com/lgs1920/studio/issues/533) |
| PARTIAL / TODO | 1.0.0 | Validate main-scene product MP4 export on fixed imagery, terrain, and 3D Tiles journeys, including recording with the browser window fully covered; prove camera parity, return-view restoration, and visual quality | [Replay quality validation](CORE-REPLAY-QUALITY-VALIDATION.md) |
| IMPLEMENTED | 1.0.0 | Deliver linked Replay preparation as a compact controlled Timeline preview | [Timeline implementation](CORE-REPLAY-TIMELINE-IMPLEMENTATION.md) |
| PARTIAL / TODO | 1.0.0 follow-up | Connect remaining Timeline domain commands, Action Mode, and clip double-click navigation | [Timeline implementation](CORE-REPLAY-TIMELINE-IMPLEMENTATION.md) |
| TODO | 1.1.0 | Replace separated clip controls with the normalized editable multi-track replay timeline | [Track timeline editor](../../todo/CORE-REPLAY-TRACK-TIMELINE-EDITOR-EVOLUTION.md) |
| TODO | 1.1.0 | Replace the preparation snapshot and existing clip adapter with a canonical persisted timeline domain model consumed by Replay playback and export | [Track timeline editor](../../todo/CORE-REPLAY-TRACK-TIMELINE-EDITOR-EVOLUTION.md) |
| PARTIAL | Unplanned | Finish Basic/Expert settings ownership, effective-mode propagation, and consistent Basic defaults | [Replay user modes](#replay-user-modes) |
| PARTIAL / TODO | 1.1.0 | Complete pause-aware POI animation lifecycle and displayed fields on canonical Replay time | [POI animation](../../todo/CORE-POI-ANIMATION-DURING-REPLAY-SPEC.md) |
| TODO | 1.1.0 | Align clip altitude inputs and continuity across reordered sequences | [Clip altitude alignment](../../todo/CORE-CLIP-ALTITUDE-DATA-ALIGNMENT-SPEC.md) |
| TODO | 1.1.0 | Add explicit Automatic, 720p, 1080p, and 4K Replay output profiles with capability checks | [Replay resolution profiles](../../todo/REPLAY_VIDEO_RESOLUTION_PROFILES_SPEC.md) |
| TODO | 1.1.0 | Implement the replay-synchronized repeatable Video Widget | [Video Widget](../../todo/VIDEO_WIDGET_SPEC.md) |
| TODO | 1.1.0 | Implement the Three.js drone path editor over the serializable runtime evaluator | [Drone camera editor](../../todo/CORE-DRONE-CAMERA-3D-PATH-EDITOR-SPEC.md) |
| TODO | Unplanned | Validate and schedule the Three.js HPR orientation sphere widget | [HPR sphere widget](../../todo/CORE-CAMERA-HPR-THREEJS-SPHERE-WIDGET-SPEC.md) |

Additional 1.1.0 architecture work remains to complete capture-time camera
qualification, migrate every dynamic consumer to canonical frame time, and
retire `JourneyReplayRunner` after all compatibility consumers have moved.

## Completion gates

Replay work is not complete merely because unit tests pass. The applicable
checks in [Replay Quality Validation](CORE-REPLAY-QUALITY-VALIDATION.md) must pass,
including a real Replay/capture visual run for changes that affect pixels,
timing, camera, scene readiness, overlays, or encoding.
