import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FetchResponse, HostSessionState } from '../../../contracts/transport';
import type { BrowserShellRefs } from './browser-shell-template';
import { mountBrowserShell } from './browser-shell-template';
import { BrowserController } from './browser-controller';
import { controllerPrivates } from './browser-controller.test-helpers';
import { BrowserPresenter } from './browser-presenter';
import { createDeterministicFixtureFetch } from '../test-support/deterministic-fixture-fetch';
import { defaultLocalDeckExample } from './local-examples';
import { fetchOk, frame, renderStub, snapshot } from './navigation-state.test-helpers';
import { WAVES_CONFIG } from './waves-config';
import { WAVES_COPY } from './waves-copy';
import * as timelineFileSave from './timeline-file-save';
import { uiEvents } from '../ui-helpers';

const flushAsyncWork = async (): Promise<void> => {
  await Promise.resolve();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const createButton = (id: string): HTMLButtonElement => {
  const button = document.createElement('button');
  button.id = id;
  document.body.append(button);
  return button;
};

let stopRecordingStatus: (() => void) | undefined;
const createRefs = (): BrowserShellRefs & { statusMessages: string[] } => {
  document.body.innerHTML = '';
  createButton('btn-health');
  createButton('btn-load-context');
  createButton('btn-fetch-url');
  createButton('btn-reload');
  createButton('btn-stop-navigation');
  createButton('btn-render');
  createButton('btn-up');
  createButton('btn-down');
  createButton('btn-enter');
  createButton('btn-back');
  createButton('btn-snapshot');
  createButton('btn-clear-intent');
  createButton('btn-export-timeline');
  createButton('btn-clear-timeline');
  const navigationPhaseBarEl = document.createElement('section');
  navigationPhaseBarEl.id = 'navigation-phase-bar';
  navigationPhaseBarEl.hidden = true;
  navigationPhaseBarEl.innerHTML = `
    <strong id="navigation-phase-label"></strong>
    <span id="navigation-phase-detail"></span>
    <code id="navigation-correlation-id"></code>
    <div id="navigation-recovery" hidden>
      <strong id="navigation-error-title"></strong>
      <span id="navigation-error-message"></span>
      <button id="btn-navigation-retry"></button>
      <button id="btn-navigation-change-route"></button>
      <button id="btn-navigation-details"></button>
      <button id="btn-navigation-return"></button>
    </div>
  `;
  document.body.append(navigationPhaseBarEl);

  const viewportEl = document.createElement('div');
  // Match the 14px handset geometry without depending on jsdom's default font size.
  viewportEl.style.fontSize = '14px';
  viewportEl.tabIndex = -1;
  const snapshotEl = document.createElement('pre');
  const fetchUrlInput = document.createElement('input');
  fetchUrlInput.value = 'http://local.test/start.wml';
  const transportResponseEl = document.createElement('pre');
  const sessionStateEl = document.createElement('pre');
  const timelineEl = document.createElement('pre');
  const activeUrlLabelEl = document.createElement('span');
  const devDrawerEl = document.createElement('details');
  const utilityRailPanelEl = document.createElement('details');
  const liveAnnouncerEl = document.createElement('div');
  const wmlInput = document.createElement('textarea');
  const baseUrlInput = document.createElement('input');
  const viewportColsInput = document.createElement('input');
  viewportColsInput.value = '20';
  const runModeSelectEl = document.createElement('select');
  const localOption = document.createElement('option');
  localOption.value = 'local';
  runModeSelectEl.append(localOption);
  const networkOption = document.createElement('option');
  networkOption.value = 'network';
  runModeSelectEl.append(networkOption);
  runModeSelectEl.value = 'local';
  const localExampleSelectEl = document.createElement('select');
  const loadLocalBtnEl = document.createElement('button');
  const localExampleWrapEl = document.createElement('label');
  const localExampleNotesEl = document.createElement('details');
  const localExampleCoverageEl = document.createElement('p');
  const localExampleDescriptionEl = document.createElement('p');
  const localExampleGoalEl = document.createElement('p');
  const localExampleTestingAcEl = document.createElement('ul');
  const statusMessages: string[] = [];
  stopRecordingStatus?.();
  stopRecordingStatus = uiEvents.on('status', ({ message }) => statusMessages.push(message));
  const statusEl = document.createElement('div');
  const toolsResultEl = document.createElement('p');
  toolsResultEl.hidden = true;
  toolsResultEl.innerHTML = '<span>Status</span><samp></samp>';

  return {
    wmlInput,
    baseUrlInput,
    viewportColsInput,
    viewportEl,
    snapshotEl,
    statusEl,
    toolsResultEl,
    fetchUrlInput,
    transportResponseEl,
    sessionStateEl,
    timelineEl,
    activeUrlLabelEl,
    devDrawerEl,
    utilityRailPanelEl,
    liveAnnouncerEl,
    runModeSelectEl,
    localExampleSelectEl,
    loadLocalBtnEl,
    localExampleWrapEl,
    localExampleNotesEl,
    localExampleCoverageEl,
    localExampleDescriptionEl,
    localExampleGoalEl,
    localExampleTestingAcEl,
    navigationPhaseBarEl,
    statusMessages
  };
};

const initialSession: HostSessionState = {
  runMode: 'local',
  navigationStatus: 'idle',
  requestedUrl: 'http://local.test/start.wml'
};

const createHostClient = () => {
  const defaultExample = defaultLocalDeckExample();
  return {
    health: vi.fn(async () => 'ok'),
    fetchDeck: vi.fn(async (request: { url: string }): Promise<FetchResponse> => ({
      ok: true,
      status: 200,
      finalUrl: request.url,
      contentType: 'text/vnd.wap.wml',
      wml: '<wml><card id="home"><p>ok</p></card></wml>',
      timingMs: { encode: 0, udpRtt: 0, decode: 0 },
      engineDeckInput: {
        wmlXml: '<wml><card id="home"><p>ok</p></card></wml>',
        baseUrl: request.url,
        contentType: 'text/vnd.wap.wml'
      }
    })),
    cancelFetch: vi.fn(async () => true),
    engineLoadDeck: vi.fn(),
    engineLoadDeckContext: vi.fn(async () => snapshot({ activeCardId: 'home' })),
    engineLoadDeckContextFrame: vi.fn(
      async (request: { baseUrl: string; wmlXml: string; contentType: string }) =>
        frame({
          activeCardId: request.baseUrl === defaultExample.baseUrl ? 'default-home' : 'loaded-home',
          baseUrl: request.baseUrl,
          contentType: request.contentType
        })
    ),
    engineRender: vi.fn(async () => renderStub),
    engineRenderFrame: vi.fn(async () => frame({ activeCardId: 'render-home' })),
    engineHandleKey: vi.fn(async () => snapshot({ activeCardId: 'key-home' })),
    engineHandleKeyFrame: vi.fn(async () => frame({ activeCardId: 'key-home' })),
    engineHandleInputFrame: vi.fn(async ({ event }: { event: { type: string } }) =>
      frame({ activeCardId: event.type === 'key' ? 'key-home' : 'click-home' })
    ),
    engineNavigateToCard: vi.fn(async () => snapshot({ activeCardId: 'card-home' })),
    engineNavigateToCardFrame: vi.fn(async () => frame({ activeCardId: 'card-home' })),
    engineNavigateBack: vi.fn(async () => snapshot({ activeCardId: 'back-home' })),
    engineNavigateBackFrame: vi.fn(async () =>
      frame({ activeCardId: 'back-home', focusedLinkIndex: 0 })
    ),
    engineSetViewportCols: vi.fn(async () => snapshot({ activeCardId: 'viewport-home' })),
    engineAdvanceTimeMs: vi.fn(async () => snapshot({ activeCardId: 'timer-home' })),
    engineAdvanceTimeMsFrame: vi.fn(async () => frame({ activeCardId: 'timer-home' })),
    engineSnapshot: vi.fn(async () => snapshot({ activeCardId: 'snap-home' })),
    engineClearExternalNavigationIntent: vi.fn(async () =>
      snapshot({ activeCardId: 'snap-home', externalNavigationIntent: undefined })
    ),
    engineClearExternalNavigationIntentFrame: vi.fn(async () =>
      frame({ activeCardId: 'snap-home', externalNavigationIntent: undefined })
    ),
    engineBeginFocusedInputEdit: vi.fn(async () => snapshot({ activeCardId: 'edit-home' })),
    engineBeginFocusedInputEditFrame: vi.fn(async () => frame({ activeCardId: 'edit-home' })),
    engineSetFocusedInputEditDraft: vi.fn(async () => snapshot({ activeCardId: 'edit-home' })),
    engineSetFocusedInputEditDraftFrame: vi.fn(async () => frame({ activeCardId: 'edit-home' })),
    engineCommitFocusedInputEdit: vi.fn(async () => snapshot({ activeCardId: 'edit-home' })),
    engineCommitFocusedInputEditFrame: vi.fn(async () => frame({ activeCardId: 'edit-home' })),
    engineCancelFocusedInputEdit: vi.fn(async () => snapshot({ activeCardId: 'edit-home' })),
    engineCancelFocusedInputEditFrame: vi.fn(async () => frame({ activeCardId: 'edit-home' })),
    engineBeginFocusedSelectEdit: vi.fn(async () => snapshot({ activeCardId: 'select-home' })),
    engineBeginFocusedSelectEditFrame: vi.fn(async () => frame({ activeCardId: 'select-home' })),
    engineMoveFocusedSelectEdit: vi.fn(async () => snapshot({ activeCardId: 'select-home' })),
    engineMoveFocusedSelectEditFrame: vi.fn(async () => frame({ activeCardId: 'select-home' })),
    engineCommitFocusedSelectEdit: vi.fn(async () => snapshot({ activeCardId: 'select-home' })),
    engineCommitFocusedSelectEditFrame: vi.fn(async () => frame({ activeCardId: 'select-home' })),
    engineCancelFocusedSelectEdit: vi.fn(async () => snapshot({ activeCardId: 'select-home' })),
    engineCancelFocusedSelectEditFrame: vi.fn(async () => frame({ activeCardId: 'select-home' }))
  };
};

const beginPendingInputDraft = async (
  hostClient: ReturnType<typeof createHostClient>,
  key = '1'
): Promise<() => void> => {
  vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
    frame({
      activeCardId: 'login',
      focusedLinkIndex: 1,
      focusedInputEditName: 'pin',
      focusedInputEditValue: ''
    })
  );

  let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
  vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveDraft = resolve;
      })
  );

  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
  await vi.waitFor(() => {
    expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: key });
  });

  return () => {
    if (!resolveDraft) {
      throw new Error('pending input draft was not started');
    }
    resolveDraft(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: key
      })
    );
  };
};

afterEach(() => {
  stopRecordingStatus?.();
  stopRecordingStatus = undefined;
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const gatewayTimeoutResponse = (): FetchResponse => ({
  ok: false,
  status: 504,
  finalUrl: 'http://example.test/network.wml',
  contentType: 'text/plain',
  error: { code: 'GATEWAY_TIMEOUT', message: 'gateway timed out' },
  timingMs: { encode: 0, udpRtt: 0, decode: 0 },
  engineDeckInput: undefined
});

const wbxmlDecodeFailureResponse = (url: string): FetchResponse => ({
  ok: false,
  status: 502,
  finalUrl: url,
  contentType: 'application/vnd.wap.wmlc',
  error: { code: 'WBXML_DECODE_FAILED', message: 'WML public ID mismatch' },
  timingMs: { encode: 0, udpRtt: 1, decode: 0 },
  engineDeckInput: undefined
});

describe('BrowserController behavior coverage', () => {
  it('reports a native timeline export only after saving, and not on cancellation', async () => {
    vi.stubGlobal('isTauri', true);
    const save = vi
      .spyOn(timelineFileSave, 'saveTimelineFile')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const controller = new BrowserController(createHostClient() as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    presenter.recordTimeline('snapshot', 'ok');
    const exportButton = document.querySelector<HTMLButtonElement>('#btn-export-timeline');
    exportButton?.click();
    await flushAsyncWork();
    expect(save).toHaveBeenCalledOnce();
    expect(JSON.parse(save.mock.calls[0]?.[0] ?? '{}').schemaVersion).toBe(2);
    expect(refs.statusMessages.at(-1)).toBe(WAVES_COPY.status.timelineExportCancelled);
    expect(refs.statusMessages).not.toContain(WAVES_COPY.status.exportedTimeline);
    exportButton?.click();
    await flushAsyncWork();
    expect(save).toHaveBeenCalledTimes(2);
    expect(refs.statusMessages).toContain(WAVES_COPY.status.exportedTimeline);
    expect(presenter.getStrip()).toMatchObject({
      text: WAVES_COPY.status.exportedTimeline,
      level: 'routine'
    });
    controller.dispose();
    save.mockRestore();
  });

  it('reports a failed native timeline write without claiming success', async () => {
    vi.stubGlobal('isTauri', true);
    const save = vi
      .spyOn(timelineFileSave, 'saveTimelineFile')
      .mockRejectedValue(new Error('Unable to save timeline.'));
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const controller = new BrowserController(createHostClient() as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    presenter.recordTimeline('snapshot', 'ok');
    document.querySelector<HTMLButtonElement>('#btn-export-timeline')?.click();
    await flushAsyncWork();
    expect(refs.statusMessages.at(-1)).toBe(WAVES_COPY.status.error('Unable to save timeline.'));
    expect(refs.statusMessages).not.toContain(WAVES_COPY.status.exportedTimeline);
    controller.dispose();
    save.mockRestore();
  });
  it('shows network controls after restoring a network GET and local controls after restoring an example', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('', 'local');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const controller = new BrowserController(createHostClient() as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    await controller.restoreSafeSession('event', {
      kind: 'network-get',
      url: 'http://example.test/restored.wml'
    });
    expect(document.querySelector('.browser-shell')?.getAttribute('data-run-mode')).toBe('network');
    expect(document.querySelector('#btn-mode-network')?.getAttribute('aria-pressed')).toBe('true');
    expect(refs.fetchUrlInput.disabled).toBe(false);
    expect(document.querySelector('#route-label')?.textContent).toContain('example.test');
    await controller.restoreSafeSession('event', {
      kind: 'local-example',
      exampleId: defaultLocalDeckExample().key
    });
    expect(document.querySelector('.browser-shell')?.getAttribute('data-run-mode')).toBe('local');
    expect(document.querySelector('#btn-mode-local')?.getAttribute('aria-pressed')).toBe('true');
    expect(refs.fetchUrlInput.disabled).toBe(true);
    expect(document.querySelector('#route-label')?.textContent).toContain('Bundled');
    controller.dispose();
  });
  it('publishes engine-action busy state until the serialized queue is idle', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);
    let releaseAction!: () => void;
    const heldAction = new Promise<void>((resolve) => {
      releaseAction = resolve;
    });

    await controller.init('<wml><card id="seed"/></wml>');
    expect(document.body.dataset.engineActionState).toBe('idle');

    const action = controllerPrivates(controller).keyboardIntentRouter.serializeEngineAction(
      async () => heldAction
    );
    expect(document.body.dataset.engineActionState).toBe('busy');

    releaseAction();
    await action;
    expect(document.body.dataset.engineActionState).toBe('idle');

    controller.dispose();
  });

  it('rejects one-over-limit viewport input before IPC and accepts a later valid value', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    refs.viewportColsInput.value = String(2 ** 32);
    await expect(controllerPrivates(controller).setViewportCols()).rejects.toThrow(
      'Columns must be a whole number from 1 through 4294967295.'
    );
    expect(hostClient.engineSetViewportCols).not.toHaveBeenCalled();

    refs.viewportColsInput.value = '20';
    await controllerPrivates(controller).setViewportCols();
    expect(hostClient.engineSetViewportCols).toHaveBeenCalledWith({ cols: 20 });
  });

  it('reports an unrelated action failure without corrupting committed navigation state', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const committedSession = presenter.getSessionState();
    refs.viewportColsInput.value = '0';

    document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
    await flushAsyncWork();

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledTimes(1);
    expect(presenter.getSessionState()).toEqual(committedSession);
    expect(presenter.getSessionState().navigationStatus).toBe('loaded');
    expect(presenter.getSessionState().lastError).toBeUndefined();
    expect(refs.statusMessages.at(-1)).toBe(
      WAVES_COPY.status.error('Columns must be a whole number from 1 through 4294967295.')
    );

    controller.dispose();
  });

  it('reports a current engine navigation failure without changing the committed frame', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    const committedSession = presenter.getSessionState();
    const committedSnapshot = presenter.getSnapshot();
    const committedViewport = refs.viewportEl.innerHTML;
    vi.mocked(hostClient.engineHandleInputFrame).mockRejectedValueOnce(
      new Error('Card id not found')
    );

    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    await flushAsyncWork();

    expect(presenter.getSessionState()).toEqual({
      ...committedSession,
      navigationStatus: 'error',
      lastError: 'Card id not found'
    });
    expect(presenter.getSnapshot()).toEqual(committedSnapshot);
    expect(refs.viewportEl.innerHTML).toBe(committedViewport);
    expect(refs.statusMessages.at(-1)).toBe(WAVES_COPY.status.error('Card id not found'));

    controller.dispose();
  });

  it('leaves application shortcuts to the shared command registry', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const controller = new BrowserController(createHostClient() as never, presenter, refs);

    controllerPrivates(controller).keyboardIntentRouter.handleWindowKeydown(
      new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, shiftKey: true })
    );
    expect(refs.utilityRailPanelEl?.open).toBe(false);
    expect(refs.devDrawerEl.open).toBe(false);

    controller.dispose();
  });

  it('initializes the Bundled route by loading the default example and populating notes', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');

    const defaultExample = defaultLocalDeckExample();
    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: defaultExample.baseUrl,
        wmlXml: defaultExample.wml,
        contentType: 'text/vnd.wap.wml'
      })
    );
    expect(refs.localExampleSelectEl.options.length).toBeGreaterThan(0);
    expect(refs.localExampleDescriptionEl.textContent).toContain(defaultExample.description);
    expect(presenter.getSessionState()).toMatchObject({
      runMode: 'local',
      navigationStatus: 'loaded',
      finalUrl: defaultExample.baseUrl
    });
  });

  it('loads raw WML through the bound debug button flow', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    vi.mocked(hostClient.engineSetViewportCols).mockClear();
    presenter.setTransportResponse(fetchOk({ finalUrl: 'http://example.test/old.wml' }));

    refs.wmlInput.value = '<wml><card id="debug"><p>debug</p></card></wml>';
    refs.baseUrlInput.value = 'http://debug.local/raw.wml';
    document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
    await flushAsyncWork();

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledWith({
      wmlXml: refs.wmlInput.value,
      baseUrl: refs.baseUrlInput.value,
      contentType: 'text/vnd.wap.wml'
    });
    expect(presenter.getSessionState()).toMatchObject({
      navigationStatus: 'loaded',
      finalUrl: refs.baseUrlInput.value,
      requestedUrl: refs.baseUrlInput.value
    });
    expect(presenter.getDeveloperToolsState().transportResponse).toBeNull();
  });

  it('updates timers only after a raw WML deck loads successfully', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const host = createHostClient();
    const controller = new BrowserController(host as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    const timer = controllerPrivates(controller).timerRuntime;
    timer.stop();
    const reset = vi.spyOn(timer, 'resetScriptTimers');
    const apply = vi.spyOn(timer, 'applySnapshot');
    vi.mocked(host.engineLoadDeckContextFrame).mockRejectedValueOnce(new Error('invalid WML'));
    document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
    await flushAsyncWork();
    expect(reset).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();

    const loaded = frame({ activeCardId: 'timer-card', nextTimerWakeupMs: 250 });
    vi.mocked(host.engineLoadDeckContextFrame).mockResolvedValueOnce(loaded);
    document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
    await flushAsyncWork();
    expect(reset).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith(loaded.snapshot);
    controller.dispose();
  });

  it('fetches and reloads transport URLs through bound network actions', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    vi.mocked(hostClient.fetchDeck).mockClear();

    refs.fetchUrlInput.value = 'http://example.test/network.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();

    expect(hostClient.fetchDeck).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'http://example.test/network.wml',
        headers: expect.objectContaining({
          Accept: 'text/vnd.wap.wml, application/vnd.wap.wmlc, application/vnd.wap.wml+xml'
        })
      })
    );
    expect(presenter.getSessionState()).toMatchObject({
      runMode: 'network',
      navigationStatus: 'loaded',
      finalUrl: 'http://example.test/network.wml'
    });
    presenter.setSessionState({
      ...presenter.getSessionState(),
      finalUrl: 'http://example.test/reload-target.wml',
      requestedUrl: 'http://example.test/reload-target.wml'
    });
    vi.mocked(hostClient.fetchDeck).mockClear();
    document.querySelector<HTMLButtonElement>('#btn-reload')?.click();
    await flushAsyncWork();

    expect(hostClient.fetchDeck).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'http://example.test/reload-target.wml'
      })
    );
  });

  it('routes keyboard and control buttons through the unified typed input frame path', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineHandleKeyFrame).mockClear();
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();
    vi.mocked(hostClient.engineRenderFrame).mockClear();

    document.querySelector<HTMLButtonElement>('#btn-up')?.click();
    await flushAsyncWork();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    await flushAsyncWork();

    expect(hostClient.engineHandleInputFrame).toHaveBeenNthCalledWith(1, {
      event: { type: 'key', key: 'up' }
    });
    expect(hostClient.engineHandleInputFrame).toHaveBeenNthCalledWith(2, {
      event: { type: 'key', key: 'down' }
    });
    expect(hostClient.engineHandleKeyFrame).not.toHaveBeenCalled();
    // Typed input returns the committed frame directly; neither source falls
    // back to a redundant engineRenderFrame call.
    expect(hostClient.engineRenderFrame).not.toHaveBeenCalled();
    expect(presenter.getSessionState()).toMatchObject({ activeCardId: 'key-home' });
  });

  it('waits for a pending input draft before a Select button submits the form', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );

    let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '1' });
    });

    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    await Promise.resolve();

    expect(hostClient.engineHandleInputFrame).not.toHaveBeenCalled();

    resolveDraft?.(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '1'
      })
    );
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();
    await flushAsyncWork();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: { type: 'key', key: 'enter' }
    });
  });

  it('waits for a pending input draft before a Canvas click mutates the engine', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const canvas = refs.viewportEl.querySelector<HTMLCanvasElement>('.viewport-canvas');
    expect(canvas).not.toBeNull();
    if (!canvas) {
      return;
    }
    vi.stubGlobal('CanvasRenderingContext2D', class {});
    vi.spyOn(canvas, 'getContext').mockReturnValue({
      font: '',
      measureText: () => ({ width: 8 })
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 150,
      right: 300,
      bottom: 150,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );

    let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '1' });
    });

    canvas.dispatchEvent(
      new MouseEvent('click', { bubbles: true, button: 0, clientX: 11, clientY: 1 })
    );
    await Promise.resolve();

    expect(hostClient.engineHandleInputFrame).not.toHaveBeenCalled();

    resolveDraft?.(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '1'
      })
    );
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();
    await flushAsyncWork();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: {
        type: 'click',
        frameId: 'test-frame',
        x: 1,
        y: 0
      }
    });
  });

  it('waits for a pending input draft before Back navigates', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineNavigateBackFrame).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );

    let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '1' });
    });

    document.querySelector<HTMLButtonElement>('#btn-back')?.click();
    await Promise.resolve();

    expect(hostClient.engineNavigateBackFrame).not.toHaveBeenCalled();

    resolveDraft?.(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '1'
      })
    );
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();
    await flushAsyncWork();

    expect(hostClient.engineNavigateBackFrame).toHaveBeenCalledTimes(1);
  });

  it('waits for a pending input draft before replacing the current deck', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    vi.mocked(hostClient.engineSetViewportCols).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );

    let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '1' });
    });

    document.querySelector<HTMLButtonElement>('#btn-reload')?.click();
    await Promise.resolve();

    expect(hostClient.engineSetViewportCols).not.toHaveBeenCalled();
    expect(hostClient.engineLoadDeckContextFrame).not.toHaveBeenCalled();

    resolveDraft?.(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '1'
      })
    );
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();
    await flushAsyncWork();

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledTimes(1);
  });

  it('waits for a pending input draft before opening a Library favorite', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const favorite = controller.currentFavoriteTarget();
    expect(favorite).toBeDefined();
    if (!favorite) {
      return;
    }
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    vi.mocked(hostClient.engineSetViewportCols).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );

    let resolveDraft: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '1' });
    });

    const opening = controller.openFavoriteTarget(presenter.startAction(), favorite.target);
    await flushAsyncWork();

    expect(hostClient.engineSetViewportCols).not.toHaveBeenCalled();
    expect(hostClient.engineLoadDeckContextFrame).not.toHaveBeenCalled();

    resolveDraft?.(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '1'
      })
    );
    await opening;

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledTimes(1);
  });

  it('preserves every character when rapid typing overlaps a slow first draft update', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockClear();
    const releaseFirstDraft = await beginPendingInputDraft(hostClient, '1');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', cancelable: true }));
    await flushAsyncWork();

    expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledTimes(1);

    releaseFirstDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenNthCalledWith(2, {
      value: '12'
    });
  });

  it('waits for a pending input draft before a Canvas wheel mutation', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const canvas = refs.viewportEl.querySelector<HTMLCanvasElement>('.viewport-canvas');
    expect(canvas).not.toBeNull();
    if (!canvas) {
      return;
    }
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    const wheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 120
    });
    canvas.dispatchEvent(wheel);
    await Promise.resolve();

    expect(wheel.defaultPrevented).toBe(true);
    expect(hostClient.engineHandleInputFrame).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: {
        type: 'scroll',
        frameId: 'test-frame',
        deltaRows: 1
      }
    });
  });

  it('waits for a pending input draft before loading raw WML', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineSetViewportCols).mockClear();
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
    await Promise.resolve();

    expect(hostClient.engineSetViewportCols).not.toHaveBeenCalled();
    expect(hostClient.engineLoadDeckContextFrame).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledOnce();
  });

  it.each([
    ['Render', '#btn-render'],
    ['Snapshot', '#btn-snapshot']
  ] as const)('waits for a pending input draft before %s', async (_label, selector) => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineRenderFrame).mockClear();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    document.querySelector<HTMLButtonElement>(selector)?.click();
    await Promise.resolve();

    expect(hostClient.engineRenderFrame).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineRenderFrame).toHaveBeenCalledOnce();
  });

  it('waits for a pending input draft before clearing external navigation intent', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineClearExternalNavigationIntentFrame).mockClear();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    document.querySelector<HTMLButtonElement>('#btn-clear-intent')?.click();
    await Promise.resolve();

    expect(hostClient.engineClearExternalNavigationIntentFrame).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineClearExternalNavigationIntentFrame).toHaveBeenCalledOnce();
  });

  it.each([
    ['failed', 'local'],
    ['pending', 'local'],
    ['pending', 'network']
  ] as const)(
    'settles a %s network request with the toolbar in %s mode',
    async (scenario, mode) => {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const hostClient = createHostClient();
      const controller = new BrowserController(hostClient as never, presenter, refs);
      await controller.init('<wml><card id="seed"/></wml>');
      controllerPrivates(controller).timerRuntime.stop();
      const queue = controllerPrivates(controller).keyboardIntentRouter;
      refs.runModeSelectEl.value = 'network';
      refs.runModeSelectEl.dispatchEvent(new Event('change'));
      await queue.whenIdle();
      await flushAsyncWork();

      const go = document.querySelector<HTMLButtonElement>('#btn-fetch-url')!;
      const about = 'http://example.test/about';
      refs.fetchUrlInput.value = about;
      go.click();
      await queue.whenIdle();
      expect(presenter.getSessionState().finalUrl).toBe(about);
      hostClient.engineLoadDeckContextFrame.mockClear();

      const target = `http://example.test/${scenario}.wml`;
      let finishFetch!: (response: FetchResponse) => void;
      const response = new Promise<FetchResponse>((resolve) => {
        finishFetch = resolve;
      });
      hostClient.fetchDeck.mockImplementationOnce(() => response);
      refs.fetchUrlInput.value = target;
      go.click();
      await flushAsyncWork();
      expect(go.dataset.navigationAction).toBe('stop');
      if (scenario === 'failed') {
        finishFetch(gatewayTimeoutResponse());
        await queue.whenIdle();
        expect(refs.navigationPhaseBarEl?.dataset.navigationState).toBe('error');
      }

      if (mode === 'network') {
        finishFetch(fetchOk({ finalUrl: target }));
        await queue.whenIdle();
        expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledOnce();
        expect(presenter.getSessionState()).toMatchObject({
          finalUrl: target,
          runMode: 'network',
          navigationStatus: 'loaded'
        });
        controller.dispose();
        return;
      }

      refs.runModeSelectEl.value = 'local';
      refs.runModeSelectEl.dispatchEvent(new Event('change'));
      await flushAsyncWork();
      if (scenario === 'pending') {
        expect(presenter.getSessionState().runMode).toBe('local');
        expect(refs.loadLocalBtnEl.disabled).toBe(false);
        finishFetch(fetchOk({ finalUrl: target }));
      }
      await queue.whenIdle();
      expect(hostClient.engineLoadDeckContextFrame).not.toHaveBeenCalled();
      expect(presenter.getSessionState()).toMatchObject({
        finalUrl: about,
        runMode: 'local',
        navigationStatus: 'loaded'
      });
      expect(refs.navigationPhaseBarEl?.hidden).toBe(true);
      expect(refs.fetchUrlInput.disabled).toBe(true);
      expect(refs.loadLocalBtnEl.disabled).toBe(false);
      expect(refs.statusMessages.at(-1)).toBe(WAVES_COPY.status.localModeEnabled);
      controller.dispose();
    }
  );

  it('waits for a pending input draft before changing run mode', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    refs.runModeSelectEl.value = 'network';
    refs.runModeSelectEl.dispatchEvent(new Event('change'));
    await Promise.resolve();

    expect(presenter.getSessionState().runMode).toBe('local');

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(presenter.getSessionState().runMode).toBe('network');
  });

  it('waits for a pending input draft before starting a network Go action', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    vi.mocked(hostClient.fetchDeck).mockClear();
    refs.fetchUrlInput.value = 'http://example.test/login.wml';
    const releaseDraft = await beginPendingInputDraft(hostClient);

    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await Promise.resolve();

    expect(hostClient.fetchDeck).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.fetchDeck).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'http://example.test/login.wml' })
    );
  });

  it('continues to Select after a queued draft update fails', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();
    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame({
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: ''
      })
    );
    let rejectDraft: ((error: Error) => void) | undefined;
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectDraft = reject;
        })
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
    await vi.waitFor(() => {
      expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledOnce();
    });
    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    expect(hostClient.engineHandleInputFrame).not.toHaveBeenCalled();

    rejectDraft?.(new Error('draft IPC failed'));
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: { type: 'key', key: 'enter' }
    });
    expect(refs.statusMessages).toContain('Error: draft IPC failed');
  });

  it('serializes rapid repeated Select presses without overlapping engine calls', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    let releaseFirstSelect: (() => void) | undefined;
    vi.mocked(hostClient.engineHandleInputFrame)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseFirstSelect = () => resolve(frame({ activeCardId: 'submitted' }));
          })
      )
      .mockResolvedValue(frame({ activeCardId: 'submitted-again' }));

    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    await vi.waitFor(() => {
      expect(hostClient.engineHandleInputFrame).toHaveBeenCalledTimes(1);
    });

    releaseFirstSelect?.();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledTimes(2);
  });

  it('waits for a pending input draft before explicitly loading a local example', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineSetViewportCols).mockClear();
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    const releaseDraft = await beginPendingInputDraft(hostClient);

    refs.loadLocalBtnEl.click();
    await Promise.resolve();

    expect(hostClient.engineSetViewportCols).not.toHaveBeenCalled();
    expect(hostClient.engineLoadDeckContextFrame).not.toHaveBeenCalled();

    releaseDraft();
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledOnce();
  });

  it('routes a Canvas click as frame-bound logical coordinates without host target lookup', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const canvas = refs.viewportEl.querySelector<HTMLCanvasElement>('.viewport-canvas');
    expect(canvas).not.toBeNull();
    if (!canvas) {
      return;
    }
    vi.stubGlobal('CanvasRenderingContext2D', class {});
    vi.spyOn(canvas, 'getContext').mockReturnValue({
      font: '',
      measureText: () => ({ width: 8 })
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 150,
      right: 300,
      bottom: 150,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();

    canvas.dispatchEvent(
      new MouseEvent('click', { bubbles: true, button: 0, clientX: 11, clientY: 1 })
    );
    await flushAsyncWork();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: {
        type: 'click',
        frameId: 'test-frame',
        x: 1,
        y: 0
      }
    });
    expect(presenter.getSessionState()).toMatchObject({ activeCardId: 'click-home' });
    controller.dispose();
  });

  it('routes a Canvas wheel step through the frame-bound scroll input path', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const canvas = refs.viewportEl.querySelector<HTMLCanvasElement>('.viewport-canvas');
    expect(canvas).not.toBeNull();
    if (!canvas) {
      return;
    }
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();

    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 });
    canvas.dispatchEvent(event);
    await flushAsyncWork();

    expect(event.defaultPrevented).toBe(true);
    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: {
        type: 'scroll',
        frameId: 'test-frame',
        deltaRows: 1
      }
    });
    controller.dispose();
  });

  it('uses the local back flow when back is triggered on the Bundled route', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    vi.mocked(hostClient.engineNavigateBackFrame).mockResolvedValue(
      frame({
        activeCardId: 'previous-card',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/previous.wml',
        lastBackNavigationHandled: true
      })
    );
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    const backBtn = document.querySelector<HTMLButtonElement>('#btn-back');
    // BACK remains accessible even before history exists.
    expect(backBtn?.disabled).toBe(false);
    expect(backBtn?.dataset.historyAvailable).toBe('false');
    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    await flushAsyncWork();
    expect(backBtn?.disabled).toBe(false);

    presenter.setSessionState({
      ...presenter.getSessionState(),
      activeCardId: 'current-card',
      focusedLinkIndex: 1
    });
    backBtn?.click();
    await flushAsyncWork();

    expect(hostClient.engineNavigateBackFrame).toHaveBeenCalledTimes(1);
    expect(presenter.getSessionState()).toMatchObject({
      activeCardId: 'previous-card',
      finalUrl: 'http://local.test/previous.wml'
    });
  });

  it('does not re-render when a back press on the Bundled route is a no-op for the engine', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    // The engine reports the exact same card/focus back -- it did not
    // actually navigate anywhere.
    vi.mocked(hostClient.engineNavigateBackFrame).mockResolvedValue(
      frame({
        activeCardId: 'current-card',
        focusedLinkIndex: 1,
        baseUrl: 'http://local.test/current.wml'
      })
    );
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    // Establish forward history before checking the no-op transition.
    document.querySelector<HTMLButtonElement>('#btn-enter')?.click();
    await flushAsyncWork();
    presenter.setSessionState({
      ...presenter.getSessionState(),
      activeCardId: 'current-card',
      focusedLinkIndex: 1
    });
    const drawRenderListSpy = vi.spyOn(presenter, 'drawRenderList');
    const setSnapshotSpy = vi.spyOn(presenter, 'setSnapshot');

    document.querySelector<HTMLButtonElement>('#btn-back')?.click();
    await flushAsyncWork();

    expect(hostClient.engineNavigateBackFrame).toHaveBeenCalledTimes(1);
    // The engine call itself is unavoidable (it's how we detect the no-op),
    // but nothing should be rendered since the engine didn't move anywhere.
    expect(drawRenderListSpy).not.toHaveBeenCalled();
    expect(setSnapshotSpy).not.toHaveBeenCalled();
    expect(refs.statusMessages.at(-1)).toBe(WAVES_COPY.status.navigateBackNone);
    const backBtn = document.querySelector<HTMLButtonElement>('#btn-back');
    expect(backBtn?.disabled).toBe(false);
    expect(backBtn?.dataset.historyAvailable).toBe('false');
  });

  it('marks a keyboard action in-flight synchronously so a concurrent timer tick cannot interleave', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    vi.mocked(hostClient.engineAdvanceTimeMsFrame).mockClear();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));

    // The keydown handler enqueues the action synchronously; the in-flight
    // flag must already be set here -- before the queued action has even
    // had a chance to run its own engine IPC call -- so a timer tick
    // landing in this window cannot interleave with it.
    await (
      controller as unknown as { tickEngineTimerRuntime(): Promise<void> }
    ).tickEngineTimerRuntime();
    expect(hostClient.engineAdvanceTimeMsFrame).not.toHaveBeenCalled();

    await flushAsyncWork();

    // Once the queued action has fully completed, ticks are allowed again.
    await (
      controller as unknown as { tickEngineTimerRuntime(): Promise<void> }
    ).tickEngineTimerRuntime();
    expect(hostClient.engineAdvanceTimeMsFrame).toHaveBeenCalledTimes(1);
  });

  it('waits for an in-flight timer tick before applying later user input', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    vi.mocked(hostClient.engineAdvanceTimeMsFrame).mockClear();
    vi.mocked(hostClient.engineHandleInputFrame).mockClear();

    let resolveTimer: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineAdvanceTimeMsFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTimer = resolve;
        })
    );

    const ticking = controllerPrivates(controller).tickEngineTimerRuntime();
    await vi.waitFor(() => {
      expect(hostClient.engineAdvanceTimeMsFrame).toHaveBeenCalledTimes(1);
    });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await flushAsyncWork();

    expect(hostClient.engineHandleInputFrame).not.toHaveBeenCalled();

    resolveTimer?.(frame({ activeCardId: 'timer-home' }));
    await ticking;
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: { type: 'key', key: 'up' }
    });
  });

  it('does not tick the network engine while a transport navigation is in flight', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    await flushAsyncWork();
    vi.mocked(hostClient.engineAdvanceTimeMsFrame).mockClear();

    let resolveFetch: ((response: FetchResponse) => void) | undefined;
    vi.mocked(hostClient.fetchDeck).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    refs.fetchUrlInput.value = 'http://example.test/pending.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await Promise.resolve();
    await Promise.resolve();

    await controllerPrivates(controller).tickEngineTimerRuntime();
    expect(hostClient.engineAdvanceTimeMsFrame).not.toHaveBeenCalled();

    resolveFetch?.({
      ok: true,
      status: 200,
      finalUrl: 'http://example.test/pending.wml',
      contentType: 'text/vnd.wap.wml',
      wml: '<wml><card id="pending"><p>ok</p></card></wml>',
      timingMs: { encode: 0, udpRtt: 0, decode: 0 },
      engineDeckInput: {
        wmlXml: '<wml><card id="pending"><p>ok</p></card></wml>',
        baseUrl: 'http://example.test/pending.wml',
        contentType: 'text/vnd.wap.wml'
      }
    });
    await flushAsyncWork();
  });

  it('does not replay a terminally failed external intent on later timer ticks', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const invokingUrl = 'http://example.test/invoking.wml';
    const targetUrl = 'http://example.test/invalid.wml';
    const changedTargetUrl = 'http://example.test/recovered.wml';
    let timerIntent: string | undefined = targetUrl;
    const invokingSnapshot = snapshot({
      activeCardId: 'invoking-card',
      focusedLinkIndex: 2,
      baseUrl: invokingUrl,
      externalNavigationIntent: targetUrl
    });
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockImplementation(async (request) => {
      if (request.baseUrl === changedTargetUrl) {
        timerIntent = undefined;
        return frame({ activeCardId: 'recovered-card', baseUrl: changedTargetUrl });
      }
      return frame({ activeCardId: 'invoking-card', focusedLinkIndex: 2, baseUrl: invokingUrl });
    });
    vi.mocked(hostClient.engineHandleInputFrame).mockResolvedValue(frame(invokingSnapshot));
    vi.mocked(hostClient.engineAdvanceTimeMsFrame).mockImplementation(async () =>
      frame({
        activeCardId: timerIntent ? 'invoking-card' : 'recovered-card',
        focusedLinkIndex: timerIntent ? 2 : 0,
        baseUrl: timerIntent ? invokingUrl : changedTargetUrl,
        externalNavigationIntent: timerIntent
      })
    );
    vi.mocked(hostClient.fetchDeck).mockImplementation(async (request) =>
      request.url === targetUrl
        ? wbxmlDecodeFailureResponse(request.url)
        : {
            ok: true,
            status: 200,
            finalUrl: request.url,
            contentType: 'text/vnd.wap.wml',
            wml: '<wml><card id="invoking-card"><p>state</p></card></wml>',
            timingMs: { encode: 0, udpRtt: 1, decode: 0 },
            engineDeckInput: {
              wmlXml: '<wml><card id="invoking-card"><p>state</p></card></wml>',
              baseUrl: request.url,
              contentType: 'text/vnd.wap.wml'
            }
          }
    );
    const showFailure = vi.spyOn(presenter, 'showNavigationFailure');
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    vi.mocked(hostClient.fetchDeck).mockClear();
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockClear();
    showFailure.mockClear();

    refs.fetchUrlInput.value = invokingUrl;
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();
    await controllerPrivates(controller).applyEngineKey(1, 'enter');

    const stateAfterFailure = presenter.getSessionState();
    const snapshotAfterFailure = presenter.getSnapshot();
    for (let tick = 0; tick < 50; tick += 1) {
      await controllerPrivates(controller).tickEngineTimerRuntime();
    }

    const targetFetches = vi
      .mocked(hostClient.fetchDeck)
      .mock.calls.filter(([request]) => request.url === targetUrl);
    expect(targetFetches).toHaveLength(1);
    expect(hostClient.engineLoadDeckContextFrame).toHaveBeenCalledTimes(1);
    expect(hostClient.engineClearExternalNavigationIntent).not.toHaveBeenCalled();
    expect(presenter.getSessionState()).toEqual(stateAfterFailure);
    expect(presenter.getSnapshot()).toEqual(snapshotAfterFailure);
    expect(stateAfterFailure).toMatchObject({
      navigationStatus: 'error',
      finalUrl: invokingUrl,
      activeCardId: 'invoking-card',
      focusedLinkIndex: 2,
      externalNavigationIntent: targetUrl,
      history: [expect.objectContaining({ url: invokingUrl, activeCardId: 'invoking-card' })]
    });
    expect(showFailure).toHaveBeenCalledTimes(1);
    expect(refs.fetchUrlInput.value).toBe(targetUrl);

    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();
    for (let tick = 0; tick < 50; tick += 1) {
      await controllerPrivates(controller).tickEngineTimerRuntime();
    }
    expect(
      vi.mocked(hostClient.fetchDeck).mock.calls.filter(([request]) => request.url === targetUrl)
    ).toHaveLength(2);
    expect(showFailure).toHaveBeenCalledTimes(2);

    document.querySelector<HTMLButtonElement>('#btn-reload')?.click();
    await flushAsyncWork();
    for (let tick = 0; tick < 50; tick += 1) {
      await controllerPrivates(controller).tickEngineTimerRuntime();
    }
    expect(
      vi.mocked(hostClient.fetchDeck).mock.calls.filter(([request]) => request.url === targetUrl)
    ).toHaveLength(3);
    expect(showFailure).toHaveBeenCalledTimes(3);

    timerIntent = changedTargetUrl;
    await controllerPrivates(controller).tickEngineTimerRuntime();

    expect(
      vi
        .mocked(hostClient.fetchDeck)
        .mock.calls.filter(([request]) => request.url === changedTargetUrl)
    ).toHaveLength(1);
    expect(presenter.getSessionState()).toMatchObject({
      navigationStatus: 'loaded',
      finalUrl: changedTargetUrl,
      activeCardId: 'recovered-card',
      externalNavigationIntent: undefined,
      lastError: undefined
    });

    controller.dispose();
  });

  it('discards an engine key result after its starting run mode changes', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    await flushAsyncWork();

    let resolveKey: ((value: ReturnType<typeof frame>) => void) | undefined;
    vi.mocked(hostClient.engineHandleInputFrame).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveKey = resolve;
        })
    );
    const applyTimerSnapshot = vi.spyOn(
      controllerPrivates(controller).timerRuntime,
      'applySnapshot'
    );
    const pendingKey = controllerPrivates(controller).applyEngineKey(1, 'up');
    await Promise.resolve();
    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: { type: 'key', key: 'up' }
    });

    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: false });
    const activeCardBeforeCompletion = presenter.getSessionState().activeCardId;
    applyTimerSnapshot.mockClear();
    resolveKey?.(
      frame({
        activeCardId: 'stale-key',
        externalNavigationIntent: 'http://example.test/stale-intent.wml'
      })
    );
    await pendingKey;

    expect(presenter.getSessionState()).toMatchObject({
      runMode: 'local',
      activeCardId: activeCardBeforeCompletion
    });
    expect(presenter.getSnapshot()?.activeCardId).not.toBe('stale-key');
    expect(refs.fetchUrlInput.value).not.toBe('http://example.test/stale-intent.wml');
    expect(applyTimerSnapshot).not.toHaveBeenCalled();
  });

  it('discards an engine key failure after its starting run mode changes', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    await flushAsyncWork();

    let rejectKey: ((reason: Error) => void) | undefined;
    vi.mocked(hostClient.engineHandleInputFrame).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectKey = reject;
        })
    );
    const pendingKey = controllerPrivates(controller).applyEngineKey(1, 'enter');
    await Promise.resolve();
    expect(hostClient.engineHandleInputFrame).toHaveBeenCalledWith({
      event: { type: 'key', key: 'enter' }
    });

    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: false });
    const committedSession = presenter.getSessionState();
    rejectKey?.(new Error('stale navigation failure'));
    await expect(pendingKey).resolves.toBeUndefined();

    expect(presenter.getSessionState()).toEqual(committedSession);
    expect(presenter.getSessionState().navigationStatus).toBe('loaded');
    expect(presenter.getSessionState().lastError).toBeUndefined();

    controller.dispose();
  });

  it('clears the frozen skeleton placeholder when the very first deck load fails', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    // Fail the very first engine load (the default local example, loaded
    // during init()) so the skeleton shown for the app's first-ever render
    // never gets replaced by real content.
    vi.mocked(hostClient.engineLoadDeckContextFrame).mockRejectedValue(new Error('boom'));
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await expect(controller.init('<wml><card id="seed"/></wml>')).rejects.toThrow('boom');

    expect(presenter.hasRenderedDeck()).toBe(false);
    // Previously setViewportSkeleton(false) only removed the CSS class,
    // leaving the shimmering bars + "waiting for first render" hint frozen
    // in the viewport forever even though the load already failed.
    expect(refs.viewportEl.querySelector('.skeleton-hint')).toBeNull();
    expect(refs.viewportEl.querySelector('.skeleton-line')).toBeNull();
    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
  });

  it.each(['success', 'missing fixture', 'timeout'] as const)(
    'omits URL credentials from navigation feedback on %s',
    async (outcome) => {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const host = createHostClient();
      if (outcome === 'timeout') {
        host.fetchDeck.mockImplementation(
          async ({ url }) =>
            ({
              ...gatewayTimeoutResponse(),
              finalUrl: url,
              error: { code: 'GATEWAY_TIMEOUT', message: `error sending request for url (${url})` }
            }) as never
        );
      }
      const fetchDeck =
        outcome === 'missing fixture' ? createDeterministicFixtureFetch() : host.fetchDeck;
      const controller = new BrowserController({ ...host, fetchDeck } as never, presenter, refs);
      try {
        await controller.init('<wml><card id="seed"/></wml>');
        await controllerPrivates(controller).setRunMode('event', 'network', {
          loadLocalOnEnter: false
        });
        const route = 'https://unregistered.invalid/test?page=public';
        const token = 'dummy-navigation-secret';
        refs.fetchUrlInput.value = `${route}&token=${token}`;
        document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
        await flushAsyncWork();

        const banner = refs.navigationPhaseBarEl!;
        const feedback = [
          refs.liveAnnouncerEl.textContent,
          refs.statusEl.textContent,
          banner.textContent
        ];
        for (const message of feedback) {
          expect.soft(message).not.toContain(token);
        }
        expect(refs.liveAnnouncerEl.textContent).toContain(route);
        if (outcome === 'success') {
          expect(refs.liveAnnouncerEl.textContent).toContain(`Opened ${route}`);
          expect(banner.hidden).toBe(true);
        } else {
          for (const message of feedback) {
            expect(message).toContain(
              outcome === 'timeout' ? 'error sending request' : 'No deterministic Waves fixture'
            );
            expect(message).toContain(route);
          }
          expect(banner.hidden).toBe(false);
        }
      } finally {
        controller.dispose();
      }
    }
  );

  it('shows a fetch failure of a kind other than an unavailable transport', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    vi.mocked(hostClient.fetchDeck).mockResolvedValue(gatewayTimeoutResponse() as never);
    const controller = new BrowserController(hostClient as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });

    refs.fetchUrlInput.value = 'http://example.test/network.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();

    expect(presenter.getStrip()).toEqual({
      word: 'failed',
      text: WAVES_COPY.status.fetchFailed('gateway timed out'),
      level: 'error'
    });
    expect(presenter.getSessionState().lastError).toBe('gateway timed out');
  });

  it('consumes Backspace on a refocused PIN after a failed POST', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    await flushAsyncWork();

    vi.mocked(hostClient.fetchDeck).mockClear();
    vi.mocked(hostClient.engineNavigateBackFrame).mockClear();
    vi.mocked(hostClient.engineHandleInputFrame).mockResolvedValueOnce(
      frame(
        {
          activeCardId: 'login',
          focusedLinkIndex: 1,
          externalNavigationIntent: 'http://example.test/login',
          externalNavigationRequestPolicy: {
            postContext: {
              sameDeck: false,
              contentType: 'application/x-www-form-urlencoded',
              payload: 'pin='
            }
          }
        },
        { draw: [{ type: 'text', x: 0, y: 0, text: 'PIN: ••••' }] }
      )
    );
    vi.mocked(hostClient.fetchDeck).mockResolvedValueOnce(gatewayTimeoutResponse() as never);

    controllerPrivates(controller).keyboardIntentRouter.handleWindowKeydown(
      new KeyboardEvent('keydown', { key: 'Enter' })
    );
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(hostClient.fetchDeck).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', url: 'http://example.test/login' })
    );
    expect(presenter.getSessionState().navigationStatus).toBe('error');

    vi.mocked(hostClient.engineBeginFocusedInputEditFrame).mockResolvedValueOnce(
      frame(
        {
          activeCardId: 'login',
          focusedLinkIndex: 1,
          focusedInputEditName: 'pin',
          focusedInputEditValue: '••••'
        },
        { draw: [{ type: 'text', x: 0, y: 0, text: 'PIN: ••••' }] }
      )
    );
    const masked = frame(
      {
        activeCardId: 'login',
        focusedLinkIndex: 1,
        focusedInputEditName: 'pin',
        focusedInputEditValue: '•••'
      },
      { draw: [{ type: 'text', x: 0, y: 0, text: 'PIN: •••' }] }
    );
    masked.presentation = {
      ...masked.presentation,
      rows: [{ index: 0, segments: [{ type: 'text', x: 0, text: 'PIN: •••' }] }]
    };
    vi.mocked(hostClient.engineSetFocusedInputEditDraftFrame).mockResolvedValueOnce(masked);

    const backspace = new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true });
    controllerPrivates(controller).keyboardIntentRouter.handleWindowKeydown(backspace);
    await controllerPrivates(controller).keyboardIntentRouter.whenIdle();

    expect(backspace.defaultPrevented).toBe(true);
    expect(hostClient.engineBeginFocusedInputEditFrame).toHaveBeenCalledTimes(1);
    expect(hostClient.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledWith({ value: '•••' });
    expect(hostClient.engineNavigateBackFrame).not.toHaveBeenCalled();
    expect(refs.viewportEl.textContent).toBe('PIN: •••');
  });

  it('words a malformed-deck-payload failure distinctly from a network failure', async () => {
    // U2: a fetch that succeeded but returned no usable WML must not read
    // like a network-layer "fetch failed": the strip says "Deck parse failed".
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    vi.mocked(hostClient.fetchDeck).mockResolvedValue({
      ok: true,
      status: 200,
      finalUrl: 'http://example.test/network.wml',
      contentType: 'text/vnd.wap.wml',
      wml: undefined,
      timingMs: { encode: 0, udpRtt: 0, decode: 0 },
      engineDeckInput: undefined
    } as never);
    const controller = new BrowserController(hostClient as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });

    refs.fetchUrlInput.value = 'http://example.test/network.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();

    const expectedMessage = WAVES_COPY.status.deckParseFailed('The reply was empty.');
    expect(presenter.getStrip()).toMatchObject({ text: expectedMessage, level: 'error' });
    expect(refs.statusMessages.at(-1)).toBe(expectedMessage);
  });

  it('surfaces a WBXML decode failure as a deck parse error', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const targetUrl = 'http://example.test/deck.wmlc';
    vi.mocked(hostClient.fetchDeck).mockResolvedValue(
      wbxmlDecodeFailureResponse(targetUrl) as never
    );
    const controller = new BrowserController(hostClient as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });

    refs.fetchUrlInput.value = targetUrl;
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();

    const expectedMessage = WAVES_COPY.status.deckParseFailed('WML public ID mismatch');
    expect(presenter.getStrip()).toMatchObject({ text: expectedMessage, level: 'error' });
    expect(refs.statusMessages.at(-1)).toBe(expectedMessage);
    expect(presenter.getSessionState()).toMatchObject({
      navigationStatus: 'error',
      lastError: 'WML public ID mismatch'
    });
  });

  it('shows a delayed in-progress hint for a slow network navigation but not for the enabling mode-switch load', async () => {
    // U1: repeat navigations (not just the very first render) get an
    // in-progress indicator once they run past the short delay threshold.
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const hostClient = createHostClient();
      const controller = new BrowserController(hostClient as never, presenter, refs);

      await controller.init('<wml><card id="seed"/></wml>');
      // The periodic engine timer tick is irrelevant to this test and its
      // mocked engineAdvanceTimeMsFrame response would otherwise trigger an
      // unrelated re-render mid-delay, incidentally canceling the pending
      // indicator this test is trying to observe.
      controllerPrivates(controller).timerRuntime.stop();
      await controllerPrivates(controller).setRunMode('event', 'network', {
        loadLocalOnEnter: false
      });
      // setRunMode kicks off the startup network probe, which also calls
      // hostClient.fetchDeck -- let that settle against the default (fast,
      // successful) mock before installing the pending mock below, so it
      // doesn't steal the mockImplementationOnce meant for the button click.
      await vi.advanceTimersByTimeAsync(0);

      let resolveFetch: (() => void) | undefined;
      vi.mocked(hostClient.fetchDeck).mockImplementationOnce(
        (request: { url: string }) =>
          new Promise((resolve) => {
            resolveFetch = () =>
              resolve({
                ok: true,
                status: 200,
                finalUrl: request.url,
                contentType: 'text/vnd.wap.wml',
                wml: '<wml><card id="home"><p>ok</p></card></wml>',
                timingMs: { encode: 0, udpRtt: 0, decode: 0 },
                engineDeckInput: {
                  wmlXml: '<wml><card id="home"><p>ok</p></card></wml>',
                  baseUrl: request.url,
                  contentType: 'text/vnd.wap.wml'
                }
              });
          })
      );

      refs.fetchUrlInput.value = 'http://example.test/slow.wml';
      const statusBeforeNavigation = refs.statusMessages.at(-1);
      document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
      // Flush the microtask/zero-delay-timer chain up to (but not through)
      // the still-pending fetchDeck call, so beginNavigationProgress() has
      // already been invoked and its delay timer scheduled.
      await vi.advanceTimersByTimeAsync(0);

      expect(refs.navigationPhaseBarEl?.hidden).toBe(true);
      expect(refs.statusMessages.at(-1)).toBe(statusBeforeNavigation);
      expect(refs.navigationPhaseBarEl?.querySelector('#navigation-phase-label')?.textContent).toBe(
        'Connecting'
      );
      expect(document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.textContent).toBe(
        WAVES_COPY.shell.stop
      );

      // Still well under the delay threshold: no indicator yet.
      await vi.advanceTimersByTimeAsync(50);
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);

      // Past the delay threshold and the fetch still hasn't resolved.
      await vi.advanceTimersByTimeAsync(200);
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(true);
      expect(refs.viewportEl.querySelector('.viewport-navigation-hint')).not.toBeNull();

      resolveFetch?.();
      // Still under fake timers here -- flushAsyncWork's real setTimeout(0)
      // would never fire, so drain via the fake-timer equivalent instead.
      await vi.advanceTimersByTimeAsync(0);

      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
      expect(refs.viewportEl.querySelector('.viewport-navigation-hint')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tracks back-button availability from host history in network mode', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const hostClient = createHostClient();
    const controller = new BrowserController(hostClient as never, presenter, refs);

    await controller.init('<wml><card id="seed"/></wml>');
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    const backBtn = document.querySelector<HTMLButtonElement>('#btn-back');
    // No page has been fetched yet in this mode -- nothing to go back to.
    expect(backBtn?.disabled).toBe(false);
    expect(backBtn?.dataset.historyAvailable).toBe('false');

    refs.fetchUrlInput.value = 'http://example.test/page-one.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();
    // Still the first page fetched in this mode -- nothing before it yet.
    expect(backBtn?.disabled).toBe(false);
    expect(backBtn?.dataset.historyAvailable).toBe('false');

    refs.fetchUrlInput.value = 'http://example.test/page-two.wml';
    document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
    await flushAsyncWork();
    expect(backBtn?.disabled).toBe(false);
    expect(backBtn?.dataset.historyAvailable).toBe('true');
  });
});

it('switches Go to Stop only while a network fetch is cancellable', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const hostClient = createHostClient();
  const controller = new BrowserController(hostClient as never, presenter, refs);

  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(hostClient.fetchDeck).mockClear();

  let resolveFetch: ((response: FetchResponse) => void) | undefined;
  vi.mocked(hostClient.fetchDeck).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
  );
  const committedAddress = refs.fetchUrlInput.value;
  refs.fetchUrlInput.value = 'http://example.test/coalesced.wml';
  const fetchButton = document.querySelector<HTMLButtonElement>('#btn-fetch-url');
  fetchButton?.click();
  await flushAsyncWork();

  expect(hostClient.fetchDeck).toHaveBeenCalledTimes(1);
  expect(hostClient.cancelFetch).not.toHaveBeenCalled();
  expect(fetchButton?.textContent).toBe(WAVES_COPY.shell.stop);
  expect(fetchButton?.dataset.navigationAction).toBe('stop');

  fetchButton?.click();
  await flushAsyncWork();

  expect(hostClient.cancelFetch).toHaveBeenCalledTimes(1);
  expect(fetchButton?.textContent).toBe(WAVES_COPY.shell.go);
  expect(fetchButton?.dataset.navigationAction).toBe('go');
  expect(refs.fetchUrlInput.value).toBe(committedAddress);

  resolveFetch?.(fetchOk({ finalUrl: 'http://example.test/coalesced.wml' }));
  await flushAsyncWork();
});

it('shows Details repeatedly before retrying a categorized failure exactly once', async () => {
  document.body.innerHTML = '<div id="app"></div>';
  const refs = mountBrowserShell('', 'local');
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const hostClient = createHostClient();
  const controller = new BrowserController(hostClient as never, presenter, refs);

  await controller.init('<wml><card id="seed"><p>stable</p></card></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  const committedRender = presenter.getRenderList();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(hostClient.fetchDeck).mockClear();
  vi.mocked(hostClient.fetchDeck)
    .mockResolvedValueOnce(
      fetchOk({
        ok: false,
        status: 504,
        finalUrl: 'wap://example.test/failing.wml',
        contentType: 'text/plain',
        error: { code: 'GATEWAY_TIMEOUT', message: 'gateway timed out' },
        wml: undefined,
        engineDeckInput: undefined
      }) as Awaited<ReturnType<typeof hostClient.fetchDeck>>
    )
    .mockResolvedValueOnce(
      fetchOk({
        finalUrl: 'wap://example.test/failing.wml'
      }) as Awaited<ReturnType<typeof hostClient.fetchDeck>>
    );

  refs.fetchUrlInput.value = 'wap://example.test/failing.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();

  expect(refs.navigationPhaseBarEl?.dataset.navigationState).toBe('error');
  expect(refs.navigationPhaseBarEl?.querySelector('#navigation-error-title')?.textContent).toBe(
    'gateway · GATEWAY_TIMEOUT'
  );
  expect(
    refs.navigationPhaseBarEl?.querySelector('#navigation-correlation-id')?.textContent
  ).toMatch(/^Request waves-navigation-\d+-1$/);
  expect(presenter.getRenderList()).toEqual(committedRender);

  for (let activation = 0; activation < 2; activation++) {
    document.querySelector<HTMLButtonElement>('#btn-navigation-details')?.click();
    await flushAsyncWork();
    expect(refs.devDrawerEl.open).toBe(true);
    expect(document.activeElement?.getAttribute('data-devtools-value')).toBe('navigation-status');
    expect(document.activeElement?.textContent).toBe('error');
    expect(presenter.getRenderList()).toEqual(committedRender);
  }
  expect(hostClient.fetchDeck).toHaveBeenCalledTimes(1);
  document.querySelector<HTMLButtonElement>('#btn-navigation-retry')?.click();
  await flushAsyncWork();

  expect(hostClient.fetchDeck).toHaveBeenCalledTimes(2);
  expect(vi.mocked(hostClient.fetchDeck).mock.calls[1]?.[0]).toMatchObject({
    url: 'wap://example.test/failing.wml',
    method: 'GET'
  });
  expect(refs.navigationPhaseBarEl?.hidden).toBe(true);
  expect(presenter.getSessionState().navigationStatus).toBe('loaded');
});

it('projects committed local decks and raw debug loads into distinct persistence outcomes', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const hostClient = createHostClient();
  const onSafeSessionCommitted = vi.fn();
  const onUnsafeSessionCommitted = vi.fn();
  const controller = new BrowserController(hostClient as never, presenter, refs, {
    onSafeSessionCommitted,
    onUnsafeSessionCommitted
  });

  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();

  expect(onSafeSessionCommitted).toHaveBeenCalledWith({
    kind: 'local-example',
    exampleId: defaultLocalDeckExample().key,
    fragment: '#default-home'
  });

  document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
  await flushAsyncWork();

  expect(onUnsafeSessionCommitted).toHaveBeenCalledOnce();

  const safeCommitCount = onSafeSessionCommitted.mock.calls.length;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
  await flushAsyncWork();

  expect(onSafeSessionCommitted).toHaveBeenCalledTimes(safeCommitCount);
  expect(onUnsafeSessionCommitted).toHaveBeenCalledTimes(2);
});

// The address that loaded before is not where these decks are from. To restore it with their card would fail.
it.each(['pasted WML', 'pasted WML over a failed address', 'a bundled deck'])(
  'saves no session for the keys of %s on the Network route',
  async (deck) => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const host = createHostClient();
    const saved: (string | null)[] = [];
    const controller = new BrowserController(host as never, presenter, refs, {
      onSafeSessionCommitted: (session) =>
        void saved.push(session.kind === 'network-get' ? session.url : session.exampleId),
      onUnsafeSessionCommitted: () => void saved.push(null)
    });
    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    const choose = async (mode: string) => {
      refs.runModeSelectEl.value = mode;
      refs.runModeSelectEl.dispatchEvent(new Event('change'));
      await flushAsyncWork();
    };
    const click = async (element?: HTMLElement | null) => {
      element!.click();
      await flushAsyncWork();
    };
    const button = (id: string) => document.querySelector<HTMLButtonElement>(id);
    const visit = async (url: string) => {
      refs.fetchUrlInput.value = url;
      await click(button('#btn-fetch-url'));
    };
    const key = async (activeCardId: string, baseUrl: string) => {
      host.engineHandleInputFrame.mockResolvedValueOnce(frame({ activeCardId, baseUrl }));
      await click(button('#btn-down'));
    };
    await choose('network');
    await visit('http://example.test/a.wml');
    expect(saved.at(-1)).toBe('http://example.test/a.wml#loaded-home');
    saved.length = 0;

    if (deck === 'a bundled deck') {
      await choose('local');
      await click(refs.loadLocalBtnEl);
      await choose('network');
    } else {
      if (deck.endsWith('a failed address')) {
        host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
        await visit('http://example.test/b.wml');
      }
      refs.baseUrlInput.value = 'http://raw.test/';
      await click(button('#btn-load-context'));
    }
    for (const card of ['two', 'three']) {
      await key(card, 'http://raw.test/');
      expect(presenter.getSnapshot()?.activeCardId).toBe(card);
    }
    // Not even for a moment.
    expect(saved).toEqual([deck === 'a bundled deck' ? defaultLocalDeckExample().key : null]);

    // The next address is one to restore again.
    await visit('http://example.test/c.wml');
    expect(saved.at(-1)).toBe('http://example.test/c.wml#loaded-home');
    await key('four', 'http://example.test/c.wml');
    expect(saved.at(-1)).toBe('http://example.test/c.wml#four');
  }
);

it('loading raw WML cancels a slow navigation without waiting for its host response', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const host = createHostClient();
  const controller = new BrowserController(host as never, presenter, refs);
  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  let resolveFetch: ((response: FetchResponse) => void) | undefined;
  vi.mocked(host.fetchDeck).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
  );
  refs.fetchUrlInput.value = 'http://example.test/slow.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();
  refs.wmlInput.value = '<wml><card id="raw"/></wml>';
  refs.baseUrlInput.value = 'http://example.test/raw.wml';
  document.querySelector<HTMLButtonElement>('#btn-load-context')?.click();
  await flushAsyncWork();
  expect(host.cancelFetch).toHaveBeenCalledOnce();
  expect(host.engineLoadDeckContextFrame).toHaveBeenLastCalledWith({
    wmlXml: refs.wmlInput.value,
    baseUrl: refs.baseUrlInput.value,
    contentType: 'text/vnd.wap.wml'
  });
  expect(presenter.getSessionState().finalUrl).toBe(refs.baseUrlInput.value);
  resolveFetch?.(fetchOk({ finalUrl: 'http://example.test/slow.wml' }));
  await flushAsyncWork();
  expect(presenter.getSessionState().finalUrl).toBe(refs.baseUrlInput.value);
  controller.dispose();
});

it('Back cancels a slow address navigation without waiting for its host response', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const host = createHostClient();
  const controller = new BrowserController(host as never, presenter, refs);
  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(host.fetchDeck).mockImplementationOnce(() => new Promise(() => {}));
  refs.fetchUrlInput.value = 'http://example.test/slow.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();
  document.querySelector<HTMLButtonElement>('#btn-back')?.click();
  await flushAsyncWork();
  expect(host.cancelFetch).toHaveBeenCalledOnce();
  expect(host.engineNavigateBackFrame).toHaveBeenCalledOnce();
  controller.dispose();
});

it('Enter on a new address supersedes a slow fetch without waiting for its host response', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const host = createHostClient();
  const controller = new BrowserController(host as never, presenter, refs);
  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(host.fetchDeck).mockImplementationOnce(() => new Promise(() => {}));
  refs.fetchUrlInput.value = 'http://example.test/slow.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();
  refs.fetchUrlInput.value = 'http://example.test/good.wml';
  refs.fetchUrlInput.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
  );
  await flushAsyncWork();
  expect(host.cancelFetch).toHaveBeenCalledOnce();
  expect(host.fetchDeck).toHaveBeenLastCalledWith(
    expect.objectContaining({ url: 'http://example.test/good.wml' })
  );
  controller.dispose();
});

it('keyboard Back cancels a slow navigation without waiting for its host response', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const host = createHostClient();
  const controller = new BrowserController(host as never, presenter, refs);
  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(host.fetchDeck).mockImplementationOnce(() => new Promise(() => {}));
  refs.fetchUrlInput.value = 'http://example.test/slow.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }));
  await flushAsyncWork();
  expect(host.cancelFetch).toHaveBeenCalledOnce();
  expect(host.engineNavigateBackFrame).toHaveBeenCalledOnce();
  controller.dispose();
});

it('does not cancel a slow navigation when Backspace targets a focused input', async () => {
  const refs = createRefs();
  const presenter = new BrowserPresenter(refs, initialSession, 20);
  const host = createHostClient();
  const focused = frame({ activeCardId: 'home' });
  focused.presentation = {
    ...focused.presentation,
    focus: { index: 0, focusId: 'pin', targetKind: 'input' }
  };
  vi.mocked(host.engineLoadDeckContextFrame).mockResolvedValue(focused);
  const controller = new BrowserController(host as never, presenter, refs);
  await controller.init('<wml><card id="seed"/></wml>');
  controllerPrivates(controller).timerRuntime.stop();
  await controllerPrivates(controller).setRunMode('event', 'network', { loadLocalOnEnter: false });
  await flushAsyncWork();
  vi.mocked(host.fetchDeck).mockImplementationOnce(() => new Promise(() => {}));
  refs.fetchUrlInput.value = 'http://example.test/slow.wml';
  document.querySelector<HTMLButtonElement>('#btn-fetch-url')?.click();
  await flushAsyncWork();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }));
  await flushAsyncWork();
  expect(host.cancelFetch).not.toHaveBeenCalled();
  controller.dispose();
});

describe('network toolbar navigation', () => {
  async function networkToolbar() {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const host = createHostClient();
    const controller = new BrowserController(host as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    controllerPrivates(controller).timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    const click = async (id: string) => {
      document.querySelector<HTMLButtonElement>(id)!.click();
      await flushAsyncWork();
    };
    const visit = async (url: string) => {
      refs.fetchUrlInput.value = url;
      await click('#btn-fetch-url');
    };
    return { refs, presenter, host, click, visit };
  }

  it.each(['login', 'register'])('follows the authored Home task from %s once', async (form) => {
    const { presenter, host, click, visit } = await networkToolbar();
    const home = 'http://origin.test/';
    await visit(home + form);
    host.engineNavigateBackFrame.mockResolvedValueOnce(
      frame({
        activeCardId: form,
        lastBackNavigationHandled: true,
        externalNavigationIntent: home
      })
    );
    host.fetchDeck.mockClear();
    await click('#btn-back');
    expect(host.fetchDeck.mock.calls.map(([request]) => request.url)).toEqual([home]);
    expect(presenter.getSessionState()).toMatchObject({
      finalUrl: home,
      activeCardId: 'loaded-home'
    });
  });

  it.each([
    ['http://fixtures.test/examples/basic.wml', '#next'],
    ['http://origin.test/', '#menu'],
    ['http://origin.test/about', '']
  ])('reloads %s with its explicit fragment "%s"', async (url, fragment) => {
    const { refs, host, click, visit } = await networkToolbar();
    const target = url + fragment;
    const fetch = host.fetchDeck.getMockImplementation()!;
    host.fetchDeck.mockImplementation(() => fetch({ url }));
    await visit(target);
    expect(host.engineLoadDeckContextFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({ navigationUrl: target })
    );
    await click('#btn-reload');
    expect(host.engineLoadDeckContextFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({ navigationUrl: target })
    );
    expect(refs.fetchUrlInput.value).toBe(target);
  });

  it('retains failed Back history and retires the failure on Retry', async () => {
    const { presenter, host, click, visit } = await networkToolbar();
    const about = 'http://origin.test/about';
    await visit(about);
    await visit('http://origin.test/e2e/recovery.wml');
    const index = presenter.getSessionState().historyIndex;
    host.fetchDeck.mockRejectedValueOnce(new Error('Failed to fetch'));
    await click('#btn-back');
    expect(presenter.getSessionState()).toMatchObject({
      historyIndex: index,
      navigationStatus: 'error'
    });
    expect(document.querySelector<HTMLButtonElement>('#btn-back')?.dataset.historyAvailable).toBe(
      'true'
    );
    expect.soft(presenter.getStatus()).toBe(WAVES_COPY.status.fetchFailed('Failed to fetch'));
    expect(presenter.getStrip()).toMatchObject({ word: 'failed', level: 'error' });
    await click('#btn-navigation-retry');
    expect(presenter.getSessionState()).toMatchObject({ finalUrl: about, historyIndex: 0 });
    expect.soft(presenter.getStatus()).toBe(WAVES_COPY.status.navigateBackBrowser);
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'routine' });
    await click('#btn-back');
    expect(presenter.getStatus()).toBe(WAVES_COPY.status.navigateBackNone);
  });
});

// Each frame of the engine repeats the link that waits, until it is told to forget it or another link takes its place.
describe('a request that failed on the Network route', () => {
  const origin = 'http://origin.test/';
  const post = (value: string) => ({
    requestIntent: {
      method: 'post' as const,
      enctype: 'application/x-www-form-urlencoded',
      sendReferer: false,
      sameDeck: false,
      postFields: [{ name: 'n', value }]
    }
  });
  const open = async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const host = createHostClient();
    const controller = new BrowserController(host as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    const { timerRuntime, keyboardIntentRouter } = controllerPrivates(controller);
    timerRuntime.stop();
    await controllerPrivates(controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    const load = async (url: string) => {
      refs.fetchUrlInput.value = url;
      await click('#btn-fetch-url');
    };
    const click = async (id: string) => {
      document.querySelector<HTMLButtonElement>(id)!.click();
      await flushAsyncWork();
    };
    // What OK runs, and what waits since.
    const engine: Record<'ok' | 'waiting', { url: string; value?: string } | undefined> = {
      ok: { url: `${origin}gone` },
      waiting: undefined
    };
    const says = async (field: Parameters<typeof frame>[0] = {}) =>
      frame({
        ...field,
        activeCardId: 'loaded-home',
        baseUrl: origin,
        lastBackNavigationHandled: true,
        externalNavigationIntent: engine.waiting?.url,
        externalNavigationRequestPolicy:
          engine.waiting?.value === undefined ? undefined : post(engine.waiting.value)
      });
    await load(origin);
    host.engineHandleInputFrame.mockImplementation((({
      event
    }: {
      event: { type: string; key?: string };
    }) => {
      if (event.key === 'enter') engine.waiting = engine.ok;
      return says();
    }) as never);
    host.engineClearExternalNavigationIntentFrame.mockImplementation(async () => {
      engine.waiting = undefined;
      return says();
    });
    host.engineNavigateBackFrame.mockImplementation(() => says());
    host.engineAdvanceTimeMsFrame.mockImplementation(() => says());
    const edit = () => says({ focusedInputEditName: 'n', focusedInputEditValue: 'AB' });
    host.engineBeginFocusedInputEditFrame.mockImplementation(edit);
    host.engineSetFocusedInputEditDraftFrame.mockImplementation(edit);
    host.fetchDeck.mockClear();
    host.fetchDeck.mockResolvedValue(gatewayTimeoutResponse());
    const sent = () =>
      host.fetchDeck.mock.calls.map(
        ([request]) => request.url.slice(origin.length) || 'the deck itself'
      );
    const key = async (name: string) => {
      keyboardIntentRouter.handleWindowKeydown(new KeyboardEvent('keydown', { key: name }));
      await flushAsyncWork();
    };
    const tick = () => controllerPrivates(controller).tickEngineTimerRuntime();
    return { refs, presenter, host, engine, load, click, key, tick, sent };
  };

  it.each([
    ['a link', undefined],
    ['a form', 'AB']
  ])('%s is sent again by Retry, and by no key, click, edit or timer', async (_name, value) => {
    const { refs, presenter, host, engine, click, key, tick, sent } = await open();
    engine.ok = { url: `${origin}gone`, value };
    await click('#btn-enter');
    expect(sent()).toEqual(['gone']);
    for (const id of ['#btn-down', '#btn-up', '#btn-enter', '#btn-back']) await click(id);
    for (const name of ['ArrowDown', 'Enter', 'x', 'Backspace']) await key(name);
    refs.viewportEl.querySelector('canvas')!.dispatchEvent(new WheelEvent('wheel', { deltaY: 1 }));
    await flushAsyncWork();
    await tick();
    expect(sent()).toEqual(['gone']);
    expect(presenter.getSessionState().navigationStatus).toBe('error');
    // The engine keeps the link for as long as its failure stands.
    expect(host.engineClearExternalNavigationIntentFrame).not.toHaveBeenCalled();
    await click('#btn-navigation-retry');
    expect(sent()).toEqual(['gone', 'gone']);
    expect(host.fetchDeck.mock.calls[1]![0]).toMatchObject({
      method: value === undefined ? 'GET' : 'POST'
    });
  });

  it('another link, and a form with another value, are other requests', async () => {
    const { engine, click, sent } = await open();
    await click('#btn-enter');
    for (const ok of [
      { url: `${origin}other` },
      { url: `${origin}form`, value: 'AB' },
      { url: `${origin}form`, value: 'ABC' }
    ]) {
      engine.ok = ok;
      await click('#btn-enter');
      await click('#btn-down');
    }
    expect(sent()).toEqual(['gone', 'other', 'form', 'form']);
  });

  it('stays unsent after another address has failed', async () => {
    const { load, click, tick, sent } = await open();
    await click('#btn-enter');
    await load(`${origin}address`);
    await click('#btn-down');
    await tick();
    expect(sent()).toEqual(['gone', 'address']);
  });

  it('is a new request once the failure was dismissed, and only for OK', async () => {
    const { presenter, click, key, tick, sent } = await open();
    await click('#btn-enter');
    await click('#btn-navigation-return');
    await click('#btn-down');
    await key('x');
    await tick();
    await click('#btn-back');
    expect(sent()).toEqual(['gone']);
    expect(presenter.getSnapshot()?.externalNavigationIntent).toBeUndefined();
    await click('#btn-enter');
    expect(sent()).toEqual(['gone', 'gone']);
  });
});

describe('status strip', () => {
  const deckUrl = defaultLocalDeckExample().baseUrl;
  const onDeck = (overrides: Parameters<typeof frame>[0] = {}) =>
    frame({ activeCardId: 'default-home', baseUrl: deckUrl, ...overrides });
  const emptyRefusal = "Input 'username' rejected: empty value is not allowed";

  async function bundled() {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const host = createHostClient();
    const controller = new BrowserController(host as never, presenter, refs);
    await controller.init('<wml><card id="seed"/></wml>');
    const { timerRuntime, keyboardIntentRouter } = controllerPrivates(controller);
    timerRuntime.stop();
    const click = async (id: string) => {
      document.querySelector<HTMLButtonElement>(id)!.click();
      await flushAsyncWork();
    };
    const press = async (key: string) => {
      keyboardIntentRouter.handleWindowKeydown(new KeyboardEvent('keydown', { key }));
      await flushAsyncWork();
    };
    // Puts the field that the refusal is about on screen, open and empty.
    const edit = { focusedInputEditName: 'username', focusedInputEditValue: '' };
    const openField = async () => {
      host.engineHandleInputFrame.mockResolvedValueOnce(onDeck(edit));
      await click('#btn-enter');
    };
    const type = async (focusedInputEditValue: string) => {
      host.engineSetFocusedInputEditDraftFrame.mockResolvedValueOnce(
        onDeck({ ...edit, focusedInputEditValue })
      );
      await press(focusedInputEditValue.slice(-1));
    };
    return { refs, presenter, host, controller, click, press, edit, openField, type };
  }
  async function network() {
    const shell = await bundled();
    await controllerPrivates(shell.controller).setRunMode('event', 'network', {
      loadLocalOnEnter: false
    });
    await flushAsyncWork();
    const visit = async (url: string) => {
      shell.refs.fetchUrlInput.value = url;
      await shell.click('#btn-fetch-url');
    };
    return { ...shell, visit };
  }

  // What the docked Tools panel says about the last command pressed there. Null while the line is hidden.
  const toolsResult = (refs: BrowserShellRefs) =>
    refs.toolsResultEl!.hidden ? null : refs.toolsResultEl!.querySelector('samp')?.textContent;
  const healthy = WAVES_COPY.status.health('ok');

  // What every command of the Tools panel answers, apart from the events capture and Open in Window.
  const TOOLS_RESULTS = [
    ['#btn-health', healthy],
    ['#btn-render', WAVES_COPY.status.renderedCurrentCard],
    ['#btn-snapshot', WAVES_COPY.status.snapshotRefreshed],
    ['#btn-clear-intent', WAVES_COPY.status.clearedExternalIntent],
    ['#btn-export-timeline', WAVES_COPY.status.exportedTimeline],
    ['#btn-clear-timeline', WAVES_COPY.status.clearedTimeline]
  ] as const;

  it('shows a Tools result on the strip while a failed load is on the bar', async () => {
    const { refs, presenter, host, click, visit } = await network();
    host.engineRenderFrame.mockResolvedValue(onDeck());
    host.engineClearExternalNavigationIntentFrame.mockResolvedValue(onDeck());
    vi.spyOn(presenter, 'exportTimeline').mockReturnValue();
    const bar = refs.navigationPhaseBarEl!;
    for (const [button, result] of TOOLS_RESULTS) {
      host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
      await visit('http://example.test/network.wml');
      expect(presenter.getStrip()).toMatchObject({ word: 'failed', level: 'error' });
      expect(bar.hasAttribute('data-repeats-status')).toBe(true);
      await click(button);
      expect(presenter.getStrip()).toEqual({ word: 'failed', text: result, level: 'routine' });
      expect(bar.hasAttribute('data-repeats-status')).toBe(false);
      expect(bar.querySelector('#navigation-error-message')?.textContent).toBe(
        WAVES_COPY.status.fetchFailed('gateway timed out')
      );
      expect(toolsResult(refs)).toBeNull();
    }
    await visit('http://example.test/other.wml');
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'routine' });
    expect(toolsResult(refs)).toBeNull();
  });

  // The user presses a Tools button, and something else that is answered first. The result is then late, and
  // gives way to what `stands` by then if that is more important, so the panel shows it.
  const late = async (
    { presenter, click }: Awaited<ReturnType<typeof bundled>>,
    call: { mockImplementationOnce: (answer: () => Promise<never>) => unknown },
    button: string,
    answer: unknown,
    stands: () => void = () => undefined
  ) => {
    let finish = (): void => undefined;
    call.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(answer as never)))
    );
    await click(button);
    presenter.setStatus(presenter.startAction(), 'Library opened.');
    stands();
    finish();
    await flushAsyncWork();
  };

  it('shows a late Tools result in the panel while a more important message holds the strip', async () => {
    const shell = await network();
    const { refs, presenter, host, visit } = shell;
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    const failure = presenter.getStrip();
    const fail = () => presenter.setStatus('event', failure.text, 'error', 'navigation');
    for (const [call, button, answer, result] of [
      [host.health, '#btn-health', 'ok', healthy],
      [host.engineRenderFrame, '#btn-render', onDeck(), WAVES_COPY.status.renderedCurrentCard],
      [host.engineRenderFrame, '#btn-snapshot', onDeck(), WAVES_COPY.status.snapshotRefreshed],
      [
        host.engineClearExternalNavigationIntentFrame,
        '#btn-clear-intent',
        onDeck(),
        WAVES_COPY.status.clearedExternalIntent
      ]
    ] as const) {
      await late(shell, call, button, answer, fail);
      expect(toolsResult(refs)).toBe(result);
      expect(refs.navigationPhaseBarEl?.hasAttribute('data-repeats-status')).toBe(true);
      // Nothing else that is outranked appears there.
      presenter.setStatus('event', 'Library opened.');
      expect(toolsResult(refs)).toBe(result);
      expect(presenter.getStrip()).toEqual(failure);
    }
    await visit('http://example.test/other.wml');
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'routine' });
    expect(toolsResult(refs)).toBeNull();
  });

  it('leaves a Tools result to the strip when the strip can show it', async () => {
    const shell = await bundled();
    const { refs, presenter, host, click } = shell;
    await click('#btn-health');
    expect(presenter.getStrip().text).toBe(healthy);
    expect(toolsResult(refs)).toBeNull();
    // Once it has been on the strip it does not come back in the panel.
    presenter.setStatus('event', 'Error: something else');
    expect(toolsResult(refs)).toBeNull();
    // A command that fails is an error, so the strip shows that too, in place of the result before it.
    await late(shell, host.health, '#btn-health', 'ok', () =>
      presenter.setStatus('event', 'Error: something else')
    );
    expect(toolsResult(refs)).toBe(healthy);
    host.health.mockRejectedValueOnce(new Error('no host'));
    await click('#btn-health');
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.error('no host'));
    expect(toolsResult(refs)).toBeNull();
    // Whatever stands, the next answer is on the strip.
    await click('#btn-health');
    expect(presenter.getStrip().text).toBe(healthy);
    expect(toolsResult(refs)).toBeNull();
  });

  it('shows a Tools result over a gateway warning, and a late one in the panel', async () => {
    const shell = await bundled();
    const { refs, presenter, host, click } = shell;
    const warning = WAVES_COPY.status.gatewayCheckFailed('wap://a.test/', 'offline');
    const warn = () => presenter.setStatus('event', warning, 'notice', 'gateway-check');
    for (const [button, result] of [
      ['#btn-health', healthy],
      ['#btn-clear-timeline', WAVES_COPY.status.clearedTimeline]
    ] as const) {
      warn();
      await click(button);
      expect(presenter.getStrip()).toMatchObject({ text: result, level: 'routine' });
      expect(toolsResult(refs)).toBeNull();
    }
    await late(shell, host.health, '#btn-health', 'ok', warn);
    expect(presenter.getStrip()).toMatchObject({ text: warning, level: 'notice' });
    expect(toolsResult(refs)).toBe(healthy);
    // A bundled load is a new load too.
    refs.loadLocalBtnEl.click();
    await flushAsyncWork();
    expect(presenter.getStrip().level).toBe('routine');
    expect(toolsResult(refs)).toBeNull();
  });

  it('shows a Tools result in the separate window too, in place of the message that stands', async () => {
    const shell = await network();
    const { refs, presenter, host, click, visit } = shell;
    host.engineRenderFrame.mockResolvedValue(onDeck());
    const windowStatus = () => presenter.getDeveloperToolsState().hostStatus;
    const { gatewayCheckFailed, networkUnavailable, snapshotRefreshed } = WAVES_COPY.status;
    const warn = () =>
      presenter.setStatus(
        'event',
        gatewayCheckFailed('wap://a.test/', 'secret'),
        'notice',
        'gateway-check'
      );
    const warning = gatewayCheckFailed('wap://a.test/', networkUnavailable);

    warn();
    expect(windowStatus()).toBe(warning);
    await click('#btn-health');
    // The window still gets no more than it did: not what the host answered.
    expect(windowStatus()).toBe('Health: completed.');
    expect(presenter.getStrip().text).toBe(healthy);
    warn();
    expect(windowStatus()).toBe(warning);
    // Late, so the strip keeps the warning.
    await late(shell, host.engineRenderFrame, '#btn-snapshot', onDeck(), warn);
    expect(presenter.getStrip().level).toBe('notice');
    expect(windowStatus()).toBe(snapshotRefreshed);
    presenter.setStatus('event', 'Library opened.');
    expect(windowStatus()).toBe(snapshotRefreshed);
    expect(toolsResult(refs)).toBe(snapshotRefreshed);
    // An error on the strip is newer than the result, so the window shows that.
    presenter.setStatus('event', 'Error: boom');
    expect(windowStatus()).toBe('Error: Action failed.');
    expect(toolsResult(refs)).toBe(snapshotRefreshed);

    await visit('http://example.test/other.wml');
    expect(windowStatus()).toBe('Navigation: loaded');
    expect(toolsResult(refs)).toBeNull();
    await click('#btn-health');
    expect(presenter.getStrip().text).toBe(healthy);
    expect(windowStatus()).toBe('Health: completed.');

    warn();
    expect(windowStatus()).toBe(warning);
    await click('#btn-render');
    expect(windowStatus()).toBe(WAVES_COPY.status.renderedCurrentCard);
    await visit('http://example.test/third.wml');
    expect(windowStatus()).toBe('Navigation: loaded');
  });

  it('shows a successful export after a failed one', async () => {
    // Review Focus 3
    vi.stubGlobal('isTauri', true);
    const save = vi.spyOn(timelineFileSave, 'saveTimelineFile');
    const { presenter, click } = await bundled();
    presenter.recordTimeline('snapshot', 'ok');
    save.mockRejectedValueOnce(new Error('Unable to save timeline.')).mockResolvedValueOnce(true);
    await click('#btn-export-timeline');
    expect(presenter.getStrip().level).toBe('error');
    await click('#btn-export-timeline');
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.exportedTimeline);
    save.mockRestore();
  });

  it('Dismiss replaces the failure', async () => {
    const { presenter, host, click, visit } = await network();
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    expect(presenter.getStrip()).toEqual({
      word: 'failed',
      text: WAVES_COPY.status.fetchFailed('gateway timed out'),
      level: 'error'
    });
    await click('#btn-navigation-return');
    expect(presenter.getStrip()).toMatchObject({
      text: WAVES_COPY.navigation.returnedToDeck,
      level: 'routine'
    });
  });

  it('Edit address shows its hint beside Failed, and the bar keeps the failure', async () => {
    const { refs, presenter, host, click, visit } = await network();
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    await click('#btn-navigation-change-route');
    expect(refs.liveAnnouncerEl.textContent).toBe(WAVES_COPY.navigation.chooseAnotherRoute);
    expect(presenter.getStrip()).toEqual({
      word: 'failed',
      text: WAVES_COPY.navigation.chooseAnotherRoute,
      level: 'routine'
    });
    const bar = refs.navigationPhaseBarEl!;
    expect(bar.hidden).toBe(false);
    expect(bar.querySelector('#navigation-error-message')?.textContent).toBe(
      WAVES_COPY.status.fetchFailed('gateway timed out')
    );
  });

  it('a new load clears the failure of the last one', async () => {
    const { presenter, host, visit } = await network();
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    await visit('http://example.test/other.wml');
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'routine' });
  });

  const STANDING = [
    ['nothing', () => undefined],
    ['a notice', (to: BrowserPresenter) => to.setStatus('event', 'Warning', 'notice')],
    ['an error', (to: BrowserPresenter) => to.setStatus('event', 'Error: standing')]
  ] as const;
  const alert = { lastScriptDialogRequests: [{ type: 'alert' as const, message: 'Hi' }] };
  const alerted = WAVES_COPY.status.scriptDialogAlert('Hi');
  const out = 'https://example.org/';
  const captured = WAVES_COPY.status.localExternalIntentCaptured(out);

  it.each(STANDING)('answers every kind of input in Bundled while %s stands', async (_, stand) => {
    const shell = await bundled();
    const { refs, presenter, host, click, press } = shell;
    host.engineNavigateBackFrame.mockResolvedValue(onDeck());
    const answers = async (run: () => Promise<void>, text: string) => {
      // The same card without an alert and without a waiting link, so that both are news.
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
      await click('#btn-down');
      stand(presenter);
      await run();
      expect(presenter.getStrip().text).toBe(text);
    };
    const says = (overrides: Parameters<typeof frame>[0], run: () => Promise<void>) => () => {
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem(overrides));
      return run();
    };
    for (const ok of [() => click('#btn-enter'), () => press('Enter'), () => clickRow(shell, 0)]) {
      await answers(says({ externalNavigationIntent: out }, ok), captured);
      await answers(says(alert, ok), alerted);
    }
    await answers(() => click('#btn-back'), WAVES_COPY.status.navigateBackNone);
    await answers(() => press('Backspace'), WAVES_COPY.status.keyboardBackNone);
    await answers(async () => {
      refs.loadLocalBtnEl.click();
      await flushAsyncWork();
    }, WAVES_COPY.status.loadedLocalDeck(defaultLocalDeckExample().label));
  });

  it.each(STANDING)('shows an alert on the Network route while %s stands', async (_, stand) => {
    const shell = await network();
    const { presenter, host, click, press, visit } = shell;
    const url = 'http://example.test/deck.wml';
    const on = (overrides: Parameters<typeof frame>[0] = {}) =>
      withItem({ activeCardId: 'loaded-home', baseUrl: url, ...overrides });
    await visit(url);
    for (const key of [
      () => click('#btn-enter'),
      () => press('ArrowDown'),
      () => clickRow(shell, 0)
    ]) {
      host.engineHandleInputFrame.mockResolvedValueOnce(on());
      await click('#btn-down');
      stand(presenter);
      host.engineHandleInputFrame.mockResolvedValueOnce(on(alert));
      await key();
      expect(presenter.getStrip()).toMatchObject({ text: alerted, level: 'notice' });
    }
    host.engineHandleInputFrame.mockResolvedValueOnce(on());
    await click('#btn-down');
    stand(presenter);
    host.engineNavigateBackFrame.mockResolvedValueOnce(
      on({ ...alert, lastBackNavigationHandled: true })
    );
    await click('#btn-back');
    expect(presenter.getStrip()).toMatchObject({ text: alerted, level: 'notice' });
  });

  // One action can say two things. That it worked is the less important one.
  it('does not hide what a deck says as it opens behind the news that it opened', async () => {
    const { refs, presenter, host, click, visit } = await network();
    const opens = (baseUrl: string) =>
      host.engineLoadDeckContextFrame.mockResolvedValueOnce(
        frame({ activeCardId: 'loaded-home', baseUrl, ...alert })
      );
    const quiet = () => visit('http://example.test/quiet.wml');
    await quiet();
    opens('http://example.test/loud.wml');
    await visit('http://example.test/loud.wml');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: alerted, level: 'notice' });

    await quiet();
    opens('http://raw.test/');
    refs.baseUrlInput.value = 'http://raw.test/';
    await click('#btn-load-context');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: alerted, level: 'notice' });
    // This is a Tools command, so the panel has room for the other half.
    expect(toolsResult(refs)).toBe(WAVES_COPY.status.rawWmlLoaded);

    await quiet();
    opens(deckUrl);
    refs.runModeSelectEl.value = 'local';
    refs.runModeSelectEl.dispatchEvent(new Event('change'));
    await flushAsyncWork();
    refs.loadLocalBtnEl.click();
    await flushAsyncWork();
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: alerted, level: 'notice' });
  });

  // A tick of the timer is under way when the user presses Health, whose host is slow. So when the timer's
  // message arrives, a command is running, and it is the last thing that the user did.
  it.each(['local', 'network'] as const)(
    'a timer’s message is no answer to a command that runs meanwhile, on the %s route',
    async (route) => {
      const shell =
        route === 'local' ? { ...(await bundled()), visit: undefined } : await network();
      const { presenter, host, controller, click, press } = shell;
      const on =
        route === 'local'
          ? onDeck
          : (overrides = {}) =>
              frame({ activeCardId: 'loaded-home', baseUrl: 'http://a.test/', ...overrides });
      await shell.visit?.('http://a.test/');
      host.engineHandleInputFrame.mockResolvedValueOnce(on());
      await click('#btn-down');
      // The engine repeats an alert in every frame until another script runs.
      host.engineHandleInputFrame.mockResolvedValueOnce(on({ ...alert, focusedLinkIndex: 1 }));

      let tick = (_: ReturnType<typeof frame>): void => undefined;
      host.engineAdvanceTimeMsFrame.mockImplementationOnce(
        () => new Promise((resolve) => (tick = resolve))
      );
      let answer = (_: string): void => undefined;
      host.health.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
      presenter.setStatus('event', 'Error: standing');
      const ticking = controllerPrivates(controller).tickEngineTimerRuntime();
      await click('#btn-health');
      // A key waits for the tick, and the timer's message arrives first.
      const pressed = press('ArrowDown');
      expect(presenter.isCommandRunning()).toBe(true);
      tick(on(alert));
      await ticking;
      expect(presenter.getStatus()).toBe(alerted);
      expect(presenter.getStrip().text).toBe('Error: standing');
      await pressed;
      await flushAsyncWork();
      expect(presenter.getSnapshot()?.focusedLinkIndex).toBe(1);
      expect(presenter.getStrip().text).toBe('Error: standing');
      await click('#btn-health');
      expect(presenter.getStrip().text).toBe(healthy);
      answer('late');
      await flushAsyncWork();
    }
  );

  it.each(['local', 'network'] as const)(
    'a timer task that fails on its card is reported each time, on the %s route',
    async (route) => {
      const shell =
        route === 'local' ? { ...(await bundled()), visit: undefined } : await network();
      const { presenter, host, controller, click } = shell;
      await shell.visit?.('http://a.test/');
      const { activeCardId, baseUrl } = presenter.getSnapshot()!;
      const on = (lastRuntimeFailureCode?: string) =>
        frame({ activeCardId, baseUrl, lastRuntimeFailureCode });
      host.engineHandleInputFrame.mockResolvedValue(on());
      const tick = async (code?: string) => {
        host.engineAdvanceTimeMsFrame.mockResolvedValueOnce(on(code));
        await controllerPrivates(controller).tickEngineTimerRuntime();
      };
      const failed = {
        word: 'loaded',
        text: WAVES_COPY.status.error(WAVES_COPY.errors.runtimeTaskFailed),
        level: 'error'
      };
      await tick('WML_TASK_FAILED');
      expect(presenter.getStrip()).toEqual(failed);
      // No command left it, so none takes it back, and the next tick does not either.
      await click('#btn-down');
      await click('#btn-enter');
      await tick();
      expect(presenter.getStrip()).toEqual(failed);

      // OK fails in the same way just before the timer does. The timer's failure is another one, so it stands
      // once OK has worked.
      host.engineHandleInputFrame.mockResolvedValueOnce(on('WML_TASK_FAILED'));
      await click('#btn-enter');
      await tick('WML_TASK_FAILED');
      await click('#btn-enter');
      expect(presenter.getStrip()).toEqual(failed);
    }
  );

  it('a link that a timer follows gives way to a more important message', async () => {
    const { presenter, host, controller, click } = await bundled();
    for (const [stands, shown] of [
      [() => presenter.setStatus('event', 'Error: standing'), 'Error: standing'],
      [() => presenter.clearStatus(), captured]
    ] as const) {
      // No link waits yet, so that the next one is news.
      host.engineHandleInputFrame.mockResolvedValueOnce(onDeck());
      await click('#btn-down');
      stands();
      host.engineAdvanceTimeMsFrame.mockResolvedValueOnce(
        onDeck({ externalNavigationIntent: out })
      );
      await controllerPrivates(controller).tickEngineTimerRuntime();
      expect(presenter.getStatus()).toBe(captured);
      expect(presenter.getStrip().text).toBe(shown);
    }
  });

  it.each([
    ['answers', fetchOk({ wml: '<wml/>' }), WAVES_COPY.status.readyNetwork, 'a notice'],
    ['does not', gatewayTimeoutResponse(), WAVES_COPY.status.gatewayCheckFailed, 'an error']
  ] as const)(
    'the check of a gateway that %s gives way to a more important message',
    async (_, response, said, standing) => {
      const { refs, presenter, host, click } = await bundled();
      const stand = STANDING.find(([name]) => name === standing)![1];
      let finish = (): void => undefined;
      host.fetchDeck.mockImplementation(
        () => new Promise((resolve) => (finish = () => resolve(response)))
      );
      vi.useFakeTimers();
      try {
        refs.runModeSelectEl.value = 'network';
        refs.runModeSelectEl.dispatchEvent(new Event('change'));
        await vi.advanceTimersByTimeAsync(0);
        stand(presenter);
        const { text } = presenter.getStrip();
        // The user chose the route. That was the last thing they did, and the check is still not its answer.
        for (let attempt = 0; attempt < WAVES_CONFIG.networkProbeMaxAttempts; attempt += 1) {
          finish();
          await vi.advanceTimersByTimeAsync(WAVES_CONFIG.networkProbeDelayMs);
        }
        const report = said(refs.fetchUrlInput.value, 'gateway timed out');
        expect(presenter.getStatus()).toBe(report);
        expect(presenter.getStrip().text).toBe(text);
      } finally {
        vi.useRealTimers();
      }
      await click('#btn-health');
      expect(presenter.getStrip().text).toBe(healthy);
    }
  );

  // The user chooses Network, and opens something else while the check of the address that was there still runs.
  it.each([
    ['Go', 'Opened http://example.test/other.wml'],
    ['a failed load', WAVES_COPY.status.fetchFailed('gateway timed out')],
    ['Back to a page that has to be fetched again', WAVES_COPY.status.navigateBackBrowser],
    ['pasted WML', WAVES_COPY.status.rawWmlLoaded]
  ])('%s ends the check of the gateway', async (load, said) => {
    const { refs, presenter, host, click, visit } = await network();
    if (load.startsWith('Back')) {
      await visit('http://example.test/one.wml');
      await visit('http://example.test/two.wml');
      host.engineNavigateBackFrame.mockResolvedValue(
        frame({ activeCardId: 'loaded-home', baseUrl: 'http://example.test/two.wml' })
      );
    }
    const choose = async (mode: string) => {
      refs.runModeSelectEl.value = mode;
      refs.runModeSelectEl.dispatchEvent(new Event('change'));
      await flushAsyncWork();
    };
    await choose('local');
    const checks: (() => void)[] = [];
    host.fetchDeck.mockImplementationOnce(
      () => new Promise((resolve) => checks.push(() => resolve(gatewayTimeoutResponse())))
    );
    await choose('network');
    expect(checks).toHaveLength(1);
    if (load === 'a failed load') host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    if (load.startsWith('Back')) await click('#btn-back');
    else if (load === 'pasted WML') await click('#btn-load-context');
    else await visit('http://example.test/other.wml');
    expect(presenter.getStrip().text).toBe(said);

    host.fetchDeck.mockClear();
    vi.useFakeTimers();
    try {
      checks[0]!();
      await vi.advanceTimersByTimeAsync(3 * WAVES_CONFIG.networkProbeDelayMs);
    } finally {
      vi.useRealTimers();
    }
    expect(host.fetchDeck).not.toHaveBeenCalled();
    expect(presenter.getStatus()).toBe(said);
  });

  it('a result gives way once something that the user did later has been answered', async () => {
    const shell = await bundled();
    const { presenter, host, click } = shell;
    await late(shell, host.health, '#btn-health', 'ok');
    expect(presenter.getStrip().text).toBe(healthy);
    const stand = () => presenter.setStatus('event', 'Error: standing');
    await late(shell, host.health, '#btn-health', 'ok', stand);
    expect(presenter.getStrip().text).toBe('Error: standing');
    await click('#btn-health');
    expect(presenter.getStrip().text).toBe(healthy);
  });

  // Two commands wait their turn, and then the user presses Health, which does not wait. So the second one starts
  // after Health, and is not later for that. What it says is no reason to hide what Health says.
  it.each([
    ['a handset key', '#btn-enter'],
    ['a key', 'Enter'],
    ['a click on an item', 'item'],
    ['the Back button', '#btn-back']
  ])('Health is answered over the failure of %s that was pressed before it', async (_, control) => {
    const shell = await bundled();
    const { refs, presenter, host, click, press } = shell;
    host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
    await click('#btn-up');
    let finish = (_: ReturnType<typeof frame>): void => undefined;
    const failed = new Error('Card id not found');
    host.engineHandleInputFrame
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockRejectedValueOnce(failed);
    host.engineNavigateBackFrame.mockRejectedValueOnce(failed);
    let answer = (_: string): void => undefined;
    host.health.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));

    await click('#btn-down');
    if (control === 'item') await clickRow(shell, 0);
    else await (control.startsWith('#') ? click(control) : press(control));
    await click('#btn-health');
    expect(presenter.getStrip().level).toBe('routine');
    finish(withItem());
    await flushAsyncWork();
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.error(failed.message));
    answer('ok');
    await flushAsyncWork();
    expect(presenter.getStrip().text).toBe(healthy);
    expect(toolsResult(refs)).toBeNull();
  });

  it.each([
    ['handset keys', '#btn-enter', '#btn-down'],
    ['keys', 'Enter', 'ArrowDown'],
    ['a handset key and a key', '#btn-enter', 'ArrowDown']
  ])('the first of two quick presses of %s is answered', async (_, first, second) => {
    const { presenter, host, click, press } = await bundled();
    host.engineHandleInputFrame
      .mockResolvedValueOnce(withItem({ externalNavigationIntent: out }))
      .mockResolvedValueOnce(withItem({ externalNavigationIntent: out, focusedLinkIndex: 1 }));
    presenter.setStatus('event', 'Error: standing');
    await Promise.all(
      [first, second].map((control) => (control.startsWith('#') ? click(control) : press(control)))
    );
    expect(host.engineHandleInputFrame).toHaveBeenCalledTimes(2);
    expect(presenter.getStrip().text).toBe(captured);
  });

  it('pasted WML that loads ends the failure before it, on the bar and in the word', async () => {
    const { refs, presenter, host, click, visit } = await network();
    const bar = refs.navigationPhaseBarEl!;
    const fail = async () => {
      host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
      await visit('http://example.test/network.wml');
      expect(presenter.getStrip().word).toBe('failed');
      expect(bar.hidden).toBe(false);
    };
    const key = async (activeCardId: string) => {
      host.engineHandleInputFrame.mockResolvedValueOnce(frame({ activeCardId }));
      await click('#btn-down');
    };
    refs.baseUrlInput.value = 'http://raw.test/';
    // What the engine refuses opens nothing, so the failure stands.
    await fail();
    host.engineLoadDeckContextFrame.mockRejectedValueOnce(new Error('Malformed XML: x'));
    await click('#btn-load-context');
    expect(presenter.getStrip()).toMatchObject({ word: 'failed', level: 'error' });
    expect(bar.hidden).toBe(false);

    for (const before of [async () => undefined, () => visit('http://example.test/other.wml')]) {
      await before();
      await fail();
      await click('#btn-load-context');
      expect(presenter.getStrip()).toEqual({
        word: 'loaded',
        text: WAVES_COPY.status.rawWmlLoaded,
        level: 'routine'
      });
      expect(bar.hidden).toBe(true);
      // The next keys on the Network route hear of no failure either.
      for (const card of ['raw-two', 'raw-three']) {
        await key(card);
        expect(presenter.getStrip().word).toBe('loaded');
        expect(bar.hidden).toBe(true);
      }
    }
  });

  it('a route switch clears a gateway warning', async () => {
    const { presenter, controller } = await bundled();
    presenter.setStatus('event', 'gateway warning', 'notice', 'gateway-check');
    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: false });
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.localModeEnabled);
  });

  it('an unverified gateway is a warning over a deck that is still loaded', async () => {
    const { refs, presenter, host, controller, click } = await bundled();
    host.fetchDeck.mockResolvedValue(gatewayTimeoutResponse());
    vi.useFakeTimers();
    try {
      await controllerPrivates(controller).setRunMode('event', 'network', {
        loadLocalOnEnter: false
      });
      await vi.advanceTimersByTimeAsync(2 * WAVES_CONFIG.networkProbeDelayMs);
    } finally {
      vi.useRealTimers();
    }
    const { gatewayCheckFailed } = WAVES_COPY.status;
    expect(presenter.getStrip()).toEqual({
      word: 'loaded',
      text: gatewayCheckFailed(refs.fetchUrlInput.value, 'gateway timed out'),
      level: 'notice'
    });
    expect(presenter.getSessionState()).toMatchObject({ navigationStatus: 'loaded' });
    expect(presenter.getSessionState().lastError).toBeUndefined();

    // The Tools window says so for as long as the strip does.
    const toolsStatus = () => presenter.getDeveloperToolsState().hostStatus;
    const warning = gatewayCheckFailed(
      refs.fetchUrlInput.value,
      WAVES_COPY.status.networkUnavailable
    );
    expect(toolsStatus()).toBe(warning);
    presenter.setStatus('event', WAVES_COPY.status.snapshotRefreshed);
    expect(presenter.getStrip().level).toBe('notice');
    expect(toolsStatus()).toBe(warning);
    host.fetchDeck.mockReset();
    await click('#btn-fetch-url');
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'routine' });
    expect(toolsStatus()).toBe('Navigation: loaded');
  });

  it('a bundled deck reads as loaded after a network load was stopped', async () => {
    const { presenter, host, controller, click, visit } = await network();
    host.fetchDeck.mockImplementationOnce(() => new Promise(() => undefined));
    await visit('http://example.test/slow.wml');
    expect(presenter.getStrip().word).toBe('loading');
    await click('#btn-fetch-url'); // reads Stop while the load runs
    expect(presenter.getStrip()).toMatchObject({
      word: 'stopped',
      text: WAVES_COPY.status.navigationStopped
    });
    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: false });
    expect(presenter.getStrip().word).toBe('stopped');
    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: true });
    expect(presenter.getStrip().word).toBe('loaded');
  });

  it.each([
    ['#btn-enter', 'Enter'],
    ['Enter', '#btn-enter'],
    ['#btn-down', 'ArrowDown'],
    ['ArrowDown', '#btn-down'],
    ['#btn-up', 'ArrowUp'],
    ['ArrowUp', '#btn-up'],
    ['#btn-back', 'Backspace'],
    ['Backspace', '#btn-back']
  ])('an error left by %s goes when %s runs the same command', async (first, second) => {
    const { presenter, host, click, press } = await bundled();
    const use = (control: string) => (control.startsWith('#') ? click(control) : press(control));
    for (const call of [host.engineHandleInputFrame, host.engineNavigateBackFrame]) {
      call.mockRejectedValueOnce(new Error('Card id not found'));
      call.mockResolvedValueOnce(onDeck());
    }
    await use(first);
    const failed = WAVES_COPY.status.error('Card id not found');
    expect(presenter.getStrip()).toMatchObject({ text: failed, level: 'error' });
    await use(second);
    expect(presenter.getStrip().level).toBe('routine');
  });

  // A frame with one item on the first row, and where a click lands. jsdom lays nothing out.
  const withItem = (
    overrides: Parameters<typeof frame>[0] = {},
    kind: 'link' | 'input' = 'link'
  ) => {
    const shown = onDeck(overrides);
    const region = { x: 0, y: 0, width: 5, height: 1, actionId: 'focus:0', targetKind: kind };
    const focus = { index: 0, focusId: 'focus:0', targetKind: kind };
    return { ...shown, presentation: { ...shown.presentation, hitRegions: [region], focus } };
  };
  const clickRow = async ({ refs, presenter }: Awaited<ReturnType<typeof bundled>>, y: number) => {
    vi.spyOn(presenter, 'viewportPointerToEngineCoordinates').mockReturnValue({ x: 1, y });
    refs.viewportEl.querySelector('canvas')!.click();
    await flushAsyncWork();
  };

  it('a click on an item is the OK command, and a click beside the items is not', async () => {
    const shell = await bundled();
    const { presenter, host, click } = shell;
    host.engineHandleInputFrame.mockResolvedValue(withItem());
    await click('#btn-down');
    host.engineHandleInputFrame.mockRejectedValueOnce(new Error('Card id not found'));
    await click('#btn-enter');
    const failed = WAVES_COPY.status.error('Card id not found');
    for (const other of [() => click('#btn-down'), () => clickRow(shell, 3)]) {
      await other();
      expect(presenter.getStrip()).toMatchObject({ text: failed, level: 'error' });
    }
    await clickRow(shell, 0);
    expect(presenter.getStrip().text).toBe('');
  });

  it('a click that waited until the display changed runs nothing and clears nothing', async () => {
    const shell = await bundled();
    const { presenter, host, click, controller } = shell;
    host.engineHandleInputFrame.mockResolvedValue(withItem());
    await click('#btn-down');
    host.engineHandleInputFrame.mockRejectedValueOnce(new Error('Card id not found'));
    await click('#btn-enter');
    const calls = host.engineHandleInputFrame.mock.calls.length;
    // A timer's tick changes the display while the click waits for it, and says nothing.
    const changed = withItem({ focusedLinkIndex: 1 });
    changed.presentation = { ...changed.presentation, frameId: 'another-frame' };
    host.engineAdvanceTimeMsFrame.mockResolvedValueOnce(changed);
    const tick = controllerPrivates(controller).tickEngineTimerRuntime();
    await clickRow(shell, 0);
    await tick;
    expect(presenter.getSnapshot()?.focusedLinkIndex).toBe(1);
    expect(host.engineHandleInputFrame.mock.calls.length).toBe(calls);
    expect(presenter.getStrip()).toMatchObject({ level: 'error' });
  });

  it('Backspace in a field is an edit, not Back', async () => {
    const { presenter, host, click, press, edit } = await bundled();
    host.engineNavigateBackFrame.mockRejectedValueOnce(new Error('Card id not found'));
    await click('#btn-back');
    const failed = WAVES_COPY.status.error('Card id not found');
    expect(presenter.getStrip().text).toBe(failed);

    host.engineHandleInputFrame.mockResolvedValueOnce(withItem({}, 'input'));
    await click('#btn-down');
    const edited = withItem({ ...edit, focusedInputEditValue: 'bo' }, 'input');
    const opened = withItem({ ...edit, focusedInputEditValue: 'bob' }, 'input');
    host.engineBeginFocusedInputEditFrame.mockResolvedValueOnce(opened);
    host.engineSetFocusedInputEditDraftFrame.mockResolvedValue(edited);
    await press('Backspace'); // opens the field
    await press('Backspace'); // the field is open
    expect(host.engineSetFocusedInputEditDraftFrame).toHaveBeenCalledTimes(2);
    expect(presenter.getStrip().text).toBe(failed);

    // An edit that failed is dealt with by the next one, whichever key makes it.
    host.engineSetFocusedInputEditDraftFrame.mockRejectedValueOnce(new Error('No draft'));
    await press('b');
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.error('No draft'));
    await press('Backspace');
    expect(presenter.getStrip().text).toBe('');
  });

  it.each([
    ['handset Down', '#btn-down'],
    ['handset OK', '#btn-enter'],
    ['keyboard Down', 'ArrowDown'],
    ['keyboard Enter', 'Enter']
  ])('an empty field refused by %s stops being an error once it is typed in', async (_, by) => {
    // Review Focus 2
    const { presenter, host, click, press, openField, type } = await bundled();
    await openField();
    host.engineHandleInputFrame.mockRejectedValueOnce(emptyRefusal);
    await (by.startsWith('#') ? click(by) : press(by));
    const refused = WAVES_COPY.status.error(emptyRefusal);
    // The deck is still loaded. Only the field was refused.
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: refused, level: 'error' });
    await type('b');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
    host.engineHandleInputFrame.mockResolvedValueOnce(onDeck({ focusedLinkIndex: 1 }));
    await press('ArrowDown');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
  });

  it('moving off a refused field clears its error, and scrolling past it does not', async () => {
    const { refs, presenter, host, click, press } = await bundled();
    // The refusal opens the field, but sends no frame: the last one still shows it closed.
    host.engineHandleInputFrame.mockRejectedValueOnce(emptyRefusal);
    await click('#btn-enter');
    host.engineHandleInputFrame.mockResolvedValueOnce(onDeck());
    refs.viewportEl
      .querySelector('canvas')!
      .dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true }));
    await flushAsyncWork();
    expect(presenter.getStrip().level).toBe('error');
    host.engineHandleInputFrame.mockResolvedValueOnce(onDeck({ focusedLinkIndex: 1 }));
    await press('ArrowDown');
    expect(presenter.getStrip().text).toBe('');
  });

  const reset = {
    word: 'loaded',
    text: WAVES_COPY.status.error(WAVES_COPY.errors.runtimeContextReset),
    level: 'error'
  };
  const failing = () => withItem({ lastRuntimeFailureCode: 'WML_CONTEXT_RESET' });

  it('a runtime failure outlives other keys, clicks beside the items and scrolls', async () => {
    const shell = await bundled();
    const { refs, presenter, host, click, press } = shell;
    host.engineHandleInputFrame.mockResolvedValueOnce(failing());
    await click('#btn-enter');
    expect(presenter.getStrip()).toEqual(reset);
    // The engine reports a failure once. The next calls come back without it.
    host.engineHandleInputFrame.mockResolvedValue(withItem());
    const canvas = refs.viewportEl.querySelector('canvas')!;
    for (const input of [
      () => click('#btn-down'),
      () => press('ArrowUp'),
      () => clickRow(shell, 3),
      () => canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true }))
    ]) {
      const calls = host.engineHandleInputFrame.mock.calls.length;
      await input();
      await flushAsyncWork();
      expect(host.engineHandleInputFrame.mock.calls.length).toBe(calls + 1);
      expect(presenter.getStrip()).toEqual(reset);
    }
    refs.loadLocalBtnEl.click();
    await flushAsyncWork();
    expect(presenter.getStrip().level).toBe('routine');
  });

  it.each(['#btn-enter', 'Enter', 'item'])(
    'a runtime failure that OK left goes when %s succeeds, and comes back when it fails',
    async (again) => {
      const shell = await bundled();
      const { presenter, host, click, press } = shell;
      const run = () => {
        if (again === 'item') return clickRow(shell, 0);
        return again.startsWith('#') ? click(again) : press(again);
      };
      host.engineHandleInputFrame.mockResolvedValueOnce(failing());
      await click('#btn-enter');
      expect(presenter.getStrip()).toEqual(reset);
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
      await run();
      expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
      host.engineHandleInputFrame.mockResolvedValueOnce(failing());
      await run();
      expect(presenter.getStrip()).toEqual(reset);
    }
  );

  it('the second of two quick presses clears what the first one left', async () => {
    const { presenter, host } = await bundled();
    host.engineHandleInputFrame.mockResolvedValueOnce(failing()).mockResolvedValueOnce(withItem());
    const ok = document.querySelector<HTMLButtonElement>('#btn-enter')!;
    ok.click();
    ok.click();
    await flushAsyncWork();
    expect(host.engineHandleInputFrame).toHaveBeenCalledTimes(2);
    expect(presenter.getStrip().text).toBe('');
  });

  // Everything that changes in the strip's part of the page while `run` runs.
  const changesDuring = async (strip: HTMLElement, run: () => Promise<void>) => {
    const observer = new MutationObserver(() => undefined);
    observer.observe(strip, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true
    });
    await run();
    const changes = observer.takeRecords();
    observer.disconnect();
    return changes;
  };

  it.each(['#btn-enter', 'Enter', 'item'])(
    'an error that comes back when %s fails again does not leave the page in between',
    async (again) => {
      const shell = await bundled();
      const { refs, presenter, host, click, press } = shell;
      const run = () => {
        if (again === 'item') return clickRow(shell, 0);
        return again.startsWith('#') ? click(again) : press(again);
      };
      const drawn = () => refs.statusEl.querySelector('#status-root')?.textContent;
      const failed = WAVES_COPY.status.error('Card id not found');
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
      await click('#btn-down');

      for (const [answer, text] of [
        [() => Promise.reject(new Error('Card id not found')), failed],
        [() => Promise.resolve(failing()), reset.text]
      ] as const) {
        host.engineHandleInputFrame.mockImplementationOnce(answer);
        await run();
        expect(drawn()).toBe(text);
        let finish = (): void => undefined;
        host.engineHandleInputFrame.mockImplementationOnce(
          () => new Promise((resolve) => (finish = () => resolve(answer())))
        );
        const changes = await changesDuring(refs.statusEl, async () => {
          await run();
          // The engine is still at work, and the rules have already taken the error back.
          expect(presenter.getStrip().text).toBe('');
          expect(drawn()).toBe(text);
          finish();
          await flushAsyncWork();
        });
        expect(changes).toEqual([]);
        expect(presenter.getStrip()).toMatchObject({ text, level: 'error' });
      }
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
      await run();
      expect(drawn()).toBe('');
    }
  );

  it('Retry does not show the old failure on the strip before the next load starts', async () => {
    const { refs, presenter, host, click, visit } = await network();
    host.fetchDeck.mockResolvedValue(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    const bar = refs.navigationPhaseBarEl!;
    expect(bar.hasAttribute('data-repeats-status')).toBe(true);
    let finish = (): void => undefined;
    host.engineSetViewportCols.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(snapshot())))
    );
    await click('#btn-navigation-retry');
    expect(bar.hidden).toBe(true);
    expect(bar.hasAttribute('data-repeats-status')).toBe(true);
    // The gap ends when the load starts, not when it ends.
    let answer = (): void => undefined;
    host.fetchDeck.mockImplementationOnce(
      () => new Promise((resolve) => (answer = () => resolve(gatewayTimeoutResponse())))
    );
    finish();
    await flushAsyncWork();
    expect(presenter.getStrip()).toEqual({ word: 'loading', text: '', level: 'routine' });
    expect(refs.statusEl.dataset.state).toBe('loading');
    expect(refs.statusEl.querySelector('#status-root')?.textContent).toBe('');
    expect(bar.hasAttribute('data-repeats-status')).toBe(false);
    answer();
    await flushAsyncWork();
    expect(bar.hidden).toBe(false);
    expect(bar.hasAttribute('data-repeats-status')).toBe(true);
  });

  it('a failure on the bar stays off the strip while the Library is opened and closed', async () => {
    const { refs, presenter, host, visit } = await network();
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    await visit('http://example.test/network.wml');
    const bar = refs.navigationPhaseBarEl!;
    for (const message of ['Library opened.', 'Library closed.']) {
      presenter.setStatus('event', message);
      expect(presenter.getStrip()).toMatchObject({ word: 'failed', level: 'error' });
      expect(bar.hasAttribute('data-repeats-status')).toBe(true);
    }
  });

  it('advises checking Kannel only when the last load found nothing at the address', async () => {
    const { refs, presenter, host, click, visit } = await network();
    const { fetchFailed, unreachableAdvice } = WAVES_COPY.status;
    const unavailable = (): FetchResponse => ({
      ...gatewayTimeoutResponse(),
      error: { code: 'TRANSPORT_UNAVAILABLE', message: 'connection refused' }
    });
    const text = () => refs.navigationPhaseBarEl?.querySelector('#navigation-error-message');
    await visit('http://example.test/one.wml');
    await visit('http://example.test/two.wml');
    host.fetchDeck.mockResolvedValueOnce(unavailable());
    await visit('http://example.test/down.wml');
    const advised = `${fetchFailed('connection refused')} ${unreachableAdvice}`;
    expect(presenter.getStrip()).toEqual({ word: 'failed', text: advised, level: 'error' });
    expect(text()?.textContent).toBe(advised);
    expect(refs.navigationPhaseBarEl?.hasAttribute('data-repeats-status')).toBe(true);
    expect(refs.liveAnnouncerEl.textContent).toBe(advised);

    // Back goes straight to `connecting`. Retry and Go start at `preparing`.
    for (const load of [
      () => click('#btn-back'),
      () => click('#btn-navigation-retry'),
      () => visit('http://example.test/three.wml')
    ]) {
      host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
      await load();
      expect(presenter.getStrip().text).toBe(fetchFailed('gateway timed out'));
      host.fetchDeck.mockResolvedValueOnce(unavailable());
      await visit('http://example.test/down.wml');
      expect(presenter.getStrip().text).toBe(advised);
    }
  });

  it('a runtime failure that Back left goes when Back succeeds, and not when OK does', async () => {
    const { presenter, host, click } = await bundled();
    const back = (code?: string) =>
      onDeck({ lastBackNavigationHandled: true, lastRuntimeFailureCode: code });
    host.engineNavigateBackFrame.mockResolvedValueOnce(back('WML_CONTEXT_RESET'));
    await click('#btn-back');
    expect(presenter.getStrip()).toEqual(reset);
    host.engineHandleInputFrame.mockResolvedValueOnce(withItem());
    await click('#btn-enter');
    expect(presenter.getStrip()).toEqual(reset);
    host.engineNavigateBackFrame.mockResolvedValueOnce(back());
    await click('#btn-back');
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.navigateBackEngine);
  });

  it('a runtime failure that Enter left by picking from a list goes when Enter next succeeds', async () => {
    const { presenter, host, click, press } = await bundled();
    const list = { focusedSelectEditName: 'country', focusedSelectEditValue: 'CA' };
    const pick = async (frame: ReturnType<typeof withItem>) => {
      host.engineHandleInputFrame.mockResolvedValueOnce(withItem(list));
      await click('#btn-down');
      host.engineCommitFocusedSelectEditFrame.mockResolvedValueOnce(frame);
      await press('Enter');
    };
    for (const again of [
      () => press('Enter'),
      () => click('#btn-enter'),
      // The next pick succeeds.
      () => pick(withItem())
    ]) {
      await pick(failing());
      expect(presenter.getStrip()).toEqual(reset);
      host.engineHandleInputFrame.mockResolvedValue(withItem());
      await press('ArrowDown');
      expect(presenter.getStrip()).toEqual(reset);
      await again();
      expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
    }
  });

  it('Control+Backspace in a field goes Back, and clears the failure that it left', async () => {
    const { presenter, host, controller, edit, openField } = await bundled();
    const { keyboardIntentRouter } = controllerPrivates(controller);
    const controlBackspace = async () => {
      keyboardIntentRouter.handleWindowKeydown(
        new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true })
      );
      await flushAsyncWork();
    };
    const back = (code?: string) =>
      withItem({ ...edit, lastBackNavigationHandled: true, lastRuntimeFailureCode: code }, 'input');
    await openField();
    host.engineNavigateBackFrame.mockResolvedValueOnce(back('WML_CONTEXT_RESET'));
    await controlBackspace();
    expect(presenter.getStrip()).toEqual(reset);
    host.engineNavigateBackFrame.mockResolvedValueOnce(back());
    await controlBackspace();
    expect(host.engineNavigateBackFrame).toHaveBeenCalledTimes(2);
    expect(presenter.getStrip()).toMatchObject({
      text: WAVES_COPY.status.keyboardBackEngine,
      level: 'routine'
    });
  });

  it('a refused character stops being an error once the field is typed in', async () => {
    const { presenter, host, press, edit, openField, type } = await bundled();
    await openField();
    await type('é');
    host.engineHandleInputFrame.mockResolvedValueOnce(
      onDeck({
        ...edit,
        focusedInputEditValue: 'é',
        lastRuntimeFailureCode: 'WML_INPUT_FORMAT_REJECTED'
      })
    );
    await press('ArrowDown');
    expect(presenter.getStrip()).toEqual({
      word: 'loaded',
      text: WAVES_COPY.status.error('username: That character is not allowed here.'),
      level: 'error'
    });
    await type('b');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
  });

  it('a field refused on a network deck does not read as a failed load', async () => {
    const { presenter, host, click, press, visit } = await network();
    await visit('http://example.test/form.wml');
    const onForm = { activeCardId: 'loaded-home', baseUrl: 'http://example.test/form.wml' };
    host.engineHandleInputFrame.mockRejectedValueOnce(emptyRefusal);
    await click('#btn-enter');
    expect(presenter.getStrip()).toMatchObject({ word: 'loaded', level: 'error' });
    host.engineSetFocusedInputEditDraftFrame.mockResolvedValueOnce(
      frame({ ...onForm, focusedInputEditName: 'username', focusedInputEditValue: 'b' })
    );
    host.engineBeginFocusedInputEditFrame.mockResolvedValueOnce(
      frame({ ...onForm, focusedInputEditName: 'username', focusedInputEditValue: '' })
    );
    await press('b');
    expect(presenter.getStrip()).toEqual({ word: 'loaded', text: '', level: 'routine' });
  });

  it('typing in a field leaves the error of a failed export alone', async () => {
    vi.stubGlobal('isTauri', true);
    const save = vi
      .spyOn(timelineFileSave, 'saveTimelineFile')
      .mockRejectedValue(new Error('Unable to save timeline.'));
    const { presenter, host, click, press, openField, type } = await bundled();
    await openField();
    presenter.recordTimeline('snapshot', 'ok');
    await click('#btn-export-timeline');
    const failed = WAVES_COPY.status.error('Unable to save timeline.');
    expect(presenter.getStrip().text).toBe(failed);
    await type('b');
    host.engineHandleInputFrame.mockResolvedValueOnce(onDeck({ focusedLinkIndex: 1 }));
    await press('ArrowDown');
    expect(presenter.getStrip().text).toBe(failed);
    save.mockRestore();
  });

  it('does not report a link that was waiting before Bundled was chosen', async () => {
    const { refs, presenter, host, controller, click } = await network();
    const link = 'https://example.org/';
    const waiting = onDeck({ externalNavigationIntent: link });
    host.fetchDeck.mockResolvedValueOnce(gatewayTimeoutResponse());
    host.engineHandleInputFrame.mockResolvedValue(waiting);
    await click('#btn-enter');
    expect(presenter.getStrip()).toMatchObject({ word: 'failed', level: 'error' });
    await controllerPrivates(controller).setRunMode('event', 'local', { loadLocalOnEnter: false });
    await click('#btn-down');
    expect(refs.liveAnnouncerEl.textContent).toBe(WAVES_COPY.status.handledKey('down'));
    expect(presenter.getStatus()).toBe(WAVES_COPY.status.localModeEnabled);
  });

  it('reports a captured link once, and then lets each key speak', async () => {
    const { refs, presenter, host, click, press } = await bundled();
    const setStatus = vi.spyOn(presenter, 'setStatus');
    const link = 'https://example.org/';
    const captured = WAVES_COPY.status.localExternalIntentCaptured(link);
    const posts = () => setStatus.mock.calls.filter(([, message]) => message === captured).length;
    const waiting = onDeck({ externalNavigationIntent: link });
    host.engineHandleInputFrame.mockResolvedValue(waiting);
    await click('#btn-enter');
    expect(posts()).toBe(1);
    expect(refs.liveAnnouncerEl.textContent).toBe(captured);
    await click('#btn-down');
    expect(refs.liveAnnouncerEl.textContent).toBe(WAVES_COPY.status.handledKey('down'));
    await press('ArrowUp');
    expect(refs.liveAnnouncerEl.textContent).toBe(WAVES_COPY.status.keyboard('up'));
    expect(posts()).toBe(1);
    expect(presenter.getStatus()).toBe(captured);
    // The same link, captured again after it was cleared, or on a fresh copy of the deck, is news.
    host.engineClearExternalNavigationIntentFrame.mockResolvedValueOnce(onDeck());
    await click('#btn-clear-intent');
    await click('#btn-enter');
    expect(posts()).toBe(2);
    refs.loadLocalBtnEl.click();
    await flushAsyncWork();
    await click('#btn-enter');
    expect(posts()).toBe(3);
  });
});
