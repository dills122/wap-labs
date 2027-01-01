import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { createWavesPage, NAMES } from './waves-page.mjs';

const frontendRoot = fileURLToPath(new URL('../../', import.meta.url));

async function openStory(t, query = '') {
  const server = await createServer({
    root: frontendRoot,
    server: { host: '127.0.0.1', port: 0 }
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('browser-story.html' + query, server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return { page, waves: createWavesPage(page) };
}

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
