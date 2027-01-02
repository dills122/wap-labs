import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindDeveloperToolsHost, bindDeveloperToolsWindow } from './developer-tools-bridge';
import type { DeveloperToolsState } from './developer-tools-workspace';
import { developerDrawerTemplate } from './shell/developer-drawer-template';
import { EngineDebugStore } from './engine-debug-store';
import { buildEngineDebugInspectorViewModel } from './engine-debug-view-model';

class TestBroadcastChannel extends EventTarget {
  static channels: TestBroadcastChannel[] = [];

  constructor(readonly name: string) {
    super();
    TestBroadcastChannel.channels.push(this);
  }

  postMessage(data: unknown): void {
    for (const channel of TestBroadcastChannel.channels) {
      if (channel !== this && channel.name === this.name) {
        channel.dispatchEvent(new MessageEvent('message', { data }));
      }
    }
  }

  close(): void {
    TestBroadcastChannel.channels = TestBroadcastChannel.channels.filter(
      (channel) => channel !== this
    );
  }
}

const state: DeveloperToolsState = {
  accessibility: { theme: 'system', highContrast: false, reducedMotion: false },
  hostStatus: 'Ready.',
  sessionState: {
    runMode: 'local',
    navigationStatus: 'idle',
    requestedUrl: '',
    hasActiveCard: false,
    hasError: false,
    historyLength: 0
  },
  transportResponse: null,
  runtimeSnapshot: null,
  timeline: [],
  document: { coverage: '', description: '', goal: '', testingAcceptance: [] }
};

describe('Developer Tools browser bridge', () => {
  beforeEach(() => {
    TestBroadcastChannel.channels = [];
    vi.stubGlobal('BroadcastChannel', TestBroadcastChannel);
    document.body.innerHTML = `<main>${developerDrawerTemplate()}</main>`;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const openHost = () => {
    const root = document.createElement('main');
    root.innerHTML = developerDrawerTemplate();
    const bridge = bindDeveloperToolsHost({ root, getState: () => state, onError: vi.fn() });
    root.querySelector<HTMLButtonElement>('#btn-open-devtools-window')!.click();
    return bridge;
  };

  it('assigns separate popup targets and channels to independent hosts', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus: vi.fn() } as unknown as Window);
    const first = openHost();
    const second = openHost();
    expect(open).toHaveBeenCalledTimes(2);
    expect(open.mock.calls[1][1]).not.toBe(open.mock.calls[0][1]);
    expect(new Set(TestBroadcastChannel.channels.map((channel) => channel.name)).size).toBe(2);
    first.dispose();
    second.dispose();
  });

  it('retires a capturing Inspector when its parent leaves on reload', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus: vi.fn() } as unknown as Window);
    const host = openHost();
    vi.stubGlobal('name', open.mock.calls[0][1]);
    const child = document.createElement('main');
    child.innerHTML = developerDrawerTemplate('window');
    const dispose = await bindDeveloperToolsWindow(child);
    const inspector = buildEngineDebugInspectorViewModel(new EngineDebugStore().getState());
    host.publishInspector({ ...inspector, statusLabel: 'Capturing', canStop: true });
    expect(child.querySelector('[data-engine-debug-value="status"]')?.textContent).toBe(
      'Capturing'
    );
    window.dispatchEvent(new Event('pagehide'));
    expect(child.textContent).toMatch(/session ended/i);
    expect(child.querySelector('[data-engine-debug-value="status"]')).toBeNull();
    dispose();
    host.dispose();
  });

  it('opens a detached surface and publishes the current session when it becomes ready', async () => {
    const focus = vi.fn();
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus } as unknown as Window);
    const root = document.querySelector<HTMLElement>('#developer-tools-workspace');
    if (!root) throw new Error('missing workspace in test fixture');
    const bridge = bindDeveloperToolsHost({ root, getState: () => state, onError: vi.fn() });
    const detached = new TestBroadcastChannel(TestBroadcastChannel.channels[0].name);
    const received: unknown[] = [];
    detached.addEventListener('message', (event) => received.push((event as MessageEvent).data));

    root.querySelector<HTMLButtonElement>('#btn-open-devtools-window')?.click();
    await Promise.resolve();
    detached.postMessage({ type: 'ready' });

    expect(open).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
    expect(bridge.isConnected()).toBe(true);
    expect(received).toContainEqual({ type: 'state', state });
    bridge.dispose();
    detached.close();
  });

  it('relays detached actions through the existing controller-bound buttons', () => {
    const root = document.querySelector<HTMLElement>('#developer-tools-workspace');
    if (!root) throw new Error('missing workspace in test fixture');
    const healthClick = vi.fn();
    document.querySelector('#btn-health')?.addEventListener('click', healthClick);
    const bridge = bindDeveloperToolsHost({ root, getState: () => state, onError: vi.fn() });
    const detached = new TestBroadcastChannel(TestBroadcastChannel.channels[0].name);

    detached.postMessage({ type: 'action', action: { action: 'health' } });

    expect(healthClick).toHaveBeenCalledOnce();
    bridge.dispose();
    detached.close();
  });

  it('publishes projected Inspector state and relays validated read-only actions', () => {
    const root = document.querySelector<HTMLElement>('#developer-tools-workspace');
    if (!root) throw new Error('missing workspace in test fixture');
    const onInspectorAction = vi.fn();
    const bridge = bindDeveloperToolsHost({
      root,
      getState: () => state,
      onError: vi.fn(),
      onInspectorAction
    });
    const detached = new TestBroadcastChannel(TestBroadcastChannel.channels[0].name);
    const received: unknown[] = [];
    detached.addEventListener('message', (event) => received.push((event as MessageEvent).data));
    const inspectorState = buildEngineDebugInspectorViewModel(new EngineDebugStore().getState());

    detached.postMessage({ type: 'ready' });
    bridge.publishInspector(inspectorState);
    detached.postMessage({
      type: 'inspector-action',
      inspectorAction: { type: 'filter', group: 'script', query: 'invoke' }
    });
    detached.postMessage({
      type: 'inspector-action',
      inspectorAction: { type: 'visibility', surface: 'remote', visible: true }
    });
    detached.postMessage({ type: 'closed' });

    expect(received).toContainEqual({
      type: 'inspector-state',
      inspectorState
    });
    expect(onInspectorAction).toHaveBeenNthCalledWith(1, {
      type: 'filter',
      group: 'script',
      query: 'invoke'
    });
    expect(onInspectorAction).toHaveBeenNthCalledWith(2, {
      type: 'visibility',
      surface: 'window',
      visible: false
    });
    bridge.dispose();
    detached.close();
  });
});
