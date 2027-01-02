# WaveNav Engine Work Items (Execution Board)

Purpose: convert the phase plan into PR-sized implementation tickets for immediate execution.

Status keys:

- `todo`
- `in-progress`
- `blocked`
- `done`

Archive:

- `docs/wml-engine/work-items-archive.md`

## Current Execution Scope

The first usable WML form lane is now landed. Active engine focus should shift back to runtime fidelity and deferred capability closure:

- deterministic history/context fidelity
- timer/dialog runtime semantics
- stable native/wasm parity for active runtime surfaces
- planning-ready debug boundary contracts before fresh host-boundary migration work

Keep wider Phase B+/C expansion deferred unless it directly serves the active runtime-compliance lane.

## Next In Line (Cross-Project Alignment Refresh)

With WML-2 and its WML-205 residual error-handling gate complete, current
aligned engine priorities are:

1. Preserve the generated `WML-201` evidence projection. Machine-derived fact:
   WML-201 has 180 direct clauses: 177 selected WML clauses plus 3 WAE composition clauses.
2. Preserve completed `WML-202` 30/30, `WML-203` 68/68, `WML-204` 23/23,
   and `WML-205` 3/3 direct-clause evidence without reopening their history.
3. Preserve completed `WML-302` variable/setvar evidence (20/20 directly
   mapped clauses) and `WML-303` task/event/BACK precedence evidence (27/27),
   plus completed `WML-305` native timer lifecycle evidence (10/10).
4. Preserve WML-205 failure atomicity and keep host fetching outside the engine.
5. Preserve the completed `D0-01` baseline and the `W1-06` boundary; keep
   `M1-03` non-preemptive unless it directly unblocks the active WML-3 baton.

Source of truth for these items:

- `docs/waves/MAINTENANCE_WORK_ITEMS.md`

## Committed Sprint Alignment (2026-03-04)

Current committed sequence for engine-impacting compliance work:

1. `A5-01` history entry fidelity.
2. `R0-02` inter-card process-order conformance support.
3. `R0-03` history/context fidelity closure support.
4. `W0-06` bytecode verification gates.
5. Stretch: `W1-02` structural verification closure.

Execution plan reference:

- `docs/waves/SPRINT_PLAN_2026-03_MASTER_PRIORITIZED.md` (cross-lane canonical priority plan)
- `docs/waves/SPRINT_PLAN_2026-03_BEDROCK_COMPLIANCE.md`

## Demoability Requirement

For any newly implemented, demoable feature:

- add a new `engine-wasm/examples/source/*.wml` fixture, or
- update an existing shared example that directly exercises the new behavior.

Every completed ticket with host-visible behavior should note which example covers it.
Each example metadata block must include:

- work item and/or spec IDs (`work-items`, `spec-items`)
- brief `description` and `goal`
- `testing-ac` checklist steps for deterministic manual verification

When behavior is stable enough for automated browser replay, add an optional adjacent
`*.flow.json` companion and validate it with `pnpm test:story <work-item-or-spec-id>`.

## Ticket Template

Use this shape for any new ticket:

1. `ID`: stable id (`A1-01`, `A2-02`, etc.)
2. `Requirement IDs`: links to `requirements-matrix.md`
3. `Status`
4. `Depends On`
5. `Files`
6. `Build`
7. `Tests`
8. `Accept`

## Traceability Rule

- Every ticket must map its `Requirement IDs` to Waves requirement IDs using:
  - `docs/wml-engine/requirements-matrix.md` ("Waves Traceability Mapping")
  - `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md`
  - `docs/waves/WAE_SPEC_TRACEABILITY.md` (where applicable)
- Any contract-impacting ticket must also update:
  - `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`
  - `docs/waves/SPEC_TEST_COVERAGE.md`

## Ticket Lifecycle Guardrail

- Do not rewrite `done` tickets to a non-done status during later audits.
- When spec gaps are discovered in previously completed areas, create additive follow-up tickets that reference the completed ticket in `Depends On` and notes.

## Phase A Implementation Queue

Completed Phase A (`A1` through `A4`) tickets are archived in:

- `docs/wml-engine/work-items-archive.md`

## Compliance Follow-up Queue (Additive; Do Not Reopen `done` Tickets)

Completed compliance follow-up ticket `A5-02` is archived in:

- `docs/wml-engine/work-items-archive.md`

### A5-01 History entry fidelity follow-up

1. `Requirement IDs`: `WML-R-008`
2. `Status`: `done`
3. `Depends On`: `A2-03`
4. `Files`:
- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/engine/src/runtime/*`
- `browser/contracts/transport-app.ts`
- `browser/frontend/src/session-history.ts`
- `browser/frontend/src/app/navigation-state.ts`
- `engine-wasm/contracts/wml-engine.ts`
5. `Build`:
- Expand history entries from card-index-only behavior to spec-shaped request identity entries (absolute URL, method, post data, request metadata).
- Preserve deterministic back behavior across in-deck and fetched-deck transitions.
6. `Tests`:
- Add history fixture tests for repeated URL entries, method-aware back behavior, and deterministic restore snapshots.
7. `Accept`:
- Back behavior is deterministic and history entries preserve required request identity fields.
8. `Notes`:
- Compliance delta for `A2-03` without changing its completed status.
- Evidence:
  - Engine in-deck history/back semantics remain covered in `engine-wasm/engine/src/engine_tests/actions_timers.rs` (`navigate_back_restores_previous_card`, `navigate_back_returns_false_when_history_empty`) and `engine-wasm/engine/src/engine_tests/traces_public_api.rs` (`m1_02_handle_key_render_and_navigate_back_public_api_flow`).
  - Browser request-shaped host history coverage landed in `browser/frontend/src/session-history.test.ts`, `browser/frontend/src/app/navigation-state.load.test.ts`, and `browser/frontend/src/app/navigation-state.history.test.ts`, including repeated-URL entries, method-aware/post-aware replay, and deterministic restore/fallback behavior.

### A5-03 WML timer lifecycle runtime follow-up

1. `Requirement IDs`: `WML-R-014`
2. `Status`: `done`
3. `Depends On`: `A5-02`
4. `Files`:
- `engine-wasm/engine/src/engine_runtime_internal/timers.rs`
- `engine-wasm/engine/src/engine_tests/wml_305_timers.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/frontend/src/app/engine-timer-runtime.ts`
- `engine-wasm/examples/source/wml-305-timer-lifecycle.*`
5. `Build`:
- Implement `<timer>` lifecycle semantics (card-entry start, card-exit stop, refresh resume, ontimer dispatch, invalid timeout ignore).
- Keep timer ownership in runtime semantics; host only supplies timing capability plumbing.
6. `Tests`:
- Deterministic simulated clock tests for start/stop/resume/expire.
- Native/WASM boundary, exact browser wakeup, and executable host/Waves story coverage.
7. `Accept`:
- Timer behavior is deterministic and card-scoped under navigation and refresh paths.
- All 10 directly mapped WML-305 clauses are implemented with a 5-parent, zero-gap focused pack.
8. `Notes`:
- Distinct from WaveScript timer hostcalls tracked in `docs/waves/WORK_ITEMS.md`.

### A5-04 Minimal WML text-input interaction baseline

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `done`
3. `Depends On`: `A5-02`, `T0-30`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/src/layout/*`
- `engine-wasm/engine/tests/fixtures/*`
- `engine-wasm/contracts/wml-engine.ts`
5. `Build`:
- parse and retain text-input field metadata as runtime-owned controls instead of submit-only metadata
- implement deterministic focus, enter-edit, commit, and cancel behavior for text inputs in the constrained viewport
- render active field values and focus state through the existing engine output contract
- keep field state authoritative in the engine so browser glue remains input/event plumbing only
6. `Tests`:
- fixture matrix for text-input focus traversal, edit commit, edit cancel, and variable updates
- native/wasm parity checks for rendered field state and submit metadata
7. `Accept`:
- login/register-style text fields are editable in the viewport and their committed values survive re-render and submit preparation
- On native and WASM, pressing Enter on a focused required input with an accept action rejects both untouched and cleared empty values. The field stays editable and the engine emits no POST intent.
8. `Notes`:
- first ticket is intentionally text-input only; defer select controls and mask-edge semantics
- Evidence:
  - engine input edit lifecycle + maxlength + postfield payload feed tests in `engine-wasm/engine/src/engine_tests/navigation_metadata.rs` and `engine-wasm/engine/src/engine_tests/actions_timers.rs`
  - host command/render integration tests in `browser/src-tauri/src/tests/tauri_commands.rs`

### A5-05 WML select/option interaction baseline

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `done`
3. `Depends On`: `A5-04`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/src/layout/*`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- add runtime representations for `select` and `option`
- implement deterministic focus, choice cycling, commit, and cancel behavior
- preserve option ordering and selected state in engine-owned form state
6. `Tests`:
- fixtures for default-selected option, user choice changes, cancel behavior, and rendered selection state
7. `Accept`:
- select controls can be navigated and updated without host-owned form state
8. `Notes`:
- keep baseline scope to single-select behavior unless live decks force a broader cut
- Landed in `#108` with deterministic select edit lifecycle, render integration, host command coverage, and local example fixtures.

### A5-06 Form-state submit integration hardening

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `done`
3. `Depends On`: `A5-04`, `A5-05`, `T0-30`
4. `Files`:
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- make engine-owned field state the single source of truth for `postfield` resolution at submit time
- harden substitution timing, empty/default field behavior, and deterministic postfield ordering after interactive edits
6. `Tests`:
- fixtures proving edited values, untouched defaults, and empty values yield deterministic submit payloads
- parity tests for native/wasm request metadata snapshots
7. `Accept`:
- interactive viewport edits are reflected in the exact submit metadata emitted by the engine contract
8. `Notes`:
- this closes the gap between editable controls and the already-landed native transport `POST` path
- Closed for the active MVP lane via native/browser submit coverage and deterministic engine-owned field-state resolution across the merged form/browser hardening series.

### B5-01 Input mask and commit semantics conformance follow-up

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `done`
3. `Depends On`: `A5-02`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Add minimum-conformance input object behavior: mask validation at commit, invalid commit rejection without variable mutation, deterministic initialization order.
6. `Tests`:
- Input mask fixture matrix including invalid-mask-ignore and empty-string commit rules.
7. `Accept`:
- Input/form commit flow is deterministic and spec-aligned for baseline text input semantics.
8. `Notes`:
- Additive follow-up over Phase C planning scope to close compliance-critical gaps earlier.
- Basic Latin mask codes, escaped literals, invalid-mask fallback, emptyok precedence, rejection atomicity, maxlength, password display, and document-order name/value initialization are implemented with native/WASM parity and executable story evidence.
- Input vdata references now validate and evaluate with exact CDATA, literal-dollar, undefined-variable, case-sensitive-name, and conversion behavior. Non-selected language repertoires remain separate from this completed Class C baseline.

### B5-02 Inline flow layout conformance follow-up

1. `Requirement IDs`: `WML-R-021`, `WML-R-023`
2. `Status`: `todo`
3. `Depends On`: `A3-01`, `A3-02`, `M1-07`
4. `Files`:
- `engine-wasm/engine/src/layout/flow_layout.rs`
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/node.rs`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Remove forced line resets between inline text/link segments so mixed inline content composes in one flow stream.
- Represent inline `<br>` as a hard line-break token in inline layout (not a synthetic space).
- Preserve one logical focus index per link while allowing wrapped link chunks to span lines.
6. `Tests`:
- Add fixtures for mixed text/link/text on one line and overflow-wrap behavior.
- Add fixture where inline `<br>` appears inside `<p>` and assert mandatory line break.
7. `Accept`:
- Inline paragraph output matches spec-equivalent flow for mixed runs and `<br>` behavior.
8. `Notes`:
- Spec anchor refs: WAP-191 section `9.9` and section `11.8.4` (br line-break mandate).

### B5-03 Paragraph mode/alignment semantics follow-up

1. `Requirement IDs`: `WML-R-022`, `WML-R-026`
2. `Status`: `todo`
3. `Depends On`: `B5-02`
4. `Files`:
- `engine-wasm/engine/src/layout/flow_layout.rs`
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/card.rs`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Parse and retain paragraph `mode` and `align` attributes.
- Implement card-local default inheritance for wrap/alignment across significant paragraphs.
- Enforce `nowrap` behavior and add deterministic handling for `&nbsp;` and optional soft-hyphen break points.
6. `Tests`:
- Add paragraph-mode fixture matrix (`wrap`, `nowrap`, inherited mode, mixed significant/insignificant paragraphs).
- Add non-breaking-space and soft-hyphen fixtures.
7. `Accept`:
- Paragraph layout mode/alignment behavior is deterministic and matches section 11.8.3 expectations.
8. `Notes`:
- Spec anchor refs: WAP-191 section `11.8.3` (paragraph wrap/alignment + white-space break rules).

### B5-04 Rows that `<br/>` takes in wrapped and `nowrap` text

1. `Requirement IDs`: `WML-R-022`, `WML-R-023`
2. `Status`: `todo`
3. `Depends On`: `M1-07`
4. `Files`:
- `engine-wasm/engine/src/layout/flow_layout.rs`
- `engine-wasm/engine/tests/engine_model/model.rs`
5. `Build`:
- Decide from the specification how many rows `<br/>` takes after text, and whether `mode` may change that. Record the decision and the sentence that it rests on here.
- Make wrapped and `nowrap` text follow the decision.
6. `Tests`:
- Native/WASM fixtures for both decks in the notes, for `<br/>` at the start and end of a paragraph, and for two in a row.
- If the decision changes wrapped text, update `inline_break_forces_a_hard_line_break_between_segments` and `Model::page` in the files above.
7. `Accept`:
- On native and WASM, `<br/>` takes the decided number of rows in each mode, and a test names the clause for it.
8. `Notes`:
- The two modes disagree today, on native and WASM alike. This ticket does not say which is right.
  - `<p mode="wrap">one<br/>two</p>` draws `one` on row 0 and `two` on row 2. Row 1 is empty. A paragraph without `mode` does the same.
  - `<p mode="nowrap">one<br/>two</p>` draws `one` on row 0 and `two` on row 1.
- The wrapped case is pinned by the older test `inline_break_forces_a_hard_line_break_between_segments` in `engine-wasm/engine/src/layout/flow_layout.rs`, which expects rows 0 and 2.
- Evidence to start from: clause `WML-CL-BR-LINE-BREAK` in the `WML-201` context pack, WAP-191_104 section `11.8.4`. The pack sums it up as "End the current rendered line at br and continue on the following line", which does not say whether a row may stay empty. Its parent row `WML-C-24` lists the older test as evidence.
- Related: `B5-02` also covers `<br/>`, but not the number of rows. Until this is decided, the model in `engine-wasm/engine/tests/engine_model` expects what wrapped text does today. It does not generate `nowrap` text.

### C5-01 Table element rendering semantics follow-up

1. `Requirement IDs`: `WML-R-024`
2. `Status`: `todo`
3. `Depends On`: `M1-07`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/node.rs`
- `engine-wasm/engine/src/layout/flow_layout.rs`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Parse `table`/`tr`/`td` structure with required `columns` attribute.
- Implement row normalization semantics: pad missing cells and aggregate overflow cells into the last column with single inter-word separator.
- Provide deterministic rendering fallback suitable for small displays.
6. `Tests`:
- Add table fixtures covering exact columns, underflow row padding, overflow row aggregation, and alignment designator handling.
7. `Accept`:
- Table behavior is deterministic and follows section 11.8.5-11.8.8 structure rules.
8. `Notes`:
- Spec anchor refs: WAP-191 section `11.8.5` through `11.8.8`.

### C5-02 Preformatted text semantics follow-up

1. `Requirement IDs`: `WML-R-025`
2. `Status`: `todo`
3. `Depends On`: `B5-03`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/node.rs`
- `engine-wasm/engine/src/layout/flow_layout.rs`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Parse `<pre>` blocks and preserve preformatted text intent in runtime nodes.
- Implement best-effort preformatted rendering behavior: preserve internal whitespace and optionally disable auto-wrap.
6. `Tests`:
- Add `pre` fixtures with significant spacing and long-line behavior across viewport widths.
7. `Accept`:
- Preformatted content renders deterministically with preserved spacing semantics.
8. `Notes`:
- Spec anchor refs: WAP-191 section `11.8.9` (`xml:space="preserve"` and best-effort preformatted behavior).

### C5-03 Deck structure and metadata semantics completion

1. `Requirement IDs`: `WML-R-010`, `WML-R-018`
2. `Status`: `done`
3. `Depends On`: `M1-07`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/deck.rs`
- `engine-wasm/engine/src/runtime/card.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Parse and retain `head`, `template`, `access`, and `meta` structures needed for runtime semantics and host policy hooks.
- Parse/retain `card` context attributes (`newcontext`, `ordered`) with deterministic defaults and exposure paths.
- Enforce deterministic validation for duplicate/invalid `meta` constraints where applicable.
6. `Tests`:
- Fixture matrix for head/template inheritance, card context defaults, and meta constraint validation.
7. `Accept`:
- Deck metadata required for policy/navigation semantics is available and stable across native/wasm targets.
8. `Notes`:
- Spec anchor refs: WAP-191 section `11.3` through `11.5`, section `10.2`.
- Progress: WML root/head ordering, access uniqueness/retention, and ordered meta
  validation/retention are directly tested across native and WASM entry paths.
- Referring-URI access defaults/matching are enforced before deck transition at the
  engine/host boundary; root/card language and `newcontext`/`ordered` metadata are
  retained and exposed across native/WASM/host contracts.
- Card event/timer/content grammar, source render order, and go-only newcontext reset
  behavior have focused native/WASM/host tests plus executable `WML-202` story evidence.

### C5-04 Task/event pipeline and variable-substitution conformance

1. `Requirement IDs`: `WML-R-011`, `WML-R-012`, `WML-R-013`, `WML-R-015`, `WML-R-016`, `WML-R-017`
2. `Status`: `in-progress`
3. `Depends On`: `A5-02`, `A5-03`
4. `Files`:
- `engine-wasm/engine/src/lib.rs`
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Implement deterministic task/event pipeline semantics for `go|prev|noop|refresh` with onevent/do integration.
- Implement variable substitution in required contexts with proper timing, undefined-variable behavior, and conversion handling.
- Enforce event-binding/task conflict validation rules and deterministic failure behavior.
6. `Tests`:
- Add process-order fixtures for task execution and failure rollback.
- Add variable-substitution fixtures for text, href, and vdata contexts including conversion forms.
7. `Accept`:
- Task/event/variable behavior is deterministic and matches spec-driven ordering expectations for covered flows.
8. `Notes`:
- Spec anchor refs: WAP-191 section `9.5`, `9.10`, `10.3`, `12.5`.
- The WML-303 action/event portion is complete: effective do identity, optional/noop
  filtering, card/template shadowing, intrinsic-event validation, go/prev/refresh/noop
  execution, entry ordering, BACK override precedence, and atomic failure rollback have
  focused native/WASM/browser/story evidence.
- The WML-302 variable portion is complete: post-XML substitution, conversions/defaults,
  undefined and literal-dollar behavior, invalid-reference rejection, control commit,
  task snapshots, and go/prev/refresh setvar order have focused native/WASM/story evidence.
- The WML-301 direct runtime tranche is complete: request-shaped ordered history, duplicate explicit accesses,
  context preservation/replacement, card-fragment fallback, cross-deck process order, and
  source-required card/table boundaries have focused native/WASM/browser/story evidence.
  WML-304 retains GET/POST construction and postfield serialization; replayable POST history is
  the explicit A2 baton after A1. WML-305 retains native timer lifecycle. The aggregate WML-301
  item remains in progress only for separately owned, not-assessed WAE delegate context.

### C5-05 Form controls and commit semantics completion

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `B5-01`, `C5-04`
4. `Files`:
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/*`
- `engine-wasm/engine/src/layout/*`
- `engine-wasm/engine/tests/fixtures/*`
5. `Build`:
- Complete select/option/optgroup/input/fieldset runtime semantics for initialization, selection state, and variable commit behavior.
- Implement minimum-conformance input-mask validation and deterministic invalid-entry handling.
6. `Tests`:
- Form fixture matrix for single-select, multi-select, input defaults, invalid commits, and deterministic variable updates.
7. `Accept`:
- Form/control behavior aligns with defined WML runtime semantics for implemented profile.
8. `Notes`:
- Spec anchor refs: WAP-191 section `11.6`.
- WML-204 grouped-control evidence validates fieldset/optgroup attributes and content, rejects empty grouping leaves, preserves transparent child processing across native/WASM parsing, and exercises the fallback through both canonical stories. Optional grouping presentation and capability declaration remain unassessed follow-up scope.
- Select/option initialization, serialization, empty-value defaults, exact vdata evaluation, HREF conversion for onpick, and duplicate-name control identity now have deterministic native/WASM evidence. Optional tabindex and optgroup capability declaration remain separate optional scope.

### C5-07 Card title presentation metadata

1. `Requirement IDs`: `WML-R-002`, `WML-R-015`, `WML-R-016`
2. `Status`: `done`
3. `Depends On`: `C5-03`
4. `Files`:
- `docs/waves/BENCH_ENGINE_CARD_TITLE_PLAN.md`
- `engine-wasm/engine/src/parser/wml_parser/*`
- `engine-wasm/engine/src/runtime/card.rs`
- `engine-wasm/engine/src/engine_runtime_internal.rs`
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/render/frame.rs`
- `engine-wasm/engine/src/engine_tests/card_title.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `engine-wasm/contracts/generated/runtime-dtos.ts`
- `engine-wasm/examples/source/card-title.wml`
- `engine-wasm/examples/source/card-title.flow.json`
- `engine-wasm/host-sample/scripts/generate-example-manifest.mjs`
- `engine-wasm/host-sample/scripts/story-runner-lib.mjs`
- `browser/contracts/generated/engine-host.ts`
- `browser/contracts/generated/tauri-host-client.ts`
- `browser/src-tauri/src/tests/tauri_commands.rs`
5. `Build`:
- Retain the authored card `title` without evaluating it, and add no parser validation.
- Resolve its variables for every presentation frame and report the result as the optional `card.title`.
- Omit the title when it is missing, blank, or cannot be evaluated. A title that cannot be evaluated does not stop the card from rendering. A reported title still counts toward the 2 MiB render output limit, as card text does.
6. `Tests`:
- Parser retention, per-frame evaluation across `refresh`, committed input and Back, blank, undefined, escaped and invalid references, and the substitution limit.
- Native/WASM frame parity, the Tauri response shape, and an executable story.
7. `Accept`:
- A host reads the active card's evaluated title from the frame it is already drawing, with no WML or variable logic of its own.
8. `Notes`:
- Spec anchor refs: WAP-191 sections `11.5.2`, `8.3`, `10.3`. Ledger clause: `WML-CL-CARD-TITLE-PRESENTATION` under `WML-C-25`, mapped to `WML-201`.
- Additive to `C5-03`, which retained the other card attributes but not `title`. Form-control titles stay with `WML-308`.
- The frame contract version stays at 3 because the field is optional.
- Evidence: `cargo test --manifest-path engine-wasm/engine/Cargo.toml wml_fx_card_title_presentation`, `wasm-pack test --node engine-wasm/engine --features wasm-bindings`, `cargo test --manifest-path browser/src-tauri/Cargo.toml card_title`, and `pnpm test:story C5-07`. Example: `engine-wasm/examples/source/card-title.wml`.

### C5-08 Accept softkey input check

1. `Requirement IDs`: `WML-R-011`, `WML-R-019`
2. `Status`: `done`
3. `Depends On`: `A5-04`, `B5-01`
4. `Files`:
- `engine-wasm/engine/src/engine_runtime_internal.rs`
- `engine-wasm/engine/src/engine_runtime_internal/navigation.rs`
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/runtime/deck.rs`
- `engine-wasm/engine/tests/public_loader_parity.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/src-tauri/src/tests/engine_wrappers.rs`
- `engine-wasm/host-sample/main.ts`
- `engine-wasm/host-sample/scripts/test-story.mjs`
- `engine-wasm/examples/source/forms-username-validation.wml`
- `engine-wasm/examples/source/forms-username-validation.flow.json`
5. `Build`:
- Run the focused-input check that OK runs when a frame action activates a `do` of type `accept`.
- Decide by the `do` type, not its name. Other types do not check an untouched input.
6. `Tests`:
- Native/WASM comparison of OK and the softkey for untouched, cleared, masked, optional, and valid inputs.
- Native host comparison of both controls in the next frame, and an executable refusal story.
7. `Accept`:
- On native and WASM, an accept softkey refuses every focused input value that OK refuses, with the same error, failure code, and frame, and no navigation intent.
- Values that OK accepts still submit, and a `help` action still opens its card while a required input is untouched.
8. `Notes`:
- `A5-04` covers Enter only. Its rules and those of `B5-01` are reused unchanged, and both tickets stay as they are.
- Spec anchor refs: WAP-191 sections `9.7`, `10.3.4`, and `11.6.3`.
- Plan: `docs/waves/BENCH_ENGINE_SOFTKEY_CHECK_PLAN.md`.
- Unchanged: every task still commits an open draft first, so while a refused draft is open, an action of another type is refused too. An empty draft reports `WML_TASK_FAILED`; a draft that breaks the format mask reports `WML_INPUT_FORMAT_REJECTED`.
- Follow-ups: `C5-09` checks required inputs that are not focused. A failure code for an empty refusal, so that the native host keeps the field open, is engine lane item 5 in `docs/waves/BENCH_DELIVERY_PLAN.md` and still needs its own ticket.

### C5-09 Required inputs that are not focused on accept

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `A5-04`, `C5-08`
4. `Files`:
- `engine-wasm/engine/src/engine_runtime_internal.rs`
- `engine-wasm/engine/src/engine_runtime_internal/navigation.rs`
- `engine-wasm/engine/tests/public_loader_parity.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `docs/wml-engine/INTENDED_BEHAVIORS.md`
- `engine-wasm/examples/source/forms-username-validation.wml`
- `engine-wasm/examples/source/forms-username-validation.flow.json`
5. `Build`:
- When OK or a softkey runs an `accept` action, also refuse it if another input on the card holds an empty value that its mask and `emptyok` do not allow.
- Define which refused input takes focus and opens for correction, and apply the same rule to both controls.
6. `Tests`:
- Native/WASM comparison of OK and the softkey with a valid focused input and a required empty input before it, after it, and in both places.
- An executable story in which the second required input blocks the submit until it is filled in.
7. `Accept`:
- On native and WASM, an accept action emits no navigation intent while any input on the card holds a value that is not allowed, and the refusal names the input that takes focus.
- Cards whose inputs all hold allowed values, and actions of other types, behave as they do today.
8. `Notes`:
- Additive delta over `A5-04` and `C5-08`, which check only the focused input. Both tickets stay as they are.
- Spec anchor refs: WAP-191 sections `10.3.4` and `11.6.3`.
- Today `forms-username-validation.wml` submits with a valid username and an empty PIN, by OK and by softkey. The flow `untouched-required-username` submits that way, so it changes with this ticket.

### C5-10 Show a hidden edit before it is committed

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `F2-04` in `docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md`
4. `Files`:
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/engine_tests/f2_04_key_scroll.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/contracts/wml-engine.ts`
- `browser/src-tauri/src/tests/engine_wrappers.rs`
5. `Build`:
- When `commitFocusedSelectEdit` is called for a select that is not on the display, scroll to it, commit nothing, keep the edit open, and return `false`. The next call commits. This is what OK already does.
- Apply the same rule to `commitFocusedInputEdit`, the only other contract function whose whole job is to commit an open edit.
- Apply it to a click on another link or field, which commits the open edit first: show the edit, commit nothing, and do not follow the click. The next click acts.
- State the rule in the contract comments of both functions and of `handleInput`.
6. `Tests`:
- On native and WASM, for a select, a select whose option has `onpick`, and an input: open, change, scroll away, commit twice, and compare the value, card, and scroll offset after each call.
- On native and WASM, the same three controls with a click on a visible link instead of the first commit call.
- The same select sequence through the native host frame command.
7. `Accept`:
- On native and WASM, neither function nor a click changes a variable, runs an `onpick` task, or closes the edit while the control is not on the display, and the next frame shows the control.
- A control with at least one row on the display, and a card that cannot be laid out, commit on the first call as they do today.
8. `Notes`:
- Additive delta over `F2-04`, which shows an edit when it is opened, typed into, changed, refused, or reached by OK, but not when one of these functions commits it. That ticket stays as it is.
- Today on native and WASM alike, both functions commit an edit that is not on the display: they return `true`, set the variable, and leave the scroll offset where it was. If the chosen option has an `onpick` task, it runs too, so the user can leave the card while the choice is off the display. The native host passes the call through unchanged.
- Today Waves reaches this with Enter on an open select that was scrolled away with the wheel, because `browser/frontend/src/app/focused-control-edit.ts` calls `commitFocusedSelectEdit` instead of sending OK. Nothing in Waves calls `commitFocusedInputEdit` from a key: Enter in an open input is sent as OK.
- Today a click does the same on native and WASM: clicking a visible link while an open select is off the display commits the select and runs its `onpick` task. Waves sends every click on the display this way.
- `C5-11` covers what the click does after an `onpick` task has opened another card. It needs its own fix, because that also happens while the select is on the display.
- Not in scope: a task commits an open draft before it runs (WAP-191 section `10.3.4`), so a softkey still commits a select that was scrolled away.

### C5-11 A click stops when `onpick` opens another card

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `A5-05`; `F2-01` in `docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md`
4. `Files`:
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/engine_tests/f2_01_click.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/contracts/wml-engine.ts`
5. `Build`:
- When a click commits an open select and the option's `onpick` task enters another card, end the click there. Do not apply the clicked item's focus index to the new card, and do not activate anything on it.
- State this in the contract comment of `handleInput`.
6. `Tests`:
- On native and WASM, the steps in the notes, with the select on and off the display, and with a new card that has no link, no link but a `do type="accept"`, one link, two links, and a second link below its first screen.
7. `Accept`:
- On native and WASM, after such a click the card that `onpick` opened is active, with its first item focused and the display at its top.
- A click that commits a select without an `onpick` task, or one whose task stays on the card, still acts on the clicked item.
8. `Notes`:
- Steps: on a card with a select at focus index 0 and a link at index 1, open the select, choose an option with `onpick="#picked"`, and click the link.
- Today on native and WASM alike, the select is committed and `onpick` opens `picked`. The click then carries index 1 into `picked` and presses OK there, so the user follows a link on a card that was never shown. The link that was clicked is not followed.
- If `picked` has two links, its second is followed. If it has one, that one is followed. If it has none, `picked` stays open, unless it has a `do type="accept"`: the click then runs that task, so an action fires on a card the user never saw and can leave it. If its second link is below the first screen, `F2-04` scrolls to that link and does not follow it, so `picked` opens away from its top; before `F2-04` the link was followed.
- This happens whether or not the select is on the display, and it was so before `F2-04`. `C5-10` does not fix it.
- Waves sends every click on the display through `handleInput`, so it behaves the same there.

### C5-12 A failed link changes nothing and reports its failure

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `A5-04`
4. `Files`:
- `engine-wasm/engine/src/engine_runtime_internal.rs`
- `engine-wasm/engine/src/engine_runtime_internal/navigation.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/engine/tests/engine_model/deck.rs`
- `engine-wasm/engine/tests/engine_model/scenarios.rs`
- `engine-wasm/contracts/wml-engine.ts`
5. `Build`:
- Run a link's task inside the same rollback boundary as a softkey's, so that a link whose navigation fails leaves every variable, field, and card as it was.
- Publish `WML_TASK_FAILED` for it, as for any other failed task.
6. `Tests`:
- Enable `failed_link_changes_no_variable` in `engine-wasm/engine/tests/engine_model/scenarios.rs`.
- In `engine-wasm/engine/tests/engine_model/deck.rs`, let `select_var` return the variable it is given, so that the model covers inputs and selects that share one.
- On native and WASM, compare a link and a softkey that go to a card that does not exist: variables, failure code, and frame.
7. `Accept`:
- On native and WASM, following a link to a card that does not exist returns the same error as today, changes no variable, and reports `WML_TASK_FAILED`.
- A link that succeeds behaves as it does today.
8. `Notes`:
- Found by the trial for `docs/waves/BENCH_ENGINE_PROPERTY_TESTS_PLAN.md`, on an engine without other changes.
- Today OK on a link runs `execute_action_href`, which sets the variable of every select on the card and then navigates, with no rollback. A softkey with the same task restores the variables.
- The change is visible when a select's variable differs from its choice: another field that shares the variable cleared it, or the host set it. Until then the two agree and nothing seems to happen.
- Until this is done, generated decks give every select in a card a variable of its own.

### C5-15 `refresh` leaves the display where it is

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `F2-04` in `docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md`
4. `Files`:
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/engine_runtime_internal/viewport.rs`
- `engine-wasm/engine/tests/engine_model/driver.rs`
- `engine-wasm/engine/tests/engine_model/scenarios.rs`
- `engine-wasm/contracts/wml-engine.ts`
5. `Build`:
- When a card becomes shorter, keep no scroll offset past its new last screen, so that the offset the engine remembers is always the one that the frame shows.
- State in the contract comments that `refresh` leaves the display where it is, or at the last screen if the card became too short.
6. `Tests`:
- Enable `refresh_leaves_the_display_where_it_is` in `engine-wasm/engine/tests/engine_model/scenarios.rs`.
- In `engine-wasm/engine/tests/engine_model/driver.rs`, remove `scrolled_to` and start every step from the offset of the last frame. The scenario `refresh_a_card_that_became_shorter` then checks the fix on native and WASM. Until both are done, `imitated_behaviour_is_unchanged` fails and says so.
7. `Accept`:
- On native and WASM, no input moves the display unless it scrolls, moves focus, shows an item, or enters a card.
8. `Notes`:
- The design lead decided on 2027-01-02 that `refresh` must leave the display where it is.
- Smallest scenario, without typing, on 8 columns. Three inputs share a variable: the first is optional and has a long default, the second takes four digits and is optional, and the third takes four digits and is required. Twenty words and a `refresh` softkey follow. Open and close the second input, wheel to the end, and press the softkey twice. After the first press the card fits the display, and the frame is at row 0. After the second the card is long again, and the frame is at row 11.
- Cause: the engine remembers an offset that the shorter card does not have. The frame limits what it shows, not what is remembered. Cancelling a long draft does the same, and then one `refresh` is enough.
- Native and WASM behave alike. The tests follow this behaviour until it is fixed, so they do not fail on it.
- `C5-13` and `C5-14` are not used here. `docs/waves/BENCH_ENGINE_FOLLOWUPS_PLAN.md` reserves them for two other engine items, and brings their tickets.

### C5-16 Editing or cancelling an open select clears the failure code

1. `Requirement IDs`: `WML-R-019`
2. `Status`: `todo`
3. `Depends On`: `A5-05`
4. `Files`:
- `engine-wasm/engine/src/engine_public_api.rs`
- `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`
- `engine-wasm/engine/tests/engine_model/driver.rs`
- `engine-wasm/engine/tests/engine_model/scenarios.rs`
5. `Build`:
- Clear the last runtime failure in `moveFocusedSelectEdit` and `cancelFocusedSelectEdit`, as `setFocusedInputEditDraft` and `cancelFocusedInputEdit` already do.
6. `Tests`:
- Enable `editing_a_select_clears_the_failure` in `engine-wasm/engine/tests/engine_model/scenarios.rs`.
- In `engine-wasm/engine/tests/engine_model/driver.rs`, remove the exception for these two calls (`edits_select`), so that the model checks them on native and WASM. Until both are done, `imitated_behaviour_is_unchanged` fails and says so.
7. `Accept`:
- On native and WASM, after either call on an open select, `lastRuntimeFailureCode` and `lastRuntimeFailureMessage` return nothing.
- A call without an open select changes nothing, as today.
8. `Notes`:
- It breaks this sentence about `lastRuntimeFailureCode` in `engine-wasm/contracts/wml-engine.ts`: "Editing or cancelling clears the failure."
- Smallest scenario: a card with a select and a `do type="accept"` that goes to a card that does not exist. Open the select and press the softkey. The task fails with `WML_TASK_FAILED`, and the select stays open. Then change the choice with `moveFocusedSelectEdit`, or cancel with `cancelFocusedSelectEdit`.
- Today, on native and WASM alike, both calls leave `WML_TASK_FAILED` in place. Up and Down in the open select clear it, because every input through `handleInput` does.
- Found by the generated tests of `M1-31` in `docs/waves/MAINTENANCE_WORK_ITEMS.md`. They follow today's behaviour for these two calls until it is fixed.

## Suggested First Sprint (7 tickets)

1. `A1-01`
2. `A1-02`
3. `A1-03`
4. `A2-01`
5. `A3-01`
6. `A3-02`
7. `A4-01`

This keeps scope in strict MVP while removing current implementation risk around parsing, focus, wrapping, and boundary behavior.

## Exit Criteria for Phase A

1. All `A*` tickets are `done`.
2. Requirement IDs `WML-R-001..009`, `WML-R-020`, `WBXML-R-001` have passing tests.
3. Host sample can:
- load a deck via `loadDeckContext`
- navigate via focus + `enter`
- execute `#cardId` transitions
- expose deterministic render output and metadata
