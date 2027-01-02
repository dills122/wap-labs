import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { checkSoundingsContrast } from './contrast.mjs';
import { panelNames } from '../keyboard-focus.mjs';
import { createWavesPage } from '../../e2e/web/waves-page.mjs';

const progress = process.argv.includes('--progress');
const update = process.argv.includes('--update');
const browser = await chromium.launch({
  // Repaint the whole tile so rounded edges do not depend on prior scroll or focus damage.
  args: ['--disable-gpu', '--disable-partial-raster', '--force-color-profile=srgb']
});
const ALL = [
  'basic',
  'library-empty',
  'library-populated',
  'preferences',
  'reset-confirmation',
  'first-deck',
  'forms-select',
  ...panelNames.map((tab) => 'dock-' + tab),
  'error'
];
const DEFAULT = { width: 1024, height: 768 };
// Each run writes <name>-<scene>-host.png. The first run writes the LCD that the Night and
// high-contrast runs are held to, so it stays first.
const RUNS = [
  { name: '1024', viewport: DEFAULT, scheme: 'light', scenes: ALL },
  {
    name: '1024-night',
    viewport: DEFAULT,
    scheme: 'dark',
    scenes: ['basic', 'error', 'library-populated', 'preferences', 'dock-transport']
  },
  {
    name: '1024-day-contrast',
    viewport: DEFAULT,
    scheme: 'light',
    highContrast: true,
    scenes: ['basic']
  },
  {
    name: '1024-night-contrast',
    viewport: DEFAULT,
    scheme: 'dark',
    highContrast: true,
    scenes: ['basic']
  },
  {
    name: '880',
    viewport: { width: 880, height: 640 },
    scheme: 'light',
    scenes: ['basic', 'error', 'dock-transport', 'library-populated']
  },
  {
    name: '375',
    viewport: { width: 375, height: 780 },
    scheme: 'light',
    scenes: ['basic', 'error', 'library-populated']
  }
];
// --progress exports <scheme>-<width>-<scene>.png for every scene, at every size, in both schemes.
const PROGRESS_RUNS = ['1024', '880', '375'].flatMap((size) =>
  ['light', 'dark'].map((scheme) => ({
    name: scheme + '-' + size,
    viewport: RUNS.find(({ name }) => name === size).viewport,
    scheme,
    scenes: [...ALL, 'loading', 'cancelled']
  }))
);
const failures = [];
const compared = new Set();

// A capture that borrows another capture's baseline is compared with it even while recording.
async function compare(name, buffer, baseline = name) {
  const file = '/baseline/' + baseline + '.png';
  compared.add(baseline + '.png');
  if (update && baseline === name) return fs.writeFile(file, buffer);
  const label = baseline === name ? name : name + ', compared with ' + baseline + '.png';
  const recorded = await fs.readFile(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!recorded) {
    await fs.writeFile('/results/' + name + '-actual.png', buffer);
    failures.push(label + ': there is no baseline');
    return;
  }
  const expected = PNG.sync.read(recorded);
  const actual = PNG.sync.read(buffer);
  if (
    actual.width === expected.width &&
    actual.height === expected.height &&
    actual.data.equals(expected.data)
  )
    return;

  const diff = new PNG({ width: actual.width, height: actual.height });
  let changed = 0;
  for (let y = 0; y < actual.height; y++) {
    for (let x = 0; x < actual.width; x++) {
      const offset = (y * actual.width + x) * 4;
      const prior = (y * expected.width + x) * 4;
      if (
        x >= expected.width ||
        y >= expected.height ||
        !actual.data.subarray(offset, offset + 4).equals(expected.data.subarray(prior, prior + 4))
      ) {
        diff.data.set([255, 0, 100, 255], offset);
        changed++;
      }
    }
  }
  await fs.writeFile('/results/' + name + '-actual.png', buffer);
  await fs.writeFile('/results/' + name + '-diff.png', PNG.sync.write(diff));
  failures.push(
    label +
      ': ' +
      changed +
      ' changed pixels, expected ' +
      expected.width +
      '×' +
      expected.height +
      ', actual ' +
      actual.width +
      '×' +
      actual.height
  );
}

async function run({ name, viewport, scheme, highContrast = false, scenes }) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: scheme,
    reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(8000);
  // Hover and focus are in the pictures, so between the first and last capture this file takes only
  // locators from the driver and spells out its own clicks.
  const { control, openExample, savePreferences } = createWavesPage(page);
  const byId = (id) => page.locator('#' + id);
  const click = (target) => control(target).click();
  const state = (predicate, value) => page.waitForFunction(predicate, value);
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await page.addInitScript(() => {
    // Diagnostic boot timings use this clock. Keep animation frames and timers running.
    performance.now = () => 100;
  });
  await page.route('http://story.test/**', (route) =>
    route.fulfill({
      path: path.join('/story', new URL(route.request().url()).pathname)
    })
  );
  await page.goto('http://story.test/browser-story.html');
  await state(
    () =>
      document.body.dataset.bootPhase === 'deck-ready' &&
      window.__WAVENAV_STORY_EVIDENCE__?.collect().session.navigationStatus === 'loaded'
  );
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; }'
  });

  const captured = new Set();
  async function capture(scene, lcd = false) {
    captured.add(scene);
    if (!scenes.includes(scene)) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const prefix = name + '-' + scene;
    const options = { animations: 'disabled', caret: 'hide' };
    const screen = control('deck');
    if (progress) {
      if (lcd) await screen.scrollIntoViewIfNeeded();
      await page.screenshot({
        ...options,
        path: '/results/' + prefix + '.png'
      });
      return;
    }
    if (lcd) {
      await screen.scrollIntoViewIfNeeded();
      // Stay inside the border, on whole pixels: the host's focus ring overlaps the edge.
      const clip = await screen.evaluate((element) => {
        const { x, y } = element.getBoundingClientRect();
        return {
          x: Math.ceil(x + element.clientLeft),
          y: Math.ceil(y + element.clientTop),
          width: element.clientWidth - 1,
          height: element.clientHeight - 1
        };
      });
      // The LCD keeps its colours in every theme, so all runs at one size share one expectation.
      await compare(
        prefix + '-lcd',
        await page.screenshot({ ...options, clip }),
        viewport.width + '-' + scene + '-lcd'
      );
    }
    // Only mask a visible, separately checked LCD. Dock overlays remain fully checked.
    await compare(
      prefix + '-host',
      await page.screenshot({
        ...options,
        ...(lcd ? { mask: [screen] } : {})
      })
    );
  }

  await state(
    () =>
      window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId === 'home' &&
      window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.focusedLinkIndex === 0
  );
  const framePixels = () => control('deckCanvas').evaluate((canvas) => canvas.toDataURL());
  if (highContrast) {
    await savePreferences({ highContrast });
    // Saving used the mouse. Take the pointer off the controls, and press a key so that the deck
    // shows its focus ring as it does in the other runs.
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
  }
  await control('deck').focus();
  await capture('basic', true);
  await click('library');
  assert.equal(await control('favorites').getByRole('button').count(), 0);
  await byId('library-favorites-summary').scrollIntoViewIfNeeded();
  await capture('library-empty');
  await click('addFavorite');
  await control('favorites').getByRole('button').first().waitFor();
  await byId('library-favorites-summary').scrollIntoViewIfNeeded();
  await capture('library-populated');
  await click('libraryClose');
  await click('preferences');
  await capture('preferences');
  await byId('btn-request-reset-all').click();
  await byId('reset-all-confirmation').waitFor();
  await capture('reset-confirmation');
  await byId('btn-cancel-reset-all').click();
  await click('preferencesClose');
  await control('example').selectOption('yourFirstDeck');
  await click('loadExample');
  await state(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId === 'start');
  await capture('first-deck', true);
  await control('example').selectOption('formsSelectLocal');
  await click('loadExample');
  await state(
    () => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId === 'profile'
  );
  await control('deck').press('Enter');
  await state(
    () => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.focusedSelectEditName === 'Country'
  );
  await capture('forms-select', true);
  const selectedFrame = await framePixels();
  await click('tools');
  for (const tab of panelNames) {
    await byId('devtools-tab-' + tab).click();
    await byId('devtools-panel-' + tab).waitFor();
    assert.equal(await byId('devtools-tab-' + tab).getAttribute('aria-selected'), 'true');
    await capture('dock-' + tab);
  }
  await click('tools');
  await click('routeNetwork');
  await control('address').fill(
    'http://fixtures.test/examples/unregistered-long-recovery-location.wml'
  );
  await click('go');
  await control('retry').waitFor();
  await control('retry').scrollIntoViewIfNeeded();
  await control('retry').click({ trial: true });
  assert.equal(await framePixels(), selectedFrame, 'failed request retains the edited field frame');
  await capture('error');
  if (progress) {
    const goButtonIs = (action) =>
      control('go')
        .and(page.locator(`[data-navigation-action="${action}"]`))
        .waitFor();
    await page.goto(
      'http://story.test/browser-story.html?host-delay=engineLoadDeckContextFrame:4500'
    );
    await state(
      () =>
        document.body.dataset.bootPhase === 'deck-ready' &&
        window.__WAVENAV_STORY_EVIDENCE__?.collect().session.navigationStatus === 'loaded'
    );
    await click('routeNetwork');
    const committedFrame = await framePixels();
    await control('address').fill('http://fixtures.test/examples/yourFirstDeck.wml');
    await click('go');
    await control('deck').and(page.locator('[aria-busy="true"]')).waitFor();
    await goButtonIs('stop');
    assert.equal(await framePixels(), committedFrame, 'pending load preserves the last frame');
    assert.equal(
      await control('address').inputValue(),
      'http://fixtures.test/examples/yourFirstDeck.wml'
    );
    await capture('loading');
    await click('go');
    await goButtonIs('go');
    assert.equal(await framePixels(), committedFrame, 'Stop preserves the last frame');
    await capture('cancelled');
  }
  if (name === '1024') {
    // The renderer's own pixels, not a picture of the page: moving or trimming the handset around
    // the canvas cannot change them, so any difference here is a change to how decks are drawn.
    await control('scale').selectOption('1');
    await openExample('f202DeterministicScroll');
    const rows = await control('deckCanvas').evaluate((canvas) => {
      const copy = document.createElement('canvas');
      copy.width = 200;
      copy.height = 350;
      copy.getContext('2d').drawImage(canvas, 0, 0);
      return copy.toDataURL('image/png');
    });
    await compare('deck-rows', Buffer.from(rows.split(',')[1], 'base64'));
  }
  for (const scene of scenes)
    if (!captured.has(scene)) failures.push(name + ': no step captures the scene "' + scene + '"');
  await page.close();
}
try {
  console.log('Chromium ' + browser.version());
  await checkSoundingsContrast(browser, '/palette.css');
  for (const entry of progress ? PROGRESS_RUNS : RUNS) await run(entry);
  if (!update && !progress) {
    for (const file of await fs.readdir('/baseline'))
      if (file.endsWith('.png') && !compared.has(file))
        failures.push(file + ': no run compares this baseline');
  }
  assert.equal(failures.length, 0, failures.join('\n'));
  console.log(
    'Soundings ' +
      (progress ? 'progress captured' : update ? 'recorded' : 'matched') +
      ' at all three sizes.'
  );
} finally {
  await browser.close();
}
