import { describe, expect, it, vi } from 'vitest';
import type {
  ApplicationStateLoadResult,
  SafeSessionV1
} from '../../../contracts/application-state';
import { networkHistoryEntryIsSafeForRecovery } from './browser-controller';
import { bindFocusKeeper } from './host-view';
import {
  MemoryApplicationStateStore,
  defaultApplicationStateV1,
  type ApplicationStateStore
} from './application-state-store';
import {
  RECOVERY_OFFER_DEADLINE_MS,
  SessionRecoveryController
} from './session-recovery-controller';
import { sessionRecoveryTemplate } from './shell/session-recovery-template';
import { clearStripMessage, postStripMessage, type StripMessage } from './strip/strip-state';
import { WAVES_COPY } from './waves-copy';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const setup = (): void => {
  document.body.innerHTML = `<main id="shell">Ready</main>${sessionRecoveryTemplate()}`;
};

// The number of the user action that a message answers.
const ACTION = 3;

const crashedState = (session: SafeSessionV1) => {
  const state = defaultApplicationStateV1();
  state.safeSession = { recoveryPending: true, session };
  return state;
};

describe('safe session and crash recovery', () => {
  it('leaves the shell painted while persistence is still loading', async () => {
    setup();
    const pending = deferred<ApplicationStateLoadResult>();
    const fallback = new MemoryApplicationStateStore();
    const store: ApplicationStateStore = {
      load: () => pending.promise,
      save: (state) => fallback.save(state),
      update: (project) => fallback.update(project),
      reset: () => fallback.reset(),
      clear: (component) => fallback.clear(component)
    };
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 0,
      now: () => 25,
      restoreSession: vi.fn(),
      notify: vi.fn(),
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });

    const preparation = controller.prepare();

    expect(document.querySelector('#shell')?.textContent).toBe('Ready');
    expect(document.querySelector<HTMLElement>('#session-recovery')?.hidden).toBe(true);
    pending.resolve({
      state: defaultApplicationStateV1(),
      status: 'defaulted-absent',
      writeAllowed: true,
      removedMonitorWindowState: false
    });
    await preparation;
  });

  it('offers a crashed network GET before the two-second deadline and never fetches automatically', async () => {
    setup();
    const session: SafeSessionV1 = {
      kind: 'network-get',
      url: 'https://example.test/deck.wml#card'
    };
    const restoreSession = vi.fn(async () => undefined);
    const notify = vi.fn();
    const announce = vi.fn();
    const store = new MemoryApplicationStateStore({ initialState: crashedState(session) });
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 100,
      now: () => 100 + RECOVERY_OFFER_DEADLINE_MS - 1,
      restoreSession,
      notify,
      announce,
      runCommand: (_source, run) => run(ACTION)
    });

    await controller.prepare();

    const panel = document.querySelector<HTMLElement>('#session-recovery');
    expect(panel?.hidden).toBe(false);
    expect(panel?.dataset.offerWithinDeadline).toBe('true');
    expect(panel?.dataset.recoveryReason).toBe('crash');
    expect(restoreSession).not.toHaveBeenCalled();
    // The banner shows the offer, so it is not a status message as well.
    expect(announce).toHaveBeenCalledExactlyOnceWith(WAVES_COPY.recovery.crashNetwork);
    expect(notify).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>('#btn-session-recovery-restore')?.click();
    await vi.waitFor(() => expect(restoreSession).toHaveBeenCalledWith(ACTION, session));
    await controller.settled();
    expect(store.snapshot()?.safeSession).toEqual({ recoveryPending: true, session });
  });

  it('restores crashed local content automatically after the engine is ready', async () => {
    setup();
    const session: SafeSessionV1 = {
      kind: 'local-example',
      exampleId: 'yourFirstDeck',
      fragment: '#next'
    };
    const restoreSession = vi.fn(async () => undefined);
    const notify = vi.fn();
    const store = new MemoryApplicationStateStore({ initialState: crashedState(session) });
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 0,
      now: () => 50,
      restoreSession,
      notify,
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });

    await controller.prepare();
    expect(restoreSession).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>('#session-recovery')?.dataset.recoveryState).toBe(
      'restoring'
    );

    await controller.activate();

    // Nobody asked for it, so its messages are events.
    expect(restoreSession).toHaveBeenCalledWith('event', session);
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      'event',
      WAVES_COPY.recovery.restored,
      'routine',
      'recovery'
    );
    expect(document.querySelector<HTMLElement>('#session-recovery')?.hidden).toBe(true);
  });

  it('removes recovery data after an unsafe committed request', async () => {
    setup();
    const store = new MemoryApplicationStateStore({
      initialState: crashedState({ kind: 'network-get', url: 'https://example.test/old.wml' })
    });
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 0,
      restoreSession: vi.fn(),
      notify: vi.fn(),
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });

    await controller.prepare();
    await controller.commitUnsafeSession();
    document.querySelector<HTMLButtonElement>('#btn-session-recovery-dismiss')?.click();
    await vi.waitFor(() =>
      expect(store.snapshot()?.safeSession).toEqual({ recoveryPending: false })
    );

    expect(store.snapshot()?.safeSession.session).toBeUndefined();
  });

  it.each([
    ['defaulted-corrupt', WAVES_COPY.recovery.stateReset],
    ['defaulted-read-failed', WAVES_COPY.recovery.stateReset],
    ['defaulted-future-version', WAVES_COPY.recovery.futureState]
  ] as const)('warns when the saved state was %s', async (status, message) => {
    setup();
    const store = new MemoryApplicationStateStore();
    vi.spyOn(store, 'load').mockResolvedValue({
      state: defaultApplicationStateV1(),
      status,
      writeAllowed: false,
      removedMonitorWindowState: false
    });
    const notify = vi.fn();
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 0,
      restoreSession: vi.fn(),
      notify,
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.prepare();
    expect(notify).toHaveBeenCalledExactlyOnceWith('event', message, 'notice');
  });

  it.each([
    ['gives the focus back to Reopen', () => undefined, 'btn-session-recovery-restore'],
    [
      'leaves the focus to a user who has gone on in the deck',
      () =>
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'x', bubbles: true })
        ),
      'viewport'
    ]
  ])('a restore that fails %s', async (_name, meanwhile, expected) => {
    setup();
    document.body.insertAdjacentHTML('beforeend', '<div id="viewport" tabindex="0"></div>');
    const release = bindFocusKeeper(document);
    let fail = (): void => undefined;
    const controller = new SessionRecoveryController({
      store: new MemoryApplicationStateStore({
        initialState: crashedState({ kind: 'network-get', url: 'https://example.test/home.wml' })
      }),
      shellAppearedAt: 0,
      restoreSession: () =>
        new Promise((_resolve, reject) => (fail = () => reject(new Error('offline')))),
      notify: vi.fn(),
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.prepare();
    const button = document.querySelector<HTMLButtonElement>('#btn-session-recovery-restore')!;
    button.focus();
    button.click();
    expect(document.activeElement?.id).toBe('viewport');
    meanwhile();
    fail();
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(document.activeElement?.id).toBe(expected);
    controller.dispose();
    release();
  });

  // In WebKit the focus goes back to where it was when the pointer clicks a button.
  it('Not Now takes the focus from Reopen when a slow save has ended', async () => {
    setup();
    document.body.insertAdjacentHTML('beforeend', '<div id="viewport" tabindex="0"></div>');
    const memory = new MemoryApplicationStateStore({
      initialState: crashedState({ kind: 'network-get', url: 'https://example.test/home.wml' })
    });
    const written = deferred<void>();
    const controller = new SessionRecoveryController({
      store: {
        load: () => memory.load(),
        save: (state) => memory.save(state),
        update: async (project) => {
          await written.promise;
          return memory.update(project);
        },
        reset: () => memory.reset(),
        clear: (component) => memory.clear(component)
      },
      shellAppearedAt: 0,
      restoreSession: vi.fn(),
      notify: vi.fn(),
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.prepare();
    await controller.commitUnsafeSession();
    document.querySelector<HTMLButtonElement>('#btn-session-recovery-restore')!.focus();
    document.querySelector<HTMLButtonElement>('#btn-session-recovery-dismiss')!.click();
    expect(document.activeElement?.id).toBe('btn-session-recovery-restore');
    written.resolve();
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLElement>('#session-recovery')?.hidden).toBe(true)
    );
    expect(document.activeElement?.id).toBe('viewport');
    controller.dispose();
  });

  it('reports a recovery that failed as an error', async () => {
    setup();
    const notify = vi.fn();
    const controller = new SessionRecoveryController({
      store: new MemoryApplicationStateStore({
        initialState: crashedState({ kind: 'network-get', url: 'https://example.test/old.wml' })
      }),
      shellAppearedAt: 0,
      restoreSession: vi.fn().mockRejectedValue(new Error('offline')),
      notify,
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.prepare();
    document.querySelector<HTMLButtonElement>('#btn-session-recovery-restore')?.click();
    await vi.waitFor(() =>
      expect(notify).toHaveBeenCalledExactlyOnceWith(
        ACTION,
        WAVES_COPY.recovery.failed,
        'error',
        'recovery'
      )
    );
  });

  it.each([
    ['restore', WAVES_COPY.recovery.restored],
    ['dismiss', WAVES_COPY.recovery.dismissed]
  ])('%s after a failed recovery replaces the failure', async (button, answer) => {
    setup();
    let shown: StripMessage | null = null;
    let latestAction = 0;
    const controller = new SessionRecoveryController({
      store: new MemoryApplicationStateStore({
        initialState: crashedState({ kind: 'network-get', url: 'https://example.test/old.wml' })
      }),
      shellAppearedAt: 0,
      restoreSession: vi.fn().mockRejectedValueOnce(new Error('offline')),
      notify: (cause, text, level = 'routine', source) => {
        const state = { message: shown, lastAnswered: 0 };
        shown = postStripMessage(state, { text, level, source, cause }).message;
      },
      announce: vi.fn(),
      runCommand: (source, run) => {
        shown = clearStripMessage(shown, source);
        return run((latestAction += 1));
      }
    });
    await controller.prepare();
    const click = (name: string) =>
      document.querySelector<HTMLButtonElement>(`#btn-session-recovery-${name}`)?.click();
    click('restore');
    await vi.waitFor(() =>
      expect(shown).toMatchObject({ text: WAVES_COPY.recovery.failed, level: 'error' })
    );
    click(button);
    await vi.waitFor(() =>
      expect(shown).toEqual({ text: answer, level: 'routine', source: 'recovery', cause: 2 })
    );
  });

  it('classifies POST context and credential headers as non-replayable', () => {
    expect(
      networkHistoryEntryIsSafeForRecovery({
        url: 'https://example.test/deck.wml',
        method: 'POST',
        requestPolicy: {
          postContext: { contentType: 'application/x-www-form-urlencoded', payload: 'pin=1234' }
        }
      })
    ).toBe(false);
    expect(
      networkHistoryEntryIsSafeForRecovery({
        url: 'https://example.test/deck.wml',
        method: 'GET',
        headers: { Authorization: 'Basic canary' }
      })
    ).toBe(false);
    expect(
      networkHistoryEntryIsSafeForRecovery({
        url: 'https://example.test/deck.wml',
        method: 'GET',
        headers: { Accept: 'text/vnd.wap.wml' }
      })
    ).toBe(true);
  });

  it('keeps the prior committed artifact when persistence fails', async () => {
    setup();
    const initial = crashedState({ kind: 'network-get', url: 'https://example.test/old.wml' });
    const store = new MemoryApplicationStateStore({ initialState: initial, failWrites: true });
    const controller = new SessionRecoveryController({
      store,
      shellAppearedAt: 0,
      restoreSession: vi.fn(),
      notify: vi.fn(),
      announce: vi.fn(),
      runCommand: (_source, run) => run(ACTION)
    });

    await controller.prepare();
    await controller.commitUnsafeSession();
    document.querySelector<HTMLButtonElement>('#btn-session-recovery-dismiss')?.click();
    await controller.settled();

    expect(store.snapshot()).toEqual(initial);
  });
});
