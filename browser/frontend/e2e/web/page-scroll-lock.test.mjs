import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';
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
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-scroll-lock-'));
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
afterEach(async () => page?.close());

async function open(width, height, query = '') {
  page = await browser.newPage({ viewport: { width, height } });
  waves = createWavesPage(page);
  await page.goto(new URL('browser-story.html' + query, server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
}

const pageMetrics = () =>
  page.evaluate(() => {
    const root = document.documentElement;
    return {
      docOverflow: root.scrollHeight - innerHeight,
      htmlOverscroll: getComputedStyle(root).overscrollBehaviorY,
      bodyOverscroll: getComputedStyle(document.body).overscrollBehaviorY,
      htmlOverflowY: getComputedStyle(root).overflowY,
      bodyOverflowY: getComputedStyle(document.body).overflowY,
      scrollY: root.scrollTop
    };
  });

for (const [width, height] of [
  [880, 640],
  [1024, 768],
  [1000, 360]
]) {
  for (const query of ['', '?welcome=1']) {
    test(`page never scrolls and bounce is off at ${width}x${height} ${query || 'deck'}`, async () => {
      await open(width, height, query);
      const metrics = await pageMetrics();
      expect(metrics.docOverflow).toBeLessThanOrEqual(0);
      expect(metrics.htmlOverscroll).toBe('none');
      expect(metrics.bodyOverscroll).toBe('none');
      expect(metrics.htmlOverflowY).toBe('hidden');
      expect(metrics.bodyOverflowY).toBe('hidden');

      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 900);
      await page.evaluate(() => window.scrollTo(0, 900));
      expect((await pageMetrics()).scrollY).toBe(0);
      const chrome = await page.locator('.browser-chrome').boundingBox();
      expect(chrome?.y).toBe(0);
    });
  }
}

test('Welcome content scrolls inside the content area while the header stays put', async () => {
  await open(1000, 360, '?welcome=1');
  const stage = page.locator('.handset-stage');
  await page.mouse.move(500, 250);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => stage.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await pageMetrics()).scrollY).toBe(0);
  expect((await page.locator('.browser-chrome').boundingBox())?.y).toBe(0);
});

test('Preferences scrolls inside its surface at the minimum window height', async () => {
  await open(880, 640);
  await waves.openPreferences();
  const surface = waves.control('preferencesView');
  await page.mouse.move(440, 400);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => surface.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await pageMetrics()).scrollY).toBe(0);
  expect((await page.locator('.browser-chrome').boundingBox())?.y).toBe(0);
});

test('very short viewports keep the document scroll fallback so footer controls stay reachable', async () => {
  await open(320, 200);
  const metrics = await page.evaluate(() => {
    const root = document.documentElement;
    return { overflow: root.scrollHeight - innerHeight, overflowY: getComputedStyle(root).overflowY };
  });
  expect(metrics.overflow).toBeGreaterThan(0);
  expect(metrics.overflowY).not.toBe('hidden');
  await page.mouse.move(160, 12);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollTop)).toBeGreaterThan(0);
  await expect(waves.control('scale')).toBeInViewport();
});
