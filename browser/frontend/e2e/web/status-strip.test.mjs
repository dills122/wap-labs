import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openStory } from './story-page.mjs';
import { STATUS_TEXT } from './waves-page.mjs';

// The strip's rules, on real decks and the real engine. Nothing is drawn yet, so the strip is read from
// the story evidence.
const openStrip = async (t) => {
  const { page, waves } = await openStory(t);
  const strip = async () => (await waves.evidence()).strip;
  const shows = (view) => expect.poll(strip).toMatchObject(view);
  return { page, waves, strip, shows };
};
const clear = { word: 'loaded', text: '', level: 'routine' };

// Opens the username field and leaves it empty, which the deck does not allow.
const emptyUsername = async ({ page, waves }) => {
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await page.keyboard.type('a');
  await page.keyboard.press('Backspace');
  await expect
    .poll(async () => (await waves.evidence()).snapshot)
    .toMatchObject({
      focusedInputEditName: 'username',
      focusedInputEditValue: ''
    });
};
const focusIndex = async (waves) => (await waves.evidence()).snapshot.focusedLinkIndex;

test('a corrected empty field stops being an error, whichever key corrects it', async (t) => {
  // Review Focus 2
  const story = await openStrip(t);
  const { page, waves, shows } = story;
  const refusal = "Error: Input 'username' rejected: empty value is not allowed";
  for (const refuse of [
    () => waves.control('down').click(),
    () => page.keyboard.press('ArrowDown'),
    () => waves.control('ok').click()
  ]) {
    await emptyUsername(story);
    await refuse();
    await shows({ word: 'loaded', text: refusal, level: 'error' });
    assert.equal(await focusIndex(waves), 0);
    await page.keyboard.type('bob');
    await shows(clear);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focusIndex(waves)).toBe(1);
    await shows(clear);
  }
});

test('a corrected character stops being an error', async (t) => {
  const { page, waves, shows } = await openStrip(t);
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await page.keyboard.type('bobé');
  await waves.control('down').click();
  await shows({
    word: 'loaded',
    text: 'Error: username: Characters not allowed in this field.',
    level: 'error'
  });
  await page.keyboard.press('Backspace');
  await shows(clear);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focusIndex(waves)).toBe(1);
  await shows(clear);
});

test('a refused field stays an error while the deck is only scrolled or clicked beside it', async (t) => {
  const story = await openStrip(t);
  const { page, waves, strip, shows } = story;
  const traced = async () => (await waves.evidence()).traceEntries.length;
  for (const typed of ['', 'é']) {
    await emptyUsername(story);
    if (typed) await page.keyboard.type(typed);
    await waves.control('down').click();
    await shows({ level: 'error' });
    const refused = await strip();
    const before = await traced();
    await waves.control('deckCanvas').hover();
    await page.mouse.wheel(0, 40);
    const { height } = await waves.control('deckCanvas').boundingBox();
    await waves.control('deckCanvas').click({ position: { x: 8, y: height - 8 } });
    await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
    assert.equal(await traced(), before, 'nothing was activated');
    assert.deepEqual(await strip(), refused);
  }
});

// OK on card `full` copies 60 kB into 20 variables, which is more than the engine's 1 MB holds.
const exhaustsMemory = `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
<card id="start"><do type="accept"><go href="#full"><setvar name="F" value="${'x'.repeat(60_000)}"/></go></do><p>Start</p></card>
<card id="full"><do type="accept"><refresh>${Array.from({ length: 20 }, (_, n) => `<setvar name="V${n}" value="$(F)"/>`).join('')}</refresh></do><p>Full</p></card>
</wml>`;
test('a runtime failure stays until the next navigation', async (t) => {
  const { page, waves, shows } = await openStrip(t);
  const canvas = waves.control('deckCanvas');
  const staysThroughInput = async (failed) => {
    await shows(failed);
    for (const input of [
      () => waves.control('down').click(),
      () => waves.control('up').click(),
      async () => {
        const { height } = await canvas.boundingBox();
        await canvas.click({ position: { x: 8, y: height - 8 } });
      },
      async () => {
        await canvas.hover();
        await page.mouse.wheel(0, 40);
      }
    ]) {
      await input();
      await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
      // The engine has already stopped reporting the failure.
      await expect
        .poll(async () => (await waves.evidence()).snapshot.lastRuntimeFailureCode)
        .toBeUndefined();
      await shows(failed);
    }
  };
  const on = (card) =>
    expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(card);

  await page.evaluate((wml) => {
    document.querySelector('#wml-input').value = wml;
    document.querySelector('#btn-load-context').click();
  }, exhaustsMemory);
  await on('start');
  await waves.control('ok').click();
  await on('full');
  await waves.control('ok').click();
  await staysThroughInput({
    text: 'Error: Browser memory was exhausted. The page context was reset.',
    level: 'error'
  });
  // A load is a navigation.
  await waves.openExample('wml306PolicyRecovery');
  await shows({ level: 'routine' });

  await waves.control('ok').click();
  await on('failure');
  await waves.control('ok').click();
  await staysThroughInput({
    text: 'Error: The requested page action could not be completed.',
    level: 'error'
  });
  // So is another card.
  await waves.control('back').click();
  await on('home');
  await shows({ level: 'routine' });
});

test('correcting a field leaves an unrelated error alone', async (t) => {
  const story = await openStrip(t);
  const { page, waves, shows } = story;
  await emptyUsername(story);
  await page.evaluate(() => {
    URL.createObjectURL = () => {
      throw new Error('Unable to save timeline.');
    };
  });
  await waves.openTools('timeline');
  await page.locator('#btn-export-timeline').click();
  const failed = { text: 'Error: Unable to save timeline.', level: 'error' };
  await shows(failed);
  await waves.control('deck').focus();
  await page.keyboard.type('bob');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focusIndex(waves)).toBe(1);
  await shows(failed);
});

test('a link out of a bundled deck is reported once, and later keys speak for themselves', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  await waves.openExample('basic');
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured external intent'), level: 'routine' });
  const report = (await strip()).text;
  await expect(waves.control('announcer')).toHaveText(report);

  await waves.control('up').click();
  await expect(waves.control('announcer')).toHaveText('Handled key: up');
  await page.keyboard.press('ArrowDown');
  await expect(waves.control('announcer')).toHaveText('Keyboard: down');
  await shows({ text: report, level: 'routine' });
});

test('OK or a click on a link that is already waiting reports it again', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  const body = page.locator('body');
  const other = async () => {
    // Any other routine message takes the report off the strip.
    await page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.postStatus('Snapshot refreshed.'));
    await shows({ text: 'Snapshot refreshed.' });
  };
  await waves.openExample('basic');
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured external intent') });
  const report = (await strip()).text;
  const { render } = await waves.evidence();
  const link = render.draw.find((command) => command.type === 'link' && command.focused);
  const row = await waves
    .control('deck')
    .evaluate((element) => parseFloat(getComputedStyle(element).lineHeight));
  const clickRow = (y) =>
    waves.control('deckCanvas').click({ position: { x: 12, y: (y + 0.5) * row } });

  for (const again of [
    () => waves.control('ok').click(),
    () => page.keyboard.press('Enter'),
    () => clickRow(link.y)
  ]) {
    await other();
    await again();
    await shows({ text: report, level: 'routine' });
    await expect(waves.control('announcer')).toHaveText(report);
  }
  // Not a link out of the deck: beside the items, a scroll, another item, and the link to another card.
  await other();
  await clickRow(0);
  await waves.control('deckCanvas').hover();
  await page.mouse.wheel(0, 40);
  await waves.control('up').click();
  await expect(body).toHaveAttribute('data-engine-action-state', 'idle');
  await shows({ text: 'Snapshot refreshed.' });
  await waves.control('ok').click();
  await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('next');
  await shows({ text: '' });
});

test('a link left waiting by the Network route is not news to the next key in Bundled', async (t) => {
  // Reduced from a Bombadil trace.
  const { waves, strip, shows } = await openStrip(t);
  await waves.openExample('basic');
  await waves.switchRoute('network');
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ word: 'failed', level: 'error' });
  await waves.switchRoute('bundled');
  const { snapshot } = await waves.evidence();
  assert.equal(snapshot.externalNavigationIntent, 'http://example.com/other.wml');
  const before = await strip();
  await waves.control('up').click();
  await expect(waves.control('announcer')).toHaveText('Handled key: up');
  assert.equal((await strip()).text, before.text);
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured external intent'), level: 'routine' });
});

test('OK on a form that is already waiting reports it again, and opening its field does not', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await page.keyboard.type('bob');
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured external intent') });
  const report = (await strip()).text;
  await page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.postStatus('Snapshot refreshed.'));
  await page.keyboard.type('x');
  await shows({ text: 'Snapshot refreshed.' });
  await waves.control('ok').click();
  await shows({ text: report, level: 'routine' });
});

// Known gaps. Each step that cannot work yet is expected to fail, with the engine work it waits for. When
// that work lands the step stops failing, and this does instead: make the step a plain assertion then.
const notYet = (step, waitsFor) =>
  assert.rejects(step, undefined, `this works now, so the gap is closed: ${waitsFor}`);
const soon = (strip, view) => expect.poll(strip, { timeout: 500 }).toMatchObject(view);

test('a script that fails again after the card was left: known gap', async (t) => {
  const { waves, strip, shows } = await openStrip(t);
  const on = (card) =>
    expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(card);
  await waves.openExample('scriptLinkExecution');
  await waves.control('ok').click();
  const failed = { text: expect.stringContaining('Script error ('), level: 'error' };
  await shows(failed);
  await waves.control('down').click();
  await waves.control('ok').click();
  await on('done');
  await shows(clear);
  await waves.control('back').click();
  await on('home');
  while ((await waves.evidence()).snapshot.focusedLinkIndex !== 0) {
    await waves.control('up').click();
    await expect(waves.control('announcer')).toHaveText('Handled key: up');
  }
  await waves.control('ok').click();
  await expect(waves.control('announcer')).toHaveText('Handled key: enter');
  await notYet(soon(strip, failed), 'engine: script execution sequence number');
});

test('an untouched field refused by OK, then the wheel, then a correction: known gap', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('empty value is not allowed'), level: 'error' });
  // This host keeps the field that the refusal opened, without sending the frame that shows it.
  await waves.control('deckCanvas').hover();
  await page.mouse.wheel(0, 40);
  await shows({ text: 'Error: Engine input references a stale frame', level: 'error' });
  await page.keyboard.type('bob');
  await expect
    .poll(async () => (await waves.evidence()).snapshot.focusedInputEditValue)
    .toBe('bob');
  await notYet(soon(strip, clear), 'engine lane item 5: failure code for an empty refusal');
});

test('the word follows a failed load, Dismiss, and the next bundled deck', async (t) => {
  const { waves, shows } = await openStrip(t);
  assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  await shows({ word: 'failed', level: 'error' });
  await waves.control('dismiss').click();
  // No network deck was loaded, so there is none to go back to.
  await shows({ word: 'ready', text: 'Returned to the last committed deck.', level: 'routine' });
  await waves.openExample('basic');
  await shows({ word: 'loaded', text: expect.stringContaining(STATUS_TEXT.loadedBundled) });
});

test('a more important message is not replaced, and the next deck clears it', async (t) => {
  const { page, waves, shows } = await openStrip(t);
  const post = (...message) =>
    page.evaluate((args) => window.__WAVENAV_STORY_EVIDENCE__.postStatus(...args), message);
  await post('Snapshot refreshed.');
  await shows({ text: 'Snapshot refreshed.', level: 'routine' });
  await post('Script alert("Hi") shown.', 'notice');
  await post('Snapshot refreshed.');
  await shows({ text: 'Script alert("Hi") shown.', level: 'notice' });
  await post('Error: x');
  await post('Script alert("Hi") shown.', 'notice');
  await shows({ text: 'Error: x', level: 'error' });
  await waves.openExample('basic');
  await shows({ word: 'loaded', level: 'routine' });
});
