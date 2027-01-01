import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { createWavesPage } from './waves-page.mjs';

let server;
let browser;

before(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  server = await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openHost(t) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  t.after(() => page.close());
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return { page, waves: createWavesPage(page) };
}

test('each saved percentage selects its footer multiplier and resizes the LCD', async (t) => {
  const { waves } = await openHost(t);
  const footer = waves.control('scale');
  const lcd = waves.control('deck');
  const initial = await footer.inputValue();
  await footer.selectOption('2');
  await expect(lcd).toHaveCSS('width', '640px');
  for (const percent of [75, 100, 125, 150, 200]) {
    await waves.savePreferences({ scale: percent });
    await expect(footer).toHaveValue(String(percent / 100));
    await expect(lcd).toHaveCSS('width', (320 * percent) / 100 + 'px');
  }
  expect(initial).toBe('1');
});

test('detached Inspector inherits saved accessibility settings and follows later changes', async (t) => {
  const { page, waves } = await openHost(t);
  const tab = (surface) => surface.locator('#devtools-tab-inspector');
  const border = (surface) => tab(surface).evaluate((el) => getComputedStyle(el).borderRightColor);
  await waves.openTools('events');
  const normal = await border(page);
  await waves.savePreferences({ highContrast: true, reducedMotion: true });
  const popup = page.waitForEvent('popup');
  await page.locator('#btn-open-devtools-window').click();
  const child = await popup;
  await tab(child).click();
  for (const surface of [page, child]) {
    await expect(surface.locator('html')).toHaveAttribute('data-high-contrast', 'true');
    await expect(surface.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
    await expect(tab(surface)).toHaveAttribute('aria-selected', 'true');
    await expect(tab(surface)).toHaveCSS(
      'border-right-color',
      await tab(page).evaluate((el) => getComputedStyle(el).color)
    );
    expect(await border(surface)).not.toBe(normal);
  }
  await waves.openPreferences();
  await page.locator('#btn-reset-preferences').click();
  await expect(child.locator('html')).toHaveAttribute('data-high-contrast', 'false');
  await expect(child.locator('html')).toHaveAttribute('data-reduced-motion', 'false');
  await expect(tab(child)).toHaveCSS('border-right-color', normal);
});
