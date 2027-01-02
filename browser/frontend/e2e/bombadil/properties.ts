import { always, eventually, next } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { drawnStrip, ids, isAnswered, selectors, shell, strip } from './common.ts';
import { deckPress } from './deck-press.ts';
import { FIELD_REFUSED, RUNTIME_FAILED } from './error-texts.ts';
import { EVENT } from './event-texts.ts';
import { handledKey, KEY_ECHO } from './key-echoes.ts';
import { CALLS_A_DECK_AN_EXAMPLE, RETIRED } from './retired-names.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';

export const boots = always(eventually(() => shell.current.ready).within(5, 'seconds'));
export const noBootError = always(() => shell.current.phase !== 'boot-error');
export const oneMainView = always(() => {
  const { ready, visible, view } = shell.current;
  return !ready || (visible.length === 1 && visible[0] === view);
});
export const controlsMatchMode = always(() => !shell.current.ready || shell.current.controlsMatch);

// What the user does never leaves the keyboard focus on the page's body, where the next Tab starts at the top
// again: not when a command hides, removes or disables the control that had it, and not some time later. Tab is
// left out, because it leaves the page after the last control. Bombadil runs in Chromium only, where a click of the
// pointer gives the button the focus. In WebKit it does not: ../web/focus-after-commands.test.mjs runs there too.
const TAB = 9;
export const focusIsNeverLost = always(() => {
  const { hasFocus } = shell.current;
  return next(() => {
    const { click, key, hasFocus: kept } = shell.current;
    return kept || key === TAB || !(hasFocus || click);
  });
});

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
// placeholder. Status messages and announcements are among them.
const retiredNames = extract(({ document }) => {
  const shown = (element: Element) =>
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
  return {
    // The last message posted, whether or not the strip shows it.
    status: evidence?.status ?? '',
    announcement: document.getElementById(ids.announcer)?.textContent?.trim() ?? ''
  };
});
export const statusCallsADeckADeck = always(
  () => !CALLS_A_DECK_AN_EXAMPLE.test(messages.current.status)
);
// Key echoes are for screen readers. The status message is for outcomes.
export const statusNeverHoldsKeyEcho = always(() => !KEY_ECHO.test(messages.current.status));
// What a click on the handset's Up or Down announces, before any message that the key leads to.
const arrowEcho = () => {
  const { click } = shell.current;
  return click === ids.up || click === ids.down ? handledKey(click === ids.up ? 'up' : 'down') : '';
};
const refusalIsShown = () => strip.current.isError && FIELD_REFUSED.test(strip.current.text);
// A message that the key leads to is announced after the echo, and replaces it. Then the announcer holds
// the status. That can be the status there was before the key: a field that is refused twice reports the
// same error twice.
export const handsetKeyIsAnnounced = always(() => {
  const before = messages.current.status;
  return next(() => {
    const echo = arrowEcho();
    const { status, announcement } = messages.current;
    if (!echo || announcement === echo) return true;
    return (status !== before || refusalIsShown()) && announcement === status;
  });
});
// While a failed load stands, no key of the handset sends a request again. The failure bar names the request that it
// is about, so a new one puts another name there or takes the bar away. OK on a link that was not waiting yet is a
// request of its own. No link out of a deck in these suites loads, so it fails too.
export const noKeySendsAFailedRequestAgain = always(() => {
  const { failure } = strip.current;
  const { focus, waiting } = shell.current;
  return next(() => {
    const press = deckPress(focus, shell.current);
    if (failure === null || !press || strip.current.failure === failure) return true;
    return press === 'ok' && shell.current.waiting !== null && shell.current.waiting !== waiting;
  });
});
// In Bundled, a link out of the deck is reported when OK or a click captures it. While it waits, the
// arrows speak for themselves.
export const waitingLinkIsReportedOnce = always(() => {
  const waiting = shell.current.mode === 'local' && shell.current.waiting !== null;
  return next(() => {
    const echo = arrowEcho();
    return !waiting || !echo || refusalIsShown() || messages.current.announcement === echo;
  });
});

// Retry hides the failure bar, and its load has not started. Until it does, the strip keeps the old message
// hidden, so that it does not show for a moment what the bar no longer does.
const retryHasNotLoaded = () => {
  const { drawn, rules, commandRunning, bar } = drawnStrip.current;
  const { click, key } = shell.current;
  const retried = click === ids.retry || key === 13;
  return (
    retried && commandRunning && bar === null && rules?.word === 'failed' && !drawn?.textIsSeen
  );
};
// The page shows what the rules say. An error that a command takes back is one exception: it stays on
// the page until no command is running, so that it does not blink if the command fails again. A command that
// waits in the queue counts as running here, although the app takes nothing back before its turn, so the
// exception is a little wider than the app's rule. The message is hidden exactly while the failure bar says
// the same, or in the gap after Retry. The icon is there exactly when a notice or an error is there for it to mark.
export const pageShowsTheStrip = always(() => {
  const { drawn, rules, commandRunning, bar } = drawnStrip.current;
  if (!drawn || !rules) return true;
  if (drawn.word !== rules.word || drawn.label.toLowerCase() !== rules.word) return false;
  const marked = drawn.textIsSeen && !!drawn.text && drawn.level !== 'routine';
  if (drawn.iconIsSeen !== marked) return false;
  if (commandRunning && !rules.text && drawn.text) return true;
  if (drawn.text !== rules.text || drawn.level !== rules.level) return false;
  return !rules.text || drawn.textIsSeen === (bar !== rules.text) || retryHasNotLoaded();
});
// What a Tools command came to can be read in one place: on the strip, or in the docked panel while the
// strip holds something more important. The line never says what the strip says.
export const toolsResultIsShownOnce = always(() => {
  const { drawn, toolsResult } = drawnStrip.current;
  return toolsResult === null || (toolsResult !== '' && toolsResult !== drawn?.text);
});
export const toolsResultIsNeverInvisible = always(() => {
  const { click } = shell.current;
  if (![ids.health, ids.render, ids.snapshot].includes(click ?? '')) return true;
  const { drawn, posted, commandRunning, toolsResult } = drawnStrip.current;
  return commandRunning || toolsResult === posted || (!!drawn?.textIsSeen && drawn.text === posted);
});
// What the user does is answered where they can read it, whatever stood on the strip: on the strip, in the
// failure bar, or, for a Tools command, in the panel. No deck here says two things in one action, so the last
// message posted is the answer. It is drawn at once, also while its command still runs.
export const everyAnswerCanBeRead = always(() => {
  const { posts } = drawnStrip.current;
  return next(() => {
    const { drawn, rules, posted, commandRunning, toolsResult, bar, ...now } = drawnStrip.current;
    if (now.posts === posts || EVENT.test(posted)) return true;
    // A load takes every message with it as it starts, and says how it went when it ends.
    if (commandRunning && !rules?.text) return true;
    return [drawn?.textIsSeen ? drawn.text : null, toolsResult, bar].includes(posted);
  });
});
// Nobody asked for what an event says. It is shown over a message that matters no more than it does, and it
// leaves any other where it is.
export const eventGivesWay = always(() => {
  const { posts, rules } = drawnStrip.current;
  return next(() => {
    const now = drawnStrip.current;
    if (now.posts !== posts + 1 || !EVENT.test(now.posted) || !rules) return true;
    // The gateway's good news is routine, and that is the only event in these suites.
    return now.rules?.text === (rules.level === 'routine' ? now.posted : rules.text);
  });
});
// From the moment that it is on the page, in every view.
export const stripIsNeverEmpty = always(
  () => !drawnStrip.current.drawn || drawnStrip.current.drawn.label !== ''
);
export const noToastExists = always(() => drawnStrip.current.toasts === 0);

type Strip = typeof strip.current;
const fieldChanged = (before: Strip, after: Strip) =>
  before.card !== after.card ||
  before.item !== after.item ||
  before.draft !== after.draft ||
  (before.editing && !after.editing);

// The word agrees with the rest of the page: the session, the failure bar, and the Stop button. After a
// load was stopped it says so, whatever status the last deck gets back.
const words: Record<string, string> = {
  idle: 'ready',
  loading: 'loading',
  loaded: 'loaded',
  error: 'failed'
};
export const stripWordMatchesNavigation = always(() => {
  if (!shell.current.ready) return true;
  const { word, navigation, failure, stoppable } = strip.current;
  if (failure !== null && word !== 'failed') return false;
  if (stoppable && word !== 'loading') return false;
  return word === words[navigation ?? ''] || (word === 'stopped' && navigation !== 'loading');
});
// Only a load that was in flight can be stopped.
export const stoppedNeedsAStop = always(() => {
  const { word, navigation } = strip.current;
  return next(
    () => strip.current.word !== 'stopped' || word === 'stopped' || navigation === 'loading'
  );
});
// An error holds the strip while its reason stands, and no event takes its place. Only another error does, or
// the answer to what the user does next. A refused field stays refused until it changes. A failed action
// stays on its card, though the engine reports it once and has dropped it by the next key or scroll. OK would
// clear it by succeeding, but the one deck here that raises it fails every time. A failed load stays while the
// failure bar shows it.
export const errorOutlivesEvents = always(() => {
  const before = strip.current;
  const { posts } = drawnStrip.current;
  const refused = FIELD_REFUSED.test(before.text);
  const failed = RUNTIME_FAILED.test(before.text);
  if (!before.isError || !(refused || failed || before.failure !== null)) return true;
  return next(() => {
    const after = strip.current;
    const over = refused
      ? fieldChanged(before, after)
      : before.card !== after.card || (!failed && before.failure !== after.failure);
    return over || after.isError || isAnswered(posts);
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
