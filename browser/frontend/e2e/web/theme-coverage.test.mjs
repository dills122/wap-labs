import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import axe from 'axe-core';
import { expect } from '@playwright/test';
import { panelNames } from '../../scripts/keyboard-focus.mjs';
import { contrastRatio } from '../../scripts/soundings/contrast.mjs';
import { measureRendered } from './rendered-contrast.mjs';
import { exportedFavorites, importFavorites, openStory, openToolsWindow } from './story-page.mjs';
import { toolTab } from './waves-page.mjs';

// The role that each surface of a view must take its background from, or the roles of some of its colours. A row can
// end with a query for the page.
const SURFACES = [
  [
    'deck',
    async () => {},
    {
      body: 'stage',
      '.browser-chrome': 'surface',
      '.stage-heading': 'stage',
      '.status-bar': 'surface'
    }
  ],
  [
    'library',
    (waves) => waves.openLibrary(),
    { '#library-surface': 'stage', '.library-section': 'surface' }
  ],
  [
    'preferences',
    (waves) => waves.openPreferences(),
    { '#preferences-surface': 'stage', '.preferences-grid fieldset': 'surface' }
  ],
  [
    'the Reset All confirmation',
    async (waves, page) => {
      await waves.openPreferences();
      await page.locator('#btn-request-reset-all').click();
      await page.locator('#reset-all-confirmation').waitFor();
    },
    { '#reset-all-confirmation': { backgroundColor: 'surface', borderTopColor: 'line' } }
  ],
  [
    'the Matching favorite dialog',
    async (waves, page) => {
      await waves.openLibrary();
      await waves.control('addFavorite').click();
      await waves.control('favorites').getByRole('button').first().waitFor();
      const saved = await exportedFavorites(page, waves);
      const incoming = { ...saved.favorites[0], id: 'incoming' };
      await importFavorites(page, { ...saved, favorites: [incoming] });
      await page.locator('#favorite-import-conflict').waitFor();
    },
    {
      '#favorite-import-conflict': {
        backgroundColor: 'surface',
        color: 'text',
        borderTopColor: 'line'
      }
    }
  ],
  [
    'welcome',
    async (waves, page) => {
      await waves.control('help').click();
      await page.locator('#welcome-help-panel').waitFor();
    },
    {
      body: 'stage',
      '#welcome-help-panel': { color: 'text' },
      '.welcome-help-body p': { color: 'muted-text' },
      '#btn-start-tour': { backgroundColor: 'signal', color: 'on-signal' }
    }
  ],
  [
    'the offer to restore a session',
    (_waves, page) => page.locator('#session-recovery').waitFor(),
    { '#session-recovery': { backgroundColor: 'stage', color: 'text', borderTopColor: 'line' } },
    '?recover-session-url=http%3A%2F%2Ffixtures.test%2Fexamples%2Fbasic.wml'
  ],
  [
    'tools',
    (waves) => waves.openTools('transport'),
    { '.developer-tools-workspace': 'surface', '.developer-tools-toolbar': 'stage' }
  ],
  [
    'failure',
    (waves) => waves.openAddress('http://fixtures.test/missing'),
    { '.phase-bar-slot': 'failure-surface' }
  ]
];
const TOOLS_WINDOW = {
  'body.developer-tools-window': 'stage',
  '.developer-tools-workspace': 'surface',
  '.developer-tools-toolbar': 'stage'
};

// Explicit themes run on the opposite system theme, so a pass proves the choice wins.
const THEMES = [
  ['light', 'dark'],
  ['dark', 'light'],
  ['system', 'dark']
];

// Reduced motion gives every element a 0.01 ms transition, so a colour is settled two frames later.
const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );

async function assertRoles(page, roles) {
  await settle(page);
  const { actual, expected } = await page.evaluate((roles) => {
    const roleColour = (role) => {
      const probe = document.body.appendChild(document.createElement('span'));
      probe.style.cssText = `transition: none; background: var(--waves-${role})`;
      const colour = getComputedStyle(probe).backgroundColor;
      probe.remove();
      if (colour === 'rgba(0, 0, 0, 0)') throw new Error(`role ${role} has no colour`);
      return colour;
    };
    const colours = (selector, property) => {
      const elements = [...document.querySelectorAll(selector)];
      return [...new Set(elements.map((el) => getComputedStyle(el)[property]))];
    };
    const each = (read) =>
      Object.fromEntries(
        Object.entries(roles).flatMap(([selector, role]) =>
          Object.entries(typeof role === 'string' ? { backgroundColor: role } : role).map(
            ([property, name]) => [`${selector} ${property}`, read(selector, property, name)]
          )
        )
      );
    return {
      actual: each(colours),
      expected: each((_selector, _property, name) => [roleColour(name)])
    };
  }, roles);
  assert.deepEqual(actual, expected);
}

async function assertReadable(page) {
  await page.addScriptTag({ content: axe.source });
  const unreadable = await page.evaluate(async () => {
    const { violations } = await window.axe.run(document, { runOnly: ['color-contrast'] });
    return violations.flatMap(({ nodes }) =>
      nodes.map(({ target, any }) => `${target}: ${any[0].message}`)
    );
  });
  assert.deepEqual(unreadable, []);
}

// Browsers draw selects, checkboxes and scroll bars in the page's colour scheme.
const assertScheme = async (page, scheme) =>
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
    scheme
  );

for (const [theme, colorScheme] of THEMES) {
  const scheme = theme === 'system' ? colorScheme : theme;
  for (const highContrast of [false, true]) {
    const title = `${theme}${highContrast ? ' in high contrast' : ''}`;
    for (const [name, show, roles, query] of SURFACES) {
      test(`${name} follows ${title}`, async (t) => {
        const { page, waves } = await openStory(t, query, { colorScheme });
        await waves.savePreferences({ theme, highContrast });
        await show(waves, page);
        await assertScheme(page, scheme);
        await assertRoles(page, roles);
        await assertReadable(page);
        if (name !== 'deck') return;
        for (const level of ['notice', 'error']) {
          await waves.postStatus('Something to read.', level);
          await expect(waves.control('status')).toHaveAttribute('data-level', level);
          await assertRoles(page, roles);
          await assertReadable(page);
        }
      });
    }
    test(`an open Tools window follows ${title} on every tab`, async (t) => {
      const { page, waves } = await openStory(t, '', { colorScheme });
      const tools = await openToolsWindow(page, waves);
      await waves.savePreferences({ theme, highContrast });
      await tools
        .locator(`html[data-host-theme="${theme}"][data-high-contrast="${highContrast}"]`)
        .waitFor();
      await assertScheme(tools, scheme);
      for (const tab of panelNames) {
        await toolTab(tools, tab).click();
        await tools.locator(`#devtools-panel-${tab}`).waitFor();
        await assertRoles(tools, TOOLS_WINDOW);
        await assertReadable(tools);
      }
    });
  }
}

for (const [theme, colorScheme] of THEMES.slice(0, 2)) {
  test(`high contrast makes text and edges stronger than plain ${theme}`, async (t) => {
    const { page, waves } = await openStory(t, '', { colorScheme });
    const measure = async (highContrast) => {
      await waves.savePreferences({ theme, highContrast });
      await waves.openLibrary();
      await settle(page);
      const [text, edge, ground] = await page
        .locator('.library-section')
        .first()
        .evaluate((section) => {
          const { color, borderTopColor, backgroundColor } = getComputedStyle(section);
          return [color, borderTopColor, backgroundColor].map((css) =>
            css.match(/\d+/g).slice(0, 3).map(Number)
          );
        });
      await waves.closeLibrary();
      return { text: contrastRatio(text, ground), edge: contrastRatio(edge, ground) };
    };
    const plain = await measure(false);
    const strong = await measure(true);
    assert.ok(strong.text > plain.text, `text ${plain.text} then ${strong.text}`);
    assert.ok(strong.edge > plain.edge, `edge ${plain.edge} then ${strong.edge}`);
  });
}

test('the handset and its LCD look the same in Night as in Day, also under the pointer', async (t) => {
  const { page, waves } = await openStory(t);
  const keys = ['up', 'ok', 'down'].map((name) => waves.control(name));
  const look = (locator) =>
    locator.evaluate((el) => {
      const { color, colorScheme, backgroundColor, backgroundImage, borderColor, boxShadow } =
        getComputedStyle(el);
      return { color, colorScheme, backgroundColor, backgroundImage, borderColor, boxShadow };
    });
  const measure = async (theme) => {
    await waves.savePreferences({ theme });
    await page.mouse.move(0, 0);
    await settle(page);
    const looks = [];
    for (const part of [
      page.locator('.handset-housing'),
      page.locator('.device-frame'),
      waves.control('deck'),
      ...keys
    ])
      looks.push(await look(part));
    for (const key of keys) {
      await key.hover();
      await settle(page);
      looks.push(await look(key));
    }
    return looks;
  };
  assert.deepEqual(await measure('dark'), await measure('light'));
});

test('the pan control looks the same in every theme, and its label can be read', async (t) => {
  const { page, waves } = await openStory(t);
  await waves.openExample('wml201NowrapPanning');
  const pan = waves.control('pan');
  const looks = [];
  for (const theme of ['light', 'dark']) {
    for (const highContrast of [false, true]) {
      await waves.savePreferences({ theme, highContrast });
      await page.mouse.move(0, 0);
      await settle(page);
      const { label } = await measureRendered(page, pan);
      looks.push({
        label: label.toFixed(2),
        readable: label >= 4.5,
        color: await pan.evaluate((el) => getComputedStyle(el).color),
        // The browser draws the track and the thumb, so only a picture shows their colours.
        slider: createHash('sha256')
          .update(await pan.locator('input').screenshot())
          .digest('hex')
      });
    }
  }
  assert.deepEqual(looks, Array(looks.length).fill(looks[0]));
  assert.ok(looks[0].readable, `label ${looks[0].label}`);
});
