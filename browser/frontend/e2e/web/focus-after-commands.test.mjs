import { test } from 'node:test';
import { expect } from '@playwright/test';
import { notYet } from './known-gap.mjs';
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

// These hide or replace the button that has the focus, and put it nowhere.
const LOST = 'the focus moves to a control that is still there';
test('Remove on a favorite: known gap', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openLibrary();
  await pressed(page, waves.control('addFavorite'));
  const remove = waves.control('favorites').getByRole('button', { name: /Remove/ });
  await pressed(page, remove);
  await expect(remove).toHaveCount(0);
  await expect(waves.control('libraryView')).toBeVisible();
  await notYet(keepsFocus(page), LOST);
});

// A shortcut clicks the command's button, which does not move the focus to it. What the command hides can have
// the focus. app.tools looks after that (src/app/application-command-bridge.ts), and these do not.
for (const [title, mac, linux, view] of [
  ['the Help shortcut, pressed in the deck', 'Meta+Shift+/', 'F1', 'deck'],
  ['the Reload shortcut, pressed in the Library', 'Meta+r', 'Control+r', 'libraryView']
]) {
  test(`${title}: known gap`, async (t) => {
    const { page, waves } = await openStory(t);
    if (view === 'libraryView') await waves.openLibrary();
    await pressed(page, waves.control(view), (await onMac(page)) ? mac : linux);
    await expect(waves.control(view)).toBeHidden();
    await notYet(keepsFocus(page), LOST);
  });
}

test('Not Now on the offer to restore a session: known gap', async (t) => {
  const url = encodeURIComponent('http://fixtures.test/examples/basic.wml');
  const { page } = await openStory(t, `?recover-session-url=${url}`);
  await pressed(page, page.locator('#btn-session-recovery-dismiss'));
  await expect(page.locator('#session-recovery')).toBeHidden();
  await notYet(keepsFocus(page), LOST);
});

// A load that the user started at the address moves the focus to the deck. These loads do not, and the
// failure bar has gone with the button.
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
  test(`Retry that works, after ${title} failed: known gap`, async (t) => {
    const servers = { '': true, two: true };
    const { page, waves, origin } = await openNetworkStory(t, async (path) =>
      servers[path]
        ? wml(
            path === 'two'
              ? '<card id="two"><p>Two</p></card>'
              : '<card id="one"><p><a href="two">Two</a></p></card>'
          )
        : null
    );
    await waves.openAddress(origin);
    await settled(page);
    await fail({ page, waves, servers });
    await expect(waves.control('recovery')).toBeVisible();
    servers[''] = servers.two = true;
    await pressed(page, waves.control('retry'));
    await expect(waves.control('recovery')).toBeHidden();
    await expect.poll(async () => (await waves.evidence()).session.navigationStatus).toBe('loaded');
    await notYet(keepsFocus(page), LOST);
  });
}
