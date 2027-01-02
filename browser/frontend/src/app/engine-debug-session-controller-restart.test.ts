import { expect, it, vi } from 'vitest';
import type { EngineDebugSessionClient } from './engine-debug-client';
import { bindEngineDebugInspector } from '../components/engine-debug-inspector';
import { createEngineDebugSessionController } from './engine-debug-session-controller';
import {
  createClient,
  event,
  openSuccess,
  TestScheduler
} from './engine-debug-session-controller.test-helpers';
import { developerDrawerTemplate } from './shell/developer-drawer-template';

type PollResult = Awaited<ReturnType<EngineDebugSessionClient['poll']>>;

function holdNextPoll(client: EngineDebugSessionClient) {
  let release!: (value: PollResult) => void;
  const response = new Promise<PollResult>((resolve) => {
    release = resolve;
  });
  const entered = new Promise<void>((resolve) => {
    vi.mocked(client.poll).mockImplementationOnce(() => {
      resolve();
      return response;
    });
  });
  return { entered, release };
}

it('keeps rendering and polling the reopened Events tab after late polls across three restarts', async () => {
  const client = createClient();
  const scheduler = new TestScheduler();
  const controller = createEngineDebugSessionController({ client, scheduler });
  const root = document.createElement('main');
  root.innerHTML = developerDrawerTemplate('docked');
  const binding = bindEngineDebugInspector(root, controller);
  controller.subscribe(binding.render);
  controller.dispatch({ type: 'visibility', surface: 'docked', visible: true });

  try {
    for (let cycle = 1; cycle <= 3; cycle++) {
      vi.mocked(client.open)
        .mockResolvedValueOnce(openSuccess(`previous-${cycle}`))
        .mockResolvedValueOnce(openSuccess(`current-${cycle}`));
      const { release, entered } = holdNextPoll(client);
      const previous = controller.start();
      await entered;
      await controller.stop();
      await controller.start();
      const timers = [...scheduler.callbacks.keys()];
      release({
        status: 'success',
        batch: {
          events: [{ ...event, seq: '9', cardId: 'stale' }],
          nextCursor: '9',
          droppedCount: 0,
          hasMore: true
        }
      });
      await previous;

      expect(root.querySelector('[data-engine-debug-value="status"]')?.textContent).toBe(
        'Capturing'
      );
      expect(
        Array.from(root.querySelectorAll('.engine-debug-event-seq'), (row) => row.textContent)
      ).toEqual(['#3']);
      expect(client.poll).toHaveBeenLastCalledWith(`current-${cycle}`, '0', 100);
      expect(timers).toHaveLength(1);
      expect([...scheduler.callbacks.keys()]).toEqual(timers);
      await controller.stop();
      expect(scheduler.callbacks.size).toBe(0);
    }
  } finally {
    binding.dispose();
    await controller.dispose();
  }
});

it('keeps the current poll in flight when a stale poll settles and the window becomes visible again', async () => {
  vi.useFakeTimers();
  const client = createClient();
  const controller = createEngineDebugSessionController({ client });
  const visibility = (visible: boolean) =>
    controller.dispatch({ type: 'visibility', surface: 'window', visible });
  const batch: PollResult = {
    status: 'success',
    batch: { events: [], nextCursor: '0', droppedCount: 0, hasMore: false }
  };
  try {
    visibility(true);
    const oldPoll = holdNextPoll(client);
    const oldStart = controller.start();
    await oldPoll.entered;
    await controller.stop();
    const currentPoll = holdNextPoll(client);
    const currentStart = controller.start();
    await currentPoll.entered;

    oldPoll.release(batch);
    await oldStart;
    visibility(false);
    visibility(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(client.poll).toHaveBeenCalledTimes(2);

    currentPoll.release(batch);
    await currentStart;
    expect(vi.getTimerCount()).toBe(1);
    visibility(false);
    expect(vi.getTimerCount()).toBe(0);
    visibility(true);
    await controller.dispose();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await controller.dispose();
    vi.useRealTimers();
  }
});
