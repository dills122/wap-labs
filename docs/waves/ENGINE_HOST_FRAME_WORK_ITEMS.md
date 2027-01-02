# Engine-Host Frame Migration Work Items

Purpose: execution board for migrating Waves runtime/host integration to `EngineFrame` + `EngineInputEvent`.

Status keys:

- `todo`
- `in-progress`
- `blocked`
- `done`

Archive:

- `docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS_ARCHIVE.md`

## Program Guardrails

1. Keep changes layered:

- engine runtime logic in `engine-wasm/`
- host rendering/input wiring in `browser/` and `engine-wasm/host-sample/`
- no WBXML parsing in host TypeScript

2. Contract-first policy:

- update contract surfaces before implementation cutover
- keep native and wasm behavior aligned

3. Determinism policy:

- preserve deterministic navigation, focus, and frame output ordering
- no host-timing dependent layout logic

4. Scope policy:

- no broad refactor bundles; deliver phased, testable slices

## Ticket Template

1. `ID`
2. `Status`
3. `Depends On`
4. `Files`
5. `Build`
6. `Tests`
7. `Accept`
8. `Notes` (optional)

## Phase F0: Contract and API Introduction

### F0-01 Define canonical frame/input contract types

1. `Status`: `done`
2. `Depends On`: none
3. `Files`:

- `engine-wasm/engine/src/render/*`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/src-tauri/src/contract_types.rs`
- `browser/src-tauri/src/bin/generate_contracts.rs`

4. `Build`:

- Add additive types for:
  - `EnginePresentationFrame` with ordered rows/segments, focus/selection, and affordances
  - `EngineInputEvent`
- Keep the Tauri-owned `EngineFrame` only as a transitional snapshot/render/presentation envelope.
- Defer `EngineCommand`; no command queue was required for the stable F0 boundary.
- Keep legacy `RenderList` contract available.

5. `Tests`:

- contract generation succeeds
- TypeScript compile in `browser/frontend`

6. `Accept`:

- New frame/input types are exported in Rust and TS contracts without breaking current hosts.

8. `Notes`:

- WBP-06 v1 uses engine-owned `EnginePresentationFrame` and `EngineInputEvent` DTOs. The host-owned
  `EngineFrame` remains a transitional envelope containing snapshot, legacy render output, and the
  canonical presentation payload; it does not own presentation semantics.
- Logical `primary`, `task`, and `back` associations avoid vendor-specific physical key claims.

### F0-02 Add additive engine APIs with compatibility wrappers

1. `Status`: `done`
2. `Depends On`: `F0-01`
3. `Files`:

- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/src-tauri/src/lib.rs`
- `browser/contracts/generated/engine-host.ts`

4. `Build`:

- Add:
  - `renderFrame()`
  - `handleInput(event)`
- Keep:
  - `render()`
  - `handleKey()`
- Implement wrapper behavior so outputs stay equivalent for key-only flow.

5. `Tests`:

- `cd engine-wasm/engine && cargo test`
- `cd browser/src-tauri && cargo test`

6. `Accept`:

- Old and new APIs return equivalent behavior for existing fixtures and key sequences.

8. `Notes`:

- Native and WASM `renderFrame()`/`handleInput()` share the legacy layout, key, and task execution
  paths. Action activation is bound to the current frame identity and rejects stale input before
  mutation.

### F0-03 Contract drift guardrails for frame/input interfaces

1. `Status`: `done`
2. `Depends On`: `F0-01`
3. `Files`:

- `scripts/` (new contract drift check)
- `.github/workflows/*`
- `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`

4. `Build`:

- Add CI check that generated TS contracts are in sync with Rust contract types.

5. `Tests`:

- intentional drift causes CI/check failure

6. `Accept`:

- contract changes cannot merge with stale generated outputs.

8. `Notes`:

- The existing CI `contracts:check` lanes now regenerate the frame/input Rust projections for both
  `engine-wasm/contracts/generated/runtime-dtos.ts` and browser host/command contracts. The
  Tauri generated schema gate covers the added command allowlist.

## Phase F1: Host Rendering Migration

### F1-01 WASM host sample frame renderer adoption

1. `Status`: `done`
2. `Depends On`: `F0-02`
3. `Files`:

- `engine-wasm/host-sample/renderer.ts`
- `engine-wasm/host-sample/main.ts`
- `engine-wasm/README.md`

4. `Build`:

- Consume `renderFrame()` and draw from frame contract.
- Keep behavior and appearance stable.

5. `Tests`:

- host sample manual fixture checks

6. `Accept`:

- sample no longer depends on legacy `RenderList` call path.

8. `Notes`:

- Implemented by PR `#519`; the host sample now consumes `renderFrame()` presentation rows while
  retaining equivalent focus and softkey behavior.

### F1-02 Tauri frontend viewport migration to Canvas2D

1. `Status`: `done`
2. `Depends On`: `F0-02`
3. `Files`:

- `browser/frontend/src/app/browser-shell-template.ts`
- `browser/frontend/src/app/browser-presenter.ts`
- `browser/frontend/src/styles.css`
- `browser/frontend/src/app/browser-presenter.test.ts`

4. `Build`:

- replace HTML line injection viewport path with canvas renderer adapter.
- preserve skeleton, status, and timeline UX.

5. `Tests`:

- `pnpm --dir browser/frontend test`
- `pnpm --dir browser/frontend build`

6. `Accept`:

- viewport rendering no longer uses `innerHTML` for deck content.
- draw output parity remains stable for local fixtures.

8. `Notes`:

- Implemented by PR `#520`; the Tauri frontend uses the Canvas2D renderer and a synchronized
  semantic viewport projection for accessibility and deterministic test harnesses.
- PR `#527` subsequently added the defensive host-output cap and single-pass bounded engine frame
  construction without reopening this completed migration ticket.

### F1-03 Navigation-state integration with frame rendering

1. `Status`: `done`
2. `Depends On`: `F1-02`
3. `Files`:

- `browser/frontend/src/app/navigation-state.ts`
- `browser/frontend/src/app/browser-controller.ts`
- `browser/frontend/src/app/navigation-state.test.ts`

4. `Build`:

- keep render/snapshot sequencing deterministic with `engineRenderFrame`.

5. `Tests`:

- navigation-state tests cover render-after-load and render-after-input ordering.

6. `Accept`:

- no regressions in load/fetch/back/external-intent flows.

8. `Notes`:

- `NavigationHooks.onFrame` is the single committed-frame publication boundary; snapshot and render
  projections come from the same accepted `EngineFrame`.
- Load, input, Back, timer, and clear-intent paths consume the existing atomic frame-returning host
  APIs. Generation checks suppress cancelled and stale completions before publication.
- Host-history Back stages its deck load and optional card restoration, then publishes only the
  final restored frame.
- Focused sequencing evidence is in `navigation-state.frame.test.ts` and
  `browser-controller.timer.test.ts`; the existing navigation/controller suites retain local,
  network, reload, same-deck, Back, cancellation, and external-intent coverage.

## Phase F2: Input Event Expansion

### F2-01 Add click event path with deterministic hit resolution

1. `Status`: `done`
2. `Depends On`: `F0-02`
3. `Files`:

- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/engine/src/layout/*`
- `browser/frontend/src/app/browser-controller.ts`
- `engine-wasm/host-sample/main.ts`

4. `Build`:

- add host click -> `EngineInputEvent::Click` routing.
- engine resolves click through frame/hit regions, not host-side link lookup.

5. `Tests`:

- engine fixture tests for click-target determinism
- host integration tests for click navigation

6. `Accept`:

- click activation behavior matches keyboard activation targets.

8. `Notes`:

- Frame contract version 2 adds ordered half-open logical hit regions and frame-bound
  `EngineInputEvent::Click { frameId, x, y }`. The engine resolves the advertised `focus:*`
  action and retains stale-frame rejection before mutation.
- Canvas and host-sample adapters convert scaled pointer pixels into the engine column/row grid
  without link, control, or WML lookup. Wrapped links, input/select controls, empty space,
  boundaries, frame mismatch, native/WASM parity, and keyboard-equivalent outcomes are covered by
  focused tests and the `F2-01` executable story.

### F2-02 Add scroll event path and viewport offset semantics

1. `Status`: `done`
2. `Depends On`: `F2-01`
3. `Files`:

- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/frontend/src/app/browser-controller.ts`

4. `Build`:

- support `EngineInputEvent::Scroll`.
- define deterministic scroll clamping and frame offset behavior.

5. `Tests`:

- scroll boundary and repeatability tests in engine.

6. `Accept`:

- identical event traces produce identical visible frame windows.

8. `Notes`:

- Frame contract version 3 adds a neutral 20-row Class C reference window with `offsetRow` and
  `contentRows`; presentation rows and hit regions are projected relative to the visible window.
- `EngineInputEvent::Scroll { frameId, deltaRows }` is stale-frame protected and clamps signed row
  deltas to the content bounds. Browser and host-sample wheel adapters normalize each physical
  wheel event to one row without inspecting deck content.
- Native boundary, repeatability, click-after-scroll, browser integration, and the `F2-02`
  executable story cover the acceptance path.

### F2-03 Softkey/input abstraction alignment

1. `Status`: `done`
2. `Depends On`: `F2-01`
3. `Files`:

- `browser/frontend/src/app/keyboard.ts`
- `browser/frontend/src/app/browser-controller.ts`
- `engine-wasm/contracts/wml-engine.ts`

4. `Build`:

- map host keyboard/buttons into unified `EngineInputEvent` path.
- keep legacy key APIs as compatibility layer until cutover.

5. `Tests`:

- keyboard and control-button regression tests.

6. `Accept`:

- single input abstraction path is used in host application code.

8. `Notes`:

- Browser keyboard intents and the Up, Select, and Down controls now construct
  `EngineInputEvent::Key` and use the same local/network `handleInput` frame path as pointer input.
- The native/WASM `handleKey` methods and navigation-state key adapter remain compatibility
  surfaces until F4; primary browser-controller code no longer calls them.
- Browser integration coverage asserts physical keyboard and control-button parity, the absence of
  legacy key-command calls, direct committed-frame publication, and existing failure/cancellation
  behavior. The `F2-03` Waves executable story covers button and keyboard sources.

### F2-04 Scroll the display with Up and Down

1. `Status`: `done`
2. `Depends On`: `F2-02`, `F2-03`
3. `Files`:

- `engine-wasm/engine/src/nav/mod.rs`
- `engine-wasm/engine/src/nav/scroll.rs`
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/engine_runtime_internal.rs`
- `engine-wasm/engine/src/engine_runtime_internal/viewport.rs`
- `engine-wasm/engine/src/engine_tests/mod.rs`
- `engine-wasm/engine/src/engine_tests/f2_04_key_scroll.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `engine-wasm/contracts/README.md`
- `engine-wasm/examples/source/f2-04-key-scroll.wml`
- `engine-wasm/examples/source/f2-04-key-scroll.flow.json`

4. `Build`:

- Up and Down move focus to the next link or field when it is on the display or one row beyond it.
  Otherwise they scroll one row, and they wrap only after the whole card has been read.
- OK on an item that is not on the display scrolls to it and does nothing else. A second OK acts.
- Opening, typing into, or refusing a field shows it. A select that is not shown does not open.
- Keys and the presentation frame read one row window, so they cannot disagree.

5. `Tests`:

- a seeded sweep of the scroll rule over random layouts and display heights
- engine tests for keys, OK, fields, selects, and a card that cannot be laid out
- native/WASM frame parity over one key sequence
- the `F2-04` executable story in the host sample and in Waves

6. `Accept`:

- Every row and every focusable item of a card can be reached with Up and Down alone.
- No key acts on an item that is not on the display, unless the card cannot be laid out.
- A card that fits on the display behaves as it did before.

8. `Notes`:

- Additive delta over `F2-02`, which covers wheel scrolling only. Plan:
  `docs/waves/BENCH_ENGINE_DISPLAY_PLAN.md`, Part A.
- No change to the frame contract version, the generated contracts, or the size of the display.
- Evidence: `cargo test nav::scroll` and `cargo test f2_04` in `engine-wasm/engine`,
  `wasm-pack test --node engine-wasm/engine --features wasm-bindings`, and `pnpm test:story F2-04`.
- A refused field is shown whichever control, click, or timer tried to commit it. Rolling back a
  task also restores the scroll offset, so the shared task path shows the field again afterwards. A
  task that fails for another reason leaves the display where it was.
- A card whose layout panics keeps the old keys, as one that exceeds the layout limits does. A card
  that is laid out but whose frame exceeds the 2 MiB output limit does not: its keys scroll unseen,
  and OK on a hidden item takes two presses.
- Follow-ups in `docs/wml-engine/work-items.md`: `C5-10`, because `commitFocusedSelectEdit`,
  `commitFocusedInputEdit`, and a click on another item still commit an edit that is not on the
  display; and `C5-11`, because a click goes on into a card that the select's `onpick` task opened.
  This ticket changed one case of the second: if the focus it carries lands on a link below that
  card's first screen, the display now scrolls to the link, where before the link was followed.

## Phase F3: Engine Internal Boundary Split

### F3-01 Separate layout and paint phases

1. `Status`: `todo`
2. `Depends On`: `F0-02`
3. `Files`:

- `engine-wasm/engine/src/layout/*`
- `engine-wasm/engine/src/render/*`
- `engine-wasm/engine/src/lib.rs`

4. `Build`:

- move draw-command emission into paint pass over layout output.
- preserve current command ordering and focus semantics.

5. `Tests`:

- existing render snapshot tests
- new tests for layout-output determinism independent from paint

6. `Accept`:

- layout and paint responsibilities are explicit and test-covered.

### F3-02 Frame snapshot parity harness (native + wasm)

1. `Status`: `todo`
2. `Depends On`: `F3-01`
3. `Files`:

- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/engine/tests/*` (new if needed)
- `docs/waves/SPEC_TEST_COVERAGE.md`

4. `Build`:

- add parity-critical snapshots for `renderFrame` and input traces.

5. `Tests`:

- `cd engine-wasm/engine && cargo test`

6. `Accept`:

- frame and navigation parity is verified across targets for critical flows.

## Phase F4: Cutover and Legacy Removal

### F4-01 Remove legacy render/input API from host paths

1. `Status`: `todo`
2. `Depends On`: `F1-03`, `F2-03`, `F3-02`
3. `Files`:

- `browser/frontend/src/*`
- `engine-wasm/host-sample/*`
- `browser/contracts/generated/*`
- `engine-wasm/contracts/wml-engine.ts`

4. `Build`:

- stop calling legacy `render()`/`handleKey()` in host code.
- retain compatibility only where needed for transition windows.

5. `Tests`:

- browser frontend tests/build
- host-sample smoke checks

6. `Accept`:

- all active hosts run on frame/input API path.

### F4-02 Legacy contract and wrapper removal (final)

1. `Status`: `todo`
2. `Depends On`: `F4-01`
3. `Files`:

- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/src-tauri/src/contract_types.rs`
- `browser/src-tauri/src/bin/generate_contracts.rs`
- docs references to legacy API

4. `Build`:

- remove legacy `RenderList`/`DrawCmd` wrappers and key-only APIs when no longer used.

5. `Tests`:

- engine, browser frontend, and tauri host tests/builds

6. `Accept`:

- contract surface is single-path (`EngineFrame` + `EngineInputEvent`) and documented.

## Program Tracking

Cross-reference docs:

- migration architecture: `docs/waves/ENGINE_HOST_FRAME_MIGRATION_PLAN.md`
- waves integration board: `docs/waves/WORK_ITEMS.md`
- maintenance board: `docs/waves/MAINTENANCE_WORK_ITEMS.md`

Completion gate:

- all `F0-F4` tickets marked `done`
- parity gates in `docs/waves/SPEC_TEST_COVERAGE.md` updated and passing
- contract mapping updated in `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`
