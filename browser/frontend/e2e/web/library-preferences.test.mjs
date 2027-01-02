import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';

let outDir;
let server;
let browser;
let page;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-library-preferences-'));
  await build({
    root,
    logLevel: 'warn',
    build: { outDir, rollupOptions: { input: { story: path.join(root, 'browser-story.html') } } }
  });
  server = await preview({ root, build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (outDir) await rm(outDir, { recursive: true, force: true });
});
beforeEach(async () => {
  page = await browser.newPage();
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
});
afterEach(async () => page?.close());

for (const surface of ['library', 'preferences']) {
  test(`${surface} keeps Enter and arrow keys out of the hidden deck`, async () => {
    const deck = () =>
      page.evaluate(() => {
        const { activeCardId, focusedLinkIndex } =
          window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot;
        return [activeCardId, focusedLinkIndex];
      });
    await page.locator(`#btn-${surface}`).click();
    await expect(page.locator(`#${surface}-surface`)).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(page.locator(`#btn-${surface}`)).toBeFocused();
    expect(await deck()).toEqual(['home', 0]);

    await page.locator('#viewport').press('Enter');
    await expect.poll(deck).toEqual(['next', 0]);
  });
}

async function addFavorite() {
  await page.locator('#btn-library').press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('#btn-add-favorite')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#library-favorite-list .library-row')).toHaveCount(1);
}

test('holding Enter on Reset preserves the favorite until a fresh confirmation', async () => {
  await addFavorite();
  await page.keyboard.press('Escape');
  await page.locator('#btn-preferences').press('Enter');
  await page.locator('#btn-request-reset-all').focus();
  await page.keyboard.down('Enter');
  await expect(page.locator('#btn-confirm-reset-all')).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  const favorites = page.locator('#library-favorite-list .library-row');
  await expect(favorites).toHaveCount(1);
  await expect(page.locator('#btn-confirm-reset-all')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(favorites).toHaveCount(0);
});

test('a repeated Enter on Remove preserves the favorite until a fresh press', async () => {
  await addFavorite();
  // Start the hold on a harmless control, then move focus before the repeat.
  await page.locator('#btn-add-favorite').focus();
  await page.keyboard.down('Enter');
  const remove = page.locator('#library-favorite-list').getByRole('button', { name: /Remove/ });
  await remove.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(remove).toHaveCount(1);
  await remove.press('Enter');
  await expect(remove).toHaveCount(0);
});

for (const action of ['cancel', 'confirm']) {
  test(`focus and forward Tab stay in Preferences after ${action}`, async () => {
    await page.locator('#btn-preferences').press('Enter');
    await page.locator('#btn-request-reset-all').press('Enter');
    if (action === 'cancel') await page.keyboard.press('Tab');
    await expect(page.locator(`#btn-${action}-reset-all`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#reset-all-confirmation')).toBeHidden();
    const focusedControl = page.locator('#preferences-surface :focus');
    await expect(focusedControl).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(focusedControl).toBeVisible();
  });
}

test('Escape returns to the Library opener before and after adding a favorite', async () => {
  const library = page.locator('#btn-library');
  await library.press('Enter');
  await page.keyboard.press('Escape');
  await expect(library).toBeFocused();
  await addFavorite();
  await page.keyboard.press('Escape');
  await expect(library).toBeFocused();
});

test('every Library Open button names its example or favorite', async () => {
  await addFavorite();
  for (const list of ['library-example-list', 'library-favorite-list']) {
    const rows = page.locator(`#${list} .library-row`);
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      const title = await row.locator('strong').innerText();
      await expect(row.getByText('Open', { exact: true })).toHaveAccessibleName(`Open ${title}`);
    }
  }
});
