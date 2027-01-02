import { always, next } from '@antithesishq/bombadil';
import { extract, weighted } from '@antithesishq/bombadil/browser';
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

const tools = extract(({ document }) => {
  const root = document.getElementById(ids.toolsView);
  const selected = root?.querySelectorAll(selectors.selectedTab);
  const stops = root?.querySelectorAll(selectors.tabStop);
  const panels = Array.from(root?.querySelectorAll(selectors.tabPanel) ?? []).filter((panel) =>
    panel.checkVisibility()
  );
  return {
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
export const explore = whenReady(
  weighted([
    [4, buttonClicks(ids.tools)],
    [2, buttonClicks(ids.preferences, ids.library).when(() => tools.current.open)],
    [6, buttonClicks(...tabIds)],
    [8, tabKeys],
    [2, buttonClicks(ids.up, ids.down, ids.ok, ids.snapshot, ids.render)]
  ])
);
