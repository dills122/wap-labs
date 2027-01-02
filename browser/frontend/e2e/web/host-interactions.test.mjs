import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWavesPreview } from '../../scripts/waves-preview.mjs';
import { createWavesPage, STATUS_TEXT } from './waves-page.mjs';

let preview;
let browser;
let page;
let waves;

before(async () => {
  preview = await startWavesPreview();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await preview?.close();
});
beforeEach(async () => {
  page = await browser.newPage();
  waves = createWavesPage(page);
  await page.goto(preview.baseUrl);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
});
afterEach(async () => page?.close());

const click = (name) => waves.control(name).click();
const tab = (name) => page.locator('#devtools-tab-' + name);
const press = (key) => page.keyboard.press(key);
const lcd = () => page.locator('[data-canvas-text-fallback]');
const session = async () => (await waves.evidence()).session;

test('handset Select hands the open choice to the keyboard for cancel and commit', async () => {
  await waves.control('example').selectOption('formsSelectLocal');
  await click('ok');
  await press('ArrowDown');
  await expect(lcd()).toContainText('France');
  await press('Escape');
  await expect(lcd()).toContainText('Jordan');
  await click('ok');
  await press('ArrowDown');
  await click('ok');
  await press('ArrowDown');
  await page.keyboard.type('ok');
  await expect(lcd()).toContainText('[notes: ok]');
  await expect(lcd()).toContainText('France');
});

test('the sample on the Source tab loads as it is offered', async () => {
  await waves.openTools('source');
  await page.locator('#btn-load-context').click();
  await expect(waves.control('statusMessage')).toHaveText(STATUS_TEXT.rawLoaded);
  const card = async () => (await waves.evidence()).snapshot.activeCardId;
  await expect.poll(card).toBe('home');
  await click('ok');
  await expect.poll(card).toBe('next');
  await click('ok');
  await expect.poll(card).toBe('home');
  await click('down');
  await click('ok');
  await expect(waves.control('statusMessage')).toContainText('https://example.org/ captured');
});

test('a rejected submission can be corrected immediately at the keyboard', async () => {
  await waves.control('example').selectOption('formsUsernameValidation');
  await click('ok');
  await expect(waves.control('announcer')).toContainText('empty value is not allowed');
  await page.keyboard.type('alice');
  await expect(lcd()).toContainText('alice');
  await press('ArrowDown');
  await page.keyboard.type('1234');
  await expect(lcd()).toContainText('[pin: ****]');
  await expect(waves.control('deckInput')).toHaveAttribute('type', 'password');
  await press('Backspace');
  await expect(lcd()).toContainText('[pin: ***]');
});

test('a long PIN stays masked across LCD line breaks', async () => {
  await waves.control('example').selectOption('formsTextSubmitLocal');
  await click('down');
  await page.keyboard.type('123456789012345678901');
  const pin = async () => (await lcd().textContent()).replace(/\s/g, '');
  await expect.poll(pin).toContain('[pin:' + '*'.repeat(21) + ']');
  await press('Backspace');
  await expect.poll(pin).toContain('[pin:' + '*'.repeat(20) + ']');
});

const good = 'http://fixtures.test/examples/basic.wml#next';
const missing = 'http://fixtures.test/missing#missing';
async function visit(url) {
  const address = waves.control('address');
  await address.fill(url);
  await address.press('Enter');
}
async function failAfterCommit() {
  await click('routeNetwork');
  await visit(good);
  await expect(lcd()).toContainText('Second card loaded');
  await visit(missing);
  await expect(waves.control('recovery')).toBeVisible();
}

async function returnWhileErrorIsVisible() {
  await expect(waves.control('failureMessage')).toBeVisible();
  await click('dismiss');
  expect(await waves.control('recovery').isVisible()).toBe(false);
  await expect(waves.control('status')).toHaveAttribute('data-level', 'routine');
  await expect(waves.control('statusMessage')).toBeVisible();
  await expect(waves.control('statusMessage')).toHaveText('Back on the last deck that loaded.');
  await expect(waves.control('announcer')).toHaveText('Back on the last deck that loaded.');
}

test('Return dismisses a failed fetch immediately and restores keyboard focus', async () => {
  await failAfterCommit();
  await returnWhileErrorIsVisible();
  await expect(waves.control('deck')).toBeFocused();
  await expect(waves.control('address')).toHaveValue(good);
  await expect(lcd()).toContainText('Second card loaded');
});

for (const opener of ['help', 'preferences', 'library']) {
  test('Return reveals the committed deck from ' + opener, async () => {
    await failAfterCommit();
    await click(opener);
    await click('dismiss');
    await expect(waves.control('deck')).toBeFocused();
    await expect(waves.control('recovery')).toBeHidden();
    await expect(lcd()).toContainText('Second card loaded');
  });
}

test('Retry keeps the failed target and Return restores the committed fragment for Reload', async () => {
  await failAfterCommit();
  const request = waves.control('failureRequest');
  const firstAttempt = await request.innerText();
  await click('retry');
  await expect(request).not.toHaveText(firstAttempt);
  await expect.poll(session).toMatchObject({ navigationStatus: 'error', requestedUrl: missing });
  await click('dismiss');
  await expect.poll(session).toMatchObject({ navigationStatus: 'loaded', requestedUrl: good });
  await expect(waves.control('address')).toHaveValue(good);
  await click('reload');
  await expect
    .poll(session)
    .toMatchObject({ navigationStatus: 'loaded', navigationSource: 'reload', requestedUrl: good });
  await expect(lcd()).toContainText('Second card loaded');
  await expect(waves.control('recovery')).toBeHidden();
});

test('failed Load and Retry keep typing out of the form until Return', async () => {
  await page.goto(preview.baseUrl + '?host-delay=engineLoadDeckContextFrame:200');
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
  await click('routeNetwork');
  await visit('http://fixtures.test/examples/formsTextSubmitLocal.wml');
  await expect(waves.control('deckInput')).toBeFocused();
  await page.keyboard.type('x');
  await expect(lcd()).toContainText('AHMEDx');
  // A pointer click can leave focus on the body in WebKit. Enter keeps it
  // in the address field and would miss edits routed into the old deck.
  const address = waves.control('address');
  await address.fill('http://fixtures.test/examples/basic.wml#missing');
  await click('go');
  const retry = waves.control('retry');
  await expect(retry).toBeVisible();
  await page.keyboard.type('q');
  const request = waves.control('failureRequest');
  const original = await request.innerText();
  await retry.click();
  await expect(request).not.toHaveText(original);
  await expect(retry).toBeVisible();
  await expect(retry).toBeFocused();
  await page.keyboard.type('y');
  await click('failureTitle');
  await page.keyboard.type('k');
  // Moving to the address bar during a slow retry must take precedence.
  const previous = await request.innerText();
  await retry.click();
  await address.focus();
  await expect(request).not.toHaveText(previous);
  await expect(retry).toBeVisible();
  await expect(address).toBeFocused();
  await returnWhileErrorIsVisible();
  await page.keyboard.type('z');
  await expect(lcd()).toContainText('[username: AHMEDxz]');
  await expect(waves.control('status')).toHaveAttribute('data-level', 'routine');
});

test('Escape after a failed fetch leaves recovery available', async () => {
  await failAfterCommit();
  await press('Escape');
  await expect(waves.control('retry')).toBeVisible();
  await click('editAddress');
  await expect(waves.control('address')).toBeFocused();
  await visit('http://fixtures.test/examples/yourFirstDeck.wml');
  await expect(lcd()).toContainText('Welcome to Waves');
  await expect(waves.control('recovery')).toBeHidden();
  await click('back');
  await expect(lcd()).toContainText('Second card loaded');
});

test('the picker, mode switch and Library remain independently clickable', async () => {
  for (const width of [768, 800, 880, 1024]) {
    await page.setViewportSize({ width, height: 640 });
    const [load, examples, network, library] = await Promise.all(
      ['loadExample', 'routeBundled', 'routeNetwork', 'library'].map((name) =>
        waves.control(name).boundingBox()
      )
    );
    const separateRows = load.y >= examples.y + examples.height;
    expect(
      separateRows || load.x + load.width <= examples.x,
      `Load and Examples at ${width}px`
    ).toBe(true);
    expect(network.x + network.width, `Network and Library at ${width}px`).toBeLessThanOrEqual(
      library.x
    );
    await click('routeNetwork');
    await expect(waves.control('address')).toBeVisible();
    await click('routeBundled');
    await expect(waves.control('example')).toBeVisible();
  }
});

for (const width of [800, 1280]) {
  test(`Return after Details reveals the deck at ${width}px`, async () => {
    await page.setViewportSize({ width, height: 800 });
    await failAfterCommit();
    await click('details');
    const tools = waves.control('toolsView');
    await expect(tools).toBeVisible();
    await click('dismiss');
    await expect(waves.control('deck')).toBeFocused();
    await expect(lcd()).toContainText('Second card loaded');
    await expect(tools).toBeVisible({ visible: width === 1280 });
  });
}

test('Tools reopens the selected tab from Library or Preferences', async () => {
  await click('tools');
  await tab('runtime').click();
  for (const opener of ['library', 'preferences']) {
    await click(opener);
    await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'false');
    await click('tools');
    await expect(page.locator('#devtools-panel-runtime')).toBeVisible();
    await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'true');
  }
  await tab('runtime').press('End');
  await expect(tab('source')).toBeFocused();
  await press('ArrowRight');
  await expect(tab('overview')).toBeFocused();
  await press('Escape');
  await expect(waves.control('tools')).toBeFocused();
  await expect(waves.control('toolsView')).toBeHidden();
});
