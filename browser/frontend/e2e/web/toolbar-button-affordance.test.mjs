import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { contrastRatio } from '../../scripts/soundings/contrast.mjs';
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

// Takes a picture of a control and reports, from its pixels, the contrast of its label and of each of
// its four edges.
async function measureRendered(page, control) {
  await control.scrollIntoViewIfNeeded();
  // `frame` is the control, and `label` is its text: one box for each piece. A field's text is not in
  // the DOM, so its label is everything inside its padding.
  const { frame, label, ground } = await control.evaluate((el) => {
    const box = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
    const frame = box(el.getBoundingClientRect());
    const style = getComputedStyle(el);
    const boxes = [];
    if (el.matches('input, select')) {
      boxes.push({
        left: frame.left + parseFloat(style.paddingLeft),
        top: frame.top + 4,
        right: frame.right - 24,
        bottom: frame.bottom - 4
      });
    } else {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!walker.currentNode.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        boxes.push(...[...range.getClientRects()].map(box));
      }
    }
    const toolbar = getComputedStyle(document.querySelector('.browser-chrome'));
    return { frame, label: boxes, ground: toolbar.backgroundColor.match(/\d+/g).map(Number) };
  });

  const origin = { x: Math.floor(frame.left) - 2, y: Math.floor(frame.top) - 2 };
  const clip = {
    ...origin,
    width: Math.ceil(frame.right) + 2 - origin.x,
    height: Math.ceil(frame.bottom) + 2 - origin.y
  };
  const png = await page.screenshot({ clip });
  const pixels = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, image.width, image.height).data];
  }, png.toString('base64'));
  const at = (x, y) => {
    const offset = ((y - origin.y) * clip.width + (x - origin.x)) * 4;
    return pixels.slice(offset, offset + 3);
  };
  const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

  // The commonest colour behind the text is what the letters are read against. Taking it from the text
  // alone includes the plate that Chromium paints there, and leaves out the button around it.
  const text = label.flatMap(({ left, top, right, bottom }) =>
    range(Math.ceil(top), Math.floor(bottom)).flatMap((y) =>
      range(Math.ceil(left), Math.floor(right)).map((x) => at(x, y))
    )
  );
  const counts = new Map();
  for (const pixel of text) counts.set(pixel.join(), (counts.get(pixel.join()) ?? 0) + 1);
  const [plate] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [''];
  const behind = plate.split(',').map(Number);
  const labelContrast = Math.max(...text.map((pixel) => contrastRatio(pixel, behind)));

  // An edge is a line of pixels along one side, and may sit one pixel in or out. Rounded corners take
  // the ends off, so the contrast that counts is the one that nine tenths of the line reaches.
  const left = Math.round(frame.left);
  const right = Math.round(frame.right) - 1;
  const top = Math.round(frame.top);
  const bottom = Math.round(frame.bottom) - 1;
  const strength = (line) =>
    line.map((pixel) => contrastRatio(pixel, ground)).sort((a, b) => a - b)[
      Math.floor(line.length / 10)
    ];
  const strongest = (line) => Math.max(...[-1, 0, 1].map((shift) => strength(line(shift))));
  const columns = range(left + 4, right - 3);
  const rows = range(top + 4, bottom - 3);
  return {
    label: labelContrast,
    edges: {
      top: strongest((shift) => columns.map((x) => at(x, top + shift))),
      bottom: strongest((shift) => columns.map((x) => at(x, bottom + shift))),
      left: strongest((shift) => rows.map((y) => at(left + shift, y))),
      right: strongest((shift) => rows.map((y) => at(right + shift, y)))
    }
  };
}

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
      ['Network selected', (waves) => waves.switchRoute('network'), ['routeNetwork']],
      ['Library open', (waves) => waves.openLibrary(), ['routeBundled', 'library']],
      ['Developer Tools open', (waves) => waves.openTools(), ['routeBundled', 'tools']]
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

    it(`keeps filled buttons outside the toolbar legible: ${palette} palette`, async (t) => {
      const { page, waves } = await openForced(t, palette);
      const filled = page.locator(':is(.btn.primary, #btn-start-tour):visible:not(.nav-toolbar *)');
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

    it(`keeps the mark of an error status legible: ${palette} palette`, async (t) => {
      const { page, waves } = await openForced(t, palette);
      await waves.control('columns').fill('0');
      await assert.rejects(waves.openExample('basic'), /viewport cols/);
      const colours = await waves.control('statusMessage').evaluate((status) => {
        const { color, backgroundColor } = getComputedStyle(status, '::before');
        return { color, backgroundColor };
      });
      assert.deepEqual(colours, {
        color: await systemColour(page, 'CanvasText'),
        backgroundColor: await systemColour(page, 'Canvas')
      });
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
