import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startVitePreview } from './vite-preview-harness.mjs';

async function openHarness(t) {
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
  return page;
}

async function downloadLog(page, selector, button, format) {
  await page.locator(selector).selectOption(format);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const download = await pending;
  assert.equal(path.extname(download.suggestedFilename()), '.' + format);
  return readFile(await download.path(), 'utf8');
}

test('Quick Harness diagnostics preserve navigation chronology and protect the copied target', async (t) => {
  const page = await openHarness(t);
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
      const contents = await downloadLog(page, selector, button, format);
      check(`${name}.${format}`, contents, order);
    }
  }
  assert.deepEqual(leaks, [], 'diagnostics containing the synthetic URL token');
});

test('each example retains its newest 2,000 events and reports loss in the panel and downloads', async (t) => {
  const page = await openHarness(t);
  const select = page.locator('#example-select');
  const original = await select.inputValue();
  const panel = page.locator('#event-log');

  async function capture(format) {
    const rendered = await panel.innerText();
    const contents = await downloadLog(
      page,
      '#event-log-export-format',
      'Export Current Example Log',
      format
    );
    return { rendered, contents, format };
  }

  await page.locator('#press-up').evaluate((button) => {
    for (let i = 0; i < 2003; i++) button.click();
  });
  const overflow = await panel.innerText();
  await select.selectOption({ index: 1 });
  const other = await select.inputValue();
  const otherTxt = await capture('txt');
  const otherJson = await capture('json');
  await select.selectOption(original);
  const originalTxt = await capture('txt');
  const originalJson = await capture('json');

  const lines = (text) => text.split('\n').filter((line) => /^\d+ /.test(line));
  const range = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i);
  function checkPanel(rendered, sequences, dropped) {
    const events = lines(rendered);
    assert.equal(events.length, sequences.length, 'retained event count in rendered panel');
    assert.deepEqual(
      events.map((line) => parseInt(line, 10)),
      sequences
    );
    if (dropped) assert.ok(rendered.includes(`Dropped entries: ${dropped}\n`));
    return events;
  }
  function checkExport({ rendered, contents, format }, key, sequences, dropped) {
    const events = checkPanel(rendered, sequences, dropped);
    if (format === 'json') {
      const data = JSON.parse(contents);
      assert.equal(data.exampleKey, key);
      assert.equal(data.droppedCount, dropped);
      assert.deepEqual(data.events, events);
    } else {
      assert.ok(contents.includes(`exampleKey: ${key}\n`));
      assert.ok(contents.includes(`droppedCount: ${dropped}\n`));
      assert.deepEqual(lines(contents), events);
    }
  }
  checkPanel(overflow, range(6, 2005), 5);
  checkExport(otherTxt, other, range(2006, 2007), 0);
  checkExport(otherJson, other, range(2006, 2008), 0);
  checkExport(originalTxt, original, [...range(8, 2005), 2010, 2011], 7);
  checkExport(originalJson, original, [...range(9, 2005), 2010, 2011, 2012], 8);

  await page.locator('#clear-event-log').click();
  await expect(panel).toHaveText('No events yet for this example.');
  await page.locator('#press-down').click();
  checkExport(await capture('json'), original, [2014], 0);
});
