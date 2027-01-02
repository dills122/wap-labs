# Bench Slice 1 (Foundations) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a safety net under the Waves web tests, then give every existing screen the Night and
Day themes, one status strip that shows every message, and the new names.

**Architecture:** One driver, `waves-page.mjs`, becomes the only file that knows how the tests find
host controls. Colour roles live in one palette file, and the old `--color-*` tokens become aliases
of them, which themes all the old CSS at once. A small pure module holds the strip's message rules;
the presenter owns its state and a Lit render function draws it in the existing footer.

**Tech Stack:** TypeScript, Lit `html`/`render()` into light DOM, plain CSS, Vitest with jsdom, Node's
test runner with Playwright Chromium, Docker for visual baselines, Rust for the command registry.

**Spec:** [Bench UI design](WAVES_BENCH_UI_DESIGN.md) (behaviour) and
[Bench UI architecture](WAVES_BENCH_UI_ARCHITECTURE.md) sections 7 to 10 (structure).
[BENCH_DELIVERY_PLAN.md](BENCH_DELIVERY_PLAN.md) lists questions D1 to D6. This plan is written as if
each recommendation there were accepted; the affected steps name the question.

## Global Constraints

- Work only in the worktree on a branch cut from `feat/waves-bench-ui`. Never commit on `main`.
- Layers: no engine, transport, or saved-state change in this slice. The only Rust touched is
  `browser/src-tauri/src/application_commands.rs` (Task 10).
- Never edit files under `browser/contracts/generated/`. Regenerate them.
- Do not add custom elements or shadow DOM. Do not add a dependency.
- Keep these ids: `#viewport`, `#viewport-text-input`, `#btn-up`, `#btn-enter`, `#btn-down`,
  `#btn-back`, `#btn-reload`, `#fetch-url`, `#btn-library`, `#btn-clear-intent`, `#status`,
  `#live-announcer`.
- Exactly one live region: `#live-announcer`. Nothing in the strip may carry `aria-live` or
  `role="status"`.
- Not renamed in this slice: "Welcome", the "Select" key, the `developer-tools` window label and its
  events, `EngineDebugInspector*` symbols, `RunMode` values, saved values, the favorites file format.
- Text contrast at least 4.5:1; lines, indicators, and the focus ring at least 3:1; targets at least
  24 px.
- The LCD and the handset case keep their colours in every theme. No `*-lcd.png` baseline and not
  `deck-rows.png` may change in any task after Task 4. If one does, stop and report it.
- Do not invent status wording. Until Task 14 the strings in `WAVES_COPY.status` and
  `WAVES_COPY.recovery` keep today's text.

**Gates.** Run from the repository root. Each task lists which ones it runs. All of them passed on
this branch on 2027-01-01 (585 unit, 89 web, 44 stories, 201 native-driver unit, rendered gate),
apart from two stale web tests that Task 1 repairs.

| Gate     | Command                                                                       | Pass means                              |
| -------- | ----------------------------------------------------------------------------- | --------------------------------------- |
| unit     | `pnpm --dir browser/frontend run test:coverage`                               | all pass, thresholds met                |
| static   | `pnpm --dir browser/frontend run typecheck`, then `lint`, then `format:check` | no errors                               |
| web      | `pnpm --dir browser/frontend run test:web` (exists after Task 3)              | `fail 0`, then `7 passed`               |
| rendered | `pnpm --dir browser/frontend run test:accessibility:rendered` (needs Docker)  | `PASS WBP-05A rendered accessibility …` |
| bombadil | `pnpm --dir browser/frontend run test:bombadil --suite all` (CI runs it too)  | a `completed` line for all four suites  |
| story    | `pnpm test:story waves`                                                       | `RESULT 44 passed, 0 failed`            |
| native   | `pnpm --dir browser/frontend run test:native-kannel:unit`                     | `fail 0`                                |
| docs     | `pnpm docs:check`                                                             | `Active documentation links OK`         |

Task 10 also runs the Rust and contract gates. Until Task 3, "web" means
`cd browser/frontend && node --test e2e/*.test.mjs e2e/web/*.test.mjs && pnpm exec playwright test e2e/web/flow-timers/navigation.spec.mjs`.

**Re-recording captures.** Used by Tasks 4, 7, 8, 9, 13, and 14. The procedure is in
[SOUNDINGS_PALETTE.md](SOUNDINGS_PALETTE.md).

1. Run `node browser/frontend/scripts/run-soundings-visual.mjs`. It fails and writes `*-actual.png`
   and `*-diff.png` to `browser/frontend/test-results/soundings/`.
2. Check that the changed files are exactly the ones the task lists, and that each diff is confined to
   the region the task names.
3. Run it again with `--update-visual`, then once without. The second run prints `Soundings matched`.
4. Send the new images to the design lead. Stage them only after approval.
5. In the commit body, name the changed region and the reason.

## Review Focus

1. Waves starts with an unreadable saved-state file: the warning must still be on the strip after the
   first deck loads. Pinned in Task 12.
2. The user types a character a field rejects, then corrects it: the strip must stop saying "Error".
   Pinned in Task 12.
3. An export fails and the retry succeeds: the strip must show the success. Pinned in Task 12.
4. A deck's script alert is 5,000 characters, or contains `<b>` and line breaks: one line of plain
   text, no overflow, full text still reachable. Pinned in Task 13.
5. Day is chosen on a computer set to dark, with the Tools window already open: both windows turn Day
   at once. Pinned in Tasks 7 and 8.

---

### Task 1: A driver for the web tests

**Files:**

- Create: `browser/frontend/e2e/web/waves-page.mjs`, `browser/frontend/e2e/web/waves-page.test.mjs`
- Modify: in `browser/frontend/e2e/web/`: `display-preferences`, `favorites`, `first-run-keyboard`,
  `form-login-journey`, `input-equivalence`, `library-preferences`, `page-scroll-lock`,
  `session-recovery`, `timeline-export`, `tool-visibility-source`, `toolbar-responsive-layout`,
  `welcome-header-layout` (all `.test.mjs`), and `flow-timers/navigation.spec.mjs`
- Modify: `browser/frontend/e2e/detached-tool-session.test.mjs`,
  `browser/frontend/e2e/diagnostic-url.test.mjs`

**Interfaces:**

- Consumes: the page global `window.__WAVENAV_STORY_EVIDENCE__.collect()`.
- Produces, for every later task:

```js
export const NAMES; // { library: 'Library', preferences: 'Preferences', tools: 'Developer Tools',
//   go: 'Load', bundled: 'Examples', network: 'Network', events: 'Inspector' }
export const STATUS_TEXT; // { gatewayReady: 'Ready. WAP gateway responded at',
//   gatewayUnverified: 'gateway not verified', loadedNetwork: 'Fetched and loaded',
//   loadedBundled: 'Loaded local example', stopped: 'Navigation stopped.',
//   backEngine: 'navigateBack invoked (engine history).', deckFailed: 'Deck parse failed',
//   health: 'Health:', rendered: 'Rendered current card.', rawLoaded: 'Raw WML loaded' }
export function createWavesPage(page) {
  return {
    control(name), // Locator; throws Error(`unknown Waves control: ${name}`)
    evidence(), waitForLoaded(),
    openExample(key), // reloads when key is already selected
    openAddress(url, { submit = 'go', wait = true } = {}), // submit: 'go' | 'enter'; resolves 'loaded' | 'error'
    switchRoute(route), // 'bundled' | 'network'
    openLibrary(), closeLibrary(), openPreferences(), closePreferences(),
    savePreferences(values), // { scale, highContrast, reducedMotion, retention }; opens, saves, closes
    openTools(tab), closeTools(), // overview | transport | runtime | events | timeline | source
    readStatus(), readAnnouncement()
  };
}
```

`control` names: `back reload address go routeBundled routeNetwork example loadExample library
preferences tools help deck deckCanvas deckInput up ok down status statusMessage announcer failure
failureTitle failureMessage failureRequest retry editAddress details dismiss libraryView
libraryClose addFavorite exportFavorites favorites preferencesView preferencesClose preferencesSave
scale columns`. They map to today's ids. `ok` is `#btn-enter`, `go` is `#btn-fetch-url`, `dismiss` is
`#btn-navigation-return`, and the `events` tab is `#devtools-tab-inspector`.

- [ ] **Step 1: Write the failing test** in `waves-page.test.mjs`, with the same Vite server setup as
      `timeline-export.test.mjs`

```js
test('openExample loads a deck, and loads it again when it is already selected', async (t) => {
  const { waves } = await openStory(t); // openStory returns { page, waves: createWavesPage(page) }
  await waves.openExample('basic');
  await waves.control('ok').click();
  await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
  await waves.openExample('basic');
  const { activeExampleKey, snapshot } = await waves.evidence();
  assert.deepEqual([activeExampleKey, snapshot.activeCardId], ['basic', 'home']);
});
test('openAddress switches route and reports the outcome', async (t) => {
  const { waves } = await openStory(t);
  assert.equal(await waves.openAddress('http://fixtures.test/examples/basic.wml'), 'loaded');
  assert.equal(
    await waves.openAddress('http://fixtures.test/examples/missing.wml', { submit: 'enter' }),
    'error'
  );
});
test('openTools shows one tab and closeTools hides the panel', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openTools('source');
  await expect(page.locator('#devtools-panel-source')).toBeVisible();
  await waves.closeTools();
  await expect(page.locator('#devtools-panel-source')).toBeHidden();
});
test('control rejects an unknown name', async (t) => {
  const { waves } = await openStory(t);
  assert.throws(() => waves.control('nope'), /unknown Waves control: nope/);
});
// Later slices move or remove these. They may be named in the driver only.
const MOVING =
  /#(?:local-example(?!-)|btn-load-local|run-mode|btn-mode-(?:local|network)|btn-fetch-url|fetch-url|btn-library(?!-)|btn-preferences(?!-)|btn-inspector|btn-welcome-toggle|toast|navigation-(?:phase-bar|error-\w+|correlation-id)|btn-navigation-\w+|handset-scale-select|viewport-cols)\b/;
const FILES = globSync(['e2e/*.mjs', 'e2e/web/**/*.mjs'], { cwd: frontendRoot }).filter(
  (file) => !/waves-page(\.test)?\.mjs$/.test(file)
);
test('only the driver names a control that later slices move', () => {
  assert.deepEqual(
    FILES.filter((file) => MOVING.test(readFileSync(join(frontendRoot, file), 'utf8'))),
    []
  );
});
```

- [ ] **Step 2: Run it.** `cd browser/frontend && node --test e2e/web/waves-page.test.mjs`. Expected:
      FAIL, cannot find `waves-page.mjs`.
- [ ] **Step 3: Write `waves-page.mjs`.** It must import nothing: Task 2 also runs it inside the visual
      container, which has no `@playwright/test`. Two rules the signatures do not show:
  - _Idle._ A click marks the engine queue busy before it returns. "Loaded" is therefore
    `document.body.dataset.engineActionState !== 'busy'` together with the wanted session status.
  - _`openExample`._ If `key` is not selected, `selectOption(key)` alone loads it. If it is, click
    `loadExample`. Doing both starts two loads, and the second lands in the middle of the next step.
- [ ] **Step 4: Move the listed tests onto it**, changing no assertion, except:
  - `session-recovery.test.mjs`: read `(await waves.evidence()).session.finalUrl` instead of the hidden
    `#active-url-label`.
  - `flow-timers/navigation.spec.mjs:223` expects the button to read "Go" but it reads "Load", so two
    of its seven tests fail today. Assert
    `toHaveAttribute('data-navigation-action', 'go')` on `waves.control('go')` instead.
- [ ] **Step 5: Run the gates** web, static. Expected: every test passes, including all 7 in
      `navigation.spec.mjs`.
- [ ] **Step 6: Commit** `test(browser): drive the Waves web tests through one page driver`

### Task 2: Gate scripts, stories, and the baseline on the driver

**Files:**

- Modify: `browser/frontend/scripts/check-rendered-accessibility.mjs`, `responsive-shell.mjs`,
  `handset-viewport.mjs`, `soundings/capture.mjs`, `run-soundings-visual.mjs` (all in that `scripts/`)
- Modify: `engine-wasm/host-sample/scripts/test-story.mjs`, `measure-waves-baseline.mjs`
- Modify: `browser/frontend/e2e/web/waves-page.mjs`, `waves-page.test.mjs`

**Interfaces:**

- Consumes: `createWavesPage` from Task 1; `shellOrder({ stage: 'handset' })` from
  `browser/frontend/scripts/keyboard-focus.mjs`.
- Produces: three more driver methods: `forceFailure({ title, message })` and `clearForcedFailure()`,
  which show and hide the failure bar without a request, and `timeExampleLoad(key): Promise<number>`,
  which measures milliseconds inside the page as the baseline script does now.

- [ ] **Step 1: Extend the guard.** In `waves-page.test.mjs`, add `scripts/*.mjs`,
      `scripts/soundings/*.mjs`, and the two host-sample scripts to `FILES`. Leave out
      `keyboard-focus.mjs`, whose job is to list the Tab order. Run it. Expected: FAIL, naming six files.
- [ ] **Step 2: Mount the driver in the container.** In `run-soundings-visual.mjs` add
      `-v <frontend>/e2e/web/waves-page.mjs:/runner/e2e/web/waves-page.mjs:ro`. `capture.mjs` imports it
      as `../../e2e/web/waves-page.mjs`, which resolves the same way on the host.
- [ ] **Step 3: Move the scripts.**
  - In `capture.mjs`, take only the locators from the driver. Keep today's clicks in today's order:
    hover and focus are in the pictures, so `openExample` would change them.
  - In `measure-waves-baseline.mjs`, replace `EXPECTED_LOCAL_TAB_ORDER` with
    `shellOrder({ stage: 'handset' }).map((selector) => selector.slice(1))`.
- [ ] **Step 4: Run the gates** web, rendered, story, static, and
      `WAVES_BASELINE_RUNS=5 pnpm test:baseline:waves`. Expected: all pass,
      `PASS Waves baseline (5 runs per latency metric)`, and `git status` shows no change under
      `visual-baselines/`.
- [ ] **Step 5: Commit** `test(browser): move gate, story, and baseline scripts onto the page driver`

### Task 3: Run every web test

Six test files in `e2e/web/`, two in `e2e/`, and `navigation.spec.mjs` run in no script and no CI job.

**Files:**

- Modify: `browser/frontend/package.json`, `.github/workflows/extended-quality.yml`,
  `scripts/verify-lib.mjs`, `browser/frontend/README.md`, `browser/README.md`
- Test: `scripts/tests/verify.test.mjs`

**Interfaces:**

- Produces: `pnpm --dir browser/frontend run test:web`, used by every later task.
  `test:accessibility:rendered` keeps only the rendered gate.

- [ ] **Step 1: Write the failing test** in `scripts/tests/verify.test.mjs`

```js
test('browser changes run every Waves web test', () => {
  const plan = buildPlan('change', ['browser/frontend/src/app/browser-controller.ts']);
  const web = byId(plan, 'browser').commands.find((command) => command.label === 'web tests');
  assert.deepEqual(web?.args, ['--dir', 'browser/frontend', 'run', 'test:web']);
});
```

- [ ] **Step 2: Run it.** `node --test scripts/tests/verify.test.mjs`. Expected: FAIL, `undefined`.
- [ ] **Step 3: Implement.**
  - `package.json`: `"test:web": "node --test --test-concurrency=2 \"e2e/*.test.mjs\" \"e2e/web/*.test.mjs\" && playwright test e2e/web/flow-timers/navigation.spec.mjs --reporter=line --output test-results/flow-timers"`
    and `"test:accessibility:rendered": "node ./scripts/check-rendered-accessibility.mjs"`.
  - `verify-lib.mjs`: add the `web tests` command to the `browser` stage after `rendered accessibility`,
    and a `go` prerequisite like the `wml-server` stage has.
  - `extended-quality.yml`, rendered-accessibility job: replace the step "Compare handset input and LCD
    rendering" with "Waves web tests", running `test:web`. Go is already set up there. Leave the
    `form-login-journey` step in `ci.yml`; it runs for engine and server changes.
  - READMEs: replace the single-file `node --test …` instructions with `test:web`.
- [ ] **Step 4: Run the gates** web, rendered, docs, and `node --test scripts/tests/verify.test.mjs`.
- [ ] **Step 5: Commit** `ci(browser): run every Waves web test in one gate`

### Task 4: The capture set, and a check that decks never change

**Files:**

- Modify: `browser/frontend/scripts/soundings/capture.mjs`, `docs/waves/SOUNDINGS_PALETTE.md`
- Modify: `browser/frontend/visual-baselines/`

**Interfaces:**

- Consumes: `createWavesPage`, `savePreferences` from Task 1.
- Produces: 34 baselines: 28 `*-host.png`, 5 `*-lcd.png`, and `deck-rows.png`. Files are named
  `<run>-<scene>-host.png`, with `<run>` as below. Later tasks refer to "the host captures".

- [ ] **Step 1: Add the run table and use it in `capture.mjs`**

```js
const ALL = [
  'basic',
  'library-empty',
  'library-populated',
  'preferences',
  'reset-confirmation',
  'first-deck',
  'forms-select',
  ...panelNames.map((tab) => 'dock-' + tab),
  'error'
];
const DEFAULT = { width: 1024, height: 768 };
const RUNS = [
  { name: '1024', viewport: DEFAULT, scheme: 'light', scenes: ALL },
  {
    name: '1024-night',
    viewport: DEFAULT,
    scheme: 'dark',
    scenes: ['basic', 'error', 'library-populated', 'preferences', 'dock-transport']
  },
  {
    name: '1024-day-contrast',
    viewport: DEFAULT,
    scheme: 'light',
    highContrast: true,
    scenes: ['basic']
  },
  {
    name: '1024-night-contrast',
    viewport: DEFAULT,
    scheme: 'dark',
    highContrast: true,
    scenes: ['basic']
  },
  {
    name: '880',
    viewport: { width: 880, height: 640 },
    scheme: 'light',
    scenes: ['basic', 'error', 'dock-transport', 'library-populated']
  },
  {
    name: '375',
    viewport: { width: 375, height: 780 },
    scheme: 'light',
    scenes: ['basic', 'error', 'library-populated']
  }
];
```

- Every run walks the same steps; `capture(scene)` does nothing for a scene not in the run.
- Night and high-contrast runs write no LCD file. They compare their LCD with `1024-basic-lcd.png`.
- Set `highContrast` through `savePreferences` before the first capture, then focus the deck.
- `--progress` still means every scene, three sizes, light and dark. It is broken today and no gate runs
  it: at 880 px it asserts that the address field is at least 600 px wide (`capture.mjs:206`), which has
  been false since the toolbar became one row. Delete that assertion; slice 2a replaces the toolbar.

- [ ] **Step 2: Add the deck check.** At the end of the `1024` run, open `f202DeterministicScroll`, copy
      the top-left 200×350 px of `waves.control('deckCanvas')` with the handset at 1×, and call
      `compare('deck-rows', png)`. Read the canvas with `toDataURL`, not a page screenshot, so that moving
      or trimming the handset cannot change it.
- [ ] **Step 3: Fail on a stray file.** In compare mode, assert that the names in `/baseline` equal the
      names the runs compared.
- [ ] **Step 4: Run it.** `node browser/frontend/scripts/run-soundings-visual.mjs`. Expected: FAIL,
      `deck-rows.png` not found.
- [ ] **Step 5: Crop the LCD capture inside its border.** Replace `screen.screenshot()` with a page
      screenshot clipped to the padding box: `x + clientLeft` and `y + clientTop` rounded up, `clientWidth`
      and `clientHeight` less 1. Today's picture includes a 1 px edge of the host's focus ring, which
      changes colour in Task 8. Tried in a throwaway copy: cropped this way, the LCD and `deck-rows` are
      identical in Day, Night, and high contrast, before and after Task 8's colours.
- [ ] **Step 6: Record.** `git rm` the 12 dropped `880-*` and 13 dropped `375-*` files, then re-record.
      Expected in `git status`: 8 new files, the 5 LCD files changed (the crop), and the other 21 untouched.
      A changed host file means a step in Task 2 or here altered the page; fix that instead. Send the new
      images to the design lead. They show today's half-themed Night, for comparison with Task 8.
- [ ] **Step 7: Describe the set** in `SOUNDINGS_PALETTE.md`, including what `deck-rows.png` proves.
- [ ] **Step 8: Run the gates** rendered, docs, and the runner once with `--progress`. Expected:
      `Soundings progress captured at all three sizes.` Task 8 depends on it.
- [ ] **Step 9: Commit** `test(browser): add Night and contrast captures and a fixed deck-rows check`

### Task 5: Status messages in one place, and the review table

No visible change. This gives the design lead every message the strip will show.

**Files:**

- Create: `docs/waves/BENCH_STATUS_COPY.md`
- Modify: in `browser/frontend/src/app/`: `waves-copy.ts`, `library-preferences-controller.ts`,
  `engine-debug-file-save.ts`, `browser-application.ts`, `diagnostic-projection.ts`
- Test: `browser/frontend/src/app/engine-debug-file-save.test.ts`, `diagnostic-projection.test.ts`

**Interfaces:**

- Produces: in `WAVES_COPY.status`: `applicationDataFailed(message)`, `libraryOpened`,
  `preferencesOpened`, `favoriteExists`, `favoriteAdded(title)`, `favoriteRemoved(title)`,
  `importReadOnly`, `importCancelled`, `favoritesImported(imported, quarantined)`,
  `favoritesExported(count)`, `preferencesSaved`, `preferencesReset`, `allDataReset`, `captureSaved`,
  `captureCancelled`, `captureFailed`, and `unreachableAdvice: 'Check that Kannel is running and the address is reachable.'`,
  the second sentence of `networkUnavailableToast`, which Task 13 reuses. `WAVES_COPY.strip` holds the
  state words: `{ starting: 'Starting', ready: 'Ready', loading: 'Loading', loaded: 'Loaded', stopped: 'Stopped', failed: 'Failed' }`.
  In `WAVES_COPY.errors`: `stateReadOnly`, `stateNotLoaded`,
  `importInProgress`, `unsafeFavorite`, `favoriteMissing`, `favoriteUnresolved`. In
  `WAVES_COPY.statusPrefix`: `health: 'Health:'`.
- Produces: `saveEngineDebugCapture(contents: string, report: (outcome: 'saved' | 'cancelled' | 'failed') => void): Promise<void>`.

- [ ] **Step 1: Change the capture tests to outcomes.** In `engine-debug-file-save.test.ts`, the three
      cases assert `expect(report).toHaveBeenCalledWith('saved')`, `('cancelled')`, and `('failed')`. Run
      `pnpm --dir browser/frontend exec vitest run src/app/engine-debug-file-save.test.ts`. Expected: FAIL.
- [ ] **Step 2: Add the failing projection test** to `diagnostic-projection.test.ts`

```ts
it.each([
  'rawWmlLoaded',
  'renderedCurrentCard',
  'snapshotRefreshed',
  'clearedExternalIntent',
  'exportedTimeline',
  'clearedTimeline'
] as const)('keeps the safe status %s when its wording changes', (key) => {
  expect(SAFE_HOST_STATUS_MESSAGES.has(WAVES_COPY.status[key])).toBe(true);
});
```

- [ ] **Step 3: Implement.** Move each string verbatim into the keys above and use the key. Export
      `SAFE_HOST_STATUS_MESSAGES` and build it, and the prefix checks in `projectHostStatus`, from
      `WAVES_COPY`. In `browser-application.ts`, map the capture outcome to copy, replacing the comparison
      with the literal `'Inspector capture saved.'` at line 102.
- [ ] **Step 4: Write `BENCH_STATUS_COPY.md`.** One row per entry in `status`, `recovery`, `errors`, and
      `strip`, the two messages in `runtimeFailureCopy`, `navigation.chooseAnotherRoute`, and
      `navigation.returnedToDeck`. Errors reach the strip behind a prefix such as "Error:". Columns:
      Key; Today; When it appears; State word beside it (Starting, Ready, Loading, Loaded, Stopped,
      Failed); Level (routine, notice, error, or "announced only", from Step 4 of Task 12); Final
      wording (empty). Mark rows that contain a retired name (Local, Examples, Developer Tools, Inspector)
      and rows with no caller: `starting`, `bootEngineReady`, `loading`, `followingExternalIntent`,
      `loadingPreviousPage`, and `networkUnavailableToast`, which Task 13 removes. At the top, tell the reader that the state word is already shown, so a message
      need not repeat it, and that `{url}` marks a value.
- [ ] **Step 5: Check that no key is missing.** Expected: no output.

```bash
awk '/^  (status|recovery|errors|strip): \{/{f=1;next} /^  \}/{f=0} f' browser/frontend/src/app/waves-copy.ts \
  | grep -oE '^    [a-zA-Z]+:' | tr -d ' :' \
  | while read -r key; do grep -q "\`$key\`" docs/waves/BENCH_STATUS_COPY.md || echo "missing $key"; done
```

- [ ] **Step 6: Run the gates** unit, static, web, docs. Then send the table to the design lead.
- [ ] **Step 7: Commit** `refactor(browser): keep every status message in the copy catalog`

### Task 6: Role names, with no change to any pixel

**Files:**

- Modify: `browser/frontend/src/styles/waves-palette.css`, `soundings-toolbar-feedback.css`,
  `soundings-case.css` (same folder), `browser/frontend/scripts/soundings/contrast.mjs`
- Test: `browser/frontend/e2e/web/toolbar-button-affordance.test.mjs`

**Interfaces:**

- Produces: the role names below. Every later stylesheet uses them.

| Old                                              | New                       |
| ------------------------------------------------ | ------------------------- |
| `--waves-stage-canvas`                           | `--waves-stage`           |
| `--waves-surface`, `--waves-drawer-surface`      | `--waves-surface`         |
| `--waves-separator`                              | `--waves-line`            |
| `--waves-title-ink`                              | `--waves-text`            |
| `--waves-secondary-ink`                          | `--waves-muted-text`      |
| `--waves-action`, `--waves-active-tab-indicator` | `--waves-signal`          |
| `--waves-action-ink`                             | `--waves-on-signal`       |
| `--waves-error-ink`                              | `--waves-failure`         |
| `--waves-recovery-surface`                       | `--waves-failure-surface` |
| none                                             | `--waves-warning`         |

`--waves-focus-ring`, `--waves-shell-material`, and `--waves-contrast-bg`/`-fg` keep their names. The
eighteen raw colours at the top of the file change prefix from `--waves-` to `--p-`.

- [ ] **Step 1: Change `pairs` in `contrast.mjs` first**

```js
const pairs = [
  ['text', 'stage', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'failure-surface', 4.5],
  ['muted-text', 'stage', 4.5],
  ['muted-text', 'surface', 4.5],
  ['on-signal', 'signal', 4.5],
  ['signal', 'stage', 4.5],
  ['signal', 'surface', 4.5],
  ['failure', 'stage', 4.5],
  ['failure', 'surface', 4.5],
  ['failure', 'failure-surface', 4.5],
  ['warning', 'stage', 4.5],
  ['warning', 'surface', 4.5],
  ['line', 'stage', 3],
  ['line', 'surface', 3],
  ['focus-ring', 'stage', 3],
  ['focus-ring', 'surface', 3],
  ['focus-ring', 'failure-surface', 3]
];
```

- [ ] **Step 2: Run it.** `node browser/frontend/scripts/run-soundings-visual.mjs`. Expected: FAIL,
      `Invalid color for text`.
- [ ] **Step 3: Rename** in the three stylesheets and in the affordance test's `selected` pattern
      (`--waves-signal`). Add `--waves-warning`: `#8A5A1E` in light, `#F2C265` in dark,
      `var(--waves-contrast-fg)` in high contrast, `CanvasText` in forced colours. In forced colours set
      `--waves-signal: Highlight` and `--waves-on-signal: HighlightText`. `ButtonFace` cannot be the
      signal: it equals `Canvas`, so the new pairs would measure 1:1.
- [ ] **Step 4: Run the gates** rendered, web, static. Expected: `Soundings matched`, with no file changed
      under `visual-baselines/`.
- [ ] **Step 5: Commit** `refactor(browser): name the host colour roles after the Bench design`

### Task 7: A Theme control that reaches both windows

**Files:**

- Modify: in `browser/frontend/src/app/`: `host-accessibility.ts`, `library-preferences-controller.ts`,
  `browser-presenter.ts`, `waves-copy.ts`, `shell/application-surfaces-template.ts`
- Modify: `browser/frontend/e2e/web/waves-page.mjs`
- Test: in `browser/frontend/src/app/`: `library-preferences-controller.test.ts`,
  `developer-tools-workspace.test.ts`, `developer-tools-bridge.test.ts`; and
  `browser/frontend/e2e/web/display-preferences.test.mjs`

**Interfaces:**

- Produces: `HostAccessibility = Pick<ApplicationSettingsV1, 'theme' | 'highContrast' | 'reducedMotion'>`.
  `applyHostAccessibility(root, settings)` also sets `root.dataset.hostTheme`. The control is
  `#preference-theme`, with values `system`, `dark`, `light`. Driver: `savePreferences({ theme })`.
- Produces: `WAVES_COPY.preferences.theme: 'Theme'`, `themeSystem: 'Match the system'`,
  `themeNight: 'Night'`, `themeDay: 'Day'`.

- [ ] **Step 1: Write the failing unit tests**

```ts
it('saves the chosen theme and applies it at once', async () => {
  // mount and init as in 'persists host-only preferences …'
  theme.value = 'dark';
  save.click();
  await vi.waitFor(() => expect(store.snapshot()?.settings.theme).toBe('dark'));
  expect(document.documentElement.dataset.hostTheme).toBe('dark');
  expect(onAccessibilityChange).toHaveBeenLastCalledWith({
    theme: 'dark',
    highContrast: false,
    reducedMotion: false
  });
});
// developer-tools-workspace.test.ts
it('applies the host theme in the Tools window', () => {
  renderDeveloperToolsState(root, {
    ...state,
    accessibility: { theme: 'light', highContrast: false, reducedMotion: false }
  });
  expect(document.documentElement.dataset.hostTheme).toBe('light');
});
```

- [ ] **Step 2: Write the failing web test** in `display-preferences.test.mjs` (Review Focus 5)

```js
test('a chosen theme beats the system in both windows, and follows later changes', async (t) => {
  const { page, waves } = await openHost(t, { colorScheme: 'dark' });
  const child = await openToolsWindow(page, waves);
  for (const theme of ['light', 'dark', 'system']) {
    await waves.savePreferences({ theme });
    for (const surface of [page, child])
      await expect(surface.locator('html')).toHaveAttribute('data-host-theme', theme);
  }
});
```

- [ ] **Step 3: Run both.** Expected: FAIL; the select does not exist.
- [ ] **Step 4: Implement.** Put the select after "Handset display scale" in the existing view.
      `readPreferences` reads it. `applyPresentationPreferences` passes all three settings to
      `applyHostAccessibility` and stops writing `hostTheme` itself. The presenter's default takes `theme`
      from `DEFAULT_APPLICATION_STATE_V1.settings.theme`.
- [ ] **Step 5: Re-record.** Changes: `1024-preferences-host`, `1024-reset-confirmation-host`,
      `1024-night-preferences-host`. Region: the Preferences form only.
- [ ] **Step 6: Run the gates** unit, static, web, rendered.
- [ ] **Step 7: Commit** `feat(browser): add a Theme choice that reaches the Tools window`

### Task 8: Night and Day on every surface

**Files:**

- Modify: `browser/frontend/src/styles/waves-palette.css`, `browser/frontend/src/tokens.css`,
  `browser/frontend/src/styles.css`, `browser/frontend/src/styles/soundings-toolbar-feedback.css`
- Modify: `browser/frontend/scripts/responsive-shell.mjs`, `browser/frontend/README.md`,
  `docs/waves/SOUNDINGS_PALETTE.md`, `browser/frontend/visual-baselines/*-host.png`
- Delete: `browser/frontend/src/vendor/win95/` (nothing imports it)
- Create: `browser/frontend/e2e/web/theme-coverage.test.mjs`, `browser/frontend/e2e/web/raw-colours.test.mjs`

**Interfaces:**

- Consumes: role names (Task 6), `savePreferences({ theme, highContrast })` (Task 7).
- Produces: every `--color-*` token except the LCD, device, bezel, and shadow constants is an alias of a
  role. `--host-*`, `--status-*`, and `--panel-*` keep pointing at `--color-*`.

- [ ] **Step 1: Write the failing coverage test**

```js
const SURFACES = [
  [
    'deck',
    async () => {},
    {
      body: 'stage',
      '.browser-chrome': 'surface',
      '.stage-heading': 'stage',
      '.status-bar': 'surface'
    }
  ],
  [
    'library',
    (w) => w.openLibrary(),
    { '#library-surface': 'stage', '.library-section': 'surface' }
  ],
  [
    'preferences',
    (w) => w.openPreferences(),
    { '#preferences-surface': 'stage', '.preferences-grid fieldset': 'surface' }
  ],
  [
    'tools',
    (w) => w.openTools('transport'),
    { '.developer-tools-workspace': 'surface', '.developer-tools-toolbar': 'stage' }
  ],
  [
    'failure',
    (w) => w.openAddress('http://fixtures.test/missing'),
    { '.phase-bar-slot': 'failure-surface' }
  ]
];
// Explicit themes run on the opposite system theme, so a pass proves the choice wins.
for (const [theme, colorScheme] of [
  ['light', 'dark'],
  ['dark', 'light'],
  ['system', 'dark']
])
  for (const highContrast of [false, true])
    for (const [name, show, roles] of SURFACES)
      test(`${name} follows ${theme}${highContrast ? ' in high contrast' : ''}`, async (t) => {
        const { page, waves } = await openHost(t, { colorScheme });
        await waves.savePreferences({ theme, highContrast });
        await show(waves);
        for (const [selector, role] of Object.entries(roles))
          assert.equal(await background(page, selector), await roleColour(page, role), selector);
        assert.deepEqual(await contrastViolations(page), []); // axe, rule color-contrast only
      });
```

Add the same check for the Tools window, where `body.developer-tools-window` is `stage`, over its six
tabs. Also assert `getComputedStyle(document.documentElement).colorScheme` is `light` or `dark` to
match, so selects and scrollbars follow. Reduced motion gives every element a 0.01 ms transition, so wait
two animation frames before reading a colour, and use one probe element per role with `transition: none`.

- [ ] **Step 2: Write the failing colour check** in `raw-colours.test.mjs`: no raw colour (`#rgb`,
      `rgb(`, `hsl(`, `oklch(` and the like, after removing comments) in any stylesheet under `src/`, except
      `waves-palette.css` and lines in `tokens.css` that match
      `/^\s*--color-(lcd|device|bezel|shadow|highlight-faint)[\w-]*:/`.
- [ ] **Step 3: Run both.** Expected: FAIL. Most surfaces are light in dark, and `tokens.css` has raw
      `oklch` values.
- [ ] **Step 4: Put the spec's "Starting colours" in the palette.** Name the raw colours
      `--p-day-<role>` and `--p-night-<role>`. Every value is the spec's, except four that fail the gate.
      Hue is kept and lightness moved (D6):

| Value                  | Spec      | Worst ratio     | Start with |
| ---------------------- | --------- | --------------- | ---------- |
| Night line             | `#333E42` | 1.41, needs 3   | `#5D7178`  |
| Day line               | `#C8C3B5` | 1.46, needs 3   | `#90866B`  |
| Day signal, focus ring | `#0E7C72` | 4.21, needs 4.5 | `#0D766D`  |
| Day failure            | `#B5402F` | 4.49, needs 4.5 | `#B4402F`  |

The gate is the referee: if it reports a lower ratio, move lightness further. These four, with the
aliases in Step 5, passed the gate and every case in Step 1 in a throwaway copy. The handset case keeps
its own raw colours, renamed `--p-case-*`. Each theme block also sets `color-scheme`.

- [ ] **Step 5: Flip the aliases in `tokens.css`** and delete its `color-scheme: light`

| Role                                    | Tokens that now point at it                                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--waves-stage`                         | `--color-canvas`, `-surface`, `-accent-soft`, `-idle-bg`, `-loading-bg`, `-success-bg`                                                                                        |
| `--waves-surface`                       | `--color-chrome-top`, `-chrome-bottom`, `-surface-raised`, `-focus-outer`, `-warning-bg`                                                                                      |
| `--waves-line`                          | `--color-divider`, `-divider-strong`                                                                                                                                          |
| `--waves-text`                          | `--color-ink`, `-idle-ink`                                                                                                                                                    |
| `--waves-muted-text`                    | `--color-muted`, `-disabled`, `-idle-signal`                                                                                                                                  |
| `--waves-signal`                        | `--color-accent`, `-accent-deep`, `-focus-soft`, `-loading-ink`, `-loading-signal`, `-success-ink`, `-success-signal`                                                         |
| `--waves-on-signal`                     | `--color-accent-ink`                                                                                                                                                          |
| `--waves-failure` / `-failure-surface`  | `--color-danger`, `-danger-ink` / `--color-danger-bg`                                                                                                                         |
| `--waves-warning`, `--waves-focus-ring` | `--color-warning`, `--color-focus`                                                                                                                                            |
| Mixes, never under text                 | `--color-accent-hover: color-mix(in srgb, var(--waves-signal) 86%, var(--waves-text))`; `--color-highlight-medium: color-mix(in srgb, var(--waves-surface) 55%, transparent)` |

- [ ] **Step 6: Remove the exceptions.** In `soundings-toolbar-feedback.css`: the block that forces
      `.stage-heading` light, and the two dark rules that turn the failure bar back to `surface`. In
      `styles.css`: `html[data-high-contrast='true'] { --host-border … }`. In `responsive-shell.mjs`: the
      `rgb(233, 239, 234)` assertion. Delete `vendor/win95/` and its README paragraph.
- [ ] **Step 7: Write the final values** into a table in `SOUNDINGS_PALETTE.md`, with each measured ratio
      from the gate's printed table and the spec value it replaced.
- [ ] **Step 8: Re-record.** Changes: all 28 host captures, everywhere outside the LCD. Also run
      `WAVES_VISUAL_OUTPUT_DIR=<absolute dir> node browser/frontend/scripts/run-soundings-visual.mjs --progress`
      and give the design lead every old view at Night. Fix what is unreadable. Do not polish the toolbar,
      stage, failure bar, or footer: slices 2a and 2b replace them.
- [ ] **Step 9: Run the gates** unit, static, web, rendered, docs.
- [ ] **Step 10: Commit** `feat(browser): theme every surface from one set of colour roles`

### Task 9: The new names

**Files:**

- Modify: in `browser/frontend/src/app/`: `waves-copy.ts`, `engine-debug-view-model.ts`,
  `developer-tools-bridge.ts`, `favorites/favorite-import-export.ts`, `favorites/favorite-model.ts`; and
  `browser/frontend/devtools.html`
- Modify: `browser/frontend/e2e/web/waves-page.mjs` (`NAMES` only), `browser/README.md`,
  `browser/frontend/README.md`, `browser/ENGINE_DEBUG_INSPECTOR.md`, the host captures
- Create: `browser/frontend/src/app/waves-copy.test.ts`

**Interfaces:**

- Produces: `NAMES = { …, tools: 'Tools', go: 'Go', bundled: 'Bundled', events: 'Events' }`.
  `collectCopy(catalog: object, skip: readonly string[] = []): string[]` and `RETIRED` in
  `waves-copy.test.ts`, reused by Task 14.

- [ ] **Step 1: Write the failing test.** `collectCopy` walks the catalog and calls functions with the
      arguments `('x', 'x')`.

```ts
const RETIRED =
  /Developer [Tt]ools|Inspector|Local (?:mode|example|Example|fixtures)|Mode to Local|^Examples$|^Load$|^Return$|Change route/;
it('uses no retired name outside status copy', () => {
  const later = ['status', 'statusPrefix', 'recovery']; // Task 14 covers these
  expect(collectCopy(WAVES_COPY, later).filter((text) => RETIRED.test(text))).toEqual([]);
});
it('uses the Bench names', () => {
  expect(WAVES_COPY.shell).toMatchObject({
    go: 'Go',
    loadLocal: 'Go',
    localMode: 'Bundled',
    inspector: 'Tools',
    developerTools: 'Tools'
  });
  expect(WAVES_COPY.inspector.tab).toBe('Events');
  expect(WAVES_COPY.navigation).toMatchObject({
    changeRoute: 'Edit address',
    returnToDeck: 'Dismiss'
  });
});
```

- [ ] **Step 2: Run it.** `pnpm --dir browser/frontend exec vitest run src/app/waves-copy.test.ts`.
      Expected: FAIL.
- [ ] **Step 3: Apply these words.** Update unit tests that quote an old one.

| Key                                                                   | New text                                                                                                                                                          |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shell.utilityRail`                                                   | Close Tools                                                                                                                                                       |
| `shell.developerToolsActions`, `developerToolsPanels`                 | Tools actions; Tools panels                                                                                                                                       |
| `shell.localExample`, `localExampleNotes`                             | Bundled example; Bundled example notes                                                                                                                            |
| `shell.routeLocalFixtures`                                            | Bundled decks                                                                                                                                                     |
| `shell.welcomeModes`                                                  | Bundled browses example decks with no network required. Network fetches real WML through a WAP gateway.                                                           |
| `shell.tryLocalExamples`                                              | Try Bundled Examples                                                                                                                                              |
| `shell.troubleshootingBody`                                           | No network available? Switch Mode to Bundled to keep browsing example decks without a WAP gateway.                                                                |
| `inspector.title`, `start`                                            | Engine Events; Start                                                                                                                                              |
| `inspector.captureControls`, `inspectorOff`, `accounting`             | Event capture controls; Event capture off.; Event capacity and gap accounting                                                                                     |
| `engine-debug-view-model.ts` messages                                 | "Inspector" becomes "Events", except: "an Inspector surface is visible" becomes "the Events tab is visible", and "The Inspector stopped" becomes "Events stopped" |
| Favorites messages                                                    | "Local example" becomes "Bundled example"                                                                                                                         |
| Tools window title (`developer-tools-bridge.ts:249`, `devtools.html`) | Waves Tools                                                                                                                                                       |
| Blocked pop-up message (`developer-tools-bridge.ts:268`)              | The Tools window was blocked. Allow pop-ups and try again.                                                                                                        |

- [ ] **Step 4: Re-record.** Changes: all 28 host captures. Region: toolbar labels; in `*-dock-*`, also
      the panel's heading, tabs, and close control.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, story, docs.
- [ ] **Step 6: Commit** `feat(browser): rename Tools, Events, Bundled, Go, Edit address, and Dismiss`

### Task 10: The Tools command

**Files:**

- Modify: `browser/src-tauri/src/application_commands.rs`,
  `browser/frontend/src/app/application-command-bridge.ts`, `browser/README.md`
- Regenerate: `browser/contracts/generated/application-commands.ts`
- Test: the tests in `application_commands.rs`; `browser/frontend/src/app/application-command-bridge.test.ts`,
  `application-command-registry.test.ts`; `browser/frontend/e2e/web/tool-visibility-source.test.mjs`;
  `browser/frontend/scripts/check-rendered-accessibility.mjs`

**Interfaces:**

- Produces: `COMMAND_TOOLS: &str = "app.tools"`, label `"Tools"`, same group and shortcuts.
  `COMMAND_INSPECTOR` and `app.inspector` are gone. The command now toggles the panel; it no longer
  selects a tab. Nothing saves the id.

- [ ] **Step 1: Write the failing tests.** In Rust, replace `COMMAND_INSPECTOR` in both tests and add

```rust
let tools = command_by_id("app.tools").expect("tools command");
assert_eq!(tools.label, "Tools");
assert!(command_by_id("app.inspector").is_none());
```

In `application-command-bridge.test.ts` the row becomes
`['app.tools', '#btn-inspector', { key: 'i', ctrlKey: true, shiftKey: true }]`. In
`tool-visibility-source.test.mjs`, replace the Inspector shortcut test:

```js
test('the Tools shortcut toggles the panel, and leaves Preferences first', async (t) => {
  const { page, waves } = await openStory(t);
  const key = (await onMac(page)) ? 'Meta+Alt+i' : 'Control+Shift+i';
  await waves.openPreferences();
  await waves.control('preferencesSave').press(key);
  await expect(waves.control('preferencesView')).toBeHidden();
  await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'true');
  await waves.control('deck').press(key);
  await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'false');
});
```

- [ ] **Step 2: Run them.** `cd browser/src-tauri && cargo test --locked application_commands`.
      Expected: FAIL, no command `app.tools`.
- [ ] **Step 3: Implement** in Rust, then `pnpm --dir browser run contracts:codegen`. In the bridge, map
      `'app.tools': '#btn-inspector'`.
- [ ] **Step 4: Replace the shortcut block** in `check-rendered-accessibility.mjs` (lines 829 to 861)
      with the same toggle check from a closed panel.
- [ ] **Step 5: Run the gates** unit, static, web, rendered, docs, plus
      `cd browser/src-tauri && cargo fmt --check && cargo test --locked`. Stage the generated file, then run
      `pnpm --dir browser run contracts:check` and `pnpm --dir browser run tauri:schemas:check`. No capture
      changes.
- [ ] **Step 6: Commit** `feat(browser): replace the Inspector command with a Tools toggle`

### Task 11: Key echoes are announced, not status

**Files:**

- Modify: `browser/frontend/src/app/keyboard-intent-router.ts`, `browser-presenter.ts`,
  `browser-controller.ts` (same folder)
- Modify: `browser/frontend/e2e/native/waves-driver.mjs`, `browser/frontend/e2e/native/scenarios/authentication.mjs`
- Test: `browser/frontend/src/app/keyboard-intent-router.test.ts`, `navigation-announcement.test.ts`;
  `browser/frontend/e2e/web/form-login-journey.test.mjs`, `input-equivalence.test.mjs`;
  `browser/frontend/e2e/native/waves-driver.test.mjs`, `scenarios/authentication.test.mjs`

**Interfaces:**

- Produces: `BrowserPresenter.announce(message: string): void`, public; writes only to
  `#live-announcer`. `KeyboardIntentRouterDependencies.announce(message: string): void`.
  Native driver: `waitForAnnouncement(expected: string): Promise<string>`.

- [ ] **Step 1: Write the failing tests**

```ts
// keyboard-intent-router.test.ts; createDeps gains announce: vi.fn()
it('announces key echoes and posts only outcomes as status', async () => {
  const deps = createDeps({ navigateBackWithFallback: async () => 'none' as const });
  const router = new KeyboardIntentRouter(deps);
  await router.handleButtonKey('down');
  router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
  router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true }));
  await router.whenIdle();
  expect(deps.announce.mock.calls).toEqual([['Handled key: down'], ['Keyboard: up']]);
  expect(deps.setStatus.mock.calls).toEqual([[WAVES_COPY.status.keyboardBackNone]]);
});
// navigation-announcement.test.ts, replacing 'presents the private editing status on both …'
it('announces a private edit without touching status', () => {
  presenter.announce(WAVES_COPY.status.privateInputEdit);
  expect(refs.liveAnnouncerEl.textContent).toBe('Editing private input.');
  expect(presenter.getStatus()).toBe('');
});
```

In the same router file, the two private-edit tests now assert on `announce`.

- [ ] **Step 2: Run them.** Expected: FAIL, `deps.announce` was not called.
- [ ] **Step 3: Implement.** `handledKey`, `keyboard(...)`, and `privateInputEdit` go through `announce`.
      Back outcomes and the Tools opened and hidden messages stay with `setStatus`. The timeline needs no
      change: `runAction` already records each key.
- [ ] **Step 4: Re-point the readers of echoes.** `input-equivalence` `checkpoint` and
      `form-login-journey` `privatePin` read the announcer. `privatePin` also asserts that the status does
      not contain `Editing private input.`. `authentication.mjs:34` calls
      `waitForAnnouncement('Keyboard: down')`.
- [ ] **Step 5: Run the gates** unit, static, web, story, native, rendered. Stories that check
      `liveAnnouncement` pass unchanged. No capture changes.
- [ ] **Step 6: Commit** `fix(browser): announce key echoes without posting them as status`

### Task 12: The strip's rules

The rules run, and the stories can read them. Nothing is drawn yet.

**Files:**

- Create: `browser/frontend/src/app/strip/strip-state.ts`, `strip-state.test.ts` (same folder)
- Modify: in `browser/frontend/src/app/`: `browser-presenter.ts`, `browser-controller.ts`,
  `startup-network-probe.ts`, `library-preferences-controller.ts`, `session-recovery-controller.ts`,
  `browser-application.ts`; and `browser/frontend/src/main.ts`,
  `browser/frontend/src/test-support/waves-story-observation.ts`
- Test: the matching `*.test.ts`; `browser/frontend/e2e/web/session-recovery.test.mjs`

**Interfaces:**

- Consumes: `presenter.announce` (Task 11); the copy keys from Task 5.
- Produces:

```ts
// strip/strip-state.ts
export type BootPhase = 'booting' | 'shell-ready' | 'engine-ready' | 'deck-ready'; // moved here; presenter re-exports it
export type StripLevel = 'routine' | 'notice' | 'error';
export type StripNavigation = 'none' | 'loading' | 'loaded' | 'stopped' | 'failed'; // the trace's status in slice 2b
export type StripWord = 'starting' | 'ready' | 'loading' | 'loaded' | 'stopped' | 'failed';
export interface StripMessage { text: string; level: StripLevel; source?: string }
export interface StripState { bootPhase: BootPhase; navigation: StripNavigation; message: StripMessage | null }
export interface StripView { word: StripWord; text: string; level: StripLevel }
export const postStripMessage = (current: StripMessage | null, next: StripMessage): StripMessage;
export const clearStripMessage = (current: StripMessage | null, source?: string): StripMessage | null;
export const nextStripNavigation = (current: StripNavigation, previous: NavigationStatus, next: NavigationStatus): StripNavigation; // NavigationStatus = HostSessionState['navigationStatus']
export const stripView = (state: StripState): StripView;
// browser-presenter.ts
setStatus(message: string, level?: StripLevel, source?: string): void; // default level: 'error' if inferStatusTone says so, else 'routine'
clearStatus(source?: string): void; // no source: clears anything
getStrip(): StripView;
```

`getStatus()` still returns the last message posted, shown or not. Story evidence gains
`strip: StripView` and `postStatus(message: string, level?: StripLevel): void`.

- [ ] **Step 1: Write the failing rule tests** in `strip-state.test.ts`

```ts
it.each([
  ['routine', 'routine', 'next'],
  ['routine', 'notice', 'next'],
  ['routine', 'error', 'next'],
  ['notice', 'routine', 'current'],
  ['notice', 'notice', 'next'],
  ['notice', 'error', 'next'],
  ['error', 'routine', 'current'],
  ['error', 'notice', 'current'],
  ['error', 'error', 'next']
] as const)('%s then %s shows the %s message', (first, second, shown) => {
  const result = postStripMessage(
    { text: 'current', level: first },
    { text: 'next', level: second }
  );
  expect(result.text).toBe(shown);
});
it('clears by source only when the source matches', () => {
  const message = { text: 'Error: x', level: 'error', source: 'export-timeline' } as const;
  expect(clearStripMessage(message, 'snapshot')).toBe(message);
  expect(clearStripMessage(message, 'export-timeline')).toBeNull();
  expect(clearStripMessage(message)).toBeNull();
});
it.each([
  ['none', 'idle', 'loading', 'loading'],
  ['loading', 'loading', 'loaded', 'loaded'],
  ['loading', 'loading', 'error', 'failed'],
  ['loading', 'loading', 'idle', 'stopped'],
  ['stopped', 'loaded', 'loaded', 'stopped'],
  ['failed', 'error', 'loaded', 'loaded'],
  ['none', 'idle', 'idle', 'none']
] as const)('%s, %s to %s becomes %s', (current, previous, next, expected) => {
  expect(nextStripNavigation(current, previous, next)).toBe(expected);
});
it.each([
  ['booting', 'none', 'starting'],
  ['shell-ready', 'none', 'starting'],
  ['engine-ready', 'none', 'ready'],
  ['engine-ready', 'loading', 'loading'],
  ['deck-ready', 'stopped', 'stopped']
] as const)('boot %s with navigation %s reads %s', (bootPhase, navigation, word) => {
  expect(stripView({ bootPhase, navigation, message: null })).toEqual({
    word,
    text: '',
    level: 'routine'
  });
});
```

- [ ] **Step 2: Write the failing behaviour tests** in the presenter, controller, probe, library, and
      recovery test files

```ts
it('keeps an error on the strip but still announces the routine message', () => {
  presenter.setStatus('Error: boom');
  presenter.setStatus('Snapshot refreshed.');
  expect(presenter.getStrip()).toMatchObject({ text: 'Error: boom', level: 'error' });
  expect(refs.liveAnnouncerEl.textContent).toBe('Snapshot refreshed.');
});
it('keeps a saved-state warning through the first deck', () => {
  // Review Focus 1
  presenter.setStatus(WAVES_COPY.recovery.stateReset, 'notice');
  presenter.setSnapshot(snapshot({ activeCardId: 'home' }));
  presenter.setStatus(WAVES_COPY.status.loadedLocalDeck('Basic Navigation'));
  expect(presenter.getStrip().text).toBe(WAVES_COPY.recovery.stateReset);
});
it('clears on a different card, then posts that card’s script messages as one', () => {
  presenter.setSnapshot(snapshot({ activeCardId: 'a' }));
  presenter.setStatus('Error: old');
  presenter.setSnapshot(
    snapshot({
      activeCardId: 'b',
      lastScriptDialogRequests: [
        { type: 'alert', message: 'One' },
        { type: 'alert', message: 'Two' }
      ]
    })
  );
  const { scriptDialogAlert } = WAVES_COPY.status;
  expect(presenter.getStrip()).toMatchObject({
    text: `${scriptDialogAlert('One')} ${scriptDialogAlert('Two')}`,
    level: 'notice'
  });
});
it('drops a field error once the engine stops reporting it', () => {
  // Review Focus 2
  presenter.setSnapshot(snapshot({ lastRuntimeFailureCode: 'WML_INPUT_FORMAT_REJECTED' }));
  expect(presenter.getStrip().level).toBe('error');
  presenter.setSnapshot(snapshot({ lastRuntimeFailureCode: undefined }));
  expect(presenter.getStrip().text).toBe('');
});
it('shows a successful export after a failed one', async () => {
  // Review Focus 3; controller test
  save.mockRejectedValueOnce(new Error('Unable to save timeline.')).mockResolvedValueOnce(true);
  await clickExport();
  expect(presenter.getStrip().level).toBe('error');
  await clickExport();
  expect(presenter.getStrip().text).toBe(WAVES_COPY.status.exportedTimeline);
});
it('Dismiss replaces the failure', async () => {
  // controller test, after a load that failed
  document.querySelector<HTMLButtonElement>('#btn-navigation-return')?.click();
  await flushAsyncWork();
  expect(presenter.getStrip()).toMatchObject({
    text: WAVES_COPY.navigation.returnedToDeck,
    level: 'routine'
  });
});
it('a route switch clears a gateway warning', async () => {
  // controller test
  presenter.setStatus('gateway warning', 'notice', 'gateway-check');
  await controllerPrivates(controller).setRunMode('local', { loadLocalOnEnter: false });
  expect(presenter.getStrip().text).toBe(WAVES_COPY.status.localModeEnabled);
});
```

In the probe test, assert `setStatus` was called with `(expectedMessage, 'notice')` and `patchSessionState` was
not called. In the recovery test, assert the offer goes to `announce`, not `notify`. In the library test,
assert `WAVES_COPY.status.preferencesSaved` goes to `announce`, not `notify`. In
`session-recovery.test.mjs`, assert `(await waves.evidence()).strip.text` does not contain the banner's
message.

- [ ] **Step 3: Run them.** Expected: FAIL, `strip-state` not found.
- [ ] **Step 4: Implement the levels.** Everything not listed is `routine`.

| Message                                                                           | Level  | Source             |
| --------------------------------------------------------------------------------- | ------ | ------------------ |
| `status.error` in `withAction`                                                    | error  | the action (below) |
| `navigationFailureStatus`                                                         | error  | `navigation`       |
| Runtime failure, in both the presenter and `applyEngineMutation`, worded the same | error  | `runtime-failure`  |
| `scriptExecutionFailed`                                                           | error  | `script`           |
| Script dialogs in one frame, joined with a space                                  | notice | `script`           |
| `gatewayCheckFailed`                                                              | notice | `gateway-check`    |
| `recovery.stateReset`, `futureState`                                              | notice | none               |
| `recovery.failed`                                                                 | error  | none               |
| `applicationDataFailed`                                                           | error  | `application-data` |
| `developerToolsWindowFailed`                                                      | error  | `tools-window`     |
| `captureFailed`                                                                   | error  | `capture`          |
| Boot failure in `main.ts`                                                         | error  | `bootstrap`        |

When to clear:

- Any message: a navigation phase of `preparing`; the first line of `loadLocalDeck`,
  `handleLoadRawWmlClick`, and `setRunMode`; Dismiss, before it posts; and in `setSnapshot` when a
  previous snapshot exists and its `activeCardId` or `baseUrl` differs, before the announcements.
- By source (D3): `withAction` clears its own action's message before it runs. `keyboard-enter`,
  `handle-key-enter`, and `viewport-click` share the source `activate`, because they are one command to
  the user. The library controller does the same for `application-data`. `setSnapshot` clears
  `runtime-failure` when the engine stops reporting one, which it does on the next edit of the field.

Said elsewhere on screen already, so announced only (D2): the recovery offer (its banner) and
"Preferences saved." (beside the button). `SessionRecoveryControllerOptions` and
`LibraryPreferencesControllerOptions` each gain `announce: (message: string) => void`.

The probe stops patching the session to `error`. The architecture accepts "report only in the strip, as
a warning", and otherwise the strip would read "Failed" over a deck that loaded.

Toasts stay until Task 13. Calls that now also post status pass `announce: false` to `showToast`.

- [ ] **Step 5: Run the gates** unit, static, web, story, rendered. No capture changes.
- [ ] **Step 6: Commit** `feat(browser): rank status messages for the strip`

### Task 13: The strip shows every message; toasts go

**Files:**

- Create: `browser/frontend/src/app/strip/status-strip-view.ts`, `status-strip-view.test.ts`,
  `browser/frontend/src/styles/strip.css`
- Modify: in `browser/frontend/src/app/`: `browser-presenter.ts`, `browser-controller.ts`,
  `startup-network-probe.ts`, `browser-application.ts`, `browser-shell-template.ts`, `waves-copy.ts`,
  `waves-config.ts`, `shell/status-bar-template.ts`, `shell/utility-rail-template.ts`,
  `shell/developer-drawer-template.ts`; and `browser/frontend/src/main.ts`, `styles.css`, `tokens.css`,
  `styles/soundings-toolbar-feedback.css`
- Delete: `browser/frontend/src/components/status-panel.ts`, `primitives/surface-panel.ts`, `index.ts`,
  and their tests; `browser/frontend/e2e/web/flow-timers/footer.mjs`
- Modify: `browser/frontend/scripts/check-rendered-accessibility.mjs`, `responsive-shell.mjs`;
  `browser/frontend/e2e/native/waves-driver.mjs`, `scenarios/resilience.mjs`, and their tests;
  `browser/frontend/e2e/web/waves-page.mjs`, `flow-timers/navigation.spec.mjs`, `theme-coverage.test.mjs`;
  `browser/frontend/README.md`; the host captures
- Test: every unit test whose `createRefs` builds `statusEl` or `toastEl`

**Interfaces:**

- Consumes: `StripView`, `getStrip`, `postStatus` (Task 12); role names (Task 6); `WAVES_COPY.strip`
  and `status.unreachableAdvice` (Task 5).
- Produces: `renderStatusStrip(host: HTMLElement, view: StripView): void`.
  `BrowserShellRefs.statusEl: HTMLElement`; `toastEl` is gone. Markup, in light DOM:

```html
<div id="status" class="status-strip" data-state="failed" data-level="error">
  <strong id="status-state">Failed</strong>
  <span class="status-strip-icon" aria-hidden="true"></span><!-- notice and error only -->
  <span id="status-root" title="the whole message">the message</span>
</div>
```

- [ ] **Step 1: Write the failing view tests** (Review Focus 4)

```ts
it('writes the state word, the level, and the message as text', () => {
  renderStatusStrip(host, {
    word: 'loaded',
    text: 'Script alert("<b>Hi</b>\nyou") shown.',
    level: 'notice'
  });
  expect(host.dataset).toMatchObject({ state: 'loaded', level: 'notice' });
  expect(host.querySelector('#status-state')?.textContent).toBe('Loaded');
  expect(host.querySelector('b')).toBeNull();
  expect(host.querySelector('#status-root')?.getAttribute('title')).toContain('<b>Hi</b>');
  expect(host.querySelector('.status-strip-icon')).not.toBeNull();
});
it('is never empty, and carries no live region', () => {
  renderStatusStrip(host, { word: 'ready', text: '', level: 'routine' });
  expect(host.textContent?.trim()).toBe('Ready');
  expect(host.querySelector('.status-strip-icon')).toBeNull();
  expect(
    host.closest('[aria-live], [role]') ?? host.querySelector('[aria-live], [role]')
  ).toBeNull();
});
```

- [ ] **Step 2: Turn the rendered assertions around.** In `captureDefaultVisual`, replace lines 359 to
      395 (routine status invisible, footer never changes) with

```js
for (const [level, text] of [
  ['routine', 'Snapshot refreshed.'],
  ['notice', 'Script alert("Hi") shown.'],
  ['error', 'Error: ' + 'long '.repeat(1000)]
]) {
  await page.evaluate(
    ([m, l]) => window.__WAVENAV_STORY_EVIDENCE__.postStatus(m, l),
    [text, level]
  );
  await expect(waves.control('status')).toHaveAttribute('data-level', level);
  await expect(waves.control('statusMessage')).toBeVisible();
  const { height } = await waves.control('status').boundingBox();
  assert.ok(height <= 28, `${name}: ${level} stays on one line`);
}
await waves.openExample('basic'); // a load clears the error, which would hide the Health result below
```

Also:

- `responsive-shell.mjs` `failAddress`: wait for `waves.control('failureMessage')`, not a toast. In
  '#762 contrast', measure `#status-state` and `#status-root` at each level instead of `#toast`. In
  '#776 long address', assert that the failure message shows the full text, that the document is no
  wider than 880 px, and that `waves.control('statusMessage')` is hidden (D1).
- `assertDeveloperToolsCommandFeedback`: read Health and Render results from the strip (D2).
- `navigation.spec.mjs`: delete 'routine navigation preserves the footer'; the design reverses it.
- `theme-coverage.test.mjs`: add a `notice` and an `error` strip to the `deck` case.

- [ ] **Step 3: Run the view tests and the rendered gate.** Expected: FAIL.
- [ ] **Step 4: Implement.**
  - The presenter calls `renderStatusStrip` whenever its strip state changes. Keep the footer's height,
    so the handset does not move and the LCD captures stay identical.
  - Delete `showToast`, its queue, `#toast`, `.toast*`, `--toast-*`, `--z-toast`, `--shadow-toast`,
    `toastTtlMs`, and every caller.
  - _One report per failure_ (D1). The failure bar stays until slice 2b and holds the full message. While
    it repeats the strip, hide the strip's message and keep the word "Failed". Change the existing
    `data-repeats-status` rule to target `#status-root` instead of `.status-connection`. Keep the text in
    the DOM; the native driver reads it.
  - _Keep the gateway advice_ (D4). Today `networkUnavailableToast` adds advice the failure message lacks.
    Set a flag in `onNetworkUnavailable`, reset it on phase `preparing`, and while it is set append
    `status.unreachableAdvice` to `navigationFailureStatus`. `matchesRecovery` must accept the longer
    text.
  - Render `.developer-tools-activity` for the detached window only (D2).
  - Delete the two web components and `registerBrowserComponents`. In tests, `statusEl` becomes a plain
    `div`, and `refs.statusMessages` fills from `uiEvents.on('status', …)`.
- [ ] **Step 5: Carry over the toast tests.** List each in the pull request.

| Was                                        | Now                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------- |
| Queues instead of clobbering               | `strip-state.test.ts`: same level replaces; lower does not          |
| 97 identical failures, one notification    | Presenter: 97 equal `setStatus` calls make one live-region mutation |
| 10,000-message burst stays within capacity | Gone; the strip holds one message                                   |
| Recovery discards stale failures           | Controller: a new load clears the error                             |
| Dialog, runtime, and script failure cases  | Same cases, asserting `getStrip()`                                  |
| `main.test.ts` boot failure                | `#status` has level `error` and a text containing `Error:`          |

- [ ] **Step 6: Update the native driver.** Read `#status #status-root` in light DOM, in
      `readStatusText` and the Stop timing script. `tone` is `'error'` when `data-level` is `error`.
      `displayed` checks `#status-root`, then `#navigation-error-message`. `waitForScriptFailure` reads the
      strip. Replace `waitForScriptFailureDismissed` with `waitForScriptFailureCleared`, and in
      `resilience.mjs` call it after the recovery deck loads: the message now stays until then.
- [ ] **Step 7: Re-record.** Changes: all 28 host captures. Region: the left of the footer; in
      `*-dock-*`, also the missing status line; in `*-error-*`, also the missing toast.
- [ ] **Step 8: Run the gates** unit, static, web, rendered, story, native, docs.
- [ ] **Step 9: Commit** `feat(browser): show every message in the status strip and remove toasts`

### Task 14: The reviewed wording

Starts when the design lead has filled "Final wording" in `BENCH_STATUS_COPY.md` (Task 5).

**Files:**

- Modify: `browser/frontend/src/app/waves-copy.ts` (`status`, `statusPrefix`, `recovery`, `errors`, and
  the two `navigation` rows), `docs/waves/BENCH_STATUS_COPY.md`
- Modify, where they quote a changed message: `browser/frontend/e2e/web/waves-page.mjs` (`STATUS_TEXT`);
  `browser/frontend/e2e/native/waves-driver.mjs`, `scenarios/*.mjs`, and their tests; these
  `engine-wasm/examples/source/*.flow.json`: `forms-select-local`, `forms-select-navigation-local`,
  `forms-text-submit-local`, `forms-username-validation`, `history-back-stack`, `missing-fragment`,
  `wml-204-control-validation`, `wml-205-error-recovery`, `wml-301-context-history`,
  `wml-306-policy-recovery`; and unit tests with literal strings
- Regenerate: `engine-wasm/examples/generated/examples.ts`
- Test: `browser/frontend/src/app/waves-copy.test.ts`

**Interfaces:**

- Consumes: `collectCopy` and `RETIRED` (Task 9); the completed table.
- Produces: final copy. No key is renamed.

- [ ] **Step 1: Write the failing tests**

```ts
it('uses no retired name anywhere', () => {
  expect(collectCopy(WAVES_COPY).filter((text) => RETIRED.test(text))).toEqual([]);
});
it('words each message as the review table does', () => {
  // import table from '../../../../docs/waves/BENCH_STATUS_COPY.md?raw'
  for (const { key, final } of parseReviewTable(table)) expect(copyAt(key)).toBe(final);
});
it.each(['error', 'fetchFailed', 'deckParseFailed'] as const)(
  'still reads %s as an error',
  (key) => {
    expect(inferStatusTone(WAVES_COPY.status[key]('x'))).toBe('error');
  }
);
```

`parseReviewTable(markdown): { key: string; final: string }[]` skips rows marked "delete".
`copyAt(key)` calls functions with the `{name}` placeholders in the table.

- [ ] **Step 2: Run them.** Expected: FAIL, listing today's strings.
- [ ] **Step 3: Apply the wording exactly.** Delete rows marked "delete". Change `statusPrefix` in the
      same edit: `inferStatusTone` and `projectHostStatus` match on it. If a row is empty or a placeholder is
      missing, ask; do not fill it in.
- [ ] **Step 4: Update the quoted strings** in the files above, then
      `pnpm --dir engine-wasm/host-sample run examples:generate`.
- [ ] **Step 5: Re-record.** Changes: host captures whose strip wording changed, in the strip only.
- [ ] **Step 6: Run the gates** unit, static, web, rendered, story, native, docs, plus
      `pnpm --dir engine-wasm/host-sample run examples:check` and `pnpm wap-graph:check`.
- [ ] **Step 7: Commit** `feat(browser): apply the reviewed status wording`

---

## Closing the slice

- [ ] `pnpm verify:change --base feat/waves-bench-ui` passes.
- [ ] `pnpm --dir browser/frontend run test:coverage` passes; `verify` runs the tests without coverage.
- [ ] `git grep -nE "toast|wv-status-panel|app\.inspector" -- browser/frontend/src browser/src-tauri/src`
      finds nothing.
- [ ] The native Kannel lane passes once on the slice branch (D5). It needs a push, so the owner
      approves it.
- [ ] The design lead has approved the final captures against "done when": every surface follows Night,
      Day, and high contrast in both windows; no message is invisible or shown twice.
