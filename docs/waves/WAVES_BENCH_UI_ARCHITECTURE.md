# Waves bench UI architecture

Status: reviewed by the design lead 2027-01-01. L1 to L11 and the small gaps are answered in the
spec under "Answers to the architecture"; every recommendation here was accepted.
Scope: how the [bench UI design](WAVES_BENCH_UI_DESIGN.md) is built in `browser/`. It does not
restate the design. The implementation plan is a separate document written from this one.
Checked against: `feat/waves-bench-ui` at `445f73d69` (585 unit tests pass, `tsc --noEmit` passes).

Paths without a leading directory are under `browser/frontend/src/app/`. "The spec" means
`WAVES_BENCH_UI_DESIGN.md`.

Contents:

- [For the design lead](#for-the-design-lead)
- [1. Current structure](#1-current-structure)
- [2. Target structure](#2-target-structure)
- [3. State model](#3-state-model)
- [4. Handset](#4-handset)
- [5. Trace](#5-trace)
- [6. Persistence](#6-persistence)
- [7. Tokens and styles](#7-tokens-and-styles)
- [8. Names](#8-names)
- [9. Tests](#9-tests)
- [10. Slice boundaries](#10-slice-boundaries)
- [11. Risks](#11-risks)
- [12. Decisions](#12-decisions)
- [13. Not verified](#13-not-verified)

## For the design lead

### Needs your answer

Each item says which slice it blocks. The rest of this document is written as if the
recommendation were accepted.

**L1. When the route chip and the loaded deck disagree, which one governs? (slice 2)**
The spec says switching the chip leaves the deck in place, and that Reload repeats the current
request. The code has one value for both: `runMode`. After a switch to Bundled with a network deck
on the handset, Reload loads whichever example was last selected (`browser-controller.ts:559-563`).
After a switch to Network with a bundled deck, keys are recorded against the previous network
deck's history (`navigation-state.ts:998-1009`), and Back can open an older network deck.
_Recommend:_ the loaded deck's own route governs Back, Reload, and key handling. The chip governs
what Enter in the address does and, as today, whether an external link is fetched or captured.

**L2. A softkey can submit a form that OK refuses. (slice 3)**
I ran `forms-username-validation` in the built engine with an untouched, empty, required field.
OK or Enter is rejected ("empty value is not allowed") and opens the field. The left softkey,
which is the same `do`, submits an empty username. The check exists only on the key path
(`engine_runtime_internal.rs:299-313`); `activate-action` goes straight to the task
(`engine_public_api.rs`, `activate_frame_action`). So slice 3's "same card, focus, and navigation"
cannot be met in that case without an engine fix.
_Recommend:_ a small engine work item that applies the same check to an `accept` `do`, landed
before slice 3 closes. The host must not work around it.

**L3. A card can have more than one `back` action. (slice 3)**
In `wml-303-actions-softkeys`, card `ordered` reports three: "Card back", "Second card back", and
"Template back". The engine's Back runs the first. The spec gives the other two no control, and
WML requires every active `do` to be reachable (`WML-CL-DO-ACTIVE-VISIBILITY`).
_Recommend:_ the first goes on the right softkey. Any others join the left side as tasks.

**L4. Most example softkeys will read "accept". (slice 3)**
30 of the 42 `do` elements in the examples have no label, and the engine then sends the raw type
as the label: "accept", "prev", "options".
_Recommend:_ when the label equals `doType`, show a short word for the type: accept "OK", prev
"Back", help "Help", reset "Reset", options "Options", delete "Delete"; anything else as sent.
This reads a typed field, not rendered text.

**L5. The tutorial deck cannot teach a softkey. (slice 4)**
`your-first-deck.wml` has no `do`, so the left softkey is always empty there. Its text also says
"Select", which becomes "OK".
_Recommend:_ add one labelled `do` to its second card and change the wording. That is example
content, not engine code. The words are yours.

**L6. Removing key echoes from status also removes them for screen readers. (slice 1)**
The spec says key echoes go to the Timeline only, and also that the live region stays as it is.
They are one call today (`browser-presenter.ts:260-275`). The host clears its hidden text input
after every character, so "Keyboard: B" in the live region may be the only echo a screen-reader
user gets while typing. A canonical story asserts it (`forms-text-submit-local.flow.json`).
_Recommend:_ remove echoes from the strip and keep announcing them.

**L7. The display has permanent blank space. How much should stay? (slice 2)**
Today the display is a fixed 320×400 box. The engine's 20 rows need 350 px and 20 columns need
168 px, so the bottom 44 px and nearly half the width are never used.
_Recommend:_ derive height from `viewport.rows` now. It costs nothing visible and lifts Fit at
1024×768 from about 1.35× to 1.45×. Derive width from `viewport.cols` too, but never narrower than
a minimum that defaults to today's 320 px, because the exact width would be a 180 px strip and
unwrapped lines use the spare room. The minimum is one token. Revisit it when the display spike
reports.

**L8. What loads at launch, in the cases the spec leaves open. (slice 4)**
_Recommend:_ (a) "Start in: Bundled" opens Basic Navigation, as today. (b) "Start in: Network"
opens no deck: the display is lit and empty and the address is ready. (c) While a network recovery
offer is showing, the Start in deck sits behind it and the coach waits for the next launch. (d) The
build-time start address and run mode (`defaults.ts`) override all of this, because the native
gateway tests depend on them.

**L9. An `http://` address uses no gateway. (slice 2)**
The code reports a gateway phase for `wap:` and `waps:` only (`navigation-state.ts:502-505`).
_Recommend:_ for other addresses the Gateway stage reads "not used", the round trip sits on
Request alone, and a server error marks Request as failed.

**L10. I need the colour values. (slice 1)**
The starting values are in the pitch deck, which I do not have. Slice 1 needs values for the roles
in [section 7](#7-tokens-and-styles), for Night and Day, each with high contrast.

**L11. The slices change.** Four pieces move earlier and one rename moves later. See
[section 10](#10-slice-boundaries).

### One correction

The spec says an older build would treat a newer saved-state file as unusable. With a version bump
that is no longer so: an older build already detects a newer version, starts with defaults, says
so, and leaves the file untouched (`application_state.rs:509-511`, `:375-381`). Its preferences and
favorites are read-only for that session.

### Small gaps, with the default I will use

Say so if you want something different. Otherwise these stand.

| Gap                                                                                                   | Default                                                                                                       |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Switching to Network today checks the gateway using the address in the field. The field is now empty. | Check the last network address used this session, if there is one. Report only in the strip, as a warning.    |
| The four suggested network addresses (`waves-config.ts`) are in no list in the spec.                  | A fourth group, "Addresses", in the suggestions and the Library.                                              |
| The horizontal pan slider for unwrapped text has no home.                                             | A slim row between the content area and the softkey row, only when needed. Fit shrinks slightly to make room. |
| Favorite toggle when already a favorite. Today, adding also opens the Library.                        | The toggle removes it. Neither action opens the Library; the strip confirms.                                  |
| Pasted WML in History.                                                                                | Listed as "Pasted WML". Cannot be reopened.                                                                   |
| Edit address after a failure. Today the field reverts to the last good address.                       | Puts the failed address in the field, selected.                                                               |
| Right softkey when the engine sends no `back` action, and while Options is open.                      | "Back", dimmed when there is no history; "Close" while Options is open.                                       |
| Timeline retention accepts 2,000, but the code caps it at 200 (`timeline.ts:43-46`).                  | The field's maximum becomes 200.                                                                              |
| "Next timer" is a value from the last frame, not a live countdown.                                    | Worded as "Timer set: 3.0 s".                                                                                 |
| Escape in the address field. Today it means Stop.                                                     | Closes suggestions, else stops a load, else restores the loaded address.                                      |
| The handset key "Select" becomes "OK", but the Names table does not list it.                          | Treated as a rename, in slice 3.                                                                              |
| Status messages nobody has seen until now, such as "navigateBack invoked (engine history)."           | Copy review of `WAVES_COPY.status` in slice 1. I need your wording or a yes to the engineer's.                |
| A changed column count applies at the next load.                                                      | As today, with a hint beside the control.                                                                     |
| A collapsed rail that opens "over the stage" would cover the right softkey at 880 px.                 | The handset moves left while it is open, at the same size.                                                    |

## 1. Current structure

`main.ts` builds a Tauri client and calls `composeBrowserApplication` (`browser-application.ts`).
That mounts one HTML string into `#app` (`mountBrowserShell`), collects about 30 element
references into `BrowserShellRefs`, and wires these objects together:

| Object                                                 | Role                                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `createNavigationStateMachine` (`navigation-state.ts`) | Network loads, Back history, cancellation, supersession. Pure of DOM; reports through hooks.  |
| `BrowserController`                                    | Runs user actions, run mode, bundled loads, timers, frame commits. Also reads and writes DOM. |
| `BrowserPresenter`                                     | Status, toasts, phase bar, viewport, timeline, diagnostics text.                              |
| `KeyboardIntentRouter`                                 | Key routing, and the queue that keeps engine actions in order.                                |
| `ShellEventBindings`                                   | Binds buttons by id to controller actions.                                                    |
| `LibraryPreferencesController`                         | Library and Preferences views, favorites, import and export, settings.                        |
| `SessionRecoveryController`, `WindowStateController`   | Recovery banner; window bounds.                                                               |
| `ApplicationCommandBridge`                             | Shortcuts and native menu, by clicking DOM controls.                                          |
| `bindDeveloperToolsHost`                               | Detached tools window, also by clicking DOM controls.                                         |

Seams to lean on, unchanged:

- **Navigation state machine.** Its generations, coalescing, and hooks already handle every race.
  Everything the trace needs comes out of its hooks.
- **The engine action queue** (`KeyboardIntentRouter.serializeEngineAction`).
- **The frame-bound input pattern.** `applyEngineClick` drops input whose frame or deck generation
  has moved on. Softkeys need exactly this.
- **Loaded-deck identity.** `committedDeck` is already separate from run mode, and a test relies on
  it (`e2e/web/favorites.test.mjs:73`).
- **The canvas renderer.** It repaints on resize and maps pointers through the canvas bounds.
- **The semantic palette** (`styles/waves-palette.css`) already has dark, high-contrast, and
  forced-colour values. Most surfaces just do not use it.

What blocks the design:

1. **The DOM holds state.** Run mode is the value of a hidden `<select id="run-mode">`. The
   selected example, address, and column count are read from form controls
   (`browser-controller.ts:373`, `:523`, `:916`, `:1056`).
2. **Actions travel by clicking hidden elements.** Commands, the detached window, Welcome, and
   Details all call `.click()` on other controls.
3. **Two parallel token sets.** `tokens.css` is light only, and nearly all CSS uses it.

## 2. Target structure

### How far to move to components

**Use Lit's `html` and `render()` into plain light-DOM containers. Add no custom elements and no
shadow DOM.** A region is a module that exports one render function:

```ts
import { html, render } from 'lit';

export const renderTraceRail = (
  host: HTMLElement,
  view: TraceRailView,
  actions: TraceActions
): void => render(html`…<button id="btn-trace-retry" @click=${actions.retry}>…</button>`, host);
```

Why this and not more, or less:

- The new regions change constantly (stages, history, filtered lists, softkeys). Hand-written
  `replaceChildren` code, as in `renderFavorites`, would multiply. Lit is already a dependency.
- Custom elements with shadow DOM would break what the gates check: ids, the global focus ring,
  `aria-controls` and `aria-describedby`, and axe. The one existing component already forces tests
  to reach into `shadowRoot`.
- A framework would be a bigger change than the design needs.

Static parts stay a string template. `#viewport`, its canvas, and `#viewport-text-input` must never
be re-rendered, because the renderer and the text-entry listeners hold references to them.

`WvStatusPanel` and the unused `WvSurfacePanel` are removed, and `registerBrowserComponents` with
them.

### Modules

New modules go in region folders. Files marked _keep_ stay where they are.

```text
shell/
  shell-template.ts        Static skeleton: landmarks, region hosts, handset, live region
  shell-store.ts           ShellState and createShellStore
  shell-actions.ts         The action list, wrapped once with timeline and queue
  shell-layout.ts          Rail, Tools, and sheet transitions; saves rail and panel height
  sheet.ts                 One <dialog> wrapper used by Library, Preferences, and Help
bar/
  bar-view.ts              Back, Reload/Stop, address, favorite, Go, Library, Tools, More
  address-entry.ts         Pure: text and route to a deck target; what the field shows
  address-suggestions.ts   The suggestion list (combobox popup)
stage/
  stage-fit.ts             Scale that fits the stage
  handset-controls.ts      Pure: frame to title, softkeys, and OK
  handset-view.ts          Title row, softkey row, keys
  options-list.ts          The Options layer
trace/
  trace-state.ts           Pure reducer for the five stages
  trace-rail-view.ts       Load, Card, History
  session-decks.ts         Decks loaded this session
  coach-state.ts, coach-view.ts
strip/
  strip-state.ts           Message priority, pure
  status-strip-view.ts
library/
  deck-catalog.ts          One searchable list: favorites, recent, examples, addresses
  library-sheet.ts
  favorites-controller.ts  Favorites state, import, export, conflict dialog
preferences/
  settings-controller.ts   Load, patch, reset, apply
  preferences-sheet.ts
help/help-sheet.ts
launch-plan.ts             Pure: what to load at launch
```

What happens to the existing files:

| File                                                                                                                                                                                                                                | Fate                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation-state.ts`, `engine-timer-runtime.ts`, `focused-control-edit.ts`, `application-state-store.ts`, `canvas-viewport-renderer.ts`, `timeline.ts`, `diagnostic-projection.ts`, `engine-debug-*.ts`, `favorites/favorite-*.ts` | Keep. Small edits named in later sections.                                                                                                   |
| `browser-controller.ts`                                                                                                                                                                                                             | Keep. Stops reading DOM. Gains `openDeck`, `enterAddress`, `switchRoute`, `activateSoftkey`.                                                 |
| `browser-presenter.ts`                                                                                                                                                                                                              | Keep. Loses toasts, phase bar, context header, and skeleton (about 300 lines). Left with viewport, timeline, diagnostics, and announcements. |
| `shell-event-bindings.ts`                                                                                                                                                                                                           | Shrinks to viewport text input and window `keydown`. Buttons use Lit handlers.                                                               |
| `browser-shell-template.ts`                                                                                                                                                                                                         | Replaced by `shell/shell-template.ts`.                                                                                                       |
| `library-preferences-controller.ts`                                                                                                                                                                                                 | Split into `favorites-controller`, `settings-controller`, and the two sheets, then deleted.                                                  |
| `host-view.ts`, `welcome-help-control.ts`, `route-indicator.ts`, `handset-scale-control.ts`                                                                                                                                         | Deleted once their last user goes.                                                                                                           |
| `shell/*-template.ts`                                                                                                                                                                                                               | Deleted region by region. `developer-drawer-template.ts` becomes `tools/tools-panel-template.ts`.                                            |
| `application-command-bridge.ts`                                                                                                                                                                                                     | Keep. `CONTROL_COMMANDS` (clicking by selector) is replaced by the `handlers` map it already accepts.                                        |
| `developer-tools-bridge.ts`                                                                                                                                                                                                         | Keep. `dispatchDeveloperToolsAction` calls actions instead of clicking `#btn-…`.                                                             |

### One action list

`shell-actions.ts` wraps every action once, so a button, a shortcut, a menu command, and the
detached window all run the same function with the same timeline records and the same queueing:

```ts
export interface ShellActions {
  navigateBack(): Promise<void>; // bar Back, right softkey, Backspace
  reloadOrStop(): Promise<void>;
  enterAddress(text: string): Promise<void>;
  switchRoute(route: Route): Promise<void>;
  openDeck(target: DeckTarget): Promise<void>;
  openCapturedLink(): Promise<void>;
  activateSoftkey(action: EngineAffordance): Promise<void>;
  pressKey(key: EngineKey): Promise<void>;
  retryNavigation(): Promise<void>;
  editAddress(): Promise<void>;
  dismissFailure(): Promise<void>;
  // health, render, snapshot, clearExternalIntent, loadRawWml, exportTimeline, clearTimeline: as today
}
```

Whether an action joins the engine queue is decided here and nowhere else. Keep today's split from
`ShellEventBindings.bind()`: Stop, Edit address, Details, and Dismiss do not queue.

### Sheets

`sheet.ts` wraps a native `<dialog>` opened with `showModal()`. The browser then supplies the focus
trap, the inert background, Escape, the top layer, and focus return. The existing import-conflict
dialog already works this way and stacks on the Library sheet. Preferences intercepts the `cancel`
event so that the first Escape only dismisses the reset confirmation, as today.

## 3. State model

### Who owns what

`navigation-state.ts` stays the only owner of network session state and Back history. The engine
stays the only owner of card, focus, edits, and timers. Everything else the interface needs to
remember goes in one small store.

```ts
// shell/shell-store.ts
export type Route = 'bundled' | 'network';
export interface ShellState {
  route: Route; // the chip
  loadedDeck: LoadedDeck | null; // what is on the handset
  addressDraft: string | null; // null: show the loaded deck
  backAvailable: boolean;
  cancellable: boolean; // Reload shows Stop
  trace: TraceState;
  capturedLink: CapturedLink | null;
  sessionDecks: readonly SessionDeck[];
  strip: StripState;
  rail: RailState;
  tools: { open: boolean; detached: boolean; tab: ToolsTab; height: number };
  sheet: 'library' | 'preferences' | 'help' | null;
  coach: CoachState | null;
  handsetSize: HandsetSize; // the preference
  scale: number; // the effective result
  viewportCols: number; // not saved
}

export interface ShellStore {
  get(): ShellState;
  update(change: (state: ShellState) => Partial<ShellState>): void;
  watch<T>(select: (state: ShellState) => T, run: (value: T) => void): () => void;
}
```

`watch` runs when the selected value changes by `Object.is`. Rendering is synchronous, so tests and
the Stop timing check see the result at once. The store has no actions, middleware, or history.

| State                                                                                 | Written by                                                                   |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `route`, `loadedDeck`, `backAvailable`, `cancellable`, `capturedLink`, `sessionDecks` | `BrowserController`                                                          |
| `trace`                                                                               | `BrowserController`, only through `reduceTrace`                              |
| `strip`                                                                               | `BrowserPresenter.setStatus` and boot phase, only through `postStripMessage` |
| `rail`, `tools`, `sheet`                                                              | `shell-layout.ts`                                                            |
| `addressDraft`                                                                        | `bar-view.ts` and the controller                                             |
| `coach`                                                                               | `coach-state.ts`                                                             |
| `scale`                                                                               | `stage-fit.ts`                                                               |
| `handsetSize`, `viewportCols`                                                         | `settings-controller.ts`                                                     |

### Route and loaded deck

```ts
export type LoadedDeck =
  | { kind: 'bundled'; exampleId: string; title: string }
  | { kind: 'network'; url: string; method: 'GET' | 'POST'; title: string }
  | { kind: 'source'; baseUrl: string; wml: string; title: string; route: Route };
```

`LoadedDeck` extends today's `committedDeck` (`browser-controller.ts:86`). `RunMode` in the
transport contract keeps its values; `bundled` maps to `local` at the controller's edge. Following
L1, two questions that `runMode` answers today are split:

| Question                                                                    | Answered by             |
| --------------------------------------------------------------------------- | ----------------------- |
| Which path handles keys, timers, and Back? What does Reload do?             | The loaded deck's route |
| What does Enter in the address do? Is an external link fetched or captured? | The chip                |

In the controller, `applyEngineMutation`, `navigateBackWithFallback`, `noteLocalForwardNavigation`,
`updateBackButtonAvailability`, and the timer's `getRunMode` use the deck's route.
`followExternalIntent` and `loadTransportUrl` use the chip. Before the first deck, both are the
chip.

Switching the chip calls `setRunMode(mode, { loadLocalOnEnter: false })` as now, which cancels a
pending load, and sets `addressDraft` to `''`. Committing any deck sets it back to `null`. A failed
load leaves the chip, the deck, and the draft where they are.

`setRunMode` also loads an example when nothing has rendered yet (`browser-controller.ts:902`). Drop
that: under L8 the handset can be empty, and switching the chip must not load a deck.

### Address

`address-entry.ts` is pure. Enter resolves in this order:

1. The highlighted suggestion, if there is one.
2. Text that parses as a `wap:`, `waps:`, `http:`, or `https:` address opens it and sets Network.
3. Other text in Network is sent as typed. The transport refuses it and the trace says why, as now.
4. Other text in Bundled opens an exact title match. Otherwise the strip says that no bundled deck
   matches, and nothing loads.

The field shows `addressDraft ?? location(loadedDeck)`. Go appears while a draft exists and differs
from that location. Suggestions are an ARIA combobox: focus stays in the field, and
`aria-activedescendant` names the highlighted row. They replace the `<datalist>`.

### Captured link

The engine keeps a captured intent in every later frame, even after moving to another card. I
confirmed this with `basic.wml`. Deriving "needs an answer" from its presence would reopen the rail
on every key. So derive it in `applyFrame`, which every path goes through, including Back onto a
`do type="prev"` link that today reports nothing in Bundled mode:

- New when the deck generation, address, or method differs from the last captured link.
- New again when an activation (OK, click, softkey) leaves card and `historyPushSequence`
  unchanged, which means the same link was pressed again.
- Cleared by a deck load or Clear external intent.

**Open over network** sends a plain `user` load. It is offered only when
`externalNavigationRequestPolicy` has neither `postContext` nor a `post` intent. It must not reuse
the `external-intent` source, which would attach the previous network deck as referrer.

### Rail

```ts
export interface RailState {
  preference: 'open' | 'collapsed' | null;  // saved; null means the width decides
  attention: 'failure' | 'captured-link' | 'coach' | null;
  attentionClosed: boolean;                 // the user closed this attention
}
export const railMode = (rail: RailState, windowWidth: number): 'docked' | 'overlay' | 'collapsed'
```

`docked` if the preference, or a window of at least 1024 px, says open. Otherwise `overlay` while
there is attention the user has not closed. Otherwise `collapsed`. The control in the rail writes
the preference when docked and sets `attentionClosed` when overlaid. New attention resets it.

At 880×640 the handset is about 413 px wide at 1.20×, so a centred handset would have its right
softkey under a 280 px overlay, and focus must not land under the rail (WCAG 2.4.11). So whenever
the overlay would cover the handset, the stage insets its trailing edge and the handset moves left,
by about 124 px at that size. Its scale does not change, because there is width to spare. With a
much shorter display it could, and Fit then uses the inset width.

### Tools panel

`height` is the saved request. Layout is a plain row: bar, banner, stage and rail, panel, strip.
The stage row is `minmax(0, 1fr)` and scrolls. Fit never goes below 0.75×, so when the window is
too short the handset is taller than its row and its lower part is hidden behind the panel's edge.
That is the spec's "covers the lower part of the stage", without an overlay. Focusing a hidden key
scrolls it into view, which an overlay would not do.

Today "open" is the `open` attribute of two nested `<details>` elements, read by the presenter
(`browser-presenter.ts:707`), the controller, and the Events tab's polling
(`components/engine-debug-inspector.ts:137`). Slice 5 replaces all three with `tools.open`.

Detaching sets `detached: true` and closes the dock. The Tools button stays pressed and focuses the
window, as `openWindow` already does for an existing window.

### Strip

```ts
export type StripLevel = 'routine' | 'notice' | 'error';
export type UserAction = number;
export type StripCause = UserAction | 'event';
export const postStripMessage = (
  state: Pick<StripState, 'message' | 'lastAnswered'>,
  next: StripMessage
): Pick<StripState, 'message' | 'lastAnswered'>;
```

Every message carries its cause. `BrowserPresenter.startAction()` numbers each thing that the user does, at
the press, also for a command that has to wait its turn. Whatever comes of it is posted with that number. A
message that nobody asked for is posted as `'event'`. So whether a message is an answer never depends on
what happens to be running when it arrives. `lastAnswered` is the highest number that a message has come
with. A message whose number is not below it is an answer. An answer is shown, unless the message that stands
answers the same action and ranks higher. Any other message is shown if it ranks at least as high as the one
that stands.

`notice` covers warnings and script messages. A message clears when a load begins, and when a frame
arrives with a different card, before that frame's own script messages are posted. Callers use
`setStatus(cause, message, level?, source?)`; the default level comes from `inferStatusTone`.
Every toast caller becomes a `setStatus` call with a level. Several script dialogs in one frame are
joined into one message.

The state word is derived, not stored: Starting, Ready, Loading, Loaded, Stopped, Failed, from the
boot phase and `trace.status`. So it is never empty.

### Launch

`launch-plan.ts` is a pure function over the saved state, the recovery candidate, and the
build-time override. `initializeBrowserApplication` changes from five parallel starts to: load
state, apply theme, bind commands, ask `SessionRecoveryController.prepare()` for a candidate, plan,
then start the controller. The recovery controller keeps its rules and its banner.

### Coach

Three steps, each completed by something the app already knows: focus moved and then an activation
changed the card; a softkey or Options item was used; the Library sheet opened. Finishing or
dismissing saves `showWelcomeOnLaunch: false`. Finishing also sets `completedFirstDeckTour`, a saved
field that exists and that nothing uses. **Use a gateway** calls `switchRoute('network')` and
focuses the address. The Help sheet's control reopens the coach without changing the preference.

### What changes in the existing split

- **Controller:** takes the store instead of reading `refs`. Keeps the viewport elements only.
- **Presenter:** no longer owns transient surfaces.
- **Navigation state:** one new hook, `onNavigationCommitted`, described in section 5.

## 4. Handset

### Structure

```text
.handset                        everything inside scales with --handset-scale
├── .display
│   ├── #handset-title          only when the frame supplies a title
│   ├── #viewport               engine canvas and hidden text, unchanged
│   ├── .viewport-horizontal-pan  only when needed
│   └── #handset-softkeys       left · centre · right labels, aria-hidden
├── #viewport-text-input
├── #handset-keys               left softkey · Up · OK · Down · right softkey
└── #handset-options            the Options layer, covers .display
```

Title, softkeys, and keys are siblings of `#viewport`. Pointer mapping uses the canvas's own bounds
(`pointerToEngineCoordinates`), so nothing outside the canvas can shift a row or a hit region.

The skeleton lines, "Waiting for first deck render…", and "Loading next page…" are removed. They
draw host status inside the content area. `aria-busy` on `#viewport` stays.

### Size comes from the frame

No TypeScript or CSS may contain the display's rows, columns, or overall size. The only fixed
numbers are the 14 px face, its line height, and the two width limits. `applyFrame` copies
`presentation.viewport.cols` and `.rows` to two custom properties when they change, and CSS does
the rest:

```css
.handset {
  --u: calc(1px * var(--handset-scale)); /* every handset length is a multiple of --u */
}
.viewport {
  font: calc(14 * var(--u)) / 1.25 var(--font-lcd);
  box-sizing: content-box;
  border: calc(3 * var(--u)) solid …;
  height: calc(var(--lcd-rows) * 1.25em);
  width: clamp(
    calc(var(--lcd-min-width) * var(--u)),
    calc(var(--lcd-cols) * 1ch + 6 * var(--u)),
    calc(var(--lcd-max-width) * var(--u))
  );
}
```

`--lcd-min-width` starts at 314, which is today's 320 less the border (L7).

`1ch` is the face's own advance, which is what the renderer measures. The maximum is needed because
the engine accepts up to 4,294,967,295 columns; beyond it the pan slider takes over. Title and
softkey rows are `1.5em` high in the same face.

Before the first frame there is no viewport to read. Add `ENGINE_VIEWPORT_DEFAULT = { cols, rows }`
to the generated contract, from `engine_viewport_typescript_contract()` in `render/frame.rs`. That
is a codegen line with no behaviour. Coordinate it with the display spike, which may change the
same constants.

Places that assume a fixed size today:

| Where                                              | Assumption                          | Becomes                                     |
| -------------------------------------------------- | ----------------------------------- | ------------------------------------------- |
| `styles.css:769`                                   | Width 320 px                        | Derived from `cols`                         |
| `styles.css:770`                                   | `max-width: calc(100vw - 4rem)`     | Removed; Fit bounds it                      |
| `styles.css:771`                                   | `min-height` 400 px                 | Derived from `rows`                         |
| `styles.css:808`                                   | Canvas `min-height` 396 px          | Removed                                     |
| `canvas-viewport-renderer.ts:202-205`              | Fallbacks of 320 and 400            | `cols` × column width, `rows` × line height |
| `styles.css:773`, `:872-888`; `soundings-case.css` | Border, keys, and case do not scale | Multiples of `--u`                          |
| `e2e/web/display-preferences.test.mjs`             | Expects 320 × percent               | Expects a ratio between scales              |
| `scripts/handset-viewport.mjs`                     | 20 rows                             | Read from the frame                         |

### Title

```ts
export const cardTitle = (frame: EnginePresentationFrame): string | undefined =>
  (frame.card as { title?: string }).title?.trim() || undefined;
```

This is the only place that knows the field. The card-title work may land before, during, or after
this refactor; when it does, drop the cast and use its real name. With no title, the row is not
rendered.

### Affordances to controls

`handset-controls.ts` is pure and has no DOM:

```ts
export interface HandsetControls {
  frameId: string;
  title?: string;
  ok: { action: EngineAffordance | null; label: string | null };
  left: { kind: 'none' } | { kind: 'task'; action: EngineAffordance }
      | { kind: 'options'; actions: readonly EngineAffordance[] };
  right: { label: string; available: boolean };
}
export const handsetControls = (
  frame: EnginePresentationFrame, hostBackAvailable: boolean): HandsetControls
```

| Engine says                                         | Control                                                 |
| --------------------------------------------------- | ------------------------------------------------------- |
| `primary`, source `focused-*`                       | OK. No centre label: this is the default select action. |
| `primary`, source `card-do` or `template-do`        | OK, with its label in the centre                        |
| First `back`                                        | Right softkey label                                     |
| Every `task`, and every `back` after the first (L3) | One: left softkey. Several: Options, in engine order.   |

The engine makes the focused link or field `primary` whenever a card has one, and demotes an
`accept` `do` to `task` (`engine_public_api.rs`, `has_primary_do`). So "Submit" appears on the left
softkey of a form and in the centre of a card with nothing to focus. That is correct; do not
"fix" it in the host.

### Activating

- **Softkey or Options item:** `{ type: 'activate-action', frameId, actionId }`, captured at press
  time. Generalise `applyEngineClick` to any frame-bound event so that a stale press is dropped
  rather than reported as an error. The engine commits an open edit first
  (`engine_runtime_internal/navigation.rs:374-379`), so a typed draft is not lost.
- **OK:** the same when there is a `primary`, otherwise the plain `enter` key. For a `focus:`
  action the engine runs its own Enter path, so edits behave as now.
- **Up and Down:** as today.

### Back stays one command

The right softkey never sends `activate-action`, even for `do:…` or `history:back`. It calls
`actions.navigateBack`, the same function as the bar and Backspace. The engine's Back already runs
the card's `prev` action first, then its own history (`navigation.rs:44-65`), and only an unhandled
Back falls through to host history. Calling the action directly would skip that last step and leave
the two histories out of step. The right softkey is never disabled; it dims with the bar's Back.

### Options list

State is `{ frameId, index }` inside `options-list.ts`. It renders a `role="menu"` of
`menuitem` buttons and moves focus to the first enabled one. Up, Down, and Enter work on it
directly; the on-screen Up, OK, and Down keys drive it while it is open. A disabled item can be
focused and not activated. It closes with the right softkey, Escape, an activation, or any frame
whose `frameId` differs, and returns focus to `#viewport`.

### Keys for the softkeys

**Alt+Left Arrow** for the left softkey and **Alt+Right Arrow** for the right (Option on macOS).
They never produce text, the router already ignores Alt when editing, no application command uses
them, and the arrow points at the key. They work with focus on the display, the hidden text input,
or a handset key, and not in host fields, where Option+Arrow moves by word.
`resolveKeyboardIntent` gains the Alt flag and a `{ type: 'softkey'; side }` intent.

### Fit

```text
natural  = handset box ÷ current scale        (measured, never computed from constants)
raw      = min(stage width ÷ natural width, stage height ÷ natural height)
fit      = raw rounded down to a 0.05 step, limited to 0.75 … 3
scale    = preference is Fit ? fit : min(preference, fit)
```

Because every length is a multiple of `--u`, the box grows in proportion to the scale and one pass
is enough. The 0.05 step absorbs border rounding.

It recomputes when the stage resizes, and after `render()` when the grid, title, pan row, or
preference changed. **It must not observe the handset's own size.** Setting the scale changes that
size, and rounding at a step boundary could flip between two values forever. The stage is measured
by its outer box so that a scrollbar cannot feed back either.

The result goes to `--handset-scale` on the root, which `readViewportStyle` already reads. The
renderer's own resize observer then repaints. No renderer change is needed beyond the fallbacks.

Chrome sizes, chosen so that both of the spec's targets hold at 20 rows, with or without a title:

| Part        | Size                                                                                 |
| ----------- | ------------------------------------------------------------------------------------ |
| Bar         | 48 px                                                                                |
| Strip       | 28 px, with a 24 px target for the readout                                           |
| Rail        | 280 px open, 32 px collapsed                                                         |
| Tools panel | 240 px default, 160 px minimum                                                       |
| Sheets      | Library 720 px, Preferences and Help 560 px wide; at most the window less 96 px high |
| At 1×       | Keys 44 px, gap 8 px, case padding 12 px                                             |

Arithmetic from those sizes, not yet rendered:

| Window                  | 20 rows | 20 rows, title | 12 rows | 8 rows |
| ----------------------- | ------- | -------------- | ------- | ------ |
| 880×640, rail collapsed | 1.20×   | 1.15×          | 1.75×   | 2.25×  |
| 1024×768, rail open     | 1.45×   | 1.40×          | 2.10×   | 2.10×  |
| 1024×960, rail open     | 1.90×   | 1.80×          | 2.10×   | 2.10×  |

At about 12 rows and fewer, width becomes the limit at 1024 px, so the rail starts to cost handset
size. The spec's "limited by window height, not width" is true only for a tall display. That
matters to the spike.

**Default window:** stay at 1024 wide. On a first launch with no saved bounds,
`TauriWindowStateAdapter.restore` grows the height to the smaller of 960 px and the monitor's
`workArea`, which the installed Tauri API (2.13) exposes. The static config stays 1024×768, because
a fixed taller value would push the strip off a small laptop screen.

### First paint

The rule that hides the handset until `deck-ready` (`styles.css:733-736`) goes, as does the inline
teal splash in `index.html`, which paints before any of our CSS. The page background becomes plain
and follows the system theme.

### Accessibility tree

```text
region "Handset"
  #viewport            focusable, "Deck display", aria-busy; text alternative inside
  #viewport-text-input named after the WML field (as today)
  slider "Horizontal pan"                       only when needed
  group "Handset keys"
    button <left label>    disabled, "Left softkey, no action", when empty
    button "Up" · button "OK" · button "Down"
    button <right label>
  menu "Options"                                only when open
```

The title is the region's `aria-describedby` target when present. The softkey row is `aria-hidden`;
its words are already the button names. A centre label becomes part of OK's name: "OK, Open Ada".

## 5. Trace

### Model

```ts
// trace/trace-state.ts
export const TRACE_STAGES = ['request', 'gateway', 'decode', 'deck', 'card'] as const;
export type StageStatus = 'waiting' | 'running' | 'done' | 'not-needed' | 'not-used'
  | 'failed' | 'stopped' | 'not-reached';
export interface TraceState {
  status: 'none' | 'loading' | 'loaded' | 'stopped' | 'failed';
  target: { kind: LoadedDeck['kind']; label: string } | null;
  stages: Record<TraceStage, StageStatus>;
  roundTripMs?: number;   // spans Request and Gateway
  decodeMs?: number;
  deckMs?: number;
  cardMs?: number;
  totalMs?: number;
  payloadBytes?: number;
  failure?: TraceFailure; // stage, layer, category, message, canDismiss
}
export const reduceTrace = (state: TraceState, event: TraceEvent): TraceState
```

**The rule:** a number exists only if it was measured. Every `…Ms` is optional, the view prints
nothing for `undefined`, and no number is derived by subtraction. A measured value below 1 prints as
"<1 ms".

### What feeds it

| Event    | Existing signal                                              | Effect                                                                                                                     |
| -------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| begin    | `onNavigationPhase` `preparing`                              | New trace. Request, Gateway, and Decode run as one span.                                                                   |
| refetch  | `connecting` after a commit (a followed link)                | Same trace, stages start over                                                                                              |
| response | `onTransportResponse`, `ok`                                  | Request and Gateway done. Round trip = `timingMs.udpRtt`. Decode done if `timingMs.decode > 0`, else "no decoding needed". |
| deck     | phase `deck`                                                 | Deck running; host clock starts                                                                                            |
| card     | phase `card`                                                 | Deck done; Card running                                                                                                    |
| loaded   | `onNavigationCommitted` (new)                                | Card done, total set                                                                                                       |
| failed   | `onNavigationError`                                          | Below                                                                                                                      |
| stopped  | `handleStopNavigationClick`, or a route switch during a load | Running stages read "stopped"                                                                                              |

Deck is the engine call as the host sees it. Card is the time to publish and draw the first frame.
Total is wall clock from begin to loaded, so it can exceed the sum.

`onNavigationCommitted(context)` is the only change to the state machine. It fires once per loaded
deck, after its frame is published, with request id, final URL, method, and source. The machine
calls it in `loadTransportUrlForGeneration` and, for history Back, after the restored frame. No
existing hook means "drawn", and this one also feeds the History list.

Bundled and pasted decks do not go through the machine. `loadLocalDeck` and `handleLoadRawWmlClick`
send begin, deck, card, and loaded themselves, with the first three stages "not used".

**Payload size:** the transport reports none. It does return the exact bytes received, in
`engineDeckInput.rawBytesBase64`, for both WMLC and textual WML (`responses.rs:245`, `:331`). Use
that decoded length. If it is absent, show nothing. For a bundled deck, use the UTF-8 length.

### Which stage failed

`navigationFailureLayerForFetchFailure` already maps codes to layers. Keep it and add layer to
stage:

| Layer        | Codes                                                                    | Stage   |
| ------------ | ------------------------------------------------------------------------ | ------- |
| `request`    | `INVALID_REQUEST`                                                        | Request |
| `connection` | `TRANSPORT_UNAVAILABLE`, `HOST_FAILURE`, anything unknown                | Request |
| `gateway`    | `GATEWAY_TIMEOUT`, `PROTOCOL_ERROR`                                      | Gateway |
| `response`   | `PAYLOAD_TOO_LARGE`                                                      | Gateway |
| `decode`     | `WBXML_DECODE_FAILED`, `UNSUPPORTED_CONTENT_TYPE`, `MISSING_WML_PAYLOAD` | Decode  |
| `deck`       | `ENGINE_LOAD_FAILED`, `WML_ACCESS_DENIED`, `EXTERNAL_INTENT_HOP_LIMIT`   | Deck    |

For an address that is not `wap:` or `waps:`, `gateway` and `response` mark Request (L9). Earlier
stages read done; later ones read not reached.

Two traps:

- **A failed round trip is not always measured.** Invalid-request, unavailable, and cancelled
  responses hard-code zero (`responses.rs:42-92`). On failure, show the round trip only when it is
  above zero.
- **Some failures never reach `onNavigationError`.** Drawing can throw
  (`assertHostRenderOutputWithinLimits`), and so can an engine command on a bundled load. The
  controller's load methods need a `catch` that sends `failed` for the running stage and rethrows,
  or the trace would say "loading" forever. An empty address is rejected before `begin`.

### Failure actions

Retry, Edit address, Details, and Dismiss replace the four phase-bar buttons and keep their
handlers, except that Details opens Tools at Transport. The uncertain-POST warning is already part
of the message (`postFailureMessage`); the view gives it its own line beside Retry. URLs in the
rail, strip, and window title go through `projectDiagnosticUrl`, as the phase bar does now.

### Card and History

Card shows `presentation.card.id`, the deck title, the focused affordance's label, and the timer. It
reads the live frame, not the redacted diagnostic projection, which reports only whether a card is
present. Labels never expose password drafts; an engine test guards that. About this example reads
`LOCAL_DECK_EXAMPLES` directly.

`session-decks.ts` holds at most 50 decks, newest first. The key is the example id, or the address
without its fragment, so reopening moves an entry up. Each entry carries a `DeckTarget` or, for a
POST or pasted WML, none. It is separate from `hostHistory`, which has one entry per card.

## 6. Persistence

### Schema version 2

| Change                                                         | Type                                                                                   | Default                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------- |
| `settings.handsetSize` replaces `settings.displayScalePercent` | `"fit" \| "percent75" \| "percent100" \| "percent125" \| "percent150" \| "percent200"` | `fit`                     |
| `layout.rail` (new)                                            | `"open" \| "collapsed"`, optional                                                      | absent: the width decides |
| `layout.toolsHeight` (new)                                     | `u16`, clamped 160–1200                                                                | 240                       |

A closed enum rather than a number, because after migration "100%" and "Fit" are different choices
and the select's values then need no parsing. `layout` is its own section because Reset preferences
clears `settings`, and losing a monitor clears `windowState`. The other sections keep their V1 types.
All three fields land together, so there is one migration. `toolsHeight` waits unused until slice 5.

### Migration

In `application_state.rs`:

1. `APPLICATION_STATE_SCHEMA_VERSION = 2`. Keep the file name `application-state-v1.json`.
2. Keep `ApplicationStateV1` and `ApplicationSettingsV1` as read-only input types, without the TS
   export. Add `ApplicationSettingsV2`, `LayoutStateV2`, `ApplicationStateV2`, and
   `impl From<ApplicationStateV1> for ApplicationStateV2`.
3. `read_state`: version 2 deserialises directly; version 1 deserialises as V1 and converts;
   anything else as now.
4. Size mapping: 100 becomes `fit`; 75, 125, 150, and 200 keep their value; any other number
   becomes `fit`.

A migrated state is written at the next save, not at load.

**An older build with a newer file** reads `schemaVersion` first and returns `Future(2)`. It starts
with defaults, shows "Saved application state is from a newer Waves version…", refuses to save, and
leaves the file alone until Reset all. It fails safe with no change to the older build.

### Contract generation

1. `bin/generate_contracts.rs`: export the V2 types, `HandsetSizePreference`, `RailPreference`, and
   `DEFAULT_APPLICATION_STATE`.
2. `browser/scripts/generate-contract-wrappers.mjs:736-748`: update the required names.
3. **`APPLICATION_STATE_SAFE_KEYS`: add `handsetSize`, `layout`, `rail`, and `toolsHeight`.** The
   TypeScript store silently drops any key not in this list (`application-state-store.ts:94-99`),
   and Rust would then reject every save as missing a field.
4. `pnpm --dir browser run contracts:codegen`, commit the output, then `contracts:check`.
5. Rename `projectApplicationStateV1` and `defaultApplicationStateV1` without the version, so the
   next migration does not touch every caller.

### Window title

`core:default` does not include setting the title. Add `core:window:allow-set-title` to
`render_default_capability()` in `command_contract.rs` and regenerate `capabilities/default.json`.
Set `document.title` as well, for the browser harness and the gates.

### Saving from Preferences

`settingsController.patch(partial)` runs one `store.update` per change. Writes already queue. On
failure the control returns to the saved value and the sheet says so. Theme, contrast, motion,
retention, and size apply at once through one function.

## 7. Tokens and styles

### Layers

| Layer           | File                       | Holds                                                                            |
| --------------- | -------------------------- | -------------------------------------------------------------------------------- |
| Raw colours     | `styles/waves-palette.css` | `--p-*`, one per colour                                                          |
| Roles           | `styles/waves-palette.css` | `--waves-*`, per theme, contrast, and forced colours                             |
| Everything else | `tokens.css`               | Type, space, radius, motion, layers, and the LCD and case constants              |
| Old aliases     | `tokens.css`               | `--host-*`, `--color-*`, `--status-*`, pointing at roles until the last use goes |

Roles, in the spec's terms, and the names they replace:

| Role                                         | Was                                                                    |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| `--waves-stage`                              | `--waves-stage-canvas`                                                 |
| `--waves-surface`                            | same, and `--waves-drawer-surface`                                     |
| `--waves-line`                               | `--waves-separator`                                                    |
| `--waves-text`                               | `--waves-title-ink`                                                    |
| `--waves-muted-text`                         | `--waves-secondary-ink`                                                |
| `--waves-signal`, `--waves-on-signal`        | `--waves-action`, `--waves-action-ink`, `--waves-active-tab-indicator` |
| `--waves-failure`, `--waves-failure-surface` | `--waves-error-ink`, `--waves-recovery-surface`                        |
| `--waves-warning`                            | new                                                                    |
| `--waves-focus-ring`                         | same                                                                   |

The selectors stay as they are: system preference, `data-host-theme`, `data-high-contrast`, and
forced colours last. `light-dark()` would remove the repeated dark block, but older macOS web views
lack it. Each theme block must also set `color-scheme`. Today it is fixed to `light`
(`tokens.css:4`), so selects and scrollbars would stay light at Night.

The LCD keeps its colours in every theme.

### Migration

**Slice 1 flips the aliases; it does not rewrite 2,300 lines.** Almost every surface reads
`--host-*` or `--color-*`. Pointing those at roles themes every existing view at once:

```css
--host-canvas: var(--waves-stage);
--color-surface-raised: var(--waves-surface);
--host-border: var(--waves-line);
--host-accent: var(--waves-signal);
```

Also in slice 1:

- Remove the block that forces the deck heading light (`soundings-toolbar-feedback.css`) and the
  gate line that asserts it (`responsive-shell.mjs`).
- Delete `vendor/win95/`. Nothing imports it.
- Move `data-host-theme` into `applyHostAccessibility`, and add `theme` to what the detached window
  receives. It gets contrast and motion today, so it ignores an explicit theme.
- Add the Theme select to the existing Preferences view. The setting is already stored and applied.

After that, each slice writes new region sheets with roles only and deletes the CSS it replaces:

| New file                                          | Replaces                                                                   | Slice |
| ------------------------------------------------- | -------------------------------------------------------------------------- | ----- |
| `styles/bar.css`                                  | Toolbar rules in `styles.css` and most of `soundings-toolbar-feedback.css` | 2a    |
| `styles/stage.css`, `trace-rail.css`, `strip.css` | Stage, phase bar, and status rules; `soundings-case.css`                   | 2b    |
| `styles/sheets.css`                               | Application surface, Library, Preferences, and Welcome rules               | 4     |
| `styles/tools.css`                                | `developer-tools.css`, utility rail                                        | 5     |

The aliases are deleted at the end of slice 5. Done means no `--host-` or `--color-` outside the
LCD and case constants.

### Contrast gate

`scripts/soundings/contrast.mjs` loads `waves-palette.css` alone and reads roles by name. So **all
role definitions stay in that one file**, and the `pairs` list changes in the same commit as the
names. Add pairs for `signal`, `failure`, and `warning` on both `surface` and `stage`, and for
`line` on `stage`. Text needs 4.5:1; lines, indicators, and the focus ring need 3:1. The gate
already covers every combination of system, explicit, high contrast, and forced colours.

Add one unit test that fails on a raw colour outside the palette and the LCD constants.

## 8. Names

Only what a person can read is renamed, plus one command id. Internal names tied to capability
files, saved data, or wire formats stay.

| Rename                                         | Where                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Developer Tools, Inspector command → **Tools** | `application_commands.rs`: label "Tools"; `COMMAND_INSPECTOR` / `app.inspector` become `COMMAND_TOOLS` / `app.tools`, because the command now toggles the panel instead of selecting a tab. Its tests. Regenerate `application-commands.ts`; the native View menu and the shortcut list follow from it. |
|                                                | `waves-copy.ts`: `utilityRail`, `inspector`, `developerTools*`, `status.developerTools*`                                                                                                                                                                                                                |
|                                                | `developer-tools-bridge.ts:249` and `devtools.html`: window title "Waves Tools"                                                                                                                                                                                                                         |
| Inspector tab → **Events**                     | `waves-copy.ts` `inspector.*`; messages in `engine-debug-view-model.ts`; `engine-debug-file-save.ts`. `browser-application.ts:102` compares against the exact text "Inspector capture saved."; replace the comparison with a flag.                                                                      |
| Examples, Local → **Bundled**                  | `waves-copy.ts:76-109`, `:120`, `:270-275`; import and validation messages in `favorites/favorite-import-export.ts` and `favorite-model.ts`                                                                                                                                                             |
| Load, Go → **Go**                              | `waves-copy.ts:12`, `:79`                                                                                                                                                                                                                                                                               |
| Change route → **Edit address**                | `waves-copy.ts:221`, `:236`                                                                                                                                                                                                                                                                             |
| Return → **Dismiss**                           | `waves-copy.ts:223`, `:235`                                                                                                                                                                                                                                                                             |
| Select (key) → **OK**                          | `waves-copy.ts:23`, `:104`; text in `your-first-deck.wml`                                                                                                                                                                                                                                               |
| Welcome → **Coach**, **Help**                  | Slice 4, with the view itself                                                                                                                                                                                                                                                                           |

`SAFE_HOST_STATUS_MESSAGES` in `diagnostic-projection.ts` lists status text literally. Any reworded
message in it must change in both places, or the Tools status line falls back to generic text.

**Not renamed:** the window label `developer-tools` and its capability files, the
`waves://developer-tools/*` events, `EngineDebugInspector*` symbols, `RunMode` and the saved values
`local` and `local-example`, `showWelcomeOnLaunch`, and the favorites export format.

Docs to update as the names change: `browser/README.md`, `browser/ENGINE_DEBUG_INSPECTOR.md`,
`browser/frontend/design.md` (largely superseded; rewrite it in slice 2b), and
`SOUNDINGS_PALETTE.md`.

## 9. Tests

### Before any pixels move

About 25 test and tooling scripts find controls by id, and the rendered gate asserts behaviour this
design reverses. Two preparatory changes, at the start of slice 1, make the rest manageable:

1. **One driver for the web tests.** Add `browser/frontend/e2e/web/waves-page.mjs`, in the manner of
   the native `waves-driver.mjs`: `openExample`, `openAddress`, `openLibrary`, `openTools(tab)`,
   `readStatus`, `waitForLoaded`. Move `e2e/web/`, `scripts/*.mjs`, `scripts/soundings/capture.mjs`,
   `test-story.mjs`, and `measure-waves-baseline.mjs` onto it with no behaviour change. Later slices
   then edit one file.
2. **Run all the web tests.** Six files run in no CI job and no script: `favorites`,
   `first-run-keyboard`, `library-preferences`, `session-recovery`, `timeline-export`, and
   `tool-visibility-source`. They cover exactly what slices 2 to 5 rewrite. Add a `test:web` script
   and run it in the rendered-accessibility job.

### Story harness

`test-story.mjs` loads each example through the dropdown and the hidden run-mode select. Both go in
slice 2a. Extend the existing test-only bridge in `waves-story-observation.ts` with
`openExample(key)` and `openAddress(url)`, which call the controller, and read `activeExampleKey`
from the store. The user's own paths, suggestions and Library, get their own tests.

`browser-test-main.ts` dismisses Welcome by clicking a button. Replace that by seeding
`showWelcomeOnLaunch: false`, and replace `?welcome=1` with `?coach=1` in slice 4.

Keep these ids: `#viewport`, `#viewport-text-input`, `#btn-up`, `#btn-enter`, `#btn-down`,
`#btn-back`, `#btn-reload`, `#fetch-url`, `#btn-library`, `#btn-clear-intent`, `#status`, and
`#live-announcer`. The 44 Waves flows in 35 story files and the native driver depend on them.

The runner supports `activate-action` only for the host sample. In slice 3, add it for Waves by
pressing the control whose `data-action-id` matches, opening Options if needed. Then add Waves flows
to `wml-309-frame-affordances` and `wml-303-actions-softkeys`.

### Existing tests

| Tests                                                                                                                                       | Fate                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation-state.*`, `engine-timer-runtime`, `focused-control-edit`, `favorites/*`, `timeline*`, `diagnostic-projection`, `engine-debug-*` | Keep                                                                                                                                                                                |
| `browser-controller.*` (behavior, pan, select, timer, probe)                                                                                | Keep every case. Replace the hand-built DOM in `createRefs` with a store. Assertions on `#run-mode` and button text become assertions on state.                                     |
| `browser-presenter`                                                                                                                         | Toast, phase-bar, skeleton, and header cases move to `strip-state`, `trace-state`, and `stage-fit` tests, then go                                                                   |
| `shell-event-bindings`                                                                                                                      | Keep the text-input and Back cases; the rest move to `shell-actions`                                                                                                                |
| `browser-shell-template`, `host-view`, `welcome-help-control`, `route-indicator`, `handset-scale-control`, `library-preferences-controller` | Replaced by their region's tests. Carry over each behaviour listed in their titles, and say in the PR where each went.                                                              |
| `keyboard-reachability`, `accessibility-audit`, `navigation-announcement`                                                                   | Keep. The one-live-region rule stays: nothing in the strip, rail, or coach may add `aria-live` or `role="status"`.                                                                  |
| `application_state.rs`, `application_commands.rs`                                                                                           | Keep; extend                                                                                                                                                                        |
| Native Kannel driver                                                                                                                        | Selectors, Go and Stop detection, status, and failure readers change in `waves-driver.mjs` only. `authentication.mjs:34` waits for "Keyboard: down" as status; use the live region. |

### The rendered gate

These assertions in `check-rendered-accessibility.mjs` and `responsive-shell.mjs` contradict the
spec and must be inverted or removed on purpose, in the slice that changes the behaviour:

- Routine status is invisible, and the footer never changes on a routine navigation (slice 1).
- Recovery sits in a bar above the footer and ends the Tab order (slice 2b).
- `shellOrder` in `keyboard-focus.mjs` encodes the whole Tab sequence (every slice).

Keep the 200% zoom, 320 px reflow, focus-not-obscured, 24 px target, and axe checks as they are. At
440×320 the stage scrolls.

### Visual baselines

Today: 17 images at each of three sizes, Day only. Proposed:

| Size     | Theme                        | Scenes                                                     |
| -------- | ---------------------------- | ---------------------------------------------------------- |
| 1024×768 | Day                          | All                                                        |
| 1024×768 | Night                        | Bench, failure, Library, Preferences, Tools at Transport   |
| 1024×768 | Day and Night, high contrast | Bench                                                      |
| 880×640  | Day                          | Bench, failure with the rail overlaid, Tools open, Library |
| 375×780  | Day                          | Bench, failure, Library                                    |

The 375 px captures stay, but for three scenes, which is enough to show it is usable.

Add one check that does not depend on size: the painted rows of a fixed example at 1×, cropped to
the row area because slice 2b trims the blank part of the canvas, must not change in any slice. That separates "the host changed" from "the deck changed". Recording needs
Docker and the pinned image, and only images reviewed by the design lead are committed.

The fixture transport returns zero timings and no raw bytes
(`test-support/deterministic-fixture-fetch.ts`). Give it a fixed non-zero round trip and the raw
bytes, or the trace's main case is never drawn in a capture.

### New tests by area

| Area           | Unit                                                                                                                       | Rendered                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Address        | `resolveAddressEntry` for title, address, no match, each route; field text after a switch, a failure, and Escape           | Combobox keys; choose an example; enter an address                                   |
| Route and deck | Reload, Back, and keys for each chip and deck combination; captured link raised once                                       | Open over network; none offered for POST                                             |
| Trace          | Every event order; every code in the table; zero round trip on failure; thrown draw error; no number without a measurement | Loading, stopped, failed, loaded; words present for each state                       |
| Rail           | `railMode` table                                                                                                           | Auto-open at 880 px; closing restores; handset not covered                           |
| Strip          | Priority table; clear on load and card change                                                                              | Every level visible                                                                  |
| Fit            | Scale table over sizes and grids; no observer on the handset                                                               | Fits at both spec sizes; title row appears and refits; no resize-loop errors         |
| Handset        | `handsetControls` over the real frames of `wml-309` and `wml-303`, and a synthetic title                                   | Same outcome by pointer, softkey, and key for each `do` example; stale press ignored |
| Sheets         | Patch, failure, reset                                                                                                      | Focus in, trapped, returned; Escape order                                            |
| Launch         | `launchPlan` table                                                                                                         | Coach, recovery, start in                                                            |
| State file     | V1 to V2 for each size; V2 round trip; safe-key list covers every field                                                    | —                                                                                    |
| Tools          | Detached actions without DOM clicks                                                                                        | Detach, close, height saved                                                          |

jsdom has no `showModal`, so sheet unit tests need a small shim.

Each slice ends with: `test:coverage`, `typecheck`, `lint`, and `format:check` for the frontend;
`test:accessibility:rendered`; `test:web`; `pnpm test:story waves`; `contracts:check` and
`tauri:schemas:check`; `cargo test` in `browser/src-tauri`; `pnpm docs:check`. Run the native Kannel
lane after slices 2b, 3, and 5.

## 10. Slice boundaries

The order is right. Four pieces sit in the wrong slice, and one rename cannot finish in slice 1.

| The spec puts                                    | Problem                                                                                                                                     | Change                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Toast removal in slice 5                         | Slice 1 makes the strip show everything, so every toast would appear twice for four slices                                                  | To **slice 1**                                                        |
| Failure handling "fully in the trace" in slice 5 | The phase bar and the rail's Load section are two drawings of one state. The bar's loading half is already hidden. Slice 2 would ship both. | To **slice 2**                                                        |
| Address suggestions in slice 4                   | Slice 2 removes the example dropdown. Without suggestions, the address does nothing in Bundled.                                             | To **slice 2**, as a flat list. Groups and the sheet stay in slice 4. |
| The dock's move to the bottom in slice 5         | The old dock takes 384 px or more on the right, where slice 2 puts the rail. Together they leave about 300 px for the handset at 1024 px.   | Its **position** moves in slice 2. Its contents stay in slice 5.      |
| "The old names are gone" in slice 1              | The Welcome view exists until slice 4                                                                                                       | "Welcome" goes in slice 4                                             |

Removing the footer's scale and column controls also belongs to slice 2, with the strip readout. So
the existing Preferences view gains Fit and Columns then, and is replaced by the sheet in slice 4.

Slice 2 is too big for one review, so it lands in two parts. The owner sees real screens after 2b.

| Slice                     | Contents                                                                                                                                                                                                                                                                       | Done when                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **1. Foundations**        | Web-test driver and `test:web`. Roles and the alias flip; Theme select. Strip with priority; toasts gone. Renames except Welcome and Select. Status copy.                                                                                                                      | Every surface follows Night, Day, and high contrast, in both windows. No message is invisible or shown twice.          |
| **2a. Bar**               | Store, actions, `LoadedDeck` and route split. Bar, address with suggestions, favorite toggle, More menu. Window title. Commands and the detached window call actions, not controls. Context header, mode segment, dropdown, and Load removed. Help in More opens the old view. | Every deck can be opened from the bar. No run mode is held in the DOM. Native Kannel driver updated.                   |
| **2b. Stage and rail**    | Saved state version 2. Handset sized from the frame; Fit; first paint; default height. Rail with Load, failures, Card, and History. Phase bar and footer controls removed. Banner under the bar. Old dock placed at the bottom at a fixed 320 px.                              | The inventory's browser-view, loading, stopped, and failed states all appear in the new layout. Both Fit targets hold. |
| **3. Handset**            | Title, softkeys, keys, Options, Alt+Arrow. "OK". Waves `activate-action` stories.                                                                                                                                                                                              | As the spec, given L2.                                                                                                 |
| **4. Library and sheets** | Sheets; Library with groups; live-saving Preferences; Help; coach; launch plan and Start in.                                                                                                                                                                                   | As the spec.                                                                                                           |
| **5. Tools panel**        | Five tabs, panel menu, resize, detach. Overview gone. Aliases and old CSS deleted.                                                                                                                                                                                             | The old dock is gone with no lost function.                                                                            |

Dependencies: 2a needs 1's driver; 2b needs 2a's store; 3 and 4 need 2b and not each other; 5 needs
2b. Slices 3 and 4 could run in parallel.

**Example groups (slice 4):** add a required `group:` line to each deck's header comment, checked
against a closed set in `generate-example-manifest.mjs`. That is one line in each of 66 files and
one field in the generated type. Deriving groups from names or work-item ids does not work: 22
labels are ticket numbers such as "WML-301", and many of the rest do not name their subject.

## 11. Risks

Ranked by likelihood times cost.

1. **The gates hide a regression while they are being rewritten.** Most of the safety net is keyed
   to the old DOM. _Reduce:_ the driver first, with no behaviour change; the six idle test files in
   CI; the fixed-size canvas check; and a list in each PR of where every deleted test's behaviour
   went.
2. **Moving state out of the DOM breaks a navigation race.** The controller has 58 behaviour tests
   because these races were real. _Reduce:_ do it in slice 2a as its own commits, before the bar is
   redrawn. Leave `navigation-state.ts` alone apart from one hook. Run the native Kannel lane.
3. **The branch drifts from `main`.** `test/waves-bombadil-ui` has uncommitted frontend work in the
   same files, and the display and card-title tracks touch the frame. _Reduce:_ merge `main` at each
   slice boundary, and keep the frame's fields behind `cardTitle`, `handsetControls`, and the two
   grid properties.
4. **Fit loops or stutters in the real web views.** All sizing checks will run in Chromium.
   _Reduce:_ no handset observer, 0.05 steps, a resize-loop check in the gate, and a run on macOS and
   Linux before 2b closes.
5. **A saved-state mistake locks people out of saving.** A key missing from the safe list is silent.
   _Reduce:_ a test that every field of the default state survives `projectApplicationState`, and
   migration tests from real V1 files.
6. **Alt+Arrow is taken by a web view or a screen reader.** _Reduce:_ try it in both native web views
   and with VoiceOver at the start of slice 3. Changing it is one function.
7. **The detached window loses actions.** It works by clicking controls in the main window, which
   will no longer always exist. _Reduce:_ move it to actions in slice 2a with the command bridge, not
   in slice 5.
8. **Slice 1 looks wrong at Night.** Flipping aliases recolours 2,300 lines nobody designed for
   dark. _Reduce:_ Night captures of every old view for the design lead. Polish only what slice 2
   does not replace.

## 12. Decisions

| #   | Decision                                                      | Rejected                                                    | Why                                                                                               |
| --- | ------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Lit templates in light DOM, one render function per region    | Custom elements; string templates throughout; a framework   | Keeps ids, focus, and axe working. Declarative where regions change. No new dependency.           |
| 2   | One small store, slices changed only through pure functions   | State per controller; a state library                       | Nine pieces of state cross regions. A library adds nothing at this size.                          |
| 3   | Chip and loaded-deck route are separate values                | One `runMode`                                               | The spec lets them differ, and today's code misbehaves when they do                               |
| 4   | Trace fed by existing navigation hooks plus one               | Timing inside the state machine; a parser over the timeline | The hooks already carry everything except "drawn"                                                 |
| 5   | Layer-to-stage table on top of the existing code-to-layer one | New mapping from codes                                      | One source for attribution                                                                        |
| 6   | Display size in CSS from `--lcd-cols` and `--lcd-rows`        | Constants in TypeScript; measuring text in script           | The grid may change. CSS units already track the face.                                            |
| 7   | Fit measures the handset and never observes it                | Two resize observers; container queries                     | No feedback loop. Container queries cannot yield a unitless scale.                                |
| 8   | Fit in 0.05 steps                                             | Continuous; whole device pixels                             | Steady while resizing, readable in the strip. Whole-pixel rows differ by display density.         |
| 9   | Panel takes space and the stage scrolls                       | Panel overlaid on the stage                                 | Same look when short, and focus stays reachable                                                   |
| 10  | Right softkey runs the Back command                           | `activate-action` for `back` affordances                    | Keeps engine and host history in step                                                             |
| 11  | Alt+Left and Alt+Right for softkeys                           | Plain arrows; F1 and F2; brackets                           | Plain arrows and brackets collide with editing. F1 is Help on Linux, and F-keys need Fn on a Mac. |
| 12  | Native `<dialog>` for sheets                                  | A hand-written focus trap                                   | Already in use; the browser does the hard part                                                    |
| 13  | `handsetSize` as a closed enum                                | Keep the percent and add a flag                             | One field, no invalid combinations                                                                |
| 14  | One schema bump with all three fields                         | A bump per slice                                            | One migration to test and support                                                                 |
| 15  | Keep the saved-state file name                                | A new `-v2` file                                            | The older build's newer-version handling depends on seeing it. Two files would drift.             |
| 16  | Flip aliases, then replace CSS by region                      | Rewrite the CSS first                                       | Themes every surface in one small change                                                          |
| 17  | All roles in one palette file                                 | Roles beside each region                                    | The contrast gate loads one file                                                                  |
| 18  | Rename `app.inspector` to `app.tools`                         | Keep the id                                                 | Its behaviour changes too, and nothing saves it                                                   |
| 19  | `group:` in the example header                                | A map in TypeScript                                         | The deck's author knows. Required and checked means no example is missed.                         |
| 20  | Grow the window at first launch                               | A taller static default                                     | A fixed 960 px does not fit a small laptop                                                        |

## 13. Not verified

- Nothing was run in the native app. Sizes, Alt+Arrow, `<dialog>`, and the first-launch resize need
  checking in WKWebView and WebKitGTK.
- The rendered and visual gates were read, not run. They need Docker and take the pinned image.
- The Fit table is arithmetic from the sizes above, not a rendered measurement.
- Whether a screen reader echoes characters typed into the cleared hidden input (L6) was reasoned
  from the code, not tested.
- The pitch deck was not available, so no colour value was checked for contrast.
- The display spike and the card-title plan were not yet written. Their field and constant names may
  differ from the ones used here.
