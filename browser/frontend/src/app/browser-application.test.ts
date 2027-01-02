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
import { WAVES_COPY } from './waves-copy';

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
      reportCaptureOutcome(presenter, outcome);
      expect(presenter.getStrip()).toMatchObject({ text, level });
    }
  });

  it('reports a Tools window that did not open until the user opens it', async () => {
    const presenter = compose();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const button = document.querySelector<HTMLButtonElement>('#btn-open-devtools-window');
    button?.click();
    expect(presenter.getStrip().level).toBe('error');
    expect(presenter.getStatus()).toContain('window was blocked');
    open.mockReturnValue({ focus: vi.fn() } as unknown as Window);
    button?.click();
    expect(presenter.getStrip().text).toBe('');
  });
});
