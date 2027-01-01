# Waves browser UI inventory

Status: audit snapshot, input to the UI redesign. Descriptive only; it records what exists, not
what should exist.

Captured: 2027-01-01 from branch `test/waves-bombadil-ui` at `f56c257af` **plus that branch's
uncommitted working-tree changes**. Screenshots are in [screenshots/](screenshots/); each
filename below is a PNG there. [capture.mjs](capture.mjs) regenerates them.

## Method and limits

- Surface: the browser story harness (`browser/frontend/browser-story.html`), which runs the real
  frontend and the real WASM engine against an in-page test host with deterministic fixtures.
- Renderer: local Playwright Chromium, 1280×800, DPR 1, OS light, reduced motion. Extra passes at
  880×640 (the native minimum window), 375×780, and OS dark.
- Regenerate: `node docs/waves/ui-inventory/capture.mjs browser/frontend docs/waves/ui-inventory/screenshots`
  (`ONLY='<regex>'` limits it to matching scene groups such as `D-library`).

Not captured, because they only exist in the native Tauri app. They are listed in
[Native-only surfaces](#native-only-surfaces) from the source:

- native menu bar and window frame
- native open/save file dialogs
- the detached Developer Tools window attached to a live session
- the real WAP gateway preflight and its failure toast

## Structure

```text
Waves window (default 1024×768, minimum 880×640)
├── Toolbar
│   ├── Brand
│   ├── Back · Reload
│   ├── Omnibox: example picker (Examples mode) | address field (Network mode)
│   ├── Load / Stop
│   ├── Mode segment: Examples | Network
│   ├── Library · Preferences
│   └── Developer Tools toggle
├── Context header: current view or deck title · Help toggle · "Class C"
├── Stage — exactly one main view at a time
│   ├── Browser view: handset (LCD canvas + Up / Select / Down)
│   ├── Welcome / Help
│   ├── Library
│   └── Preferences
├── Developer Tools dock (right column; independent of the main view,
│   hidden while Library or Preferences is open)
│   └── Overview · Transport · Runtime · Inspector · Timeline · Source
├── Session recovery banner (conditional)
├── Footer
│   ├── Navigation failure bar (conditional)
│   ├── Status text
│   └── Viewport Cols · Display Scale
└── Toast (bottom right, transient)
```

The one-view-at-a-time rule is implemented in `browser/frontend/src/app/host-view.ts`. Mode
(Examples/Network) and the Developer Tools dock are not views and never change which view is
current.

## Flow map

```mermaid
flowchart TD
  launch([Launch]) --> boot[Boot: shell paints, engine loads]
  boot -->|unclean exit recorded| recovery[Session recovery banner]
  boot -->|welcome on launch| welcome[Welcome / Help]
  boot -->|welcome off| browser[Browser view]
  recovery -->|Restore GET| browser
  recovery -->|Not Now| browser

  welcome -->|Take the Tour| browser
  welcome -->|Try Local Examples| browser
  welcome -->|Connect to a WAP Server| browser
  browser -->|Help toggle| welcome

  browser -->|Library| library[Library]
  browser -->|Preferences| prefs[Preferences]
  library -->|Open example or favorite · Close · Esc| browser
  prefs -->|Close · Esc| browser
  library <--> prefs
  library -->|Import with a matching favorite| conflict[Matching favorite dialog]
  conflict -->|Cancel · Replace · Keep Both| library
  prefs -->|Reset All Application Data| confirm[Reset confirmation]
  confirm -->|Confirm · Cancel| prefs

  browser -->|Developer Tools toggle| dock[Developer Tools dock]
  dock -->|Open in Window| window[Detached Developer Tools window]
  dock -->|Close · Esc| browser

  browser -->|Load in Network mode| loading[Loading: Stop button, LCD hint]
  loading -->|success| browser
  loading -->|Stop| browser
  loading -->|failure| failed[Failure bar + toast]
  failed -->|Retry| loading
  failed -->|Change route| browser
  failed -->|Details| dock
  failed -->|Return| browser
```

Any control that loads a deck or picks a mode (Load, Back, Reload, mode segment, Enter in the
address field, Retry, Return, Load Raw WML) also forces the Browser view, closing Welcome,
Library, or Preferences.

## Inventory

### 1. Toolbar

Always visible. Source: `shell/navigation-toolbar-template.ts`.

| Control | Behaviour | States |
| --- | --- | --- |
| Brand mark + "Waves" | Static | Wordmark hides at narrow widths |
| Back | Engine card history first, then host deck history | With history; no history (no visible change) |
| Reload | Repeats the current request | — |
| Example picker | Native select of all bundled decks (66). Examples mode only | — |
| Address field | Text input with a datalist of suggested addresses. Network mode only | Empty, filled, focused and selected |
| Load | Loads the picked example or fetches the address | Becomes **Stop** while a network load is pending |
| Examples / Network | Two-segment mode switch | One pressed |
| Library | Opens the Library view | Pressed while open |
| Preferences | Opens the Preferences view | Pressed while open |
| Developer Tools | Toggles the dock | Pressed while open |

Screenshots: `b01-viewport-examples-basic` (Examples mode), `c01-network-idle` (Network mode),
`c08-network-loading` (Stop), `h10-min-viewport` (880 wide: icon-only Back/Reload, truncated
picker), `h10-narrow-viewport` (375 wide: toolbar wraps to four rows).

### 2. Context header

A strip under the toolbar: a large title, a **Help** toggle, and a static "Class C" label. The
title is the deck title in the Browser view, otherwise "Welcome", "Library", or "Preferences".
Before the first deck it reads "Deck View" (`a00-boot-skeleton`).

### 3. Browser view (handset)

Source: `shell/handset-stage-template.ts`, `canvas-viewport-renderer.ts`.

A dark handset case centred on the stage, containing the LCD (a canvas drawn from engine frames)
and three fixed buttons: **Up**, **Select**, **Down**. Keyboard Up/Down/Enter do the same when the
LCD has focus; pointer clicks on links resolve through engine hit regions.

| State | Screenshot |
| --- | --- |
| Boot, before first render: stage is empty, no handset | `a00-boot-skeleton` |
| Deck loaded, first link focused (inverse video) | `b01-viewport-examples-basic` |
| Focus moved to second link | `b02-viewport-focus-moved` |
| Next card after Select | `b03-viewport-next-card` |
| Back to previous card | `b04-viewport-back` |
| Back with no history | `b05-back-no-history` |
| Display scale raised (1.25×) | `b06-handset-scale-larger` |
| 12 columns at 0.75× | `b07-viewport-cols-12` |
| Invalid column count (0) | `b08-viewport-cols-invalid` |
| Select control focused / being edited | `b11-example-forms-select`, `b12-select-edit-open` |
| Text input focused / draft typed / committed | `b13-example-forms-text`, `b14-text-edit-open`, `b15-text-edit-committed` |
| WMLScript dialog deck, before and after activation | `b22-example-script-dialog`, `b22b-script-dialog-after-select` |
| External link in Examples mode (captured, not fetched) | `b23-example-external-intent`, `b23b-external-intent-captured` |

Content variety, all in the same chrome: `b10-example-your-first-deck`,
`b16-example-actions-softkeys`, `b17-example-frame-affordances`, `b18-example-table`,
`b19-example-wrap-stress`, `b20-example-long-scroll`, `b21-example-nowrap-pan`,
`b24-example-missing-fragment`, `b25-example-parser-robustness`, `b26-example-error-recovery`,
`b27-example-input-title`.

WMLScript `alert`, `confirm`, and `prompt` have no dialog UI. Waves answers deterministically and
reports the outcome as status text only.

### 4. Welcome / Help

Source: `shell/welcome-help-template.ts`, `welcome-help-control.ts`. Shown on launch unless
turned off; reopened any time with the Help toggle or the Waves Help command.

Contents, top to bottom: mark, "Browse a WAP deck", two intro paragraphs, three actions, a
"Show this welcome screen on launch" checkbox, Controls, Application shortcuts, Troubleshooting.

| Action | Result | Screenshot |
| --- | --- | --- |
| Take the Tour | Examples mode, loads "Your First Deck", focuses the LCD | `a03-tour-your-first-deck` |
| Try Local Examples | Examples mode, focuses the example picker | — |
| Connect to a WAP Server | Network mode, focuses the address field | `a04-welcome-connect-network` |

Screenshots: `a01-welcome-first-run`, `a02-welcome-shortcuts-scrolled`,
`a00a-boot-welcome-pending` (Welcome over a still-loading engine), `h14-min-welcome`,
`h14-narrow-welcome`, `h05-dark-welcome`.

### 5. Network navigation states

Source: `navigation-state.ts`, `browser-presenter.ts`, `shell/navigation-phase-bar-template.ts`.

| State | What appears | Screenshot |
| --- | --- | --- |
| Idle | Address field, Load | `c01-network-idle` |
| Empty address | Red "Error: URL is required" in the footer | `c02-network-empty-url` |
| Loading | Load becomes Stop; "Loading next page…" drawn at the bottom of the LCD; previous deck stays visible | `c08-network-loading` |
| Stopped | Stop returns to Load; previous deck retained | `c09-network-stopped` |
| Loaded | New deck; header shows the deck title or file name | `c03-network-loaded` |
| Failed | Red bar above the footer: "Navigation failed", request id, `layer · category`, message, and Retry / Change route / Details / Return; previous deck retained | `c04-network-error-recovery` |
| Failed → Details | Opens the Developer Tools dock | `c05-network-error-details` |
| Failed → Change route | Focuses and selects the address | `c06-network-error-change-route` |
| Failed → Return | Bar closes; the same message reappears as a toast, bottom right | `c07-network-error-returned` |

Defined lifecycle phases (copy exists for each): Preparing request, Connecting, Gateway exchange,
Decoding response, Loading deck, Preparing card.

### 6. Library

Source: `shell/application-surfaces-template.ts`, `library-preferences-controller.ts`. Opened from
the toolbar, ⇧⌘B, or the native menu. Replaces the stage.

- Header: "Browse" eyebrow, title, description, **Close Library**.
- Actions: **Add Current Favorite**, **Import Favorites…**, **Export Favorites…**.
- Three columns: **Bundled Examples** (title, description, Open for each of 66 decks),
  **Favorites** (Open / Remove per item, count summary), **Services** (explanatory text and a
  permanently disabled "No published services available" button).

| State | Screenshot |
| --- | --- |
| No favorites | `d01-library-empty`, `d02-library-services` |
| Favorite added | `d03-library-favorite-added` |
| Favorites imported | `d04-library-imported` |
| Import matches an existing favorite: modal with Cancel / Replace / Keep Both | `d05-library-import-conflict` |
| After export | `d06-library-export` |
| Open an example: returns to the Browser view with that deck | `d07-library-open-example` |
| 880 / 375 wide, OS dark | `h12-min-library`, `h12-narrow-library`, `h03-dark-library` |

### 7. Preferences

Same source as Library. Opened from the toolbar, ⌘, or the native menu. Replaces the stage.

| Group | Controls |
| --- | --- |
| Basic | Default run mode (Examples / Network); Launch behavior (Open Home / Offer safe session restore); Handset display scale (75–200%) |
| Accessibility | Use high contrast host chrome; Reduce host motion |
| Safety | Allow safe session restore |
| Developer | Enable developer mode on a future launch; Timeline retention (25–2000) |
| Actions | **Save Preferences**, **Reset Preferences**, **Reset All Application Data…** |

| State | Screenshot |
| --- | --- |
| Default | `e01-preferences`, `e02-preferences-lower` |
| Saved ("Preferences saved." beside the buttons), high contrast on | `e03-preferences-saved-high-contrast` |
| Browser view with high contrast | `e04-viewport-high-contrast` |
| Reset-all confirmation (inline panel: Confirm Reset All / Cancel) | `e05-preferences-reset-confirmation` |
| After reset | `e06-preferences-after-reset` |
| 880 / 375 wide, OS dark | `h13-min-preferences`, `h13-narrow-preferences`, `h04-dark-preferences` |

### 8. Developer Tools dock

Source: `shell/developer-drawer-template.ts`, `components/engine-debug-inspector.ts`. Toggled from
the toolbar, ⌥⌘I, the native menu, or Details on a failed navigation. A right-hand column beside
the handset; a full-width sheet below the 880 minimum.

Fixed header on every tab: a "Close Developer Tools" row, title with the current deck URL, four
actions (**Health**, **Render**, **Snapshot**, **Open in Window**), a Status line, and six tabs
in a 3×2 grid.

| Tab | Contents | Screenshot |
| --- | --- | --- |
| Overview | Mode, Navigation, Active Card, Events; collapsible Document (fixture coverage, description, goal, testing criteria); collapsible Session State | `f01-devtools-overview`, `f02-devtools-overview-expanded` |
| Transport | Status, Content Type, Final Address, Elapsed; raw Transport Response | `f03-devtools-transport` |
| Runtime | Active Card, Focused Link, Next Timer, Base URL; Runtime Snapshot JSON; Clear External Intent | `f04-devtools-runtime` |
| Inspector | Start / Stop; Host policy and Session; Event group select, filter field; Refresh Snapshot, Export Capture; capacity counters; Event stream; Bounded snapshot | `f05-devtools-inspector`, `f06-devtools-inspector-start` |
| Timeline | Export Timeline (disabled until the log has both action and state events), Clear Timeline; event log JSON | `f07-devtools-timeline` |
| Source | Base URL, Raw WML Paste, Load Raw WML | `f08-devtools-source`, `f09-devtools-source-loaded`, `f10-devtools-source-invalid` |

Other states: `f11-devtools-health`, `f12-devtools-open-window-attempt` (no native host, so no
window opens), `c05-network-error-details` (dock with a failed navigation),
`h11-min-devtools`, `h11-narrow-devtools`, `h02-dark-devtools`.

### 9. Detached Developer Tools window

Source: `devtools.html`, `developer-tools-main.ts`. The same six panels in their own window, with
the actions in one row, tabs in one row, and no "Open in Window". Captured only without a live
session: `f13-devtools-detached-window`.

### 10. Session recovery banner

Source: `shell/session-recovery-template.ts`, `session-recovery-controller.ts`. A strip above the
footer after an unclean exit, or on launch when the preference asks for it.

- Title "Recover your safe session", a message that depends on whether the saved session was a
  bundled example or a network GET, and **Restore GET** / **Not Now**.
- Screenshots: `g01-session-recovery-offer`, `g02-session-recovery-restored`.

Related startup messages with no captured state: saved state unavailable, and saved state from a
newer version.

### 11. Footer

Source: `shell/status-bar-template.ts`.

- Left: status text. Errors render in red with an icon (`c02-network-empty-url`,
  `f10-devtools-source-invalid`).
- Right: **Viewport Cols** number field and **Display Scale** select.
- The navigation failure bar and the session recovery banner stack above it when active.

### 12. Toast

Bottom right, transient, one at a time with a short queue. Seen after returning from a failed
navigation (`c07-network-error-returned`). Also used for a gateway that cannot be reached and for
a finished timeline export.

### 13. Themes

| Variant | Screenshot |
| --- | --- |
| OS light (default) | all unprefixed captures |
| OS dark | `h01-dark-viewport`, `h02-dark-devtools`, `h03-dark-library`, `h04-dark-preferences`, `h05-dark-welcome` |
| High contrast | `e03-preferences-saved-high-contrast`, `e04-viewport-high-contrast` |

## Native-only surfaces

Taken from `browser/contracts/generated/application-commands.ts` and
`browser/src-tauri/src/application_commands.rs`; not screenshotted.

| Menu | Command | macOS shortcut |
| --- | --- | --- |
| File | Library | ⇧⌘B |
| File | Import Favorites… | — |
| File | Export Favorites… | — |
| Favorites | Add Favorite | ⌘D |
| View | Focus Location | ⌘L |
| View | Reload | ⌘R |
| View | Inspector (toggles the Developer Tools dock) | ⌥⌘I |
| Preferences | Preferences… | ⌘, |
| Help | Waves Help | ⇧⌘/ |

Native dialogs: open file for favorites import; save file for favorites export, timeline export,
and Inspector capture export.

## Observations

Facts noticed while capturing. Each is checkable in the screenshots or the probe output; none is
a design recommendation.

1. **Neutral status is not visible.** The footer shows text for errors only. Messages such as
   "Loaded local example…", "No back history available.", and the script-dialog outcomes are set
   but render nothing (`b05-back-no-history`). The Route, Profile, and Address readouts in the
   footer template are `display: none`. `browser/frontend/design.md` still describes them as
   present.
2. **Loading has no host-side progress surface.** During a pending load the phase bar stays
   hidden even though its state is `loading` with the label "Loading deck". The only signals are
   Load → Stop and a "Loading next page…" hint drawn inside the LCD (`c08-network-loading`).
3. **The loading hint outlived Stop in the harness.** 1.5 s after Stop, the LCD hint was still
   visible and the viewport still `aria-busy` (`c09-network-stopped`). The harness was holding the
   engine call for 4.5 s, so this needs confirming in the native app before it is called a bug.
4. **Dark and high contrast are partial.** OS dark recolours the toolbar only; the stage,
   Welcome, Library, Preferences, and the dock stay light (`h01`–`h05`).
5. **The boot stage is empty.** Before the first deck there is no handset and no placeholder in
   the Browser view (`a00-boot-skeleton`).
6. **Welcome runs under the footer.** Its last section ends 23 px below the footer top at
   1280×800, 55 px at 1024×768, and 183 px at 880×640. The stage scrolls, with no visible cue.
7. **The handset is small on a large empty stage.** Roughly 360 px wide in a 1280 px window. The
   deck title sits in host chrome, and the three buttons never change label.
8. **Dock chrome is heavy.** The close row, title, 2×2 action grid, status line, and 3×2 tab grid
   fill about the top 45% of the dock at 800 px tall before any panel content.
9. **Naming overlaps.** The toolbar button is "Developer Tools"; the menu command that opens it
   is "Inspector"; "Inspector" is also one tab inside it. The mode is "Examples" in the toolbar
   and "Local" in Welcome copy and status messages. The primary button reads "Load" while
   recovery copy says "press Go".
10. **The same examples appear twice.** Once as a 66-option native select in the toolbar, once as
    the Library's Bundled Examples list. Neither has search or grouping.
11. **Services is a permanent placeholder.** One of three Library columns holds a disabled button.
12. **Display scale has two controls.** A percentage in Preferences and a multiplier in the
    footer. Viewport columns exist only in the footer.
13. **A failed navigation reports twice.** The failure bar, then a toast with the same text after
    Return (`c07-network-error-returned`).
