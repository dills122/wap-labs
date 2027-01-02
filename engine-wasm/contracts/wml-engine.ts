import type {
  EngineDebugCloseSessionOutcome,
  EngineDebugCloseSessionRequest,
  EngineDebugConnector,
  EngineDebugEvent,
  EngineDebugOpenSessionOutcome,
  EngineDebugOpenSessionRequest,
  EngineDebugPollEventsOutcome,
  EngineDebugPollEventsRequest,
  EngineDebugSnapshot,
  EngineDebugSnapshotOutcome,
  EngineDebugSnapshotRequest,
  EngineInputEvent,
  EnginePresentationFrame,
  EngineTraceEntry,
  RenderList,
  ScriptCallArgLiteral,
  ScriptDialogRequest,
  ScriptErrorCategory,
  ScriptErrorClass,
  ScriptExecutionOutcome,
  ScriptInvocationOutcome,
  ScriptTimerRequest,
  WmlGoRequestPolicy,
  WmlLoadDiagnostic
} from './generated/runtime-dtos';

export {
  ENGINE_DEBUG_CONTRACT_BASELINE,
  ENGINE_RENDER_LIMITS,
  ENGINE_VIEWPORT_RANGE
} from './generated/runtime-dtos';

export type {
  DrawCmd,
  EngineDebugBufferSnapshot,
  EngineDebugCapabilities,
  EngineDebugCloseSessionOutcome,
  EngineDebugCloseSessionRequest,
  EngineDebugCloseSessionResult,
  EngineDebugCollectionSummary,
  EngineDebugConnector,
  EngineDebugError,
  EngineDebugErrorCode,
  EngineDebugEvent,
  EngineDebugEventBatch,
  EngineDebugEventKind,
  EngineDebugEventPayload,
  EngineDebugExternalNavigationSnapshot,
  EngineDebugMaskingPolicy,
  EngineDebugNamedValue,
  EngineDebugOpenSessionOutcome,
  EngineDebugOpenSessionRequest,
  EngineDebugPollEventsOutcome,
  EngineDebugPollEventsRequest,
  EngineDebugPostfieldResolution,
  EngineDebugPostfieldResolutionSource,
  EngineDebugRedactionReason,
  EngineDebugSession,
  EngineDebugSnapshot,
  EngineDebugSnapshotOutcome,
  EngineDebugSnapshotRequest,
  EngineDebugTimerSnapshot,
  EngineDebugTimestampKind,
  EngineDebugValue,
  EngineAffordance,
  EngineAffordanceSource,
  EngineCardDisplayMetadata,
  EngineControlAssociation,
  EngineDeckDisplayMetadata,
  EngineFocusState,
  EngineFocusTargetKind,
  EngineFrameRow,
  EngineFrameSegment,
  EngineHitRegion,
  EngineInputEvent,
  EngineInputKey,
  EnginePresentationFrame,
  EngineRenderError,
  EngineRenderResource,
  EngineSelectionState,
  EngineViewport,
  EngineViewportError,
  EngineTraceEntry,
  RenderList,
  ScriptCallArgLiteral,
  ScriptDialogRequest,
  ScriptErrorCategory,
  ScriptErrorClass,
  ScriptExecutionOutcome,
  ScriptInvocationOutcome,
  ScriptNavigationIntent,
  ScriptTimerRequest,
  ScriptValueLiteral,
  WmlGoCacheControlPolicy,
  WmlGoMethod,
  WmlGoPostContext,
  WmlGoPostField,
  WmlGoRequestIntent,
  WmlGoRequestPolicy,
  WmlLoadDiagnostic,
  WmlLoadDiagnosticClass,
  WmlLoadDiagnosticCode,
  WmlLoadDiagnosticOutcome
} from './generated/runtime-dtos';

// The debug connector is a separate, host-owned session broker contract.
// It is intentionally not part of WmlEngineCommon: D0-01 defines DTOs and
// lifecycle sequencing only, while D0-02 and D0-03 retain engine-recording and
// browser-host implementation ownership respectively.
export type WmlEngineDebugConnector = EngineDebugConnector;
export type WmlEngineDebugEvent = EngineDebugEvent;
export type WmlEngineDebugSnapshot = EngineDebugSnapshot;
export type WmlEngineDebugOpen = (
  request: EngineDebugOpenSessionRequest
) => Promise<EngineDebugOpenSessionOutcome>;
export type WmlEngineDebugPoll = (
  request: EngineDebugPollEventsRequest
) => Promise<EngineDebugPollEventsOutcome>;
export type WmlEngineDebugGetSnapshot = (
  request: EngineDebugSnapshotRequest
) => Promise<EngineDebugSnapshotOutcome>;
export type WmlEngineDebugClose = (
  request: EngineDebugCloseSessionRequest
) => Promise<EngineDebugCloseSessionOutcome>;

export type EngineKey = 'up' | 'down' | 'enter';
export type DeckNavigationKind = 'independent' | 'forward' | 'backward' | 'reload';

export interface WmlDeckInput {
  // Decoded WML text. Native and WASM resolve character references and reject
  // illegal XML 1.0 characters with WML_MALFORMED_XML.
  wmlXml: string;
  // Resolved document URL used for fragment and relative navigation resolution.
  baseUrl: string;
  // Normalized source media-type metadata from transport handoff.
  contentType: string;
  // Optional raw source payload bytes (base64) for diagnostics and parity checks.
  rawBytesBase64?: string;
  // Referring deck URI supplied by the host for destination access checks.
  referringUrl?: string;
  // URL that initiated this traversal, including any destination fragment.
  navigationUrl?: string;
  // Relationship to the active WML browser context and entry-event direction.
  navigationKind?: DeckNavigationKind;
}

export type ScriptCallSite =
  'softkey-do' | 'intrinsic-onevent' | 'ontimer' | 'onenterforward' | 'onenterbackward' | 'onpick';

// Script invocation metadata passed from runtime-owned action/event plumbing.
// This shape is runtime-centric and does not encode host-specific policy semantics.
export interface ScriptInvocationContext {
  callSite: ScriptCallSite;
  cardId: string;
  sourceHref?: string;
}

export interface ScriptInvocationRef {
  src: string;
  functionName: string;
  context: ScriptInvocationContext;
  args: ScriptCallArgLiteral[];
}

// Host capabilities are side-effect adapters only; they do not define script semantics.
export interface ScriptHostCapabilities {
  dialogs?: {
    alert(message: string): void;
    confirm(message: string): boolean;
    prompt(message: string, defaultValue?: string): string | undefined;
  };
  timers?: {
    schedule(delayMs: number, token?: string): void;
    cancel(token: string): void;
  };
  scriptFetch?: {
    fetchUnit(src: string): Promise<Uint8Array>;
  };
}

// Target-agnostic engine surface. Every method here must behave identically on
// the WASM and native targets (see `WmlEngineCompatibilityRules`); only the
// `loadDeckContext` argument shape is allowed to diverge, and that divergence
// lives in the two target interfaces below.
export interface WmlEngineCommon {
  // Accepts decoded WML text and shares character-reference behavior across targets.
  // A misplaced or syntactically invalid XML declaration yields WML_MALFORMED_XML.
  loadDeck(xml: string): void;
  // A rejected load preserves prior runtime state and publishes one diagnostic.
  // A successful load replaces this list with ordered ignored/recoverable warnings.
  lastWmlLoadDiagnostics(): WmlLoadDiagnostic[];
  render(): RenderList;
  // Canonical engine-owned frame/affordance projection. Legacy render() remains
  // available until the F1/F4 host cutover is complete. Input row text uses the
  // evaluated WML title, falling back to the name when it is empty or absent.
  // The input selection still identifies the variable by name.
  // card.title is the active card's advisory WML title with its variables resolved
  // for this frame. It is absent (undefined here, null in native JSON) when the card
  // has no usable title; hosts must treat both as no title.
  /** Native and WASM input selections carry the engine-owned privateInput classification. */
  renderFrame(): EnginePresentationFrame;
  // Legacy compatibility surface retained until F4. Primary hosts translate
  // keyboard/control input into EngineInputEvent::Key and call handleInput().
  // Fatal script actions can throw after recording an outcome. Frame hosts may
  // publish a matching missing-unit failure, which occurs before VM execution;
  // other thrown script failures remain errors at this boundary.
  // Enter on a focused input, and activating an accept action while that input
  // has focus, validate its draft or current value before Accept.
  // A rejected value stays editable and produces no navigation intent.
  // If a task fails after committing an active edit, both the draft and the
  // previous control value survive. Cancel discards the draft, retry uses it.
  // Up and Down focus the next link or field when it is on the display or one
  // row beyond it. Otherwise they scroll one row and leave focus where it is, so
  // a press can move the frame's offsetRow and not focusedLinkIndex. Focus wraps
  // once the card has been read to its end; a card without items stops there.
  // Enter on an item that is not on the display scrolls to it and does nothing
  // else. On a card that cannot be laid out, Up and Down only move focus and
  // Enter acts at once, so the user can leave it. A card that is laid out but
  // whose frame exceeds the output size limit scrolls unseen, and there Enter on
  // an item outside the window still takes two presses.
  // Opening or typing into a field, and changing the choice of an open select,
  // also bring it onto the display. So does refusing a field's value, whatever
  // tried to commit it: a key, a click, an action, Back, a timer, or
  // commitFocusedInputEdit(). A task that fails for any other reason leaves the
  // display where it was, even while a draft is open.
  handleKey(key: EngineKey): void;
  // Primary typed input boundary for keys, frame-bound logical clicks/actions,
  // and signed row scrolling. Hosts normalize physical wheel input without
  // inspecting WML; editor events remain a later expansion.
  // WML a/anchor targets use link focus and opaque frame action IDs. The engine
  // dispatches the bound task for both key and frame-bound activation.
  // An accept action refuses an invalid focused input with the same error as
  // Enter. Other action types skip that check for an untouched input; an open
  // draft is still committed before any task.
  // Keys scroll as described for handleKey(), and so do the focus:* actions: one
  // whose item is not on the display shows it and does not activate it.
  handleInput(event: EngineInputEvent): void;
  advanceTimeMs(deltaMs: number): void;
  // Delay until the active native WML timer expires; absent when no timer is running.
  nextTimerWakeupMs(): number | undefined;
  navigateToCard(id: string): void;
  // Restores a host-known same-deck history entry with backward entry semantics
  // and without pushing a new forward engine-history entry.
  navigateBackToCard(id: string): boolean;
  navigateBack(): boolean;
  // Reports whether the most recent BACK activation was consumed by either
  // an effective WML `do type="prev"` binding or intrinsic history fallback.
  lastBackNavigationHandled(): boolean;
  // Accepts only the generated ENGINE_VIEWPORT_RANGE. Invalid numeric values
  // reject with EngineViewportError before changing runtime state.
  setViewportCols(cols: number): void;
  activeCardId(): string;
  focusedLinkIndex(): number;
  baseUrl(): string;
  contentType(): string;
  browserContextEpoch(): number;
  // Advances for every committed same-deck forward history push, including
  // explicit navigation to the already-active card; resets with newcontext.
  historyPushSequence(): number;
  // Stable code and safe copy for a failed or low-memory-recovered WML task.
  // WML_INPUT_FORMAT_REJECTED identifies an unsuccessful nonempty input mask
  // commit. focusedInputEditName identifies the field retained for correction.
  // Its safe message excludes the draft. Editing or cancelling clears the failure.
  lastRuntimeFailureCode(): string | undefined;
  lastRuntimeFailureMessage(): string | undefined;
  deckLanguage(): string | undefined;
  activeCardLanguage(): string | undefined;
  getVar(name: string): string | undefined;
  setVar(name: string, value: string): boolean;
  beginFocusedInputEdit(): boolean;
  setFocusedInputEditDraft(value: string): boolean;
  commitFocusedInputEdit(): boolean;
  cancelFocusedInputEdit(): boolean;
  focusedInputEditName(): string | undefined;
  focusedInputEditValue(): string | undefined;
  // Returns false and changes nothing when no select has focus, or when the
  // focused select is not on the display. Enter then scrolls to it.
  beginFocusedSelectEdit(): boolean;
  /** Move by a signed 32-bit option count, wrapping in either direction. */
  moveFocusedSelectEdit(delta: number): boolean;
  // Commits even when the select is not on the display, until work item C5-10.
  commitFocusedSelectEdit(): boolean;
  cancelFocusedSelectEdit(): boolean;
  /** Card-local control ID of the select being edited, or undefined outside an edit. */
  focusedSelectEditName(): string | undefined;
  focusedSelectEditValue(): string | undefined;
  externalNavigationIntent(): string | undefined;
  externalNavigationRequestPolicy(): WmlGoRequestPolicy | undefined;
  clearExternalNavigationIntent(): void;
  executeScriptUnit(bytes: Uint8Array): ScriptExecutionOutcome;
  registerScriptUnit(src: string, bytes: Uint8Array): void;
  clearScriptUnits(): void;
  registerScriptEntryPoint(src: string, functionName: string, entryPc: number): void;
  clearScriptEntryPoints(): void;
  invokeScriptRef(src: string): ScriptInvocationOutcome;
  invokeScriptRefFunction(src: string, functionName: string): ScriptInvocationOutcome;
  invokeScriptRefCall(
    src: string,
    functionName: string,
    args: ScriptCallArgLiteral[]
  ): ScriptInvocationOutcome;
  executeScriptRef(src: string): ScriptExecutionOutcome;
  executeScriptRefFunction(src: string, functionName: string): ScriptExecutionOutcome;
  /** Verified WAP-193 Lang.abs, Lang.min and Lang.max return invalid for numeric errors. */
  executeScriptRefCall(
    src: string,
    functionName: string,
    args: ScriptCallArgLiteral[]
  ): ScriptExecutionOutcome;
  lastScriptExecutionTrap(): string | undefined;
  lastScriptExecutionOk(): boolean | undefined;
  lastScriptExecutionErrorClass(): ScriptErrorClass | undefined;
  lastScriptExecutionErrorCategory(): ScriptErrorCategory | undefined;
  lastScriptRequiresRefresh(): boolean | undefined;
  lastScriptDialogRequests(): ScriptDialogRequest[];
  lastScriptTimerRequests(): ScriptTimerRequest[];
  traceEntries(): EngineTraceEntry[];
  clearTraceEntries(): void;
}

// WASM target: `loadDeckContext` takes positional arguments because the
// wasm-bindgen boundary does not carry a structured input object.
export interface WmlEngineWasm extends WmlEngineCommon {
  // A non-empty fragment in an independent/top-level URL must resolve; otherwise
  // the load rejects with the same stable error as same-deck fragment navigation.
  loadDeckContext(
    wmlXml: string,
    baseUrl: string,
    contentType: string,
    rawBytesBase64?: string,
    referringUrl?: string
  ): void;
  loadDeckContextForNavigation(
    wmlXml: string,
    baseUrl: string,
    contentType: string,
    rawBytesBase64?: string,
    referringUrl?: string,
    navigationUrl?: string,
    navigationKind?: DeckNavigationKind
  ): void;
}

// Native target: `loadDeckContext` takes the structured `WmlDeckInput`.
export interface WmlEngineNative extends WmlEngineCommon {
  // Independent/top-level missing fragments reject atomically; absent and empty
  // fragments select card 0.
  loadDeckContext(input: WmlDeckInput): void;
}

export interface WmlEngineCompatibilityRules {
  behaviorParityRequired: true;
  renderOutputParityRequired: true;
  frameOutputParityRequired: true;
  inputDispatchParityRequired: true;
  navigationParityRequired: true;
  scriptInvocationParityRequired: true;
}
