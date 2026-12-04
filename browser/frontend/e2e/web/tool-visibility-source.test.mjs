import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

async function openStory(t) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const server = await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return page;
}

test('Details reveals and focuses Overview, including from Preferences', async (t) => {
  const page = await openStory(t);
  await page.locator('#btn-mode-network').click();
  await page.locator('#fetch-url').fill('http://fixtures.test/missing');
  await page.locator('#btn-fetch-url').click();
  const details = page.locator('#btn-navigation-details');
  for (const fromPreferences of [false, false, true]) {
    if (fromPreferences) await page.locator('#btn-preferences').click();
    await details.press('Enter');
    await expect(page.locator('#devtools-panel-overview')).toBeVisible();
    await expect(page.locator('[data-devtools-value="navigation-status"]')).toBeFocused();
  }
});

test('Inspector shortcut reveals and focuses Inspector from Preferences', async (t) => {
  const page = await openStory(t);
  await page.locator('#btn-preferences').click();
  const mac = await page.evaluate(() => /mac/i.test(navigator.platform));
  await page.locator('#btn-save-preferences').press(mac ? 'Meta+Alt+i' : 'Control+Shift+i');
  await expect(page.locator('#devtools-panel-inspector')).toBeVisible();
  await expect(page.locator('#devtools-tab-inspector')).toBeFocused();
});

test('detached Source reports malformed XML, preserves the deck and reports recovery', async (t) => {
  const page = await openStory(t);
  const evidence = () => page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect());
  const before = await evidence();
  await page.locator('#btn-inspector').click();
  const [child] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('#btn-open-devtools-window').click()
  ]);
  await child.getByRole('tab', { name: 'Source' }).click();
  const input = child.locator('#wml-input');
  const load = child.locator('#btn-load-context');
  const status = child.locator('#developer-tools-host-status');
  await input.fill('<wml>');
  await load.click();
  await expect.poll(async () => (await evidence()).status).toMatch(/malformed xml/i);
  await expect(status).toContainText(/malformed xml/i);
  expect((await evidence()).render).toEqual(before.render);
  expect((await evidence()).snapshot.activeCardId).toBe(before.snapshot.activeCardId);
  await input.fill(
    '<?xml version="1.0"?><!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd"><wml><card id="recovered"><p>Recovered</p></card></wml>'
  );
  await load.click();
  await expect.poll(async () => (await evidence()).status).toMatch(/raw wml loaded/i);
  await expect(status).toContainText(/raw wml loaded/i);
  await expect.poll(async () => (await evidence()).snapshot.activeCardId).toBe('recovered');
});
