import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostSessionState } from '../../../contracts/transport';
import { ENGINE_RENDER_LIMITS, type RenderList } from '../../../contracts/engine';
import type { BrowserShellRefs } from './browser-shell-template';
import { BrowserPresenter } from './browser-presenter';
import { bindFocusKeeper } from './host-view';
import { snapshot } from './navigation-state.test-helpers';
import { FIELD_REJECTION } from './strip/strip-state';
import { WAVES_COPY } from './waves-copy';

const createRefs = (): BrowserShellRefs => {
  const viewportEl = document.createElement('div');
  const snapshotEl = document.createElement('pre');
  const fetchUrlInput = document.createElement('input');
  const transportResponseEl = document.createElement('pre');
  const sessionStateEl = document.createElement('pre');
  const timelineEl = document.createElement('pre');
  const activeUrlLabelEl = document.createElement('span');
  const devDrawerEl = document.createElement('details');
  const liveAnnouncerEl = document.createElement('div');
  const wmlInput = document.createElement('textarea');
  const baseUrlInput = document.createElement('input');
  const viewportColsInput = document.createElement('input');
  const runModeSelectEl = document.createElement('select');
  const localExampleSelectEl = document.createElement('select');
  const loadLocalBtnEl = document.createElement('button');
  const localExampleWrapEl = document.createElement('label');
  const localExampleNotesEl = document.createElement('details');
  const localExampleCoverageEl = document.createElement('p');
  const localExampleDescriptionEl = document.createElement('p');
  const localExampleGoalEl = document.createElement('p');
  const localExampleTestingAcEl = document.createElement('ul');
  const navigationPhaseBarEl = document.createElement('section');
  navigationPhaseBarEl.hidden = true;
  navigationPhaseBarEl.innerHTML = `
    <strong id="navigation-phase-label"></strong>
    <span id="navigation-phase-detail"></span>
    <code id="navigation-correlation-id"></code>
    <div id="navigation-recovery" hidden>
      <strong id="navigation-error-title"></strong>
      <span id="navigation-error-message"></span>
      <button id="btn-navigation-retry"></button>
      <button id="btn-navigation-return"></button>
    </div>
  `;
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
    navigationPhaseBarEl
  };
};

const initialSession: HostSessionState = {
  runMode: 'local',
  navigationStatus: 'idle',
  requestedUrl: 'http://127.0.0.1:3000/'
};

describe('BrowserPresenter', () => {
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
    document.body.innerHTML = '';
  });

  // WebKit: a click on Go leaves the focus on the body. The load of a second address hides the bar of the first.
  it('focuses Retry after a second failure too, and not the deck', () => {
    const refs = createRefs();
    refs.viewportEl.id = 'viewport';
    refs.viewportEl.tabIndex = 0;
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const bar = refs.navigationPhaseBarEl!;
    document.body.append(bar, refs.viewportEl, refs.fetchUrlInput);
    const context = { requestId: 'waves-navigation-2-1', requestedUrl: 'wap://example.test/' };
    const fail = () =>
      presenter.showNavigationFailure(
        'gateway timed out',
        { ...context, layer: 'gateway', category: 'GATEWAY_TIMEOUT' },
        true
      );
    fail();
    refs.fetchUrlInput.focus();
    refs.fetchUrlInput.blur();
    presenter.showNavigationPhase({ ...context, phase: 'preparing' });
    expect(document.activeElement).toBe(document.body);
    fail();
    expect(document.activeElement?.id).toBe('btn-navigation-retry');
  });

  // A click of the pointer in WebKit, with the focus in the address. The focus goes back there for the time being.
  it.each([
    ['from a place where the app put it for that load', 'btn-reload', () => undefined, 'retry'],
    [
      'and not once the user has pressed a key',
      'btn-reload',
      () =>
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'x', bubbles: true })
        ),
      'address'
    ],
    [
      'and not after a command that loads nothing',
      'btn-welcome-toggle',
      () => undefined,
      'address'
    ],
    [
      'and not when that load had ended well',
      'btn-reload',
      (presenter: BrowserPresenter) => presenter.clearNavigationPresentation(),
      'address'
    ]
  ])('takes the focus to Retry %s', (_name, button, meanwhile, expected) => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const command = document.createElement('button');
    command.id = button;
    document.body.append(refs.navigationPhaseBarEl!, refs.fetchUrlInput, command);
    const release = bindFocusKeeper(document);
    refs.fetchUrlInput.focus();
    command.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    refs.fetchUrlInput.blur();
    command.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(document.activeElement).toBe(refs.fetchUrlInput);
    meanwhile(presenter);
    presenter.showNavigationFailure(
      'gateway timed out',
      {
        layer: 'gateway',
        category: 'GATEWAY_TIMEOUT',
        requestId: 'waves-navigation-2-1',
        requestedUrl: 'wap://example.test/'
      },
      true
    );
    release();
    const retry = refs.navigationPhaseBarEl!.querySelector('#btn-navigation-retry');
    expect(document.activeElement).toBe(expected === 'retry' ? retry : refs.fetchUrlInput);
  });

  it('sets boot phase on document body', () => {
    const presenter = new BrowserPresenter(createRefs(), initialSession, 20);
    presenter.setBootPhase('engine-ready');
    expect(document.body.getAttribute('data-boot-phase')).toBe('engine-ready');
  });

  it('projects phase and categorized recovery state without replacing viewport content', () => {
    const refs = createRefs();
    refs.viewportEl.textContent = 'last committed card';
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    presenter.setStatus('event', 'Ready');

    presenter.showNavigationPhase({
      phase: 'connecting',
      requestId: 'waves-navigation-2-1',
      requestedUrl: 'wap://example.test/start.wml'
    });

    expect(refs.navigationPhaseBarEl?.hidden).toBe(true);
    expect(presenter.getStatus()).toBe('Ready');
    expect(refs.navigationPhaseBarEl?.dataset.navigationState).toBe('loading');
    expect(refs.navigationPhaseBarEl?.querySelector('#navigation-phase-label')?.textContent).toBe(
      'Connecting'
    );
    expect(refs.viewportEl.textContent).toBe('last committed card');

    presenter.showNavigationFailure(
      'gateway timed out',
      {
        layer: 'gateway',
        category: 'GATEWAY_TIMEOUT',
        requestId: 'waves-navigation-2-1',
        requestedUrl: 'wap://example.test/start.wml'
      },
      true
    );

    expect(refs.navigationPhaseBarEl?.dataset.navigationState).toBe('error');
    expect(refs.navigationPhaseBarEl?.querySelector('#navigation-error-title')?.textContent).toBe(
      'gateway · GATEWAY_TIMEOUT'
    );
    expect(refs.navigationPhaseBarEl?.querySelector('#navigation-error-message')?.textContent).toBe(
      'gateway timed out'
    );
    presenter.setStatus('event', 'Fetch failed: gateway timed out');
    expect(refs.navigationPhaseBarEl?.querySelector('#navigation-error-message')?.textContent).toBe(
      'Fetch failed: gateway timed out'
    );
    expect(
      refs.navigationPhaseBarEl?.querySelector<HTMLButtonElement>('#btn-navigation-return')?.hidden
    ).toBe(false);
    expect(refs.viewportEl.textContent).toBe('last committed card');

    presenter.clearNavigationPresentation();
    expect(refs.navigationPhaseBarEl?.hidden).toBe(true);
  });

  it('focuses Retry when WebKit leaves focus on the body and respects an active address field', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const bar = refs.navigationPhaseBarEl!;
    document.body.append(bar, refs.fetchUrlInput);
    const fail = () =>
      presenter.showNavigationFailure(
        'gateway timed out',
        {
          layer: 'gateway',
          category: 'GATEWAY_TIMEOUT',
          requestId: 'waves-navigation-2-1',
          requestedUrl: 'wap://example.test/start.wml'
        },
        true
      );
    try {
      expect(document.activeElement).toBe(document.body);
      fail();
      expect(document.activeElement).toBe(bar.querySelector('#btn-navigation-retry'));
      presenter.clearNavigationPresentation();
      refs.fetchUrlInput.focus();
      fail();
      expect(document.activeElement).toBe(refs.fetchUrlInput);
    } finally {
      bar.remove();
      refs.fetchUrlInput.remove();
    }
  });

  it('clears viewport skeleton after first render', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const innerHtmlSetter = vi.spyOn(refs.viewportEl, 'innerHTML', 'set');

    presenter.setViewportSkeleton(true);
    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(true);
    expect(refs.viewportEl.getAttribute('aria-busy')).toBe('true');

    presenter.drawRenderList({
      draw: [{ type: 'text', text: 'hello', x: 0, y: 0 }]
    });

    expect(presenter.hasRenderedDeck()).toBe(true);
    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
    expect(refs.viewportEl.getAttribute('aria-busy')).toBe('false');
    expect(refs.viewportEl.textContent).toContain('hello');
    expect(refs.viewportEl.querySelector('canvas.viewport-canvas')).not.toBeNull();
    expect(refs.viewportEl.querySelector('.line')).toBeNull();
    expect(innerHtmlSetter).not.toHaveBeenCalled();
  });

  it('rejects oversized host output before cloning or rendering and preserves the last frame', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const lastGood: RenderList = {
      draw: [{ type: 'text', text: 'last good', x: 0, y: 0 }]
    };
    presenter.drawRenderList(lastGood);

    const oversized: RenderList = {
      draw: Array.from({ length: ENGINE_RENDER_LIMITS.maxDrawCommands + 1 }, (_, y) => ({
        type: 'text' as const,
        text: 'x',
        x: 0,
        y
      }))
    };

    expect(() => presenter.drawRenderList(oversized)).toThrow(
      `Host render output exceeds the ${ENGINE_RENDER_LIMITS.maxDrawCommands}-command limit.`
    );
    expect(presenter.getRenderList()).toEqual(lastGood);
    expect(refs.viewportEl.textContent).toContain('last good');
  });

  it('does not append timeline entries when replacing session state directly', () => {
    const presenter = new BrowserPresenter(createRefs(), initialSession, 20);
    presenter.patchSessionState({ navigationStatus: 'loaded' });
    expect(presenter.timelineLength()).toBe(1);

    presenter.setSessionState({
      ...presenter.getSessionState(),
      activeCardId: 'login',
      focusedLinkIndex: 0
    });
    expect(presenter.timelineLength()).toBe(1);
  });

  it('names the committed deck without exposing URL credentials or pending destinations', () => {
    const refs = createRefs();
    refs.activeDeckTitleEl = document.createElement('h2');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const snapshot = {
      activeCardId: 'home',
      focusedLinkIndex: 0,
      baseUrl: 'http://local.test/examples/basic.wml',
      contentType: 'text/vnd.wap.wml',
      lastBackNavigationHandled: false,
      lastScriptDialogRequests: [],
      lastScriptTimerRequests: []
    };
    presenter.setSnapshot('event', snapshot);
    expect(refs.activeDeckTitleEl.textContent).toBe('Basic Navigation');
    presenter.setSessionState({
      ...initialSession,
      requestedUrl: 'https://other.test/pending',
      navigationStatus: 'loading'
    });
    expect(refs.activeDeckTitleEl.textContent).toBe('Basic Navigation');
    presenter.setSnapshot('event', {
      ...snapshot,
      baseUrl: 'https://user:secret@other.test/news.wml?token=private#card'
    });
    expect(refs.activeDeckTitleEl.textContent).toBe('news.wml');
    expect(refs.activeDeckTitleEl.title).toBe('news.wml');
    presenter.setSnapshot('event', { ...snapshot, baseUrl: 'malformed URL' });
    expect(refs.activeDeckTitleEl.textContent).toBe('Deck View');
    presenter.dispose();
  });

  it('only flushes developer panel state when the drawer is open', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);

    presenter.setSessionState({
      ...initialSession,
      navigationStatus: 'loaded',
      finalUrl: 'http://local.test/start.wml'
    });
    presenter.setSnapshot('event', {
      activeCardId: 'home',
      focusedLinkIndex: 0,
      baseUrl: 'http://local.test/start.wml',
      contentType: 'text/vnd.wap.wml',
      lastBackNavigationHandled: false,
      lastScriptDialogRequests: [],
      lastScriptTimerRequests: []
    });
    presenter.setTransportResponse({
      ok: true,
      status: 200,
      finalUrl: 'http://local.test/start.wml',
      contentType: 'text/vnd.wap.wml',
      wml: '<wml/>',
      timingMs: { encode: 0, udpRtt: 1, decode: 0 },
      engineDeckInput: undefined
    });

    expect(refs.sessionStateEl.textContent).toBe('');
    expect(refs.snapshotEl.textContent).toBe('');
    expect(refs.transportResponseEl.textContent).toBe('');

    refs.devDrawerEl.open = true;
    refs.devDrawerEl.dispatchEvent(new Event('toggle'));

    expect(refs.sessionStateEl.textContent).toContain('"navigationStatus": "loaded"');
    expect(refs.snapshotEl.textContent).toContain('"hasActiveCard": true');
    expect(refs.transportResponseEl.textContent).toContain('"status": 200');
    expect(refs.activeUrlLabelEl.textContent).toBe('http://local.test/start.wml');
  });

  // U7: a burst of same-tick recordTimeline calls (the common case while
  // stepping through a navigation) used to pay for a full JSON.stringify of
  // the timeline entries array on every single call. Mutations now coalesce
  // into one microtask-deferred flush per batch.
  it('coalesces a burst of same-tick timeline mutations into a single reserialize', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    refs.devDrawerEl.open = true;

    const stringifySpy = vi.spyOn(JSON, 'stringify');

    presenter.recordTimeline('load', 'start', { url: 'http://local.test/start.wml' });
    presenter.recordTimeline('load', 'ok');
    presenter.recordTimeline('render', 'state', { count: 1 });

    // Nothing has been written to the DOM yet -- the flush is deferred.
    expect(refs.timelineEl.textContent).toBe('');

    await Promise.resolve();
    await Promise.resolve();

    // Three timeline mutations in the same tick should have produced exactly
    // one reserialize of the (now three-entry) timeline array, not three.
    const timelineStringifyCalls = stringifySpy.mock.calls.filter(
      (call) =>
        call[0] ===
        (presenter as unknown as { timelineState: { entries: unknown } }).timelineState.entries
    );
    expect(timelineStringifyCalls).toHaveLength(1);
    expect(refs.timelineEl.textContent).toContain('"action": "render"');

    stringifySpy.mockRestore();
  });

  it('still flushes every distinct mutation across separate ticks', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    refs.devDrawerEl.open = true;

    presenter.recordTimeline('first', 'state');
    await Promise.resolve();
    await Promise.resolve();
    expect(refs.timelineEl.textContent).toContain('"action": "first"');
    expect(refs.timelineEl.textContent).not.toContain('"action": "second"');

    presenter.recordTimeline('second', 'state');
    await Promise.resolve();
    await Promise.resolve();
    expect(refs.timelineEl.textContent).toContain('"action": "second"');
  });

  it('clears the frozen skeleton placeholder markup when a first load fails', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);

    presenter.setViewportSkeleton(true);
    expect(refs.viewportEl.querySelector('.skeleton-hint')).not.toBeNull();

    // First load failed before any deck ever rendered: hiding the skeleton
    // must clear the placeholder markup (shimmering bars + hint text), not
    // just the CSS class, or it stays frozen on screen forever.
    presenter.setViewportSkeleton(false);

    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
    expect(refs.viewportEl.getAttribute('aria-busy')).toBe('false');
    expect(refs.viewportEl.querySelector('.skeleton-hint')).toBeNull();
    expect(refs.viewportEl.querySelectorAll('.skeleton-line, .skeleton-hint')).toHaveLength(0);
    expect(refs.viewportEl.querySelector('canvas.viewport-canvas')).not.toBeNull();
  });

  it('does not touch viewport markup when hiding the skeleton after a successful render', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);

    presenter.setViewportSkeleton(true);
    presenter.drawRenderList({
      draw: [{ type: 'text', text: 'hello', x: 0, y: 0 }]
    });

    // Redundant setViewportSkeleton(false) calls after a successful render
    // (e.g. from a caller's finally block) must not wipe the real content.
    presenter.setViewportSkeleton(false);

    expect(refs.viewportEl.textContent).toContain('hello');
  });

  it('does not re-announce the same dialog request across repeated snapshots', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const baseSnapshot = {
        activeCardId: 'home',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/start.wml',
        contentType: 'text/vnd.wap.wml',
        lastBackNavigationHandled: false,
        lastScriptDialogRequests: [{ type: 'alert' as const, message: 'Hi' }],
        lastScriptTimerRequests: []
      };

      presenter.setSnapshot('event', baseSnapshot);
      expect(presenter.getStrip()).toMatchObject({
        text: WAVES_COPY.status.scriptDialogAlert('Hi'),
        level: 'notice'
      });

      presenter.clearStatus();
      presenter.setSnapshot('event', { ...baseSnapshot });
      expect(presenter.getStrip().text).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('maps WML-306 runtime failure codes to bounded host-owned copy', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const baseSnapshot = {
        activeCardId: 'home',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/start.wml',
        contentType: 'text/vnd.wap.wml',
        lastBackNavigationHandled: false,
        lastScriptDialogRequests: [],
        lastScriptTimerRequests: []
      };

      presenter.setSnapshot('event', {
        ...baseSnapshot,
        lastRuntimeFailureCode: 'WML_TASK_FAILED',
        lastRuntimeFailureMessage: 'private variable: secret-token'
      });

      const { error } = WAVES_COPY.status;
      expect(presenter.getStrip()).toMatchObject({
        text: error(WAVES_COPY.errors.runtimeTaskFailed),
        level: 'error'
      });
      expect(refs.statusEl.textContent).not.toContain('secret-token');

      presenter.clearStatus();
      presenter.setSnapshot('event', {
        ...baseSnapshot,
        lastRuntimeFailureCode: 'WML_TASK_FAILED',
        lastRuntimeFailureMessage: 'different technical detail'
      });
      expect(presenter.getStrip().text).toBe('');

      presenter.setSnapshot('event', baseSnapshot);
      vi.runAllTimers();
      presenter.setSnapshot('event', {
        ...baseSnapshot,
        lastRuntimeFailureCode: 'WML_CONTEXT_RESET',
        lastRuntimeFailureMessage: 'untrusted engine copy'
      });
      expect(presenter.getStrip().text).toBe(error(WAVES_COPY.errors.runtimeContextReset));
      expect(refs.statusEl.textContent).not.toContain('untrusted');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the first-render skeleton immediately with no delay', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);

    const endProgress = presenter.beginNavigationProgress();

    // No timers involved for the very first render -- it appears synchronously.
    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(true);
    expect(refs.viewportEl.querySelector('.skeleton-hint')).not.toBeNull();

    endProgress();
    expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
    expect(refs.viewportEl.querySelectorAll('.skeleton-line, .skeleton-hint')).toHaveLength(0);
    expect(refs.viewportEl.querySelector('canvas.viewport-canvas')).not.toBeNull();
  });

  it('does not flash an in-progress indicator for a repeat navigation that resolves within the delay', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      presenter.drawRenderList({ draw: [{ type: 'text', text: 'hello', x: 0, y: 0 }] });

      const endProgress = presenter.beginNavigationProgress(180);
      // Resolves fast (well under the delay threshold).
      vi.advanceTimersByTime(50);
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
      expect(refs.viewportEl.querySelector('.viewport-navigation-hint')).toBeNull();

      endProgress();
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
      expect(refs.viewportEl.querySelector('.viewport-navigation-hint')).toBeNull();
      // Existing content must never be touched by a navigation that never
      // visibly showed progress.
      expect(refs.viewportEl.textContent).toContain('hello');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a lightweight in-progress hint for a repeat navigation slower than the delay', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      presenter.drawRenderList({ draw: [{ type: 'text', text: 'hello', x: 0, y: 0 }] });

      const endProgress = presenter.beginNavigationProgress(180);
      vi.advanceTimersByTime(180);

      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(true);
      expect(refs.viewportEl.getAttribute('aria-busy')).toBe('true');
      const hint = refs.viewportEl.querySelector('.viewport-navigation-hint');
      expect(hint).not.toBeNull();
      expect(hint?.textContent).toBe(WAVES_COPY.shell.navigationPending);
      // Existing content must stay on screen underneath the hint.
      expect(refs.viewportEl.textContent).toContain('hello');

      endProgress();
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
      expect(refs.viewportEl.querySelector('.viewport-navigation-hint')).toBeNull();
      expect(refs.viewportEl.textContent).toContain('hello');
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a pending in-progress delay if a fresh render arrives first', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      presenter.drawRenderList({ draw: [{ type: 'text', text: 'first', x: 0, y: 0 }] });

      const endProgress = presenter.beginNavigationProgress(180);
      vi.advanceTimersByTime(50);
      presenter.drawRenderList({ draw: [{ type: 'text', text: 'second', x: 0, y: 0 }] });
      vi.advanceTimersByTime(200);

      // The delayed indicator must not appear after the render already landed.
      expect(refs.viewportEl.classList.contains('viewport-skeleton')).toBe(false);
      expect(refs.viewportEl.textContent).toContain('second');

      endProgress();
      expect(refs.viewportEl.textContent).toContain('second');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a fatal WMLScript trap in its own words', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);

      presenter.setSnapshot('event', {
        activeCardId: 'home',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/start.wml',
        contentType: 'text/vnd.wap.wml',
        lastBackNavigationHandled: false,
        lastScriptDialogRequests: [],
        lastScriptTimerRequests: [],
        lastScriptExecutionOk: false,
        lastScriptExecutionTrap: 'vm: stack overflow (limit=64)',
        lastScriptExecutionErrorClass: 'fatal',
        lastScriptExecutionErrorCategory: 'resource'
      });

      expect(presenter.getStrip()).toMatchObject({
        text: WAVES_COPY.status.scriptExecutionFailed(
          'resource limit error',
          'vm: stack overflow (limit=64)'
        ),
        level: 'error'
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['computational', 'computation error'],
    ['integrity', 'data integrity error'],
    ['resource', 'resource limit error'],
    ['host-binding', 'host binding error'],
    ['none', 'script error'],
    ['future-category', 'script error'],
    [undefined, 'script error']
  ])('preserves the script error label for category %s', (category, expectedLabel) => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);

      presenter.setSnapshot('event', {
        activeCardId: 'home',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/start.wml',
        contentType: 'text/vnd.wap.wml',
        lastBackNavigationHandled: false,
        lastScriptDialogRequests: [],
        lastScriptTimerRequests: [],
        lastScriptExecutionOk: false,
        lastScriptExecutionTrap: 'vm: test trap',
        lastScriptExecutionErrorClass: 'fatal',
        lastScriptExecutionErrorCategory: category
      });

      expect(presenter.getStrip().text).toBe(
        WAVES_COPY.status.scriptExecutionFailed(expectedLabel, 'vm: test trap')
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not re-announce the same sticky script trap across repeated snapshots', () => {
    vi.useFakeTimers();
    try {
      const refs = createRefs();
      const presenter = new BrowserPresenter(refs, initialSession, 20);
      const baseSnapshot = {
        activeCardId: 'home',
        focusedLinkIndex: 0,
        baseUrl: 'http://local.test/start.wml',
        contentType: 'text/vnd.wap.wml',
        lastBackNavigationHandled: false,
        lastScriptDialogRequests: [],
        lastScriptTimerRequests: [],
        lastScriptExecutionOk: false,
        lastScriptExecutionTrap: 'vm: type error (expected number)',
        lastScriptExecutionErrorClass: 'fatal',
        lastScriptExecutionErrorCategory: 'computational'
      };

      presenter.setSnapshot('event', baseSnapshot);
      expect(presenter.getStrip().text).toBe(
        WAVES_COPY.status.scriptExecutionFailed(
          'computation error',
          'vm: type error (expected number)'
        )
      );

      presenter.clearStatus();
      // lastScriptExecutionOk is sticky on the engine side -- a later
      // snapshot carrying the exact same trap must not report it again.
      presenter.setSnapshot('event', { ...baseSnapshot });

      expect(presenter.getStrip().text).toBe('');

      // A deck that was opened again has run no script, so the same trap is news after that. So it is after a
      // script that worked.
      for (const lastScriptExecutionOk of [undefined, true]) {
        presenter.setSnapshot('event', { ...baseSnapshot, lastScriptExecutionOk });
        expect(presenter.getStrip().text).toBe('');
        presenter.setSnapshot('event', { ...baseSnapshot });
        expect(presenter.getStrip().text).toContain('vm: type error (expected number)');
        presenter.clearStatus();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('removes the dev-drawer toggle listener on dispose', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);

    presenter.patchSessionState({ navigationStatus: 'loaded' });
    presenter.dispose();

    refs.devDrawerEl.open = true;
    refs.devDrawerEl.dispatchEvent(new Event('toggle'));

    // flushDeveloperPanels would normally populate this once the drawer
    // opens; after dispose, the listener is gone so it stays empty.
    expect(refs.sessionStateEl.textContent).toBe('');
  });

  it('exports timeline data through a blob download', () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    refs.devDrawerEl.open = true;

    presenter.patchSessionState({ navigationStatus: 'loaded', activeCardId: 'home' });
    presenter.recordTimeline('load', 'start', { url: 'http://local.test/start.wml' });
    presenter.recordTimeline('render', 'state', { count: 1 });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    presenter.exportTimeline();

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:test');

    clickSpy.mockRestore();
  });

  it('uses the same secret-safe projection for drawer, detached, and export state', async () => {
    const refs = createRefs();
    const presenter = new BrowserPresenter(
      refs,
      {
        runMode: 'network',
        navigationStatus: 'error',
        requestedUrl: 'https://alice:userinfo-secret@example.test/?pin=pin-0000',
        lastError: 'internal-error-secret',
        historyIndex: 0,
        history: [
          {
            url: 'https://example.test/login',
            method: 'POST',
            headers: { Authorization: 'authorization-secret', Cookie: 'cookie-secret' },
            requestPolicy: {
              postContext: { payload: 'legacy-payload-secret' },
              requestIntent: {
                method: 'post',
                enctype: 'application/x-www-form-urlencoded',
                sendReferer: false,
                sameDeck: false,
                postFields: [{ name: 'pin', value: 'typed-post-secret' }]
              }
            }
          }
        ]
      },
      20
    );
    refs.devDrawerEl.open = true;
    refs.wmlInput.value = '<wml>raw-source-secret</wml>';
    presenter.setTransportResponse({
      ok: false,
      status: 502,
      finalUrl: 'https://example.test/?password=password-hunter2',
      contentType: 'text/vnd.wap.wml',
      wml: '<wml>raw-wml-secret</wml>',
      error: {
        code: 'PROTOCOL_ERROR',
        message: 'internal-error-secret',
        details: { cause: 'internal-error-secret' }
      },
      timingMs: { encode: 1, udpRtt: 2, decode: 3 }
    });
    presenter.setSnapshot('event', {
      activeCardId: 'login',
      focusedLinkIndex: 0,
      focusedInputEditName: 'pin',
      focusedInputEditValue: 'pin-0000',
      baseUrl: 'https://alice:userinfo-secret@example.test/',
      contentType: 'text/vnd.wap.wml',
      lastBackNavigationHandled: false,
      lastScriptExecutionOk: false,
      lastScriptExecutionTrap: 'internal-error-secret',
      lastScriptDialogRequests: [{ type: 'alert', message: 'dialog-secret' }],
      lastScriptTimerRequests: [{ type: 'cancel', token: 'timer-token-secret' }]
    });
    presenter.recordTimeline('load-transport-url', 'state', {
      requestedUrl: 'https://example.test/?token=typed-post-secret',
      method: 'POST',
      headers: { 'Proxy-Authorization': 'proxy-authorization-secret' }
    });

    refs.devDrawerEl.dispatchEvent(new Event('toggle'));
    const detachedState = JSON.stringify(presenter.getDeveloperToolsState());
    const drawerState = [
      refs.sessionStateEl.textContent,
      refs.transportResponseEl.textContent,
      refs.snapshotEl.textContent,
      refs.timelineEl.textContent
    ].join('\n');

    presenter.recordTimeline('render', 'ok');
    presenter.exportTimeline();
    const exportBlob = createObjectUrlSpy.mock.calls.at(-1)?.[0];
    const exportState = exportBlob instanceof Blob ? await exportBlob.text() : '';

    for (const serialized of [detachedState, drawerState, exportState]) {
      for (const secret of [
        'userinfo-secret',
        'pin-0000',
        'internal-error-secret',
        'authorization-secret',
        'cookie-secret',
        'legacy-payload-secret',
        'typed-post-secret',
        'password-hunter2',
        'raw-wml-secret',
        'raw-source-secret',
        'dialog-secret',
        'timer-token-secret',
        'proxy-authorization-secret'
      ]) {
        expect(serialized).not.toContain(secret);
      }
    }
    expect(presenter.getDeveloperToolsState()).not.toHaveProperty('source');
    expect(exportState).toContain('"redactionPolicy": "allowlist-v1"');
  });
});

describe('BrowserPresenter status strip', () => {
  let refs: BrowserShellRefs;
  let presenter: BrowserPresenter;
  beforeEach(() => {
    vi.useFakeTimers();
    refs = createRefs();
    presenter = new BrowserPresenter(refs, initialSession, 20);
  });
  afterEach(() => {
    presenter.dispose();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('keeps an error on the strip but still announces the routine message of an event', () => {
    presenter.setStatus('event', 'Error: boom');
    presenter.setStatus('event', 'Snapshot refreshed.');
    expect(presenter.getStrip()).toMatchObject({ text: 'Error: boom', level: 'error' });
    expect(refs.liveAnnouncerEl.textContent).toBe('Snapshot refreshed.');
    expect(presenter.getStatus()).toBe('Snapshot refreshed.');
  });
  it('shows an answer over an error, until something later has been answered', async () => {
    const error = (text: string) => ({ text, level: 'error' });
    const routine = (text: string) => ({ text, level: 'routine' });
    const waited = presenter.startAction();
    await presenter.runCommand('health', async (by) => {
      expect(by).toBe(waited + 1);
      presenter.startAction(); // Says nothing, so it overtakes nothing.
      presenter.setStatus('event', 'Error: boom');
      presenter.setStatus(waited, 'Snapshot refreshed.');
      expect(presenter.getStrip()).toMatchObject(routine('Snapshot refreshed.'));
      presenter.setStatus('event', 'Error: boom');
      presenter.setStatus(by, 'Health: ok');
      expect(presenter.getStrip()).toMatchObject(routine('Health: ok'));
      presenter.setStatus('event', 'Error: boom');
      presenter.setStatus(waited, 'Snapshot refreshed.');
      expect(presenter.getStrip()).toMatchObject(error('Error: boom'));
      // The same command can have more to say, but not that it went well after all.
      presenter.setStatus(by, 'Error: no host');
      presenter.setStatus(by, 'Health: ok');
      expect(presenter.getStrip()).toMatchObject(error('Error: no host'));
    });
    // A command that waited brings the number of its press.
    await presenter.runCommand('activate', async (by) => expect(by).toBe(waited), waited);
  });
  it('keeps a saved-state warning through the first deck', () => {
    // Review Focus 1
    presenter.setStatus('event', WAVES_COPY.recovery.stateReset, 'notice');
    presenter.setSnapshot('event', snapshot({ activeCardId: 'home' }));
    presenter.setStatus('event', WAVES_COPY.status.loadedLocalDeck('Basic Navigation'));
    expect(presenter.getStrip().text).toBe(WAVES_COPY.recovery.stateReset);
  });
  it('clears on a different card, then posts that card’s script messages as one', () => {
    presenter.setSnapshot('event', snapshot({ activeCardId: 'a' }));
    presenter.setStatus('event', 'Error: old');
    presenter.setSnapshot(
      'event',
      snapshot({
        activeCardId: 'b',
        lastScriptDialogRequests: [
          { type: 'alert', message: 'One' },
          { type: 'alert', message: 'Two' }
        ]
      })
    );
    const { scriptDialogAlert } = WAVES_COPY.status;
    expect(presenter.getStrip()).toMatchObject({
      text: `${scriptDialogAlert('One')} ${scriptDialogAlert('Two')}`,
      level: 'notice'
    });
  });
  it('clears on the same card of a different deck', () => {
    presenter.setSnapshot('event', snapshot({ activeCardId: 'home', baseUrl: 'http://a.test/' }));
    presenter.setStatus('event', 'Error: old');
    presenter.setSnapshot('event', snapshot({ activeCardId: 'home', baseUrl: 'http://b.test/' }));
    expect(presenter.getStrip().text).toBe('');
  });
  it('keeps a runtime failure after the engine stops reporting it, until the card changes', () => {
    const reset = WAVES_COPY.status.error(WAVES_COPY.errors.runtimeContextReset);
    presenter.setSnapshot(
      'event',
      snapshot({ activeCardId: 'full', lastRuntimeFailureCode: 'WML_CONTEXT_RESET' })
    );
    const failed = { text: reset, level: 'error' };
    expect(presenter.getStrip()).toMatchObject(failed);
    presenter.setSnapshot('event', snapshot({ activeCardId: 'full' }));
    presenter.setSnapshot('event', snapshot({ activeCardId: 'full', focusedLinkIndex: 1 }));
    expect(presenter.getStrip()).toMatchObject(failed);
    presenter.setSnapshot('event', snapshot({ activeCardId: 'next' }));
    expect(presenter.getStrip().text).toBe('');
  });
  it('drops an empty-field refusal when the field is edited or left, and not before', () => {
    const refused = { focusedInputEditName: 'username', focusedInputEditValue: '' };
    const refuse = () => {
      presenter.setSnapshot('event', snapshot(refused));
      presenter.setStatus('event', 'Error: refused', 'error', FIELD_REJECTION);
    };
    refuse();
    presenter.setSnapshot('event', snapshot(refused));
    expect(presenter.getStrip().text).toBe('Error: refused');
    presenter.setSnapshot('event', snapshot({ ...refused, focusedInputEditValue: 'b' }));
    expect(presenter.getStrip().text).toBe('');
    refuse();
    presenter.setSnapshot('event', snapshot({ focusedLinkIndex: 1 }));
    expect(presenter.getStrip().text).toBe('');
  });
  it('keeps a refused character after the engine has dropped its code, until the field changes', () => {
    const open = { focusedInputEditName: 'username', focusedInputEditValue: 'é' };
    presenter.setSnapshot(
      'event',
      snapshot({ ...open, lastRuntimeFailureCode: 'WML_INPUT_FORMAT_REJECTED' })
    );
    const refused = presenter.getStrip();
    expect(refused.level).toBe('error');
    presenter.setSnapshot('event', snapshot(open));
    expect(presenter.getStrip()).toEqual(refused);
    presenter.setSnapshot('event', snapshot());
    expect(presenter.getStrip().text).toBe('');
  });
  it('keeps an unrelated error while a field is edited', () => {
    const editing = { focusedInputEditName: 'username', focusedInputEditValue: '' };
    presenter.setSnapshot('event', snapshot(editing));
    presenter.setStatus('event', 'Error: Unable to save timeline.', 'error', 'export-timeline');
    presenter.setSnapshot('event', snapshot({ ...editing, focusedInputEditValue: 'b' }));
    expect(presenter.getStrip().text).toBe('Error: Unable to save timeline.');
  });
  it('reports runtime and script failures as errors, announced once each', () => {
    presenter.setSnapshot('event', snapshot({ lastRuntimeFailureCode: 'WML_TASK_FAILED' }));
    const failed = WAVES_COPY.status.error(WAVES_COPY.errors.runtimeTaskFailed);
    expect(presenter.getStrip()).toMatchObject({ text: failed, level: 'error' });
    expect(refs.liveAnnouncerEl.textContent).toBe(failed);
    presenter.setSnapshot(
      'event',
      snapshot({ lastScriptExecutionOk: false, lastScriptExecutionTrap: 'vm: test trap' })
    );
    const trap = WAVES_COPY.status.scriptExecutionFailed('script error', 'vm: test trap');
    expect(presenter.getStrip()).toMatchObject({ text: trap, level: 'error' });
    expect(refs.liveAnnouncerEl.textContent).toBe(trap);
  });
  it('keeps a script error until the card changes, whichever script then succeeds', () => {
    const on = (activeCardId: string, ok: boolean) =>
      presenter.setSnapshot(
        'event',
        snapshot({
          activeCardId,
          lastScriptExecutionOk: ok,
          ...(ok ? {} : { lastScriptExecutionTrap: 'loader: script unit not registered (a.wmlsc)' })
        })
      );
    on('a', false);
    const failed = presenter.getStrip();
    expect(failed.level).toBe('error');
    on('a', true); // Another script, as far as the engine tells the host.
    expect(presenter.getStrip()).toEqual(failed);
    on('b', true);
    expect(presenter.getStrip().text).toBe('');
  });
  it('announces 97 equal failures once', () => {
    const observer = new MutationObserver(() => undefined);
    observer.observe(refs.liveAnnouncerEl, { childList: true });
    for (let failure = 0; failure < 97; failure += 1)
      presenter.setStatus('event', 'Error: timed out');
    expect(observer.takeRecords()).toHaveLength(1);
    expect(refs.liveAnnouncerEl.textContent).toBe('Error: timed out');
    observer.disconnect();
  });

  const drawn = () => ({
    word: refs.statusEl.dataset.state,
    level: refs.statusEl.dataset.level,
    text: refs.statusEl.querySelector('#status-root')?.textContent
  });
  const bar = () => refs.navigationPhaseBarEl!;
  const fail = (message: string) =>
    presenter.showNavigationFailure(
      message,
      {
        layer: 'gateway',
        category: 'GATEWAY_TIMEOUT',
        requestId: 'waves-navigation-2-1',
        requestedUrl: 'wap://example.test/start.wml'
      },
      true
    );

  it('is drawn from the start', () => {
    expect(drawn()).toEqual({ word: 'starting', level: 'routine', text: '' });
  });
  it('leaves the message to the failure bar for as long as both hold it', () => {
    const { fetchFailed, unreachableAdvice } = WAVES_COPY.status;
    for (const message of [
      fetchFailed('gateway timed out'),
      `${fetchFailed('gateway timed out')} ${unreachableAdvice}`
    ]) {
      fail('gateway timed out');
      presenter.setStatus('event', message, 'error', 'navigation');
      expect(bar().querySelector('#navigation-error-message')?.textContent).toBe(message);
      expect(bar().hasAttribute('data-repeats-status')).toBe(true);
      // The strip still holds the failure, so it still must not repeat it.
      presenter.setStatus('event', 'Library opened.');
      expect(drawn()).toMatchObject({ level: 'error', text: message });
      expect(bar().hasAttribute('data-repeats-status')).toBe(true);
      // Another error is not on the bar, so the strip has to show it.
      presenter.setStatus('event', 'Error: Unable to save timeline.');
      expect(bar().hasAttribute('data-repeats-status')).toBe(false);
      presenter.setStatus('event', message, 'error', 'navigation');
      presenter.clearNavigationPresentation();
      expect(bar().hasAttribute('data-repeats-status')).toBe(false);
    }
  });
  it('a command that fails again leaves its error standing', async () => {
    const failing = (again: () => Promise<void>) =>
      presenter.runCommand('activate', async () => {
        await again();
        presenter.setStatus('event', 'Error: boom', 'error', 'activate');
      });
    const engine = Promise.resolve();
    await failing(() => engine);
    const observer = new MutationObserver(() => undefined);
    observer.observe(refs.statusEl, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true
    });
    await failing(async () => {
      // The rules have taken the error back, and the page still shows it.
      expect(presenter.getStrip().text).toBe('');
      expect(drawn().text).toBe('Error: boom');
      await engine;
    });
    // A command that waits in the queue has its error taken back again when its turn comes.
    await Promise.all([failing(() => engine), failing(async () => presenter.clearStatus())]);
    expect(observer.takeRecords()).toEqual([]);
    await presenter.runCommand('activate', () => engine);
    expect(drawn().text).toBe('');
    observer.disconnect();
  });

  // Every sequence of four things that can happen to the strip, with two commands that can overlap: 14,641
  // pages, each from a fresh start. Only the parts that the strip draws on are made afresh. Under coverage this
  // and the next test take 3 to 4 seconds here, and three to four times as long in CI, so each has a limit of its own.
  it('draws what the rules say, except for an error taken back while a command runs', async () => {
    const running = new Map<string, { end: () => void; over: Promise<void> }>();
    const toggle = async (source: string): Promise<void> => {
      const command = running.get(source);
      if (command) {
        running.delete(source);
        command.end();
        return command.over;
      }
      let end = (): void => undefined;
      const done = new Promise<void>((resolve) => (end = resolve));
      running.set(source, { end, over: presenter.runCommand(source, () => done) });
    };
    let cards = 0;
    const steps: Record<string, () => void | Promise<void>> = {
      routine: () => presenter.setStatus('event', 'Library opened.'),
      answer: () => presenter.setStatus(presenter.startAction(), 'Snapshot refreshed.'),
      notice: () => presenter.setStatus('event', 'Warning', 'notice', 'gateway-check'),
      error: () => presenter.setStatus('event', 'Error: boom', 'error', 'ok'),
      ok: () => toggle('ok'),
      export: () => toggle('export'),
      clear: () => presenter.clearStatus('ok'),
      card: () =>
        presenter.setSnapshot('event', snapshot({ activeCardId: `card-${(cards += 1)}` })),
      load: () => presenter.setSessionState({ ...initialSession, navigationStatus: 'loading' }),
      failure: () => {
        presenter.setSessionState({ ...initialSession, navigationStatus: 'error' });
        fail('timed out');
        presenter.setStatus(
          'event',
          WAVES_COPY.status.fetchFailed('timed out'),
          'error',
          'navigation'
        );
      },
      barGone: () => void presenter.clearNavigationPresentation()
    };
    const names = Object.keys(steps);
    const sequences = names
      .flatMap((a) => names.flatMap((b) => names.map((c) => [a, b, c])))
      .flatMap((start) => names.map((d) => [...start, d]));
    const faults = new Set<string>();
    const shared = createRefs();
    const freshBar = shared.navigationPhaseBarEl!.cloneNode(true);
    for (const sequence of sequences) {
      presenter.dispose();
      refs = {
        ...shared,
        statusEl: document.createElement('div'),
        navigationPhaseBarEl: freshBar.cloneNode(true) as HTMLElement
      };
      presenter = new BrowserPresenter(refs, initialSession, 20);
      presenter.setBootPhase('deck-ready');
      running.clear();
      for (const [index, name] of sequence.entries()) {
        const before = drawn();
        await steps[name]?.();
        const rules = presenter.getStrip();
        const page = drawn();
        const same = (Object.keys(page) as (keyof typeof page)[]).every(
          (key) => page[key] === rules[key]
        );
        const settled = !presenter.isCommandRunning();
        const standing = JSON.stringify(page) === JSON.stringify(before) && rules.text === '';
        const message = bar().querySelector('#navigation-error-message')?.textContent;
        const repeats = !bar().hidden && !!rules.text && message === rules.text;
        if (
          (settled || !standing ? !same : false) ||
          (settled && repeats !== bar().hasAttribute('data-repeats-status'))
        ) {
          faults.add(sequence.slice(0, index + 1).join(', '));
        }
      }
    }
    expect([...faults]).toEqual([]);
  }, 60_000);

  // Every sequence of four, from messages, Tools results and loads: 20,736. The model remembers a result from when it
  // was outranked until the strip has shown it, another result has come, or a load has started.
  it('shows a Tools result in the panel exactly while the strip has not been able to', () => {
    const load = (requestId: string) =>
      presenter.showNavigationPhase({
        phase: 'preparing',
        requestId,
        requestedUrl: 'wap://example.test/start.wml'
      });
    const posts = [
      ['result', 'Health: ok', 'routine'],
      ['result', 'Snapshot refreshed.', 'routine'],
      ['result', 'Error: no host', 'error'],
      // The same, when something that the user did later has been answered.
      ['late', 'Health: ok', 'routine'],
      ['late', 'Snapshot refreshed.', 'routine'],
      ['status', 'Health: ok', 'routine'],
      ['status', 'Library opened.', 'routine'],
      ['status', 'Warning', 'notice'],
      ['status', 'Error: boom', 'error']
    ] as const;
    type Step = (typeof posts)[number] | readonly ['load' | 'clear' | 'card'];
    const steps: Step[] = [...posts, ['load'], ['clear'], ['card']];
    const sequences = steps
      .flatMap((a) => steps.flatMap((b) => steps.map((c) => [a, b, c])))
      .flatMap((start) => steps.map((d) => [...start, d]));
    const line = refs.toolsResultEl!;
    const faults = new Set<string>();
    let cards = 0;
    const overtaken = presenter.startAction();
    presenter.setStatus(presenter.startAction(), 'Library opened.');
    for (const sequence of sequences) {
      load('reset');
      let waiting: string | null = null;
      for (const [index, [kind, text, level]] of sequence.entries()) {
        if (kind === 'result' || kind === 'late') {
          const by = kind === 'late' ? overtaken : presenter.startAction();
          presenter.setToolsResult(by, text!, level);
          waiting = text!;
          // An answer is on the strip, so the panel has nothing to add.
          if (kind === 'result' && presenter.getStrip().text !== text) {
            faults.add(`${text} is not on the strip`);
          }
        } else if (kind === 'status') presenter.setStatus('event', text!, level);
        else if (kind === 'clear') presenter.clearStatus();
        else if (kind === 'card') {
          presenter.setSnapshot('event', snapshot({ activeCardId: `card-${(cards += 1)}` }));
        } else {
          load('load');
          waiting = null;
        }
        if (presenter.getStrip().text === waiting) waiting = null;
        const shown = line.hidden ? null : line.querySelector('samp')?.textContent;
        if (shown !== waiting) {
          faults.add(
            sequence
              .slice(0, index + 1)
              .map((step) => step.slice(0, 2).join(' '))
              .join(', ')
          );
        }
      }
    }
    expect([...faults]).toEqual([]);
  }, 60_000);

  it('keeps the gateway warning in the Tools window when a late result says nothing that it can show', () => {
    const presenter = new BrowserPresenter(createRefs(), initialSession, 20);
    const { gatewayCheckFailed, networkUnavailable, libraryOpened } = WAVES_COPY.status;
    const warning = gatewayCheckFailed('http://a.test/', networkUnavailable);
    const { timelineExportCancelled, captureSaved, captureCancelled, snapshotRefreshed } =
      WAVES_COPY.status;
    for (const [result, shown] of [
      [timelineExportCancelled, warning],
      [captureSaved, warning],
      [captureCancelled, warning],
      [snapshotRefreshed, snapshotRefreshed]
    ] as const) {
      const first = presenter.startAction();
      presenter.setStatus(presenter.startAction(), libraryOpened);
      presenter.setStatus('event', gatewayCheckFailed('http://a.test/', 'x'), 'notice');
      presenter.setToolsResult(first, result);
      expect(presenter.getStrip().level, result).toBe('notice');
      expect(presenter.getDeveloperToolsState().hostStatus, result).toBe(shown);
    }
  });

  // Known gap. The engine repeats the result of the last script in every later frame, so the host cannot
  // tell an alert shown again from an old one. This waits for ticket C5-14, the script execution number, and then
  // for M1-37.
  // Add that number to these snapshots when it lands; then this passes, and `fails` has to go.
  it.fails('shows an alert again when its script runs again on a card that was left', () => {
    const lastScriptDialogRequests = [{ type: 'alert' as const, message: 'Hi' }];
    presenter.setSnapshot('event', snapshot({ activeCardId: 'a', lastScriptDialogRequests }));
    presenter.setSnapshot('event', snapshot({ activeCardId: 'b', lastScriptDialogRequests }));
    presenter.setSnapshot('event', snapshot({ activeCardId: 'a', lastScriptDialogRequests }));
    expect(presenter.getStrip().text).toBe('');
    presenter.setSnapshot('event', snapshot({ activeCardId: 'a', lastScriptDialogRequests }));
    expect(presenter.getStrip().text).toBe(WAVES_COPY.status.scriptDialogAlert('Hi'));
  });
  it('clears any message when a load starts, and when a page is fetched again for Back', () => {
    const phase = (name: 'preparing' | 'connecting' | 'gateway') =>
      presenter.showNavigationPhase({
        phase: name,
        requestId: 'waves-navigation-2-1',
        requestedUrl: 'wap://example.test/start.wml'
      });
    for (const first of ['preparing', 'connecting'] as const) {
      presenter.setStatus('event', 'Error: old');
      phase('gateway');
      expect(presenter.getStrip().text).toBe('Error: old');
      phase(first);
      expect(presenter.getStrip().text).toBe('');
    }
  });
  it('reads Starting until the engine is ready, then follows navigation', () => {
    const word = () => presenter.getStrip().word;
    expect(word()).toBe('starting');
    presenter.patchSessionState({ navigationStatus: 'loading' });
    expect(word()).toBe('starting');
    presenter.setBootPhase('engine-ready');
    expect(word()).toBe('loading');
    presenter.patchSessionState({ navigationStatus: 'idle' });
    presenter.patchSessionState({ navigationStatus: 'loaded' });
    expect(word()).toBe('stopped');
    // A bundled deck loads in one step, so its session never says that it is loading.
    presenter.noteLoadStarted();
    presenter.patchSessionState({ navigationStatus: 'loaded' });
    expect(word()).toBe('loaded');
    presenter.patchSessionState({ navigationStatus: 'error' });
    expect(word()).toBe('failed');
  });
});
