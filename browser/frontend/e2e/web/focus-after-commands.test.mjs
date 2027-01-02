import { test } from 'node:test';
import { expect } from '@playwright/test';
import { onMac, openNetworkStory, openStory, wml } from './story-page.mjs';

// A command never leaves the keyboard nowhere. When the focus falls to the page's body, the next Tab starts
// again at the top of the page.

const MISSING = 'http://fixtures.test/missing';
const focused = (page) =>
  page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
const settled = (page) =>
  expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');
// Each command is run from the keyboard, as its user would.
const pressed = async (page, control, key = 'Enter') => {
  await control.focus();
  await page.keyboard.press(key);
  await settled(page);
};
// The browser takes the focus from an element that was hidden when it next draws, so this looks after that.
const keepsFocus = async (page) => {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
  expect(await focused(page)).not.toBe('BODY');
};

test('commands that close or hide something keep the focus in the page', async (t) => {
  const { page, waves } = await openStory(t);
  const { control } = waves;
  const now = (name) => expect(control(name)).toBeFocused();

  for (const [opener, closer] of [
    ['library', 'libraryClose'],
    ['preferences', 'preferencesClose']
  ]) {
    await pressed(page, control(opener));
    await pressed(page, control(closer));
    await now(opener);
    await pressed(page, control(opener));
    await page.keyboard.press('Escape');
    await now(opener);
  }
  // From one view to the other, and out.
  await pressed(page, control('library'));
  await pressed(page, control('preferences'));
  await page.keyboard.press('Escape');
  await now('preferences');
  await pressed(page, control('help'));
  await pressed(page, control('library'));
  await page.keyboard.press('Escape');
  await now('library');
  await pressed(page, control('help'));
  await now('help');

  await waves.openAddress(MISSING);
  await pressed(page, control('retry'));
  await now('retry');
  await pressed(page, control('details'));
  await expect(page.locator('[data-devtools-value="navigation-status"]')).toBeFocused();
  await pressed(page, control('tools'));
  await now('tools');
  await pressed(page, control('editAddress'));
  await now('address');
  await pressed(page, control('dismiss'));
  await now('deck');
  await waves.openAddress(MISSING);
  // Choosing the other route takes the failure bar away.
  await pressed(page, control('routeBundled'));
  await now('routeBundled');
});

test('opening a deck from the Library keeps the focus in the page', async (t) => {
  const { page, waves } = await openStory(t);
  await pressed(page, waves.control('library'));
  await pressed(page, page.locator('#library-example-list button').first());
  await expect(waves.control('libraryView')).toBeHidden();
  await keepsFocus(page);
});

test('Remove on a favorite', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openLibrary();
  await pressed(page, waves.control('addFavorite'));
  const remove = waves.control('favorites').getByRole('button', { name: /Remove/ });
  await pressed(page, remove);
  await expect(remove).toHaveCount(0);
  await expect(waves.control('libraryView')).toBeVisible();
  await keepsFocus(page);
  await expect(waves.control('addFavorite')).toBeFocused();
});

test('Remove moves to the favorite that takes the place of the removed one', async (t) => {
  const { page, waves } = await openStory(t);
  for (const key of ['basic', 'yourFirstDeck', 'f204KeyScroll']) {
    await waves.openExample(key);
    await waves.openLibrary();
    await waves.control('addFavorite').click();
    await waves.closeLibrary();
  }
  await waves.openLibrary();
  const remove = waves.control('favorites').getByRole('button', { name: /Remove/ });
  // The first goes, and the second takes its place. Then the last goes, and the one before it is left.
  for (const [removed, left, next] of [
    [0, 2, 0],
    [1, 1, 0]
  ]) {
    await pressed(page, remove.nth(removed));
    await expect(remove).toHaveCount(left);
    await expect(remove.nth(next)).toBeFocused();
  }
});

// A shortcut clicks the command's button, which does not move the focus to it. What the command hides can have
// the focus. Then it goes to that button.
for (const [title, mac, linux, view, button] of [
  ['the Help shortcut, pressed in the deck', 'Meta+Shift+/', 'F1', 'deck', 'help'],
  ['the Reload shortcut, pressed in the Library', 'Meta+r', 'Control+r', 'libraryView', 'reload']
]) {
  test(title, async (t) => {
    const { page, waves } = await openStory(t);
    if (view === 'libraryView') await waves.openLibrary();
    await pressed(page, waves.control(view), (await onMac(page)) ? mac : linux);
    await expect(waves.control(view)).toBeHidden();
    await keepsFocus(page);
    await expect(waves.control(button)).toBeFocused();
  });
}

const offer = (url, more = '') => `?recover-session-url=${encodeURIComponent(url)}${more}`;
const SAVED = 'http://fixtures.test/examples/basic.wml';
test('Not Now on the offer to restore a session', async (t) => {
  const { page, waves } = await openStory(t, offer(SAVED));
  await pressed(page, page.locator('#btn-session-recovery-dismiss'));
  await expect(page.locator('#session-recovery')).toBeHidden();
  await keepsFocus(page);
  await expect(waves.control('deck')).toBeFocused();
});
// At a launch the Welcome view is in front of the handset, which cannot take the focus then.
for (const button of ['dismiss', 'restore']) {
  test(`the offer to restore a session, beside the Welcome view: ${button}`, async (t) => {
    const { page, waves } = await openStory(t, offer(SAVED, '&welcome=1'));
    await pressed(page, page.locator(`#btn-session-recovery-${button}`));
    await expect(page.locator('#session-recovery')).toBeHidden();
    await keepsFocus(page);
    await expect(waves.control('help')).toBeFocused();
  });
}
test('a restore that fails gives the focus back to its button', async (t) => {
  const { page } = await openStory(t, offer(MISSING));
  const restore = page.locator('#btn-session-recovery-restore');
  await pressed(page, restore);
  await expect(restore).toBeEnabled();
  await keepsFocus(page);
  await expect(restore).toBeFocused();
});

// A load that the user started at the address moves the focus to the deck. The failure bar goes with its button
// when Retry starts a load, and comes back if that fails.
const openTwoCards = async (t) => {
  const servers = { '': true, two: true };
  let wait = Promise.resolve();
  const story = await openNetworkStory(t, async (path) => {
    await wait;
    return servers[path]
      ? wml(
          path === 'two'
            ? '<card id="two"><p>Two</p></card>'
            : '<card id="one"><p><a href="two">Two</a></p></card>'
        )
      : null;
  });
  await story.waves.openAddress(story.origin);
  await settled(story.page);
  // Every request waits from now on, until the function that this returns is called.
  const hold = () => {
    let release;
    wait = new Promise((resolve) => (release = resolve));
    return release;
  };
  return { ...story, servers, hold };
};
for (const [title, fail] of [
  [
    'a link',
    async ({ waves, page, servers }) => {
      servers.two = false;
      await pressed(page, waves.control('ok'));
    }
  ],
  [
    'Back',
    async ({ waves, page, servers }) => {
      await waves.control('ok').click();
      await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('two');
      servers[''] = false;
      await pressed(page, waves.control('back'));
    }
  ]
]) {
  test(`Retry that works, after ${title} failed`, async (t) => {
    const story = await openTwoCards(t);
    const { page, waves, servers } = story;
    await fail(story);
    await expect(waves.control('recovery')).toBeVisible();
    servers[''] = servers.two = true;
    await pressed(page, waves.control('retry'));
    await expect(waves.control('recovery')).toBeHidden();
    await expect.poll(async () => (await waves.evidence()).session.navigationStatus).toBe('loaded');
    await keepsFocus(page);
    await expect(waves.control('deck')).toBeFocused();
  });

  test(`Retry while it loads, and when it fails again, after ${title} failed`, async (t) => {
    const story = await openTwoCards(t);
    const { page, waves, hold } = story;
    await fail(story);
    const release = hold();
    await waves.control('retry').focus();
    await page.keyboard.press('Enter');
    await expect(waves.control('recovery')).toBeHidden();
    await keepsFocus(page);
    await expect(waves.control('deck')).toBeFocused();
    release();
    await expect(waves.control('recovery')).toBeVisible();
    await settled(page);
    await keepsFocus(page);
    await expect(waves.control('retry')).toBeFocused();
  });
}

test('closing the Tools panel with its own button', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openTools();
  await pressed(page, page.locator('#utility-rail-toggle'));
  await expect(waves.control('toolsView')).toBeHidden();
  await keepsFocus(page);
  await expect(waves.control('tools')).toBeFocused();
});

test('Load Raw WML in a narrow window, where the handset takes the place of the panel', async (t) => {
  const { page, waves } = await openStory(t, '', { viewport: { width: 640, height: 900 } });
  await waves.openTools('source');
  await pressed(page, page.locator('#btn-load-context'));
  await expect(waves.control('toolsView')).toBeHidden();
  await keepsFocus(page);
  await expect(waves.control('deck')).toBeFocused();
});
