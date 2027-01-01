import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import axe from 'axe-core';

async function centerHit(control) {
  return control.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return el.contains(hit)
      ? el.id
      : JSON.stringify({ hit: hit?.outerHTML.split('>')[0], rect: rect.toJSON() });
  });
}

export async function checkResponsiveShell(browser, baseUrl, ready) {
  async function scenario(label, width, height, run, options = {}) {
    const page = await browser.newPage({ viewport: { width, height }, ...options });
    page.setDefaultTimeout(5000);
    try {
      await page.goto(new URL('browser-story.html', baseUrl).href);
      await ready(page);
      await run(page);
    } catch (cause) {
      throw new Error(label + ': ' + cause.message, { cause });
    } finally {
      await page.close();
    }
  }

  async function failAddress(page, suffix) {
    await page.locator('#btn-mode-network').click();
    await page.locator('#fetch-url').fill('http://fixtures.test/examples/' + suffix + '.wml');
    await page.locator('#fetch-url').press('Enter');
    await expect(page.locator('#toast.toast-error')).toBeVisible();
  }

  for (const zoom of [1, 2, 2.5, 3]) {
    await scenario(
      '#747 zoom ' + zoom,
      Math.round(880 / zoom),
      Math.round(640 / zoom),
      async (page) => {
        const main = await page.locator('.browser-main').boundingBox();
        assert.ok(main.height > 0, 'browsing area height ' + main.height);
        await page.locator('#viewport').focus();
        for (const id of ['btn-up', 'btn-enter', 'btn-down']) {
          await page.keyboard.press('Tab');
          const key = page.locator('#' + id);
          await expect(key).toBeFocused();
          await expect(key).toHaveCSS('outline-style', 'solid');
          assert.equal(await centerHit(key), id, 'softkey reachable at zoom ' + zoom);
        }
        await page.locator('#btn-enter').click({ timeout: 2000 });
        await expect
          .poll(() =>
            page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect().snapshot.activeCardId)
          )
          .toBe('next');
      },
      { deviceScaleFactor: zoom }
    );
  }
  for (const [w, h, zoom] of [
    [704, 512, 1.25],
    [768, 700, 1],
    [1000, 760, 1]
  ]) {
    await scenario(
      '#761 focus ' + w,
      w,
      h,
      async (page) => {
        const toggle = page.locator('#btn-inspector');
        await toggle.focus();
        await toggle.press('Enter');
        for (let i = 0; i < 30; i++) {
          await page.keyboard.press('Tab');
          const focus = page.locator(':focus');
          const id = (await focus.getAttribute('id')) ?? '';
          assert.equal(await centerHit(focus), id, 'obscured focus ' + id);
          if (id === 'handset-scale-select') break;
        }
        await expect(page.locator('#handset-scale-select')).toBeFocused();
        await toggle.press('Enter');
        await toggle.press('Tab');
        await expect(page.locator('#btn-welcome-toggle')).toBeFocused();
      },
      { deviceScaleFactor: zoom }
    );
  }
  await scenario('#774 landmarks', 880, 640, async (page) => {
    const main = page.getByRole('main');
    for (const surface of ['library', 'preferences']) {
      await expect(main).toHaveCount(1);
      await expect(main.locator('#viewport')).toBeVisible();
      await page.locator('#btn-' + surface).click();
      await expect(main).toHaveCount(1, { timeout: 1000 });
      await expect(main).toHaveAccessibleName(
        await page.locator('#' + surface + '-title').innerText()
      );
      await page.locator('#btn-' + surface + '-close').click();
    }
    await expect(main.locator('#viewport')).toBeVisible();
  });
  for (const scheme of ['light', 'dark']) {
    await scenario(
      '#762 contrast ' + scheme,
      880,
      640,
      async (page) => {
        await page.addScriptTag({ content: axe.source });
        async function measure(selector) {
          const nodes = await page.locator(selector).all();
          assert.ok(nodes.length, selector);
          for (const node of nodes) {
            await node.scrollIntoViewIfNeeded();
            const result = await node.evaluate(async (el) => {
              const { passes, violations } = await window.axe.run(el, {
                runOnly: ['color-contrast']
              });
              return [...passes, ...violations].flatMap((rule) =>
                rule.nodes.flatMap((n) => n.any.map((c) => c.data))
              );
            });
            console.log(
              scheme,
              selector,
              result.map((r) => r?.contrastRatio)
            );
            assert.ok(
              result.length && result.every((r) => r?.contrastRatio >= 4.5),
              selector + ' ' + JSON.stringify(result)
            );
          }
        }
        // Icon-only utility buttons carry no text: hold their glyph to the 3:1 non-text ratio.
        async function measureIcons(selector) {
          for (const node of await page.locator(selector).all()) {
            const ratio = await node.evaluate((el) => {
              const channels = (css) => {
                const values = css
                  .match(/[\d.]+/g)
                  .slice(0, 3)
                  .map(Number);
                return css.startsWith('color(') ? values.map((v) => v * 255) : values;
              };
              const luminance = (rgb) => {
                const [r, g, b] = rgb.map((v) => {
                  const c = v / 255;
                  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                });
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
              };
              const style = getComputedStyle(el);
              const [a, b] = [style.color, style.backgroundColor].map((c) =>
                luminance(channels(c))
              );
              return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            });
            console.log(scheme, selector, 'icon', ratio);
            assert.ok(ratio >= 3, selector + ' icon contrast ' + ratio);
          }
        }
        // The printed deck label keeps the Soundings sea-glass finish in both appearances.
        await expect(page.locator('.stage-heading')).toHaveCSS(
          'background-color',
          'rgb(233, 239, 234)'
        );
        await measure('.softkey-row button');
        await measure('#active-deck-title, .stage-heading-actions > span');
        await measure('#btn-load-local');
        await measureIcons('#btn-library, #btn-preferences, #btn-inspector');
        await failAddress(page, 'contrast-default');
        await measure(
          '#navigation-error-title, #navigation-phase-label, #toast, .phase-bar-actions button'
        );
        await page.locator('#btn-navigation-return').click();
        await page.locator('#btn-welcome-toggle').click();
        await measure('.welcome-help-body p, .welcome-startup-option span');
        await page.locator('#btn-preferences').click();
        await measure('#preferences-surface .application-surface-header p');
        await page.locator('#preference-high-contrast').check();
        await page.locator('#btn-save-preferences').click();
        await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'true');
        await measure('#preferences-surface .application-surface-header p');
        await page.locator('#btn-preferences-close').click();
        await failAddress(page, 'contrast-error');
        await measure(
          '#navigation-error-title, #navigation-phase-label, #toast, .phase-bar-actions button'
        );
      },
      { colorScheme: scheme }
    );
  }
  for (const [w, h] of [
    [880, 640],
    [1200, 900]
  ]) {
    await scenario('#752 recovery ' + w, w, h, async (page) => {
      for (const action of ['details', 'retry', 'change-route', 'return']) {
        await failAddress(page, 'missing-' + action);
        const id = 'btn-navigation-' + action;
        const button = page.locator('#' + id);
        const request = page.locator('#navigation-correlation-id');
        const previous = await request.innerText();
        assert.equal(await centerHit(button), id);
        await button.click({ timeout: 1000 });
        if (action === 'details')
          await expect(page.locator('[data-devtools-value="navigation-status"]')).toBeFocused();
        if (action === 'retry') await expect(request).not.toHaveText(previous);
        if (action === 'change-route') await expect(page.locator('#fetch-url')).toBeFocused();
        if (action === 'return') await expect(page.locator('#viewport')).toBeFocused();
      }
    });
  }
  await scenario('#776 long address', 880, 640, async (page) => {
    const suffix = 'long'.repeat(120);
    await failAddress(page, suffix);
    const toast = page.locator('#toast');
    await expect(toast).toContainText(suffix);
    const [content, box, documentWidth] = await toast.evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
      document.documentElement.scrollWidth
    ]);
    assert.ok(content <= box, content + 'px content inside ' + box + 'px toast');
    assert.equal(documentWidth, 880);
    const fullStatus = await page.locator('#status').evaluate((el) => el.message);
    assert.equal(await toast.innerText(), fullStatus);
    await expect(toast).toBeHidden({ timeout: 10000 });
    const persistent = page.locator('#navigation-error-message');
    await expect(persistent).toBeVisible();
    await expect(persistent).toHaveText(fullStatus);
  });
}
