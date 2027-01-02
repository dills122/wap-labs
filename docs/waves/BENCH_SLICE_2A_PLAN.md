# Bench Slice 2a (Bar) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** Replace the toolbar with the Bench bar, from which every deck can be opened. First move the
interface's state out of the page and into one store, with nothing visibly changing.

**Architecture:** A small store holds what the interface remembers, and changes only through named events.
One list of actions serves buttons, shortcuts, menu commands, and the separate Tools window. The new bar
is drawn by Lit from the store. It is built and tested beside the old toolbar, then replaces it in one
task.

**Tech Stack:** TypeScript, Lit `html`/`render()` into light DOM, plain CSS, Vitest with jsdom,
`fast-check` (new, for tests only), Node's test runner with Playwright Chromium, Bombadil, Docker for
captures, Rust for the command table and one window permission.

**Spec:** [Bench UI design](WAVES_BENCH_UI_DESIGN.md), section "Bar", with answers L1, D5, and D6, and
[Bench UI architecture](WAVES_BENCH_UI_ARCHITECTURE.md), sections 2, 3, and 7 to 11. Order and exit
condition: [BENCH_DELIVERY_PLAN.md](BENCH_DELIVERY_PLAN.md).

## What you will see when this slice is done

The top of the window becomes one row:

```text
 ‹   ↻   [ Bundled ▾ │ Basic Navigation                         ☆ ]   Library   Tools   More
```

- **One field opens every deck.** Type part of a deck's title and matching decks appear under the field.
  Type a `wap://` or `http://` address and press Enter to go there. A **Go** button appears when the text
  is new, for people who use the mouse.
- **The word at the left of the field** says whether you are on Bundled decks or the Network. Click it to
  switch. Switching does not change the deck on the phone.
- **The star** saves the page you are on, or removes it if it is already saved.
- **Reload turns into Stop** while a page is loading.
- **More** holds Preferences, Help, Import favorites, and Export favorites.
- **The large deck title above the phone is gone.** The window's own title names the deck, and the phone
  moves up into the space.
- Thin lines between areas become quieter. Edges of fields and buttons stay clear.

The phone, the Library, Preferences, Help, the red failure bar, and the Tools panel still look as they did
after slice 1. Slices 2b to 5 replace them.

## Words used here

| Word | Meaning |
| --- | --- |
| Deck, card | A WML file, and one page in it |
| Handset | The drawn phone. Its display is the LCD |
| Engine | The Rust code that reads decks and decides focus, scrolling, and links |
| Strip | The status line at the bottom of the window, built in slice 1 |
| Store | The new object that holds what the interface remembers |
| Route | Bundled or Network. The **route chip** is the word in the field that shows it |
| Draft | Text in the address field that is not the loaded deck's own address |
| Capture | A stored screenshot that the visual gate compares, byte for byte |
| Page driver | `e2e/web/waves-page.mjs`, the one file that knows how web tests find a control |
| Bombadil | A tool that clicks and types at random and checks rules, called **properties**, after every step |
| Evidence | What the story page reports to tests: deck, card, focus, status, session, and now the store |

## Can the slice be built as drawn?

Yes. Nothing has to move in from slice 2b, and the store does not need 2b's saved-state change. Checking
the design against the code turned up six points to settle first. Each has an answer below.

1. **Help would have no way to just close.** Only the link in the old header closes it without doing
   something else as well, and this slice removes that header. Help gets a **Close Help** button and
   closes with Escape.
2. **A finished load would wipe out text you are typing.** The architecture empties the draft whenever a
   deck loads. Today the same thing happens, and the focus jumps to the handset in mid-word. The store
   therefore remembers whether the draft was sent. Text that was not sent is never replaced by a load.
3. **A network deck's method and full address are not reported to the host.** The architecture adds a new
   hook for this in 2b. Here the existing `onNetworkDeckLoaded` hook passes three values instead of one.
   That is the only edit to `navigation-state.ts`.
4. **A favorite is a card, not a deck.** Today's favorites save the card you are on, so the star follows
   the card.
5. **The Tools window does not lose its buttons in this slice.** The seven buttons it presses are in the
   docked Tools panel, which stays until slice 5. It still gets real actions here, as the delivery plan
   says.
6. **"Class C" is not shown between 2a and 2b.** It is in the header that goes. The strip's readout brings
   it back in 2b.

## Decisions

| # | Decision | Why |
| --- | --- | --- |
| 1 | State first (Tasks 1 to 7), then new rules (8 to 10), then the bar beside the old one (11 to 14), then the swap (15, 16) | A race or a lost action shows up before anything is redrawn. Each step can be reverted alone |
| 2 | The store takes named events through a pure `reduceShell`. The architecture had a free-form `update(change)` | Every write the app can make is one of a closed list, so a test can try every sequence |
| 3 | The chip and the field describe the loaded deck, except while you are choosing another one. Choosing ends when you send something, press Escape or Dismiss, or open a deck another way | One rule settles every case in which chip and deck disagree, and keeps L1 exactly |
| 4 | Bundled decks, favorites, and the four suggested addresses are one list. The chosen route's entries come first | The spec's "same list the Library shows". Slice 4 adds groups to the same module |
| 5 | The new bar is first mounted only by `browser-story.html?bar=new` | It gets real browser tests and a preview to approve before the old toolbar goes. The option is deleted in Task 15 |
| 6 | `fast-check` is added as a frontend development dependency in Task 11 | Any text can be typed into the field. That cannot be enumerated, and a home-made random generator is what the supported-tooling policy forbids. MIT licence, one dependency, never shipped. The engine made the same choice with `proptest` |
| 7 | State machines are tested by trying every sequence, not by sampling | The store, the menu, and the list have small alphabets. Enumeration is stronger there |
| 8 | The line role splits into a quiet `line` and a strong `edge` (D6) | Dividers looked heavy at Day, and the strong edge can now pass on the failure surface too |

## Old control, new way

Nothing a user can do today is lost.

| Today | After this slice |
| --- | --- |
| Back | Same place. It is now dimmed when there is nothing to go back to, and never disabled |
| Reload | Same place |
| Go, which turns into Stop | Go is in the field, when the text is new. Stop is the Reload button while a page loads. Escape in the field also stops |
| Address field, on the Network only | The same field on both routes |
| Drop-down of four addresses | Rows in the list under the field |
| Example drop-down | Type a title, press Down in the field, or choose Bundled in the chip, which opens the full list |
| Load | Enter, Go, or a click on a row. Reload opens the same deck again |
| Bundled and Network buttons | The route chip's two-item menu |
| Library, Tools | Same place |
| Preferences button | More, Preferences. The shortcut is unchanged |
| Help in the header | More, Help. The shortcut is unchanged |
| Add Current Favorite, in the Library | The star. The Library's button stays until slice 4 |
| Import and Export, in the Library | Also in More |
| Deck title in the header | The window title, and the field for a bundled deck |
| Waves mark and name | The window title and the About menu |

## Carried over from slice 1

| Left for slice 2a by slice 1 | Handled |
| --- | --- |
| Grouped toolbar buttons have no outline in high contrast | Task 14, in `bar.css`, with a rendered check |
| Failure bar buttons: edges at 2.89 (Day) and 2.82 (Night) on the failure surface, and no gate for that pair | Task 10 |
| Day's line passes at 3.0035 with no room | Task 10 |
| `.mode-switch` is named outside the page driver; `#local-example` still exists | Task 15 |
| LCD captures change by a colour level when the handset moves | Tasks 15 and 16 say when |
| A leftover click listener on the Events tab; a dead `toggle-dev-tools` intent | Task 4 |
| Enter on the Tools panel's "Close Tools" heading drops the focus to the body | Task 4 |
| The Tools command in the separate Tools window | Slice 5, with Detach |
| The Tools shortcut hides the import dialog but leaves it open | Slice 4, with real dialogs |

## Where the focus goes

The focus must never fall to the page body. Reuse `isShown` from `src/app/host-view.ts`. The tests named
here are written in the task that owns the row.

| When | Focus goes to | Task and test |
| --- | --- | --- |
| A menu opens | Its checked item, or the first | 12 `a menu opens on its checked item` |
| A menu closes by Escape or its button | Its button | 12 `Escape returns to the button` |
| An item is chosen | Its button first, then the command runs, so a view that opens comes back to the button | 12 `choosing focuses the button before it runs` |
| A click outside closes a menu | Where the click put it, or the button if that is the body | 14 `a click outside keeps a focus` |
| Tab in a menu | The next control in the bar | 14 `Tab leaves a menu forwards` |
| A route is chosen in the chip | The field, with the list open. The current route again: the chip | 13 `choosing a route moves to the field` |
| The list opens, moves, or closes | Stays in the field | 13 `the list never takes the focus` |
| A deck the user opened has loaded | The handset's display, unless new text is waiting in the field | 8 `a load never takes the focus from typing` |
| A load fails | Stays. From the body, to Retry, as today | existing test |
| Go disappears while it has the focus | The field | 14 `the focus survives Go going away` |
| Star, Stop, Reload | Stays on the button | 14 `bar buttons keep the focus` |
| Preferences or Help, opened from More, is closed | The More button | 15 (Preferences) and 16 (Help) `views opened from More return to it` |
| Help is closed at first launch | The handset's display | 16 `Close Help shows the deck` |
| The Tools panel's own close control | The Tools button. Today it drops to the body | 4 `closing Tools by its heading keeps a focus` |

## Words for the design lead to confirm

The spec's own words are used wherever it gives any. Everything here is proposed text, in
`src/app/waves-copy.ts` under `bar`, `status`, or `shell`.

| Key | Where | Proposed text |
| --- | --- | --- |
| `bar.routes` | Route chip | `Bundled`, `Network` (spec) |
| `bar.chipName(route)`, `bar.routeMenu` | Accessible names of the chip and its menu | `Route: Bundled`, `Route: Network`; `Route` |
| `bar.promptBundled` | Empty field, Bundled | `Type a deck's title` |
| `bar.promptNetwork` | Empty field, Network | `Enter a wap:// or http:// address` |
| `bar.list` | Accessible name of the list | `Matching decks and addresses` |
| `bar.tags` | Small word at the end of each row | `Favorite`, `Bundled`, `Address` |
| `bar.favorite` | The star's accessible name | `Favorite`, pressed or not |
| `bar.favoriteAdd`, `favoriteRemove` | The star's tooltip | `Add to favorites`, `Remove from favorites` |
| `bar.more`, `bar.menu` | More, and its items in order (spec) | `More`: `Preferences`, `Help`, `Import favorites…`, `Export favorites…` |
| `status.noBundledDeck(text)` | Strip, notice | `No bundled deck is called “{text}”. Choose one from the list, or enter a full address.` |
| `status.titleRequired` | Strip, notice | `Type a deck's title, or choose one from the list.` |
| `status.localModeEnabled` | Strip, when Bundled is chosen. The reviewed text, "Network addresses are not fetched", is no longer true: under L1, Reload fetches a network deck on either route | `Bundled route on. Links to network addresses are captured, not fetched.` |
| `shell.pastedWml` | Field and window title, for a deck pasted in Tools | `Pasted WML` (architecture) |
| `shell.closeHelp` | Button at the top of Help | `Close Help` |
| `shell.troubleshootingBody` | Help. It names a "Mode" control that goes | `No network available? Choose Bundled in the address bar to keep browsing example decks without a WAP gateway.` |
| Command labels | Native menu and Help | `Edit Address` (was Focus Location), `Add or Remove Favorite` (was Add Favorite) |
| `windowTitle` | Title bar of the window | `{deck} — Waves`, or `Waves` with no deck |

## Global Constraints

- Work on `feat/bench-2a-bar`, cut from `feat/waves-bench-ui` after slice 1 has merged there and `main`
  has been merged in. Never commit on `main`. Never run anything in another worktree.
- This plan was written while slice 1's last tasks were in progress. It assumes their result: the strip in
  light DOM, no toasts, and the reviewed wording. If a name here differs from the code, follow the code
  and say so.
- Layers: no engine or transport change, and no saved-state change. `navigation-state.ts` gets one edit
  (Task 3). Rust: only `application_commands.rs` (Task 9) and `command_contract.rs` (Task 16).
- Never edit generated contract files. Regenerate them.
- No custom elements and no shadow DOM. One new dependency, `fast-check`, in development only (Task 11).
- Keep these ids: `#viewport`, `#viewport-text-input`, `#btn-up`, `#btn-enter`, `#btn-down`, `#btn-back`,
  `#btn-reload`, `#fetch-url`, `#btn-library`, `#btn-clear-intent`, `#status`, `#live-announcer`.
- `#viewport`, its canvas, and `#viewport-text-input` are never rendered again once mounted.
- One live region: `#live-announcer`.
- **Engine rules in force.** Up and Down scroll one row. OK on an item that is off the display shows it,
  and a second OK activates it. A new card starts at its top. An accept softkey refuses a field as OK
  does, and the field stays open. No test may assume the older behaviour.
- **Status.** Every message goes through `setStatus(message, level, source)`. An error that a command
  leaves carries a source, and running the command again clears it. Messages that quote typed text are not
  added to `SAFE_HOST_STATUS_MESSAGES`.
- **Names and wording** live in `waves-copy.ts`. No retired name may appear anywhere on the page.
- **Every task adds tests at each layer that applies**, and lists them under **Tests**: unit first; web
  tests through the page driver only; and a Bombadil property for every task that changes what a user can
  see or do. Every new property, and every rule of a state machine, must be shown to fail by a temporary
  break, with the output kept in the task's report.
- A control that moves or goes changes `waves-page.mjs`, `e2e/bombadil/common.ts`, and
  `scripts/keyboard-focus.mjs` in the same commit.
- **Forced colours.** Text never sits on `Highlight`. Use `ButtonText` on `ButtonFace`, and show a
  selected state with an edge or an outline. New bar parts are measured by rendering, with
  `measureRendered`.
- Text contrast at least 4.5:1; edges of controls, icons, and the focus ring at least 3:1; targets at
  least 24 px.
- **The handset moves only in Task 15, at 375 px, and in Task 16, at every size.** In every other task no
  `*-lcd.png` may change. `deck-rows.png` may not change in any task. If one does, stop and report it.
- Keep scripts, logs, and contact sheets in your own folder, `$WORK`, which is
  `.superpowers/sdd/slice-2a/task-<n>-work/` under the repository root, as an absolute path.

**Gates.** Run from the repository root. Each task lists which ones it runs. Record the test counts of the
branch before Task 1; they must never fall without a reason in the report.

| Gate | Command | Pass means |
| --- | --- | --- |
| unit | `pnpm --dir browser/frontend run test:coverage` | all pass, thresholds met |
| static | `pnpm --dir browser/frontend run typecheck`, then `lint`, then `format:check` | no errors |
| web | `pnpm --dir browser/frontend run test:web` | `fail 0`, then `7 passed` |
| bombadil | `pnpm --dir browser/frontend run test:bombadil --suite all`. **Every task runs it** | a `completed` line for every suite |
| captures | `node browser/frontend/scripts/run-soundings-visual.mjs` (needs Docker) | `Soundings matched` |
| rendered | `pnpm --dir browser/frontend run test:accessibility:rendered` (includes captures) | `PASS WBP-05A rendered accessibility …` |
| evidence | see below | `evidence equal` |
| story | `pnpm test:story waves` | `0 failed` |
| native | `pnpm --dir browser/frontend run test:native-kannel:unit` | `fail 0` |
| rust | `cd browser/src-tauri && cargo fmt --check && cargo test --locked` | all pass |
| contracts | `pnpm --dir browser run contracts:check`, then `tauri:schemas:check`, with the generated files staged | no diff |
| docs | `pnpm docs:check` | `Active documentation links OK` |

A property that fails on unbroken code is a finding. Report the steps, the rule, and the trace path. Do
not loosen the property, change its bounds, or run it again until it passes.

**The evidence gate** proves that a task changed nothing a deck can show. The story runner writes every
step of every story to `summary.json`. For this plan, stored results of separate runs on nearby commits
were compared, twice, and no field differed. Record `$WORK/before` on the commit you start from, then:

```bash
WAVES_STORY_OUTPUT_DIR="$WORK/after" pnpm test:story waves
node -e '
const read = (dir) => JSON.parse(require("fs").readFileSync(dir + "/summary.json")).results
  .map(({ example, flow, status, steps }) => ({ example, flow, status, steps }));
require("assert").deepStrictEqual(read(process.argv[2]), read(process.argv[1]));
console.log("evidence equal");' "$WORK/before" "$WORK/after"
```

**Re-recording captures.** Used by Tasks 10, 15, and 16, and by no other.

1. Run the captures gate. It fails and writes `*-actual.png` and `*-diff.png` to
   `browser/frontend/test-results/soundings/`.
2. Check that the changed files are exactly the ones the task lists, each inside the named region.
3. Make one before-and-after contact sheet per size in `$WORK`, and send them. **Pause for the design
   lead's approval.** The same sheets go to the owner, who asked to see the interface as it changes.
4. Run with `--update-visual`, then once without. Stage the images only after approval.
5. In the commit body, name the changed region and the reason.

## Review Focus

Five things likely to bite a user of this bar that an obvious test would miss.

1. You press Enter on one address, start typing another, and the first page finishes loading: your text
   must stay, and your keys must not go to the handset. Pinned in Task 8.
2. You save the same place twice with Keep Both, then click the star once: the star must go out, not stay
   lit with a copy left behind. Pinned in Task 9.
3. You type with an input method, such as Japanese, and press Enter to accept the word: nothing may load.
   Pinned in Task 13.
4. You double-click Reload: the second click must not press the Stop it has just become. Pinned in
   Task 14.
5. A deck's card title is 5,000 characters long, or holds characters that reverse the text direction: the
   window title must stay short and readable. Pinned in Task 16.

---

## Part A. State out of the page. Nothing visibly changes

Each task here that touches the app is proven the same way: the captures gate passes with no update, the
evidence gate passes, and Bombadil passes.

### Task 1: Tests open decks without the old controls

**Files:**

- Modify: `browser/frontend/src/test-support/waves-story-observation.ts`,
  `browser/frontend/e2e/web/waves-page.mjs`, `waves-page.test.mjs`, `host-interactions.test.mjs`,
  `toolbar-button-affordance.test.mjs`; `browser/frontend/e2e/bombadil/common.ts`

**Interfaces:**

- Consumes: `BrowserController.openFavoriteTarget(target)`, which opens a bundled deck without the picker.
- Produces: `window.__WAVENAV_STORY_EVIDENCE__.openExample(key: string): Promise<void>`. It leaves any
  open view, opens the deck, and rejects if the deck does not load. The driver's `openExample(key)` and
  `timeExampleLoad(key)`, and Bombadil's `pick(key)`, keep their signatures and use it.

- [ ] **Step 1: Write the failing tests** in `waves-page.test.mjs`

```js
test('openExample does not need the example picker', async (t) => {
  const { waves } = await openStory(t);
  await waves.control('example').evaluate((picker) => picker.closest('label').remove());
  await waves.openLibrary();
  await waves.openExample('yourFirstDeck');
  await expect(waves.control('deck')).toBeVisible();
  const { snapshot } = await waves.evidence();
  assert.equal(snapshot.baseUrl, 'http://local.test/examples/yourFirstDeck.wml');
});
test('openExample rejects an unknown key', async (t) => {
  const { waves } = await openStory(t);
  await assert.rejects(waves.openExample('nope'), /nope did not load/);
});
```

- [ ] **Step 2: Run them.** `cd browser/frontend && node --test e2e/web/waves-page.test.mjs`. Expected:
      FAIL. Also record the evidence of the unchanged commit twice, and check that the two are equal.
- [ ] **Step 3: Implement.** Keep the driver's error text, `example <key> did not load: <reason>`. In
      "loads another deck once", count loads with `evidence.testHost.delayedCommandCounts` instead of
      Timeline names. Replace "rejects when choosing an example leaves the last deck in place", which
      stops `change` events, with the unknown-key test. Where a test used a failed `openExample` to put an
      error on the strip, use `postStatus`. Tests about the picker itself keep using it until Task 15.
- [ ] **Step 4: Run the gates** unit, static, web, bombadil, captures, evidence, and
      `WAVES_BASELINE_RUNS=5 pnpm test:baseline:waves`.
- [ ] **Step 5: Commit** `test(browser): open bundled decks in tests without the example picker`

**Tests:** web as above. No property: no user-visible change.

### Task 2: The store

Pure code. Nothing uses it yet.

**Files:**

- Create: `browser/frontend/src/app/shell/shell-store.ts`, `shell-store.test.ts`

**Interfaces:**

- Produces:

```ts
export type Route = 'bundled' | 'network';
export type Surface = 'library' | 'preferences';
export type HostView = 'viewport' | 'welcome' | Surface; // the one in host-view.ts goes in Task 4
export type FavoriteMark = 'off' | 'on' | 'unavailable';
export type LoadedDeck =
  | { kind: 'bundled'; exampleId: string; title: string }
  | { kind: 'network'; url: string; method: 'GET' | 'POST' } // url keeps the fragment that was asked for
  | { kind: 'source'; baseUrl: string; wml: string; route: Route }; // pasted WML
export interface AddressDraft { text: string; sent: boolean }
export interface ShellState {
  route: Route; // the chip
  addressDraft: AddressDraft | null; // null: the field shows the loaded deck
  loadedDeck: LoadedDeck | null;
  card: { id: string; title?: string } | null;
  loading: boolean; // a load that can be stopped
  backAvailable: boolean;
  favorite: FavoriteMark;
  surface: Surface | null;
  helpOpen: boolean;
  toolsOpen: boolean;
}
export type ShellEvent =
  | { type: 'route-chosen'; route: Route }
  | { type: 'address-typed'; text: string }
  | { type: 'address-sent'; text: string; route: Route }
  | { type: 'address-settled' } // a load was stopped
  | { type: 'address-restored' } // Escape, Dismiss
  | { type: 'deck-committed'; deck: LoadedDeck }
  | { type: 'card-shown'; card: { id: string; title?: string } }
  | { type: 'loading-changed'; loading: boolean }
  | { type: 'back-changed'; available: boolean }
  | { type: 'favorite-changed'; favorite: FavoriteMark }
  | { type: 'surface-changed'; surface: Surface | null }
  | { type: 'help-changed'; open: boolean }
  | { type: 'tools-changed'; open: boolean };
export const reduceShell = (state: ShellState, event: ShellEvent): ShellState;
export interface ShellStore {
  get(): ShellState;
  send(event: ShellEvent): void;
  watch<T>(select: (state: ShellState) => T, run: (value: T) => void): () => void;
}
export const createShellStore = (initial: Partial<ShellState> & { route: Route }): ShellStore;
// What the rest of the app reads
export const deckRoute = (deck: LoadedDeck): Route;
export const activeRoute = (state: ShellState): Route; // the loaded deck's route, or the chip before the first deck
export const deckLocation = (deck: LoadedDeck): string; // network: url; bundled: title; source: 'Pasted WML' (shell.pastedWml)
export const addressText = (state: ShellState): string;
export const goShown = (state: ShellState): boolean;
export const hostView = (state: ShellState): HostView; // preferences, library, welcome, viewport, as today
```

| Event | Effect |
| --- | --- |
| `route-chosen` | A different route: set it, with an empty draft that is not sent. The same route: nothing |
| `address-typed` | The draft is this text, not sent |
| `address-sent` | The draft is this text, sent, and the chip is the given route |
| `address-settled` | A sent draft goes, and the chip takes the loaded deck's route. A draft that is not sent stays, with its chip |
| `address-restored` | Any draft goes, and the chip takes the loaded deck's route |
| `deck-committed` | The deck is set and the card cleared. Then as `address-settled` |
| all others | Set their one field |

An event that changes nothing returns the same object. Who may send what:

| Events | Sent by |
| --- | --- |
| `route-chosen`, `address-*`, `deck-committed`, `card-shown`, `loading-changed`, `back-changed` | `BrowserController`. Typing: the address field |
| `surface-changed`, `help-changed`, `tools-changed` | `shell-layout.ts` (Task 4) |
| `favorite-changed` | `LibraryPreferencesController` (Task 9) |

**What stays out until later.** 2b: the load trace, captured link, session's decks, rail, handset size and
scale, and the column count, whose control moves then. 4: sheets and coach. 5: the Tools tab, height, and
detached state. The strip keeps its own state, as slice 1 built it.

- [ ] **Step 1: Write the failing tests.** One `it.each` row for each line of the table above, and for
      `watch`: it runs only when the selected value changes by `Object.is`; it does not run on
      registration; after `send` returns, every watcher has seen the final value, also when a watcher
      sends; a watcher that throws does not stop the others; the returned function stops it.
- [ ] **Step 2: Write the exhaustive test**, built like `strip/strip-state.test.ts`. It tries every
      sequence of the 15 address and deck events up to length 5, and of all 29 events up to length 4:
      about 1.5 million sequences. Shorter ones run first, so the first failure is a shortest one. It
      keeps its own short history of what happened and checks these facts against it, never against the
      reducer's code:

| Fact | In words |
| --- | --- |
| `typing is safe` | Text that was not sent, and the chip beside it, change only by typing, sending, choosing another route, or restoring |
| `field and chip agree` | With no draft and a deck loaded, the chip is that deck's route |
| `only a load changes the deck` | The loaded deck is always the last one committed |
| `a new deck has no card yet` | The card is the last one shown since the last commit |
| `a choice of route changes no deck` | After `route-chosen`, deck, card, and Back are untouched |
| `one event, one field` | The seven simple events change only their own field |
| `the field shows one thing` | `addressText` is the draft, else the deck's location, else empty |
| `Go means new text` | Go shows exactly when the text is not blank and differs from the loaded deck's location |
| `a step has one outcome` | Same state and event, same result, and the input is not modified |

- [ ] **Step 3: Run them.**
      `pnpm --dir browser/frontend exec vitest run src/app/shell/shell-store.test.ts`. Expected: FAIL, no
      module.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Show that the facts can fail.** Break one rule at a time, record the fact and its shortest
      sequence, and restore: a commit clears unsent text; a commit ignores the chip; restoring leaves the
      chip; the same route clears the draft; choosing a route clears the deck; the card survives a commit;
      Go ignores blank text; a typed draft counts as sent.
- [ ] **Step 6: Run the gates** unit, static, bombadil.
- [ ] **Step 7: Commit** `feat(browser): add one store for what the interface remembers`

**Tests:** unit as above. No property: nothing uses the store yet.

### Task 3: The controller reads the store

**Files:**

- Create: `browser/frontend/src/app/shell/legacy-bar.ts`, `legacy-bar.test.ts` (both deleted in Task 15)
- Modify: in `browser/frontend/src/app/`: `browser-controller.ts`, `shell-event-bindings.ts`,
  `browser-application.ts`, `browser-shell-template.ts`, `navigation-state.ts` (one hook);
  `src/test-support/waves-story-observation.ts`; `e2e/bombadil/common.ts`, `properties.ts`

**Interfaces:**

- Produces:
  `NavigationHooks.onNetworkDeckLoaded?(deck: { finalUrl: string; requestedUrl: string; method: string }): void`,
  which fires where it does today, so that a network deck's address keeps its fragment and its method is
  known.
- Produces: `BrowserControllerOptions.store?: ShellStore`. Without one the controller makes its own, as
  the tests need until Task 6 makes it required; `BrowserApplication.store`;
  `bindLegacyBar(refs: BrowserShellRefs, store: ShellStore): () => void`, which draws the store into the
  old controls; `shell: ShellState` in the evidence.

| Was | Is now |
| --- | --- |
| `runMode`, and the value of `#run-mode` | `route`. `bundled` maps to the contract's `local` at the controller's edge |
| `committedDeck` | `loadedDeck`, sent just before `applyFrame` |
| text read from and written to `#fetch-url` | `addressText(state)` and `address-typed` |
| `networkNavigationCancellable`, and Go's label | `loading` |
| `setBackButtonAvailable` | `backAvailable` |
| the open card | `card`, sent in `applyFrame` |

- [ ] **Step 1: Write the failing test** `storeMatchesThePage` in `properties.ts`: whatever was done, the
      store's route, address text, loading, and Back state are what the old toolbar shows. Run the `waves`
      suite. Expected: FAIL, no `shell` in the evidence.
- [ ] **Step 2: Implement.** In this task every draft is sent as `address-typed`, which keeps today's
      behaviour exactly. Go and Enter read the field at the press and send it first, because existing
      tests write to the field without an `input` event. The picker's selection stays a private field.
- [ ] **Step 3: Prove it.** `browser-controller.*.test.ts`, `shell-event-bindings.test.ts`, and
      `browser-application.test.ts` pass **without one edit**. Then
      `git grep -nE "refs\.(fetchUrlInput|runModeSelectEl|localExampleSelectEl|loadLocalBtnEl|localExampleWrapEl)|btn-fetch-url" -- browser/frontend/src/app/browser-controller.ts`
      prints nothing.
- [ ] **Step 4: Break it.** Make the chip's watcher skip one change. `storeMatchesThePage` must fail.
      Restore.
- [ ] **Step 5: Run the gates** unit, static, web, bombadil, captures, evidence.
- [ ] **Step 6: Commit** `refactor(browser): move route, deck, and address state out of the page`

**Tests:** unit: every existing controller test, unedited. Bombadil: `storeMatchesThePage`, in every
suite.

### Task 4: Views and the Tools panel in the store

**Files:**

- Create: `browser/frontend/src/app/shell/shell-layout.ts`, `shell-layout.test.ts`
- Modify: in `browser/frontend/src/app/`: `host-view.ts`, `library-preferences-controller.ts`,
  `welcome-help-control.ts`, `browser-shell-template.ts`, `keyboard-intent-router.ts`, `keyboard.ts`,
  `browser-controller.ts`, `browser-application.ts`; `src/browser-test-main.ts`,
  `e2e/web/flow-timers/host.ts`, `e2e/web/form-journey-host.ts`; the Bombadil `properties.ts`,
  `devtools.ts`
- Test: the matching unit tests; `browser/frontend/e2e/web/tool-visibility-source.test.mjs`

**Interfaces:**

- Produces, as `BrowserApplication.layout`:

```ts
export interface ShellLayout {
  showDeck(): void; // leaves Library, Preferences, and Help; in a narrow window also closes a Tools panel that hides the deck
  openSurface(surface: Surface): void; // remembers who opened it, moves the focus in
  closeSurface(options?: { restoreFocus?: boolean }): void;
  toggleHelp(): void;
  setTools(open: boolean): void; // opening leaves Library and Preferences
  dispose(): void;
}
export const bindShellLayout = (doc: Document, store: ShellStore): ShellLayout;
```

- Removes: `SHOW_VIEWPORT_EVENT`, `requestViewport`, `currentHostView(doc)`, and the `hidden` observers.
  `host-view.ts` keeps `isShown`, and until Task 5 the click listener, which now calls `showDeck()`.

- [ ] **Step 1: Write the failing tests.** Carry over every case in `host-view.test.ts` and the surface
      cases in `library-preferences-controller.test.ts` and `welcome-help-control.test.ts`, asserting both
      the store and the page. Add:

```ts
it('keeps the focus if its holder is still shown, and otherwise moves it to the Tools button', …); // both directions
it('closing Tools by its heading keeps a focus', …); // the "Close Tools" heading puts it on the Tools button
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `hidden`, `open`, `aria-expanded`, and `data-host-view` are drawn from the
      store by `watch`, at once. Help keeps its own flag, so closing the Library shows Help again if it
      was open, as today. `KeyboardIntentRouter` gets `getView(): HostView`. Delete the leftover click
      listener on the Events tab in `browser-shell-template.ts` and the dead `toggle-dev-tools` intent
      with its dependency. The three test pages that click the Help link to hide Help call
      `layout.showDeck()`.
- [ ] **Step 4: Extend `storeMatchesThePage`** to the view and the Tools panel. Add
      `closingToolsKeepsFocus` to the `devtools` suite, and the panel's heading to its clicks: when the
      panel goes from open to closed, by any route, something other than the body has the focus. Break:
      drop the heading's handler.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, bombadil, evidence. No capture changes.
- [ ] **Step 6: Commit** `refactor(browser): keep the open view and the Tools panel in the store`

**Tests:** unit as above. Web: the heading case in `tool-visibility-source.test.mjs`. Bombadil:
`closingToolsKeepsFocus`, and `storeMatchesThePage` extended.

### Task 5: One list of actions

**Files:**

- Create: `browser/frontend/src/app/shell/shell-actions.ts`, `shell-actions.test.ts`
- Modify: in `browser/frontend/src/app/`: `browser-controller.ts`, `shell-event-bindings.ts`,
  `application-command-bridge.ts`, `welcome-help-control.ts`, `library-preferences-controller.ts`,
  `host-view.ts`, `browser-application.ts`, and their tests

**Interfaces:**

- Produces, as `BrowserApplication.actions`:

```ts
export interface ShellActions {
  navigateBack(): Promise<void>;
  reload(): Promise<void>;
  stop(): Promise<void>;
  enterAddress(text: string): Promise<void>;
  chooseRoute(route: Route): Promise<void>;
  openDeck(target: FavoriteTarget): Promise<void>;
  pressKey(key: EngineKey): Promise<void>;
  retryNavigation(): Promise<void>;
  editAddress(): Promise<void>;
  showFailureDetails(): Promise<void>;
  dismissFailure(): Promise<void>;
  health(): Promise<void>;
  render(): Promise<void>;
  snapshot(): Promise<void>;
  clearExternalIntent(): Promise<void>;
  loadRawWml(source: { baseUrl: string; wml: string }): Promise<void>;
  exportTimeline(): Promise<void>;
  clearTimeline(): Promise<void>;
  focusAddress(): void;
  openLibrary(): void;
  openPreferences(): void;
  toggleHelp(): void;
  toggleTools(): void;
  addFavorite(): Promise<void>; // becomes toggleFavorite in Task 9
  importFavorites(): void;
  exportFavorites(): void;
}
```

- Changes: `ApplicationCommandBridgeOptions.handlers` is required and holds all nine commands.
  `CONTROL_COMMANDS`, and every `.click()` on another control, are gone.

Whether an action waits its turn in the engine queue is decided here and nowhere else. Keep today's split:

| Waits in the queue | First stops a pending load | Does not wait |
| --- | --- | --- |
| Back, Reload, Enter and Go, choosing a route, opening a deck, Retry, render, snapshot, clear external intent, raw WML | Back, Enter and Go, choosing a route, raw WML | Stop, Edit address, Details, Dismiss, health, Timeline export and clear, and everything that opens a view |

These call `layout.showDeck()` first: Back, Reload, Enter and Go, choosing a route, opening a deck, Retry,
Dismiss, raw WML.

- [ ] **Step 1: Write the failing tests** in `shell-actions.test.ts`, from the tables: an `it.each` that a
      waiting action does not start while the queue is held, and that the others do; one for the actions
      that stop a load; one for the actions that show the deck. In `application-command-bridge.test.ts`:
      each command runs its action with no control in the document, from the shortcut and from a native
      menu event.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Timeline names stay as they are, because `1024-dock-timeline-host.png` shows
      them. The command registry still announces each command it runs. `app.reload` always reloads; it
      never turns into Stop. Help's three starting buttons call `openDeck`, `chooseRoute`, and
      `focusAddress`. Remove the click delegation from `host-view.ts`.
- [ ] **Step 4: Check.** `git grep -nE "\.click\(\)" -- browser/frontend/src/app ':!*.test.ts'` finds only
      the two file downloads, the favorites file picker, and the Tools window's clicks, which Task 7
      removes.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, bombadil, evidence. No capture changes.
- [ ] **Step 6: Commit**
      `refactor(browser): run buttons, shortcuts, and menu commands through one action list`

**Tests:** unit as above. Bombadil: the existing shortcut properties now pass through the actions. No new
one.

### Task 6: Controller tests use state and actions

Tests only. The old toolbar cannot go while about 70 lines of these tests use it.

**Files:**

- Modify: in `browser/frontend/src/app/`: `browser-controller.test-helpers.ts`,
  `browser-controller.behavior.test.ts`, `.probe`, `.horizontal-pan`, `.select-edit`, `.timer` test files,
  `shell-event-bindings.test.ts`; `browser-controller.ts` only to make `store` required

**Interfaces:**

- Produces:

```ts
// HostClientStub is the type of today's createHostClient(), which moves into this file.
export const createShell: (options?: {
  route?: Route;
  host?: Partial<HostClientStub>;
  startUrl?: string;
}) => {
  store: ShellStore;
  actions: ShellActions;
  layout: ShellLayout;
  presenter: BrowserPresenter;
  host: HostClientStub;
  controller: BrowserController;
  refs: BrowserShellRefs;
};
```

- [ ] **Step 1: Save the titles.**
      `pnpm --dir browser/frontend exec vitest list src/app/browser-controller > "$WORK/titles-before"`.
- [ ] **Step 2: Move the tests.** Presses of `#btn-fetch-url`, `#btn-reload`, `#btn-back`, the mode
      select, and the picker become actions. Assertions on `#run-mode`, field values, and Go's label
      become assertions on `store.get()`. Change no expected value. Tests of the softkeys and of text
      input keep their elements.
- [ ] **Step 3: Prove it.** The same command gives the same titles; list each renamed one. In three
      places, undo a past fix in the controller and check that its test still fails: a stale key result
      after a route switch, a pending draft before Back, and a failed link that must not repeat.
- [ ] **Step 4: Run the gates** unit, static, bombadil.
- [ ] **Step 5: Commit** `test(browser): drive the controller tests by actions and state`

### Task 7: Real actions for the separate Tools window

**Files:**

- Modify: `browser/frontend/src/app/developer-tools-bridge.ts`, `browser-application.ts`
- Test: `browser/frontend/src/app/developer-tools-bridge.test.ts`;
  `browser/frontend/e2e/web/tools-window-actions.test.mjs` (new)

**Interfaces:**

- Consumes: `ShellActions`.
- Produces:
  `BindDeveloperToolsHostOptions.actions: Pick<ShellActions, 'health' | 'render' | 'snapshot' | 'clearExternalIntent' | 'exportTimeline' | 'clearTimeline' | 'loadRawWml'>`.
  The messages between the windows do not change.

- [ ] **Step 1: Write the failing tests.** Unit: each of the seven messages calls its action with no
      docked button in the page; `load-source` passes its address and text, and is ignored if either is
      not a string; an unknown message does nothing. Web, with every docked `[data-devtools-action]`
      button removed first:

```js
// STATUS_TEXT in the page driver gains `snapshot` and `timelineCleared`.
for (const [button, message] of [
  ['#btn-health', 'health'],
  ['#btn-render', 'rendered'],
  ['#btn-snapshot', 'snapshot'],
  ['#btn-clear-timeline', 'timelineCleared']
])
  test(`${button} works from the Tools window without the docked panel`, …); // the status holds STATUS_TEXT[message]
test('Export Timeline in the Tools window downloads a file', …);
test('Load Raw WML in the Tools window opens the deck', …); // activeCardId becomes the pasted card
test('Clear External Intent in the Tools window clears a captured link', …);
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Replace `dispatchDeveloperToolsAction`'s selectors with a map from message to
      action. Raw WML from the Tools window is no longer copied into the docked Source tab first.
- [ ] **Step 4: Run the gates** unit, static, web, bombadil, captures, evidence.
- [ ] **Step 5: Commit** `feat(browser): give the separate Tools window real actions`

**Tests:** unit and web as above. No property: Bombadil drives one window, so this is the web test's job.
Not here: what the Tools command means while the separate window is open. Slice 5 decides that with
Detach.

---

## Part B. New rules, still under the old toolbar

### Task 8: The loaded deck decides, and typing is safe

**Files:**

- Modify: in `browser/frontend/src/app/`: `browser-controller.ts`, `engine-timer-runtime.ts` if its names
  need it, `shell/shell-actions.ts`, `shell/legacy-bar.ts`, `shell-event-bindings.ts`, `waves-copy.ts`
- Test: `browser-controller.behavior.test.ts`, `browser-controller.probe.test.ts`;
  `e2e/web/route-and-deck.test.mjs` (new); Bombadil `properties.ts`, `waves.ts`, `navigation.ts`

**Interfaces:**

- Produces: `ShellActions.restoreAddress(): void`.

| Question | Before: one run mode | Now |
| --- | --- | --- |
| Who handles keys, clicks, the wheel, timers, and Back? | run mode | `activeRoute(state)`, the deck's route (L1) |
| What does Reload do? | run mode: the picker's example, or the last address | The loaded deck again: the example, the address, or the pasted WML. With no deck, as Enter. After a followed link failed, it tries that link again, as today |
| Is a link out of the deck fetched or captured? | run mode | the chip |
| What does choosing a route do? | could load an example; refilled the last address | Loads nothing. Empties the field. Cancels a pending load. Leaving the Network clears a failure, as today |
| What does sending an address do? | wrote the field | `address-sent`. The chip becomes the address's route at once |
| A load fails | the field went back to the last good address | The chip, the deck, and the text stay |
| Stop, or Back during a load | the last good address | `address-settled` |
| Dismiss; Escape with nothing loading | Dismiss: the last good address | `address-restored` |
| Edit address | selected what was there | Network, with the failed address in the field, selected |
| The Library, a favorite, or session recovery opens a deck | wrote the field | `address-sent` with that deck's text and route, so the load replaces any text |
| A followed link is loading | the field showed the link | The field shows the loaded deck until the new one is in |
| Which address does the gateway check use? | the field | The last network address used this session, or the start address |
| A deck the user opened has loaded | focus to the display, for network decks | For both routes, if no unsent text is waiting |

Two traps:

- A key on a bundled deck while a failed network load is showing must not report the session as loaded.
  Keep `navigationStatus` and `lastError` until Dismiss, Retry, or another load. Otherwise the strip says
  Loaded over a failure bar.
- `loadTransportUrl` must not look at the chip. Reload and Retry fetch a network deck on either route.

- [ ] **Step 1: Write the failing unit tests.** An `it.each` over each chip (bundled, network) and each
      deck (bundled, network, pasted on either route) for a key, Back with an empty engine history,
      Reload, and a link out. Assert which host calls happen, and that a bundled deck never adds to the
      network history. Then:

```ts
it('choosing a route loads nothing and empties the field', …); // also before any deck
it('unsent text survives a load, a timer, and a link', …); // Review Focus 1
it('a load never takes the focus from typing', …); // type B while A loads; A arrives; the field has B and the focus
it('Stop puts back the loaded address, but not over new text', …);
it('a failed load keeps its address; Dismiss puts the deck back', …);
it('keys on a bundled deck leave a failed load showing', …);
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The old toolbar keeps working: on the Network its field now starts empty
      after a switch. Use the proposed `status.localModeEnabled`.
- [ ] **Step 4: Add the properties,** each with a break:
  - `choosingARouteKeepsTheDeck`: a press on the other route changes neither the deck, the card, nor the
    focused item.
  - `reloadKeepsTheDeck`: with no failed link waiting, Reload leaves the same deck on the handset,
    whatever the chip says.
  - `unsentTextSurvives`: text that was typed and not sent stays until it is typed over, sent, or given up
    with Escape, Dismiss, or the other route.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, story, native, bombadil, evidence. No capture
      changes.
- [ ] **Step 6: Commit** `feat(browser): let the loaded deck's route govern Back, Reload, and keys`

**Tests:** unit as above. Web: Review Focus 1 with `?host-delay=engineLoadDeckContextFrame:600`; Reload of
a network deck on the Bundled route. Bombadil: three properties.

### Task 9: Favorite becomes a toggle, and two commands change

**Files:**

- Modify: `browser/src-tauri/src/application_commands.rs`;
  `browser/frontend/src/app/favorites/favorite-model.ts`, `library-preferences-controller.ts`,
  `browser-controller.ts`, `shell/shell-actions.ts`, `application-command-bridge.ts`; `browser/README.md`
- Regenerate: `browser/contracts/generated/application-commands.ts`
- Test: the Rust tests; `favorite-model.test.ts`, `library-preferences-controller.test.ts`,
  `application-command-bridge.test.ts`, `application-command-registry.test.ts`;
  `e2e/web/favorites.test.mjs`; Bombadil `waves.ts`, `common.ts`, `retired-names.ts`

**Interfaces:**

- Produces:

```ts
export const favoriteMark = (favorites: readonly Favorite[], target: FavoriteTarget | undefined): FavoriteMark;
export const removeFavoriteTarget = (favorites: readonly Favorite[], target: FavoriteTarget)
  : { favorites: readonly Favorite[]; removed: readonly Favorite[] };
toggleFavorite(): Promise<void>; // ShellActions, replaces addFavorite
```

| Command | Was | Is now | Shortcut |
| --- | --- | --- | --- |
| `app.toggle-favorite` | `app.add-favorite`, "Add Favorite" | "Add or Remove Favorite" | unchanged |
| `app.focus-location` | "Focus Location" | the same id, "Edit Address" | unchanged |

The other seven commands, the menu groups, and their order do not change. Nothing saves a command id. No
Stop or Back command is added.

- The mark is `on` when the current card is saved, `unavailable` when it cannot be saved (pasted WML, a
  deck that came from a form post, no deck), else `off`. It is worked out again when the card, the deck,
  or the list changes.
- Toggling never opens the Library. Off: adds, and posts `favoriteAdded`. On: removes every copy, and
  posts `favoriteRemoved`. Both are routine. Unavailable, read-only, or during an import: an error with
  source `application-data`, as adding does today.
- Today a page that came from a form post is saved as a plain address. Opening that favorite would send a
  different request. It is now refused.
- The Library's own **Add Current Favorite** button still only adds.

- [ ] **Step 1: Write the failing tests.** Rust: `command_by_id("app.add-favorite")` is none, and both
      labels. Unit: a table for `favoriteMark`; adding then toggling returns the list as it was; **two
      copies of one place go together** (Review Focus 2); a form post and pasted WML are refused; the mark
      follows the card. Web: the shortcut adds, a second press removes, and the Library is not opened.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement,** then `pnpm --dir browser run contracts:codegen`. Add `Focus Location` to
      `RETIRED`.
- [ ] **Step 4: Add the property** `markMatchesTheLibrary`, with the shortcut among the `waves` suite's
      actions: the mark is on exactly when the Library's list has the card on the handset. Break: skip the
      update on a new card.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, bombadil, evidence, rust, contracts, docs. No
      capture changes.
- [ ] **Step 6: Commit** `feat(browser): make Favorite a toggle and rename two commands`

**Tests:** Rust, unit, and web as above. Bombadil: `markMatchesTheLibrary`.

### Task 10: A quiet line and a strong edge

**Files:**

- Modify: `browser/frontend/src/styles/waves-palette.css`, `soundings-toolbar-feedback.css`,
  `soundings-case.css`, `browser/frontend/src/tokens.css`, `browser/frontend/src/styles.css`;
  `browser/frontend/scripts/soundings/contrast.mjs`; `docs/waves/SOUNDINGS_PALETTE.md`; the host captures
- Test: `browser/frontend/e2e/web/theme-coverage.test.mjs`; Bombadil `properties.ts`

**Interfaces:**

- Produces: `--waves-line`, for dividers and the outline of a panel, and `--waves-edge`, for the edge of a
  field or a button. The stage, surface, and failure surface are `#ECEAE3`, `#F7F5EE`, `#F8E1DC` at Day
  and `#14191B`, `#1E2528`, `#3A2420` at Night.

| Role | Day | Ratio on stage, surface, failure surface | Night | Ratio on the same | High contrast, forced colours |
| --- | --- | --- | --- | --- | --- |
| `line`, no minimum | `#C8C3B5` | 1.46, 1.61, 1.41 | `#333E42` | 1.61, 1.41, 1.31 | as today: full contrast, `ButtonText` |
| `edge`, needs 3 | `#8A8167` | 3.22, 3.55, 3.10 | `#62787F` | 3.81, 3.34, 3.11 | the same |
| `line` today | `#90866B` | 3.0035, 3.31, 2.89 | `#5D7178` | 3.46, 3.04, 2.82 | |

The quiet values are the spec's own starting colours. The strong ones keep today's hue. Both were
calculated with the gate's formula. The gate is the referee.

| Now points at | Tokens and rules |
| --- | --- |
| `line` | `--color-divider`, and through it `--host-border` and `--panel-border-mid`; the line under the bar |
| `edge` | `--color-divider-strong`, and through it `--host-border-strong`, which `.btn`, `.host-control`, and `.status-input` use; toolbar groups, buttons, and field; `.phase-bar-actions .btn`; `.stage-welcome-toggle[aria-expanded='true']`; the handset case's high-contrast rim |

- [ ] **Step 1: Change the gate first.** In `pairs`, replace the two `line` rows with
      `['edge', 'stage', 3]`, `['edge', 'surface', 3]`, and `['edge', 'failure-surface', 3]`. In
      `theme-coverage.test.mjs`, high contrast must give a panel's outline at least 4.5:1. Run the
      captures gate. Expected: FAIL, `Invalid color for edge`.
- [ ] **Step 2: Implement,** and update the table in `SOUNDINGS_PALETTE.md`.
- [ ] **Step 3: Add the property** `controlsUseTheStrongEdge`: outside the handset, the border of every
      visible field and outlined button is `edge`, or the signal or failure role, never `line`. Break:
      point `.status-input` at `line`.
- [ ] **Step 4: Re-record.** Changes: all 28 host captures. Region: dividers, and edges of fields and
      buttons.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, bombadil, docs.
- [ ] **Step 6: Commit** `feat(browser): split the line colour into a quiet line and a strong edge`

**Tests:** the contrast gate, web, and Bombadil as above. The old toolbar's groups get no other fix; Task
15 removes them.

---

## Part C. The new bar, built beside the old one

### Task 11: The list of decks, and what typed text means

Pure code. Nothing uses it yet.

**Files:**

- Create: in `browser/frontend/src/app/`: `library/deck-catalog.ts`, `library/deck-catalog.test.ts`,
  `bar/address-entry.ts`, `bar/address-entry.test.ts`; `browser/frontend/src/test-support/property.ts`
- Modify: `browser/frontend/package.json`, `pnpm-lock.yaml` (`fast-check`, in `devDependencies`);
  `docs/agents/AGENT_STANDARDS.md` (one line under "Testing Expectations": new pure logic in the frontend
  is tried exhaustively when its inputs are few, and with `fast-check` when they are not)

**Interfaces:**

- Consumes: `Favorite`, `FavoriteTarget`, `canonicalFavoriteTarget`; `LOCAL_DECK_EXAMPLES`;
  `WAVES_CONFIG.networkAddressSuggestions`.
- Produces:

```ts
// library/deck-catalog.ts. Slice 4 adds recent decks and groups here
export interface DeckEntry {
  id: string; group: 'favorite' | 'bundled' | 'address';
  title: string; detail: string; // detail: the address of a network entry, else empty
  target: FavoriteTarget;
}
export const foldText = (text: string): string; // NFKC, lower case, single spaces, trimmed
export const deckCatalog = (favorites: readonly Favorite[]): readonly DeckEntry[];
export const matchDecks = (entries: readonly DeckEntry[], query: string, route: Route): readonly DeckEntry[];
// bar/address-entry.ts
export type AddressEntry =
  | { kind: 'deck'; target: FavoriteTarget } | { kind: 'address'; url: string }
  | { kind: 'empty' } | { kind: 'no-match'; text: string };
export const isNetworkAddress = (text: string): boolean; // wap, waps, http, or https, with a host
export const resolveAddressEntry = (text: string, route: Route): AddressEntry;
// test-support/property.ts
export const check = <T>(arbitrary: fc.Arbitrary<T>, rule: (value: T) => void): void; // 1,000 cases, seed 1
```

- **What is suggested.** Favorites, then all bundled decks, then the four suggested addresses. Of two
  entries that open the same thing, the first stays.
- **How it is matched.** Every word of the query must appear in the title or the address, in any order,
  without regard to case. Rows are ranked: the whole title, the start of the title, the start of a word,
  anywhere. Then the chosen route's rows come first, then catalog order. An empty query gives every row.
- **What Enter does without a highlighted row.** Blank text: `empty`. A network address: that address, on
  either route. Other text on the Network: sent as typed, and the transport refuses it, as now. Other text
  on Bundled: the bundled deck with exactly that title, without regard to case, else `no-match`. Addresses
  are trimmed and otherwise never changed.

- [ ] **Step 1: Write the failing table tests,** including `http://` and `wap:` (not addresses),
      `WAP://HOST/`, an address with surrounding spaces, one with a user name, and a partial title. Also:
      no two bundled titles are the same after `foldText`, so that no future deck can hide another.
- [ ] **Step 2: Write the failing properties** with `check`:
  - Any text on any route gives one of the four kinds and never throws: odd Unicode, half of a surrogate
    pair, 10,000 characters, regular expression signs.
  - Every bundled title, with its case and spaces disturbed, opens that deck on Bundled.
  - Any valid address of the four schemes resolves to itself on both routes.
  - Every result of `matchDecks` comes from the catalog, once, and contains every word of the query.
    Adding a word never adds a row. A full title comes first. No two rows open the same thing.
- [ ] **Step 3: Run them.** Expected: FAIL. Add the dependency with
      `pnpm --dir browser/frontend add -D fast-check@5`. Check that `pnpm --dir browser/frontend build`
      contains none of it.
- [ ] **Step 4: Implement.** `check` uses seed 1 and lets `WAVES_PROPERTY_SEED` override it, as the
      engine's tests do, so that a failure in CI happens again at home.
- [ ] **Step 5: Show that the properties can fail:** match any word instead of every word; drop the trim;
      compare titles by case; build a regular expression from the query; skip the duplicate check.
- [ ] **Step 6: Run the gates** unit, static, bombadil, docs.
- [ ] **Step 7: Commit** `feat(browser): match decks and resolve what is typed in the address field`

**Tests:** unit tables and `fast-check` properties. No Bombadil property: nothing uses it yet.

### Task 12: A menu button

The chip and More are the same control, so there is one implementation.

**Files:**

- Create: `browser/frontend/src/app/bar/menu-button.ts`, `menu-button.test.ts`

**Interfaces:**

- Produces:

```ts
export interface MenuState { open: boolean; index: number }
export type MenuEvent = 'open-first' | 'open-last' | 'next' | 'previous' | 'first' | 'last' | 'close';
export const reduceMenu = (state: MenuState, event: MenuEvent, count: number): MenuState;
export interface MenuItem { id: string; label: string; checked?: boolean; run(): void }
export class MenuButton {
  constructor(options: { buttonId: string; menuId: string; items(): readonly MenuItem[]; changed(): void });
  get open(): boolean;
  template(face: unknown, options: { label: string; menuLabel: string }): TemplateResult;
  close(returnFocus: boolean): void;
  dispose(): void;
}
```

The button has `aria-haspopup="menu"` and `aria-expanded`. Items are buttons with `tabindex="-1"` and role
`menuitem`, or `menuitemradio` with `aria-checked` when `checked` is given.

| Key or click | Menu closed | Menu open |
| --- | --- | --- |
| Click, Enter, or Space on the button | Opens on the checked item, or the first | Closes, focus to the button |
| Down, Up | Opens on the first, the last | Next, previous, going round |
| Home, End | | First, last |
| Escape | | Closes, focus to the button. The key goes no further |
| Tab | | Closes, and the focus moves on |
| Enter, Space, or click on an item | | Closes, focuses the button, then runs the item |
| A press outside | | Closes |

- [ ] **Step 1: Write the failing tests:** every sequence of the seven events up to length 6, for 1, 2,
      and 4 items: the index is always inside the list; next then previous is where you were; a closed
      menu ignores everything but opening. Then the tests named in "Where the focus goes", and the roles.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Break three rules to show that the tests can fail: no wrapping, running
      before the focus moves, and Escape going on to the Library behind.
- [ ] **Step 4: Run the gates** unit, static, bombadil.
- [ ] **Step 5: Commit** `feat(browser): add the menu button that the bar uses`

**Tests:** unit, exhaustive. The rendered and Bombadil checks come in Task 14, when it is on a page.

### Task 13: The address field

**Files:**

- Create: in `browser/frontend/src/app/bar/`: `suggestion-state.ts`, `suggestion-state.test.ts`,
  `address-field.ts`, `address-field.test.ts`
- Modify: `browser/frontend/src/app/shell/shell-actions.ts`, `browser-controller.ts` (`enterAddress`
  resolves text with `resolveAddressEntry`), `waves-copy.ts`, and their tests

**Interfaces:**

- Consumes: `deckCatalog`, `matchDecks` (Task 11); `MenuButton` (Task 12); the store and the actions.
- Produces:

```ts
export interface SuggestionState { open: boolean; active: number } // -1: no row highlighted
export type SuggestionEvent = { type: 'typed' } | { type: 'show' } | { type: 'step'; by: 1 | -1 } | { type: 'close' };
export const reduceSuggestions = (state: SuggestionState, event: SuggestionEvent, rows: number): SuggestionState;
export class AddressField {
  constructor(deps: {
    store: ShellStore;
    actions: Pick<ShellActions, 'enterAddress' | 'openDeck' | 'chooseRoute' | 'stop' | 'restoreAddress' | 'toggleFavorite'>;
    catalog(): readonly DeckEntry[];
    changed(): void;
  });
  template(): TemplateResult; // chip, #fetch-url, star, and #btn-go while goShown
  focus(options?: { select?: boolean; openList?: boolean }): void;
  dispose(): void;
}
```

`#fetch-url` is a combobox: `role="combobox"`, `aria-expanded`, `aria-controls="address-suggestions"`,
`aria-autocomplete="list"`, and `aria-activedescendant` while a row is highlighted. The focus stays in it.

| In the field | Effect |
| --- | --- |
| Typing | `address-typed`. The list opens, nothing highlighted. Any notice from the field goes |
| Down, Up | Opens the list, then moves the highlight, going round |
| Enter with a highlighted row | Opens that row |
| Enter without one | `enterAddress`. On `empty` and `no-match`, a notice, and the list stays open |
| Enter that ends a composition (`isComposing`, or key code 229) | Nothing |
| Escape | Closes the list; else stops a load; else `restoreAddress` |
| Tab, or the focus leaving the field and the list | Closes the list. Never opens a row |
| A click on a row | Opens it. The press does not take the focus from the field |
| A click in an empty field; choosing the other route in the chip | Opens the full list |
| Focus alone | Does nothing, and never changes the text. The native test driver relies on this |

Messages:

| Message | When | Level, source | Cleared by |
| --- | --- | --- | --- |
| `status.noBundledDeck` | Enter on Bundled, no such title. Quotes at most 60 characters | notice, `address` | Typing, Escape, sending again, any load |
| `status.titleRequired` | Enter on Bundled, empty | notice, `address` | the same |
| `errors.urlRequired` | Enter on the Network, empty. No longer an error from the navigation code | notice, `address` | the same |

- [ ] **Step 1: Write the failing tests.** `reduceSuggestions`: every sequence up to length 7 for 0, 1,
      and 3 rows; the highlight is always a real row or none; no rows means closed; typing always clears
      the highlight. The field, in jsdom: one test per line of both tables, the focus tests, and these:

```ts
it('Enter that accepts a composition loads nothing', …); // Review Focus 3, by isComposing and by key code 229
it('typing in the middle of the text keeps the caret', …);
it('a row opens its own route: bundled sets Bundled, an address sets Network', …);
it('Go shows only for new text', …);
it('pasted text with line breaks is one line', …);
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Bind the value with Lit's `live()`, so that drawing again never moves the
      caret. Keep the highlighted row in view with `scrollIntoView({ block: 'nearest' })`. The old toolbar
      calls the same `enterAddress`, so its empty-field message changes here too.
- [ ] **Step 4: Run the gates** unit, static, web, bombadil, evidence. No capture changes.
- [ ] **Step 5: Commit** `feat(browser): add the address field with its route chip and suggestions`

**Tests:** unit, exhaustive and in jsdom. Web and Bombadil in Task 14.

### Task 14: The whole bar, in the test page

**Files:**

- Create: `browser/frontend/src/app/bar/bar-view.ts`, `bar-view.test.ts`,
  `browser/frontend/src/styles/bar.css`; in `browser/frontend/e2e/web/`: `bar.test.mjs`,
  `bar-legibility.test.mjs`, `every-deck-opens.test.mjs`; `browser/frontend/e2e/bombadil/bar.ts`
- Modify: `browser-shell-template.ts` and `browser-application.ts` (option `bar: 'old' | 'new'`, default
  `'old'`), `src/browser-test-main.ts` (`?bar=new`), `e2e/web/waves-page.mjs`, `rendered-contrast.mjs`,
  `e2e/bombadil/common.ts`, `scripts/run-bombadil.mjs`, `src/styles.css` (import)

**Interfaces:**

- Produces:

```ts
export const mountBar = (host: HTMLElement, deps: {
  store: ShellStore; actions: ShellActions; catalog(): readonly DeckEntry[];
}): { focusAddress(options?: { select?: boolean; openList?: boolean }): void; dispose(): void };
// What a press on Reload or Stop does, from what the button said when the press began
export const reloadPress = (began: 'reload' | 'stop', loading: boolean, clickCount: number): 'reload' | 'stop' | 'nothing';
```

- New ids: `#route-chip` (with `data-route`), `#route-menu`, `#address-suggestions`, `#btn-go`,
  `#btn-favorite`, `#btn-tools`, `#btn-more`, `#more-menu`. `#btn-reload` carries
  `data-navigation-action="reload|stop"`.
- Driver names added: `chip`, `routeMenu`, `suggestions`, `favorite`, `more`, `moreMenu`, and methods
  `typeAddress(text)` and `openMore(item)`. `go`, `tools`, and `switchRoute` find the old or the new
  control until Task 15. `measureRendered(page, control, { ground = '.browser-chrome' } = {})`.

Order: Back, Reload or Stop, the field, Library, Tools, More. Library is shown pressed while the Library
is open, Tools while the panel is open. Back uses the muted text colour when there is nothing to go back
to. At 1,056 px and wider, Library, Tools, and More show words; narrower, icons with the same accessible
names and a tooltip. At 640 px and wider the bar is one row, **exactly as high as the old toolbar is at
880 px and wider**, so that the handset does not move. Below 640 px the field takes a second row.
`bar.css` uses roles only, and `edge` for the group and field outlines, so they show in high contrast,
which the old groups do not.

- [ ] **Step 1: Write the failing unit tests.** `reloadPress` as a table: a second click of a double-click
      does nothing; a press that began on Stop and ends after the load does nothing. The bar redraws when
      the store changes; names, pressed states, and titles for each state.
- [ ] **Step 2: Write the failing web tests,** on `browser-story.html?bar=new`:
  - `every-deck-opens.test.mjs`, the slice's exit condition. For every entry of `EXAMPLES`: type its
    title, press Enter, and the evidence's `snapshot.baseUrl` is that deck. Then, by pointer only: chip,
    Bundled, a click on the last row. Then, from the Network route, a click on a bundled row. Then one
    address of each scheme, `wap`, `waps`, `http`, and `https`: `session.requestedUrl` is exactly the text
    typed, and the fixture address loads.
  - `bar.test.mjs`: the remaining focus tests; Tab order; a double-click on Reload loads once and is not
    stopped (Review Focus 4, with `?host-delay=`); one row, no overlap, no clipped label at 640, 880,
    1,000, 1,100, and 1,280 px, both themes; at 440×320 the list fits the window, scrolls, and shows the
    highlighted row; the open list, both menus, and the bar pass axe.
  - `bar-legibility.test.mjs`, from `measureRendered`: every control, menu item, and list row, in both
    forced palettes, with high contrast off and on, at rest, focused, hovered, and pressed. Label at least
    4.5, edge at least 3. Day, Night, and both high contrasts too. Show once that it fails on the old
    toolbar's grouped buttons in high contrast.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement.** After each redraw, if the element that had the focus is gone, focus the
      field.
- [ ] **Step 5: Add the Bombadil suite `bar`.** It types parts of titles, addresses, and nonsense; presses
      arrows, Enter, Escape, and Tab; and clicks rows, menus, Go, the star, Reload, and Back. Its
      properties, each with a break:
  - `chipAndFieldDescribeTheDeck`: with no draft, the field shows the loaded deck and the chip shows its
    route.
  - `goOnlyForNewText`: Go is on screen exactly when the text is new.
  - `listKeepsFocusInField`: while the list is open the field has the focus, and the highlighted row
    exists and is in view.
  - `onePopupAtATime`: at most one of the chip's menu, More's menu, and the list is open.
  - `barNeverDropsFocus`: after any press in the bar, something other than the page body has the focus.
  - `chosenRowOpens`: choosing a bundled row puts that deck on the handset.
- [ ] **Step 6: Send a preview.** Before and after sheets of `?bar=new` at 1,024, 880, and 375 px, Day,
      Night, and high contrast, with the list and both menus open. The look is settled here, before the
      swap. No baseline changes.
- [ ] **Step 7: Run the gates** unit, static, web, rendered, bombadil (now six suites).
- [ ] **Step 8: Commit** `feat(browser): build the Bench bar behind the story page's bar option`

**Tests:** all three layers, as above.

---

## Part D. The swap

### Task 15: The new bar replaces the old toolbar

**Files:**

- Delete: `browser/frontend/src/app/shell/navigation-toolbar-template.ts`, `shell/legacy-bar.ts` and its
  test, `syncRunModePresentation`, the `bar` option and `?bar=new`, and the toolbar cases of
  `toolbar-button-affordance.test.mjs` and `toolbar-responsive-layout.test.mjs`
- Modify: in `browser/frontend/src/app/`: `browser-shell-template.ts`, `browser-application.ts`,
  `shell-event-bindings.ts`, `browser-controller.ts`, `welcome-help-control.ts`, `waves-copy.ts`, and
  their tests
- Modify: `e2e/web/waves-page.mjs` and every web test that names an old control; `e2e/bombadil/common.ts`,
  `waves.ts`, `properties.ts`, `retired-names.ts`; `scripts/keyboard-focus.mjs`,
  `check-rendered-accessibility.mjs`, `responsive-shell.mjs`, `soundings/capture.mjs`;
  `engine-wasm/host-sample/scripts/measure-waves-baseline.mjs`; `docs/waves/SOUNDINGS_PALETTE.md`; the
  captures

**Interfaces:**

- Consumes: everything from Tasks 11 to 14.
- Produces: the driver without `example`, `loadExample`, `routeBundled`, `routeNetwork`, and
  `preferences`. `openPreferences()` goes through More. `switchRoute` uses the chip. Timeline names:
  `enter-address`, `open-deck`, `choose-route`. The evidence's `activeExampleKey` is the last bundled deck
  opened, kept by the story bridge. Three new capture scenes: `address-list`, `route-menu`, `more-menu`.

- [ ] **Step 1: Change the tests first.** Point the exit test, `bar.test.mjs`, and
      `bar-legibility.test.mjs` at the plain story page. Add `views opened from More return to it`. Update
      `shellOrder`:
      `#btn-back, #btn-reload, #route-chip, #fetch-url, #btn-favorite, #btn-library, #btn-tools, #btn-more`,
      with `#btn-go` before the star when it shows. Run web. Expected: FAIL.
- [ ] **Step 2: Swap.** `<header class="browser-chrome">` becomes the bar's host. The page keeps one
      visually hidden `h1`, "Waves". `#btn-library`'s state and More's are drawn from the store.
- [ ] **Step 3: Re-point what used the old controls.** Help's "Try Bundled Examples" chooses Bundled and
      focuses the field with the list open. `app.focus-location` focuses the field and selects its text on
      both routes. `capture.mjs` opens decks with `openExample` and then focuses the deck.
- [ ] **Step 4: Update the properties.** `controlsMatchMode` and `storeMatchesThePage`'s toolbar part give
      way to `chipAndFieldDescribeTheDeck`, now in every suite. `welcomeTransfersFocus` expects the field.
      Add `Switch Mode` to `RETIRED`. Extend the driver's guard of moving ids with the new ones.
- [ ] **Step 5: Re-record.** Expected: all 28 host captures, in the top bar only, except at 375 px, where
      the bar is shorter and everything below it moves up: there `375-basic-lcd.png` also changes by a
      colour level. New: `1024-address-list-host`, `1024-route-menu-host`, `1024-more-menu-host`,
      `1024-night-address-list-host`, `880-address-list-host`. At 1,024 and 880 px no LCD file may change.
      If one does, the bar's height is wrong.
- [ ] **Step 6: Run the gates** unit, static, web, rendered, story, bombadil, docs, and
      `WAVES_BASELINE_RUNS=5 pnpm test:baseline:waves`. Run evidence too; only `activeExampleKey` may
      differ, and only if a story opens a network deck. List what differs.
- [ ] **Step 7: Commit** `feat(browser): replace the toolbar with the Bench bar`

**Tests:** web: the exit test and the bar tests on the real page. Bombadil: `chipAndFieldDescribeTheDeck`
in every suite. The report lists, for each deleted test, where its behaviour is now tested.

### Task 16: The header goes, and the window names the deck

**Files:**

- Create: `browser/frontend/src/app/window-title.ts`, `window-title.test.ts`
- Modify: `browser/src-tauri/src/command_contract.rs`; in `browser/frontend/src/app/`:
  `shell/handset-stage-template.ts`, `shell/welcome-help-template.ts`, `welcome-help-control.ts`,
  `shell/shell-layout.ts`, `browser-presenter.ts`, `browser-application.ts`, `waves-copy.ts`, and
  `src/styles.css`, `src/styles/soundings-toolbar-feedback.css`
- Modify: `e2e/web/welcome-header-layout.test.mjs`, `theme-coverage.test.mjs`,
  `page-scroll-lock.test.mjs`; `e2e/bombadil/common.ts`, `properties.ts`; `scripts/keyboard-focus.mjs`,
  `check-rendered-accessibility.mjs`, `responsive-shell.mjs`; the captures
- Regenerate: `browser/src-tauri/capabilities/default.json`

**Interfaces:**

- Produces:

```ts
export const windowTitle = (deck: LoadedDeck | null, card: ShellState['card']): string; // pure
export const bindWindowTitle = (store: ShellStore, setNative?: (title: string) => Promise<void>): () => void;
```

- The name is a bundled deck's title; for a network deck the card's title, else the last part of its
  address without query or fragment, else its host; for pasted WML, "Pasted WML". Text from a deck loses
  control and direction characters, has its spaces joined, and is cut at 80 characters without splitting
  one.
- The native permission `core:window:allow-set-title` goes into `render_default_capability()`.
  `document.title` is set as well. If the native call fails, the app goes on.

- [ ] **Step 1: Write the failing tests.** A table for `windowTitle`, and properties with `check`:
      whatever a deck supplies, the title has no control or direction character, is at most 80 characters
      plus the suffix, never ends in half a character, and never holds a query string (Review Focus 5).
      `bindWindowTitle` follows a card change. Web: the page title follows a bundled deck, a network deck,
      and Back; `Close Help shows the deck`; Escape closes Help; Help opened from More returns to More.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the title, the Help link, and "Class C" above the handset, the
      `syncContextHeader` function, and the stage's first row. Help gets its button, the first thing in
      it, and a heading that can take the focus.
- [ ] **Step 4: Add the property** `titleNamesTheDeck`: the page title starts with the title of the
      bundled deck on the handset. Break: do not update it after Back.
- [ ] **Step 5: Re-record.** Changes: 25 host captures, every one that shows the handset: `basic`,
      `first-deck`, `forms-select`, `error`, each `dock-*`, and the five with a list or menu open. Region:
      the stage, below the bar. Also all five LCD captures, by a colour level, because the handset moves.
      The eight Library, Preferences, and reset captures and `deck-rows.png` stay.
- [ ] **Step 6: Run the gates** unit, static, web, rendered, story, bombadil, rust, contracts, docs,
      evidence.
- [ ] **Step 7: Commit** `feat(browser): name the deck in the window title and remove the header`

**Tests:** Rust, unit, web, and Bombadil as above.

### Task 17: The native test driver

**Files:**

- Modify: `browser/frontend/e2e/native/waves-driver.mjs`, `waves-driver.test.mjs`, `macos/provider.mjs` if
  a click needs it, `scenarios/core.mjs`, `scenarios/core.test.mjs`, `browser/frontend/README.md`

**Interfaces:**

- Keeps every method that the 31 scenarios call. Changes inside:

| Was | Is now |
| --- | --- |
| `#run-mode` has the value `network` | `#route-chip[data-route="network"]` |
| `#btn-fetch-url`, `data-navigation-action` `go` or `stop` | `#btn-reload`, `reload` or `stop`. `waitForNavigationAction('go')` waits for `reload` |
| Submit by clicking Go | Click `#btn-go` if it is there; otherwise Enter, because Go is absent when the address is already loaded |
| Stop by clicking Go's button, and its timing script | Click `#btn-reload` |

- Adds: `openBundledDeck(title)`, and the scenario `BAR-NATIVE-001`, "A bundled deck opens from the bar":
  chip, Bundled, type `Basic Navigation`, Enter, wait for its text, switch back to Network, open the
  gateway's home deck.

- [ ] **Step 1: Write the failing unit tests** with the file's fakes: each row of the table; an address
      that is already loaded is sent with Enter; `startWapUrl` still waits for `stop`; the new scenario's
      steps in order.
- [ ] **Step 2: Run** the native gate. Expected: FAIL.
- [ ] **Step 3: Implement.** The scenarios' expectations need no change: Stop and Dismiss still put back
      the loaded address (`RACE-NATIVE-002`), and a failed load keeps its own.
- [ ] **Step 4: Run the gates** native, static, docs.
- [ ] **Step 5: Commit** `test(browser): drive the Bench bar in the native lane`

**Tests:** native unit tests. The lane itself runs at the end of the slice; the owner starts it.

### Task 18: Remove what nothing uses, and the documents

**Files:**

- Delete: `browser/frontend/src/app/route-indicator.ts` and its test; rules for `.nav-toolbar`,
  `.omnibox`, `.mode-*`, `.brand*`, `.history-control`, `.application-control`, `.inspector-toggle`,
  `.stage-heading*`, and `.stage-welcome-toggle`; copy keys with no reader; the hidden `#route-label` in
  the footer
- Rename: `soundings-toolbar-feedback.css` to `failure-bar.css`, holding what is left until 2b
- Modify: `browser/README.md`, `browser/frontend/README.md` (the Bombadil table: six suites),
  `browser/frontend/design.md` (only its Command bar lines; 2b rewrites it),
  `docs/waves/SOUNDINGS_PALETTE.md`, `docs/waves/MAINTENANCE_WORK_ITEMS.md`

- [ ] **Step 1: Write the failing test** in `waves-copy.test.ts`: every key of the catalog is read
      somewhere in `src/`. Keys that a later slice needs are listed with the slice's name.
- [ ] **Step 2: Delete.**
      `git grep -nE "nav-toolbar|omnibox|mode-segment|run-mode|btn-mode|local-example\"|btn-load-local|btn-fetch-url|legacy-bar" -- browser/frontend engine-wasm/host-sample`
      finds nothing but `data-devtools-value="run-mode"`, which the Tools panel keeps until slice 5.
- [ ] **Step 3: File one ticket** in `MAINTENANCE_WORK_ITEMS.md`: a link followed from a bundled deck on
      the Network route names the last network deck as its referrer, because `navigation-state.ts` reads
      it from the session. It was so before this slice. Slice 2b touches that code for "Open over network"
      and can close it.
- [ ] **Step 4: Run the gates** unit, static, web, rendered, bombadil, docs. No capture changes.
- [ ] **Step 5: Commit** `chore(browser): remove the old toolbar's leftovers`

---

## Closing the slice

- [ ] `pnpm verify:change --base feat/waves-bench-ui` passes, and the unit gate with coverage.
- [ ] **Exit condition.** `every-deck-opens.test.mjs` passes for every bundled deck and for each address
      scheme, and `BAR-NATIVE-001` passes in the real app.
- [ ] No run mode is held in the page: the Task 18 search is clean.
- [ ] The pull request lists where the behaviour of each deleted test went, and which captures changed and
      why.
- [ ] The native Kannel lane passes once on the branch. It needs a push, so the owner starts it.
- [ ] The design lead has approved the final captures, and the owner has the contact sheets.

### Checks for the real app

Chromium cannot show these. For whoever runs the desktop app on macOS, and on Linux if possible.

1. ⌘L focuses the address and selects it. Type a bundled title and press Enter. Open `wap://localhost/`
   with Go.
2. The chip and More work by mouse and by keyboard. Escape and a click elsewhere close them, and keys then
   go where you expect.
3. Every menu item works: File has Library, Import, and Export; Favorites has Add or Remove Favorite; View
   has Edit Address, Reload, and Tools; also Preferences and Help.
4. Every shortcut works, also with the focus in the address field, where the menu delivers it: ⌘L, ⌘R, ⌘D,
   ⇧⌘B, ⌘comma, ⌥⌘I, ⇧⌘/.
5. In the separate Tools window: Health, Render, Snapshot, Clear External Intent, Export Timeline, Clear
   Timeline, Load Raw WML. Do it again after closing and reopening that window.
6. The window title follows the deck, also in the Window menu and Mission Control, and with an Arabic card
   title.
7. Stop during a slow page. Start typing another address while a slow page loads.
8. Accept a word with Enter in a Japanese or Chinese input method: nothing loads.
9. VoiceOver reads the address as a combo box, each row as you move, and the star's state.
10. With the system's increased contrast, and on Linux with a high-contrast theme, every control in the
    bar can be seen.
11. Import and Export from More open a file picker and save a file.

## Not in this slice

- **2b:** handset size, Fit, and first paint; the trace rail, and with it load stages, failures, captured
  links, and **Open over network**; the session's decks; the strip's readout; removal of the red failure
  bar and the footer's scale and column controls; moving the recovery banner and the Tools panel; the new
  saved-state version.
- **3:** the handset's title, softkeys, Options, and "OK".
- **4:** the Library, Preferences, and Help as sheets; groups in the list; the coach; what loads at
  launch.
- **5:** the Tools panel's contents, resizing, and what the Tools command does while the separate window
  is open.
- The engine, the transport, the LCD, the boot splash, and a wider rewrite of old styles.

## Risks and open questions

| Question or risk | Who answers | Assumed answer |
| --- | --- | --- |
| The words in "Words for the design lead to confirm" | Design lead | As proposed |
| May a load leave unsent text, and the chip beside it, in place? The architecture clears the text | Design lead | Yes. Review Focus 1 |
| The Waves mark and name leave the bar. The spec's bar does not list them | Design lead | Yes |
| No "Class C" on screen until 2b | Design lead | Accepted |
| A **Close Help** button, and Escape, until slice 4 replaces Help | Design lead | Yes |
| ⌘D both adds and removes, and the star removes every copy of a place | Design lead | Yes |
| A deck that came from a form post can no longer be saved as a favorite | Design lead | Yes. Opening it would send a different request |
| The two line values in Task 10 | Design lead, from the contact sheets | As proposed |
| Below 640 px the field takes a second row | Design lead | Yes. That width only has to stay usable |
| `fast-check` as a development dependency | Owner, with this plan | Yes |
| Starting the native lane at the end | Owner | After Task 17 |
| Two renamed menu items change what Help and the native menu show from Task 9, before the bar is there | none | Harmless |
| Tasks 14 and 15 are the largest | Whoever runs the plan | If one does not fit in a sitting, split it so that each half leaves every gate green. 14: the bar with its web tests, then its Bombadil suite and the preview. 15: first move the remaining tests onto driver names that find either bar, then swap |
| Slice 1's last tasks may rename something used here | Each implementer | Follow the code and report it |
| One more Bombadil suite adds about 30 seconds to CI | none | Accepted |

## Design lead's answers

Answered 2027-01-02, after reading this plan and a drawn mock-up of the whole new layout.

| Question | Answer |
| --- | --- |
| The proposed words | Accepted as proposed. |
| May a load leave unsent text, and the chip beside it, in place? | Yes. A load never replaces text the user is typing. |
| The Waves mark and name leave the bar | Yes. The window's title carries the name. |
| No "Class C" on screen until slice 2b | Accepted. |
| A Close Help button, and Escape, until slice 4 | Yes. |
| ⌘D adds and removes; the star removes every copy of a place | Yes. |
| A deck that came from a form post cannot be a favorite | Yes. The star is shown disabled there, and its tooltip says why: "This page came from a form and cannot be saved." Add that text to the copy catalog in the task that builds the star. |
| The two line values in Task 10 | Decided from the contact sheets when Task 10 pauses for capture approval. |
| Below 640 px the field takes a second row | Yes. The desktop app's minimum window width is 880 px, so this matters only in a browser. |

Two additions from the mock-up, which are requirements of this slice:

1. **Reload and Stop take the same width.** In the mock-up, Stop was wider than Reload, so the address
   field moved 34 px when a load started and back when it ended. The control keeps one width in both
   states, and a web test pins that the field's left edge does not move across a load. Task 14 owns it.
2. **Only one strong button at a time in the bar.** Go is the bar's only filled button, and it shows only
   when the field holds unsent text. Stop is not filled; it is marked by its label and icon.

Still the owner's: `fast-check` as a development dependency, and starting the native lane after Task 17.
Merging this plan accepts both.

## What was checked

**Read:** the design in full; the architecture in full; the delivery plan; the slice 1 plan; the slice 1
ledger from Task 8 on, and by search before that; `AGENTS.md` and the agent standards. In the code at
`0273fa418` and the commits that followed it while this was written: the controller, presenter, navigation
state, event bindings, command bridge, Tools bridge, Library and Help controllers, favorites, templates,
styles, and copy catalog; the command table, native menu, and window permissions; the page driver and the
web tests that name a toolbar control; the Bombadil suites and runner; the capture script, palette, and
contrast gate; the story runner; the native driver and the scenarios that read the address. From the Bench
branch: the frame's `card.title`.

**Run,** in a scratch folder outside the checkout:

- Two stored pairs of story results, from separate runs on nearby commits, compared field by field: no
  difference. The evidence gate rests on this. Task 1 confirms it by running the same commit twice.
- The contrast of today's, the spec's, and candidate line colours with the gate's formula. These are
  calculated, not rendered.
- The size of the exhaustive tests: 6.7 million bare steps took 0.35 s.
- How the browser's own parser reads ten odd addresses, such as `wap:` and `http://`.
- That no two bundled titles are equal after folding, in the 67 decks here and the 68 on the Bench branch.
- The licence, size, and dependency of `fast-check` 5.0.1, from the npm registry.

**Not run:** no gate, no build, and no app. Nothing here was tried in the real app, WKWebView, or
WebKitGTK. Capture lists are worked out from what each scene shows, so the re-recording step remains the
check.
