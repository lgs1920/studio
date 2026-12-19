# Replay Video Interludes with Mediabunny

Status: **TODO — proposed Replay integration**

Target release: `TBD`

Date: 2026-12-18

## Goal

Allow a user to insert an external video at a position in a Journey Replay.
While the interlude plays, the Replay route remains at its insertion position.
When the interlude ends, Replay continues from that same route position.
Interactive playback, seeking, and MP4 export must resolve the same schedule.

This proposal covers Studio's Replay integration with media decoding and
export. It does not define the generic media editor or its asset library.

## Current implementation

- `ReplayVideoTimeline` currently resolves pre-Replay, Replay, and post-Replay
  phases. It has no user-authored media interlude phase.
- `ReplayFrameTimeline` provides frame boundaries, and the Replay frame
  contract remains the playback and export time authority.
- The linked preparation Timeline is a controlled projection. Its saved
  `journey.replay.videoTimeline` value is not the canonical authoring model.
  The `journey.replay.timeline` authoring model remains planned work.
- `ReplayDeferredExporter` composes one Replay output frame at a time and
  submits it through Mediabunny's `CanvasSource` with explicit timestamps.
- The project already depends on Mediabunny (`^1.66.8`). `ReplayMediaMetadata`
  uses Mediabunny `Input` when rewriting output metadata.

See the [Replay Timeline editor evolution](CORE-REPLAY-TRACK-TIMELINE-EDITOR-EVOLUTION.md),
the [Replay Timeline preparation implementation](../specs/replay-video/CORE-REPLAY-TIMELINE-IMPLEMENTATION.md),
and the generic [Timeline media plugin specification](CORE-TIMELINE-MEDIA-PLUGIN-MEDIABUNNY-SPEC.md).

## Proposed Replay behavior

Represent each video interlude in the canonical Journey timeline with:

- a stable clip identifier and a media `assetId`;
- a route-position anchor, preferably measured as distance along the canonical
  Journey route;
- source in and out points;
- enabled state and any approved display or audio options.

The media file remains owned by the media asset layer. Journey timeline data
stores references and edit parameters, not a `Blob` or a transient object URL.

The preparation Timeline may display the interlude on a generic video track.
The Replay adapter owns the route anchor, phase projection, persistence, and
playback behavior. The sibling Timeline Web Component must remain
domain-agnostic and must not import Mediabunny or decode media.

The current one-clip Replay authoring shape must be extended so the runtime can
project route sections around interludes. A projected video interlude divides
the route schedule into a section ending at its anchor, the media phase, and a
section resuming from the same anchor. Pre-Replay and post-Replay clips keep
their existing ordering around this schedule.

During an interlude:

- the Replay route sample stays at the interlude anchor;
- route-derived camera and map state remain anchored to that sample;
- the media frame advances through the selected source range;
- the canonical Replay time continues advancing so seeking and export progress
  remain usable;
- after the interlude, route progress continues without a jump or duplicated
  route duration.

The interlude duration is derived from its source range and playback policy.
Any playback-rate control must be explicit in the media clip model and shared
by preview and export.

## Shared frame and media-time contract

For every canonical output frame, a Replay resolver returns the active phase,
route sample, and, for an interlude, the source-media timestamp. At normal
playback rate, the mapping is:

```text
sourceTimeMillis = sourceInMillis + (replayTimeMillis - interludeStartMillis)
mediabunnyTimestampSeconds = sourceTimeMillis / 1000
```

Clamp the result to the selected source range. Preserve the canonical Replay
frame boundaries and media trim points in milliseconds internally, then
convert timestamps to seconds only at the Mediabunny adapter boundary.

The media timestamp is derived from the canonical Replay frame, never from an
independent timer. During interactive playback, the preview renderer follows
that mapping. During scrubbing or seeking, it resolves the requested media
timestamp directly. The preview may use a browser video element for responsive
playback, while the export path uses Mediabunny decoding; both must consume the
same resolver result.

## Mediabunny export integration

Use a cancellable Studio media adapter to prepare each referenced source:

1. Create a Mediabunny `Input` from the asset source and resolve its primary
   video track.
2. Verify that the source has a video track and that the browser can decode it
   before recording begins. Report missing, corrupt, or unsupported media as a
   preparation error.
3. Use a `VideoSampleSink` or an equivalent decoded-frame provider to obtain
   the source frame requested by each canonical Replay output frame. Account
   for the media track's first timestamp when mapping source times.
4. Draw the decoded frame into the Replay composition target according to the
   selected fit and display mode. Compose widgets and other approved overlays
   through the existing Replay composition path.
5. Submit exactly one composed frame for each canonical output frame through
   the existing Mediabunny `CanvasSource`, preserving its timestamp, duration,
   ordering, and back-pressure behavior.

For monotonically increasing source timestamps, prefer an ordered sample
iterator such as `VideoSampleSink.samplesAtTimestamps()` where it fits the
frame loop. Use an on-demand retrieval path for isolated seeks. Close every
decoded sample after composition, stop active iterators on cancellation, and
dispose the input and other adapter-owned resources on every exit path.
Do not preload an unbounded media file into memory.

When source and output frame rates differ, resolve one source frame for each
canonical Replay frame. Holding or skipping source frames follows the resolved
timestamps; it must not change the Replay frame count or output schedule.
Reverse Replay and backward seeks must use the same route anchor semantics.
The media source's reverse-playback policy needs an explicit product decision.

The exporter remains the only owner of the output encoder. Do not add a
real-time `MediaRecorder` path or a second encoder for interludes.

## Audio

Video-frame synchronization does not by itself include source audio. The
current Replay export registers a video output track. If interlude audio is
required, define a separate audio policy for source trimming, mute state,
mixing with other Replay audio, and transitions at interlude boundaries. Use
Mediabunny's audio decoding and output APIs through the Studio adapter; do not
put audio decoding into the generic Timeline component.

The initial delivery scope must explicitly decide whether interlude audio is
included or muted. Do not silently drop audio from a source while presenting
the interlude as a complete audiovisual clip.

## Lifecycle and failure handling

- Prepare media metadata and decoder capability before export starts.
- Associate asynchronous decode results with the active export generation so a
  stale result cannot be drawn into a newer seek or export.
- Propagate cancellation through media preparation, decoding, and composition.
- Release decoded samples, iterators, input resources, and any object URLs on
  completion, cancellation, failure, and editor teardown.
- Keep missing-media and unsupported-codec errors visible and actionable.
- Preserve the existing Replay cleanup contract for camera ownership, scene
  state, render targets, and transient UI.

## Validation criteria

- An interlude freezes the route at its anchor and resumes at the same sample
  after its source range ends.
- The canonical timeline duration includes each enabled interlude exactly
  once, and route timing after each interlude remains correct.
- Interactive playback, scrubbing, reverse-direction Replay, and export resolve
  the same route anchor and media timestamp for a requested frame.
- Export output timestamps and frame count remain controlled by
  `ReplayFrameTimeline`, including when source and output frame rates differ.
- Multiple interludes, a seek into and out of an interlude, cancellation during
  decode, unsupported media, and cleanup are covered deterministically.
- Exported composition uses the requested media fit and crop without capturing
  preparation-only Timeline UI.
- Audio behavior is covered according to the validated product policy.

## Open product decisions

- Whether an interlude replaces the map image or appears as an overlay.
- Whether source audio is included in the first delivery and how it is mixed.
- Whether reverse Replay plays the source clip forward, mutes it, or supports
  reverse media playback.
- Whether interlude playback speed is fixed at `1×` or user-editable.
