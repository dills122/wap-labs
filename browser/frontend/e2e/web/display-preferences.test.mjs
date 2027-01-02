import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { notYet } from './known-gap.mjs';
import { openToolsWindow } from './story-page.mjs';
import { createWavesPage, toolTab } from './waves-page.mjs';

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

async function openHost(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, ...options });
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

test('the Tools window inherits saved accessibility settings and follows later changes', async (t) => {
  const { page, waves } = await openHost(t);
  const tab = (surface) => toolTab(surface, 'events');
  const border = (surface) => tab(surface).evaluate((el) => getComputedStyle(el).borderRightColor);
  await waves.openTools('events');
  const normal = await border(page);
  await waves.savePreferences({ highContrast: true, reducedMotion: true });
  const child = await openToolsWindow(page, waves);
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
  await waves.control('preferencesReset').click();
  await expect(child.locator('html')).toHaveAttribute('data-high-contrast', 'false');
  await expect(child.locator('html')).toHaveAttribute('data-reduced-motion', 'false');
  await expect(tab(child)).toHaveCSS('border-right-color', normal);
});

test('a chosen theme beats the system in both windows, and follows later changes', async (t) => {
  const { page, waves } = await openHost(t, { colorScheme: 'dark' });
  const child = await openToolsWindow(page, waves);
  const stage = (surface) =>
    surface.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--waves-stage')
    );
  const shown = {};
  for (const theme of ['light', 'dark', 'system']) {
    await waves.savePreferences({ theme });
    for (const surface of [page, child])
      await expect(surface.locator('html')).toHaveAttribute('data-host-theme', theme);
    shown[theme] = await stage(page);
    expect(await stage(child)).toBe(shown[theme]);
  }
  expect(shown.light).not.toBe(shown.dark);
  expect(shown.system).toBe(shown.dark);
});

// What a person sees of the theme: the page's ground and the scheme that the browser draws its controls in.
const look = (surface) =>
  surface.evaluate(() => ({
    theme: document.documentElement.dataset.hostTheme ?? null,
    scheme: getComputedStyle(document.documentElement).colorScheme,
    ground: getComputedStyle(document.body).backgroundColor
  }));

test('Reset Preferences takes back a saved theme in both windows, and in the form', async (t) => {
  const { page, waves } = await openHost(t, { colorScheme: 'dark' });
  const night = await look(page);
  await waves.savePreferences({ theme: 'light' });
  const child = await openToolsWindow(page, waves);
  for (const surface of [page, child])
    await expect.poll(() => look(surface)).toMatchObject({ theme: 'light', scheme: 'light' });
  await waves.openPreferences();
  await expect(page.locator('#preference-theme')).toHaveValue('light');
  await waves.control('preferencesReset').click();
  await expect(page.locator('#preference-theme')).toHaveValue('system');
  for (const surface of [page, child])
    await expect.poll(() => look(surface)).toEqual({ ...night, theme: 'system' });
});

test('a Tools window that opens or reloads after a theme was saved has that theme', async (t) => {
  const { page, waves } = await openHost(t, { colorScheme: 'dark' });
  await waves.savePreferences({ theme: 'light', highContrast: true });
  const saved = await look(page);
  expect(saved).toMatchObject({ theme: 'light', scheme: 'light' });
  const child = await openToolsWindow(page, waves);
  await expect.poll(() => look(child)).toEqual(saved);
  await expect(child.locator('html')).toHaveAttribute('data-high-contrast', 'true');
  await child.reload();
  await expect.poll(() => look(child)).toEqual(saved);
});

test('both windows follow the system while it changes, and only under Match the system', async (t) => {
  const { page, waves } = await openHost(t, { colorScheme: 'light' });
  const child = await openToolsWindow(page, waves);
  const schemes = async (theme) => {
    await waves.savePreferences({ theme });
    const seen = [];
    for (const colorScheme of ['dark', 'light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await child.emulateMedia({ colorScheme });
      const host = await look(page);
      await expect.poll(() => look(child)).toEqual(host);
      seen.push(host.scheme);
    }
    return seen;
  };
  expect(await schemes('system')).toEqual(['dark', 'light', 'dark']);
  expect(await schemes('light')).toEqual(['light', 'light', 'light']);
  expect(await schemes('dark')).toEqual(['dark', 'dark', 'dark']);
});

// The desktop app's own page, with a stand-in for the desktop that answers only for the saved state, and only
// after a moment. The app draws its shell before it has asked, so Day on a dark system starts as Night.
test('the first picture of the app has the saved theme: known gap', async (t) => {
  const page = await browser.newPage({ colorScheme: 'dark' });
  t.after(() => page.close());
  const contract = new URL(
    '../../../contracts/generated/application-state-host.ts',
    import.meta.url
  );
  const { DEFAULT_APPLICATION_STATE_V1: defaults } = await server.ssrLoadModule(
    fileURLToPath(contract)
  );
  const state = { ...defaults, settings: { ...defaults.settings, theme: 'light' } };
  await page.addInitScript((state) => {
    const saved = { state, status: 'loaded', writeAllowed: true, removedMonitorWindowState: false };
    const label = 'main';
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label }, currentWebview: { label, windowLabel: label } },
      transformCallback: () => 1,
      invoke: (command) =>
        new Promise((resolve, reject) =>
          setTimeout(
            () => (command === 'application_state_load' ? resolve(saved) : reject('no desktop')),
            300
          )
        )
    };
    window.schemes = [];
    const watch = () => {
      if (document.querySelector('.browser-shell'))
        window.schemes.push(getComputedStyle(document.documentElement).colorScheme);
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }, state);
  await page.goto(server.resolvedUrls.local[0]);
  await expect(page.locator('html')).toHaveAttribute('data-host-theme', 'light');
  await expect.poll(() => page.evaluate(() => window.schemes.at(-1))).toBe('light');
  const first = await page.evaluate(() => window.schemes[0]);
  await notYet(
    async () => expect(first).toBe('light'),
    'ticket M1-34: the saved theme is known before the shell is drawn'
  );
  expect(first).toBe('dark');
});
