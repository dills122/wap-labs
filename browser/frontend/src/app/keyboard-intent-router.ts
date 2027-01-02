import type { BackNavigationMode } from './navigation-state';
import type { EngineKey } from '../../../contracts/engine';
import type { ControlEditDisposition } from './focused-control-edit';
import { currentHostView } from './host-view';
import { resolveKeyboardIntent } from './keyboard';
import type { UserAction } from './strip/strip-state';
import { WAVES_COPY } from './waves-copy';

// M1-08 residual: extracted from BrowserController's window keydown handler.
// Owns keyboard-intent resolution/routing (engine keys, back navigation,
// dev-tools toggle, focused-control-edit interception) and the serialized
// action queue that keeps overlapping user-driven engine mutations from
// interleaving with each other or with a concurrent engine timer tick.
// BrowserController still owns
// what each routed action actually *does* (applyEngineKey,
// navigateBackWithFallback, etc.) -- those are injected as dependencies,
// same constructor-injected pattern as EngineTimerRuntime/
// StartupNetworkProbeController/FocusedControlEditController. Physical
// softkeys, viewport gestures, and engine-affecting shell actions join the
// same queue so none of them can overtake an input-edit IPC.
export interface KeyboardIntentRouterDependencies {
  // Same shape as BrowserController's `withAction`: wraps an action with
  // timeline start/ok/error recording and status-on-error reporting. Each run
  // is a new user action, and everything that comes of it is posted as its
  // answer. Call it when the key's turn comes, and not before: a key that
  // waits would otherwise make the answer to the one before it a late result.
  runAction: (
    actionName: string,
    action: (by: UserAction) => Promise<void>
  ) => (event?: Event) => Promise<void>;
  startAction(): UserAction;
  // Toggles the dev drawer open/closed and returns the resulting open state.
  toggleDeveloperTools(): boolean;
  applyFocusedControlEditKey(by: UserAction, key: string): Promise<ControlEditDisposition>;
  insertFocusedText(by: UserAction, text: string): Promise<ControlEditDisposition>;
  applyEngineKey(by: UserAction, key: EngineKey): Promise<void>;
  navigateBackWithFallback(by: UserAction): Promise<BackNavigationMode>;
  interruptNavigationForBack?(): void;
  waitForEngineTimerIdle(): Promise<void>;
  // Outcomes only. Key echoes go to screen readers through announce().
  setStatus(by: UserAction, message: string): void;
  announce(message: string): void;
  onActionInFlightChange?(inFlight: boolean): void;
}

export class KeyboardIntentRouter {
  private actionInFlight = false;
  private actionsPending = 0;
  private actionQueue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: KeyboardIntentRouterDependencies) {}

  // Polled by EngineTimerRuntime's canTick() so a timer tick never
  // interleaves with an in-flight user-driven engine action.
  isActionInFlight(): boolean {
    return this.actionInFlight;
  }

  whenIdle(): Promise<void> {
    return this.actionQueue;
  }

  // Non-keyboard engine entry points use this same queue so the final draft
  // update from a focused WML control is always observed before a later tap,
  // navigation, render, or deck replacement.
  serializeEngineAction(action: () => Promise<void>): Promise<void> {
    return this.enqueueAction(action);
  }

  readonly handleButtonKey = (key: EngineKey): Promise<void> =>
    this.enqueueAction(
      this.deps.runAction(`handle-key-${key}`, async (by) => {
        this.deps.announce(WAVES_COPY.status.handledKey(key));
        await this.deps.applyEngineKey(by, key);
      })
    );

  readonly handleWindowKeydown = (event: Event): void => {
    if (!(event instanceof KeyboardEvent) || event.isComposing || event.keyCode === 229) {
      return;
    }
    const intent = resolveKeyboardIntent(
      event.key,
      event.ctrlKey,
      event.shiftKey,
      isHostControlTarget(event.target)
    );

    if (intent.type === 'none') {
      if (this.shouldRouteKeyToControlEdit(event)) {
        event.preventDefault();
        this.enqueueAction(async () => {
          await this.deps.runAction('keyboard-control-edit', async (by) => {
            const handled = await this.deps.applyFocusedControlEditKey(by, event.key);
            if (handled !== 'unhandled') {
              this.announceEdit(handled, event.key);
            }
          })();
        });
      }
      return;
    }
    event.preventDefault();

    if (intent.type === 'toggle-dev-tools') {
      const open = this.deps.toggleDeveloperTools();
      this.deps.setStatus(
        this.deps.startAction(),
        open ? WAVES_COPY.status.developerToolsOpened : WAVES_COPY.status.developerToolsHidden
      );
      return;
    }

    if (intent.type === 'engine-key') {
      this.enqueueAction(async () => {
        await this.deps.runAction(`keyboard-${intent.key}`, async (by) => {
          if (this.shouldRouteKeyToControlEdit(event)) {
            const disposition = await this.deps.applyFocusedControlEditKey(by, event.key);
            if (disposition === 'handled-stop') {
              this.deps.announce(WAVES_COPY.status.keyboard(intent.key));
              return;
            }
            if (disposition === 'handled' && intent.key !== 'enter') {
              this.deps.announce(WAVES_COPY.status.keyboard(intent.key));
              return;
            }
          }
          this.deps.announce(WAVES_COPY.status.keyboard(intent.key));
          await this.deps.applyEngineKey(by, intent.key);
        })();
      });
      return;
    }

    if (intent.type === 'navigate-back') {
      this.deps.interruptNavigationForBack?.();
      this.enqueueAction(async () => {
        await this.deps.runAction('keyboard-backspace', async (by) => {
          if (this.shouldRouteKeyToControlEdit(event)) {
            const handled = await this.deps.applyFocusedControlEditKey(by, event.key);
            if (handled !== 'unhandled') {
              this.announceEdit(handled, event.key);
              return;
            }
          }
          const mode = await this.deps.navigateBackWithFallback(by);
          if (mode === 'engine') {
            this.deps.setStatus(by, WAVES_COPY.status.keyboardBackEngine);
          } else if (mode === 'host') {
            this.deps.setStatus(by, WAVES_COPY.status.keyboardBackBrowser);
          } else if (mode === 'none') {
            this.deps.setStatus(by, WAVES_COPY.status.keyboardBackNone);
          }
        })();
      });
    }
  };

  readonly insertText = (text: string): Promise<void> =>
    this.enqueueAction(
      this.deps.runAction('keyboard-control-edit', async (by) => {
        const disposition = await this.deps.insertFocusedText(by, text);
        if (disposition !== 'unhandled') this.announceEdit(disposition, text);
      })
    );

  private announceEdit(disposition: ControlEditDisposition, key: string): void {
    this.deps.announce(
      disposition === 'handled-private'
        ? WAVES_COPY.status.privateInputEdit
        : WAVES_COPY.status.keyboard(key)
    );
  }

  private enqueueAction(action: () => Promise<void>): Promise<void> {
    // Flip the in-flight flag synchronously, before any await, so
    // isActionInFlight() (polled by the timer runtime's canTick()) can never
    // observe a false "not busy" reading between an input event and the
    // queued action actually starting. A pending counter (rather than a
    // plain boolean) is used so overlapping queued actions don't clear the
    // flag early while a later action is still waiting its turn.
    this.actionsPending += 1;
    if (!this.actionInFlight) {
      this.actionInFlight = true;
      this.deps.onActionInFlightChange?.(true);
    }
    const completion = this.actionQueue.then(async () => {
      try {
        // canTick() prevents a new timer from starting after the pending flag
        // above is set. This reciprocal wait covers the opposite ordering: a
        // user action arriving after a timer IPC has already begun.
        await this.deps.waitForEngineTimerIdle();
        await action();
      } finally {
        this.actionsPending = Math.max(0, this.actionsPending - 1);
        const nextActionInFlight = this.actionsPending > 0;
        if (this.actionInFlight !== nextActionInFlight) {
          this.actionInFlight = nextActionInFlight;
          this.deps.onActionInFlightChange?.(nextActionInFlight);
        }
      }
    });
    this.actionQueue = completion.catch(() => {
      // The action's own finally above already accounted for the pending
      // count; this catch exists only to keep the queue promise resolved
      // so subsequent actions can still run after a rejection.
    });
    return completion;
  }

  private shouldRouteKeyToControlEdit(event: KeyboardEvent): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    if (isHostControlTarget(event.target)) {
      return false;
    }
    if (
      event.key === 'Enter' ||
      event.key === 'Escape' ||
      event.key === 'Backspace' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      return true;
    }
    return [...event.key].length === 1;
  }
}

const isHostControlTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element) || target.id === 'viewport-text-input') {
    return false;
  }
  // A panel can focus its section directly or leave focus on the body.
  // Check the original target even when Escape has already closed the panel.
  if (target === target.ownerDocument.body) {
    // Clicking the error text can blur Retry without returning to the deck.
    const doc = target.ownerDocument;
    return (
      currentHostView(doc) !== 'viewport' ||
      doc.getElementById('navigation-recovery')?.hidden === false
    );
  }
  return Boolean(
    target.closest(
      'button, input, select, textarea, summary, a[href], [contenteditable="true"], .application-surface, #welcome-help-panel, .utility-rail'
    )
  );
};
