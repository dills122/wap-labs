import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { createWavesPage } from './waves-page.mjs';

let outDir;
let server;
let browser;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-welcome-layout-'));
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

async function openWelcome(viewport, banner) {
  const page = await browser.newPage({ viewport });
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  if (!(await page.locator('#welcome-help-panel').isVisible())) {
    await createWavesPage(page).control('help').click();
  }
  await expect(page.locator('#welcome-help-panel')).toBeVisible();
  if (banner) {
    await page.evaluate(() => {
      const panel = document.querySelector('#session-recovery');
      panel.hidden = false;
      document.querySelector('#session-recovery-message').textContent =
        'Waves closed unexpectedly. Restore the last sanitized GET location?';
    });
  }
  return page;
}

const rect = (page, selector) =>
  page.locator(selector).evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return { top, bottom };
  });

for (const viewport of [
  { width: 1000, height: 700 },
  { width: 900, height: 560 },
  { width: 600, height: 400 }
]) {
  for (const banner of [false, true]) {
    test(`welcome content stays below header and stage heading at ${viewport.width}x${viewport.height} banner=${banner}`, async () => {
      const page = await openWelcome(viewport, banner);
      try {
        const heading = await rect(page, '.stage-heading');
        const welcome = await rect(page, '#welcome-help-panel');
        const stage = await rect(page, '.handset-stage');
        const chrome = await rect(page, '.browser-chrome');
        assert.equal(chrome.top, 0, 'header must stay pinned to the window top');
        assert.ok(
          welcome.top >= heading.bottom - 0.5,
          `welcome top ${welcome.top} must not sit under the stage heading (bottom ${heading.bottom})`
        );
        assert.ok(welcome.top >= stage.top, 'welcome must not overflow above the stage');
        const scroll = await page.evaluate(() => scrollY);
        assert.equal(scroll, 0, 'window must not scroll');
      } finally {
        await page.close();
      }
    });
  }
}
