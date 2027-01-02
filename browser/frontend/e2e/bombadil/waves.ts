import { always, next } from '@antithesishq/bombadil';
import { actions, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, shell, whenReady } from './common.ts';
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
    const activated = click === 'btn-enter' || (focus === 'viewport' && key === 13);
    return !activated || card === fragment;
  });
});

export const welcomeTransfersFocus = always(() => {
  const { click, focus } = shell.current;
  if (click === 'btn-try-local-examples') return focus === 'local-example';
  if (click === 'btn-connect-network') return focus === 'fetch-url';
  if (click === 'btn-start-tour') return focus === 'viewport' && shell.current.card === 'start';
  return true;
});

// Bound exploration to the two offline decks and the surrounding host UI.
const controls = buttonClicks(
  'btn-up',
  'btn-down',
  'btn-enter',
  'btn-back',
  'btn-reload',
  'btn-load-local',
  'btn-mode-local',
  'btn-mode-network',
  'btn-inspector',
  'btn-library',
  'btn-library-close',
  'btn-preferences',
  'btn-preferences-close'
);
const welcome = buttonClicks('btn-welcome-toggle');
const entry = buttonClicks('btn-start-tour', 'btn-try-local-examples', 'btn-connect-network');
const keys = actions(() => {
  const codes = [9, 27]; // Tab, Escape
  if (['viewport', 'library-surface', 'preferences-surface'].includes(shell.current.focus ?? '')) {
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
