import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

test(
  'failed navigation projects URLs in the drawer, detached tools and downloaded timeline',
  { timeout: 30_000 },
  async (t) => {
    const server = await createServer({
      root: fileURLToPath(new URL('../', import.meta.url)),
      server: { host: '127.0.0.1', port: 0 }
    });
    t.after(() => server.close());
    await server.listen();
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
    await page.locator('[data-boot-phase="deck-ready"]').waitFor();
    await page.getByRole('button', { name: 'Network', exact: true }).click();

    const base = 'https://unregistered.invalid/test';
    const nearMiss = 'tokenizer=keep-tokenizer&passwordHint=keep-hint';
    const ordinary = base + '?page=keep-page&' + nearMiss + '#ordinary-card';
    const credential =
      base +
      '?token=QUERY-CONTROL&accessToken=CAMEL-CONTROL' +
      '&access_token=SNAKE-CONTROL&ACCESS-TOKEN=KEBAB-CONTROL#access_token=FRAGMENT-CONTROL';
    for (const url of [ordinary, credential]) {
      await page.getByRole('combobox', { name: 'Address' }).fill(url);
      await page.getByRole('button', { name: 'Load', exact: true }).click();
      await page.waitForFunction((expected) => {
        const session = window.__WAVENAV_STORY_EVIDENCE__.collect().session;
        return session.navigationStatus === 'error' && session.requestedUrl === expected;
      }, url);
    }

    await page.getByRole('button', { name: 'Developer Tools', exact: true }).click();
    await page.getByRole('tab', { name: 'Timeline', exact: true }).click();
    const panel = page.locator('#timeline');
    await expect(panel).toContainText(nearMiss);
    const drawer = await panel.innerText();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#btn-export-timeline').click()
    ]);
    const contents = await readFile(await download.path(), 'utf8');
    const payload = JSON.parse(contents);
    assert.equal(payload.schemaVersion, 2);
    assert.equal(payload.redactionPolicy, 'allowlist-v1');
    assert.equal(payload.latestSessionState.navigationStatus, 'error');

    const [detached] = await Promise.all([
      page.waitForEvent('popup'),
      page.locator('#btn-open-devtools-window').click()
    ]);
    const bridgeState = detached.evaluate(
      () =>
        new Promise((resolve) => {
          const channel = new BroadcastChannel(window.name);
          const messages = {};
          channel.onmessage = ({ data }) => {
            if (data.type === 'state') messages.tools = data.state;
            if (data.type === 'inspector-state') messages.inspector = data.inspectorState;
            if (messages.tools && messages.inspector) {
              channel.close();
              resolve(JSON.stringify(messages));
            }
          };
          channel.postMessage({ type: 'ready' });
        })
    );
    await detached.getByRole('tab', { name: 'Inspector', exact: true }).click();
    await expect(detached.locator('[data-engine-debug-value="status"]')).toBeVisible();
    const inspector = await detached.locator('#devtools-panel-inspector').innerText();
    await detached.getByRole('tab', { name: 'Timeline', exact: true }).click();
    await expect(detached.locator('#timeline')).toContainText('ACCESS-TOKEN');
    const detachedTimeline = await detached.locator('#timeline').innerText();
    const leaks = [];
    for (const [surface, text] of Object.entries({
      drawer,
      contents,
      detachedTimeline,
      bridge: await bridgeState,
      inspector
    })) {
      for (const marker of [
        'QUERY-CONTROL',
        'CAMEL-CONTROL',
        'SNAKE-CONTROL',
        'KEBAB-CONTROL',
        'FRAGMENT-CONTROL',
        'ordinary-card'
      ]) {
        if (text.includes(marker)) leaks.push([surface, marker]);
      }
      if (surface !== 'inspector') {
        assert.ok(text.includes('page=keep-page&' + nearMiss), surface);
        assert.ok(text.includes('token=%5Bredacted%5D'), surface);
      }
    }
    assert.deepEqual(leaks, []);
  }
);
