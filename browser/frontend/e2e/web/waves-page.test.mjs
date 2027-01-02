import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { openStory } from './story-page.mjs';
import { NAMES } from './waves-page.mjs';

const frontendRoot = fileURLToPath(new URL('../../', import.meta.url));

test('openExample loads a deck, and loads it again when it is already selected', async (t) => {
  const { waves } = await openStory(t);
  await waves.openExample('basic');
  await waves.control('ok').click();
  await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
  await waves.openExample('basic');
  const { activeExampleKey, snapshot } = await waves.evidence();
  assert.deepEqual([activeExampleKey, snapshot.activeCardId], ['basic', 'home']);
});
test('openExample leaves the Network route, loads another deck once, and waits for it', async (t) => {
  // The delay leaves the last deck's "loaded" status in place while the next deck loads.
  const { page, waves } = await openStory(t, '?host-delay=engineLoadDeckContextFrame:300');
  await waves.switchRoute('network');
  await waves.openTools('timeline');
  await waves.openExample('yourFirstDeck');
  const { session, snapshot } = await waves.evidence();
  assert.deepEqual(
    [session.runMode, snapshot.baseUrl],
    ['local', 'http://local.test/examples/yourFirstDeck.wml']
  );
  const loads = JSON.parse(await page.locator('#timeline').innerText()).filter(
    ({ action, phase }) => /^(?:load|select)-local-example$/.test(action) && phase === 'start'
  );
  assert.equal(loads.length, 1);
});
test('openExample rejects a failed load, of the selected example and of another one', async (t) => {
  const { waves } = await openStory(t);
  // The app refuses to load a deck at zero columns, and keeps the last deck and its "loaded" status.
  await waves.control('columns').fill('0');
  for (const key of ['basic', 'yourFirstDeck']) {
    await assert.rejects(waves.openExample(key), /did not load: Error: viewport cols/);
    const { session, snapshot } = await waves.evidence();
    assert.deepEqual(
      [session.navigationStatus, snapshot.baseUrl],
      ['loaded', 'http://local.test/examples/basic.wml']
    );
  }
  await waves.control('columns').fill('20');
  await waves.openExample('yourFirstDeck');
  const { snapshot } = await waves.evidence();
  assert.equal(snapshot.baseUrl, 'http://local.test/examples/yourFirstDeck.wml');
});
test('openExample rejects when choosing an example leaves the last deck in place', async (t) => {
  const { page, waves } = await openStory(t);
  await page.evaluate(() => {
    addEventListener('change', (event) => event.stopImmediatePropagation(), true);
  });
  await assert.rejects(waves.openExample('yourFirstDeck'), /yourFirstDeck did not load/);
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
test('closeTools waits until the panel is hidden', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openTools('source');
  await page.evaluate(() => {
    const closeLate = (event) => {
      if (!event.isTrusted) return;
      event.stopImmediatePropagation();
      setTimeout(() => event.target.click(), 300);
    };
    addEventListener('click', closeLate, true);
  });
  await waves.closeTools();
  assert.equal(await page.locator('#devtools-panel-source').isVisible(), false);
});
test('forceFailure shows the failure bar without a request, and clearForcedFailure hides it', async (t) => {
  const { waves } = await openStory(t);
  await waves.forceFailure({ title: 'gateway · GATEWAY_TIMEOUT', message: 'Navigation failed' });
  await expect(waves.control('failureTitle')).toHaveText('gateway · GATEWAY_TIMEOUT');
  await expect(waves.control('failureMessage')).toHaveText('Navigation failed');
  await expect(waves.control('recovery')).toBeVisible();
  await expect(waves.control('retry')).toBeVisible();
  assert.equal((await waves.evidence()).session.navigationStatus, 'loaded');
  await waves.clearForcedFailure();
  await expect(waves.control('failure')).toBeHidden();
  await expect(waves.control('recovery')).toBeHidden();
  await expect(waves.control('retry')).toBeHidden();
});
test('failureToast is the error toast inside the recovery panel, and no other toast', async (t) => {
  const { waves } = await openStory(t);
  await expect(waves.control('failureToast')).toHaveCount(0);
  await waves.openAddress('http://fixtures.test/examples/missing.wml');
  await expect(waves.control('failureToast')).toBeVisible();
  await expect(waves.control('recovery').locator('.toast-error')).toHaveCount(1);
  await waves.control('dismiss').click();
  await expect(waves.control('failureToast')).toHaveCount(0);
  await expect(waves.control('toast')).toHaveCount(1);
});
test('timeExampleLoad measures until the chosen deck has loaded', async (t) => {
  const { waves } = await openStory(t, '?host-delay=engineLoadDeckContextFrame:300');
  const elapsed = await waves.timeExampleLoad('yourFirstDeck');
  assert.ok(elapsed >= 300 && elapsed < 5000, `${elapsed} ms`);
  const { snapshot } = await waves.evidence();
  assert.equal(snapshot.baseUrl, 'http://local.test/examples/yourFirstDeck.wml');
  await assert.rejects(waves.timeExampleLoad('nope'), /missing example: nope/);
});
test('control rejects an unknown name', async (t) => {
  const { waves } = await openStory(t);
  assert.throws(() => waves.control('nope'), /unknown Waves control: nope/);
});
test('controls carry the accessible names that NAMES lists', async (t) => {
  const { waves } = await openStory(t);
  await waves.switchRoute('network');
  for (const [control, name] of [
    ['library', NAMES.library],
    ['preferences', NAMES.preferences],
    ['tools', NAMES.tools],
    ['go', NAMES.go],
    ['routeBundled', NAMES.bundled],
    ['routeNetwork', NAMES.network],
    ['address', 'Address']
  ]) {
    await expect(waves.control(control)).toHaveAccessibleName(name);
  }
});

test('rewriting a file that a story page uses does not reload the page', async (t) => {
  const { page, waves } = await openStory(t);
  // A private module stands in for the story fixtures. Rewriting the real ones would also reload the
  // pages of other tests that run at the same time.
  const dir = await mkdtemp(join(frontendRoot, '.reload-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fixture = join(dir, 'fixture.ts');
  await writeFile(fixture, 'export const version = 1;');
  const version = await page.evaluate(
    async (url) => (await import(url)).version,
    `/${basename(dir)}/fixture.ts`
  );
  assert.equal(version, 1);
  await waves.control('ok').click();
  await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');

  let reloads = 0;
  page.on('load', () => (reloads += 1));
  await writeFile(fixture, 'export const version = 2;');
  await page.waitForTimeout(1500);
  assert.equal(reloads, 0);
  assert.equal((await waves.evidence()).snapshot.activeCardId, 'next');
});

// Later slices move or remove these. They may be named in the driver only, and in the one file that
// holds the Bombadil suites' selectors. An id follows "#", or a quote, as in byId('btn-library'). The
// driver's control name "toast" and the favorites file's target kind "local-example" are not ids.
const MOVING =
  /(?:#|(?<!control\(|kind: )['"`])(?:local-example(?!-)|btn-load-local|run-mode|btn-mode-(?:local|network)|btn-fetch-url|fetch-url|btn-library(?!-)|btn-preferences(?!-)|btn-inspector|btn-welcome-toggle|toast|navigation-(?:phase-bar|recovery|error-\w+|correlation-id)|btn-navigation-\w+|handset-scale-select|viewport-cols)\b/;
const FILES = globSync(
  [
    'e2e/*.mjs',
    'e2e/web/**/*.mjs',
    'e2e/bombadil/*.ts',
    'scripts/*.mjs',
    'scripts/soundings/*.mjs',
    '../../engine-wasm/host-sample/scripts/{test-story,measure-waves-baseline}.mjs'
  ],
  { cwd: frontendRoot }
  // keyboard-focus.mjs is left out because its job is to list the Tab order.
).filter(
  (file) => !/(?:waves-page(?:\.test)?|keyboard-focus)\.mjs$|^e2e\/bombadil\/common\.ts$/.test(file)
);
test('the guard sees an id written as a selector or on its own, but not other names', () => {
  for (const source of [
    "page.locator('#btn-library')",
    "byId('btn-library')",
    'document.getElementById("fetch-url")',
    'byId(`navigation-phase-bar`)',
    "byId('toast')",
    "click === 'btn-inspector'",
    "getElementById('navigation-recovery')"
  ]) {
    assert.match(source, MOVING);
  }
  for (const source of [
    "byId('btn-request-reset-all')",
    "byId('library-favorites-summary')",
    "page.locator('#local-example-notes')",
    "byId('local-example-notes')",
    "waves.control('toast')",
    "kind: 'local-example'"
  ]) {
    assert.doesNotMatch(source, MOVING);
  }
});
test('only the driver, or common.ts for Bombadil, names a control that later slices move', () => {
  assert.deepEqual(
    FILES.filter((file) => MOVING.test(readFileSync(join(frontendRoot, file), 'utf8'))),
    []
  );
});

// Tests and gate scripts read the story evidence with waves.evidence(), and the Bombadil suites in common.ts,
// so that a change to the evidence is made in one place. Posting a message through the global is not a read.
const READS_EVIDENCE = /__WAVENAV_STORY_EVIDENCE__(?!\??\.postStatus\()/;
const EVIDENCE_FILES = [...FILES, ...globSync('../../docs/**/*.mjs', { cwd: frontendRoot })];
// Add a file here only if it cannot use those readers, and say why. Take it out when it stops reading.
const EVIDENCE_READERS = [
  // Extractors. Bombadil bundles them into the page, where they read what only their own suite needs.
  'e2e/bombadil/forms.ts',
  'e2e/bombadil/navigation.ts',
  'e2e/bombadil/properties.ts',
  // Waits inside the page, in the visual container, which has no @playwright/test to poll with.
  'scripts/soundings/capture.mjs',
  // Takes the screenshots of the UI inventory from the frontend that it is given, which may be older than the
  // driver. No gate runs it.
  '../../docs/waves/ui-inventory/capture.mjs',
  // Waits and measures inside the page, so that the time Playwright takes is not counted.
  '../../engine-wasm/host-sample/scripts/measure-waves-baseline.mjs',
  // Runs the stories on two pages. The host sample has its own evidence and actions under the same name.
  '../../engine-wasm/host-sample/scripts/test-story.mjs'
];
test('the guard sees a direct read of the story evidence, but not the driver or a posted message', () => {
  for (const source of [
    'window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot',
    'window.__WAVENAV_STORY_EVIDENCE__?.collect()',
    'const bridge = window.__WAVENAV_STORY_EVIDENCE__;',
    "window['__WAVENAV_STORY_EVIDENCE__']"
  ]) {
    assert.match(source, READS_EVIDENCE);
  }
  for (const source of [
    '(await waves.evidence()).snapshot',
    "window.__WAVENAV_STORY_EVIDENCE__.postStatus('Snapshot refreshed.')",
    "window.__WAVENAV_STORY_EVIDENCE__?.postStatus('Snapshot refreshed.')"
  ]) {
    assert.doesNotMatch(source, READS_EVIDENCE);
  }
});
test('only the files listed above read the story evidence themselves', () => {
  assert.deepEqual(
    EVIDENCE_FILES.filter((file) =>
      READS_EVIDENCE.test(readFileSync(join(frontendRoot, file), 'utf8'))
    ).sort(),
    [...EVIDENCE_READERS].sort()
  );
});
