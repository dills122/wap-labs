import { test } from 'node:test';
import { expect } from '@playwright/test';
import { notYet } from './known-gap.mjs';
import { openNetworkStory, openRaw, wml } from './story-page.mjs';
import { STATUS_TEXT } from './waves-page.mjs';

// The offer to restore a session is in session-recovery.test.mjs, on a built page. This needs the dev server, to
// read what the page has saved. A file cannot do both: a build changes how the dev server caches the
// dependencies that it shares with the other tests.

// What Waves would offer to restore if it stopped now.
const savedSession = (page) =>
  page.evaluate(async () => {
    const { getApplicationStateStore } = await import('/src/app/application-state-store.ts');
    return (await getApplicationStateStore().load()).state.safeSession;
  });
for (const first of ['a deck', 'a deck and a failed address']) {
  test(`pasted WML after ${first} is never saved as the session to restore`, async (t) => {
    const { page, waves, origin } = await openNetworkStory(t, async (path) =>
      path === 'missing' ? null : wml('<card id="here"><p>Here</p></card>')
    );
    const saved = (session) => expect.poll(() => savedSession(page)).toEqual(session);
    const card = (id) =>
      expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(id);
    await waves.openAddress(`${origin}here`);
    const here = { kind: 'network-get', url: `${origin}here#here` };
    await saved({ recoveryPending: true, session: here });
    if (first !== 'a deck') {
      expect(await waves.openAddress(`${origin}missing`)).toBe('error');
    }
    await openRaw(
      page,
      wml('<card id="raw"><p><a href="#two">Two</a></p></card><card id="two"><p>Two</p></card>')
    );
    await expect(waves.control('statusMessage')).toHaveText(STATUS_TEXT.rawLoaded);
    await saved({ recoveryPending: false });
    for (const [key, id] of [
      ['ok', 'two'],
      ['back', 'raw']
    ]) {
      await waves.control(key).click();
      await card(id);
      await expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
      // Saving is a task of its own. Two frames are more than it takes.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      );
      expect(await savedSession(page)).toEqual({ recoveryPending: false });
    }
    await waves.openAddress(`${origin}here`);
    await saved({ recoveryPending: true, session: here });
  });
}

// A key in the pasted deck writes its card into the history entry of the page before it, which has no such card.
test('Back after a deck was pasted between two pages: known gap', async (t) => {
  const { page, waves, origin } = await openNetworkStory(t, async (path) =>
    ['a', 'b'].includes(path) ? wml(`<card id="in-${path}"><p>Page</p></card>`) : null
  );
  const idle = () =>
    expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
  const card = async () => (await waves.evidence()).snapshot.activeCardId;
  await waves.openAddress(`${origin}a`);
  await openRaw(
    page,
    wml('<card id="one"><p><a href="#two">Two</a></p></card><card id="two"><p>Two</p></card>')
  );
  await expect(waves.control('statusMessage')).toHaveText(STATUS_TEXT.rawLoaded);
  await waves.control('ok').click();
  await expect.poll(card).toBe('two');
  await idle();
  await waves.openAddress(`${origin}b`);
  await expect.poll(card).toBe('in-b');
  // The first failure does not end it: every further Back fails in the same way.
  for (const time of ['first', 'second']) {
    await waves.control('back').click();
    await idle();
    await notYet(
      async () => expect(await card()).toBe('in-a'),
      `ticket M1-38: the ${time} Back opens the page before`
    );
  }
  await expect(waves.control('statusMessage')).toHaveText('Error: Card id not found');
});
