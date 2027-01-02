import { WAVES_COPY } from './waves-copy';

// The Waves host shows exactly one main view at a time: the browser viewport
// (the default), the Welcome/Help panel, or one of the Library/Preferences
// application surfaces. Run mode (Examples/Network) and the docked Developer
// Tools are not views: they never change which one is current. The owners of
// each view keep their own `hidden` state; this module derives the current
// view from it and keeps the context header in sync, so the header can never
// describe a different view or deck than the one on screen.
export type HostView = 'viewport' | 'welcome' | 'library' | 'preferences';

export const SHOW_VIEWPORT_EVENT = 'waves:show-viewport';

// Controls that load or change the deck, or explicitly pick a run mode. Using
// any of them while Welcome/Library/Preferences is open means "go to the
// browser", so they all route through one delegated listener.
const VIEWPORT_TRIGGER_SELECTOR = [
  '#btn-load-local',
  '#btn-fetch-url',
  '#btn-navigation-return',
  '#btn-navigation-retry',
  '#btn-load-context',
  '#btn-reload',
  '#btn-back',
  '#btn-mode-local',
  '#btn-mode-network'
].join(',');

const isOpen = (doc: Document, selector: string): boolean => {
  const el = doc.querySelector<HTMLElement>(selector);
  return el !== null && !el.hidden;
};

export const currentHostView = (doc: Document): HostView => {
  if (isOpen(doc, '#preferences-surface')) return 'preferences';
  if (isOpen(doc, '#library-surface')) return 'library';
  if (isOpen(doc, '#welcome-help-panel')) return 'welcome';
  return 'viewport';
};

export const inspectorVisible = (doc: Document): boolean => {
  const view = currentHostView(doc);
  return (
    view !== 'library' &&
    view !== 'preferences' &&
    !!doc.querySelector<HTMLDetailsElement>('#utility-rail-panel')?.open
  );
};

// False for an element that was removed, that is in a closed or hidden container, or that CSS hides.
// An engine without checkVisibility cannot tell, so there an element in the document counts as shown.
export const isShown = (el: Element): boolean =>
  el.isConnected && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);

const viewLabel = (view: HostView, deckTitle: string): string => {
  switch (view) {
    case 'welcome':
      return WAVES_COPY.shell.welcomeView;
    case 'library':
      return WAVES_COPY.library.title;
    case 'preferences':
      return WAVES_COPY.preferences.title;
    case 'viewport':
      return deckTitle;
  }
};

export const syncContextHeader = (
  doc: Document,
  heading: HTMLElement | null = doc.querySelector<HTMLElement>('#active-deck-title')
): void => {
  const view = currentHostView(doc);
  doc.querySelector<HTMLElement>('.browser-shell')?.setAttribute('data-host-view', view);
  if (!heading) return;
  const label = viewLabel(view, heading.dataset.deckTitle ?? WAVES_COPY.shell.deckView);
  if (heading.textContent !== label) heading.textContent = label;
  heading.title = label;
};

export const requestViewport = (doc: Document): void => {
  doc.dispatchEvent(new CustomEvent(SHOW_VIEWPORT_EVENT));
  // In a narrow window the drawer replaces the handset instead of sitting beside it.
  const drawer = doc.querySelector<HTMLDetailsElement>('#utility-rail-panel');
  const handset = doc.querySelector('.handset-stage');
  if (drawer?.open && handset && !isShown(handset)) {
    drawer.open = false;
  }
};

export const bindHostView = (doc: Document): (() => void) => {
  const observer = new MutationObserver(() => {
    syncContextHeader(doc);
    doc
      .querySelector('#btn-inspector')
      ?.setAttribute('aria-expanded', String(inspectorVisible(doc)));
  });
  for (const selector of ['#welcome-help-panel', '#library-surface', '#preferences-surface']) {
    const el = doc.querySelector(selector);
    if (el) observer.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  }
  const onClick = (event: Event): void => {
    if (event.target instanceof Element && event.target.closest(VIEWPORT_TRIGGER_SELECTOR)) {
      requestViewport(doc);
    }
  };
  const onKeydown = (event: Event): void => {
    if (
      event instanceof KeyboardEvent &&
      event.key === 'Enter' &&
      event.target instanceof Element &&
      event.target.id === 'fetch-url'
    ) {
      requestViewport(doc);
    }
  };
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('keydown', onKeydown, true);
  syncContextHeader(doc);
  return () => {
    observer.disconnect();
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('keydown', onKeydown, true);
  };
};
