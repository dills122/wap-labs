import { always, eventually, next } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { ids, selectors, shell } from './common.ts';
import { FIELD_REFUSED, RUNTIME_FAILED } from './error-texts.ts';
import { handledKey, KEY_ECHO } from './key-echoes.ts';
import { RETIRED } from './retired-names.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';

export const boots = always(eventually(() => shell.current.ready).within(5, 'seconds'));
export const noBootError = always(() => shell.current.phase !== 'boot-error');
export const oneMainView = always(() => {
  const { ready, visible, view } = shell.current;
  return !ready || (visible.length === 1 && visible[0] === view);
});
export const controlsMatchMode = always(() => !shell.current.ready || shell.current.controlsMatch);

// The colours as the page resolves them. A canvas gives every CSS colour the same spelling, so that a
// surface can be compared with a role.
const paint = extract(({ document, window }) => {
  const root = window.getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas').getContext('2d')!;
  const spell = (colour: string) => {
    canvas.fillStyle = colour;
    return String(canvas.fillStyle);
  };
  const role = (name: string) => spell(root.getPropertyValue(`--waves-${name}`).trim());
  const brightness = (colour: string) =>
    [1, 3, 5].reduce((sum, at) => sum + parseInt(colour.slice(at, at + 2), 16), 0);
  const grounds = ['stage', 'surface', 'failure-surface'].map(role);
  const theme = document.documentElement.dataset.hostTheme;
  const night =
    theme === 'dark' ||
    (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return {
    night,
    scheme: root.colorScheme,
    lightOnDark: brightness(role('text')) > brightness(grounds[0]),
    strays: selectors.surfaces.flatMap((selector) =>
      Array.from(document.querySelectorAll(selector))
        .filter((surface) => surface.checkVisibility())
        .map((surface) => spell(window.getComputedStyle(surface).backgroundColor))
        .filter((colour) => !grounds.includes(colour))
        .map((colour) => `${selector} ${colour}`)
    )
  };
});
// Whatever was done before, every surface on screen takes its background from the theme in use.
export const surfacesUseThemeRoles = always(
  () => !shell.current.ready || paint.current.strays.length === 0
);
// Night is light text on dark, and browsers draw selects and scroll bars to match. Day is the reverse.
export const coloursMatchTheme = always(() => {
  if (!shell.current.ready) return true;
  const { night, scheme, lightOnDark } = paint.current;
  return scheme === (night ? 'dark' : 'light') && lightOnDark === night;
});

// The words on screen: each visible text node, and each visible element's label, tooltip and
// placeholder. Status messages are left out until their wording is rewritten.
const retiredNames = extract(({ document }) => {
  const statusAreas = [ids.status, ids.toast, ids.announcer].map((id) =>
    document.getElementById(id)
  );
  const shown = (element: Element) =>
    !statusAreas.some((area) => area?.contains(element)) &&
    // An option has no box of its own: it shows where its select shows.
    (element.closest('select') ?? element).checkVisibility({ visibilityProperty: true });
  const found: string[] = [];
  const check = (element: Element, text: string | null) => {
    const words = text?.replace(/\s+/g, ' ').trim() ?? '';
    if (RETIRED.test(words) && shown(element)) found.push(words);
  };
  if (!document.body) return found;
  const nodes = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (node.parentElement) check(node.parentElement, node.textContent);
  }
  for (const element of Array.from(
    document.querySelectorAll('[aria-label], [title], [placeholder]')
  ))
    for (const name of ['aria-label', 'title', 'placeholder'])
      check(element, element.getAttribute(name));
  return found;
});
export const noRetiredNameShown = always(
  () => !shell.current.ready || retiredNames.current.length === 0
);

const messages = extract(({ document, window }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const element = document.getElementById(ids.status);
  return {
    status: element?.shadowRoot?.querySelector(selectors.statusMessage)?.textContent?.trim() ?? '',
    isError: element?.getAttribute('tone') === 'error',
    announcement: document.getElementById(ids.announcer)?.textContent?.trim() ?? '',
    linkWaiting: !!evidence?.snapshot?.externalNavigationIntent
  };
});
// Key echoes are for screen readers. The status message is for outcomes.
export const statusNeverHoldsKeyEcho = always(() => !KEY_ECHO.test(messages.current.status));
// What a click on the handset's Up or Down announces, before any message that the key leads to.
const arrowEcho = () => {
  const { click } = shell.current;
  return click === ids.up || click === ids.down ? handledKey(click === ids.up ? 'up' : 'down') : '';
};
// A message that the key leads to is announced after the echo, and replaces it. Then the announcer holds
// the status. That can be the status there was before the key: refusing the same field twice reports the
// same error twice, and a waiting link is followed again on the Network route.
export const handsetKeyIsAnnounced = always(() => {
  const before = messages.current.status;
  return next(() => {
    const echo = arrowEcho();
    const { status, announcement, isError, linkWaiting } = messages.current;
    if (!echo || announcement === echo) return true;
    return (status !== before || isError || linkWaiting) && announcement === status;
  });
});
// In Bundled, a link out of the deck is reported when it is captured. While it waits, keys speak for
// themselves.
export const waitingLinkIsReportedOnce = always(() => {
  const waiting = shell.current.mode === 'local' && messages.current.linkWaiting;
  return next(() => {
    const echo = arrowEcho();
    return !waiting || !echo || messages.current.isError || messages.current.announcement === echo;
  });
});

const strip = extract(({ document, window }) => {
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
type Strip = typeof strip.current;
const fieldChanged = (before: Strip, after: Strip) =>
  before.card !== after.card ||
  before.item !== after.item ||
  before.draft !== after.draft ||
  (before.editing && !after.editing);

// The word agrees with the rest of the page: the session, the failure bar, and the Stop button. A load
// that was stopped leaves the last deck's status behind it.
const words: Record<string, string[]> = {
  idle: ['ready', 'stopped'],
  loading: ['loading'],
  loaded: ['loaded', 'stopped'],
  error: ['failed', 'stopped']
};
export const stripWordMatchesNavigation = always(() => {
  if (!shell.current.ready) return true;
  const { word, navigation, failure, stoppable } = strip.current;
  return (
    (words[navigation ?? ''] ?? []).includes(word ?? '') &&
    (failure === null || word === 'failed') &&
    (!stoppable || word === 'loading')
  );
});
// An error holds the strip while its reason stands, and only another error may take its place. A refused
// field stays refused until it changes. A failed action stays on its card, though the engine reports it
// once and has dropped it by the next key or scroll. A failed load stays while the failure bar shows it.
export const errorOutlivesRoutineMessages = always(() => {
  const before = strip.current;
  const refused = FIELD_REFUSED.test(before.text);
  const failed = RUNTIME_FAILED.test(before.text);
  if (!before.isError || !(refused || failed || before.failure !== null)) return true;
  return next(() => {
    const after = strip.current;
    const over = refused
      ? fieldChanged(before, after)
      : before.card !== after.card || (!failed && before.failure !== after.failure);
    return over || after.isError;
  });
});
// Once the refused field is edited or left, the strip stops saying that it is refused.
export const correctedFieldIsNotAnError = always(() => {
  const before = strip.current;
  if (!FIELD_REFUSED.test(before.text)) return true;
  return next(
    () => !fieldChanged(before, strip.current) || !FIELD_REFUSED.test(strip.current.text)
  );
});
