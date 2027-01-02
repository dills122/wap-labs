import { DEFAULT_APPLICATION_STATE_V1 } from '../../../contracts/application-state';
import type { HostAccessibility } from './host-accessibility';
import type { FetchResponse, HostSessionState } from '../../../contracts/transport';
import { ENGINE_RENDER_LIMITS, SCRIPT_ERROR_CATEGORY_LABELS } from '../../../contracts/engine';
import type {
  EngineRuntimeSnapshot,
  RenderList,
  ScriptDialogRequestSnapshot
} from '../../../contracts/engine';
import {
  appendTimelineEntry,
  boundedTimelineRetention,
  buildTimelineExport as buildTimelineExportPayload,
  clearTimelineState,
  createTimelineState,
  type TimelineExportPayload,
  type TimelineEntry,
  validateTimelineExport
} from './timeline';
import type { BrowserShellRefs } from './browser-shell-template';
import { LOCAL_DECK_EXAMPLES } from './local-examples';
import { inferStatusTone, uiEvents } from '../ui-helpers';
import { WAVES_CONFIG } from './waves-config';
import { runtimeFailureCopy, WAVES_COPY } from './waves-copy';
import type { DeveloperToolsHostBridge } from './developer-tools-bridge';
import { renderDeveloperToolsSummary, type DeveloperToolsState } from './developer-tools-workspace';
import {
  canvasFrameFromRenderList,
  CanvasViewportRenderer,
  ensureCanvasViewportElements,
  type CanvasViewportFrame,
  type CanvasViewportPanUpdate,
  type EngineClickCoordinates
} from './canvas-viewport-renderer';
import {
  projectDiagnosticUrl,
  projectHostStatus,
  projectRuntimeSnapshot,
  projectSessionState,
  projectStatusMessage,
  projectTransportResponse
} from './diagnostic-projection';
import {
  startsLoad,
  type NavigationFailureContext,
  type NavigationPhaseContext
} from './navigation-state';
import { moveLostFocus, syncContextHeader } from './host-view';
import {
  clearStripMessage,
  messageAfterFrame,
  nextStripNavigation,
  postStripMessage,
  runtimeFailureSource,
  stripView,
  type BootPhase,
  type StripCause,
  type StripLevel,
  type StripMessage,
  type StripState,
  type StripView,
  type UserAction
} from './strip/strip-state';
import { renderStatusStrip } from './strip/status-strip-view';

export type { BootPhase } from './strip/strip-state';

const REPEAT_NAV_HINT_CLASS = 'viewport-navigation-hint';
const SKELETON_LINE_CLASSES = [
  'skeleton-line',
  'skeleton-line skeleton-line-wide',
  'skeleton-line',
  'skeleton-line skeleton-line-short',
  'skeleton-line',
  'skeleton-line skeleton-line-wide',
  'skeleton-line'
] as const;

function activeDeckTitle(baseUrl: string): string {
  const bundled = LOCAL_DECK_EXAMPLES.find((example) => example.baseUrl === baseUrl);
  if (bundled) return bundled.label;
  try {
    const url = new URL(baseUrl);
    if (url.host) return url.pathname.split('/').filter(Boolean).pop() || url.hostname;
  } catch {
    // A snapshot without a usable absolute URL still has a visible stage heading.
  }
  return WAVES_COPY.shell.deckView;
}

export class BrowserPresenter {
  private readonly refs: BrowserShellRefs;

  private maxTimelineEvents: number;

  private accessibility: HostAccessibility = {
    theme: DEFAULT_APPLICATION_STATE_V1.settings.theme,
    highContrast: DEFAULT_APPLICATION_STATE_V1.settings.highContrast,
    reducedMotion: DEFAULT_APPLICATION_STATE_V1.settings.reducedMotion
  };
  private hostSessionState: HostSessionState;

  private timelineState = createTimelineState();

  private hasRenderedContent = false;
  private announcedDialogRequests: readonly ScriptDialogRequestSnapshot[] = [];
  private announcedScriptFailure: {
    trap: string | undefined;
    errorClass: string | undefined;
    errorCategory: string | undefined;
  } | null = null;
  private announcedRuntimeFailureCode: string | null = null;
  private latestSnapshot: EngineRuntimeSnapshot | null = null;
  private latestTransportResponse: FetchResponse | null = null;
  private sessionStateText = '';
  private timelineText = '';
  private snapshotText = '';
  private transportResponseText = '';
  private statusText = '';
  private strip: StripState = {
    bootPhase: 'booting',
    navigation: 'none',
    message: null,
    latestAction: 0,
    lastAnswered: 0
  };
  private commandsRunning = 0;
  // The last result of a Tools command that the strip has not been able to show, and the message that it
  // found there. That takes a result that came late, after something that the user did later was answered. The
  // docked panel and the separate window both read this.
  private waitingResult: { text: string; behind: StripMessage | null } | null = null;
  private latestRenderList: RenderList | null = null;
  private sessionStateDirty = true;
  private timelineDirty = true;
  private snapshotDirty = true;
  private transportResponseDirty = true;
  private navigationProgressTimer: ReturnType<typeof setTimeout> | undefined;
  private developerToolsBridge: DeveloperToolsHostBridge | undefined;
  private readonly viewportRenderer: CanvasViewportRenderer;
  // U7: flushDeveloperPanels() re-serializes whichever dev-panel sub-object
  // is dirty via JSON.stringify(..., null, 2). Each mutating setter used to
  // call it immediately and synchronously, so a burst of same-tick mutations
  // (e.g. patchSessionState's setSessionState + recordTimeline, or several
  // recordTimeline calls in a row while stepping through a navigation) paid
  // for a full flush pass per call instead of once for the batch. Mutating
  // setters now call scheduleDeveloperPanelFlush() instead, which coalesces
  // same-tick mutations into a single microtask-deferred flush. The
  // dev-drawer 'toggle' handler still flushes immediately (see below) so
  // opening the drawer shows current state synchronously rather than a tick
  // late.
  private flushScheduled = false;
  private readonly handleDevDrawerToggle = (): void => {
    this.flushDeveloperPanels();
  };

  constructor(refs: BrowserShellRefs, initialSession: HostSessionState, maxTimelineEvents: number) {
    this.refs = refs;
    this.maxTimelineEvents = maxTimelineEvents;
    this.hostSessionState = initialSession;
    const viewportElements =
      refs.viewportCanvasEl && refs.viewportAccessibleTextEl
        ? { canvas: refs.viewportCanvasEl, accessibleText: refs.viewportAccessibleTextEl }
        : ensureCanvasViewportElements(refs.viewportEl);
    this.viewportRenderer = new CanvasViewportRenderer(refs.viewportEl, viewportElements);
    this.refs.devDrawerEl.addEventListener('toggle', this.handleDevDrawerToggle);
    this.drawStrip();
  }

  // U6: mirrors the listener registered in the constructor so BrowserController
  // (which owns this presenter) has a symmetric teardown to call from its own
  // dispose(). Currently harmless because mountBrowserShell replaces #app's
  // innerHTML wholesale on every bootstrap/HMR cycle (dropping the old
  // listener with the old DOM), but the class should not rely on that.
  dispose(): void {
    this.refs.devDrawerEl.removeEventListener('toggle', this.handleDevDrawerToggle);
    if (this.navigationProgressTimer) {
      clearTimeout(this.navigationProgressTimer);
      this.navigationProgressTimer = undefined;
    }
    this.developerToolsBridge?.dispose();
    this.developerToolsBridge = undefined;
    this.viewportRenderer.dispose();
  }

  attachDeveloperToolsBridge(bridge: DeveloperToolsHostBridge): void {
    this.developerToolsBridge?.dispose();
    this.developerToolsBridge = bridge;
  }

  setHostAccessibility(settings: HostAccessibility): void {
    this.accessibility = settings;
    this.scheduleDeveloperPanelFlush();
  }

  getDeveloperToolsState(): DeveloperToolsState {
    return {
      accessibility: this.accessibility,
      hostStatus: this.projectWindowStatus(),
      sessionState: projectSessionState(this.hostSessionState),
      transportResponse: projectTransportResponse(this.latestTransportResponse),
      runtimeSnapshot: projectRuntimeSnapshot(this.latestSnapshot),
      timeline: this.timelineState.entries.map((entry) => ({
        ...entry,
        session: { ...entry.session },
        ...(entry.details ? { details: { ...entry.details } } : {})
      })),
      document: {
        coverage: this.refs.localExampleCoverageEl.textContent ?? '',
        description: this.refs.localExampleDescriptionEl.textContent ?? '',
        goal: this.refs.localExampleGoalEl.textContent ?? '',
        testingAcceptance: Array.from(
          this.refs.localExampleTestingAcEl.querySelectorAll('li'),
          (item) => item.textContent ?? ''
        )
      }
    };
  }

  getSessionState(): HostSessionState {
    return { ...this.hostSessionState };
  }

  setSessionState(next: HostSessionState): void {
    this.changeStrip({
      navigation: nextStripNavigation(
        this.strip.navigation,
        this.hostSessionState.navigationStatus,
        next.navigationStatus
      )
    });
    this.hostSessionState = next;
    this.sessionStateDirty = true;
    this.scheduleDeveloperPanelFlush();
    const shownUrl =
      this.hostSessionState.finalUrl ?? this.hostSessionState.requestedUrl ?? WAVES_COPY.shell.idle;
    this.refs.activeUrlLabelEl.textContent = shownUrl;
  }

  patchSessionState(patch: Partial<HostSessionState>): void {
    this.setSessionState({
      ...this.hostSessionState,
      ...patch
    });
    this.recordTimeline('session-state', 'state', { patch });
  }

  clearTimeline(): void {
    this.timelineState = clearTimelineState();
    this.timelineDirty = true;
    this.scheduleDeveloperPanelFlush();
  }

  setTimelineRetention(requested: number): void {
    this.maxTimelineEvents = boundedTimelineRetention(requested);
    if (this.timelineState.entries.length <= this.maxTimelineEvents) return;
    this.timelineState.entries = this.timelineState.entries.slice(-this.maxTimelineEvents);
    this.timelineDirty = true;
    this.scheduleDeveloperPanelFlush();
  }

  recordTimeline(
    action: string,
    phase: TimelineEntry['phase'],
    details?: Record<string, unknown>
  ): void {
    this.timelineState = appendTimelineEntry(
      this.timelineState,
      this.maxTimelineEvents,
      action,
      phase,
      this.getSessionState(),
      details
    );
    uiEvents.emit('timeline', { action, phase });
    this.timelineDirty = true;
    this.scheduleDeveloperPanelFlush();
  }

  // The user has done something that the app is now going to answer. Call this at the press, also for a command
  // that has to wait its turn, because the numbers say what the user did later. What comes of it is posted with
  // the number that this returns, however long it takes, and everything else is posted as an event. So nothing
  // depends on what happens to be running when a message arrives.
  startAction(): UserAction {
    this.strip = { ...this.strip, latestAction: this.strip.latestAction + 1 };
    return this.strip.latestAction;
  }

  // Every message is announced. The strip shows the answer to what the user did, until something that they did
  // later has been answered. It shows any other message unless it holds a more important one.
  setStatus(cause: StripCause, message: string, level?: StripLevel, source?: string): void {
    this.postStatus(cause, message, level, source);
    this.scheduleDeveloperPanelFlush();
  }

  // What a command in the Tools panel came to. If the strip holds something more important, the docked panel
  // shows it until the strip does, another result comes, or a load starts.
  setToolsResult(by: UserAction, message: string, level?: StripLevel, source?: string): void {
    this.setStatus(by, message, level, source);
    this.keepToolsResult(message);
  }

  private keepToolsResult(text: string): void {
    this.waitingResult = { text, behind: this.strip.message };
    this.drawWaitingResult();
  }

  private drawWaitingResult(): void {
    if (this.waitingResult?.text === this.strip.message?.text) this.waitingResult = null;
    const line = this.refs.toolsResultEl;
    const text = line?.querySelector('samp');
    if (!line || !text) return;
    line.hidden = !this.waitingResult;
    text.textContent = this.waitingResult?.text ?? '';
  }

  // The separate window has one line for everything, so a result gives way there once the strip has changed. One
  // that the window has no words for does not take the line.
  private projectWindowStatus(): string {
    const waiting = this.waitingResult;
    const result =
      waiting && waiting.behind === this.strip.message
        ? projectStatusMessage(waiting.text)
        : undefined;
    return (
      result ??
      projectHostStatus(
        this.statusText,
        this.hostSessionState.navigationStatus,
        this.getStrip().text
      )
    );
  }

  // A load takes every message with it. The strip shows that at once, or when the command has ended.
  clearForLoad(draw: 'now' | 'when-settled' = 'when-settled'): void {
    this.changeStrip({ message: null }, draw);
    this.waitingResult = null;
    this.drawWaitingResult();
  }

  // The Tools window shows the status too. Sending it this message would fail again, and report again.
  reportToolsWindowFailure(cause: StripCause, error: string): void {
    const message = WAVES_COPY.status.developerToolsWindowFailed(error);
    this.postStatus(cause, message, 'error', 'tools-window');
    this.keepToolsResult(message);
  }

  private postStatus(
    cause: StripCause,
    message: string,
    level: StripLevel = inferStatusTone(message) === 'error' ? 'error' : 'routine',
    source?: string
  ): void {
    this.statusText = message;
    if (this.matchesRecovery(message)) this.setPhaseBarText('#navigation-error-message', message);
    this.changeStrip(postStripMessage(this.strip, { text: message, level, source, cause }));
    this.announceOnce(message);
    uiEvents.emit('status', { message, tone: inferStatusTone(message) });
  }

  // The last message posted, whether or not the strip shows it.
  getStatus(): string {
    return this.statusText;
  }

  // Takes the message off the strip if it came from this source. Without a source, takes any message.
  clearStatus(source?: string): void {
    this.changeStrip({ message: clearStripMessage(this.strip.message, source) }, 'when-settled');
  }

  // A command takes back the error that it left last time. That is drawn once no command is running, so an
  // error that comes straight back stays still instead of blinking off and on. Any other change to the
  // strip is drawn at once.
  //
  // `run` gets the action that the command is, to post its answers with. A command that has waited its turn
  // brings the number that it got at the press.
  async runCommand(
    source: string,
    run: (by: UserAction) => Promise<void>,
    by = this.startAction()
  ): Promise<void> {
    this.commandsRunning += 1;
    try {
      this.clearStatus(source);
      await run(by);
    } finally {
      this.commandsRunning -= 1;
      this.drawStripWhenSettled();
    }
  }

  isCommandRunning(): boolean {
    return this.commandsRunning > 0;
  }

  private changeStrip(change: Partial<StripState>, draw: 'now' | 'when-settled' = 'now'): void {
    const before = this.strip;
    const after = { ...before, ...change };
    this.strip = after;
    if (
      after.bootPhase === before.bootPhase &&
      after.navigation === before.navigation &&
      after.message === before.message
    ) {
      return;
    }
    this.drawWaitingResult();
    if (draw === 'now') this.drawStrip();
    else this.drawStripWhenSettled();
  }

  // Draws nothing if a command is running. The last one to end draws.
  private drawStripWhenSettled(): void {
    if (!this.isCommandRunning()) this.drawStrip();
  }

  private drawStrip(): void {
    const view = this.getStrip();
    renderStatusStrip(this.refs.statusEl, view);
    this.refs.navigationPhaseBarEl?.toggleAttribute(
      'data-repeats-status',
      this.matchesRecovery(view.text)
    );
  }

  getStrip(): StripView {
    return stripView(this.strip);
  }

  // Bundled and raw decks load in one step, and the session never says that they are loading. Without
  // this, a strip that reads "Stopped" would keep doing so after the deck has loaded.
  noteLoadStarted(): void {
    this.changeStrip({ navigation: 'loading' });
  }

  showNavigationPhase(context: NavigationPhaseContext): void {
    if (startsLoad(context.phase)) this.clearForLoad('now');
    const bar = this.refs.navigationPhaseBarEl;
    if (!bar) {
      return;
    }
    bar.dataset.navigationState = 'loading';
    this.setPhaseBarText('#navigation-phase-label', WAVES_COPY.navigation.phase[context.phase]);
    this.setPhaseBarText(
      '#navigation-phase-detail',
      projectDiagnosticUrl(context.requestedUrl) ?? ''
    );
    this.setPhaseBarText(
      '#navigation-correlation-id',
      WAVES_COPY.navigation.correlation(context.requestId)
    );
    this.setNavigationRecoveryVisible(bar, false);
  }

  showNavigationFailure(
    message: string,
    context: NavigationFailureContext,
    canReturn: boolean
  ): void {
    const bar = this.refs.navigationPhaseBarEl;
    if (!bar) {
      return;
    }
    bar.dataset.navigationState = 'error';
    this.setPhaseBarText('#navigation-phase-label', WAVES_COPY.navigation.failed);
    this.setPhaseBarText('#navigation-phase-detail', '');
    this.setPhaseBarText(
      '#navigation-correlation-id',
      WAVES_COPY.navigation.correlation(context.requestId)
    );
    this.setPhaseBarText(
      '#navigation-error-title',
      WAVES_COPY.navigation.failureTitle(context.layer, context.category)
    );
    this.setPhaseBarText('#navigation-error-message', message);
    this.setNavigationRecoveryVisible(bar, true);
    const returnButton = bar.querySelector<HTMLButtonElement>('#btn-navigation-return');
    if (returnButton) {
      returnButton.hidden = !canReturn;
    }
    // WKWebView can leave focus on the body after clicking Load or hiding
    // Retry. Body key events would otherwise edit the preserved WML form.
    const doc = bar.ownerDocument;
    if (doc.activeElement === doc.body) {
      bar.querySelector<HTMLButtonElement>('#btn-navigation-retry')?.focus();
    }
  }

  // Returns a function that gives the focus back to the button in the bar that had it, if the bar is back.
  clearNavigationPresentation(): () => void {
    const bar = this.refs.navigationPhaseBarEl;
    if (!bar) {
      return () => undefined;
    }
    bar.dataset.navigationState = 'idle';
    return this.setNavigationRecoveryVisible(bar, false);
  }

  private setNavigationRecoveryVisible(bar: HTMLElement, visible: boolean): () => void {
    const goesAway = !visible && !bar.hidden;
    const focused = bar.ownerDocument.activeElement;
    bar.hidden = !visible;
    const recovery = bar.querySelector<HTMLElement>('#navigation-recovery');
    if (recovery) recovery.hidden = !visible;
    // Retry hides the bar before its load starts. The strip must not show the old failure in between.
    this.drawStripWhenSettled();
    const status = this.refs.developerToolsRootEl?.querySelector(
      '[data-devtools-value="navigation-status"]'
    );
    if (visible) {
      status?.setAttribute(
        'aria-describedby',
        'navigation-error-title navigation-error-message navigation-correlation-id'
      );
    } else {
      status?.removeAttribute('aria-describedby');
    }
    // WKWebView does not focus a button that the pointer clicks, so then Retry stands for any of them.
    return goesAway
      ? moveLostFocus(bar.contains(focused) ? focused : bar.querySelector('#btn-navigation-retry'))
      : () => undefined;
  }

  private setPhaseBarText(selector: string, value: string): void {
    const element = this.refs.navigationPhaseBarEl?.querySelector<HTMLElement>(selector);
    if (element) {
      element.textContent = value;
    }
  }

  setBootPhase(phase: BootPhase): void {
    document.body.setAttribute('data-boot-phase', phase);
    this.changeStrip({ bootPhase: phase });
    this.recordTimeline('boot-phase', 'state', { phase });
  }

  hasRenderedDeck(): boolean {
    return this.hasRenderedContent;
  }

  setViewportSkeleton(visible: boolean): void {
    if (visible) {
      this.refs.viewportEl.classList.add('viewport-skeleton');
      this.refs.viewportEl.setAttribute('aria-busy', 'true');
      if (!this.hasRenderedContent) {
        this.showInitialSkeleton();
      } else {
        // A repeat navigation (link click, reload, back/forward, external
        // intent) -- content is already on screen, so don't wipe it. Append a
        // small non-destructive hint reusing the existing skeleton-hint style
        // instead of building a separate progress affordance (see U1).
        this.showRepeatNavigationHint();
      }
      return;
    }

    this.refs.viewportEl.classList.remove('viewport-skeleton');
    this.refs.viewportEl.setAttribute('aria-busy', 'false');
    if (!this.hasRenderedContent) {
      this.clearSkeletonElements();
    } else {
      this.hideRepeatNavigationHint();
    }
  }

  // U1: shows a lightweight in-progress indicator for any navigation beyond
  // the very first deck render, gated behind a short delay so instant
  // local-mode loads never flash it. The very first render keeps its
  // existing immediate, full-skeleton behavior. Returns a callback the
  // caller must invoke (typically from a `finally`) once the navigation
  // settles, which cancels the pending delay or clears the indicator if it
  // already appeared. Callers are expected to run one navigation at a time
  // (already true for every current call site), so this does not attempt to
  // coordinate overlapping in-flight calls.
  beginNavigationProgress(delayMs: number = WAVES_CONFIG.navigationProgressDelayMs): () => void {
    if (!this.hasRenderedContent) {
      this.setViewportSkeleton(true);
      return () => {
        this.setViewportSkeleton(false);
      };
    }

    if (this.navigationProgressTimer) {
      clearTimeout(this.navigationProgressTimer);
      this.navigationProgressTimer = undefined;
    }
    let fired = false;
    this.navigationProgressTimer = setTimeout(() => {
      this.navigationProgressTimer = undefined;
      fired = true;
      this.setViewportSkeleton(true);
    }, delayMs);

    return () => {
      if (this.navigationProgressTimer) {
        clearTimeout(this.navigationProgressTimer);
        this.navigationProgressTimer = undefined;
      }
      if (fired) {
        this.setViewportSkeleton(false);
      }
    };
  }

  private showRepeatNavigationHint(): void {
    if (this.refs.viewportEl.querySelector(`.${REPEAT_NAV_HINT_CLASS}`)) {
      return;
    }
    const hint = document.createElement('div');
    hint.className = `skeleton-hint ${REPEAT_NAV_HINT_CLASS}`;
    hint.textContent = WAVES_COPY.shell.navigationPending;
    this.refs.viewportEl.append(hint);
  }

  private showInitialSkeleton(): void {
    if (this.refs.viewportEl.querySelector('.skeleton-line')) {
      return;
    }
    for (const className of SKELETON_LINE_CLASSES) {
      const line = document.createElement('div');
      line.className = className;
      this.refs.viewportEl.append(line);
    }
    const hint = document.createElement('div');
    hint.className = 'skeleton-hint';
    hint.textContent = WAVES_COPY.shell.firstRenderPending;
    this.refs.viewportEl.append(hint);
  }

  private clearSkeletonElements(): void {
    this.refs.viewportEl
      .querySelectorAll('.skeleton-line, .skeleton-hint')
      .forEach((element) => element.remove());
  }

  private hideRepeatNavigationHint(): void {
    this.refs.viewportEl.querySelector(`.${REPEAT_NAV_HINT_CLASS}`)?.remove();
  }

  // Whether the failure bar is on screen and holds this message, with or without what the status adds to it.
  private matchesRecovery(message: string): boolean {
    const bar = this.refs.navigationPhaseBarEl;
    const error = bar?.querySelector('#navigation-error-message')?.textContent;
    if (!error || bar?.hidden) return false;
    const { fetchFailed, deckParseFailed, unreachableAdvice } = WAVES_COPY.status;
    return [error, fetchFailed(error), deckParseFailed(error)].some(
      (text) => message === text || message === `${text} ${unreachableAdvice}`
    );
  }

  // Tells screen readers and changes nothing on screen. The same key pressed twice is announced
  // twice: a new text node is a change even when the words match.
  announce(message: string): void {
    this.refs.liveAnnouncerEl.replaceChildren(message);
  }

  // A repeated failure is announced once.
  private announceOnce(message: string): void {
    if (this.refs.liveAnnouncerEl.textContent !== message) {
      this.announce(message);
    }
  }

  // `cause` says what the engine was asked to do when it made this frame: something for the user, or a timer's
  // tick. What the frame reports, such as a script's alert, came of that.
  setSnapshot(cause: StripCause, snapshot: EngineRuntimeSnapshot): void {
    this.changeStrip({
      message: messageAfterFrame(this.strip.message, this.latestSnapshot, snapshot)
    });
    if (this.refs.activeDeckTitleEl && snapshot.baseUrl !== this.latestSnapshot?.baseUrl) {
      const title = activeDeckTitle(snapshot.baseUrl);
      this.refs.activeDeckTitleEl.dataset.deckTitle = title;
      syncContextHeader(this.refs.activeDeckTitleEl.ownerDocument, this.refs.activeDeckTitleEl);
    }
    this.latestSnapshot = snapshot;
    this.snapshotDirty = true;
    this.scheduleDeveloperPanelFlush();
    this.announceRuntimeFailure(cause, snapshot);
    this.announceScriptDialogRequests(cause, snapshot.lastScriptDialogRequests);
    this.announceScriptExecutionFailure(cause, snapshot);
  }

  // Render and Snapshot repeat the last failure, which is not news. A timer's tick starts afresh, so what its
  // frame reports is news even if a key has just failed in the same way.
  forgetRuntimeFailure(): void {
    this.announcedRuntimeFailureCode = null;
  }

  private announceRuntimeFailure(cause: StripCause, snapshot: EngineRuntimeSnapshot): void {
    const code = snapshot.lastRuntimeFailureCode;
    if (!code) {
      this.announcedRuntimeFailureCode = null;
      return;
    }
    if (this.announcedRuntimeFailureCode === code) {
      return;
    }
    this.announcedRuntimeFailureCode = code;
    const message = runtimeFailureCopy(code, snapshot.focusedInputEditName);
    if (message) {
      this.setStatus(cause, WAVES_COPY.status.error(message), 'error', runtimeFailureSource(code));
    }
  }

  getSnapshot(): EngineRuntimeSnapshot | null {
    return this.latestSnapshot ? { ...this.latestSnapshot } : null;
  }

  setTransportResponse(response: FetchResponse | null): void {
    this.latestTransportResponse = response;
    this.transportResponseDirty = true;
    this.scheduleDeveloperPanelFlush();
  }

  drawRenderList(
    renderList: RenderList,
    panUpdate?: CanvasViewportPanUpdate,
    frame?: CanvasViewportFrame
  ): void {
    assertHostRenderOutputWithinLimits(renderList);
    this.latestRenderList = {
      draw: renderList.draw.map((command) => ({ ...command }))
    };
    // Real content just landed -- cancel any pending delayed in-progress
    // indicator so it can't appear after the fact (see beginNavigationProgress).
    if (this.navigationProgressTimer) {
      clearTimeout(this.navigationProgressTimer);
      this.navigationProgressTimer = undefined;
    }
    this.setViewportSkeleton(false);
    this.hasRenderedContent = true;
    this.refs.viewportEl.classList.add('viewport-has-content');
    this.viewportRenderer.render(frame ?? canvasFrameFromRenderList(renderList), panUpdate);
  }

  viewportPointerToEngineCoordinates(
    clientX: number,
    clientY: number
  ): EngineClickCoordinates | null {
    return this.viewportRenderer.pointerToEngineCoordinates(clientX, clientY);
  }

  getRenderList(): RenderList | null {
    if (!this.latestRenderList) {
      return null;
    }
    return {
      draw: this.latestRenderList.draw.map((command) => ({ ...command }))
    };
  }

  serializeTimeline(): string {
    const payload: TimelineExportPayload = buildTimelineExportPayload(
      this.timelineState.entries,
      this.getSessionState()
    );
    validateTimelineExport(payload);
    return JSON.stringify(payload, null, WAVES_CONFIG.timelineExportJsonIndent);
  }

  exportTimeline(contents = this.serializeTimeline()): void {
    const blob = new Blob([contents], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = WAVES_CONFIG.timelineExportFilename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  timelineLength(): number {
    return this.timelineState.entries.length;
  }

  // U7: coalesces same-tick mutations (e.g. patchSessionState's
  // setSessionState + recordTimeline pair, or several recordTimeline calls
  // made back-to-back while stepping through a navigation) into a single
  // flush instead of one full JSON.stringify pass per mutating call.
  // flushDeveloperPanels() itself is unchanged -- it still only stringifies
  // whichever specific sub-object is dirty, and still no-ops entirely while
  // the drawer is closed.
  private scheduleDeveloperPanelFlush(): void {
    if (this.flushScheduled) {
      return;
    }
    this.flushScheduled = true;
    queueMicrotask(() => {
      this.flushScheduled = false;
      this.flushDeveloperPanels();
    });
  }

  private flushDeveloperPanels(): void {
    const drawerOpen = this.refs.devDrawerEl.open;
    const detachedOpen = this.developerToolsBridge?.isConnected() ?? false;
    if (!drawerOpen && !detachedOpen) {
      return;
    }
    const state = this.getDeveloperToolsState();
    if (this.refs.developerToolsRootEl) {
      renderDeveloperToolsSummary(this.refs.developerToolsRootEl, state);
    }
    if (drawerOpen && this.sessionStateDirty) {
      this.sessionStateText = this.writeTextIfChanged(
        this.refs.sessionStateEl,
        this.sessionStateText,
        JSON.stringify(state.sessionState, null, 2)
      );
      this.sessionStateDirty = false;
    }
    if (drawerOpen && this.timelineDirty) {
      this.timelineText = this.writeTextIfChanged(
        this.refs.timelineEl,
        this.timelineText,
        JSON.stringify(this.timelineState.entries, null, 2)
      );
      this.timelineDirty = false;
    }
    if (drawerOpen && this.snapshotDirty) {
      this.snapshotText = this.writeTextIfChanged(
        this.refs.snapshotEl,
        this.snapshotText,
        state.runtimeSnapshot ? JSON.stringify(state.runtimeSnapshot, null, 2) : ''
      );
      this.snapshotDirty = false;
    }
    if (drawerOpen && this.transportResponseDirty) {
      this.transportResponseText = this.writeTextIfChanged(
        this.refs.transportResponseEl,
        this.transportResponseText,
        state.transportResponse ? JSON.stringify(state.transportResponse, null, 2) : ''
      );
      this.transportResponseDirty = false;
    }
    if (detachedOpen) {
      this.developerToolsBridge?.publish(state);
    }
  }

  // Waves' WMLScript runtime resolves confirm()/prompt()/alert() calls to a
  // deterministic default (see engine-wasm/engine/src/wavescript/stdlib/dialogs.rs)
  // rather than blocking for real interactive input - there is no modal to show.
  // The frontend previously only used `lastScriptDialogRequests` for
  // change-detection and never surfaced it, so a script-triggered dialog was
  // invisible. Report it as a message instead of building an interactive
  // dialog subsystem, which would be scope creep beyond this deterministic MVP.
  private announceScriptDialogRequests(
    cause: StripCause,
    requests: readonly ScriptDialogRequestSnapshot[]
  ): void {
    if (requests.length === 0) {
      this.announcedDialogRequests = requests;
      return;
    }
    if (dialogRequestListsEqual(requests, this.announcedDialogRequests)) {
      return;
    }
    this.announcedDialogRequests = requests;
    this.setStatus(cause, requests.map(describeScriptDialogRequest).join(' '), 'notice', 'script');
  }

  // U2: the engine already classifies script failures via lastScriptExecutionOk
  // / lastScriptExecutionTrap / lastScriptExecutionErrorClass /
  // lastScriptExecutionErrorCategory (see EngineRuntimeSnapshot in
  // navigation-state.ts), but until now the frontend only read those fields
  // for render change-detection and never surfaced them -- so a WMLScript
  // fatal trap produced no visible message distinct from a normal action.
  // `lastScriptExecutionOk` is sticky on the engine side (it reflects the
  // *last* script that ran, not "this render"), so track what was already
  // announced and only report again when the trap actually changes -- the same
  // dedup shape as announceScriptDialogRequests above.
  private announceScriptExecutionFailure(cause: StripCause, snapshot: EngineRuntimeSnapshot): void {
    if (snapshot.lastScriptExecutionOk !== false) {
      return;
    }
    const current = {
      trap: snapshot.lastScriptExecutionTrap,
      errorClass: snapshot.lastScriptExecutionErrorClass,
      errorCategory: snapshot.lastScriptExecutionErrorCategory
    };
    if (
      this.announcedScriptFailure &&
      this.announcedScriptFailure.trap === current.trap &&
      this.announcedScriptFailure.errorClass === current.errorClass &&
      this.announcedScriptFailure.errorCategory === current.errorCategory
    ) {
      return;
    }
    this.announcedScriptFailure = current;
    const categoryLabel = describeScriptErrorCategory(current.errorCategory);
    const message = current.trap ?? WAVES_COPY.errors.unknownTransportFailure;
    this.setStatus(
      cause,
      WAVES_COPY.status.scriptExecutionFailed(categoryLabel, message),
      'error',
      'script'
    );
  }

  private writeTextIfChanged<T extends HTMLElement>(
    element: T,
    currentText: string,
    nextText: string
  ): string {
    if (currentText === nextText) {
      return currentText;
    }
    element.textContent = nextText;
    return nextText;
  }
}

function assertHostRenderOutputWithinLimits(renderList: RenderList): void {
  if (!Array.isArray(renderList.draw)) {
    throw new TypeError('Host render output must contain a draw-command array.');
  }
  if (renderList.draw.length > ENGINE_RENDER_LIMITS.maxDrawCommands) {
    throw new RangeError(
      `Host render output exceeds the ${ENGINE_RENDER_LIMITS.maxDrawCommands}-command limit.`
    );
  }

  let payloadUnits = 0;
  for (const command of renderList.draw) {
    if (typeof command.text !== 'string') {
      throw new TypeError('Host render output contains a command without bounded text.');
    }
    payloadUnits += command.text.length;
    if (command.type === 'link') {
      if (typeof command.href !== 'string') {
        throw new TypeError('Host render output contains a link without a bounded target.');
      }
      payloadUnits += command.href.length;
    }
    if (payloadUnits > ENGINE_RENDER_LIMITS.maxSerializedBytes) {
      throw new RangeError(
        `Host render output exceeds the ${ENGINE_RENDER_LIMITS.maxSerializedBytes}-unit payload limit.`
      );
    }
  }
}

const dialogRequestListsEqual = (
  a: readonly ScriptDialogRequestSnapshot[],
  b: readonly ScriptDialogRequestSnapshot[]
): boolean => {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  return a.every((request, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      request.type === other.type &&
      request.message === other.message &&
      ('defaultValue' in request ? request.defaultValue : undefined) ===
        ('defaultValue' in other ? other.defaultValue : undefined)
    );
  });
};

const describeScriptErrorCategory = (category: string | undefined): string =>
  (category && SCRIPT_ERROR_CATEGORY_LABELS[category]) || 'script error';

// Mirrors the engine's deterministic dialog resolution
// (engine-wasm/engine/src/wavescript/stdlib/dialogs.rs): confirm() always
// resolves to false/Cancel and prompt() always resolves to its declared
// default value (or empty string). Describing the resolved value here keeps
// the announcement accurate without the engine needing to round-trip it.
const describeScriptDialogRequest = (request: ScriptDialogRequestSnapshot): string => {
  if (request.type === 'alert') {
    return WAVES_COPY.status.scriptDialogAlert(request.message);
  }
  if (request.type === 'confirm') {
    return WAVES_COPY.status.scriptDialogConfirm(request.message);
  }
  return WAVES_COPY.status.scriptDialogPrompt(request.message, request.defaultValue ?? '');
};
