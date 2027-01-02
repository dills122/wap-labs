import { always, next } from '@antithesishq/bombadil';
import { extract, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, pressKeys, shell, whenReady } from './common.ts';
export * from './properties.ts';

const tools = extract(({ document }) => {
  const root = document.getElementById('developer-tools-workspace');
  const selected = root?.querySelectorAll('[role="tab"][aria-selected="true"]');
  const stops = root?.querySelectorAll('[role="tab"][tabindex="0"]');
  const panels = Array.from(root?.querySelectorAll('[role="tabpanel"]') ?? []).filter((panel) =>
    panel.checkVisibility()
  );
  return {
    open: root?.checkVisibility() ?? false,
    expanded: document.getElementById('btn-inspector')?.getAttribute('aria-expanded') === 'true',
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
  return next(() => shell.current.click !== 'btn-inspector' || tools.current.open !== open);
});
const tabIds = ['overview', 'transport', 'runtime', 'inspector', 'timeline', 'source'].map(
  (name) => 'devtools-tab-' + name
);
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
  () => shell.current.key !== 27 || (!tools.current.open && shell.current.focus === 'btn-inspector')
);
const tabKeys = pressKeys(35, 36, 37, 39, 27).when(
  () => shell.current.focus?.startsWith('devtools-tab-') ?? false
);
export const explore = whenReady(
  weighted([
    [4, buttonClicks('btn-inspector')],
    [2, buttonClicks('btn-preferences', 'btn-library').when(() => tools.current.open)],
    [6, buttonClicks(...tabIds)],
    [8, tabKeys],
    [2, buttonClicks('btn-up', 'btn-down', 'btn-enter', 'btn-snapshot', 'btn-render')]
  ])
);
