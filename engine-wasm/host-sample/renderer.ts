import { projectDiagnosticUrl } from '../../browser/frontend/src/app/diagnostic-projection';
import init, { WmlEngine } from '../pkg/wavenav_engine.js';
import type {
  EngineInputEvent,
  EnginePresentationFrame,
  EngineTraceEntry,
  ScriptDialogRequest,
  WmlGoRequestPolicy,
  ScriptExecutionOutcome,
  ScriptInvocationOutcome,
  WmlEngineWasm
} from '../contracts/wml-engine';
import wap193LangNumericHex from '../engine/tests/fixtures/wmlscript/wap-193-lang-numeric.wmlsc.hex?raw';
import wap193MinimalReturnEsHex from '../engine/tests/fixtures/wmlscript/wap-193-minimal-return-es.wmlsc.hex?raw';
import wap193OperatorConversionsHex from '../engine/tests/fixtures/wmlscript/wap-193-operator-conversions.wmlsc.hex?raw';
import wap193StackUnderflowHex from '../engine/tests/fixtures/wmlscript/wap-193-stack-underflow.wmlsc.hex?raw';

const lineHeight = 16;
const charWidth = 8;
const DEFAULT_BASE_URL = 'http://local.test/deck.wml';
const DEFAULT_CONTENT_TYPE = 'text/vnd.wap.wml';
type KeyName = 'up' | 'down' | 'enter';
type ScriptErrorClass = 'none' | 'non-fatal' | 'fatal';
type ScriptErrorCategory = 'none' | 'computational' | 'integrity' | 'resource' | 'host-binding';

interface EngineWithOptionalScriptErrorDiagnostics {
  externalNavigationRequestPolicy?: () => WmlGoRequestPolicy | null | undefined;
  lastRuntimeFailureCode?: () => string | undefined;
  lastRuntimeFailureMessage?: () => string | undefined;
  lastScriptExecutionErrorClass?: () => ScriptErrorClass | undefined;
  lastScriptExecutionErrorCategory?: () => ScriptErrorCategory | undefined;
}

export interface EngineSnapshot {
  activeCardId: string;
  focusedLinkIndex: number;
  baseUrl: string;
  contentType: string;
  nextTimerWakeupMs?: number;
  nextCardVar?: string;
  externalNavigationIntent?: string;
  externalNavigationRequestPolicy?: WmlGoRequestPolicy;
  lastRuntimeFailureCode?: string;
  lastRuntimeFailureMessage?: string;
  lastScriptDialogRequests: ScriptDialogRequest[];
  lastScriptExecutionOk?: boolean;
  lastScriptExecutionTrap?: string;
  lastScriptExecutionErrorClass?: ScriptErrorClass;
  lastScriptExecutionErrorCategory?: ScriptErrorCategory;
  lastScriptRequiresRefresh?: boolean;
}

export interface EngineHost {
  loadDeck(xml: string): void;
  pressKey(key: KeyName): void;
  advanceTimeMs(deltaMs: number): void;
  navigateBack(): boolean;
  snapshot(): EngineSnapshot;
  renderFrame(): EnginePresentationFrame;
  handleInput(event: EngineInputEvent): void;
  clearExternalNavigationIntent(): void;
  getVar(name: string): string | undefined;
  setVar(name: string, value: string): boolean;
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
    args: Array<boolean | number | string | { invalid: true }>
  ): ScriptInvocationOutcome;
  executeScriptRef(src: string): ScriptExecutionOutcome;
  executeScriptRefFunction(src: string, functionName: string): ScriptExecutionOutcome;
  executeScriptRefCall(
    src: string,
    functionName: string,
    args: Array<boolean | number | string | { invalid: true }>
  ): ScriptExecutionOutcome;
  lastScriptExecutionTrap(): string | undefined;
  lastScriptExecutionOk(): boolean | undefined;
  lastScriptExecutionErrorClass(): ScriptErrorClass | undefined;
  lastScriptExecutionErrorCategory(): ScriptErrorCategory | undefined;
  lastScriptRequiresRefresh(): boolean | undefined;
  traceEntries(): EngineTraceEntry[];
  clearTraceEntries(): void;
  getEngine(): WmlEngine;
}

export const canvasClickInput = (
  canvas: HTMLCanvasElement,
  frame: EnginePresentationFrame,
  clientX: number,
  clientY: number
): Extract<EngineInputEvent, { type: 'click' }> | null => {
  const bounds = canvas.getBoundingClientRect();
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    return null;
  }
  const localX = clientX - bounds.left;
  const localY = clientY - bounds.top;
  if (localX < 0 || localY < 0 || localX >= bounds.width || localY >= bounds.height) {
    return null;
  }
  // The sample canvas paints in backing-store pixels. CSS may scale that
  // surface, so normalize pointer pixels before translating to the engine's
  // fixed logical column/row grid.
  const drawX = (localX * canvas.width) / bounds.width;
  const drawY = (localY * canvas.height) / bounds.height;
  return {
    type: 'click',
    frameId: frame.frameId,
    x: Math.floor(drawX / charWidth),
    y: Math.floor(drawY / lineHeight)
  };
};

export const wheelScrollInput = (
  frame: EnginePresentationFrame,
  deltaY: number
): Extract<EngineInputEvent, { type: 'scroll' }> | null => {
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return null;
  }
  return {
    type: 'scroll',
    frameId: frame.frameId,
    deltaRows: deltaY > 0 ? 1 : -1
  };
};

export async function bootWmlEngine(canvas: HTMLCanvasElement, xml: string): Promise<EngineHost> {
  await init();

  const rawEngine = new WmlEngine();
  // wasm-bindgen exposes JsValue results as `any`; cross the boundary once
  // through the generated DTO-backed facade instead of casting each payload.
  const engine = rawEngine as unknown as WmlEngineWasm;
  engine.setViewportCols(20);
  registerBuiltInScriptUnits(engine);
  engine.loadDeckContext(xml, DEFAULT_BASE_URL, DEFAULT_CONTENT_TYPE);

  function paint() {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '14px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'top';

    const frame = engine.renderFrame();

    for (const row of frame.rows) {
      const y = row.index * lineHeight;

      for (const segment of row.segments) {
        const x = segment.x * charWidth;

        if (segment.type === 'text') {
          ctx.fillStyle = '#171914';
          ctx.fillText(segment.text, x, y);
          continue;
        }

        if (segment.focused) {
          ctx.fillStyle = '#d8dcef';
          ctx.fillRect(0, y - 1, canvas.width, lineHeight + 2);
        }

        ctx.fillStyle = segment.focused ? '#171914' : '#1538a1';
        ctx.fillText(segment.text, x, y);
      }
    }
  }

  paint();

  return {
    loadDeck(nextXml: string) {
      engine.loadDeckContext(nextXml, DEFAULT_BASE_URL, DEFAULT_CONTENT_TYPE);
      registerBuiltInScriptUnits(engine);
      paint();
    },
    pressKey(key: KeyName) {
      engine.handleKey(key);
      paint();
    },
    advanceTimeMs(deltaMs: number) {
      engine.advanceTimeMs(deltaMs);
      paint();
    },
    navigateBack() {
      const handled = engine.navigateBack();
      paint();
      return handled;
    },
    snapshot() {
      const diagnostics = engine as unknown as EngineWithOptionalScriptErrorDiagnostics;
      return {
        activeCardId: engine.activeCardId(),
        focusedLinkIndex: engine.focusedLinkIndex(),
        baseUrl: engine.baseUrl(),
        contentType: engine.contentType(),
        nextTimerWakeupMs: engine.nextTimerWakeupMs(),
        nextCardVar: engine.getVar('nextCard'),
        externalNavigationIntent: engine.externalNavigationIntent(),
        externalNavigationRequestPolicy:
          diagnostics.externalNavigationRequestPolicy?.() ?? undefined,
        lastRuntimeFailureCode: diagnostics.lastRuntimeFailureCode?.() ?? undefined,
        lastRuntimeFailureMessage: diagnostics.lastRuntimeFailureMessage?.() ?? undefined,
        lastScriptDialogRequests: engine.lastScriptDialogRequests(),
        lastScriptExecutionOk: engine.lastScriptExecutionOk(),
        lastScriptExecutionTrap: engine.lastScriptExecutionTrap(),
        lastScriptExecutionErrorClass: diagnostics.lastScriptExecutionErrorClass?.() ?? undefined,
        lastScriptExecutionErrorCategory:
          diagnostics.lastScriptExecutionErrorCategory?.() ?? undefined,
        lastScriptRequiresRefresh: engine.lastScriptRequiresRefresh()
      };
    },
    renderFrame() {
      return engine.renderFrame();
    },
    handleInput(event: EngineInputEvent) {
      engine.handleInput(event);
      paint();
    },
    clearExternalNavigationIntent() {
      engine.clearExternalNavigationIntent();
    },
    getVar(name: string) {
      return engine.getVar(name);
    },
    setVar(name: string, value: string) {
      return engine.setVar(name, value);
    },
    executeScriptUnit(bytes: Uint8Array) {
      return engine.executeScriptUnit(bytes);
    },
    registerScriptUnit(src: string, bytes: Uint8Array) {
      engine.registerScriptUnit(src, bytes);
    },
    clearScriptUnits() {
      engine.clearScriptUnits();
    },
    registerScriptEntryPoint(src: string, functionName: string, entryPc: number) {
      engine.registerScriptEntryPoint(src, functionName, entryPc);
    },
    clearScriptEntryPoints() {
      engine.clearScriptEntryPoints();
    },
    invokeScriptRef(src: string) {
      const outcome = engine.invokeScriptRef(src);
      if (outcome.requiresRefresh || outcome.navigationIntent.type !== 'none') {
        paint();
      }
      return outcome;
    },
    invokeScriptRefFunction(src: string, functionName: string) {
      const outcome = engine.invokeScriptRefFunction(src, functionName);
      if (outcome.requiresRefresh || outcome.navigationIntent.type !== 'none') {
        paint();
      }
      return outcome;
    },
    invokeScriptRefCall(src: string, functionName: string, args) {
      const outcome = engine.invokeScriptRefCall(src, functionName, args);
      if (outcome.requiresRefresh || outcome.navigationIntent.type !== 'none') {
        paint();
      }
      return outcome;
    },
    executeScriptRef(src: string) {
      return engine.executeScriptRef(src);
    },
    executeScriptRefFunction(src: string, functionName: string) {
      return engine.executeScriptRefFunction(src, functionName);
    },
    executeScriptRefCall(src: string, functionName: string, args) {
      return engine.executeScriptRefCall(src, functionName, args);
    },
    lastScriptExecutionTrap() {
      return engine.lastScriptExecutionTrap();
    },
    lastScriptExecutionOk() {
      return engine.lastScriptExecutionOk();
    },
    lastScriptExecutionErrorClass() {
      const diagnostics = engine as unknown as EngineWithOptionalScriptErrorDiagnostics;
      return diagnostics.lastScriptExecutionErrorClass?.();
    },
    lastScriptExecutionErrorCategory() {
      const diagnostics = engine as unknown as EngineWithOptionalScriptErrorDiagnostics;
      return diagnostics.lastScriptExecutionErrorCategory?.();
    },
    lastScriptRequiresRefresh() {
      return engine.lastScriptRequiresRefresh();
    },
    traceEntries() {
      return engine.traceEntries().map((entry) => ({
        ...entry,
        detail:
          entry.kind === 'ACTION_EXTERNAL' ? projectDiagnosticUrl(entry.detail)! : entry.detail,
        external_navigation_intent: projectDiagnosticUrl(entry.external_navigation_intent)
      }));
    },
    clearTraceEntries() {
      engine.clearTraceEntries();
    },
    getEngine() {
      return rawEngine;
    }
  };
}

function registerBuiltInScriptUnits(engine: WmlEngineWasm): void {
  engine.clearScriptUnits();
  engine.clearScriptEntryPoints();
  engine.registerScriptUnit(
    'wap-193-minimal-return-es.wmlsc',
    parseHexFixture(wap193MinimalReturnEsHex)
  );
  engine.registerScriptUnit(
    'wap-193-operator-conversions.wmlsc',
    parseHexFixture(wap193OperatorConversionsHex)
  );
  engine.registerScriptUnit('wap-193-lang-numeric.wmlsc', parseHexFixture(wap193LangNumericHex));
  engine.registerScriptUnit(
    'wap-193-stack-underflow.wmlsc',
    parseHexFixture(wap193StackUnderflowHex)
  );
  engine.registerScriptUnit(
    'wmlbrowser-demo.wmlsc',
    new Uint8Array([
      0x03,
      0x08,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x43,
      0x61,
      0x72,
      0x64, // "nextCard"
      0x03,
      0x05,
      0x23,
      0x6e,
      0x65,
      0x78,
      0x74, // "#next"
      0x20,
      0x02,
      0x02, // setVar(name, value)
      0x03,
      0x05,
      0x23,
      0x6e,
      0x65,
      0x78,
      0x74, // "#next"
      0x20,
      0x03,
      0x01, // go(href)
      0x00, // halt
      0x20,
      0x04,
      0x00, // prev()
      0x00, // halt
      0x03,
      0x08,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x43,
      0x61,
      0x72,
      0x64, // "nextCard"
      0x20,
      0x01,
      0x01, // getVar(name)
      0x00, // halt
      0x03,
      0x08,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x43,
      0x61,
      0x72,
      0x64, // "nextCard"
      0x20,
      0x0b,
      0x00, // getCurrentCard()
      0x20,
      0x02,
      0x02, // setVar(name, value)
      0x00, // halt
      0x03,
      0x08,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x43,
      0x61,
      0x72,
      0x64, // "nextCard"
      0x03,
      0x0b,
      0x62,
      0x65,
      0x66,
      0x6f,
      0x72,
      0x65,
      0x52,
      0x65,
      0x73,
      0x65,
      0x74, // "beforeReset"
      0x20,
      0x02,
      0x02, // setVar(name, value)
      0x20,
      0x0a,
      0x00, // newContext()
      0x20,
      0x04,
      0x00, // prev()
      0x00 // halt
    ])
  );
  engine.registerScriptEntryPoint('wmlbrowser-demo.wmlsc', 'main', 0);
  engine.registerScriptEntryPoint('wmlbrowser-demo.wmlsc', 'back', 31);
  engine.registerScriptEntryPoint('wmlbrowser-demo.wmlsc', 'readNext', 35);
  engine.registerScriptEntryPoint('wmlbrowser-demo.wmlsc', 'readCurrentCard', 49);
  engine.registerScriptEntryPoint('wmlbrowser-demo.wmlsc', 'newContextPrev', 66);
  engine.registerScriptUnit(
    'timer-dialog.wmlsc',
    new Uint8Array([
      0x03,
      0x0d,
      0x54,
      0x69,
      0x6d,
      0x65,
      0x72,
      0x20,
      0x65,
      0x78,
      0x70,
      0x69,
      0x72,
      0x65,
      0x64, // "Timer expired"
      0x20,
      0x05,
      0x01, // alert(message)
      0x00 // halt
    ])
  );
  engine.registerScriptEntryPoint('timer-dialog.wmlsc', 'showExpiryAlert', 0);
  engine.registerScriptUnit(
    'wavescript-fixtures.wmlsc',
    new Uint8Array([
      0x03,
      0x08,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x43,
      0x61,
      0x72,
      0x64, // "nextCard"
      0x03,
      0x07,
      0x75,
      0x70,
      0x64,
      0x61,
      0x74,
      0x65,
      0x64, // "updated"
      0x20,
      0x02,
      0x02, // refreshOnly => setVar
      0x00, // halt
      0x03,
      0x05,
      0x23,
      0x6e,
      0x65,
      0x78,
      0x74, // "#next"
      0x20,
      0x03,
      0x01, // go
      0x03,
      0x00, // ""
      0x20,
      0x03,
      0x01, // go (cancel)
      0x00, // halt
      0x03,
      0x14,
      0x6e,
      0x65,
      0x78,
      0x74,
      0x2e,
      0x77,
      0x6d,
      0x6c,
      0x3f,
      0x66,
      0x72,
      0x6f,
      0x6d,
      0x3d,
      0x73,
      0x63,
      0x72,
      0x69,
      0x70,
      0x74, // "next.wml?from=script"
      0x20,
      0x03,
      0x01, // go
      0x00, // halt
      0x03,
      0x05,
      0x23,
      0x6e,
      0x65,
      0x78,
      0x74, // "#next"
      0x20,
      0x03,
      0x01, // go
      0x20,
      0x04,
      0x00, // prev
      0x00, // halt
      0x20,
      0x04,
      0x00, // prev
      0x03,
      0x05,
      0x23,
      0x6e,
      0x65,
      0x78,
      0x74, // "#next"
      0x20,
      0x03,
      0x01, // go
      0x00 // halt
    ])
  );
  engine.registerScriptEntryPoint('wavescript-fixtures.wmlsc', 'refreshOnly', 0);
  engine.registerScriptEntryPoint('wavescript-fixtures.wmlsc', 'goCancel', 23);
  engine.registerScriptEntryPoint('wavescript-fixtures.wmlsc', 'externalGo', 39);
  engine.registerScriptEntryPoint('wavescript-fixtures.wmlsc', 'goThenPrev', 65);
  engine.registerScriptEntryPoint('wavescript-fixtures.wmlsc', 'prevThenGo', 79);
}

function parseHexFixture(fixture: string): Uint8Array {
  return new Uint8Array(
    fixture
      .trim()
      .split(/\s+/u)
      .map((token) => Number.parseInt(token, 16))
  );
}
