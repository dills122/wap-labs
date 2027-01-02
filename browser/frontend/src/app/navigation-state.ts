import type {
  FetchRequestPolicy,
  FetchRequest,
  FetchResponse,
  HostNavigationSource,
  HostSessionState
} from '../../../contracts/transport';
import type {
  AdvanceTimeRequest,
  DeckNavigationKind,
  EngineFrame,
  EngineInputEvent,
  EngineRuntimeSnapshot,
  HandleKeyRequest,
  LoadDeckContextRequest,
  NavigateToCardRequest,
  RenderList
} from '../../../contracts/engine';
import {
  canHistoryBack,
  commitHistoryBack,
  createHostHistoryState,
  peekHistoryBack,
  pushHostHistoryEntry,
  resetHostHistoryState,
  updateCurrentHistoryCard,
  type HostHistoryState
} from '../session-history';
import { projectDiagnosticUrl } from './diagnostic-projection';
import type { StripCause } from './strip/strip-state';
import { WAVES_CONFIG } from './waves-config';
import { WAVES_COPY } from './waves-copy';

export type BackNavigationMode = 'engine' | 'host' | 'none' | 'failed' | 'external';

// Distinguishes *why* loadTransportUrl failed so callers can word the
// status message differently instead of a single generic "fetch
// failed" for every case (see U2 in USABILITY_RESILIENCE_BACKLOG.md):
// 'network' covers transport-layer failures (timeout, non-200, protocol
// error, TRANSPORT_UNAVAILABLE, external-intent hop limit); 'parse' covers a
// transport response that carried no usable WML payload, including unsupported
// content types and WBXML decode failures.
export type NavigationErrorKind = 'network' | 'parse';

export type NavigationPhase = 'preparing' | 'connecting' | 'gateway' | 'decode' | 'deck' | 'card';

// Whether a load starts with this phase. A page that Back fetches again starts at `connecting`.
export const startsLoad = (phase: NavigationPhase): boolean =>
  phase === 'preparing' || phase === 'connecting';

export type NavigationFailureLayer =
  'request' | 'connection' | 'gateway' | 'response' | 'decode' | 'deck';

export interface NavigationPhaseContext {
  phase: NavigationPhase;
  requestId: string;
  requestedUrl: string;
}

export interface NavigationFailureContext {
  layer: NavigationFailureLayer;
  category: string;
  requestId: string;
  requestedUrl: string;
}

const navigationErrorKindForFetchFailure = (response: FetchResponse): NavigationErrorKind =>
  response.error?.code === 'UNSUPPORTED_CONTENT_TYPE' ||
  response.error?.code === 'WBXML_DECODE_FAILED'
    ? 'parse'
    : 'network';

const safeDeckLoadFailure = (error: unknown): { message: string; category: string } => {
  const technicalMessage = error instanceof Error ? error.message : String(error);
  return technicalMessage === 'Deck access denied for referring URI'
    ? { message: WAVES_COPY.errors.deckAccessDenied, category: 'WML_ACCESS_DENIED' }
    : { message: WAVES_COPY.errors.invalidDeck, category: 'ENGINE_LOAD_FAILED' };
};

const postFailureMessage = (method: string, message: string): string =>
  method === 'POST' ? `${message} ${WAVES_COPY.errors.uncertainPostOutcome}` : message;

const transportFailureMessage = (method: string, message: string, requestedUrl: string): string => {
  // Match the exact input even if it is malformed or contains whitespace. A transport
  // error can also quote a different URL after a redirect.
  const feedback = message
    .replaceAll(requestedUrl, () => projectDiagnosticUrl(requestedUrl) ?? '')
    .replace(/\b[a-z][a-z\d+.-]*:\/\/\S+/gi, (url: string, offset: number, text: string) => {
      const wrapped = text[offset - 1] === '(' && url.endsWith(')');
      const projected = projectDiagnosticUrl(wrapped ? url.slice(0, -1) : url) ?? '';
      return wrapped ? `${projected})` : projected;
    });
  return postFailureMessage(method, feedback);
};

export interface NavigationHostClient {
  fetchDeck(request: FetchRequest): Promise<FetchResponse>;
  cancelFetch(requestId: string): Promise<boolean>;
  engineLoadDeckContext(request: LoadDeckContextRequest): Promise<EngineRuntimeSnapshot>;
  engineLoadDeckContextFrame(request: LoadDeckContextRequest): Promise<EngineFrame>;
  engineRender(): Promise<RenderList>;
  engineRenderFrame(): Promise<EngineFrame>;
  engineHandleKey(request: HandleKeyRequest): Promise<EngineRuntimeSnapshot>;
  engineHandleKeyFrame(request: HandleKeyRequest): Promise<EngineFrame>;
  engineHandleInputFrame(request: { event: EngineInputEvent }): Promise<EngineFrame>;
  engineSnapshot(): Promise<EngineRuntimeSnapshot>;
  engineNavigateBack(): Promise<EngineRuntimeSnapshot>;
  engineNavigateBackFrame(): Promise<EngineFrame>;
  engineNavigateBackToCardFrame(request: NavigateToCardRequest): Promise<EngineFrame>;
  engineNavigateToCard(request: NavigateToCardRequest): Promise<EngineRuntimeSnapshot>;
  engineNavigateToCardFrame(request: NavigateToCardRequest): Promise<EngineFrame>;
  engineAdvanceTimeMs(request: AdvanceTimeRequest): Promise<EngineRuntimeSnapshot>;
  engineAdvanceTimeMsFrame(request: AdvanceTimeRequest): Promise<EngineFrame>;
  engineClearExternalNavigationIntent(): Promise<EngineRuntimeSnapshot>;
  engineClearExternalNavigationIntentFrame(): Promise<EngineFrame>;
}

export interface NavigationHooks {
  onSessionState?(session: HostSessionState): void;
  // `cause` is what the operation that led to the frame was called with.
  onFrame?(frame: EngineFrame, cause: StripCause): void;
  onSnapshot?(snapshot: EngineRuntimeSnapshot): void;
  onRender?(render: RenderList): void;
  onTransportResponse?(response: FetchResponse | null): void;
  onNetworkDeckLoaded?(finalUrl: string): void;
  onNetworkUnavailable?(): void;
  /**
   * Fired for every navigation failure that transitions navigationStatus to
   * 'error' (timeout, non-200/protocol error, malformed/missing payload,
   * external-intent hop limit) - including TRANSPORT_UNAVAILABLE, which also
   * fires the more specific onNetworkUnavailable hook. Lets callers surface a
   * consistent, visible failure indicator regardless of which
   * failure kind occurred, instead of only the quieter status-panel text.
   */
  onNavigationError?(
    message: string,
    kind: NavigationErrorKind,
    context: NavigationFailureContext
  ): void;
  onNavigationPhase?(context: NavigationPhaseContext): void;
  onNavigationCancellableChange?(cancellable: boolean, requestId?: string): void;
  onStateEvent?(action: string, details?: Record<string, unknown>): void;
}

export interface LoadTransportOptions {
  url: string;
  navigationUrl?: string;
  method?: string;
  headers?: Record<string, string>;
  source: HostNavigationSource;
  followExternalIntent: boolean;
  pushHistory?: boolean;
  requestPolicy?: FetchRequestPolicy;
  cause: StripCause;
}

// The machine does nothing with a cause but hand it on with the frames that its operation leads to. Each caller
// has to give one, because a lost one would hide an answer without a word.
export interface NavigationStateMachine {
  loadTransportUrl(options: LoadTransportOptions): Promise<EngineRuntimeSnapshot | null>;
  applyEngineKey(
    key: HandleKeyRequest['key'],
    cause: StripCause
  ): Promise<EngineRuntimeSnapshot | null>;
  applyEngineInput(
    event: EngineInputEvent,
    cause: StripCause
  ): Promise<EngineRuntimeSnapshot | null>;
  applyEngineTimerTick(deltaMs: number): Promise<EngineRuntimeSnapshot | null>;
  navigateBackWithFallback(cause: StripCause): Promise<BackNavigationMode>;
  beginNavigationOperation(): number;
  finishNavigationOperation(generation: number): void;
  captureNavigationGeneration(): number;
  isCurrentNavigation(generation: number): boolean;
  isNavigationInFlight(): boolean;
  isExternalIntentQuarantined(intentUrl: string, requestPolicy?: FetchRequestPolicy): boolean;
  quarantineExternalIntent(intentUrl: string, requestPolicy?: FetchRequestPolicy): void;
  cancelPendingNavigation(): Promise<void> | undefined;
  recoverToCommittedState(): void;
  noteDirectLoad(): void;
  getSessionState(): HostSessionState;
  getHistoryState(): HostHistoryState;
}

export const createNavigationStateMachine = (
  hostClient: NavigationHostClient,
  initialRequestedUrl: string,
  hooks: NavigationHooks = {},
  maxExternalIntentHops: number = WAVES_CONFIG.maxExternalIntentHops
): NavigationStateMachine => {
  const hostHistory = createHostHistoryState();
  let hostSessionState: HostSessionState = {
    runMode: 'network',
    navigationStatus: 'idle',
    requestedUrl: initialRequestedUrl.trim()
  };
  // A failed attempt replaces requestedUrl. Transport final URLs can omit the card fragment.
  let committedRequestedUrl = hostSessionState.requestedUrl;
  // A navigation is in flight exactly while the current generation owns a
  // transport load or Back operation. Starting either operation advances the
  // generation; finishing clears ownership only if that generation is still
  // current. Mode switches cancel by advancing the generation and clearing
  // ownership, so stale async completions cannot reclaim it.
  let activeNavigationGeneration = 0;
  let navigationInFlightGeneration: number | undefined;
  let navigationRequestSequence = 0;
  let pendingHostCancellation: Promise<void> | undefined;
  let activeTransportOperation:
    | {
        generation: number;
        identity: NavigationOperationIdentity;
        requestId: string;
        promise: Promise<EngineRuntimeSnapshot | null>;
        awaitingTransport: boolean;
        settleCancelled(): void;
      }
    | undefined;
  let observedBrowserContextEpoch: number | undefined;
  let observedHistoryPushSequence: number | undefined;
  // WML-205 keeps a failed task's engine state and intent intact. This
  // browser-only record prevents that preserved intent from becoming an
  // implicit retry loop while retaining it for an explicit user retry.
  let quarantinedExternalIntent:
    | {
        generation: number;
        requestedUrl: string;
        method: string;
        requestPolicy?: FetchRequestPolicy;
      }
    | undefined;

  const emitSession = (): void => {
    hooks.onSessionState?.(hostSessionState);
  };

  const setSessionState = (next: HostSessionState): boolean => {
    if (sessionStatesEqual(hostSessionState, next)) {
      return false;
    }
    hostSessionState = next;
    emitSession();
    return true;
  };

  const mergeSessionState = (patch: Partial<HostSessionState>): void => {
    const changed = setSessionState({
      ...hostSessionState,
      ...patch,
      historyIndex: hostHistory.index,
      history: hostHistory.entries
    });
    if (changed) {
      hooks.onStateEvent?.('session-state', { patch });
    }
  };

  const syncSessionFromSnapshot = (snapshot: EngineRuntimeSnapshot): void => {
    mergeSessionState({
      activeCardId: snapshot.activeCardId,
      focusedLinkIndex: snapshot.focusedLinkIndex,
      externalNavigationIntent: snapshot.externalNavigationIntent
    });
  };

  const publishFrame = (frame: EngineFrame, cause: StripCause): void => {
    hooks.onFrame?.(frame, cause);
    hooks.onSnapshot?.(frame.snapshot);
    hooks.onRender?.(frame.render);
    syncSessionFromSnapshot(frame.snapshot);
  };

  const isCurrentNavigation = (generation: number): boolean =>
    generation === activeNavigationGeneration;

  const isNavigationInFlight = (): boolean =>
    navigationInFlightGeneration === activeNavigationGeneration;

  const beginNavigationOperation = (): number => {
    const superseded = activeTransportOperation;
    activeTransportOperation = undefined;
    if (superseded) {
      if (superseded.awaitingTransport) {
        superseded.settleCancelled();
      }
      hooks.onNavigationCancellableChange?.(false);
      pendingHostCancellation = hostClient
        .cancelFetch(superseded.requestId)
        .then(() => undefined)
        .catch((error: unknown) => {
          hooks.onStateEvent?.('cancel-fetch-failed', {
            requestId: superseded.requestId,
            message: error instanceof Error ? error.message : String(error)
          });
        });
    } else {
      pendingHostCancellation = undefined;
    }
    activeNavigationGeneration += 1;
    navigationInFlightGeneration = activeNavigationGeneration;
    return activeNavigationGeneration;
  };

  const finishNavigationOperation = (generation: number): void => {
    if (isCurrentNavigation(generation) && navigationInFlightGeneration === generation) {
      navigationInFlightGeneration = undefined;
    }
    if (activeTransportOperation?.generation === generation) {
      activeTransportOperation = undefined;
      hooks.onNavigationCancellableChange?.(false);
    }
  };

  const emitNavigationPhase = (
    phase: NavigationPhase,
    requestId: string,
    requestedUrl: string
  ): void => {
    hooks.onNavigationPhase?.({ phase, requestId, requestedUrl });
    hooks.onStateEvent?.('navigation-phase', { phase, requestId, requestedUrl });
  };

  const navigationFailureLayerForFetchFailure = (
    response: FetchResponse
  ): NavigationFailureLayer => {
    switch (response.error?.code) {
      case 'INVALID_REQUEST':
        return 'request';
      case 'PAYLOAD_TOO_LARGE':
        return 'response';
      case 'GATEWAY_TIMEOUT':
      case 'PROTOCOL_ERROR':
        return 'gateway';
      case 'UNSUPPORTED_CONTENT_TYPE':
      case 'WBXML_DECODE_FAILED':
        return 'decode';
      default:
        return 'connection';
    }
  };

  const observeBrowserContext = (snapshot: EngineRuntimeSnapshot): boolean => {
    if (snapshot.browserContextEpoch === undefined) {
      return false;
    }
    const changed =
      observedBrowserContextEpoch !== undefined &&
      observedBrowserContextEpoch !== snapshot.browserContextEpoch;
    observedBrowserContextEpoch = snapshot.browserContextEpoch;
    return changed;
  };

  const observeHistoryPush = (snapshot: EngineRuntimeSnapshot): boolean | undefined => {
    if (snapshot.historyPushSequence === undefined) {
      observedHistoryPushSequence = undefined;
      return undefined;
    }
    const changed =
      observedHistoryPushSequence !== undefined &&
      observedHistoryPushSequence !== snapshot.historyPushSequence;
    observedHistoryPushSequence = snapshot.historyPushSequence;
    return changed;
  };

  const resetHistoryToCurrentCard = (snapshot: EngineRuntimeSnapshot): void => {
    const current = hostHistory.entries[hostHistory.index];
    resetHostHistoryState(hostHistory);
    if (!current) {
      return;
    }
    pushHostHistoryEntry(hostHistory, current.url, snapshot.activeCardId, current.source, {
      requestedUrl: current.requestedUrl,
      method: current.method,
      headers: current.headers,
      requestPolicy: current.requestPolicy
    });
  };

  const cancelPendingNavigation = (): Promise<void> | undefined => {
    beginNavigationOperation();
    navigationInFlightGeneration = undefined;
    if (hostSessionState.navigationStatus === 'loading') {
      mergeSessionState({ navigationStatus: 'idle', lastError: undefined });
    }
    return pendingHostCancellation;
  };

  const recoverToCommittedState = (): void => {
    if (
      hostSessionState.navigationStatus !== 'error' &&
      !(hostSessionState.navigationStatus === 'idle' && hostSessionState.finalUrl)
    ) {
      return;
    }
    mergeSessionState({
      navigationStatus: hostSessionState.finalUrl ? 'loaded' : 'idle',
      requestedUrl: committedRequestedUrl,
      lastError: undefined
    });
  };

  // A deck was loaded straight into the engine, such as pasted WML. It has no address of its own here, but it
  // is the last load, so a failure before it is over.
  const noteDirectLoad = (): void => {
    mergeSessionState({
      navigationStatus: 'loaded',
      requestedUrl: committedRequestedUrl,
      lastError: undefined
    });
  };

  const externalIntentRequestIdentity = (
    intentUrl: string,
    requestPolicy?: FetchRequestPolicy
  ): Omit<NonNullable<typeof quarantinedExternalIntent>, 'generation'> => {
    const requestedUrl = intentUrl.trim();
    const defaultRequestPolicy = defaultRequestPolicyForSource(
      'external-intent',
      requestedUrl,
      hostSessionState.finalUrl
    );
    const mergedRequestPolicy = requestPolicy
      ? { ...defaultRequestPolicy, ...requestPolicy }
      : defaultRequestPolicy;
    const resolvedRequestPolicy = withSubmissionSourceContentType(
      mergedRequestPolicy,
      hostSessionState.contentType
    );
    return {
      requestedUrl,
      method: resolveTransportMethod('GET', resolvedRequestPolicy),
      requestPolicy: resolvedRequestPolicy
    };
  };

  const quarantineExternalIntentRequest = (
    requestedUrl: string,
    method: string,
    requestPolicy: FetchRequestPolicy | undefined,
    generation: number
  ): void => {
    const next = { generation, requestedUrl, method, requestPolicy };
    if (
      quarantinedExternalIntent?.generation === next.generation &&
      externalIntentRequestIdentitiesEqual(quarantinedExternalIntent, next)
    ) {
      return;
    }
    quarantinedExternalIntent = next;
    hooks.onStateEvent?.('external-intent-quarantined', {
      generation,
      requestedUrl,
      method
    });
  };

  const quarantineExternalIntent = (
    intentUrl: string,
    requestPolicy?: FetchRequestPolicy
  ): void => {
    const identity = externalIntentRequestIdentity(intentUrl, requestPolicy);
    quarantineExternalIntentRequest(
      identity.requestedUrl,
      identity.method,
      identity.requestPolicy,
      activeNavigationGeneration
    );
  };

  const isExternalIntentQuarantined = (
    intentUrl: string,
    requestPolicy?: FetchRequestPolicy
  ): boolean => {
    if (!quarantinedExternalIntent) {
      return false;
    }
    const identity = externalIntentRequestIdentity(intentUrl, requestPolicy);
    return (
      quarantinedExternalIntent.generation === activeNavigationGeneration &&
      externalIntentRequestIdentitiesEqual(quarantinedExternalIntent, identity)
    );
  };

  const loadTransportUrlForGeneration = async (
    options: LoadTransportOptions,
    generation: number,
    requestId: string,
    publishLoadedFrame = true
  ): Promise<EngineFrame | null> => {
    const requestedUrl = options.url.trim();
    const navigationUrl = options.navigationUrl?.trim() || requestedUrl;
    if (!requestedUrl) {
      throw new Error(WAVES_COPY.errors.urlRequired);
    }
    const defaultRequestPolicy = defaultRequestPolicyForSource(
      options.source,
      requestedUrl,
      hostSessionState.finalUrl
    );
    const mergedRequestPolicy = options.requestPolicy
      ? {
          ...defaultRequestPolicy,
          ...options.requestPolicy
        }
      : defaultRequestPolicy;
    const requestPolicy = withSubmissionSourceContentType(
      mergedRequestPolicy,
      hostSessionState.contentType
    );
    const method = resolveTransportMethod(options.method, requestPolicy);
    const pushHistory = options.pushHistory ?? true;
    const referringUrl =
      options.source === 'external-intent' ? hostSessionState.finalUrl : undefined;

    hooks.onStateEvent?.('load-transport-url', {
      source: options.source,
      requestedUrl,
      method,
      headers: options.headers,
      followExternalIntent: options.followExternalIntent,
      pushHistory,
      requestPolicy
    });

    mergeSessionState({
      navigationStatus: 'loading',
      requestedUrl,
      navigationSource: options.source,
      lastError: undefined
    });

    emitNavigationPhase('connecting', requestId, requestedUrl);
    if (/^waps?:/i.test(requestedUrl)) {
      emitNavigationPhase('gateway', requestId, requestedUrl);
    }

    if (activeTransportOperation?.generation === generation) {
      activeTransportOperation.awaitingTransport = true;
    }
    let transport: FetchResponse;
    try {
      transport = await hostClient.fetchDeck({
        url: requestedUrl,
        method,
        headers: options.headers,
        timeoutMs: WAVES_CONFIG.transportFetchTimeoutMs,
        retries: WAVES_CONFIG.transportFetchRetries,
        requestId,
        requestPolicy
      });
    } catch (error) {
      if (!isCurrentNavigation(generation)) {
        return null;
      }
      const message = transportFailureMessage(
        method,
        error instanceof Error ? error.message : String(error),
        requestedUrl
      );
      const category = navigationFailureCategory(error);
      mergeSessionState({ navigationStatus: 'error', lastError: message });
      hooks.onNavigationError?.(message, 'network', {
        layer: category === 'INVALID_REQUEST' ? 'request' : 'connection',
        category,
        requestId,
        requestedUrl
      });
      return null;
    } finally {
      if (activeTransportOperation?.generation === generation) {
        activeTransportOperation.awaitingTransport = false;
      }
    }
    if (!isCurrentNavigation(generation)) {
      return null;
    }
    hooks.onTransportResponse?.(transport);
    hooks.onStateEvent?.('fetch-deck-response', {
      ok: transport.ok,
      status: transport.status,
      finalUrl: transport.finalUrl,
      contentType: transport.contentType
    });

    if (!transport.ok) {
      const errorMessage = transportFailureMessage(
        method,
        transport.error?.message ?? WAVES_COPY.errors.unknownTransportFailure,
        requestedUrl
      );
      mergeSessionState({
        navigationStatus: 'error',
        lastError: errorMessage
      });
      if (transport.error?.code === 'TRANSPORT_UNAVAILABLE') {
        hooks.onNetworkUnavailable?.();
      }
      if (options.source === 'external-intent') {
        quarantineExternalIntentRequest(requestedUrl, method, requestPolicy, generation);
      }
      hooks.onNavigationError?.(errorMessage, navigationErrorKindForFetchFailure(transport), {
        layer: navigationFailureLayerForFetchFailure(transport),
        category: transport.error?.code ?? 'TRANSPORT_FAILURE',
        requestId,
        requestedUrl
      });
      return null;
    }

    emitNavigationPhase('decode', requestId, requestedUrl);

    const deckInput = transport.engineDeckInput ?? {
      wmlXml: transport.wml ?? '',
      baseUrl: transport.finalUrl,
      contentType: transport.contentType,
      rawBytesBase64: undefined
    };

    if (!deckInput.wmlXml) {
      const errorMessage = postFailureMessage(method, WAVES_COPY.errors.missingWmlPayload);
      mergeSessionState({
        navigationStatus: 'error',
        lastError: errorMessage
      });
      if (options.source === 'external-intent') {
        quarantineExternalIntentRequest(requestedUrl, method, requestPolicy, generation);
      }
      hooks.onNavigationError?.(errorMessage, 'parse', {
        layer: 'decode',
        category: 'MISSING_WML_PAYLOAD',
        requestId,
        requestedUrl
      });
      return null;
    }

    let frame: EngineFrame;
    try {
      emitNavigationPhase('deck', requestId, requestedUrl);
      frame = await hostClient.engineLoadDeckContextFrame({
        wmlXml: deckInput.wmlXml,
        baseUrl: deckInput.baseUrl,
        contentType: deckInput.contentType,
        rawBytesBase64: deckInput.rawBytesBase64,
        referringUrl,
        navigationUrl,
        navigationKind: navigationKindForSource(options.source)
      });
    } catch (error) {
      if (!isCurrentNavigation(generation)) {
        return null;
      }
      const failure = safeDeckLoadFailure(error);
      const errorMessage = postFailureMessage(method, failure.message);
      mergeSessionState({
        navigationStatus: 'error',
        lastError: errorMessage
      });
      if (options.source === 'external-intent') {
        quarantineExternalIntentRequest(requestedUrl, method, requestPolicy, generation);
      }
      hooks.onNavigationError?.(errorMessage, 'parse', {
        layer: 'deck',
        category: failure.category,
        requestId,
        requestedUrl
      });
      return null;
    }
    if (!isCurrentNavigation(generation)) {
      return null;
    }
    const browserContextChanged = observeBrowserContext(frame.snapshot);
    observeHistoryPush(frame.snapshot);
    if (browserContextChanged) {
      // A user-entered URL intentionally establishes an independent WML
      // browser context, but it is still an ordinary host-browser navigation
      // and must remain reachable through Back. Context changes reached from
      // within WML keep their stronger history-reset semantics.
      if (options.source !== 'user') {
        resetHostHistoryState(hostHistory);
      }
      hooks.onStateEvent?.('browser-context-reset', {
        browserContextEpoch: frame.snapshot.browserContextEpoch
      });
    }
    hooks.onNetworkDeckLoaded?.(transport.finalUrl);
    hooks.onStateEvent?.('engine-load-deck-context', {
      activeCardId: frame.snapshot.activeCardId,
      focusedLinkIndex: frame.snapshot.focusedLinkIndex,
      externalNavigationIntent: frame.snapshot.externalNavigationIntent
    });
    emitNavigationPhase('card', requestId, requestedUrl);
    if (publishLoadedFrame) {
      publishFrame(frame, options.cause);
    }
    // A committed navigation establishes a fresh engine state, so a prior
    // terminal-intent quarantine no longer applies.
    quarantinedExternalIntent = undefined;
    committedRequestedUrl = requestedUrl;

    mergeSessionState({
      navigationStatus: 'loaded',
      finalUrl: transport.finalUrl,
      contentType: transport.contentType,
      activeCardId: frame.snapshot.activeCardId,
      focusedLinkIndex: frame.snapshot.focusedLinkIndex,
      externalNavigationIntent: frame.snapshot.externalNavigationIntent,
      navigationSource: options.source,
      lastError: undefined
    });

    if (pushHistory) {
      pushHostHistoryEntry(
        hostHistory,
        transport.finalUrl,
        frame.snapshot.activeCardId,
        options.source,
        {
          requestedUrl,
          method,
          headers: options.headers,
          requestPolicy
        }
      );
      mergeSessionState({
        historyIndex: hostHistory.index,
        history: hostHistory.entries
      });
    }

    if (options.followExternalIntent && frame.snapshot.externalNavigationIntent) {
      let nextUrl = frame.snapshot.externalNavigationIntent;
      let nextRequestPolicy = frame.snapshot.externalNavigationRequestPolicy;
      for (let hop = 1; hop <= maxExternalIntentHops; hop += 1) {
        const nextFrame = await loadTransportUrlForGeneration(
          {
            url: nextUrl,
            method: 'GET',
            source: 'external-intent',
            followExternalIntent: false,
            pushHistory: true,
            requestPolicy: nextRequestPolicy,
            cause: options.cause
          },
          generation,
          requestId
        );
        if (!nextFrame || !nextFrame.snapshot.externalNavigationIntent) {
          break;
        }
        nextUrl = nextFrame.snapshot.externalNavigationIntent;
        nextRequestPolicy = nextFrame.snapshot.externalNavigationRequestPolicy;
        if (hop === maxExternalIntentHops) {
          const message = `External intent hop limit reached (${maxExternalIntentHops}).`;
          mergeSessionState({ navigationStatus: 'error', lastError: message });
          hooks.onNavigationError?.(message, 'network', {
            layer: 'deck',
            category: 'EXTERNAL_INTENT_HOP_LIMIT',
            requestId,
            requestedUrl: nextUrl
          });
        }
      }
    }

    return frame;
  };

  const loadTransportUrl = async (
    options: LoadTransportOptions
  ): Promise<EngineRuntimeSnapshot | null> => {
    const identity = navigationOperationIdentity(options, hostSessionState);
    if (
      activeTransportOperation &&
      navigationOperationIdentitiesEqual(activeTransportOperation.identity, identity)
    ) {
      hooks.onStateEvent?.('navigation-coalesced', {
        requestedUrl: identity.requestedUrl,
        requestId: activeTransportOperation.requestId
      });
      return activeTransportOperation.promise;
    }
    const generation = beginNavigationOperation();
    navigationRequestSequence += 1;
    const requestId = `waves-navigation-${generation}-${navigationRequestSequence}`;
    let resolveOperation: (value: EngineRuntimeSnapshot | null) => void = () => undefined;
    let rejectOperation: (reason: unknown) => void = () => undefined;
    const operationPromise = new Promise<EngineRuntimeSnapshot | null>((resolve, reject) => {
      resolveOperation = resolve;
      rejectOperation = reject;
    });
    activeTransportOperation = {
      generation,
      identity,
      requestId,
      promise: operationPromise,
      awaitingTransport: true,
      settleCancelled: () => resolveOperation(null)
    };
    emitNavigationPhase('preparing', requestId, identity.requestedUrl);
    hooks.onNavigationCancellableChange?.(true, requestId);
    void (async () => {
      try {
        if (pendingHostCancellation) {
          await pendingHostCancellation;
        }
        if (!isCurrentNavigation(generation)) {
          resolveOperation(null);
          return;
        }
        const frame = await loadTransportUrlForGeneration(options, generation, requestId);
        resolveOperation(frame?.snapshot ?? null);
      } catch (error) {
        rejectOperation(error);
      } finally {
        finishNavigationOperation(generation);
      }
    })();
    return operationPromise;
  };

  const applyEngineFrameMutation = async (
    mutate: () => Promise<EngineFrame>,
    cause: StripCause
  ): Promise<EngineRuntimeSnapshot | null> => {
    if (isNavigationInFlight()) {
      return null;
    }
    const generation = activeNavigationGeneration;
    const previousCardId = hostSessionState.activeCardId;
    const frame = await mutate();
    if (!isCurrentNavigation(generation) || isNavigationInFlight()) {
      return null;
    }
    const browserContextChanged = observeBrowserContext(frame.snapshot);
    const historyPushed = observeHistoryPush(frame.snapshot);
    if (browserContextChanged) {
      resetHistoryToCurrentCard(frame.snapshot);
    } else if (
      frame.snapshot.activeCardId &&
      (historyPushed === true ||
        (historyPushed === undefined && frame.snapshot.activeCardId !== previousCardId))
    ) {
      pushCurrentRequestHistoryCard(frame.snapshot.activeCardId);
    } else {
      updateCurrentHistoryCard(hostHistory, frame.snapshot.activeCardId);
    }
    publishFrame(frame, cause);
    return frame.snapshot;
  };

  const applyEngineKey = (
    key: HandleKeyRequest['key'],
    cause: StripCause
  ): Promise<EngineRuntimeSnapshot | null> =>
    applyEngineFrameMutation(() => hostClient.engineHandleKeyFrame({ key }), cause);

  const applyEngineInput = (
    event: EngineInputEvent,
    cause: StripCause
  ): Promise<EngineRuntimeSnapshot | null> =>
    applyEngineFrameMutation(() => hostClient.engineHandleInputFrame({ event }), cause);

  const applyEngineTimerTick = async (deltaMs: number): Promise<EngineRuntimeSnapshot | null> => {
    if (isNavigationInFlight()) {
      return null;
    }
    const generation = activeNavigationGeneration;
    const previousCardId = hostSessionState.activeCardId;
    const frame = await hostClient.engineAdvanceTimeMsFrame({ deltaMs });
    if (!isCurrentNavigation(generation) || isNavigationInFlight()) {
      return null;
    }
    const snapshot = frame.snapshot;
    const browserContextChanged = observeBrowserContext(snapshot);
    const historyPushed = observeHistoryPush(snapshot);
    const shouldRender =
      shouldRenderTimerSnapshot(snapshot, hostSessionState) ||
      browserContextChanged ||
      historyPushed === true;
    if (browserContextChanged) {
      resetHistoryToCurrentCard(snapshot);
    }
    if (!shouldRender) {
      return snapshot;
    }
    if (
      !browserContextChanged &&
      snapshot.activeCardId &&
      (historyPushed === true ||
        (historyPushed === undefined && snapshot.activeCardId !== previousCardId))
    ) {
      pushCurrentRequestHistoryCard(snapshot.activeCardId);
    } else {
      updateCurrentHistoryCard(hostHistory, snapshot.activeCardId);
    }
    publishFrame(frame, 'event');
    return snapshot;
  };

  const navigateBackWithFallback = async (cause: StripCause): Promise<BackNavigationMode> => {
    const generation = beginNavigationOperation();
    try {
      if (pendingHostCancellation) {
        await pendingHostCancellation;
      }
      if (!isCurrentNavigation(generation)) {
        return 'none';
      }
      const afterFrame = await hostClient.engineNavigateBackFrame();
      if (!isCurrentNavigation(generation)) {
        return 'none';
      }
      const after = afterFrame.snapshot;
      const browserContextChanged = observeBrowserContext(after);
      observeHistoryPush(after);
      if (browserContextChanged) {
        resetHistoryToCurrentCard(after);
      }

      if (after.lastBackNavigationHandled) {
        const current = hostHistory.entries[hostHistory.index];
        const previous = peekHistoryBack(hostHistory);
        if (
          !browserContextChanged &&
          hostSessionState.activeCardId !== after.activeCardId &&
          current &&
          previous &&
          previous.activeCardId === after.activeCardId &&
          sameHistoryDocument(current.url, previous.url)
        ) {
          commitHistoryBack(hostHistory);
        } else {
          updateCurrentHistoryCard(hostHistory, after.activeCardId);
        }
        publishFrame(afterFrame, cause);
        return 'engine';
      }

      if (canHistoryBack(hostHistory)) {
        const previous = peekHistoryBack(hostHistory);
        if (previous?.url) {
          const current = hostHistory.entries[hostHistory.index];
          if (current && previous.activeCardId && sameHistoryDocument(current.url, previous.url)) {
            try {
              const restoredFrame = await hostClient.engineNavigateBackToCardFrame({
                cardId: previous.activeCardId
              });
              if (!isCurrentNavigation(generation)) {
                return 'none';
              }
              if (restoredFrame.snapshot.lastBackNavigationHandled) {
                const committed = commitHistoryBack(hostHistory);
                if (!committed) {
                  return 'none';
                }
                publishFrame(restoredFrame, cause);
                updateCurrentHistoryCard(hostHistory, restoredFrame.snapshot.activeCardId);
                mergeSessionState({
                  historyIndex: hostHistory.index,
                  history: hostHistory.entries
                });
                hooks.onStateEvent?.('host-history-back', {
                  historyIndex: hostHistory.index,
                  url: previous.url,
                  restoredCardId: restoredFrame.snapshot.activeCardId,
                  restorationMode: 'same-deck'
                });
                return 'engine';
              }
            } catch {
              // A stale host entry can name a card absent from a newly loaded
              // representation of the same URL. Fall through to transport so
              // the authoritative deck can be reloaded before restoration.
            }
          }

          const loadedFrame = await loadTransportUrlForGeneration(
            {
              url: previous.requestedUrl ?? previous.url,
              navigationUrl: historyNavigationUrl(previous.url, previous.activeCardId),
              method: previous.method ?? 'GET',
              headers: previous.headers,
              source: 'history-back',
              followExternalIntent: true,
              pushHistory: false,
              requestPolicy: previous.requestPolicy,
              cause
            },
            generation,
            `waves-navigation-${generation}-history`,
            false
          );
          if (loadedFrame && isCurrentNavigation(generation)) {
            let restoredFrame = loadedFrame;
            if (
              previous.activeCardId &&
              previous.activeCardId !== loadedFrame.snapshot.activeCardId
            ) {
              restoredFrame = await hostClient.engineNavigateToCardFrame({
                cardId: previous.activeCardId
              });
              if (!isCurrentNavigation(generation)) {
                return 'none';
              }
            }
            const committed = commitHistoryBack(hostHistory);
            if (!committed) {
              return 'none';
            }
            publishFrame(restoredFrame, cause);
            const restoredSnapshot = restoredFrame.snapshot;
            updateCurrentHistoryCard(hostHistory, restoredSnapshot.activeCardId);
            mergeSessionState({
              historyIndex: hostHistory.index,
              history: hostHistory.entries
            });
            hooks.onStateEvent?.('host-history-back', {
              historyIndex: hostHistory.index,
              url: previous.url,
              restoredCardId: restoredSnapshot.activeCardId
            });
            return 'host';
          }
          if (isCurrentNavigation(generation) && hostSessionState.navigationStatus === 'error') {
            return 'failed';
          }
        }
      }

      return 'none';
    } finally {
      finishNavigationOperation(generation);
    }
  };

  function pushCurrentRequestHistoryCard(activeCardId: string): void {
    const current = hostHistory.entries[hostHistory.index];
    if (!current) {
      return;
    }
    pushHostHistoryEntry(hostHistory, current.url, activeCardId, current.source, {
      requestedUrl: current.requestedUrl,
      method: current.method,
      headers: current.headers,
      requestPolicy: current.requestPolicy
    });
  }

  emitSession();

  return {
    loadTransportUrl,
    applyEngineKey,
    applyEngineInput,
    applyEngineTimerTick,
    navigateBackWithFallback,
    beginNavigationOperation,
    finishNavigationOperation,
    captureNavigationGeneration: () => activeNavigationGeneration,
    isCurrentNavigation,
    isNavigationInFlight,
    isExternalIntentQuarantined,
    quarantineExternalIntent,
    cancelPendingNavigation,
    recoverToCommittedState,
    noteDirectLoad,
    getSessionState: () => hostSessionState,
    getHistoryState: () => hostHistory
  };
};

const navigationFailureCategory = (error: unknown): string => {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return 'HOST_FAILURE';
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : 'HOST_FAILURE';
};

const historyNavigationUrl = (url: string, activeCardId?: string): string => {
  if (!activeCardId) {
    return url;
  }
  try {
    const parsed = new URL(url);
    parsed.hash = activeCardId;
    return parsed.toString();
  } catch {
    return `${url.split('#', 1)[0]}#${encodeURIComponent(activeCardId)}`;
  }
};

const sameHistoryDocument = (left: string, right: string): boolean =>
  left.split('#', 1)[0] === right.split('#', 1)[0];

interface NavigationOperationIdentity {
  requestedUrl: string;
  navigationUrl: string;
  method: string;
  source: HostNavigationSource;
  followExternalIntent: boolean;
  pushHistory: boolean;
  headers?: Record<string, string>;
  requestPolicy?: FetchRequestPolicy;
}

const navigationOperationIdentity = (
  options: LoadTransportOptions,
  session: HostSessionState
): NavigationOperationIdentity => {
  const requestedUrl = options.url.trim();
  const defaultRequestPolicy = defaultRequestPolicyForSource(
    options.source,
    requestedUrl,
    session.finalUrl
  );
  const mergedRequestPolicy = options.requestPolicy
    ? { ...defaultRequestPolicy, ...options.requestPolicy }
    : defaultRequestPolicy;
  const requestPolicy = withSubmissionSourceContentType(mergedRequestPolicy, session.contentType);
  return {
    requestedUrl,
    navigationUrl: options.navigationUrl?.trim() || requestedUrl,
    method: resolveTransportMethod(options.method, requestPolicy),
    source: options.source,
    followExternalIntent: options.followExternalIntent,
    pushHistory: options.pushHistory ?? true,
    headers: options.headers,
    requestPolicy
  };
};

const navigationOperationIdentitiesEqual = (
  a: NavigationOperationIdentity,
  b: NavigationOperationIdentity
): boolean =>
  a.requestedUrl === b.requestedUrl &&
  a.navigationUrl === b.navigationUrl &&
  a.method === b.method &&
  a.source === b.source &&
  a.followExternalIntent === b.followExternalIntent &&
  a.pushHistory === b.pushHistory &&
  stringRecordsEqual(a.headers, b.headers) &&
  requestPolicyEqual(a.requestPolicy, b.requestPolicy);

const stringRecordsEqual = (a?: Record<string, string>, b?: Record<string, string>): boolean => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  const aKeys = Object.keys(a).sort();
  const bKeys = Object.keys(b).sort();
  return (
    aKeys.length === bKeys.length &&
    aKeys.every((key, index) => key === bKeys[index] && a[key] === b[key])
  );
};

export const defaultRequestPolicyForSource = (
  source: HostNavigationSource,
  _requestedUrl: string,
  refererUrl?: string
): FetchRequestPolicy | undefined => {
  const uaCapabilityProfile = WAVES_CONFIG.transportUaCapabilityProfile;
  if (source === 'reload') {
    return { cacheControl: 'no-cache', uaCapabilityProfile };
  }
  if (source === 'external-intent' && refererUrl) {
    return { refererUrl, uaCapabilityProfile };
  }
  return { uaCapabilityProfile };
};

const navigationKindForSource = (source: HostNavigationSource): DeckNavigationKind => {
  switch (source) {
    case 'external-intent':
      return 'forward';
    case 'history-back':
    case 'engine-back':
      return 'backward';
    case 'reload':
      return 'reload';
    case 'user':
    case 'keyboard':
      return 'independent';
  }
};

const normalizeMethod = (method?: string): string => {
  const normalized = method?.trim().toUpperCase();
  return normalized || 'GET';
};

const resolveTransportMethod = (
  method: string | undefined,
  requestPolicy: FetchRequestPolicy | undefined
): string => {
  // The typed engine intent is authoritative. Legacy postContext remains a
  // compatibility fallback until its callers migrate to requestIntent.
  if (requestPolicy?.requestIntent) {
    return requestPolicy.requestIntent.method.toUpperCase();
  }
  if (requestPolicy?.postContext) {
    return 'POST';
  }
  return normalizeMethod(method);
};

const withSubmissionSourceContentType = (
  requestPolicy: FetchRequestPolicy | undefined,
  sourceContentType: string | undefined
): FetchRequestPolicy | undefined => {
  if (!requestPolicy?.requestIntent || requestPolicy.requestIntent.sourceContentType) {
    return requestPolicy;
  }
  return {
    ...requestPolicy,
    requestIntent: {
      ...requestPolicy.requestIntent,
      sourceContentType
    }
  };
};

export const shouldRenderTimerSnapshot = (
  snapshot: EngineRuntimeSnapshot,
  session: HostSessionState
): boolean => {
  if (snapshot.activeCardId !== session.activeCardId) {
    return true;
  }
  if (snapshot.focusedLinkIndex !== (session.focusedLinkIndex ?? 0)) {
    return true;
  }
  if (snapshot.externalNavigationIntent !== session.externalNavigationIntent) {
    return true;
  }
  if (snapshot.lastScriptRequiresRefresh) {
    return true;
  }
  // The engine reports a failure once, so a tick that is not shown takes its task's failure with it.
  if (snapshot.lastRuntimeFailureCode) {
    return true;
  }
  if (snapshot.lastScriptDialogRequests.length > 0 || snapshot.lastScriptTimerRequests.length > 0) {
    return true;
  }
  return false;
};

const sessionStatesEqual = (a: HostSessionState, b: HostSessionState): boolean =>
  a.runMode === b.runMode &&
  a.navigationStatus === b.navigationStatus &&
  a.requestedUrl === b.requestedUrl &&
  a.finalUrl === b.finalUrl &&
  a.contentType === b.contentType &&
  a.activeCardId === b.activeCardId &&
  a.focusedLinkIndex === b.focusedLinkIndex &&
  a.externalNavigationIntent === b.externalNavigationIntent &&
  a.lastError === b.lastError &&
  a.navigationSource === b.navigationSource &&
  a.historyIndex === b.historyIndex &&
  historyEntriesEqual(a.history, b.history);

const historyEntriesEqual = (
  a: HostSessionState['history'],
  b: HostSessionState['history']
): boolean => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return a === b;
  }
  if (a.length !== b.length) {
    return false;
  }
  return a.every((entry, index) => historyEntryEqual(entry, b[index]));
};

const historyEntryEqual = (
  a: NonNullable<HostSessionState['history']>[number],
  b: NonNullable<HostSessionState['history']>[number] | undefined
): boolean =>
  !!b &&
  a.url === b.url &&
  a.requestedUrl === b.requestedUrl &&
  a.method === b.method &&
  a.activeCardId === b.activeCardId &&
  a.source === b.source &&
  headersEqual(a.headers, b.headers) &&
  requestPolicyEqual(a.requestPolicy, b.requestPolicy);

const headersEqual = (a?: Record<string, string>, b?: Record<string, string>): boolean => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return a === b;
  }
  const aEntries = Object.entries(a);
  const bEntries = Object.entries(b);
  if (aEntries.length !== bEntries.length) {
    return false;
  }
  return aEntries.every(([key, value]) => b[key] === value);
};

export const requestPolicyEqual = (a?: FetchRequestPolicy, b?: FetchRequestPolicy): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.destinationPolicy === b.destinationPolicy &&
    a.cacheControl === b.cacheControl &&
    a.refererUrl === b.refererUrl &&
    a.uaCapabilityProfile === b.uaCapabilityProfile &&
    postContextEqual(a.postContext, b.postContext) &&
    requestIntentEqual(a.requestIntent, b.requestIntent));

const externalIntentRequestIdentitiesEqual = (
  a: { requestedUrl: string; method: string; requestPolicy?: FetchRequestPolicy },
  b: { requestedUrl: string; method: string; requestPolicy?: FetchRequestPolicy }
): boolean =>
  a.requestedUrl === b.requestedUrl &&
  a.method === b.method &&
  requestPolicyEqual(a.requestPolicy, b.requestPolicy);

const postContextEqual = (
  a?: FetchRequestPolicy['postContext'],
  b?: FetchRequestPolicy['postContext']
): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.sameDeck === b.sameDeck &&
    a.contentType === b.contentType &&
    a.payload === b.payload);

const requestIntentEqual = (
  a?: FetchRequestPolicy['requestIntent'],
  b?: FetchRequestPolicy['requestIntent']
): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.method === b.method &&
    a.enctype === b.enctype &&
    a.sendReferer === b.sendReferer &&
    a.acceptCharset === b.acceptCharset &&
    a.sameDeck === b.sameDeck &&
    a.sourceContentType === b.sourceContentType &&
    a.postFields.length === b.postFields.length &&
    a.postFields.every(
      (field, index) =>
        field.name === b.postFields[index]?.name && field.value === b.postFields[index]?.value
    ));
