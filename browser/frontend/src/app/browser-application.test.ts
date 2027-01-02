import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configureApplicationStateStore,
  getApplicationStateStore,
  MemoryApplicationStateStore
} from './application-state-store';
import {
  composeBrowserApplication,
  disposeBrowserApplication,
  initializeBrowserApplication,
  isWmlCommandEditingContext,
  reportCaptureOutcome,
  type BrowserApplication
} from './browser-application';
import { createHostClientMock } from './navigation-state.test-helpers';
import * as timelineFileSave from './timeline-file-save';
import { WAVES_COPY } from './waves-copy';

const STATE_EVENT = 'waves://developer-tools/state';
// Stands in for the desktop app's event channel, under Tauri's own event module. Returns a way to send
// the app an event, as the Tools window does.
const stubDesktopEvents = (emit: (event: string) => Promise<void>) => {
  const callbacks: ((event: unknown) => void)[] = [];
  const listeners = new Map<string, number>();
  vi.stubGlobal('__TAURI_EVENT_PLUGIN_INTERNALS__', { unregisterListener: () => undefined });
  vi.stubGlobal('__TAURI_INTERNALS__', {
    transformCallback: (callback: (event: unknown) => void) => callbacks.push(callback) - 1,
    invoke: async (command: string, args: { event: string; handler: number }) => {
      // The Tools window exists, so that opening it only shows it.
      if (command === 'plugin:window|get_all_windows') return ['developer-tools'];
      if (command === 'plugin:webview|get_all_webviews') {
        return [{ windowLabel: 'developer-tools', label: 'developer-tools' }];
      }
      if (command === 'plugin:event|listen') listeners.set(args.event, args.handler);
      if (command === 'plugin:event|emit_to') await emit(args.event);
    }
  });
  return {
    listening: (event: string) => listeners.has(event),
    send: (event: string) => callbacks[listeners.get(event) ?? -1]?.({ event, payload: {} })
  };
};

const deferred = () => {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

describe('browser application command lifecycle', () => {
  it('protects active WML input and select editing without disabling ordinary viewport shortcuts', () => {
    expect(isWmlCommandEditingContext(null)).toBe(false);
    expect(isWmlCommandEditingContext({})).toBe(false);
    expect(isWmlCommandEditingContext({ focusedInputEditName: 'pin' })).toBe(true);
    expect(isWmlCommandEditingContext({ focusedSelectEditName: 'region' })).toBe(true);
  });

  it('accepts null edit names from Tauri without swallowing shortcuts on ordinary cards', () => {
    const idle = { focusedInputEditName: null, focusedSelectEditName: null };
    expect(isWmlCommandEditingContext(idle)).toBe(false);
    expect(isWmlCommandEditingContext({ ...idle, focusedInputEditName: 'alias' })).toBe(true);
    expect(isWmlCommandEditingContext({ ...idle, focusedSelectEditName: 'layout' })).toBe(true);
  });

  it('binds commands while asynchronous controller initialization is in progress', async () => {
    const initialization = deferred();
    const controller = {
      init: vi.fn(() => initialization.promise)
    };
    const commandBridge = {
      bind: vi.fn(async () => undefined),
      dispose: vi.fn()
    };
    const application = { controller, commandBridge } as unknown as BrowserApplication;

    const result = initializeBrowserApplication(application);
    await Promise.resolve();

    expect(controller.init).toHaveBeenCalledTimes(1);
    expect(commandBridge.bind).toHaveBeenCalledTimes(1);
    initialization.resolve();
    await result;
  });

  it('disposes the command bridge when initialization fails', async () => {
    const failure = new Error('initialization failed');
    const controller = {
      init: vi.fn(async () => {
        throw failure;
      })
    };
    const commandBridge = {
      bind: vi.fn(async () => undefined),
      dispose: vi.fn()
    };
    const application = { controller, commandBridge } as unknown as BrowserApplication;

    await expect(initializeBrowserApplication(application)).rejects.toThrow(failure);
    expect(commandBridge.dispose).toHaveBeenCalledTimes(1);
  });
});

describe('messages from outside the controller', () => {
  const store = getApplicationStateStore();
  let application: BrowserApplication;
  const compose = () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = Object.assign(createHostClientMock(), { engineSetViewportCols: async () => {} });
    application = composeBrowserApplication(host as never, { runMode: 'local' });
    return application.presenter;
  };
  afterEach(() => {
    disposeBrowserApplication(application);
    configureApplicationStateStore(store);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('still warns that the saved state was unreadable once the first deck has loaded', async () => {
    // Review Focus 1
    configureApplicationStateStore(new MemoryApplicationStateStore({ failReads: true }));
    const presenter = compose();
    await initializeBrowserApplication(application);
    expect(presenter.getSnapshot()?.activeCardId).toBe('home');
    expect(presenter.getStrip()).toEqual({
      word: 'loaded',
      text: WAVES_COPY.recovery.stateReset,
      level: 'notice'
    });
  });

  it('reports the outcome of a capture, and a success replaces a failure', () => {
    const presenter = compose();
    const { captureSaved, captureCancelled, captureFailed } = WAVES_COPY.status;
    for (const [outcome, text, level] of [
      ['saved', captureSaved, 'routine'],
      ['failed', captureFailed, 'error'],
      ['cancelled', captureCancelled, 'routine'],
      ['failed', captureFailed, 'error'],
      ['saved', captureSaved, 'routine']
    ] as const) {
      reportCaptureOutcome(presenter, presenter.startAction(), outcome);
      expect(presenter.getStrip()).toMatchObject({ text, level });
    }
  });

  it('answers Export with the outcome of the capture, until something later has been answered', async () => {
    vi.stubGlobal('isTauri', true);
    stubDesktopEvents(async () => undefined);
    const presenter = compose();
    const exportCapture = async (meanwhile: () => unknown) => {
      let finish!: (saved: boolean) => void;
      vi.spyOn(timelineFileSave, 'saveTimelineFile').mockReturnValueOnce(
        new Promise((resolve) => (finish = resolve))
      );
      presenter.setStatus('event', 'Error: standing');
      application.debugInspector?.controller.dispatch({ type: 'export' });
      meanwhile();
      finish(true);
      await vi.waitFor(() => expect(presenter.getStatus()).toBe(WAVES_COPY.status.captureSaved));
    };
    await exportCapture(() => undefined);
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.captureSaved);
    await exportCapture(() => presenter.startAction());
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.captureSaved);
    await exportCapture(() => {
      presenter.setStatus(presenter.startAction(), 'Library opened.');
      presenter.setStatus('event', 'Error: standing');
    });
    expect(presenter.getStrip().text).toBe('Error: standing');
  });

  it('answers Reset although the user presses a key before the saved data is written', async () => {
    const memory = new MemoryApplicationStateStore();
    configureApplicationStateStore(memory);
    const presenter = compose();
    await initializeBrowserApplication(application);
    let write!: () => void;
    const written = new Promise<void>((resolve) => (write = resolve));
    const clear = memory.clear.bind(memory);
    vi.spyOn(memory, 'clear').mockImplementationOnce(async (part) => {
      await written;
      return clear(part);
    });
    presenter.setStatus('event', 'Error: standing');
    document.querySelector<HTMLButtonElement>('#btn-reset-preferences')?.click();
    document.querySelector<HTMLButtonElement>('#btn-down')?.click();
    const done = { action: 'handle-key-down', phase: 'ok' };
    await vi.waitFor(() =>
      expect(presenter.getDeveloperToolsState().timeline).toContainEqual(
        expect.objectContaining(done)
      )
    );
    expect(presenter.getStrip().text).toBe('Error: standing');
    write();
    await vi.waitFor(() =>
      expect(presenter.getStrip()).toMatchObject({
        text: WAVES_COPY.status.preferencesReset,
        level: 'routine'
      })
    );
  });

  it('reports a Tools window that did not open until the user opens it', async () => {
    const presenter = compose();
    const report = vi.spyOn(presenter, 'reportToolsWindowFailure');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const button = document.querySelector<HTMLButtonElement>('#btn-open-devtools-window');
    button?.click();
    expect(presenter.getStrip().level).toBe('error');
    expect(presenter.getStatus()).toMatch(
      /^The Tools window could not open\. .*window was blocked/
    );
    // It answers the button.
    expect(report).toHaveBeenCalledExactlyOnceWith(1, expect.any(String));
    open.mockReturnValue({ focus: vi.fn() } as unknown as Window);
    button?.click();
    expect(presenter.getStrip().text).toBe('');
  });

  // The window is open, so the message does not say that it could not open.
  it.each([
    [STATE_EVENT, 'Session data could not be sent to the Tools window.'],
    [
      'waves://developer-tools/inspector-state',
      'Events data could not be sent to the Tools window.'
    ]
  ])('says what did not reach an open Tools window: %s', async (failing, text) => {
    const desktop = stubDesktopEvents(async (event) => {
      if (event === failing) throw new Error('window gone');
    });
    const presenter = compose();
    const ready = 'waves://developer-tools/ready';
    await vi.waitFor(() => expect(desktop.listening(ready)).toBe(true));
    desktop.send(ready);
    await vi.waitFor(() => expect(presenter.getStrip()).toMatchObject({ text, level: 'error' }));
  });

  it.each([
    ['at once', () => Promise.reject(new Error('window gone'))],
    [
      'after a moment',
      () => new Promise<void>((_, reject) => setTimeout(reject, 1, new Error('window gone')))
    ]
  ])('tries each update of the Tools window once when it fails %s', async (_when, fail) => {
    let updates = 0;
    let working = false;
    const desktop = stubDesktopEvents(async (event) => {
      if (event !== STATE_EVENT) return;
      updates += 1;
      // Without this limit, a loop of failures that settle at once would never let the test end.
      if (updates > 50) await new Promise(() => undefined);
      if (!working) await fail();
    });
    const presenter = compose();
    const report = vi.spyOn(presenter, 'reportToolsWindowFailure');
    const announce = vi.spyOn(presenter, 'announce');
    const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
    const ready = 'waves://developer-tools/ready';
    await vi.waitFor(() => expect(desktop.listening(ready)).toBe(true));

    desktop.send(ready);
    await settle();
    expect(updates).toBe(1);
    const failure = 'Session data could not be sent to the Tools window.';
    const reports = () => announce.mock.calls.filter(([message]) => message === failure).length;
    expect(reports()).toBe(1);
    expect(presenter.getStrip()).toMatchObject({ text: failure, level: 'error' });

    presenter.patchSessionState({ navigationStatus: 'loading' });
    await settle();
    expect(updates).toBe(2);
    expect(reports()).toBe(1);

    // Asking for the window again, or hearing that it is ready, starts afresh.
    document.querySelector<HTMLButtonElement>('#btn-open-devtools-window')?.click();
    expect(presenter.getStrip().text).toBe('');
    await settle();
    expect(updates).toBe(3);
    expect(presenter.getStrip()).toMatchObject({ text: failure, level: 'error' });
    presenter.clearStatus();
    desktop.send(ready);
    await settle();
    expect(updates).toBe(4);
    expect(presenter.getStrip()).toMatchObject({ text: failure, level: 'error' });

    // So does an update that gets through.
    working = true;
    presenter.patchSessionState({ navigationStatus: 'loaded' });
    await settle();
    working = false;
    presenter.clearStatus();
    presenter.patchSessionState({ navigationStatus: 'loading' });
    await settle();
    expect(updates).toBe(6);
    expect(presenter.getStrip()).toMatchObject({ text: failure, level: 'error' });
    // Nobody asked for an update, though the user asked for the window.
    expect(new Set(report.mock.calls.map(([cause]) => cause))).toEqual(new Set(['event']));
  });
});
