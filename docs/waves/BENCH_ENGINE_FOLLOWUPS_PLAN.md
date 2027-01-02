# Engine follow-ups: implementation plan

- **A. A link that fails changes nothing and says so.** A broken link no longer changes a variable, and Waves no
  longer marks the whole page as failed to load. It says that the action could not be completed.
- **B. An empty required field has its own failure code.** In the desktop app the refused field now stays open and
  comes onto the display, and Waves can name it. Today it says only "Engine command failed."
- **C. Every script result has a number.** When the same script fails twice, or shows the same alert twice, Waves
  can show it twice. A script that fails from a softkey or a timer can be reported at all; today it is hidden.
- **D. Refresh leaves the display where it is.** Today it can jump by a few rows although nobody scrolled.
- **Size:** small. About 70 lines added and 35 removed in six engine files, one new snapshot field, and a few lines
  in the hosts.

Status: proposed. Date: 2027-01-02. For the design lead and the owner. Engine lane item 5 in the
[delivery plan](BENCH_DELIVERY_PLAN.md), plus three defects found since.

All four were tried together in a throwaway copy, with the model tests. The engine tests passed on native and WASM,
and so did all 85 stories, once the expectations and host lines named below were changed. Nothing from that copy is
in this branch. [What was checked](#what-was-checked) has the details.

**Two things to know first**

1. **A needs C.** The softkey's rollback also puts back the _previous_ script's result. If links simply reused it,
   every script error from a link would vanish from the interface. C fixes that rule, so C is built first.
2. **B goes silent without one line in Waves.** Waves ignores codes it does not know. Without that line, an empty
   refusal would show nothing at all. So the line is part of B.

## Tickets

All go in `docs/wml-engine/work-items.md`.

| Ticket  | Item | Title                                                 | Depends on       | Requirement IDs          |
| ------- | ---- | ----------------------------------------------------- | ---------------- | ------------------------ |
| `C5-12` | A    | A failed link changes nothing and reports its failure | `A5-04`, `C5-14` | `WML-R-012`, `WML-R-019` |
| `C5-13` | B    | Failure code for an empty refusal                     | `B5-01`, `C5-08` | `WML-R-019`              |
| `C5-14` | C    | Number every script result                            | `W0-05`, `W1-02` | `RQ-WMLS-022`            |
| `C5-15` | D    | A task keeps the display where it was                 | `F2-04`          | `WML-R-012`              |

`C5-12` is already written, as `todo`, on `test/bench-engine-properties`, and arrives with that branch. Update that
entry; do not add a second one. If another ticket has taken `C5-13` or later, use the next free numbers. `A5-04`,
`C5-08`, `F2-04`, and `M1-31` stay as they are. Their notes are history.

## What the spec requires

From the context packs for `WML-303`, `WML-204`, and `WML-306` (WAP-191_104), and `WMLS-501` (WAP-193_101).

| Clause                                | Section       | What it says here                                                                    | Item |
| ------------------------------------- | ------------- | ------------------------------------------------------------------------------------ | ---- |
| `WML-CL-TASK-FAILURE-ATOMICITY`       | §12.5.5       | When a task fails, tell the user, and keep the card, the variables, and event state. | A    |
| `WML-CL-VARIABLE-COMMIT-BEFORE-TASK`  | §10.3.4       | Field values are committed before any task runs.                                     | A, B |
| `WML-CL-INPUT-EMPTY-COMMIT`           | §11.6.3       | An empty value is accepted only when the mask and `emptyok` allow it.                | B    |
| `WML-CL-INPUT-REJECTION-ATOMICITY`    | §11.6.3       | On an invalid value, tell the user, keep the old variable, and allow another try.    | B    |
| `WMLSCRIPT-CL-FATAL-ABORT-AND-SIGNAL` | WAP-193 §12.3 | On a fatal error, abort the script and signal the failure to the user agent.         | C    |
| `WML-CL-REFRESH-REDISPLAY`            | §12.5.4       | Refresh redisplays the current card. It does not say where the display should be.    | D    |

No clause, count, compliance row, or graph input changes. D is our own rule, from `F2-04`.

---

# Item C: number every script result (`C5-14`)

## Rule

**Each time the engine records a script result, a counter goes up by one.** The counter and the other `lastScript…`
values always belong together. A task that fails takes back what the script changed, but not the report that it ran.

| Case                                                       | Today                                      | After                                    |
| ---------------------------------------------------------- | ------------------------------------------ | ---------------------------------------- |
| The same script fails twice, or shows the same alert twice | The two snapshots are equal                | The counter differs                      |
| A script fails from a link                                 | Reported                                   | Reported, with a new number              |
| A script fails from a softkey, timer, or `onenter…` event  | **Hidden.** The previous result comes back | Reported, with a new number              |
| A script shows an alert, then goes to a missing card       | From a link, an error and the alert        | An error, and no alert or timer request  |
| Script A opens a card whose entry event runs script B      | Only B's result is kept                    | The same. The counter goes up by two     |
| Keys, wheel, or a timer tick that runs no script           | The old result stays                       | The same, with the same number           |
| A new deck, a `newcontext` card, or `newContext()`         | The result may be cleared                  | The same. **The counter is never reset** |
| A deck that fails to load because its entry script fails   | The whole load is thrown away              | The same. The counter does not move      |
| `executeScriptRef…` called by a host                       | Records a result                           | Counts. `executeScriptUnit` records none |

## Design

**Name: `scriptExecutionSequence`.** An unsigned 32-bit number, 0 before the first script. It follows the existing
`historyPushSequence`.

- **It lives in the snapshot,** beside the `lastScript…` fields. It is not in the presentation frame. That frame's
  id is a hash of its content, so a counter there would change the id of a display that looks the same.
- **`record_script_outcome`** in `engine_runtime_internal.rs` adds one and stores the outcome. Both places that
  record a result call it: `invoke_script_ref_internal` and `execute_script_contained`. When a script works but the
  card it goes to does not, `invoke_script_ref_internal` corrects the same result, so that does not count again.
  There it also clears the dialog and timer requests, as it does for any other failed script.
- **The rollback** (`NavStateRollback` in `navigation.rs`) captures the counter. `restore` puts back the old script
  result only if the counter has not moved. It never puts back the counter.
- **Loading a deck** builds a new engine, so `load_deck_context_bounded` must copy the counter across, for every
  kind of navigation. Forgetting this resets it to 0, and the next script would look like the last one.

**A host** keeps the last number it saw. If the number differs, the result is new. Compare with "not equal", and
take the first number it reads without announcing anything.

**No name for the script that ran.** The second use, clearing an error when the same script next succeeds, needs
one more field: the script's address and function. That is about 25 more lines, and a URL in the snapshot that the
diagnostics export would have to clean. The counter alone allows a simpler rule: _the next script that succeeds
clears the script error_. See question 3.

# Item A: a failed link (`C5-12`)

## Rule

**A link runs its task exactly as a softkey does.** The defect is wider than the one reported.

| What fails, from a link                       | What changes today, and should not                             | Code today        |
| --------------------------------------------- | -------------------------------------------------------------- | ----------------- |
| The card does not exist                       | Every select's variable on the card                            | None              |
| The target card cannot be set up              | The same                                                       | None              |
| The target card's `onenterforward` task fails | The same                                                       | `WML_TASK_FAILED` |
| The script is missing or invalid              | The same                                                       | None              |
| The script sets a variable, then fails        | The same, **and the script's variable**                        | None              |
| The script calls `newContext()`, then fails   | **All variables, the history, and the timer are gone**         | None              |
| Variable memory is full                       | Nothing, but the link fails where a softkey resets and retries | None              |

After: nothing changes in any of these, and the code is `WML_TASK_FAILED`. The last one frees memory, retries, and
reports `WML_CONTEXT_RESET`, as a softkey does today. The error text a native caller gets stays the same.

What does not change:

- **Focus, scroll, card, and history** were already kept when a card cannot be entered.
- **An open draft** cannot be open on a link. A click on a link commits the open field first, as leaving a field
  always does. If that is refused, the link never runs. If it works, the value stays even when the link then fails.
  A failing `onpick` task behaves the same way.
- **A link to another deck** succeeds in the engine, which only asks the host to load it. If that load fails, the
  host handles it, for links and softkeys alike.

## Design

**One mechanism.** In `handle_key_internal`, both the link and the anchor case call `execute_card_task_action`. A
link becomes `CardTaskAction::Go { href, request: CardGoRequest::default() }`. Delete `execute_action_href`. What is
left of it was already a copy of the task path, so nothing in navigation needs restructuring. Update the comment in
`fuzz/fuzz_targets/engine_wml_fuzzer.rs` that names it.

**In the hosts,** the special case for a missing script unit has no use any more, because every failed script now
has a code. Delete `allow_recorded_frame_failure` and its two unit tests from `engine_adapter.rs`, and use
`allow_recorded_runtime_failure` instead. Delete the same case (`publishScriptFailure`) from
`browser/frontend/src/test-support/wasm-browser-test-host.ts`.

# Item B: a code for an empty refusal (`C5-13`)

## Rule

**Code: `WML_INPUT_EMPTY_REJECTED`.** Safe message: "An empty value is not allowed in this field." The error text
stays "Input 'x' rejected: empty value is not allowed". The code is set and cleared exactly as
`WML_INPUT_FORMAT_REJECTED` is: the next input, an edit, or a cancel clears it.

| An empty, required field, and then                     | Code today        | Code after                 |
| ------------------------------------------------------ | ----------------- | -------------------------- |
| OK, or an accept softkey, whether opened or not        | None              | `WML_INPUT_EMPTY_REJECTED` |
| Up, Down, or a click on another item, while open       | None              | `WML_INPUT_EMPTY_REJECTED` |
| Help, another softkey, or the card's timer, while open | `WML_TASK_FAILED` | `WML_INPUT_EMPTY_REJECTED` |
| Help, when the field was never opened                  | None; Help opens  | The same                   |

**The native host needs no new code.** It already returns a frame for any failure with a code. So the field stays
open, the display shows it, and the frame is current. The "stale frame" error after a wheel tick, in the web test
host, goes away for the same reason. A direct `commitFocusedInputEdit` call in the native host still returns an
error, as it does for the format refusal. Waves does not use it that way.

**Help while a refused field is open.** The delivery plan asks this ticket to decide it. Today the desktop app
closes the field, so Help works. After B it stays open, and Help is refused until the user types something valid or
cancels. That is already so in WASM, and for the format refusal in both hosts. Keep that one rule: §10.3.4 commits
fields before any task. Back still works, unless the card gives it a task of its own. See question 1.

## Design

In `commit_focused_input_edit_internal`, the match on `input_rejection` picks both the failure and the reason, then
sets `last_runtime_failure` once. Add the code and `RuntimeFailure::input_empty_rejected()` in `lib.rs`.

**One entry in Waves, in the same commit.** In `runtimeFailureCopy` (`waves-copy.ts`), map the code to
"{field}: An empty value is not allowed in this field."

# Item D: refresh and the display (`C5-15`)

**It is a defect, and wider than reported.** I confirmed it on unmodified code, on 20 columns:

| Steps, starting at the end of the card                                  | Shown before | Shown today | After |
| ----------------------------------------------------------------------- | ------------ | ----------- | ----- |
| Cancel a long draft, then refresh, which fills another field            | row 26       | row 29      | 26    |
| One refresh makes the card shorter, a second makes it longer. No fields | row 20       | row 28      | 20    |
| The same, where a script from a softkey makes it longer                 | row 20       | row 28      | 20    |
| Refresh does not change the card's length                               | row 26       | row 26      | 26    |
| Refresh makes the card shorter than the display's position              | row 28       | row 20      | 20    |

**Why.** When a card gets shorter, the frame shows its last screen, but the engine keeps the old position. When the
card grows, the old position is valid again and comes back. The last row of the table is correct: there is nothing
lower to show. The jumps are not. Two identical displays give different results for the same key.

**Rule.** A task that stays on the card, such as refresh, keeps focus and leaves the display at the row that was
shown. Only if the card is now too short does it show the last screen instead.

**Design.** Add `settle_display` to `viewport.rs`. It stores the position that the last frame showed. Call it first
in `execute_card_task_action_bounded`, before the open field is committed. After A, every link, softkey, timer, and
entry event goes through there. It costs one layout per task, which each key press already pays.

**Left alone:** a host that calls `setVar` directly can still cause the jump. Waves never does.

---

# Contract, hosts, and parity

| Surface                                                | Change                                                                                                                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `engine-wasm/contracts/wml-engine.ts`                  | C: `scriptExecutionSequence(): number`, with the rule above. A, B, D: comments (below)                                                 |
| `engine_wasm_bindings.rs`                              | C: `scriptExecutionSequence`                                                                                                           |
| `EngineRuntimeSnapshot` in `contract_types.rs`         | C: `script_execution_sequence: Option<u32>`, always set. Optional, like `historyPushSequence`, so that existing fixtures still compile |
| `engine-host.ts`, `tauri-host-client.ts` (generated)   | C: `scriptExecutionSequence?: number`. Run `pnpm --dir browser run contracts:codegen`. Nothing else changes                            |
| Presentation frame version (3), debug protocol version | None. No frame or debug field changes, and every addition is optional                                                                  |
| `docs/wml-engine/INTENDED_BEHAVIORS.md`                | `IB-002`: the empty refusal, links, and the kept script result. `IB-003`: a plain link now uses the same task path as all others       |
| `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`          | C: one row                                                                                                                             |

**Comments to change in `wml-engine.ts`:**

- On `handleKey`: fatal scripts no longer "remain errors". They leave a failure code, and frame hosts publish the frame.
- On `lastRuntimeFailureCode`: links are included; describe `WML_INPUT_EMPTY_REJECTED` beside the format code.
- On `handleKey`, where it lists what moves the display: add the rule from D.

**Parity.** All the logic is in shared code. The main tests are in `tests/public_loader_parity.rs`, which runs on both
targets, and the model tests do too.

**Host sample.** When a key fails with a code, it shows a fixed sentence. With C, add the counter to
its snapshot in `renderer.ts`. With A, change `pressKey` in `main.ts` to show `lastRuntimeFailureMessage`, or the
script's error if this key produced a new failed script result.

## What the interface can do, and must do

| Item | It can now                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------------- |
| A    | Treat a broken link like a failed softkey, with no failed-load bar.                                   |
| B    | Recognise a refused field by code, delete `isFieldRejection`, and behave the same in the desktop app. |
| C    | Announce a script result when its number changes, and drop its text comparisons.                      |
| D    | Nothing new.                                                                                          |

**When these changes meet `feat/bench-1-foundations`,** whichever lands second makes these edits there. I ran that
branch's web tests against the changed engine to find them:

- `runtimeFailureSource` must count the new code as a field refusal. Three web tests fail until the message and this are in:
  "a rejected submission can be corrected…", "a corrected empty field stops being an error…", and "a refused field
  stays an error…". The fixed texts in `status-strip.test.mjs` and `error-texts.ts` change too.
- **A failed script link shows "The requested page action could not be completed." instead of the script's error.**
  The controller posts the general message last. When the frame holds a new failed script result, it must show that
  instead. Until then the native check `waitForScriptFailure` fails on that branch.

## Existing tests and stories whose expectation changes

| Item | Test or story                                                                             | Change                                                         |
| ---- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A    | `snapshot_exposes_script_error_class_and_category` (`engine_flow.rs`)                     | The failed script returns a snapshot with a code, not an error |
| A    | `a_sticky_script_trap_…` and `an_executed_or_invalid_unit_…` (`engine_adapter.rs`)        | Deleted with the function they test                            |
| A    | Story `waves-network-missing-fragment-error`                                              | `navigationStatus` is `loaded`, with the task message          |
| B    | `wml_303_accept_softkey_refuses_what_ok_refuses` (`public_loader_parity.rs`)              | Its two empty cases expect the code                            |
| B    | `softkey_and_ok_refuse_a_required_input_alike_in_the_native_frame` (`engine_wrappers.rs`) | Two frames with the code and an open field, not two errors     |

That is four changed and two deleted. Nothing changes for C or D, and no `F2-04` test changes. Both username stories
and the failing-script story keep their text, because of the Waves entry and the host sample change.

---

# Order of work

**One branch, one pull request, and one commit for each ticket:** `fix/bench-engine-followups`, cut from
`feat/waves-bench-ui`, in the order C, A, B, D. A needs C. All four touch the same functions, contract file, and host
sample, so separate pull requests would be a stack. Any commit but C can be reverted alone; reverting C also needs A
reverted.

**Start after `test/bench-engine-properties` is merged.** It brings `C5-12`, the model tests, and the rule that
every behaviour change extends them. If it has not merged, do the steps marked **Model** as plain tests in
`public_loader_parity.rs`, and note in each ticket that they must be ported.

Write each test first and see it fail for the stated reason. Cargo commands run in `engine-wasm/engine`, the rest
from the repository root.

**Gates for every step:** `cargo fmt --check`, `cargo test --locked`,
`cargo clippy --all-targets --all-features -- -D warnings`, `wasm-pack test --node`,
`cargo test --manifest-path browser/src-tauri/Cargo.toml`, `pnpm test:story all`, and `pnpm docs:check`.

### Step 1. Number script results (`C5-14`)

1. Add the three new tickets, and mark the one in hand `in-progress`. Run the four context packs above.
2. **Parity test** `script_results_are_numbered`: each row of the table in item C, using units registered with
   `register_script_unit` and `register_script_entry_point`. Include a second deck for every `DeckNavigationKind`.
   It fails because the method does not exist. Once it does, the softkey and timer rows still fail, with the old result.
3. **Native test** in `engine_flow.rs`: a failing script from a softkey, run twice, gives two frames with the same
   error and different numbers.
4. Make the engine, binding, contract, host, and web test host changes. Regenerate the contracts.
5. **Model.** Scripts enter the model here, because this is when they next change.
   - `deck.rs`: `Task::Script(Script)`, with `Alert` (shows an alert), `Missing` (not registered), and `SetThenFail`
     (sets `v0`, shows an alert, goes to a missing card). `load_wml` in `driver.rs` registers the units.
   - `decode.rs`: one in eight of the tasks that go to a card becomes a script.
   - `model.rs`: the counter, whether the last script worked, and how many alerts it left. `run` keeps them when a
     task fails. `rules.rs`: compare all three after every step.
6. **Mutations,** each caught in the trial: always restore the result; restore the counter; keep the alerts of a failed
   script. The first gives `step 0, Ok: scripts: found (1, None, 0), expected (1, Some(false), 0)`.
7. **Story.** Add the flow `a-repeated-script-failure-is-a-new-result` to `script-link-execution.flow.json`: fail,
   Continue, Back, fail again. The error is the same and `scriptExecutionSequence` goes from 1 to 2. Allow that key,
   as a whole number, in `generate-example-manifest.mjs`, and run `examples:generate`.

Also run `pnpm --dir browser run contracts:check` and `pnpm --dir browser/frontend run typecheck`.
Commit: `feat(engine): number every script result`

### Step 2. Links share the task path (`C5-12`)

1. **Parity test** `a_failed_link_leaves_what_a_failed_softkey_leaves`. For each row of the table in item A, clone
   the engine, then run the task by link, by `<anchor>`, by click, and by softkey. Compare the result, `observe`,
   variables, context epoch, timer, code, and script result. It fails on the select's variable.
2. Make the engine change. Then change the hosts, and the tests and story in the table above.
3. **Model.** Remove the workaround: `select_var` in `deck.rs` returns `var(index)`, so a select shares variables
   with inputs. Take `#[ignore]` off `failed_link_changes_no_variable`.
   **One model mistake appears when you do this.** `Model::commit` sets every select's variable when one select is
   committed. The engine is right to set only that one. Correct the model: insert that select's variable only.
4. **Mutation:** call `sync_all_select_variables_on_active_card()` before the link's task. The un-ignored test
   fails, and so does a generated scenario: `variable v3: found Some("a"), expected Some("")`.
5. **Story.** Add a host-sample flow to `missing-fragment.flow.json` for `C5-12`: the card stays and the message is
   the task message. The deck does not change.

Commit: `fix(engine): roll back a failed link as a failed softkey`

### Step 3. The empty refusal (`C5-13`)

1. Change the two cases in `wml_303_accept_softkey_refuses_what_ok_refuses` and see them fail with no code. Add a
   parity test, `an_empty_refusal_has_its_code_on_every_route`, for each row of the table in item B. Check that an
   edit and a cancel clear the code.
2. **Native test:** replace `softkey_and_ok_refuse_…` with one on a card that scrolls. For OK and the softkey, an
   untouched and a cleared field: a frame with the code, the field open and on the display, and no request. A wheel
   step from that frame works. Help is refused, and works after a cancel.
3. Make the change in the engine and in `waves-copy.ts`, with a case in its test.
4. **Model.** `Refused` holds the failure code: empty, format, or task failed. `Model` keeps the last code, every
   step that sends an input clears it, and `check_model` compares it. This also checks A's code.
5. **Mutation:** report a failed task for the empty refusal. It fails with
   `found Some("WML_TASK_FAILED"), expected Some("WML_INPUT_EMPTY_REJECTED")`.
6. **Story.** In `forms-username-validation.flow.json`, both empty-refusal flows gain `C5-13` and expect
   `focusedInputEditName` to be `username`. Their texts stay.

Commit: `feat(engine): give an empty refusal its own failure code`

### Step 4. The display after a task (`C5-15`)

1. **Parity test** `a_task_keeps_the_display_where_it_was`: each row of the table in item D, and the script row by
   link too. It fails with the "today" rows.
2. Add `settle_display` and its call.
3. **Model.** Take `#[ignore]` off `refresh_leaves_the_display_where_it_is`. The check it needs is already there.
4. **Mutation:** delete the call. That test fails with `step 7, Softkey(0): offset: found 23, expected 11`.
5. **No story.** It needs a bundled card that grows and shrinks, and none does. Say so in the ticket.

Commit: `fix(engine): keep the display where it was when a task refreshes`

### Step 5. Evidence and pull request

1. Add one evidence line for each of `C5-12`, `C5-13`, and `C5-15` under `RQ-RMK-002` in
   `RUNTIME_MARKUP_SPEC_TRACEABILITY.md`, and one for `C5-14` under `RQ-WMLS-022` in
   `WMLSCRIPT_SPEC_TRACEABILITY.md`. Name the new flows in `SPEC_TEST_COVERAGE.md`.
2. In the delivery plan's engine lane, link this plan from item 5 and mark it built as `C5-13`. Add items 6 (`C5-12`),
   7 (`C5-14`), and 8 (`C5-15`), each "any time", with 5 to 7 needed by the status strip.
3. Set the four tickets to `done`.

Verify: `pnpm verify:change --base feat/waves-bench-ui`, `make coverage-rust-engine`, `make test-rust-engine-deep`,
`pnpm wap-compliance:check` (unchanged totals), and
`cargo +nightly fuzz run engine_model_fuzzer -- -runs=1000 -max_len=481 -seed=1`.
Commit: `docs(wml): record engine follow-up evidence`

PR title: `fix(engine): report failed links, empty refusals, and repeated scripts`. Draft, into `feat/waves-bench-ui`.
The body lists each mutation with its message.

## Not in scope

- The interface changes that use these facts, beyond the one message in B.
- Required fields that are not focused (`C5-09`), hidden edits (`C5-10`), and a click after `onpick` (`C5-11`).
- Softkey labels, the size of the display, and how keys scroll.
- An alert lost because a second script ran in the same step. Only the last script's result is kept, as today.
- Script timer requests. Waves schedules the same request again on every snapshot (`engine-timer-runtime.ts`). C's
  number gives it a way to stop, but that is a host fix.

## Risks and open questions

| #   | For         | Question                                                                                                                           | Assumed answer                                                                                                                                                                                                           |
| --- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Design lead | B: while a refused empty field is open, Help is refused too. In the desktop app that is new, and there is no on-screen Cancel. OK? | Yes. Both hosts and both refusals then follow one rule, and typing one valid character clears it. If not, "another action drops a draft the user did not change" is a small ticket of its own, for both hosts.           |
| 2   | Design lead | B: the words "{field}: An empty value is not allowed in this field."                                                               | Use them. They match the format message, and keep the phrase that stories and web tests look for. Changing them later touches only Waves.                                                                                |
| 3   | Design lead | C: may the next script that succeeds clear a script error, even if it is a different script?                                       | Yes. The strip has one line, and the newest result matters most. The weak case is a script run by a timer, which could clear an error before it is read. If that matters, add the script's name as its own small ticket. |
| 4   | Design lead | When a script link fails, show the script's error and not the general task message?                                                | Yes, as today. The interface must choose, because both now arrive in one frame.                                                                                                                                          |
| 5   | Design lead | D: is the rule right?                                                                                                              | Yes. It is the `F2-04` rule applied to one more case. If not, drop step 4; nothing depends on it.                                                                                                                        |
| 6   | Owner       | One pull request for four tickets, with one line of Waves text in it?                                                              | Yes, for the reasons under [Order of work](#order-of-work).                                                                                                                                                              |

**Main risk.** A link that runs out of variable memory now resets the page context, as a softkey does, where it used
to fail and change nothing. That needs about 1 MB of variables, and the user is told.

## Design lead's answers

Answered 2027-01-02.

| #   | Answer |
| --- | ------ |
| 1   | Yes, for now. While a refused empty field is open, Help and other actions are refused too, in both hosts, and the field at fault is on the display. File "another action drops a draft the user did not change" as a `todo` ticket in step 3, so the question is decided when the handset's softkeys are drawn (interface slice 3) and not forgotten. |
| 2   | Use the words as proposed. The interface's last wording task may reword them; that touches only Waves. |
| 3   | **No.** A script error is not cleared because some other script succeeded. It stays until the next navigation or a message of the same or higher importance, which is the design's rule. A timer's script must not be able to clear an error before it is read. So the interface uses the number for one thing only: to show a repeated failure or dialog. Rewrite the sentences in "What the interface can do, and must do" that assume otherwise. If clearing by the same script is wanted later, the script's name is its own small ticket. |
| 4   | Yes. The script's own error is shown, not the general task message. |
| 5   | Yes. Refresh leaves the display where it is. This is the key-scrolling rule applied to one more case. |

Question 6 is the owner's: one pull request for the four tickets, with the one line of Waves text. Merging this
plan accepts it.

**One more thing for whoever builds this.** The model tests are being extended before they merge, so that they
also read what the engine tells the host: failure codes and their reasons, frame identity, and the text drawn.
Each step here must keep those checks passing and extend them: step 3 adds the empty code to the model's refusal
reasons, and step 2 removes the model's imitation of today's link behaviour.

## What was checked

**Read** at `origin/feat/waves-bench-ui` (`e422d963c`): the engine's task, script, input, viewport, loading, and
binding code; both contracts and their generators; the native adapter and its tests; the host sample, story runner, and
web test host; the plans, tickets, and rules this follows. Also the strip, presenter, and controller on
`feat/bench-1-foundations` (`0273fa418`), and the model tests and their report at `7adcc83db`.

**Ran,** all in scratch copies, never in a checkout:

| What                                                                                     | Result                                                                                                                                         |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Probes on the unmodified engine                                                          | Confirmed every "today" entry for A and D, and the hidden script results in C. The rest of C and B is from the code                            |
| A with the softkey's rollback as it is                                                   | `script_link_returns_error_when_unit_is_missing` fails: the script error is lost. This is why C comes first                                    |
| All four changes: native engine tests, WASM tests                                        | Pass, after the two empty cases were updated. 566 unit tests needed no edit                                                                    |
| Model tests with scripts, failure codes, shared select variables, and both tests enabled | Pass, also with 12,000 cases on another seed. Before scripts, codes, and D were added, 20,000 cases on each of seeds 11, 12, and 13 passed too |
| The mutations listed above                                                               | Each one caught                                                                                                                                |
| Native host tests                                                                        | Only the tests named above change                                                                                                              |
| All 85 stories, before the host edits                                                    | Four failed: the two username flows, the failing script, and the missing fragment                                                              |
| All 85 stories, after them                                                               | Pass                                                                                                                                           |
| Clippy, frontend unit tests, and the contract generator with the new field               | Pass; only the two generated files named above change                                                                                          |
| `feat/bench-1-foundations` web tests against the changed engine, without its edits       | Three of 21 fail, as listed above                                                                                                              |

**Not run:** the new parity tests and stories as named here, the fuzz target, coverage, the native Kannel lane, the
and the
rendered visual gate. The double scheduling of script timers comes from reading the code only.
