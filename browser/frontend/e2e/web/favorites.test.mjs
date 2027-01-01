import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { createWavesPage } from './waves-page.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const url = 'http://fixtures.test/examples/basic.wml';
let browser, server, outDir;

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), 'waves-favorites-'));
  const config = {
    root,
    build: { outDir, rollupOptions: { input: join(root, 'browser-story.html') } }
  };
  await build(config);
  server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

async function openStory(t) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  t.after(() => page.close());
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
  return { page, waves: createWavesPage(page) };
}

async function visit(waves, address) {
  await waves.openAddress(address);
  await expect
    .poll(async () => (await waves.evidence()).snapshot.baseUrl)
    .toBe(address.split('#')[0]);
}

async function save(waves) {
  await waves.openLibrary();
  await waves.control('addFavorite').click();
}

async function exported(page, waves) {
  const pending = page.waitForEvent('download');
  await waves.control('exportFavorites').click();
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'));
}

async function importFile(page, data) {
  await page.locator('#favorites-import-file').setInputFiles({
    name: 'favorites.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data))
  });
}

function card(waves) {
  return expect.poll(async () => (await waves.evidence()).snapshot.activeCardId);
}

test('switching to Examples before Load saves the displayed network deck', async (t) => {
  const { page, waves } = await openStory(t);
  const deck = 'http://fixtures.test/examples/acceptErrorRollback.wml';
  await visit(waves, deck + '#accept-broken');
  await card(waves).toBe('accept-broken');
  await waves.switchRoute('bundled');
  await save(waves);
  const row = waves.control('favorites');
  await expect(row).toContainText(deck);
  await row.getByRole('button', { name: 'Open' }).click();
  await card(waves).toBe('accept-broken');
  await expect(waves.control('routeNetwork')).toHaveAttribute('aria-pressed', 'true');
});

for (const route of ['link', 'fragment']) {
  test('network favorite round-trips the card reached by ' + route, async (t) => {
    const { page, waves } = await openStory(t);
    await visit(waves, route === 'fragment' ? url + '#next' : url);
    if (route === 'link') await waves.control('ok').click();
    await card(waves).toBe('next');
    await save(waves);
    const data = await exported(page, waves);
    assert.equal(data.favorites[0].target.url, url + '#next');
    const list = waves.control('favorites');
    await list.getByRole('button', { name: 'Remove' }).click();
    await importFile(page, data);
    await waves.closeLibrary();
    await visit(waves, url);
    await card(waves).toBe('home');
    await waves.openLibrary();
    await list.getByRole('button', { name: 'Open' }).click();
    await card(waves).toBe('next');
  });
}

for (const choice of ['Replace', 'Keep Both', 'Cancel']) {
  test('duplicate import waits for ' + choice, async (t) => {
    const { page, waves } = await openStory(t);
    await visit(waves, url);
    await save(waves);
    const original = await exported(page, waves);
    const incoming = { ...original.favorites[0], id: 'another-browser-favorite' };
    await importFile(page, { ...original, favorites: [incoming] });
    const button = page.getByRole('button', { name: choice, exact: true });
    await expect(button).toBeVisible();
    await expect(waves.control('favorites').getByText('Open', { exact: true })).toHaveCount(1);
    await button.click();
    const expected =
      choice === 'Cancel'
        ? original.favorites
        : choice === 'Replace'
          ? [incoming]
          : [...original.favorites, incoming];
    assert.deepEqual((await exported(page, waves)).favorites, expected);
  });
}

test('an unloaded Network selection preserves the local favorite and unrelated imports need no choice', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.control('ok').click();
  await card(waves).toBe('next');
  await waves.switchRoute('network');
  await save(waves);
  const local = await exported(page, waves);
  assert.deepEqual(local.favorites[0].target, {
    kind: 'local-example',
    exampleId: 'basic',
    fragment: '#next'
  });
  const incoming = {
    ...local.favorites[0],
    id: 'network-copy',
    target: { kind: 'network', url: url + '#next' }
  };
  await importFile(page, { ...local, favorites: [incoming] });
  await expect(
    waves.control('favorites').locator('button').filter({ hasText: 'Open' })
  ).toHaveCount(2);
  assert.deepEqual((await exported(page, waves)).favorites, [...local.favorites, incoming]);
});

test('Replace preserves a previously kept copy and Cancel discards earlier staged records', async (t) => {
  const { page, waves } = await openStory(t);
  await visit(waves, url);
  await save(waves);
  const original = await exported(page, waves);
  const favorite = original.favorites[0];
  const kept = { ...favorite, id: 'kept-copy' };
  await importFile(page, { ...original, favorites: [kept] });
  await page.getByRole('button', { name: 'Keep Both' }).click();
  await expect(
    waves.control('favorites').locator('button').filter({ hasText: 'Open' })
  ).toHaveCount(2);
  const replacement = { ...favorite, id: 'replacement' };
  await importFile(page, { ...original, favorites: [replacement] });
  await page.getByRole('button', { name: 'Replace' }).click();
  assert.deepEqual((await exported(page, waves)).favorites, [replacement, kept]);
  const unrelated = {
    ...favorite,
    id: 'different-card',
    target: { kind: 'network', url: url + '#next' }
  };
  await importFile(page, { ...original, favorites: [unrelated, favorite] });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  assert.deepEqual((await exported(page, waves)).favorites, [replacement, kept]);
});
