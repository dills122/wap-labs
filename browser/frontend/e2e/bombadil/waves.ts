import { always, eventually, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, ids, pick, shell, strip, whenReady } from './common.ts';
import { deckPress } from './deck-press.ts';
export * from './properties.ts';

// Where the links of the key-scroll deck lead. Every other card in this suite has a link.
const cardsWithoutLinks = ['first', 'last'];
const pressed = (focusBefore: string | null) => deckPress(focusBefore, shell.current);

// Without a canvas the handset is blank. The text beside it is what a screen reader gets, so it holds the
// focused link exactly while that link is on the display.
export const handsetHasCanvasAndLinkText = always(() => {
  const { ready, view, card, hasCanvas, fallbackIncludesLink, offDisplay } = shell.current;
  if (!ready || view !== 'viewport') return true;
  return (
    hasCanvas && (cardsWithoutLinks.includes(card ?? '') || fallbackIncludesLink !== offDisplay)
  );
});

// The basic and tour decks have no timers. Navigating a host surface must leave
// the underlying card, the selected link and the rows on the display alone.
export const hiddenDeckDoesNotHandleKeys = always(() => {
  const { ready, view, card, index, offset } = shell.current;
  if (!ready || view === 'viewport') return true;
  return next(() => {
    const after = shell.current;
    return !after.key || (after.card === card && after.index === index && after.offset === offset);
  });
});

// OK follows a link that is on the display. One that is off the display it only brings back.
export const selectFollowsFocusedFragment = always(() => {
  const { view, fragment, focus, card, offDisplay } = shell.current;
  if (view !== 'viewport' || !fragment) return true;
  return next(() => {
    if (pressed(focus) !== 'ok') return true;
    const after = shell.current;
    return offDisplay ? after.card === card && !after.offDisplay : after.card === fragment;
  });
});

// The same rule for every item, whatever it does: OK never acts on an item that the user cannot see. The
// item keeps the focus on the same card of the same deck, and the handset shows it.
export const okShowsAnItemBeforeItActs = always(() => {
  const { view, focus, epoch, card, index, offDisplay } = shell.current;
  if (view !== 'viewport' || !offDisplay) return true;
  return next(() => {
    if (pressed(focus) !== 'ok') return true;
    const after = shell.current;
    const sameItem = after.epoch === epoch && after.card === card && after.index === index;
    return sameItem && !after.offDisplay && after.fallbackIncludesLink;
  });
});

// A run that never gets here checks nothing about the display: it did not scroll a link away, or never pressed
// OK then. The second OK has no such limit, because a slow machine can take too long to reach it.
export const okFindsALinkOffTheDisplay = eventually(() => {
  const { view, focus, offDisplay } = shell.current;
  return view === 'viewport' && offDisplay ? next(() => pressed(focus) === 'ok') : false;
}).within(25, 'seconds');

// Up and Down scroll one row, or move the focus to an item that is on the display or that the one row brings
// there. The focus stays on an item that has gone only while there is no other to see. Only at the card's
// end does the display jump, to the other end. On a card that fits the display, each press moves the focus,
// unless there is nowhere else for it to go.
export const arrowsScrollOneRowOrWrap = always(() => {
  const { view, focus, index, links, offset, lastOffset } = shell.current;
  if (view !== 'viewport' || offset === null) return true;
  return next(() => {
    const arrow = pressed(focus);
    if (arrow !== 'up' && arrow !== 'down') return true;
    const after = shell.current;
    const focusMoved = after.index !== index;
    if (lastOffset === 0) return after.offset === 0 && focusMoved === links > 1;
    if (after.offDisplay && (focusMoved || after.fallbackIncludesAnyLink)) return false;
    const [step, end, otherEnd] = arrow === 'down' ? [1, lastOffset, 0] : [-1, 0, lastOffset];
    if (after.offset === offset && focusMoved) return true;
    return after.offset === (offset === end ? otherEnd : offset + step);
  });
});

// A link, Back, a load or a reload shows a card from its start, however far the last one was scrolled. Only
// Back and the loads can fail here, by opening the long card further down. Its links lead to cards of one
// row, so a link that opens a card that scrolls is left to the engine's own tests.
export const arrivalShowsTheStart = always(() => {
  const { epoch, card } = shell.current;
  return next(() => {
    const after = shell.current;
    // A reload on the Network route keeps the number of the deck.
    const reloaded = after.click === ids.reload && strip.current.navigation === 'loaded';
    const arrived = reloaded || after.epoch !== epoch || after.card !== card;
    return !arrived || after.offset === 0;
  });
});

export const welcomeTransfersFocus = always(() => {
  const { click, focus } = shell.current;
  if (click === ids.tryExamples) return focus === ids.example;
  if (click === ids.connectNetwork) return focus === ids.address;
  if (click === ids.startTour) return focus === ids.deck && shell.current.card === 'start';
  return true;
});

const theme = extract(({ document }) => ({
  page: document.documentElement.dataset.hostTheme ?? null,
  choice: (document.getElementById(ids.theme) as HTMLSelectElement | null)?.value ?? null
}));
// Save can be below the fold. Scroll to it after the choice, so that the next click can reach it.
const pickTheme = registerCustomAction('pickTheme', async (document, _window, value: string) => {
  const select = document.getElementById(ids.theme) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById(ids.preferencesSave)!.scrollIntoView({ block: 'center' });
});
const themes = actions(() => ['system', 'dark', 'light'].map((value) => pickTheme(value)));
const toggleHighContrast = registerCustomAction('toggleHighContrast', async (document) => {
  document.getElementById(ids.highContrast)!.click();
  document.getElementById(ids.preferencesSave)!.scrollIntoView({ block: 'center' });
});
const contrast = actions(() => [toggleHighContrast()]);

// Choosing a theme changes nothing until it is saved. Saving applies the choice at once, resetting
// returns to the system, and no other action may move the page's theme.
export const themeChangesOnlyWhenSaved = always(() => {
  if (!shell.current.ready) return true;
  const { page, choice } = theme.current;
  return next(() => {
    const { click } = shell.current;
    if (click === ids.preferencesSave) return theme.current.page === choice;
    if (click === ids.preferencesReset) return theme.current.page === 'system';
    return theme.current.page === page;
  });
});
// Opening Preferences fills the form from the saved settings, dropping a choice left unsaved.
export const pageShowsSavedTheme = always(
  () => shell.current.click !== ids.preferences || theme.current.choice === theme.current.page
);

// Bound exploration to the basic, tour and key-scroll decks and the surrounding host UI.
const controls = buttonClicks(
  ids.up,
  ids.down,
  ids.ok,
  ids.back,
  ids.reload,
  ids.loadExample,
  ids.routeBundled,
  ids.routeNetwork,
  ids.tools,
  ids.library,
  ids.libraryClose,
  ids.preferences,
  ids.preferencesClose
);
const welcome = buttonClicks(ids.help);
const entry = buttonClicks(ids.startTour, ids.tryExamples, ids.connectNetwork);
const keys = actions(() => {
  const codes = [9, 27]; // Tab, Escape
  if ([ids.deck, ids.libraryView, ids.preferencesView].includes(shell.current.focus ?? '')) {
    codes.push(8, 13, 38, 40); // Backspace, Enter, Up, Down
  }
  return codes.map((code) => ({ PressKey: { code } }));
});
// 25 rows on a display of 20, with a link on the first row and another on the last but one.
const longDeck = 'f204KeyScroll';
const openLongDeck = actions(() => [pick(longDeck)]);
// The host's own controls leave too few presses in a row for the deck. The second link takes the focus only
// after four presses of Down. An OK that did not leave the card only showed its link, and the next follows it.
const deckButtons = buttonClicks(ids.up, ids.down, ids.ok);
const down = buttonClicks(ids.down);
const ok = buttonClicks(ids.ok);
const onLongCard = () => shell.current.view === 'viewport' && !!shell.current.lastOffset;
const linkWasShown = () => onLongCard() && shell.current.click === ids.ok;
const canOpenLongDeck = () => {
  const { view, mode, example } = shell.current;
  return view === 'viewport' && mode === 'local' && example !== longDeck;
};
// Without these the run stays on the long deck, and hardly presses a key on the others.
const openShortDeck = actions(() => ['basic', 'yourFirstDeck'].map((key) => pick(key)));
const canOpenShortDeck = () => {
  const { view, mode, example } = shell.current;
  return view === 'viewport' && mode === 'local' && example === longDeck;
};
const onShortCard = () => {
  const { view, links, lastOffset } = shell.current;
  return view === 'viewport' && links > 0 && lastOffset === 0;
};
const inPreferences = () => shell.current.view === 'preferences';
const interactions = weighted([
  [5, controls],
  [3, keys],
  [2, welcome],
  [9, entry],
  [2, openLongDeck.when(canOpenLongDeck)],
  [6, deckButtons.when(onLongCard)],
  [5, down.when(onLongCard)],
  [10, ok.when(linkWasShown)],
  [1, openShortDeck.when(canOpenShortDeck)],
  [3, deckButtons.when(onShortCard)],
  [6, themes.when(inPreferences)],
  [3, contrast.when(inPreferences)],
  [6, buttonClicks(ids.preferencesSave, ids.preferencesReset).when(inPreferences)]
]);
export const explore = whenReady(interactions);
