# Property, state-machine, and fuzz tests for the WML engine

Status: proposed. Date: 2027-01-02. Paths are from the repository root unless they start with `src/` or
`tests/`, which are inside `engine-wasm/engine/`.

**Goal.** Check the engine against a simple model of its own rules, on thousands of generated decks and input
sequences, and require the same of every future engine change.

**Approach.** One small description of a deck and its inputs turns into WML text and host calls. A model in
about 350 lines says what each input should do. One driver sends a generated scenario to both and compares
them after every step. The same driver runs under `cargo test`, in the WASM tests, and in a new fuzz target.

**Tools.** `proptest` 1.12 for native tests. `wasm-bindgen-test` and `cargo-fuzz`, both already in use, for the
rest. No other new dependency.

**Feasibility.** Nothing blocks this. Everything the model needs can be read through the public API, mostly
because `WmlEngine` is `Clone`: history is read by pressing Back on a copy, and row positions by wheeling a
copy. I built the generator, model, rules, scrolling checks, and fuzz target in a throwaway copy, and they work.
That trial also found an engine defect and ruled out two other designs. Decisions 9 and 6 describe them.

**Correction to the brief.** A state-machine test already exists: `tests/navigation_state_machine.rs` checks
every four-step sequence of seven commands on one fixed deck, on both targets. It stays. It is exhaustive but
narrow: no fields, softkeys, scrolling, or other decks.

## Global constraints

| Constraint                    | Value                                                                       |
| ----------------------------- | --------------------------------------------------------------------------- |
| Engine behaviour change       | None. `git diff -- engine-wasm/engine/src` is empty, except for Task 8's test module |
| New dependencies              | `proptest` 1.12, native dev-dependency only, default features off, `std` on |
| `unsafe`                      | None                                                                        |
| Added `cargo test` time       | At most 10 s locally (measured: 5 s) and 40 s in CI                         |
| Cases in `cargo test`         | 256 model, 128 frame rules, 64 key sweeps, and 64 fixed on both targets     |
| Seed in `cargo test`          | Fixed at 1, overridden by `PROPTEST_RNG_SEED`                               |
| Shrinking                     | At most 20,000 attempts                                                     |
| Generated size                | At most 80 records, 5 cards, 4 paragraphs of 5 items, 3 softkeys, 40 steps  |
| Coverage gates                | Unchanged: 90% of lines, 85% of functions                                   |

**Words used here.** An *item* is anything that can take focus: a link, input field, or select. An item is
*hidden* when none of its rows is on the display. A *mutation* is a deliberate, temporary break in the engine
that proves a test can fail.

---

# Decisions

## 1. Tools

**`proptest`, and not `proptest-state-machine`.** In `Cargo.toml`:

```toml
[target.'cfg(not(target_arch = "wasm32"))'.dev-dependencies]
proptest = { version = "1.12", default-features = false, features = ["std"] }
```

- **Why a dependency at all.** Generating random values is easy. Shrinking a failure to the smallest case that
  still fails is not, and a 40-step failure is useless without it. In the trial, no failure shrank to more than
  seven steps, and most to three or fewer.
- **Maintenance.** It is MIT or Apache-2.0, needs Rust 1.88, and is never shipped. Dependabot already groups
  the engine's Cargo updates, and the security workflow already audits its lockfile.
- **`Cargo.lock`** gains 13 packages and changes none: `bitflags`, `chacha20`, `core_detect`, `cpufeatures`,
  `getrandom`, `libc`, `proptest`, `r-efi`, `rand`, `rand_core`, `rand_xorshift`, `regex-syntax`, `unarray`.
  Commit it, because CI uses `--locked`. **`fuzz/Cargo.lock` does not change.**
- **Keeping it off WASM.** The table above does it. To verify,
  `cargo tree --target wasm32-unknown-unknown -e normal,build,dev -i proptest` prints
  `warning: nothing to print.` No new guard is needed: if the dependency leaks, `getrandom` refuses to compile
  for that target, so the existing `wasm-pack test --node` job fails.

| Rejected                 | Why                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `proptest-state-machine` | It exists for inputs that are only valid in some states. Ours always are, because "press softkey 2" is resolved against the current frame. It would also need a second driver for fuzzing and WASM. |
| `quickcheck`             | It would work too. `proptest` has documented settings for the seed, case count, and shrink limit, which decision 7 relies on.   |
| `arbitrary`              | See decision 6.                                                                                                                 |

## 2. Generators

**A scenario is a list of four-byte records, and every list is a valid scenario.** One record adds one thing: a
card, a link, a field, a softkey, a key press. `decode` folds the list into typed values, which render to WML.

This gives one generator for all three uses, as the Duplication Policy asks: `proptest` supplies random
records, the fuzzer supplies bytes, and the WASM test supplies a fixed sequence. Removing a record removes
exactly one thing, so shrinking works well.

**It lives in `tests/engine_model/`.** That is one integration test binary, so it loads decks through the
strict public loader. Unit tests inside `src/` go through a fixture rewrite that accepts looser input. The fuzz
target includes the same files with `#[path]`. A separate crate was rejected: it would add a manifest and a
lockfile to share about five files.

| File           | Holds                                                                                | Uses `proptest` |
| -------------- | ------------------------------------------------------------------------------------ | --------------- |
| `deck.rs`      | Deck types and `to_wml`                                                              | No              |
| `decode.rs`    | Records to scenario                                                                  | No              |
| `model.rs`     | The model                                                                            | No              |
| `rules.rs`     | The invariants, as functions that return `Result<(), String>`                        | No              |
| `driver.rs`    | `Scenario`, `Step`, and the loop that sends steps to both sides                      | No              |
| `scroll.rs`    | The key scrolling rules (Task 8)                                                     | No              |
| `scenarios.rs` | Named scenarios, including every failure ever found                                  | No              |
| `main.rs`      | The tests. Everything that uses `proptest` is in one module that WASM does not build | Yes             |

**Two kinds of deck.** *Plain* decks use only what the model describes. *Wild* decks add `newcontext`,
`onenterforward`, and `onenterbackward`, and are checked against the frame rules only. This keeps the model
simple without leaving those features untested.

Random malformed text stays the job of the existing `engine_wml_fuzzer`.

## 3. The state machine

**State:** current card, focus, history, push count, the open field and its draft, variables, the value each
control holds, whether an external request is pending, and time left on the timer.

**Steps:** each one is a call in `engine-wasm/contracts/wml-engine.ts`.

| Step           | Host call                                              | What the model says                                                                                                                                                               |
| -------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Up`, `Down`   | `handleInput` key                                      | In an open select, changes the choice. Otherwise commits the open field, and if it is refused, stops. Then moves focus.                                                          |
| `Ok`           | `handleInput` key                                      | Link: run its task. Select: open it, or commit it. Field: run accept if the card has one, or else open or commit it. No items: run accept if there is one.                       |
| `Softkey(n)`   | `handleInput` action from the current frame            | `accept` type: the accept rule. Other types: run the task.                                                                                                                       |
| `Click(n)`     | `handleInput` click on the nth hit region              | Commit the open field if another item was clicked, move focus, then as `Ok`.                                                                                                      |
| `Back`         | `navigateBack`                                         | If a `prev` softkey is active, run its task. Otherwise return to the last card. Returns whether it was handled.                                                                  |
| `Wheel(n)`     | `handleInput` scroll                                   | Moves the display only.                                                                                                                                                          |
| `Open`         | `beginFocusedInputEdit` or `beginFocusedSelectEdit`    | Opens the field on its current value. Reopening an open field discards its draft.                                                                                                |
| `Type(n)`      | `setFocusedInputEditDraft`                             | Replaces the draft, cut to `maxlength`.                                                                                                                                          |
| `Pick(n)`      | `moveFocusedSelectEdit`                                | Moves the choice, wrapping.                                                                                                                                                      |
| `Close`        | both `commitFocused…` calls                            | Commits, or refuses and stays open.                                                                                                                                              |
| `Cancel`       | both `cancelFocused…` calls                            | Drops the draft.                                                                                                                                                                 |
| `Tick(ms)`     | `advanceTimeMs`                                        | Counts down. At zero, runs the timer's task.                                                                                                                                     |

**The accept rule:** if no field is open and the focused field's value is not allowed, open it. Then run the
task.

**Running a task:** commit the open field, set each select's variable, then act. If any part fails, everything
goes back to how it was before the task, and the field stays open. The model does this by copying itself first.

**What the model predicts exactly, and what it only bounds:**

- On a card that fits the display, everything is exact.
- On a card that scrolls, the model takes focus from the engine after Up and Down, and `scroll.rs` checks the
  press. Exact: whether the press moves focus, scrolls, or wraps; which item gets focus; and the offset after a
  scroll or a wrap. Bounded: the offset after a focus move. There the rule is that the item is wholly shown, and
  that the display moved by no more than the item's height.
- At six rows or any other height, the engine cannot be tested yet. The arithmetic can, and Task 8 tests it at
  heights 1 to 8.

After every step the driver compares the card, focus, push count, every variable, the draft or choice, the
timer, the softkeys offered, and whether an external request is pending. At the end it presses Back on a copy
until history is empty.

## 4. Invariants

See the [table below](#invariants).

## 5. Native and WASM parity

**The same scenarios run against the same model on both targets, each through its own public boundary.**
Parity cannot be tested by compiling the WASM entry points natively: they exist only for `wasm32` and take
JavaScript values.

- On WASM, the driver sends events through `handle_input_wasm`. It also checks that the frame JavaScript
  receives from `render_frame_wasm` equals the Rust frame.
- It runs the named scenarios and 64 generated ones from a fixed sequence built into the test. Measured cost:
  2.2 s.
- **What this does not prove:** that the two targets draw byte-identical frames. That would need recorded
  output, which would change in almost every engine pull request. `tests/public_loader_parity.rs` already
  compares selected output this way.

## 6. Fuzzing

**Add a second target, `engine_model_fuzzer`,** which passes bytes to `decode::from_bytes` and runs the same
driver and rules. It adds no dependency.

| Approach                             | Trial result                                                                                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Records (chosen)                     | With change 2's defect put back, found it in 20 s from nothing, and in 2 s with seeds. Found a subtle scrolling mutation in under a minute.                          |
| `#[derive(Arbitrary)]` on the types  | Averaged one card, one item, and one step. Missed change 2's defect in 60 s and 120,000 runs.                                                                        |
| `proptest` strategies fed with bytes | Hangs. When the bytes run out it reads zeros, and the random-range code rejects zeros forever.                                                                       |

**Seeds.** Commit 16 files, `seed-mixed-00` to `seed-mixed-15`, each 481 bytes: one settings byte and 120
records. They hold pseudo-random bytes, so that fuzzing starts from full-length scenarios. With them, about 940
runs covered more code than 93,000 runs without. A crash found later is committed as
`seed-<ticket>-<what>`, and also as a named scenario.

## 7. Determinism and cost

| Measured on a 10-core Mac                                  | Time                                     |
| ---------------------------------------------------------- | ---------------------------------------- |
| `cargo test` today, already built                          | 0.8 s                                    |
| Added by `engine_model`                                    | 4.5 to 5.5 s, and 7.5 s under `llvm-cov` |
| Added to a clean build                                     | 3 s                                      |
| 12,000 cases of every property, release build              | 36 s                                     |

On a CI runner, which uses `llvm-cov`, I estimate 15 to 25 s, at two to three times slower. If it passes 40 s,
lower the case counts, never the checks.

**Reproducing a failure.** The seed is fixed, so a CI failure happens again locally with plain `cargo test`.
The message holds the smallest failing scenario and its WML.

**Regression files: none.** `proptest` can save failing seeds, but a seed means something else as soon as the
generator changes, so the file decays silently. Turn saving off. Add the printed scenario to `scenarios.rs`,
which is committed, readable, and runs on both targets.

**Fuzzing on pull requests: yes, briefly.** The fuzz target shares files with the tests, so an edit there can
break its build without anyone noticing until Monday. The job also replays the seeds and explores a little.

| File                                 | Change                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/engine-fuzz.yml`  | Also runs on pull requests that touch `engine-wasm/engine/**` or itself. Runs both targets. Weekly, it also runs a deep property job.                     |
| `Makefile`                           | New `test-rust-engine-deep`: 20,000 release cases with a fresh seed, which it prints                                                                      |
| `ci.yml`, `extended-quality.yml`     | No change. Their coverage, WASM, and Clippy jobs pick the tests up.                                                                                       |
| `.pre-commit-config.yaml`            | No change. The pre-push `cargo test` hook gains about 5 s.                                                                                                |

**Cost of the pull request job:** measured at about 100 s of fuzzing plus 25 to 40 s of building on the Mac. I
estimate 6 to 9 minutes of one Linux runner, alongside the existing jobs. It is not a required check at first
(question 2).

## 8. The rule

Add to `docs/agents/RUST_ENGINE_STEERING.md`, section 9:

> 6. Property, state-machine, and fuzz tests:
>
> - Every change to engine behaviour extends `tests/engine_model/` in the same pull request:
>
> | If the change                                                     | Then                                                                              |
> | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
> | adds or alters a rule about what the engine does                  | add or extend a check in `rules.rs` or `scroll.rs`                                |
> | adds or alters state that lasts from one input to the next        | add it to `Model` and compare it after every step                                 |
> | adds a host input, or a WML feature that affects behaviour        | add it to `Step` or the deck types, with a record in `decode.rs`. Fuzzing follows |
> | adds a parser or decoder of untrusted bytes                       | add a fuzz target for it, with seeds                                              |
>
> - Prove each new check can fail: break the engine on purpose, and put the break and the failure message in
>   the pull request.
> - If a test finds an engine bug, stop and report it. Add the case to `scenarios.rs`. Do not loosen the check,
>   narrow the generator, or change the seed to get past it, unless the code names an open ticket.
> - The only exceptions are changes that cannot alter behaviour: documentation, comments, generated contracts,
>   and refactors that pass the existing tests unedited. Name the exception in the pull request.

Add to the checklist in section 13:

> 8. `tests/engine_model/` covers the behaviour change and the pull request shows a mutation it catches, or the
>    pull request names the exception from section 9.

Add to `docs/agents/AGENT_STANDARDS.md`, "Testing Expectations":

> - Engine behaviour changes also extend the property, state-machine, and fuzz tests, as
>   `docs/agents/RUST_ENGINE_STEERING.md` section 9 requires.

## 9. Order, mutations, and bugs

Nine tasks, in order. Tasks 1 to 7 need only change 2, and pass whether or not change 3 has landed. Task 8 needs
change 3, and Task 9 needs change 1.

**When a test finds a real engine bug:** stop, report the smallest scenario to the design lead, and do not
weaken the check.

**This has already happened once.** *A failed link can change a variable.* OK on a link runs
`execute_action_href`, which has no rollback. It sets every select's variable and then fails, for example
because the card does not exist. A softkey with the same task restores the variable. The link also publishes no
`WML_TASK_FAILED` code, and the softkey does. I confirmed both on an unmodified copy:

| Variable before                                                  | After a failed link | After a failed softkey |
| ---------------------------------------------------------------- | ------------------- | ---------------------- |
| Unset, by a field that shares the select's name                  | `a`                 | Unset                  |
| `script`, set by the host                                        | `a`                 | `script`               |

The fix is a behaviour change, so it gets its own ticket, `C5-12`, the next free number when this was written (question 1). Until it
lands, `select_var` gives each select in a card its own variable, which avoids the defect. The comment there
names the ticket, and an ignored test records the defect. The fix removes the workaround and enables the test.

## 10. Out of scope

- `transport-rust/`, `browser/`, and the browser UI exploration suites.
- Any engine behaviour change, including the fix for the defect above.
- Engine features the model does not cover: scripts, `setvar`, `onpick`, multiple-choice selects, tables, named
  timers, loading a second deck, `navigateToCard`, and the debug recorder. Under the new rule, each is added
  when it next changes.

---

# Invariants

Kinds: **P** property, **S** state machine, **F** also checked by the new fuzz target. Mutations
were all tried in the trial and caught, except those marked †. "Change" is the in-flight change protected.

| #   | Invariant                                                                                                                         | Protects                    | Kind    | Mutation that must make it fail                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | The engine never panics, and every state can be drawn.                                                                            | All input                   | P S F   | In `commit_focused_input_edit_internal`, add `assert!(edit.draft_value.len() < 60)`                                |
| 2   | The same scenario gives the same frames and the same trace.                                                                       | Determinism                 | P S F   | In `active_event_bindings_with_source` (`runtime/deck.rs`), collect through a `HashMap`                            |
| 3   | A frame has no more rows than the display, in order, and no row or hit region outside it.                                         | Frame                       | P S F   | In `render_output_with_limits`, `y: segment.y - offset_row + 1`                                                    |
| 4   | The offset is never past the last screen, even when the card gets shorter.                                                        | Frame, change 3             | P S F   | `.min(max_offset_row + 1)` in the same function, or in `row_window` after change 3. Needs Task 5's scenario        |
| 5   | Focus is absent, or names an item on the card. At most one item looks focused, and it is that one.                                | Focus                       | P S F   | In `render_output_with_limits`, `focused: index == 0`                                                              |
| 6   | No two affordances in a frame share an id.                                                                                        | Softkeys                    | P S F   | Delete the `card_identities` filter in `runtime/deck.rs`                                                           |
| 7   | An input that names an old frame is refused and changes nothing.                                                                  | Host contract               | P S F   | Skip the check in `input_frame`                                                                                    |
| 8   | The wheel moves the display by exactly the rows asked for, within bounds, and never moves focus.                                  | Scrolling                   | P S F   | Subtract `delta_rows` instead of adding it                                                                         |
| 9   | Going to a card shows its first row and focuses its first item.                                                                   | Change 3                    | P S F   | In `navigate_to_card_internal_bounded`, delete the offset reset. Separately, the focus reset                       |
| 10  | On a card that fits, Up and Down move focus by one and wrap.                                                                      | Focus, change 3             | S F     | `(current + 1).min(total - 1)` in `move_focus_down`. After change 3, mutate `step` instead                         |
| 11  | Back retraces exactly the cards visited, then reports that nothing is left. The push count matches.                               | History                     | S F     | Push `previous_idx` twice                                                                                          |
| 12  | The softkeys offered are the card's, then those the template adds and the card does not replace. `noop` is never offered.          | Softkeys                    | S F     | Delete `!binding.is_noop()` for card bindings                                                                      |
| 13  | The timer fires at its time, once, and runs its task.                                                                             | Timers                      | S F     | `value_ds.saturating_mul(10)` in `timers.rs`                                                                       |
| 14  | A task that leaves the deck creates an external request, and nothing else does.                                                   | Tasks                       | S F     | Do not set `external_nav_intent` in `execute_prepared_action_href`                                                 |
| 15  | A failed task changes no card, history, variable, or draft.                                                                       | Change 2                    | S F     | Skip `rollback.restore` in `TaskRollbackGuard::drop`                                                               |
| 16  | An open select wraps at both ends and commits the choice shown.                                                                   | Selects                     | S F     | `clamp(0, len - 1)` in `wrap_select_index`                                                                         |
| 17  | OK and the card's first accept softkey give the same result, frame, variables, request, and failure code.                         | **Change 2**                | S F     | In `activate_frame_action`, call `execute_card_task_action` for accept                                             |
| 18  | A refused accept changes no variable, history, or card, and leaves the field open with its draft.                                 | **Change 2**                | S F     | Delete `open_invalid_focused_input()?`. Separately, clear `active_input_edit` on refusal                           |
| 19  | A successful accept stores exactly the draft, cut to `maxlength`.                                                                 | **Change 2**                | S F     | Store `draft_value.trim_end_matches('y')`. Separately, ignore `max_len`                                            |
| 20  | Leaving a field by Up, Down, a click, another softkey, or the timer checks it in the same way.                                    | Change 2                    | S F     | Delete the input commit in `execute_card_task_action_bounded`                                                      |
| 21  | On a card that scrolls, one press does one thing: moves focus, scrolls one row, or wraps. With no items it stops instead.         | **Change 3**                | S F     | Scroll two rows in `RowWindow::step`                                                                               |
| 22  | Focus goes to the nearest item in the direction of travel that is on the display or one row past it. If there is none, it stays.  | **Change 3**                | S F     | Always search from `focused + 1`, which ignores `ahead`                                                            |
| 23  | The newly focused item is wholly shown. If it is taller than the display, Down shows its top and Up its bottom.                   | **Change 3**                | S F     | Return `self.offset` instead of `offset_showing(…)`. Separately, swap the two ends                                 |
| 24  | Focus wraps only from the end of the card.                                                                                        | **Change 3**                | S F     | `self.offset + 1 < self.max_offset()`                                                                              |
| 25  | From arrival, holding Down shows every row and focuses every item while it is shown. From any state, holding either key reaches the end within *items + rows + 1* presses. | **Change 3** | P   | Search from item 0 whenever the offset is above 0                                                                  |
| 26  | OK on a hidden item shows it and does nothing else.                                                                               | **Change 3**                | S F     | Remove the visibility check. Separately, return without showing it                                                 |
| 27  | A field that has just been opened, typed into, or refused is on the display.                                                      | Change 3, change 2          | S F     | Delete the `show_focused_item` call on opening. Separately, the one on typing                                      |
| 28  | A hidden select does not open.                                                                                                    | Change 3                    | S F     | Delete the check in `begin_focused_select_edit_internal`                                                           |
| 29  | At any height from 1 to 8, showing an item is the smallest move that does so, and holding a key always reaches the end.            | Change 3, later 6-row display | P     | The mutations for 22 and 23 †                                                                                      |
| 30  | The frame's title is the authored title with its variables filled in. It is absent when there is none or it comes out blank.      | **Change 1**                | S F     | Report the title without evaluating it †. Separately, report a blank one †                                         |
| 31  | Both targets follow the model, and JavaScript receives the same frame that Rust drew.                                             | Parity                      | S       | In `handle_input_wasm`, ignore scroll events                                                                       |
| 32  | The fixed seed reaches each listed situation at least 5 times.                                                                    | The tests themselves        | S       | Decode fields as plain text †                                                                                      |

Invariant 22 allows one surprise. After a wheel, an item cut off at the far edge can pull the display slightly
against the direction of travel. The rule says so ("scroll just enough to show all of it"), and my first version
of the check was wrong about it.

**Existing tests.** None is deleted. They pin exact text, trace order, and specification clauses, which the model
does not. The closest relatives:

| Invariants | Existing tests they generalise                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1          | `panic_containment.rs`                                                                                                                  |
| 2, 8       | `f2_02_identical_scroll_traces…`, `f2_02_scroll_clamps…`                                                                                |
| 7          | `f2_02_scroll_rejects_stale_frames…`                                                                                                    |
| 10, 11, 13 | `tests/navigation_state_machine.rs`, `navigate_back_restores_previous_card`                                                             |
| 12         | `wml_303_card_noop_masks_template_prev…`, `wml_202_template_bindings…`                                                                  |
| 15 to 20   | `failed_task_restores_…`, `wml_303_accept_softkey_refuses_what_ok_refuses`, and `focused_required_input_rejects…`, all in `tests/public_loader_parity.rs` |
| 21 to 29   | Change 3's `f2_04_…` tests and its seeded sweep                                                                                         |

---

# Tasks

**Branch:** `test/bench-engine-properties`, cut from `feat/waves-bench-ui` once `C5-08` is merged.
**PR title:** `test(engine): check the engine against a model`. Draft, into `feat/waves-bench-ui`. Tasks 8 and 9 go
in the same pull request if their change has landed, or in a small one each if not.

**Gates** for every task, run in `engine-wasm/engine`:

| Command                                                     | Expect                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------ |
| `cargo fmt --check`                                         | No output                                                    |
| `cargo clippy --all-targets --all-features -- -D warnings`  | No warnings                                                  |
| `cargo test --locked`                                       | Every suite `ok`. `engine_model` in under 10 s               |
| `wasm-pack test --node`                                     | Every suite `ok`                                             |
| `git diff --exit-code -- src`                               | No output: every mutation is gone and the engine is unchanged |

**For each mutation:** apply it, run `cargo test --test engine_model`, note the failure message for the pull
request, then `git restore src`. Apply one at a time.

**Facts that will trip you up:**

- **Clippy rejects unused code,** in tests too. A signature block may list an item that a later task is the first to
  use. Those are marked. Add each one in the task that uses it.
- **The engine catches its own panics.** A panic comes back as the error `engine: internal panic contained`, or
  from Back as `false` with an `ENGINE_PANIC_CONTAINED` trace entry. A test that only expects "no panic" would
  pass. Look for both.
- `noop` bindings are inactive. They are never offered, and a timer whose task is `noop` simply stops, without
  checking the open field.
- An `Err` does not mean that nothing changed. A refused accept, for example, opens the field.
- `EngineTraceEntry` has no `PartialEq`. Compare `format!("{:?}", …)`.
- `refresh` commits the open field, sets the controls up again, and restarts the timer. It keeps focus and offset.
- `Back` with a `prev` softkey reports `true` if the task fails. For a `<prev/>` task it reports whether history
  was there to go back to.

### Task 1. The generator

**Files:** modify `engine-wasm/engine/Cargo.toml`, `Cargo.lock`, and `docs/waves/MAINTENANCE_WORK_ITEMS.md`.
Create `tests/engine_model/main.rs`, `deck.rs`, `decode.rs`, `driver.rs`.

**Produces:**

```rust
// deck.rs. All types derive Clone, Debug, PartialEq, Eq. Card also derives Default.
pub struct Deck { pub cards: Vec<Card>, pub template: Vec<Softkey> }
pub struct Card {
    pub title: Option<Title>, pub paras: Vec<Vec<Inline>>, pub dos: Vec<Softkey>,
    pub timer: Option<(u8, Task)>,
    pub new_context: bool, pub on_forward: Option<Task>, pub on_backward: Option<Task>, // wild decks only
}
pub enum Title { Plain(u8), Var(u8), OnlyVar(u8), Empty }
pub enum Inline { Text(u8), Lines(u8), Var(u8), Link { words: u8, task: Task }, Input(Input), Select { var: u8, options: u8 } }
pub struct Input { pub var: u8, pub mask: Mask, pub empty_ok: bool, pub default: Option<u8>, pub max_len: Option<u8> }
pub enum Mask { Any, Pin, Digits }                        // "*M", "NNNN", "*N"
pub struct Softkey { pub kind: SoftkeyKind, pub named: bool, pub task: Task }
pub enum SoftkeyKind { Accept, Prev, Options, Help }
pub enum Task { Card(u8), Missing, External, Prev, Refresh, Noop }

impl Deck { pub fn to_wml(&self) -> String; pub fn cards(&self) -> &[Card]; } // at most 5 cards
impl Input { pub fn allows(&self, value: &str) -> bool; pub fn clip(&self, value: &str) -> String; } // add in Task 4
pub const VARS: u8 = 4;
pub const VALUES: [&str; 8];                              // "", "1234", "12", "ab", "x y", "99999", "0000", one of about 70 characters
pub fn var(index: u8) -> String;                          // "v0" to "v3", taken modulo VARS
pub fn value(index: u8) -> &'static str;
pub fn select_var(var: u8, ordinal: usize) -> String;     // "s{ordinal}" until C5-12 is fixed
pub fn link_task(task: Task) -> Task;
pub fn named_softkeys(list: &[Softkey]) -> Vec<(String, &Softkey)>; // at most 3, with unique names

// decode.rs
pub type Record = [u8; 4];                                // kind, a, b, c
pub fn decode(records: &[Record], wild: bool) -> Scenario;
pub fn from_bytes(bytes: &[u8]) -> Scenario;              // first byte % 4 == 0 means wild; at most 120 records

// driver.rs
pub struct Scenario { pub deck: Deck, pub cols: u8, pub steps: Vec<Step> } // cols % 24 + 8 columns
pub enum Step { Up, Down, Ok, Back, Softkey(u8), Click(u8), Wheel(i8), Open, Type(u8), Close, Cancel, Pick(i8), Tick(u16) }
pub fn load(scenario: &Scenario) -> Result<WmlEngine, String>;
pub type Seen = BTreeMap<&'static str, u32>;              // how often each situation came up
```

**Rules `to_wml` must follow**, because the strict loader refuses anything else:

- Start with the XML declaration and the WML 1.3 `DOCTYPE`, as `PROLOGUE` does in `tests/public_loader_parity.rs`.
- An `<anchor>` may not hold `<noop/>`, so `link_task` turns `Noop` into `Refresh`.
- `do` names are unique within a list. An unnamed one is named after its type, so name the second of a type.
- Card ids are `c0` to `c4`. `Task::Card(n)` is taken modulo the number of cards, and `Missing` is `#missing`.

**Weights for `decode`**, as `kind % 64`. A deck starts with one empty card.

| Kinds    | Record                                            | Kinds    | Record                                     |
| -------- | ------------------------------------------------- | -------- | ------------------------------------------ |
| 0 to 2   | Text, 1 to 40 words                               | 32 to 34 | `Up`                                       |
| 3, 4     | 0 to 31 short lines; a variable                   | 35 to 40 | `Down`                                     |
| 5 to 8   | Link; one in eight is taller than the display     | 41 to 45 | `Ok`                                       |
| 9 to 13  | Input                                             | 46, 47   | `Back`                                     |
| 14, 15   | Select                                            | 48 to 51 | `Softkey`                                  |
| 16 to 18 | New paragraph                                     | 52, 53   | `Click`                                    |
| 19 to 21 | New card                                          | 54, 55   | `Wheel`, −12 to 12                         |
| 22 to 25 | Card softkey; half are `accept`                   | 56       | `Open`                                     |
| 26 to 29 | Template softkey; timer; title; columns           | 57 to 59 | `Type`                                     |
| 30, 31   | Wild only: `newcontext`; an `onenter…` task       | 60 to 63 | `Close`; `Cancel`; `Pick`; `Tick`, 0 to 6 s |

Half of all tasks go to a card. The rest are split between missing, external, prev, refresh, and noop.

- [ ] Add ticket `M1-31 Engine property, state-machine, and fuzz tests` (or the next free number),
      `in-progress`. List only files that exist.
- [ ] Add the dependency from decision 1. Run the `cargo tree` check there and see `nothing to print`. Run it
      again without `--target` and see `proptest`.
- [ ] Write `every_generated_deck_loads`: `load` succeeds and `last_wml_load_diagnostics()` is empty, for 256
      plain and 256 wild scenarios. Put it in `#[cfg(not(target_arch = "wasm32"))] mod generated`, with this helper:

```rust
fn config(cases: u32) -> ProptestConfig; // fixed seed 1, failure_persistence: None, max_shrink_iters: 20_000.
                                         // PROPTEST_RNG_SEED and PROPTEST_CASES, when set, win.
fn check(wild: bool, cases: u32, rule: fn(&Scenario, &mut Seen) -> Result<(), String>) -> Seen;
                                         // generates vec(any::<Record>(), 0..80), mapped through decode
```

- [ ] Fail first: make `link_task` return its argument. Expect `Invalid <anchor>: unexpected child <noop>`, shrunk
      to one link.
- [ ] Gates. Commit: `test(engine): generate valid WML decks`

### Task 2. Rules for every frame

**Files:** create `tests/engine_model/rules.rs`. Modify `driver.rs`, `main.rs`.

**Produces:**

```rust
// driver.rs
pub fn run(scenario: &Scenario, seen: &mut Seen) -> Result<(), String>; // checks everything, then replays and compares
fn send(step: Step, engine: &mut WmlEngine, frame: &EnginePresentationFrame) -> Result<Option<String>, String>;
fn dispatch(engine: &mut WmlEngine, event: EngineInputEvent) -> Result<(), String>; // the one place input enters
// rules.rs
pub fn check_frame(engine: &WmlEngine) -> Result<EnginePresentationFrame, String>;  // invariants 3 to 6
pub fn check_step(step: Step, before: &WmlEngine, was: &EnginePresentationFrame,
                  after: &WmlEngine, now: &EnginePresentationFrame) -> Result<(), String>; // 8 and 9
pub fn check_stale(engine: &WmlEngine, now: &EnginePresentationFrame) -> Result<(), String>; // 7
pub fn hidden(frame: &EnginePresentationFrame) -> bool; // has focus, but no hit region with that focus id
```

- `send` returns the engine's own error, if any. Its outer `Err` is a broken rule. A step with no target, such as
  `Softkey` on a card without one, does nothing.
- **Skip `Ok` and `Open` while the focused item is hidden.** Change 3 alters what they do, so skipping them lets
  this pass before and after it. Task 8 removes the skip.
- The replay sends the same steps with no checks, then compares frame ids and trace text. Check stale frames once,
  at the end. Checking everything at every step made an early trial several times slower.
- For invariant 9, a higher push count means that a card was entered. Task 3 adds Back, because the model knows
  whether it moved.
- Every failure message names the step and includes the WML.

- [ ] Write `engine_keeps_the_frame_rules`, 128 wild scenarios, asserting invariants 1 to 9.
- [ ] Mutate for 1, 2, 3, 5, 6, 7, 8, and 9. Invariant 4's mutation needs the scenario in Task 5.
- [ ] Gates. Commit: `test(engine): check every frame of generated input sequences`

### Task 3. The model: cards, history, softkeys, and timers

**Files:** create `tests/engine_model/model.rs`. Modify `driver.rs`, `rules.rs`, `main.rs`.

**Produces:**

```rust
pub struct Refused;
pub type Outcome = Result<(), Refused>;
pub enum Item { Link(Task), Input(Input), Select { var: String, options: u8 } } // the last two in Task 4
pub enum Edit { Input(String), Select(u8) }                                     // Task 4
pub struct Model<'d> {
    pub deck: &'d Deck, pub card: usize, pub history: Vec<usize>, pub pushes: u32, pub focus: usize,
    pub external: bool, pub timer_ms: Option<u32>,
    pub edit: Option<Edit>, pub vars: HashMap<String, String>,                   // Task 4
    inputs: HashMap<(usize, usize), String>, picks: HashMap<(usize, usize), u8>, // Task 4, by (card, item)
}
impl<'d> Model<'d> {
    pub fn new(deck: &'d Deck) -> Option<Self>; // None for a wild deck
    pub fn items(&self) -> Vec<Item>;
    pub fn focused(&self) -> Option<Item>;
    pub fn softkeys(&self) -> Vec<(String, SoftkeyKind, Task)>;
    pub fn up_or_down(&mut self, delta: i32) -> Outcome;
    pub fn ok(&mut self) -> Outcome;
    pub fn softkey(&mut self, kind: SoftkeyKind, task: Task) -> Outcome;
    pub fn click(&mut self, item: usize) -> Outcome;
    pub fn back(&mut self) -> bool;
    pub fn tick(&mut self, ms: u32) -> Outcome;
}
// rules.rs
pub fn check_model(model: &Model, engine: &WmlEngine, frame: &EnginePresentationFrame) -> Result<(), String>;
pub fn check_history(model: &Model, engine: &WmlEngine) -> Result<(), String>; // on a copy, at the end
```

`send` gains a last argument, `model: Option<&mut Model>`, and checks that the engine succeeds exactly when the
model does. When the card does not fit the display, set `model.focus` from the frame after Up and Down.
`check_history` stops early if a card has a `prev` softkey, since Back then runs that.

**Leave fields out for now.** Nearly every generated deck has one, so skipping those decks would leave almost none.
Instead, add `fn without_fields(scenario: Scenario) -> Scenario` to `main.rs`, which turns inputs and selects into
text. Task 4 deletes it.

- [ ] Write `engine_follows_the_model`, 256 plain scenarios, asserting invariants 10 to 14.
- [ ] Mutate for 10 to 14.
- [ ] Gates. Commit: `test(engine): model cards, history, softkeys, and timers`

### Task 4. The model: fields and accept

**Files:** modify `model.rs`, `driver.rs`, `rules.rs`, `main.rs`. Create `scenarios.rs`.

**Consumes** Task 3's `Model`. Delete `without_fields`. **Produces:**

```rust
impl Model<'_> {
    pub fn accept(&mut self, task: Task) -> Outcome;
    pub fn open(&mut self) -> bool;
    pub fn type_text(&mut self, text: &str) -> bool;
    pub fn pick(&mut self, delta: i32) -> bool;
    pub fn commit(&mut self) -> Outcome;
}
// rules.rs. Copies the engine, sends OK to one copy and the softkey to the other, and compares them.
pub fn check_accept_matches_ok(engine: &WmlEngine, frame: &EnginePresentationFrame, model: &Model) -> Result<(), String>;
// scenarios.rs
pub fn all() -> Vec<(&'static str, Scenario)>;
```

**Setting up a card's fields,** in document order, on arrival and on refresh:

- **Input:** keep the variable if the field allows its value. Otherwise use the default if allowed. Otherwise clear
  both. Empty is allowed only by `emptyok`, whatever the mask.
- **Select:** pick the option that matches its variable, or the first. Then set the variable.

**Invariant 17 applies only when** the softkey is the card's first active accept, the focused item is an input or
the card has no items, and the item is not hidden. Do not compare traces: each way in writes its own first entry.

- [ ] Extend `engine_follows_the_model` with invariants 15 to 20, and compare every variable in `check_model`.
- [ ] At the end of the same test, assert invariant 32 on the counts that `check` returns. Situations: OK accept
      done, OK accept refused, softkey accept done, softkey accept refused, leaving a field refused, typed, picked,
      timer fired, Back, and Back with no history. The trial's lowest count was 8. Skip this when `PROPTEST_CASES`
      or `PROPTEST_RNG_SEED` is set.
- [ ] Mutate for 15 to 20 and 32.
- [ ] Add the test `failed_link_changes_no_variable`, ignored with the ticket number as its reason. It needs its own
      WML, because the generator now avoids this case. Run it once and see it fail as decision 9 describes.
- [ ] Gates. Commit: `test(engine): model fields and the accept check`

### Task 5. Both targets

**Files:** modify `scenarios.rs`, `driver.rs`, `main.rs`.

`dispatch` gets a second body for `wasm32`, which sends the event through `handle_input_wasm`. `check_frame` also
compares `render_frame_wasm` with the Rust frame there. Both follow the pattern in `tests/public_loader_parity.rs`.

- [ ] Add these named scenarios:

| Name                                       | What it does                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `content_shrinks_under_a_scrolled_display` | 18 lines and a field at 8 columns. Open, type the long value, wheel to the end, cancel, Up, Down |
| `refused_accept_keeps_the_field_open`      | A four-digit field and an accept softkey. Refused by softkey, by OK, and by wrong text; then done |
| `back_retraces_repeated_cards`             | Visits the same card twice in a row, then goes Back three times                                  |
| `timer_fires_with_a_refused_field_open`    | The timer's task fails on the open field, and the draft survives                                 |

- [ ] Write two tests with the dual attributes from `tests/navigation_state_machine.rs`:
      `named_scenarios_follow_the_model`, and `both_targets_follow_the_model` for 64 scenarios of 241 bytes from a
      fixed xorshift sequence.
- [ ] Mutate for 4 (native) and 31 (`wasm-pack test --node --test engine_model`).
- [ ] Gates. Commit: `test(engine): run the model on the WASM target`

### Task 6. Fuzzing and CI

**Files:** create `fuzz/fuzz_targets/engine_model_fuzzer.rs` and `fuzz/corpus/engine_model_fuzzer/seed-mixed-00` to
`-15`, from any pseudo-random bytes; they are never regenerated. Modify `fuzz/Cargo.toml`, `fuzz/README.md`,
`.github/workflows/engine-fuzz.yml`, `Makefile`, and `engine-wasm/engine/README.md`.

The target includes the shared files with `#[path = "../../tests/engine_model/…"]`, calls
`run(&from_bytes(data), …)`, and panics with the message and the scenario on `Err`.

**`engine-fuzz.yml`:**

- Add `pull_request` with `paths: ['engine-wasm/engine/**', '.github/workflows/engine-fuzz.yml']`. Cancel a pull
  request run when a newer one starts. Set `timeout-minutes: 90`, since the job has no limit today.
- Run both targets in the existing job, so that they share one build:

| Target                | Pull request                         | Weekly and manual                            |
| --------------------- | ------------------------------------ | -------------------------------------------- |
| `engine_wml_fuzzer`   | `-runs=2000 -max_len=4096 -seed=1`   | As today                                     |
| `engine_model_fuzzer` | `-runs=1000 -max_len=481 -seed=1`    | `-max_total_time=1200 -max_len=481`          |

- Upload `fuzz/artifacts` whole, instead of one target's folder.
- Add a weekly and manual job, `engine-properties-deep`, that runs `make test-rust-engine-deep` on stable Rust.

**`test-rust-engine-deep`** uses `$(check-cargo)` like its neighbours, prints the seed, and runs
`cargo test --release --locked --test engine_model` with `PROPTEST_CASES` defaulting to 20,000 and
`PROPTEST_RNG_SEED` to the current time.

- [ ] Write the target and seeds. `cargo +nightly fuzz build` succeeds and `fuzz/Cargo.lock` is unchanged.
- [ ] Fail first: apply 17's mutation and run
      `cargo +nightly fuzz run engine_model_fuzzer -- -max_total_time=60 -max_len=481`. Expect a crash within
      seconds whose message names a softkey step. Delete the artifact.
- [ ] Restore, run with `-runs=1000 -seed=1`, and see `Done 1000 runs`.
- [ ] `make test-rust-engine-deep` passes. So does `pnpm verify:test`, which covers the Makefile and workflows.
- [ ] Gates. Commit: `ci(engine): fuzz the model and smoke it on pull requests`

### Task 7. The rule

**Files:** modify `docs/agents/RUST_ENGINE_STEERING.md`, `docs/agents/AGENT_STANDARDS.md`, and
`docs/waves/MAINTENANCE_WORK_ITEMS.md`.

- [ ] Add the text from decision 8 exactly.
- [ ] Point the ticket at the new files. In its notes, list the uncovered features from decision 10. Set it to
      `done` if Tasks 8 and 9 are in this pull request. Otherwise keep it open and say what it waits for.
- [ ] `pnpm docs:check` passes. Commit: `docs(engine): require property and model tests for engine changes`

### Task 8. Key scrolling (needs change 3, `F2-04`)

**Files:** create `tests/engine_model/scroll.rs`. Modify `driver.rs`, `main.rs`, `scenarios.rs`, and the test module of
`src/nav/scroll.rs`.

**Names that change 3 introduces:** `nav::scroll::{RowWindow, RowSpan, Travel}` with `step` and `offset_showing`, and
`show_focused_item` and `focused_item_is_visible` in `viewport.rs`. Only the unit properties and the mutations use
them. `scroll.rs` uses the public API alone, so a rename does not affect it.

**Produces:**

```rust
pub struct Map { pub content: u32, pub rows: u32, pub items: BTreeMap<usize, (u32, u32)> } // first and last row
pub fn map(engine: &WmlEngine) -> Result<Map, String>; // wheels a copy from top to bottom and reads hit regions
type At = (Option<usize>, u32);                        // focus, offset
pub fn next_item(up: bool, map: &Map, was: At) -> Option<usize>;
pub enum Press { Focus, Scroll, Wrap, Stop }
pub fn check_press(up: bool, map: &Map, was: At, now: At) -> Result<Press, String>; // invariants 21 to 24
pub fn check_sweep(engine: &WmlEngine, up: bool, fresh: bool) -> Result<(), String>; // 25
```

**`next_item`** lists the items in the direction of travel and returns the first that touches the display or the row
just past it. Normally it considers only items beyond the focused one. If the focused item is itself hidden ahead,
it considers the items up to and including that one. Write it from the rule's words, not from `step`.

**`check_press`** accepts `Press::Focus` only for the item `next_item` names, and `Press::Scroll` only when it names
none. My first version accepted a press that did nothing, and missed a mutation because of it.

- [ ] Remove the skip from Task 2. In the model, `Ok` on a hidden item, and `Open` on a hidden select, do nothing. In
      `check_step`, add 26 to 28.
- [ ] Run `check_press` after every Up and Down on a card that scrolls, unless a select is open or the field was
      refused.
- [ ] Add `keys_read_the_whole_card`: 64 plain scenarios. Sweep both ways on arrival and again after six steps. With
      `fresh`, sweeping down must also show every row and every item.
- [ ] Add a named scenario with an item taller than the display, and add focus, scroll, wrap, and OK on a hidden item
      to invariant 32's situations.
- [ ] In `src/nav/scroll.rs`, add a `#[cfg(all(test, not(target_arch = "wasm32")))]` module with
      `showing_an_item_is_the_smallest_move` and `holding_a_key_reaches_the_end`: 2,048 windows each, heights 1 to 8,
      items that may share a row. They replace change 3's hand-written random sweep. Keep its named cases.
- [ ] Mutate for 21 to 29. For 10, mutate `step`.
- [ ] Gates; here `git diff -- src` shows only that test module. Commit:
      `test(engine): check key scrolling against its rule`

### Task 9. Card title (needs change 1)

**Files:** modify `model.rs`, `rules.rs`. **Name that change 1 introduces:** `title: Option<String>` on
`EngineCardDisplayMetadata`.

**Produces:** `pub fn title(&self) -> Option<String>` on `Model`. `Plain` gives its words, `Var` gives `T ` and the
variable, and `OnlyVar` the variable alone. An unset variable is empty. A blank result is `None`.

- [ ] Compare it with `frame.card.title` in `check_model`, after every step. This also proves that an uncommitted
      draft does not change the title, because the model reads variables only.
- [ ] Count a title that changes while its card stays open as a situation in invariant 32. If it comes up fewer than
      5 times, add a named scenario instead.
- [ ] Mutate for 30.
- [ ] Gates. Commit: `test(engine): check the card title against the model`

---

# Risks and open questions

| #   | Question                                                                                                     | Assumed answer                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Design lead:** a failed link can change a variable and reports no failure code. Fix it, and when?           | Yes, as its own engine ticket, soon. It is not caused by any in-flight change and is hard to reach: two controls sharing a variable, or a variable changed by the host. The tests work around it until then, visibly.                            |
| 2   | **Owner:** should the pull request fuzz job be a required check?                                             | Not yet. An engine change can steer the fuzzer into an old bug and block an unrelated pull request. Look again after four weeks. The property and model tests are required from the start, because they run inside `cargo test`.                |
| 3   | **Owner:** does the rule ask for tests of engine features that are not changing?                             | No. It applies to changes. Decision 10 lists what is uncovered, and the ticket keeps that list.                                                                                                                                                |

**Answered so far.** Question 1: yes (design lead, 2027-01-02). The failed-link defect gets its own engine
ticket, `C5-12`, built after key scrolling and before this plan's Task 8, so the workaround in `select_var` is
short-lived. Questions 2 and 3 are the owner's; merging this plan accepts the assumed answers.

**Ticket numbers.** `C5-09`, `C5-10`, and `C5-11` were filed by the softkey check and key scrolling work after
this plan was drafted. Use the next free number when a task here files a ticket.

| Risk                                                                   | Answer                                                                                                                                                                                            |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The model repeats a mistake that the engine makes.                     | Invariants 1 to 9 and 25 do not use the model's rules. Write the model from the contract and plans, and treat a mismatch as a question, not as a model to adjust.                                 |
| Change 3 lands different from its plan.                                | Task 8 tests the rule in its section A2. If they differ, ask which is right.                                                                                                                      |
| A new fixed case fails in an unrelated change.                         | It cannot: the seed is fixed. It changes only when the generator does.                                                                                                                            |

---

# What was checked

**Read,** in the checkout that contains change 2: the files named in the brief, and also `runtime/input_mask.rs`,
`engine_runtime_internal/timers.rs`, `nav/focus.rs`, `engine_wasm_bindings.rs`, `extended-quality.yml`, `security.yml`,
`dependabot.yml`, `scripts/verify-lib.mjs`, and the evaluation section of `BENCH_ENGINE_CARD_TITLE_PLAN.md`. From the
display plan, sections A1 to A6.

**Ran,** only in `/private/tmp/claude-501/s/545814168073/scratchpad/proptest-trial/`: a copy of the engine with a
working version of most of Tasks 1 to 6 and 8. To test the scrolling rules I wrote change 3 from its plan, so those results
are about the plan, not the code being built now.

| Check                                                                                           | Result                                                                                                                      |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Every property, 12,000 cases each, seed 7                                                       | Passed, once the model copied the link defect                                                                               |
| The model test without that copy, selects given their own variables, 12,000 cases, seed 11      | Passed                                                                                                                      |
| The form in Tasks 1 to 7, with and without change 3, 4,000 cases                                | Passed on both                                                                                                              |
| The mutations in the table, except those marked †                                               | All caught. Most took 2 to 8 s, including the rebuild                                                                       |
| Two other mutations: the wheel's own upper bound, and `clamp_focus` off by one                  | Not caught, because nothing a host can see changes: the frame has its own bound, and focus is never out of range            |
| The final version, 8,000 cases, seed 21                                                         | Passed                                                                                                                      |
| WASM tests, native lock check, and coverage gate (96% of lines, 95% of functions)               | Passed                                                                                                                      |
| The model fuzz target on the unmutated engine, 60 s                                             | No findings                                                                                                                 |
| The scrolling arithmetic properties, 2,048 cases each                                           | Passed in 0.03 s                                                                                                            |

**Not run:** Task 9, because that code is not in the checkout; the workflow and Makefile changes; anything on a Linux
runner, so CI times are estimates; the JavaScript frame comparison in Task 5; the last two scenarios there; and the
assertion for invariant 32, though its counts were printed. Clippy reported two style errors in the trial code,
which was not written to be kept.
