import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { notYet } from './known-gap.mjs';
import {
  openNetworkStory,
  openRaw,
  openStory,
  openToolsWindow,
  registerScripts,
  SCRIPTS,
  wml
} from './story-page.mjs';
import { STATUS_TEXT, toolTab } from './waves-page.mjs';

// The slice's exit condition: no message is invisible or shown twice. Each test posts a message with the
// command that posts it, while a message of each level stands on the strip, and counts where it can be read.

// The places on screen where a person can read `text`. The announcer is for screen readers only.
const timesShown = (page, text) =>
  page.evaluate((text) => {
    const places = new Set();
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const place = nodes.currentNode.parentElement;
      if (place.closest('#live-announcer, pre, [role="tabpanel"]')) continue;
      if (!nodes.currentNode.data.includes(text)) continue;
      const box = place.getBoundingClientRect();
      if (place.checkVisibility({ visibilityProperty: true }) && box.width > 1 && box.height > 1)
        places.add(place);
    }
    return places.size;
  }, text);
// A message is on screen some milliseconds after its command. Playwright's own limit, 5 seconds, is for a machine that
// is busy with something else. A known gap waits for a message that does not come, and gives up sooner.
const shownOnce = (page, text, timeout = 5000) =>
  expect.poll(() => timesShown(page, text), { message: text, timeout }).toBe(1);
const notShownYet = async (page, text, waitsFor) => {
  await notYet(shownOnce(page, text, 1500), waitsFor);
  assert.equal(await timesShown(page, text), 0, `${text} is shown more than once`);
};
const idle = (page) =>
  expect(page.locator('body')).toHaveAttribute('data-engine-action-state', 'idle');

const STANDING = [
  ['nothing', async () => {}],
  ['a notice', (waves) => waves.postStatus('Script alert: "Standing"', 'notice')],
  ['an error', (waves) => waves.postStatus('Error: standing.', 'error')]
];
const press = (page, name) => page.locator(`#btn-${name}`).click();
// A captured link is there for the command that clears it.
const captureLink = async ({ waves }) => {
  await waves.control('down').click();
  await waves.control('ok').click();
};
const scriptDeck = wml(
  '<card id="home"><p><a href="script:alert.wmlsc">Run</a> <a href="#two">Two</a> ' +
    '<a href="http://example.com/out">Out</a></p></card><card id="two"><p>Two</p></card>'
);

// Each row: the command, what has to be open for it, how it is run, and a part of its message.
const TOOLS = [
  ['health', 'overview', STATUS_TEXT.health],
  ['render', 'overview', STATUS_TEXT.rendered],
  ['snapshot', 'overview', 'Snapshot refreshed.'],
  ['clear-intent', 'runtime', 'Cleared the captured link.'],
  ['export-timeline', 'timeline', 'Timeline exported.'],
  ['clear-timeline', 'timeline', 'Timeline cleared.']
];
for (const [standing, stand] of STANDING) {
  test(`every result of a Tools command is shown once while ${standing} stands`, async (t) => {
    const { page, waves } = await openStory(t);
    await waves.openExample('basic');
    await captureLink({ waves });
    await idle(page);
    for (const [name, tab, text] of TOOLS) {
      await waves.openTools(tab);
      await stand(waves);
      await press(page, name);
      await shownOnce(page, text);
    }
  });

  test(`a load, and every failure, is shown once while ${standing} stands`, async (t) => {
    const { page, waves } = await openStory(t);
    const fresh = async () => {
      await waves.openExample('basic');
      await stand(waves);
    };
    await fresh();
    await waves.openExample('yourFirstDeck');
    await shownOnce(page, STATUS_TEXT.loadedBundled);

    await waves.openExample('wml306PolicyRecovery');
    await waves.control('ok').click();
    await expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe('failure');
    await stand(waves);
    await waves.control('ok').click();
    await shownOnce(page, 'That action could not be completed.');

    await waves.openExample('formsUsernameValidation');
    await stand(waves);
    await waves.control('deck').focus();
    await page.keyboard.type('é');
    await waves.control('ok').click();
    await shownOnce(page, 'That character is not allowed here.');

    await fresh();
    await page.evaluate(() => {
      window.open = () => null;
    });
    await waves.openTools();
    await waves.control('toolsWindow').click();
    await shownOnce(page, 'The Tools window could not open.');
    await waves.closeTools();

    await waves.switchRoute('network');
    await stand(waves);
    assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
    await shownOnce(page, 'No deterministic Waves fixture');
    await waves.control('dismiss').click();
    await shownOnce(page, 'Back on the last deck that loaded.');
    await stand(waves);
    assert.equal(await waves.openAddress('http://fixtures.test/examples/basic.wml'), 'loaded');
    await shownOnce(page, 'Opened http://fixtures.test/examples/basic.wml');
  });
}

// The answer to what the user just did is shown, whatever stands on the strip. Each row: what has to be open for
// the command, how it is run, and a part of its message. The other message comes just before the command, because
// opening a view has an answer of its own.
const ANSWERS = [
  [
    'a link out of a bundled deck, and a more important message before it',
    ({ waves }) => waves.control('down').click(),
    ({ waves }) => waves.control('ok').click(),
    'captured, not fetched'
  ],
  [
    'Back with nothing to go back to',
    async () => {},
    ({ waves }) => waves.control('back').click(),
    'Nothing to go back to.'
  ],
  [
    'Save Preferences',
    ({ waves }) => waves.openPreferences(),
    ({ waves }) => waves.control('preferencesSave').click(),
    STATUS_TEXT.preferencesSaved
  ],
  [
    'Reset Preferences',
    ({ waves }) => waves.openPreferences(),
    ({ waves }) => waves.control('preferencesReset').click(),
    'Preferences reset to defaults.'
  ],
  [
    'Reset All',
    async ({ page, waves }) => {
      await waves.openPreferences();
      await press(page, 'request-reset-all');
    },
    ({ page }) => press(page, 'confirm-reset-all'),
    'All saved data was reset.'
  ],
  ['Library', async () => {}, ({ waves }) => waves.openLibrary(), 'Library opened.'],
  [
    'an export of favorites',
    ({ waves }) => waves.openLibrary(),
    ({ waves }) => waves.control('exportFavorites').click(),
    'Exported 0 favorites.'
  ],
  [
    "a script's alert",
    async () => {},
    ({ waves }) => waves.control('ok').click(),
    'Script alert: "hello"'
  ]
];
for (const [title, prepare, run, text] of ANSWERS) {
  test(title, async (t) => {
    const { page, waves } = await openStory(t);
    await registerScripts(page, { 'alert.wmlsc': SCRIPTS.alert('hello') });
    const open = async () => {
      if (text.startsWith('Script')) {
        await openRaw(page, scriptDeck);
        await shownOnce(page, STATUS_TEXT.rawLoaded);
      } else await waves.openExample('basic');
    };
    for (const [, stand] of STANDING) {
      await open();
      await prepare({ page, waves });
      await idle(page);
      await stand(waves);
      await run({ page, waves });
      await expect.poll(async () => (await waves.evidence()).status).toContain(text);
      await shownOnce(page, text);
    }
  });
}

// In these windows the Save button is below the fold, so nothing beside it can be read.
for (const [width, height] of [
  [1024, 768],
  [880, 640]
]) {
  test(`Preferences saved with Enter, and then a save that fails, at ${width}×${height}`, async (t) => {
    const { page, waves } = await openStory(t, '', { viewport: { width, height } });
    await waves.openPreferences();
    const save = async (answer) => {
      await page.locator('#preference-retention').press('Enter');
      await expect(waves.control('statusMessage')).toHaveText(answer);
      await expect(waves.control('statusMessage')).toBeInViewport({ ratio: 1 });
      await shownOnce(page, answer);
    };
    await save(STATUS_TEXT.preferencesSaved);
    await page.evaluate(async () => {
      const { getApplicationStateStore } = await import('/src/app/application-state-store.ts');
      getApplicationStateStore().update = () => Promise.reject(new Error('disk full'));
    });
    await save('Saved data was not changed: disk full');
    assert.equal(await timesShown(page, STATUS_TEXT.preferencesSaved), 0);
  });
}

// Saving takes a moment, and a key that says nothing is no answer to Reset.
test('Reset Preferences, and a key pressed before the saved data is written', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openExample('basic');
  await page.evaluate(async () => {
    const { getApplicationStateStore } = await import('/src/app/application-state-store.ts');
    const store = getApplicationStateStore();
    const clear = store.clear.bind(store);
    const written = new Promise((resolve) => (window.writeSavedData = resolve));
    store.clear = async (part) => {
      await written;
      return clear(part);
    };
  });
  await waves.openPreferences();
  await waves.postStatus('Error: standing.', 'error');
  await waves.control('preferencesReset').click();
  await waves.closePreferences();
  const before = (await waves.evidence()).snapshot.focusedLinkIndex;
  await waves.control('down').click();
  await expect
    .poll(async () => (await waves.evidence()).snapshot.focusedLinkIndex)
    .not.toBe(before);
  await idle(page);
  await shownOnce(page, 'Error: standing.');
  await page.evaluate(() => window.writeSavedData());
  await shownOnce(page, 'Preferences reset to defaults.');
  assert.equal(await timesShown(page, 'Error: standing.'), 0);
});

// An error always stands when Edit address can be pressed.
test('what to do after Edit address', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openAddress('http://fixtures.test/missing');
  await waves.control('editAddress').click();
  const text = 'Edit the address, then press Go.';
  await expect(waves.control('announcer')).toHaveText(text);
  await expect(waves.control('address')).toBeFocused();
  await expect(waves.control('statusWord')).toHaveText('Failed');
  await shownOnce(page, text);
});

// Nobody asked for what a timer does, so it gives way to a more important message. The first timer follows a
// link out of the deck, which is routine. The second runs a script that raises an alert, which is a notice.
for (const [what, href, text, hiddenBehind] of [
  ['link', 'http://example.com/late', 'captured, not fetched', ['a notice', 'an error']],
  ['alert', 'script:alert.wmlsc', 'Script alert: "late"', ['an error']]
]) {
  test(`a timer's ${what} does not take the place of a more important message`, async (t) => {
    const { page, waves } = await openStory(t);
    await registerScripts(page, { 'alert.wmlsc': SCRIPTS.alert('late') });
    for (const [standing, stand] of STANDING) {
      await openRaw(
        page,
        wml(
          `<card id="wait"><onevent type="ontimer"><go href="${href}"/></onevent>` +
            '<timer value="20"/><p>Wait</p></card>'
        )
      );
      await shownOnce(page, STATUS_TEXT.rawLoaded);
      await stand(waves);
      const { text: stood } = (await waves.evidence()).strip;
      await expect.poll(async () => (await waves.evidence()).status).toContain(text);
      await idle(page);
      const hidden = hiddenBehind.includes(standing);
      await shownOnce(page, hidden ? stood : text);
      assert.equal(await timesShown(page, text), hidden ? 0 : 1, `${what} over ${standing}`);
    }
  });
}

// A timer runs out while the user does nothing, and its task fails on the card that it is on. Nobody asked for
// it, and an error is important enough to be shown over anything.
const failingTimer = (href) =>
  wml(
    `<card id="wait"><onevent type="ontimer"><go href="${href}"/></onevent><timer value="20"/><p>Wait</p></card>`
  );
const ROUTES = [
  [
    'Bundled',
    async (t, deck) => {
      const { page, waves } = await openStory(t);
      return { page, waves, open: () => openRaw(page, deck) };
    }
  ],
  [
    'Network',
    async (t, deck) => {
      const { page, waves, origin } = await openNetworkStory(t, async () => deck);
      return { page, waves, open: () => waves.openAddress(`${origin}wait`) };
    }
  ]
];
for (const [route, start] of ROUTES) {
  // The engine undoes a task whose script fails, so it reports both in the same way.
  for (const [what, href] of [
    ['task', '#nowhere'],
    ['script', 'script:nowhere.wmlsc']
  ]) {
    const text = 'That action could not be completed.';
    test(`a timer ${what} that fails without leaving the card, on the ${route} route`, async (t) => {
      const { page, waves, open } = await start(t, failingTimer(href));
      const expired = async () =>
        (await waves.evidence()).traceEntries.filter(({ kind }) => kind === 'ACTION_ONTIMER')
          .length;
      for (const [, stand] of STANDING) {
        await open();
        await expect
          .poll(async () => (await waves.evidence()).snapshot.nextTimerWakeupMs)
          .toBeDefined();
        await stand(waves);
        await expect.poll(expired).toBe(1);
        await shownOnce(page, text);
        const { strip, snapshot } = await waves.evidence();
        assert.equal(snapshot.activeCardId, 'wait');
        assert.deepEqual([strip.word, strip.level], ['loaded', 'error']);
      }
      // No key is needed to see it, and none of these takes it back.
      await waves.control('down').click();
      await idle(page);
      await shownOnce(page, text);
    });
  }
}

test('a script error is shown again after its deck was opened again', async (t) => {
  const { page, waves } = await openStory(t);
  for (let time = 0; time < 2; time++) {
    await waves.openExample('scriptLinkExecution');
    await waves.control('ok').click();
    await shownOnce(page, 'Script error (');
  }
});
// On the same card the engine reports the second failure as it reported the first, so the host cannot tell them apart.
test('a script that fails again after the Library was opened and closed: known gap', async (t) => {
  const { page, waves } = await openStory(t);
  const text = 'Script error (';
  const runs = async () =>
    (await waves.evidence()).traceEntries.filter(({ kind }) => kind === 'ACTION_SCRIPT').length;
  await waves.openExample('scriptLinkExecution');
  await waves.control('ok').click();
  await shownOnce(page, text);
  await waves.openLibrary();
  await waves.closeLibrary();
  await waves.control('ok').click();
  await expect.poll(runs).toBe(2);
  await idle(page);
  await notShownYet(page, text, 'ticket C5-14, then M1-37: script execution sequence number');
  await shownOnce(page, 'Library opened.');
});
test('an alert is shown again after its deck was opened again', async (t) => {
  const { page, waves } = await openStory(t);
  await registerScripts(page, { 'alert.wmlsc': SCRIPTS.alert('hello') });
  for (let time = 0; time < 2; time++) {
    await openRaw(page, scriptDeck);
    await shownOnce(page, STATUS_TEXT.rawLoaded);
    await waves.control('ok').click();
    await shownOnce(page, 'Script alert: "hello"');
  }
});

// The same gap as a script error's, with a real alert. The unit test for it makes up what the engine says.
test('an alert that is raised again after its card was left: known gap', async (t) => {
  const { page, waves } = await openStory(t);
  await registerScripts(page, { 'alert.wmlsc': SCRIPTS.alert('hello') });
  const text = 'Script alert: "hello"';
  const card = (id) =>
    expect.poll(async () => (await waves.evidence()).snapshot.activeCardId).toBe(id);
  const alerts = async () =>
    (await waves.evidence()).traceEntries.filter(({ kind }) => kind === 'DIALOG_ALERT').length;
  await openRaw(page, scriptDeck);
  await shownOnce(page, STATUS_TEXT.rawLoaded);
  await waves.control('ok').click();
  await shownOnce(page, text);
  await waves.control('down').click();
  await waves.control('ok').click();
  await card('two');
  await waves.control('back').click();
  await card('home');
  while ((await waves.evidence()).snapshot.focusedLinkIndex !== 0) {
    await waves.control('up').click();
    await idle(page);
  }
  await waves.control('ok').click();
  await expect.poll(alerts).toBe(2);
  await notShownYet(page, text, 'ticket C5-14, then M1-37: script execution sequence number');
});

// The startup check of the gateway tries three times in about three seconds. Opening another address ends it.
test('a deck that loaded is not followed by a warning about the address before it', async (t) => {
  const { page, waves, origin } = await openNetworkStory(t, async (path) =>
    path === '' ? null : wml('<card id="here"><p>Here</p></card>')
  );
  const opened = `Opened ${origin}here`;
  assert.equal(await waves.openAddress(`${origin}here`), 'loaded');
  await shownOnce(page, opened);
  for (const end = Date.now() + 6000; Date.now() < end;) {
    assert.equal(await timesShown(page, opened), 1, (await waves.evidence()).strip.text);
    await page.waitForTimeout(100);
  }
});

// The failure bar and the word are about the last load, and pasted WML is one.
test('pasted WML that loads over a failed address', async (t) => {
  const { page, waves } = await openStory(t);
  assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  await openRaw(
    page,
    wml('<card id="raw"><p><a href="#two">Two</a></p></card><card id="two"><p>Two</p></card>')
  );
  await shownOnce(page, STATUS_TEXT.rawLoaded);
  const loaded = async () => {
    await idle(page);
    await expect(waves.control('statusWord')).toHaveText('Loaded');
    await expect(waves.control('recovery')).toBeHidden();
  };
  await loaded();
  for (const key of ['down', 'ok', 'back']) {
    await waves.control(key).click();
    await loaded();
  }
});

// Pasted WML that is no deck opens nothing, so the failure before it still stands.
test('pasted WML that does not load over a failed address', async (t) => {
  const { page, waves } = await openStory(t);
  assert.equal(await waves.openAddress('http://fixtures.test/missing'), 'error');
  await openRaw(page, '<html></html>');
  await shownOnce(page, STATUS_TEXT.error);
  await expect(waves.control('statusWord')).toHaveText('Failed');
  await expect(waves.control('recovery')).toBeVisible();
});

test('the separate Tools window shows each result, in front of an older warning or error', async (t) => {
  const { page, waves, origin } = await openNetworkStory(t, async (path) =>
    path === '' ? null : wml('<card id="here"><p>Here</p></card>')
  );
  await expect(waves.control('statusMessage')).toContainText(STATUS_TEXT.gatewayUnverified, {
    timeout: 10_000
  });
  // The window's address is relative to the page, and this host's page is in a folder of its own.
  await page
    .context()
    .route('**/flow-timers/devtools.html', (route) =>
      route.continue({ url: new URL('/devtools.html', page.url()).href })
    );
  const tools = await openToolsWindow(page, waves);
  const line = tools.locator('#developer-tools-host-status');
  await expect(line).toContainText(STATUS_TEXT.gatewayUnverified);
  await press(tools, 'health');
  await expect(line).toHaveText('Health: completed.');
  await expect(waves.control('statusMessage')).toContainText(STATUS_TEXT.health);
  await shownOnce(page, STATUS_TEXT.health);
  // An error is news, and the window shows that there is one.
  await toolTab(tools, 'timeline').click();
  await press(tools, 'clear-timeline');
  await expect(line).toHaveText('Timeline cleared.');
  await waves.postStatus('Error: Unable to save timeline.');
  await expect(line).toHaveText('Error: Action failed.');
  await press(tools, 'clear-timeline');
  await expect(line).toHaveText('Timeline cleared.');
  await shownOnce(page, 'Timeline cleared.');
  await waves.openAddress(`${origin}here`);
  await expect(line).toHaveText('Navigation: loaded');
});

// One script call asks for one timer. The engine repeats the request in every frame until another script
// runs, and the host takes each repeat for a new one.
test('a script timer is scheduled once, however many keys follow: known gap', async (t) => {
  const { page, waves } = await openStory(t);
  await registerScripts(page, { 'timer.wmlsc': SCRIPTS.timer(100, 'otp') });
  await openRaw(
    page,
    wml(
      '<card id="home"><p><a href="script:timer.wmlsc">Run</a> <a href="#two">Two</a></p></card>' +
        '<card id="two"><p>Two</p></card>'
    )
  );
  await shownOnce(page, STATUS_TEXT.rawLoaded);
  await waves.openTools('timeline');
  const recorded = async (action) =>
    JSON.parse(await page.locator('#timeline').textContent()).filter(
      (entry) => entry.action === `script-timer-${action}`
    ).length;
  await waves.control('ok').click();
  await expect.poll(() => recorded('expire')).toBe(1);
  for (const key of ['down', 'up', 'down']) {
    await waves.control(key).click();
    await idle(page);
  }
  const { traceEntries } = await waves.evidence();
  assert.equal(traceEntries.filter(({ kind }) => kind === 'TIMER_SCHEDULE').length, 1);
  await notYet(async () => {
    assert.equal(await recorded('schedule'), 1);
  }, 'ticket C5-14, then M1-35: the host schedules a script timer once for each script that asks for it');
});
