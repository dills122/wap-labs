# Engine softkey input check: implementation plan

- **What changes:** activating an `accept` action by softkey runs the same field check as OK. A form that
  OK refuses, the softkey refuses too, with the same message.
- **Layers:** `engine-wasm` only. `browser` gets one native test and no production change.
- **Contract impact:** none in shape. Two comments in `engine-wasm/contracts/wml-engine.ts` change.
- **Size:** small. About 50 changed lines of production Rust in four files. The defect is slightly wider
  than reported: a field the user opened and cleared is refused today, but with the wrong message.
- **Open questions:** five, each with an assumed answer, in
  [Risks and open questions](#risks-and-open-questions). None blocks the start.

Status: proposed. Date: 2027-01-01. Engine lane item 1 in the [delivery plan](BENCH_DELIVERY_PLAN.md).
Proposed ticket: `C5-08`. It must be merged before UI slice 3 closes, and the host must not work around it.

The steps were tried in a throwaway copy of the repository at `a7a89ffc8`. The new test failed without the
fix and passed with it, natively and in WASM. All 532 existing engine tests passed after one renamed call
in one test. All 82 stories, Clippy, and the native host test passed. Nothing from that copy is in this
branch.

## Existing tickets

No open ticket covers this, so it needs a new one.

| Ticket                                                                         | State  | Relation                                                                                               |
| ------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------ |
| `A5-04` in `docs/wml-engine/work-items.md`                                     | `done` | Its acceptance text, extended by `#778`, covers Enter only. This is the gap. Do not edit it.           |
| `B5-01`, same file                                                             | `done` | Mask and empty-value rules at commit. Reused unchanged.                                                |
| `C5-05`, same file                                                             | `todo` | Broad form-control completion. Too wide to hold this fix.                                              |
| `WML-303` and `WML-309` in the compliance program, `F0-02` in the frame ledger | `done` | Task order, and activation by frame action. Their tests gain a neighbour; the tickets are not touched. |

Add `C5-08 Accept softkey input check` to `docs/wml-engine/work-items.md`, depending on `A5-04` and `B5-01`,
with requirement IDs `WML-R-011` and `WML-R-019`. `C5-07` is the card title.

## What the spec requires

Source: `WAP-191_104-WML` (WML 1.3). Synopses only, from the selected-clause ledger and the context packs
for `WML-303`, `WML-204`, and `WML-309`.

| Clause                               | Section | What it says here                                                                                                                                           |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WML-CL-INPUT-EMPTY-COMMIT`          | §11.6.3 | An empty value is accepted only when the mask and `emptyok` allow it.                                                                                       |
| `WML-CL-INPUT-MASK-COMMIT`           | §11.6.3 | Only values that fit the mask are accepted.                                                                                                                 |
| `WML-CL-INPUT-REJECTION-ATOMICITY`   | §11.6.3 | On an invalid value, tell the user, keep the old variable, and allow another try.                                                                           |
| `WML-CL-VARIABLE-COMMIT-BEFORE-TASK` | §10.3.4 | Field values are committed before any task runs.                                                                                                            |
| `WML-CL-DO-ACTIVATION`               | §9.7    | Activating a presented `do` runs its task. Nothing in §9.7 makes the result depend on which control was pressed, so OK and the softkey should behave alike. |

All five are already marked `implemented`. The fix makes that true on the softkey path. No clause, count,
SCR row, or graph input changes.

## Behaviour

| Focus is on                        | OK                                       | Softkey today                              | Softkey after |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------ | ------------- |
| A required field, never opened     | Refused: "empty value is not allowed"    | **Submits an empty value**                 | As OK         |
| A required field, opened and empty | Refused, same message                    | Refused, **but reported as a failed task** | As OK         |
| An open draft that breaks the mask | Refused with `WML_INPUT_FORMAT_REJECTED` | The same                                   | The same      |
| A valid field, or empty is allowed | Submits                                  | Submits                                    | Submits       |
| A link or a select                 | Follows the link, or opens the select    | Submits                                    | Submits       |

- **The second row** is easy to miss. The softkey path refuses the value inside the task, so the engine
  also records `WML_TASK_FAILED`. The native host then shows "could not be completed" instead of naming the
  field.
- **Type decides, not name.** `<do type="accept" name="send">` is checked. `<do type="help">` is not, so a
  user can still open Help, or go back, from an unfinished form.
- **Only the focused field is checked,** as with OK. See question 1.

## Design

Run both controls through one path, instead of copying the check into a second place.

**`engine_runtime_internal.rs`.** Move the `needs_correction` condition out of `handle_key_internal` into a
helper:

```rust
/// Open the focused field when its current value is not allowed, so that an
/// accept task rejects it exactly as it rejects an invalid draft. Valid
/// untouched controls and their variables are left alone.
fn open_invalid_focused_input(&mut self) -> Result<(), String>
```

It returns at once if an edit is open or the focused item is not an input. Otherwise it calls
`begin_focused_input_edit_internal` when `input_value_is_valid` is false. The `Input` arm of the Enter key
then reduces to: with an accept action, call `execute_accept`; with an open edit, commit; else, open one.

**`engine_runtime_internal/navigation.rs`.** Rename `execute_key_accept` to `execute_accept` and give it the
name of the activated `do`:

```rust
pub(crate) fn execute_accept(
    &mut self,
    action: &CardTaskAction,
    name: Option<&str>,
) -> Result<(), String> {
    self.open_invalid_focused_input()?;
    self.execute_card_task_action_with_outcome(action, Some(AcceptActivation { name }))
        .map(|_| ())
}
```

The `key_accept: bool` parameter of `execute_card_task_action_with_outcome` becomes
`Option<AcceptActivation<'_>>`, a private struct holding that name. Its body stays as it is: commit the
field inside the rollback guard, then announce Accept, then run the task. That order is what gives both
controls the same error and no false `WML_TASK_FAILED`.

**`engine_public_api.rs`.** `activate_frame_action` looks up the binding, not only its action. If
`binding.matches_do_type("accept")`, it traces `ACTION_AFFORDANCE` and calls
`execute_accept(&action, Some(name))`. Other types call `execute_card_task_action` as today. Delete the
`if name == "accept"` block that emits the debug event.

**`runtime/deck.rs`.** `active_do_action_by_name` becomes `active_do_binding_by_name` and returns the
binding. One test line in `engine_tests/wml_303_actions.rs` changes to match.

### Visible in diagnostics

- The trace gains `ACTION_ACCEPT` after `ACTION_AFFORDANCE`, once the field has been accepted. Stories check
  for a subsequence, so none breaks.
- The `ActionAccept` debug event now appears for every `accept` action, with its name, and only after the
  field was accepted. Today it appears only when the name happens to be "accept", and before the check.

### Contract

| Surface                                 | Change                                                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generated files, frame, versions        | None                                                                                                                                                              |
| `engine-wasm/contracts/wml-engine.ts`   | Comment on `handleKey`: the check covers Enter on a focused input **and activating an accept action**. Say on `handleInput` that both refuse with the same error. |
| `docs/wml-engine/INTENDED_BEHAVIORS.md` | `IB-002`: "focus movement or keyboard submission" becomes "focus movement, or submission by OK or an accept softkey".                                             |

### Native and WASM parity

Both targets run the same code. The main test is in `engine-wasm/engine/tests/public_loader_parity.rs`,
which already runs on both, and compares OK with the softkey on each.

**One existing difference between hosts stays.** The WASM host keeps the field open after a refusal. The
native host does not: `mutate_then_frame` in `engine_adapter.rs` discards the engine's changes when input
returns an error without a failure code, and an empty value has no code. So in Waves the message appears,
the field is not opened, and the next typed character opens it. OK already works this way, and the softkey
will match it. See question 3.

### What the host does

Nothing new. In slice 3 the softkey sends `activate-action`. Its error must reach the status strip like an
OK error. Dropping a stale press must not also swallow a refusal: only
`Engine input references a stale frame` means stale.

## Order of work

Write each test first and see it fail for the expected reason.

Branch: `feat/bench-engine-softkey-check`, cut from `feat/waves-bench-ui`. Cargo commands run in
`engine-wasm/engine`; the rest run from the repository root.

### Step 1. Ticket

1. Run `node scripts/wap-context-pack.mjs WML-303` and read the clauses above.
2. Add `C5-08`, `in-progress`. List only files that exist; `check-ticket-file-references.mjs` fails on
   missing paths.

Verify: `pnpm docs:check`.
Commit: `docs(wml): add the accept softkey check ticket`

### Step 2. Share the accept path

1. In `engine-wasm/engine/tests/public_loader_parity.rs`, using its `load`, `enter`, `activate`, and
   `observe` helpers. Start both names with `wml_303_`, which the evidence command for
   `WML-CL-DO-ACTIVATION` already filters on.
   - `wml_303_accept_softkey_refuses_what_ok_refuses`. For each field below, once with an unnamed `do` and
     once with `name="send"`, clone the engine, press OK on one copy and the softkey on the other, and
     compare the result, `observe`, failure code, field variable, and navigation intent.

     | Field                         | Draft     | Expected                                        |
     | ----------------------------- | --------- | ----------------------------------------------- |
     | `format="*M" emptyok="false"` | untouched | refused, no code, no intent                     |
     | the same                      | `""`      | refused, no code, no intent                     |
     | `format="NN"`                 | `"x"`     | refused, `WML_INPUT_FORMAT_REJECTED`, no intent |
     | `format="*M" emptyok="true"`  | untouched | submits                                         |
     | `format="*M" value="Ada"`     | untouched | submits                                         |

     On refusal, also check that the field is open for correction and that the trace has no `ACTION_ACCEPT`.

   - `wml_303_other_do_types_ignore_an_invalid_field`: a `help` action on the same form opens its card.
2. See the first test fail: OK returns the empty-value error and the softkey returns `Ok(())`.
3. Make the four production changes, and change the one line in `wml_303_actions.rs`.

Verify: `cargo fmt --check`, `cargo test`, `cargo clippy --all-targets --all-features -- -D warnings`, and
`wasm-pack test --node engine-wasm/engine --features wasm-bindings`.
Commit: `fix(engine): refuse invalid input on accept softkeys`

### Step 3. Pin the native host

1. In `browser/src-tauri/src/tests/engine_wrappers.rs`, add
   `softkey_and_ok_refuse_a_required_input_alike_in_the_native_frame`. For an untouched and a cleared field,
   call `apply_handle_input_frame` with Enter and with `activate-action`, and compare the errors and the next
   frames. Without step 2, the untouched case submits and the cleared case returns `WML_TASK_FAILED`.
2. Update the two contract comments and `IB-002`.

Verify: `cargo test --manifest-path browser/src-tauri/Cargo.toml softkey_and_ok`. If it stops with
"`frontendDist` … doesn't exist", run `pnpm --dir browser run tauri:schemas` once.
Commit: `test(host): pin softkey and OK refusal in native frames`

### Step 4. Story

The existing deck `forms-username-validation.wml` is the exact case, so no new example is needed and no
Library screenshot changes.

1. The host sample's `activateAction` in `engine-wasm/host-sample/main.ts` throws on a refusal, which aborts
   a story. Catch the error and set the status to `Action error: …`, as `pressKey` does. Add `Action` to
   `FAILURE_STATUS_PATTERN` in `scripts/test-story.mjs`, so an unexpected error still fails a story.
2. Add a flow `softkey-refuses-untouched-username` to `forms-username-validation.flow.json`, with work item
   `C5-08`, spec items `WML-C-33`, `WML-CL-INPUT-EMPTY-COMMIT`, and `WML-CL-DO-ACTIVATION`, and the default
   `host-sample` target:

   | Action                      | Expected                                                                                                                                                |
   | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `activate-action do:accept` | card `register`, no navigation intent, status includes "empty value is not allowed", trace `ACTION_AFFORDANCE`, `INPUT_EDIT_START`, `INPUT_EDIT_REJECT` |
   | key `enter`                 | the same card, no intent, same status, trace `ACTION_INPUT`, `INPUT_EDIT_REJECT`                                                                        |

   It stops there because the host sample has no text entry. Slice 3 adds the Waves version, with typing and
   a submit, once Waves stories support `activate-action`.

3. Add the same IDs and one `testing-ac` line to the `.wml` header. Run
   `pnpm --dir engine-wasm/host-sample run examples:generate`.

Verify: `pnpm --dir engine-wasm/host-sample run test:story:unit`, `examples:check` in the same package,
`pnpm test:story C5-08`, and `pnpm test:story all`.
Commit: `test(story): cover the accept softkey refusal`

### Step 5. Evidence, final gates, and pull request

1. Add one evidence line to `RQ-RMK-002` in `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md`, and name the
   test and story in the `RQ-RMK-002` row of `docs/waves/SPEC_TEST_COVERAGE.md`.
2. Set `C5-08` to `done`.

Verify: `pnpm verify:change --base feat/waves-bench-ui`, `make coverage-rust-engine`, `pnpm docs:check`, and
`pnpm wap-compliance:check`. The last one must show unchanged totals.
Commit: `docs(wml): record accept softkey evidence`

PR title: `fix(engine): refuse invalid input on accept softkeys`. Open it as a draft against
`feat/waves-bench-ui`.

## Risks and open questions

| #   | Question                                                                                                                                    | Assumed answer                                                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A form can have a second required field that is empty and not focused. Neither OK nor the softkey checks it. Check every field on the card? | Not here. This item makes the two controls agree. Checking the whole card changes what OK does and needs a rule for which field takes focus. It deserves its own ticket, because the gap is real.                                                                                       |
| 2   | Check other action types, such as `options` or an unknown type that posts a form?                                                           | No. OK runs only `accept`, and Help or Back must work on an unfinished form.                                                                                                                                                                                                            |
| 3   | Should an empty refusal carry a failure code, such as `WML_INPUT_EMPTY_REJECTED`, so that the native host keeps the field open?             | Yes, as its own small ticket, for OK and the softkey together. It needs new wording in Waves. Do it before the short display reaches users: on six rows a refused field is more often off the display, and without the code the native display does not move to it.                     |
| 4   | Does this need a new normative clause or a graph change?                                                                                    | No. Five mapped clauses already cover it.                                                                                                                                                                                                                                               |
| 5   | Land before or after item 2, key scrolling?                                                                                                 | Before. They are independent, but one item 2 test uses this refusal. Both add bundled-story output, so whichever lands second reruns `examples:generate` rather than merging `examples.ts` by hand. The card-title ticket is a neighbour in `work-items.md`; expect a trivial conflict. |

The main risk is a deck that relied on the softkey to send an empty required field. That was never allowed,
and the user sees which field to fill in.
