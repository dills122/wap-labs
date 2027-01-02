import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import axe from 'axe-core';
import { createWavesPage } from '../e2e/web/waves-page.mjs';

// What covers the middle of a control, or null when a click there would reach it.
async function coveredBy(control) {
  return control.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return el.contains(hit)
      ? null
      : JSON.stringify({ hit: hit?.outerHTML.split('>')[0], rect: rect.toJSON() });
  });
}

export async function checkResponsiveShell(browser, baseUrl) {
  async function scenario(label, width, height, run, options = {}) {
    const page = await browser.newPage({ viewport: { width, height }, ...options });
    page.setDefaultTimeout(5000);
    const waves = createWavesPage(page);
    try {
      await page.goto(new URL('browser-story.html', baseUrl).href);
      // Starting the engine may take longer on a slow runner. The other waits keep the 5 s limit.
      page.setDefaultTimeout(10_000);
      await waves.waitForLoaded();
      page.setDefaultTimeout(5000);
      await run(page, waves);
    } catch (cause) {
      throw new Error(label + ': ' + cause.message, { cause });
    } finally {
      await page.close();
    }
  }

  async function failAddress(waves, suffix) {
    const url = 'http://fixtures.test/examples/' + suffix + '.wml';
    assert.equal(await waves.openAddress(url, { submit: 'enter' }), 'error');
    await expect(waves.control('failureMessage')).toBeVisible();
  }

  for (const zoom of [1, 2, 2.5, 3]) {
    await scenario(
      '#747 zoom ' + zoom,
      Math.round(880 / zoom),
      Math.round(640 / zoom),
      async (page, waves) => {
        const main = await page.locator('.browser-main').boundingBox();
        assert.ok(main.height > 0, 'browsing area height ' + main.height);
        await waves.control('deck').focus();
        for (const name of ['up', 'ok', 'down']) {
          await page.keyboard.press('Tab');
          const key = waves.control(name);
          await expect(key).toBeFocused();
          await expect(key).toHaveCSS('outline-style', 'solid');
          assert.equal(await coveredBy(key), null, 'softkey reachable at zoom ' + zoom);
        }
        await waves.control('ok').click({ timeout: 2000 });
        await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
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
      async (page, waves) => {
        const toggle = waves.control('tools');
        await toggle.focus();
        await toggle.press('Enter');
        for (let i = 0; i < 30; i++) {
          await page.keyboard.press('Tab');
          const focus = page.locator(':focus');
          const id = await focus.getAttribute('id');
          assert.equal(await coveredBy(focus), null, 'obscured focus ' + id);
          if (await focus.and(waves.control('scale')).count()) break;
        }
        await expect(waves.control('scale')).toBeFocused();
        await toggle.press('Enter');
        await toggle.press('Tab');
        await expect(waves.control('help')).toBeFocused();
      },
      { deviceScaleFactor: zoom }
    );
  }
  await scenario('#774 landmarks', 880, 640, async (page, waves) => {
    const main = page.getByRole('main');
    const deck = main.locator(waves.control('deck'));
    for (const [open, title, close] of [
      [waves.openLibrary, '#library-title', waves.closeLibrary],
      [waves.openPreferences, '#preferences-title', waves.closePreferences]
    ]) {
      await expect(main).toHaveCount(1);
      await expect(deck).toBeVisible();
      await open();
      await expect(main).toHaveCount(1, { timeout: 1000 });
      await expect(main).toHaveAccessibleName(await page.locator(title).innerText());
      await close();
    }
    await expect(deck).toBeVisible();
  });
  for (const scheme of ['light', 'dark']) {
    await scenario(
      '#762 contrast ' + scheme,
      880,
      640,
      async (page, waves) => {
        await page.addScriptTag({ content: axe.source });
        async function measure(target) {
          const selector = String(target);
          const nodes = await target.all();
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
        async function measureIcons(...names) {
          for (const name of names) {
            const node = waves.control(name);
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
            console.log(scheme, name, 'icon', ratio);
            assert.ok(ratio >= 3, name + ' icon contrast ' + ratio);
          }
        }
        const failureText = waves
          .control('failureTitle')
          .or(waves.control('failureMessage'))
          .or(page.locator('#navigation-phase-label, .phase-bar-actions button'));
        const measureStrip = async () => {
          for (const level of ['routine', 'notice', 'error']) {
            await waves.postStatus('Snapshot refreshed.', level);
            await expect(waves.control('status')).toHaveAttribute('data-level', level);
            await measure(waves.control('statusWord').or(waves.control('statusMessage')));
          }
          await waves.openExample('basic'); // clears the error
        };
        const preferencesIntro = waves
          .control('preferencesView')
          .locator('.application-surface-header p');
        await measure(page.locator('.softkey-row button'));
        await measure(page.locator('#active-deck-title, .stage-heading-actions > span'));
        await measure(waves.control('loadExample'));
        await measureIcons('library', 'preferences', 'tools');
        await measureStrip();
        await failAddress(waves, 'contrast-default');
        await measure(failureText);
        await waves.control('dismiss').click();
        await waves.control('help').click();
        await measure(page.locator('.welcome-help-body p, .welcome-startup-option span'));
        await waves.openPreferences();
        await measure(preferencesIntro);
        await waves.closePreferences();
        await waves.savePreferences({ highContrast: true });
        await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'true');
        await measureStrip();
        await waves.openPreferences();
        await measure(preferencesIntro);
        await waves.closePreferences();
        await failAddress(waves, 'contrast-error');
        await measure(failureText);
      },
      { colorScheme: scheme }
    );
  }
  for (const [w, h] of [
    [880, 640],
    [1200, 900]
  ]) {
    await scenario('#752 recovery ' + w, w, h, async (page, waves) => {
      for (const action of ['details', 'retry', 'editAddress', 'dismiss']) {
        await failAddress(waves, 'missing-' + action);
        const button = waves.control(action);
        const request = waves.control('failureRequest');
        const previous = await request.innerText();
        assert.equal(await coveredBy(button), null, action);
        await button.click({ timeout: 1000 });
        if (action === 'details')
          await expect(page.locator('[data-devtools-value="navigation-status"]')).toBeFocused();
        if (action === 'retry') await expect(request).not.toHaveText(previous);
        if (action === 'editAddress') await expect(waves.control('address')).toBeFocused();
        if (action === 'dismiss') await expect(waves.control('deck')).toBeFocused();
      }
    });
  }
  await scenario('#776 long address', 880, 640, async (page, waves) => {
    const suffix = 'long'.repeat(120);
    await failAddress(waves, suffix);
    const message = waves.control('failureMessage');
    await expect(message).toBeVisible();
    await expect(message).toContainText(suffix);
    await expect(message).toHaveText(await waves.readStatus());
    const [content, box, documentWidth] = await message.evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
      document.documentElement.scrollWidth
    ]);
    assert.ok(content <= box, content + 'px content inside ' + box + 'px message');
    assert.ok(documentWidth <= 880, 'document width ' + documentWidth);
    // While the failure bar shows the message, the strip says only "Failed".
    await expect(waves.control('statusWord')).toHaveText('Failed');
    await expect(waves.control('statusMessage')).toBeHidden();
  });
}
