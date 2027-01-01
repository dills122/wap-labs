# Engine card title: implementation plan

- **What changes:** the engine keeps a WML card's `title`, resolves its variables each time it
  builds a frame, and reports it as `card.title`.
- **Layers:** `engine-wasm` only. Transport already decodes the attribute. `browser` gets regenerated
  contract files and one host test, with no production code change.
- **Contract impact:** one optional field, `title?: string`, on `EngineCardDisplayMetadata`. The frame
  contract version stays at 3.
- **Size:** small, and smaller than the review suggested. About 20 lines of production Rust in five
  files. The compliance ledger update is the larger half: about 40 files, 23 of them generated.
- **Open questions:** five, each with an assumed answer, in
  [Risks and open questions](#risks-and-open-questions). None blocks the start.

Status: approved by the owner on 2027-01-01; cleared to build. Date: 2027-01-01. Proposed ticket: `C5-07`.

The steps below were tried end to end in a throwaway copy of the repository at `445f73d69`. Engine
tests, Clippy, coverage, WASM tests, both contract generators, all 82 stories, and
`pnpm wap-compliance:check` passed there. Nothing from that copy is in this branch.

## Existing tickets

No open ticket covers card titles, so this needs a new one.

| Ticket                                     | State         | Relation                                                                                      |
| ------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------- |
| `C5-03` in `docs/wml-engine/work-items.md` | `done`        | Added `newcontext`, `ordered`, and language to the card. Did not add `title`. Do not edit it. |
| `B1` in `docs/wml-engine/ticket-plan.md`   | early plan    | Listed `title` with those attributes. This is where the omission shows.                       |
| `R0-04` in `docs/waves/WORK_ITEMS.md`      | `in-progress` | Broad parser completeness. Its remaining scope does not name card titles.                     |
| `WML-308` in the compliance program        | `in-progress` | Form-control titles only. A card is not a form control.                                       |
| `WML-309`, `F0-01`                         | `done`        | Created the frame and its card metadata. Do not edit them.                                    |

Add `C5-07 Card title presentation metadata` to `docs/wml-engine/work-items.md`, depending on `C5-03`.
`C5-06` is already used by the compliance program under `WML-307`.

## What the spec requires

Source: `WAP-191_104-WML` (WML 1.3), the effective text. `WAP-191_102` and `WAP-191_105` do not
change it. Synopses only, in line with the redistribution policy.

| Point                | Clause                                          | Meaning here                                                                                                                                          |
| -------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type                 | §11.5.2, §8.3                                   | `title` is optional `vdata`: a string that may contain variable references.                                                                           |
| Purpose              | §11.5.2                                         | It is advisory. A user agent may present it in different ways, such as a suggested bookmark name or a tooltip. Showing it is permitted, not required. |
| Substitution         | §10.3.1                                         | Variables are replaced at run time. The default conversion is none. An undefined variable becomes an empty string.                                    |
| Parse order          | §10.3.2, §10.3.3                                | XML entities resolve first, then variables. `$$` is a literal dollar.                                                                                 |
| Validation           | §10.3.5                                         | A deck with an invalid variable reference is in error.                                                                                                |
| When it is current   | §12.5.1 step 10, §12.5.2 step 7, §12.5.4 step 4 | `go`, `prev`, and `refresh` all display the card with the variable state at that moment.                                                              |
| Relation to the deck | §11.2, §11.5.2                                  | None. The `wml` element has no title, and a card does not inherit one.                                                                                |

**Ledger.** The parent row is `WML-C-25` (card, mandatory, `implemented`). None of the 176 selected WML
clauses covers the card title, so the context pack is silent on it. This work adds
`WML-CL-CARD-TITLE-PRESENTATION`. The related rows `WML-CL-VARIABLE-SUBSTITUTION-LOCATIONS`,
`WML-CL-VARIABLE-UNDEFINED-EMPTY`, and `WML-CL-VARIABLE-REFERENCE-VALIDATION` are already implemented.

**Pattern to reuse.** `WML-308` did the same for input titles: keep the authored string in the parser,
evaluate it with `evaluate_vdata` when building presentation output, and ignore a blank result. Its
clause, `WML-CL-INPUT-TITLE-PRESENTATION`, is also `explicit-may` / `permitted`.

## Design

### Parser

`parse_wml_report_with_source` in `engine-wasm/engine/src/parser/wml_parser/mod.rs` builds each `Card`.
Add one line next to `language`:

```rust
title: card.attr("title").map(str::to_string),
```

`Card` in `engine-wasm/engine/src/runtime/card.rs` gains `pub title: Option<String>`, holding the
authored, unevaluated text.

Add no validation. `validate_attributes` in `validation.rs` already checks the title of every WML 1.3
deck and rejects a bad reference. **Do not add `title` to `validate_card_attributes`:** that function
also runs for decks with another DTD. Those decks load today with a title such as `Win $100`, and would
stop loading.

### Evaluation

Add one method beside `runtime_card_for_layout` in
`engine-wasm/engine/src/engine_runtime_internal.rs`:

```rust
/// The active card's title with its variables resolved against the current
/// browser context, or `None` when it is absent, blank, or cannot be
/// evaluated. WML 1.3 section 11.5.2 makes the title advisory, so it must
/// never stop a card that would otherwise be displayed.
pub(crate) fn active_card_title(&self) -> Option<String> {
    let title = self.active_card_internal().ok()?.title.as_deref()?;
    evaluate_vdata(title, &self.vars)
        .ok()
        .filter(|title| !title.trim().is_empty())
}
```

`render_output_with_limits` in `engine-wasm/engine/src/engine_public_api.rs` sets
`title: self.active_card_title()` where it builds `EngineCardDisplayMetadata`.

`evaluate_vdata` is the existing helper for text, labels, and input titles, so no new substitution code
is needed. `RuntimeLayoutCard` does not change, because the title is not laid out.

**Nothing is cached.** The title is worked out again for every frame, exactly as card text is. It
therefore follows a refresh, a timer, a script, `newcontext`, Back, and a committed input with no extra
code. An uncommitted draft does not change it.

| Case                                         | Reported title                 |
| -------------------------------------------- | ------------------------------ |
| Missing, `""`, spaces only, or `&nbsp;` only | none                           |
| `$(nobody)` with the variable unset          | none                           |
| `Inbox ($(who))`, unset, then `Ada`          | `Inbox ()`, then `Inbox (Ada)` |
| `Win $$100`                                  | `Win $100`                     |
| Bad reference, WML 1.3 DTD                   | deck rejected, as today        |
| Bad reference, other DTD                     | deck loads, as today; no title |
| Result over the 64 KiB substitution limit    | none; the card still renders   |

The last two rows are why the method drops errors instead of returning them. Both decks render today,
and an advisory attribute must not change that. The text is otherwise reported as authored: no
trimming, no truncation, no fallback to the card id.

### Frame contract

In `engine-wasm/engine/src/render/frame.rs`:

```rust
pub struct EngineCardDisplayMetadata {
    pub id: String,
    #[cfg_attr(feature = "contract-codegen", ts(optional))]
    pub language: Option<String>,
    #[cfg_attr(feature = "contract-codegen", ts(optional))]
    pub title: Option<String>,
}
```

Generated TypeScript: `{ id: string, language?: string, title?: string, }`.

| Surface                                                 | Change                                                           | How                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| `engine-wasm/contracts/generated/runtime-dtos.ts`       | `title?: string`                                                 | `pnpm --dir engine-wasm/host-sample run contracts:generate` |
| `browser/contracts/generated/engine-host.ts`            | `title?: string`                                                 | `pnpm --dir browser run contracts:codegen`                  |
| `browser/contracts/generated/tauri-host-client.ts`      | `title` in the response schema                                   | same command                                                |
| `engine-wasm/contracts/wml-engine.ts`                   | Comment on `renderFrame()` only; the type is already re-exported | by hand                                                     |
| `engine-wasm/contracts/README.md`                       | One sentence in the frame section                                | by hand                                                     |
| `browser/contracts/engine.ts`, both contract generators | none                                                             |                                                             |

Drift checks, run after committing because they compare with Git:
`pnpm --dir engine-wasm/host-sample run contracts:check` and `pnpm --dir browser run contracts:check`.

**Version stays at 3.** Versions 2 and 3 each added something a host had to act on (click regions, then
the scroll window). An optional field can be ignored. `privateInput` was added the same way in `#721`
without a new version. No host reads the version today.

**Absent is `undefined` in WASM and `null` in native JSON.** `language` already behaves this way, and the
generated Tauri validator accepts `null` for optional fields. Hosts must treat both as no title.

**`frameId` changes.** It is a hash of the whole frame, so a title change gives a new id and the old one
becomes stale. That is the behaviour card text already has. Every deck's id also differs from older
builds. No id is stored in a test, story, or baseline.

There is no `activeCardTitle()` getter, no runtime-snapshot field, and no debug-event field. The frame is
the only place the title is reported, and the legacy `RenderList` does not change.

### Native and WASM parity

Both targets call the same `render_output`; only serialization differs. The proof is a
`wasm_bindgen_test` that drives a native engine and a WASM engine through the same steps, compares the
whole serialized frame, and checks that an absent title is `undefined`. A Tauri test pins `null` on the
native side.

## What the host does with it

The Bench handset reads `presentation.card.title` from the frame it is already drawing and shows the
title bar only when that is a non-empty string. It must handle `undefined` and `null`, and clip long
text to one line, because the engine does not shorten it. It must not evaluate variables, read the WML,
or fall back to the card id. The title may contain user-entered values, as card text can, so it should
not go into logs or exported diagnostics. This gives the card's title only. WML has no deck title, so the
window title must come from somewhere else.

## Order of work

Write each test first and see it fail for the expected reason.

Branch: `feat/engine-card-title`, cut from `feat/waves-bench-ui`. Cargo commands run in
`engine-wasm/engine`; the rest run from the repository root.

### Step 1. Ticket and clause mapping

`docs/knowledge-graph/SLICE_ADOPTION.md` asks for the mapping before the code.

1. Run `node scripts/wap-context-pack.mjs WML-201` and read `WML-C-25` and the variable clauses.
2. Add ticket `C5-07`, `in-progress`, with requirement IDs `WML-R-002`, `WML-R-015`, and `WML-R-016`.
   List only files that exist; `check-ticket-file-references.mjs` fails on missing paths.
3. In `spec-processing/scripts/generate-wap-selected-normative-clauses.mjs`:
   - Define `wmlCardTitleClause` beside `wml308InputTitleClause`: id `WML-CL-CARD-TITLE-PRESENTATION`,
     key `card_title_presentation`, parent `WML-C-25`, section `11.5.2`, force `explicit-may`, kind
     `rendering`. Synopsis: "Allow presentation to use the advisory card title, with runtime
     substitution for its vdata content."
   - Add its `clause('wml', ...)` call after `card_table_boundaries`.
   - The refresh path has a one-off block that inserts the input-title clause. Turn it into a helper
     that takes a definition and an anchor clause, and call it for both titles. Anchor this one on
     `WML-CL-CARD-TABLE-BOUNDARIES`, which has the same section and source hash.
   - Add the clause to the `WML-301` set in `aggregateContextClauseIdsByWorkItem`. Without this the graph
     counts it as direct `WML-301` evidence, because `WML-C-25` lists that work item.
4. Make the same `WML-301` addition in `scripts/check-wap-selected-normative-clauses.mjs`.
5. Update the counts (the "after step 1" column in [Ledger counts](#ledger-counts)).
6. Regenerate with the commands under that table.

Verify: `pnpm wap-compliance:check` and `pnpm docs:check`.
Commit: `docs(wap): map the WML card title clause`

### Step 2. Keep the title

1. Test in `engine-wasm/engine/src/parser/wml_parser/tests.rs`,
   `wml_fx_card_title_is_retained_unevaluated`: a title with a reference is kept as written; a missing
   title is `None`; an empty one is `Some("")`.
2. Add the field to `Card` and the line to the parser.
3. Add `title: None` to the 11 `Card` literals that stop compiling: six in `layout/flow_layout.rs`, three
   in `runtime/deck.rs`, one in `engine_tests/mod.rs`, one in
   `engine_runtime_internal/node_lookup.rs`.

Verify: `cargo fmt --check` and `cargo test`.
Commit: `feat(engine): retain the authored WML card title`

### Step 3. Evaluate and report it

The contract and its documents change in the same commit as the behaviour.

1. Tests in a new `engine-wasm/engine/src/engine_tests/card_title.rs`, registered in
   `engine_tests/mod.rs`. Start every name with `wml_fx_card_title_presentation`; the ledger command
   filters on it.
   - Title follows variables: refresh, then a second card with no title, then Back. Rows do not change,
     `frameId` does, and two renders of the same state are equal.
   - A committed input changes the title and a draft does not.
   - Blank and undefined titles are absent; `$$` and entity forms resolve as in the table above.
   - A bad reference is rejected under the WML 1.3 DTD, and loads with no title under another DTD.
   - A title over the substitution limit is absent and the card renders. Use a 40,000-byte variable
     referenced twice.
2. In `engine_tests/serialized_contracts.rs`, the expected card becomes
   `{ "id": "home", "language": null, "title": null }`. This is the only existing test that fails.
3. Add the frame field, `active_card_title`, and its use in `render_output_with_limits`.
4. Regenerate both contract outputs. Update the `wml-engine.ts` comment, `engine-wasm/contracts/README.md`,
   and the two `EnginePresentationFrame` rows in `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`.

Verify: `cargo fmt --check`, `cargo test`, `cargo clippy --all-targets --all-features -- -D warnings`.
Commit, then run both drift checks.
Commit: `feat(engine): report the evaluated card title in the frame`

### Step 4. Prove parity at both boundaries

1. `engine-wasm/engine/src/engine_wasm_bindings_tests.rs`: the parity test described above, over a card
   with an unset variable, the same card with it set, and a card with no title.
2. `browser/src-tauri/src/tests/tauri_commands.rs`: load a titled deck and check the serialized
   `presentation.card`, then move to an untitled card and check `"title": null`.

Verify: `wasm-pack test --node engine-wasm/engine --features wasm-bindings` and
`cargo test --manifest-path browser/src-tauri/Cargo.toml card_title`.
Commit: `test(engine): pin card title parity across WASM and Tauri`

### Step 5. Example and story

Stories cannot check a card title yet, so the harness needs one optional key.

1. Extend the unit tests in `engine-wasm/host-sample/scripts/tests/`, then add `cardTitle` to
   `parseFrameExpectation` and the generated `StoryExpectation` type in `generate-example-manifest.mjs`,
   and to `assertStoryExpectation` in `story-runner-lib.mjs`. A string must match. `null` means the
   engine reports no title. Leaving it out checks nothing, so existing stories are unaffected.
2. Add `engine-wasm/examples/source/card-title.wml` with the WML 1.3 DTD, work item `C5-07`, and spec
   items `WML-C-25` and `WML-CL-CARD-TITLE-PRESENTATION`. Card `inbox` has `title="Inbox ($(who))"`, a
   `do` named `sign-in` that refreshes with `who` set to `Ada`, and a link to card `untitled`, which has
   no title.
3. Add `card-title.flow.json` for the `host-sample` target, the only one that exposes frame evidence:

   | Action                | Expected card and title                        |
   | --------------------- | ---------------------------------------------- |
   | initial               | `inbox`, `Inbox ()`                            |
   | activate `do:sign-in` | `inbox`, `Inbox (Ada)`, trace `ACTION_REFRESH` |
   | key `enter`           | `untitled`, `null`                             |
   | back                  | `inbox`, `Inbox (Ada)`                         |

4. Run `pnpm --dir engine-wasm/host-sample run examples:generate`. Add the example's row to
   `docs/waves/SPEC_TEST_COVERAGE.md`.

Verify: `pnpm --dir engine-wasm/host-sample run test:story:unit`, `examples:check` in the same package,
`pnpm test:story C5-07`, and `pnpm test:story all`.
Commit: `test(story): cover the reported card title`

### Step 6. Record the evidence

1. In the clause generator, add the clause to `wml201FixtureEvidence` with the path of `card_title.rs` and
   the filter `wml_fx_card_title_presentation`. In `check-wap-selected-normative-clauses.mjs`, add it to
   `implementedWmlClauseIds`.
2. Update the counts (the "after step 6" column) and regenerate.
3. Add one evidence line each to `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md` (`RQ-RMK-001`) and
   `docs/waves/WAP_1_2_1_WML_SCR_LEDGER.md`.
4. Add the new files to `C5-07` and set it to `done`.

Verify: `pnpm wap-compliance:check` and `pnpm docs:check`.
Commit: `docs(wap): record WML card title evidence`

### Step 7. Final gates and pull request

`pnpm verify:change --base feat/waves-bench-ui`, `make coverage-rust-engine`, Clippy as in step 3, and both
contract drift checks.

PR title: `feat(engine): report WML card titles in the presentation frame`. Open it as a draft against
`feat/waves-bench-ui`.

## Ledger counts

The checkers hold these numbers as constants, and the active documents repeat them.

| Fact                                |     Today | After step 1 | After step 6 |
| ----------------------------------- | --------: | -----------: | -----------: |
| Selected clauses                    |       763 |          764 |          764 |
| Permitted clauses                   |        12 |           13 |           13 |
| WML clauses                         |       176 |          177 |          177 |
| `WML-201` direct clauses            |       179 |          180 |          180 |
| Graph direct clause nodes           |       226 |          227 |          227 |
| `WML-301` inherited context clauses |         7 |            8 |            8 |
| Assessed / unassessed               | 391 / 372 |    391 / 373 |    392 / 372 |
| WML implemented / not assessed      |  162 / 14 |     162 / 15 |     163 / 14 |

If other ledger work lands first, take the new base numbers and apply the same differences.

**Constants:** `check-wap-selected-normative-clauses.mjs`, `check-requirement-status-drift.mjs`,
`check-wap-knowledge-graph.mjs`, and `check-wap-compliance-program.mjs`, all in `scripts/`. The last one
also needs the `WML-201` acceptance text in `docs/waves/wap-1.2.1-compliance-program.json`, as `#670` did.

**Prose:** `README.md`, `docs/knowledge-graph/README.md`, `docs/wml-engine/work-items.md`,
`spec-processing/source-manifests/README.md`, and in `docs/waves/`: `SOURCE_MATERIAL_MASTER_AUDIT.md`,
`SPEC_COVERAGE_DASHBOARD.md`, `WAP_1_2_1_COMPLIANCE_PROGRAM.md`,
`WAP_1_2_1_NORMATIVE_CLAUSE_LEDGER.md`, `WAP_1_2_1_PLANNING_BASELINE.md`, and
`WAP_1_2_1_WML_SCR_LEDGER.md`. The checks name most stale lines, but not all, so search for the old
numbers too.

**Regenerate, in this order:**

```sh
node spec-processing/scripts/generate-wap-selected-normative-clauses.mjs --refresh-direct-work-items
node spec-processing/scripts/generate-wap-delta-register.mjs --recorded-on 2026-08-02
pnpm wap-graph:generate
pnpm wap-compliance:check
```

Keep the recorded date as it is; only the clause list changes. Refresh mode does not need the recovered
spec texts. Never hand-edit the clause manifest, delta register, graph files, context packs, or vault
notes.

**SCR rows:** none change status. `WML-C-25` stays `implemented`, and the 34 linked rows stay 34.

## Risks and open questions

| #   | Question                                                                                                                                                                                    | Assumed answer                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | A deck with another DTD has an invalid reference in its card title. §10.3.5 calls that an error, and the engine already rejects such decks for input titles and card text. Reject this too? | No. Keep loading the deck and report no title. Rejecting would break decks that load today, over an advisory attribute.                                                        |
| 2   | Should the frame contract version become 4?                                                                                                                                                 | No. If the display-size work raises it for its own reasons, the title goes along, and `card-title.flow.json` must use the new number.                                          |
| 3   | Does this need its own compliance work item, `WML-310`?                                                                                                                                     | No. Ticket `C5-07` plus the `WML-201` mapping is enough, as with the recent paragraph clauses. A `WML-310` would add a retrieval target and change the 83-item program totals. |
| 4   | Should the title wait for an explicit refresh before it changes?                                                                                                                            | No. It follows variables exactly as card text does. See the second finding below.                                                                                              |
| 5   | Merge to `main` or the Bench branch?                                                                                                                                                        | The Bench branch, per the owner's one-branch decision. Nothing here depends on other Bench work, so it could go to `main`.                                                     |

**Overlap with other work.** The display-size work is likely to touch `render/frame.rs` and the same
generated files. Whichever lands second should regenerate them, not merge them by hand.

**Found while planning, not part of this work.** Each needs its own ticket if the owner wants it fixed.

- A deck with another DTD and an invalid reference in a `do` label loads, and then every render fails
  with an engine error. The title design above avoids the same trap.
- Committing a `select` changes card text that shows its variable, without a refresh. §11.6.2.1 says such
  an update should have no display effect until a refresh. The existing test for that clause covers only
  other controls. The title will behave like the text, so a later fix should cover both.
