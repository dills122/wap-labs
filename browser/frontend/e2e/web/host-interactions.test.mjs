import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWavesPreview } from '../../scripts/waves-preview.mjs';

let preview;
let browser;
let page;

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
  await page.goto(preview.baseUrl);
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
});
afterEach(async () => page?.close());

const click = (id) => page.locator('#' + id).click();
const press = (key) => page.keyboard.press(key);
const lcd = () => page.locator('[data-canvas-text-fallback]');
const session = () => page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().session);

test('handset Select hands the open choice to the keyboard for cancel and commit', async () => {
  await page.locator('#local-example').selectOption('formsSelectLocal');
  await click('btn-enter');
  await press('ArrowDown');
  await expect(lcd()).toContainText('France');
  await press('Escape');
  await expect(lcd()).toContainText('Jordan');
  await click('btn-enter');
  await press('ArrowDown');
  await click('btn-enter');
  await press('ArrowDown');
  await page.keyboard.type('ok');
  await expect(lcd()).toContainText('[notes: ok]');
  await expect(lcd()).toContainText('France');
});

test('a rejected submission can be corrected immediately at the keyboard', async () => {
  await page.locator('#local-example').selectOption('formsUsernameValidation');
  await click('btn-enter');
  await expect(page.locator('#live-announcer')).toContainText('empty value is not allowed');
  await page.keyboard.type('alice');
  await expect(lcd()).toContainText('alice');
  await press('ArrowDown');
  await page.keyboard.type('1234');
  await expect(lcd()).toContainText('[pin: ****]');
  await expect(page.locator('#viewport-text-input')).toHaveAttribute('type', 'password');
  await press('Backspace');
  await expect(lcd()).toContainText('[pin: ***]');
});

test('a long PIN stays masked across LCD line breaks', async () => {
  await page.locator('#local-example').selectOption('formsTextSubmitLocal');
  await click('btn-down');
  await page.keyboard.type('123456789012345678901');
  const pin = async () => (await lcd().textContent()).replace(/\s/g, '');
  await expect.poll(pin).toContain('[pin:' + '*'.repeat(21) + ']');
  await press('Backspace');
  await expect.poll(pin).toContain('[pin:' + '*'.repeat(20) + ']');
});

const good = 'http://fixtures.test/examples/basic.wml#next';
const missing = 'http://fixtures.test/missing#missing';
async function visit(url) {
  const address = page.locator('#fetch-url');
  await address.fill(url);
  await address.press('Enter');
}
async function failAfterCommit() {
  await click('btn-mode-network');
  await visit(good);
  await expect(lcd()).toContainText('Second card loaded');
  await visit(missing);
  await expect(page.locator('#navigation-recovery')).toBeVisible();
}

async function returnWhileErrorIsVisible() {
  const toast = page.locator('#toast');
  await expect(page.locator('#navigation-recovery #toast.toast-error')).toBeVisible();
  await click('btn-navigation-return');
  // Waiting for the toast's normal expiry would mask a stale error on the deck.
  expect(await page.locator('#navigation-recovery').isVisible()).toBe(false);
  expect(await toast.isVisible(), 'Return must dismiss the navigation error immediately').toBe(false);
  await expect(page.locator('#live-announcer')).toHaveText('Returned to the last committed deck.');
}

test('Return dismisses a failed fetch immediately and restores keyboard focus', async () => {
  await failAfterCommit();
  await returnWhileErrorIsVisible();
  await expect(page.locator('#viewport')).toBeFocused();
  await expect(page.locator('#fetch-url')).toHaveValue(good);
  await expect(lcd()).toContainText('Second card loaded');
});

for (const opener of ['btn-welcome-toggle', 'btn-preferences', 'btn-library']) {
  test('Return reveals the committed deck from ' + opener, async () => {
    await failAfterCommit();
    await click(opener);
    await click('btn-navigation-return');
    await expect(page.locator('#viewport')).toBeFocused();
    await expect(page.locator('#navigation-recovery')).toBeHidden();
    await expect(lcd()).toContainText('Second card loaded');
  });
}

test('Retry keeps the failed target and Return restores the committed fragment for Reload', async () => {
  await failAfterCommit();
  const request = page.locator('#navigation-correlation-id');
  const firstAttempt = await request.innerText();
  await click('btn-navigation-retry');
  await expect(request).not.toHaveText(firstAttempt);
  await expect.poll(session).toMatchObject({ navigationStatus: 'error', requestedUrl: missing });
  await click('btn-navigation-return');
  await expect.poll(session).toMatchObject({ navigationStatus: 'loaded', requestedUrl: good });
  await expect(page.locator('#fetch-url')).toHaveValue(good);
  await click('btn-reload');
  await expect
    .poll(session)
    .toMatchObject({ navigationStatus: 'loaded', navigationSource: 'reload', requestedUrl: good });
  await expect(lcd()).toContainText('Second card loaded');
  await expect(page.locator('#navigation-recovery')).toBeHidden();
});

test('failed Load and Retry keep typing out of the form until Return', async () => {
  await page.goto(preview.baseUrl + '?host-delay=engineLoadDeckContextFrame:200');
  await expect(page.locator('body')).toHaveAttribute('data-story-target', 'waves-browser');
  await click('btn-mode-network');
  await visit('http://fixtures.test/examples/formsTextSubmitLocal.wml');
  await expect(page.locator('#viewport-text-input')).toBeFocused();
  await page.keyboard.type('x');
  await expect(lcd()).toContainText('AHMEDx');
  // A pointer click can leave focus on the body in WebKit. Enter keeps it
  // in the address field and would miss edits routed into the old deck.
  const address = page.locator('#fetch-url');
  await address.fill('http://fixtures.test/examples/basic.wml#missing');
  await click('btn-fetch-url');
  const retry = page.locator('#btn-navigation-retry');
  await expect(retry).toBeVisible();
  await page.keyboard.type('q');
  const request = page.locator('#navigation-correlation-id');
  const original = await request.innerText();
  await retry.click();
  await expect(request).not.toHaveText(original);
  await expect(retry).toBeVisible();
  await expect(retry).toBeFocused();
  await page.keyboard.type('y');
  await click('navigation-error-title');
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
  expect(await page.locator('#toast').isVisible()).toBe(false);
});

test('Escape after a failed fetch leaves recovery available', async () => {
  await failAfterCommit();
  await press('Escape');
  await expect(page.locator('#btn-navigation-retry')).toBeVisible();
  await click('btn-navigation-change-route');
  await expect(page.locator('#fetch-url')).toBeFocused();
  await visit('http://fixtures.test/examples/yourFirstDeck.wml');
  await expect(lcd()).toContainText('Welcome to Waves');
  await expect(page.locator('#navigation-recovery')).toBeHidden();
  await click('btn-back');
  await expect(lcd()).toContainText('Second card loaded');
});

test('the picker, mode switch and Library remain independently clickable', async () => {
  for (const width of [768, 800, 880, 1024]) {
    await page.setViewportSize({ width, height: 640 });
    const [load, examples, network, library] = await Promise.all(
      ['btn-load-local', 'btn-mode-local', 'btn-mode-network', 'btn-library'].map((id) =>
        page.locator('#' + id).boundingBox()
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
    await click('btn-mode-network');
    await expect(page.locator('#fetch-url')).toBeVisible();
    await click('btn-mode-local');
    await expect(page.locator('#local-example')).toBeVisible();
  }
});

for (const width of [800, 1280]) {
  test(`Return after Details reveals the deck at ${width}px`, async () => {
    await page.setViewportSize({ width, height: 800 });
    await failAfterCommit();
    await click('btn-navigation-details');
    const tools = page.locator('#developer-tools-workspace');
    await expect(tools).toBeVisible();
    await click('btn-navigation-return');
    await expect(page.locator('#viewport')).toBeFocused();
    await expect(lcd()).toContainText('Second card loaded');
    await expect(tools).toBeVisible({ visible: width === 1280 });
  });
}

test('Developer Tools reopens the selected tab from Library or Preferences', async () => {
  await click('btn-inspector');
  await click('devtools-tab-runtime');
  for (const opener of ['btn-library', 'btn-preferences']) {
    await click(opener);
    await expect(page.locator('#btn-inspector')).toHaveAttribute('aria-expanded', 'false');
    await click('btn-inspector');
    await expect(page.locator('#devtools-panel-runtime')).toBeVisible();
    await expect(page.locator('#btn-inspector')).toHaveAttribute('aria-expanded', 'true');
  }
  await page.locator('#devtools-tab-runtime').press('End');
  await expect(page.locator('#devtools-tab-source')).toBeFocused();
  await press('ArrowRight');
  await expect(page.locator('#devtools-tab-overview')).toBeFocused();
  await press('Escape');
  await expect(page.locator('#btn-inspector')).toBeFocused();
  await expect(page.locator('#developer-tools-workspace')).toBeHidden();
});
