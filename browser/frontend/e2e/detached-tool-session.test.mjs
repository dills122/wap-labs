import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

test('a detached Timeline clears only its owner and retires on parent reload', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { host: '127.0.0.1', port: 0 }
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const owner = await context.newPage();
  const sibling = await context.newPage();
  for (const page of [owner, sibling]) {
    await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
    await page.locator('[data-boot-phase="deck-ready"]').waitFor();
    await page.getByRole('button', { name: 'Developer Tools', exact: true }).click();
    await page.getByRole('tab', { name: 'Timeline', exact: true }).click();
    for (let i = 0; i < 3; i++) await page.locator('#btn-snapshot').click();
    await expect(page.locator('#btn-export-timeline')).toBeEnabled();
  }
  const before = await sibling.locator('#timeline').innerText();
  const [child] = await Promise.all([
    owner.waitForEvent('popup'),
    owner.locator('#btn-open-devtools-window').click()
  ]);
  await child.getByRole('tab', { name: 'Timeline', exact: true }).click();
  await expect(child.locator('#btn-export-timeline')).toBeEnabled();
  await child.locator('#btn-clear-timeline').click();
  await expect(owner.locator('#timeline')).toContainText('clear-timeline');
  await expect(owner.locator('#btn-export-timeline')).toBeDisabled();
  await expect(sibling.locator('#btn-export-timeline')).toBeEnabled();
  assert.equal(await sibling.locator('#timeline').innerText(), before);

  await owner.reload();
  await expect(child.getByText(/session ended/i)).toBeVisible();
  await expect(child.locator('#btn-clear-timeline')).toHaveCount(0);
});
