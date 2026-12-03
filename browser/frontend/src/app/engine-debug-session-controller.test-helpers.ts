import { vi } from 'vitest';
import type {
  EngineDebugCapabilities,
  EngineDebugErrorCode,
  EngineDebugEvent,
  EngineDebugOpenSessionOutcome,
  EngineDebugSnapshot
} from '../../../contracts/engine';
import type { EngineDebugSessionClient } from './engine-debug-client';
const capabilities: EngineDebugCapabilities = {
  protocolVersion: 1,
  supportsPolling: true,
  supportsSnapshots: true,
  supportsSensitiveUnmasking: false,
  maskingPolicy: 'required',
  timestampKind: 'monotonic',
  sessionLimit: 1,
  eventBufferCapacity: 2048,
  defaultMaxEventsPerPoll: 100,
  maxEventsPerPoll: 256,
  maxSnapshotVariables: 256,
  maxSnapshotTimers: 64,
  maxTextBytes: 4096
};

export const snapshot: EngineDebugSnapshot = {
  protocolVersion: 1,
  capturedSeq: '3',
  activeCardId: 'home',
  focusedLinkIndex: 0,
  runtimeVars: [],
  runtimeVarsSummary: { totalCount: 0, returnedCount: 0, truncated: false },
  timers: [],
  timersSummary: { totalCount: 0, returnedCount: 0, truncated: false },
  buffer: { oldestSeq: '1', latestSeq: '3', droppedCount: 0, capacity: 2048 },
  viewportCols: 20,
  baseUrl: { state: 'visible', value: 'http://local.test/start.wml' },
  contentType: 'text/vnd.wap.wml'
};

export const event: EngineDebugEvent = {
  seq: '3',
  kind: 'card.enter',
  monotonicTimeMs: 15,
  cardId: 'home',
  payload: { type: 'card-enter' }
};

export const openSuccess = (sessionId: string): EngineDebugOpenSessionOutcome => ({
  status: 'success',
  session: { sessionId, cursor: '0', capabilities }
});

export const failure = (code: EngineDebugErrorCode) =>
  ({
    status: 'failure',
    error: { code, message: 'ignored host message', retryable: false }
  }) as const;

export class TestScheduler {
  private nextId = 1;
  readonly callbacks = new Map<number, () => void>();

  setTimeout(callback: () => void): ReturnType<typeof setTimeout> {
    const id = this.nextId++;
    this.callbacks.set(id, callback);
    return id;
  }

  clearTimeout(timer: ReturnType<typeof setTimeout>): void {
    this.callbacks.delete(timer);
  }
}

export const createClient = (): EngineDebugSessionClient => ({
  open: vi.fn(async () => openSuccess('session-1')),
  poll: vi.fn(async () => ({
    status: 'success' as const,
    batch: { events: [event], nextCursor: '3', droppedCount: 0, hasMore: false }
  })),
  snapshot: vi.fn(async () => ({ status: 'success' as const, snapshot })),
  close: vi.fn(async () => ({ status: 'success' as const, result: { closed: true } }))
});
