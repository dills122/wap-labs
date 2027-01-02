import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { createWavesPage } from './waves-page.mjs';

const RECOVER_URL = 'http://local.test/examples/yourFirstDeck.wml';
let outDir;
let server;
let browser;
let page;
let waves;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-session-recovery-'));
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
  url.searchParams.set('recover-session-url', RECOVER_URL);
  await page.goto(url.href);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
});
afterEach(async () => page?.close());

const finalUrl = async () => (await waves.evidence()).session.finalUrl;

test('crash recovery banner offers the last address and Reopen loads it', async () => {
  const banner = page.locator('#session-recovery');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('network request');
  // The banner says it, so the strip does not repeat it.
  const offer = await page.locator('#session-recovery-message').textContent();
  expect((await waves.evidence()).strip.text).not.toContain(offer);
  await page.locator('#btn-session-recovery-restore').click();
  await expect(banner).toBeHidden();
  await expect.poll(finalUrl).toContain('yourFirstDeck.wml');
});

test('Not Now dismisses the banner without loading the session', async () => {
  const banner = page.locator('#session-recovery');
  await expect(banner).toBeVisible();
  const before = await finalUrl();
  await page.locator('#btn-session-recovery-dismiss').click();
  await expect(banner).toBeHidden();
  expect(await finalUrl()).toBe(before);
});
