import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openNetworkStory, wml } from './story-page.mjs';

// The engine repeats a link or a form that waits for the host in every frame, whatever the key was. One that failed
// still waits. Only Retry may send it again: the server can have taken a form whose answer was lost.

const DECK = wml(
  '<card id="home"><p><a href="gone">Gone</a> <a href="other">Other</a> <a href="#two">Two</a></p></card>' +
    '<card id="two"><p>Two <a href="other">Other</a></p></card>'
);
const FORM = wml(
  '<card id="home"><p>Name <input name="n" value="AB"/>' +
    '<anchor><go href="form" method="post"><postfield name="n" value="$(n)"/></go>Send</anchor></p></card>'
);
// Opens the deck. `sent` has every request since, and only the paths in `works` answer.
const open = async (t, deck = DECK) => {
  const sent = [];
  const works = new Set(['']);
  let wait = Promise.resolve();
  const story = await openNetworkStory(t, async (path, request) => {
    if (path) sent.push([request.method(), path, request.postData()].filter(Boolean).join(' '));
    await wait;
    if (!works.has(path)) return null;
    return path ? wml('<card id="there"><p>There</p></card>') : deck;
  });
  const { page, waves, origin } = story;
  const idle = () =>
    expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  // Clicks controls of the page, one after another.
  const press = async (...names) => {
    for (const name of names) {
      await waves.control(name).click();
      await idle();
    }
  };
  // Presses keys of the computer, with the focus on the deck.
  const type = async (...keys) => {
    await waves.control('deck').focus();
    for (const key of keys) {
      await page.keyboard.press(key);
      await idle();
    }
  };
  // Every request waits from now on, until the function that this returns is called.
  const hold = () => {
    let release;
    wait = new Promise((resolve) => (release = resolve));
    return release;
  };
  const failed = () => expect(waves.control('recovery')).toBeVisible();
  const card = (id) =>
    expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(id);
  assert.equal(await waves.openAddress(origin), 'loaded');
  await idle();
  return { ...story, sent, works, press, type, idle, hold, failed, card };
};

test('a link that failed is sent again by Retry, and by no key', async (t) => {
  const { page, waves, sent, works, press, type, idle, failed, card } = await open(t);
  await press('ok');
  await failed();
  await press('down', 'up', 'ok');
  await type('ArrowDown', 'ArrowUp', 'Enter', 'x');
  await waves.control('deckCanvas').hover();
  await page.mouse.wheel(0, 100);
  await idle();
  assert.deepEqual(sent, ['GET gone']);
  await failed();

  // Another link is another request.
  await press('down', 'ok', 'down');
  assert.deepEqual(sent, ['GET gone', 'GET other']);
  await failed();
  // The third link leads to a card of the same deck.
  await press('ok');
  await card('two');
  assert.deepEqual(sent, ['GET gone', 'GET other']);
  await failed();

  works.add('other');
  await press('retry');
  await card('there');
  assert.deepEqual(sent, ['GET gone', 'GET other', 'GET other']);
});

test('a form that failed is posted again by Retry, and by no key', async (t) => {
  const { waves, sent, works, press, type, failed, card } = await open(t, FORM);
  await press('down', 'ok');
  await failed();
  await expect(waves.control('failureMessage')).toContainText('Retrying may submit it again.');
  await press('down', 'up', 'ok');
  assert.deepEqual(sent, ['POST form n=AB']);
  await press('retry');
  assert.deepEqual(sent, ['POST form n=AB', 'POST form n=AB']);
  await failed();

  // With another value it is another form.
  await press('up');
  await type('x', 'ArrowDown');
  assert.equal(sent.length, 2);
  works.add('form');
  await press('ok');
  await card('there');
  assert.deepEqual(sent.slice(2), ['POST form n=ABx']);
});

test('Back from the card of a link that failed does not send it again', async (t) => {
  const { sent, press, failed, card } = await open(t);
  await press('up', 'ok');
  await card('two');
  await press('ok');
  await failed();
  await press('back');
  await card('home');
  assert.deepEqual(sent, ['GET other']);
});

// The link is no longer about to be sent again, so OK on it is a new request. Nothing else is.
for (const [title, end] of [
  [
    'failed, once the failure was dismissed',
    async ({ press, failed }) => {
      await press('ok');
      await failed();
      await press('dismiss');
    }
  ],
  [
    'was stopped',
    async ({ waves, sent, hold, idle }) => {
      const release = hold();
      await waves.control('ok').click();
      await expect.poll(() => sent.length).toBe(1);
      await waves.control('go').click();
      await idle();
      release();
    }
  ]
]) {
  test(`a link that ${title}, is sent again by OK on it, and by no other key`, async (t) => {
    const story = await open(t);
    const { waves, sent, works, press, type, card } = story;
    await end(story);
    await press('down', 'up', 'down', 'down', 'ok');
    await card('two');
    await press('back');
    await card('home');
    await expect(waves.control('recovery')).toBeHidden();
    assert.deepEqual(sent, ['GET gone']);
    while ((await waves.evidence()).snapshot.focusedLinkIndex !== 0) await type('ArrowUp');
    works.add('gone');
    await press('ok');
    await card('there');
    assert.deepEqual(sent, ['GET gone', 'GET gone']);
  });
}

// The second failure is about another address, and the link still waits behind it.
test('a link that failed is not sent again after another address failed as well', async (t) => {
  const { page, waves, origin, sent, press, card } = await open(
    t,
    wml(
      '<card id="home"><onevent type="ontimer"><go href="#two"/></onevent><timer value="30"/>' +
        '<p><a href="gone">Gone</a></p></card><card id="two"><p>Two</p></card>'
    )
  );
  await press('ok');
  assert.equal(await waves.openAddress(`${origin}address`), 'error');
  await press('down', 'up');
  // A timer of the deck runs out too.
  await card('two');
  await page.waitForTimeout(200);
  assert.deepEqual(sent, ['GET gone', 'GET address']);
});

// Picking an option can open a link. The list takes that key, so it is not the deck's OK.
test('a link that an option opens is sent when the option is picked', async (t) => {
  const { sent, works, press, type, card } = await open(
    t,
    wml(
      '<card id="home"><p><select name="s"><option value="1">One</option>' +
        '<option value="2" onpick="gone">Two</option></select> <a href="other">Other</a></p></card>'
    )
  );
  await type('Enter', 'ArrowDown', 'Enter');
  assert.deepEqual(sent, ['GET gone']);
  await press('down');
  assert.deepEqual(sent, ['GET gone']);
  works.add('gone');
  await press('retry');
  await card('there');
});
