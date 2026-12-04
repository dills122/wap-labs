import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

async function loadExample(page, key) {
  await page.locator('#local-example').selectOption(key);
  await page.locator('#btn-load-local').click();
}

export const handsetChecks = {
  async focus(page) {
    const lcd = page.locator('#viewport');
    for (const viewport of [
      { width: 880, height: 640 },
      { width: 1100, height: 850 }
    ]) {
      await page.setViewportSize(viewport);
      for (const [example, target] of [
        ['basic', lcd],
        ['formsTextSubmitLocal', page.locator('#viewport-text-input')]
      ]) {
        await loadExample(page, example);
        await page.locator('#btn-welcome-toggle').focus();
        await page.keyboard.press('Tab');
        await expect(target).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'solid');
        await page.keyboard.press('Tab');
        await expect(page.locator('#btn-up')).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'none');
        await page.keyboard.press('Shift+Tab');
        await expect(target).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'solid');
      }
    }
  },

  async menu(page) {
    const wml = await readFile(
      new URL('../../../wml-server/internal/origin/testdata/home.golden.wml', import.meta.url),
      'utf8'
    );
    await page.locator('#btn-inspector').click();
    await page.locator('#devtools-tab-source').click();
    await page.locator('#wml-input').fill(wml);
    await page.locator('#btn-load-context').click();
    const lcd = page.locator('#viewport');
    await expect(lcd).toContainText('Open Menu');
    await lcd.press('Enter');
    await expect(lcd).toContainText('Login');
    const names = [
      '1. Login',
      '2. Register',
      '3. About Stack',
      '4. Example Directory',
      '5. Pocket Portal'
    ];
    for (const name of names)
      await expect(lcd.getByRole('link', { name, exact: true })).toHaveCount(1);
    const current = lcd.locator('[aria-current="true"]');
    await expect(current).toHaveText(names[0]);
    await lcd.press('ArrowDown');
    await expect(current).toHaveText(names[1]);
    await expect(page.locator('[role=status][aria-live=polite]')).toHaveText(names[1]);
    await lcd.press('Enter');
    await expect
      .poll(() =>
        page.evaluate(
          () => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.externalNavigationIntent
        )
      )
      .toMatch(/\/register$/);
  },

  async scroll(page) {
    await loadExample(page, 'f202DeterministicScroll');
    const lcd = page.locator('#viewport');
    const rows = (offset) =>
      Array.from({ length: 20 }, (_, i) => 'Row ' + String(offset + i).padStart(2, '0')).join('\n');
    await expect(lcd).toHaveText(rows(0));
    const before = await lcd.locator('canvas').screenshot();
    for (let i = 0; i < 3; i++) await lcd.locator('canvas').dispatchEvent('wheel', { deltaY: 1 });
    await expect(lcd).toHaveText(rows(3));
    assert.notDeepEqual(await lcd.locator('canvas').screenshot(), before);
  },

  async wrapped(page) {
    await page.setViewportSize({ width: 1100, height: 850 });
    const lcd = page.locator('#viewport');
    const canvas = lcd.locator('canvas');
    await page.locator('#viewport-cols').fill('3');
    for (const method of ['mouse', 'touch', 'keyboard']) {
      await loadExample(page, 'wrapStress');
      if (method === 'keyboard') {
        await lcd.press('Enter');
      } else {
        // The first painted segment of Continue is at absolute row 24. Scroll
        // to the bottom (offset 7), where the engine places it at visible row 17.
        for (let i = 0; i < 7; i++) await canvas.dispatchEvent('wheel', { deltaY: 1 });
        await expect(lcd.getByRole('link', { name: 'Continue' })).toHaveCount(1);
        const lineHeight = await lcd.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
        const position = { x: 7, y: lineHeight * 17.5 };
        if (method === 'mouse') await canvas.click({ position });
        else await canvas.tap({ position });
      }
      await expect
        .poll(() =>
          page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId)
        )
        .toBe('next');
    }
  },

  async boot(page, url, errors) {
    for (let boot = 0; boot < 2; boot++) {
      await page.goto(url + '?boot=' + boot);
      await page.waitForSelector('[data-story-target="waves-browser"]');
      await page.locator('#viewport').press('Enter');
      await expect
        .poll(() =>
          page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId)
        )
        .toBe('next');
      assert.deepEqual(
        errors.filter((message) => message.includes('ResizeObserver loop')),
        []
      );
    }
  }
};

export async function checkHandsetViewport(browser, baseUrl, checks = Object.keys(handsetChecks)) {
  const url = new URL('browser-story.html', baseUrl).href;
  for (const name of checks) {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.goto(url);
      await page.waitForSelector('[data-story-target="waves-browser"]');
      await handsetChecks[name](page, url, errors);
    } finally {
      await page.close();
    }
  }
}
