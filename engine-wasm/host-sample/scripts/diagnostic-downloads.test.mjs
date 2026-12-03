import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startVitePreview } from './vite-preview-harness.mjs';

test('Quick Harness diagnostics preserve navigation chronology and protect the copied target', async (t) => {
  const root = path.resolve(import.meta.dirname, '..');
  const outDir = await mkdtemp(path.join(tmpdir(), 'wavenav-diagnostics-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const { baseUrl, server } = await startVitePreview({
    root,
    outDir,
    configFile: path.join(root, 'vite.config.ts'),
    entry: path.join(root, 'index.html')
  });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(baseUrl);
  await expect(page.locator('#status')).toContainText('Loaded example');
  const marker = 'SAMPLE-CONTROL';
  const route = 'https://example.test/path';
  const target = `${route}?token=${marker}`;
  const editor = page.locator('#deck-input');
  const prolog = (await editor.inputValue()).split(/<wml\b/)[0];
  await editor.fill(
    `${prolog}<wml><card id="home"><p><a href="${target}">Next</a></p></card></wml>`
  );
  await page.getByRole('button', { name: 'Reload Deck' }).click();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();
  await page.getByRole('button', { name: 'Copy Intent URL' }).click();
  await expect(page.locator('#event-log')).toContainText('INTENT_COPIED');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), target);
  await page.locator('#press-up').click();

  const leaks = [];
  function check(label, contents, actions) {
    let offset = -1;
    for (const action of actions) {
      offset = contents.indexOf(action, offset + 1);
      assert.ok(offset >= 0, `${label} missing ordered ${action}`);
    }
    if (contents.includes(marker)) leaks.push(label);
  }
  const eventOrder = [
    'LOAD (manual-reload)',
    'KEY enter',
    route,
    'INTENT_COPIED',
    route,
    'KEY up',
    route
  ];
  const traceOrder = ['LOAD_DECK', 'key=enter', 'ACTION_EXTERNAL', route, 'key=up', route];
  check('event panel', await page.locator('#event-log').innerText(), eventOrder);
  check('trace panel', await page.locator('.engine-trace').innerText(), traceOrder);
  for (const [name, selector, button, order] of [
    ['event', '#event-log-export-format', 'Export Current Example Log', eventOrder],
    ['trace', '#trace-export-format', 'Export Engine Trace', traceOrder]
  ]) {
    for (const format of ['txt', 'json']) {
      await page.locator(selector).selectOption(format);
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: button }).click();
      const download = await pending;
      assert.equal(path.extname(download.suggestedFilename()), '.' + format);
      const contents = await readFile(await download.path(), 'utf8');
      check(`${name}.${format}`, contents, order);
    }
  }
  assert.deepEqual(leaks, [], 'diagnostics containing the synthetic URL token');
});
