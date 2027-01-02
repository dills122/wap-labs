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
// An engine without checkVisibility can still say whether the element has a box. That misses only an element that
// keeps its place and is not drawn.
export const isShown = (el: Element): boolean =>
  el.isConnected &&
  (el.checkVisibility?.({ visibilityProperty: true }) ?? el.getClientRects().length > 0);

// The button that opens what is on screen in place of the handset's display. Only the Tools panel takes its
// place while the view is still the browser viewport, in a narrow window.
const VIEW_BUTTON: Record<HostView, string> = {
  viewport: '#btn-inspector',
  welcome: '#btn-welcome-toggle',
  library: '#btn-library',
  preferences: '#btn-preferences'
};
// Where keys go: the display, or the button of what hides it.
const displayOrItsView = (doc: Document): HTMLElement | null => {
  const display = doc.querySelector<HTMLElement>('#viewport');
  return display && isShown(display)
    ? display
    : doc.querySelector(VIEW_BUTTON[currentHostView(doc)]);
};

const canHoldFocus = (el: Element): boolean => isShown(el) && !el.matches(':disabled');

// The rule for the keyboard focus, in one place: what the user does never leaves it on the page's body, where
// keys go nowhere that can be seen and Tab starts at the top again. Call this after the control that the user
// was on, `had`, was hidden, removed or disabled. The focus goes to `to`, or to the display if `to` cannot hold
// it. If the user has moved it since, it stays where it is.
//
// Returns a function that gives the focus back, for a control that can come back.
export const moveLostFocus = (had: Element | null, to?: HTMLElement | null): (() => void) => {
  const doc = had?.ownerDocument;
  if (!had || !doc || had === doc.body || canHoldFocus(had)) return () => undefined;
  const now = doc.activeElement;
  if (now && now !== had && now !== doc.body) return () => undefined;
  (to && canHoldFocus(to) ? to : displayOrItsView(doc))?.focus();
  const movedTo = doc.activeElement;
  return () => {
    if (doc.activeElement === movedTo && canHoldFocus(had)) (had as HTMLElement).focus();
  };
};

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
    const trigger =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(VIEWPORT_TRIGGER_SELECTOR)
        : null;
    if (!trigger) return;
    const focused = doc.activeElement;
    requestViewport(doc);
    // Load Raw WML is itself in the drawer that this can close. Then the display takes the focus.
    moveLostFocus(focused, trigger);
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
