import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { clicks } from '@antithesishq/bombadil/browser/defaults/actions';
import { deckIds, loadRaw } from './deck-press.ts';
import { EVENT, gatewayAnswered } from './event-texts.ts';

// The only file here that says how the suites find the Waves host controls, apart from the five ids in
// deck-press.ts, which the runner reads too. The suites cannot import
// the Playwright driver, so these ids repeat the ones in ../web/waves-page.mjs, under the same names
// where both have the control. Bombadil bundles this file into the page, so extractors can use it.
export const ids = {
  back: 'btn-back',
  reload: 'btn-reload',
  address: 'fetch-url',
  go: 'btn-fetch-url',
  routeBundled: 'btn-mode-local',
  routeNetwork: 'btn-mode-network',
  example: 'local-example',
  loadExample: 'btn-load-local',
  library: 'btn-library',
  libraryView: 'library-surface',
  libraryClose: 'btn-library-close',
  addFavorite: 'btn-add-favorite',
  preferences: 'btn-preferences',
  preferencesView: 'preferences-surface',
  preferencesClose: 'btn-preferences-close',
  preferencesSave: 'btn-save-preferences',
  preferencesReset: 'btn-reset-preferences',
  theme: 'preference-theme',
  highContrast: 'preference-high-contrast',
  tools: 'btn-inspector',
  toolsView: 'developer-tools-workspace',
  toolsResult: 'developer-tools-result',
  health: 'btn-health',
  snapshot: 'btn-snapshot',
  render: 'btn-render',
  help: 'btn-welcome-toggle',
  helpView: 'welcome-help-panel',
  startTour: 'btn-start-tour',
  tryExamples: 'btn-try-local-examples',
  connectNetwork: 'btn-connect-network',
  // The Source tab of the Tools panel, which opens a deck that no example holds.
  rawWml: 'wml-input',
  loadRaw,
  ...deckIds,
  deckInput: 'viewport-text-input',
  recovery: 'navigation-recovery',
  retry: 'btn-navigation-retry',
  editAddress: 'btn-navigation-change-route',
  details: 'btn-navigation-details',
  dismiss: 'btn-navigation-return',
  status: 'status',
  announcer: 'live-announcer'
};
export const tabIdPrefix = 'devtools-tab-';
export const tabIds = ['overview', 'transport', 'runtime', 'inspector', 'timeline', 'source'].map(
  (name) => tabIdPrefix + name
);
// Parts that have no id.
export const selectors = {
  toolsResultText: '#developer-tools-result samp',
  shell: '.browser-shell',
  deckCanvas: '#viewport .viewport-canvas',
  deckText: '[data-canvas-text-fallback]',
  statusWord: '#status-state',
  statusIcon: '.status-strip-icon',
  statusMessage: '#status-root',
  failureMessage: '#navigation-error-message',
  // What a toast would be found by, if one came back.
  toast: '[id*="toast" i], [class*="toast" i]',
  removeFavorite: '#library-favorite-list [data-action="remove"]',
  navigationStatus: '[data-devtools-value="navigation-status"]',
  failureRequest: '#navigation-correlation-id',
  selectedTab: '[role="tab"][aria-selected="true"]',
  tabStop: '[role="tab"][tabindex="0"]',
  tabPanel: '[role="tabpanel"]',
  // Every host surface that fills its own background and that a suite can show. The handset is left out: it has its
  // own colours. So is the offer to restore a session: a run starts with no saved state. The offer, and the dialog
  // for a matching favorite, are in ../web/theme-coverage.test.mjs.
  surfaces: [
    'body',
    '.browser-chrome',
    '.browser-main',
    '.stage-heading',
    '#library-surface',
    '.library-section',
    '#preferences-surface',
    '.preferences-grid fieldset',
    '#developer-tools-workspace',
    '.developer-tools-toolbar',
    '.developer-tools-tabs',
    '#navigation-phase-bar',
    '.status-bar'
  ]
};

// Only the Waves story entry exposes this bridge. Keep state small and readable in Inspect.
export const shell = extract(({ document, window, lastAction }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const visible = (id: string) =>
    document.getElementById(id)?.checkVisibility({ visibilityProperty: true }) ?? false;
  const viewIds = {
    viewport: ids.deck,
    welcome: ids.helpView,
    library: ids.libraryView,
    preferences: ids.preferencesView
  };
  const action = typeof lastAction === 'object' ? lastAction : null;
  const links = evidence?.render?.draw.filter((command) => command.type === 'link') ?? [];
  const link = links.find((command) => command.focused);
  const canvas = document.querySelector<HTMLCanvasElement>(selectors.deckCanvas);
  const lcd = document.querySelector(selectors.deckText)?.textContent;
  const display = evidence?.display ?? null;
  const mode = evidence?.session.runMode;
  const matchesMode = (name: string, button: string, input: string, submit: string) =>
    document.getElementById(button)?.getAttribute('aria-pressed') === String(mode === name) &&
    visible(input) === (mode === name) &&
    visible(submit) === (mode === name);
  return {
    ready: document.body?.dataset.storyTarget === 'waves-browser' && !!evidence?.snapshot,
    phase: document.body?.dataset.bootPhase ?? null,
    view: document.querySelector(selectors.shell)?.getAttribute('data-host-view') ?? null,
    visible: Object.entries(viewIds)
      .filter(([, id]) => visible(id))
      .map(([name]) => name),
    mode: mode ?? null,
    controlsMatch:
      matchesMode('local', ids.routeBundled, ids.example, ids.loadExample) &&
      matchesMode('network', ids.routeNetwork, ids.address, ids.go),
    focus: document.activeElement?.id ?? null,
    // An element without an id, and the body, both have an empty focus id.
    hasFocus: !!document.activeElement && document.activeElement !== document.body,
    example: evidence?.activeExampleKey ?? null,
    card: evidence?.snapshot?.activeCardId ?? null,
    // Each deck that is loaded afresh gets the next number.
    epoch: evidence?.snapshot?.browserContextEpoch ?? null,
    index: evidence?.snapshot?.focusedLinkIndex ?? null,
    // The links that Up and Down move between, counted by target, because a link that wraps is drawn in pieces.
    // It is the number of stops only on a card without fields and without two links to one target. Every card
    // of the waves suite is such a card, and only that suite compares it with the presses.
    links: new Set(links.map(({ href }) => href)).size,
    fragment: link?.href.startsWith('#') ? link.href.slice(1) : null,
    // The address of the link out of the deck that the engine repeats in every frame.
    waiting: evidence?.snapshot?.externalNavigationIntent ?? null,
    hasCanvas: !!canvas?.checkVisibility() && canvas.width > 0 && canvas.height > 0,
    fallbackIncludesLink: !!link && !!lcd?.includes(link.text),
    fallbackIncludesAnyLink: links.some(({ text }) => lcd?.includes(text)),
    offset: display?.offsetRow ?? null,
    // The offset at the card's end: 0 on a card that fits the display.
    lastOffset: display ? Math.max(0, display.contentRows - display.rows) : null,
    // The focused item has been scrolled away. On a card that fits the display nothing can be, so there the
    // properties accept no excuse for it.
    offDisplay: display?.focusedItemShown === false && display.contentRows > display.rows,
    click: action && 'Click' in action ? action.Click.fingerprint.id : null,
    key: action && 'PressKey' in action ? action.PressKey.code : null
  };
});

// What the rules say that the status strip holds, and what the page shows of the reasons for it.
export const strip = extract(({ document, window }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const snapshot = evidence?.snapshot;
  const shown = (id: string) => document.getElementById(id)?.checkVisibility() ?? false;
  return {
    word: evidence?.strip.word ?? null,
    text: evidence?.strip.text ?? '',
    isError: evidence?.strip.level === 'error',
    navigation: evidence?.session.navigationStatus ?? null,
    stoppable: document.getElementById(ids.go)?.dataset.navigationAction === 'stop',
    // The failure bar, and the request it is about.
    failure: shown(ids.recovery)
      ? (document.querySelector(selectors.failureRequest)?.textContent ?? '')
      : null,
    // The deck load and card that the user is on, and the item on it that has the focus.
    card: [evidence?.session.runMode, snapshot?.browserContextEpoch, snapshot?.activeCardId].join(
      ' '
    ),
    item: snapshot?.focusedLinkIndex ?? null,
    draft: snapshot?.focusedInputEditValue ?? '',
    editing: !!snapshot?.focusedInputEditName
  };
});

// What the page shows of the strip. Null until the app has put the strip on the page.
export const drawnStrip = extract(({ document, window }) => {
  const host = document.getElementById(ids.status);
  const word = host?.querySelector(selectors.statusWord);
  const message = host?.querySelector(selectors.statusMessage);
  const seen = (element?: Element | null) =>
    element?.checkVisibility({ visibilityProperty: true }) ?? false;
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  return {
    drawn: host
      ? {
          word: host.dataset.state ?? null,
          level: host.dataset.level ?? null,
          label: seen(word) ? (word?.textContent?.trim() ?? '') : '',
          text: message?.textContent ?? null,
          textIsSeen: seen(message),
          iconIsSeen: seen(host.querySelector(selectors.statusIcon))
        }
      : null,
    // The same facts by the rules.
    rules: evidence ? { ...evidence.strip } : null,
    // A command that waits in the queue has not started, so the queue counts too.
    commandRunning:
      (evidence?.commandRunning ?? false) || document.body?.dataset.engineActionState === 'busy',
    // The last message posted, how many there have been, and the line in the docked Tools panel. The line is
    // null while it is hidden.
    posted: evidence?.status ?? '',
    posts: evidence?.posts ?? 0,
    toolsResult: seen(document.getElementById(ids.toolsResult))
      ? (document.querySelector(selectors.toolsResultText)?.textContent ?? '')
      : null,
    // What the failure bar says, while it is on screen.
    bar: seen(document.getElementById(ids.recovery))
      ? (document.querySelector(selectors.failureMessage)?.textContent ?? '')
      : null,
    toasts: document.querySelectorAll(selectors.toast).length
  };
});

// Whether the strip now has the answer to something that the user did after `posts` messages.
export const isAnswered = (posts: number) => {
  const { posted, rules, ...now } = drawnStrip.current;
  return now.posts > posts && rules?.text === posted && !EVENT.test(posted);
};

export const buttonClicks = (...wanted: string[]) =>
  clicks.filter(
    (action) =>
      typeof action === 'object' &&
      'Click' in action &&
      wanted.includes(action.Click.fingerprint.id ?? '')
  );

// Select an existing example through the same change event as the story runner.
// Subsequent typing and softkeys use the browser's actual focus.
export const pick = registerCustomAction('pickForm', async (document, _window, key: string) => {
  const picker = document.getElementById(ids.example) as HTMLSelectElement;
  picker.value = key;
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById(ids.deck)!.focus();
});

// The check of the gateway finishes, whatever the user is doing. Its real check ends when a load starts, so here
// it would never find a failure on the strip.
const finishCheck = registerCustomAction('finishGatewayCheck', async (_document, window) =>
  window.__WAVENAV_STORY_EVIDENCE__?.postStatus(gatewayAnswered('http://late.test/'))
);
export const lateEvent = actions(() => [finishCheck()]);

// Wraps cards in a document, for a deck that no example holds.
export const wml = (cards: string) => `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>${cards}</wml>`;

export const pressKeys = (...codes: number[]) =>
  actions(() => codes.map((code) => ({ PressKey: { code } })));

export const whenReady = (interactions: ReturnType<typeof weighted>) =>
  weighted([
    [10, interactions.when(() => shell.current.ready)],
    [1, 'Wait']
  ]);
