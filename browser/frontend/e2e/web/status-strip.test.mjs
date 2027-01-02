import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { notYet } from './known-gap.mjs';
import { openRaw, openStory, wml } from './story-page.mjs';
import { STATUS_TEXT } from './waves-page.mjs';

// The strip's rules, on real decks and the real engine. The rules are read from the story evidence. The
// tests at the end, and the Bombadil suites, hold the page to them.
const openStrip = async (t, query) => {
  const { page, waves } = await openStory(t, query);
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
    text: 'Error: username: That character is not allowed here.',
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

const on = (waves, card) =>
  expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(card);

// OK on card `full` copies 60 kB into 20 variables, which is more than the engine's 1 MB holds.
const copies = Array.from({ length: 20 }, (_, n) => `<setvar name="V${n}" value="$(F)"/>`).join('');
const exhaustsMemory = `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
<card id="start"><do type="accept"><go href="#full"><setvar name="F" value="${'x'.repeat(60_000)}"/></go></do><p>Start</p></card>
<card id="full"><do type="accept"><refresh>${copies}</refresh></do><p>Full</p></card>
</wml>`;
test('a runtime failure stays until its command succeeds, or the next navigation', async (t) => {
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
  const exhausted = {
    text: 'Error: The deck ran out of memory. Its variables and history were cleared.',
    level: 'error'
  };

  await openRaw(page, exhaustsMemory);
  await on(waves, 'start');
  await waves.control('ok').click();
  await on(waves, 'full');
  await waves.control('ok').click();
  await staysThroughInput(exhausted);
  // The reset emptied the variable, so the same command now succeeds.
  await waves.control('ok').click();
  await shows(clear);

  await waves.openExample('wml306PolicyRecovery');

  await waves.control('ok').click();
  await on(waves, 'failure');
  await waves.control('ok').click();
  await staysThroughInput({
    text: 'Error: That action could not be completed.',
    level: 'error'
  });
  // Its command can only fail again here. Another card is a navigation.
  await waves.control('back').click();
  await on(waves, 'home');
  await shows({ level: 'routine' });
});

// The same failure, raised by picking the second option of a list.
const exhaustsMemoryOnPick = `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
<card id="start"><do type="accept"><go href="#list"><setvar name="F" value="${'x'.repeat(60_000)}"/></go></do><p>Start</p></card>
<card id="list"><p><select name="S"><option value="a">First</option>
<option value="b">Second<onevent type="onpick"><refresh>${copies}</refresh></onevent></option>
</select></p></card>
</wml>`;
test('a failure left by picking from a list with Enter goes when Enter next succeeds', async (t) => {
  const { page, waves, shows } = await openStrip(t);
  const picking = (name) =>
    expect
      .poll(async () => (await waves.evidence()).snapshot.focusedSelectEditName ?? null)
      .toBe(name);
  await openRaw(page, exhaustsMemoryOnPick);
  await on(waves, 'start');
  await waves.control('deck').focus();
  await page.keyboard.press('Enter');
  await on(waves, 'list');
  const failed = {
    text: 'Error: The deck ran out of memory. Its variables and history were cleared.',
    level: 'error'
  };
  await page.keyboard.press('Enter');
  await picking('S');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await picking(null);
  await shows(failed);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  await shows(failed);
  await page.keyboard.press('Enter');
  await picking('S');
  await shows(clear);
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
  await shows({ text: expect.stringContaining('captured, not fetched'), level: 'routine' });
  const report = (await strip()).text;
  await expect(waves.control('announcer')).toHaveText(report);

  await waves.control('up').click();
  await expect(waves.control('announcer')).toHaveText('Handset key: up');
  await page.keyboard.press('ArrowDown');
  await expect(waves.control('announcer')).toHaveText('Keyboard: down');
  await shows({ text: report, level: 'routine' });
});

test('OK or a click on a link that is already waiting reports it again', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  const body = page.locator('body');
  const other = async () => {
    // Any other routine message takes the report off the strip.
    await waves.postStatus('Snapshot refreshed.');
    await shows({ text: 'Snapshot refreshed.' });
  };
  await waves.openExample('basic');
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured, not fetched') });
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

// Twenty-four rows with a link above them, on a display of twenty.
const longCard = (href) =>
  wml(
    `<card id="long"><p><a href="${href}">Away</a><br/>` +
      Array.from({ length: 24 }, (_, row) => `Row ${row}<br/>`).join('') +
      '<a href="#end">End</a></p></card><card id="end"><p>End</p></card>'
  );
const focusIsShown = (waves, shown) =>
  expect.poll(async () => (await waves.evidence()).display.focusedItemShown).toBe(shown);

test('an OK that only brings a waiting link back to the display does not report it', async (t) => {
  const { page, waves, shows } = await openStrip(t);
  await openRaw(page, longCard('http://example.com/away'));
  await on(waves, 'long');
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured, not fetched') });
  for (const ok of [() => waves.control('ok').click(), () => page.keyboard.press('Enter')]) {
    for (let press = 0; press < 2; press++) await waves.control('down').click();
    await focusIsShown(waves, false);
    await waves.postStatus('Snapshot refreshed.');
    await ok();
    await focusIsShown(waves, true);
    await shows({ text: 'Snapshot refreshed.' });
    await ok();
    await shows({ text: expect.stringContaining('captured, not fetched') });
  }
});

test('a click on a link that is on the display follows it at once, while the focus is off it', async (t) => {
  const { page, waves } = await openStrip(t);
  await openRaw(page, longCard('#end'));
  await on(waves, 'long');
  await waves.control('deckCanvas').hover();
  const links = async () =>
    (await waves.evidence()).render.draw.filter(({ type }) => type === 'link');
  const { display } = await waves.evidence();
  const end = display.contentRows - display.rows;
  for (let row = 1; row <= end; row++) {
    await page.mouse.wheel(0, 40);
    await expect.poll(async () => (await waves.evidence()).display.offsetRow).toBe(row);
  }
  await focusIsShown(waves, false);
  assert.equal(await focusIndex(waves), 0);
  const last = (await links()).at(-1);
  const height = await waves
    .control('deck')
    .evaluate((element) => parseFloat(getComputedStyle(element).lineHeight));
  await waves
    .control('deckCanvas')
    .click({ position: { x: 12, y: (last.y - end + 0.5) * height } });
  await on(waves, 'end');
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
  await expect(waves.control('announcer')).toHaveText('Handset key: up');
  assert.equal((await strip()).text, before.text);
  await waves.control('down').click();
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured, not fetched'), level: 'routine' });
});

test('OK on a form that is already waiting reports it again, and opening its field does not', async (t) => {
  const { page, waves, strip, shows } = await openStrip(t);
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await page.keyboard.type('bob');
  await waves.control('ok').click();
  await shows({ text: expect.stringContaining('captured, not fetched') });
  const report = (await strip()).text;
  await waves.postStatus('Snapshot refreshed.');
  await page.keyboard.type('x');
  await shows({ text: 'Snapshot refreshed.' });
  await waves.control('ok').click();
  await shows({ text: report, level: 'routine' });
});

// Known gaps. The last step of each waits for engine work.
const soon = (strip, view) => expect.poll(strip, { timeout: 500 }).toMatchObject(view);
// The Bombadil suites allow for this gap too. Once the engine returns a frame for an empty refusal,
// `stillOpen` in refusedFieldStaysOpen (../bombadil/refusals.ts) becomes `after.editing`.
const EMPTY_REFUSAL = 'engine lane item 5, ticket C5-13: a failure code for an empty refusal';
// What the engine did, whatever the host makes of it.
const traced = (waves, kind) => async () =>
  (await waves.evidence()).traceEntries.filter((entry) => entry.kind === kind).length;

test('a script that fails again after the card was left: known gap', async (t) => {
  const { waves, strip, shows } = await openStrip(t);
  const runs = traced(waves, 'ACTION_SCRIPT');
  await waves.openExample('scriptLinkExecution');
  await waves.control('ok').click();
  const failed = { text: expect.stringContaining('Script error ('), level: 'error' };
  await shows(failed);
  await expect.poll(runs).toBe(1);
  await waves.control('down').click();
  await waves.control('ok').click();
  await on(waves, 'done');
  await shows(clear);
  await waves.control('back').click();
  await on(waves, 'home');
  while ((await focusIndex(waves)) !== 0) {
    const index = await focusIndex(waves);
    await waves.control('up').click();
    await expect.poll(() => focusIndex(waves)).not.toBe(index);
  }
  await waves.control('ok').click();
  await expect.poll(runs).toBe(2);
  await notYet(soon(strip, failed), 'ticket C5-14, then M1-37: script execution sequence number');
});

// This host keeps the field that OK's refusal opened, without sending the frame that shows it. The wheel
// then refers to a frame that the engine has left, and that error outlives the correction.
test('an untouched field refused by OK, then the wheel, then a correction: known gap', async (t) => {
  const { page, waves, strip } = await openStrip(t);
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await waves.control('ok').click();
  await expect.poll(traced(waves, 'INPUT_EDIT_REJECT')).toBe(1);
  await waves.control('deckCanvas').hover();
  const turned = page.evaluate(
    () => new Promise((done) => addEventListener('wheel', () => done(), { once: true }))
  );
  await page.mouse.wheel(0, 40);
  await turned;
  await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  await page.keyboard.type('bob');
  await expect
    .poll(async () => (await waves.evidence()).snapshot.focusedInputEditValue)
    .toBe('bob');
  await notYet(soon(strip, clear), EMPTY_REFUSAL);
});

// The desktop app turns every engine error into "Engine command failed.", so it does not know a refused
// empty field: the strip reads "Failed", and the error outlives the correction. With a failure code, the
// engine's answer is a frame and not an error, as it is for a refused character.
test('an empty field refused and corrected in the desktop app: known gap', async (t) => {
  const story = await openStrip(t, '?native-errors');
  const { page, waves, strip } = story;
  await emptyUsername(story);
  await waves.control('down').click();
  await expect.poll(traced(waves, 'INPUT_EDIT_REJECT')).toBe(1);
  await page.keyboard.type('bob');
  await expect
    .poll(async () => (await waves.evidence()).snapshot.focusedInputEditValue)
    .toBe('bob');
  await notYet(soon(strip, clear), EMPTY_REFUSAL);
});
test('a refused character in the desktop app is an error until it is corrected', async (t) => {
  // The same path with a failure code, which is how the empty field will work.
  const { page, waves, shows } = await openStrip(t, '?native-errors');
  await waves.openExample('formsUsernameValidation');
  await waves.control('deck').focus();
  await page.keyboard.type('bobé');
  await waves.control('down').click();
  await shows({ word: 'loaded', level: 'error' });
  await page.keyboard.press('Backspace');
  await shows(clear);
});

test('the word follows a failed load, Dismiss, and the next bundled deck', async (t) => {
  const { waves, shows } = await openStrip(t);
  assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  await shows({ word: 'failed', level: 'error' });
  await waves.control('dismiss').click();
  // No network deck was loaded, so there is none to go back to.
  await shows({ word: 'ready', text: 'Back on the last deck that loaded.', level: 'routine' });
  await waves.openExample('basic');
  await shows({ word: 'loaded', text: expect.stringContaining(STATUS_TEXT.loadedBundled) });
});

test('an event does not replace a more important message, and the next deck clears it', async (t) => {
  const { waves, shows } = await openStrip(t);
  const post = waves.postStatus;
  await post('Snapshot refreshed.');
  await shows({ text: 'Snapshot refreshed.', level: 'routine' });
  await post('Script alert: "Hi"', 'notice');
  await post('Snapshot refreshed.');
  await shows({ text: 'Script alert: "Hi"', level: 'notice' });
  await post('Error: x');
  await post('Script alert: "Hi"', 'notice');
  await shows({ text: 'Error: x', level: 'error' });
  await waves.openExample('basic');
  await shows({ word: 'loaded', level: 'routine' });
});

// From here on, what the page shows.
const openDrawn = async (t, query) => {
  const story = await openStrip(t, query);
  const { waves, strip } = story;
  const word = waves.control('statusWord');
  const message = waves.control('statusMessage');
  const agrees = async () => {
    const { word: state, text, level } = await strip();
    await expect(waves.control('status')).toHaveAttribute('data-state', state);
    await expect(waves.control('status')).toHaveAttribute('data-level', level);
    assert.equal(await message.textContent(), text);
  };
  return { ...story, word, message, agrees };
};

test('a very long message, or one with markup and line breaks, stays one line of plain text', async (t) => {
  // Review Focus 4
  const { page, waves, message, agrees } = await openDrawn(t);
  const overflows = () => message.evaluate((el) => el.scrollWidth > el.clientWidth);
  const markup = 'Script alert: "<b>Hi</b>\n\n<img src=x>\tyou"';
  for (const [text, cut] of [
    [markup, false],
    [`Script alert: "${'long '.repeat(1000)}"`, true],
    ['x'.repeat(5000), true],
    [`${'line\n'.repeat(1000)}<b>end</b>`, true]
  ]) {
    for (const width of [880, 375]) {
      await page.setViewportSize({ width, height: 640 });
      await waves.openExample('basic');
      const before = await page.locator('.status-bar').boundingBox();
      await waves.postStatus(text, 'notice');
      await agrees();
      await expect(message).toHaveAttribute('title', text);
      assert.equal(await waves.control('status').locator('b, img').count(), 0);
      const { height } = await waves.control('status').boundingBox();
      assert.equal(height, 28);
      assert.deepEqual(await page.locator('.status-bar').boundingBox(), before);
      if (cut || width === 880) assert.equal(await overflows(), cut);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  }
});

test('while the failure bar holds the message, the strip says only Failed, until it has an answer', async (t) => {
  const { waves, word, message, agrees } = await openDrawn(t);
  assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  const onlyFailed = async () => {
    await expect(word).toHaveText('Failed');
    await expect(word).toBeVisible();
    await expect(message).toBeHidden();
    await expect(waves.control('statusIcon')).toBeHidden();
    await expect(waves.control('failureMessage')).toBeVisible();
    await agrees();
    await expect(waves.control('failureMessage')).toHaveText(await message.textContent());
  };
  await onlyFailed();
  const failure = await message.textContent();
  // Nobody asked for this, and the failure is more important.
  await waves.postStatus('Snapshot refreshed.');
  await onlyFailed();
  // What the user does next is answered beside the word. The bar keeps the failure.
  await waves.openLibrary();
  await expect(message).toHaveText('Library opened.');
  await expect(message).toBeVisible();
  await expect(word).toHaveText('Failed');
  await expect(waves.control('statusIcon')).toHaveCount(0);
  await expect(waves.control('failureMessage')).toBeVisible();
  await expect(waves.control('failureMessage')).toHaveText(failure);
  await agrees();
  await waves.closeLibrary();
  // Another error is nowhere else, so the strip shows it.
  await waves.postStatus('Error: Unable to save timeline.');
  await expect(message).toBeVisible();
  await expect(waves.control('statusIcon')).toBeVisible();
  await waves.control('dismiss').click();
  await expect(message).toBeVisible();
  await expect(message).toHaveText('Back on the last deck that loaded.');
});

test('a Tools result is on the strip, and one that comes late is in the docked panel', async (t) => {
  const { page, waves, message } = await openDrawn(t);
  const line = waves.control('toolsResult');
  const press = (name) => page.locator(`#btn-${name}`).click();
  const fail = async () =>
    assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  await waves.openTools('timeline');
  await expect(line).toBeHidden();
  // Nothing stands on the strip.
  await press('health');
  await expect(message).toContainText(STATUS_TEXT.health);
  await expect(line).toBeHidden();

  for (const [name, result] of [
    ['health', STATUS_TEXT.health],
    ['render', STATUS_TEXT.rendered],
    ['export-timeline', 'Timeline exported.']
  ]) {
    await fail();
    await expect(message).toBeHidden();
    await press(name);
    await expect(message).toContainText(result);
    await expect(message).toBeVisible();
    await expect(waves.control('announcer')).toContainText(result);
    await expect(waves.control('statusWord')).toHaveText('Failed');
    await expect(waves.control('failureMessage')).toBeVisible();
    await expect(line).toBeHidden();
  }

  // Health, and then Edit address, which is answered first. Then the failure is on the strip again. So the
  // result is late, and the failure is more important.
  await fail();
  const health = await page.locator('#btn-health').elementHandle();
  await waves.control('editAddress').evaluate(
    (editAddress, [health, failure]) => {
      health.click();
      editAddress.click();
      window.__WAVENAV_STORY_EVIDENCE__.postStatus(failure, 'error');
    },
    [health, await message.textContent()]
  );
  await expect(line).toBeVisible();
  await expect(line).toContainText(STATUS_TEXT.health);
  await expect(waves.control('statusWord')).toHaveText('Failed');
  await expect(message).toBeHidden();
  assert.equal(await line.evaluate((el) => !!el.closest('[aria-live], [role], output')), false);
  const { width } = await line.boundingBox();
  assert.ok(width > 300, `the line is as wide as the panel: ${width}`);
  await waves.openAddress('http://fixtures.test/examples/basic.wml');
  await expect(message).toContainText(STATUS_TEXT.loadedNetwork);
  await expect(line).toBeHidden();
});

test('the word takes its colour from the state, and the icon and message from the level', async (t) => {
  const { page, waves, word, message } = await openDrawn(t);
  const role = (name) =>
    page.evaluate((property) => {
      const probe = document.body.appendChild(document.createElement('span'));
      probe.style.cssText = `transition: none; color: var(${property})`;
      const { color } = getComputedStyle(probe);
      probe.remove();
      return color;
    }, `--waves-${name}`);
  const [signal, text, warning, failure] = await Promise.all(
    ['signal', 'text', 'warning', 'failure'].map(role)
  );
  assert.equal(new Set([signal, text, warning, failure]).size, 4);
  const colours = async (wordColour, messageColour, iconColour) => {
    await expect(word).toHaveCSS('color', wordColour);
    await expect(message).toHaveCSS('color', messageColour);
    if (iconColour) await expect(waves.control('statusIcon')).toHaveCSS('color', iconColour);
    else await expect(waves.control('statusIcon')).toHaveCount(0);
  };
  await waves.openExample('basic');
  await colours(signal, text);
  await waves.postStatus('Script alert: "Hi"', 'notice');
  await colours(signal, text, warning);
  await waves.postStatus('Error: Unable to save timeline.');
  await expect(word).toHaveText('Loaded');
  await colours(signal, failure, failure);
  await waves.openAddress('http://fixtures.test/missing');
  await waves.postStatus('Error: Unable to save timeline.');
  await expect(word).toHaveText('Failed');
  await colours(failure, failure, failure);
});

test('a command that fails again leaves its error on the page', async (t) => {
  // The delay stands for an engine call that takes long enough to see.
  const { page, waves, strip, message, agrees } = await openDrawn(
    t,
    '?host-delay=engineHandleInputFrame:300'
  );
  await waves.openExample('wml306PolicyRecovery');
  await waves.control('ok').click();
  await on(waves, 'failure');
  await waves.control('ok').click();
  const failed = 'Error: That action could not be completed.';
  await expect(message).toHaveText(failed);
  await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  await waves.control('status').evaluate((status) => {
    window.stripChanges = [];
    new MutationObserver((changes) => window.stripChanges.push(...changes)).observe(status, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true
    });
  });
  await waves.control('ok').click();
  await expect.poll(async () => (await strip()).text).toBe('');
  await expect(message).toHaveText(failed);
  await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  await agrees();
  await expect(message).toHaveText(failed);
  assert.equal(await page.evaluate(() => window.stripChanges.length), 0);
});
