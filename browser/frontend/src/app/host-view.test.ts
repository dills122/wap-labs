import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryApplicationStateStore } from './application-state-store';
import { mountBrowserShell } from './browser-shell-template';
import { WAVES_COPY } from './waves-copy';
import { LibraryPreferencesController } from './library-preferences-controller';
import {
  currentHostView,
  isShown,
  moveLostFocus,
  syncContextHeader,
  type HostView
} from './host-view';

const q = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el;
};

const mount = async () => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  const refs = mountBrowserShell('', 'local');
  const controller = new LibraryPreferencesController({
    store: new MemoryApplicationStateStore(),
    openTarget: async () => undefined,
    currentTarget: () => undefined,
    notify: vi.fn(),
    announce: vi.fn(),
    startAction: () => 1,
    runCommand: (_source, run) => run(1)
  });
  await controller.init();
  return { refs, controller };
};

const title = (): string => q('#active-deck-title').textContent ?? '';
const flush = async (): Promise<void> => {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

// Simulates the presenter publishing a deck title for the active deck.
const loadDeck = (deckTitle: string): void => {
  const el = q('#active-deck-title');
  el.dataset.deckTitle = deckTitle;
  syncContextHeader(document);
};

type Opener = { name: string; open: () => void; view: HostView };
const openers: Opener[] = [
  { name: 'Welcome (Help)', open: () => q('#btn-welcome-toggle').click(), view: 'welcome' },
  { name: 'Library', open: () => q('#btn-library').click(), view: 'library' },
  { name: 'Preferences', open: () => q('#btn-preferences').click(), view: 'preferences' }
];
// Every control that loads/changes the deck or switches to the browser viewport.
const toViewport = [
  '#btn-load-local',
  '#btn-fetch-url',
  '#btn-navigation-return',
  '#btn-navigation-retry',
  '#btn-load-context',
  '#btn-reload',
  '#btn-back',
  '#btn-mode-local',
  '#btn-mode-network'
];

describe('host view and context header', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it.each(openers)('$name sets the header to its own label, never the stale deck', async (o) => {
    await mount();
    loadDeck('Basic Navigation');
    q('#btn-welcome-toggle').click(); // launch shows Welcome; hide it for a clean viewport
    await flush();
    expect(currentHostView(document)).toBe('viewport');
    expect(title()).toBe('Basic Navigation');
    o.open();
    await flush();
    expect(currentHostView(document)).toBe(o.view);
    expect(title()).not.toBe('Basic Navigation');
    expect(q('.browser-shell').dataset.hostView).toBe(o.view);
  });

  it('shows view labels and restores the deck title when returning to the viewport', async () => {
    await mount();
    loadDeck('Basic Navigation');
    // launch state: Welcome visible
    await flush();
    expect(title()).toBe(WAVES_COPY.shell.welcomeView);
    q('#btn-welcome-toggle').click();
    await flush();
    expect(title()).toBe('Basic Navigation');
    q('#btn-library').click();
    await flush();
    expect(title()).toBe(WAVES_COPY.library.title);
    q('#btn-library-close').click();
    await flush();
    expect(title()).toBe('Basic Navigation');
    q('#btn-preferences').click();
    await flush();
    expect(title()).toBe(WAVES_COPY.preferences.title);
  });

  it.each(toViewport)('%s takes the focus from a view that it closes', async (selector) => {
    await mount();
    q('#btn-library').click();
    expect(document.activeElement?.id).toBe('library-surface');
    const button = q<HTMLButtonElement>(selector);
    button.disabled = false;
    // The button that is not on screen cannot take it, and then the display does.
    const shown = button.checkVisibility();
    button.click();
    expect(document.activeElement?.id).toBe(shown ? button.id : 'viewport');
  });

  it('chip is a Help toggle, not a second "Welcome" label', async () => {
    await mount();
    expect(q('#btn-welcome-toggle').textContent?.trim()).toBe(WAVES_COPY.shell.helpToggle);
  });

  describe.each(openers)('with $name open', (o) => {
    it.each(toViewport)('%s switches to the browser viewport', async (selector) => {
      await mount();
      loadDeck('Basic Navigation');
      q('#btn-welcome-toggle').click(); // welcome visible -> hide for clean state
      await flush();
      if (currentHostView(document) !== 'viewport') q('#btn-welcome-toggle').click();
      await flush();
      o.open();
      await flush();
      expect(currentHostView(document)).toBe(o.view);
      const button = q<HTMLButtonElement>(selector);
      button.disabled = false;
      button.click();
      await flush();
      expect(currentHostView(document)).toBe('viewport');
      expect(title()).toBe('Basic Navigation');
      expect(q('#library-surface').hidden).toBe(true);
      expect(q('#preferences-surface').hidden).toBe(true);
      expect(q('#welcome-help-panel').hidden).toBe(true);
    });
  });

  it('Developer Tools from Library/Preferences reveals the main stage, not a stale surface', async () => {
    await mount();
    q('#btn-preferences').click();
    q('#btn-inspector').click();
    await flush();
    expect(q('#preferences-surface').hidden).toBe(true);
    expect(q<HTMLDetailsElement>('#utility-rail-panel').open).toBe(true);
    q('#btn-library').click();
    q('#btn-inspector').click();
    await flush();
    expect(q('#library-surface').hidden).toBe(true);
    expect(q<HTMLDetailsElement>('#utility-rail-panel').open).toBe(true);
    q('#btn-inspector').click();
    expect(q<HTMLDetailsElement>('#utility-rail-panel').open).toBe(false);
  });

  it('Library/Preferences switch between each other with one active view', async () => {
    await mount();
    q('#btn-library').click();
    q('#btn-preferences').click();
    await flush();
    expect(currentHostView(document)).toBe('preferences');
    q('#btn-library').click();
    await flush();
    expect(currentHostView(document)).toBe('library');
    expect(title()).toBe(WAVES_COPY.library.title);
  });
});

// An older WebKit. It has a box for each element that is on screen, and none for one that is hidden.
describe('isShown without checkVisibility', () => {
  it.each([
    ['an element with a box', [{}], true],
    ['an element without one', [], false]
  ])('goes by the boxes of %s', (_name, boxes, expected) => {
    const el = document.body.appendChild(document.createElement('button'));
    Object.assign(el, { checkVisibility: undefined, getClientRects: () => boxes });
    expect(isShown(el)).toBe(expected);
    el.remove();
    expect(isShown(el)).toBe(false);
  });
});

describe('moveLostFocus', () => {
  const mountButtons = (): void => {
    document.body.innerHTML = `
      <button id="had">Had</button><button id="other">Other</button><button id="to">To</button>
      <div id="viewport" tabindex="0"></div>
      <section id="library-surface" hidden></section><button id="btn-library">Library</button>`;
    q('#had').focus();
  };
  const focused = (): string => document.activeElement?.id ?? '';
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each([
    ['hidden', (had: HTMLElement) => (had.hidden = true)],
    ['removed', (had: HTMLElement) => had.remove()],
    ['disabled', (had: HTMLElement) => ((had as HTMLButtonElement).disabled = true)],
    // A browser does this some time after it has hidden the element.
    [
      'hidden, and the browser has taken the focus from it',
      (had: HTMLElement) => {
        had.hidden = true;
        had.blur();
      }
    ]
  ])('moves the focus from an element that is %s', (_name, lose) => {
    mountButtons();
    const had = q('#had');
    lose(had);
    moveLostFocus(had, q('#to'));
    expect(focused()).toBe('to');
  });

  it('leaves the focus on an element that is still shown', () => {
    mountButtons();
    moveLostFocus(q('#had'), q('#to'));
    expect(focused()).toBe('had');
  });

  it('leaves the focus where the user has put it since', () => {
    mountButtons();
    const had = q('#had');
    had.hidden = true;
    q('#other').focus();
    moveLostFocus(had, q('#to'));
    expect(focused()).toBe('other');
  });

  it('goes to the display, or to the button of the view that hides it', () => {
    mountButtons();
    q('#had').hidden = true;
    moveLostFocus(q('#had'));
    expect(focused()).toBe('viewport');

    mountButtons();
    q('#had').hidden = q('#viewport').hidden = true;
    q('#library-surface').hidden = false;
    moveLostFocus(q('#had'));
    expect(focused()).toBe('btn-library');
  });

  it('gives the focus back once, unless the user has moved it', () => {
    mountButtons();
    const had = q('#had');
    had.hidden = true;
    const giveBack = moveLostFocus(had, q('#to'));
    giveBack();
    expect(focused()).toBe('to');
    had.hidden = false;
    giveBack();
    expect(focused()).toBe('had');

    had.hidden = true;
    const again = moveLostFocus(had, q('#to'));
    had.hidden = false;
    q('#other').focus();
    again();
    expect(focused()).toBe('other');
  });
});
