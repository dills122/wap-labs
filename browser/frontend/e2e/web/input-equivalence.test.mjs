import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { createWavesPage, STATUS_TEXT } from './waves-page.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function startOrigin(t) {
  const child = spawn('go', ['run', './testdata/input-equivalence'], {
    cwd: new URL('../../../../wml-server/', import.meta.url),
    stdio: ['pipe', 'pipe', 'inherit']
  });
  const exited = once(child, 'close');
  t.after(async () => {
    child.stdin.end();
    await exited;
  });
  const lines = createInterface({ input: child.stdout });
  const [url] = await Promise.race([
    once(lines, 'line'),
    exited.then(([code]) => {
      throw new Error('Go origin exited before startup: ' + code);
    })
  ]);
  assert.equal(new URL(url).hostname, '127.0.0.1');
  return url;
}

async function checkpoint(page, waves, card, focus, text, announcement) {
  const state = async () => {
    const { activeCardId, focusedLinkIndex } = (await waves.evidence()).snapshot;
    return [activeCardId, focusedLinkIndex];
  };
  await expect.poll(state).toEqual([card, focus]);
  await expect(waves.control('announcer')).toHaveText(announcement);
  await expect(page.locator('[data-canvas-text-fallback]')).toContainText(text);
  const canvas = waves.control('deckCanvas');
  await expect(canvas).toBeInViewport();
  // Exclude the host focus shadow at the LCD edges. Keep the first menu
  // rows (including both focus positions) inside the visible screenshot.
  // The short network layout scrolls its handset stage when a softkey gains
  // focus. Align each sample to the same visible part of the actual canvas.
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const bounds = await canvas.boundingBox();
  const clip = {
    x: Math.round(bounds.x) + 16,
    y: Math.round(bounds.y) + 16,
    width: 200,
    height: 120
  };
  assert.ok(await canvas.evaluate((el, box) =>
    [box.x, box.x + box.width - 1].every((x) =>
      [box.y, box.y + box.height - 1].every((y) => document.elementFromPoint(x, y) === el)
    ), clip), 'all four corners of the LCD crop must be visible');
  const png = await page.screenshot({ clip, animations: 'disabled' });
  return createHash('sha256').update(png).digest('hex');
}

async function runRoute(page, base, input) {
  await page.goto(new URL('browser-story.html', base).href);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
  const waves = createWavesPage(page);
  await waves.switchRoute('network');
  await expect(waves.control('statusMessage')).toContainText(STATUS_TEXT.gatewayReady);
  const url = new URL('/input-equivalence.wml', base).href;
  await waves.openAddress(url);
  const loaded = STATUS_TEXT.loadedNetwork + url;
  const home = await checkpoint(page, waves, 'home', 0, 'Open Menu', loaded);
  const viewport = waves.control('deck');
  let activation = loaded;
  if (input === 'keyboard') {
    await viewport.press('Enter');
    activation = 'Keyboard: enter';
  } else if (input === 'handset') {
    await waves.control('ok').click();
    activation = 'Handset key: enter';
  } else {
    // The origin's first paragraph precedes its link. Locate its painted row
    // in the render list so line wrapping at handset width is accounted for.
    const { render } = await waves.evidence();
    const link = render.draw.find(
      (command) => command.type === 'link' && command.text.includes('Open Menu')
    );
    const lineHeight = await viewport.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    await waves.control('deckCanvas').click({ position: { x: 8, y: (link.y + 0.5) * lineHeight } });
  }
  const menu = await checkpoint(page, waves, 'menu', 0, '1. Login', activation);
  assert.notEqual(menu, home, 'opening the menu must repaint the LCD');

  const keyboard = input === 'keyboard';
  if (keyboard) await viewport.press('ArrowDown');
  else await waves.control('down').click();
  const second = await checkpoint(
    page,
    waves,
    'menu',
    1,
    '2. Register',
    keyboard ? 'Keyboard: down' : 'Handset key: down'
  );
  assert.notEqual(second, menu, 'moving focus must repaint the focused link');
  if (keyboard) await viewport.press('ArrowUp');
  else await waves.control('up').click();
  assert.equal(
    await checkpoint(
      page,
      waves,
      'menu',
      0,
      '1. Login',
      keyboard ? 'Keyboard: up' : 'Handset key: up'
    ),
    menu,
    'Up must restore the menu crop'
  );

  if (keyboard) await viewport.press('Backspace');
  else await waves.control('back').click();
  const back = await checkpoint(
    page,
    waves,
    'home',
    0,
    'Open Menu',
    STATUS_TEXT.backEngine
  );
  assert.equal(back, home, 'Back must restore the original home crop');
  // Both ways back say the same on the strip. The Timeline has the name of the one that ran.
  await waves.openTools('timeline');
  const ways = JSON.parse(await page.locator('#timeline').innerText())
    .filter(({ action, phase }) => phase === 'start' && /^(?:keyboard-backspace|navigate-back)$/.test(action))
    .map(({ action }) => action);
  assert.deepEqual(ways, [keyboard ? 'keyboard-backspace' : 'navigate-back']);
  return { home, menu, second, back };
}

test('origin home, menu focus and Back paint identically across handset input routes', async (t) => {
  const origin = await startOrigin(t);
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'waves-input-equivalence-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  await build({
    root,
    logLevel: 'warn',
    resolve: {
      alias: {
        './deterministic-fixture-fetch': path.join(root, 'e2e/web/input-equivalence-fetch.mjs')
      }
    },
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: { input: { story: path.join(root, 'browser-story.html') } }
    }
  });
  const server = await preview({
    root,
    build: { outDir },
    preview: {
      host: '127.0.0.1',
      port: 0,
      proxy: {
        '^/input-equivalence\\.wml$': { target: origin, changeOrigin: true, rewrite: () => '/' }
      }
    }
  });
  t.after(() => server.close());
  const base = server.resolvedUrls.local[0];
  const browser = await chromium.launch({
    args: ['--disable-partial-raster', '--num-raster-threads=1']
  });
  t.after(() => browser.close());
  let reference;
  for (const input of ['keyboard', 'handset', 'pointer']) {
    const page = await browser.newPage({
      viewport: { width: 880, height: 640 },
      deviceScaleFactor: 1
    });
    try {
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === new URL(base).origin
          ? route.continue()
          : route.abort()
      );
      const crops = await runRoute(page, base, input);
      if (reference) assert.deepEqual(crops, reference, input + ' LCD crops differ from keyboard');
      else reference = crops;
    } finally {
      await page.close();
    }
  }
});
