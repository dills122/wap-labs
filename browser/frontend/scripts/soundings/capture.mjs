import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { checkSoundingsContrast } from './contrast.mjs';
import { panelNames } from '../keyboard-focus.mjs';

const progress = process.argv.includes('--progress');
const update = process.argv.includes('--update');
const browser = await chromium.launch({
  // Repaint the whole tile so rounded edges do not depend on prior scroll or focus damage.
  args: ['--disable-gpu', '--disable-partial-raster', '--force-color-profile=srgb']
});
const failures = [];

async function compare(name, buffer) {
  const file = '/baseline/' + name + '.png';
  if (update) return fs.writeFile(file, buffer);
  const expected = PNG.sync.read(await fs.readFile(file));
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
    name +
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

async function run(viewport, colorScheme) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme,
    reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(8000);
  const byId = (id) => page.locator('#' + id);
  const click = (id) => byId(id).click();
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

  async function capture(scene, lcd = false) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const prefix = viewport.width + '-' + scene;
    const options = { animations: 'disabled', caret: 'hide' };
    const screen = byId('viewport');
    if (progress) {
      if (lcd) await screen.scrollIntoViewIfNeeded();
      await page.screenshot({
        ...options,
        path: '/results/' + colorScheme + '-' + prefix + '.png'
      });
      return;
    }
    if (lcd) {
      await screen.scrollIntoViewIfNeeded();
      await compare(prefix + '-lcd', await screen.screenshot(options));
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
  const framePixels = () =>
    byId('viewport')
      .locator('canvas')
      .evaluate((canvas) => canvas.toDataURL());
  await byId('viewport').focus();
  await capture('basic', true);
  await click('btn-library');
  assert.equal(await byId('library-favorite-list').getByRole('button').count(), 0);
  await byId('library-favorites-summary').scrollIntoViewIfNeeded();
  await capture('library-empty');
  await click('btn-add-favorite');
  await byId('library-favorite-list').getByRole('button').first().waitFor();
  await byId('library-favorites-summary').scrollIntoViewIfNeeded();
  await capture('library-populated');
  await click('btn-library-close');
  await click('btn-preferences');
  await capture('preferences');
  await click('btn-request-reset-all');
  await byId('reset-all-confirmation').waitFor();
  await capture('reset-confirmation');
  await click('btn-cancel-reset-all');
  await click('btn-preferences-close');
  await byId('local-example').selectOption('yourFirstDeck');
  await click('btn-load-local');
  await state(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId === 'start');
  await capture('first-deck', true);
  await byId('local-example').selectOption('formsSelectLocal');
  await click('btn-load-local');
  await state(
    () => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId === 'profile'
  );
  await byId('viewport').press('Enter');
  await state(
    () => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.focusedSelectEditName === 'Country'
  );
  await capture('forms-select', true);
  const selectedFrame = await framePixels();
  await click('btn-inspector');
  for (const tab of panelNames) {
    await click('devtools-tab-' + tab);
    await byId('devtools-panel-' + tab).waitFor();
    assert.equal(await byId('devtools-tab-' + tab).getAttribute('aria-selected'), 'true');
    await capture('dock-' + tab);
  }
  await click('btn-inspector');
  await click('btn-mode-network');
  await byId('fetch-url').fill(
    'http://fixtures.test/examples/unregistered-long-recovery-location.wml'
  );
  await click('btn-fetch-url');
  await byId('btn-navigation-retry').waitFor();
  await byId('btn-navigation-retry').scrollIntoViewIfNeeded();
  await byId('btn-navigation-retry').click({ trial: true });
  assert.equal(await framePixels(), selectedFrame, 'failed request retains the edited field frame');
  await capture('error');
  if (progress) {
    await page.goto(
      'http://story.test/browser-story.html?host-delay=engineLoadDeckContextFrame:4500'
    );
    await state(
      () =>
        document.body.dataset.bootPhase === 'deck-ready' &&
        window.__WAVENAV_STORY_EVIDENCE__?.collect().session.navigationStatus === 'loaded'
    );
    await click('btn-mode-network');
    const committedFrame = await framePixels();
    await byId('fetch-url').fill('http://fixtures.test/examples/yourFirstDeck.wml');
    await click('btn-fetch-url');
    await state(
      () =>
        document.querySelector('#viewport').getAttribute('aria-busy') === 'true' &&
        document.querySelector('#btn-fetch-url').dataset.navigationAction === 'stop'
    );
    assert.equal(await framePixels(), committedFrame, 'pending load preserves the last frame');
    if (viewport.width === 880) {
      const address = byId('fetch-url');
      assert.ok((await address.boundingBox()).width >= 600, 'loading address has a full row');
      assert.equal(await address.inputValue(), 'http://fixtures.test/examples/yourFirstDeck.wml');
    }
    await capture('loading');
    await click('btn-fetch-url');
    await state(() => document.querySelector('#btn-fetch-url').dataset.navigationAction === 'go');
    assert.equal(await framePixels(), committedFrame, 'Stop preserves the last frame');
    await capture('cancelled');
  }
  await page.close();
}
try {
  console.log('Chromium ' + browser.version());
  await checkSoundingsContrast(browser, '/palette.css');
  for (const [width, height] of [
    [1024, 768],
    [880, 640],
    [375, 780]
  ]) {
    for (const scheme of progress ? ['light', 'dark'] : ['light']) {
      await run({ width, height }, scheme);
    }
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
