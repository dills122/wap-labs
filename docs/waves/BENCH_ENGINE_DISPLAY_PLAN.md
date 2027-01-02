# Engine display: key scrolling and the short display

- **What changes:** Part A makes Up and Down scroll the display, and stops OK from following a link that is
  not shown. Part B adds a second display of 20 columns by 6 rows, which Waves opens on.
- **Layers:** Part A is `engine-wasm` only. Part B is `engine-wasm` and `browser`, in one pull request.
- **Contract impact:** Part A changes no shape. Part B adds `setDisplay`, the `EngineDisplay` type, the
  `ENGINE_DISPLAYS` table, one Tauri command, one debug field, and one saved setting. The frame contract
  stays at version 3.
- **Size:** Part A is about 240 lines of Rust, more than the spike's 90-line trial, because fields and
  selects need the rule too. Part B is about 80 lines of engine code and a larger host half.
- **Open questions:** four for Part A and six for Part B, each with an assumed answer. None blocks Part A.

Status: proposed. Date: 2027-01-01. Engine lane items 2 and 3 in the
[delivery plan](BENCH_DELIVERY_PLAN.md). The owner decided on 2027-01-01 that Waves opens on 20 by 6, and
that 20 by 20 stays as the test reference and stays selectable. The evidence is in the
[display spike](BENCH_DISPLAY_PROFILE_SPIKE.md).

**Build the two parts separately.** Part A fixes a defect that exists today and can land at any time. Part B
needs Part A and UI slice 2b.

Both parts were tried in a throwaway copy of the repository at `a7a89ffc8`, on top of item 1. What passed is
listed at the end of each part. Nothing from that copy is in this branch.

## What the spec requires

Nothing directly, for either part.

- WML 1.3 §4.3 describes phone displays as two to ten lines. That is description, not a requirement.
- The context packs for `WML-309` and `WML-204` have no clause about display height, scrolling, or focus
  visibility. `REN-401`, still `todo`, asks for layout that keeps focus order "under constrained viewports".
  It is not a supported pack target.
- Two clauses depend on this work in practice. `WML-CL-DO-ACTIVE-VISIBILITY` needs every action to be
  reachable, and `WML-CL-CARD-CONTENT-ORDER` is about presenting a card's content. Content that no key can
  reach serves neither well.

So neither part adds a clause, changes a count, or edits a graph input. Do not invent a mapping, and do not
mark `REN-401` as covered. Run `pnpm wap-compliance:check` to show that the totals have not moved.

---

# Part A. Up and Down scroll the display

## A1. Existing tickets

| Ticket                                                  | State  | Relation                                                                         |
| ------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `F2-02` in `docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md` | `done` | Added the row window and wheel scrolling. Keys were not covered. Do not edit it. |
| `F2-03`, same file                                      | `done` | Routed keys and buttons through one input path, so one fix covers both.          |

Add `F2-04 Scroll the display with Up and Down` to the same file, in Phase F2, depending on both.

## A2. The rule

**Down**, in this order:

1. If the next link or field is on the display, or one row below it, focus it and scroll just enough to show
   all of it.
2. Otherwise, if the card continues below, scroll one row. Focus stays where it is, even when the focused
   item leaves the display.
3. Otherwise the card has been read to the end. Focus wraps to the first item, and the display returns to the
   top. A card with no items stops.

**Up** is the mirror image. Wrapping goes to the last item and the last screen.

**OK** on an item that is not on the display scrolls to it and does nothing else. A second OK acts. This is
the spike's recommendation, settled here. One visible row is enough to count as on the display.

| Case                                           | Result                                                                                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| The whole card fits                            | Exactly as today, including wrapping.                                                                                              |
| After the wheel, or a change of direction      | Up and Down start from what the user can see, not from the hidden focused item.                                                    |
| An item taller than the display                | Down shows its first rows and Up its last rows. Further presses scroll through it.                                                 |
| A field is opened, typed into, or refused      | The display shows it. Typing is never invisible.                                                                                   |
| Up or Down inside an open select               | Changes the choice, as today, and shows the select.                                                                                |
| `beginFocusedSelectEdit` on a select not shown | Returns `false` and changes nothing. Waves calls it on Enter before it sends OK, so without this Enter would open a hidden select. |
| A click                                        | As today. Only visible rows can be clicked.                                                                                        |
| The card cannot be laid out                    | Keys move focus and OK acts, as today. They may be the way off the card.                                                           |

**Focus never moves to a hidden item, with one exception.** If a card's first item is below its first screen,
wrapping returns to the same state as arriving at the card: top of the card, first item focused, not yet
shown. At six rows that is one card in the bundled examples. OK or Down then brings it into view.

## A3. Design

**New file `nav/scroll.rs`.** Pure arithmetic beside `nav/focus.rs`, with no deck, card, or layout, so it can
be tested at any height before the engine has a second display.

```rust
pub struct RowSpan { pub first: u32, pub last: u32 }
pub enum Travel { Up, Down }
pub struct RowWindow {
    pub offset: u32,
    pub rows: u32,
    pub content_rows: u32,
    pub items: Vec<RowSpan>, // one per focusable item, in focus order
}

impl RowWindow {
    pub fn shows(&self, item: usize) -> bool;
    /// Smallest move that shows the whole item. An item taller than the display
    /// shows its first rows for Down and its last rows for Up.
    pub fn offset_showing(&self, item: usize, travel: Travel) -> u32;

    /// Focus and offset after one Up or Down press.
    pub fn step(&self, focused: usize, travel: Travel) -> (usize, u32) {
        if let Some(next) = self.next_in_reach(focused, travel) {
            return (next, self.offset_showing(next, travel));
        }
        let last = self.items.len().checked_sub(1);
        match travel {
            Travel::Down if self.offset < self.max_offset() => (focused, self.offset + 1),
            Travel::Up if self.offset > 0 => (focused, self.offset - 1),
            Travel::Down => last.map_or((focused, self.offset), |_| (0, 0)),
            Travel::Up => last.map_or((focused, self.offset), |last| (last, self.max_offset())),
        }
    }

    fn next_in_reach(&self, focused: usize, travel: Travel) -> Option<usize> {
        let current = self.items.get(focused)?;
        let total = self.items.len();
        match travel {
            Travel::Down => {
                let ahead = current.first >= self.end(); // end() is offset + rows
                let mut candidates = if ahead { 0..focused + 1 } else { focused + 1..total };
                candidates.find(|item| {
                    let span = self.items[*item];
                    span.last >= self.offset && span.first <= self.end()
                })
            }
            Travel::Up => {
                let ahead = current.last < self.offset;
                let candidates = if ahead { focused..total } else { 0..focused };
                candidates.rev().find(|item| {
                    let span = self.items[*item];
                    span.first < self.end() && span.last.saturating_add(1) >= self.offset
                })
            }
        }
    }
}
```

`ahead` means the hidden focused item lies in the direction of travel, which happens after the wheel. An item
already passed is never picked again. Without that distinction, two items that share rows can trap the keys
in a loop; an earlier draft of this rule did exactly that.

**New file `engine_runtime_internal/viewport.rs`.** The link between layout and that arithmetic.

| Method                                | Job                                                                                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `row_window(&layout)`                 | Content rows, the clamped offset, and each item's first and last row, from `layout.segments`. An item with no segment takes the previous item's rows. |
| `current_row_window()`                | Lays out the active card and calls the above. `None` if layout fails.                                                                                 |
| `step_focus_or_scroll(travel, total)` | One key press. Falls back to `move_focus_up` and `move_focus_down` on `None`.                                                                         |
| `focused_item_is_visible()`           | `true` on `None`.                                                                                                                                     |
| `show_focused_item(travel)`           | Sets the offset with `offset_showing`.                                                                                                                |

**Changes to existing code:**

- `render_output_with_limits` in `engine_public_api.rs` uses `row_window` instead of its own content-row and
  offset code, so the frame and the keys cannot disagree. Call it before `layout.render_list` is moved.
- `handle_key_internal` in `engine_runtime_internal.rs`: Up and Down commit an open field as today, then call
  `step_focus_or_scroll`. Enter, when the card has items, first checks `focused_item_is_visible`. If it is
  not, it calls `show_focused_item(Travel::Down)` and returns. This covers the OK key, `focus:` actions, and
  clicks, which all end there.
- `begin_focused_input_edit_internal` ends with `show_focused_item(Travel::Up)`. Because it runs before the
  task's rollback guard, a field refused by item 1's check is shown too.
- `begin_focused_select_edit_internal` returns `Ok(false)` for a select that is not shown.
- `set_focused_input_edit_draft` and `move_focused_select_edit` also show the field. They are not inside the
  panic boundary today, and layout runs on deck content, so wrap the call in `mutate_with_panic_boundary`.

**No new trace kind.** The change is visible in the frame's `offsetRow`.

**Cost.** Each key press now lays out the card once. Measured natively in a release build: no change for a
25-row card (0.02 ms), and 0.4 ms to 2.6 ms for a 4,000-row card, less than drawing one frame of it.

## A4. Contract and parity

| Surface                               | Change                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Generated files, frame, versions      | None                                                                                                                      |
| `engine-wasm/contracts/wml-engine.ts` | Comments on `handleKey`, `handleInput`, and `beginFocusedSelectEdit`, stating the rule in A2                              |
| `engine-wasm/contracts/README.md`     | In the frame section: Up and Down scroll, OK on a hidden item shows it, and hosts must not add key scrolling of their own |

Both targets run the same code. A `wasm_bindgen_test` drives a native and a WASM engine through one key
sequence and compares frames.

**Hosts need no production change.** Keys, on-screen buttons, and edits already use these calls. One effect
to know about: one press may now scroll without changing `focusedLinkIndex`.

## A5. Order of work

Branch: `feat/bench-engine-key-scroll`, cut from `feat/waves-bench-ui`, after item 1 if possible. Write each
test first and see it fail. Cargo commands run in `engine-wasm/engine`; the rest run from the root.

**Step A-1. Ticket.** Add `F2-04`, `in-progress`. List only files that exist.
Verify: `pnpm docs:check`.
Commit: `docs(waves): add the key scrolling ticket`

**Step A-2. The arithmetic.** Tests in `nav/scroll.rs`:

- Named cases for each line of the rule and for the wheel and tall-item rows in the table.
- One seeded, deterministic sweep over a few thousand random layouts, heights 1 to 8, with items in row order
  and sometimes sharing a row. From a fresh card, repeated Down shows every row and focuses every item while
  it is shown. Repeated Up does the same, except on a card with no items, where it starts from the end.

Verify: `cargo test nav::scroll` and `cargo fmt --check`. Clippy rejects the module while nothing uses it, so
commit it with step A-3.

**Step A-3. Up and Down.** New `engine_tests/f2_04_key_scroll.rs`, registered in `engine_tests/mod.rs`, sized
from `ENGINE_VIEWPORT_ROWS`. Names start with `f2_04_`.

- A card with no items scrolls and stops at both ends.
- Link, 20 rows of text, link, last line: four Downs give focus and offset (0, 1), (1, 2), (1, 3), (0, 0).
- After the wheel, Down focuses the first visible link and Up the last.
- A card that exceeds the layout limit still moves focus and can be left.

Then add `viewport.rs` and change `render_output_with_limits` and the two key arms.
Verify: `cargo test`, and Clippy as in the final step.
Commit: `feat(engine): scroll the display with Up and Down`

**Step A-4. OK and fields.** Tests in the same file:

- OK on a hidden link shows it, and a second OK follows it. Run once as a key and once as `focus:0`.
- OK on a hidden field of a form with an accept action does not submit.
- Opening, typing into, and refusing a hidden field each show it. The refusal uses item 1; leave that
  assertion out if item 1 has not landed, and add it there.
- A hidden select does not open until it is shown. Changing its choice after the wheel shows it.

Verify: `cargo test`. Commit: `fix(engine): never act on an item that is off the display`

**Step A-5. Parity and contract text.** Add the parity test beside
`wasm_f2_02_scroll_window_matches_native_for_the_same_event_trace` in `engine_wasm_bindings_tests.rs`. Update
the two contract documents.
Verify: `wasm-pack test --node engine-wasm/engine --features wasm-bindings`.
Commit: `test(engine): pin key scrolling across native and WASM`

**Step A-6. Example and story.** Add `engine-wasm/examples/source/f2-04-key-scroll.wml`, work item `F2-04`,
spec item `WBP-08`: a link to card `first`, 22 lines of text, a link to card `last`, and a closing line. That
is 25 rows. Add `f2-04-key-scroll.flow.json`.

| Host sample action | Focus, offset              |
| ------------------ | -------------------------- |
| initial            | 0, 0                       |
| Down × 3           | 0, 3 (first link hidden)   |
| OK                 | 0, 0 (shown, not followed) |
| Down × 4           | 1, 4                       |
| Down               | 1, 5                       |
| Down               | 0, 0 (wrapped)             |
| Up                 | 1, 5 (wrapped)             |
| OK                 | card `last`                |

A second flow, `waves-browser`, sends ArrowDown four times, expects focus 1 and "Last link" in the display
text, and then follows it with Enter. Run `pnpm --dir engine-wasm/host-sample run examples:generate`.
Verify: `pnpm test:story F2-04`, `pnpm test:story all`, and `examples:check` in `host-sample`.
Commit: `test(story): cover scrolling with Up and Down`

**Step A-7. Evidence and gates.** Name the test and story in `docs/waves/SPEC_TEST_COVERAGE.md`, extend the
wheel sentence in `engine-wasm/README.md`, and set `F2-04` to `done`.
Verify: `pnpm verify:change --base feat/waves-bench-ui`, `make coverage-rust-engine`,
`cargo clippy --all-targets --all-features -- -D warnings`, `pnpm docs:check`, `pnpm wap-compliance:check`.
Commit: `docs(waves): record key scrolling evidence`

PR title: `feat(engine): scroll the display with Up and Down`. Open it as a draft against
`feat/waves-bench-ui`. It adds a bundled example, so Library screenshots change.

**Dry run.** With the rule in place at 20 rows, all 532 existing engine tests and all earlier stories passed
unchanged, as did the new ones: 84 stories in all. Swept over every bundled card:

| Rows | Cards that scroll, of 159 | First item hidden on arrival | Rows or items Down cannot reach | Down presses to go once round every card |
| ---- | ------------------------- | ---------------------------- | ------------------------------- | ---------------------------------------- |
| 4    | 32                        | 14                           | 0                               | 296                                      |
| 6    | 15                        | 1                            | 0                               | 262                                      |
| 8    | 9                         | 0                            | 0                               | 247                                      |
| 10   | 5                         | 0                            | 0                               | 238                                      |
| 20   | 1                         | 0                            | 0                               | 227                                      |

## A6. Risks and open questions

| #   | Question                                                                                                                     | Assumed answer                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Keep wrapping from the last item to the first? On a card that scrolls, one press too many returns to the top.                | Yes. It is today's tested behaviour, and it now happens only after the whole card has been read. The design lead can ask for a stop instead; it is one branch in `step`.                                                                 |
| 2   | Scroll one row per press, or most of a screen?                                                                               | One row. It matches the wheel and never skips text. Holding the key repeats.                                                                                                                                                             |
| 3   | On arrival, should the display jump to a first item that is below the first screen?                                          | No. The user should see the start of the card.                                                                                                                                                                                           |
| 4   | In the native host, a softkey refusal for an empty hidden field shows the message but the display does not move. Acceptable? | For Part A, yes: nothing is submitted. The cause is the native adapter, not the scroll rule. Fix it with the failure code proposed in question 3 of the [softkey plan](BENCH_ENGINE_SOFTKEY_CHECK_PLAN.md), before Part B reaches users. |

---

# Part B. A second, shorter display

## B1. Existing tickets

No open ticket covers this. Add `F2-05 Selectable display` to
`docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md`, depending on `F2-04`. `WBP-15`, the Nokia 7110 profile, is
separate and stays behind its own gates: it needs pixel metrics and a proportional font.

## B2. The displays

| Id                  | Columns × rows | What it is                                                                      |
| ------------------- | -------------- | ------------------------------------------------------------------------------- |
| `class-c-reference` | 20 × 20        | Today's display. The test reference, and what a new engine uses.                |
| `phone-height`      | 20 × 6         | Neutral and phone-height. It names no vendor and claims to reproduce no device. |

The list is closed. A host picks an id and cannot send a row count.

| Consumer                                                      | Display                                       | How                                         |
| ------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| `WmlEngine::new()`, native and WASM                           | `class-c-reference`                           | The Rust default                            |
| Engine tests, fixtures, the host sample, and its stories      | `class-c-reference`                           | They never choose                           |
| The native host's engine, until Waves speaks                  | `class-c-reference`                           | `AppState` keeps the engine default         |
| The Waves app                                                 | `phone-height`                                | The saved setting's default, sent at launch |
| Waves stories, web tests, native end-to-end runs, screenshots | `phone-height`, unless the test names another | Same as the app                             |
| Slice 1's check that decks never change (`deck-rows.png`)     | `class-c-reference`                           | It must name it, because it copies 20 rows  |

**What the 20 by 20 reference means from now on:** all recorded conformance evidence was made on it and stays
valid. No engine fixture moves to the short display. A test that needs a whole table or card in one frame
uses the reference.

## B3. Engine design

**`render/frame.rs`:**

```rust
/// The displays the engine can draw for. The list is closed: a host chooses one
/// and cannot invent a size. Hosts save these ids, so never rename one.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "contract-codegen", derive(ts_rs::TS))]
#[serde(rename_all = "kebab-case")]
pub enum EngineDisplay {
    #[default]
    ClassCReference,
    PhoneHeight,
}

impl EngineDisplay {
    pub const ALL: [Self; 2] = [Self::ClassCReference, Self::PhoneHeight];
    pub const fn cols(self) -> u32 { 20 }
    pub const fn rows(self) -> u32 { /* 20 or 6 */ }
}
```

- `ENGINE_VIEWPORT_ROWS` becomes `EngineDisplay::ClassCReference.rows()`, so the 19 test lines that use it
  stay as they are. `DEFAULT_VIEWPORT_COLS` comes from the same enum.
- `EnginePresentationFrame.profile_id` changes from `String` to `EngineDisplay`, and
  `ENGINE_FRAME_PROFILE_ID` goes. The JSON is the same. One assertion in `wml_309_frame.rs` changes type.

**State.** `WmlEngine` gains `display: EngineDisplay` beside `viewport_cols`. `row_window`, from Part A, reads
`self.display.rows()`. **`load_deck_context_bounded` builds a new engine for every deck and copies
`viewport_cols` by hand. Copy `display` on the next line.** Without it, the display falls back to 20 rows at
the first load.

**`set_display(&mut self, display: EngineDisplay)`** in `engine_public_api.rs`:

- Cannot fail, and works before a deck is loaded.
- Does not change columns. Both displays have 20, and Columns stays its own setting.
- Takes effect at once, unlike Columns in Waves, which applies at the next load. Rows are a window over a
  finished layout, so wrapping, focus order, and the legacy `RenderList` do not change.
- Keeps the scroll position, then shows the focused item. `set_viewport_cols` resets to the top because text
  reflows; here it does not.
- Gives a new `frameId`, so a click or action made before the switch is refused as stale.

## B4. Contract

| Surface                                                    | Change                                                                                         | How                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `engine-wasm/contracts/generated/runtime-dtos.ts`          | `EngineDisplay`, `ENGINE_DISPLAYS`, typed `profileId`, `viewportRows` on `EngineDebugSnapshot` | `pnpm --dir engine-wasm/host-sample run contracts:generate` |
| `engine-wasm/contracts/wml-engine.ts`                      | `setDisplay(display: EngineDisplay): void`, and both new names re-exported                     | by hand                                                     |
| `browser/contracts/generated/engine-host.ts`, `engine.ts`  | The same, plus `SetDisplayRequest = { display: EngineDisplay }`                                | `pnpm --dir browser run contracts:codegen`                  |
| `tauri-command-contract.json`, `tauri-host-client.ts`      | `engine_set_display`, as `engineSetDisplay(request)`, returning `EngineRuntimeSnapshot`        | same command                                                |
| `application-state-host.ts`                                | `display` in the settings, the safe keys, and the default state                                | same command                                                |
| `src-tauri/permissions/waves-host.toml`, `gen/schemas/*`   | Permission for the command                                                                     | same command, then `pnpm --dir browser run tauri:schemas`   |
| `engine-wasm/contracts/README.md`, `engine-wasm/README.md` | The two displays and the new call                                                              | by hand                                                     |

```ts
export type EngineDisplay = 'class-c-reference' | 'phone-height';
export const ENGINE_DISPLAYS = {
  'class-c-reference': { cols: 20, rows: 20 },
  'phone-height': { cols: 20, rows: 6 }
} as const;
```

- **`ENGINE_DISPLAYS` replaces `ENGINE_VIEWPORT_DEFAULT`,** which slice 2b adds for the empty handset.
  Generate it from `engine_viewport_typescript_contract()` and delete the old constant in the same change, so
  the startup size has one source.
- **Versions stay.** The frame has the same fields, and a host that reads `viewport.rows` is already correct.
  The debug protocol stays at 1; the new field is additive and both ends are generated together.
- **The command returns a snapshot, not a frame,** because a frame needs a loaded deck and Waves must choose
  the display before the first load.
- **An unknown id** is refused before any change, by serde, at the WASM and Tauri boundaries.

**Shared generated files.** The card title (`C5-07`), slice 2b, and this part all regenerate
`runtime-dtos.ts`, `engine-host.ts`, and `tauri-host-client.ts`. Whoever lands second:

1. Merges `feat/waves-bench-ui` into the branch. Resolves `render/frame.rs`, `wml-engine.ts`, and the contract
   README by hand, keeping both changes.
2. Takes either side of every generated file, without reading the conflict.
3. Runs both generators, `tauri:schemas`, and `examples:generate`, and commits the output.
4. Runs both `contracts:check` commands and `tauri:schemas:check`. They compare with Git, so commit first.

Neither change raises the frame version, so `card-title.flow.json` and these stories both keep `3`.

## B5. What the host must do in the same change

These are obligations, not a design. The contract the host reads is `presentation.viewport` (`cols`, `rows`,
`offsetRow`, `contentRows`), `presentation.profileId`, and `ENGINE_DISPLAYS`.

1. **Choose the display at launch.** After the saved state loads and before the first deck loads, call
   `engineSetDisplay` with `settings.display`. Once is enough; the engine keeps it across decks. Run it in the
   same queue as other engine input.
2. **Start at the right size.** Before the first frame, size the empty handset from
   `ENGINE_DISPLAYS[settings.display]`. After that, only the frame's `viewport` decides. No row or column
   number may appear in TypeScript or CSS.
3. **Lower the minimum display width** from 320 px to about 220 px. In slice 2b's terms, `--lcd-min-width` goes
   from 314 to 214, the rest being the border. **Check the key row first.** Five 44 px keys with 8 px gaps need
   252 px, so the keys, not the display, would set the handset's width, and part of the gain is lost. See
   question 2.
4. **Offer the choice in Preferences,** beside Columns and marked as a diagnostic setting, with the two
   displays. It applies at once: set it, then, if a deck is loaded, ask for a new frame.
5. **Save it** as `settings.display`, default `phone-height`.
   - In `application_state.rs`, type it as `wavenav_engine::EngineDisplay` with a serde default of
     `PhoneHeight`. The host's default differs from the engine's on purpose, so write a function and do not use
     `EngineDisplay::default()`.
   - Add `"display"` to `APPLICATION_STATE_SAFE_KEYS`. The TypeScript store silently drops any other key.
   - `bin/generate_contracts.rs` must write
     `import type { EngineDisplay } from "./engine-host";` at the top of `application-state-host.ts`.
     Without it the file does not compile. With it, the generators and validators worked.
   - Reset preferences returns to `phone-height`, and must also call `engineSetDisplay`.
   - **An id the app does not know makes the whole saved file count as corrupt, and saving stops.** That is why
     ids are permanent.
   - Keep schema version 2 if no build with slice 2b's state has been released. If one has, raise it to 3,
     because an older build rejects the unknown field.
6. **Show the display in the readout** from `profileId`, with wording for both ids.
7. **Show that there is more to read,** from `offsetRow` and `contentRows`. What it looks like is the design
   lead's call, outside the content area.
8. **Add no key scrolling in the host.**
9. **Check the screen-reader text.** It holds only the visible rows, so each scroll must be announced usefully.
10. **Test at both heights.** Frontend fixtures all say 20 rows today and prove nothing about the short
    display. Name `class-c-reference` in the `deck-rows` check and in `scripts/handset-viewport.mjs` if it
    still assumes 20 rows.

Diagnostics exports gain `viewportRows` beside `viewportCols` (`engine-debug-capture.ts`).

## B6. Order of work

Branch: `feat/bench-short-display`, cut from `feat/waves-bench-ui` after Part A and slice 2b are merged. One
pull request, so that users never get six rows in a handset built for twenty. Steps B-1 to B-4 change nothing
that a user can see.

**Step B-1. Ticket.** Add `F2-05`, `in-progress`. Verify: `pnpm docs:check`.
Commit: `docs(waves): add the selectable display ticket`

**Step B-2. Engine.** New `engine_tests/f2_05_displays.rs`:

- A new engine reports `class-c-reference`, 20 by 20.
- `set_display` before any deck, then a load, a navigation, and Back: six rows each time. **This is the test
  that catches the missing copy in `load_deck_context_bounded`.**
- Switching changes the window, `profileId`, and `frameId`, and not `content_rows` or the `RenderList`.
- Switching with a focused link on row 12 gives offset 7 and shows it.
- Every card of every bundled example, on both displays: repeated Down shows every row and focuses every item.
  This keeps future examples honest.
- In `contract_codegen.rs`, the output contains `ENGINE_DISPLAYS` and both ids.

Then make the changes in B3, and add `viewport_rows` to `EngineDebugSnapshot` and `debug.rs`.
Verify: `cargo fmt --check`, `cargo test`, Clippy.
Commit: `feat(engine): add a phone-height display`

**Step B-3. WASM and the engine contract.** Parity test: both displays, a key sequence, equal `frameId`,
`profileId`, and `viewport`; an unknown id is refused and the frame does not change. Add `setDisplay` to
`engine_wasm_bindings.rs`, reading the id with `serde_wasm_bindgen::from_value`. Regenerate `runtime-dtos.ts`
and update the hand-written contract files.
Verify: `wasm-pack test --node engine-wasm/engine --features wasm-bindings`; commit, then
`pnpm --dir engine-wasm/host-sample run contracts:check`.
Commit: `feat(engine): let WASM hosts choose the display`

**Step B-4. Native command.** Test in `tests/tauri_commands.rs`: choose `phone-height` with no deck, load one,
and read six rows and the id from the serialized frame. Follow `engine_set_viewport_cols` through
`contract_types.rs`, `command_contract.rs`, `engine_bridge.rs`, `engine_adapter.rs`, `engine_commands.rs`,
`lib.rs`, and `bin/generate_contracts.rs`. Add `engineSetDisplay` to `wasm-browser-test-host.ts` and
`viewportRows` to `engine-debug-capture.ts` and its two fixtures; typecheck names all four places.
Verify: `cargo test --manifest-path browser/src-tauri/Cargo.toml`, `pnpm -r --if-present run typecheck`; commit,
then `pnpm --dir browser run tauri:generated:check`.
Commit: `feat(host): add the display command`

**Step B-5. Saved setting.** Rust tests: a file without `display` loads as `phone-height` and keeps every other
value; both ids survive a save; Reset gives `phone-height`; an unknown id is treated as corrupt. TypeScript
test: the store keeps `display`. Then obligation 5.
Verify: native tests, frontend tests, `contracts:check`. Commit: `feat(host): save the display choice`

**Step B-6. Waves uses it.** Frontend tests: the display is set before the first deck load; the empty handset
has the chosen size; changing the preference redraws without a reload; Reset does the same; the handset sizes
correctly from a six-row frame. Then obligations 1 to 4 and 6 to 9. `library-preferences-controller.ts` builds
the whole settings object when saving, so it must include the new field.
Verify: `pnpm --dir browser/frontend run test`, typecheck, lint, and the web tests.
Commit: `feat(browser): open Waves on the phone-height display`

**Step B-7. Stories.** Let a `waves-browser` flow name its display:

- `parseStorySetup` in `generate-example-manifest.mjs` accepts `setup.display`, and its generated type
  includes it. `storyEntryUrl` in `story-runner-lib.mjs` sends it as `host-display`.
  `browser-test-host-options.ts` validates it against `ENGINE_DISPLAYS`, and the test host starts with it as
  the saved setting. Unit-test each.
- On the short display, 40 of the 45 Waves flows passed, counting Part A's. Five failed, because they expect a
  whole card on screen or count presses. Give these `"setup": { "runMode": "local", "display": "class-c-reference" }`:
  `wml203DtdFamily`, `wml204ControlValidation` (`waves-input-rejection-retry-and-password-state`),
  `wml205ErrorRecovery` (`alternate-dtd-content-recovery`), `yourFirstDeck`, and Part A's Waves flow. Check the
  list again, since slices 2 to 4 may change these decks.
- Add a Waves flow to `f2-04-key-scroll.flow.json`, work item `F2-05`, with no display named. It expects
  "First link" at launch, then after 18 ArrowDowns focus 1 and "Last link". This proves that Waves opens on the
  short display.

Verify: `pnpm --dir engine-wasm/host-sample run test:story:unit`, `pnpm test:story F2-05`, and
`pnpm test:story all`. Commit: `test(story): run Waves stories on the display users see`

**Step B-8. Screenshots, documents, and gates.** Re-record the baselines on the short display after the design
lead has approved them; `deck-rows.png` must not change. Update `SPEC_TEST_COVERAGE.md`, the frame row in
`CONTRACT_REQUIREMENTS_MAPPING.md`, and `browser/README.md`. Set `F2-05` to `done`.
Verify: `pnpm verify:change --base feat/waves-bench-ui`, `make coverage-rust-engine`, the rendered
accessibility, contrast, and screenshot gate (needs Docker), the native lane, `pnpm docs:check`, and
`pnpm wap-compliance:check`.
Commit: `docs(waves): record the short display evidence`

PR title: `feat: open Waves on a phone-height display`. Open it as a draft against `feat/waves-bench-ui`, with
screenshots at 880×640 and 1024×768. The owner should try it in the native app before it merges.

**Dry run.** Steps B-2 to B-4 were built end to end. Passing: the full engine suite with coverage at 96% of
lines and 95% of functions, 112 WASM unit tests, 127 native host tests, all 585 frontend tests, typecheck,
lint, both generators, and all 84 stories with the default display. The saved setting was tried on today's
version 1 state, far enough to confirm obligation 5's notes. **Not run:** anything that depends on slice 2b,
the Docker gates, and the native end-to-end lane.

## B7. Risks and open questions

| #   | Question                                                                                | Assumed answer                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Is `phone-height` the right permanent id?                                               | Yes. It is the spike's wording and makes no device claim. Decide before the merge, because it is saved on users' machines. The name shown in Preferences is separate and can change.                                                                                  |
| 2   | How does the key row fit a 220 px display?                                              | Narrower keys: five at 36 px with 8 px gaps take 212 px, and are still 27 px wide at the smallest scale, above the 24 px target. The design lead decides. Otherwise the floor is about 250 px and the handset is smaller than the spike estimated. Measure it in B-6. |
| 3   | Should choosing a display reset Columns to 20?                                          | No. They are separate diagnostic settings, and Columns already resets at each launch.                                                                                                                                                                                 |
| 4   | Should Waves stories run on the short display, or stay on the reference?                | On the short display, because they test the app as users meet it. Five name the reference.                                                                                                                                                                            |
| 5   | The saved state loads a moment after launch. What size is the empty handset until then? | The default, six rows. Someone who saved 20 rows may see one resize. If slice 2b already waits for the saved state before painting, this does not arise.                                                                                                              |
| 6   | Can the engine steps merge before slice 2b?                                             | They could, since nothing uses them. Prefer one pull request, as the delivery plan says: it touches the generated files once.                                                                                                                                         |

**What may be claimed** is set by the spike: a neutral, phone-height display within the range WML 1.3
describes. Not a reproduction of any device, and not something Class C requires.
