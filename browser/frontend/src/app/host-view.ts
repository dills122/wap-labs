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

// The rule for the keyboard focus, in one place. No command leaves it on the page's body, where keys go nowhere that
// can be seen and Tab starts at the top again. And the app moves it only to save it: a focus that is on a control
// that can hold it stays there. One thing moves it besides: a page that the user opened on the Network route puts it
// on the display. Once the user has pressed a key or the pointer, nothing that was asked for before moves it again.
//
// Two things save it. bindFocusKeeper looks after each click. moveLostFocus is for what a command hides, removes or
// disables later than that.
const LOAD_SELECTOR = '#btn-fetch-url, #btn-reload, #btn-back, #btn-navigation-retry';
const CONTROL_SELECTOR = 'button, summary, a[href], input, select, textarea';

// How often the user has pressed a key or the pointer.
let presses = 0;
// The last time that the app moved the focus: where to, and whether a load is what the user asked for then.
let lastMove: { to: Element | null; loads: boolean; presses: number } | null = null;

const focusedElement = (doc: Document): Element | null =>
  doc.activeElement === doc.body ? null : doc.activeElement;

// Returns whether the focus is still where this put it, with no key or pointer pressed since.
const putFocus = (doc: Document, to: Element | null | undefined, by: Element): (() => boolean) => {
  const target = to && canHoldFocus(to) ? (to as HTMLElement) : displayOrItsView(doc);
  target?.focus();
  const move = { to: doc.activeElement, loads: by.matches(LOAD_SELECTOR), presses };
  lastMove = move;
  return () => lastMove === move && presses === move.presses && doc.activeElement === move.to;
};

// Call this after the control that the user was on, `had`, was hidden, removed or disabled. The focus goes to `to`,
// or to the display if `to` cannot hold it.
//
// Returns a function that gives the focus back, for a control that can come back. It does nothing once the user has
// pressed a key or the pointer.
export const moveLostFocus = (had: Element | null, to?: HTMLElement | null): (() => void) => {
  const doc = had?.ownerDocument;
  if (!had || !doc || had === doc.body || canHoldFocus(had)) return () => undefined;
  // What the user is on now can be hidden with it, and the browser has not taken the focus from there yet.
  const now = focusedElement(doc);
  if (now && now !== had && canHoldFocus(now)) return () => undefined;
  const isUntouched = putFocus(doc, to, had);
  return () => {
    if (isUntouched() && canHoldFocus(had)) (had as HTMLElement).focus();
  };
};

// Whether a load that has failed may put the focus beside the failure: nothing has it, or the app only put it
// somewhere safe when that load was asked for.
export const focusAwaitsLoad = (doc: Document): boolean =>
  !focusedElement(doc) ||
  (lastMove !== null &&
    lastMove.loads &&
    lastMove.presses === presses &&
    lastMove.to === doc.activeElement);

// The load has ended well, so what comes later has nothing to do with it.
export const settleFocus = (): void => {
  lastMove = null;
};

// For a load: returns whether the user has gone on since, and is on a control. Then the load leaves the focus there.
export const watchForPress = (doc: Document): (() => boolean) => {
  const before = presses;
  return () => {
    const now = focusedElement(doc);
    return presses !== before && now !== null && canHoldFocus(now);
  };
};

// Saves the focus after each click on a control. In WebKit, and so in the desktop app on macOS, the pointer takes
// the focus from where it was when it is pressed, and a button does not get it. Then it goes back to where it was.
// In every browser it goes to the control that was clicked if the command has hidden the place that had it, as a
// shortcut or a menu command can, because those are clicks that a script makes.
export const bindFocusKeeper = (doc: Document): (() => void) => {
  const view = doc.defaultView;
  const atClick = new WeakMap<Event, Element | null>();
  let atPress: Element | null = null;
  // A click of the pointer. One that the keyboard or a script makes counts no presses.
  const isPointer = (event: Event): boolean => event instanceof MouseEvent && event.detail > 0;

  const onKeydown = (event: KeyboardEvent): void => {
    if (!event.repeat) presses += 1;
  };
  const onPointerdown = (): void => {
    presses += 1;
    atPress = focusedElement(doc);
  };
  const beforeClick = (event: Event): void => {
    atClick.set(event, focusedElement(doc) ?? (isPointer(event) ? atPress : null));
  };
  const afterClick = (event: Event): void => {
    const control = event.target instanceof Element ? event.target.closest(CONTROL_SELECTOR) : null;
    const now = focusedElement(doc);
    if (!control || (now && canHoldFocus(now))) return;
    const had = atClick.get(event);
    // A script's click takes no focus if nothing had it.
    if (!had && !isPointer(event)) return;
    putFocus(doc, had && canHoldFocus(had) ? had : control, control);
  };
  // On the window, and bound before the application's shortcuts, which stop the event there.
  view?.addEventListener('keydown', onKeydown, true);
  view?.addEventListener('pointerdown', onPointerdown, true);
  view?.addEventListener('click', beforeClick, true);
  doc.addEventListener('click', afterClick);
  return () => {
    view?.removeEventListener('keydown', onKeydown, true);
    view?.removeEventListener('pointerdown', onPointerdown, true);
    view?.removeEventListener('click', beforeClick, true);
    doc.removeEventListener('click', afterClick);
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
  const releaseFocus = bindFocusKeeper(doc);
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('keydown', onKeydown, true);
  syncContextHeader(doc);
  return () => {
    releaseFocus();
    observer.disconnect();
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('keydown', onKeydown, true);
  };
};
