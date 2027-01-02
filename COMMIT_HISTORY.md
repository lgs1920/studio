# Commit History

## 2026-08-03 — [`docs: add Three.js camera orientation preview`](https://github.com/lgs1920/studio/commit/422a46c3994f4bcadce94a1385991f4e2d5551d9)

- Add the 3D Three.js camera HPR orientation sphere prototype, poster, and MP4 preview.
- Document how to view the embedded video and serve the deterministic interactive HTML preview.
- Keep the pinned browser Three.js modules beside the prototype assets for offline preview.

## 2026-08-03 — [`fix(replay): remove hidden trace geometry`](https://github.com/lgs1920/studio/commit/5fbb2abbb6982daf5e2a13d9cc5bac1b4c376654)

- Remove the replay data source and all replay entities when trace visibility is disabled.
- Recreate the source only after an explicit visibility request, keeping live replay and export cleanup consistent.
- Update renderer coverage to assert total source removal.

## 2026-08-03 — [`fix(replay): centralize trace visibility`](https://github.com/lgs1920/studio/commit/cc446bd685ddc42de3fe861e41bca4228bbeba94)

- Keep replay trace visibility in one renderer state shared by live playback and video replay frames.
- Prevent an update without an explicit visibility instruction from re-enabling a hidden trace.
- Add coverage for hide persistence and explicit reactivation.

## 2026-08-03 — [`fix(replay): remove trace data source on exit`](https://github.com/lgs1920/studio/commit/94f5f2dfc8f085a8489917a1cce9a752d0af6506)

- Remove the replay `CustomDataSource` from Cesium when playback ends or is stopped, cancelled, aborted, or restored for a dialog.
- Prevent an asynchronous source add from resurrecting a cleared replay trace.
- Add renderer coverage for complete data-source removal.

## 2026-08-03 — [`fix(replay): accelerate near-relief pitch correction`](https://github.com/lgs1920/studio/commit/ec6f8260dfec2d5965034a4a7cf225279bf25ff9)

- Measure rendered and terrain obstructions between the camera and the marker.
- Expand the proven-safe pitch envelope and accelerate the response for relief closer than one kilometer.
- Add regression coverage for immediate and near-relief correction timing.

## 2026-08-03 — [`fix(replay): stabilize camera tracking and pitch correction`](https://github.com/lgs1920/studio/commit/2fef3ddd521040b9423d8624e69c4bbb887b75d9)

- Keep replay pitch correction transient without persisting automatic camera frames as user input.
- Preserve Navigation recentering while visibility correction owns the camera.
- Align Draft and HQ camera resolution and remove replay camera console diagnostics.
- Update replay camera tests and technical documentation.

## 2026-08-01 — [`fix(replay): stabilize camera tracking and depth visibility`](https://github.com/lgs1920/studio/commit/eda0a39c90d64962f03d181055ae8017db52810a)

- Adapt replay tracking zones and camera transitions to short timeline budgets.
- Keep ground-offset camera heights anchored to the rendered marker and correct terrain/depth occlusion.
- Add camera regression coverage and update the replay camera specifications.

## 2026-08-01 — [`refactor(replay): centralize Draft and HQ video timeline`](https://github.com/lgs1920/studio/commit/1647403a9f49240b5627e9857c9f5a86f23dd8de)

- Share the canonical start, replay, and stop timeline between Draft playback and HQ export.
- Publish absolute frame timing and clip phase metadata to replay rendering consumers.
- Add unit coverage for timeline boundaries and Draft/HQ phase parity.

## 2026-08-01 — [`fix: align Vite config with native loader`](https://github.com/lgs1920/studio/commit/f8eed3f75dff4d563f6885596509a078540b79d5)

- Rename the Vite configuration to `.mts` so its ESM syntax is compatible with the native config loader.
- Replace CommonJS `__dirname` usage with `import.meta.dirname` and update related documentation references.
## 2026-08-03 — [`docs: include site and backend issue history in changelogs`](https://github.com/lgs1920/studio/commit/5a2e8191)

- Include all `site` and `backend` issues closed since the latest previous Studio release when preparing a changelog.
- Use the previous Studio changelog date as the boundary even when those issues have no Project `Target release` or milestone.

## 2026-07-28 — [`docs: require issue draft validation`](https://github.com/lgs1920/studio/commit/03ce0f44)

- Require clarification of missing issue details before drafting an issue.
- Require explicit user validation of the complete issue content before creation.

## 2026-07-28 — [`docs: update project rules`](https://github.com/lgs1920/studio/commit/f8b303ce)

- Require project documentation and issue content to be written in English.
- Define `Backlog` and the latest available milestone as defaults when issue values are not specified.
- Require every `PROJECT_RULES.md` change to use a dedicated commit, pull request, and merge into `main`.
## 2026-07-29 — [`chore: synchronize path aliases`](https://github.com/lgs1920/studio/commit/43756c42a7402b6fdc2bf86d9f7af131672c5315)

- Synchronize TypeScript, Vite, and Vitest path aliases.
- Add aliases for assets, widgets, settings, tests, events, core UI, and database modules.

## 2026-07-29 — [`fix(video): prevent replay focus flash on exit`](https://github.com/lgs1920/studio/commit/e8486c589fac0404919e631232503625b6a74d51)

- Pre-focus the final replay scene before opening the video dialog after completion or early exits.
- Reuse the same focus and cleanup path for cancel, abort, and native dialog close flows.
- Add regression coverage for deferred scene restoration and focus ordering.

## 2026-07-29 — [`fix(replay): correct Draft replay timeline progress`](https://github.com/lgs1920/studio/commit/09f8515cc74077ecaf7ce6bf0528a19510bbf408)

- Calculate Draft progress from the complete replay timeline, including enabled start and stop clips.
- Prefer recorder elapsed time and the controller playback duration over sampler-only frame metadata.
- Add regression coverage for missing frame metadata, pre-plan progress, preparation reset, and final completion.

## 2026-07-29 — [`fix(replay): correct Draft replay progress percentage`](https://github.com/lgs1920/studio/commit/b0a24598a67ab327c56dd5b23bec45e78370b619)

- Resolve Draft replay progress from rendered frames or elapsed timeline time, with clamped 0–100 percent output.
- Use the complete Draft video timeline, keep updates monotonic, and preserve the final 100 percent state on stop.
- Add unit, UI, and integration coverage for frame progress, elapsed-time fallback, and Draft recording completion.

## 2026-07-28 — [`fix(replay): stop predictive pitch accumulation`](https://github.com/lgs1920/studio/commit/8d243946)

- Keep Draft lookahead available for heading and position corrections without applying predictive pitch when the current view is already visible.
- Make HQ use the current visibility state, reset deterministic follower velocity, and restore the exact nominal pitch.
- Add camera regression coverage and document the Draft/HQ predictive pitch contract.

## 2026-07-28 — [`fix(replay): depth-test the replay marker against relief`](https://github.com/lgs1920/studio/commit/fc6e7b4d)

- Keep the replay marker depth-tested so terrain relief and 3D tiles can occlude it.
- Add renderer regression coverage and document the relief-masking rule.

## 2026-07-28 — [`fix(replay): restore nominal pitch after temporary camera corrections`](https://github.com/lgs1920/studio/commit/6f64303f)

- Restore the logical nominal pitch after temporary navigation or Dynamic camera corrections.
- Document the distinct Navigation Z1 and Dynamic Z1/Z2 pitch rules.
- Add regression coverage for pitch restoration without bulk camera-path compilation.

## 2026-07-28 — [`fix(replay): align render contract consumers points 5-7`](https://github.com/lgs1920/studio/commit/02f21f5d)

- Make Draft and HQ consume the same logical replay render contract.
- Route HQ widget composition through the shared replay visibility resolver.
- Add regression coverage and document the Draft/HQ contract ownership rules.

## 2026-07-28 — [`fix: align test setup and profile metrics`](https://github.com/lgs1920/studio/commit/0339f1d4624969122f7ec165b48cc5d92399f653)

- Restrict Vitest discovery to actual test files and support Markdown imports and adopted style sheets in jsdom.
- Align POI editor, track visibility, profile metrics, and elevation profile test coverage with the current implementation.

## 2026-07-28 — [`fix: replay video debug overlays`](https://github.com/lgs1920/studio/commit/3c51b4035e3b8709f211796e19b999722126877f)

- Add a Debug camera switch to the Advanced camera setup for video-linked replay.
- Keep replay camera diagnostics visible on screen and in the composed video when enabled.

## 2026-07-28 — [`test(replay): cover repeated camera snapshot starts`](https://github.com/lgs1920/studio/commit/d55848268357f5d64bc5d76bf212dbdc39409809)

- Add integration coverage for repeated replay camera snapshot starts.

## 2026-07-28 — [`fix(replay): keep draft camera updates on live timing`](https://github.com/lgs1920/studio/commit/28600a614d05d01d57cc8980af78a289da24f28e)

- Keep Draft replay camera updates on live timing instead of forcing a logical camera trajectory.

## 2026-07-28 — [`fix(replay): keep stable logical camera poses deterministic`](https://github.com/lgs1920/studio/commit/d5e3c30360b508d7bb7b9f750f950fc36cb1179a)

- Preserve deterministic logical camera pose application while keeping normal replay playback on its live camera path.

## 2026-07-28 — [`fix(replay): finalize scene restoration after abort`](https://github.com/lgs1920/studio/commit/9292096b296cad353916a4ee255dbef25949bca0)

- Route aborted playback through the shared scene-restoration finalizer.
- Keep camera, UI, visibility, and replay state cleanup consistent after listener failures.
- Add regression coverage for the public restoration wrapper and premature abort path.

## 2026-07-28 — [`fix(replay): ignore stale Cesium focus after restart`](https://github.com/lgs1920/studio/commit/355d952efeb0596330294f50fd9902873229b431)

- Reapply the active replay camera pose when a cancelled Cesium focus operation settles late.
- Add regression coverage for replay restart and stale focus completion.

## 2026-07-28 — [`docs: clarify project issue and rules workflow`](https://github.com/lgs1920/studio/commit/7f91689356c7e7f1d28ac9341c40de226983e468)

- Clarify the English-only rule for documentation and issue content.
- Define validation and default backlog/milestone behavior for issue creation.
- Require project-rules changes to remain isolated in a dedicated change set.

## 2026-07-28 — [`docs: add GitHub Actions deployment migration study`](https://github.com/lgs1920/studio/commit/c7b1c7b4e638aaefe9965209a0468ad77216af66)

- Analyze staged migration strategies for Studio deployment through GitHub Actions.
- Define security, release, rollback, validation, and environment requirements.
- Keep deployment concerns separate from the Draft/HQ replay render-mode contract.

## 2026-07-28 — [`test(ui): align video download dialog assertions`](https://github.com/lgs1920/studio/commit/f948ac3a93fd983d1f9c90ad50a676d66ca7dd3b)

- Wait for the HQ download action to become available before asserting the dialog state.
- Align the draft download assertion with the current button label.

## 2026-07-28 — [`fix(ui): preserve cropper pointer pass-through`](https://github.com/lgs1920/studio/commit/29c01aa6f3db62cfc896ab3664ef4cd97c379952)

- Keep the cropper shell and crop overlay transparent to pointer events.
- Block input around the crop window while leaving the crop window available to Cesium.
- Cover the pass-through behavior and capture-lock interaction with UI tests.

## 2026-07-28 — [`test(replay): cover logical render contracts`](https://github.com/lgs1920/studio/commit/b84cfb2e13a35d848e3802b00d6b60907ff4c4e7)

- Add unit coverage for logical camera poses, frames, clips, and track paths.
- Verify that Draft and HQ share visual inputs while using distinct scheduling policies.

## 2026-07-28 — [`fix(replay): complete camera state and render mode fixes (#410 #427)`](https://github.com/lgs1920/studio/commit/99f724fa3b67a361c98ba3517feeb5d08c86d806)

- Complete replay camera state restoration and shared Draft/HQ render-mode contracts.
- Add replay integration and unit coverage for camera paths, scene state, export, and playback.
- Document the replay render-mode architecture and camera tracking-zone behavior.

## 2026-07-27 — [`fix(replay): remove replay and path logs`](https://github.com/lgs1920/studio/commit/263d6510b0beab739f89a538513ca3aaa051fc0f)

- Remove noisy replay and camera-path logging from playback and video synchronization flows.
- Preserve the replay camera and scene restoration lifecycle while keeping diagnostics available where needed.

## 2026-07-27 — [`fix(replay): align replay sync coverage`](https://github.com/lgs1920/studio/commit/526aa16901f6e37c9068713b63ae2efc7f099079)

- Align replay synchronization state, camera capture, and terrain lookup transitions across Draft recording and playback.
- Extend integration coverage for the synchronized recording flow.

## 2026-07-27 — [`Tune replay camera trajectory control`](https://github.com/lgs1920/studio/commit/57b73a6893c3df624881bc2c7a9c459fcdc70ff7)

- Tune replay trajectory pacing and turn responsiveness for constrained camera paths.
- Add duration-aware pacing support and cover the updated camera math.

## 2026-07-27 — [`Add replay camera path unit coverage`](https://github.com/lgs1920/studio/commit/25441f9bccdd8daab505f96d0bea4a35a1413def)

- Add unit coverage for the constrained replay camera path.

## 2026-07-27 — [`docs(replay): document camera update tracing and cache`](https://github.com/lgs1920/studio/commit/5928ab4b08a8e96d730983a26d773ef5f4d1f0ba)

- Document the replay camera update cache and the finer-grained update-step tracing.
- Clarify that the hot replay camera path now reuses an ephemeral per-update cache for repeated visibility and collision checks.

## 2026-07-27 — [`fix: stabilize replay Draft and HQ capture`](https://github.com/lgs1920/studio/commit/4b9d4d906297145624747b43cfb8811dec980a38)

- Remove synchronous bulk camera path compilation from Draft and HQ runtime capture.
- Start linked Draft replay outside the recorder start listener and expose preparation timing traces.
- Stabilize deterministic HQ frame state, camera ownership, widget readiness, and overlay composition.
- Add replay capture regression coverage and document the non-blocking runtime policy.

## 2026-07-27 — [`docs(path): note terrain collision correction`](https://github.com/lgs1920/studio/commit/7f9b40eee2b572435defdfee530da466a6cc0a49)

- Add a terrain collision avoidance note to the drone camera path architecture spec.
- Clarify that terrain correction must be serialized in the path for replay, Draft, and HQ reuse.

## 2026-07-27 — [`docs(replay): add glow neon spec`](https://github.com/lgs1920/studio/commit/5804643ca00fd482f268fd6b2973c6b849dab551)

- Add the replay trace and marker glow/neon specification under `tech-doc/todo/`.
- Link the new spec from the `tech-doc` documentation indexes.
- Keep the replay architecture document and unrelated runtime changes out of this documentation commit.

## 2026-07-26 — [`fix: smooth replay camera pitch and capture cadence`](https://github.com/lgs1920/studio/commit/e7e49f78f616da9733d7f8951029f24394158bde)

- Keep the nominal replay pitch when corrections rebuild camera frames.
- Bypass the small progress-key throttle while replay video capture is active so the camera follows every frame.
- Add regression coverage for the capture-active update cadence.

## 2026-07-26 — [`fix: preserve replay camera pitch through corrections`](https://github.com/lgs1920/studio/commit/e06a6451)

- Keep the nominal replay pitch when corrections rebuild camera frames.
- Stop replay corrections from inheriting the live Cesium pitch as the target pitch.

## 2026-07-26 — [`docs: refresh replay camera and HQ overlay docs`](https://github.com/lgs1920/studio/commit/fe1ab707)

- Refresh the replay core readme with the recent camera transfer and HQ overlay responsibilities.
- Document the camera cadence and cancellation refinement in the drone camera path spec.
- Note the hidden replay diagnostics canvas behavior in the replay video architecture TODO.

## 2026-07-26 — [`fix: stabilize replay camera path and HQ overlay capture`](https://github.com/lgs1920/studio/commit/29a72fee)

- Allow replay camera transfers to switch between frame and time cadence for draft capture.
- Support function-based camera transition cancellation tokens.
- Keep hidden replay diagnostics canvases visible to the HQ overlay composer.

## 2026-07-26 — [`fix: align replay camera path cadence and cancellation`](https://github.com/lgs1920/studio/commit/4b28cdd6)

- Allow replay camera transfers to run on a time cadence when draft capture needs it.
- Make camera transition cancellation handle function-based cancel tokens safely.

## 2026-07-26 — [`fix: scope panorama transfer to the widget`](https://github.com/lgs1920/studio/commit/6f30bf95)

- Keep the panorama flight local to `PanoramaWidget` and its transfer helper.
- Remove the broader replay camera architecture changes from the commit.

## 2026-07-26 — [`fix: scope panorama transfer to the widget`](https://github.com/lgs1920/studio/commit/acaaccdf)

- Keep the panorama flight local to `PanoramaWidget` and its transfer helper.
- Remove the broader replay camera architecture changes from the commit.

## 2026-07-26 — [`merge: sync main into 1.0.0-beta.4`](https://github.com/lgs1920/studio/commit/ebc72195)

- Merge the documentation changes from `main` into the `1.0.0-beta.4` branch.

## 2026-07-26 — [`chore: new beta version 1.0.0-beta.4`](https://github.com/lgs1920/studio/commit/3383ea30)

- Start the `1.0.0-beta.4` branch line with the new beta version marker.

## 2026-07-26 — [`docs: add tech-doc naming rule`](https://github.com/lgs1920/studio/commit/bf1fdfef)

- Add an explicit naming rule for `tech-doc` documentation files in `PROJECT_RULES.md`.
- Require uppercase, flat filenames with descriptive prefixes and no nested spec or todo document paths unless intentionally shared.

## 2026-07-26 — [`docs: rename provider and settings docs`](https://github.com/lgs1920/studio/commit/4325fd5b)

- Rename the provider reference to `tech-doc/specs/HOW_TO_ADD_PROVIDERS_LAYERS.md`.
- Rename the journey settings note to `tech-doc/specs/JOURNEY_SETTINGS_README.md`.
- Update the technical documentation indexes and root README links to the new names.

## 2026-07-26 — [`docs: rename current docs to specs`](https://github.com/lgs1920/studio/commit/31fa0eaf)

- Rename `tech-doc/current/` to `tech-doc/specs/` and move the dependency, provider, and sync guide references into the new specs tree.
- Update the documentation indexes and technical rules so specs live under `tech-doc/specs/` and tech-doc changes are merged to `main`.

## 2026-07-26 — [`docs: flatten tech-doc docs into current`](https://github.com/lgs1920/studio/commit/751a5110)

- Move the documentation previously stored under `tech-doc/deployment/`, `tech-doc/public/`, and `tech-doc/src/` into flat uppercase files under `tech-doc/current/`.
- Update the root and technical documentation indexes, plus internal references, to the new `current/` hierarchy.

## 2026-07-26 — [`docs: rename journey replay video issues`](https://github.com/lgs1920/studio/commit/f20f922e)

- Rename the replay/video architecture analysis document to a hyphenated uppercase filename.
- Update the root and technical documentation indexes to point to the renamed file.

## 2026-07-26 — [`docs: restructure tech docs hierarchy`](https://github.com/lgs1920/studio/commit/9646f47b)

- Rename the technical documentation moved out of `current/src` and `todo/src` to flat uppercase filenames under `tech-doc/current/` and `tech-doc/todo/`.
- Update all root, index, and internal documentation links to the new hierarchy.
- Restore and rename the weekly count API issue docs under the new flat naming convention.

## 2026-07-26 — [`docs: sync issue types from templates`](https://github.com/lgs1920/studio/commit/dcb2eeb0)

- Add hidden issue-type markers to the bug and feature issue templates.
- Add a GitHub Actions workflow and script that sync the repository issue type from the template marker or label fallback.

## 2026-07-25 — [`fix: throttle repeated codec error toasts`](https://github.com/lgs1920/studio/commit/3ef787f5)

- Throttle repeated video codec error notifications to one toast every 30 seconds per recording session.
- Add regression coverage for the notification interval.

## 2026-07-25 — [`fix: persist credits widget dimensions and scale`](https://github.com/lgs1920/studio/commit/1fc34739)

- Restore persisted Credits widget dimensions and scale during video-board rehydration.
- Keep fixed widgets at their saved scale when they still fit the crop and make the Credits target span its intrinsic width.
- Add regression coverage for rehydration and crop-board repositioning.

## 2026-07-25 — [`fix: align video creation action on mobile`](https://github.com/lgs1920/studio/commit/89f323d5)

- Move the HQ video creation action to a dedicated right-aligned row on mobile video previews.
- Add a regression assertion for the grouped action and expose its accessible label.

## 2026-07-25 — [`docs: specify POI replay animation`](https://github.com/lgs1920/studio/commit/122be7ee)

- Add the proposed POI replay animation specification, including endpoint pairing, field selection, pause ownership, duration validation, cancellation, and export synchronization.
- Link the specification from the root and TODO technical documentation indexes.

## 2026-07-25 — [`docs: specify clip altitude alignment`](https://github.com/lgs1920/studio/commit/3b5c651c)

- Add the proposed clip altitude continuity, absolute-value, reorder validation, warning, and dynamic boundary specification.
- Link the specification from the root and TODO technical documentation indexes.

## 2026-07-25 — [`docs: define issue creation workflow`](https://github.com/lgs1920/studio/commit/de27140f)

- Document the required fields, assignee, milestone, and backlog confirmation workflow for issue creation.

## 2026-07-25 — [`docs: note app icon refresh in beta changelog`](https://github.com/lgs1920/studio/commit/cdcbc97ae6a077ae3e5925b97d8e5ca95338fdf5)

- Add a short release-note line stating that the app icons and favicon have been updated.

## 2026-07-24 — [`docs: add direct logging rule`](https://github.com/lgs1920/studio/commit/673ed1d60e16b8e64f0cd3b1e2fb99fe1c79dbe8)

- Add a direct logging rule to `PROJECT_RULES.md` so explicit logging requests use native console methods without wrappers.

## 2026-07-24 — [`fix: keep theme swatches reactive and Safari-safe`](https://github.com/lgs1920/studio/commit/96ef8cf3cf7005cf72b10ab6332fbc3c3d299069)

- Add a Safari-compatible fallback for `matchMedia('(prefers-color-scheme: dark)')` listeners.
- Replace frozen swatch memoization in color editors with reactive swatch reads.
- Cover the listener fallback and reactive swatch behavior with tests.

## 2026-07-24 — [`fix: stabilize poi snapdom rendering in firefox`](https://github.com/lgs1920/studio/commit/4b756f79e0ab3160408c03a7ebe035018816f924)

- Add a regression test for the POI map card CSS.
- Contain the POI snapshot background in a positioned stacking context.
- Replace the shrinked POI inset shadow with a real border so Firefox renders the marker consistently.

## 2026-07-24 — [`test: update profile widget preview dimensions`](https://github.com/lgs1920/studio/commit/505c9226)

- Update the profile widget preview test expectations for the current rendered dimensions.

## 2026-07-24 — [`test: fix store proxy contract path`](https://github.com/lgs1920/studio/commit/420c57b0)

- Fix the `test:stores` script path and keep the store proxy contract test aligned with the current layout.

## 2026-07-24 — [`docs: add brand and season swatch reactivity spec`](https://github.com/lgs1920/studio/commit/a47fd1e260fdedbb32e4482cb8ebf0caef205e68)

- Add the brand and season swatch reactivity technical specification.
- Describe the `CHANGE_BRAND_COLOR` and `CHANGE_SEASON_COLOR` event contract, provenance tracking, and redraw batching rules.
- Link the new specification from the technical documentation README and the root README.

## 2026-07-24 — [`docs: document video crop behavior`](https://github.com/lgs1920/studio/commit/5a869824)

- Document the editable crop's persisted dimensions, edge-only snapping, and normalized scale contract.
- Clarify that leaving the video editor persists the mounted crop before the UI state changes.

## 2026-07-24 — [`fix: preserve replay focus restoration`](https://github.com/lgs1920/studio/commit/d725a4ea)

- Return the scene focus promise from `Journey.focus` so replay restoration can await it.
- Ensure replay focus restoration finishes even when the focus callback itself returns no value.

## 2026-07-24 — [`fix: stabilize video crop persistence`](https://github.com/lgs1920/studio/commit/ddb89962)

- Preserve logical video crop dimensions across editor sessions.
- Normalize crop scale, remove resize feedback, and snap the crop only to composition bounds.

## 2026-07-24 — [`docs: add weekly count api specs and issues`](https://github.com/lgs1920/studio/commit/e3b26a01)

- Add the weekly count API spec and separate backend and studio issue drafts.

## 2026-07-23 — [`docs: add internal database skill and architecture`](https://github.com/lgs1920/studio/commit/a095213c)

- Add the internal database Skill and separate its scope from feature-level browser persistence.
- Document IndexedDB schemas, JavaScript APIs, backup formats, local folder synchronization, security, and current limitations.
- Refresh the LocalDB API reference and synchronization guide against the implementation.

## 2026-07-23 — [`docs: refine replay timeline constraints`](https://github.com/lgs1920/studio/commit/fc61a8ad)

- Document the single replay clip shared by Draft recording and HQ export.
- Reduce the widget track limit from 120 to 20.

## 2026-07-23 — [`docs: update AI rules and skills for commit history`](https://github.com/lgs1920/studio/commit/b48f4893)

- Update the project rules and AI skills for commit history and technical-documentation organization.

## 2026-07-23 — [`docs: specify arrow widget`](https://github.com/lgs1920/studio/commit/105c9bb6)

- Specify the Arrow widget UI, Solid icon variants, circle markers, independent colors, scaling, rotation, and handle interactions.

## 2026-07-23 — [`docs: specify replay video widget`](https://github.com/lgs1920/studio/commit/ad4b4dd44e9eccbead02f5e62e6a55da43857a55)

- Document the Arrow widget and the replay video widget architecture.
- Define video source, replay timing, audio, trimming, end-of-video hiding, and HQ export behavior.

## 2026-07-22 — [`fix: preserve replay widget opacity and UI layering`](https://github.com/lgs1920/studio/commit/c256f26f352e75f5cd7492fc340e2c5d2e33c1c6)

- Preserve configured widget opacity during replay previews.
- Keep widget toolbars and menus above video widgets.

## 1.0.0-beta.3

- Add grid snapping and widget-to-widget snapping, including center alignment during video composition.

## 2026-07-22 — [`fix: improve widget snapping during video composition`](https://github.com/lgs1920/studio/commit/4df993376deeb3aace2a15411d7da4fc227f89d1)

- Snap widgets to one another on the active video board, including center alignment when widgets do not touch.
- Refresh snapping targets as widgets are added or removed and improve snap guideline visibility.

## 2026-07-22 — [`fix: start recording after video preparation`](https://github.com/lgs1920/studio/commit/39a5b57eba9d6f4333d73cb5464ceb02c9965924)

- Start recording automatically when the video widgets are ready after launching Record from the tunnel.
- Remove the duplicate Record button from the Video Recorder widget and cover the flow with integration tests.

## 2026-07-22 — [`fix: remove replay trace console logs`](https://github.com/lgs1920/studio/commit/c2a6f3e857458f68d17cd2f8bcc949fd33340ddf)

- Stop emitting `[LGS replay trace]` messages to the browser console while preserving internal replay diagnostics.
- Add a regression test for camera timing diagnostics.

## 2026-07-22 — [`fix: correct widget text rendering`](https://github.com/lgs1920/studio/commit/e9b95d5238c86b13dfe50861be3d856d77ce7b53)

- Preserve text widget scale state during editing.
- Render Journey Stats text shadows consistently and clip overflowing content.

## 2026-07-22 — [`fix: style selected tunnel step`](https://github.com/lgs1920/studio/commit/330b9fcf)

- Highlight the active Tunnel step with the on-map theme and compact spacing.

## 2026-07-22 — [`fix: stabilize journey toolbar replay controls`](https://github.com/lgs1920/studio/commit/0f981d6f)

- Stop Journey toolbar orbit controls without relaunching the camera rotation.
- Temporarily hide the Journey toolbar while linked replay video editing is open, then restore it without persistence.

## 2026-07-22 — [`fix: improve recording indicators`](https://github.com/lgs1920/studio/commit/76aac6eb)

- Use duotone recording indicators with white and state-specific colors.
- Distinguish preparation, ready, recording, and finalization phases for Draft and HQ workflows.
- Simplify recording labels and align progress metadata colors with the action icons.

## 2026-07-22 — [`fix: reset replay Z1/Z2 diagnostic overlay lifecycle`](https://github.com/lgs1920/studio/commit/370ed572)

- Show the Z1/Z2 diagnostic overlay at the start of every replay.
- Remove it at replay completion, stop, and video-dialog restoration.

## 2026-07-22 — [`fix: synchronize replay draft final frame`](https://github.com/lgs1920/studio/commit/7ddff621)

- Keep the replay trace scoped to the video scene.
- Preserve up to 2048 uniformly sampled trace points and the terminal point.
- Compose terminal replay frames before stopping the Draft recorder.

## 2026-07-22 — [`d35db5b`](https://github.com/lgs1920/site/commit/d35db5b) — Update bilingual homepage roadmap and access copy

- [2026-07-22 — `fix: make replay lookahead FPS aware`](https://github.com/lgs1920/studio/commit/42eb8c69)
- Replay camera look-ahead now accounts for the output frame interval in Draft and HQ.
- [2026-07-22 — `refactor: split journey replay responsibilities`](https://github.com/lgs1920/studio/commit/98a0e462)
- Split the journey replay facade from camera, session, runtime, visibility, and clip responsibilities.
- [2026-07-22 — `refactor: organize tests by responsibility`](https://github.com/lgs1920/studio/commit/387db846)
- Organized tests into unit, integration, and UI responsibility directories.
- [2026-07-22 — `docs: document internal skills`](https://github.com/lgs1920/studio/commit/9023ef5e)
- Documented the versioned roadmap and cloud access milestone.
- Split the 3D drone path editor specification from the drone camera runtime architecture.

## 2026-07-26 — [`fix: open code dependencies in stacked drawer`](https://github.com/lgs1920/studio/commit/acaaccdf)

- Added a stacked Code dependencies drawer to the Information panel.
- Moved the dependency inventory behind the drawer and kept the Credits tab link lightweight.
- Added coverage for the stacked drawer opening helper.

## 2026-07-30 — [`docs: define site and backend issue mirroring`](https://github.com/lgs1920/studio/commit/1802ff1858927fda9b0b807632681b6fa8641b8f)

- Require every open Site and Backend issue to have a corresponding Studio mirror.
- Preserve issue types, use domain-specific title prefixes and labels, and maintain reciprocal links.
- Prevent duplicate mirrors by checking existing open and closed Studio issues.

## 2026-08-03 — [`docs: specify camera HPR orientation sphere widget`](https://github.com/lgs1920/studio/commit/7d532e6b)

- Specify the proposed Three.js camera Heading, Pitch, and Roll orientation sphere widget.
- Document its interaction contract, Cesium camera ownership, capture behavior, and future implementation boundaries.

## 2026-08-03 — [`fix(replay): prevent trace redraw after playback`](https://github.com/lgs1920/studio/commit/73025a69)

- Prevent post-playback refreshes from recreating the replay trace while recording synchronization remains enabled.
- Cover inactive replay cleanup and active replay trace rendering with a regression test.

## 2026-08-04 — [`fix(video): support standalone video and replay modes`](https://github.com/lgs1920/studio/commit/8e335855)

- Keep video-only recording independent from Replay and omit the draft suffix outside synchronized mode.
- Keep Replay-only playback independent from video and display its trace without video synchronization.
- Preserve synchronized video and Replay recording with its existing Draft and HQ export flow.

## 2026-08-04 — [`docs: add beta.4 changelog`](https://github.com/lgs1920/studio/commit/536b4450)

- Add the 1.0.0-beta.4 release changelog with Studio and Backend closed issues, resources, feature backlog, and known issues.
## 2026-08-04 — [`chore: update studio version to 1.0.0`](https://github.com/lgs1920/studio/commit/7ca41a768d6ea45a79a8f0530db7bb85b39586e6)

- Update the Studio version from 1.0.0-beta.4 to 1.0.0.

## 2026-08-04 — [`fix(video): preserve credits and logo in HQ replay`](https://github.com/lgs1920/studio/commit/4098e6cc7344918d2037ded0f84d5b9b4543db29)

- Keep the mandatory Credits and Logo widgets mounted during HQ replay export.
- Exclude Credits tooltips from the widget canvas capture so hidden tooltip text does not appear in the generated video.
- Add regression coverage for HQ widget mounting and capture exclusions.

## 2026-08-03 — [`docs: record project rules changelog rule commit`](https://github.com/lgs1920/studio/commit/ceeb1356489eccc8cf6886380a828f0159af5570)

- Recorded automatically from Git history.

## 2026-08-03 — [`Merge pull request #451 from lgs1920/agent/project-rules-site-backend-changelog`](https://github.com/lgs1920/studio/commit/013dfce50c04e082275b44af2ef7b7fb33a0a51a)

- docs: include site and backend issue history in changelogs

## 2026-08-04 — [`docs: record beta.4 changelog commit`](https://github.com/lgs1920/studio/commit/48b252eedc6d75b3119a00cc686a29323a52c74b)

- Recorded automatically from Git history.

## 2026-08-04 — [`Merge branch 'main' into 1.0.0-beta.4`](https://github.com/lgs1920/studio/commit/d1b7f42d3c3883dd40fdea40ebb233009e1b807d)

- Recorded automatically from Git history.

## 2026-08-04 — [`Merge pull request #453 from lgs1920/1.0.0-beta.4`](https://github.com/lgs1920/studio/commit/c78d4aa59703e89c876107fbdeb35c762c75b9e1)

- 1.0.0 beta.4

## 2026-08-04 — [`feat(automation): update commit history after pushes`](https://github.com/lgs1920/studio/commit/90aeedcdc8c01273248557f3c1cb1b52f630cd69)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: automate commit history rule`](https://github.com/lgs1920/studio/commit/8ba13eef9efdd98c358fa06e437b32407ed1e28d)

- Recorded automatically from Git history.

## 2026-08-04 — [`Merge pull request #456 from lgs1920/agent/commit-history-automation`](https://github.com/lgs1920/studio/commit/6c8a7cafaec693f1cfc6a7c5c1c79336eb0efc23)

- feat: automate commit history updates

## 2026-08-04 — [`docs: record studio version commit`](https://github.com/lgs1920/studio/commit/61298cc6c8f5bf27b0c9d2c28c48963fb3970a34)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: record HQ replay widget fix`](https://github.com/lgs1920/studio/commit/55cc010eb431ccd7081a58bba2a5064f352324ea)

- Recorded automatically from Git history.

## 2026-08-04 — [`fix(replay): tune camera motion sensitivity`](https://github.com/lgs1920/studio/commit/e762e0621ba65cf33ad5f5203cf15c6dcce8e1eb)

- Recorded automatically from Git history.

## 2026-08-05 — [`chore: add CesiumJS agent skills`](https://github.com/lgs1920/studio/commit/3bff34a9e27e97f22b24c527259385d8acd7522f)

- Recorded automatically from Git history.

## 2026-08-05 — [`Merge branch 'chore/cesiumjs-agent-skills'`](https://github.com/lgs1920/studio/commit/b32bc09e8e0df8a67f2e5121ffe41fa3b9d53161)

- Recorded automatically from Git history.

## 2026-08-05 — [`Merge remote-tracking branch 'origin/main'`](https://github.com/lgs1920/studio/commit/61a3c6130f03b802970a378c9e0587e42c5d4524)

- Recorded automatically from Git history.

## 2026-08-04 — [`refactor(replay): group camera setup controls`](https://github.com/lgs1920/studio/commit/c8b6cece86bb920ddf085b8f7c51ccc3c7680f1e)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: specify Copernicus Sentinel-2 proxy and cache`](https://github.com/lgs1920/studio/commit/119ca4de76e859dae70019e3905d6d6835d04022)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: record Copernicus Sentinel-2 specification commit`](https://github.com/lgs1920/studio/commit/03ec9597e2527914e0d5a372f3b2592a204c8296)

- Recorded automatically from Git history.

## 2026-08-04 — [`fix(replay): align sensitivity slider hints`](https://github.com/lgs1920/studio/commit/e6621ecb66bdbc376c7be6bd32e22c4e6a570817)

- Recorded automatically from Git history.

## 2026-08-04 — [`fix(video): simplify share dialog labels`](https://github.com/lgs1920/studio/commit/7c39cb9aa2727d58c1508e9f0b2eaa4b9ebf05b4)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: record share dialog commit`](https://github.com/lgs1920/studio/commit/a1231fa52da4400f979b2c3f8b9253fa12d49600)

- Recorded automatically from Git history.

## 2026-08-04 — [`test(video): update share dialog expectations`](https://github.com/lgs1920/studio/commit/a42a71e534e052cc8991fa65a9f9367f62dfef10)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: record share dialog test commit`](https://github.com/lgs1920/studio/commit/de9f1ea539a5ec2fdb6fd5abbef63544b41599fb)

- Recorded automatically from Git history.

## 2026-08-04 — [`feat(automation): update commit history after pushes`](https://github.com/lgs1920/studio/commit/00598e7765311124ebd02488b876644b851898fe)

- Recorded automatically from Git history.

## 2026-08-04 — [`docs: automate commit history rule`](https://github.com/lgs1920/studio/commit/ed630d5732eddd60edf330530b6428169c155222)

- Recorded automatically from Git history.

## 2026-08-04 — [`fix: restore HQ replay controls positioning`](https://github.com/lgs1920/studio/commit/f7a55fa85759f374ad97a080fd18574621484b44)

- Recorded automatically from Git history.

## 2026-08-04 — [`fix: include skipped same-day commits in history`](https://github.com/lgs1920/studio/commit/dce687aba3064f13616dcec89f7ef8e6c5b81046)

- Recorded automatically from Git history.

## 2026-08-04 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/f6c481215395fba2eb41690a1634c0c865d77135)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-08-04 — [`feat(replay): add Glow and Neon trace effects`](https://github.com/lgs1920/studio/commit/f5511a6b4f6b78361f17ccdd5c31c0f007624090)

- Recorded automatically from Git history.

## 2026-08-05 — [`chore: add CesiumJS agent skills`](https://github.com/lgs1920/studio/commit/1b5ad1e5ac1fad84799b61041fed0f7246eb2025)

- Recorded automatically from Git history.

## 2026-08-05 — [`feat(replay): refine Glow and Neon rendering`](https://github.com/lgs1920/studio/commit/c2f6d2d7174536f2a29ec1ec4ad3fac61e047ea9)

- Recorded automatically from Git history.

## 2026-08-05 — [`fix(replay): hide trace after playback completion`](https://github.com/lgs1920/studio/commit/fbc91238eea239fd42add7bb13b74c1ad557e046)

- Recorded automatically from Git history.

## 2026-08-05 — [`feat: configure journey stats date-time layout`](https://github.com/lgs1920/studio/commit/47cd284b760eafc05ac3946e60089777e6b651d0)

- Recorded automatically from Git history.

## 2026-08-05 — [`docs: specify replay start camera editor`](https://github.com/lgs1920/studio/commit/3d77ba658383582df892d262348d37334905aafa)

- Recorded automatically from Git history.

## 2026-08-05 — [`docs: specify replay HQ recording monitoring`](https://github.com/lgs1920/studio/commit/2964a0ddbf641d3067d776c28b45917ab7399039)

- Recorded automatically from Git history.

## 2026-08-05 — [`docs: index replay proposals`](https://github.com/lgs1920/studio/commit/c6a3e0bc0b5b659f0b47f12ff39348583ca1c31c)

- Recorded automatically from Git history.

## 2026-08-05 — [`Merge branch 'tmp/replay-glow-neon' into 1.0.0`](https://github.com/lgs1920/studio/commit/3fc9f4d8fa2730428b6aad0675f6164da5a83161)

- Recorded automatically from Git history.

## 2026-08-05 — [`fix: align replay effect preview`](https://github.com/lgs1920/studio/commit/4d14864152ad2d584c6b74272d4c8f0dbfe510da)

- Recorded automatically from Git history.

## 2026-08-05 — [`fix replay camera continuity across clips`](https://github.com/lgs1920/studio/commit/f4884bcc6dfb4c7f8ada7d7f655c52194a9dd01f)

- Recorded automatically from Git history.

## 2026-08-05 — [`fix replay camera continuity and live recentering`](https://github.com/lgs1920/studio/commit/bcc58f1110e5c5fcf2105fe041ab04d1397a04b2)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix(replay): preserve camera height across clip transitions`](https://github.com/lgs1920/studio/commit/8901d04d4434493110472136d3143f26904ccef9)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix: update contact email address`](https://github.com/lgs1920/studio/commit/9bcfa84f421797b2b757827556ccc12d1af44af6)

- Recorded automatically from Git history.

## 2026-08-06 — [`feat: add secure email sending skill`](https://github.com/lgs1920/studio/commit/453aaccf6b34f08dd4a000289b638c674bb4e9ac)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix(replay): preserve clip camera paths and landing height`](https://github.com/lgs1920/studio/commit/4068d608cc255b0728717b14fca9ed849742627b)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix(deployment): load backend environment securely`](https://github.com/lgs1920/studio/commit/5c3d9766fca0fca839efce46d2fdc434a9c4934b)

- Recorded automatically from Git history.

## 2026-08-06 — [`docs(skill): document secure backend deployment boundary`](https://github.com/lgs1920/studio/commit/4af3904c41fc62030752722e5b1f6a38111375f5)

- Recorded automatically from Git history.

## 2026-08-06 — [`docs: describe backend environment deployment`](https://github.com/lgs1920/studio/commit/20030be9a103e6f5059d22bd41e00d565f53f9f1)

- Recorded automatically from Git history.

## 2026-08-06 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/88ff20618772c8c52b388dbf50b7cff1e6fd39fb)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix: rotate contact CSRF secret on deployment`](https://github.com/lgs1920/studio/commit/4e5609b9aef69b7be0ba8a11c458db4e07166fca)

- Recorded automatically from Git history.

## 2026-08-06 — [`fix: validate backend environment before transfer`](https://github.com/lgs1920/studio/commit/086362cf84e0642a7de019a41f8206dde6e8cb7e)

- Recorded automatically from Git history.

## 2026-08-07 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/d1dafc14db4f5b2e01183b6d525d43b42d304976)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-07 — [`fix: improve journey stats SnapDOM rendering`](https://github.com/lgs1920/studio/commit/2bf3c3c7cdbf9c44b5c9924350c84cfffa3f9f7c)

- Recorded automatically from Git history.

## 2026-08-07 — [`fix: allow configured origins for backend startup`](https://github.com/lgs1920/studio/commit/b2b72a2183d2eb4c2b7690e5d9bf608a08242aac)

- Recorded automatically from Git history.

## 2026-08-07 — [`fix: add backend support contact link`](https://github.com/lgs1920/studio/commit/9e6fdf59d303bae2dc0f4d82db681374cef6e31d)

- Recorded automatically from Git history.

## 2026-08-08 — [`feat: add logo PNG generation tool`](https://github.com/lgs1920/studio/commit/e5892c88752c72edcfe97b6f3f6e9c36a9020d2f)

- Recorded automatically from Git history.

## 2026-08-08 — [`feat: update logo assets and PNG exports`](https://github.com/lgs1920/studio/commit/ce4d80d535700bd82771abf7db2d0773aa7df87e)

- Recorded automatically from Git history.

## 2026-08-08 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/26aa483c2aa714c94263d478b11b40bcf037f64b)

- Recorded automatically from Git history.

## 2026-08-08 — [`docs: clarify changelog workflow`](https://github.com/lgs1920/studio/commit/c811037d6337578c02b7ca1414c69cdc0db21bed)

- Recorded automatically from Git history.

## 2026-08-08 — [`docs: link remaining changelog items`](https://github.com/lgs1920/studio/commit/4cf696c3a5f0325e171e08e7f7414438019ec24e)

- Recorded automatically from Git history.

## 2026-08-08 — [`docs: add 1.0.0 changelog draft`](https://github.com/lgs1920/studio/commit/edfe9ca9f6688a2e40e58696b7b39a919b5364a4)

- Recorded automatically from Git history.

## 2026-08-08 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/0e93da97d8e714354f9b30a4279707406c43b97a)

- Recorded automatically from Git history.

## 2026-08-09 — [`fix: allow site origin in proxy`](https://github.com/lgs1920/studio/commit/f5630d060ba23159c7ea22ae2b67348617f50a65)

- Recorded automatically from Git history.

## 2026-08-09 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/5f6292fadca8651b56ea63ba704c0abae7c0fc0b)

- Recorded automatically from Git history.

## 2026-08-09 — [`docs: add photo credits to Studio`](https://github.com/lgs1920/studio/commit/60b72316887f2036765ae8e727b9a0cc48d3dd4a)

- Recorded automatically from Git history.

## 2026-08-09 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/e96ec5b4d9fff2c92deeac9c009b63f0ff8481ec)

- Recorded automatically from Git history.

## 2026-08-09 — [`fix: allow origin header in proxy`](https://github.com/lgs1920/studio/commit/d51c156f4b5f076028253caf50d14303ca9f40b4)

- Recorded automatically from Git history.

## 2026-08-09 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/484ee166a5361b0d5badbd8c739160488ea13980)

- Recorded automatically from Git history.

## 2026-08-12 — [`docs: document available Bun commands`](https://github.com/lgs1920/studio/commit/d0abe71e1ab3b21c2e5570475dbbc7567132d9cb)

- Recorded automatically from Git history.

## 2026-08-12 — [`fix: configure persistent launch registration storage`](https://github.com/lgs1920/studio/commit/bda87418a02ea20bfe457376aca533170562bca1)

- Recorded automatically from Git history.

## 2026-08-12 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/bf87263beff5e02d813a524c908a15773f6f2760)

- Recorded automatically from Git history.

## 2026-08-12 — [`docs: add Three.js open source credit`](https://github.com/lgs1920/studio/commit/433df065e1b475551e04f219fa2d70ec6571d44d)

- Recorded automatically from Git history.

## 2026-08-12 — [`docs: regroup media and asset credits`](https://github.com/lgs1920/studio/commit/17c677e732f921d81b9dfec862c1f679977a97eb)

- Recorded automatically from Git history.

## 2026-08-13 — [`fix: crop generated logo PNGs to visible bounds`](https://github.com/lgs1920/studio/commit/e36abcc6d24c720bda8ef2525906e247cbb16061)

- Recorded automatically from Git history.

## 2026-08-13 — [`feat: add persistent Studio welcome hero`](https://github.com/lgs1920/studio/commit/72ed1b0587bd4539108133a2a27e4021a78dc5b2)

- Recorded automatically from Git history.

## 2026-08-13 — [`merge: persistent Studio welcome hero`](https://github.com/lgs1920/studio/commit/0b7d377c1e5099bf5cefb5819939eab4ae0a6b65)

- # Conflicts:
- #	COMMIT_HISTORY.md
- #	scripts/update-commit-history.mjs

## 2026-08-13 — [`merge: sync main with origin`](https://github.com/lgs1920/studio/commit/93807769aa81fa23ae8ca96c6216cb99b8aa2afb)

- Recorded automatically from Git history.

## 2026-08-13 — [`feat: add shared welcome media catalog`](https://github.com/lgs1920/studio/commit/6fef4b20c59c0613325271fc7cb3dac48686e24e)

- Recorded automatically from Git history.

## 2026-08-13 — [`feat: add welcome hero route and animation fixes`](https://github.com/lgs1920/studio/commit/f53eaabac4f90d0a529fb6249674c5f46f8d7f47)

- Recorded automatically from Git history.

## 2026-08-13 — [`chore: keep only current changelog draft`](https://github.com/lgs1920/studio/commit/89536eca148e8af911b31cedefa3a4e8d738fff3)

- Recorded automatically from Git history.

## 2026-08-13 — [`fix: include error details in support email`](https://github.com/lgs1920/studio/commit/da8973744380b1f3d0031f549c8a4ed874d7acd4)

- Recorded automatically from Git history.

## 2026-08-13 — [`docs: update media credits`](https://github.com/lgs1920/studio/commit/55043474ad2c458daab64e3fbe6abb7956f0a0b3)

- Recorded automatically from Git history.

## 2026-08-13 — [`feat: show welcome media credit`](https://github.com/lgs1920/studio/commit/32a7c1a4493ef12f4e1aca1eb029e362c3d34cb5)

- Recorded automatically from Git history.

## 2026-08-13 — [`fix: hide welcome language selector`](https://github.com/lgs1920/studio/commit/65bae0373ec854bf7e6b528520836b65e2265dd1)

- Recorded automatically from Git history.

## 2026-08-13 — [`fix: fade welcome route edges`](https://github.com/lgs1920/studio/commit/cd84107e306edd34cb974e7961bf0821ceeb0ff8)

- Recorded automatically from Git history.

## 2026-08-27 — [`docs: add analytical rigor rules`](https://github.com/lgs1920/studio/commit/befce56dd9cb314ae9556af4e0f6b37f685390d7)

- Recorded automatically from Git history.

## 2026-08-27 — [`chore: centralize project skills`](https://github.com/lgs1920/studio/commit/9274c378e382ff6e1ef2fccf7001e9dd4243917d)

- Recorded automatically from Git history.

## 2026-09-13 — [`feat(deployment): add Studio GitHub Actions deployments`](https://github.com/lgs1920/studio/commit/ea109ddc974e5d9475871261af9e66a43faeb133)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/main'`](https://github.com/lgs1920/studio/commit/fcce51ba4cd7f130fefaae38a7c6eb685c6b447c)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(ci): exclude vendored preview from lint gate`](https://github.com/lgs1920/studio/commit/8e44741b2920f243bb9723ad498f802471b979bb)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(deployment): support keyboard-interactive SSH auth`](https://github.com/lgs1920/studio/commit/15ee6efb8e44e274a8ca126155a42df68bf8b922)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(deployment): use OpenSSH for CI Studio commands`](https://github.com/lgs1920/studio/commit/1619f1cffd1bd8c81be9490121162962d5f93f55)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/main'`](https://github.com/lgs1920/studio/commit/82e30cb65185ce92ba8a0fa585acccdc85a4d9b1)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(deployment): drain CI SSH command output`](https://github.com/lgs1920/studio/commit/8ce745c893e762a3996453ba89c142748d51126b)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/main'`](https://github.com/lgs1920/studio/commit/461ecd7a8b907af453c8ea444f1efac46874b39a)

- Recorded automatically from Git history.

## 2026-08-13 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/8ecd3821a5ed81af5bdb8d811322c5eb32bcf582)

- Recorded automatically from Git history.

## 2026-08-13 — [`feat: show welcome build info`](https://github.com/lgs1920/studio/commit/c0ae51f2e9fc909ccc55df348acfc3aabe2ba553)

- Recorded automatically from Git history.

## 2026-08-13 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/537a9a75922824b7d9efd69648e8e662e747f685)

- Recorded automatically from Git history.

## 2026-08-13 — [`fix: align welcome hero halo with site`](https://github.com/lgs1920/studio/commit/f4b414079624c7ecd7329fc1a587bc0fdb8c2a80)

- Recorded automatically from Git history.

## 2026-08-14 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/35bc3436b10bc7ed5812bbceeccf3c68b86f477e)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-14 — [`feat: update Studio slogan`](https://github.com/lgs1920/studio/commit/681165af469e6fbfad966171b6814fe05bb68739)

- Recorded automatically from Git history.

## 2026-08-14 — [`feat: crossfade welcome hero videos`](https://github.com/lgs1920/studio/commit/83969121587aa0bb3e0012844637dc27a236263a)

- Recorded automatically from Git history.

## 2026-08-14 — [`fix: smooth welcome hero video transitions`](https://github.com/lgs1920/studio/commit/f8cd9d167bf4e655c37d2e3e7f747fbd9899a848)

- Recorded automatically from Git history.

## 2026-08-14 — [`fix: remove initial welcome hero video fade`](https://github.com/lgs1920/studio/commit/0c46716dfdcb4de2ba9fb768c1fe9a6e11afaf49)

- Recorded automatically from Git history.

## 2026-08-14 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/db20ccb8e51f93c3aae824f51db30a88cc5cf970)

- Recorded automatically from Git history.

## 2026-08-14 — [`style: make IGN logo white`](https://github.com/lgs1920/studio/commit/fc503f43163b375a387467b157bbdfc0aa790a0e)

- Recorded automatically from Git history.

## 2026-08-15 — [`docs: update 1.0.0 changelog draft`](https://github.com/lgs1920/studio/commit/b52e1c6b4a06aaed0269f1f71738debe5b34a534)

- Recorded automatically from Git history.

## 2026-08-15 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/c41f9cf9107944d6fd9d2009fd7c687bfc6dfcc5)

- Recorded automatically from Git history.

## 2026-08-17 — [`perf(capture): improve SnapDOM font precaching`](https://github.com/lgs1920/studio/commit/49ca3b0da906b82e2a42ad02a0c805f7ba02dae0)

- Recorded automatically from Git history.

## 2026-08-17 — [`fix(ui): update welcome hero loading state`](https://github.com/lgs1920/studio/commit/f6e7e7d6fc5c51d9734e0aa71a77b69efca96ecc)

- Recorded automatically from Git history.

## 2026-08-17 — [`docs: document Bun migration study`](https://github.com/lgs1920/studio/commit/b3d201d7f24a6ce66c7253d659f2489f7e53e23b)

- Recorded automatically from Git history.

## 2026-08-17 — [`fix: handle local file reading errors`](https://github.com/lgs1920/studio/commit/67dce8bf4cf3bdcf744027ac7fe5431a31b91463)

- Recorded automatically from Git history.

## 2026-08-17 — [`fix(replay): continue HQ export after tile timeout`](https://github.com/lgs1920/studio/commit/bb12a862b7ff0d7f93092d89e7f27b9fcd443092)

- Recorded automatically from Git history.

## 2026-08-17 — [`perf(replay): retain Cesium tiles during HQ export`](https://github.com/lgs1920/studio/commit/ea4426a9e852cd77929b4938a7e353650ba2d730)

- Recorded automatically from Git history.

## 2026-08-18 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/37dee8ed2234902a90a300ce595e6ddbcba9d72b)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: stabilize PWA update flow`](https://github.com/lgs1920/studio/commit/7a47d113ce53194663fa431564f40bd655d929b1)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: fingerprint PWA releases reliably`](https://github.com/lgs1920/studio/commit/c5a4777abb396ec8a2c5b507b05c1be072d4f763)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: hide boot splash in webapp`](https://github.com/lgs1920/studio/commit/1d80dbdbf3198bfb3a3cb8d08936c09a6312cbac)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat: support layer-specific map credits`](https://github.com/lgs1920/studio/commit/8678f3217417d444da3e1b66cbaef7ca6ae343d4)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat: add internal Google Maps attribution`](https://github.com/lgs1920/studio/commit/8eed89e343e2996600ef601a0ae42b4d2e61498e)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: remove webapp startup flash`](https://github.com/lgs1920/studio/commit/b8d2f62398d7012b8d3d22a6b955059c8bd1409f)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: improve PWA icon masks`](https://github.com/lgs1920/studio/commit/f1c3875ba51052396ac5010839a49295a84d9e68)

- Recorded automatically from Git history.

## 2026-08-18 — [`docs: enforce explicit user intent`](https://github.com/lgs1920/studio/commit/6325b0170728ce9d4ff31750bacba38d6c80f26b)

- Recorded automatically from Git history.

## 2026-08-18 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/2a1edda379e2864f05499f70905aa758f14ffa2d)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: add Google Maps attribution to photorealistic 3D tiles`](https://github.com/lgs1920/studio/commit/7879f068dbb40f41990896001cb319dc24ad9346)

- Recorded automatically from Git history.

## 2026-08-18 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/d6ce39a5c477d651028130652a4cb6b9581674be)

- Recorded automatically from Git history.

## 2026-08-18 — [`style: refine credits bar spacing`](https://github.com/lgs1920/studio/commit/97c235b9e79f1c5f68ff8305d37fc87fd7368895)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: prevent stale Esri credit with Google 3D`](https://github.com/lgs1920/studio/commit/4e33456a5f637ab1cbff28d697f4a393a57b754c)

- Recorded automatically from Git history.

## 2026-08-18 — [`style: refine widget credit spacing`](https://github.com/lgs1920/studio/commit/555b06fcc91fd53222dbf2a748eff3cd54d8d43a)

- Recorded automatically from Git history.

## 2026-08-18 — [`docs: document PWA installation and updates`](https://github.com/lgs1920/studio/commit/c9d6838c2a79b4381fde5684813c21b191a3982e)

- Recorded automatically from Git history.

## 2026-08-18 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/375464835bc8f601e16205d3e725c2a50e369dad)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix: align boot splash image with welcome video`](https://github.com/lgs1920/studio/commit/a6b69145d431c9424dfd1b2dfff2122a748d6ba9)

- Recorded automatically from Git history.

## 2026-08-18 — [`fix global label-at-start hint layout`](https://github.com/lgs1920/studio/commit/86957a0e7a327cefddf16ee6408074382f3e9240)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat replay tile readiness settings`](https://github.com/lgs1920/studio/commit/bf66876d4d65c2a90812aa0516a84bd78c1a6f51)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat coordinate replay scene tile readiness`](https://github.com/lgs1920/studio/commit/907f6a5a5aaf2baa7ae2de20737457a274a2fba9)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat prepare replay tiles before HQ capture`](https://github.com/lgs1920/studio/commit/1a611a0d92cd3a0e4fbaabf705cb4d4907e6868c)

- Recorded automatically from Git history.

## 2026-08-18 — [`feat expose replay tile readiness controls`](https://github.com/lgs1920/studio/commit/01ff65ad1ad8508a5212ecce71abd8f06ab2167a)

- Recorded automatically from Git history.

## 2026-08-18 — [`docs document replay tile readiness`](https://github.com/lgs1920/studio/commit/11eb13a6a558164712f23ff6941fbac81803b4d7)

- Recorded automatically from Git history.

## 2026-08-18 — [`docs research Cesium cloud resources`](https://github.com/lgs1920/studio/commit/c01e63b3ee9afec8bf76753f8d01c677998033ba)

- Recorded automatically from Git history.

## 2026-08-18 — [`docs specify journey Cesium lighting`](https://github.com/lgs1920/studio/commit/ced92860cbbac3abbce9ab127a9cc1e7d914b65a)

- Recorded automatically from Git history.

## 2026-08-18 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/9e27496dae4f49b7b2c4971dd9d60b4c4e3ad0c3)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: stabilize replay select values`](https://github.com/lgs1920/studio/commit/5c58fe64d28023f0dbe41cd3e360e3dbce47f2fa)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: keep crop zone centered during viewport resize (#470)`](https://github.com/lgs1920/studio/commit/c30793bf2d3b418cb0b26a8fd8c258aec080128a)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: render replay setup icon from fontawesome kit`](https://github.com/lgs1920/studio/commit/bd71d48d0df15d54449eb438587d7c800439bf79)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: add diagnostic details to error dialogs (#472)`](https://github.com/lgs1920/studio/commit/46dbbdb292d1cb28641288192e25c8e6117eaf20)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: keep replay popup toggle anchored`](https://github.com/lgs1920/studio/commit/38885c30701a27ac90b2a63d1733194876b55cf0)

- Recorded automatically from Git history.

## 2026-08-19 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/df073f0901ebbb101bc59d1bc7eb211c4780c6c1)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: add separate journey focus control (#445)`](https://github.com/lgs1920/studio/commit/c309e4480742709fd62088515089e2d0c9744289)

- Recorded automatically from Git history.

## 2026-08-19 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/b224453fa98179dfbcca38be7b4f2ab7c3061532)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: add journey metadata to recordings`](https://github.com/lgs1920/studio/commit/bf8794cda390c856d68236105c54b90358a7fc79)

- Recorded automatically from Git history.

## 2026-08-19 — [`fix: preserve metadata in HQ exports`](https://github.com/lgs1920/studio/commit/59ae000967eadd7a537a1f2fb46a402010c56a33)

- Fixes #467

## 2026-08-19 — [`Merge branch 'fix/replay-video-stats-overlay' into 1.0.0`](https://github.com/lgs1920/studio/commit/6afb4f6c3d0ba043bc59f8a1052b20fd49f03212)

- Recorded automatically from Git history.

## 2026-08-19 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/951a2c19b52e5909b7d8f536f2ebf510922cb914)

- Recorded automatically from Git history.

## 2026-08-20 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/5b5217d70904c363e3ce2142e65938fbb91f7bd1)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-20 — [`feat(video): consolidate recording HUD settings`](https://github.com/lgs1920/studio/commit/bd13f5db6a5bb1ea16e7635d88505c2f604b594f)

- Recorded automatically from Git history.

## 2026-08-20 — [`fix(widgets): normalize on-map bounds and margins`](https://github.com/lgs1920/studio/commit/869f65105f6abc0eb6030901b94663d3a3b67fb3)

- Recorded automatically from Git history.

## 2026-08-20 — [`feat(video): refine recording HUD controls`](https://github.com/lgs1920/studio/commit/cb5117915d63bb2658961f4601805d4f4fe23d40)

- Recorded automatically from Git history.

## 2026-08-20 — [`fix(video): adapt recording HUD for mobile`](https://github.com/lgs1920/studio/commit/7e787344b7256adb4ec74e275c49aaa279e7b6af)

- Recorded automatically from Git history.

## 2026-08-20 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/742fe379dd406e8fda3d4d7c53fcd5ce7517bb4c)

- Recorded automatically from Git history.

## 2026-08-20 — [`docs: synchronize branch documentation`](https://github.com/lgs1920/studio/commit/73acf296785a7b0910815347589b850b1ef9b135)

- Recorded automatically from Git history.

## 2026-08-20 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/2b4679ca5a6817f5967527297599a5e58aef825c)

- Recorded automatically from Git history.

## 2026-08-20 — [`fix(launch): enhance transition in webapp splash screen`](https://github.com/lgs1920/studio/commit/aa90dadbbbd884337e1694bb11676488bc7a7572)

- Recorded automatically from Git history.

## 2026-08-20 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/6023ccb64539a5356e74a7d91ec107e9169262b9)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: gate Cesium input during synchronized recording`](https://github.com/lgs1920/studio/commit/77321b5671b797affd742751f047e8bce8e8a198)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: align video HUD and recording controls`](https://github.com/lgs1920/studio/commit/a2887899df0a576c66c9dc6331e3721127acc672)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: route crop interactions to Cesium`](https://github.com/lgs1920/studio/commit/39a95b9f11860ce5b0b5e98c6891da0ccdc7b238)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: stabilize replay widget composition`](https://github.com/lgs1920/studio/commit/45040f34fc75cb2d6c01ca922d4a7f554434f7a5)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: keep crop pass-through outside Cesium widgets`](https://github.com/lgs1920/studio/commit/29bdc97750b035faf49a4c4124b0dff00fe0ae9b)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: enlarge HQ replay HUD actions`](https://github.com/lgs1920/studio/commit/fc02e1f6f2b400a49005b6047c63317a7899dfdb)

- Recorded automatically from Git history.

## 2026-08-22 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/c0e6d55779c01c2c982fb491a82caae7a3fbe542)

- Recorded automatically from Git history.

## 2026-08-22 — [`chore: keep Cesium skills up to date`](https://github.com/lgs1920/studio/commit/28b254a2e54c451763a9baa0561d87931bccabe9)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: reload after service worker activation`](https://github.com/lgs1920/studio/commit/02a3efbb60610495c80ebea6ff7a6156f0f9b59b)

- Recorded automatically from Git history.

## 2026-08-22 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/d992910585aed21ab6f291fd82993b2162efc003)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-22 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/71e2cc5fa656a3fd6efb2d082599081396d207fa)

- Recorded automatically from Git history.

## 2026-08-22 — [`fix: improve journey report exports`](https://github.com/lgs1920/studio/commit/622116c9a0e7e147a9d12baf15f0196c32f9db57)

- Recorded automatically from Git history.

## 2026-08-23 — [`docs: add replay quality audit`](https://github.com/lgs1920/studio/commit/ba67ead883b07ce7f729d874ca7578b5e3fb87c9)

- Recorded automatically from Git history.

## 2026-08-23 — [`Merge remote-tracking branch 'origin/fix/replay-video-stats-overlay' into fix/replay-video-stats-overlay`](https://github.com/lgs1920/studio/commit/07a8d5e066d33796529d76ddabcfd79ed1b5d846)

- Recorded automatically from Git history.

## 2026-08-24 — [`refactor: establish canonical replay frame pipeline`](https://github.com/lgs1920/studio/commit/29a3c0dcf99b4cbd7a0dcf2b2ec7b662a66ec6e9)

- Recorded automatically from Git history.

## 2026-08-24 — [`refactor: resolve replay frames lazily`](https://github.com/lgs1920/studio/commit/99833b8d5c37cfa991f26e8b672a926c427e3739)

- Recorded automatically from Git history.

## 2026-08-24 — [`refactor: canonicalize replay camera intent`](https://github.com/lgs1920/studio/commit/bad9c27c60f3020697af1e29ad26ab00be95fcf1)

- Recorded automatically from Git history.

## 2026-08-24 — [`refactor: apply canonical replay camera commands`](https://github.com/lgs1920/studio/commit/1081e7359aa44706913403fe47d62efa61c3e976)

- Recorded automatically from Git history.

## 2026-08-24 — [`docs: update dependency inventory path`](https://github.com/lgs1920/studio/commit/3765661395de797d028ef3a73b5c5eb037f0660f)

- Recorded automatically from Git history.

## 2026-08-24 — [`docs: reorganize technical documentation`](https://github.com/lgs1920/studio/commit/b58295c4518e70850ab7322b9749dfffe4085213)

- Recorded automatically from Git history.

## 2026-08-24 — [`fix: update information pane dependency source`](https://github.com/lgs1920/studio/commit/dcf9fbfeb5d26fb29fb1e896b62c5b4f37c5aa96)

- Recorded automatically from Git history.

## 2026-08-24 — [`refactor: isolate replay HQ rendering`](https://github.com/lgs1920/studio/commit/e1f7e1b90efcfb01d3f78599fedd4d3c77314143)

- Recorded automatically from Git history.

## 2026-08-24 — [`feat: complete replay recording integration`](https://github.com/lgs1920/studio/commit/498541d16ffb2b7b04d3e46bc02856a29f69a1c6)

- Recorded automatically from Git history.

## 2026-08-24 — [`docs: update replay architecture and status`](https://github.com/lgs1920/studio/commit/00b629a17095637db6f8efe0049aa82df54e0bf2)

- Recorded automatically from Git history.

## 2026-08-24 — [`Merge branch 'refactor/replay-architecture' into 1.0.0`](https://github.com/lgs1920/studio/commit/8c738656eb593a6ece2c8af373f4c64f9211811a)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-08-24 — [`docs: analyze parallel replay workspace execution`](https://github.com/lgs1920/studio/commit/2cf24f770a9f20ee397d90d789b7ebab6b561012)

- Recorded automatically from Git history.

## 2026-08-25 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/e479470595528f3343a05b063fa87f514790ade9)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-25 — [`fix: make Cesium Ion optional and provider-scoped (#483)`](https://github.com/lgs1920/studio/commit/6883ea049eeb5850c5ea6deecd74866b6ac27ccd)

- Recorded automatically from Git history.

## 2026-08-25 — [`refactor: remove obsolete FFmpeg conversion integration`](https://github.com/lgs1920/studio/commit/6acd6a252cbc8da9145a75177319470edfd9555e)

- Recorded automatically from Git history.

## 2026-08-25 — [`feat: add backend deployment monitoring`](https://github.com/lgs1920/studio/commit/ca4cfe535afaa1961dd6601cb6029f97494dcc0c)

- Recorded automatically from Git history.

## 2026-08-25 — [`fix: expose Bun to PM2 module installation`](https://github.com/lgs1920/studio/commit/7306e12a59d363470a6a821d497fd03875025cb1)

- Recorded automatically from Git history.

## 2026-08-25 — [`docs: update 1.0.0 release changelog`](https://github.com/lgs1920/studio/commit/627a1853072a493073491f2bd76be0e995c179dd)

- Recorded automatically from Git history.

## 2026-08-25 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/47e3894e2f48aba8bfd84170f0be35543ac87492)

- Recorded automatically from Git history.

## 2026-08-25 — [`docs: split Replay Timeline preview from editor specification`](https://github.com/lgs1920/studio/commit/3a2b9b9c4f199f2eb446cf9b284969ecd378602d)

- Recorded automatically from Git history.

## 2026-08-25 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/077f47711d4aa57fba7260fbaead95b59cfd5530)

- Recorded automatically from Git history.

## 2026-08-25 — [`fix: remove HQ camera selector from video dialog`](https://github.com/lgs1920/studio/commit/e6cda9ddbc3e4f2311304ba36a0edb074f5fdfdb)

- Recorded automatically from Git history.

## 2026-08-26 — [`fix(replay): stabilize preparation camera and live angle editing (#457)`](https://github.com/lgs1920/studio/commit/48c963fe158a2432bc0e6e78b6ca7f1301af74f5)

- Fixes #457

## 2026-08-26 — [`docs: update documentation paths`](https://github.com/lgs1920/studio/commit/32775487783cf1dc259ed3b61292c0d4804d22c7)

- Recorded automatically from Git history.

## 2026-08-26 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/0fcc656410f258727683f4677c2b9b92bb486781)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: unify camera adjustment overlay`](https://github.com/lgs1920/studio/commit/bd6c758da94d99775239e5bb54dc037ec68c7845)

- Recorded automatically from Git history.

## 2026-08-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b0f0fd01dbe7e2a05117140b701b5a19ca2ec888)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix(camera): prevent camera from moving below terrain`](https://github.com/lgs1920/studio/commit/672b9689505cbd5a822693bf170dfc3e72e90954)

- Recorded automatically from Git history.

## 2026-08-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/53c9e44cbf54e7207bc63985fee755bd4b8288be)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: use SnapDOM geometry for replay widgets`](https://github.com/lgs1920/studio/commit/514cf43bf722d3260216b5a71ac9e4bb5e242ebe)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: synchronize replay journey visibility settings`](https://github.com/lgs1920/studio/commit/92ee4134282c262ee326731f36d2c782455497ae)

- Recorded automatically from Git history.

## 2026-08-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/4be52e18433e62128ab4687d498714e667110ebd)

- Recorded automatically from Git history.

## 2026-08-27 — [`chore(events): remove canvas event trace logs`](https://github.com/lgs1920/studio/commit/0223534ab2b697858e90fe91a1c94766083e0e2d)

- Recorded automatically from Git history.

## 2026-08-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/d3e84d2040a123984469cfe97e43f23b8c6e9696)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: handle deployment Git synchronization`](https://github.com/lgs1920/studio/commit/7148f4f7966514fbe2bf5ca5aa721483de425a79)

- Recorded automatically from Git history.

## 2026-08-27 — [`docs: clarify deployment workflow`](https://github.com/lgs1920/studio/commit/fbcb300687145cbda7e84da794211df3afe17b86)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: preserve camera overlay during widget drag`](https://github.com/lgs1920/studio/commit/38d20ce7f9ab3b75c05ff75243ddfc2a96a559f7)

- Recorded automatically from Git history.

## 2026-08-27 — [`docs: add analytical rigor rules`](https://github.com/lgs1920/studio/commit/4470341dac68300c4cdb7b2bc845eef29fd0a2f7)

- Recorded automatically from Git history.

## 2026-08-27 — [`chore: centralize project skills`](https://github.com/lgs1920/studio/commit/aa83fcd4ec61c7fef51b67c6d302a3b8ece62de1)

- Recorded automatically from Git history.

## 2026-08-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/3c3a1ff96706fd7520fa5cab9609f3cd4c67bc3d)

- Recorded automatically from Git history.

## 2026-08-27 — [`fix: repair replay camera angle guide (#495)`](https://github.com/lgs1920/studio/commit/8f97c3aa2962eb81433a439695882dd9ce8d1566)

- Recorded automatically from Git history.

## 2026-08-28 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/736e9cb6d14be040e5b469be3c5de966ed199e96)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-08-28 — [`fix: preserve widget capture geometry`](https://github.com/lgs1920/studio/commit/bc4191ab6f9f0ccd0c35b13b6f44a06a0d370562)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix: stabilize default widget placement`](https://github.com/lgs1920/studio/commit/7e9abd4bee477cc6d82b24921c286eb6a51ef9e2)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix: rebuild replay camera angle guide`](https://github.com/lgs1920/studio/commit/8da62ee93b22c5dbc3bcd2a7c096d4dd2363b818)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix: refresh video stats canvas`](https://github.com/lgs1920/studio/commit/568dd1d324ad0957a22cc08cb723af8b18d426d1)

- Recorded automatically from Git history.

## 2026-08-28 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/1043af13d6abfbc47abab2c86824a426c764db39)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix: centralize replay preparation return`](https://github.com/lgs1920/studio/commit/085733b4f2a7ed94c7b4753c368ef576924c21e5)

- Recorded automatically from Git history.

## 2026-08-28 — [`test: enable canvas support in jsdom`](https://github.com/lgs1920/studio/commit/782c40bdf56b929f9ff32244a896c6e9583de4e1)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix(video): separate standard and replay entry points (#498)`](https://github.com/lgs1920/studio/commit/fa3ae9b5c84453914ba33753b39cb9784636a4cc)

- Recorded automatically from Git history.

## 2026-08-28 — [`test(replay): align current camera and smoothing contracts`](https://github.com/lgs1920/studio/commit/b94b96b8c89bb5a52d512492e0c0c46a1db3add8)

- Recorded automatically from Git history.

## 2026-08-28 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/903949b9f024fe9388a91e84160d3dd42d0a0cd8)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix(replay): use sliders icon in drawer title`](https://github.com/lgs1920/studio/commit/e6cb129432d15d8ecc48c17314c48804f9933a44)

- Recorded automatically from Git history.

## 2026-08-28 — [`fix(replay): restore main-scene pivot after preparation`](https://github.com/lgs1920/studio/commit/cdccb0a1f8d01917ad0d40aed48d3d4e1346267b)

- Recorded automatically from Git history.

## 2026-08-28 — [`feat(ui): display Studio initialization progress (#501)`](https://github.com/lgs1920/studio/commit/579320acc6db23db627b9d93a1d257ad1441f61f)

- Recorded automatically from Git history.

## 2026-08-29 — [`fix(ui): refine initialization welcome layout`](https://github.com/lgs1920/studio/commit/e3bf77deb30baa4931c1a4d37e8d6d45ac4e7fa2)

- Recorded automatically from Git history.

## 2026-08-29 — [`fix(pwa): defer update dialog until studio entry`](https://github.com/lgs1920/studio/commit/989e08750135e275398196c7e22dcbc5060f3c2b)

- Recorded automatically from Git history.

## 2026-08-29 — [`test: use LGS1920 fixture for journey metrics`](https://github.com/lgs1920/studio/commit/f5cd128ea81219418da07be5c1c403743992f956)

- Recorded automatically from Git history.

## 2026-08-29 — [`feat(replay): add preparation timeline`](https://github.com/lgs1920/studio/commit/d9da1fa3b7a9915292ae2c39fa3bfcfa3d701d82)

- Recorded automatically from Git history.

## 2026-08-29 — [`fix(widget): preserve profile and timeline dimensions`](https://github.com/lgs1920/studio/commit/a016c18dc46fb48be3d64cbb0b11e372364f5923)

- Recorded automatically from Git history.

## 2026-08-29 — [`fix(crop): restore crop zone selection`](https://github.com/lgs1920/studio/commit/4a9a3449a0b6fead83f24f0bdcff96a24ffee1f4)

- Recorded automatically from Git history.

## 2026-08-29 — [`fix(ui): stabilize widget stacking and editor controls`](https://github.com/lgs1920/studio/commit/8bbc0faf8bf54110adfc761e7b690700b11a1a13)

- Recorded automatically from Git history.

## 2026-08-29 — [`docs(replay): document preparation timeline changes`](https://github.com/lgs1920/studio/commit/097207f89d330627401f9a003fecd7b911f5a1ae)

- Recorded automatically from Git history.

## 2026-08-29 — [`feat(widget): add hide and show controls (#505)`](https://github.com/lgs1920/studio/commit/609e5a73071cd8276ab56b3e5215471c7ca71f32)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): simplify timeline action previews`](https://github.com/lgs1920/studio/commit/b6aafd47cf0035aa75e5ab28403e85438dd99691)

- Recorded automatically from Git history.

## 2026-08-30 — [`feat(ui): support link mode for ToggleStateIcon`](https://github.com/lgs1920/studio/commit/004820ae74079cf370e4217e13452d61151df037)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): align timeline track controls`](https://github.com/lgs1920/studio/commit/84f6d9e1fab3072e5207e0471338c5f3300f3395)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(ui): align widget menu theming`](https://github.com/lgs1920/studio/commit/bcde2dfeb35d07ddbd757fb43d5977382e6a3283)

- Recorded automatically from Git history.

## 2026-08-30 — [`chore: update project skills`](https://github.com/lgs1920/studio/commit/e9f2134cc14cf4a5eb786c5119d72c7a5043bc4d)

- Recorded automatically from Git history.

## 2026-08-30 — [`Merge remote-tracking branch 'origin/add-timeline' into add-timeline`](https://github.com/lgs1920/studio/commit/b291a8c69f2ba6ba776785386a65c6668a879540)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(widget): refresh catalog metadata from yaml`](https://github.com/lgs1920/studio/commit/a9bbbb2a89fed1c4e42f4c8aa79cd1c52d8b88ec)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(crop): add video resize context action`](https://github.com/lgs1920/studio/commit/94397284ba571e59305e15f9327daf7efc334048)

- Recorded automatically from Git history.

## 2026-08-30 — [`feat(replay): open editors from timeline actions`](https://github.com/lgs1920/studio/commit/c48a032a6677ed4a4c77aa84eeef0677270a71b1)

- Recorded automatically from Git history.

## 2026-08-30 — [`feat(ui): add hierarchical drawer navigation engine`](https://github.com/lgs1920/studio/commit/3551b66ab3ef8dc356c42e471a8cf6bbe0d58f89)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): toggle timeline drawer targets`](https://github.com/lgs1920/studio/commit/b9a5be3f6ef019bb5b3278d1090b6ea4f7fa1d91)

- Recorded automatically from Git history.

## 2026-08-30 — [`chore: add replay timeline skill`](https://github.com/lgs1920/studio/commit/f4cc4b4cb64f2c7edba96253d8eddb4db99d8676)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(ui): prevent native menus and text selection`](https://github.com/lgs1920/studio/commit/55111ac1864e99d6279f417be6ddd13fcc18570d)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(widget): reduce stats widget minimum width`](https://github.com/lgs1920/studio/commit/3f37dac1240b5744ae4420ed0d8bdcb5a5145011)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): stabilize timeline editor layout`](https://github.com/lgs1920/studio/commit/7ada6db995f53e23f889869bbb0cdc02220b72fc)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): accelerate timeline edge scrolling`](https://github.com/lgs1920/studio/commit/56b8f3c5c8ab23027fba508295bcb56b87065d9b)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): improve timeline edge scrolling`](https://github.com/lgs1920/studio/commit/e76dbecacbdb989886a5f4b0d85f2ea3cf4ca349)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): throttle timeline scrubbing`](https://github.com/lgs1920/studio/commit/b589fbee70fd37f489c8ecd5853305189510c395)

- Recorded automatically from Git history.

## 2026-08-30 — [`fix(replay): lighten hidden timeline hatching`](https://github.com/lgs1920/studio/commit/33fb55801db7b0cbd53c61c27d9487a1919671dc)

- Recorded automatically from Git history.

## 2026-08-30 — [`feat(ui): add LGS1920 Web Component timeline`](https://github.com/lgs1920/studio/commit/047c5b4d56b5f5abdfcdf9d9e971277c3be9605e)

- Recorded automatically from Git history.

## 2026-08-30 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/1ffe1053373d733441a11b8a30aa6127736292aa)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-08-31 — [`docs: clarify documentation status rules`](https://github.com/lgs1920/studio/commit/b0cb99380e9238e0cca0dbc78d862a940ab7dc7f)

- Recorded automatically from Git history.

## 2026-08-31 — [`chore(config): add Web Components Vite alias`](https://github.com/lgs1920/studio/commit/6eee1477c04aa6df78e7845c97ecd4935f98ada2)

- Recorded automatically from Git history.

## 2026-08-31 — [`feat(ui): add resizable side drawers (#507)`](https://github.com/lgs1920/studio/commit/ac26845654de2d80e3a5176c86eefa447e83af2f)

- Recorded automatically from Git history.

## 2026-08-31 — [`Merge remote-tracking branch 'origin/add-timeline' into add-timeline`](https://github.com/lgs1920/studio/commit/abc81587e88097c73a2663b5c7a3a5e251bc889c)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-08-31 — [`feat(replay): extend timeline web component`](https://github.com/lgs1920/studio/commit/b9cc4a791a43c66a6152cf5054b2825b66bdb08f)

- Recorded automatically from Git history.

## 2026-08-31 — [`docs(replay): document timeline web component`](https://github.com/lgs1920/studio/commit/a304c04f29bf241cd32c67edfe48cf942a77104f)

- Recorded automatically from Git history.

## 2026-08-31 — [`Merge remote-tracking branch 'origin/add-timeline' into add-timeline`](https://github.com/lgs1920/studio/commit/965b350184030730896825dd6895454c30bb7157)

- Recorded automatically from Git history.

## 2026-08-31 — [`Merge branch 'add-timeline' into 1.0.0`](https://github.com/lgs1920/studio/commit/0e36b2471468d4cabecc37caf5ce217310aa1068)

- Recorded automatically from Git history.

## 2026-08-31 — [`fix(replay): pre-bundle timeline dependencies`](https://github.com/lgs1920/studio/commit/e979eb9c708b1d912bfda8d806e0d68798a8b2b4)

- Recorded automatically from Git history.

## 2026-08-31 — [`Merge branch 'add-timeline' into 1.0.0`](https://github.com/lgs1920/studio/commit/58002a88e6b65965b609cdeb497fc980fd373cf0)

- Recorded automatically from Git history.

## 2026-08-31 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/6f105b57a0f85546e582dc0ff4ae6707908cd87b)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-08-31 — [`chore: document source file header policy`](https://github.com/lgs1920/studio/commit/1af411b79f3373e16c74475a7967c095143683d1)

- Recorded automatically from Git history.

## 2026-08-31 — [`chore: automate source file header updates`](https://github.com/lgs1920/studio/commit/8f41f0465c6b03b7c0283cb0478f15a36c3f359e)

- Recorded automatically from Git history.

## 2026-08-31 — [`refactor(replay): use timeline Web Component preview`](https://github.com/lgs1920/studio/commit/f8826b6fc1aae01df3342ca2217ae404f4882fa5)

- Recorded automatically from Git history.

## 2026-08-31 — [`chore: normalize source file headers`](https://github.com/lgs1920/studio/commit/dddfcc84d4e72ce43dc6364a24f86c27e13372ec)

- Recorded automatically from Git history.

## 2026-08-31 — [`fix: report all source header mismatches`](https://github.com/lgs1920/studio/commit/29e26ccae26e4bb1a86513ee47eb3dd60a537950)

- Recorded automatically from Git history.

## 2026-08-31 — [`style: normalize cropper test header`](https://github.com/lgs1920/studio/commit/a75b61b43f19d378c3ecd24aae652f9d4a08c66f)

- Recorded automatically from Git history.

## 2026-08-31 — [`style(ui): align LGS scrollbar with timeline`](https://github.com/lgs1920/studio/commit/a57ee5fc7259ae256f818cd426e71c9f905ce01f)

- Recorded automatically from Git history.

## 2026-08-31 — [`fix: stabilize lint and shortcut tests`](https://github.com/lgs1920/studio/commit/dff5495bc2de2ed72bd7bf5b1d102ca63bbfef00)

- Recorded automatically from Git history.

## 2026-09-01 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/e3d24c561a9a71a151765f2d651e68cfc821da6e)

- Recorded automatically from Git history.

## 2026-09-01 — [`feat(ui): extend timeline Web Component interactions`](https://github.com/lgs1920/studio/commit/ce0b7aed5aadc3017684f941955cd6fcbda0dce0)

- Recorded automatically from Git history.

## 2026-09-01 — [`refactor(replay): rename Replay clip phases`](https://github.com/lgs1920/studio/commit/c061d698b963a93ee9ba6f09b31dde1f245ace42)

- Recorded automatically from Git history.

## 2026-09-01 — [`feat(replay): enable timeline preview interactions`](https://github.com/lgs1920/studio/commit/409018f62b6b94f18b1c99edd88b62b214910d3b)

- Recorded automatically from Git history.

## 2026-09-01 — [`docs(replay): document timeline Web Component integration`](https://github.com/lgs1920/studio/commit/d2dfb63b90ad69afc4e5b305b6915e2041bba305)

- Recorded automatically from Git history.

## 2026-09-01 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/51aa743b324741d3a72caca98d1e49d423bc9dea)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-01 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/c5eba06cfa9ee1b07b0bf32880d4bacfe246980d)

- Recorded automatically from Git history.

## 2026-09-01 — [`chore: require stable fixes`](https://github.com/lgs1920/studio/commit/5cf399d375c9e8404391a529fc2ef8707dd24489)

- Recorded automatically from Git history.

## 2026-09-01 — [`feat(timeline): add transport and playhead controls`](https://github.com/lgs1920/studio/commit/b47da0ca5bc2f1850b8385b1ea4b7ddb627e153b)

- Recorded automatically from Git history.

## 2026-09-01 — [`feat(replay): synchronize timeline preview with Replay`](https://github.com/lgs1920/studio/commit/22d207aa8d92af952450bfc5a54962dc4edc28ac)

- Recorded automatically from Git history.

## 2026-09-01 — [`chore: protect uncommitted changes`](https://github.com/lgs1920/studio/commit/d38f05a53eac9cfd68c1d94a2529858a71a6f963)

- Recorded automatically from Git history.

## 2026-09-01 — [`docs: clarify Web Awesome usage rules`](https://github.com/lgs1920/studio/commit/2a383f5d3c395ab154f25980281f8041345cad6d)

- Recorded automatically from Git history.

## 2026-09-01 — [`fix: update replay clip icons and labels`](https://github.com/lgs1920/studio/commit/56c79705d56d358d97a26e2417544a76608a3636)

- Recorded automatically from Git history.

## 2026-09-01 — [`fix(timeline): preserve native split during interactions`](https://github.com/lgs1920/studio/commit/44601e8e2509c58cd45f5d21d5b5525e10d634ac)

- Recorded automatically from Git history.

## 2026-09-01 — [`refactor(timeline): keep React adapter passive`](https://github.com/lgs1920/studio/commit/9a9206451889d9f79a2a8b4408651a85ab8ab6e9)

- Recorded automatically from Git history.

## 2026-09-01 — [`docs(timeline): document native split and menu slots`](https://github.com/lgs1920/studio/commit/67cd228e78fc1bccd63df3bcaecbbc93864ae894)

- Recorded automatically from Git history.

## 2026-09-01 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/19dcb4bd17daf9e71901b53d60ec7b3d5df7f24c)

- Recorded automatically from Git history.

## 2026-09-01 — [`fix(timeline): keep track drag position stable`](https://github.com/lgs1920/studio/commit/67947df838161cda719af2d24c11850ce98e43ee)

- Recorded automatically from Git history.

## 2026-09-01 — [`style(timeline): use brand drag feedback`](https://github.com/lgs1920/studio/commit/6f19bbc6099c2a4085dbfa8b52704093250b18c6)

- Recorded automatically from Git history.

## 2026-09-01 — [`docs(timeline): document keyboard shortcuts`](https://github.com/lgs1920/studio/commit/0176b8fffec04bcccdd01f09de7cafa8d549917f)

- Recorded automatically from Git history.

## 2026-09-01 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/4af5287d838c026fbc230ed69622f140ef133e74)

- Recorded automatically from Git history.

## 2026-09-01 — [`fix(timeline): reject occupied clip drops`](https://github.com/lgs1920/studio/commit/ede1e31b05ca2f29bf392c7c7f101cfe0dbbc861)

- Recorded automatically from Git history.

## 2026-09-01 — [`fix(timeline): keep hidden track clips visible`](https://github.com/lgs1920/studio/commit/2b80ea271ffd2f7b328bfb76ee3fac4af550ad68)

- Recorded automatically from Git history.

## 2026-09-02 — [`refactor(timeline): simplify track titles and clip menus`](https://github.com/lgs1920/studio/commit/94a5e60d1373b1e6dd05c075f6498f3ed0cb70bb)

- Recorded automatically from Git history.

## 2026-09-02 — [`refactor(timeline): remove contextual menus`](https://github.com/lgs1920/studio/commit/0c42d73746b60f867f6779b03c3960d8a18a26cc)

- Recorded automatically from Git history.

## 2026-09-02 — [`fix(timeline): use success colors for valid drags`](https://github.com/lgs1920/studio/commit/295bdb05aa63ea728f7b5603ba16dd4b96d92e5e)

- Recorded automatically from Git history.

## 2026-09-02 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/7ccd7d018278c88919712217cf3cf10a5caa0a72)

- Recorded automatically from Git history.

## 2026-09-02 — [`fix(timeline): preserve playhead after range drag`](https://github.com/lgs1920/studio/commit/0244b7f5691f6f848735b282dcf9d67ebf0e263b)

- Recorded automatically from Git history.

## 2026-09-02 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/89a6ac0a6bf6daac77ef5dfa9ab420835a899839)

- Recorded automatically from Git history.

## 2026-09-02 — [`feat(timeline): support grouped tracks and adaptive zoom`](https://github.com/lgs1920/studio/commit/88a3b5d2270d521c22347581e866e21bda0a0111)

- Recorded automatically from Git history.

## 2026-09-02 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/a335e7452a982e70eee9d82788be7f5ff4678ead)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-02 — [`feat(widget-group): support grouped widgets across timeline and drawer`](https://github.com/lgs1920/studio/commit/471af250031cafdccc85586a1d49923d43c3f3b4)

- Recorded automatically from Git history.

## 2026-09-02 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/1db4db53359d15a5c28ba78878d72fded045d1da)

- Recorded automatically from Git history.

## 2026-09-02 — [`docs(changelog): document dense release link rules`](https://github.com/lgs1920/studio/commit/359e9e5e8437ea55312960faea17254d26364f24)

- Recorded automatically from Git history.

## 2026-09-02 — [`feat(timeline): add zoom view controls`](https://github.com/lgs1920/studio/commit/12778fd2f318e889fe8f26864168597fafc003ed)

- Recorded automatically from Git history.

## 2026-09-02 — [`feat(timeline): support clip drag and resize`](https://github.com/lgs1920/studio/commit/4a4d07aabdd9163249fc4cd2ec6bf2a996e8fea6)

- Recorded automatically from Git history.

## 2026-09-02 — [`test(replay): cover resizable clip lock`](https://github.com/lgs1920/studio/commit/aceab38704d16a679dbbfc774808320f3a7ea783)

- Recorded automatically from Git history.

## 2026-09-02 — [`fix(widget-group): dissolve groups with one remaining widget`](https://github.com/lgs1920/studio/commit/5d16658bd9436aeee93171591566124625092d80)

- Recorded automatically from Git history.

## 2026-09-02 — [`fix(timeline): keep secondary ruler ticks visible`](https://github.com/lgs1920/studio/commit/d5a6054d6e46e1a0cb5eae4a127c5b8225944c5e)

- Recorded automatically from Git history.

## 2026-09-02 — [`fix(timeline): reserve preview drag handle space`](https://github.com/lgs1920/studio/commit/38f8ef92b4d54c57d9d588b8e034ff6cc8d6b42d)

- Recorded automatically from Git history.

## 2026-09-02 — [`test(timeline): cover preview integration styles`](https://github.com/lgs1920/studio/commit/e11cfd61ba65bb3758444d78d9e4dd74418cb7a8)

- Recorded automatically from Git history.

## 2026-09-02 — [`docs(timeline): document editing and integration behavior`](https://github.com/lgs1920/studio/commit/36af8ee1f369c453e3d6cd5c5ae809087b6a16a5)

- Recorded automatically from Git history.

## 2026-09-02 — [`docs(release): update changelog and release workflow`](https://github.com/lgs1920/studio/commit/215baee3af00be8d47cc1c45993e5f8a884fda47)

- Recorded automatically from Git history.

## 2026-09-02 — [`chore(rules): update release changelog workflow`](https://github.com/lgs1920/studio/commit/1eb65ccacba473ac482412c5ac5beccbd0c9b331)

- Recorded automatically from Git history.

## 2026-09-02 — [`feat(timeline): add custom header menu and transport toolbar`](https://github.com/lgs1920/studio/commit/3640b39ef61c6d7621997a70f543dd01d329fae8)

- Recorded automatically from Git history.

## 2026-09-02 — [`feat(replay): embed recording settings in timeline preview`](https://github.com/lgs1920/studio/commit/a3ef34ed65edc0313e0793b33e6b054b23847fe9)

- Recorded automatically from Git history.

## 2026-09-02 — [`docs(timeline): document custom header layout`](https://github.com/lgs1920/studio/commit/b836eccecf1888a44d598fbaac825d0709fec4c4)

- Recorded automatically from Git history.

## 2026-09-02 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/587ff0d7f2797586cbb3fa81610234c6b418acf0)

- Recorded automatically from Git history.

## 2026-09-03 — [`fix(video): align timeline menu theme and popup controls`](https://github.com/lgs1920/studio/commit/5aa4972215b9d2e5337642924d150cdbc7c8017f)

- Recorded automatically from Git history.

## 2026-09-03 — [`fix(timeline): preserve widget selection on timeline surface`](https://github.com/lgs1920/studio/commit/d68241e75b129a27e9b3888538cb1af3b866a6cb)

- Recorded automatically from Git history.

## 2026-09-04 — [`docs(cesium): document MVT layer opportunities`](https://github.com/lgs1920/studio/commit/a19022b2ee747370a13657083b829850c8924894)

- Recorded automatically from Git history.

## 2026-09-04 — [`feat(timeline): improve controlled editing and layout`](https://github.com/lgs1920/studio/commit/93bfe35dc5719cfa8d80164a3d51f4509561cc6f)

- Recorded automatically from Git history.

## 2026-09-04 — [`Merge remote-tracking branch 'origin/feature/timeline-webcomponent' into feature/timeline-webcomponent`](https://github.com/lgs1920/studio/commit/7f6f412a38df5479f91639a37ab621f9982f42b8)

- Recorded automatically from Git history.

## 2026-09-05 — [`docs: clarify project agent rules`](https://github.com/lgs1920/studio/commit/44341091efa741ce7648a8d65db20487a47830bd)

- Recorded automatically from Git history.

## 2026-09-05 — [`docs: align agent skills with project rules`](https://github.com/lgs1920/studio/commit/c505bddcc8a2a027379947c4b1bfead26282aef3)

- Recorded automatically from Git history.

## 2026-09-05 — [`docs: define Cesium and Web Awesome upgrade checks`](https://github.com/lgs1920/studio/commit/034581d4a787ae290cbd41ae239769bc4a494c21)

- Recorded automatically from Git history.

## 2026-09-05 — [`docs: update Cesium and Web Awesome skill baselines`](https://github.com/lgs1920/studio/commit/abb68a0b3e18ef998f6df855dc464175e24bdc4e)

- Recorded automatically from Git history.

## 2026-09-06 — [`feat(timeline): improve controlled editing and interaction`](https://github.com/lgs1920/studio/commit/7682fd2347d888ff08080b7d62eaedde6a79eb59)

- Recorded automatically from Git history.

## 2026-09-06 — [`refactor(replay): isolate timeline application integration`](https://github.com/lgs1920/studio/commit/512b42502ad184a88f37bc858221336a4d1a97df)

- Recorded automatically from Git history.

## 2026-09-06 — [`fix(widget): preserve no-drag events through shadow DOM`](https://github.com/lgs1920/studio/commit/d8d2df84cfbd0387a188a45da603582be59442fa)

- Recorded automatically from Git history.

## 2026-09-06 — [`chore(deps): update development dependencies`](https://github.com/lgs1920/studio/commit/fd984ffe2f6e916955986f9d57f008087755baeb)

- Recorded automatically from Git history.

## 2026-09-06 — [`docs(shortcuts): document replay timeline gestures`](https://github.com/lgs1920/studio/commit/3f7bc1443f0cc666918b7b664f36e2e70ef82341)

- Recorded automatically from Git history.

## 2026-09-06 — [`fix(crop): keep crop board visible during widget masking`](https://github.com/lgs1920/studio/commit/31cbcc3b13e8f6535a95fbd234a98b0034e62ce2)

- Recorded automatically from Git history.

## 2026-09-06 — [`fix(camera): persist focused orbit settings (#516)`](https://github.com/lgs1920/studio/commit/e4f74a787a1afb2cbaecd4ffc896a7bbdd85ae12)

- Recorded automatically from Git history.

## 2026-09-06 — [`docs: define correction workflow in project rules`](https://github.com/lgs1920/studio/commit/d3b6e1d668f74334bc1dbcee53d794028ba899c6)

- Recorded automatically from Git history.

## 2026-09-08 — [`feat(bootstrap): show backend check during startup`](https://github.com/lgs1920/studio/commit/13be4d2f1c9eed6a35379686fb77d0916c26206f)

- Recorded automatically from Git history.

## 2026-09-08 — [`feat(ui): animate startup initialization steps`](https://github.com/lgs1920/studio/commit/7d57652642031a038a837ded5cd79eb0b959308e)

- Recorded automatically from Git history.

## 2026-09-08 — [`fix(widget): restore neutral area selection`](https://github.com/lgs1920/studio/commit/3b04186097a7ce2fcce74cd2e66fbd13cb78c0cf)

- Recorded automatically from Git history.

## 2026-09-08 — [`feat(timeline): complete local editor interactions`](https://github.com/lgs1920/studio/commit/5f53a184b1cd474994bef4786c198d52e3902530)

- Recorded automatically from Git history.

## 2026-09-08 — [`fix(replay): isolate timeline gestures from widget movement`](https://github.com/lgs1920/studio/commit/7837111ae4acddd1c6431af92089c7d5f163a6a6)

- Recorded automatically from Git history.

## 2026-09-08 — [`chore(dev): support WSL mirrored networking`](https://github.com/lgs1920/studio/commit/0dee840ac19618ab932a5e47951dc66eddfdda49)

- Recorded automatically from Git history.

## 2026-09-08 — [`Merge remote-tracking branch 'origin/feature/resize-and-move-clips' into feature/resize-and-move-clips`](https://github.com/lgs1920/studio/commit/b6358e5feba6790d64ab2632c34532085f8803a3)

- Recorded automatically from Git history.

## 2026-09-08 — [`docs: require Web Awesome UI colors`](https://github.com/lgs1920/studio/commit/97333e1bcb3fed3d79d02ec77c15372fdba8e54c)

- Recorded automatically from Git history.

## 2026-09-08 — [`fix(replay): keep timeline widget interactable`](https://github.com/lgs1920/studio/commit/b9c0ab895d0acda7550af24da6ba8b904fb67dce)

- Recorded automatically from Git history.

## 2026-09-08 — [`fix(replay): fit timeline before first paint`](https://github.com/lgs1920/studio/commit/f3edec7200a0d762b2c8780f999c8d6731bbb7d7)

- Recorded automatically from Git history.

## 2026-09-08 — [`feat(timeline): show clip placement ghosts`](https://github.com/lgs1920/studio/commit/cb28e7b731f1f1e16860d3e938426afc9426439f)

- Recorded automatically from Git history.

## 2026-09-08 — [`Merge remote-tracking branch 'origin/feature/resize-and-move-clips' into feature/resize-and-move-clips`](https://github.com/lgs1920/studio/commit/73c77684191ead0bbbb76022d00471e907bfa0f3)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs: isolate timeline changes from external environment`](https://github.com/lgs1920/studio/commit/d67407555e9f523e2119de2d91d1c789a62c0252)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs: document shortcut catalog conventions`](https://github.com/lgs1920/studio/commit/c630050ef4011624f5e3388bb9d1164230ee9e80)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs: organize shortcut catalog`](https://github.com/lgs1920/studio/commit/978d0dd1c929df94bc24e821447c8f0eac48aaa7)

- Recorded automatically from Git history.

## 2026-09-09 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/ecdc62577cfed9ee6c76f7701304d13ecbc8ec24)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-09 — [`fix(map): hide distant journey marker behind terrain`](https://github.com/lgs1920/studio/commit/bf3d91eb4e45d3b390fe84f637f19aed8bbc565f)

- Recorded automatically from Git history.

## 2026-09-09 — [`feat(timeline): extend local clip editing interactions`](https://github.com/lgs1920/studio/commit/56f163d8a6668a56796525dea9e424f18b91ad57)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(replay): align timeline preview interaction bounds`](https://github.com/lgs1920/studio/commit/5d1c1ef136b4e1282a69c4780557a8d01b8c0639)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs(timeline): document clip editing interactions`](https://github.com/lgs1920/studio/commit/0a418c4ad7eba3309ed2098ccf129de97ecd6337)

- Recorded automatically from Git history.

## 2026-09-09 — [`Merge remote-tracking branch 'origin/feature/resize-and-move-clips' into feature/resize-and-move-clips`](https://github.com/lgs1920/studio/commit/af8ac07b7bdadafa4c7b4f25315764835e74022e)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs(timeline): specify generic media plugin`](https://github.com/lgs1920/studio/commit/05870e72a80fb2a3aebc1abcc377a4bffcbe2269)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): refine clip interaction and color menu`](https://github.com/lgs1920/studio/commit/0f52404f732305900a27a3b1e99563f0e9b0c43e)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): preserve context menu gestures`](https://github.com/lgs1920/studio/commit/ce45e74c12552569417b4e775a39cfb0cde5eb4e)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs(timeline): document interaction and color options`](https://github.com/lgs1920/studio/commit/fbbe4a57b69228ea227511bb8386a52ef13c6f79)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): accept color picker event payload`](https://github.com/lgs1920/studio/commit/9ee17fd9a70a1beef8ad267e3bd7d4d673c096c6)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): restore pointer interaction with clip color swatches`](https://github.com/lgs1920/studio/commit/6bac237179cb8a169d18e7374caadd2909cc50df)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): keep keyboard clip movement after drag`](https://github.com/lgs1920/studio/commit/3384490660585daafbb79c9cc1f37c92ea3af69a)

- Recorded automatically from Git history.

## 2026-09-09 — [`Merge remote-tracking branch 'origin/feature/resize-and-move-clips' into feature/resize-and-move-clips`](https://github.com/lgs1920/studio/commit/32b99e9ab00e53e16b952a48531aa2cd3f17ddf2)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(timeline): improve snap guides and locked clip selection`](https://github.com/lgs1920/studio/commit/d951a81f8c9a83fb2b1493f1d3ea2eb60b12b91f)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(ui): keep drawer resizing proportional`](https://github.com/lgs1920/studio/commit/46f464032f233c21ce2bb774d074fcc25a7060d4)

- Recorded automatically from Git history.

## 2026-09-09 — [`feat(ui): improve shortcut catalog navigation`](https://github.com/lgs1920/studio/commit/da9cc5d5df9d333e799ba0d6dd8f1d1ac14925fd)

- Recorded automatically from Git history.

## 2026-09-09 — [`fix(replay): refresh timeline preview after mount`](https://github.com/lgs1920/studio/commit/595978cc58f1f6a11fdaaf4b13b6af290215e7ca)

- Recorded automatically from Git history.

## 2026-09-09 — [`docs(shortcuts): document alternative binding layout`](https://github.com/lgs1920/studio/commit/be4972fbf9e6dcfd6c3a1c0b728c44217436caff)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs(timeline): define React callback boundary`](https://github.com/lgs1920/studio/commit/2e47e0995812dee6db16eae9c8d3b7e2ddd3393e)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat(timeline): expose clip double-click callback in React`](https://github.com/lgs1920/studio/commit/767ad668118d114f694a24ef185c9138300ea6f8)

- Recorded automatically from Git history.

## 2026-09-10 — [`fix(ui): synchronize welcome initialization progress`](https://github.com/lgs1920/studio/commit/89644f7b23272ebf916958c47e57033b5c83924e)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat(ui): dock widgets in a resizable bottom drawer`](https://github.com/lgs1920/studio/commit/eef373cceb6f26a7214e54639aba0900e971b0c7)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat(ui): detach widgets into PiP windows`](https://github.com/lgs1920/studio/commit/db4244572af8f33f1dbfa9d89ac3fd0ca6fa442d)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs(ui): document docked and detached widgets`](https://github.com/lgs1920/studio/commit/ed9036486338d5b92a0b12c6c0f678fe18df7fe7)

- Recorded automatically from Git history.

## 2026-09-10 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/3906918d0f46cb8a3f5f0e0c07ffdf657cf3a544)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs: define commit granularity rule`](https://github.com/lgs1920/studio/commit/08191fdcc0b05a8bd0ab671393700153245b4f1b)

- Recorded automatically from Git history.

## 2026-09-10 — [`fix(ui): anchor welcome initialization popup`](https://github.com/lgs1920/studio/commit/7a2b2e464b2e61447693ffb8d939100747a5315b)

- Recorded automatically from Git history.

## 2026-09-10 — [`fix(ui): restore detached widget card actions`](https://github.com/lgs1920/studio/commit/5a65387b244b96c5591c40fd5c97beae6e8f8537)

- Resolve detached widget titles from the catalog definition and preserve capability checks when runtime context menu data is incomplete. Keep the PiP card vertical and expose its header actions consistently, with regression coverage for the configured title, orientation, and actions.

## 2026-09-10 — [`fix(ui): bootstrap detached widget windows`](https://github.com/lgs1920/studio/commit/7000b12d45bf15118000adcbc2b0d56317b95a35)

- Load the Web Awesome and timeline custom elements in the external document so PiP cards, icons, and Replay Timeline render in their own window. Align detached widget props with the drawer host and use concise Undock and Attach actions.

## 2026-09-10 — [`fix(ui): render detached timeline content`](https://github.com/lgs1920/studio/commit/26333fe6960145255d7d7da0344410e2813bf53f)

- Keep detached Replay Timeline content visible while its external document settles, instead of leaving the construction overlay over the entire PiP surface. Restore the shared Web Awesome icon usage and cover the detached rendering mode with regression tests.

## 2026-09-10 — [`fix(ui): rehydrate detached replay timeline`](https://github.com/lgs1920/studio/commit/c89e1af9c882238c8da0cc8e8d77122b402333b9)

- Wait for the external document custom-element registry before assigning the controlled Replay timeline state. React can mount the PiP portal before lgs1920-timeline is upgraded, which discarded the initial timeline and track properties during custom-element construction.
- Keep the construction overlay enabled for detached previews and apply the initial playback state after the timeline structure has been installed.

## 2026-09-10 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/845a076904b883a190acbb7963dfccfab89a7d37)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs: define timeline domain isolation rule`](https://github.com/lgs1920/studio/commit/9b9ed7e7f032aab90469416dd13249aea492e7ae)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs: document timeline domain boundary`](https://github.com/lgs1920/studio/commit/7b8c8721873d44634218613a95896bc13ba5aca5)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat: extend generic timeline header and content`](https://github.com/lgs1920/studio/commit/d8c5d21aa9e2e9606e7d3b9d83d9f47113d6eeae)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat: integrate timeline preparation controls`](https://github.com/lgs1920/studio/commit/30a51878c72afe3ac36134a5ee94aa459b5f09d8)

- Recorded automatically from Git history.

## 2026-09-10 — [`feat: place timeline actions in each host header`](https://github.com/lgs1920/studio/commit/7eb80b6e77a15ae8017bbc1a1f490eba39211bb5)

- Recorded automatically from Git history.

## 2026-09-10 — [`docs: document timeline host integration`](https://github.com/lgs1920/studio/commit/b12a410000487af32b6489ed3f769f245469bd3d)

- Recorded automatically from Git history.

## 2026-09-10 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/27234fed9b39ada6a280cd9dff59e95a20e8f8f8)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: define TODO LLM query normalization`](https://github.com/lgs1920/studio/commit/652cf24e740164c6e089bb7dec7d6893d0442ea2)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: release occupied development ports`](https://github.com/lgs1920/studio/commit/6b628ad900a767c89444d9cfe82bd21b5ca37152)

- Recorded automatically from Git history.

## 2026-09-11 — [`chore: configure TODO normalization watcher`](https://github.com/lgs1920/studio/commit/55052d2862afdd033e400b19693b962396db6aa9)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: define Web Awesome icon usage rules`](https://github.com/lgs1920/studio/commit/af4c7fd3445f31d7e1d581b019189f32ffc64c03)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: integrate custom kit icons with Web Awesome`](https://github.com/lgs1920/studio/commit/4c210911cd6ae1ff463cafd57193cf2fe6390492)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: clarify configurable icon kit registration`](https://github.com/lgs1920/studio/commit/6a2015cb0555ed591e165444b2e5dfaec8db076a)

- Recorded automatically from Git history.

## 2026-09-11 — [`refactor: make icon kit registration configurable`](https://github.com/lgs1920/studio/commit/50d36f148e31a3328bddda1dd93769c9f1dfcce4)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: redact icon kit identifier`](https://github.com/lgs1920/studio/commit/c3016469ad96ff9fc000304bfe721af8e8550e2d)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: generalize icon library examples`](https://github.com/lgs1920/studio/commit/1837f53f7e9d7b4607b8c8cffda11ba4510e4c13)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: register custom icons in detached windows`](https://github.com/lgs1920/studio/commit/9eb896404c2803fe67464a564d43a62b29e017a8)

- Recorded automatically from Git history.

## 2026-09-11 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/e9b157a7f2e2ce9b775cedbd666ea9f4bff67011)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: select custom library for detached icon`](https://github.com/lgs1920/studio/commit/5360635c5535edc79cc139e3acccb8e29ad64c2a)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: update Web Awesome kit resolver references`](https://github.com/lgs1920/studio/commit/9170bc51653adb3eefb7ecfedba55ca038151755)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: update icon resolver project rule`](https://github.com/lgs1920/studio/commit/95aec37b3951255a03b5e97cd817925d5337e172)

- Recorded automatically from Git history.

## 2026-09-11 — [`refactor: rename Web Awesome kit module`](https://github.com/lgs1920/studio/commit/2cc90148dfd211e430bb6829a599ad0df5bfc4fc)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: explain icon registration in detached windows`](https://github.com/lgs1920/studio/commit/f3983b162df95be9260a492e2c50b6d81f0b02ee)

- Recorded automatically from Git history.

## 2026-09-11 — [`docs: correct icon resolver module name`](https://github.com/lgs1920/studio/commit/1b1ee374bdd6bb68fec3fc891d0623d7b8750b8e)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: preserve default Web Awesome icon library`](https://github.com/lgs1920/studio/commit/3d2e0c96a8b0fdc6241531f16a9ff9435be29e14)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: share Web Awesome icon registry`](https://github.com/lgs1920/studio/commit/2b0069e9c239c2042b9ada2b1e82487c33b33682)

- Recorded automatically from Git history.

## 2026-09-11 — [`chore: update frontend dependencies`](https://github.com/lgs1920/studio/commit/30339b1931c2aeecc519a2c8791a924733305631)

- Recorded automatically from Git history.

## 2026-09-11 — [`refactor: remove obsolete Shoelace imports`](https://github.com/lgs1920/studio/commit/ce4788427230fe9f762ed1191b542a3d0cc92199)

- Recorded automatically from Git history.

## 2026-09-11 — [`refactor: centralize timeline widget actions`](https://github.com/lgs1920/studio/commit/022c5abda800d843c9d7f065b3814aeaa332a15b)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: align timeline action button sizing`](https://github.com/lgs1920/studio/commit/835d1f06a8e5acf1e7c4a09b17f58c3d005b2594)

- Recorded automatically from Git history.

## 2026-09-11 — [`refactor: migrate remaining icons to Web Awesome`](https://github.com/lgs1920/studio/commit/af5222b48bfa14c56bb624884a2d4ce185371fb4)

- Recorded automatically from Git history.

## 2026-09-11 — [`fix: rename replay clip after journey title`](https://github.com/lgs1920/studio/commit/a0a2ceea72f4691b6b29c0f6e8c7eff63ddb076f)

- Recorded automatically from Git history.

## 2026-09-12 — [`refactor: extract reusable video settings menus`](https://github.com/lgs1920/studio/commit/acc756d94d36a607d7fd6c180df5cc1c1046f280)

- Recorded automatically from Git history.

## 2026-09-12 — [`fix: render replay timeline in Web Awesome drawer`](https://github.com/lgs1920/studio/commit/e8958b4e0817d9233dbd8ecdd13b2f216ff88097)

- Recorded automatically from Git history.

## 2026-09-12 — [`feat: persist replay timeline presentation mode`](https://github.com/lgs1920/studio/commit/9c999487387db208a02bde4c09f3ee51dbb1a66d)

- Recorded automatically from Git history.

## 2026-09-12 — [`ci: add GitHub quality workflow`](https://github.com/lgs1920/studio/commit/4d4c57be3fd393125f18ca7d004b91dc74af5fc7)

- Recorded automatically from Git history.

## 2026-09-12 — [`docs: document deterministic Vitest workflow`](https://github.com/lgs1920/studio/commit/29304e9fc50f3870ec2bf8ce3611ced85717f904)

- Recorded automatically from Git history.

## 2026-09-12 — [`test: split Vitest projects and stabilize async tests`](https://github.com/lgs1920/studio/commit/ea69a5049e4f754436ac0ca18d75569e29731c25)

- Recorded automatically from Git history.

## 2026-09-12 — [`test: stabilize timeline attachment timing`](https://github.com/lgs1920/studio/commit/a2ca10c21ce7757ab7ae53024db91347614e4e95)

- Recorded automatically from Git history.

## 2026-09-12 — [`chore: update yaml dependency`](https://github.com/lgs1920/studio/commit/539b036eec2685631e7ad36a5c1f53ad968555bc)

- Recorded automatically from Git history.

## 2026-09-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/db5ddce4c4dfff9293b7367ae156cb2903fd408a)

- Recorded automatically from Git history.

## 2026-09-12 — [`ci: configure private registry credentials`](https://github.com/lgs1920/studio/commit/c07250557928839b2bc102d413146665a9e883a5)

- Recorded automatically from Git history.

## 2026-09-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/47ab9cb0f2debf5c2533f3a6c94328eceb5fa500)

- Recorded automatically from Git history.

## 2026-09-12 — [`ci: pass Bun registry configuration correctly`](https://github.com/lgs1920/studio/commit/c75b44110a8533183883166f8988f5bf103e29f8)

- Recorded automatically from Git history.

## 2026-09-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/27b31edefd7fe2b2350897702ab88cf0b8200445)

- Recorded automatically from Git history.

## 2026-09-12 — [`ci: install dependencies with Bun config`](https://github.com/lgs1920/studio/commit/208938bc5af66b280458841b17975ca835842b89)

- Recorded automatically from Git history.

## 2026-09-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/13995380d2b869f18e214a7c363134c6d705eb53)

- Recorded automatically from Git history.

## 2026-09-12 — [`ci: update checkout action runtime`](https://github.com/lgs1920/studio/commit/0a7c2e202c1519b432e5bd58c11a1fe9273d42ea)

- Recorded automatically from Git history.

## 2026-09-13 — [`test: add coverage and cross-browser test infrastructure`](https://github.com/lgs1920/studio/commit/f9b4e86ecac2e1627e2869b5e76c0f2489a4adfa)

- Recorded automatically from Git history.

## 2026-09-13 — [`ci: run coverage and cross-browser tests`](https://github.com/lgs1920/studio/commit/e9a8c5c0ef842bbe30ddeaf6d48fa143f61d2026)

- Recorded automatically from Git history.

## 2026-09-13 — [`docs: document coverage and browser validation`](https://github.com/lgs1920/studio/commit/35f10ca075b26439fa9f96dc1dfe665d0e04fc15)

- Recorded automatically from Git history.

## 2026-09-13 — [`feat(deployment): add Studio GitHub Actions deployments`](https://github.com/lgs1920/studio/commit/05b18a9387fad1dc7d33f56b9fdd7d5218cb5891)

- Recorded automatically from Git history.

## 2026-09-13 — [`feat(replay): extend timeline web component`](https://github.com/lgs1920/studio/commit/f1f916f2f7fbde2e31b3d681ddb9f3a77f3a157c)

- Recorded automatically from Git history.

## 2026-09-13 — [`feat(replay): add timeline zoom persistence`](https://github.com/lgs1920/studio/commit/c9f5346f7bbc0780602c1de5b53f72cb7563ed04)

- Recorded automatically from Git history.

## 2026-09-13 — [`docs(replay): update timeline todo`](https://github.com/lgs1920/studio/commit/8732422099b843ce287c4eb23b3248c04eec7ed9)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/8a87d37b4604c1aa45e7bd3b279ab5a19cefea20)

- Recorded automatically from Git history.

## 2026-09-13 — [`style(core): normalize context imports and headers`](https://github.com/lgs1920/studio/commit/5ddd3aeb98ad0a5a6a1891fffdf60708e83ebdea)

- Recorded automatically from Git history.

## 2026-09-13 — [`docs(replay): add timeline performance audit`](https://github.com/lgs1920/studio/commit/232adc029505f789a7bf255d69caa5767bb020d7)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/02688c80e5107630b4a33ce3b6e3e9f304481249)

- Recorded automatically from Git history.

## 2026-09-13 — [`merge: integrate 1.0.0 into main`](https://github.com/lgs1920/studio/commit/5333847775d8811e118632b3e45aa0bb6aa591b3)

- Recorded automatically from Git history.

## 2026-09-13 — [`feat(deployment): add GitHub Actions deployment workflows`](https://github.com/lgs1920/studio/commit/b6ff848bee872f857b8d3f1a9de1727edfc5881f)

- Recorded automatically from Git history.

## 2026-09-13 — [`merge: integrate deployment workflows`](https://github.com/lgs1920/studio/commit/8d86f175e40f1efc395c1109fc67b41614c2f2df)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(deployment): align Bun commands with Studio workflow`](https://github.com/lgs1920/studio/commit/20f0614e897393db5f5d1fc9e0031a01d01eefe0)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(deployment): rename GitHub dispatch script`](https://github.com/lgs1920/studio/commit/38adf89db4b30e3e42d5f0d5da2458effdf1702a)

- Recorded automatically from Git history.

## 2026-09-13 — [`Merge remote-tracking branch 'origin/main' into codex/rename-deploy-github`](https://github.com/lgs1920/studio/commit/fdf9f654619314302694ea7c7fdcecd744ca5e6f)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(replay): narrow timeline playback sync`](https://github.com/lgs1920/studio/commit/2faf76af6dc1f93b6c8e106660e25a5438fafa8e)

- Recorded automatically from Git history.

## 2026-09-13 — [`fix(timeline): anchor clip menu in shadow dom`](https://github.com/lgs1920/studio/commit/0193d33b131b9dc92cd3c581ff96e5f788482afb)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(replay): coalesce timeline frame updates`](https://github.com/lgs1920/studio/commit/557ee6309d705942c751638ca48566f332ffa17c)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(timeline): skip unchanged playhead updates`](https://github.com/lgs1920/studio/commit/8550b8e2ccd0e5ddf265f1881cf7bd6b2649e91f)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(timeline): follow playhead near viewport edges`](https://github.com/lgs1920/studio/commit/2e3181d13a521637b956e923d96d05659a7e7e29)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(timeline): batch controlled state updates`](https://github.com/lgs1920/studio/commit/d3c382c482296d2bc87bfab94d2fd64cf085d95f)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(timeline): cache dynamic playback elements`](https://github.com/lgs1920/studio/commit/3cf56ecdf2fae0464e8e6c8bcb30595e57f234ed)

- Recorded automatically from Git history.

## 2026-09-13 — [`docs(release): condense Studio 1.0.0 draft changelog`](https://github.com/lgs1920/studio/commit/a3446c35e8540494af03ce67a65e0eca24d202be)

- Recorded automatically from Git history.

## 2026-09-13 — [`docs(release): refine 1.0.0 changelog item limit`](https://github.com/lgs1920/studio/commit/c49ff389fe6075fc4d9d1f736e4f154c10aebc23)

- Recorded automatically from Git history.

## 2026-09-13 — [`refactor(timeline): isolate playback presentation updates`](https://github.com/lgs1920/studio/commit/be8b34a05e5b3d08d17e52f31f08517a41855459)

- Recorded automatically from Git history.

## 2026-09-14 — [`chore: remove unused Claude and Junie configuration`](https://github.com/lgs1920/studio/commit/989d1f32e440983fe83d34a0e16b6e447aaf2e9d)

- Recorded automatically from Git history.

## 2026-09-14 — [`refactor(timeline): cache controlled row signatures`](https://github.com/lgs1920/studio/commit/e6e154fd1729677a9ecd839bc0d61f3848addec8)

- Recorded automatically from Git history.

## 2026-09-14 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/9d4a46c30110e1ab31e360e1bcfcdc2cb5ab3ca0)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(release): restore sorted issue list in 1.0.0 draft`](https://github.com/lgs1920/studio/commit/dd00ab9856861f0853fdb13e1002a3250f4a357d)

- Recorded automatically from Git history.

## 2026-09-14 — [`refactor(timeline): index clip presentation elements`](https://github.com/lgs1920/studio/commit/1ec2a97d83898720c25f87f063d53a413a683522)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(workflow): define sorted closed issue changelogs`](https://github.com/lgs1920/studio/commit/651b540b23b05aa2468107048008fb2910026402)

- Recorded automatically from Git history.

## 2026-09-14 — [`refactor(replay): stabilize timeline projection inputs`](https://github.com/lgs1920/studio/commit/326af7b2621059d463f71f2afe1b8b1164259fd6)

- Recorded automatically from Git history.

## 2026-09-14 — [`refactor(timeline): coalesce layout and scrollbar refreshes`](https://github.com/lgs1920/studio/commit/afeab062dba4b8123936a92416334b520bd74ead)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(replay): instrument timeline runtime metrics`](https://github.com/lgs1920/studio/commit/93df7a12dc55d18dbfbb52a8e31d0e547620dced)

- Recorded automatically from Git history.

## 2026-09-14 — [`revert(perf): remove timeline runtime instrumentation`](https://github.com/lgs1920/studio/commit/1f97c813115b75a4aa0a119b0364a8d85c80c848)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(timeline): recover stale clip presentation index`](https://github.com/lgs1920/studio/commit/49cb7f47aaf8deaf88aa7b41c758efbc8dfa8bf2)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(timeline): move playhead updates to transform`](https://github.com/lgs1920/studio/commit/15474180bc0c9df51bfa88a75ba51aed080bb052)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(perf): audit timeline opening and playhead paths`](https://github.com/lgs1920/studio/commit/e9736d011002c3b856761d0d1573a88a5b837b29)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(replay): apply timeline state before paint`](https://github.com/lgs1920/studio/commit/67fb6c237b1daca76b254cf1330a267eccaa803f)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(timeline): cache playhead scale geometry`](https://github.com/lgs1920/studio/commit/d4ccb7b9a649ff7f434d9db26b7bc8582e94133f)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(replay): avoid duplicate timeline row projection`](https://github.com/lgs1920/studio/commit/61dbacb5e055a5dba405d7c93bf63135b4bdd5fa)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(timeline): keep playhead edge scrolling on transform`](https://github.com/lgs1920/studio/commit/90cca74bd5c91df40ef255f46e7265e7f5f7cb2e)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(replay): refine timeline slider spacing`](https://github.com/lgs1920/studio/commit/9d4567a8538266ef812173b7a027eed9c5b0e29e)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(perf): record timeline opening optimizations`](https://github.com/lgs1920/studio/commit/31d9d445e671c544d3345e14fea576c101adaf0b)

- Recorded automatically from Git history.

## 2026-09-14 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/c7e3dacc9919752e59b08f3af7852c7e2144f14b)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(replay): measure timeline opening stages`](https://github.com/lgs1920/studio/commit/a6a4e1fb0a11785d89d20d839f2e9c408df5e60d)

- Recorded automatically from Git history.

## 2026-09-14 — [`chore(replay): add direct timeline opening logs`](https://github.com/lgs1920/studio/commit/ee09f0df38cada55757b7f15b63191794d9d891e)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(timeline): shorten initial opening layout`](https://github.com/lgs1920/studio/commit/497fe520a207143137b81511ec42da53078fd142)

- Recorded automatically from Git history.

## 2026-09-14 — [`perf(replay): remove opening construction wait`](https://github.com/lgs1920/studio/commit/653695319588ad7851958731b9c54aee6c4d4015)

- Recorded automatically from Git history.

## 2026-09-14 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/4b8ea3faace1c4ef89226cdc56baafecfaa25496)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(timeline): keep zoom controls fixed while scrolling`](https://github.com/lgs1920/studio/commit/2e21ab702b87c4c7b80c020f895a20a9690d5b73)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(replay): keep timeline playhead responsive`](https://github.com/lgs1920/studio/commit/653fd537554f3a831be4a1cc1950841ab4475bde)

- Recorded automatically from Git history.

## 2026-09-14 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/74f5f7dfd5ed9550718298115f5894e28bd7671f)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(replay): avoid timeline recenter on slider input`](https://github.com/lgs1920/studio/commit/974062ac50ffe8c377985ece7c30ab5e6ef5a3c2)

- Recorded automatically from Git history.

## 2026-09-14 — [`feat(timeline): use standalone timeline package`](https://github.com/lgs1920/studio/commit/13c2a62081429f017cdbeb8e669ca2593b85bac6)

- Recorded automatically from Git history.

## 2026-09-14 — [`chore(timeline): remove obsolete editor patch`](https://github.com/lgs1920/studio/commit/2cde656afc3e2347b9224b14df343e63da5991bb)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(timeline): update extracted timeline references`](https://github.com/lgs1920/studio/commit/dae531a751387b80bbe727d3c6f52372c16c0013)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(replay): persist timeline vertical scroll`](https://github.com/lgs1920/studio/commit/f443c0e33fbe19d539e5a9c1922c70cc253d46f0)

- Recorded automatically from Git history.

## 2026-09-14 — [`docs(replay): update timeline todo`](https://github.com/lgs1920/studio/commit/4a8813dc5157f394b6321635384766d908dce620)

- Recorded automatically from Git history.

## 2026-09-14 — [`fix(webawesome): avoid duplicate custom element registration`](https://github.com/lgs1920/studio/commit/85a0e9c410052a21af741787a2f6b57a8f9f92bf)

- Recorded automatically from Git history.

## 2026-09-18 — [`chore(deps): refresh project dependencies`](https://github.com/lgs1920/studio/commit/8d043bb18af21caf58eec31d2381610af294a6a8)

- Recorded automatically from Git history.

## 2026-09-18 — [`refactor(capture): migrate SnapDOM integration to v3`](https://github.com/lgs1920/studio/commit/7019268a05ccf723aee8a6a47b39ddc4d4696f53)

- Recorded automatically from Git history.

## 2026-09-18 — [`refactor(replay): delegate timeline controls to standalone component`](https://github.com/lgs1920/studio/commit/1405d9dcedaf3fd75193d3aa56afaf8fd776fac9)

- Recorded automatically from Git history.

## 2026-09-18 — [`refactor(shortcuts): group entries by user-facing themes`](https://github.com/lgs1920/studio/commit/e634b5cb1d08fcc0a10580a5aa9e75a891b26c28)

- Recorded automatically from Git history.

## 2026-09-18 — [`docs(replay): document recording loops and time-ranged visibility`](https://github.com/lgs1920/studio/commit/3348657f4869bdc67dbe1237c8b8edff36c63e54)

- Recorded automatically from Git history.

## 2026-09-18 — [`docs(replay): define basic and expert replay modes`](https://github.com/lgs1920/studio/commit/bcdd63d9bd21ffcbb9c2bbada095684758aaa378)

- Recorded automatically from Git history.

## 2026-09-18 — [`chore(repo): add shared guidance and managed hooks`](https://github.com/lgs1920/studio/commit/6f590b25b185b516bd6b3385dda09b06d415403a)

- Recorded automatically from Git history.

## 2026-09-18 — [`fix(repo): make Git hooks portable`](https://github.com/lgs1920/studio/commit/a41204b1526a62ec934410bd2a9b021aac4e2293)

- Recorded automatically from Git history.

## 2026-09-18 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/df9a15d1b62afbd2a0802d121b1419c4ed85ce9a)

- Recorded automatically from Git history.

## 2026-09-20 — [`feat(replay): expose timeline controls`](https://github.com/lgs1920/studio/commit/495dbc30cc659512980ea17850a52318d9097b70)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(replay): preserve playhead during clip edits`](https://github.com/lgs1920/studio/commit/97c01f80ac7cb4ae2fefd9fce620aad3ac23a6e5)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs: consolidate specifications and audit implementation status`](https://github.com/lgs1920/studio/commit/bd92895dc725b900408dd4d9a6ff5e23e3d9d6e7)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs(rules): correct standalone timeline source path`](https://github.com/lgs1920/studio/commit/8aff7c8f10847e0b22f358b8cd56b0f26c907ceb)

- Recorded automatically from Git history.

## 2026-09-20 — [`chore(repo): sync GitNexus guidance`](https://github.com/lgs1920/studio/commit/2d0211ff2f54f62be182d151127fd5538f532cd0)

- Recorded automatically from Git history.

## 2026-09-20 — [`feat(startup): load initialization data in a worker`](https://github.com/lgs1920/studio/commit/788f7c7616e8a3d15770b8ef07fd3dbba52d41e7)

- Recorded automatically from Git history.

## 2026-09-20 — [`refactor(startup): simplify boot splash and welcome screen`](https://github.com/lgs1920/studio/commit/ae2ddfa01cede9d844822aa10c150d1c91663be3)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(replay): detach reactive timeline tracks`](https://github.com/lgs1920/studio/commit/37567c2c022c44a1efcb040f1f259a0a2e4aa5ef)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs(startup): document initialization audit`](https://github.com/lgs1920/studio/commit/448db2dd1106efaeeec2cece1b24c65e3c81465f)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): show gameplay toast on enter`](https://github.com/lgs1920/studio/commit/756bf2bbdd0a936395a24d0c7d50d3f3bae58f18)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs(rules): require JSDoc for named functions`](https://github.com/lgs1920/studio/commit/8d7bb1cc71040f7f69034d647d6d63ab002aa83b)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): anchor welcome actions below branding`](https://github.com/lgs1920/studio/commit/7faf819a24347ae344c60e69ef827d99bfbc506c)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): match splash slogan rendering`](https://github.com/lgs1920/studio/commit/36111b8e7d8ab9b14b1694504ee5bd9ea47aa156)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): use matching SVG slogan in splash and init`](https://github.com/lgs1920/studio/commit/3fd8b7e6ac3b38e2586d81a1d2b9a458005eacc1)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): align splash overlay with CTA readiness`](https://github.com/lgs1920/studio/commit/700ce8d4be3277cc8fa35aaf09c8f427fd0e523d)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(startup): restore welcome video rotation`](https://github.com/lgs1920/studio/commit/02020c47ddfca11c4bffc2dc5bcf3baa29e4aac8)

- Recorded automatically from Git history.

## 2026-09-20 — [`feat(startup): prioritize current journey loading`](https://github.com/lgs1920/studio/commit/b6a0537da715e30015116f8ecec696f24fc3de84)

- Recorded automatically from Git history.

## 2026-09-20 — [`perf(cesium): optimize track rendering`](https://github.com/lgs1920/studio/commit/6bb68dd0c424ad53fb778134a742c1acdee2d7c7)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs(startup): refresh initialization audit`](https://github.com/lgs1920/studio/commit/168cc55affb83a54f64fca222e0005ec77a50a4b)

- Recorded automatically from Git history.

## 2026-09-20 — [`Merge remote-tracking branch 'origin/feature/webworker-init' into feature/webworker-init`](https://github.com/lgs1920/studio/commit/21318675d7028a379e6cba20adbe22b177f1a2ad)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(ci): use published timeline package`](https://github.com/lgs1920/studio/commit/0f7aa0d3fc049730f4025a11303ccfdd64846569)

- Recorded automatically from Git history.

## 2026-09-20 — [`Merge remote-tracking branch 'origin/feature/webworker-init' into feature/webworker-init`](https://github.com/lgs1920/studio/commit/8f1ff021369661953f19757bb59ee71c25abb6a7)

- Recorded automatically from Git history.

## 2026-09-20 — [`fix(deployment): remove duplicate environment configuration keys`](https://github.com/lgs1920/studio/commit/17419d6c6448a198f2fe24ab822863d3d73f0aa9)

- Recorded automatically from Git history.

## 2026-09-20 — [`perf(cesium): cap rendered track geometry`](https://github.com/lgs1920/studio/commit/132b0706be397982b166f07aefd33b96d00fb803)

- Recorded automatically from Git history.

## 2026-09-20 — [`perf(startup): render deferred tracks with primitives`](https://github.com/lgs1920/studio/commit/eecec4aba7495be9493ed7ecdcb9f6cf87bd7a9a)

- Recorded automatically from Git history.

## 2026-09-20 — [`docs(cesium): align skills with 1.145`](https://github.com/lgs1920/studio/commit/edfbe1a5f36532b015ba5c3cdd74007895d7766f)

- Recorded automatically from Git history.

## 2026-09-21 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/cbf9eec38035b81b50a335a06c533b6230351ccc)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-21 — [`fix(init): handle offline JSON responses`](https://github.com/lgs1920/studio/commit/907c4e85e609807985c5b5c6b70250d8a6018074)

- Recorded automatically from Git history.

## 2026-09-21 — [`fix(welcome): stabilize splash branding and CTA`](https://github.com/lgs1920/studio/commit/32016bb0ad8efa34d688cea2a4ba6dce985d32a2)

- Recorded automatically from Git history.

## 2026-09-22 — [`perf(valtio): narrow reactive UI subscriptions`](https://github.com/lgs1920/studio/commit/bc01c1e6810c2faabb66af2bde09cad55cbde3e0)

- Recorded automatically from Git history.

## 2026-09-22 — [`perf(startup): keep journey loading responsive`](https://github.com/lgs1920/studio/commit/e4f43b0b2fc8a60740460a5443619c93f7a315cc)

- Recorded automatically from Git history.

## 2026-09-22 — [`fix(welcome): release the startup CTA reliably`](https://github.com/lgs1920/studio/commit/0ba72f09e9926a716ac6275695b517e72f480b7b)

- Recorded automatically from Git history.

## 2026-09-22 — [`perf(startup): streamline journey loading`](https://github.com/lgs1920/studio/commit/74bd24a40b0528ae2330fcdbbda3e1bf5d608c68)

- Recorded automatically from Git history.

## 2026-09-22 — [`Merge remote-tracking branch 'origin/feature/webworker-init' into feature/webworker-init`](https://github.com/lgs1920/studio/commit/904ed533625a892b10ad407109abf3d98131acc5)

- Recorded automatically from Git history.

## 2026-09-22 — [`fix(startup): isolate trace cleanup`](https://github.com/lgs1920/studio/commit/e80ce234dd9b4e3b24cc3ba3c70c7dedff1cdc5b)

- Recorded automatically from Git history.

## 2026-09-22 — [`Branch feature/webworker-init deployed on staging-1.0.0-feature/webworker-init-20260922T102549!`](https://github.com/lgs1920/studio/commit/c2ac5802d5844a916e4fa77f83372a87cd63044d)

- Recorded automatically from Git history.

## 2026-09-22 — [`fix(welcome): rotate splash videos`](https://github.com/lgs1920/studio/commit/850f1098e8324dcef23c57b7c24e730d5107cdc3)

- Recorded automatically from Git history.

## 2026-09-22 — [`Merge branch 'feature/webworker-init' into 1.0.0`](https://github.com/lgs1920/studio/commit/e2aa915fd849b2da8ae03fbe8bd67ef1fcfe1145)

- Recorded automatically from Git history.

## 2026-09-22 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/a96eb47283a3984aeae058445aa51a84ce581be3)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-09-22 — [`docs: refine release changelog rules`](https://github.com/lgs1920/studio/commit/4e9ae6632725d28a9ca96833401ff5c30b9eeea9)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs(changelog): require proposal validation`](https://github.com/lgs1920/studio/commit/50a2482e099257ce4ee9b77c5b9bfbc6d5d26f33)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs: prioritize changelog outcomes`](https://github.com/lgs1920/studio/commit/71906579389ab38079bea1ddfb5cfbb3a15d48b9)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs(changelog): group work by product outcome`](https://github.com/lgs1920/studio/commit/42e2eb3033b76799e49ca662dd034c1ee958829f)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs(changelog): update 1.0.0 release draft`](https://github.com/lgs1920/studio/commit/5cf437eb2e23cc503d2f05a3d6e1acc2788e004e)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs: cap changelog issue lists`](https://github.com/lgs1920/studio/commit/8f0b2bb265c09af8290273315fa2c97373f9d4e8)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs(changelog): cap displayed closed issues`](https://github.com/lgs1920/studio/commit/758e78c2b23b68439595d61e95dcd8bfcbe7a120)

- Recorded automatically from Git history.

## 2026-09-22 — [`docs(changelog): shorten 1.0.0 issue lists`](https://github.com/lgs1920/studio/commit/20e4192c2d781b0138adad8042a5b87219e28596)

- Recorded automatically from Git history.

## 2026-09-22 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/da39ce5654dec9a39f753236fad8fb4ef6cea7fe)

- Recorded automatically from Git history.

## 2026-09-22 — [`feat(ui): simplify widget entry points (#523)`](https://github.com/lgs1920/studio/commit/96afa6f56cb840c2c12fa1e7216217f81c2550f8)

- Recorded automatically from Git history.

## 2026-09-22 — [`refactor(ui): reorganize journey details sections`](https://github.com/lgs1920/studio/commit/acb638eda9b9b28b20b3da7e3a7b47974784fa75)

- Recorded automatically from Git history.

## 2026-09-22 — [`style(ui): refine track style sections`](https://github.com/lgs1920/studio/commit/e32c8432aacb3cc5fd8f64fdf316497f36a6086c)

- Recorded automatically from Git history.

## 2026-09-22 — [`fix(ui): remove standard video entry button`](https://github.com/lgs1920/studio/commit/b872e326eeb4705f0ee86cbdae51f2a313c58958)

- Recorded automatically from Git history.

## 2026-09-24 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/1c0aca09ae050ecdd63c8def62dc2d50c9570b4e)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-25 — [`chore(deps): update frontend dependencies`](https://github.com/lgs1920/studio/commit/8b0a7dca6031457254452acca16cfb80b8c10974)

- Recorded automatically from Git history.

## 2026-09-25 — [`docs: refresh replay TODO entries`](https://github.com/lgs1920/studio/commit/bbbdb04b65b5717b474d4448a5ae2dfa80fee0de)

- Recorded automatically from Git history.

## 2026-09-25 — [`feat(replay): add Simple and Expert user modes`](https://github.com/lgs1920/studio/commit/fc359f1f45f61cef28c0e495ce9cc0c3ba407ea5)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix(crop): restore interactive crop zone handles`](https://github.com/lgs1920/studio/commit/e0070678903e4ad5ee80020dc32d3ca82bb5ffbe)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix(replay): filter video widgets during capture`](https://github.com/lgs1920/studio/commit/f7b4946037b5b98a041f177102651c2b42e4729e)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix(startup): time out stalled worker requests`](https://github.com/lgs1920/studio/commit/cd4da8d458812a1167cc588aadf405080fdf3078)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix(cesium): harden viewer startup and surface readiness`](https://github.com/lgs1920/studio/commit/b26119f89245da16c224549d69a1e61f93b95786)

- Recorded automatically from Git history.

## 2026-09-25 — [`refactor(ui): remove obsolete video entry widgets`](https://github.com/lgs1920/studio/commit/0d9a5c664683b5418c7a9bac0acdc9e80f622bf6)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix(replay): report timeline preparation failures`](https://github.com/lgs1920/studio/commit/e873ae15dc7e012522bced28ae6c2bb663fa6659)

- Recorded automatically from Git history.

## 2026-09-25 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/643d9aa07bf7a9736684e991b63c5dddae507343)

- Recorded automatically from Git history.

## 2026-09-25 — [`test(replay): align integration fixtures with user modes`](https://github.com/lgs1920/studio/commit/4aee595ebecc06852102869592adb749222636d6)

- Recorded automatically from Git history.

## 2026-09-25 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/102f25440bc85666807a4349c0aa21436994f836)

- Recorded automatically from Git history.

## 2026-09-25 — [`docs: expand Web Awesome kit integration guide`](https://github.com/lgs1920/studio/commit/18476e635c56b2f06af4109d9acdbcda9550b43f)

- Recorded automatically from Git history.

## 2026-09-25 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/2c02a484553e34cd554f5a4311624fe383f4922e)

- Recorded automatically from Git history.

## 2026-09-25 — [`docs: clarify generic icon kit resolution`](https://github.com/lgs1920/studio/commit/e02fdebd429ab152050ba8f428b1063f45bb8e9c)

- Recorded automatically from Git history.

## 2026-09-25 — [`feat: count videos by replay mode`](https://github.com/lgs1920/studio/commit/770e2558768330e0ba9a64075ba338d5cd566e49)

- Recorded automatically from Git history.

## 2026-09-25 — [`feat: set Simple Replay defaults`](https://github.com/lgs1920/studio/commit/d1c3e9acddd5bcb1950ada6dfc3c241ce4d9c6e9)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix: keep crop controls usable during Replay preparation`](https://github.com/lgs1920/studio/commit/8c24de5a8f5af16f4a77b7fee157a84b6aec6e2b)

- Recorded automatically from Git history.

## 2026-09-25 — [`feat: simplify Replay video creation workflow`](https://github.com/lgs1920/studio/commit/d9f48c58f3a1e5f2f8483e3fb4381c5e3cf727e9)

- Recorded automatically from Git history.

## 2026-09-25 — [`docs: record Replay cancellation follow-up`](https://github.com/lgs1920/studio/commit/39757568b942957084d918c03aa86898d5a2ea33)

- Recorded automatically from Git history.

## 2026-09-25 — [`fix: keep the PiP monitor host in the main document`](https://github.com/lgs1920/studio/commit/420279b00b329c3e3c746410ea311a6d05d45de6)

- Recorded automatically from Git history.

## 2026-09-26 — [`feat: improve Simple Replay preparation settings`](https://github.com/lgs1920/studio/commit/5fa082b67813805b74d815d901f572175447575e)

- Recorded automatically from Git history.

## 2026-09-26 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/42fc8ff9e179c389f211d7cc820418fb2c86a04d)

- Recorded automatically from Git history.

## 2026-09-26 — [`feat: use Web Install API for PWA installation`](https://github.com/lgs1920/studio/commit/dcca71b31503052510e13a2086dd51a4483fc0b6)

- Recorded automatically from Git history.

## 2026-09-26 — [`feat(startup): render welcome route in static splash`](https://github.com/lgs1920/studio/commit/7c715aac57afeb27bf95e58952e12d8f4c3fcde2)

- Recorded automatically from Git history.

## 2026-09-26 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/c337c781974babb7c5acb3833fba328a91f03d5f)

- Recorded automatically from Git history.

## 2026-09-26 — [`fix(replay): orient entry point icons`](https://github.com/lgs1920/studio/commit/db3a2d36a29d27bf7980cef6f4c84d25370c1529)

- Recorded automatically from Git history.

## 2026-09-27 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/91c664f17381cf1c503f2d00cec03a1b6656372b)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): align preparation and video capture flows`](https://github.com/lgs1920/studio/commit/9279c8050c8ebb597220b4deb3fbd60f4b38c4ca)

- Recorded automatically from Git history.

## 2026-09-27 — [`feat(replay): align preparation settings controls`](https://github.com/lgs1920/studio/commit/d7db87b7545f55f2c54c44bf18aec14f4bb022d5)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(startup): align splash route startup and colors`](https://github.com/lgs1920/studio/commit/8927d4a6e0e5e536513c04c1ae4560ee4fe8f59b)

- Recorded automatically from Git history.

## 2026-09-27 — [`feat(replay): expose settings from expert timeline`](https://github.com/lgs1920/studio/commit/3d61cc5c6261f0d1a00492e6ca6dfa6a26c02881)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs: remove obsolete GitNexus guidance`](https://github.com/lgs1920/studio/commit/c317ceefec180d99750074fde202bd21d0ffe35f)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs: clarify recording stop behavior`](https://github.com/lgs1920/studio/commit/28a1356493c405a80098b3aaf3c822e2801d8712)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): align expert timeline recording controls`](https://github.com/lgs1920/studio/commit/41006054ed37c27c04ac68f3725aefde67cab122)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): preserve full duration and capture frames`](https://github.com/lgs1920/studio/commit/7d531e69c0e34a5e869e4aee40e158c87d531e62)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): configure Timeline widget controls`](https://github.com/lgs1920/studio/commit/36e863d9e04b215ea50efa0c1577f4ff3315abef)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): unify simple and expert settings menus`](https://github.com/lgs1920/studio/commit/3dfe05d935f66a72b3ef5650401ac03d574b7f5c)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): enforce camera controls by user mode`](https://github.com/lgs1920/studio/commit/017852a33cbefb7d8d442fe80c5247da940a443d)

- Recorded automatically from Git history.

## 2026-09-27 — [`chore(replay): remove unused timeline import`](https://github.com/lgs1920/studio/commit/d434bca315aed9b0f9a03c63627b013ebe4cf1dc)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs: require explicit commit authorization`](https://github.com/lgs1920/studio/commit/91897ec49a21aebd2e8dca96d07a7bf07facabc8)

- Recorded automatically from Git history.

## 2026-09-27 — [`feat(replay): use frame-by-frame export for replay video`](https://github.com/lgs1920/studio/commit/2e15ddc2969bd9487e9ab4efad0c31340314f9a5)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs(replay): document deterministic video export`](https://github.com/lgs1920/studio/commit/05dde960cc44e89e20b68df792d64cd820b32c49)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): keep widgets mounted during HQ export`](https://github.com/lgs1920/studio/commit/71ab3a85f2efc1865016a5a0cff8c69fd6a80fad)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs(replay): close credits visibility investigation`](https://github.com/lgs1920/studio/commit/8a8c37d42947b507fc855dc96b5c842ae1c4011d)

- Recorded automatically from Git history.

## 2026-09-27 — [`docs(replay): align docs with Simple and Expert modes`](https://github.com/lgs1920/studio/commit/b07e171c43b57536c291c5a02c13e642eecaa42b)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(replay): prevent credits widget from collapsing`](https://github.com/lgs1920/studio/commit/107ec4dee718cf9c802b76298a729c05df97077c)

- Recorded automatically from Git history.

## 2026-09-27 — [`fix(widget): make logo scalable`](https://github.com/lgs1920/studio/commit/62634e9a97c77a29459e0a52cab870445828ba45)

- Recorded automatically from Git history.

## 2026-09-27 — [`refactor(replay): remove standalone video recorder`](https://github.com/lgs1920/studio/commit/e56c63259f931e9739b624d2ffe48d6a25ea6a58)

- Recorded automatically from Git history.

## 2026-09-28 — [`fix(replay): stabilize video widget composition`](https://github.com/lgs1920/studio/commit/d4ea8786ced90f63cb859d0732fc572543b7ac81)

- Recorded automatically from Git history.

## 2026-09-28 — [`fix(ui): resolve popup anchors to elements`](https://github.com/lgs1920/studio/commit/733f20cd418e95b44149a4fd30414c7b15f66c7e)

- Recorded automatically from Git history.

## 2026-09-28 — [`chore: remove temporary debug logs`](https://github.com/lgs1920/studio/commit/fdc43b2a8d103e2b3d5218e6776653b165e0895e)

- Recorded automatically from Git history.

## 2026-09-28 — [`fix(replay): add cancel control for browser recording`](https://github.com/lgs1920/studio/commit/5db0ee18d318d5e3754cf6a058fc12d0980ccfbe)

- Recorded automatically from Git history.

## 2026-09-28 — [`fix(cesium): harden startup and render recovery`](https://github.com/lgs1920/studio/commit/42224c8cd3302eeb80c199b1c5125610b6ca01e4)

- Recorded automatically from Git history.

## 2026-09-28 — [`fix(vite): keep service worker opt-in during development`](https://github.com/lgs1920/studio/commit/83918ae1ea569d9bbb782bf1a350fe9e117e06bc)

- Recorded automatically from Git history.

## 2026-09-29 — [`docs(pwa): keep service worker enabled in development`](https://github.com/lgs1920/studio/commit/029aa118b59cfbb059f5cad0d521794b6d5798ee)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(pwa): keep service worker active during development`](https://github.com/lgs1920/studio/commit/ce5013e6a287f6f85d6e53913126c41ed29ea847)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): restrict Simple Replay widget controls`](https://github.com/lgs1920/studio/commit/f90b6ecb439c5bf60f52794039e8db406bff25d8)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): sync Expert camera preparation`](https://github.com/lgs1920/studio/commit/c58832e16b62a312e19686ce491a2836e3a4f16d)

- Recorded automatically from Git history.

## 2026-09-29 — [`feat(startup): show splash initialization progress`](https://github.com/lgs1920/studio/commit/4009cfabb4f6435f22fe98481985d3ee6effa38e)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): reposition compass during crop resize`](https://github.com/lgs1920/studio/commit/24629214e3d2fe886099312048d69c544726cdf2)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): keep compass visible during crop resize`](https://github.com/lgs1920/studio/commit/29710e63a9265ba73f9bbffaae09f53d8288caac)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): mask widgets only after crop resize`](https://github.com/lgs1920/studio/commit/4f958cc6d393bfe9d9c8d2f3a37f745722404188)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): sync camera guide with playback`](https://github.com/lgs1920/studio/commit/f1aac332670137801429b38935add145e8ad40f3)

- Recorded automatically from Git history.

## 2026-09-29 — [`style(startup): unify welcome and splash status`](https://github.com/lgs1920/studio/commit/f89710cfad17acf49497b2ee92fd81d0254791d8)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(startup): load fonts before React`](https://github.com/lgs1920/studio/commit/17524aefc917ea52c8e27af6981f8d1e12f1099c)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(startup): show ready message briefly`](https://github.com/lgs1920/studio/commit/5522a42a8b7e49e3c71f22b9ffcbaee5841637bc)

- Recorded automatically from Git history.

## 2026-09-29 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/1dad2cddc3c74f3aedb3ef333816af679a03d64f)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): apply Basic camera angle to journey trace`](https://github.com/lgs1920/studio/commit/5efbdee6959858dfa04cb5b454c67fd05cf66a92)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(video): add preparation and recording tooltips`](https://github.com/lgs1920/studio/commit/fd9fdb28c47a4b910dbc0f355cc36dbe52bba752)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(startup): prevent CTA animation replay`](https://github.com/lgs1920/studio/commit/afc09c58734d2566af0d718ce441c2f54692a125)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): keep camera guide interactions predictable`](https://github.com/lgs1920/studio/commit/8b9a9252de5c7e78d90a0c26fd08d61fdcf74e4a)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(replay): require a selected Journey`](https://github.com/lgs1920/studio/commit/c9761252b52629987ad380df696967e299e99045)

- Recorded automatically from Git history.

## 2026-09-29 — [`feat(startup): show welcome media attribution`](https://github.com/lgs1920/studio/commit/46b115a6f12a529d359f0beac5d3864fb7537c28)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(logo): match widget ratio to vertical logo`](https://github.com/lgs1920/studio/commit/23ceecc57795e832ef66992da9559378047bbdea)

- Recorded automatically from Git history.

## 2026-09-29 — [`fix(widgets): resolve group for detached widgets`](https://github.com/lgs1920/studio/commit/4da2cfc0a1a3198fa8bc34dfcc03051ab301e7fd)

- Recorded automatically from Git history.

## 2026-09-29 — [`docs: require Web Awesome first for UI changes`](https://github.com/lgs1920/studio/commit/3b03c24b2eefe931f0c07faac7507dff9aa840cc)

- Recorded automatically from Git history.

## 2026-09-29 — [`chore(deps): update project dependencies`](https://github.com/lgs1920/studio/commit/dcaafa808e61fdd30c2933e4d06641edb4919563)

- Recorded automatically from Git history.

## 2026-09-30 — [`style(splash): increase initialization text size`](https://github.com/lgs1920/studio/commit/63b6d5bc8df6dc6cf784c40875082c6d2511a657)

- Recorded automatically from Git history.

## 2026-09-30 — [`feat(replay): enforce visibility and clip rules by mode`](https://github.com/lgs1920/studio/commit/bfa7514f718bdd62b183b0c27632d33b1c4d0f29)

- Recorded automatically from Git history.

## 2026-09-30 — [`feat(replay): draw departure simulation in camera guide`](https://github.com/lgs1920/studio/commit/8fac4d739c5fe04966e2fcdf524a65f1657e1e20)

- Recorded automatically from Git history.

## 2026-09-30 — [`Merge remote-tracking branch 'origin/feature/replay-user-modes' into feature/replay-user-modes`](https://github.com/lgs1920/studio/commit/71a0bcd01acb756239fb6df257dbf9e353f67b6d)

- Recorded automatically from Git history.

## 2026-09-30 — [`Merge branch 'feature/replay-user-modes' into 1.0.0`](https://github.com/lgs1920/studio/commit/f18c7129aab2b7d3cd00742884729c2a680547a0)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-09-30 — [`fix(replay): capture video from main Cesium viewer`](https://github.com/lgs1920/studio/commit/e0e8b8346693fa4383efee680139b739a583fbc3)

- Recorded automatically from Git history.

## 2026-09-30 — [`docs(replay): explain Simple and Expert camera modes`](https://github.com/lgs1920/studio/commit/bbabbda0c1b272c2b3df983e2a628c40f4bc65c3)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): refine camera angle guide geometry and drag`](https://github.com/lgs1920/studio/commit/43e7e412d8a7cbf67918b3a0f4bcd400fae9d112)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): stabilize exported and monitor video frames`](https://github.com/lgs1920/studio/commit/ebc74a7714f43c38b3e4fd54240d7adbc81e3dbb)

- Recorded automatically from Git history.

## 2026-09-30 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/20dfa1f15ce812b998dc9e4894703ba8c83a167b)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-09-30 — [`fix(replay): refine camera angle guide interactions`](https://github.com/lgs1920/studio/commit/fc1180401509d8ea8b24ff9cc9a11c912a63b71a)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): keep POIs hidden during camera preparation`](https://github.com/lgs1920/studio/commit/413e330ce9285d6cf2fe1271fce7a4ff8f2993f6)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): make shifted camera angle snap reliable`](https://github.com/lgs1920/studio/commit/83f97e1e5afd91ba2d0334e4c45b1df78bd83d19)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): snap shifted camera angles to five degrees`](https://github.com/lgs1920/studio/commit/4e7602e8dc0dbe4996479f415d91e351ef81d02d)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): emphasize snapped camera angle`](https://github.com/lgs1920/studio/commit/a2d6eec93dda14d164496326c80c991ce7602426)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): block pointer input during playback`](https://github.com/lgs1920/studio/commit/cbf4095d02e6f9a0fb864bd76a3ec675717726c6)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): block camera guide input during playback`](https://github.com/lgs1920/studio/commit/7d6a7ac7087918ee05d9649312bc7e65550a9483)

- Recorded automatically from Git history.

## 2026-09-30 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/64bd9896877de9a657ff61c8539b91665defd286)

- Recorded automatically from Git history.

## 2026-09-30 — [`feat(replay): connect timeline transport controls`](https://github.com/lgs1920/studio/commit/9890623133f68b3ed87640c6f26208f2d59fe83a)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): block canvas input without disabling widgets`](https://github.com/lgs1920/studio/commit/1fb841d5ffcf7a3b6d898002a3856d98bb21456d)

- Recorded automatically from Git history.

## 2026-09-30 — [`fix(replay): suppress clips in Simple mode`](https://github.com/lgs1920/studio/commit/e922ca2a7cbedc8a92ea70c576cc2ea8c57a140f)

- Recorded automatically from Git history.

## 2026-10-01 — [`refactor(replay): replace HQ naming with export terminology`](https://github.com/lgs1920/studio/commit/98d94fbe7c3d910a9decdbe4d95cbe4f4abe3423)

- Recorded automatically from Git history.

## 2026-10-01 — [`docs(replay): remove obsolete HQ naming`](https://github.com/lgs1920/studio/commit/fbb595a3456865732e4b85bb60caff9317e904d4)

- Recorded automatically from Git history.

## 2026-10-01 — [`refactor(replay): finish export camera test naming`](https://github.com/lgs1920/studio/commit/06d46ec79970e5591507d8719fc0774342200913)

- Recorded automatically from Git history.

## 2026-10-01 — [`fix(replay): hide camera overlays during linked dry run`](https://github.com/lgs1920/studio/commit/0b300a6f505856501c73c5a6f7ad433d8c0be45c)

- Recorded automatically from Git history.

## 2026-10-01 — [`fix(home): smooth welcome route animation loop`](https://github.com/lgs1920/studio/commit/af6dc7e6df7dc40310c20bd5968be10425333a99)

- Recorded automatically from Git history.

## 2026-10-01 — [`docs(todo): track Replay camera angle synchronization`](https://github.com/lgs1920/studio/commit/abd66396bc9c2dc2ad451568e0326c0a20e9e604)

- Recorded automatically from Git history.

## 2026-10-01 — [`fix(home): ensure route exits before cycling`](https://github.com/lgs1920/studio/commit/46d0d9f0ff9e092d6fee7aa70decc1f73d6a4e74)

- Recorded automatically from Git history.

## 2026-10-01 — [`fix(replay): sync Expert camera drawer and guide`](https://github.com/lgs1920/studio/commit/61c59fda72c7cfb0047f952b41bcfc868651d118)

- Recorded automatically from Git history.

## 2026-10-01 — [`refactor(replay): remove obsolete Expert reset helper`](https://github.com/lgs1920/studio/commit/f21859888508e3a507c1f86d76e5166275f2553c)

- Recorded automatically from Git history.

## 2026-10-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/e81660bf99b2a0b831349605d0c63e2515ebdbac)

- Recorded automatically from Git history.

## 2026-10-01 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/9c903f9e6d2afed9c5d3ef889c6eb8a1f4aaec8d)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-02 — [`feat(cache): add adjustable local cartographic cache`](https://github.com/lgs1920/studio/commit/96c3172bb96c01c7d9ee91dd6bfef3f5add61df0)

- Recorded automatically from Git history.

## 2026-10-02 — [`fix(pwa): await cache purge before activating updates`](https://github.com/lgs1920/studio/commit/38ae548427db054e9cc62743f58b7d73876203f3)

- Recorded automatically from Git history.

## 2026-10-02 — [`fix(replay): honor phase offsets when seeking and starting`](https://github.com/lgs1920/studio/commit/55da085574543e8440247874c25fa12483349bf3)

- Recorded automatically from Git history.

## 2026-10-02 — [`perf(capture): reuse widget rasters and compose into owned canvases`](https://github.com/lgs1920/studio/commit/24015252630c4b99728efca6bc175d98bc2ca0ef)

- Recorded automatically from Git history.

## 2026-10-02 — [`perf(replay): synchronize visible widget capture with export frames`](https://github.com/lgs1920/studio/commit/beafaa99070ea93c92af065d4b6731961a575a8a)

- Recorded automatically from Git history.

## 2026-10-02 — [`docs(replay): describe deterministic widget capture and validation limits`](https://github.com/lgs1920/studio/commit/49333e55108e39a737de70234c90f54af702c167)

- Recorded automatically from Git history.

## 2026-10-02 — [`feat: display device location on map`](https://github.com/lgs1920/studio/commit/9d7527329943ad9512828e32aa74fd1ab5dd685a)

- Recorded automatically from Git history.

## 2026-10-07 — [`fix(cache): clarify local cache availability`](https://github.com/lgs1920/studio/commit/a0dc6e01673e1127dade1770f7b100d3d8186879)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(settings): preserve hide other journeys preference`](https://github.com/lgs1920/studio/commit/86942856fe0d8659c7d1ee96867de0dd45283cae)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(track): preserve GPX altitude during rendering`](https://github.com/lgs1920/studio/commit/d82e48ce9d2b5448f2544ff84b1e8c5499b7087b)

- Recorded automatically from Git history.

## 2026-10-08 — [`refactor(cache): move cartographic policy into core`](https://github.com/lgs1920/studio/commit/be5581b75fc56e0c93886bbfdeff5651d90222b4)

- Recorded automatically from Git history.

## 2026-10-08 — [`refactor(widgets): keep orbit hint toggle private`](https://github.com/lgs1920/studio/commit/2894f76e020abe98b6b1a2f340bec9c5134027da)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(replay): honor timeline visibility for widgets`](https://github.com/lgs1920/studio/commit/6cc1b9db25864443b6d66f65a079e8631930411b)

- Recorded automatically from Git history.

## 2026-10-08 — [`feat(replay): unify camera angle and preparation guide`](https://github.com/lgs1920/studio/commit/2bb87ea3477eb4c4379f2162a0e1b33774ed47e6)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(track): keep GPX traces visible after altitude splitting`](https://github.com/lgs1920/studio/commit/0c62e457fdeb36f87746318026028c80a229ef33)

- Recorded automatically from Git history.

## 2026-10-08 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b0f1cb4dc4554dbde36690ecedb1f5b600d9befb)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(track): restore prior GPX split behavior`](https://github.com/lgs1920/studio/commit/565008404fe8b6e828e61bd44a0580776253d47c)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(track): restore terrain clamping for GPX routes`](https://github.com/lgs1920/studio/commit/0e700e820c6be8ebe9433eca2ade07d7c951d262)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(replay): orient activity icon toward angle camera`](https://github.com/lgs1920/studio/commit/144ec802a85e3c70c7537702e2438f06866f923a)

- Recorded automatically from Git history.

## 2026-10-08 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/d98158de75129742ac51fd800471ba36c31b8442)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(geocoding): correct SelectLocation class prop`](https://github.com/lgs1920/studio/commit/9e3e365cae36892e1d6f7070278acacfcf3f0315)

- Recorded automatically from Git history.

## 2026-10-08 — [`fix(replay): keep prepared settings on selected journey`](https://github.com/lgs1920/studio/commit/a8e98d9ca8d106f26175a68209cea6af7dc175bc)

- Recorded automatically from Git history.

## 2026-10-09 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/8518d70955bd62d35927bce055af036fa7add934)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-10 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/d3ce4811d9ff56fd73063b89ac32d422a740cb52)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-10 — [`docs: define WSL Chrome browser automation rules`](https://github.com/lgs1920/studio/commit/3c4eade126502386771a3a6f72f9a3b3a2e7dc89)

- Recorded automatically from Git history.

## 2026-10-10 — [`docs: add WSL browser DevTools skill`](https://github.com/lgs1920/studio/commit/ef031c5b39d7db0bb5c328b5428215ad8b7d1823)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(replay): separate map camera state from replay poses`](https://github.com/lgs1920/studio/commit/832d52310e14812b82e098f825c7e39555633e83)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(replay): preserve prepared controls when recording starts`](https://github.com/lgs1920/studio/commit/50d7cf2ed8033b11442f774af7d9ccb609be7358)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(replay): retain mouse-prepared height before recording`](https://github.com/lgs1920/studio/commit/356e2f4f1159dbc86fc5af2189c2eaa54e76b11a)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(replay): distinguish prepared and physical camera diagnostics`](https://github.com/lgs1920/studio/commit/5b708d03b6c1beaf1ef4867dd8e62c3444c6d953)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(video): mask journey toolbar throughout capture`](https://github.com/lgs1920/studio/commit/0a39e499495ab8d87b9aa9820639b195491426ff)

- Recorded automatically from Git history.

## 2026-10-10 — [`docs(replay): document camera lifecycle and preparation behavior`](https://github.com/lgs1920/studio/commit/e4773ed0ac4df7508efc33f4eee38b0c34aae1aa)

- Recorded automatically from Git history.

## 2026-10-10 — [`docs: define Cesium and replay camera ownership rules`](https://github.com/lgs1920/studio/commit/a66f21c7aec7e9013879f8032c3fde824e6837cb)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(replay): disable camera diagnostics in Simple mode`](https://github.com/lgs1920/studio/commit/e290aacc41e1a466652aeaee6f4ad7b39293e57c)

- Recorded automatically from Git history.

## 2026-10-10 — [`feat(replay): add trace-focus outro to Simple Replay`](https://github.com/lgs1920/studio/commit/f0af19b0bb5746f1b53bb76e22add1854c9658df)

- Recorded automatically from Git history.

## 2026-10-10 — [`docs(replay): document Simple mode diagnostics and outro`](https://github.com/lgs1920/studio/commit/2623a3daabe806e81963b95f1c8d37dde9e1b002)

- Recorded automatically from Git history.

## 2026-10-10 — [`feat(replay): persist camera pose per journey`](https://github.com/lgs1920/studio/commit/921d6c0644d5ed68d37a2b7173c73d430367e0d7)

- Recorded automatically from Git history.

## 2026-10-10 — [`fix(video): wait for Replay widget capture mirrors`](https://github.com/lgs1920/studio/commit/47875776ce49c3332a93bf66c895f2310d358df1)

- Recorded automatically from Git history.

## 2026-10-10 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/8b5ea98882a4f51454aae719a283a4f7ba124afd)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): keep selected journey visible during preparation`](https://github.com/lgs1920/studio/commit/0748cda0d7f3ed8c69b0d9acaafb0fe0d2cab91b)

- Recorded automatically from Git history.

## 2026-10-11 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/6a345af8f99b9b7cdbf7a305a5cef28cc2279f14)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): smooth camera motion through tight turns`](https://github.com/lgs1920/studio/commit/e9ab7ca15f1b12505ba88f05827cab2d3a7e2df8)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(poi): bound concurrent canvas rendering`](https://github.com/lgs1920/studio/commit/9f23804c22fe3737e00cd641519fd1a53ba7e15a)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(widgets): keep widgets interactive during replay`](https://github.com/lgs1920/studio/commit/77b702254365cbe875020091b28d6fe9fd018911)

- Recorded automatically from Git history.

## 2026-10-11 — [`chore(deps): update timeline and tooling dependencies`](https://github.com/lgs1920/studio/commit/92869fb96ee688c2ab8ced8413c22339830f5c13)

- Recorded automatically from Git history.

## 2026-10-11 — [`docs(replay): update implementation status`](https://github.com/lgs1920/studio/commit/c8a5b422886ccae31cd295f1f588a4d6f77fd1cf)

- Recorded automatically from Git history.

## 2026-10-11 — [`chore: FA duotone logo`](https://github.com/lgs1920/studio/commit/edf41bd88bd51a34feb0c3eb4282ac4424b67dba)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-11 — [`chore(webawesome): migrate to Free package`](https://github.com/lgs1920/studio/commit/f084af3f0705517181fae3458394a72b0a1535d9)

- Recorded automatically from Git history.

## 2026-10-11 — [`refactor(widgets): migrate mount error dialog to Web Awesome`](https://github.com/lgs1920/studio/commit/5466c5d8a115c570c3530a99bd189000b4c669ae)

- Recorded automatically from Git history.

## 2026-10-11 — [`feat(replay): source Simple defaults from product config`](https://github.com/lgs1920/studio/commit/c4e7d8e6aab9efa738978432fdedd422bce1f29e)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): isolate replay camera settings from Cesium controls`](https://github.com/lgs1920/studio/commit/8909d8b1b448b10da6b6a432a6dbafa503d2a3b7)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): keep preparation cone inside crop after reload`](https://github.com/lgs1920/studio/commit/01e884000387f862994712153e1a93d23c4dd674)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): diagnose incomplete widget captures`](https://github.com/lgs1920/studio/commit/4f89e38668b8ce4f7e8e816f0977ee5e50958d76)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(widgets): keep mount error dialog clickable`](https://github.com/lgs1920/studio/commit/57bd2978588d7a3f2963d67a9ad5374407e312af)

- Recorded automatically from Git history.

## 2026-10-11 — [`feat(replay): align preparation controls with active mode`](https://github.com/lgs1920/studio/commit/f7674bf954a7690dc374f61864c57c650159f078)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): restore camera across preparation lifecycle`](https://github.com/lgs1920/studio/commit/9fc6f1484e61f04260241c9c1d140f539e76a840)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): keep camera guide icon within crop`](https://github.com/lgs1920/studio/commit/fbb7d8d2d60122923491d2b250e6e3721aa1a7bb)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): sync cursor with completed trace`](https://github.com/lgs1920/studio/commit/835fc127a93410c3aa8b6e63554aaad1c2384800)

- Recorded automatically from Git history.

## 2026-10-11 — [`docs: clarify replay camera ownership rules`](https://github.com/lgs1920/studio/commit/cc2e53b8e9778e52e24803b914485a345f055f79)

- Recorded automatically from Git history.

## 2026-10-11 — [`docs: clarify journey loading TODO`](https://github.com/lgs1920/studio/commit/c5d47f86655c83851e33cd903d58d0111777a44e)

- Recorded automatically from Git history.

## 2026-10-11 — [`fix(replay): persist prepared camera gestures`](https://github.com/lgs1920/studio/commit/b6ec9d907784c1eb27c5416c46796158b9c25171)

- Recorded automatically from Git history.

## 2026-10-11 — [`docs(replay): guard prepared camera persistence`](https://github.com/lgs1920/studio/commit/ec4bb97b01f8deaa79189438a871d6253d490539)

- Recorded automatically from Git history.

## 2026-10-11 — [`docs(rules): require replay pose flush before record`](https://github.com/lgs1920/studio/commit/8f55393d2526b725faa646a6cba72901db194757)

- Recorded automatically from Git history.

## 2026-10-12 — [`fix(replay): smooth camera tracking and preserve crop framing`](https://github.com/lgs1920/studio/commit/2f1a76b402f369707168d5fe49f4785aa50b0fa9)

- Recorded automatically from Git history.

## 2026-10-12 — [`feat(replay): add deterministic dry run monitoring`](https://github.com/lgs1920/studio/commit/f9b87b193a7d4df93d5b7b6934c1c67155b7180b)

- Recorded automatically from Git history.

## 2026-10-12 — [`docs(replay): refresh camera and dry run guidance`](https://github.com/lgs1920/studio/commit/cfc7e9b43a65490a8e551a382a2f9f9a14c1d750)

- Recorded automatically from Git history.

## 2026-10-12 — [`docs(rules): document replay camera smoothing bounds`](https://github.com/lgs1920/studio/commit/916dbf7bfa188557075e7ccc6af21bb03989567b)

- Recorded automatically from Git history.

## 2026-10-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b1fc5d0901386960d2bc3ba9b4b7375b431bc522)

- Recorded automatically from Git history.

## 2026-10-12 — [`fix(replay): stream route samples during export`](https://github.com/lgs1920/studio/commit/6f2371d593989d9d39dec02aa27e78b5847faf37)

- Recorded automatically from Git history.

## 2026-10-12 — [`fix(replay): show Simple Navigation tracking zones`](https://github.com/lgs1920/studio/commit/af6b96757b02e7d5e44bd8d416f90e971cb144ff)

- Recorded automatically from Git history.

## 2026-10-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/6cfdd0b80d509f154569c806c95fafbf5627d1d0)

- Recorded automatically from Git history.

## 2026-10-12 — [`feat(replay): add simple replay dry run`](https://github.com/lgs1920/studio/commit/0b20ec3fbec0903c92dfd1ac388e1124e5c69612)

- Recorded automatically from Git history.

## 2026-10-12 — [`Merge branch 'feature/issue-533-simple-replay-dry-run' into 1.0.0`](https://github.com/lgs1920/studio/commit/d5b3cf59bd044eb6b9c006f29efbc8e5b0a59390)

- # Conflicts:
- #	src/__tests__/integration/replay/replay-deferred-exporter.test.js
- #	src/__tests__/ui/replay/replay-recording-monitor.test.jsx
- #	src/core/ui/replay/ReplayDeferredExporter.js
- #	tech-doc/specs/replay-video/CORE-REPLAY-ARCHITECTURE.md
- #	tech-doc/specs/replay-video/CORE-REPLAY-IMPLEMENTATION-STATUS.md

## 2026-10-12 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/fee0f8e49e7bec58115a3f1565f66c65e2111832)

- Recorded automatically from Git history.

## 2026-10-14 — [`refactor(profile): modularize ECharts imports`](https://github.com/lgs1920/studio/commit/f5b795652a714063b3943dd8869e246d289c23bf)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix: refresh POI terrain clamping after terrain changes`](https://github.com/lgs1920/studio/commit/cf4166b4f39f4ea3f2e1f0d09a36b4dd2d505097)

- Recorded automatically from Git history.

## 2026-10-14 — [`style(terrain): use provider marks in thumbnails`](https://github.com/lgs1920/studio/commit/ede487c2bb35b3d98902de1213fc40fd6195038f)

- Recorded automatically from Git history.

## 2026-10-14 — [`feat(replay): improve simple replay settings`](https://github.com/lgs1920/studio/commit/6ab9f1fcca18db36c786c769fbc887c5c3d80aa4)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): honor preparation range in exports`](https://github.com/lgs1920/studio/commit/1b87d7ec3b5332480b1c21aaeb7337bafd71646f)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): keep recording on main scene`](https://github.com/lgs1920/studio/commit/3ab5f884b7ce79919d3a7cea39618e4d1aa49aed)

- Recorded automatically from Git history.

## 2026-10-14 — [`chore(deps): add Mapterhorn provider and refresh dependencies`](https://github.com/lgs1920/studio/commit/c7b2aa7029e353d7ee44532dae454c42fe3e1d50)

- Recorded automatically from Git history.

## 2026-10-14 — [`feat(terrain): add Mapterhorn Terrarium provider`](https://github.com/lgs1920/studio/commit/6a4572a62438d06b60fa6178d7d36acd44f3ef17)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): preserve prepared start framing in playback`](https://github.com/lgs1920/studio/commit/b34085585a0532db669bd9cd1ae24c3bcd9663a6)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): stabilize trace rendering and video export`](https://github.com/lgs1920/studio/commit/a3ee1b087026ea6a1e8243783973f6ebe4458a3d)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): preserve prepared zoom through playback cleanup`](https://github.com/lgs1920/studio/commit/00230c01a314a9f0b831630d811ae6645e273fd1)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): reduce dry-run overhead and add timing diagnostics`](https://github.com/lgs1920/studio/commit/7bef7c00a905f89808c23a9aaf2e493d6cda385e)

- Recorded automatically from Git history.

## 2026-10-14 — [`fix(replay): preserve prepared camera pose at startup`](https://github.com/lgs1920/studio/commit/b4d93e1a5f771abdf724995ba54aa78250b0e3d2)

- Recorded automatically from Git history.

## 2026-10-14 — [`refactor(replay): streamline MP4 frame submission`](https://github.com/lgs1920/studio/commit/ae9b52e617f74bbddcd44826d5840e12576aab32)

- Recorded automatically from Git history.

## 2026-10-15 — [`docs: configure persistent WebGL browser diagnostics`](https://github.com/lgs1920/studio/commit/a428e890efbe347dacc28e4c893a14cb82b6b362)

- Recorded automatically from Git history.

## 2026-10-15 — [`docs: document Cesium WebGL browser setup`](https://github.com/lgs1920/studio/commit/7b458c655fb298353b45810049e3b7aa8fdb410c)

- Recorded automatically from Git history.

## 2026-10-15 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/a7141b77f23f7da0ee2075e56303b37246430b27)

- Recorded automatically from Git history.

## 2026-10-15 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/9258a639a385ff32599d05f21bfe5db4621865b5)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-15 — [`fix(journey): keep focus and orbit available for hidden journeys`](https://github.com/lgs1920/studio/commit/cfc9f6d9684cae6bba15bfd5c825672042a11540)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): constrain preparation cone to crop zone`](https://github.com/lgs1920/studio/commit/77b27bd429d5545f4dd2df4ad7d29cfecc6e2147)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): preserve prepared zoom across crop framing`](https://github.com/lgs1920/studio/commit/bc477bb933e52b23d8e0779cfeb92716d19d7f51)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(terrain): account for trace width in cliff alignment`](https://github.com/lgs1920/studio/commit/ad70006a79d345287a299bedc5d720ee1ff290a7)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): persist per-journey departure position`](https://github.com/lgs1920/studio/commit/f965a8298806681dcdec39248ecdc6e49c6e8fbd)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): constrain and control camera guide`](https://github.com/lgs1920/studio/commit/25d900c1180ffb5e093d64e53e6e71aff01c23b5)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(terrain): align traces to visible stroke width`](https://github.com/lgs1920/studio/commit/7b6d41a3a273838a9023bd97a2730a8bb78baa63)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(journey): isolate other journey trace visibility`](https://github.com/lgs1920/studio/commit/f6111e2a6ecad7f2f8e8b20aca877478c1cdb7ee)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(profile): guard chart resize lifecycle`](https://github.com/lgs1920/studio/commit/9c5ab5fd962cfa825ec4aead938863ca3d0df858)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): preserve full-turn focus rotation`](https://github.com/lgs1920/studio/commit/8d6093aa83195e522448c6521307f313897313ce)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): keep export abort controller unproxied`](https://github.com/lgs1920/studio/commit/70543501053a5a69fa7bec5306346fa06abdc6b7)

- Recorded automatically from Git history.

## 2026-10-15 — [`docs(replay): document persisted departure position`](https://github.com/lgs1920/studio/commit/2e6be1d2f2136d8fc2eae4c188d249e63ff716a1)

- Recorded automatically from Git history.

## 2026-10-15 — [`docs(replay): reorganize outstanding replay items`](https://github.com/lgs1920/studio/commit/78bf8eb5bcd969b2b201b129edcad38582cbdc1c)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): keep preparation cone inside crop`](https://github.com/lgs1920/studio/commit/b3b3a0c557d92526fec9977babe607676c26138d)

- Recorded automatically from Git history.

## 2026-10-15 — [`fix(replay): keep preparation cone visible while reframing`](https://github.com/lgs1920/studio/commit/d727bf8b2d0b3d6feaf4aeca34374485ac46eabd)

- Recorded automatically from Git history.

## 2026-10-17 — [`feat(replay): rename Simple Replay to Basic Replay`](https://github.com/lgs1920/studio/commit/b8e8f796d801bdc1e6b3e3b518e2581afcc0b7ed)

- Recorded automatically from Git history.

## 2026-10-17 — [`feat(ui): show camera height above ground`](https://github.com/lgs1920/studio/commit/c15b61aded99c4d20dc7548a34620d79d8b1e609)

- Recorded automatically from Git history.

## 2026-10-17 — [`fix(replay): stabilize preparation camera guide`](https://github.com/lgs1920/studio/commit/05183179242e1e675754348850447e56017f63d9)

- Recorded automatically from Git history.

## 2026-10-17 — [`refactor(cesium): remove track terrain alignment`](https://github.com/lgs1920/studio/commit/96c0f1e200b95be9b807793e137ee6a78648d727)

- Recorded automatically from Git history.

## 2026-10-17 — [`fix(journey): unlock selector as journeys load`](https://github.com/lgs1920/studio/commit/d384c9cc69275613923eaae2595bf3180554d9c4)

- Recorded automatically from Git history.

## 2026-10-18 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/1f147b196d869b95e77cef90db2ed4aeeace12ab)

- Recorded automatically from Git history.

## 2026-10-18 — [`docs(journey): specify GPX trace editor`](https://github.com/lgs1920/studio/commit/9f9bf2109455113d94b99a28ed08c4b50916f54d)

- Recorded automatically from Git history.

## 2026-10-18 — [`fix(replay): persist timeline widget state per journey`](https://github.com/lgs1920/studio/commit/3bb16940732faba541420a46cdd88689a2938b9c)

- Recorded automatically from Git history.

## 2026-10-18 — [`fix(replay): wire preparation timeline to playback`](https://github.com/lgs1920/studio/commit/59db9d18819fe0e11f2dd4930351da478e2f8f18)

- Recorded automatically from Git history.

## 2026-10-18 — [`fix(terrain): improve anti-cliff track alignment`](https://github.com/lgs1920/studio/commit/9d09111464083f7b2c4b1cc21563f5739e0aca1c)

- Recorded automatically from Git history.

## 2026-10-18 — [`chore(gitnexus): add project guidance and skills`](https://github.com/lgs1920/studio/commit/985d2a285e32823cce5893543ebaad3a30a7d221)

- Recorded automatically from Git history.

## 2026-10-18 — [`fix(replay): keep trace visible during playback`](https://github.com/lgs1920/studio/commit/27f4ae49dd87eb8ef3359eaf422ca807abaa3cf9)

- Recorded automatically from Git history.

## 2026-10-18 — [`fix(replay): use aligned track geometry in playback`](https://github.com/lgs1920/studio/commit/f76323a855f2c5b8d53d0b0e35692060612271f3)

- Recorded automatically from Git history.

## 2026-10-19 — [`fix(intro): time POI visibility with route animation`](https://github.com/lgs1920/studio/commit/0bb0a5274d77de65ac794024d53d7c76b627b66f)

- Recorded automatically from Git history.

## 2026-10-19 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/2b7ca53170e9ad82f3c3db9a3561dd09f5b3ce3b)

- Recorded automatically from Git history.

## 2026-10-19 — [`feat(journey): add manual Fix Path corrections`](https://github.com/lgs1920/studio/commit/650c00456e48248595850a7327c28b118d9187e7)

- Recorded automatically from Git history.

## 2026-10-19 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/65c40f59779fbf493a17f5f5fa585c6964a66e33)

- Recorded automatically from Git history.

## 2026-10-19 — [`docs(todo): update Fix Path requirements`](https://github.com/lgs1920/studio/commit/8ccef208b88d7ecc9b6bf4e01514c973aace0581)

- Recorded automatically from Git history.

## 2026-10-20 — [`chore(rules): require browser WebGL preflight`](https://github.com/lgs1920/studio/commit/564cf07eec9ec4e08a1093ef4f0f66dcab3809af)

- Recorded automatically from Git history.

## 2026-10-20 — [`docs(skills): add reliable WebGL browser setup`](https://github.com/lgs1920/studio/commit/ec05b8529e591249876122ba88a44f8f77ac286d)

- Recorded automatically from Git history.

## 2026-10-20 — [`fix: align Fix Path row and column gaps`](https://github.com/lgs1920/studio/commit/ee417b2f2978bdfab85a2868b1238d8997c91627)

- Recorded automatically from Git history.

## 2026-10-20 — [`feat: expand Fix Path editing workflow`](https://github.com/lgs1920/studio/commit/b2652175aa484bd66f893c76af81575c83e54766)

- Recorded automatically from Git history.

## 2026-10-20 — [`fix: align widget resize handles with widget edges`](https://github.com/lgs1920/studio/commit/73b53a075d1f03f0dea02b062fc27f8bd080917d)

- Recorded automatically from Git history.

## 2026-10-20 — [`fix: clarify Fix Path section visibility label`](https://github.com/lgs1920/studio/commit/8bbc5829cbbf9958c98a90d66d7ad0932ea198c1)

- Recorded automatically from Git history.

## 2026-10-20 — [`feat: improve Fix Path selection and rendering`](https://github.com/lgs1920/studio/commit/6d4f0e5fa596f32ec5ca4cb320b1fdd615ea2fbb)

- Recorded automatically from Git history.

## 2026-10-20 — [`chore: remove GitNexus tooling and guidance`](https://github.com/lgs1920/studio/commit/4fdbccf447d74c1e3c09f7f5f1a106fc21aa9457)

- Recorded automatically from Git history.

## 2026-10-20 — [`fix: remove Fix Path section size limit`](https://github.com/lgs1920/studio/commit/f8ce97271d728d4c238445033a264dc938f2c2dd)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: smooth Fix Path lasso closure`](https://github.com/lgs1920/studio/commit/e376025d2fa3bbd4f8b4abf64fbd6ae3d6f6452b)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: preserve Fix Path source vertices`](https://github.com/lgs1920/studio/commit/44af602b25db22eaada307a8c9def72fa7b3b231)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: hide Fix Path action when editor is open`](https://github.com/lgs1920/studio/commit/6fa5c91da3edb4150de967b03f87c46fda1a6c52)

- Recorded automatically from Git history.

## 2026-10-21 — [`chore: bundle Fix Path selection icons`](https://github.com/lgs1920/studio/commit/f448e5c3b992a837abf92591aad2919a4a6802c5)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: allow conditional canvas event propagation`](https://github.com/lgs1920/studio/commit/5419ea288d1339436d0d8bb1f38e40e23f64e3a4)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: preserve Fix Path section and route order`](https://github.com/lgs1920/studio/commit/0be85822832de1cd66d47f98e36d1e181b4d0b44)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: protect corrected route samples during smoothing`](https://github.com/lgs1920/studio/commit/ba58d0737cd1ae5c31d60da31ae4c0e6d37c92ab)

- Recorded automatically from Git history.

## 2026-10-21 — [`style: refine Fix Path and on-map controls`](https://github.com/lgs1920/studio/commit/7285001929176ed1060144ec55f4a34a142ebcba)

- Recorded automatically from Git history.

## 2026-10-21 — [`feat: expand Fix Path selection and editing controls`](https://github.com/lgs1920/studio/commit/f48064d3fabdecff8b3c52d9d96468765d2e4de0)

- Recorded automatically from Git history.

## 2026-10-21 — [`docs: remove completed Fix Path editor tasks`](https://github.com/lgs1920/studio/commit/7c7a417bc53f5a0f7bc515ea8877799dddfd2e93)

- Recorded automatically from Git history.

## 2026-10-21 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/f5adfca001efc60770579bac7fbf1937bb44d4c7)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: keep Fix Path selection cursors visible during gestures`](https://github.com/lgs1920/studio/commit/41a50e1727dd62bb1706e1cfd7c5c40480d6b88c)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: replace Fix Path point selection with Alt gestures`](https://github.com/lgs1920/studio/commit/8a783363ee83e8bf1704ba1bcfd02f75c8066c9c)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: stabilize Fix Path point edits`](https://github.com/lgs1920/studio/commit/3cbc9ec487eeb90f10299962e9c1904a23803d8d)

- Recorded automatically from Git history.

## 2026-10-21 — [`feat: apply path corrections in journey exports`](https://github.com/lgs1920/studio/commit/bbf8184efd9649af18c3fa07d121febeea49456f)

- Recorded automatically from Git history.

## 2026-10-21 — [`feat: group Fix Path shortcuts in information drawer`](https://github.com/lgs1920/studio/commit/272c239a5480768e78ef58c0cb2bd44f7f843d32)

- Recorded automatically from Git history.

## 2026-10-21 — [`docs: remove completed Fix Path backlog`](https://github.com/lgs1920/studio/commit/5e25d2758a1cd9cd5b17c59f764dbd8256913f81)

- Recorded automatically from Git history.

## 2026-10-21 — [`fix: hide other journey POIs consistently`](https://github.com/lgs1920/studio/commit/611dc7f852dbd4e73da1ae8764e1b1badbeed2bb)

- Recorded automatically from Git history.

## 2026-10-21 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b07e9f890cf1eb941bc4ed61d8fce8b5eab61fd2)

- Recorded automatically from Git history.

## 2026-10-22 — [`fix: improve Fix Path lasso selection and scan progress`](https://github.com/lgs1920/studio/commit/20d0b7c90a6c61547efc3e5eca17cdedbe07da99)

- Recorded automatically from Git history.

## 2026-10-22 — [`feat: smooth Replay camera with Bezier spline`](https://github.com/lgs1920/studio/commit/eae58921d7da2fc0ee1e11254fb2e5c76e55befb)

- Recorded automatically from Git history.

## 2026-10-22 — [`fix: redraw only affected Fix Path tracks`](https://github.com/lgs1920/studio/commit/29b21fc183ca44d02adfb4c701e32c7f35eb2d16)

- Recorded automatically from Git history.

## 2026-10-22 — [`fix: serialize Cesium rendering during Replay export`](https://github.com/lgs1920/studio/commit/2c91a1a677a07c3770d6f239457444687729a08d)

- Recorded automatically from Git history.

## 2026-10-22 — [`fix: mount replay timeline widgets before capture`](https://github.com/lgs1920/studio/commit/df6025ce8ecb4f2a11bc0b0213efbdee54fce326)

- Recorded automatically from Git history.

## 2026-10-22 — [`feat: support multiple Replay widget instances`](https://github.com/lgs1920/studio/commit/c5d8a6816bbb6d0450d7f7d80374e0b7c0a0c59d)

- Closes #538

## 2026-10-22 — [`fix: smooth and bound Replay trace geometry`](https://github.com/lgs1920/studio/commit/fb51f7f77394bb965d6f7f97651ea858b05396b3)

- Recorded automatically from Git history.

## 2026-10-22 — [`feat: add alignment guides to Replay widgets`](https://github.com/lgs1920/studio/commit/4714879df970df3d5d141d47626a3f8beb35541b)

- Recorded automatically from Git history.

## 2026-10-22 — [`docs: track Replay export duration regression`](https://github.com/lgs1920/studio/commit/1ae09b1b2773f4445d22ec4de5bad848a4369fe1)

- Recorded automatically from Git history.

## 2026-10-22 — [`fix: size and center substituted cursors`](https://github.com/lgs1920/studio/commit/a7b79b34442faeffe1da09375beea3a1738cf546)

- Recorded automatically from Git history.

## 2026-10-23 — [`feat: support FIT and TCX journey imports`](https://github.com/lgs1920/studio/commit/4ffbda845608874a2995eaa157e7aac3b9bc3743)

- Recorded automatically from Git history.

## 2026-10-23 — [`Merge pull request #550 from lgs1920/codex/388-fit-tcx-1.0.0`](https://github.com/lgs1920/studio/commit/f36d441ce4920c98bd97f712087370d7db500289)

- feat: support FIT and TCX journey imports

## 2026-10-22 — [`style: darken Fix Path area selection fill`](https://github.com/lgs1920/studio/commit/4f527bbcaaf3af14a1aec8d9122ab16c6ae4f53b)

- Recorded automatically from Git history.

## 2026-10-23 — [`style: improve map cursor visibility`](https://github.com/lgs1920/studio/commit/ff9ed23f66481796d42ee31fa53a3b6f45d48bdb)

- Recorded automatically from Git history.

## 2026-10-23 — [`style: align Replay guide menu typography`](https://github.com/lgs1920/studio/commit/823972ece4238702bcb234daabe1294461c11be2)

- Recorded automatically from Git history.

## 2026-10-23 — [`docs: add Fix Path follow-up requests`](https://github.com/lgs1920/studio/commit/3f88d57b53bb734f70be670d233c449745a7640a)

- Recorded automatically from Git history.

## 2026-10-23 — [`docs: standardize Web Awesome form layout rules`](https://github.com/lgs1920/studio/commit/4ac1a0dbe0a2ebaa7a17c51e5d1034b464f5f3e9)

- Recorded automatically from Git history.

## 2026-10-23 — [`feat: add Basic Replay trace sampling and caps`](https://github.com/lgs1920/studio/commit/b95c74cfec0ece7a83ef26d978f26ca89447929a)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: round styled journey track outlines`](https://github.com/lgs1920/studio/commit/7e2e4e0f76a93e4da01cd83425ad0e24ebf3179e)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: reduce Basic Replay sampling toolbar icon`](https://github.com/lgs1920/studio/commit/02885f24cecff2cb08df22fc96bc0f546ce00313)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: orient semicircular trace end caps`](https://github.com/lgs1920/studio/commit/dc380f2b3527bb25133425a4ec4e8b3a509a6b4e)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: narrow Basic Replay sampling selector`](https://github.com/lgs1920/studio/commit/58cb253eeff4cd47ec77fddcade307fceaacd064)

- Recorded automatically from Git history.

## 2026-10-23 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/a9e2358ed7e9391762eaa7cecbda88a7696ed96a)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: pause journey orbit during startup loading`](https://github.com/lgs1920/studio/commit/dc64d0116d48009e7255fedddff97697fc93a4e2)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: respect journey replay duration`](https://github.com/lgs1920/studio/commit/726932cc8012c4aa81ead119ec1a7a6f2a8f21f4)

- Recorded automatically from Git history.

## 2026-10-23 — [`docs: add FIT and TCX import samples`](https://github.com/lgs1920/studio/commit/7f39e6649c496a7906ab6673364301b64b63fead)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: scale replay camera tracking by duration`](https://github.com/lgs1920/studio/commit/7db5209ca7fe9df3e79b532ee4ae504868e71ce7)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: display journey times in local time zones`](https://github.com/lgs1920/studio/commit/fcdde625db85c31975bc49b5b9f56c574475b821)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: simplify elevation profile drawer axes`](https://github.com/lgs1920/studio/commit/3b72a66265c0c8de73683a8501bc78cf2a3f03f1)

- Recorded automatically from Git history.

## 2026-10-23 — [`style: remove default elevation profile frame`](https://github.com/lgs1920/studio/commit/9401c718fc6fc7d841a04b90e83381139a61eb40)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: support single-point Fix Path sections`](https://github.com/lgs1920/studio/commit/e387b41c869c9349a8dbadde4651e1bb286bb719)

- Recorded automatically from Git history.

## 2026-10-23 — [`style: refine replay video settings controls`](https://github.com/lgs1920/studio/commit/22e34122fd948c997bd5007c37dcd75169df8932)

- Recorded automatically from Git history.

## 2026-10-23 — [`fix: refine replay settings labels and spacing`](https://github.com/lgs1920/studio/commit/2f2b12ee84a47a8ccc3cd35487ec2b51c4b7f362)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: keep Cesium and Replay guide scaling consistent`](https://github.com/lgs1920/studio/commit/57305e45cc6e21e940467652356a3d5dad487f95)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: configure Basic Replay end focus`](https://github.com/lgs1920/studio/commit/9d4a714356fb2b68db57a3cc85ba93775f6a6ccc)

- Recorded automatically from Git history.

## 2026-10-24 — [`docs: track Fix Path handle alignment follow-up`](https://github.com/lgs1920/studio/commit/c854f24d7eda2cf5e2dce4465163aff629034d01)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: stabilize Basic Replay end-focus controls`](https://github.com/lgs1920/studio/commit/74c2a7f46966eba6264990612aeb2f5206315c03)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: add Basic Replay trace appearance controls`](https://github.com/lgs1920/studio/commit/36fbf4ca71f82ad24274e4a4c7d54dff309f59a4)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: honor Journey Basic Replay duration`](https://github.com/lgs1920/studio/commit/be04c82035dfa6cbb6b2f8a693588ef06a594c26)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: keep Replay Navigation moving between corrections`](https://github.com/lgs1920/studio/commit/444cb8a68fa129e7fa76834db33d5a48bb8375b4)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: set Basic Replay focus to one turn per five seconds`](https://github.com/lgs1920/studio/commit/730d746db5480e3789060290c00e7e146dc5472e)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: configure expanded Map POI display`](https://github.com/lgs1920/studio/commit/c2986de52418df5236505370bb5106281dcf91bf)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: preserve Replay marker sizing on high-DPI canvas`](https://github.com/lgs1920/studio/commit/65c03e13479b2c6ea0f892fb99444a53cdd5abc4)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: add practical POI categories`](https://github.com/lgs1920/studio/commit/f2c4194104da55615b313869c38592c421e5d44b)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: map imported POI categories`](https://github.com/lgs1920/studio/commit/ce708de9be03d4adfa9615b28183f5875e5ef1d8)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: configure POI display in Basic Replay`](https://github.com/lgs1920/studio/commit/4dda4534803382a939fea9707dfa695f36402495)

- Recorded automatically from Git history.

## 2026-10-24 — [`fix: ignore stale map point picks`](https://github.com/lgs1920/studio/commit/d5b93a958fc4ac45e8302368e9a6722c2009ab12)

- Recorded automatically from Git history.

## 2026-10-24 — [`style: refine Basic Replay video settings`](https://github.com/lgs1920/studio/commit/4a6979ccf76b0769a314d4bd0cb2fed293f7b431)

- Recorded automatically from Git history.

## 2026-10-24 — [`feat: reorganize POI drawer editing tabs`](https://github.com/lgs1920/studio/commit/64287395c923eb51fc1715bfbb1f89b65ebe925b)

- Recorded automatically from Git history.

## 2026-10-25 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/07ad700bab395b7a8150de774a09b4bbc7799e8a)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-10-25 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/3b2f9c856c25ceedc94811130babd60b7718573c)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: show Replay phase colors in monitor`](https://github.com/lgs1920/studio/commit/5ae570472448823e46b3203cb7eacf333a535262)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: respect POI animations with hide-all enabled`](https://github.com/lgs1920/studio/commit/d2e7170c1293e9f5fb55be563d8b4ce5dab13b43)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: preserve Replay POI visibility after animations`](https://github.com/lgs1920/studio/commit/cea9736a668f9815707600e558352d07557f8070)

- Recorded automatically from Git history.

## 2026-10-25 — [`feat: refine POI display and persist its defaults`](https://github.com/lgs1920/studio/commit/22b6f25480b1c2730b546deff96d7c262c7d5efb)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: anchor expanded POI leaders to coordinates`](https://github.com/lgs1920/studio/commit/42c8065dc4cfe209c367e63b4e5497a2da3a1376)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: correct expanded POI anchor vertical offset`](https://github.com/lgs1920/studio/commit/b56f3be68c837a42bf0003a5d63e34e054878687)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: update expanded POI width live`](https://github.com/lgs1920/studio/commit/0852c8294b3ff81269135ee3bf287f424c51bef2)

- Recorded automatically from Git history.

## 2026-10-25 — [`fix: clamp expanded POI width`](https://github.com/lgs1920/studio/commit/0b3a3b5226acdbda8193189f1f1bfa04b322e6f0)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: start POI move on shift drag`](https://github.com/lgs1920/studio/commit/a07c257f5170ba9241a2d1c5ab02b6ed5dd2f6fb)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: isolate modifier click sequences`](https://github.com/lgs1920/studio/commit/093108c4b3fb6a98702077131913d49fabe497f5)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: synchronize POI Replay presentation`](https://github.com/lgs1920/studio/commit/58bbac6af172181a7288084a2fed899f46dfa337)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: preserve replay video handoff during cleanup`](https://github.com/lgs1920/studio/commit/c0bc607255c34ac0f7993a6db15b987bd84d95b8)

- Recorded automatically from Git history.

## 2026-10-26 — [`chore: update baseline browser mapping`](https://github.com/lgs1920/studio/commit/a49def597f2d012ee4944b76057e10771f3be5f6)

- Recorded automatically from Git history.

## 2026-10-26 — [`docs: document Replay POI and export lifecycle`](https://github.com/lgs1920/studio/commit/03a08f724aac42caef847b6830b5a37573e46561)

- Recorded automatically from Git history.

## 2026-10-26 — [`docs: organize Replay and POI follow-ups`](https://github.com/lgs1920/studio/commit/b54dd5c14d06b7169319f38094066ad7f4e45c13)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: preview collapsed POIs on Shift hover`](https://github.com/lgs1920/studio/commit/bce963fa1fa1bad1f418f2fd489f3b9be6a1a39e)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: prevent Shift hover POI render loop`](https://github.com/lgs1920/studio/commit/f9cddc2746450b9d45b4a8f2f8c96e2a20225ab6)

- Recorded automatically from Git history.

## 2026-10-26 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/3a2bc456efa70d3cf790e82e2b3267c7e314e7d4)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: preserve POI previews while moving`](https://github.com/lgs1920/studio/commit/8bb20be935f02f15999c920700da9b10a287e047)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: inline SVG icons in POI move previews`](https://github.com/lgs1920/studio/commit/d332d2add3893b63115c3074201b1df519bec4bb)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: pass unrelated shift clicks to map tools`](https://github.com/lgs1920/studio/commit/c537f7b0d0a7225d4fa1320061c5a20d47eef36c)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: animate global POIs during Replay`](https://github.com/lgs1920/studio/commit/9799d63ef74c0d65a09091ef1009986fd7e4c1ee)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: persist Replay crop dimensions per Journey`](https://github.com/lgs1920/studio/commit/062f4175e7ae61ed5e7da104e04af338cb67ac51)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: synchronize SVG clapper animation and sound`](https://github.com/lgs1920/studio/commit/092348833b5921d3ab685fbaf01c07737fbaf309)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: preserve POI title altitude during Replay`](https://github.com/lgs1920/studio/commit/7baaf6e6acaa75ab8922d0fcb75f2866e3fa5ab7)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: include global POIs in startup worker batches`](https://github.com/lgs1920/studio/commit/9169da84ababea66535085d16567901d5b0dc407)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: confirm closing videos before download`](https://github.com/lgs1920/studio/commit/fea548858f52c58df1f00b5528c4cb44ece0da74)

- Recorded automatically from Git history.

## 2026-10-26 — [`fix: prioritize Fix Path shift selection over POI moves`](https://github.com/lgs1920/studio/commit/0bd00e24a8bf019445acafe663ce9ba52be619e5)

- Recorded automatically from Git history.

## 2026-10-27 — [`feat: add POI editor preview`](https://github.com/lgs1920/studio/commit/fa2a31265197305cd00fe8e5e8ed4a73fbfd54d6)

- Recorded automatically from Git history.

## 2026-10-27 — [`fix: preserve pill POI content width`](https://github.com/lgs1920/studio/commit/c6d84aacfedfd821f0221a8b307e97991f81bbdf)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: align POI controls with their headers`](https://github.com/lgs1920/studio/commit/b75320da31f822e0cba6fb173733bb3a531342f1)

- Recorded automatically from Git history.

## 2026-10-28 — [`feat: add POI and Replay color swap controls`](https://github.com/lgs1920/studio/commit/8e59c89671471202aa6e1dce9a388cf2e52af517)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: remove duplicate startup logo flash`](https://github.com/lgs1920/studio/commit/e016174e5cbc7b1fe73aacc435da44d71b64bb54)

- Recorded automatically from Git history.

## 2026-10-28 — [`feat: animate startup slogan during initialization`](https://github.com/lgs1920/studio/commit/300236d6176dd8598bde845d04d8b68c17221eac)

- Recorded automatically from Git history.

## 2026-10-28 — [`feat: unify POI creation and persist new entries`](https://github.com/lgs1920/studio/commit/526b28e28e0c94c94374d8b0b69581234112dce0)

- Recorded automatically from Git history.

## 2026-10-28 — [`feat: expand POI styling and preview controls`](https://github.com/lgs1920/studio/commit/4958c8a7281e166d525424e3663c80d095430ea4)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: keep POI shift drag compatible with Fix Path`](https://github.com/lgs1920/studio/commit/5696bc91011dd502f026f7b627ed5fb65b6f69be)

- Recorded automatically from Git history.

## 2026-10-28 — [`feat: time Replay playback around POIs`](https://github.com/lgs1920/studio/commit/57ecda2cef2725a7c7f8fb1aa95474e39c27cdf2)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: align POI filters and result list`](https://github.com/lgs1920/studio/commit/724aedfa31dfb87383f5adb4f172602c84b071d4)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: freeze Replay camera during POI crawl`](https://github.com/lgs1920/studio/commit/a8a377549389e935d1bc8987c55d0008413a0540)

- Recorded automatically from Git history.

## 2026-10-28 — [`docs: plan POI timing lanes in Replay timeline`](https://github.com/lgs1920/studio/commit/74fdd5c770dab93b55ed714c4c47118b9877fce6)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: confirm closing Replay video dialog`](https://github.com/lgs1920/studio/commit/11a9c07cf22654ab86018e53930729b9975e0d6e)

- Recorded automatically from Git history.

## 2026-10-28 — [`fix: filter POIs by journey environment`](https://github.com/lgs1920/studio/commit/25ea8d7acca15e6b75f79c04016a10b53146d2ef)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: align Replay POI timing`](https://github.com/lgs1920/studio/commit/46ba7112ebde333ae857c03db5426555b8120051)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: restore POI visibility after Replay`](https://github.com/lgs1920/studio/commit/0ed063227d60c003bc65332d069466e1d1ff8a28)

- Recorded automatically from Git history.

## 2026-10-29 — [`docs: propose synchronized Replay widget-layer export`](https://github.com/lgs1920/studio/commit/b36db4d7274783ea27161600bac46a66e9a50f49)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: align Replay camera guide controls and preview`](https://github.com/lgs1920/studio/commit/6cc0c6e6058022eb16814bf4403527eb842b12e6)

- Recorded automatically from Git history.

## 2026-10-29 — [`docs: clarify Replay camera guide ownership rules`](https://github.com/lgs1920/studio/commit/e1090b6802e07484c5fbe38871bf4cdf2438eac8)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: preserve POI visibility across Replay export`](https://github.com/lgs1920/studio/commit/4748c0f3c7cc0b2b4b44833e0a38cb0c9d5d22e2)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: gate Replay POI appearances by route proximity`](https://github.com/lgs1920/studio/commit/3a64064bf78fe1a991a2c4ef93b19ff4958036fa)

- Recorded automatically from Git history.

## 2026-10-29 — [`feat: add Replay preparation camera joystick`](https://github.com/lgs1920/studio/commit/06d4d5f9b6ebbb73d925319520e7cc7ddf70b44e)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: keep control widgets within board bounds`](https://github.com/lgs1920/studio/commit/2f8448599789cfdafee3e22951f6c68dabe9dcd2)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: align Replay preparation cone with the map plane`](https://github.com/lgs1920/studio/commit/5d12b303903823f5ae563bf91b5f4b98527a0230)

- Recorded automatically from Git history.

## 2026-10-29 — [`feat: add POI decoration styles and editor sections`](https://github.com/lgs1920/studio/commit/0d1bda54ccad518679c806f24d34120fa9ce696b)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: preserve POI borders and anchors during canvas capture`](https://github.com/lgs1920/studio/commit/db950866af62b1d7f0c43ce136b3f075ca5ad73f)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: refine reduced POI pins and drag shadows`](https://github.com/lgs1920/studio/commit/a40612ee77cba5e3b156797c8e5e76890a0b3edd)

- Recorded automatically from Git history.

## 2026-10-29 — [`style: adjust POI title-only spacing`](https://github.com/lgs1920/studio/commit/43e15b3698f9debcca891bd66edf1a337dde2795)

- Recorded automatically from Git history.

## 2026-10-29 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/527403d0ed6b6814d10dc530cb415c5c408387f8)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: align replay joystick with on-map theme`](https://github.com/lgs1920/studio/commit/419e00ed13db88a35753c6644d31184e51085d1f)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: theme crown around replay trackball`](https://github.com/lgs1920/studio/commit/1073c234bcab5fc35aa46bc0bc236ab05a901356)

- Recorded automatically from Git history.

## 2026-10-29 — [`fix: refine replay joystick on-map relief`](https://github.com/lgs1920/studio/commit/a18eb1bde2adb0caf2832895c0d43f4e85367c5d)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: refine replay camera joystick`](https://github.com/lgs1920/studio/commit/52c9a459e29e99fa163097aafb38d9d78ad24fa7)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: replace native UI titles with WaTooltip`](https://github.com/lgs1920/studio/commit/78484aa8c895cba8f7cedd6e18c4a071974e002d)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: hand off completed replay before scene cleanup`](https://github.com/lgs1920/studio/commit/9c13a2912f2d494df3a868292d4b3c35b922280f)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: wait for replay cleanup before camera restore`](https://github.com/lgs1920/studio/commit/ed431f356b965205af7d162d5ff49b6d37788a97)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: preserve replay media handoff on UI failure`](https://github.com/lgs1920/studio/commit/4adf0d9b8ebed0422c8dcfe3df6d1612181751c7)

- Recorded automatically from Git history.

## 2026-10-30 — [`feat: add configurable POI anchors and rotation`](https://github.com/lgs1920/studio/commit/e70e234192ec3b74fb0768a6b5bebf262efb6180)

- Recorded automatically from Git history.

## 2026-10-30 — [`feat: expand POI category catalog`](https://github.com/lgs1920/studio/commit/59f846806939757ee29e3b9a986683e599c6b5ba)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: align Replay POI animations and slowdown windows`](https://github.com/lgs1920/studio/commit/01f16798d89df662cacf30b2b3766c9c7ef555a9)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: refine Replay preparation joystick controls`](https://github.com/lgs1920/studio/commit/f979031af391e7f03f1a10d8f7765ce63b868b64)

- Recorded automatically from Git history.

## 2026-10-30 — [`fix: preserve geocoding dialog reopen requests`](https://github.com/lgs1920/studio/commit/b2e744893ca50ce3b223fee39d4f74e6e8ec0806)

- Recorded automatically from Git history.

## 2026-10-30 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/f81a7c56eeeff64a84bb05b4c583cb5a3637c911)

- Recorded automatically from Git history.

## 2026-10-30 — [`docs: add replay export performance and quality plans`](https://github.com/lgs1920/studio/commit/8f9df6c52cddc43fc6d780f04452a1a3bd32a9d7)

- Recorded automatically from Git history.

## 2026-10-31 — [`test: allow reviewed POI creation proxy`](https://github.com/lgs1920/studio/commit/8d2a59a45258f46cd27886ec22c7bc01246eca73)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: hold Replay endpoint POIs for one second`](https://github.com/lgs1920/studio/commit/f6d4afa4850d6a77e90e5c3061ccbafda2c5cc08)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: refresh expanded POI stick anchor`](https://github.com/lgs1920/studio/commit/420da5369c3368bfab6d36208f81bdb410d2af13)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: capture POI preview without map marker`](https://github.com/lgs1920/studio/commit/d0870e6dff600055bd2ab2d91c96d109362bf89f)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: stabilize Replay POI animation endpoints`](https://github.com/lgs1920/studio/commit/f94dcc0f16e233fe7c6aab2d4ad57dea16a065e2)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: refresh POI map overlays and interactions`](https://github.com/lgs1920/studio/commit/ce758951f0a8b526353af0cca1cfab3683b4ab71)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: capture POI editor background without hiding marker`](https://github.com/lgs1920/studio/commit/3629819f2035b34fd7d39d34e4854a2a1b41cfeb)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: improve POI mode switching`](https://github.com/lgs1920/studio/commit/6f8cbff958c6011bc6702fce1dd5376173b0830a)

- Recorded automatically from Git history.

## 2026-10-31 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b5d26d5033e3bd969e35bcdfc27fff44d0813563)

- Recorded automatically from Git history.

## 2026-10-31 — [`docs(replay): add Codex stabilization plan for 1.0.0`](https://github.com/lgs1920/studio/commit/8f6f253f56d7c73c0e059990fca3ae268535b1b3)

- Recorded automatically from Git history.

## 2026-11-01 — [`docs: add local database sync reliability proposal`](https://github.com/lgs1920/studio/commit/19ccfbaf18453b309f03e7a2783a94df2bf876cb)

- Recorded automatically from Git history.

## 2026-10-31 — [`perf(poi): reduce map capture and projection work`](https://github.com/lgs1920/studio/commit/c58cfaae74a6c4aa589105e5dffbda1715c7a83e)

- Recorded automatically from Git history.

## 2026-10-31 — [`perf(replay): cache POI entities and skip visibility writes`](https://github.com/lgs1920/studio/commit/034f0e58c2c9e1d106c83fceb38e621a0fb621c6)

- Recorded automatically from Git history.

## 2026-10-31 — [`docs(perf): document POI rendering optimization work`](https://github.com/lgs1920/studio/commit/835cf6d433a5abc01599f3c20e802729bba2d44b)

- Recorded automatically from Git history.

## 2026-10-31 — [`perf(replay): avoid duplicate POI candidate scans`](https://github.com/lgs1920/studio/commit/4fa611b36821fc38da8317d757e3cc957bc60d45)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix(replay): animate POIs at repeated route passages`](https://github.com/lgs1920/studio/commit/57338749cf999fb472dc64615f1d5a24f735a7d0)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix(replay): animate POIs at every route passage`](https://github.com/lgs1920/studio/commit/63f15f8595ff3211f19735c278d630e01510cb42)

- Recorded automatically from Git history.

## 2026-10-31 — [`feat: add label POI style`](https://github.com/lgs1920/studio/commit/9b30a7626383c963bbd4ba6df6a76ed20f980baa)

- Recorded automatically from Git history.

## 2026-10-31 — [`fix: preserve Label POI stick color`](https://github.com/lgs1920/studio/commit/d8771c9634fb1c76d2882b1d289f684e3daf4624)

- Recorded automatically from Git history.

## 2026-10-31 — [`perf(replay): index POI passage and presentation lookups`](https://github.com/lgs1920/studio/commit/7a1bb2f8c062f22220af8c665575d8b6da3e998c)

- Recorded automatically from Git history.

## 2026-10-31 — [`perf(poi): skip redundant Cesium updates`](https://github.com/lgs1920/studio/commit/f452e639e08112a22d05c2ec82a1a687142bc0d0)

- Recorded automatically from Git history.

## 2026-10-31 — [`docs(perf): update POI rendering optimization plan`](https://github.com/lgs1920/studio/commit/6e3d9a4902a998115507a6385abf1afc495ea268)

- Recorded automatically from Git history.

## 2026-11-01 — [`style: adjust POI border and stick widths`](https://github.com/lgs1920/studio/commit/8b60afcaf63956f8af6d8a58c3b36efd3050f316)

- Recorded automatically from Git history.

## 2026-11-01 — [`perf(poi): add update diagnostics`](https://github.com/lgs1920/studio/commit/04cf2dadc864441b089965d7d531174f30ffb026)

- Recorded automatically from Git history.

## 2026-11-01 — [`perf(poi): scope Replay membership subscriptions`](https://github.com/lgs1920/studio/commit/948cb1aa30aa83fbe75d0b384940e1cdb5e64286)

- Recorded automatically from Git history.

## 2026-11-01 — [`perf(replay): cache stop-clip POI visibility candidates`](https://github.com/lgs1920/studio/commit/d9a29bee62927b88c1b5ca390ff8ac02884af046)

- Recorded automatically from Git history.

## 2026-11-01 — [`docs(perf): record POI optimization updates`](https://github.com/lgs1920/studio/commit/d04beb3141f996ef6eb06c9a357b3d65cbe0ee28)

- Recorded automatically from Git history.

## 2026-11-01 — [`refactor: migrate Replay compression to Quality API`](https://github.com/lgs1920/studio/commit/6d72114178a86a2f3dcc426892eb70365021f324)

- Recorded automatically from Git history.

## 2026-11-01 — [`refactor: schedule POI map capture surfaces`](https://github.com/lgs1920/studio/commit/3c6e145a9de10ef4109a1ce178a942396116a3dd)

- Recorded automatically from Git history.

## 2026-11-01 — [`style: sort POI styles and thicken Side accent`](https://github.com/lgs1920/studio/commit/85267fabf27e05a19fa8d6b30c6b35e6ea5b3f3a)

- Recorded automatically from Git history.

## 2026-11-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/d08d65f68a783021598cefaed7b0ed125a9bb7b5)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: render POI side accent at 10px`](https://github.com/lgs1920/studio/commit/87009e28d25ca410447db5f7b0f3a998c0b5085a)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: yield POI captures between background renders`](https://github.com/lgs1920/studio/commit/01331ba60b7f9e9d68820eb608378034e06bf58b)

- Recorded automatically from Git history.

## 2026-11-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/df26f218c6deca8ebdf33698f5d57ee0f977ed90)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: persist Replay timeline clip changes`](https://github.com/lgs1920/studio/commit/1de059aa7c26bf9422a6a377f7db70ca481f7d95)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: stabilize Replay camera joystick drag`](https://github.com/lgs1920/studio/commit/cb5eea236e3ec336d8ea49586a59c602595dc75f)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: cover live Replay POI updates`](https://github.com/lgs1920/studio/commit/4b46a0a54f76a3b8a3c071c45cfff8c2d967ab3d)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: open Replay preview during scene restore`](https://github.com/lgs1920/studio/commit/f61e8f01668cddf03a821e750859c40b4c4fe922)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: match POI side accent styling`](https://github.com/lgs1920/studio/commit/5962e7198c89c55c163b9b0a906318a33e46152e)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: assert journey visibility handback`](https://github.com/lgs1920/studio/commit/e54b1fd2fa78a954312f1bf112edebbfe08f9cfb)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: align Replay visibility coverage`](https://github.com/lgs1920/studio/commit/c7427296404bbb3238ec34cbd13c6c01676f1083)

- Recorded automatically from Git history.

## 2026-11-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/e5c84afc6cad3cf0cbbb89526a6ddb60c6349873)

- Recorded automatically from Git history.

## 2026-11-01 — [`docs(fix-path): add Codex performance and reliability improvement plan`](https://github.com/lgs1920/studio/commit/516c025e5f83a81e8405fc9ee6791df3ff708474)

- Recorded automatically from Git history.

## 2026-11-01 — [`docs(fix-path): correct Codex plan reference paths`](https://github.com/lgs1920/studio/commit/f92420b50109a0ccc688d5f5f48a222d0e3b4c63)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: pace map POI startup rendering`](https://github.com/lgs1920/studio/commit/ba2d5fea574b8d2b41fdb0b3ae3c0b8b13c77b53)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: align Replay lifecycle and camera behavior`](https://github.com/lgs1920/studio/commit/4902306ecd034da1482ff2c8f1b18efe96799462)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: align UI fixtures with Web Awesome components`](https://github.com/lgs1920/studio/commit/7c7615f59315d841386db9a74558e7073c808e7b)

- Recorded automatically from Git history.

## 2026-11-01 — [`docs: record POI and Fix Path follow-ups`](https://github.com/lgs1920/studio/commit/594fd2034d33cde515d238ef0905f095de11ccbb)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: resolve UI CI test failures`](https://github.com/lgs1920/studio/commit/5cf59f1be344a6fb00654df286dc9be18e11da3a)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: hide POIs occluded by terrain`](https://github.com/lgs1920/studio/commit/6ba853817c063933aa14502490a2f62532cde702)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: anchor temporary POI placeholders by tip`](https://github.com/lgs1920/studio/commit/e082f0a017ec4b4cee15ed4f6e517778354ace8b)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: share POI editor tabs across panels`](https://github.com/lgs1920/studio/commit/8222a54b511f8fc6f5fa8297175a3563e9d9a1ae)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: set POI rotation increments to five degrees`](https://github.com/lgs1920/studio/commit/a4beb851be759812c0bffaf527c357abe968d550)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: improve POI decoration controls`](https://github.com/lgs1920/studio/commit/6425bcadd0a2c5b45776165fd7cb60baae70181c)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: align POI preview and billboard rendering`](https://github.com/lgs1920/studio/commit/57d42fd5c9eb63d9f7887234e62d942bf9cc8323)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: size POI rotation reset control`](https://github.com/lgs1920/studio/commit/6122a61f07da001b2d524e43a1955f04ef7a3774)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: keep POI editor tabs synchronized`](https://github.com/lgs1920/studio/commit/ddc3d86b7c60043076c6b67d56b2133cd5aa6d00)

- Recorded automatically from Git history.

## 2026-11-01 — [`feat: customize POI colors and borders`](https://github.com/lgs1920/studio/commit/1e88b8760023207aa821ec9b94e9b3c49a5ac2c2)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: align compact POI pin anchors`](https://github.com/lgs1920/studio/commit/578b3fdf3843b8dd9cf15571458db52bb800d283)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: preserve POI markers during updates`](https://github.com/lgs1920/studio/commit/3e3cfeab554483a7ca18b853ba371badf229ad53)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: capture POI preview without its marker`](https://github.com/lgs1920/studio/commit/71ab0e3ef7644be4175682a3d551d5a3dc0d0937)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: resolve POI double-clicks from current state`](https://github.com/lgs1920/studio/commit/1c09ea252a84f878a544a9e10f27b8e7e5bb67b4)

- Recorded automatically from Git history.

## 2026-11-01 — [`chore: remove POI performance diagnostics`](https://github.com/lgs1920/studio/commit/a60a9bd247505bb841d21b71f9dee32805d030c5)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: handle global POI interactions safely`](https://github.com/lgs1920/studio/commit/7d27b9167ebd9b547760581ccc13115fae1426d2)

- Recorded automatically from Git history.

## 2026-11-01 — [`test: assert captured POI preview background`](https://github.com/lgs1920/studio/commit/fa1a24f25c40c798af9c774b8db7bd7467b53d2a)

- Recorded automatically from Git history.

## 2026-11-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/094ce6323562577117e38913be10f778cc03ab09)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: respect units for POI altitude`](https://github.com/lgs1920/studio/commit/7f81d8ea6f0fea8c77d8b48369fbae50ff36795e)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: preserve POI selection on context menu`](https://github.com/lgs1920/studio/commit/a5e67eaaae367926376904888a5586757378da46)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: keep POI marker visible during move`](https://github.com/lgs1920/studio/commit/56821dcc0346850a5cb07329c4c2e1989359ce72)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: focus newly created POI from map menu`](https://github.com/lgs1920/studio/commit/b8ac4a5021a6ea6948133eac0f35dbb534d6c30e)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: prevent POI title text clipping`](https://github.com/lgs1920/studio/commit/ca8e350a6edf87509f673db10db83fc03931569a)

- Recorded automatically from Git history.

## 2026-11-01 — [`fix: keep POI capture updates responsive`](https://github.com/lgs1920/studio/commit/f1de73f1e7eb36f732f16f90927e65c69a9a17d1)

- Recorded automatically from Git history.

## 2026-11-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/2f183cde59ee054b8b375979cf4492e18acfa6a3)

- Recorded automatically from Git history.

## 2026-11-02 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/f29d9943198a76c97e56de3b9a978eabd21de466)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-11-02 — [`fix: keep POI title altitude together`](https://github.com/lgs1920/studio/commit/2f4ff1f79ede95465b3f2f04d3577b161386956d)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: align POI visibility and UI test contracts`](https://github.com/lgs1920/studio/commit/3d6da42a4214816e55c67cfbd32cd724d7325d91)

- Recorded automatically from Git history.

## 2026-11-02 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/171527177b4bb15a2653e9b78b7539151e2981b8)

- Recorded automatically from Git history.

## 2026-11-02 — [`perf: add shared Cesium scene render scheduler`](https://github.com/lgs1920/studio/commit/0be1d28ef70503a2f6e43314fd5cbb3173212c10)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: request Cesium renders after POI mutations`](https://github.com/lgs1920/studio/commit/91495c428ce723f52f22d675620a00709a5da623)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: request renders after track updates`](https://github.com/lgs1920/studio/commit/c166b2322b9642562617cd90d4b70e4a94830227)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: align POI leaders with rendered outlines`](https://github.com/lgs1920/studio/commit/0c34227049f403279bcfc7e5be388f018497689e)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: correct Fix Path marker projection and layout`](https://github.com/lgs1920/studio/commit/46e4d7b91a4892e6a25c919b0c92857bd7af860b)

- Recorded automatically from Git history.

## 2026-11-02 — [`test: harden browser WebGL preflight`](https://github.com/lgs1920/studio/commit/c0db7324e76396dd1a371d6b2b215c71dd1e0ebb)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: align widget controls with widget host`](https://github.com/lgs1920/studio/commit/ec9fa5b1b158f6932351686136392cbea810a7e9)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: support Shift-drag across widget content`](https://github.com/lgs1920/studio/commit/cae6dbb7e93c1904a5e77f0e140c6dc6cdd9fc23)

- Recorded automatically from Git history.

## 2026-11-02 — [`style: refresh welcome splash branding`](https://github.com/lgs1920/studio/commit/cd65e1fe48ab82015598c8589e71e2c2e53bf3ab)

- Recorded automatically from Git history.

## 2026-11-02 — [`fix: format POI coordinates independently of unit settings`](https://github.com/lgs1920/studio/commit/dabbef553b203ef8a9bee0f6adc2f407f8260938)

- Recorded automatically from Git history.

## 2026-11-02 — [`feat: show journey and POI startup readiness`](https://github.com/lgs1920/studio/commit/7415f1087883cdbb0bb1c9f94327a3b06d2196b6)

- Recorded automatically from Git history.

## 2026-11-02 — [`style: improve toast content spacing`](https://github.com/lgs1920/studio/commit/977008e84b7a47997f889dc339438f6f49f58444)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: render Cesium viewer at double resolution`](https://github.com/lgs1920/studio/commit/7c840149b37972bc5ce569604706149ccf02b9bf)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: update journey loading toast message`](https://github.com/lgs1920/studio/commit/4cb7ae88798f82da03099fab336c0255bffdd720)

- Recorded automatically from Git history.

## 2026-11-03 — [`feat: add Basic Replay drawer and trace modes`](https://github.com/lgs1920/studio/commit/ad0a3b39e8c0d826361b28a5b769517ac2402914)

- Recorded automatically from Git history.

## 2026-11-03 — [`docs: require UI catalog usage`](https://github.com/lgs1920/studio/commit/3587557dd8686b294e694735f14a152c7733e84b)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: separate Replay recording cancel and exit`](https://github.com/lgs1920/studio/commit/eeeb1356807a7c47bf7edcfedc39e7aa2e1cdb4a)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: improve POI color swatches`](https://github.com/lgs1920/studio/commit/ce154ea5744c43cd9894ee6d36c8824ff3fe2155)

- Recorded automatically from Git history.

## 2026-11-03 — [`feat: set POI creation defaults`](https://github.com/lgs1920/studio/commit/864265c7929780cc3ab231c1cfdc1aed87dd2fb4)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: apply Basic Replay POI start visibility`](https://github.com/lgs1920/studio/commit/dac95da70be23ebaf0de7ce9f942a0d2842b5002)

- Recorded automatically from Git history.

## 2026-11-03 — [`style: refine Basic Replay settings drawer`](https://github.com/lgs1920/studio/commit/6592d4059bd34ed7f81ca6be35cce394c684152d)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: clarify journey selector options`](https://github.com/lgs1920/studio/commit/06f2b904628f4d49adbef76a1353d862ae362377)

- Recorded automatically from Git history.

## 2026-11-03 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/43ce09569798ec51a4b88c6f896f84f86b5bb7d2)

- Recorded automatically from Git history.

## 2026-11-03 — [`feat: preserve POI display settings in journey exports`](https://github.com/lgs1920/studio/commit/00696bc8eba17417d810c49d67436f8be7d9d548)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: keep newly created POIs editable`](https://github.com/lgs1920/studio/commit/13d8eec01d48268c751a3bcffbc3366ee9966532)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: refresh and bind newly created POIs`](https://github.com/lgs1920/studio/commit/bb3ca0394c007cb097681a8acd55c666701daac7)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: allow editing Compass placement in Basic Replay`](https://github.com/lgs1920/studio/commit/2e5f6fccd0f85cf1bf0d49b122d8c895b8e38bdc)

- Recorded automatically from Git history.

## 2026-11-03 — [`test: repair Replay and video integration fixtures`](https://github.com/lgs1920/studio/commit/e6008c0fe3bd53a8431ffc0268b4c96c345cb298)

- Recorded automatically from Git history.

## 2026-11-03 — [`chore: update Replay and widget follow-up notes`](https://github.com/lgs1920/studio/commit/ce118a98c196d299154004c8ab044de39e36602a)

- Recorded automatically from Git history.

## 2026-11-03 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/314491cde789af4c890d6b3e44417024c231a757)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: follow Replay camera focus with compass`](https://github.com/lgs1920/studio/commit/28e1e3f0d34efb8dc36bd3a2aeee4638a2f88302)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: respect Replay widget capabilities in editor`](https://github.com/lgs1920/studio/commit/8bf0dcc37d706692a7c684c7dfa876884b572650)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: use live camera heading in Compass`](https://github.com/lgs1920/studio/commit/8218cc8822b34010b49bd5ba8a40d1b1366be85c)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: apply Replay POI visibility consistently`](https://github.com/lgs1920/studio/commit/7368763348d085c8b3c907c1a5551d697b5a6777)

- Recorded automatically from Git history.

## 2026-11-03 — [`fix: guard POI journey index lookup`](https://github.com/lgs1920/studio/commit/bcee186477a0e3b707b57ecb6f02c497f10e681c)

- Recorded automatically from Git history.

## 2026-11-03 — [`test: align POI suites with the unit runner`](https://github.com/lgs1920/studio/commit/91f3bc0b0be3ea05b9235271feff9e1971a18a21)

- Recorded automatically from Git history.

## 2026-11-03 — [`docs: update Replay and download backlog`](https://github.com/lgs1920/studio/commit/bf403e9bd7f30f4f0e2911ea7c91b18bc1d31760)

- Recorded automatically from Git history.

## 2026-11-04 — [`feat: filter global POIs in Basic Replay`](https://github.com/lgs1920/studio/commit/7c175f18107567e500645ef5211cfa4505c0b0c0)

- Recorded automatically from Git history.

## 2026-11-04 — [`fix: offer editing nearby POIs from duplicate toast`](https://github.com/lgs1920/studio/commit/e72946f4657016e78a1a4a9ec2059f3ebc40eaa3)

- Recorded automatically from Git history.

## 2026-11-04 — [`fix: handle hex colors in RGB to RGBA conversion`](https://github.com/lgs1920/studio/commit/ce88db2b6019e8140fe2aaa0413ce997cd7a1819)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: improve Basic Replay profile rendering`](https://github.com/lgs1920/studio/commit/187ea897ec191991f20d84d294de3b0794f5fb6f)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: stabilize journey POI visibility during replay`](https://github.com/lgs1920/studio/commit/9f70cc274050bf1ea6b5d768533a50859a0bd566)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: retain profile colors after replay`](https://github.com/lgs1920/studio/commit/4b2c0ec202b5d7dabe424254cdc87f7983de7167)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: publish Replay focus camera poses`](https://github.com/lgs1920/studio/commit/dcf404d425d60702944600f9af33090f09e03d31)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: keep compass synchronized during Replay export`](https://github.com/lgs1920/studio/commit/bab82cfc35e7614215a860395ef7a1a85b335e88)

- Recorded automatically from Git history.

## 2026-11-05 — [`test: cover Replay focus compass rotation`](https://github.com/lgs1920/studio/commit/037c99e647b332318b65c5173fb897978d8bcbc8)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: include profile in Basic Replay video`](https://github.com/lgs1920/studio/commit/8b69bebc495debe05b4feee46992f60348effdac)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: manage global POIs from Basic Replay settings`](https://github.com/lgs1920/studio/commit/bf7ecf40fc29e550d9159003f93835dfbf7c392b)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: clarify replay camera angle relative to route`](https://github.com/lgs1920/studio/commit/bffbd0a78432c780ebe6f13513c5ad08ca91a05d)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: guard tab closure until media downloads`](https://github.com/lgs1920/studio/commit/5270e04df50f064f2d0a27bf86644b361bc1ba20)

- Recorded automatically from Git history.

## 2026-11-05 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/fbd7022f1fc6578a207290c00dc52cc8e8823658)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: improve POI presentation tools`](https://github.com/lgs1920/studio/commit/0c0c61424739b2151a0135e602175a3afe108c17)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: organize Basic Replay settings`](https://github.com/lgs1920/studio/commit/29ebd8a2872eabfdd638caaed11f97621481e398)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: add crop-zone widget loading overlay`](https://github.com/lgs1920/studio/commit/9a6d87ca005c4c4e8267b83af9e1cfe883fc08d2)

- Recorded automatically from Git history.

## 2026-11-05 — [`test: remove Replay focus compass integration test`](https://github.com/lgs1920/studio/commit/540018ca9c49f4c58c6c650106ec4341b6b84fba)

- Recorded automatically from Git history.

## 2026-11-05 — [`docs: track accented character display issue`](https://github.com/lgs1920/studio/commit/6ab7c44ebd86e18b194f7e4eb6310fb70bf36fd7)

- Recorded automatically from Git history.

## 2026-11-05 — [`docs: track Replay stop issue with expanded POI`](https://github.com/lgs1920/studio/commit/1dc2abf008e7513f628d5284bbf68f7d78dbc405)

- Recorded automatically from Git history.

## 2026-11-05 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/c7801030ad8e432e177e125ee6c2b107dfda8310)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: preserve Unicode video filenames`](https://github.com/lgs1920/studio/commit/ef9373fb567c07685b484b247d807b7543670828)

- Recorded automatically from Git history.

## 2026-11-05 — [`feat: roll startup initialization messages`](https://github.com/lgs1920/studio/commit/60e0175a49de07b3cdd7e31766eda84c35caa634)

- Recorded automatically from Git history.

## 2026-11-05 — [`style: slow Replay widget name roller`](https://github.com/lgs1920/studio/commit/b8dbc6225a5e33fda4f0999571242f4341edc80e)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: improve SnapDOM Record capture quality`](https://github.com/lgs1920/studio/commit/d847c69f903cb4decc3c403e67b148ef59a84348)

- Recorded automatically from Git history.

## 2026-11-05 — [`fix: keep terrain occlusion during Replay`](https://github.com/lgs1920/studio/commit/b79c7ac3c37dabdfcf6adc85f34d9903bcb6a7c8)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: read live display DPR for Record`](https://github.com/lgs1920/studio/commit/370065203442352e21fbff764381fb3bbd4a402b)

- Recorded automatically from Git history.

## 2026-11-06 — [`chore: remove unused Babel module resolver`](https://github.com/lgs1920/studio/commit/8cf8a26ffde4cb69cb2120b46c465f50c7be6235)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: avoid SnapDOM recapture on Record start`](https://github.com/lgs1920/studio/commit/e55f47f8ce402b8b8c4dbabde7816dd8feda4b15)

- Recorded automatically from Git history.

## 2026-11-06 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/553852f28bc27c289c15d6778f4097b8095937c4)

- Signed-off-by: chdenat <christian.denat@orange.fr>

## 2026-11-06 — [`fix: avoid compass capture timeout during Replay`](https://github.com/lgs1920/studio/commit/3eac8d3f7e8246e6a2ec4f9e1b3bb9218ec0ee4e)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: align POI slowdown with terrain visibility`](https://github.com/lgs1920/studio/commit/cc82eb4f89d74e26634b8fcd9b0c6c4080315527)

- Recorded automatically from Git history.

## 2026-11-06 — [`chore: remove tracked IDE settings`](https://github.com/lgs1920/studio/commit/55d9c1214572d30e174e4e8174777c82498ffd03)

- Recorded automatically from Git history.

## 2026-11-06 — [`docs: track pending Replay and SnapDOM validation`](https://github.com/lgs1920/studio/commit/20a121176280c1318ba6ee96488a32197671b27c)

- Recorded automatically from Git history.

## 2026-11-06 — [`chore: add root development entrypoint`](https://github.com/lgs1920/studio/commit/3d47d2c167e0a05205751b0997e4a20ce5d4ef4f)

- Recorded automatically from Git history.

## 2026-11-06 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/6e6804d11a56575dec72d44cfa7607486d2292a4)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: mask duplicate POI entities behind terrain`](https://github.com/lgs1920/studio/commit/19211cb3a71afe7f163775a0f51e1ded6eec5960)

- Recorded automatically from Git history.

## 2026-11-06 — [`docs: refactor main README`](https://github.com/lgs1920/studio/commit/076f44a65b28b8b6e929642b10d9697f92652913)

- Recorded automatically from Git history.

## 2026-11-06 — [`feat: add privacy-first tile caching`](https://github.com/lgs1920/studio/commit/26f4fc7ae5586e51d61c68259c56fadf9cf084c8)

- Recorded automatically from Git history.

## 2026-11-06 — [`test: repair integration test fixtures and assertions`](https://github.com/lgs1920/studio/commit/ff7aa437456f8095bf671e201e3ed2af2db826c2)

- Recorded automatically from Git history.

## 2026-11-06 — [`docs: update 1.0.0 changelog`](https://github.com/lgs1920/studio/commit/100093a3b8101d64cb9dc5f1f47fdc3815fddc21)

- Recorded automatically from Git history.

## 2026-11-06 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/c59dc4677a992bbaa96166c50a03e6cff1407682)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: keep visible POIs eligible for Replay slowdown`](https://github.com/lgs1920/studio/commit/35a4c7312d9159a54523b97d4909ccee3fb447bb)

- Recorded automatically from Git history.

## 2026-11-06 — [`fix: configure native Chrome DevTools CLI for WebGL preflight`](https://github.com/lgs1920/studio/commit/69e70836333d30eda8bd39e7c4b4a44e127737e6)

- Recorded automatically from Git history.

## 2026-11-07 — [`style: slow splash crossfade to two seconds`](https://github.com/lgs1920/studio/commit/f6088838f023ec6c0d9ac294ca149d95f64801d6)

- Recorded automatically from Git history.

## 2026-11-07 — [`feat: decouple geocoding search from POI creation`](https://github.com/lgs1920/studio/commit/190d15a6900425bc490cff390c9c78b7be86f9f2)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix: compose widgets in Native HQ video exports`](https://github.com/lgs1920/studio/commit/bfce59d220f4eaf9a2fbf0bc99ef2f410b4ddbda)

- Recorded automatically from Git history.

## 2026-11-07 — [`feat: add Native HQ Replay video export`](https://github.com/lgs1920/studio/commit/34d9fe01ae1e763946d800699747b95132a85e62)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix: improve POI and geocoding toast layouts`](https://github.com/lgs1920/studio/commit/5eb1ef181d11af7d9daae28a5fd61264437d0ab6)

- Recorded automatically from Git history.

## 2026-11-07 — [`test: register POI and geocoding proxy owners`](https://github.com/lgs1920/studio/commit/d2e0c055836f4a0d1f20871f930c8bdbcf93b8fd)

- Recorded automatically from Git history.

## 2026-11-07 — [`Merge remote-tracking branch 'origin/feature/cesium-native-hq-video-capture' into feature/cesium-native-hq-video-capture`](https://github.com/lgs1920/studio/commit/a18244deb0eb07670a9debcfaa5216d35075e371)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix(replay): project crop in CSS viewport coordinates`](https://github.com/lgs1920/studio/commit/1774bd9a7f26f4c779922c257313409eaef5d737)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix(replay): reject strict frames after tile failures`](https://github.com/lgs1920/studio/commit/cb6e1600afa6e87eba747c6dd8402720a9d1e353)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix(replay): stop Native HQ export on context loss`](https://github.com/lgs1920/studio/commit/182b55fe1f31a1616903710cb1b9b3ddab9b4f61)

- Recorded automatically from Git history.

## 2026-11-07 — [`feat(replay): add export controls to Basic Replay`](https://github.com/lgs1920/studio/commit/04d525656c8fc4a50e935236c842cb0249af39f8)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix: bundle and detect project Chrome DevTools CLI`](https://github.com/lgs1920/studio/commit/0807e764a6cc7a2b619b9ca6db6571bf6c4bdc77)

- Recorded automatically from Git history.

## 2026-11-07 — [`feat(replay): refine basic replay settings`](https://github.com/lgs1920/studio/commit/aa25d0a3b73807c81215acc4abed519f767c783d)

- Recorded automatically from Git history.

## 2026-11-07 — [`Chore: update dependencies`](https://github.com/lgs1920/studio/commit/1afa41ba4ce71713076ba98abeee6901c0040f72)

- Recorded automatically from Git history.

## 2026-11-07 — [`Merge remote-tracking branch 'origin/feature/cesium-native-hq-video-capture' into feature/cesium-native-hq-video-capture`](https://github.com/lgs1920/studio/commit/8d1f1f7a5183ce9f54d7355cae0f83799a987385)

- Recorded automatically from Git history.

## 2026-11-07 — [`feat(replay): refine basic render settings`](https://github.com/lgs1920/studio/commit/1ca0df1debbb4183063d3c17baea09241410d817)

- Recorded automatically from Git history.

## 2026-11-07 — [`test(replay): add Native HQ browser export matrix`](https://github.com/lgs1920/studio/commit/8d14151098e7b552eb89306d13b1d3c176ec9d73)

- Recorded automatically from Git history.

## 2026-11-07 — [`docs(replay): refresh replay follow-up list`](https://github.com/lgs1920/studio/commit/6b3cba7b2164b7847f961d5f760f924513977083)

- Recorded automatically from Git history.

## 2026-11-07 — [`Merge remote-tracking branch 'origin/feature/cesium-native-hq-video-capture' into feature/cesium-native-hq-video-capture`](https://github.com/lgs1920/studio/commit/bdac360fcaf0347cfcf40d8545feba5e245b7eb0)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix(replay): align Basic Replay drawer controls`](https://github.com/lgs1920/studio/commit/1475d667ed5034ffb490ee95aeb41f5b39590648)

- Recorded automatically from Git history.

## 2026-11-07 — [`fix(replay): hide automatic resolution hints`](https://github.com/lgs1920/studio/commit/059fa003f8ce541e772d2029f83991ea450cf4dd)

- Recorded automatically from Git history.

## 2026-11-07 — [`docs: specify automatic POI slowdown visualization for Basic and Expert (#564)`](https://github.com/lgs1920/studio/commit/3f1071e6927fae0884ed684e2f93c31bf00bcd81)

- * docs: specify automatic POI slowdown timeline for Basic and Expert
- * docs: update commit history
- ---------
- Co-authored-by: github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>

## 2026-11-07 — [`Merge branch '1.0.0' into feature/cesium-native-hq-video-capture`](https://github.com/lgs1920/studio/commit/c8d533333bdd79a2fbfd9b6f912511a662cef2b3)

- Recorded automatically from Git history.

## 2026-11-07 — [`Merge pull request #565 from lgs1920/feature/cesium-native-hq-video-capture`](https://github.com/lgs1920/studio/commit/3136dd0bb37b745268c1a2b3a205cd5c78c14ace)

- feat(replay): deliver Native HQ video export for Basic Replay

## 2026-11-08 — [`Chore: update dependencies`](https://github.com/lgs1920/studio/commit/5326c598e87de65fb88c4dda1be9e5debb211fa3)

- Recorded automatically from Git history.

## 2026-11-10 — [`feat(geocoding): use Photon for search and reverse geocoding`](https://github.com/lgs1920/studio/commit/733c25b18e6f8abdb8b8702b1e226e9478b9f65f)

- Recorded automatically from Git history.

## 2026-11-10 — [`Merge branch 'feature/nominatim-to-photon' into 1.0.0`](https://github.com/lgs1920/studio/commit/ad5c9dc3c3fef738830fba9c5ca955f585055752)

- Recorded automatically from Git history.

## 2026-11-08 — [`fix(replay): isolate Native HQ scene reconstruction`](https://github.com/lgs1920/studio/commit/6d944ab3808d48e30ef9a9a3bb9f552cfa369d58)

- Recorded automatically from Git history.

## 2026-11-08 — [`fix(replay): allow exports with failed imagery tiles`](https://github.com/lgs1920/studio/commit/6cc311799151dfd2f32fe1ac7c9fe05a9f25961e)

- Recorded automatically from Git history.

## 2026-11-08 — [`fix(replay): preserve Native HQ output profiles`](https://github.com/lgs1920/studio/commit/64b1e50f3b798e30f6223428759212145820f85f)

- Recorded automatically from Git history.

## 2026-11-08 — [`feat(ui): add copy action to error toasts`](https://github.com/lgs1920/studio/commit/68292fc5c9c8c4e8304f3442d610d3254b835251)

- Recorded automatically from Git history.

## 2026-11-08 — [`docs(replay): document Native HQ scene reconstruction`](https://github.com/lgs1920/studio/commit/34129caa206d0761d728739a03694ec47f2129e6)

- Recorded automatically from Git history.

## 2026-11-08 — [`fix(replay): handle pending WMTS imagery in Strict readiness`](https://github.com/lgs1920/studio/commit/ec0325193b46c7f3adcd715eff5e275b12ca0544)

- Recorded automatically from Git history.

## 2026-11-09 — [`feat(poi): add POI categories and icons`](https://github.com/lgs1920/studio/commit/f435dce927d718035814188e816ff2db7948778b)

- Recorded automatically from Git history.

## 2026-11-10 — [`fix(cache): skip invalid cartographic entries`](https://github.com/lgs1920/studio/commit/a361cfb80bffcf8a002d5f9a2b461426c33b50d5)

- Recorded automatically from Git history.

## 2026-11-11 — [`Chore: update dependencies`](https://github.com/lgs1920/studio/commit/a05ec34df77c00e9b439d18d7ef7953ba4023c97)

- Recorded automatically from Git history.

## 2026-11-11 — [`fix(replay): preserve Native HQ frame composition`](https://github.com/lgs1920/studio/commit/28ea8f1d0e4b96f651676fed66912cad4b3eaa84)

- Recorded automatically from Git history.

## 2026-11-11 — [`fix(app): keep startup errors visible`](https://github.com/lgs1920/studio/commit/8d413fc69219ba16aa70403c5862377a58c7ef3c)

- Recorded automatically from Git history.

## 2026-11-11 — [`feat(video): tag exports with resolution metadata`](https://github.com/lgs1920/studio/commit/c11a80d6d6ed3f8e6bf35c461a7c4498607f2bcd)

- Recorded automatically from Git history.

## 2026-11-11 — [`fix(replay): prewarm tiles along export timeline`](https://github.com/lgs1920/studio/commit/c8efa04184adda27453f348e7b0022631c6a6bbb)

- Recorded automatically from Git history.

## 2026-11-11 — [`test(data): cover POI clipboard proxy contract`](https://github.com/lgs1920/studio/commit/20e69927b84b61ec99900a3cc25ff8185c465264)

- Recorded automatically from Git history.

## 2026-11-11 — [`test(replay): cover rolling tile prewarming`](https://github.com/lgs1920/studio/commit/6bb90307d4fc561aaef9b47f3ac6da9413280313)

- Recorded automatically from Git history.

## 2026-11-11 — [`docs(replay): track Native HQ POI validation`](https://github.com/lgs1920/studio/commit/f9d54387441d5963a26d98fef515d3a4677306ff)

- Recorded automatically from Git history.

## 2026-11-11 — [`fix(replay): start Native HQ tile loading before first frame`](https://github.com/lgs1920/studio/commit/351027f6a5cc59bb7cacfe6915d21add356477d7)

- Recorded automatically from Git history.

## 2026-11-11 — [`Merge branch 'fix/native-hq-studio-scene' into 1.0.0`](https://github.com/lgs1920/studio/commit/41c0c1a6e62bf08ffb2b66b3154bce00d761c227)

- Recorded automatically from Git history.

## 2026-11-11 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/92dbce8e580cb8da6a43ecd5d92cafc37a7d4990)

- Recorded automatically from Git history.

## 2026-11-11 — [`Replace Nominatim settings with Photon`](https://github.com/lgs1920/studio/commit/e58f977ca0f02288d8865b1b22bb0ad721dbe7fb)

- Recorded automatically from Git history.

## 2026-11-11 — [`Credit Photon and OpenStreetMap for geocoding`](https://github.com/lgs1920/studio/commit/34d31da73026ff34d86350d40662aa804ef7f7ca)

- Recorded automatically from Git history.

## 2026-11-11 — [`Allow Photon through the production proxy`](https://github.com/lgs1920/studio/commit/adb488cc3a5cd33e615bd3a9dd16a5364c20473e)

- Recorded automatically from Git history.

## 2026-11-11 — [`Allow Photon through the development proxy`](https://github.com/lgs1920/studio/commit/f28fde691cd1411e1bb74af56dd3ef57215b606f)

- Recorded automatically from Git history.

## 2026-11-11 — [`fix: route Photon requests through the configured proxy`](https://github.com/lgs1920/studio/commit/781893770333f22a8005d03a06b0acaa7699747c)

- Recorded automatically from Git history.

## 2026-11-11 — [`Merge pull request #566 from lgs1920/feat/photon-geocoder`](https://github.com/lgs1920/studio/commit/8a615149aa66988d9553bd448b46d1b8ba46cfff)

- Route Photon geocoding through proxies on 1.0.0

## 2026-11-23 — [`feat(joystick): redesign and expand camera controls`](https://github.com/lgs1920/studio/commit/990d6a44396a34b1ce1f61ed6f91696a9d0958b1)

- Redesign the on-map joystick with a reflected spherical dome, grip ring, compass marks, and camera-aware perspective. Add map and Replay camera controls, pan and rotate gestures, persistent deflection, settings, and shortcut documentation.
- Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>

## 2026-11-23 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/2df4fcabce163b6754e9d608974a81c7a16d1942)

- Recorded automatically from Git history.

## 2026-11-23 — [`style(joystick): refine crown and ball finish`](https://github.com/lgs1920/studio/commit/ff168a4c454bc73147bb527e8fd2b8221867d0e7)

- Add a shaded opaque channel between the crowns, soften the outer crown edge, align the inner grooves with compass ticks, and reduce transparency and gloss.
- Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>

## 2026-11-24 — [`refactor(camBall): rename joystick camera control`](https://github.com/lgs1920/studio/commit/57c628460fb2fc1e06338450584464272eebc5c7)

- Rename the camera control, migrate saved UI preferences, and preserve the map pivot interaction and focused tests.
- Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>

## 2026-11-24 — [`feat(camera): apply selected map pivot to camera actions`](https://github.com/lgs1920/studio/commit/c17cd6df7cf5a5a242e034f20c9086ced0f06789)

- Recorded automatically from Git history.

## 2026-11-24 — [`feat(startup): load journeys and POIs progressively`](https://github.com/lgs1920/studio/commit/a97638865ea2cc139d95d021d6545e5766aa3458)

- Recorded automatically from Git history.

## 2026-11-24 — [`fix(camBall): stop drag outside the ball`](https://github.com/lgs1920/studio/commit/4b62097cb1b114cea133ca5e559f1246f32e5a86)

- Recorded automatically from Git history.

## 2026-11-24 — [`feat(camera): retarget orbit and animate POI moves`](https://github.com/lgs1920/studio/commit/ccf4747468f47a6a15554e88e02265707efea74c)

- Recorded automatically from Git history.

## 2026-11-24 — [`chore(deps): update dependencies`](https://github.com/lgs1920/studio/commit/56e7d798f56e18bc1fb11bace44eabb1468d40bc)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(cache): avoid blocking startup on tile cache recovery`](https://github.com/lgs1920/studio/commit/2e22403f8668d12d90a7d576690b827f772dc440)

- Recorded automatically from Git history.

## 2026-11-25 — [`feat(startup): gate app reveal on initial map readiness`](https://github.com/lgs1920/studio/commit/86982b0f25ad17d3c7bd71ce73697eb7c5ee290a)

- Recorded automatically from Git history.

## 2026-11-25 — [`perf(startup): avoid redundant journey decoding`](https://github.com/lgs1920/studio/commit/b2eebe9bff4ad383b12c032bc0d9c9776757d1c8)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(startup): bound bootstrap resource requests`](https://github.com/lgs1920/studio/commit/ee32c0fc7a38153bc199d03988759ba769ce526e)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(camera): restore saved pose and camera persistence`](https://github.com/lgs1920/studio/commit/fce4497e0e2a3dd6f9e634e09e07d02ec06c0892)

- Recorded automatically from Git history.

## 2026-11-25 — [`perf(poi): defer terrain checks during map orbit`](https://github.com/lgs1920/studio/commit/638c5db417ea22bfa5273086e81ef516c9501a31)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(replay): persist profile styles per mode`](https://github.com/lgs1920/studio/commit/767b01a6729640b7c10b13f4eb6b35bd938b0ea7)

- Recorded automatically from Git history.

## 2026-11-25 — [`style(replay): organize pinned drawer controls`](https://github.com/lgs1920/studio/commit/f8bd5de9c58f329c0b410f890d92ecf46b94ba7e)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(replay-camera): reset axis after drag changes`](https://github.com/lgs1920/studio/commit/610e3ed8e5b8828941e88233e639417833ce3f55)

- Recorded automatically from Git history.

## 2026-11-25 — [`fix(map): preserve imagery when 3D globe is hidden`](https://github.com/lgs1920/studio/commit/a1833a6a14ece9a0c31898f275704f83cf0f8798)

- Recorded automatically from Git history.

## 2026-11-25 — [`test(startup): cover stable viewer readiness`](https://github.com/lgs1920/studio/commit/38f568222f157f17513619240c051f4338b050f4)

- Recorded automatically from Git history.

## 2026-11-25 — [`docs(replay): track expert completion plan`](https://github.com/lgs1920/studio/commit/e9fce645daf904939c9905b45a215ee4b727cac2)

- Recorded automatically from Git history.

## 2026-11-25 — [`chore(deps): update React type definitions`](https://github.com/lgs1920/studio/commit/0680fa80377487cabd02788c0102fc9dd99902b2)

- Recorded automatically from Git history.

## 2026-11-26 — [`refactor(scene): retire 2D globe mode`](https://github.com/lgs1920/studio/commit/b4cac5dbff77812752490f994ee51ee85bdb8341)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(poi): wait for data source entities before capture`](https://github.com/lgs1920/studio/commit/befe2c61e86d1ac60f5fbbb402b7b15a8d812200)

- Recorded automatically from Git history.

## 2026-11-26 — [`perf(replay-camera): reduce CamBall render cost`](https://github.com/lgs1920/studio/commit/513e37b537a103bf45262d245bd95a9816781f35)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(startup): defer service worker reload until ready`](https://github.com/lgs1920/studio/commit/0a595d09ae10e7d612de6707294ca745d33f26a3)

- Recorded automatically from Git history.

## 2026-11-26 — [`refactor(scene): clean up retired mode handling`](https://github.com/lgs1920/studio/commit/a0c1b88b810a9c3e0c663980edfd0c76a5cf0dcc)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(camera): lower default orbit speed`](https://github.com/lgs1920/studio/commit/a472d4eb7801cac52c8e0128b580e0923d637baf)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(startup): unlock welcome audio after interaction`](https://github.com/lgs1920/studio/commit/e492496e1561e9d923e85245acf0eff4ce4a7660)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(startup): prevent duplicate service status`](https://github.com/lgs1920/studio/commit/c31acb4ea5148886fcb249c8e0b6ccfa0ae35c11)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(replay-camera): make CamBall drag direction immediate`](https://github.com/lgs1920/studio/commit/2b195f02694b7910c5fb613f6d10485f12881af5)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(camera): await orbit cleanup before focus`](https://github.com/lgs1920/studio/commit/22c80ac94cc0ca177b8a96bbebedcfa9eeeffdf3)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(startup): wait for deferred journey data`](https://github.com/lgs1920/studio/commit/8da69a0d6950ace5004e669a38f52825ff6c9aac)

- Recorded automatically from Git history.

## 2026-11-26 — [`perf(poi): defer captures during camera orbit`](https://github.com/lgs1920/studio/commit/808ffbe4e7356663fecdfc2bb8a328c57513e9da)

- Recorded automatically from Git history.

## 2026-11-26 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/372bd277ce16f78b7a8a23f3ce2999075f360f18)

- Recorded automatically from Git history.

## 2026-11-26 — [`fix(replay-camera): lock CamBall rotation gesture`](https://github.com/lgs1920/studio/commit/47c85e85a333dbd99a390f7d23f8eaa33ce7b9d3)

- Recorded automatically from Git history.

## 2026-11-27 — [`fix(startup): allow entry while map and POIs load`](https://github.com/lgs1920/studio/commit/329d4ab8aea7e745e8a44c306d653fea45d94b18)

- Recorded automatically from Git history.

## 2026-11-27 — [`feat(replay): consolidate Expert preparation controls`](https://github.com/lgs1920/studio/commit/55fc6938e1f016bf8e4dc3548055805aaf7599d4)

- Recorded automatically from Git history.

## 2026-11-28 — [`feat(replay): add Expert editor mockup`](https://github.com/lgs1920/studio/commit/dc7d093532d09f2c2e39d160b4005d137822cefc)

- Recorded automatically from Git history.

## 2026-11-28 — [`feat(replay): store Expert editor panel preferences`](https://github.com/lgs1920/studio/commit/710e251680fc46971a7f4d431857f1ac0ddc4c43)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(replay): stabilize the Expert editor preview`](https://github.com/lgs1920/studio/commit/2c382d7b5c3a1447caff94225b270f3e3558893c)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(cesium): allow WebGL context recovery`](https://github.com/lgs1920/studio/commit/53ab6773f6d32635688f8513bc687cfd71bd6819)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(camera): anchor pivot marker and refine pulse`](https://github.com/lgs1920/studio/commit/b8ff424d7ccd78bf37cf28e1f6bf7444e0b72ba7)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(camera): pulse pivot at drag start and end`](https://github.com/lgs1920/studio/commit/d7f995c1ba6e0cc48b9cb9741ab11a35438d64b5)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(replay): restore Expert preview cropzone handles`](https://github.com/lgs1920/studio/commit/6260e5a812d3df6c7fbb3c6b5dc54bfe633fec35)

- Recorded automatically from Git history.

## 2026-11-29 — [`fix(replay): restore Expert video widget composition`](https://github.com/lgs1920/studio/commit/6156599cec04dfe5d9178ebff77a4620671b86fd)

- Recorded automatically from Git history.

## 2026-11-30 — [`fix(replay): constrain crop zone to viewer bounds`](https://github.com/lgs1920/studio/commit/04f2216b9b93742f18265aeb0624931e4b7503a1)

- Recorded automatically from Git history.

## 2026-11-30 — [`feat(replay): enable Expert preview map interaction`](https://github.com/lgs1920/studio/commit/b04cd45ed8848fd2416aebca8f4d2a90293736cd)

- Recorded automatically from Git history.

## 2026-11-30 — [`fix(replay): retain map camera controls in Expert preview`](https://github.com/lgs1920/studio/commit/e0d6f2047e9eb7eaaa8a8f79bc89d5db9c64f939)

- Recorded automatically from Git history.

## 2026-11-30 — [`feat(camera): make CamBall movable within viewer bounds`](https://github.com/lgs1920/studio/commit/eb358fb5f5149692da9cf40ce0884418382aa41b)

- Recorded automatically from Git history.

## 2026-12-01 — [`feat(map): add point details and pivot actions`](https://github.com/lgs1920/studio/commit/2b377e1e3643e3f974ba6478e5274276e50877a5)

- Recorded automatically from Git history.

## 2026-12-01 — [`fix(replay): preserve camera pivot during preparation`](https://github.com/lgs1920/studio/commit/1a081ed825d03e34cdcfe2319a5e2cba13139f4f)

- Recorded automatically from Git history.

## 2026-12-01 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor-mockup' into feat/replay-expert-editor-mockup`](https://github.com/lgs1920/studio/commit/6e30fcbf91646aa921cdd68619782d04a0f30a3c)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: preserve welcome video during startup handoff`](https://github.com/lgs1920/studio/commit/9169b999a75bb8a4dcacbb26ad406ddef2708d8f)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: prevent flash during welcome video handoff`](https://github.com/lgs1920/studio/commit/33e7fdb55dc6f445d4298770bd8b521c9ae5cfe9)

- Recorded automatically from Git history.

## 2026-12-09 — [`feat: improve Replay CamBall controls`](https://github.com/lgs1920/studio/commit/a04e7b8609c33e3888ecc1788f50ed7a92640b14)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: render POI move preview content`](https://github.com/lgs1920/studio/commit/9995de992b17ef932b29daa77db77027e29fc579)

- Recorded automatically from Git history.

## 2026-12-09 — [`docs: document Replay preparation trace requirements`](https://github.com/lgs1920/studio/commit/da8c1fc5d3ce883336941cadcb6895cb673975cf)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: keep Replay preparation trace aligned`](https://github.com/lgs1920/studio/commit/c2fc2fd82ff4e3139da2471360d9827a62f5364e)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: apply camera pivot to rendered ground`](https://github.com/lgs1920/studio/commit/a9f77e96eb0248123a60f3641542a40b04583e96)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: keep Replay preparation camera state in sync`](https://github.com/lgs1920/studio/commit/b242d6d929f33a72545bcd2777dfd3376d10b5db)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: restore CamBall zoom-out and map reflection`](https://github.com/lgs1920/studio/commit/63f1c1ed21612f328eb85eea00c4536e4d659a2a)

- Recorded automatically from Git history.

## 2026-12-09 — [`style: vertically center map credits`](https://github.com/lgs1920/studio/commit/595868f16b5e3b9bea6d8d1246f9dfa27025c56f)

- Recorded automatically from Git history.

## 2026-12-09 — [`chore: track Timeline POI integration`](https://github.com/lgs1920/studio/commit/1dc0a2c02619c2318b2f2982bdf45cff97de2fb5)

- Recorded automatically from Git history.

## 2026-12-09 — [`docs: update Replay route preview contract`](https://github.com/lgs1920/studio/commit/21162e16dadf78c3c903a4dcdc08160865d0306f)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: render a fixed 25 percent Replay route preview`](https://github.com/lgs1920/studio/commit/da2a576833fe359b7a8fb160b7f7d069d1868c71)

- Recorded automatically from Git history.

## 2026-12-09 — [`style: adjust Replay route dash spacing`](https://github.com/lgs1920/studio/commit/a2d0f68d5e2959a6a2b2be363637c1c15f2dbda0)

- Recorded automatically from Git history.

## 2026-12-09 — [`feat: render Journey dashes in metres`](https://github.com/lgs1920/studio/commit/21ececd1e417e4267184adc52861c3281ebded1f)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: dim Journey traces during Replay preparation`](https://github.com/lgs1920/studio/commit/3299e7e5f7642d5f73610f3a1f059509fc0f6f59)

- Recorded automatically from Git history.

## 2026-12-09 — [`fix: set Journey dash and gap length defaults`](https://github.com/lgs1920/studio/commit/e2997339791b946ccea38f690aee8ee7de2bbe36)

- Recorded automatically from Git history.

## 2026-12-10 — [`fix: restore map pivot after replay preparation`](https://github.com/lgs1920/studio/commit/081b37504b9b06f31f02f0aa0178ac866c1ce039)

- Recorded automatically from Git history.

## 2026-12-10 — [`feat: add interactive drone preview for replay setup`](https://github.com/lgs1920/studio/commit/7db6bf8d42bbe35be5069505e05371c5b03466ac)

- Recorded automatically from Git history.

## 2026-12-10 — [`fix: stop preview run at route boundary`](https://github.com/lgs1920/studio/commit/64dbe68bcafcdd46c92a5482060dcf1ec23d9785)

- Recorded automatically from Git history.

## 2026-12-10 — [`fix: respect drone preview widget occlusion`](https://github.com/lgs1920/studio/commit/ac4d0a789cefd05c5794c589b106e510a9b7d63c)

- Recorded automatically from Git history.

## 2026-12-10 — [`feat: show camera ground beam during drone simulation`](https://github.com/lgs1920/studio/commit/8b96af229477a56db8087677d07103351d3e1a33)

- Recorded automatically from Git history.

## 2026-12-10 — [`fix: start drone map alongside Replay preparation`](https://github.com/lgs1920/studio/commit/3f2a3a0dc9eb7576e13ce64b6ce1d8397297a425)

- Start the overhead preview early and wait up to 400 ms only before recentering the main map. Keep tile loading progressive at the preview resolution.

## 2026-12-10 — [`fix: wait for Replay map tiles before capture`](https://github.com/lgs1920/studio/commit/695d2a19d5f6a0161b3a152d6776f474e8ca8a46)

- Recorded automatically from Git history.

## 2026-12-10 — [`fix: refine drone camera ground footprint`](https://github.com/lgs1920/studio/commit/d52ee61be711ca0fa92ffec44acb75e3fc2fb997)

- Recorded automatically from Git history.

## 2026-12-11 — [`docs: align Studio skills with Web Awesome 3.16`](https://github.com/lgs1920/studio/commit/70b2027f3bc0a9d12a53dd91bc6afbc10a3e6f79)

- Recorded automatically from Git history.

## 2026-12-11 — [`fix: resume Replay recording after tile readiness failures`](https://github.com/lgs1920/studio/commit/d9467902ca465efa87f971081c0a1b94acd66b50)

- Recorded automatically from Git history.

## 2026-12-11 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/80d2b4ab7c6297ff8fa788c07dbbf95ee885ec32)

- Recorded automatically from Git history.

## 2026-12-11 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor-mockup' into feat/replay-expert-editor-mockup`](https://github.com/lgs1920/studio/commit/fb48b40a1684c9877a89d5b05646189010dd6023)

- Recorded automatically from Git history.

## 2026-12-11 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/c7aa6d46613d13d4e6d4a3e92b137e2decf8de1d)

- # Conflicts:
- #	COMMIT_HISTORY.md

## 2026-12-11 — [`feat: show the current Git branch in the development viewer`](https://github.com/lgs1920/studio/commit/1ebe94c533cfad89237627f8ceefdf5ba509ca98)

- Recorded automatically from Git history.

## 2026-12-11 — [`fix: recover Replay and Dry run from tile readiness pauses`](https://github.com/lgs1920/studio/commit/064cfab34183964375529a79070e96e04c2c0d0b)

- Recorded automatically from Git history.

## 2026-12-11 — [`feat: show a dialog when Replay Dry run completes`](https://github.com/lgs1920/studio/commit/b5e8e4adc17a8edcc8cf806ce0c17d18197aef07)

- Recorded automatically from Git history.

## 2026-12-11 — [`feat: use a fast profile for Replay Dry run`](https://github.com/lgs1920/studio/commit/b1903cfa2c9b599a9f230b24322b081c88f339b0)

- Recorded automatically from Git history.

## 2026-12-11 — [`feat: detect terrain occlusion along Replay journeys`](https://github.com/lgs1920/studio/commit/958d257673bc20440c968a6129af89ee676085a8)

- Recorded automatically from Git history.

## 2026-12-11 — [`feat: warn when terrain hides the Replay marker`](https://github.com/lgs1920/studio/commit/5adfa0aa968755b77350afcb1e4cbf5f63c67591)

- Recorded automatically from Git history.

## 2026-12-12 — [`chore: update locked dependencies`](https://github.com/lgs1920/studio/commit/0c4c4715383f971db59bc6b62bb13b8fbad6a783)

- Recorded automatically from Git history.

## 2026-12-12 — [`feat: improve Replay guide dragging`](https://github.com/lgs1920/studio/commit/3d2d0a88eaaf2100ea2414f58b131ce042741c9b)

- Recorded automatically from Git history.

## 2026-12-13 — [`feat: promote Replay Expert editor and toolbar`](https://github.com/lgs1920/studio/commit/49a299818bacb02887dbb3f19265ef3474e6d314)

- Recorded automatically from Git history.

## 2026-12-13 — [`chore: update Font Awesome kit to 1.0.100`](https://github.com/lgs1920/studio/commit/944756790c0c5078d5feda3af99ba513e451ac64)

- Recorded automatically from Git history.

## 2026-12-13 — [`feat: configure GPU rendering quality and orbit optimization`](https://github.com/lgs1920/studio/commit/5453ed32de07a678313ea6a4ee8158d780ad8d75)

- Recorded automatically from Git history.

## 2026-12-13 — [`feat: add dynamic time widget for Replay`](https://github.com/lgs1920/studio/commit/c650c074bedad7bc8aaa56c5f00f66bcb0e0c16d)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: remove forced activation of Replay POI tab`](https://github.com/lgs1920/studio/commit/e6f162a2306e51670a42a571e7f00b5e9a456ead)

- Recorded automatically from Git history.

## 2026-12-13 — [`test: cover Replay Expert editor and camera interactions`](https://github.com/lgs1920/studio/commit/55607f27065c4b9a585639f7750b5a45b5503362)

- Recorded automatically from Git history.

## 2026-12-13 — [`feat: clarify Replay Expert view modes`](https://github.com/lgs1920/studio/commit/8869471ef576af4294d07d26f6ce20e9ea829b56)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: keep Dynamic Time handles aligned`](https://github.com/lgs1920/studio/commit/9c1f01125ff904b28ec9ecaa036c407a6e42155c)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: remove Replay Expert widget menu`](https://github.com/lgs1920/studio/commit/269ea33bab061d168e85d8a5195754d1a6686ba5)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: allow permanent removal of Expert video widgets`](https://github.com/lgs1920/studio/commit/a7a6f465557f0f49da2ca4cef32fbba46cba52cf)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: keep Replay Expert widget handles usable`](https://github.com/lgs1920/studio/commit/8c63310e3b493cbd3ee5904ee6a386c022deb8f6)

- Recorded automatically from Git history.

## 2026-12-13 — [`fix: show CamBall and backdrop in reduced preview`](https://github.com/lgs1920/studio/commit/2bd8db0248816a53eab36cb1aaa9c4fa58bfdc81)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: add time-based Basic Replay sampling`](https://github.com/lgs1920/studio/commit/47fe2cd5033748d2f5eae6e5aed36c101a4cc2f1)

- Recorded automatically from Git history.

## 2026-12-14 — [`fix: isolate Replay widgets by mode`](https://github.com/lgs1920/studio/commit/39c765571f1ec6e471b023ea08896a53cffd1689)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: add side panels to Replay Expert editor`](https://github.com/lgs1920/studio/commit/41d8a4074377a3fe29bc0253ccb5a87394bece9e)

- Recorded automatically from Git history.

## 2026-12-14 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/682414017845114a70ea10d0f18a726b873abb1c)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: clarify Replay sampling choices`](https://github.com/lgs1920/studio/commit/b6520635e8af50b324f3dbd7dbb6634ed3313b3b)

- Recorded automatically from Git history.

## 2026-12-14 — [`fix: ignore empty replay timeline tracks as widgets`](https://github.com/lgs1920/studio/commit/5a6e4f95b01a9141e6f285bf33fb1da8adb62cc4)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: manage widget locking and collapse from Replay-aware context menus`](https://github.com/lgs1920/studio/commit/bb1790287db2a630a66bb0fe56a111da66920d57)

- Recorded automatically from Git history.

## 2026-12-14 — [`fix: respect drone widget locks and keep its preview within bounds`](https://github.com/lgs1920/studio/commit/5cdf9bf136a8128d99e759736d1918dc932516b0)

- Recorded automatically from Git history.

## 2026-12-14 — [`fix: remove empty Replay widget groups while preserving remaining members`](https://github.com/lgs1920/studio/commit/a2809fe7f6ba49fd4a3de3797fb3371ab50818b2)

- Recorded automatically from Git history.

## 2026-12-14 — [`fix: distinguish TCP listener IDs from port inspection diagnostics`](https://github.com/lgs1920/studio/commit/d030e73368ee798c3eba96f54739e3317065d4f9)

- Recorded automatically from Git history.

## 2026-12-14 — [`style: move rotation controls above the Dynamic Time format selector`](https://github.com/lgs1920/studio/commit/a3ef60be75cee61487d4b715603babed25d99bbb)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: follow Replay timeline order in the widget list and simplify Expert previews`](https://github.com/lgs1920/studio/commit/6a932020e21cefa65cbc7599b24ff555791d787a)

- Recorded automatically from Git history.

## 2026-12-14 — [`test: verify remaining group members in Replay widget removal events`](https://github.com/lgs1920/studio/commit/2d1b9f4e10f6d4b290eff5d1d7e3bbac4782200c)

- Recorded automatically from Git history.

## 2026-12-14 — [`feat: reorganize Replay Expert settings and recording controls around the preview`](https://github.com/lgs1920/studio/commit/53ee128046473d9ba98ba073b26ed3e655bc6262)

- Recorded automatically from Git history.

## 2026-12-14 — [`test: cover grouped widget identities and track removal in Replay previews`](https://github.com/lgs1920/studio/commit/ff8c714ff502aa708cb77e466efa3c1078212b70)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: constrain Elevation Profile to Replay timeline`](https://github.com/lgs1920/studio/commit/9693daa10e98585850c45d09f2d0ba16b33aea3f)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: constrain Elevation Profile clips to Replay (#574)`](https://github.com/lgs1920/studio/commit/f832a077fca4b00ee4d35d54badf2982075a96f2)

- Merge the Replay-bounded widget clip changes into feat/replay-expert-editor.

## 2026-12-15 — [`chore: update frontend dependencies`](https://github.com/lgs1920/studio/commit/7266beb75790920af9b37177353d5cb9a00b564d)

- Recorded automatically from Git history.

## 2026-12-15 — [`feat: add widget-aware Replay timeline editing`](https://github.com/lgs1920/studio/commit/6d9af49759e637c03cbe0aca51727e810da5070f)

- Recorded automatically from Git history.

## 2026-12-15 — [`feat: align Expert widget controls with timeline state`](https://github.com/lgs1920/studio/commit/4af6932d0f99669832121e2bf4f1e3ec3a0f4686)

- Recorded automatically from Git history.

## 2026-12-15 — [`feat: streamline Replay Expert sampling settings`](https://github.com/lgs1920/studio/commit/34b411f01425a1cbb90f234c8a11793bc9956f9b)

- Recorded automatically from Git history.

## 2026-12-16 — [`fix: stabilize widget layout and persistence`](https://github.com/lgs1920/studio/commit/84258014ee06cba74a82b5a53b35820bd3acd108)

- Recorded automatically from Git history.

## 2026-12-17 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/7c41b4ff23c2c003852ad92e6cf021adf9bb3018)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: match Timeline POI markers to map pin shape`](https://github.com/lgs1920/studio/commit/d4a7fb754fa2232a6542819e8b4bbc986888c8a0)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: preserve Replay timeline state when clips change`](https://github.com/lgs1920/studio/commit/5f51ade46430fc6c4bfb191e9e9a0901fc257d4d)

- Recorded automatically from Git history.

## 2026-12-17 — [`feat: clarify Replay intro and outro controls`](https://github.com/lgs1920/studio/commit/9f2f5fd0d4c5f8302929a14abec67a402fccae5e)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: persist Expert Replay timeline zoom per Journey`](https://github.com/lgs1920/studio/commit/2ddb69dfd304e7296878a5e10083009d6d441b1a)

- Recorded automatically from Git history.

## 2026-12-17 — [`chore: update dependencies`](https://github.com/lgs1920/studio/commit/1b97bd882a09fe53b4ec067be5e408fdd5bed919)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: improve Replay Timeline editing and playback`](https://github.com/lgs1920/studio/commit/5f68613b7debb519d61897f3737c0795b2cfdcb6)

- Recorded automatically from Git history.

## 2026-12-17 — [`docs: refresh TODO backlog`](https://github.com/lgs1920/studio/commit/2ee244e8accee152815682021092804c4ad72c66)

- Recorded automatically from Git history.

## 2026-12-17 — [`docs: sync dependency inventory`](https://github.com/lgs1920/studio/commit/f28d2f7e0c55a36bc5669248a7a6f652c58ae4af)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: preserve Replay timeline clip edits`](https://github.com/lgs1920/studio/commit/2fcc48347cbcd32a9bb5deaaf212ffe02c1f7df2)

- Recorded automatically from Git history.

## 2026-12-17 — [`feat: add editable Arrow widget`](https://github.com/lgs1920/studio/commit/549f33fc0e0d6eff679573e4671d9e01d14e1e87)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: synchronize Replay clip phases and timeline state`](https://github.com/lgs1920/studio/commit/01cce600da179ff26486fbf3c573468c2a9f5d15)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: keep Replay video widgets ready for capture`](https://github.com/lgs1920/studio/commit/cdad42d3386b6e22cea819ca6d832b5413fa14bc)

- Recorded automatically from Git history.

## 2026-12-17 — [`chore: update timeline and parser dependencies`](https://github.com/lgs1920/studio/commit/97dad24363299b2dde99cf051f569eb14d2ce87d)

- Recorded automatically from Git history.

## 2026-12-17 — [`docs: clarify Replay follow-up notes`](https://github.com/lgs1920/studio/commit/6a1c180a1fe2d2cc2e54e166b44e57d35a9e8a57)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: shrink full-duration Replay widget clips`](https://github.com/lgs1920/studio/commit/9b899a8bf1e7d1c6efdc51ee04e78af6091c17c0)

- Recorded automatically from Git history.

## 2026-12-17 — [`fix: hide Credits and Logo tracks on dense timelines`](https://github.com/lgs1920/studio/commit/daf1c47145f822dec947277bea82eab99fd656d1)

- Recorded automatically from Git history.

## 2026-12-18 — [`chore: update Timeline to 1.4.11`](https://github.com/lgs1920/studio/commit/f3ddcafe0a6e0bade1e87a3b83f322d8781a857d)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: expand editable Arrow geometry`](https://github.com/lgs1920/studio/commit/465e1f747a118f1b640a89a273248d9b1186198c)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: support editable Replay track labels`](https://github.com/lgs1920/studio/commit/e127f2de28350080d2b97d901d3885df2ec93877)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: synchronize Replay control refreshes`](https://github.com/lgs1920/studio/commit/2b741a6de2cc4a1f52a1725f14674cf74219a8ba)

- Recorded automatically from Git history.

## 2026-12-18 — [`refactor: reduce repeated Replay visibility and POI work`](https://github.com/lgs1920/studio/commit/9e6f3e41e38e2355c3f68c965ffdac9a854e3ab4)

- Recorded automatically from Git history.

## 2026-12-18 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/2427f4414896b0fc62f8be0647e5ef23ca21b118)

- # Conflicts:
- #	bun.lock
- #	package.json
- #	src/components/MainUI/video/ReplayTimelinePreview.jsx
- #	src/core/ui/replay/ReplayPreparationTimeline.js
- #	src/core/ui/replay/ReplayTimelinePersistence.js
- #	tech-doc/specs/replay-video/CORE-REPLAY-TIMELINE-IMPLEMENTATION.md

## 2026-12-18 — [`feat: add widget cloning`](https://github.com/lgs1920/studio/commit/c68ff168a8726493669795ea724010385427e9fd)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: add editable arrows and experimental status`](https://github.com/lgs1920/studio/commit/9b3a16927685012047261cf41bcbbc970fa1562d)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: handle Replay POIs without prepared windows`](https://github.com/lgs1920/studio/commit/481ce278cb0f36900d1f60b543d2ecf2d5f5f338)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: remove duplicate Replay profile resolver`](https://github.com/lgs1920/studio/commit/7076b8f3e2d4dfbc2a702c5ca53711a437ba3f9a)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: shade Replay intro and outro clips in timeline`](https://github.com/lgs1920/studio/commit/fe944ee169a8142da6c5ab0757589ed809279594)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: improve widget management indicators and previews`](https://github.com/lgs1920/studio/commit/bf7af0d692ada973db33375ab14c30374040076b)

- Recorded automatically from Git history.

## 2026-12-18 — [`chore: trace Replay preparation and recording startup`](https://github.com/lgs1920/studio/commit/29b8e5c192d9680dfac17e951d0cef390c2b7591)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: restore Replay Expert guides button`](https://github.com/lgs1920/studio/commit/068c5e8202071f3864843bae76b18ac9fcf0f86e)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: group replay display controls`](https://github.com/lgs1920/studio/commit/c9001c3713bbc4a1ed5898b6f03995ed2a19f3e2)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: refine replay display menu`](https://github.com/lgs1920/studio/commit/0eea10ea89de7a9c5d0d28ff6634553141e9accd)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: align replay display action icons`](https://github.com/lgs1920/studio/commit/f71a620dd1d29f21646d579c0114605085377f68)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: clarify replay display menu icon`](https://github.com/lgs1920/studio/commit/d655edd1b3aa7a112012625e22ffbdd48606559c)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: add scene replay seek controls`](https://github.com/lgs1920/studio/commit/9ab56bc92b39e83a230ed84353c5dac148196c38)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: limit Replay clip shading to linked widget tracks`](https://github.com/lgs1920/studio/commit/7b457a1301e26389535c3d266797cd74b2b9ad8a)

- Recorded automatically from Git history.

## 2026-12-18 — [`fix: bundle experimental widget flask locally`](https://github.com/lgs1920/studio/commit/775dbefacd96cd302ca26b4f53fd61b047068e20)

- Recorded automatically from Git history.

## 2026-12-18 — [`feat: add fullscreen Replay video settings popover`](https://github.com/lgs1920/studio/commit/6ba38e0bfd4d11adc9b85fd7147abdaa4bf8aac8)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: bound scene replay seek and compact switches`](https://github.com/lgs1920/studio/commit/22c2fe50b6afc4f9ab15253415c5dfe358602ac1)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: smooth widget resize interactions`](https://github.com/lgs1920/studio/commit/6ba24a251e3e0ff245ec6ca7493ec8778a737a1d)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: consolidate Replay tile readiness controls`](https://github.com/lgs1920/studio/commit/eff4c430a28ec0fe60f8f8f5fc60d37f690a9bb8)

- Recorded automatically from Git history.

## 2026-12-19 — [`feat: continue Replay export while scene tiles load`](https://github.com/lgs1920/studio/commit/38a7595f1f9531288b08013a000bfe4602f7f80f)

- Recorded automatically from Git history.

## 2026-12-19 — [`feat: adapt Replay editor controls to narrow layouts`](https://github.com/lgs1920/studio/commit/85fa543a2c551ea0685b577edb253a780741fdfc)

- Recorded automatically from Git history.

## 2026-12-19 — [`docs: specify Replay video interlude integration`](https://github.com/lgs1920/studio/commit/97ff2b2f4da6bfef45a0ca1dc5d0636751fa568d)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: keep app UI in English`](https://github.com/lgs1920/studio/commit/cc44c4fa48845804e39090948f96e408a9cc51cb)

- Recorded automatically from Git history.

## 2026-12-19 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/08acf6b203566e24a8d5ad0a859d3717a1a0645f)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: prevent duplicate dev server starts`](https://github.com/lgs1920/studio/commit/9f6139e7abf870f357a65b0ce8f163533d1c2691)

- Recorded automatically from Git history.

## 2026-12-19 — [`fix: refine Replay scene playback controls`](https://github.com/lgs1920/studio/commit/a6b3a37bd824af5f7c3f1c13c98bcd387d66b7bd)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: share replay preparation header across modes`](https://github.com/lgs1920/studio/commit/cfb06ac09cb22b2bd56b3505255c77df01eb3cbb)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: add date display to Dynamic Time widget`](https://github.com/lgs1920/studio/commit/a0f3a7b8ad47bf2e06a20fec348239b8824b53c2)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: scale Replay overlay timeout for high-DPR output`](https://github.com/lgs1920/studio/commit/a7c0a9e51a5c9fea58f672e9d80cffb83ef55699)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: dismiss tile loading notice after first export frame`](https://github.com/lgs1920/studio/commit/d0c04ec8c68f8e7e2e2e8d4930effd2af8146951)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: remove Expert widgets when timeline items are deleted`](https://github.com/lgs1920/studio/commit/72caf155a820c31ddf968827983ef93b2a9c015e)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: customize Dynamic Time date layout`](https://github.com/lgs1920/studio/commit/dce0c1b92ef7acf5fe3e8a68513784b6dd06270f)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: show recording dialogs in PiP`](https://github.com/lgs1920/studio/commit/9bffa13e6b28a22ec687e0100e61de3d1ca8cf58)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: refresh Expert widget options after removal`](https://github.com/lgs1920/studio/commit/0e53d6d1b721eeacd48c26d5abb83e2e6f7c5b3e)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: cover Replay monitor recovery dialogs in PiP`](https://github.com/lgs1920/studio/commit/f5f6c1ef7a295586ebb2f63fdba9ca00170be5ee)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: serialize widget list revision safely`](https://github.com/lgs1920/studio/commit/a350537e8202faa78453f124c98e9f04c5bd1d48)

- Recorded automatically from Git history.

## 2026-12-20 — [`style: align labeled Web Awesome button icons`](https://github.com/lgs1920/studio/commit/bfba80c89ed01ce43758d18d6f0fc5dec777e694)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: refine Dynamic Time date formatting`](https://github.com/lgs1920/studio/commit/b92eb50ae4dfcdd4c4aea8ea751005cf50485297)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: align Replay monitor PiP coverage`](https://github.com/lgs1920/studio/commit/44d0283e491adc39663de71c65c3fd0231acd7bc)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: cover Web Awesome button icon slots`](https://github.com/lgs1920/studio/commit/d24c01f4ad2d9961e4f32194f35164c5b9aaa127)

- Recorded automatically from Git history.

## 2026-12-20 — [`docs: clarify Replay readiness and PiP dialogs`](https://github.com/lgs1920/studio/commit/454a18eeb6fff5a818e966185cbb4ad144367a1b)

- Recorded automatically from Git history.

## 2026-12-20 — [`docs: clarify Replay widget deletion lifecycle`](https://github.com/lgs1920/studio/commit/c1e72533281d5ccd05d5b5b8672f12355978ad2b)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: use Babel parser for icon slot checks`](https://github.com/lgs1920/studio/commit/ef15883509ac9155d739241d09215a6761246591)

- Recorded automatically from Git history.

## 2026-12-20 — [`style: align video ratio button icon`](https://github.com/lgs1920/studio/commit/b96077c213faee39642a122ec5f59a477541569b)

- Recorded automatically from Git history.

## 2026-12-20 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/d1efd001bcb2fc6323ec9d04cb557ad4db1cd692)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: isolate speculative Replay tile prewarming`](https://github.com/lgs1920/studio/commit/44a6ac3642b865962ac2eac717d38fd098893372)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: constrain Replay CamBall to video crop`](https://github.com/lgs1920/studio/commit/ad9b5e751a74f75eb9777f17071631793109d0e6)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: reserve Basic Replay header space`](https://github.com/lgs1920/studio/commit/da6a83ac3bb0b466b12e8b6fefdd48145306da51)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: improve Dynamic Time editor controls`](https://github.com/lgs1920/studio/commit/2ac415dfe9af999fadc0c77ef89f6b43017592f1)

- Recorded automatically from Git history.

## 2026-12-20 — [`docs: clarify Replay CamBall crop bounds`](https://github.com/lgs1920/studio/commit/48d39396cee894dc7a1fec20de401745f5c9bdb1)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: cover CamBall crop intersection bounds`](https://github.com/lgs1920/studio/commit/3d893780d9afd816b24e35fda062fc5deb257578)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: add Replay preparation header position toggle`](https://github.com/lgs1920/studio/commit/df297cc4a0d13c80fa1df460ad1b6fb7a614ea50)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: keep Replay header position across modes`](https://github.com/lgs1920/studio/commit/f2af49ec33f6b0e1398b128e700c19b32c36ab37)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: share Replay display controls across modes`](https://github.com/lgs1920/studio/commit/6c76a55dbb3b9c8837a97e2666ddaa99b7af32e6)

- Recorded automatically from Git history.

## 2026-12-20 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/731c0b98ca48daa4decf2f656183317ea80382ab)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: optimize camera adjustment canvas readback`](https://github.com/lgs1920/studio/commit/730a7894b0da984c046fcd58abb9ccdd281a66f1)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: route enlarged drone preview input`](https://github.com/lgs1920/studio/commit/d29a31681b2757e63d2a1381bcd5aa34d594d5f2)

- Recorded automatically from Git history.

## 2026-12-20 — [`feat: add mode-specific Replay camera visibility controls`](https://github.com/lgs1920/studio/commit/4996a1264c8590f2457908f5ef29c4abde4f54e5)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: continue Replay Record after tile readiness timeout`](https://github.com/lgs1920/studio/commit/37417b08673a2e8a612b2bacb17cf7f3c79d0fb4)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: harden cartographic cache consistency`](https://github.com/lgs1920/studio/commit/307352c0e1ae360296e20483e062086c9c85631d)

- Recorded automatically from Git history.

## 2026-12-20 — [`docs: tighten testing contract workflow`](https://github.com/lgs1920/studio/commit/8d64c8ec572e0d95ae8b67564a1849b69ff4b754)

- Recorded automatically from Git history.

## 2026-12-20 — [`test: synchronize UI contracts with current behavior`](https://github.com/lgs1920/studio/commit/d637b88946606499b1a744054b155ba6023c27dc)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: bound timezone cache and guard configuration races`](https://github.com/lgs1920/studio/commit/8e5d1698df650cf66390bd0a7590ebc1872043c4)

- Recorded automatically from Git history.

## 2026-12-20 — [`fix: harden Replay export readiness handling`](https://github.com/lgs1920/studio/commit/70cd23ee74cca76f94a88786f48eb44bf790eff9)

- Recorded automatically from Git history.

## 2026-12-20 — [`perf: reuse unchanged widget capture regions`](https://github.com/lgs1920/studio/commit/fc2ac5b15bf1f7edf4b2aa0b6c63b237147f294e)

- Recorded automatically from Git history.

## 2026-12-20 — [`docs: clarify Replay follow-up tasks`](https://github.com/lgs1920/studio/commit/fe1f4f454d2b87c32952aec71dd1a7b229827549)

- Recorded automatically from Git history.

## 2026-12-21 — [`Merge remote-tracking branch 'origin/feat/replay-expert-editor' into feat/replay-expert-editor`](https://github.com/lgs1920/studio/commit/578c8a8d45bfdb771e37ed67377a879628713d1b)

- Recorded automatically from Git history.

## 2026-12-21 — [`chore: remove LGS1920 console logs`](https://github.com/lgs1920/studio/commit/5e77e6af84614b7bf38a4c41c0ef0ef23367490d)

- Recorded automatically from Git history.

## 2026-12-21 — [`fix: prune orphaned Replay widget history`](https://github.com/lgs1920/studio/commit/a03e852442651c34a2feea082f0c0b6bb8e7125f)

- Recorded automatically from Git history.

## 2026-12-21 — [`feat: add Replay scene transition overlays`](https://github.com/lgs1920/studio/commit/b7ea97b02f8e154d40609c8fe30d934b28cf8baf)

- Recorded automatically from Git history.

## 2026-12-21 — [`feat: cache dynamic Replay widget parts`](https://github.com/lgs1920/studio/commit/0d3a4bb87b609516006062462c8fd148e374c07f)

- Recorded automatically from Git history.

## 2026-12-21 — [`fix: stabilize Replay UI interactions`](https://github.com/lgs1920/studio/commit/66852275414830b1c289bb39afea8f89cab61a42)

- Recorded automatically from Git history.

## 2026-12-21 — [`test: align unit and map contracts`](https://github.com/lgs1920/studio/commit/fb91fca90b8f083196d68569687dfd7775e5ead9)

- Recorded automatically from Git history.

## 2026-12-21 — [`chore: update project dependencies`](https://github.com/lgs1920/studio/commit/f340b4b5ba36fa69080e5b4a221892f6e59001b0)

- Recorded automatically from Git history.

## 2026-12-21 — [`feat: add local console diagnostics`](https://github.com/lgs1920/studio/commit/8f255d4cd6b0a1d6b53fd7d2623cd3cffab89562)

- Recorded automatically from Git history.

## 2026-12-21 — [`style: add GPU icon to settings header`](https://github.com/lgs1920/studio/commit/10db5a1b05739bc7c878e5d2a681d25bcd93edf6)

- Recorded automatically from Git history.

## 2026-12-21 — [`feat: render table console diagnostics`](https://github.com/lgs1920/studio/commit/b491432376ee9653eb1a334e607827514b462ca7)

- Recorded automatically from Git history.

## 2026-12-21 — [`chore: ignore Vitest artifacts`](https://github.com/lgs1920/studio/commit/4a763313c30b579dd674826fdf1fd37784077001)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: fix GPU settings WebAwesome mock`](https://github.com/lgs1920/studio/commit/2af4cc4a86414135ba033f564354853616b39e47)

- Recorded automatically from Git history.

## 2026-12-22 — [`feat: refine Replay preparation header controls`](https://github.com/lgs1920/studio/commit/c26e6dce793db793252f4c2d8cd8179a953a7416)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: keep Replay drawers clear of preparation headers`](https://github.com/lgs1920/studio/commit/4885ec5b04c8747aea6ccbbdbec536c90b0816d7)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: remove Replay endpoint caps`](https://github.com/lgs1920/studio/commit/3da20ee25669d5a60a4fffd1695b62c59c17eac1)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: open Replay timeline list targets`](https://github.com/lgs1920/studio/commit/03c1766e2e56f6729fdaf0fe7b865cf5fbe1dd91)

- Recorded automatically from Git history.

## 2026-12-22 — [`refactor: remove unused core constants`](https://github.com/lgs1920/studio/commit/cd52c67fe741f427fbc27221e8c709dc3fa36177)

- Recorded automatically from Git history.

## 2026-12-22 — [`feat: streamline Basic Replay controls`](https://github.com/lgs1920/studio/commit/b1a37cc27ddf6db12e7fbc82d14bff3fc101c060)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: preserve Replay camera previews when hidden`](https://github.com/lgs1920/studio/commit/f3e99ada5fa40011ee6e751e31cd9c7863caec89)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: fit Basic Replay preparation surface`](https://github.com/lgs1920/studio/commit/550773594da10eb82c714c168395595c154829bf)

- Recorded automatically from Git history.

## 2026-12-22 — [`refactor: mount Replay Expert settings in drawer`](https://github.com/lgs1920/studio/commit/e3cd6d98b0958bf75de2e39ab3a0a0a88d9c078d)

- Recorded automatically from Git history.

## 2026-12-22 — [`refactor: share Replay video settings rows`](https://github.com/lgs1920/studio/commit/367248bd8eac0aa7611358a8ad5c631154f446ec)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: align Replay preview canvas coordinates`](https://github.com/lgs1920/studio/commit/61ab917058d98121b5818dc57c193463613b68ab)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: map interactions through scaled Cesium canvas`](https://github.com/lgs1920/studio/commit/dec297a5f59b0da741de8d453a5bb2951b7a1a1d)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover Replay display menu toggles`](https://github.com/lgs1920/studio/commit/3b498f67198a46ab5de5596855f99038e5fcac77)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover scaled canvas POI menus`](https://github.com/lgs1920/studio/commit/7c37b3a8b4ee099fc341b1e4a8684af725c31ea0)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover scaled canvas coordinates`](https://github.com/lgs1920/studio/commit/3d7cc07674f93342c34b8c3a634b06ada04b55c7)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover main scene camera pivot recentering`](https://github.com/lgs1920/studio/commit/0eb80c50555fcff750c0e23af6678f0a558701c2)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover scaled canvas interaction coordinates`](https://github.com/lgs1920/studio/commit/7742db335bce233f2d751c31dcc889e643710345)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: align POI context menu target contract`](https://github.com/lgs1920/studio/commit/d5e6964c98ddd6af4f281c86875b93bcecedecde)

- Recorded automatically from Git history.

## 2026-12-22 — [`test: cover Replay Expert preview resizing`](https://github.com/lgs1920/studio/commit/da9c82e074070961cd3f521fd9d366adc2eb6458)

- Recorded automatically from Git history.

## 2026-12-22 — [`fix: allow tooltips to close inside the Replay Expert drawer`](https://github.com/lgs1920/studio/commit/a556ab7d0b076a9658150b6feefbab10a1d4cd74)

- Recorded automatically from Git history.

## 2026-12-22 — [`bkp`](https://github.com/lgs1920/studio/commit/5a8d75849ff8f0fc50e8bcec815baab5135eaf2f)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: keep Basic Replay crop handles above mask`](https://github.com/lgs1920/studio/commit/b1a6f65c4aedd6072a36f89a32239414d2e6741d)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: render drone preview labels with normal weight`](https://github.com/lgs1920/studio/commit/2ce2b53f81515663adbb4ceb684e7d0f56fd7b76)

- Recorded automatically from Git history.

## 2026-12-23 — [`feat: add Replay duration presets and debounce input`](https://github.com/lgs1920/studio/commit/413cce0269ad6e4cff86ffe4820e746916cb5e1b)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: align Replay duration controls in narrow panels`](https://github.com/lgs1920/studio/commit/46b125a8c30f645ea340d25cf3b57de3bf52a2af)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: keep Replay pivot in crop zone`](https://github.com/lgs1920/studio/commit/36b6be3385f9961949c8efdf5a832b7611e07bc0)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: keep Replay pivot fixed during CamBall adjustments`](https://github.com/lgs1920/studio/commit/3d21f76ae6b04372669db0001135cd795e04d279)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: prevent Replay pivot drift during pitch changes`](https://github.com/lgs1920/studio/commit/173fe109cb7bdde59edaad1668f1bb235530e313)

- Recorded automatically from Git history.

## 2026-12-23 — [`style: match replay intro and outro heading typography`](https://github.com/lgs1920/studio/commit/0961c157267a84a4d675f0b81376fe9323a5dcbc)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: align Replay preview frame with panel surfaces`](https://github.com/lgs1920/studio/commit/8b9c8cc64a5f31c1d9aff2a450b95a9213d88c2b)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: persist Replay preparation camera composition`](https://github.com/lgs1920/studio/commit/a5379335f589c9aa029980386df070b183b46691)

- Recorded automatically from Git history.

## 2026-12-23 — [`style: improve theme contrast and Replay popovers`](https://github.com/lgs1920/studio/commit/d561bc7bee1254f30aeccee80245b635da272f50)

- Recorded automatically from Git history.

## 2026-12-23 — [`style: refine Replay settings surface`](https://github.com/lgs1920/studio/commit/d582179d3e0205dfa836fbebbd3019bd7383c590)

- Recorded automatically from Git history.

## 2026-12-23 — [`docs: define Replay pivot persistence rules`](https://github.com/lgs1920/studio/commit/45e4d25861e44e1ecc50ab659520b60e1c8be95f)

- Recorded automatically from Git history.

## 2026-12-23 — [`fix: accumulate Replay CamBall pitch input`](https://github.com/lgs1920/studio/commit/fc042281aaaa6f0f21f692f8af801d05099fed73)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: keep splash text readable in light theme`](https://github.com/lgs1920/studio/commit/e73772b7e314f6457665351796211e25f36d2269)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: improve Web Awesome form field contrast`](https://github.com/lgs1920/studio/commit/5543f1bf54ad3975450e37c7d933259c6efc9253)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: refine form field background tint`](https://github.com/lgs1920/studio/commit/f7723c8fd767fe4e5755b2b83ffee765d45bcd23)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: stabilize pivot pointer gestures`](https://github.com/lgs1920/studio/commit/68d56020cc0a8cf47e1dfa76c027c3cf38b0bd9d)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: show independent CamBall and drone visibility icons in Replay`](https://github.com/lgs1920/studio/commit/6eda38e9e97ad00278f9c439f709813159e0b850)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: preserve the moved pivot during Replay CamBall adjustments`](https://github.com/lgs1920/studio/commit/7a55a78f0471a34cf8586b5f91566183a8a89e3e)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: scale the Replay preparation grid with the crop during resize`](https://github.com/lgs1920/studio/commit/5827689f08279696095202c3f2644f349ea4eeb8)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: persist camera pivot and restore startup orbit`](https://github.com/lgs1920/studio/commit/d94194ff2a07c886cebe7c77495184c78de7a7f9)

- Recorded automatically from Git history.

## 2026-12-24 — [`chore: update project dependencies`](https://github.com/lgs1920/studio/commit/e56da3b0f10f877cac6b348314d08e4e1e171d7e)

- Recorded automatically from Git history.

## 2026-12-24 — [`refactor: remove widget panel from Cropper`](https://github.com/lgs1920/studio/commit/ee2fbb51763838afec8e5d2714e9c03bed85b97c)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: cancel stale Replay recording setup`](https://github.com/lgs1920/studio/commit/4291463f6c09ee65b431ef6f75ada77d05f809e6)

- Recorded automatically from Git history.

## 2026-12-24 — [`feat: animate route in Replay loading overlay`](https://github.com/lgs1920/studio/commit/22091c65c33dc50e78875208258f2adf66d8fc68)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: align Replay display menu controls`](https://github.com/lgs1920/studio/commit/bfc7855e424d010c687ec57ef374f3f135cb16fa)

- Recorded automatically from Git history.

## 2026-12-24 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b99b572e17090490ed89a226948fc79cae2acbb0)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: brand select and Display options`](https://github.com/lgs1920/studio/commit/620fbedc1ce7ed0d157c598029cce27a785b661f)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: match Replay display menu text size`](https://github.com/lgs1920/studio/commit/3f493e173d3342aababbf00df21582da26d7d895)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: open and relabel Basic Replay settings drawer`](https://github.com/lgs1920/studio/commit/e994d09c4066d39d9235c53eeb96a1469cd1a053)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: refine Replay loading overlay animation`](https://github.com/lgs1920/studio/commit/40eb4ac8852ccc95e5d8aace2e03a41d1243ce4c)

- Recorded automatically from Git history.

## 2026-12-24 — [`feat: add Dynamic Stats visibility to Basic Replay`](https://github.com/lgs1920/studio/commit/ec98d88bf17a5c2c5126baf73dd6f57efc75f1de)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: keep error details open when copying`](https://github.com/lgs1920/studio/commit/149e49950eae38f10c9157643190080891e969c8)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: use theme colors for credits footer`](https://github.com/lgs1920/studio/commit/5664ea38d0922923b6094a34ed2f63beb9b0ce0f)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: standardize button appearances`](https://github.com/lgs1920/studio/commit/87b773e2585eed0b18bcd232850cc52e63337b15)

- Recorded automatically from Git history.

## 2026-12-24 — [`style: align filled button hover with outlined`](https://github.com/lgs1920/studio/commit/7743a65472be767a654e682d372e24b2206a713d)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: widen Replay transition route animation`](https://github.com/lgs1920/studio/commit/5e320e4fc735c1afe070028a25b77add8fd1ab75)

- Recorded automatically from Git history.

## 2026-12-24 — [`feat: unify brand, season, and theme controls`](https://github.com/lgs1920/studio/commit/a2738a7c2c0b65a7485da049784f15fa447f5414)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: preserve filled button hover contrast`](https://github.com/lgs1920/studio/commit/245d0916e6725c9debc349a731c55d4572728706)

- Recorded automatically from Git history.

## 2026-12-24 — [`fix: keep error details open when copying`](https://github.com/lgs1920/studio/commit/aaa9bfbdcedeefb13cd0a9b639aba058b5771f1f)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: use Replay mode drone icons in controls`](https://github.com/lgs1920/studio/commit/2d284928653af406ee9fd3f83289a94ff739d826)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: isolate camera persistence during Replay export`](https://github.com/lgs1920/studio/commit/905856f99bd47ffad0fdb99dd9eb331b80671747)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: keep Dynamic Stats visible and scale Replay widgets to the video frame`](https://github.com/lgs1920/studio/commit/ae42c4072e3d25be02ce43d6e9faaf7c59ac3bc6)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: preserve Replay preparation header position`](https://github.com/lgs1920/studio/commit/498a2f15db0663d3f24c3f522abfd78e11a5f34f)

- Recorded automatically from Git history.

## 2026-12-25 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/11b2601500581d86e41ab98a97f16e9f7f83b664)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: avoid Replay settings writes during Expert render`](https://github.com/lgs1920/studio/commit/717f1f29f8aa07251e55cdddbce4424940c2fda3)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: render Expert Replay with drone-star`](https://github.com/lgs1920/studio/commit/868bfb033e7c7e09130f6016f6f7af011ec0b92a)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: keep error copy actions in dialog header`](https://github.com/lgs1920/studio/commit/adf0e6e4bb35786117c9b8fb6bd7980a9b3a35d0)

- Recorded automatically from Git history.

## 2026-12-25 — [`refactor: migrate store subscriptions to Valtio 3`](https://github.com/lgs1920/studio/commit/a2dcd44028d455d7c862d1ab67b0ed3493fbe15e)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: persist Replay Expert panel positions`](https://github.com/lgs1920/studio/commit/d0372a5c659e1d71815dd883e6a96d8d58a6b7c5)

- Recorded automatically from Git history.

## 2026-12-25 — [`feat: add winter light and dark themes`](https://github.com/lgs1920/studio/commit/37ac6a4dc78fd10917d15fbba8de88da5bef52ba)

- Recorded automatically from Git history.

## 2026-12-25 — [`feat: add Journey snow settings and rendering`](https://github.com/lgs1920/studio/commit/a553b0929f294872eb56216bda1888dc82d972a2)

- Recorded automatically from Git history.

## 2026-12-25 — [`fix: keep Replay loading animation inside its frame`](https://github.com/lgs1920/studio/commit/7b9d3f6ea5ec629c3916b0c260b6d788abe8c0bd)

- Recorded automatically from Git history.

## 2026-12-25 — [`test: verify Fix Path point ownership`](https://github.com/lgs1920/studio/commit/1ed7fe54d0f319434c12e456057764d367dbef08)

- Recorded automatically from Git history.

## 2026-12-25 — [`docs: update Replay and POI work notes`](https://github.com/lgs1920/studio/commit/8d4d9fd8b3ab01f2235f7abf15fd8aa5bbcd122d)

- Recorded automatically from Git history.

## 2026-12-26 — [`fix: handle Valtio snapshots in optional snapshot hook`](https://github.com/lgs1920/studio/commit/2b22b26e53dd2a70a9ad0b9f685b673798f477c1)

- Recorded automatically from Git history.

## 2026-12-26 — [`fix: fade Replay preparation animation`](https://github.com/lgs1920/studio/commit/d3b108ecea3318e3abc6473c196b85da388bf4bc)

- Recorded automatically from Git history.

## 2026-12-26 — [`feat: add configurable global fog layer`](https://github.com/lgs1920/studio/commit/a34ed92c35a39fd910bfec0d1da0b100ec3946e4)

- Recorded automatically from Git history.

## 2026-12-26 — [`docs: guard drawer lifecycle event handling`](https://github.com/lgs1920/studio/commit/9e2fb598972c6650752e0bc22636065a9ceef88e)

- Recorded automatically from Git history.

## 2026-12-26 — [`docs: explain bubbling drawer hide events`](https://github.com/lgs1920/studio/commit/437ec54d725e95843db9df086450d3e596a008b6)

- Recorded automatically from Git history.

## 2026-12-26 — [`feat: move snow settings to application scope`](https://github.com/lgs1920/studio/commit/de485c29ac0874adeef44e25e2806a53468375e1)

- Recorded automatically from Git history.

## 2026-12-27 — [`fix: place LGS scrollbar in right gutter`](https://github.com/lgs1920/studio/commit/9b02d4456a9d52e490453a45a30fc6423972574a)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: expand application weather controls and rendering`](https://github.com/lgs1920/studio/commit/aacec434a191ff9c9b63c358337b7fc0a4cd15d2)

- Recorded automatically from Git history.

## 2026-12-27 — [`docs: clarify Web Awesome settings row conventions`](https://github.com/lgs1920/studio/commit/f85c79a255e0b048129ba7afd8339e04d60d74f5)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: preview weather controls and export snow`](https://github.com/lgs1920/studio/commit/cd466d65c450b9e2c942fa1da7c535b8790fa096)

- Recorded automatically from Git history.

## 2026-12-27 — [`fix: apply overlays to active 3D base`](https://github.com/lgs1920/studio/commit/a6ebe2167e2e6eb8266c4e6acfa7a62cb0dc6a8e)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: allow editing Basic Replay dynamic stats`](https://github.com/lgs1920/studio/commit/cdc8ec89b336c0f187e5a9e0cc428baba1c41463)

- Recorded automatically from Git history.

## 2026-12-27 — [`fix: improve journey fog continuity`](https://github.com/lgs1920/studio/commit/5fb64261ea7ba8ae0ae0b3088fe9e4a088fac6d6)

- Recorded automatically from Git history.

## 2026-12-27 — [`docs: update weather TODO notes`](https://github.com/lgs1920/studio/commit/0d6c1b8b43ea07c349d2c355154c36c276a8a7ec)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: add weather settings to Replay preparation`](https://github.com/lgs1920/studio/commit/79bd3c4280bbeeb96d0d45f12545f155c2de148f)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: preview weather effects in camera adjustment map`](https://github.com/lgs1920/studio/commit/9423d653445f051482b02d7f3f1a8dc73c14bb66)

- Recorded automatically from Git history.

## 2026-12-27 — [`fix: reduce snow facets on terrain surfaces`](https://github.com/lgs1920/studio/commit/290a02dec4bae4580717ef492ee4b0bb794b5074)

- Recorded automatically from Git history.

## 2026-12-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/7a43627d17a344ab6456266e4bd0a5acc6acf011)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: preview cloud edits and sort layers by altitude`](https://github.com/lgs1920/studio/commit/bebd942a5a20042ab7f84b89a9871b75f4aa8401)

- Recorded automatically from Git history.

## 2026-12-27 — [`docs: trim completed weather TODO entries`](https://github.com/lgs1920/studio/commit/e72171e0e8967a41a631eca4aaebd293900ce2eb)

- Recorded automatically from Git history.

## 2026-12-27 — [`chore: add cloud type illustration assets`](https://github.com/lgs1920/studio/commit/131353ea1ee3aba9b12b1c220f624bff8939164e)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: add adjustable snow lighting controls`](https://github.com/lgs1920/studio/commit/03401767f27369abf46a360236425b73d58ba68c)

- Recorded automatically from Git history.

## 2026-12-27 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/cf36cc3b03d23d15297860d071a5d4dca8a5df2e)

- Recorded automatically from Git history.

## 2026-12-27 — [`feat: redesign cloud layer controls`](https://github.com/lgs1920/studio/commit/18cc31056727e7ff784d08012e767fbd9e0a6930)

- Recorded automatically from Git history.

## 2026-12-28 — [`fix: adapt snow relief shadows to brightness`](https://github.com/lgs1920/studio/commit/7d36116d95a8d9a7fc8a45fe8b07229524964940)

- Recorded automatically from Git history.

## 2026-12-28 — [`feat: refine cloud layer carousel`](https://github.com/lgs1920/studio/commit/7bf5489fa83634e28e267e9a47af6ad72a9d937c)

- Recorded automatically from Git history.

## 2026-12-28 — [`feat: refine cloud layer selection UI`](https://github.com/lgs1920/studio/commit/300da8d86b2c61c75967f12e16cd9cc5c9dd2622)

- Recorded automatically from Git history.

## 2026-12-29 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/ad90f405610a481e44bede30a22abbb2eff8bed8)

- Recorded automatically from Git history.

## 2026-12-29 — [`feat: add Mapterhorn imagery layer`](https://github.com/lgs1920/studio/commit/bd62edebedcf40491dad72a86526902fffa1c089)

- Recorded automatically from Git history.

## 2026-12-29 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/a51ad71d6a29446acec1523f757616b2ac44b8e9)

- Recorded automatically from Git history.

## 2026-12-29 — [`feat: add Cloud Atlas volumetric cloud POC`](https://github.com/lgs1920/studio/commit/1edf4f116c2af90f6be6243f617f1bd9b2f93124)

- Recorded automatically from Git history.

## 2026-12-29 — [`feat: merge Cloud Atlas volumetric cloud POC into 1.0.0`](https://github.com/lgs1920/studio/commit/41b7fbd941b5e5d576e9ed1d70e5c7bfd7cd49c8)

- Recorded automatically from Git history.

## 2026-12-29 — [`feat: improve cloud layer controls and rendering`](https://github.com/lgs1920/studio/commit/3878d0e091d67ca83e238bc0b5cd7d41766b54d1)

- Recorded automatically from Git history.

## 2026-12-30 — [`feat: add independent sun weather controls`](https://github.com/lgs1920/studio/commit/22fdfa8aeda07212ed9b3be5d6553f0aa89ad9c5)

- Recorded automatically from Git history.

## 2026-12-30 — [`fix: apply ambient lighting to journey fog`](https://github.com/lgs1920/studio/commit/6304cae12f9eda80257864a471ab5665704d07fd)

- Recorded automatically from Git history.

## 2026-12-30 — [`feat: render layered aurora curtains with adjustable colors and ground glow`](https://github.com/lgs1920/studio/commit/c6ceefc119ba04eec35c72a44f9c0867b16df116)

- Recorded automatically from Git history.

## 2026-12-30 — [`feat: add Journey Replay night lighting`](https://github.com/lgs1920/studio/commit/d72d48dbfec9779c68e5673a5ff5cf90d27994d5)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: expand weather and lighting controls`](https://github.com/lgs1920/studio/commit/03f1ff65138a1fe80c2e1c913056ed5fb1306665)

- Recorded automatically from Git history.

## 2026-12-31 — [`fix: disable terrain lighting with relief shadows`](https://github.com/lgs1920/studio/commit/571120123cc86ca96be95b830120fd64b3010ae3)

- Recorded automatically from Git history.

## 2026-12-31 — [`fix: improve cloud lighting and rendering`](https://github.com/lgs1920/studio/commit/4a55d8abc8bc3baba0b7cce027e0b5a6ffc588d4)

- Recorded automatically from Git history.

## 2026-12-31 — [`fix: refine sunrise cloud lighting`](https://github.com/lgs1920/studio/commit/a29dc332e613dd27cdaabd7127e41b266d7d5c4e)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: add sun framing to weather controls`](https://github.com/lgs1920/studio/commit/02914e74d635d86f665bc2b882296df72b7c03c9)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: add night lighting controls to Basic Replay`](https://github.com/lgs1920/studio/commit/020e9a05cb33e39d431b6025d38e24ed0574aeb3)

- Recorded automatically from Git history.

## 2026-12-31 — [`fix: clarify Replay duration units`](https://github.com/lgs1920/studio/commit/db56ab3d0fadc85b293f336fa7f851770452b870)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: add water masks to Mapterhorn terrain`](https://github.com/lgs1920/studio/commit/dbc2ba90c6235978845706612003365b6634f947)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: enhance cloud lighting and water effects`](https://github.com/lgs1920/studio/commit/cdbd89f6876f5b25b4f1dd3054d1e7512289045c)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: add Eiffel Tower lighting to Replay night view`](https://github.com/lgs1920/studio/commit/a73522f92c0d3623ca7e6033ab66b302c81cc93b)

- Recorded automatically from Git history.

## 2026-12-31 — [`feat: cache POI surface heights by terrain`](https://github.com/lgs1920/studio/commit/03e74eb9dc13ecb423c946119533eeb232eb9dbf)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add sunset blue sky and brilliance controls and tint clouds with sky colors`](https://github.com/lgs1920/studio/commit/7c9f99d9b429a4a326f0e7d970a8ff37c27c9aa5)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add dedicated Night View weather tab`](https://github.com/lgs1920/studio/commit/e127c4243ece670764009e4528f1c98b927cba29)

- Recorded automatically from Git history.

## 2027-01-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/90f5215e1e2bfc99fb5736c62acc9bf5b62f9b56)

- Recorded automatically from Git history.

## 2027-01-01 — [`fix: raise alternating aurora curtains`](https://github.com/lgs1920/studio/commit/27a7d3a04acb93c371f428a7907056c4b4002bc5)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: reorganize Daylight weather controls`](https://github.com/lgs1920/studio/commit/9b2f01116a8367f4c750091bb52d30582251be9f)

- Recorded automatically from Git history.

## 2027-01-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/b73407cc92d7598e9a44fb2b143a3c2dba1f78b2)

- Recorded automatically from Git history.

## 2027-01-01 — [`docs: remove completed cloud TODO note`](https://github.com/lgs1920/studio/commit/48fe330d990b8938fe91c6e1cc5ddebea7bab14d)

- Recorded automatically from Git history.

## 2027-01-01 — [`fix: prevent overflow in slider label columns`](https://github.com/lgs1920/studio/commit/b6c9fb3f63e77cf4a22259848a4cf1f6f186ca47)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add Replay lighting modes and departure time controls`](https://github.com/lgs1920/studio/commit/0c30c285f868100555698241af3de884ecd87428)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add global solar previews and lighting controls`](https://github.com/lgs1920/studio/commit/9bee1b144df96141486f047b6fd04156eedf6ce0)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add camera pivot positioning controls`](https://github.com/lgs1920/studio/commit/80c1ae22ca1bdfd4984da4d9372340aeb7580492)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: expand weather lighting previews`](https://github.com/lgs1920/studio/commit/23633416572c4fb237503e2a1d8a420b9519f775)

- Recorded automatically from Git history.

## 2027-01-01 — [`chore: update project dependencies`](https://github.com/lgs1920/studio/commit/5da33ece66d7907721a6f5a092be004cb5f791e8)

- Recorded automatically from Git history.

## 2027-01-01 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/a8313a105395cf10f85d57018926b7c05f0e88f9)

- Recorded automatically from Git history.

## 2027-01-01 — [`fix: apply manual Moon position to replay lighting`](https://github.com/lgs1920/studio/commit/8479d3fb3de5a5131c540b0d39518417fda14324)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: configure GPU quality during camera motion`](https://github.com/lgs1920/studio/commit/095e04e1b783875bcd43d5b9e4383f3840214568)

- Recorded automatically from Git history.

## 2027-01-01 — [`feat: add draggable camera pivot controls`](https://github.com/lgs1920/studio/commit/06b38bf58634ee4c0af2c0d459c3a773e633549c)

- Recorded automatically from Git history.

## 2027-01-02 — [`style: refine GPU settings controls`](https://github.com/lgs1920/studio/commit/5bf7bf104f7be0d61aa588d9e81bc8c330338e43)

- Recorded automatically from Git history.

## 2027-01-02 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/929d4c92cdaf57cfa2933ef7f733e76a1da72ef1)

- Recorded automatically from Git history.

## 2027-01-02 — [`fix: preserve Replay colors and light POI stops`](https://github.com/lgs1920/studio/commit/61f8fcf256e763099abc8288bc4ac288d13b431b)

- Recorded automatically from Git history.

## 2027-01-02 — [`Merge remote-tracking branch 'origin/1.0.0' into 1.0.0`](https://github.com/lgs1920/studio/commit/4817ee6c26fa3b16cf3249817a30ab3c4a0bff15)

- Recorded automatically from Git history.
