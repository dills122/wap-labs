import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

test('Timeline export follows the retained chronology in the browser story', async (t) => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const server = await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
  await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
  const load = page.locator('#btn-load-local');
  await load.click();
  await page.locator('#btn-enter').click();
  await page.locator('#btn-inspector').click();
  await page.locator('#devtools-tab-timeline').click();
  const timeline = page.locator('#timeline');
  const entries = async () => JSON.parse(await timeline.innerText());
  const exportButton = page.locator('#btn-export-timeline');
  const checkDownload = async () => {
    const visible = await entries();
    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'waves-event-timeline.json');
    const file = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(file.schemaVersion, 2);
    assert.equal(file.redactionPolicy, 'allowlist-v1');
    assert.equal(file.timelineLength, file.timeline.length);
    assert.ok(file.timeline.some((entry) => entry.phase === 'state'));
    assert.ok(file.timeline.some((entry) => entry.phase !== 'state'));
    assert.deepEqual(file.timeline, visible);
  };
  const checkUnavailable = async () => {
    await expect(exportButton).toBeDisabled();
    await expect(exportButton).toHaveAccessibleDescription(/action and state/i);
    await expect(
      page.locator('#devtools-panel-timeline').getByText(/action and state/i)
    ).toBeVisible();
  };
  await checkDownload();
  await page.locator('#btn-clear-timeline').click();
  assert.deepEqual(
    (await entries()).map(({ action, phase }) => [action, phase]),
    [['clear-timeline', 'ok']]
  );
  await checkUnavailable();
  await load.click();
  await expect(exportButton).toBeEnabled();
  await checkDownload();
  const snapshot = page.locator('#btn-snapshot');
  for (let i = 0; i < 100; i++) await snapshot.click();
  const retained = await entries();
  assert.equal(retained.length, 200);
  assert.ok(retained.every((entry) => entry.action === 'snapshot'));
  await checkUnavailable();

  await load.click();
  const beforeSave = await entries();
  await page.locator('#btn-preferences').click();
  await page.locator('#preference-retention').fill('25');
  await page.locator('#btn-save-preferences').click();
  await page.locator('#btn-preferences-close').click();
  await page.locator('#btn-preferences').click();
  await expect(page.locator('#preference-retention')).toHaveValue('25');
  await page.locator('#btn-preferences-close').click();
  assert.deepEqual(await entries(), beforeSave.slice(-25));
  await checkDownload();

  for (let i = 0; i < 20; i++) await snapshot.click();
  await checkUnavailable();
  await load.click();
  const latest = await entries();
  const lastSeq = latest.at(-1).seq;
  assert.ok(lastSeq > beforeSave.at(-1).seq + 25);
  assert.deepEqual(
    latest.map(({ seq }) => seq),
    Array.from({ length: 25 }, (_, i) => lastSeq - 24 + i)
  );
  await checkDownload();
});
