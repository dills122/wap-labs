import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';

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
  return page;
}

async function visit(page, address) {
  await page.locator('#btn-mode-network').click();
  await page.locator('#fetch-url').fill(address);
  await page.locator('#btn-fetch-url').click();
  await expect
    .poll(() => page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.baseUrl))
    .toBe(address.split('#')[0]);
}

async function save(page) {
  await page.locator('#btn-library').click();
  await page.locator('#btn-add-favorite').click();
}

async function exported(page) {
  const pending = page.waitForEvent('download');
  await page.locator('#btn-export-favorites').click();
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'));
}

async function importFile(page, data) {
  await page.locator('#favorites-import-file').setInputFiles({
    name: 'favorites.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data))
  });
}

function card(page) {
  return expect.poll(() =>
    page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId)
  );
}

test('switching to Examples before Load saves the displayed network deck', async (t) => {
  const page = await openStory(t);
  const deck = 'http://fixtures.test/examples/acceptErrorRollback.wml';
  await visit(page, deck + '#accept-broken');
  await card(page).toBe('accept-broken');
  await page.locator('#btn-mode-local').click();
  await save(page);
  const row = page.locator('#library-favorite-list');
  await expect(row).toContainText(deck);
  await row.getByRole('button', { name: 'Open' }).click();
  await card(page).toBe('accept-broken');
  await expect(page.locator('#btn-mode-network')).toHaveAttribute('aria-pressed', 'true');
});

for (const route of ['link', 'fragment']) {
  test('network favorite round-trips the card reached by ' + route, async (t) => {
    const page = await openStory(t);
    await visit(page, route === 'fragment' ? url + '#next' : url);
    if (route === 'link') await page.locator('#btn-enter').click();
    await card(page).toBe('next');
    await save(page);
    const data = await exported(page);
    assert.equal(data.favorites[0].target.url, url + '#next');
    const list = page.locator('#library-favorite-list');
    await list.getByRole('button', { name: 'Remove' }).click();
    await importFile(page, data);
    await page.locator('#btn-library-close').click();
    await visit(page, url);
    await card(page).toBe('home');
    await page.locator('#btn-library').click();
    await list.getByRole('button', { name: 'Open' }).click();
    await card(page).toBe('next');
  });
}

for (const choice of ['Replace', 'Keep Both', 'Cancel']) {
  test('duplicate import waits for ' + choice, async (t) => {
    const page = await openStory(t);
    await visit(page, url);
    await save(page);
    const original = await exported(page);
    const incoming = { ...original.favorites[0], id: 'another-browser-favorite' };
    await importFile(page, { ...original, favorites: [incoming] });
    const button = page.getByRole('button', { name: choice, exact: true });
    await expect(button).toBeVisible();
    await expect(
      page.locator('#library-favorite-list').getByText('Open', { exact: true })
    ).toHaveCount(1);
    await button.click();
    const expected =
      choice === 'Cancel'
        ? original.favorites
        : choice === 'Replace'
          ? [incoming]
          : [...original.favorites, incoming];
    assert.deepEqual((await exported(page)).favorites, expected);
  });
}

test('an unloaded Network selection preserves the local favorite and unrelated imports need no choice', async (t) => {
  const page = await openStory(t);
  await page.locator('#btn-enter').click();
  await card(page).toBe('next');
  await page.locator('#btn-mode-network').click();
  await save(page);
  const local = await exported(page);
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
    page.locator('#library-favorite-list button').filter({ hasText: 'Open' })
  ).toHaveCount(2);
  assert.deepEqual((await exported(page)).favorites, [...local.favorites, incoming]);
});

test('Replace preserves a previously kept copy and Cancel discards earlier staged records', async (t) => {
  const page = await openStory(t);
  await visit(page, url);
  await save(page);
  const original = await exported(page);
  const favorite = original.favorites[0];
  const kept = { ...favorite, id: 'kept-copy' };
  await importFile(page, { ...original, favorites: [kept] });
  await page.getByRole('button', { name: 'Keep Both' }).click();
  await expect(
    page.locator('#library-favorite-list button').filter({ hasText: 'Open' })
  ).toHaveCount(2);
  const replacement = { ...favorite, id: 'replacement' };
  await importFile(page, { ...original, favorites: [replacement] });
  await page.getByRole('button', { name: 'Replace' }).click();
  assert.deepEqual((await exported(page)).favorites, [replacement, kept]);
  const unrelated = {
    ...favorite,
    id: 'different-card',
    target: { kind: 'network', url: url + '#next' }
  };
  await importFile(page, { ...original, favorites: [unrelated, favorite] });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  assert.deepEqual((await exported(page)).favorites, [replacement, kept]);
});
