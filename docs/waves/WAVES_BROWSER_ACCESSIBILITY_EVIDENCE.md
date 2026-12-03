# Waves Browser WBP-05A Accessibility Evidence

Status: accepted corrective/evidence follow-up
Rendered capture refreshed: 2026-12-03 (BCI-03)
Owner lane: `browser`, `qa`

## Scope

`WBP-05A` closes the additive accessibility gap found after `WBP-05`; it does not reopen or rewrite
the completed baseline. The change remains browser-local and does not add a browser-authored WML
semantic tree. Engine-derived card/action semantic adaptation remains `WBP-09` scope.

The shell now owns one visually hidden `role="status"`, `aria-live="polite"`, `aria-atomic="true"`
announcement channel outside collapsible content. Navigation loading and failure status changes
write that channel once. The visible status panel and recovery toast retain their messages and tone
without acting as parallel live regions. Toast-only host events, including deterministic script
dialogs and failures, reuse the same channel.

## Automated Evidence

`browser/frontend/src/app/navigation-announcement.test.ts` observes the live-region mutation
boundary directly and proves one write for each deterministic loading and failure state change. It
also proves that the visible status and toast remain populated and that the mounted shell exposes
exactly one live-announcement channel.

`pnpm --dir browser/frontend test:accessibility:rendered` builds `browser-story.html` for production,
loads the real WaveNav WASM engine with deterministic local fixtures, and runs headless Chromium at
both configured Tauri window sizes. Effective 200 percent browser zoom is modeled as a half-sized
CSS viewport with `deviceScaleFactor: 2`, retaining screenshots at the physical window dimensions:

| Window  | Physical pixels | CSS viewport at 200% | Horizontal overflow | Rendered axe violations |
| ------- | --------------: | -------------------: | ------------------- | ----------------------: |
| Default |     1024 by 768 |           512 by 384 | none                |                       0 |
| Minimum |      880 by 640 |           440 by 320 | none                |                       0 |

The rendered check opens the host disclosures, runs axe, and measures visible enabled targets
against a 24 by 24 CSS pixel minimum and horizontal clipping. For each keyboard state it presses
Tab through an explicit sequence and back to the first control, allowing Chromium's browser-chrome
stop only at that boundary. The capture records each selector in order and its computed focus
treatment. Detached Developer Tools exercises all six active tabs at 320, 720, and 960 CSS pixels.

The current [Waves design guidance](../../browser/frontend/design.md#interaction-and-copy) calls for
immediate high-contrast focus. Each stop must match `:focus-visible`, have an outline at least 2 CSS
pixels wide with a positive offset, and use the resolved focus and separation tokens. The script
converts the computed outline and adjacent separation-band colors to sRGB and checks their relative
luminance contrast against 3:1. Reduced motion is enabled. The July WBP-05A capture's 2px black
outline, 2px offset and single white 4px shadow describe the historical shell.

### Why the earlier captures reported 28 and 22

The 2026-07-26 capture used Node.js 22.22.1 and pnpm 10.23.0. It included the handset and Welcome controls together, a run-mode select, Welcome,
drawer and raw-editor disclosure toggles, and the runtime, timeline and source actions in a single
tab sequence. Today's shell switches between Welcome and the handset. It has separate Local and
Network buttons, a Welcome toggle and launch preference, Back, Library, Preferences and Inspector
buttons, and an action to open Developer Tools in a window. Only the selected Developer Tools tab,
its panel and its panel-specific controls participate.

The unmodified check on `052766b4` recorded 22 stops at both window sizes in local Welcome with
Overview open. Stop 22 was the document-notes toggle. The next control, the Session state disclosure
summary, has an accessible name and no HTML ID. The old loop exited there and also missed the
session-state readout, viewport columns input and handset scale select. The full sequence in this
state has **26 stops** at each size.

| Shell state at 200% | Stops | Controls specific to the state |
| --- | ---: | --- |
| Local Welcome, tools closed | 16 | Tour, Try local examples, Connect to network, show Welcome on launch |
| Local handset, tools closed | 16 | Deck viewport, Up, Select, Down replace the four Welcome stops |
| Network handset, tools closed | 16 | Address and Go replace the local example selector and Load |
| Local Welcome or handset, Overview open | 26 | Close tools, Health, Render, Snapshot, Open in Window, active tab and panel, document notes, Session state disclosure and readout |
| Local Welcome, Overview and navigation recovery open | 30 | Adds Retry, Change route, Details and Return |
| Local handset, Transport open | 24 | Transport response replaces the three Overview-specific stops |
| Local handset, Runtime open | 25 | Runtime snapshot and Clear external intent |
| Local handset, Inspector open | 28 | Start, event group, query, bounded snapshot disclosure and its readout |
| Local handset, Timeline open | 26 | Export, Clear and the timeline readout |
| Local handset, Source open | 26 | Base URL, raw WML and Load |

Machine-readable measurements, exact target boxes, focus styles, environment, and the zero-
violation results are in
[`evidence/wbp-05a/rendered-accessibility.json`](evidence/wbp-05a/rendered-accessibility.json).

[Default window at 200 percent with Reload focus visible](evidence/wbp-05a/default-window-200-percent.png)

[Minimum window at 200 percent with Reload focus visible](evidence/wbp-05a/minimum-window-200-percent.png)

## Reproduce

From the repository root with Node.js 26.13.1, pnpm 12.21.0, wasm-pack, and Playwright Chromium
available:

```bash
cd engine-wasm/engine
wasm-pack build --target web --out-dir ../pkg
cd ../..
corepack pnpm@12.21.0 --dir browser/frontend run test:accessibility:rendered
```

The default output is ignored under `browser/frontend/test-results/wbp-05a`. Set
`WAVES_ACCESSIBILITY_OUTPUT_DIR` to retain a named run; relative paths resolve from the repository
root.

## Manual-only Packaged macOS Smoke

Browser automation cannot verify how WKWebView announcements cross macOS `NSAccessibility`, how
VoiceOver schedules repeated polite announcements, or how platform-drawn window/menu chrome affects
focus presentation. Those checks remain manual and are not claimed by the Chromium evidence.

When packaged macOS application output is enabled, run this smoke with VoiceOver:

1. Launch the packaged Waves application at the default and minimum supported window sizes.
2. Set host zoom to 200 percent and traverse browser-owned actions with Tab and Shift+Tab; confirm
   the focused action remains visible and controls remain operable through vertical scrolling.
3. Start a network navigation that reaches loading and then a deterministic failure. Confirm
   VoiceOver announces the loading change once and the failure change once while the visible status
   and recovery toast remain available.
4. Repeat a successful navigation and a toast-only script/dialog event to confirm the unified live
   channel does not suppress later distinct messages.

The repository currently has packaging disabled in `browser/src-tauri/tauri.conf.json`, so no
packaged-app/VoiceOver result is recorded for this slice. Native-control keyboard behavior remains
covered by the existing browser story and Tauri tests.
