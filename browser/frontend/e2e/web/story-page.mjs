import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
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
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage(options);
  await page.goto(new URL('browser-story.html' + query, server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return { page, waves: createWavesPage(page) };
}

// Opens the Developer Tools in their own window and returns its page.
export async function openToolsWindow(page, waves) {
  await waves.openTools();
  const popup = page.waitForEvent('popup');
  await waves.control('toolsWindow').click();
  return popup;
}
