# Waves bench UI design

Status: direction and owner decisions approved 2027-01-01; revised after the first architect review (see [Review changes](#review-changes)) and the architecture review (see [Answers to the architecture](#answers-to-the-architecture))
Code name: Bench. Branch: `feat/waves-bench-ui` (long-lived).
Date: 2027-01-01
Owner lane: `browser` (host interface). One optional addition in `engine-wasm`.
Audience: the architects who will plan the implementation.

Related:

- [Bench UI architecture](WAVES_BENCH_UI_ARCHITECTURE.md): how this design is built. It owns
  structure, sizes, and slice boundaries.
- [UI inventory](ui-inventory/README.md): what exists today, with 86 screenshots.
- [Waves desktop product and interaction design](WAVES_DESKTOP_PRODUCT_DESIGN.md): the standing
  product decision, "Authentic Core, Modern Console". This design carries it out; it does not
  reopen it.
- Pitch deck "Waves UI refactor proposal" (the owner has the link). Its mock-ups are schematic.
  Where the deck and this document differ, this document wins. Two known differences are listed
  under [Corrections to the deck](#corrections-to-the-deck).

## Intent

Rebuild the Waves host interface so that the handset is the centre of the window and the
application always shows what it is doing.

Why: Waves works, and its interface undersells it. The inventory found three problems.

1. The app is silent while it works. The footer draws text for errors only, a load in progress
   has no host-side surface, and a failure reports twice.
2. The product is a small part of its own window. The LCD is about 12% of a 1280×800 window, the
   three handset keys never change, and the stage is blank before the first deck.
3. The chrome is heavy, repeated, and half themed. The tools dock spends about 45% of its height
   on buttons and tabs, the examples are listed in two places, one tool has three names, and dark
   mode recolours the toolbar only.

The owner approved the direction on 2027-01-01.

## Goals

1. The handset is the largest thing on screen at every supported window size.
2. Every state the app can be in (starting, idle, loading, loaded, stopped, failed) is visible in
   one consistent place, outside the LCD.
3. Each thing has one home: one list of decks, one name per tool, one control per setting, one
   report per failure.
4. The handset shows the actions the current card defines, using what the engine already sends.
5. Two complete themes, Night and Day, each with a high-contrast variant, covering every surface.
6. Nothing a user can do today is lost, apart from the empty Services column.

## Non-goals

- Tabs or several browsing sessions at once.
- Device-specific profiles or skins. The handset stays a neutral Class C reference.
- A number keypad on the handset.
- History that persists across launches, session replay, or a services catalogue.
- Any change to engine semantics, transport behaviour, or gateway routing.
- A phone-sized layout as a product target. The 375 px story size only has to stay usable.

## Anti-goals

These would make the result a failure even if it looked right.

- Host status, help, or diagnostics inside the LCD's content area. The LCD is an emulation
  boundary. The handset's own Options list is the one thing that may cover it, as a separate
  layer that never alters the engine's frame.
- A second source of truth for WML behaviour in TypeScript. The host draws what the engine
  reports and sends typed input back.
- Decoration that makes layout or input depend on host timing.
- Losing keyboard reach, focus visibility, announcements, or contrast coverage along the way.
- One large rewrite that can only land all at once.

## Constraints

- Layer rules in `AGENTS.md` hold. Rendering and WML runtime stay in `engine-wasm`; WBXML stays
  in `transport-rust`; the browser layer owns host window and input wiring only.
- Native window: default 1024×768, minimum 880×640.
- Generated contract files are never edited by hand.
- Existing gates stay in force in every slice: unit tests, rendered accessibility tests,
  keyboard tests, contrast check, and visual baselines.
- All work lands on the long-lived branch `feat/waves-bench-ui`, cut from `main`. The branch
  `test/waves-bombadil-ui` has uncommitted frontend changes that are not on it; they arrive by
  merging `main` into this branch once that work lands.

## Approaches

Three directions were sketched and compared.

| Direction     | Idea                                                          | Why not chosen as-is                                                                              |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A. Instrument | A calm analyzer: handset beside an always-visible signal path | Chosen as the base. On its own the handset stayed modest in size.                                 |
| B. Handset    | The device fills the window; chrome almost gone; full keypad  | Tools end up hidden, and a keypad implies a specific device the reference profile does not model. |
| C. Toolkit    | Period desktop software with panes, menus, and a deck tree    | The handset becomes one small pane. The product design already turned this down.                  |

Chosen: **the bench**. It is A with B's priority on handset size, and without the keypad. The
owner picked it.

## The design

### Layout

```text
┌──────────────────────────────────────────────────────────────┐
│ Bar: Back · Reload/Stop · Address (route chip) · Library ·   │
│      Tools · More                                            │
├──────────────────────────────────────────────────────────────┤
│ Session recovery banner (only when offered)                  │
├───────────────────────────────────────────────┬──────────────┤
│                                               │ Trace rail   │
│                 Stage                         │  Load        │
│               (handset)                       │  Card        │
│                                               │  History     │
├───────────────────────────────────────────────┴──────────────┤
│ Tools panel (only when open): Transport · Runtime · Events · │
│ Timeline · Source                                            │
├──────────────────────────────────────────────────────────────┤
│ Status strip: state and message · profile and display        │
└──────────────────────────────────────────────────────────────┘
```

There is one main view: the bench. The Library, Preferences, and Help open over it and never
replace it. The deck stays visible behind them.

Sizing rules:

- The stage takes all space the other regions do not.
- The trace rail has a fixed width and can be collapsed to a narrow edge control. It starts open
  when the window is at least 1024 px wide and collapsed below that. The choice persists.
- A collapsed rail opens by itself, over the stage, whenever it has something that needs an
  answer: a failed load, a captured external link, or the coach. That does not change the saved
  choice, and closing it puts it back.
- The Tools panel docks at the bottom across the full width and has an adjustable height that
  persists. The handset never goes below its smallest scale to make room. When the window is too
  short for both, the stage scrolls, so the handset and its keys stay reachable.
- At the 880×640 minimum, the bar, the handset, and the status strip must all be fully visible
  with the rail collapsed and the panel closed.

### Bar

One row. Left to right:

| Control | Behaviour                                                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Back    | As today: engine card history first, then host deck history. It is never disabled, because WML requires Back to stay reachable. It is dimmed when there is nothing to go back to. |
| Reload  | Repeats the current request. While a load is pending and can be cancelled, this control becomes **Stop**.                                                                         |
| Address | A text field containing a route chip, described below.                                                                                                                            |
| Library | Opens the Library.                                                                                                                                                                |
| Tools   | Toggles the Tools panel. Shown pressed while open.                                                                                                                                |
| More    | Menu: Preferences, Help, Import favorites, Export favorites.                                                                                                                      |

Address field:

- The **route chip** at its left end reads `Bundled` or `Network`. It is today's Examples/Network
  mode, moved. It is a two-item menu for switching explicitly.
- The field shows the deck that is loaded: its address for a network deck, its title for a
  bundled example. Switching the chip does not change the deck on the handset. It empties the
  field and shows a prompt for the new route; the loaded deck is still named in the window title
  and the trace rail.
- Enter loads. While the text differs from the loaded location, a **Go** control appears at the
  right end of the field, so there is a pointer path as well as Enter.
- A favorite toggle sits at the right end. It does what Add Favorite does today.
- Focusing the field and typing filters the same list the Library shows, as suggestions under
  the field. Choosing a bundled example sets the route to Bundled. Entering an address sets it
  to Network.
- Run-mode semantics do not change. In Bundled mode an external link is still captured and not
  fetched. The trace rail reports the captured address and offers **Open over network**. That
  action exists for GET requests only. For a captured form post the rail shows the address
  without the action.
- Back behaves per route, as it does today. It does not cross from one route to the other.

The separate Load button, the mode segment, the example dropdown, and the context header are
removed. The native window title names what is loaded. WML has no deck title, so the name is
the example's title for a bundled deck, and for a network deck the current card's title when the
engine supplies one, otherwise the last part of the address.

### Stage and handset

The handset is centred on the stage. From top to bottom:

1. **Title bar.** One line naming the current card. It appears only when the engine's frame
   supplies a title, which it does not today. See [Engine touchpoints](#engine-touchpoints).
2. **Content area.** The engine frame, drawn as today. Nothing else is ever drawn here.
3. **Softkey row.** One line with a left label and a right label.
4. **Keys.** A left softkey, a navigation cluster (Up, OK, Down), and a right softkey.

The title bar and softkey row are part of the handset's display and are drawn by the host from
engine data. They sit outside the content area, so the engine's rows and hit regions are
unaffected.

Softkeys come from the frame's `affordances`. Each affordance carries a label, an enabled flag,
and a control association of `primary`, `task`, or `back`.

| Association | Where it appears                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primary`   | The OK key. Its label is shown in the centre of the softkey row only if it is not the default select action.                                                |
| `task`      | The left softkey. With one task, the softkey shows its label. With several, it shows **Options** and opens a list of them.                                  |
| `back`      | The right softkey. It takes its label from the engine and runs the same Back command as the bar, so engine card history and host deck history stay in step. |

Activating a `primary` or `task` affordance sends the engine an `activate-action` input with
the frame and action ids. The host never works out what a softkey means from rendered text.

The Options list is the handset's own menu. The host draws it as a layer over the handset
display. It lists the task labels in engine order, moves with Up and Down, activates with OK,
and closes with the right softkey, Escape, or any change of frame. Disabled affordances are
shown and cannot be activated.

Sizing: the handset uses the largest scale that fits the stage. This is the new **Fit** setting
and the default. Fit is not limited to today's fixed steps; it may use finer ones, between 0.75×
and 3×. A fixed size from 75% to 200% can still be chosen. When the stage shrinks, the handset
scales down to fit. Content never reflows because of host size; only the scale changes.

What Fit can deliver is bounded by the display. The engine's reference profile is 20 columns by
20 rows, so the handset is tall and its size is limited by window height, not width. The body
around the display is kept thin enough that:

- at the 880×640 minimum the handset fits at about 1.2×;
- at 1024×768 it fits at about 1.4×.

The display's height comes from the frame's row count and its width from the column count, with
a minimum width that starts at today's 320 px. Today's display is a fixed box with unused space
at the bottom; removing that is what lifts the default from 1.25× to about 1.4×. The minimum
width is revisited when the display spike reports.

On a first launch the window grows taller where the screen allows, which takes the handset to
about 1.9×. Going further needs a display with fewer rows. That is the display spike's question
and is out of scope here.

Startup: the handset is drawn at first paint with an empty, lit display. The status strip says
what is starting. The stage is never blank.

Input is unchanged: Up, Down, Enter, and Backspace on the keyboard; pointer clicks resolved by
engine hit regions; text and select editing through the existing engine edit flow. Each softkey
also gets a keyboard equivalent.

### Trace rail

A fixed-width column on the right with three sections.

**Load.** The last navigation, as five stages in order:

| Stage   | Covers today's phases         |
| ------- | ----------------------------- |
| Request | Preparing request, Connecting |
| Gateway | Gateway exchange              |
| Decode  | Decoding response             |
| Deck    | Loading deck                  |
| Card    | Preparing card                |

The rail never shows a number or a step that was not measured. What can be measured today:

- The fetch is one call into the transport. The host cannot see progress inside it. While it
  runs, Request, Gateway, and Decode are shown together as one span in progress.
- When it returns, the transport reports one round-trip time for the whole fetch, and a decode
  time only when it decoded WBXML. The rail shows the round trip across Request and Gateway, and
  the decode time on Decode when there is one. Textual WML reads as "no decoding needed".
- Deck and Card times are measured in the host.
- A bundled deck has no network stages. Request, Gateway, and Decode read as not applicable.

When loaded, a total and the payload size sit underneath. These stay until the next load.

When a load fails, the stage that failed is marked as failed. The transport's error code and
the engine's error category already say which stage that is, so this needs no new timing.
Below the stages: a one-line reason in plain words, a second line with the layer and category,
and the actions **Retry**, **Edit address**, **Details**, and **Dismiss**. Details opens Tools at
Transport. Edit address focuses and selects the address. The previous deck stays on the handset.
The warning about a form that may already have been submitted is kept, shown with Retry. A
stopped load reads as stopped, not failed.

Finer progress inside the fetch would need the transport to report it. That is out of scope
here and is noted as a possible follow-up.

This replaces the hidden phase bar, the red failure bar, and the failure toast.

**Card.** The current deck and card, the focused item, and the next timer, all of which the
runtime snapshot already reports. For a bundled example,
an **About this example** disclosure holds its description, goal, and testing criteria, which
today live in Tools under Overview.

**History.** The decks loaded this session, newest first, one entry per deck, from either route.
This is a new in-memory list; it is separate from the Back history and is not saved. Choosing
an entry opens it again as a normal load. A deck that came from a form post is listed and
cannot be reopened from here.

First run replaces the rail's content with the coach, described under
[First run and Help](#first-run-and-help).

### Status strip

One line along the bottom, always filled in.

- Left: the current state and the latest message. Messages the app sets today appear here, not
  only errors. Failures use the failure colour and an icon and always include words.
- Key echoes such as "Keyboard: down" are no longer status messages. They go to the Timeline
  only.
- An answer to the user's own action is always shown, whatever stands on the strip. An answer is
  what a key, a click, a menu command, or a shortcut comes to, and includes what is posted while that
  action runs, such as an alert from a script that it started or the result of the load it asked for.
- A message that nobody asked for is an event: a timer ran out, or a start-up or background check
  finished. An event is shown only if nothing more important stands. It replaces a message of the same
  or a lower importance.
- An answer that comes late counts as an event. It is late once something that the user did later has
  been answered. A later action that says nothing, such as Down, makes nothing late.
- When one action has two answers, such as a deck's alert and the news that the deck opened, the more
  important one stands.
- A message stays until the next navigation, until another message takes its place, or until D3
  under [Answers to the delivery plan](#answers-to-the-delivery-plan) takes it back.
- Right: a readout of profile, columns, and scale, for example `Class C · 20 cols · 2×`. It is
  a button that opens Preferences at Display.

There are no toasts. Confirmations such as "Timeline exported." are strip messages, and so
are script dialog outcomes and script errors, which are toasts today. The polite live region for
screen readers stays as it is.

### Library

A centred sheet over the bench. It is the only list of decks.

- A search field, focused on open, filtering everything below as you type.
- **Favorites**, with open and remove.
- **Recent**: this session's visited decks.
- **Examples**: all bundled decks, grouped by what they demonstrate (navigation, forms, timers,
  script, layout, and so on). Each row shows the title, and the description on the selected row.
- Footer: key hints on the left; **Import…** and **Export…** on the right.

Opening an item is the same load as today. Import, export, the quarantine rules, and the
matching-favorite dialog (Cancel, Replace, Keep Both) keep their behaviour and are restyled.

The Services column is removed until a published service exists.

### Tools panel

A bottom dock with one row of five tabs and the content directly under it.

| Tab       | Contents                                                                                           | From                                      |
| --------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Transport | Status, type, size, final address, timings; raw response                                           | Transport                                 |
| Runtime   | Card, focus, timer, base address; runtime snapshot; session state; Snapshot; Clear external intent | Runtime, plus Session State from Overview |
| Events    | Start, Stop, group, filter, refresh, export, counters, event stream, bounded snapshot              | Inspector                                 |
| Timeline  | Event log; Export; Clear                                                                           | Timeline                                  |
| Source    | Base address, raw WML, Load                                                                        | Source                                    |

- The Overview tab goes. Its summary is the trace rail; its document notes are in the rail's
  Card section; its Session State is in Runtime.
- Actions sit in the tab they act on. A small panel menu holds the two that belong to none:
  Health check and Re-render.
- **Detach** opens the same panel in its own window, as today. While detached, the dock is
  closed.
- The name is **Tools** everywhere: the bar, the native menu, and the shortcut reference. The
  Inspector tab is renamed **Events**.

### Preferences

A centred sheet. Changes save as they are made, with a brief confirmation in the sheet. There
is no Save button.

| Group     | Setting                                        | Notes                                                                                                                           |
| --------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Launch    | Start in                                       | Bundled or Network. Today this is saved and not applied at launch; it becomes applied.                                          |
| Launch    | On launch                                      | Open home, or offer to restore the last session.                                                                                |
| Launch    | Show the coach on launch                       | Today's welcome-on-launch preference. Finishing or dismissing the coach turns it off.                                           |
| Display   | Theme                                          | Match the system, Night, or Day. The setting is already stored and applied; only the control is new.                            |
| Display   | Handset size                                   | Fit the window, or a fixed size from 75% to 200%. Fit is new and the default. A saved 100% becomes Fit; other saved sizes stay. |
| Display   | Columns                                        | The viewport column count, marked as a diagnostic setting. Moved from the footer. Not saved; it resets each launch, as today.   |
| Display   | High contrast                                  | As today.                                                                                                                       |
| Display   | Reduce motion                                  | As today.                                                                                                                       |
| Data      | Offer to restore the last session              | As today.                                                                                                                       |
| Developer | Developer mode on next launch                  | As today.                                                                                                                       |
| Developer | Timeline retention                             | As today.                                                                                                                       |
| —         | Reset preferences; Reset all application data… | Reset all keeps its inline confirmation.                                                                                        |

Each setting has exactly one control, here. The footer's scale and column controls are removed.

Fit, the rail's open state, and the panel's height are new saved values, added in one versioned
change to the saved-state file. An older build that meets the newer file starts with defaults,
says so, and leaves the file untouched.

### First run and Help

What loads at launch, in order of precedence: a session recovery offer if there is one; then,
while the coach preference is on, the tutorial deck with the coach; otherwise whatever **Start
in** says.

First run: the bundled tutorial deck loads on the handset, and the trace rail's place is taken
by a coach with three steps: move and select, use a softkey, open the Library. It also offers
**Use a gateway**, which switches the route to Network and focuses the address. The coach
closes when the steps are done or when dismissed, and the rail then shows the trace. The
existing preference controls whether it appears on launch.

Help is a centred sheet, opened from More, the native Help menu, or its shortcut. It holds the
handset keys, the application shortcuts (generated from the command registry as today), the
offline note, and a control that reopens the coach.

The Welcome view is removed.

### Session recovery

The existing banner, its messages, and its two actions, placed directly under the bar and
restyled. Behaviour is unchanged.

### Look

- **Colour roles** are semantic tokens: stage, surface, line, text, muted text, signal, failure,
  warning. Two themes define them, Night and Day, each with a high-contrast variant. Forced
  colours are respected as today.
- **One signal colour** marks action, selection, and progress. The failure colour means failure
  and nothing else.
- Starting values are in the deck. They have not been through the contrast check and may move.
- **Type.** System UI for chrome and system monospace for readouts. The LCD's face and colours
  are unchanged, because the engine measures that text.
- **Geometry.** A 4 px grid and 8 px corners.
- **Motion.** Under 200 ms, on transform and opacity only, and off with Reduce motion.
- The default theme follows the system.

### Names

| Today                                | From now on                         |
| ------------------------------------ | ----------------------------------- |
| Developer Tools, Inspector (command) | Tools                               |
| Inspector (tab)                      | Events                              |
| Examples, Local                      | Bundled                             |
| Load, Go                             | Go                                  |
| Change route                         | Edit address                        |
| Return                               | Dismiss                             |
| Welcome                              | Coach (first run), Help (reference) |

### Accessibility

The existing targets stay: WCAG 2.2 AA for the chrome, complete keyboard operation, visible and
unobscured focus, live announcements for navigation and failure, reduced motion, and 24 px
minimum targets.

Added by this design:

- Sheets are modal: focus moves in on open, stays in, returns to the opener on close, and
  Escape closes.
- Each softkey is a button whose name is the affordance label.
- A stage's state in the trace is always given in words as well as colour.
- Focus order follows the layout: bar, handset, trace rail, Tools panel, status strip.
- After any command, the keyboard focus is on a visible control, never on the page's body. If the command
  hides the control that had it, the focus goes to the command's own button. Remove passes it to the
  favorite that takes the removed one's place, or else to the one before it, or else to the control that
  adds one. Not Now and a Retry that works pass it to the handset's display. At a launch the Welcome view
  hides the display. Then Not Now and Reopen pass it to the Help button. If a load fails and nothing else
  has the focus, Retry gets it. A click on plain text is not a command, and Tab leaves the page after the
  last control.
- A command that leads somewhere, such as Library, Edit address, or Details, puts the focus there.
  Otherwise the app moves the focus only to save it, never to take it: a focus on a visible control stays.
  There is one exception: a page that the user opens on the Network route, by address or by favorite, puts
  the focus on the display once it has loaded, because the keys are for the deck then. Reload on that
  route does the same, which is unchanged in slice 1. A bundled deck opened from the Library leaves the
  focus on the Library button.
- Once the user has pressed a key or the pointer, nothing that they asked for before moves the focus
  again, whatever control it is on. That goes for a load that ends, too.
- All of this holds in WebKit, where on macOS a click of the pointer does not focus a button: the focus
  goes back to where it was.

## Where everything goes

| Today                                    | In this design                                |
| ---------------------------------------- | --------------------------------------------- |
| Toolbar                                  | Bar                                           |
| Examples/Network switch                  | Route chip in the address                     |
| Example dropdown; Library examples list  | Library                                       |
| Context header                           | Native window title; handset title bar        |
| Handset with Up, Select, Down            | Handset with title bar, softkey row, and keys |
| Welcome view                             | Coach and Help sheet                          |
| Library view                             | Library sheet                                 |
| Preferences view                         | Preferences sheet                             |
| Developer Tools dock, six tabs           | Trace rail and Tools panel with five tabs     |
| Detached Developer Tools window          | Detached Tools window                         |
| Navigation phase bar; failure bar; toast | Trace rail, Load section                      |
| Footer status                            | Status strip                                  |
| Footer scale and column controls         | Preferences, Display                          |
| Session recovery banner                  | Same, under the bar                           |
| Services column                          | Removed                                       |

## Engine touchpoints

1. **Softkeys.** The presentation frame already carries `affordances` with `actionId`, `label`,
   `enabled`, `source`, and `control`, plus `backAvailable`, and the engine accepts
   `activate-action`. No production frontend code reads `affordances` today. No engine change is
   needed.
2. **Load timings.** The transport response has a timing field, but only part of it is filled
   in: the round trip is the whole fetch, encode is always zero, and decode is set only when
   WBXML was decoded. The trace rail is designed around that. Deck and card timings are measured
   in the host.
3. **Card title.** The engine does not know a card's title at all today: it is not parsed, not
   kept on the card, and not in the frame. Putting it on the handset is engine work across the
   parser, the runtime, and the frame contract. It is a separate engine work item and nothing in
   this design waits for it. The title bar appears when the frame supplies a title and is absent
   until then. The plan for that work is [BENCH_ENGINE_CARD_TITLE_PLAN.md](BENCH_ENGINE_CARD_TITLE_PLAN.md).
4. **Example groups.** The examples manifest has no category field. Grouping needs either one
   added field in the manifest or a mapping derived from existing fields.
5. **Nothing else.** The trace rail uses only what the runtime snapshot and the frame already
   report. It does not show a link count, because the contract has none.

## Delivery

Six slices. Each lands on its own with its tests and re-recorded baselines. The architecture
revised the boundaries first proposed here; its section 10 is the authority and gives the
reasons.

| Slice                 | Contents                                                                                                                                                                                                                           | Done when                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundations        | A shared driver for the web tests. Theme roles on every existing surface; Theme control. Status strip with message priority; toasts removed. Names changed, except Welcome and Select. Status copy reviewed.                       | Every surface follows Night, Day, and high contrast in both windows. No message is invisible or shown twice.                                                    |
| 2a. Bar               | State moved out of the page into one store; route and loaded deck separated. Bar, address with flat suggestions, favorite toggle, More menu. Old header, mode segment, dropdown, and Load removed.                                 | Every deck can be opened from the bar.                                                                                                                          |
| 2b. Stage and rail    | Saved-state change. Handset sized from the frame; Fit; startup state. Trace rail with Load, failures, Card, and History. Phase bar and footer controls removed. Banner under the bar. Old tools dock moved to the bottom as it is. | The inventory's browser-view, loading, stopped, and failed states all appear in the new layout. Both Fit targets hold.                                          |
| 3. Handset            | Softkey row and keys from engine affordances. Options list. Title bar. "OK".                                                                                                                                                       | Every example with `do` actions shows its labels, and pointer, softkey, and keyboard activation of the same action end in the same card, focus, and navigation. |
| 4. Library and sheets | Library sheet with groups. Preferences and Help sheets. Coach. Launch order and Start in.                                                                                                                                          | The Library, Preferences, and Welcome views are gone with no lost function.                                                                                     |
| 5. Tools panel        | Five tabs, panel menu, resize, detach. Old styles deleted.                                                                                                                                                                         | The old dock is gone with no lost function.                                                                                                                     |

The owner sees real screens after slice 2b. Slices 3 and 4 do not depend on each other.

## Left to the architects

- Component and module structure, and how far to move from string templates to components.
- The state model for the route chip, the rail, the panel, and the sheets.
- How tokens are organised and how the existing palette and stylesheets migrate.
- Rail width, bar and strip heights, panel default height, and sheet widths, within the sizing
  rules above.
- The keyboard equivalents for the two softkeys, chosen so they do not collide with text entry.
- How example groups are derived.
- The order of work inside each slice, and how each slice stays shippable.
- The baseline strategy, including whether the 375 px captures stay.
- Anything in the current code that makes a slice boundary above wrong. Say so and propose a
  better one.

## Owner decisions

Made on 2027-01-01.

1. The bench is the direction.
2. The engine frame may gain a card title. The review found the engine does not parse card
   titles today; the owner confirmed the work with that scope (decision 7). (Engine touchpoint 3.)
3. The work lives on one long-lived feature branch, `feat/waves-bench-ui`.
4. The owner approves this spec and the implementation plan. Design calls and reviews in
   between are the design lead's.

Made later on 2027-01-01, after the architecture, the plans, and the two engine tracks reported:

5. The [delivery plan](BENCH_DELIVERY_PLAN.md) and the [slice 1 plan](BENCH_SLICE_1_PLAN.md) are
   approved.
6. Waves opens on a shorter display of 20 columns by 6 rows. The 20 by 20 display stays in the
   engine as the test reference and stays selectable in Preferences. See the
   [display spike](BENCH_DISPLAY_PROFILE_SPIKE.md).
7. The card-title engine work is built from [its plan](BENCH_ENGINE_CARD_TITLE_PLAN.md).
8. The Bench branch is pushed, and each slice lands as a draft pull request into it. The owner
   merges.

## Answers to the architecture

The architecture raised eleven questions for the design lead. Answered 2027-01-01.

| #   | Question                                                                                               | Answer                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | When the route chip and the loaded deck disagree, which governs?                                       | The loaded deck's own route governs Back, Reload, and keys. The chip governs what Enter in the address does and whether an external link is fetched or captured.                                                                                |
| L2  | A softkey can submit a form that OK refuses, because the engine checks the field on the key path only. | This is an engine defect. It gets its own small engine work item and lands before slice 3 closes. The host does not work around it.                                                                                                             |
| L3  | A card can have several `back` actions.                                                                | The first goes on the right softkey. The others join the tasks on the left.                                                                                                                                                                     |
| L4  | 30 of the 42 example `do` elements have no label, so the engine sends the raw type.                    | When the label equals the type, the handset shows a short word for the type: accept "OK", prev "Back", help "Help", reset "Reset", options "Options", delete "Delete". Anything else is shown as sent.                                          |
| L5  | The tutorial deck has no softkey action and says "Select".                                             | It gains one labelled action on its second card and its wording changes to "OK". The design lead writes that copy before slice 4.                                                                                                               |
| L6  | Dropping key echoes from status also silences them for screen readers.                                 | They leave the strip and keep being announced.                                                                                                                                                                                                  |
| L7  | The display has permanent blank space.                                                                 | Height comes from the row count now. Width comes from the column count with a minimum of today's 320 px, revisited after the display spike.                                                                                                     |
| L8  | Launch, in the cases left open.                                                                        | "Start in: Bundled" opens Basic Navigation. "Start in: Network" opens no deck, with a lit empty display and the address ready. While a recovery offer shows, the coach waits for the next launch. Build-time start settings override all of it. |
| L9  | An `http://` address uses no gateway.                                                                  | The Gateway stage reads "not used", the round trip sits on Request, and a server error marks Request as failed.                                                                                                                                 |
| L10 | Colour values.                                                                                         | See [Starting colours](#starting-colours).                                                                                                                                                                                                      |
| L11 | Slice boundaries change.                                                                               | Accepted. See [Delivery](#delivery).                                                                                                                                                                                                            |

The architecture's table of fourteen smaller gaps is accepted with its defaults. Two of them
need the design lead: the wording of status messages nobody has seen until now, which the design
lead reviews in slice 1; and a rail that opens by itself at 880 px, where the handset moves left
at the same size.

Build decisions the design accepts as made: softkeys on Alt+Left and Alt+Right, subject to a
check in the native app; native dialogs for sheets; and a stage that scrolls, not a panel that
covers it.

### Starting colours

Starting values for the roles. Where a pair fails the contrast gate, keep the hue and move the
lightness. The line colours have already moved for that reason (D6).

| Role            | Night     | Day       |
| --------------- | --------- | --------- |
| Stage           | `#14191B` | `#ECEAE3` |
| Surface         | `#1E2528` | `#F7F5EE` |
| Line            | `#333E42` | `#C8C3B5` |
| Text            | `#E2E8E6` | `#1B2524` |
| Muted text      | `#8C9C99` | `#5D6B68` |
| Signal          | `#5FD4C4` | `#0E7C72` |
| Text on signal  | `#0B1213` | `#FBFAF6` |
| Failure         | `#FF9B85` | `#B5402F` |
| Failure surface | `#3A2420` | `#F8E1DC` |
| Warning         | `#F2C265` | `#8A5A1E` |
| Focus ring      | `#5FD4C4` | `#0E7C72` |

High contrast keeps today's approach: black and white in the chosen polarity. The LCD keeps its
colours in every theme.

## Answers to the delivery plan

The [delivery plan](BENCH_DELIVERY_PLAN.md) raised six questions about slice 1. Answered
2027-01-01. All six recommendations are accepted.

| #   | Question                                                                                      | Answer                                                                                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Until slice 2b a failed load would show in the failure bar and the strip.                     | While the bar shows the message, the strip says only "Failed". The rule goes when the bar goes.                                                                                                                                                        |
| D2  | The docked tools status line, the recovery banner, and "Preferences saved." repeat the strip. | Drop the docked line; keep it in the separate Tools window. The banner stays where it is and is announced without going to the strip. "Preferences saved." goes to the strip and nowhere else (amended 2027-01-02, below).                                                                                   |
| D3  | The strip can keep an error that is no longer true.                                           | Running a command again clears the error it left. A rejected character's error clears when the field is next edited.                                                                                                                                   |
| D4  | Removing toasts loses the advice to check that Kannel is running.                             | The advice joins the failure message. The design lead words it with the rest of the status copy.                                                                                                                                                       |
| D5  | Slice 1 breaks the native test driver.                                                        | Update it in slice 1 and run the native lane once before slice 1 closes. The owner starts that run.                                                                                                                                                    |
| D6  | Both starting line colours fail the 3:1 contrast check.                                       | Slice 1 uses Night `#5D7178` and Day `#90866B`. Slice 2a then splits the role: a quiet line for dividers and a stronger one for the edges of fields and buttons. Day's lines look heavy in the slice 1 previews, so the split is wanted, not optional. |

## Answers to the engine plans

The engine lane's plans raised questions. Answered 2027-01-01. Every assumed answer in
[the softkey check plan](BENCH_ENGINE_SOFTKEY_CHECK_PLAN.md) and
[the display plan](BENCH_ENGINE_DISPLAY_PLAN.md) is accepted. The ones that touch the design:

| Question | Answer |
| --- | --- |
| What does OK do when the focused item is off the screen? | It scrolls the item into view and does not activate it. A second OK activates it. |
| Does Up or Down move one row at a time? | Yes. Focus keeps wrapping, after the card's end. |
| Five 44 px handset keys need 252 px, more than the short display's 220 px floor. | The keys are 36 px at 1×. The handset is drawn at about 2× or more on the short display, and 36 px stays above the 24 px minimum even at 0.75×. |
| Does choosing a display reset Columns? | No. |
| How tall is the empty handset before saved state loads? | Six rows, the default display. |
| What is the saved name of the short display? | `phone-height`. The words a user sees in Preferences are the design lead's and come with the host work. |
| Should an empty refusal carry its own failure code? | Yes, as a separate small engine ticket before the short display ships. It is item 5 in the delivery plan's engine lane. |

## Review changes

The first architect review, on 2027-01-01, checked this document against the code. These
statements were wrong and are now corrected above.

| The document said                                            | The code says                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Back is disabled when there is no history                    | Back is deliberately never disabled                                              |
| The transport reports encode, round-trip, and decode timings | Only the round trip is always real; encode is zero; decode is set for WBXML only |
| Scale steps run from 0.75 to 3                               | Only the footer offers 3×; saved sizes are 75% to 200%                           |
| "Start in" is today's default run mode                       | The setting is saved and not applied at launch                                   |
| Theme choice is new                                          | The setting is stored and applied; only the control is missing                   |
| The card title needs one added field                         | The engine does not parse or keep card titles                                    |
| The card title is the only change outside the browser layer  | A link count was also not in the contract; it has been dropped                   |
| Pointer, softkey, and keyboard give the same engine trace    | The outcome matches; the logged input entry differs                              |

The review also raised design questions. Their answers are now in the sections above: what a
collapsed rail does on failure; Back and the right softkey; what the trace shows when a stage is
not measured; what Fit can deliver; what the route chip changes; what a History entry is; launch
precedence; form posts and **Open over network**; what is saved; the Options list; and which
strip messages persist.

Amended 2027-01-02 by the design lead after the slice 1 QA pass: an answer to the user's own action is
always shown; only events are held back by a more important message. Reason: with a message standing,
the old rule left the answers to OK on a captured link, Back with no history, Reset, and Edit address
visible nowhere. The rule is in [Status strip](#status-strip). D1 follows it: beside "Failed", the strip
shows the latest answer since the failure, if there has been one. Two rulings followed the same day,
after the review of that change. When one action produces two answers, the more important of the two
stands. And a result is late only when a later action of the user's has already posted something, not
when one has merely begun, so an answer is shown if no later action has been answered yet. The rule for the
keyboard focus in [Accessibility](#accessibility) dates from the same day and the same QA pass.

Amended 2027-01-02 by the design lead after the whole-branch review of slice 1: "Preferences saved." goes to the
strip, as the answer to Reset Preferences does, and the line beside the Save button is gone. D2 had kept it there.
Reason: after Enter in a Preferences field the line was below the fold at 1024×768 and 880×640, and it still stood
there when a later save had failed.
The rule for the keyboard focus in [Accessibility](#accessibility) was written more widely than it can hold. It now
says "after any command" and names what it leaves out.

## Corrections to the deck

- The deck says the handset scales in whole multiples. The rule is the largest scale that fits.
- The deck's "about 12%" is the display's share of a 1280×800 window today. At the default
  1024×768 it is about 16%, and this design takes it to about 25%, not to most of the window.
- The deck shows a time against every stage of a load. Only some stages are measured.
- The deck says softkey labels and load timings need no new plumbing. True for softkeys; only
  partly true for timings.
- The deck says the two developer settings move into the Tools panel's menu. They stay in
  Preferences, so that every setting has one home.
