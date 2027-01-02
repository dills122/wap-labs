import type { EngineFrame, EngineKey } from '../../../contracts/engine';
import type { BrowserShellRefs } from './browser-shell-template';
import type { UserAction } from './strip/strip-state';

// M1-08 residual: extracted from BrowserController's bindListeners/
// unbindListeners so the controller no longer owns raw addEventListener
// bookkeeping. This module only wires DOM events to caller-supplied action
// callbacks (and the window keydown handler) -- it holds no navigation,
// run-mode, or keyboard-routing logic of its own. That logic stays defined
// on BrowserController (or the keyboard intent router) and is passed in via
// `actions`/`onWindowKeydown`, matching the constructor-injected pattern
// already used by EngineTimerRuntime/StartupNetworkProbeController/
// FocusedControlEditController.
// Each action gets its own number, to post its answers with.
export interface ShellEventBindingActions {
  health(by: UserAction): Promise<void>;
  loadRawWml(by: UserAction): Promise<void>;
  fetchUrl(by: UserAction): Promise<void>;
  fetchUrlEnter(by: UserAction, event: Event): Promise<void>;
  reload(by: UserAction): Promise<void>;
  stopNavigation(by: UserAction): Promise<void>;
  retryNavigation(by: UserAction): Promise<void>;
  changeNavigationRoute(by: UserAction): Promise<void>;
  showNavigationDetails(by: UserAction): Promise<void>;
  returnFromNavigationError(by: UserAction): Promise<void>;
  changeMode(by: UserAction): Promise<void>;
  selectLocalExample(by: UserAction): Promise<void>;
  loadLocalExample(by: UserAction): Promise<void>;
  render(by: UserAction): Promise<void>;
  navigateBack(by: UserAction): Promise<void>;
  snapshot(by: UserAction): Promise<void>;
  clearExternalIntent(by: UserAction): Promise<void>;
  exportTimeline(by: UserAction): Promise<void>;
  clearTimeline(by: UserAction): Promise<void>;
  // Draws its own number, as every key of the engine queue does.
  handleKey(key: EngineKey): Promise<void>;
}

export interface ShellEventBindingsDependencies {
  refs: BrowserShellRefs;
  actions: ShellEventBindingActions;
  // Same shape as BrowserController's existing `withAction`: wraps an action
  // with timeline start/ok/error recording and status-on-error reporting.
  runAction: (
    actionName: string,
    action: (by: UserAction, event?: Event) => Promise<void>
  ) => (by: UserAction, event?: Event) => Promise<void>;
  // Numbers what the user has just done. An action that waits its turn gets its
  // number at the press all the same.
  startAction(): UserAction;
  serializeEngineAction(action: () => Promise<void>): Promise<void>;
  interruptPendingNavigation?(): void;
  insertText(text: string): Promise<void>;
  onWindowKeydown: (event: Event) => void;
}

export class ShellEventBindings {
  private readonly listenerCleanup: Array<() => void> = [];

  private bound = false;
  private textInput: HTMLInputElement | null = null;
  private inputFocused = false;

  syncTextInputFocus(selection: EngineFrame['presentation']['selection']): void {
    this.inputFocused = selection.type === 'input';
    if (this.textInput && selection.type === 'input') {
      this.textInput.type = selection.privateInput === false ? 'text' : 'password';
      this.textInput.setAttribute('aria-label', selection.name);
    }
    this.focusDeckControl();
  }

  private focusDeckControl(): void {
    const viewport = this.deps.refs.viewportEl;
    if (this.inputFocused && document.activeElement === viewport)
      this.textInput?.focus({ preventScroll: true });
    if (!this.inputFocused && this.textInput && document.activeElement === this.textInput)
      viewport.focus({ preventScroll: true });
  }

  private backBtnEl: HTMLButtonElement | null = null;

  constructor(private readonly deps: ShellEventBindingsDependencies) {}

  bind(): void {
    if (this.bound) {
      this.unbind();
    }
    const { refs, actions } = this.deps;
    type Action = (by: UserAction, event?: Event) => Promise<void>;
    const runAction = (actionName: string, action: Action) => {
      const run = this.deps.runAction(actionName, action);
      return (event?: Event) => run(this.deps.startAction(), event);
    };
    const runEngineAction = (actionName: string, action: Action) => {
      const run = this.deps.runAction(actionName, action);
      return (event?: Event) => {
        const by = this.deps.startAction();
        return this.deps.serializeEngineAction(() => run(by, event));
      };
    };

    this.bindButton('#btn-health', runAction('health', actions.health));
    const loadRawWml = runEngineAction('load-raw-wml', actions.loadRawWml);
    this.bindButton('#btn-load-context', (event) => {
      this.deps.interruptPendingNavigation?.();
      return loadRawWml(event);
    });
    // Fetch owns a dual Go/Stop state. Its controller action serializes the
    // Go branch, while Stop must remain able to cancel an in-flight request
    // immediately instead of waiting behind that same request in this queue.
    this.bindButton('#btn-fetch-url', runAction('fetch-url', actions.fetchUrl));
    this.bindButton('#btn-reload', runEngineAction('reload', actions.reload));
    this.bindButton('#btn-stop-navigation', runAction('stop-navigation', actions.stopNavigation));
    this.bindButton(
      '#btn-navigation-retry',
      runEngineAction('retry-navigation', actions.retryNavigation)
    );
    this.bindButton(
      '#btn-navigation-change-route',
      runAction('change-navigation-route', actions.changeNavigationRoute)
    );
    this.bindButton(
      '#btn-navigation-details',
      runAction('show-navigation-details', actions.showNavigationDetails)
    );
    this.bindButton(
      '#btn-navigation-return',
      runAction('return-from-navigation-error', actions.returnFromNavigationError)
    );

    const fetchUrlEnter = runAction('fetch-url-enter', async (by, event) => {
      if (event) {
        await actions.fetchUrlEnter(by, event);
      }
    });
    const stopNavigation = runAction('stop-navigation', actions.stopNavigation);
    this.bindEvent(refs.fetchUrlInput, 'keydown', (event) => {
      if (!(event instanceof KeyboardEvent)) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        void fetchUrlEnter(event);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        void stopNavigation(event);
      }
    });

    const changeMode = runEngineAction('change-mode', actions.changeMode);
    this.bindEvent(refs.runModeSelectEl, 'change', (event) => {
      this.deps.interruptPendingNavigation?.();
      void changeMode(event);
    });
    this.bindEvent(
      refs.localExampleSelectEl,
      'change',
      runEngineAction('select-local-example', actions.selectLocalExample)
    );
    this.bindEvent(
      refs.loadLocalBtnEl,
      'click',
      runEngineAction('load-local-example', actions.loadLocalExample)
    );

    this.bindButton('#btn-render', runEngineAction('render', actions.render));
    this.bindKeyButton('#btn-up', 'up');
    this.bindKeyButton('#btn-down', 'down');
    this.bindKeyButton('#btn-enter', 'enter');

    const backBtn = document.querySelector<HTMLButtonElement>('#btn-back');
    if (backBtn) {
      this.backBtnEl = backBtn;
      const back = runEngineAction('navigate-back', actions.navigateBack);
      this.bindEvent(backBtn, 'click', (event) => {
        this.deps.interruptPendingNavigation?.();
        void back(event);
      });
    }

    this.bindButton('#btn-snapshot', runEngineAction('snapshot', actions.snapshot));
    this.bindButton(
      '#btn-clear-intent',
      runEngineAction('clear-external-intent', actions.clearExternalIntent)
    );
    this.bindButton('#btn-export-timeline', runAction('export-timeline', actions.exportTimeline));
    this.bindButton('#btn-clear-timeline', runAction('clear-timeline', actions.clearTimeline));

    const textInput = document.querySelector<HTMLInputElement>('#viewport-text-input');
    this.textInput = textInput;
    if (textInput) {
      this.bindEvent(refs.viewportEl, 'focus', () => this.focusDeckControl());
      this.bindEvent(textInput, 'beforeinput', (event) => {
        if (
          event instanceof InputEvent &&
          event.inputType === 'insertText' &&
          !event.isComposing &&
          event.cancelable &&
          event.data
        ) {
          event.preventDefault();
          void this.deps.insertText(event.data);
        }
      });
      this.bindEvent(textInput, 'compositionend', (event) => {
        textInput.value = '';
        if (event instanceof CompositionEvent && event.data) void this.deps.insertText(event.data);
      });
      this.bindEvent(textInput, 'input', (event) => {
        if (!(event instanceof InputEvent) || event.isComposing) return;
        const value = textInput.value;
        textInput.value = '';
        if (value && event.inputType !== 'insertFromComposition') void this.deps.insertText(value);
      });
    }
    this.bindEvent(window, 'keydown', this.deps.onWindowKeydown);
    this.bound = true;
  }

  unbind(): void {
    while (this.listenerCleanup.length > 0) {
      const dispose = this.listenerCleanup.pop();
      dispose?.();
    }
    this.bound = false;
  }

  // History availability is useful presentation metadata, but WML requires
  // the BACK action path itself to remain user-accessible at all times.
  setBackButtonAvailable(available: boolean): void {
    if (!this.backBtnEl) {
      return;
    }
    this.backBtnEl.disabled = false;
    this.backBtnEl.setAttribute('aria-disabled', 'false');
    this.backBtnEl.dataset.historyAvailable = String(available);
  }

  private bindButton(selector: string, handler: EventListenerOrEventListenerObject): void {
    const button = document.querySelector<HTMLButtonElement>(selector);
    if (!button) {
      return;
    }
    this.bindEvent(button, 'click', handler);
  }

  private bindKeyButton(selector: string, key: EngineKey): void {
    this.bindButton(selector, (event) => {
      // Pointer navigation hands typing back to the deck. Keyboard activation
      // keeps the button focused for continued Tab/Space navigation.
      if (event instanceof MouseEvent && event.detail > 0) {
        this.deps.refs.viewportEl.focus({ preventScroll: true });
      }
      void this.deps.actions.handleKey(key);
    });
  }

  private bindEvent(
    target: EventTarget,
    eventType: string,
    handler: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions
  ): void {
    target.addEventListener(eventType, handler, options);
    this.listenerCleanup.push(() => {
      target.removeEventListener(eventType, handler, options);
    });
  }
}
