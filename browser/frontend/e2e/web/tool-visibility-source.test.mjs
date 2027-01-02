import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openStory } from './story-page.mjs';
import { STATUS_TEXT } from './waves-page.mjs';

const onMac = (page) => page.evaluate(() => /mac/i.test(navigator.platform));

test('Details reveals and focuses Overview, including from Preferences', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openAddress('http://fixtures.test/missing');
  const details = waves.control('details');
  for (const fromPreferences of [false, false, true]) {
    if (fromPreferences) await waves.openPreferences();
    await details.press('Enter');
    await expect(page.locator('#devtools-panel-overview')).toBeVisible();
    await expect(page.locator('[data-devtools-value="navigation-status"]')).toBeFocused();
  }
});

test('the Tools shortcut toggles the panel, and leaves Preferences first', async (t) => {
  const { page, waves } = await openStory(t);
  const key = (await onMac(page)) ? 'Meta+Alt+i' : 'Control+Shift+i';
  await waves.openPreferences();
  await waves.control('preferencesSave').press(key);
  await expect(waves.control('preferencesView')).toBeHidden();
  await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'true');
  await waves.control('deck').press(key);
  await expect(waves.control('tools')).toHaveAttribute('aria-expanded', 'false');
});

test('detached Source reports malformed XML, preserves the deck and reports recovery', async (t) => {
  const { page, waves } = await openStory(t);
  const before = await waves.evidence();
  await waves.openTools();
  const [child] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('#btn-open-devtools-window').click()
  ]);
  await child.getByRole('tab', { name: 'Source' }).click();
  const input = child.locator('#wml-input');
  const load = child.locator('#btn-load-context');
  const status = child.locator('#developer-tools-host-status');
  await input.fill('<wml>');
  await load.click();
  await expect.poll(async () => (await waves.evidence()).status).toMatch(/malformed xml/i);
  await expect(status).toContainText(/malformed xml/i);
  expect((await waves.evidence()).render).toEqual(before.render);
  expect((await waves.evidence()).snapshot.activeCardId).toBe(before.snapshot.activeCardId);
  await input.fill(
    '<?xml version="1.0"?><!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd"><wml><card id="recovered"><p>Recovered</p></card></wml>'
  );
  await load.click();
  await expect.poll(async () => (await waves.evidence()).status).toContain(STATUS_TEXT.rawLoaded);
  await expect(status).toContainText(STATUS_TEXT.rawLoaded);
  await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('recovered');
});
