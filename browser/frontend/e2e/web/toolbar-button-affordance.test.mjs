import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { measureRendered, measureSlider } from './rendered-contrast.mjs';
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

const systemColour = (page, name) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = name;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, name);

// The token contrast check cannot see this: it turns forced colour adjustment off, and Chromium
// paints a Canvas plate behind text, which hides a HighlightText label.
describe('buttons in forced colours', () => {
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

  async function openForced(t, colorScheme) {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 900 },
      forcedColors: 'active',
      reducedMotion: 'reduce',
      colorScheme
    });
    t.after(() => page.close());
    await page.goto(new URL('browser-story.html', server.resolvedUrls.local[0]).href);
    await expect(page.locator('body')).toHaveAttribute('data-boot-phase', 'deck-ready');
    return { page, waves: createWavesPage(page) };
  }

  async function findFaults(page, controls) {
    const faults = [];
    for (const control of controls) {
      const name = await control.evaluate((el) => el.id);
      const { label, edges } = await measureRendered(page, control);
      if (label < 4.5) faults.push(`${name}: label ${label.toFixed(2)}`);
      for (const [side, ratio] of Object.entries(edges))
        if (ratio < 3) faults.push(`${name}: ${side} edge ${ratio.toFixed(2)}`);
    }
    return faults;
  }

  for (const palette of ['light', 'dark']) {
    // Opening a view also shows its button in the selected state.
    for (const [state, show, selected] of [
      ['Examples selected', async () => {}, ['routeBundled']],
      [
        'high contrast on',
        (waves) => waves.savePreferences({ highContrast: true }),
        ['routeBundled']
      ],
      ['Network selected', (waves) => waves.switchRoute('network'), ['routeNetwork']],
      ['Library open', (waves) => waves.openLibrary(), ['routeBundled', 'library']],
      ['Tools open', (waves) => waves.openTools(), ['routeBundled', 'tools']]
    ]) {
      it(`keeps every toolbar label legible and every edge visible: ${palette} palette, ${state}`, async (t) => {
        const { page, waves } = await openForced(t, palette);
        await show(waves);
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.activeElement.blur());
        const controls = await page
          .locator('.nav-toolbar :is(button, input, select):visible:not(.visually-hidden *)')
          .all();
        assert.equal(controls.length, 9);
        assert.deepEqual(await findFaults(page, controls), []);
        const highlight = await systemColour(page, 'Highlight');
        for (const name of selected)
          await expect(waves.control(name)).toHaveCSS('border-bottom-color', highlight);
      });
    }

    for (const highContrast of [false, true]) {
      const title = `${palette} palette${highContrast ? ', high contrast on' : ''}`;
      it(`keeps the handset keys legible and their edges visible: ${title}`, async (t) => {
        const { page, waves } = await openForced(t, palette);
        if (highContrast) await waves.savePreferences({ highContrast });
        const faults = [];
        for (const name of ['up', 'ok', 'down']) {
          const key = waves.control(name);
          for (const [state, enter] of [
            ['at rest', () => page.evaluate(() => document.activeElement.blur())],
            ['focused', () => key.focus()],
            ['hovered', () => key.hover()],
            ['pressed', () => page.mouse.down()]
          ]) {
            await enter();
            for (const fault of await findFaults(page, [key])) faults.push(`${state}: ${fault}`);
          }
          // Letting go away from the key keeps it from being clicked.
          await page.mouse.move(0, 0);
          await page.mouse.up();
        }
        assert.deepEqual(faults, []);
      });

      it(`keeps the status strip legible under a visible edge: ${title}`, async (t) => {
        const { page, waves } = await openForced(t, palette);
        if (highContrast) await waves.savePreferences({ highContrast });
        const faults = [];
        for (const level of ['routine', 'notice', 'error']) {
          await waves.postStatus('Something to read.', level);
          await expect(waves.control('status')).toHaveAttribute('data-level', level);
          const marks = level === 'routine' ? [] : ['statusIcon'];
          await expect(waves.control('statusIcon')).toHaveCount(marks.length);
          for (const name of ['statusWord', ...marks, 'statusMessage']) {
            const { label } = await measureRendered(page, waves.control(name));
            if (label < 4.5) faults.push(`${level}: ${name} ${label.toFixed(2)}`);
          }
          const { edges } = await measureRendered(page, page.locator('.status-bar'));
          if (edges.top < 3) faults.push(`${level}: top edge ${edges.top.toFixed(2)}`);
        }
        // While the failure bar holds the message, the word is the whole strip.
        await waves.openAddress('http://fixtures.test/missing');
        await expect(waves.control('statusWord')).toHaveText('Failed');
        await expect(waves.control('statusMessage')).toBeHidden();
        await expect(waves.control('statusIcon')).toBeHidden();
        const { label } = await measureRendered(page, waves.control('statusWord'));
        if (label < 4.5) faults.push(`failed: statusWord ${label.toFixed(2)}`);
        assert.deepEqual(faults, []);
      });

      it(`keeps the handset's pan control legible, and its track and thumb visible: ${title}`, async (t) => {
        const { page, waves } = await openForced(t, palette);
        if (highContrast) await waves.savePreferences({ highContrast });
        await waves.openExample('wml201NowrapPanning');
        const { label } = await measureRendered(page, waves.control('pan'));
        assert.ok(label >= 4.5, `label ${label.toFixed(2)}`);
        const slider = waves.control('pan').locator('input');
        for (const [state, enter] of [
          ['at rest', () => page.mouse.move(0, 0)],
          ['focused', () => slider.focus()],
          ['hovered', () => slider.hover()]
        ]) {
          await slider.evaluate((el) => {
            el.value = el.max / 2;
          });
          await enter();
          const parts = Object.entries(await measureSlider(page, slider));
          assert.equal(parts.length, 3);
          for (const [part, ratio] of parts)
            assert.ok(ratio >= 3, `${state}: ${part} ${ratio.toFixed(2)}`);
        }
      });
    }

    it(`keeps filled buttons outside the toolbar legible: ${palette} palette`, async (t) => {
      const { page, waves } = await openForced(t, palette);
      const filled = page
        .locator('.btn.primary')
        .or(waves.control('startTour'))
        .and(page.locator(':visible:not(.nav-toolbar *)'));
      for (const [show, hide] of [
        [() => waves.control('help').click(), () => waves.control('help').click()],
        [waves.openLibrary, waves.closeLibrary],
        [waves.openPreferences, waves.closePreferences],
        [waves.openTools, waves.closeTools]
      ]) {
        await show();
        const [button] = await filled.all();
        await page.mouse.move(0, 0);
        assert.deepEqual(await findFaults(page, [button]), []);
        await button.hover();
        assert.deepEqual(await findFaults(page, [button]), []);
        await hide();
      }
    });
  }

  for (const [name, route] of [
    ['loadExample', 'bundled'],
    ['go', 'network']
  ]) {
    it(`keeps the ${name} button readable at rest, focused, and hovered`, async (t) => {
      const { page, waves } = await openForced(t, 'light');
      await waves.switchRoute(route);
      const button = waves.control(name);
      const text = await systemColour(page, 'ButtonText');
      const face = await systemColour(page, 'ButtonFace');
      const assertReadable = async () => {
        await expect(button).toHaveCSS('color', text);
        await expect(button).toHaveCSS('background-color', face);
      };

      await assertReadable();
      await button.focus();
      await assertReadable();
      await button.hover();
      await assertReadable();
    });
  }
});
