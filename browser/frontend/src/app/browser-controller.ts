import type {
  FetchRequestPolicy,
  HostNavigationSource,
  HostSessionState
} from '../../../contracts/transport';
import type { SafeSessionV1 } from '../../../contracts/application-state';
import {
  ENGINE_VIEWPORT_RANGE,
  type EngineFrame,
  type EngineInputEvent,
  type EngineKey,
  type EngineRuntimeSnapshot
} from '../../../contracts/engine';
import type { TauriHostClient } from '../../../contracts/generated/tauri-host-client';
import { isTauri } from '@tauri-apps/api/core';
import { saveTimelineFile } from './timeline-file-save';
import { EngineTimerRuntime } from './engine-timer-runtime';
import { FocusedControlEditController, type ControlEditDisposition } from './focused-control-edit';
import {
  createNavigationStateMachine,
  requestPolicyEqual,
  shouldRenderTimerSnapshot,
  startsLoad,
  type BackNavigationMode,
  type NavigationErrorKind
} from './navigation-state';
import { canHistoryBack } from '../session-history';
import { StartupNetworkProbeController } from './startup-network-probe';
import { KeyboardIntentRouter } from './keyboard-intent-router';
import { ShellEventBindings } from './shell-event-bindings';
import { projectDiagnosticUrl } from './diagnostic-projection';
import { defaultStartUrl } from './defaults';
import type { BrowserPresenter } from './browser-presenter';
import { syncRunModePresentation, type BrowserShellRefs } from './browser-shell-template';
import { watchForPress } from './host-view';
import {
  defaultLocalDeckExample,
  findLocalDeckExample,
  LOCAL_DECK_EXAMPLES,
  type LocalDeckExample
} from './local-examples';
import { WAVES_CONFIG } from './waves-config';
import { runtimeFailureCopy, WAVES_COPY } from './waves-copy';
import {
  FIELD_REJECTION,
  isFieldRejection,
  runtimeFailureSource,
  type StripCause,
  type UserAction
} from './strip/strip-state';
import {
  parseLocalExampleFavoriteTarget,
  parseNetworkFavoriteTarget,
  type FavoriteTarget
} from './favorites/favorite-model';

export type RunMode = 'local' | 'network';

export interface BrowserControllerOptions {
  onSafeSessionCommitted?: (session: SafeSessionV1) => void | Promise<void>;
  onUnsafeSessionCommitted?: () => void | Promise<void>;
}

const WAP_ACCEPT_HEADER = 'text/vnd.wap.wml, application/vnd.wap.wmlc, application/vnd.wap.wml+xml';

// Actions that are one command to the user, whichever key or button runs them. An error that one of them
// left goes when any of them runs again.
const COMMANDS: Record<string, string> = {
  'handle-key-enter': 'activate',
  'keyboard-enter': 'activate',
  'handle-key-up': 'up',
  'keyboard-up': 'up',
  'handle-key-down': 'down',
  'keyboard-down': 'down',
  'navigate-back': 'back',
  'keyboard-backspace': 'back'
};

// The keys that are the same command in an open list as outside it. Any other key edits.
const EDIT_KEYS: Record<string, string> = { Enter: 'activate', ArrowUp: 'up', ArrowDown: 'down' };

// The commands of the Tools panel, apart from the events capture and Open in Window.
const TOOLS_ACTIONS = new Set([
  'health',
  'render',
  'snapshot',
  'clear-external-intent',
  'export-timeline',
  'clear-timeline',
  'load-raw-wml'
]);

class NavigationActionFailure extends Error {
  constructor(error: unknown) {
    super(error instanceof Error ? error.message : String(error));
    this.name = 'NavigationActionFailure';
  }
}

export class BrowserController {
  private readonly hostClient: TauriHostClient;

  private readonly presenter: BrowserPresenter;

  private readonly refs: BrowserShellRefs;
  private readonly viewportCanvas: HTMLCanvasElement;

  private readonly navigation: ReturnType<typeof createNavigationStateMachine>;
  private readonly startupProbe: StartupNetworkProbeController;
  private readonly timerRuntime: EngineTimerRuntime;
  private readonly focusedControlEdit: FocusedControlEditController;
  // M1-08 residual: DOM listener wiring and keyboard-intent routing/queueing
  // were split out of this controller into their own boundary modules (see
  // shell-event-bindings.ts and keyboard-intent-router.ts). BrowserController
  // still owns run-mode orchestration and transport-URL loading directly, and
  // supplies the action bodies the two extracted modules call back into.
  private readonly shellEventBindings: ShellEventBindings;
  private readonly keyboardIntentRouter: KeyboardIntentRouter;

  private bootDeckReadyEmitted = false;
  private runMode: RunMode = 'local';
  private activeLocalExampleKey = defaultLocalDeckExample().key;
  private committedDeck?:
    { kind: 'local-example'; exampleId: string } | { kind: 'network'; url: string };
  private pendingNetworkDeckReset = false;
  private lastNetworkUrl: string;
  // U2: set by the navigation state machine's onNavigationError hook just
  // before loadTransportUrl below reads state.navigationStatus === 'error',
  // so the status text can be worded distinctly for a network-layer failure
  // vs. a deck that fetched fine but didn't parse into usable WML.
  private lastNavigationErrorKind: NavigationErrorKind = 'network';
  // Whether the last load failed because nothing answered at the address.
  private networkUnreachable = false;
  // U3: back-button availability tracking. Network mode has an exact answer
  // (host history array); local mode observes the engine's committed history
  // push sequence, including duplicate same-card accesses, and still uses the
  // result of an attempted Back as definitive empty-stack ground truth.
  private localBackAvailable = false;
  private pendingLocalTimerFrame: { generation: number; frame: EngineFrame } | undefined;
  private committedFrame: EngineFrame | undefined;
  private committedDeckGeneration = 0;
  private handledLinkBeforeTick: EngineRuntimeSnapshot | undefined;
  // The waiting link that the user knows about. Every frame repeats the link until it is cleared.
  private reportedExternalIntent: string | undefined;
  private networkNavigationCancellable = false;
  private lastFailedNavigation:
    | {
        url: string;
        source: HostNavigationSource;
        followExternalIntent: boolean;
        pushHistory: boolean;
        requestPolicy?: FetchRequestPolicy;
        headers?: Record<string, string>;
      }
    | undefined;

  constructor(
    hostClient: TauriHostClient,
    presenter: BrowserPresenter,
    refs: BrowserShellRefs,
    private readonly options: BrowserControllerOptions = {}
  ) {
    this.hostClient = hostClient;
    this.presenter = presenter;
    this.refs = refs;
    const viewportCanvas =
      refs.viewportCanvasEl ?? refs.viewportEl.querySelector<HTMLCanvasElement>('.viewport-canvas');
    if (!viewportCanvas) {
      throw new Error('Viewport canvas is unavailable');
    }
    this.viewportCanvas = viewportCanvas;
    this.lastNetworkUrl = refs.fetchUrlInput.value.trim() || defaultStartUrl();
    this.navigation = createNavigationStateMachine(
      this.hostClient,
      this.refs.fetchUrlInput.value,
      {
        onSessionState: (session) => {
          this.presenter.setSessionState(session);
          this.noteCommittedNetworkSession(session);
        },
        onFrame: (frame, cause) => {
          this.applyFrame(cause, frame);
          if (!this.bootDeckReadyEmitted) {
            this.bootDeckReadyEmitted = true;
            this.presenter.setBootPhase('deck-ready');
            this.presenter.setStatus(cause, WAVES_COPY.status.bootDeckReady);
          }
        },
        onNetworkDeckLoaded: (url) => {
          this.committedDeck = { kind: 'network', url };
        },
        onTransportResponse: (response) => this.presenter.setTransportResponse(response),
        onNetworkUnavailable: () => {
          this.networkUnreachable = true;
        },
        onNavigationError: (message, kind, context) => {
          this.lastNavigationErrorKind = kind;
          this.presenter.showNavigationFailure(message, context, this.presenter.hasRenderedDeck());
        },
        onNavigationPhase: (context) => {
          if (startsLoad(context.phase)) {
            this.networkUnreachable = false;
            // The load finds out for itself. The check can be about another address, and it can end later.
            this.startupProbe.cancel();
          }
          this.presenter.showNavigationPhase(context);
        },
        onNavigationCancellableChange: (cancellable) =>
          this.updateNavigationCancellable(cancellable),
        onStateEvent: (action, details) => {
          this.presenter.recordTimeline(action, 'state', details);
          if (action === 'engine-load-deck-context') {
            // A replacement deck can reuse the current URL and card ID.
            this.pendingNetworkDeckReset = true;
            // Every engineLoadDeckContextFrame call (local or network)
            // clears the engine's nav stack; keep the local back-availability
            // approximation in sync so it doesn't go stale across a mode
            // switch (see U3).
            this.localBackAvailable = false;
            this.updateBackButtonAvailability();
          }
        }
      },
      WAVES_CONFIG.maxExternalIntentHops
    );
    this.startupProbe = new StartupNetworkProbeController({
      fetchDeck: (request) => this.hostClient.fetchDeck(request),
      getTargetUrl: () => this.refs.fetchUrlInput.value,
      getRunMode: () => this.runMode,
      setLastNetworkUrl: (url) => {
        this.lastNetworkUrl = url;
      },
      recordTimeline: (action, details) => this.presenter.recordTimeline(action, 'state', details),
      // The user asked for the route, not for the check. It can finish seconds after any key.
      setStatus: (message, level) =>
        this.presenter.setStatus('event', message, level, 'gateway-check'),
      createHeaders: () => this.defaultNavigationHeaders(),
      wait
    });
    this.timerRuntime = new EngineTimerRuntime({
      canTick: () =>
        !this.keyboardIntentRouter.isActionInFlight() && !this.navigation.isNavigationInFlight(),
      getRunMode: () => this.runMode,
      advanceLocal: async (deltaMs) => {
        this.pendingLocalTimerFrame = undefined;
        if (this.navigation.isNavigationInFlight()) {
          return null;
        }
        const generation = this.navigation.captureNavigationGeneration();
        const previousSnapshot = this.presenter.getSnapshot();
        this.presenter.forgetRuntimeFailure();
        const frame = await this.hostClient.engineAdvanceTimeMsFrame({ deltaMs });
        if (
          this.runMode !== 'local' ||
          !this.navigation.isCurrentNavigation(generation) ||
          this.navigation.isNavigationInFlight()
        ) {
          return null;
        }
        this.noteLocalForwardNavigation(
          previousSnapshot?.historyPushSequence,
          frame.snapshot.historyPushSequence,
          previousSnapshot?.activeCardId,
          frame.snapshot.activeCardId,
          previousSnapshot?.browserContextEpoch,
          frame.snapshot.browserContextEpoch
        );
        if (shouldRenderTimerSnapshot(frame.snapshot, this.presenter.getSessionState())) {
          this.pendingLocalTimerFrame = { generation, frame };
        }
        return frame.snapshot;
      },
      advanceNetwork: async (deltaMs) => {
        this.presenter.forgetRuntimeFailure();
        this.handledLinkBeforeTick = await this.settleHandledLink();
        return this.navigation.applyEngineTimerTick(deltaMs);
      },
      getSessionState: () => this.presenter.getSessionState(),
      renderLocalSnapshot: async (snapshot) => {
        const pending = this.pendingLocalTimerFrame;
        this.pendingLocalTimerFrame = undefined;
        if (
          !pending ||
          pending.frame.snapshot !== snapshot ||
          this.runMode !== 'local' ||
          !this.navigation.isCurrentNavigation(pending.generation) ||
          this.navigation.isNavigationInFlight()
        ) {
          return;
        }
        this.applyFrame('event', pending.frame);
        this.syncLocalSessionFromSnapshot(snapshot);
      },
      handleExternalIntent: async (intentUrl, snapshot) => {
        if (this.runMode === 'local') {
          await this.handleExternalIntentInLocalMode('event', intentUrl);
          return;
        }
        await this.followNewLink('event', snapshot, this.handledLinkBeforeTick);
      },
      recordTimeline: (action, phase, details) =>
        this.presenter.recordTimeline(action, phase, details)
    });
    this.focusedControlEdit = new FocusedControlEditController({
      getSnapshot: () => this.presenter.getSnapshot(),
      loadSnapshot: () => this.hostClient.engineSnapshot(),
      syncSnapshot: (snapshot) => this.syncInteractiveSnapshot(snapshot),
      recordTimeline: (action, details) => this.presenter.recordTimeline(action, 'state', details),
      applyFrame: (by, frame) => this.applyFrame(by, frame),
      beginFocusedInputEdit: () => this.hostClient.engineBeginFocusedInputEditFrame(),
      setFocusedInputEditDraft: (value) =>
        this.hostClient.engineSetFocusedInputEditDraftFrame({ value }),
      commitFocusedInputEdit: () => this.hostClient.engineCommitFocusedInputEditFrame(),
      cancelFocusedInputEdit: () => this.hostClient.engineCancelFocusedInputEditFrame(),
      beginFocusedSelectEdit: () => this.hostClient.engineBeginFocusedSelectEditFrame(),
      moveFocusedSelectEdit: (delta) => this.hostClient.engineMoveFocusedSelectEditFrame({ delta }),
      commitFocusedSelectEdit: () => this.hostClient.engineCommitFocusedSelectEditFrame(),
      cancelFocusedSelectEdit: () => this.hostClient.engineCancelFocusedSelectEditFrame()
    });
    this.keyboardIntentRouter = new KeyboardIntentRouter({
      runAction: this.withAction,
      startAction: () => this.presenter.startAction(),
      insertFocusedText: (by, text) =>
        this.editFocusedControl(by, () => this.focusedControlEdit.insertText(by, text)),
      applyFocusedControlEditKey: (by, key) =>
        this.editFocusedControl(
          by,
          () => this.focusedControlEdit.applyKey(by, key),
          EDIT_KEYS[key]
        ),
      applyEngineKey: (by, key) => this.applyEngineKey(by, key),
      navigateBackWithFallback: (by) => this.navigateBackWithFallback(by),
      interruptNavigationForBack: () => {
        const snapshot = this.presenter.getSnapshot();
        if (
          !snapshot?.focusedInputEditName &&
          !snapshot?.focusedSelectEditName &&
          this.committedFrame?.presentation.focus?.targetKind !== 'input'
        ) {
          this.interruptPendingNavigation();
        }
      },
      waitForEngineTimerIdle: () => this.timerRuntime.whenIdle(),
      setStatus: (by, message) => this.presenter.setStatus(by, message),
      announce: (message) => this.presenter.announce(message),
      onActionInFlightChange: (inFlight) => {
        document.body.dataset.engineActionState = inFlight ? 'busy' : 'idle';
      }
    });
    this.shellEventBindings = new ShellEventBindings({
      refs: this.refs,
      runAction: this.withAction,
      startAction: () => this.presenter.startAction(),
      serializeEngineAction: (action) => this.keyboardIntentRouter.serializeEngineAction(action),
      interruptPendingNavigation: () => this.interruptPendingNavigation(),
      insertText: this.keyboardIntentRouter.insertText,
      onWindowKeydown: this.keyboardIntentRouter.handleWindowKeydown,
      actions: {
        health: this.handleHealthClick,
        loadRawWml: this.handleLoadRawWmlClick,
        fetchUrl: this.handleFetchUrlClick,
        fetchUrlEnter: this.handleFetchUrlEnter,
        reload: this.handleReloadClick,
        stopNavigation: this.handleStopNavigationClick,
        retryNavigation: this.handleRetryNavigationClick,
        changeNavigationRoute: this.handleChangeNavigationRouteClick,
        showNavigationDetails: this.handleShowNavigationDetailsClick,
        returnFromNavigationError: this.handleReturnFromNavigationErrorClick,
        changeMode: this.handleChangeModeClick,
        selectLocalExample: this.handleSelectLocalExampleClick,
        loadLocalExample: this.handleLoadLocalExampleClick,
        render: this.handleRenderClick,
        navigateBack: this.handleNavigateBackClick,
        snapshot: this.handleSnapshotClick,
        clearExternalIntent: this.handleClearExternalIntentClick,
        exportTimeline: this.handleExportTimelineClick,
        clearTimeline: this.handleClearTimelineClick,
        handleKey: this.handleKeyButtonPress
      }
    });
  }

  async init(sampleWml: string): Promise<void> {
    this.bootDeckReadyEmitted = false;
    document.body.dataset.engineActionState = 'idle';
    this.refs.wmlInput.value = sampleWml;
    this.presenter.setSessionState({
      runMode: this.runMode,
      navigationStatus: 'idle',
      requestedUrl: this.refs.fetchUrlInput.value
    });
    this.presenter.clearTimeline();
    this.presenter.setBootPhase('shell-ready');
    this.presenter.recordTimeline('bootstrap', 'state', {
      requestedUrl: this.refs.fetchUrlInput.value
    });
    this.presenter.setStatus('event', WAVES_COPY.status.bootShellReady);

    this.populateLocalExampleOptions();
    this.renderActiveLocalExampleNotes();
    this.shellEventBindings.bind();
    this.viewportCanvas.addEventListener('click', this.handleViewportClick);
    this.viewportCanvas.addEventListener('wheel', this.handleViewportWheel, { passive: false });
    this.timerRuntime.start();
    this.presenter.setBootPhase('engine-ready');
    const selectedMode = this.refs.runModeSelectEl.value === 'network' ? 'network' : 'local';
    // Nobody asked for what loads at start-up, so it gives way to a warning about the saved state.
    await this.setRunMode('event', selectedMode, { loadLocalOnEnter: true });
  }

  currentFavoriteTarget(): { title: string; target: FavoriteTarget } | undefined {
    const deck = this.committedDeck;
    if (!deck) return undefined;
    const card = this.committedFrame?.snapshot.activeCardId;
    if (deck.kind === 'local-example') {
      const example = findLocalDeckExample(deck.exampleId);
      const target = parseLocalExampleFavoriteTarget(deck.exampleId, card ? `#${card}` : undefined);
      return target.ok && example ? { title: example.label, target: target.value } : undefined;
    }
    const target = parseNetworkFavoriteTarget(networkCardUrl(deck.url, card));
    return target.ok ? { title: target.value.url, target: target.value } : undefined;
  }

  async openFavoriteTarget(by: UserAction, target: FavoriteTarget): Promise<void> {
    await this.keyboardIntentRouter.serializeEngineAction(() =>
      this.openFavoriteTargetNow(by, target)
    );
  }

  private async openFavoriteTargetNow(cause: StripCause, target: FavoriteTarget): Promise<void> {
    if (target.kind === 'network') {
      await this.setRunMode(cause, 'network', { loadLocalOnEnter: false });
      this.refs.fetchUrlInput.value = target.url;
      syncRunModePresentation(this.refs.runModeSelectEl);
      await this.loadTransportUrl(
        cause,
        target.url,
        'user',
        true,
        true,
        undefined,
        this.defaultNavigationHeaders()
      );
      return;
    }

    const example = findLocalDeckExample(target.exampleId);
    if (!example) {
      throw new Error(`Unknown bundled deck key: ${target.exampleId}`);
    }
    this.activeLocalExampleKey = example.key;
    this.refs.localExampleSelectEl.value = example.key;
    await this.setRunMode(cause, 'local', { loadLocalOnEnter: false });
    await this.loadLocalDeck(cause, example);
    if (target.fragment) {
      const frame = await this.hostClient.engineNavigateToCardFrame({
        cardId: target.fragment.slice(1)
      });
      this.applyFrame(cause, frame);
      this.syncLocalSessionFromSnapshot(frame.snapshot);
    }
  }

  async restoreSafeSession(cause: StripCause, session: SafeSessionV1): Promise<void> {
    await this.keyboardIntentRouter.serializeEngineAction(async () => {
      if (session.kind === 'local-example') {
        const target = parseLocalExampleFavoriteTarget(session.exampleId, session.fragment);
        if (!target.ok) throw new Error(target.issue.message);
        await this.openFavoriteTargetNow(cause, target.value);
        return;
      }
      const target = parseNetworkFavoriteTarget(session.url);
      if (!target.ok) throw new Error(target.issue.message);
      await this.setRunMode(cause, 'network', { loadLocalOnEnter: false });
      this.refs.fetchUrlInput.value = target.value.url;
      syncRunModePresentation(this.refs.runModeSelectEl);
      await this.loadTransportUrl(
        cause,
        target.value.url,
        'user',
        true,
        true,
        undefined,
        this.defaultNavigationHeaders()
      );
      if (this.presenter.getSessionState().navigationStatus !== 'loaded') {
        throw new Error('safe-session-network-restore-failed');
      }
    });
  }

  dispose(): void {
    this.startupProbe.cancel();
    void this.navigation.cancelPendingNavigation();
    this.timerRuntime.stop();
    this.shellEventBindings.unbind();
    this.viewportCanvas.removeEventListener('click', this.handleViewportClick);
    this.viewportCanvas.removeEventListener('wheel', this.handleViewportWheel);
    this.presenter.dispose();
  }

  // -- Shell click/keyboard action handlers ---------------------------------
  // The bodies below are the action implementations wired up to DOM events by
  // ShellEventBindings (see the `actions` object passed to it above). Kept as
  // bound arrow properties so they can be handed off by reference while still
  // resolving `this` correctly.

  private readonly handleHealthClick = async (by: UserAction): Promise<void> => {
    const message = await this.hostClient.health();
    this.presenter.setToolsResult(by, WAVES_COPY.status.health(message));
  };

  private readonly handleLoadRawWmlClick = async (by: UserAction): Promise<void> => {
    this.presenter.clearForLoad();
    this.startupProbe.cancel();
    await this.setViewportCols();
    const frame = await this.hostClient.engineLoadDeckContextFrame({
      wmlXml: this.refs.wmlInput.value,
      baseUrl: this.refs.baseUrlInput.value,
      contentType: 'text/vnd.wap.wml'
    });
    const snapshot = frame.snapshot;
    this.applyFrame(by, frame, true);
    this.timerRuntime.resetScriptTimers();
    this.timerRuntime.applySnapshot(snapshot);
    this.presenter.setTransportResponse(null);
    // This always loads directly through the engine, clearing its nav
    // stack regardless of which mode is active (see U3).
    this.localBackAvailable = false;
    this.updateBackButtonAvailability();
    // Before the session says that this deck is loaded, because that is when a session is saved.
    this.committedDeck = undefined;
    if (this.runMode === 'network') {
      this.lastFailedNavigation = undefined;
      this.navigation.noteDirectLoad();
      this.presenter.clearNavigationPresentation();
    }
    this.presenter.noteLoadStarted();
    this.presenter.patchSessionState({
      navigationStatus: 'loaded',
      requestedUrl: this.refs.baseUrlInput.value,
      finalUrl: this.refs.baseUrlInput.value,
      contentType: 'text/vnd.wap.wml',
      activeCardId: snapshot.activeCardId,
      focusedLinkIndex: snapshot.focusedLinkIndex,
      externalNavigationIntent: snapshot.externalNavigationIntent,
      lastError: undefined
    });
    void this.options.onUnsafeSessionCommitted?.();
    this.presenter.setToolsResult(by, WAVES_COPY.status.rawWmlLoaded);
  };

  private readonly handleFetchUrlClick = async (by: UserAction): Promise<void> => {
    if (this.networkNavigationCancellable) {
      await this.handleStopNavigationClick(by);
      return;
    }
    await this.keyboardIntentRouter.serializeEngineAction(async () => {
      // Re-check after waiting for any preceding input edit. A navigation may
      // have started from another entry point while this action was queued.
      if (this.networkNavigationCancellable) {
        await this.handleStopNavigationClick(by);
        return;
      }
      if (this.runMode === 'local') {
        await this.loadSelectedLocalDeck(by);
        return;
      }
      await this.loadTransportUrl(
        by,
        this.refs.fetchUrlInput.value,
        'user',
        true,
        true,
        undefined,
        this.defaultNavigationHeaders()
      );
    });
  };

  private interruptPendingNavigation(): void {
    if (this.networkNavigationCancellable) {
      void this.navigation.cancelPendingNavigation();
    }
  }

  private readonly handleFetchUrlEnter = async (by: UserAction): Promise<void> => {
    const address = this.refs.fetchUrlInput.value;
    this.interruptPendingNavigation();
    await this.keyboardIntentRouter.serializeEngineAction(async () => {
      if (this.runMode === 'local') {
        await this.loadSelectedLocalDeck(by);
        return;
      }
      this.refs.fetchUrlInput.value = address;
      await this.loadTransportUrl(
        by,
        address,
        'user',
        true,
        true,
        undefined,
        this.defaultNavigationHeaders()
      );
    });
  };

  private readonly handleReloadClick = async (by: UserAction): Promise<void> => {
    if (this.runMode === 'local') {
      await this.loadSelectedLocalDeck(by);
      return;
    }
    const snapshot = this.presenter.getSnapshot();
    // Reload is the explicit retry affordance for a quarantined engine task;
    // retry its preserved request once instead of clearing the engine intent.
    if (
      snapshot?.externalNavigationIntent &&
      this.navigation.isExternalIntentQuarantined(
        snapshot.externalNavigationIntent,
        snapshot.externalNavigationRequestPolicy
      )
    ) {
      this.refs.fetchUrlInput.value = snapshot.externalNavigationIntent;
      await this.loadTransportUrl(
        by,
        snapshot.externalNavigationIntent,
        'external-intent',
        true,
        true,
        snapshot.externalNavigationRequestPolicy,
        this.defaultNavigationHeaders()
      );
      return;
    }
    const state = this.presenter.getSessionState();
    const reloadUrl = networkLocation(state) ?? this.refs.fetchUrlInput.value;
    this.refs.fetchUrlInput.value = reloadUrl;
    await this.loadTransportUrl(
      by,
      reloadUrl,
      'reload',
      true,
      false,
      undefined,
      this.defaultNavigationHeaders()
    );
  };

  private readonly handleStopNavigationClick = async (by: UserAction): Promise<void> => {
    if (!this.networkNavigationCancellable) return;
    const cancellation = this.navigation.cancelPendingNavigation();
    if (cancellation) {
      await cancellation;
    }
    const committedUrl = this.navigation.getSessionState().finalUrl ?? this.lastNetworkUrl;
    if (committedUrl) {
      this.refs.fetchUrlInput.value = committedUrl;
    }
    this.presenter.clearNavigationPresentation();
    this.presenter.setStatus(by, WAVES_COPY.status.navigationStopped);
    this.updateBackButtonAvailability();
  };

  private readonly handleRetryNavigationClick = async (by: UserAction): Promise<void> => {
    const failed = this.lastFailedNavigation;
    if (this.navigation.getSessionState().navigationSource === 'history-back') {
      this.presenter.clearNavigationPresentation();
      await this.handleNavigateBackClick(by);
      return;
    }
    if (!failed) {
      return;
    }
    this.presenter.clearNavigationPresentation();
    await this.loadTransportUrl(
      by,
      failed.url,
      failed.source,
      failed.followExternalIntent,
      failed.pushHistory,
      failed.requestPolicy,
      failed.headers
    );
  };

  private readonly handleChangeNavigationRouteClick = async (by: UserAction): Promise<void> => {
    this.refs.fetchUrlInput.disabled = false;
    this.refs.fetchUrlInput.focus();
    this.refs.fetchUrlInput.select();
    this.presenter.setStatus(by, WAVES_COPY.navigation.chooseAnotherRoute);
  };

  private readonly handleShowNavigationDetailsClick = async (): Promise<void> => {
    if (!this.refs.utilityRailPanelEl?.open) {
      document.querySelector<HTMLButtonElement>('#btn-inspector')?.click();
    }
    const workspace = this.refs.developerToolsRootEl;
    workspace?.querySelector<HTMLButtonElement>('#devtools-tab-overview')?.click();
    workspace?.querySelector<HTMLElement>('[data-devtools-value="navigation-status"]')?.focus();
  };

  private readonly handleReturnFromNavigationErrorClick = async (by: UserAction): Promise<void> => {
    this.navigation.recoverToCommittedState();
    this.lastFailedNavigation = undefined;
    const committedUrl = networkLocation(this.navigation.getSessionState());
    if (committedUrl) {
      this.lastNetworkUrl = committedUrl;
      this.refs.fetchUrlInput.value = committedUrl;
    }
    this.presenter.clearNavigationPresentation();
    this.presenter.clearStatus();
    this.presenter.setStatus(by, WAVES_COPY.navigation.returnedToDeck);
    this.refs.viewportEl.focus();
  };

  private readonly handleChangeModeClick = async (by: UserAction): Promise<void> => {
    const nextMode: RunMode = this.refs.runModeSelectEl.value === 'network' ? 'network' : 'local';
    await this.setRunMode(by, nextMode, { loadLocalOnEnter: false });
  };

  private readonly handleSelectLocalExampleClick = async (by: UserAction): Promise<void> => {
    this.activeLocalExampleKey = this.refs.localExampleSelectEl.value;
    this.renderActiveLocalExampleNotes();
    if (this.runMode === 'local') {
      await this.loadSelectedLocalDeck(by);
    }
  };

  private readonly handleLoadLocalExampleClick = async (by: UserAction): Promise<void> => {
    await this.loadSelectedLocalDeck(by);
  };

  private readonly handleRenderClick = async (by: UserAction): Promise<void> => {
    await this.renderAndSnapshot(by);
    this.presenter.setToolsResult(by, WAVES_COPY.status.renderedCurrentCard);
  };

  private readonly handleNavigateBackClick = async (by: UserAction): Promise<void> => {
    const mode = await this.navigateBackWithFallback(by);
    if (mode === 'engine') {
      this.presenter.setStatus(by, WAVES_COPY.status.navigateBackEngine);
    } else if (mode === 'host') {
      this.presenter.setStatus(by, WAVES_COPY.status.navigateBackBrowser);
    } else if (mode === 'none') {
      this.presenter.setStatus(by, WAVES_COPY.status.navigateBackNone);
    }
  };

  private readonly handleSnapshotClick = async (by: UserAction): Promise<void> => {
    await this.renderAndSnapshot(by);
    this.presenter.setToolsResult(by, WAVES_COPY.status.snapshotRefreshed);
  };

  private readonly handleClearExternalIntentClick = async (by: UserAction): Promise<void> => {
    const generation = this.navigation.captureNavigationGeneration();
    const frame = await this.hostClient.engineClearExternalNavigationIntentFrame();
    if (
      !this.navigation.isCurrentNavigation(generation) ||
      this.navigation.isNavigationInFlight()
    ) {
      return;
    }
    const snapshot = frame.snapshot;
    this.applyFrame(by, frame);
    this.presenter.patchSessionState({
      externalNavigationIntent: snapshot.externalNavigationIntent
    });
    this.presenter.setToolsResult(by, WAVES_COPY.status.clearedExternalIntent);
  };

  private readonly handleExportTimelineClick = async (by: UserAction): Promise<void> => {
    if (this.presenter.timelineLength() === 0) {
      throw new Error(WAVES_COPY.status.noTimelineToExport);
    }
    // Capture the visible window before the export action can evict its oldest entry.
    const contents = this.presenter.serializeTimeline();
    this.presenter.recordTimeline('export-timeline', 'start');
    if (isTauri()) {
      if (!(await saveTimelineFile(contents))) {
        this.presenter.setToolsResult(by, WAVES_COPY.status.timelineExportCancelled);
        return;
      }
    } else {
      this.presenter.exportTimeline(contents);
    }
    this.presenter.setToolsResult(by, WAVES_COPY.status.exportedTimeline);
  };

  private readonly handleClearTimelineClick = async (by: UserAction): Promise<void> => {
    this.presenter.clearTimeline();
    this.presenter.setToolsResult(by, WAVES_COPY.status.clearedTimeline);
  };

  private readonly handleKeyButtonPress = async (key: EngineKey): Promise<void> => {
    await this.keyboardIntentRouter.handleButtonKey(key);
  };

  private readonly handleViewportClick = (event: MouseEvent): void => {
    const committedFrame = this.committedFrame;
    if (event.button !== 0 || !committedFrame) {
      return;
    }
    const coordinates = this.presenter.viewportPointerToEngineCoordinates(
      event.clientX,
      event.clientY
    );
    if (
      !coordinates ||
      coordinates.y < 0 ||
      coordinates.y >= committedFrame.presentation.viewport.rows
    ) {
      return;
    }
    const input: EngineInputEvent = {
      type: 'click',
      frameId: committedFrame.presentation.frameId,
      x: coordinates.x,
      y: coordinates.y
    };
    // A click on an item is the OK command. A click beside the items runs nothing in the deck.
    const onItem = committedFrame.presentation.hitRegions.some(
      ({ x, y, width, height }) =>
        input.x >= x && input.x < x + width && input.y >= y && input.y < y + height
    );
    const command = onItem ? 'activate' : 'viewport-click';
    const deckGeneration = this.committedDeckGeneration;
    const by = this.presenter.startAction();
    void this.keyboardIntentRouter.serializeEngineAction(async () => {
      // The display can change while the click waits. What the user clicked is then gone.
      if (
        this.committedDeckGeneration !== deckGeneration ||
        this.committedFrame?.presentation.frameId !== input.frameId
      ) {
        return;
      }
      await this.withAction(
        'viewport-click',
        () =>
          this.applyEngineMutation(
            by,
            () => this.hostClient.engineHandleInputFrame({ event: input }),
            () => this.navigation.applyEngineInput(input, by),
            command
          ),
        command
      )(by);
    });
  };

  private readonly handleViewportWheel = (event: WheelEvent): void => {
    if (event.ctrlKey || !Number.isFinite(event.deltaY) || event.deltaY === 0) {
      return;
    }
    if (!this.committedFrame) {
      return;
    }
    event.preventDefault();
    const deltaRows = event.deltaY > 0 ? 1 : -1;
    const by = this.presenter.startAction();
    void this.keyboardIntentRouter.serializeEngineAction(() =>
      this.withAction('viewport-scroll', async () => {
        const committedFrame = this.committedFrame;
        if (!committedFrame) {
          return;
        }
        const input: EngineInputEvent = {
          type: 'scroll',
          frameId: committedFrame.presentation.frameId,
          deltaRows
        };
        await this.applyEngineMutation(
          by,
          () => this.hostClient.engineHandleInputFrame({ event: input }),
          () => this.navigation.applyEngineInput(input, by),
          'viewport-scroll'
        );
      })(by)
    );
  };

  // ---------------------------------------------------------------------

  private populateLocalExampleOptions(): void {
    this.refs.localExampleSelectEl.replaceChildren();
    for (const example of LOCAL_DECK_EXAMPLES) {
      const option = document.createElement('option');
      option.value = example.key;
      option.textContent = example.label;
      this.refs.localExampleSelectEl.append(option);
    }
    const fallback = defaultLocalDeckExample();
    const active = findLocalDeckExample(this.activeLocalExampleKey) ?? fallback;
    this.activeLocalExampleKey = active.key;
    this.refs.localExampleSelectEl.value = active.key;
  }

  private applyModeUiState(): void {
    const localMode = this.runMode === 'local';
    this.refs.fetchUrlInput.disabled = localMode;
    this.refs.fetchUrlInput.setAttribute('aria-disabled', localMode ? 'true' : 'false');
    const fetchButton = document.querySelector<HTMLButtonElement>('#btn-fetch-url');
    if (fetchButton) {
      fetchButton.disabled = localMode;
      fetchButton.setAttribute('aria-disabled', localMode ? 'true' : 'false');
    }
    this.refs.loadLocalBtnEl.disabled = !localMode;
    this.refs.localExampleSelectEl.disabled = !localMode;
    this.refs.localExampleWrapEl.style.opacity = localMode ? '1' : '0.72';
    this.refs.localExampleNotesEl.style.display = localMode ? 'block' : 'none';
    if (!localMode) {
      this.refs.localExampleNotesEl.open = false;
    }
  }

  // BACK is a hard WML user-agent affordance. History availability remains
  // presentation metadata, but never makes the control unreachable.
  private updateBackButtonAvailability(): void {
    const available =
      this.runMode === 'local'
        ? this.localBackAvailable
        : canHistoryBack(this.navigation.getHistoryState());
    this.shellEventBindings.setBackButtonAvailable(available);
  }

  private updateNavigationCancellable(cancellable: boolean): void {
    this.networkNavigationCancellable = cancellable;
    const fetchButton = document.querySelector<HTMLButtonElement>('#btn-fetch-url');
    if (!fetchButton) {
      return;
    }
    fetchButton.textContent = cancellable ? WAVES_COPY.shell.stop : WAVES_COPY.shell.go;
    fetchButton.dataset.navigationAction = cancellable ? 'stop' : 'go';
    fetchButton.setAttribute(
      'aria-label',
      cancellable ? WAVES_COPY.shell.stop : WAVES_COPY.shell.go
    );
  }

  // See localBackAvailable above: a sequence advance means the engine's nav
  // stack just grew, even when the destination card ID equals the source ID.
  private noteLocalForwardNavigation(
    previousHistoryPushSequence: number | undefined,
    nextHistoryPushSequence: number | undefined,
    previousCardId: string | undefined,
    nextCardId: string | undefined,
    previousBrowserContextEpoch: number | undefined,
    nextBrowserContextEpoch: number | undefined
  ): void {
    if (
      this.runMode === 'local' &&
      previousBrowserContextEpoch !== undefined &&
      nextBrowserContextEpoch !== undefined &&
      previousBrowserContextEpoch !== nextBrowserContextEpoch
    ) {
      this.localBackAvailable = false;
      this.updateBackButtonAvailability();
      return;
    }
    const historyPushed =
      previousHistoryPushSequence !== undefined && nextHistoryPushSequence !== undefined
        ? previousHistoryPushSequence !== nextHistoryPushSequence
        : previousCardId !== nextCardId;
    if (this.runMode !== 'local' || !historyPushed) {
      return;
    }
    this.localBackAvailable = true;
    this.updateBackButtonAvailability();
  }

  private async setRunMode(
    cause: StripCause,
    mode: RunMode,
    options: { loadLocalOnEnter: boolean }
  ): Promise<void> {
    this.presenter.clearStatus();
    this.startupProbe.cancel();
    const cancellation = this.navigation.cancelPendingNavigation();
    if (cancellation) {
      await cancellation;
    }
    if (this.runMode === 'network' && mode === 'local') {
      this.lastFailedNavigation = undefined;
      this.navigation.recoverToCommittedState();
      this.presenter.clearNavigationPresentation();
    }
    this.runMode = mode;
    this.refs.runModeSelectEl.value = mode;
    syncRunModePresentation(this.refs.runModeSelectEl);
    this.applyModeUiState();
    this.presenter.patchSessionState({ runMode: mode });
    if (mode === 'local') {
      // A link that was already waiting was followed on the Network route. It is not news here.
      this.reportedExternalIntent =
        this.presenter.getSnapshot()?.externalNavigationIntent ?? undefined;
      this.presenter.setStatus(cause, WAVES_COPY.status.localModeEnabled);
      if (options.loadLocalOnEnter || !this.presenter.hasRenderedDeck()) {
        await this.loadSelectedLocalDeck(cause);
      }
      this.updateBackButtonAvailability();
      return;
    }

    this.refs.fetchUrlInput.value = this.lastNetworkUrl || defaultStartUrl();
    this.presenter.setStatus(
      cause,
      WAVES_COPY.status.networkModeEnabled(this.refs.fetchUrlInput.value)
    );
    this.startupProbe.start();
    this.updateBackButtonAvailability();
  }

  private async loadSelectedLocalDeck(cause: StripCause): Promise<void> {
    const selected = this.refs.localExampleSelectEl.value || this.activeLocalExampleKey;
    const example = findLocalDeckExample(selected);
    if (!example) {
      throw new Error(`Unknown bundled deck key: ${selected}`);
    }
    this.activeLocalExampleKey = example.key;
    this.renderLocalExampleNotes(example);
    await this.loadLocalDeck(cause, example);
  }

  private renderActiveLocalExampleNotes(): void {
    const fallback = defaultLocalDeckExample();
    const active = findLocalDeckExample(this.activeLocalExampleKey) ?? fallback;
    this.activeLocalExampleKey = active.key;
    this.renderLocalExampleNotes(active);
  }

  private renderLocalExampleNotes(example: LocalDeckExample): void {
    const coverage = [...example.workItems, ...example.specItems];
    this.refs.localExampleCoverageEl.textContent =
      coverage.length > 0
        ? `${WAVES_COPY.shell.localExampleCoverage} ${coverage.join(', ')}`
        : `${WAVES_COPY.shell.localExampleCoverage} (none)`;
    this.refs.localExampleDescriptionEl.textContent = `${WAVES_COPY.shell.localExampleDescription} ${example.description}`;
    this.refs.localExampleGoalEl.textContent = `${WAVES_COPY.shell.localExampleGoal} ${example.goal}`;

    this.refs.localExampleTestingAcEl.replaceChildren();
    for (const item of example.testingAc) {
      const li = document.createElement('li');
      li.textContent = item;
      this.refs.localExampleTestingAcEl.append(li);
    }
  }

  private async loadLocalDeck(cause: StripCause, example: LocalDeckExample): Promise<void> {
    this.presenter.clearForLoad();
    await this.setViewportCols();
    const endNavigationProgress = this.presenter.beginNavigationProgress();

    try {
      const frame = await this.hostClient.engineLoadDeckContextFrame({
        wmlXml: example.wml,
        baseUrl: example.baseUrl,
        contentType: 'text/vnd.wap.wml'
      });
      const snapshot = frame.snapshot;
      this.applyFrame(cause, frame, true);
      // A fresh deck load always clears the engine's nav stack (see U3).
      this.localBackAvailable = false;
      if (!this.bootDeckReadyEmitted) {
        this.bootDeckReadyEmitted = true;
        this.presenter.setBootPhase('deck-ready');
      }
      this.presenter.setTransportResponse(null);
      this.refs.fetchUrlInput.value = example.baseUrl;
      this.presenter.noteLoadStarted();
      this.presenter.patchSessionState({
        runMode: this.runMode,
        navigationStatus: 'loaded',
        requestedUrl: example.baseUrl,
        finalUrl: example.baseUrl,
        contentType: 'text/vnd.wap.wml',
        activeCardId: snapshot.activeCardId,
        focusedLinkIndex: snapshot.focusedLinkIndex,
        externalNavigationIntent: snapshot.externalNavigationIntent,
        navigationSource: 'user',
        lastError: undefined
      });
      this.committedDeck = { kind: 'local-example', exampleId: example.key };
      this.noteCommittedLocalSession(snapshot.activeCardId);
      this.timerRuntime.resetScriptTimers();
      this.timerRuntime.applySnapshot(snapshot);
      this.presenter.setStatus(cause, WAVES_COPY.status.loadedLocalDeck(example.label));
    } finally {
      endNavigationProgress();
      this.updateBackButtonAvailability();
    }
  }

  private async handleExternalIntentInLocalMode(
    cause: StripCause,
    intentUrl: string
  ): Promise<void> {
    this.refs.fetchUrlInput.value = intentUrl;
    this.presenter.patchSessionState({ externalNavigationIntent: intentUrl });
    if (intentUrl === this.reportedExternalIntent) return;
    this.reportedExternalIntent = intentUrl;
    this.presenter.setStatus(cause, WAVES_COPY.status.localExternalIntentCaptured(intentUrl));
  }

  private syncLocalSessionFromSnapshot(snapshot: EngineRuntimeSnapshot): void {
    this.syncLocalSessionFromSnapshotWithOptions(snapshot, true);
  }

  private syncLocalSessionFromSnapshotWithOptions(
    snapshot: EngineRuntimeSnapshot,
    recordTimeline: boolean
  ): void {
    const resolvedUrl = snapshot.baseUrl || this.refs.fetchUrlInput.value;
    const patch: Partial<HostSessionState> = {
      runMode: this.runMode,
      navigationStatus: 'loaded',
      requestedUrl: resolvedUrl,
      finalUrl: resolvedUrl,
      contentType: snapshot.contentType,
      activeCardId: snapshot.activeCardId,
      focusedLinkIndex: snapshot.focusedLinkIndex,
      externalNavigationIntent: snapshot.externalNavigationIntent,
      navigationSource: 'user',
      lastError: undefined
    };
    if (recordTimeline) {
      this.presenter.patchSessionState(patch);
      this.noteCommittedLocalSession(snapshot.activeCardId);
      return;
    }
    this.presenter.setSessionState({
      ...this.presenter.getSessionState(),
      ...patch
    });
    this.noteCommittedLocalSession(snapshot.activeCardId);
  }

  private syncInteractiveSnapshot(snapshot: EngineRuntimeSnapshot): void {
    if (this.runMode === 'local') {
      this.syncLocalSessionFromSnapshotWithOptions(snapshot, false);
      return;
    }
    const patch: Partial<HostSessionState> = {
      activeCardId: snapshot.activeCardId,
      focusedLinkIndex: snapshot.focusedLinkIndex,
      externalNavigationIntent: snapshot.externalNavigationIntent,
      lastError: undefined
    };
    this.presenter.setSessionState({
      ...this.presenter.getSessionState(),
      ...patch
    });
  }

  private async renderAndSnapshot(by: UserAction): Promise<EngineRuntimeSnapshot> {
    const frame = await this.hostClient.engineRenderFrame();
    this.applyFrame(by, frame);
    return frame.snapshot;
  }

  private async setViewportCols(): Promise<void> {
    const cols = Number(this.refs.viewportColsInput.value);
    if (
      !Number.isSafeInteger(cols) ||
      cols < ENGINE_VIEWPORT_RANGE.minCols ||
      cols > ENGINE_VIEWPORT_RANGE.maxCols
    ) {
      throw new Error(
        WAVES_COPY.errors.viewportColsRange(
          ENGINE_VIEWPORT_RANGE.minCols,
          ENGINE_VIEWPORT_RANGE.maxCols
        )
      );
    }
    await this.hostClient.engineSetViewportCols({ cols });
  }

  // The command that an action runs, whichever key or button started it.
  private commandOf(actionName: string): string {
    // In a field, Backspace deletes a character. Elsewhere it goes back.
    if (actionName === 'keyboard-backspace' && this.isFieldFocused())
      return 'keyboard-control-edit';
    return COMMANDS[actionName] ?? actionName;
  }

  private isFieldFocused(): boolean {
    const snapshot = this.presenter.getSnapshot();
    return (
      !snapshot?.focusedSelectEditName &&
      (Boolean(snapshot?.focusedInputEditName) ||
        this.committedFrame?.presentation.focus?.targetKind === 'input')
    );
  }

  // Everything that the action comes to is posted as its answer: what it says, and how it fails.
  private withAction =
    (
      actionName: string,
      action: (by: UserAction, event?: Event) => Promise<void>,
      command?: string
    ) =>
    (by: UserAction, event?: Event): Promise<void> => {
      const source = command ?? this.commandOf(actionName);
      const run = async (): Promise<void> => {
        if (actionName !== 'export-timeline') this.presenter.recordTimeline(actionName, 'start');
        try {
          await action(by, event);
          this.presenter.recordTimeline(actionName, 'ok');
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const fieldRejected = isFieldRejection(message);
          // A refused field leaves the deck loaded.
          if (error instanceof NavigationActionFailure && !fieldRejected) {
            this.presenter.patchSessionState({
              navigationStatus: 'error',
              lastError: message
            });
          }
          const report = WAVES_COPY.status.error(message);
          const from = fieldRejected ? FIELD_REJECTION : source;
          if (TOOLS_ACTIONS.has(actionName))
            this.presenter.setToolsResult(by, report, 'error', from);
          else this.presenter.setStatus(by, report, 'error', from);
          this.presenter.recordTimeline(actionName, 'error', { message });
        }
      };
      return this.presenter.runCommand(source, run, by);
    };

  private async applyEngineKey(by: UserAction, key: EngineKey): Promise<void> {
    const input: EngineInputEvent = { type: 'key', key };
    await this.applyEngineMutation(
      by,
      () => this.hostClient.engineHandleInputFrame({ event: input }),
      () => this.navigation.applyEngineInput(input, by),
      key === 'enter' ? 'activate' : key
    );
  }

  private async applyEngineMutation(
    by: UserAction,
    mutateLocal: () => Promise<EngineFrame>,
    mutateNetwork: () => Promise<EngineRuntimeSnapshot | null>,
    command: string
  ): Promise<void> {
    if (this.navigation.isNavigationInFlight()) {
      return;
    }
    const startingRunMode = this.runMode;
    const startingGeneration = this.navigation.captureNavigationGeneration();
    const previousSnapshot = this.presenter.getSnapshot();
    const previousFrame = this.committedFrame;
    let handledLink: EngineRuntimeSnapshot | undefined;
    let localFrame: EngineFrame | null;
    let snapshot: EngineRuntimeSnapshot | null;
    try {
      handledLink = await this.settleHandledLink();
      localFrame = startingRunMode === 'local' ? await mutateLocal() : null;
      snapshot = localFrame ? localFrame.snapshot : await mutateNetwork();
    } catch (error) {
      if (
        this.runMode !== startingRunMode ||
        !this.navigation.isCurrentNavigation(startingGeneration) ||
        this.navigation.isNavigationInFlight()
      ) {
        return;
      }
      throw new NavigationActionFailure(error);
    }
    if (
      !snapshot ||
      this.runMode !== startingRunMode ||
      !this.navigation.isCurrentNavigation(startingGeneration) ||
      this.navigation.isNavigationInFlight()
    ) {
      return;
    }
    if (startingRunMode === 'local' && localFrame) {
      this.applyFrame(by, localFrame);
      this.syncLocalSessionFromSnapshot(snapshot);
      this.noteLocalForwardNavigation(
        previousSnapshot?.historyPushSequence,
        snapshot.historyPushSequence,
        previousSnapshot?.activeCardId,
        snapshot.activeCardId,
        previousSnapshot?.browserContextEpoch,
        snapshot.browserContextEpoch
      );
    }
    this.timerRuntime.applySnapshot(snapshot);
    const failed = this.reportRuntimeFailure(by, snapshot, command);
    // The user ran the waiting link again, so answer again.
    if (command === 'activate' && !failed && leadsOut(previousFrame, localFrame)) {
      this.reportedExternalIntent = undefined;
    }
    await this.followNewLink(by, snapshot, handledLink);
  }

  // The edit controller applies its own frames, so their runtime failures are reported here.
  private async editFocusedControl(
    by: UserAction,
    edit: () => Promise<ControlEditDisposition>,
    command = 'keyboard-control-edit'
  ): Promise<ControlEditDisposition> {
    const handledLink = await this.settleHandledLink();
    const before = this.committedFrame;
    const disposition = await edit();
    const frame = this.committedFrame;
    if (frame && frame !== before) {
      this.reportRuntimeFailure(by, frame.snapshot, command);
      // An option can open a link when it is picked.
      await this.followNewLink(by, frame.snapshot, handledLink);
    }
    return disposition;
  }

  // The presenter reports a runtime failure from any frame. This adds the command that raised it.
  private reportRuntimeFailure(
    by: UserAction,
    snapshot: EngineRuntimeSnapshot,
    command: string
  ): boolean {
    const code = snapshot.lastRuntimeFailureCode;
    const message = runtimeFailureCopy(code, snapshot.focusedInputEditName);
    if (!message) return false;
    this.presenter.setStatus(
      by,
      WAVES_COPY.status.error(message),
      'error',
      runtimeFailureSource(code, command)
    );
    return true;
  }

  // Call this on the Network route before the engine does anything. Each of its frames repeats the link that waits
  // for the host, and does not say whether it was run again. So the engine forgets a link that the host has
  // followed, and one that waits after the next thing that it does was run by that. While a failed load stands the
  // link stays, for Retry and Reload. Then this returns the snapshot that has it, and followNewLink leaves it alone.
  private async settleHandledLink(): Promise<EngineRuntimeSnapshot | undefined> {
    const snapshot = this.presenter.getSnapshot();
    if (this.runMode === 'local' || !snapshot?.externalNavigationIntent) return undefined;
    if (this.navigation.getSessionState().navigationStatus === 'error') return snapshot;
    await this.hostClient.engineClearExternalNavigationIntentFrame();
    return undefined;
  }

  // Follows the link that waits in a snapshot, unless it is the one that the host has followed already. Only Retry
  // sends a request that failed again, because the server can have taken a form whose answer was lost. Returns
  // whether there was a link to follow.
  private async followNewLink(
    cause: StripCause,
    snapshot: EngineRuntimeSnapshot,
    handled: EngineRuntimeSnapshot | undefined
  ): Promise<boolean> {
    const url = snapshot.externalNavigationIntent;
    if (!url) return false;
    if (
      url === handled?.externalNavigationIntent &&
      requestPolicyEqual(
        snapshot.externalNavigationRequestPolicy,
        handled.externalNavigationRequestPolicy
      )
    ) {
      return false;
    }
    await this.followExternalIntent(cause, url, snapshot);
    return true;
  }

  private async followExternalIntent(
    cause: StripCause,
    url: string,
    snapshot: EngineRuntimeSnapshot
  ): Promise<void> {
    if (this.runMode === 'local') {
      await this.handleExternalIntentInLocalMode(cause, url);
      return;
    }
    this.refs.fetchUrlInput.value = url;
    await this.loadTransportUrl(
      cause,
      url,
      'external-intent',
      true,
      true,
      snapshot.externalNavigationRequestPolicy,
      this.defaultNavigationHeaders()
    );
  }

  private async navigateBackWithFallback(by: UserAction): Promise<BackNavigationMode> {
    // Control+Backspace in a field gets here as an edit, which clears only what an edit left.
    this.presenter.clearStatus('back');
    const startingRunMode = this.runMode;
    const endNavigationProgress = this.presenter.beginNavigationProgress();
    try {
      if (startingRunMode === 'local') {
        const cancellation = this.navigation.cancelPendingNavigation();
        if (cancellation) {
          await cancellation;
        }
        const generation = this.navigation.beginNavigationOperation();
        try {
          const frame = await this.hostClient.engineNavigateBackFrame();
          if (
            this.runMode !== startingRunMode ||
            !this.navigation.isCurrentNavigation(generation)
          ) {
            return 'none';
          }
          const after = frame.snapshot;
          if (!after.lastBackNavigationHandled) {
            // Definitive ground truth: the engine's nav stack was already empty.
            this.localBackAvailable = false;
            return 'none';
          }
          this.applyFrame(by, frame);
          this.syncLocalSessionFromSnapshot(after);
          this.reportRuntimeFailure(by, after, 'back');
          return 'engine';
        } finally {
          this.navigation.finishNavigationOperation(generation);
        }
      }

      const handledLink = await this.settleHandledLink();
      const mode = await this.navigation.navigateBackWithFallback(by);
      if (this.runMode !== startingRunMode) {
        return 'none';
      }
      const state = this.navigation.getSessionState();
      if (mode === 'failed') {
        this.presenter.setStatus(by, this.navigationFailureStatus(state), 'error', 'navigation');
        return mode;
      }
      if (mode === 'engine') {
        const snapshot = this.presenter.getSnapshot();
        if (snapshot) this.reportRuntimeFailure(by, snapshot, 'back');
        if (snapshot && (await this.followNewLink(by, snapshot, handledLink))) {
          return this.navigation.getSessionState().navigationStatus === 'error'
            ? 'failed'
            : 'external';
        }
      }
      if (mode === 'host') {
        this.lastFailedNavigation = undefined;
        this.presenter.clearNavigationPresentation();
      }
      const resolvedUrl = networkLocation(state);
      if (resolvedUrl) {
        this.refs.fetchUrlInput.value = resolvedUrl;
      }
      return mode;
    } finally {
      endNavigationProgress();
      this.updateBackButtonAvailability();
    }
  }

  private async loadTransportUrl(
    cause: StripCause,
    url: string,
    source: HostNavigationSource,
    followExternalIntent: boolean,
    pushHistory = true,
    requestPolicy?: FetchRequestPolicy,
    headers?: Record<string, string>
  ): Promise<EngineRuntimeSnapshot | null> {
    const hasGoneOn = watchForPress(document);
    const startingRunMode = this.runMode;
    const startingGeneration = this.navigation.captureNavigationGeneration();
    if (startingRunMode === 'local') {
      await this.loadSelectedLocalDeck(cause);
      return null;
    }
    await this.setViewportCols();
    if (
      this.runMode !== startingRunMode ||
      !this.navigation.isCurrentNavigation(startingGeneration)
    ) {
      return null;
    }
    const requestedUrl = url.trim();
    const endNavigationProgress = this.presenter.beginNavigationProgress();
    try {
      const loadPromise = this.navigation.loadTransportUrl({
        url: requestedUrl,
        source,
        followExternalIntent,
        pushHistory,
        requestPolicy,
        headers,
        cause
      });
      const navigationGeneration = this.navigation.captureNavigationGeneration();
      const snapshot = await loadPromise;
      if (
        this.runMode !== startingRunMode ||
        !this.navigation.isCurrentNavigation(navigationGeneration)
      ) {
        return null;
      }
      if (snapshot) {
        this.timerRuntime.resetScriptTimers();
        this.timerRuntime.applySnapshot(snapshot);
      }

      const state = this.navigation.getSessionState();
      const currentSnapshot = snapshot ?? this.presenter.getSnapshot();
      const pendingExternalIntent = currentSnapshot?.externalNavigationIntent;
      const failedExternalIntent =
        state.navigationStatus === 'error' &&
        pendingExternalIntent &&
        (state.navigationSource === 'external-intent' || requestedUrl === pendingExternalIntent)
          ? pendingExternalIntent
          : undefined;
      if (failedExternalIntent) {
        this.navigation.quarantineExternalIntent(
          failedExternalIntent,
          currentSnapshot?.externalNavigationRequestPolicy
        );
      }
      if (state.finalUrl) {
        this.lastNetworkUrl = networkLocation(state) ?? state.finalUrl;
        this.refs.fetchUrlInput.value = failedExternalIntent ?? this.lastNetworkUrl;
      } else if (requestedUrl) {
        this.lastNetworkUrl = requestedUrl;
      }
      if (state.navigationStatus === 'error') {
        this.lastFailedNavigation = {
          url: failedExternalIntent ?? requestedUrl,
          source: failedExternalIntent ? 'external-intent' : source,
          followExternalIntent,
          pushHistory,
          requestPolicy:
            failedExternalIntent && currentSnapshot?.externalNavigationRequestPolicy
              ? currentSnapshot.externalNavigationRequestPolicy
              : requestPolicy,
          headers
        };
        this.presenter.setStatus(cause, this.navigationFailureStatus(state), 'error', 'navigation');
      } else if (state.navigationStatus === 'loaded' && state.finalUrl) {
        this.lastFailedNavigation = undefined;
        this.presenter.clearNavigationPresentation();
        this.presenter.setStatus(
          cause,
          WAVES_COPY.status.fetchedAndLoadedDeck(projectDiagnosticUrl(state.finalUrl) ?? '')
        );
        if ((source === 'user' || source === 'reload') && !hasGoneOn()) {
          this.refs.viewportEl.focus();
        }
      }

      return snapshot;
    } finally {
      endNavigationProgress();
      this.updateBackButtonAvailability();
    }
  }

  private navigationFailureStatus(state: HostSessionState): string {
    const message = state.lastError ?? WAVES_COPY.errors.unknownTransportFailure;
    const { deckParseFailed, fetchFailed, unreachableAdvice } = WAVES_COPY.status;
    if (this.lastNavigationErrorKind === 'parse') return deckParseFailed(message);
    return this.networkUnreachable
      ? `${fetchFailed(message)} ${unreachableAdvice}`
      : fetchFailed(message);
  }

  private async tickEngineTimerRuntime(): Promise<void> {
    await this.timerRuntime.tick();
  }

  private defaultNavigationHeaders(): Record<string, string> {
    return {
      Accept: WAP_ACCEPT_HEADER
    };
  }

  private applyFrame(cause: StripCause, frame: EngineFrame, deckLoaded = false): void {
    const previous = this.committedFrame;
    const replacedDeck = deckLoaded || this.pendingNetworkDeckReset;
    const reset =
      replacedDeck ||
      previous?.snapshot.baseUrl !== frame.snapshot.baseUrl ||
      previous?.snapshot.activeCardId !== frame.snapshot.activeCardId;
    const focus = frame.presentation.focus;
    const reveal =
      !reset &&
      focus?.targetKind === 'link' &&
      focus.focusId !== previous?.presentation.focus?.focusId
        ? frame.presentation.hitRegions.find((region) => region.actionId === focus.focusId)
        : undefined;
    if (replacedDeck) {
      this.committedDeckGeneration += 1;
      this.pendingNetworkDeckReset = false;
    }
    if (replacedDeck || !frame.snapshot.externalNavigationIntent) {
      this.reportedExternalIntent = undefined;
    }
    this.committedFrame = frame;
    this.presenter.setSnapshot(cause, frame.snapshot);
    this.presenter.drawRenderList(frame.render, { reset, reveal }, frame.presentation);
    this.shellEventBindings.syncTextInputFocus(frame.presentation.selection);
  }

  private noteCommittedLocalSession(activeCardId?: string): void {
    if (this.committedDeck?.kind !== 'local-example') {
      void this.options.onUnsafeSessionCommitted?.();
      return;
    }
    const session: SafeSessionV1 = {
      kind: 'local-example',
      exampleId: this.committedDeck.exampleId,
      ...(activeCardId ? { fragment: `#${activeCardId}` } : {})
    };
    void this.options.onSafeSessionCommitted?.(session);
  }

  private noteCommittedNetworkSession(session: HostSessionState): void {
    // The session keeps its last address while a pasted or a bundled deck is open. That deck is not from there.
    if (this.committedDeck?.kind !== 'network') return;
    if (
      session.runMode !== 'network' ||
      session.navigationStatus !== 'loaded' ||
      !session.finalUrl
    ) {
      return;
    }
    const history = session.history ?? [];
    const index = session.historyIndex ?? history.length - 1;
    const current = history[index];
    if (!current || current.url !== session.finalUrl) {
      return;
    }
    if (!networkHistoryEntryIsSafeForRecovery(current)) {
      void this.options.onUnsafeSessionCommitted?.();
      return;
    }
    const url = networkCardUrl(session.finalUrl, session.activeCardId);
    void this.options.onSafeSessionCommitted?.({ kind: 'network-get', url });
  }
}

// Whether OK ran a link out of the deck, or a task that can be one, going by the frames before and after
// it. The engine reports a waiting link in every frame, and does not say that it was run again.
const leadsOut = (before: EngineFrame | undefined, after: EngineFrame | null): boolean => {
  if (!before || !after) return false;
  const { snapshot, presentation, render } = after;
  if (snapshot.activeCardId !== before.snapshot.activeCardId) return false;
  // OK on an item that is off the display only brings it into view.
  if (presentation.viewport.offsetRow !== before.presentation.viewport.offsetRow) return false;
  const kind = presentation.focus?.targetKind;
  if (kind === 'link') {
    const link = render.draw.find((command) => command.type === 'link' && command.focused);
    return link?.type === 'link' && !/^(?:#|script:|anchor:)/.test(link.href);
  }
  // On a field, and on a card with nothing to focus, OK runs the card's accept task, if it has one.
  return (
    kind !== 'select' &&
    !snapshot.focusedInputEditName &&
    presentation.affordances.some(({ doType }) => doType?.toLowerCase() === 'accept')
  );
};

const SENSITIVE_RECOVERY_HEADER_NAMES = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie'
]);

export const networkHistoryEntryIsSafeForRecovery = (
  entry: NonNullable<HostSessionState['history']>[number]
): boolean => {
  if ((entry.method ?? 'GET').toUpperCase() !== 'GET') return false;
  if (
    Object.keys(entry.headers ?? {}).some((name) => {
      const normalized = name.trim().toLowerCase();
      return (
        SENSITIVE_RECOVERY_HEADER_NAMES.has(normalized) ||
        /(auth|credential|password|secret|token|api[-_]?key)/.test(normalized)
      );
    })
  ) {
    return false;
  }
  const policy = entry.requestPolicy;
  return (
    !policy?.postContext &&
    (!policy?.requestIntent ||
      (policy.requestIntent.method === 'get' && policy.requestIntent.postFields.length === 0))
  );
};

const networkCardUrl = (value: string, activeCardId?: string): string => {
  if (!activeCardId) return value;
  try {
    const url = new URL(value);
    url.hash = activeCardId;
    return url.toString();
  } catch {
    return value;
  }
};

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

function networkLocation(state: HostSessionState): string | undefined {
  const finalUrl = state.finalUrl;
  if (!finalUrl) return state.requestedUrl;
  const requestedUrl = state.requestedUrl;
  if (
    state.navigationStatus === 'loaded' &&
    requestedUrl?.includes('#') &&
    !finalUrl.includes('#')
  ) {
    return finalUrl + requestedUrl.slice(requestedUrl.indexOf('#'));
  }
  return finalUrl;
}
