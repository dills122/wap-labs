import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';

// The desktop window may not shrink below this; the toolbar must hold one clean row there.
const tauriWindow = JSON.parse(
  readFileSync(new URL('../../../src-tauri/tauri.conf.json', import.meta.url), 'utf8')
).app.windows[0];
const MIN = { width: tauriWindow.minWidth, height: tauriWindow.minHeight };
const FULL_LABEL_WIDTH = 1056; // 66rem: labels return when they fit
const UTILITY = [
  ['#btn-library', 'Library'],
  ['#btn-preferences', 'Preferences'],
  ['#btn-inspector', 'Developer Tools']
];
const CONTROLS = [
  '.brand',
  '#btn-back',
  '#btn-reload',
  '.omnibox',
  '.mode-switch',
  '#btn-library',
  '#btn-preferences',
  '#btn-inspector'
];

let outDir;
let server;
let browser;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-toolbar-layout-'));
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

test('Tauri window enforces the supported minimum', () => {
  assert.equal(tauriWindow.resizable, true);
  assert.ok(MIN.width >= 880 && MIN.height >= 640, JSON.stringify(MIN));
  assert.ok(tauriWindow.width >= MIN.width && tauriWindow.height >= MIN.height);
});

async function open(viewport, mode, scheme) {
  const page = await browser.newPage({ viewport, colorScheme: scheme });
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  await page.locator(mode === 'network' ? '#btn-mode-network' : '#btn-mode-local').click();
  return page;
}

const sizes = [
  MIN,
  { width: 1000, height: 700 },
  { width: 1100, height: 700 },
  { width: 1280, height: 800 }
];

for (const mode of ['local', 'network']) {
  for (const scheme of ['light', 'dark']) {
    for (const viewport of sizes) {
      describe(`${mode} ${scheme} ${viewport.width}x${viewport.height}`, () => {
        test('toolbar is one row with no overlap, clipping or horizontal scroll', async () => {
          const page = await open(viewport, mode, scheme);
          try {
            const boxes = [];
            for (const selector of CONTROLS) {
              const box = await page.locator(selector).first().boundingBox();
              assert.ok(box && box.width > 0, `${selector} visible`);
              boxes.push({ selector, ...box });
            }
            const navBox = await page.locator('.nav-toolbar').boundingBox();
            assert.ok(navBox.height <= 56, `single row, got ${navBox.height}px`);
            for (const a of boxes) {
              assert.ok(a.x >= 0 && a.x + a.width <= viewport.width, `${a.selector} inside window`);
              assert.ok(
                a.y >= navBox.y && a.y + a.height <= navBox.y + navBox.height + 1,
                `${a.selector} inside toolbar row`
              );
            }
            const siblings = boxes.filter(
              (b) => !['#btn-back', '#btn-reload'].includes(b.selector)
            );
            for (const [i, a] of siblings.entries()) {
              for (const b of siblings.slice(i + 1)) {
                assert.ok(
                  a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5,
                  `${a.selector} overlaps ${b.selector}`
                );
              }
            }
            const clipped = await page.evaluate(() =>
              [...document.querySelectorAll('.nav-toolbar button')]
                .filter((el) => el.scrollWidth > el.clientWidth + 1)
                .map((el) => el.id)
            );
            assert.deepEqual(clipped, []);
            assert.equal(
              await page.evaluate(() => document.documentElement.scrollWidth),
              viewport.width
            );
            assert.ok(
              await page
                .locator('#btn-up')
                .boundingBox()
                .then((b) => b.y + b.height <= viewport.height),
              'handset keys reachable'
            );
          } finally {
            await page.close();
          }
        });

        test('utility buttons keep accessible names, tooltips and 44px targets', async () => {
          const page = await open(viewport, mode, scheme);
          try {
            for (const [selector, name] of UTILITY) {
              const button = page.locator(selector);
              await expect(button).toHaveAccessibleName(name);
              await expect(button).toHaveAttribute('title', name);
              assert.ok((await button.boundingBox()).width >= 44, `${selector} target width`);
              const label = button.locator('.toolbar-button-label');
              assert.equal(
                await label.isVisible(),
                viewport.width >= FULL_LABEL_WIDTH,
                `${selector} label visibility`
              );
            }
          } finally {
            await page.close();
          }
        });
      });
    }
  }
}

test('toolbar stays keyboard reachable with a visible focus ring at the minimum size', async () => {
  const page = await open(MIN, 'local', 'light');
  try {
    await page.locator('#btn-mode-network').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#btn-library')).toBeFocused();
    const ring = await page.locator('#btn-library').evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    assert.notEqual(ring.style, 'none');
    assert.ok(ring.width >= 2);
    await page.keyboard.press('Enter');
    await expect(page.locator('#btn-library')).toHaveAttribute('aria-expanded', 'true');
  } finally {
    await page.close();
  }
});
