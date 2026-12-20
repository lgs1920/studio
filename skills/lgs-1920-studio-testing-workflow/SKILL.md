---
name: lgs-1920-studio-testing-workflow
description: Create, repair, and run reliable LGS1920 tests with Vitest, React Testing Library, jsdom, and store contract tests. Use for regressions, interactive components, rendering lifecycles, async state, and capture workflows.
---

# Testing Workflow

Use this skill whenever a feature or bug fix changes behavior. Read neighboring tests and the affected implementation before writing assertions.

When a change affects behavior or an exported API, search for every relevant test contract before editing: module mocks, mock classes, spies, fixture builders, static guardrail allowlists, snapshots, and source-based CSS assertions. Keep mocks and fixtures aligned with the real implementation's API and semantics, and update all affected contracts instead of stopping after the reported test passes.

## Reconcile tests after implementation changes

Treat a failing test as evidence to check against the intended behavior, not as proof that either the product or the test is wrong. Compare the failure with the approved request, the changed implementation, and neighboring consumers before editing either side.

- If the implementation violates the intended behavior, fix the implementation and keep the regression assertion.
- If the behavior or API deliberately changed, update every affected contract, including assertions, mocks, fixtures, and helpers, while preserving coverage of the new observable behavior.
- If the failure is unrelated, pre-existing, environment-specific, or caused by test isolation, reproduce and classify it separately. Do not weaken or delete its assertion to make the current change pass.

After the final implementation or test edit, rerun the focused tests and the affected Vitest project against the final working tree. A targeted pass does not establish that the affected project passes. For a broad run that fails, save the complete output and report exact pass/fail counts, affected files, unhandled errors, and the known status of each failure group.

Before any real-browser test, visual check, or screenshot, apply
[Reliable Studio Browser Tests](../lgs-1920-studio-browser-webgl/SKILL.md). Require its WebGL 2 render preflight
before loading Studio. A separate Playwright or Vitest browser must pass the same check in its own browser
process with the verified launch configuration. DOM-only unit and jsdom tests do not need this preflight.

Workflow:

1. Reproduce the behavior with the smallest realistic test.
2. Classify the test in the matching Vitest project (`unit`, `ui`, or `integration`) and keep environment-dependent tests out of the unit project.
3. Test observable behavior rather than implementation details.
4. For React, cover user interaction, disabled or loading state, cleanup, and rerender or replacement.
5. For Valtio, cover proxy shape, defaults, mutation boundaries, hydration, persisted-versus-transient state, and derived refresh timing.
6. For widgets, cover hide/show, rehydration, selection clearing, stacking order, board isolation, and capture visibility when relevant.
7. For Replay and capture, cover the preparation timeline projection, camera preparation, state transitions, synchronization, latest-request-wins scrubbing, cancellation, and final cleanup.
8. For asynchronous tests, prefer explicit completion signals. Use microtasks for synchronous callback delivery and fake timers only for behavior that depends on a controlled clock or scheduler. Do not add arbitrary sleeps or chained animation-frame promises merely to wait for rendering.
9. Restore fake timers, globals, browser API stubs, observers, event listeners, DOM nodes, and module mocks in test cleanup. A failure that disappears with `--no-file-parallelism` is a test-isolation defect to investigate, not an assertion to weaken.
10. Run focused tests, then each affected project against the final working tree with the intended CI parallelism. Run expensive Vitest projects sequentially to avoid resource contention. If a test times out during concurrent project runs, rerun it or its project in isolation before changing its timeout or synchronization. Run `bun run lint`, `bun run typecheck`, `bun run build`, and `bun run test:lint-config` when the change affects shared configuration, test infrastructure, or build behavior.

Prefer deterministic fixtures and fake timers only when necessary. Do not weaken assertions merely to make a regression pass. Never run `bun run dev`.
