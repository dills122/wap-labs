import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  KeyboardIntentRouter,
  type KeyboardIntentRouterDependencies
} from './keyboard-intent-router';
import { WAVES_COPY } from './waves-copy';

// Each key is an action of its own, and these number them as the presenter does.
let actions = 0;
beforeEach(() => {
  actions = 0;
});

const flushAsyncWork = async (turns = 4): Promise<void> => {
  for (let index = 0; index < turns; index += 1) {
    await Promise.resolve();
  }
};

const createDeps = (
  overrides: Partial<KeyboardIntentRouterDependencies> = {}
): KeyboardIntentRouterDependencies & {
  toggleDeveloperTools: ReturnType<typeof vi.fn>;
  applyFocusedControlEditKey: ReturnType<typeof vi.fn>;
  applyEngineKey: ReturnType<typeof vi.fn>;
  navigateBackWithFallback: ReturnType<typeof vi.fn>;
  setStatus: ReturnType<typeof vi.fn>;
  announce: ReturnType<typeof vi.fn>;
  onActionInFlightChange: ReturnType<typeof vi.fn>;
} => {
  const toggleDeveloperTools = vi.fn(overrides.toggleDeveloperTools ?? (() => true));
  const applyFocusedControlEditKey = vi.fn(
    overrides.applyFocusedControlEditKey ?? (async () => 'unhandled' as const)
  );
  const applyEngineKey = vi.fn(overrides.applyEngineKey ?? (async () => undefined));
  const navigateBackWithFallback = vi.fn(
    overrides.navigateBackWithFallback ?? (async () => 'engine' as const)
  );
  const setStatus = vi.fn(overrides.setStatus ?? (() => undefined));
  const announce = vi.fn(overrides.announce ?? (() => undefined));
  const onActionInFlightChange = vi.fn(overrides.onActionInFlightChange ?? (() => undefined));

  const base: KeyboardIntentRouterDependencies = {
    // Mirrors BrowserController's real `withAction`: run the action directly,
    // ignoring the action name (timeline recording is irrelevant here).
    insertFocusedText: async () => 'unhandled',
    runAction: (_actionName, action) => () => action((actions += 1)),
    startAction: () => (actions += 1),
    toggleDeveloperTools,
    applyFocusedControlEditKey,
    applyEngineKey,
    navigateBackWithFallback,
    waitForEngineTimerIdle: async () => undefined,
    setStatus,
    announce,
    onActionInFlightChange
  };

  return Object.assign(base, overrides, {
    toggleDeveloperTools,
    applyFocusedControlEditKey,
    applyEngineKey,
    navigateBackWithFallback,
    setStatus,
    announce,
    onActionInFlightChange
  });
};

describe('KeyboardIntentRouter', () => {
  it('announces a private composition commit without its contents', async () => {
    const deps = createDeps({ insertFocusedText: async () => 'handled-private' });
    await new KeyboardIntentRouter(deps).insertText('é😀');
    expect(deps.announce.mock.calls).toEqual([['Editing private input.']]);
    expect(deps.setStatus).not.toHaveBeenCalled();
  });

  it('announces the same neutral message for each private edit, including Backspace', async () => {
    const deps = createDeps({ applyFocusedControlEditKey: async () => 'handled-private' });
    const router = new KeyboardIntentRouter(deps);
    const keys = ['8', '😀', 'Backspace'];
    for (const key of keys) router.handleWindowKeydown(new KeyboardEvent('keydown', { key }));
    await router.whenIdle();

    expect(deps.announce.mock.calls.length === keys.length).toBe(true);
    expect(deps.announce.mock.calls.every(([value]) => value === 'Editing private input.')).toBe(
      true
    );
    expect(deps.setStatus).not.toHaveBeenCalled();
    expect(deps.navigateBackWithFallback).not.toHaveBeenCalled();
  });

  it('announces key echoes and posts only outcomes as status', async () => {
    const deps = createDeps({ navigateBackWithFallback: async () => 'none' as const });
    const router = new KeyboardIntentRouter(deps);
    await router.handleButtonKey('down');
    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true }));
    await router.whenIdle();
    expect(deps.announce.mock.calls).toEqual([['Handset key: down'], ['Keyboard: up']]);
    expect(deps.setStatus.mock.calls).toEqual([[3, WAVES_COPY.status.keyboardBackNone]]);
  });

  it('publishes busy and idle around the complete serialized action queue', async () => {
    let releaseAction!: () => void;
    const heldAction = new Promise<void>((resolve) => {
      releaseAction = resolve;
    });
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    const first = router.serializeEngineAction(async () => heldAction);
    const second = router.serializeEngineAction(async () => undefined);

    expect(deps.onActionInFlightChange).toHaveBeenCalledTimes(1);
    expect(deps.onActionInFlightChange).toHaveBeenLastCalledWith(true);

    releaseAction();
    await Promise.all([first, second]);

    expect(deps.onActionInFlightChange.mock.calls).toEqual([[true], [false]]);
  });

  it('leaves application shortcuts to the shared command registry', () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(
      new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, shiftKey: true })
    );

    expect(deps.toggleDeveloperTools).not.toHaveBeenCalled();
    expect(deps.setStatus).not.toHaveBeenCalled();
    expect(router.isActionInFlight()).toBe(false);
  });

  it('preserves native Enter activation for browser-owned controls', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);
    const summary = document.createElement('summary');
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    Object.defineProperty(event, 'target', { value: summary });

    router.handleWindowKeydown(event);
    await router.whenIdle();

    expect(event.defaultPrevented).toBe(false);
    expect(deps.applyEngineKey).not.toHaveBeenCalled();
    expect(deps.applyFocusedControlEditKey).not.toHaveBeenCalled();
  });

  it('leaves navigation and text editing alone when a host view owns the keyboard', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);
    const doc = document.implementation.createHTMLDocument();
    const panel = doc.createElement('section');
    panel.id = 'welcome-help-panel';
    doc.body.append(panel);
    for (const key of ['Enter', 'ArrowDown', 'Backspace', 'a']) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      doc.body.dispatchEvent(event);
      router.handleWindowKeydown(event);
      expect(event.defaultPrevented).toBe(false);
    }
    // Escape may already have closed the view by the time the window sees it.
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    panel.dispatchEvent(escape);
    panel.hidden = true;
    escape.preventDefault();
    router.handleWindowKeydown(escape);
    await router.whenIdle();
    expect(deps.applyEngineKey).not.toHaveBeenCalled();
    expect(deps.applyFocusedControlEditKey).not.toHaveBeenCalled();
    expect(deps.navigateBackWithFallback).not.toHaveBeenCalled();
  });

  it('ignores keys on the body while recovery is visible, then resumes deck input', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);
    const doc = document.implementation.createHTMLDocument();
    const recovery = doc.createElement('div');
    recovery.id = 'navigation-recovery';
    doc.body.append(recovery);
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      doc.body.dispatchEvent(event);
      router.handleWindowKeydown(event);
    };
    for (const key of ['k', 'Enter', 'Backspace', 'ArrowDown']) press(key);
    await router.whenIdle();
    expect(deps.applyFocusedControlEditKey).not.toHaveBeenCalled();
    expect(deps.applyEngineKey).not.toHaveBeenCalled();
    expect(deps.navigateBackWithFallback).not.toHaveBeenCalled();

    recovery.hidden = true;
    press('z');
    await router.whenIdle();
    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'z');
  });

  it('routes an engine-key intent through applyEngineKey and announces it', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));

    // The in-flight flag must flip synchronously, before the queued action
    // has had a chance to run -- this is what lets EngineTimerRuntime's
    // canTick() reliably avoid interleaving with a keyboard action.
    expect(router.isActionInFlight()).toBe(true);
    expect(deps.applyEngineKey).not.toHaveBeenCalled();

    await router.whenIdle();

    expect(deps.applyEngineKey).toHaveBeenCalledWith(1, 'up');
    expect(deps.announce).toHaveBeenCalledTimes(1);
    expect(deps.announce.mock.invocationCallOrder[0]).toBeLessThan(
      deps.applyEngineKey.mock.invocationCallOrder[0]
    );
    expect(router.isActionInFlight()).toBe(false);
  });

  it('lets the engine commit an active input and resolve accept on Enter', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    await flushAsyncWork();

    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'Enter');
    expect(deps.applyEngineKey).toHaveBeenCalledWith(1, 'enter');
  });

  it('does not fall through to the engine when focused select editing handles Enter', async () => {
    const deps = createDeps({
      applyFocusedControlEditKey: vi.fn(async () => 'handled-stop' as const)
    });
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    await router.whenIdle();

    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'Enter');
    expect(deps.applyEngineKey).not.toHaveBeenCalled();
  });

  it('does not fall through to the engine when input editing handles a navigation key', async () => {
    const deps = createDeps({
      applyFocusedControlEditKey: vi.fn(async () => 'handled' as const)
    });
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await router.whenIdle();

    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'ArrowDown');
    expect(deps.applyEngineKey).not.toHaveBeenCalled();
  });

  it('waits for an active engine timer before applying a physical softkey', async () => {
    let releaseTimer: (() => void) | undefined;
    const timerIdle = new Promise<void>((resolve) => {
      releaseTimer = resolve;
    });
    const deps = createDeps({
      waitForEngineTimerIdle: vi.fn(async () => timerIdle)
    });
    const router = new KeyboardIntentRouter(deps);

    const pressing = router.handleButtonKey('enter');
    await flushAsyncWork();

    expect(router.isActionInFlight()).toBe(true);
    expect(deps.applyEngineKey).not.toHaveBeenCalled();

    releaseTimer?.();
    await pressing;

    expect(deps.applyEngineKey).toHaveBeenCalledWith(1, 'enter');
    expect(router.isActionInFlight()).toBe(false);
  });

  it('applies physical softkeys in FIFO order', async () => {
    let releaseFirst: (() => void) | undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const observed: string[] = [];
    const deps = createDeps({
      applyEngineKey: vi.fn(async (_by, key) => {
        observed.push(`start:${key}`);
        if (key === 'up') {
          await firstGate;
        }
        observed.push(`end:${key}`);
      })
    });
    const router = new KeyboardIntentRouter(deps);

    const up = router.handleButtonKey('up');
    const down = router.handleButtonKey('down');
    const enter = router.handleButtonKey('enter');
    await vi.waitFor(() => {
      expect(observed).toEqual(['start:up']);
    });

    releaseFirst?.();
    await Promise.all([up, down, enter]);

    expect(observed).toEqual([
      'start:up',
      'end:up',
      'start:down',
      'end:down',
      'start:enter',
      'end:enter'
    ]);
  });

  it('keeps whenIdle pending until every already-queued engine action completes', async () => {
    let releaseFirst: (() => void) | undefined;
    let releaseSecond: (() => void) | undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    const router = new KeyboardIntentRouter(createDeps());
    const first = vi.fn(async () => firstGate);
    const second = vi.fn(async () => secondGate);

    void router.serializeEngineAction(first);
    void router.serializeEngineAction(second);
    let idleResolved = false;
    const idle = router.whenIdle().then(() => {
      idleResolved = true;
    });
    await vi.waitFor(() => {
      expect(first).toHaveBeenCalledOnce();
    });
    expect(second).not.toHaveBeenCalled();
    expect(idleResolved).toBe(false);

    releaseFirst?.();
    await vi.waitFor(() => {
      expect(second).toHaveBeenCalledOnce();
    });
    expect(idleResolved).toBe(false);

    releaseSecond?.();
    await idle;
    expect(idleResolved).toBe(true);
    expect(router.isActionInFlight()).toBe(false);
  });

  it('routes Backspace through navigateBackWithFallback and words status by outcome', async () => {
    const deps = createDeps({
      navigateBackWithFallback: vi.fn(async () => 'host' as const)
    });
    const router = new KeyboardIntentRouter(deps);

    // A held modifier is what makes shouldRouteKeyToControlEdit bail out
    // before the focused-control-edit interception, so this exercises the
    // navigateBackWithFallback call directly (a plain, unmodified Backspace
    // is intercepted by the control-edit check first -- see the next test).
    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true }));
    await flushAsyncWork();

    expect(deps.navigateBackWithFallback).toHaveBeenCalledTimes(1);
    expect(deps.setStatus).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['engine', 'Back to the previous card.'],
    ['host', 'Back to the previous page.'],
    ['none', 'Nothing to go back to.']
  ] as const)('reports the %s Back outcome', async (outcome, expectedStatus) => {
    const deps = createDeps({
      navigateBackWithFallback: vi.fn(async () => outcome)
    });
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true }));
    await router.whenIdle();

    expect(deps.setStatus).toHaveBeenLastCalledWith(1, expectedStatus);
  });

  it('retains back navigation when the focused WML target is not an input', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace' }));
    await flushAsyncWork();

    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'Backspace');
    expect(deps.navigateBackWithFallback).toHaveBeenCalledTimes(1);
  });

  it('does not navigate back when focused input editing handles Backspace', async () => {
    const deps = createDeps();
    deps.applyFocusedControlEditKey.mockResolvedValue('handled');
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'Backspace' }));
    await flushAsyncWork();

    expect(deps.applyFocusedControlEditKey).toHaveBeenCalledWith(1, 'Backspace');
    expect(deps.navigateBackWithFallback).not.toHaveBeenCalled();
  });

  it('serializes overlapping keydowns so a later action waits for an earlier one', async () => {
    let resolveGate: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      resolveGate = resolve;
    });
    const applyEngineKey = vi.fn(async (_by: number, key: 'up' | 'down' | 'enter') => {
      if (key === 'up') {
        await gate;
      }
    });
    const deps = createDeps({ applyEngineKey });
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    router.handleWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await flushAsyncWork();

    // The second action must not have run yet -- the first is still pending
    // on the gate.
    expect(deps.applyEngineKey).toHaveBeenCalledTimes(1);
    expect(deps.applyEngineKey).toHaveBeenCalledWith(1, 'up');
    expect(router.isActionInFlight()).toBe(true);

    resolveGate?.();
    await flushAsyncWork(20);

    expect(deps.applyEngineKey).toHaveBeenCalledTimes(2);
    expect(deps.applyEngineKey).toHaveBeenLastCalledWith(2, 'down');
    expect(router.isActionInFlight()).toBe(false);
  });

  it('keeps the shared engine-action queue usable after an action rejects', async () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);
    const laterAction = vi.fn(async () => undefined);

    await expect(
      router.serializeEngineAction(async () => {
        throw new Error('draft update failed');
      })
    ).rejects.toThrow('draft update failed');
    await router.serializeEngineAction(laterAction);

    expect(laterAction).toHaveBeenCalledTimes(1);
    expect(router.isActionInFlight()).toBe(false);
  });

  it('runs an already-queued action after the preceding action rejects', async () => {
    const router = new KeyboardIntentRouter(createDeps());
    const failure = router.serializeEngineAction(async () => {
      throw new Error('first action failed');
    });
    const laterAction = vi.fn(async () => undefined);
    const later = router.serializeEngineAction(laterAction);

    await expect(failure).rejects.toThrow('first action failed');
    await later;

    expect(laterAction).toHaveBeenCalledOnce();
    expect(router.isActionInFlight()).toBe(false);
  });

  it('keeps the pending flag set while a later action waits after an earlier failure', async () => {
    let releaseLater: (() => void) | undefined;
    const laterGate = new Promise<void>((resolve) => {
      releaseLater = resolve;
    });
    const router = new KeyboardIntentRouter(createDeps());
    const failure = router.serializeEngineAction(async () => {
      throw new Error('first action failed');
    });
    const later = router.serializeEngineAction(async () => laterGate);

    await expect(failure).rejects.toThrow('first action failed');
    await flushAsyncWork();
    expect(router.isActionInFlight()).toBe(true);

    releaseLater?.();
    await later;
    expect(router.isActionInFlight()).toBe(false);
  });

  it('ignores non-KeyboardEvent input', () => {
    const deps = createDeps();
    const router = new KeyboardIntentRouter(deps);

    router.handleWindowKeydown(new Event('keydown'));

    expect(deps.applyEngineKey).not.toHaveBeenCalled();
    expect(deps.toggleDeveloperTools).not.toHaveBeenCalled();
  });
});
