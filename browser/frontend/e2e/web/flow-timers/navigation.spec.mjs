import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { compareFooter } from './footer.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { minWidth, minHeight } = JSON.parse(
  await readFile(path.join(root, '../src-tauri/tauri.conf.json'))
).app.windows[0];
let temp, origin, previewServer, hostUrl, originUrl;
test.beforeAll(async () => {
  temp = await mkdtemp(path.join(tmpdir(), 'waves-navigation-'));
  const binary = path.join(temp, 'origin');
  execFileSync('go', ['build', '-o', binary, './testdata/flow-timers'], {
    cwd: path.join(root, '../../wml-server')
  });
  origin = spawn(binary, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: origin.stdout });
  const [backend] = await once(lines, 'line', { signal: AbortSignal.timeout(5000) });
  const outDir = path.join(temp, 'dist');
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      outDir,
      emptyOutDir: true,
      target: 'esnext',
      rollupOptions: { input: path.join(root, 'e2e/web/flow-timers/host.html') }
    }
  });
  previewServer = await preview({
    root,
    configFile: false,
    build: { outDir },
    preview: {
      host: '127.0.0.1',
      port: 0,
      proxy: {
        '/origin/': {
          target: backend,
          changeOrigin: true,
          rewrite: (p) => p.slice('/origin'.length)
        }
      }
    }
  });
  const base = previewServer.resolvedUrls.local[0];
  hostUrl = new URL('e2e/web/flow-timers/host.html', base).href;
  originUrl = new URL('origin/', base).href;
});
test.afterAll(async () => {
  origin?.stdin.end();
  await previewServer?.close();
  if (temp) await rm(temp, { recursive: true, force: true });
});
test.beforeEach(async ({ context }) => {
  await context.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()
  );
});

const status = (page) => page.locator('#status-root');
// Sample the two text rows at the top of the LCD. The progress hint
// intentionally overlays the bottom and is checked independently.
async function lcdCrop(page) {
  const lcd = page.locator('#viewport canvas');
  await expect(lcd).toBeVisible();
  return lcd.evaluate((canvas) => {
    const crop = document.createElement('canvas');
    crop.width = Math.min(200, canvas.width);
    crop.height = Math.min(32, canvas.height);
    const ctx = crop.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    if (
      !ctx
        .getImageData(0, 0, crop.width, crop.height)
        .data.some((value, index) => index % 4 === 3 && value > 0)
    )
      throw new Error('LCD text region is blank');
    return crop.toDataURL();
  });
}
const evidence = (page) => page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect());
async function expectCard(page, id, text) {
  await expect.poll(async () => (await evidence(page)).snapshot?.activeCardId).toBe(id);
  await expect(page.locator('[data-canvas-text-fallback]')).toContainText(text);
}
async function boot(page) {
  await page.goto(hostUrl);
  await expect(status(page)).toContainText('gateway responded');
}
async function go(page, pathname) {
  await page.locator('#fetch-url').fill(originUrl + pathname);
  await page.locator('#fetch-url').press('Enter');
}
async function freeze(page) {
  const now = new Date('2030-01-01T00:00:00Z');
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(+now + 1000));
}
test('offline startup, local example, then direct GET and Back', async ({ page }) => {
  await page.route(originUrl + '**', (route) => route.abort('internetdisconnected'));
  await page.goto(hostUrl);

  await expect(status(page)).toContainText('gateway not verified');
  await expect(status(page)).toBeVisible();
  expect((await evidence(page)).snapshot).toBeNull();
  await page.locator('#btn-mode-local').click();
  await page.locator('#local-example').selectOption('timerHostClockLifecycle');
  await page.locator('#btn-load-local').click();
  await expect(status(page)).toContainText('Loaded local example');
  await expectCard(page, 'home', 'Start timed card');
  await page.unroute(originUrl + '**');
  await page.locator('#btn-mode-network').click();
  await expect(status(page)).toContainText('gateway responded');
  await go(page, '');
  await expectCard(page, 'home', 'Local WAP');
  const home = await lcdCrop(page);
  await go(page, 'about');
  await expectCard(page, 'about', 'Client');
  expect(await lcdCrop(page)).not.toBe(home);
  await page.locator('#btn-back').click();
  await expectCard(page, 'home', 'Local WAP');
  expect(await lcdCrop(page)).toBe(home);
});

test('forward timer, refresh expiry and leaving before the old deadline', async ({ page }) => {
  await boot(page);
  await page.locator('#btn-mode-local').click();
  await page.locator('#local-example').selectOption('cardEntryForwardBackward');
  await page.locator('#btn-load-local').click();
  await page.locator('#btn-enter').click();
  await expectCard(page, 'next', 'Reached from onenterforward.');
  await page.locator('#local-example').selectOption('wml305TimerLifecycle');
  await page.locator('#btn-load-local').click();
  await expect(status(page)).toContainText('Loaded local example');
  await freeze(page);
  const enter = page.locator('#btn-enter');
  await enter.click();
  await expectCard(page, 'refresh-timer', 'Press Enter');
  const wakeup = async () => (await evidence(page)).snapshot.nextTimerWakeupMs;
  expect(await wakeup()).toBe(500);
  await enter.click();
  expect(await wakeup()).toBe(200);
  await page.clock.runFor(199);
  await expectCard(page, 'refresh-timer', 'Press Enter');
  await page.clock.runFor(1);
  await expectCard(page, 'expired', 'Expired at 0.');
  await page.locator('#btn-load-local').click();
  // Model an already-dispatched wakeup: clearing its timeout cannot retract
  // the queued callback. All other timers keep Playwright's clock semantics.
  await page.evaluate(() => {
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    let oldWakeup;
    window.setTimeout = (fn, delay, ...args) => {
      if (delay !== 500 || typeof fn !== 'function') return schedule(fn, delay, ...args);
      window.setTimeout = schedule;
      oldWakeup = schedule(() => {
        document.body.dataset.oldWakeupDelivered = 'true';
        fn(...args);
      }, delay);
      return oldWakeup;
    };
    window.clearTimeout = (id) => {
      if (id === oldWakeup && oldWakeup !== undefined) {
        window.clearTimeout = cancel;
        return;
      }
      cancel(id);
    };
  });
  await enter.click();
  await expectCard(page, 'refresh-timer', 'Press Enter');
  await page.locator('#btn-back').click();
  await expectCard(page, 'home', 'Refresh lifecycle');
  const home = await lcdCrop(page);
  await page.clock.runFor(501);
  await expect(page.locator('body')).toHaveAttribute('data-old-wakeup-delivered', 'true');
  await expectCard(page, 'home', 'Refresh lifecycle');
  expect(await lcdCrop(page)).toBe(home);
});
for (const action of ['Stop', 'replace']) {
  test(action + ' during a gated origin response', async ({ page }) => {
    await boot(page);
    await go(page, '');
    await expectCard(page, 'home', 'Local WAP');
    const home = await lcdCrop(page);
    await freeze(page);
    const held = originUrl + 'about?held';
    const request = page.waitForRequest(held);
    await go(page, 'about?held');
    await request;
    const button = page.locator('#btn-fetch-url');
    await expect(button).toHaveText('Stop');
    await expect(button).toBeVisible();
    const hint = page.locator('.viewport-navigation-hint');
    await page.clock.runFor(179);
    await expect(hint).toBeHidden();
    await page.clock.runFor(1);
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText('Loading next page...');
    expect(await lcdCrop(page)).toBe(home);
    if (action === 'Stop') {
      await button.click();
      await expect(status(page)).toHaveText('Navigation stopped.');
    } else {
      await go(page, 'login');
      await expectCard(page, 'login', 'Enter username');
    }
    const finished = page.waitForEvent('requestfinished', (r) => r.url() === held);
    origin.stdin.write('release\n');
    await finished;
    await expect
      .poll(() =>
        page.evaluate((url) => performance.getEntriesByName('deck read ' + url).length, held)
      )
      .toBe(1);
    await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
    await expect(button).toHaveText('Go');
    await expect(hint).toBeHidden();
    if (action === 'Stop') {
      await expectCard(page, 'home', 'Local WAP');
      expect(await lcdCrop(page)).toBe(home);
    } else {
      await expectCard(page, 'login', 'Enter username');
      expect(await lcdCrop(page)).not.toBe(home);
    }
  });
}
for (const zoom of [1, 2]) {
  test.describe('minimum window at ' + zoom * 100 + '%', () => {
    test.use({
      viewport: { width: minWidth / zoom, height: minHeight / zoom },
      deviceScaleFactor: zoom
    });
    test('routine navigation preserves the footer', async ({ page }, testInfo) => {
      await boot(page);
      await go(page, '');
      await expectCard(page, 'home', 'Local WAP');
      const footer = page.locator('.status-bar');
      const before = await footer.screenshot();
      await go(page, 'about');
      await expectCard(page, 'about', 'Client');
      await expect(status(page)).toContainText('Fetched and loaded');
      const diff = await compareFooter(page, before, await footer.screenshot(), testInfo);
      // Quarantine only the observed three-pixel rounding signature. Preserve
      // the crops on every mismatch and fail normally for every other change.
      if (zoom === 1 && process.platform === 'darwin' && diff.knownMinimumRounding) {
        test.fail(true, 'Intermittent three-pixel minimum-window footer difference on macOS');
      }
      expect(diff.count, 'Changed footer pixels').toBe(0);
    });
  });
}

test('Go WML 1.3 home opens in the WASM engine', async ({ page }) => {
  await boot(page);
  const received = page.waitForResponse(originUrl + '?wml13');
  await go(page, '?wml13');
  const response = await received;
  expect(response.status()).toBe(200);
  await expect
    .poll(async () => (await evidence(page)).session.navigationStatus)
    .toMatch(/^(loaded|error)$/);
  // Limit the expected failure to deck parsing; transport or setup errors
  // above remain ordinary failures. A fix should produce an unexpected pass.
  if ((await evidence(page)).session.navigationStatus === 'error') {
    await expect(status(page)).toContainText('Deck parse failed');
    expect(await response.text()).toContain('wml_1.3.xml');
  }
  test.fail(true, 'Go WML 1.3 emits wml_1.3.xml, which the WASM parser rejects.');
  expect((await evidence(page)).snapshot?.activeCardId).toBe('home');
  await expect(page.locator('[data-canvas-text-fallback]')).toContainText('Local WAP');
});
