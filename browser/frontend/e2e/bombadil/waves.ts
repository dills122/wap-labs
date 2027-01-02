import { always, next } from '@antithesishq/bombadil';
import { actions, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, ids, shell, whenReady } from './common.ts';
export * from './properties.ts';

export const handsetHasCanvasAndLinkText = always(() => {
  const { ready, view, hasCanvas, fallbackIncludesLink } = shell.current;
  return !ready || view !== 'viewport' || (hasCanvas && fallbackIncludesLink);
});

// The basic and tour decks have no timers. Navigating a host surface must leave
// the underlying card and the selected link alone.
export const hiddenDeckDoesNotHandleKeys = always(() => {
  const { ready, view, card, index } = shell.current;
  if (!ready || view === 'viewport') return true;
  return next(() => {
    const after = shell.current;
    return !after.key || (after.card === card && after.index === index);
  });
});

export const selectFollowsFocusedFragment = always(() => {
  const { view, fragment, focus } = shell.current;
  if (view !== 'viewport' || !fragment) return true;
  return next(() => {
    const { click, key, card } = shell.current;
    const activated = click === ids.ok || (focus === ids.deck && key === 13);
    return !activated || card === fragment;
  });
});

export const welcomeTransfersFocus = always(() => {
  const { click, focus } = shell.current;
  if (click === ids.tryExamples) return focus === ids.example;
  if (click === ids.connectNetwork) return focus === ids.address;
  if (click === ids.startTour) return focus === ids.deck && shell.current.card === 'start';
  return true;
});

// Bound exploration to the two offline decks and the surrounding host UI.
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
const interactions = weighted([
  [5, controls],
  [3, keys],
  [2, welcome],
  [9, entry]
]);
export const explore = whenReady(interactions);
