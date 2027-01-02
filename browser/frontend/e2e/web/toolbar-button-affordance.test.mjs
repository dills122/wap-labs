import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { createWavesPage } from './waves-page.mjs';

const css = readFileSync(
  new URL('../../src/styles/soundings-toolbar-feedback.css', import.meta.url),
  'utf8'
);

describe('toolbar button affordance', () => {
  for (const [name, pattern] of [
    [
      'resting fill',
      /\.nav-toolbar \.btn\.chrome-btn,\s*\.nav-toolbar \.mode-segment \{[^}]*--waves-key-fill[^}]*background: var\(--waves-key-fill\)/
    ],
    ['hover', /\.chrome-btn:hover:not\(:disabled\)/],
    ['pressed', /\.chrome-btn:active:not\(:disabled\)[^}]*translateY\(1px\)/],
    ['disabled', /\.chrome-btn:disabled,[^}]*cursor: not-allowed/],
    ['selected', /\[aria-expanded='true'\][^}]*--waves-signal/],
    ['focus-visible', /\.nav-toolbar :is\(button, input, select\):focus-visible/],
    ['forced colors', /forced-colors: active\)[\s\S]*ButtonFace/]
  ]) {
    it(`defines ${name} state`, () => {
      assert.match(css, pattern);
    });
  }

  it('does not leave toolbar buttons transparent at rest', () => {
    assert.doesNotMatch(
      css,
      /\.nav-toolbar \.chrome-btn,\s*\.nav-toolbar \.mode-segment \{[^}]*background: transparent/
    );
  });
});

// The token contrast check cannot see this: it turns forced colour adjustment off, and Chromium
// paints a Canvas plate behind text, which hides a HighlightText label.
describe('primary toolbar button in forced colours', () => {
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

  for (const [name, route] of [
    ['loadExample', 'bundled'],
    ['go', 'network']
  ]) {
    it(`keeps the ${name} label readable at rest, focused, and hovered`, async (t) => {
      const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
      t.after(() => page.close());
      await page.emulateMedia({ forcedColors: 'active' });
      await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
      await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
      const waves = createWavesPage(page);
      await waves.switchRoute(route);
      const button = waves.control(name);
      const expected = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.color = 'ButtonText';
        probe.style.backgroundColor = 'ButtonFace';
        const { color, backgroundColor } = getComputedStyle(probe);
        probe.remove();
        return { color, backgroundColor };
      });
      const assertReadable = async () => {
        await expect(button).toHaveCSS('color', expected.color);
        await expect(button).toHaveCSS('background-color', expected.backgroundColor);
      };

      await assertReadable();
      await button.focus();
      await assertReadable();
      await button.hover();
      await assertReadable();
    });
  }
});
