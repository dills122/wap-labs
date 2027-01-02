# Frontend Shell

Frontend UI shell for the Waves desktop host.

Current responsibilities:

- URL entry and navigation controls
- WAP viewport hosting with softkey/input bindings
- runtime/debug state panels
- Bundled/Network route orchestration
- integration glue to invoke Tauri host commands

The production entry remains `src/main.ts`, which composes the shell with the generated Tauri host
client. `browser-story.html` is a separate test-only entry that uses the same controller, presenter,
and DOM shell with a WASM-backed host client. Only that entry installs
`window.__WAVENAV_STORY_EVIDENCE__`; production builds do not expose the observation bridge.

Library and Preferences keep keyboard input out of the hidden deck. From Help, switching to
Bundled or Network focuses the destination field as soon as it becomes enabled.
After any command, the keyboard focus is on a visible control, never on the page's body. If the command
hides, removes or disables the control that had it, the focus goes to the command's own button. After
Remove it goes to the favorite that takes the place of the removed one, and after Not Now or Retry to the
handset's display. Beside the Welcome view, which hides the display, Not Now and Reopen put it on the Help
button. Otherwise the focus is moved only to save it: one that is on a visible control stays. The exception
is a page opened on the Network route, by address, favorite or Reload, which puts it on the display once it
has loaded. Once the user has pressed a key or the pointer, nothing that they asked for before moves the
focus again, and that includes a load that ends. `bindFocusKeeper`, `moveLostFocus` and `watchForPress` in
`src/app/host-view.ts` are the one place for that rule.
Library keeps its original keyboard return point when Favorites refresh.
Escape returns to the opener, and each Open button includes its example or favorite title in its accessible name.
Holding Enter cannot confirm a full-data reset or activate Remove on key repeat. Canceling or
confirming a reset from the keyboard returns focus to Default run mode so Tab continues through
Preferences.

Timeline Export becomes available when the retained history contains both action and state events.
Clear or rolling eviction can temporarily disable it.

The web tests drive the shell in Chromium. With Go, Playwright Chromium and the WASM package
installed, run all of them from the repository root:

```bash
pnpm --dir browser/frontend run test:web
```

The keyboard focus tests run in WebKit too, by a command of their own. The desktop app on macOS is a
WebKit view, and a click of the pointer does not focus a button there. The tests ask the browser whether
it does, because WebKit on Linux, in CI, focuses the button. Run them on a Mac to check the app's case:

```bash
pnpm --dir browser/frontend exec playwright install webkit
pnpm --dir browser/frontend run test:web:webkit
```

It uses the WebKit of an older Playwright if the current one's is not installed, and says which one it
started.

The web tests cover the Library, Preferences and Timeline Export behavior above. They also compare the LCD
and engine state after keyboard, handset button and canvas input on the Go origin’s home and menu
cards. The tests start the loopback servers that they need.

Current backend harness commands are available in Tauri (`src-tauri/src/lib.rs`) for
frontend integration:

- `engine_load_deck`
- `engine_load_deck_context`
- `engine_render`
- `engine_handle_key`
- `engine_snapshot`

## Local smoke harness

This frontend now includes a browser-style shell with a hidden developer harness:

- transport-first URL navigation (`fetch_deck` -> `engine_load_deck_context`)
- browser chrome with address bar (`Back`, `Reload`, `Go`)
- empty-by-default network address entry with native suggestions for the local lab and the three
  first-party hosted WAP endpoints; selecting a suggestion does not navigate until `Go`/Enter
- welcome/help view shown on launch by default, with a persistent stage toggle and an optional
  saved “show on launch” preference; choosing an entry action dismisses it for the current session
- viewport-first deck rendering and softkey controls (`Up`, `Select`, `Down`)
- clicking a softkey returns keyboard input to the deck or its active field. Keyboard
  activation keeps focus on the button for continued Tab and Space navigation.
- global keyboard navigation when not in text-entry fields (`ArrowUp`, `ArrowDown`, `Enter`, `Backspace`)
- hybrid back behavior: engine card-history first, then browser URL history fallback across fetched decks
- deterministic host session-state panel (`idle/loading/loaded/error` + URL/card/focus/error)
- startup boot sequencing states (`booting` -> `shell-ready` -> `engine-ready` -> `deck-ready`)
- first-render viewport skeleton placeholder to avoid blank deck area while initial load is in flight
- runtime mode switch (`Bundled`/`Network`) with Bundled mode loading bundled offline WML examples directly into the engine
- bundled example source of truth is `engine-wasm/examples/generated/examples.ts` (mapped into the Bundled route)
- example notes panel, on the Bundled route only (collapsed by default), shows metadata + testing AC for the selected local deck
- the Bundled route captures external form/link intents for inspection instead of fetching them
- focused text-input and single-select edit flows are driven by engine-owned state, not browser shadow state
- automatic external intent follow loop (`externalNavigationIntent` fetch/load cycle)
- debug-only raw WML textarea path (`Load Raw WML (Debug)`)
- key driving (`up`, `down`, `enter`)
- render output viewport
- runtime snapshot panel
- deterministic event timeline panel + JSON export path for bug triage artifacts. The
  `allowlist-v1` diagnostic URL projection omits userinfo and all fragments (including WML
  card anchors). It masks sensitive query values across case, camel, snake and kebab spellings
  and preserves ordinary query values. The phase detail, successful load announcement, and URLs quoted in
  navigation errors use the same URL projection. Navigation and replay use the original URL.
  Run `node --test browser/frontend/e2e/diagnostic-url.test.mjs` from the repository root
  with the WaveNav WASM package built and Playwright Chromium installed.
- developer-panel serialization is gated behind the drawer being open to avoid hot-path churn
- startup probe, navigation, and host fetch paths have been reduced to avoid unnecessary UI blocking

Tools drawer:

- collapsed by default
- opening Tools from Library or Preferences reveals the last selected tab
- on narrow screens the drawer replaces the handset. Returning to the deck closes the
  drawer when it would cover the handset.
- show or hide Tools with `Command+Option+I` on macOS or `Ctrl+Shift+I` on Linux. The selected
  tab stays selected. Focus moves to the Tools button only if the control that had it is now hidden.
  Escape from a drawer tab closes the drawer and returns focus to Tools.

Session stack helpers:

- `src/session-history.ts` centralizes host URL/card history behavior used by browser back fallback.

Coordinator modules:

- `src/app/startup-network-probe.ts`
- `src/app/engine-timer-runtime.ts`
- `src/app/focused-control-edit.ts`

UI component baseline:

- Browser UI is plain HTML and CSS in the light DOM, with `lit` templates for the parts that redraw (no
  React/Vue/Angular, and no custom elements).
- Status strip: `src/app/strip/strip-state.ts` holds the rules for which message shows and what clears it,
  and `src/app/strip/status-strip-view.ts` draws it. Every message goes through `BrowserPresenter.setStatus`.
  There are no toasts.
- WML viewport primitive mapping: `src/components/primitives/wml-render-primitives.ts` groups `RenderList.draw`
  commands by line and renders typed text/link segments with deterministic focus styling.
- Default host presentation follows the `Authentic Core, Modern Console` direction: the native Tauri
  title bar is the application frame, host chrome uses compact system typography and restrained
  platform-like surfaces, and period typography/focus remains scoped to the handset LCD.

App logic modules:

- `src/app/timeline.ts`: timeline state, export building, and validation.
- `src/app/keyboard.ts`: deterministic keyboard-intent mapping.
- `src/app/waves-config.ts`: centralized runtime/app constants for Waves frontend.
- `src/app/waves-copy.ts`: centralized copy catalog (i18n-ready shape).

Internationalization baseline:

- User-facing labels/status/error copy is sourced from `src/app/waves-copy.ts`.
- Runtime tuning/constants are sourced from `src/app/waves-config.ts`.

Security baseline:

- Shell mount avoids interpolating runtime startup URL values into HTML strings; URL fields are assigned via
  input element properties after mount (`mountBrowserShell`).

Local checks:

```bash
pnpm --dir browser/frontend lint
pnpm --dir browser/frontend typecheck
pnpm --dir browser/frontend test
pnpm --dir browser/frontend test:coverage
pnpm --dir browser/frontend test:web
pnpm --dir browser/frontend test:web:webkit
pnpm --dir browser/frontend build
```

Rendered WBP-05A accessibility evidence uses the production-built browser-story entry, real
Chromium, the configured Tauri default/minimum windows at effective 200 percent zoom, full
`axe-core`, explicit 24 by 24 CSS-pixel target geometry, and keyboard focus-style assertions:

```bash
pnpm --dir browser/frontend test:accessibility:rendered
```

Set `WAVES_ACCESSIBILITY_OUTPUT_DIR` to retain JSON and screenshots outside the default ignored
test-results directory. The accepted artifacts and remaining native macOS VoiceOver limitation are
documented in `docs/waves/WAVES_BROWSER_ACCESSIBILITY_EVIDENCE.md`.

Fast ordinary-browser story lane from the repository root:

```bash
cd engine-wasm/engine
wasm-pack build --target web --out-dir ../pkg
cd ../..
pnpm test:story:waves
```

Reproducible WBP-00/WBP-01 startup, navigation, input/render, window, and keyboard baseline:

```bash
WAVES_BASELINE_RUNS=20 pnpm test:baseline:waves
```

The default output is ignored test evidence. Set `WAVES_BASELINE_OUTPUT_DIR` to retain a named run;
relative paths resolve from the repository root. The adopted reference run and scope limitations are
documented in `docs/waves/WAVES_BROWSER_BASELINE.md`.

The lane drives the real Waves controls with softkey clicks and browser keyboard events. Its
primary oracle is the test-only semantic bridge: runtime snapshots, engine traces, host session
state, and render-list text. Playwright screenshots and traces are retained only for failed-flow
debugging. Network-mode stories use an in-memory fixture adapter restricted to canonical
`engine-wasm/examples` decks; they do not exercise native Tauri or Rust transport behavior.

Race-focused Waves stories can configure allow-listed host-command latency with
`setup.commandDelaysMs` and group user inputs in a `sequence` action. Sequence members are
dispatched without waiting for controller work to settle, so a flow can reproduce real UI/host
overlap such as typing the final form character and immediately pressing keyboard Enter or the
Select softkey. The runner fails if a configured delayed command is never exercised. See
`forms-text-submit-local.flow.json` for the canonical form-serialization regressions.

### Exploring the Waves UI with Bombadil

Run this locally from the repository root on Apple Silicon macOS or Linux x64/arm64.
The runner uses the workspace dependencies, the same WASM build as the story tests and
Playwright's full Chromium executable. If that is not installed, and only the headless shell is,
it uses the installed Google Chrome, so a local run and a CI run can use different browsers. Set
`CHROME` to use a different Chrome binary. Each run starts with a `Browser:` line that says which
one it is, and why.

```bash
pnpm install --frozen-lockfile
pnpm --dir browser/frontend exec playwright install chromium
(cd engine-wasm/engine && wasm-pack build --target web --out-dir ../pkg)
pnpm --dir browser/frontend test:bombadil
```

The default run explores the `waves` suite for 30 seconds. Pick a focused suite or run
all six in sequence. The time limit applies to each suite.

```bash
pnpm --dir browser/frontend test:bombadil --suite forms --time-limit 2m
pnpm --dir browser/frontend test:bombadil --suite refusals
pnpm --dir browser/frontend test:bombadil --suite recovery
pnpm --dir browser/frontend test:bombadil --suite navigation
pnpm --dir browser/frontend test:bombadil --suite devtools
pnpm --dir browser/frontend test:bombadil --suite all
```

| Suite | What the browser checks |
| --- | --- |
| [waves](e2e/bombadil/waves.ts) | Handset, Help, Library, Preferences and mode changes, on the basic, tour and key-scroll decks. Focus transfers, hidden deck state, fragment navigation, canvas and accessible link text. On the key-scroll deck, which is taller than the display: Up and Down scroll one row, OK shows a link that is off the display before it follows it, and every card opens at its start. The main window's theme changes only on Save or Reset, and Preferences opens on the theme in use. Also turns high contrast on and off. |
| [forms](e2e/bombadil/forms.ts) | Local select and login decks. Mix handset buttons with typing, Backspace, arrows, Enter and Escape. Check draft updates, PIN masking, selection and zero outbound POSTs. |
| [refusals](e2e/bombadil/refusals.ts) | The Username validation deck, whose fields refuse an empty value and some characters, and the Failure Policy deck, whose action always fails. Mix refusals, corrections, submissions and the wheel. Check that a refusal stays on the strip until the field is corrected, and no longer, that the refused field stays open on its card, and that a failed action stays until the next card or load. |
| [recovery](e2e/bombadil/recovery.ts) | A deck whose action runs out of memory once and then succeeds without a message. Mix OK and Enter with other keys and the Library. Check that the error stays until the action succeeds, and goes then. |
| [navigation](e2e/bombadil/navigation.ts) | Load known cards and missing addresses by button or Enter. Paste WML over a failure. Run a link that fails, and press the handset's keys after it. Check that failed loads preserve the deck, recovery stays available and its controls reach the right view, and that no key sends the failed request again. |
| [devtools](e2e/bombadil/devtools.ts) | Open and close the dock across Library and Preferences. Check the selected tab, visible panel, keyboard navigation, Escape and expanded state. Saves Night and Day, so that the panel is seen in both. Presses the Help and Reload shortcuts, and adds and removes a favorite, because each can take away the control that has the focus. |

All the suites also check that every host surface on screen takes its background from the theme in
use, and that the page's `color-scheme` matches that theme. The status strip on the page
always has a state word, and shows what the strip's rules say in the story evidence, except that the
failure bar takes over a message that both hold. Its word agrees with the session and the failure bar.
What the user does is answered where they can read it, whatever stood on the strip, and a message that
nobody asked for never takes the place of a more important one. An error stays while its reason stands,
unless another error or an answer takes its place. What Health, Render and Snapshot come to can be read on
the strip or, if it comes late and the strip holds something more important, in the docked Tools panel, and
never in both. No toast ever appears. Each press of a handset arrow is announced. No action leaves the
keyboard focus on the page's body.

The runner builds `browser-story.html` in a temporary directory, serves it on loopback
and stops on the first violation. The suites use synthetic input and in-memory network
fixtures. Form selection and address entry are staged through DOM events. The subsequent
clicks, keys and typing use Chromium. Native Tauri, live transport and pixel comparisons
have separate tests. A run with no completed click, key press or typing fails. A passing
run summarizes interactions, views and card IDs. For `waves` it also counts scrolls and the two
steps of OK on a link that is off the display, for `refusals` the refused fields,
for `recovery` the errors that the next OK took back, and for `navigation` the late results that the
docked Tools panel showed and the failures that pasted WML ended. For those three it also counts the
events that an error held back.
`waves` fails if it does not reach the first step in 25 seconds, `refusals` if no field is refused in
20, and `recovery` if no failed action is run again in 20.

Each run prints a new trace path under the ignored `browser/frontend/test-results/bombadil/`
directory. Replay with the suite named in the filename. The wrapper starts a fresh
preview because the original port closes when the test ends.

```bash
trace=/absolute/path/to/forms-123.bin
pnpm --dir browser/frontend exec bombadil browser inspect "$trace"
pnpm --dir browser/frontend test:bombadil --suite forms --reproduce "$trace"
```

CI runs all the suites in the "Waves Bombadil suites" step of the Extended Quality workflow, when a
change touches the frontend, the browser contracts, `tauri.conf.json`, the engine, the examples, the
WML origin, or the workspace's lockfile and configuration. A change to the Rust host alone does not
start it. The browser lane of `scripts/verify.mjs` runs them too. They take about three minutes. Bombadil has no seed option. Each run explores a new sequence, and its trace is the only
way to repeat it. The step prints each trace path, and a failed property also prints the replay
command. To replay a CI failure, check out the commit that failed and download the job's evidence:

```bash
gh run download <run-id> --name rendered-accessibility-failure-evidence --dir /tmp/waves-evidence
pnpm --dir browser/frontend test:bombadil --suite forms \
  --reproduce /tmp/waves-evidence/bombadil/forms-123.bin
```

Give `--reproduce` an absolute path. Replay is best effort. It stops with an error if the page
behaves differently from the trace, and that does not show that the failure is fixed.

Local runs keep Chromium's sandbox on. The CI workflow sets `WAVES_BOMBADIL_NO_SANDBOX=1`, which
passes `--no-sandbox`: GitHub's runners block Chromium's user-namespace sandbox and ship the setuid
helper without the setuid bit, so Chromium cannot start sandboxed there. The suites load only a page
served from the runner itself. When Chromium cannot start, Bombadil prints only a
`DevTools listening` timeout. Run with `RUST_LOG=debug` to see Chromium's own error.

For a confirmed failure, reduce the trace to a short Playwright test in `e2e/web/`, verify
that it fails before the fix, then rerun that test and the trace. Keep the regression in
the relevant deterministic suite so future checks do not depend on a random sequence.
Run [host-interactions.test.mjs](e2e/web/host-interactions.test.mjs) directly with
`node --test browser/frontend/e2e/web/host-interactions.test.mjs` or as part of
`pnpm --dir browser/frontend run test:web`.

The suites take every control from `ids` and `selectors` in [common.ts](e2e/bombadil/common.ts).
The web tests take theirs from [waves-page.mjs](e2e/web/waves-page.mjs). When a control moves or
gets a new id, change both files. `e2e/web/waves-page.test.mjs` fails if another file names one of
the controls that are due to move, or reads the story evidence itself and is not on that test's list.

### Native desktop

Run from `browser/`:

```bash
pnpm install
pnpm tauri:dev
```

Optional startup URL override:

```bash
VITE_WAVES_DEFAULT_URL=wap://127.0.0.1:3000/ pnpm tauri:dev
```

The Linux native UI suite is separate from the ordinary-browser stories. It uses Selenium
through `tauri-driver` to control a fresh actual Tauri WebView for every scenario. The default P0
suite covers cold launch, gateway rendering, navigation, exactly-once requests, error recovery,
and independent registration/login through ordinary and deterministic same-task submission paths:

```bash
xvfb-run -a make smoke-native-tauri-kannel-ui
```

List or select scenarios with `pnpm test:native-kannel:ui -- --list` and
`pnpm test:native-kannel:ui -- --scenario <id>`. Runtime output remains under the ignored artifact
root, but CI validates and uploads only exact digest-checked `safe-upload/` bundles.

`FORM-NATIVE-001` loads the Preferences WML example through Kannel. It edits an alias,
opens a deliberately invalid deck and retries the failed load. After both the first
failure and the retry, it sends a key to the current WebView focus and checks that
the previous form did not change. It repeats the check after clicking the error heading.
Dismiss resumes typing. The test cancels and commits a layout choice, reviews the saved
values, goes Back and checks that only the explicit retry reached the origin during
recovery and same-deck navigation.

Current priority follows the main Waves board:

1. Preserve completed additive `WBP-02A` without reopening the WBP-01/WBP-02 history
2. Preserve completed `WBP-00` through additive `WBP-05A`; do not reopen `WBP-05`
3. Keep `WBP-06` and later frame/input work behind their engine contract gate
4. Preserve the current engine and transport contracts throughout browser-owned slices

Switching from Network to Bundled keeps the committed deck on the handset. The host
cancels any pending network navigation, dismisses its recovery actions, and enables the
example picker. Press Go to replace the displayed deck with the selected example.

In Network mode, Back executes the current card's authored Back task. When that task
requests another deck, the host follows the engine's intent through transport.
If the engine leaves Back unhandled, the host tries its previous history entry.
A failed restoration keeps the entry available for Retry. Successful restoration
clears the navigation error and announces that the previous page opened.

The address bar and Reload retain an explicitly requested card fragment when
transport returns a final deck URL without one. After a failed load, Retry uses the
failed address. Dismiss immediately clears the navigation error, reveals the
deck and restores its last successful network address, including the fragment.
The status strip then says that the last deck that loaded is back. If Go or Retry fails with
focus on the document body, Waves focuses Retry to protect the previous form.
Clicking the error text can clear focus, so the keyboard router also ignores
page-level keys while recovery is visible. A focused address field keeps focus.
Escape in the address field stops a pending request and leaves recovery actions
available after a failure.

On macOS, Command-L selects the address and Command-R reloads the card when
the handset is outside an edit. Native snapshots use null for inactive WML
editors. The shortcut guard treats those fields like omitted fields and leaves
active text and select edits alone. The [desktop audit](../../docs/waves/WAVES_BROWSER_MANUAL_AUDIT.md)
includes both shortcut and pointer checks.

### Testing the Waves UI in macOS WKWebView

From a logged-in macOS desktop, run the full native suite at the repository root with
Docker, the frontend dependencies, Rust and Xcode command line tools available.
Keep the test windows in front. Each scenario opens a private Waves window. The runner
can activate its own test window before a gesture and stops on lost focus during an edit.

```bash
sh scripts/native-tauri-kannel-e2e.sh --macos-ui
```

This runs the shared smoke scenarios, including registration and login, editing the
Preferences deck, protecting drafts through a failed Go and Retry, changing the
layout, Back, Reload, Stop and navigation recovery. Native key events go to the current
responder for the draft protection checks. The two same-task submissions deliberately
dispatch the final character and submit action together in the page.

To isolate just the two address recovery cases, run each of these separately.

```bash
sh scripts/native-tauri-kannel-e2e.sh --macos-address
sh scripts/native-tauri-kannel-e2e.sh --macos-address-foreground
```

All three commands use a disposable Tauri build with a private WKWebView, live Kannel
and the same origin checks as Linux. The first focused run gives another test window
keyboard focus during the settling interval after Stop (`RACE-NATIVE-002`) and a
missing script (`ERR-NATIVE-005`).
The second keeps Waves in front for comparison. The AppKit driver is linked only into
the temporary executable. It sends events within its own process.

The driver checks the native key window before clicking, then verifies address focus,
full selection after Command-A, an empty field after Backspace and the exact replacement
before Go. Each case must reach the recovery deck. It never sets the field value or
focuses the field with JavaScript. A missed click stops the edit before Backspace can
trigger handset navigation.

For scenarios that retain local diagnostics, inspect
`raw/runtime/xdg-runtime/macos-address.jsonl` in the scenario directory for focus
flags and character counts. Authentication scenarios discard these diagnostics.
`key` is AppKit's key window flag, `first` identifies the web view as first responder,
`doc` is document focus and `focused` tracks the address field. Document focus alone can
remain true after the window loses keyboard input. The portable checks run with
`pnpm --dir browser/frontend test:native-kannel:unit`.
