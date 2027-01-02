import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import {
  buttonClicks,
  ids,
  pressKeys,
  selectors,
  shell,
  tabIdPrefix,
  tabIds,
  whenReady
} from './common.ts';
export * from './properties.ts';

const tools = extract(({ document, window }) => {
  const root = document.getElementById(ids.toolsView);
  const selected = root?.querySelectorAll(selectors.selectedTab);
  const stops = root?.querySelectorAll(selectors.tabStop);
  const panels = Array.from(root?.querySelectorAll(selectors.tabPanel) ?? []).filter((panel) =>
    panel.checkVisibility()
  );
  return {
    mac: /mac/i.test(window.navigator.platform),
    // The app leaves its shortcuts to a field that has the focus.
    editing: !!document.activeElement?.matches('input, select, textarea, [contenteditable="true"]'),
    open: root?.checkVisibility() ?? false,
    expanded: document.getElementById(ids.tools)?.getAttribute('aria-expanded') === 'true',
    tab: selected?.[0]?.id ?? null,
    coherent:
      selected?.length === 1 &&
      stops?.length === 1 &&
      stops[0] === selected[0] &&
      panels.length === 1 &&
      selected[0].getAttribute('aria-controls') === panels[0].id
  };
});

export const oneActivePanel = always(() => !tools.current.open || tools.current.coherent);
export const toggleMatchesDrawer = always(() => {
  const { open, expanded } = tools.current;
  return expanded === open;
});
export const toggleChangesVisibility = always(() => {
  const { open } = tools.current;
  return next(() => shell.current.click !== ids.tools || tools.current.open !== open);
});
// The Tools shortcut opens a closed panel and closes an open one, from any view. It leaves the
// selected tab alone, and leaves Preferences or the Library to show the panel.
const toolsKey = 73; // I
export const shortcutTogglesTools = always(() => {
  const { open, tab, editing } = tools.current;
  return next(() => {
    if (shell.current.key !== toolsKey) return true;
    const after = tools.current;
    if (after.tab !== tab) return false;
    if (editing) return after.open === open;
    return after.open !== open && !['library', 'preferences'].includes(shell.current.view ?? '');
  });
});
// The shortcut never drops the focus: it stays where it was, or moves to the Tools button.
export const shortcutKeepsFocus = always(() => {
  const { focus, hasFocus } = shell.current;
  if (!hasFocus) return true;
  return next(() => {
    const after = shell.current;
    if (after.key !== toolsKey) return true;
    return after.hasFocus && [focus, ids.tools].includes(after.focus);
  });
});
export const keyboardFocusFollowsTab = always(() => {
  const index = tabIds.indexOf(shell.current.focus ?? '');
  if (index < 0) return true;
  return next(() => {
    const { focus, key } = shell.current;
    if (!key || ![35, 36, 37, 39].includes(key)) return true;
    const offset = key === 37 ? -1 : 1;
    const expected =
      key === 35
        ? tabIds.at(-1)
        : key === 36
          ? tabIds[0]
          : tabIds[(index + offset + tabIds.length) % tabIds.length];
    return focus === expected && tools.current.tab === expected;
  });
});
export const escapeReturnsToToggle = always(
  () => shell.current.key !== 27 || (!tools.current.open && shell.current.focus === ids.tools)
);
const tabKeys = pressKeys(35, 36, 37, 39, 27).when(
  () => shell.current.focus?.startsWith(tabIdPrefix) ?? false
);
const toolsShortcut = actions(() => [
  {
    PressKey: tools.current.mac
      ? { code: toolsKey, meta: true, alt: true }
      : { code: toolsKey, ctrl: true, shift: true }
  }
]);
// Two more commands that can hide what has the focus: Help, over the deck, and Reload, from the other views.
const otherShortcuts = actions(
  () =>
    tools.current.mac
      ? [
          { PressKey: { code: 191, meta: true, shift: true } }, // Slash
          { PressKey: { code: 82, meta: true } } // R
        ]
      : [{ PressKey: { code: 112 } }, { PressKey: { code: 82, ctrl: true } }] // F1, R
);
// Remove has no id of its own. Each favorite has one.
const removeFavorite = registerCustomAction('removeFavorite', async (document) => {
  const remove = document.querySelector<HTMLButtonElement>(selectors.removeFavorite);
  remove?.focus();
  remove?.click();
});
const removal = actions(() => [removeFavorite()]);
const inLibrary = () => shell.current.view === 'library';
// The theme starts as the system's, so without this a run sees the Tools panel in one theme only.
const saveTheme = registerCustomAction('saveTheme', async (document, _window, value: string) => {
  (document.getElementById(ids.theme) as HTMLSelectElement).value = value;
  document.getElementById(ids.preferencesSave)!.click();
});
const themes = actions(() => ['dark', 'light'].map((value) => saveTheme(value)));
export const explore = whenReady(
  weighted([
    [4, buttonClicks(ids.tools)],
    [2, buttonClicks(ids.preferences, ids.library).when(() => tools.current.open)],
    [6, buttonClicks(...tabIds)],
    [8, tabKeys],
    [4, toolsShortcut],
    [2, buttonClicks(ids.help)], // Opens the Welcome view, and closes it again.
    [2, buttonClicks(ids.up, ids.down, ids.ok, ids.health, ids.snapshot, ids.render)],
    [8, themes.when(() => shell.current.view === 'preferences')],
    [3, otherShortcuts],
    [8, buttonClicks(ids.addFavorite).when(inLibrary)],
    [8, removal.when(inLibrary)]
  ])
);
