import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { createWavesPage } from './waves-page.mjs';

let outDir;
let server;
let browser;
let page;
let waves;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-first-run-keyboard-'));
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
  waves = createWavesPage(page);
  const url = new URL('browser-story.html', server.resolvedUrls.local[0]);
  url.searchParams.set('welcome', '1');
  await page.goto(url.href);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
});
afterEach(async () => page?.close());

test('Connect to a WAP Server leaves focus in the address field', async () => {
  await page.locator('#btn-connect-network').focus();
  await page.keyboard.press('Enter');
  await expect(waves.control('address')).toBeFocused();
});

test('trying local examples from Network moves focus to the example picker', async () => {
  await page.locator('#btn-connect-network').press('Enter');
  await expect(waves.control('address')).toBeFocused();
  await waves.control('help').press('Enter');
  await page.locator('#btn-try-local-examples').press('Enter');
  await expect(waves.control('example')).toBeFocused();
});

test('Take the Tour leaves focus on the handset viewport', async () => {
  await page.locator('#btn-start-tour').focus();
  await page.keyboard.press('Enter');
  await expect(waves.control('deck')).toBeFocused();
});

test('Escape closes the Developer Tools drawer', async () => {
  const toggle = waves.control('tools');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
});

test('Escape dismisses only the Reset All confirmation, then Preferences', async () => {
  await waves.control('preferences').press('Enter');
  await page.locator('#btn-request-reset-all').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#reset-all-confirmation')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#reset-all-confirmation')).toBeHidden();
  await expect(waves.control('preferencesView')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(waves.control('preferencesView')).toBeHidden();
});

test('Saving Preferences shows visible confirmation until the next edit', async () => {
  await waves.control('preferences').press('Enter');
  const status = page.locator('#preferences-save-status');
  await waves.control('preferencesSave').click();
  await expect(status).toBeVisible();
  await expect(status).toHaveText('Preferences saved.');
  await page.locator('#preference-reduced-motion').click();
  await expect(status).toBeHidden();
});
