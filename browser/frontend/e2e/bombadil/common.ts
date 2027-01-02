import { actions, extract, weighted } from '@antithesishq/bombadil/browser';
import { clicks } from '@antithesishq/bombadil/browser/defaults/actions';

// Only the Waves story entry exposes this bridge. Keep state small and readable in Inspect.
export const shell = extract(({ document, window, lastAction }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const visible = (id: string) =>
    document.getElementById(id)?.checkVisibility({ visibilityProperty: true }) ?? false;
  const viewIds = {
    viewport: 'viewport',
    welcome: 'welcome-help-panel',
    library: 'library-surface',
    preferences: 'preferences-surface'
  };
  const action = typeof lastAction === 'object' ? lastAction : null;
  const link = evidence?.render?.draw.find((command) => command.type === 'link' && command.focused);
  const canvas = document.querySelector<HTMLCanvasElement>('#viewport .viewport-canvas');
  const lcd = document.querySelector('[data-canvas-text-fallback]')?.textContent;
  const mode = evidence?.session.runMode;
  const matchesMode = (name: string, input: string, submit: string) =>
    document.getElementById('btn-mode-' + name)?.getAttribute('aria-pressed') ===
      String(mode === name) &&
    visible(input) === (mode === name) &&
    visible(submit) === (mode === name);
  return {
    ready: document.body?.dataset.storyTarget === 'waves-browser' && !!evidence?.snapshot,
    phase: document.body?.dataset.bootPhase ?? null,
    view: document.querySelector('.browser-shell')?.getAttribute('data-host-view') ?? null,
    visible: Object.entries(viewIds)
      .filter(([, id]) => visible(id))
      .map(([name]) => name),
    mode: mode ?? null,
    controlsMatch:
      matchesMode('local', 'local-example', 'btn-load-local') &&
      matchesMode('network', 'fetch-url', 'btn-fetch-url'),
    focus: document.activeElement?.id ?? null,
    example: evidence?.activeExampleKey ?? null,
    card: evidence?.snapshot?.activeCardId ?? null,
    index: evidence?.snapshot?.focusedLinkIndex ?? null,
    fragment: link?.type === 'link' && link.href.startsWith('#') ? link.href.slice(1) : null,
    hasCanvas: !!canvas?.checkVisibility() && canvas.width > 0 && canvas.height > 0,
    fallbackIncludesLink: !!link && !!lcd?.includes(link.text),
    click: action && 'Click' in action ? action.Click.fingerprint.id : null,
    key: action && 'PressKey' in action ? action.PressKey.code : null
  };
});

export const buttonClicks = (...ids: string[]) =>
  clicks.filter(
    (action) =>
      typeof action === 'object' &&
      'Click' in action &&
      ids.includes(action.Click.fingerprint.id ?? '')
  );

export const pressKeys = (...codes: number[]) =>
  actions(() => codes.map((code) => ({ PressKey: { code } })));

export const whenReady = (interactions: ReturnType<typeof weighted>) =>
  weighted([
    [10, interactions.when(() => shell.current.ready)],
    [1, 'Wait']
  ]);
