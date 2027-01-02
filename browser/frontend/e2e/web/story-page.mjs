import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import { launchStoryBrowser } from './story-browser.mjs';
import { createWavesPage } from './waves-page.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Turns the file watcher off, so rebuilding the story fixtures cannot reload a page in mid-test. Vite
// drops a null `server.watch` option when it merges vite.config.ts, so this sets it after the merge.
const noWatch = {
  name: 'no-watch',
  config: (config) => {
    config.server.watch = null;
  }
};

// Opens the browser story on its own dev server and browser. Both close when test `t` ends. `options`
// go to Playwright's newPage, for example { colorScheme: 'dark' }.
export async function openStory(t, query = '', options = {}) {
  const server = await createServer({
    root,
    // Vite rebuilds its dependency cache when the plugin list changes. Tests that start their own
    // server have no plugin, so sharing one cache would make the two sets rebuild it in turn.
    cacheDir: 'node_modules/.vite-story',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [noWatch]
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await launchStoryBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage(options);
  await page.goto(new URL('browser-story.html' + query, server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return { page, waves: createWavesPage(page) };
}

// Opens the Tools in their own window and returns its page.
export async function openToolsWindow(page, waves) {
  await waves.openTools();
  const popup = page.waitForEvent('popup');
  await waves.control('toolsWindow').click();
  return popup;
}

// Presses Export Favorites and returns what the file holds.
export async function exportedFavorites(page, waves) {
  const pending = page.waitForEvent('download');
  await waves.control('exportFavorites').click();
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'));
}

// Chooses a file with this content for Import Favorites.
export const importFavorites = (page, data) =>
  page.locator('#favorites-import-file').setInputFiles({
    name: 'favorites.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data))
  });

// Whether the page takes the macOS shortcuts.
export const onMac = (page) => page.evaluate(() => /mac/i.test(navigator.platform));

// Opens the host that starts on the Network route and fetches for real. `answer` gets each path below the
// origin, and the request, and returns the deck for it, or null for an address where nothing answers. Returns
// the origin too.
export async function openNetworkStory(t, answer, options) {
  const { page, waves } = await openStory(t, '', options);
  const origin = new URL('/origin/', page.url()).href;
  await page.route(`${origin}**`, async (route) => {
    const wml = await answer(route.request().url().slice(origin.length), route.request());
    if (wml === null) await route.abort('connectionrefused');
    else await route.fulfill({ contentType: 'text/vnd.wap.wml', body: wml });
  });
  await page.goto(new URL('/e2e/web/flow-timers/host.html', page.url()).href);
  await expect.poll(() => waves.evidence().then(Boolean, () => false)).toBe(true);
  return { page, waves, origin };
}

// Wraps cards in a document. They need no escaping, because only tests write them.
export const wml = (cards) => `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>${cards}</wml>`;

// Opens a deck that no example holds, as Load Raw WML does.
export const openRaw = (page, text) =>
  page.evaluate((deck) => {
    document.querySelector('#wml-input').value = deck;
    document.querySelector('#btn-load-context').click();
  }, text);

// Waves fetches no scripts yet, so a deck's script link always fails. This gives the page's own engine the
// scripts in `units`, by address, each time it opens a deck. They are byte code for the engine's test VM.
export const registerScripts = (page, units) =>
  page.evaluate(async (units) => {
    const loaded = performance.getEntriesByType('resource').map(({ name }) => name);
    const { WmlEngine } = await import(loaded.find((name) => name.includes('wavenav_engine.js')));
    const load = WmlEngine.prototype.loadDeckContext;
    WmlEngine.prototype.loadDeckContext = function (...args) {
      const result = load.apply(this, args);
      for (const [address, bytes] of Object.entries(units)) {
        this.registerScriptUnit(address, new Uint8Array(bytes));
        this.registerScriptEntryPoint(address, 'main', 0);
      }
      return result;
    };
  }, units);
const pushText = (text) => [0x03, text.length, ...Buffer.from(text)];
const callBrowser = (id, count) => [0x20, id, count];
export const SCRIPTS = {
  alert: (text) => [...pushText(text), ...callBrowser(0x05, 1), 0x00],
  timer: (ms, token) => [0x01, ms, ...pushText(token), ...callBrowser(0x08, 2), 0x00]
};
