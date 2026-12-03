import { describe, expect, it, vi } from 'vitest';
import {
  createClient,
  event,
  failure,
  openSuccess,
  snapshot,
  TestScheduler
} from './engine-debug-session-controller.test-helpers';
import type { EngineDebugSnapshot } from '../../../contracts/engine';
import { EngineDebugStore } from './engine-debug-store';
import {
  createEngineDebugSessionController,
  type EngineDebugSessionController
} from './engine-debug-session-controller';
import type { EngineDebugInspectorViewModel } from './engine-debug-view-model';

const observe = (
  controller: EngineDebugSessionController
): { latest: () => EngineDebugInspectorViewModel; dispose: () => void } => {
  let viewModel: EngineDebugInspectorViewModel | undefined;
  const dispose = controller.subscribe((next) => {
    viewModel = next;
  });
  return {
    latest: () => {
      if (!viewModel) throw new Error('missing Inspector view-model');
      return viewModel;
    },
    dispose
  };
};

describe('engine debug session controller lifecycle', () => {
  it('reports the default-disabled policy without opening a runtime control path', async () => {
    const client = createClient();
    vi.mocked(client.open).mockResolvedValueOnce(failure('DEBUG_DISABLED'));
    const controller = createEngineDebugSessionController({ client, onCapture: vi.fn() });
    const observation = observe(controller);

    expect(observation.latest().policyLabel).toBe('Disabled by default');
    await controller.start();

    expect(observation.latest().phase).toBe('unavailable');
    expect(observation.latest().policyLabel).toBe('Local policy disabled');
    expect(observation.latest().statusDetail).toContain('WAVES_ENGINE_DEBUG_POLICY=enabled');
    expect(client.poll).not.toHaveBeenCalled();
    expect(client.snapshot).not.toHaveBeenCalled();
    expect(client.close).not.toHaveBeenCalled();
  });

  it('opens, snapshots, polls by cursor, accounts for gaps, and closes one session', async () => {
    const client = createClient();
    vi.mocked(client.poll).mockResolvedValueOnce({
      status: 'success',
      batch: { events: [event], nextCursor: '3', droppedCount: 9, hasMore: false }
    });
    const store = new EngineDebugStore();
    const controller = createEngineDebugSessionController({
      client,
      store,
      scheduler: new TestScheduler(),
      onCapture: vi.fn()
    });
    const observation = observe(controller);
    controller.dispatch({ type: 'visibility', surface: 'docked', visible: true });

    await controller.start();

    expect(client.open).toHaveBeenCalledOnce();
    expect(client.snapshot).toHaveBeenCalledWith('session-1');
    expect(client.poll).toHaveBeenCalledWith('session-1', '0', 100);
    expect(observation.latest().phase).toBe('active');
    expect(observation.latest().retainedEventCount).toBe(1);
    expect(observation.latest().producerDroppedEvents).toBe(9);
    expect(observation.latest().snapshotSummary).toContain('Sequence 3');

    await controller.stop();

    expect(client.close).toHaveBeenCalledWith('session-1');
    expect(observation.latest().phase).toBe('idle');
  });

  it('starts when the native snapshot uses null for absent optional fields', async () => {
    const client = createClient();
    vi.mocked(client.snapshot).mockResolvedValueOnce({
      status: 'success',
      snapshot: {
        ...snapshot,
        focusedInputEdit: null,
        pendingExternalNavigation: null,
        buffer: { ...snapshot.buffer, oldestSeq: null, latestSeq: null }
      } as unknown as EngineDebugSnapshot
    });
    const controller = createEngineDebugSessionController({ client, onCapture: vi.fn() });
    const observation = observe(controller);
    await controller.start();
    expect(observation.latest().phase).toBe('active');
    expect(observation.latest().snapshotSummary).toContain('Sequence 3');
    await controller.dispose();
  });

  it('surfaces the single-session host limit without retrying or mutating engine state', async () => {
    const client = createClient();
    vi.mocked(client.open).mockResolvedValueOnce(failure('SESSION_LIMIT_REACHED'));
    const controller = createEngineDebugSessionController({ client, onCapture: vi.fn() });
    const observation = observe(controller);

    await controller.start();

    expect(observation.latest().phase).toBe('error');
    expect(observation.latest().statusDetail).toContain('Another local Inspector session');
    expect(client.poll).not.toHaveBeenCalled();
    expect(client.close).not.toHaveBeenCalled();
  });

  it('closes after a poll error and discards arbitrary error internals', async () => {
    const client = createClient();
    const canary = 'CANARY-ARBITRARY-ERROR-INTERNALS';
    vi.mocked(client.poll).mockResolvedValueOnce({
      status: 'failure',
      error: { code: 'INVALID_CURSOR', message: canary, retryable: false }
    });
    const controller = createEngineDebugSessionController({ client, onCapture: vi.fn() });
    const observation = observe(controller);
    controller.dispatch({ type: 'visibility', surface: 'docked', visible: true });

    await controller.start();

    expect(observation.latest().phase).toBe('error');
    expect(observation.latest().statusDetail).toContain('cursor was rejected');
    expect(JSON.stringify(observation.latest())).not.toContain(canary);
    expect(client.close).toHaveBeenCalledWith('session-1');
  });

  it('rotates identity on close/reopen and cleans up the active session on unmount', async () => {
    const client = createClient();
    vi.mocked(client.open)
      .mockResolvedValueOnce(openSuccess('session-first'))
      .mockResolvedValueOnce(openSuccess('session-second'));
    const scheduler = new TestScheduler();
    const controller = createEngineDebugSessionController({
      client,
      scheduler,
      onCapture: vi.fn()
    });
    controller.dispatch({ type: 'visibility', surface: 'docked', visible: true });

    await controller.start();
    await controller.stop();
    await controller.start();
    expect(scheduler.callbacks.size).toBe(1);

    await controller.dispose();

    expect(client.close).toHaveBeenNthCalledWith(1, 'session-first');
    expect(client.close).toHaveBeenNthCalledWith(2, 'session-second');
    expect(scheduler.callbacks.size).toBe(0);
  });

  it('pauses scheduled polling when every Inspector surface is hidden', async () => {
    const client = createClient();
    const scheduler = new TestScheduler();
    const controller = createEngineDebugSessionController({
      client,
      scheduler,
      onCapture: vi.fn()
    });
    controller.dispatch({ type: 'visibility', surface: 'docked', visible: true });
    await controller.start();
    expect(scheduler.callbacks.size).toBe(1);

    controller.dispatch({ type: 'visibility', surface: 'docked', visible: false });
    expect(scheduler.callbacks.size).toBe(0);

    controller.dispatch({ type: 'visibility', surface: 'window', visible: true });
    expect(scheduler.callbacks.size).toBe(1);
    await controller.dispose();
  });
});
