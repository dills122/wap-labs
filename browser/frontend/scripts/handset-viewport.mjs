import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { createWavesPage } from '../e2e/web/waves-page.mjs';

export const handsetChecks = {
  async focus(page, waves) {
    const lcd = waves.control('deck');
    for (const viewport of [
      { width: 880, height: 640 },
      { width: 1100, height: 850 }
    ]) {
      await page.setViewportSize(viewport);
      for (const [example, target] of [
        ['basic', lcd],
        ['formsTextSubmitLocal', waves.control('deckInput')]
      ]) {
        await waves.openExample(example);
        await waves.control('help').focus();
        await page.keyboard.press('Tab');
        await expect(target).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'solid');
        await page.keyboard.press('Tab');
        await expect(waves.control('up')).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'none');
        await page.keyboard.press('Shift+Tab');
        await expect(target).toBeFocused();
        await expect(lcd).toHaveCSS('outline-style', 'solid');
      }
    }
  },

  async scroll(page, waves) {
    await waves.openExample('f202DeterministicScroll');
    const lcd = waves.control('deck');
    const rows = (offset) =>
      Array.from({ length: 20 }, (_, i) => 'Row ' + String(offset + i).padStart(2, '0')).join('\n');
    await expect(lcd).toHaveText(rows(0));
    const before = await lcd.locator('canvas').screenshot();
    for (let i = 0; i < 3; i++) await lcd.locator('canvas').dispatchEvent('wheel', { deltaY: 1 });
    await expect(lcd).toHaveText(rows(3));
    assert.notDeepEqual(await lcd.locator('canvas').screenshot(), before);
  },

  async wrapped(page, waves) {
    await page.setViewportSize({ width: 1100, height: 850 });
    const lcd = waves.control('deck');
    const canvas = lcd.locator('canvas');
    await waves.control('columns').fill('3');
    for (const method of ['mouse', 'touch', 'keyboard']) {
      await waves.openExample('wrapStress');
      if (method === 'keyboard') {
        // The link starts below the first screen, so the first OK only shows it.
        await lcd.press('Enter');
        await expect(lcd).toContainText(/Con\s+tin\s+ue$/);
        assert.equal((await waves.evidence()).snapshot.activeCardId, 'home');
        await lcd.press('Enter');
      } else {
        // The first painted segment of Continue is at absolute row 24. Scroll
        // to the bottom (offset 7), where the engine places it at visible row 17.
        for (let i = 0; i < 7; i++) await canvas.dispatchEvent('wheel', { deltaY: 1 });
        await expect(lcd).toContainText(/Con\s+tin\s+ue$/);
        const lineHeight = await lcd.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
        const position = { x: 7, y: lineHeight * 17.5 };
        if (method === 'mouse') await canvas.click({ position });
        else await canvas.tap({ position });
      }
      await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
    }
  },

  async boot(page, waves, url, errors) {
    for (let boot = 0; boot < 2; boot++) {
      await page.goto(url + '?boot=' + boot);
      await page.waitForSelector('[data-story-target="waves-browser"]');
      await waves.control('deck').press('Enter');
      await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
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
      await handsetChecks[name](page, createWavesPage(page), url, errors);
    } finally {
      await page.close();
    }
  }
}
