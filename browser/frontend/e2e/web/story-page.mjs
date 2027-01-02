import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { createWavesPage } from './waves-page.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Opens the browser story on its own dev server and browser. Both close when test `t` ends.
export async function openStory(t, query = '') {
  // Without a file watcher, rebuilding the story fixtures cannot reload the page in mid-test.
  const server = await createServer({ root, server: { host: '127.0.0.1', port: 0, watch: null } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('browser-story.html' + query, server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  return { page, waves: createWavesPage(page) };
}
