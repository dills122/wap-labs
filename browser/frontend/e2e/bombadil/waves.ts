import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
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
const inPreferences = () => shell.current.view === 'preferences';
const interactions = weighted([
  [5, controls],
  [3, keys],
  [2, welcome],
  [9, entry],
  [6, themes.when(inPreferences)],
  [3, contrast.when(inPreferences)],
  [6, buttonClicks(ids.preferencesSave, ids.preferencesReset).when(inPreferences)]
]);
export const explore = whenReady(interactions);
