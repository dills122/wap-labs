import { beforeEach, describe, expect, it, vi } from 'vitest';
import { developerDrawerTemplate } from '../app/shell/developer-drawer-template';
import { EngineDebugStore } from '../app/engine-debug-store';
import { buildEngineDebugInspectorViewModel } from '../app/engine-debug-view-model';
import { bindDeveloperToolsWorkspace } from '../app/developer-tools-workspace';
import { bindEngineDebugInspector } from './engine-debug-inspector';

describe('engine debug Inspector component', () => {
  let root: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = `<main>${developerDrawerTemplate('window')}</main>`;
    const workspace = document.querySelector<HTMLElement>('#developer-tools-workspace');
    if (!workspace) throw new Error('missing Developer Tools workspace');
    root = workspace;
  });

  it('uses semantic controls and exposes the Inspector through roving keyboard tabs', async () => {
    const dispatch = vi.fn();
    const disposeWorkspace = bindDeveloperToolsWorkspace(root);
    const binding = bindEngineDebugInspector(root, { dispatch });
    const runtimeTab = root.querySelector<HTMLButtonElement>('#devtools-tab-runtime');
    const inspectorTab = root.querySelector<HTMLButtonElement>('#devtools-tab-inspector');

    runtimeTab?.click();
    runtimeTab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await Promise.resolve();

    expect(inspectorTab?.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(inspectorTab);
    expect(root.querySelector('#btn-engine-debug-start')?.tagName).toBe('BUTTON');
    expect(root.querySelector('#engine-debug-query')?.getAttribute('maxlength')).toBe('80');
    expect(root.querySelector('[data-engine-debug-value="live"]')?.getAttribute('role')).toBe(
      'status'
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'visibility',
      surface: 'window',
      visible: true
    });

    binding.dispose();
    disposeWorkspace();
  });

  it.each([
    ['card.enter', '1 event row'],
    ['timer', '0 event rows'],
    ['card', '2 event rows']
  ])('announces the rendered row count for filter "%s"', (query, expected) => {
    const store = new EngineDebugStore();
    store.appendEvents(
      [
        { seq: '1', kind: 'card.enter', monotonicTimeMs: 1, payload: { type: 'card-enter' } },
        { seq: '2', kind: 'card.exit', monotonicTimeMs: 2, payload: { type: 'card-exit' } }
      ],
      0
    );
    store.setFilter('all', query);
    const binding = bindEngineDebugInspector(root, { dispatch: vi.fn() });
    binding.render(buildEngineDebugInspectorViewModel({ ...store.getState(), phase: 'active' }));

    expect(root.querySelector('[data-engine-debug-value="live"]')?.textContent).toBe(
      `Capturing. ${expected} rendered.`
    );
    binding.dispose();
  });

  // Each phase disables the button that led to it. While a session opens or closes, neither can be pressed.
  it('keeps the focus in the panel when a button that was pressed is disabled', () => {
    const binding = bindEngineDebugInspector(root, { dispatch: vi.fn() });
    const dispose = bindDeveloperToolsWorkspace(root);
    root.querySelector<HTMLButtonElement>('#devtools-tab-inspector')?.click();
    const show = (phase: 'active' | 'opening' | 'idle') =>
      binding.render(
        buildEngineDebugInspectorViewModel({ ...new EngineDebugStore().getState(), phase })
      );
    const press = (id: string) => root.querySelector<HTMLElement>(id)?.focus();

    press('#btn-engine-debug-start');
    show('active');
    expect(document.activeElement?.id).toBe('btn-engine-debug-stop');
    show('idle');
    expect(document.activeElement?.id).toBe('btn-engine-debug-start');
    show('opening');
    expect(document.activeElement?.id).toBe('devtools-tab-inspector');
    show('active');
    expect(document.activeElement?.id).toBe('devtools-tab-inspector');
    dispose();
    binding.dispose();
  });

  it('renders projected text with textContent and relays read-only capture actions', () => {
    const canary = 'CANARY-MASKED-ORIGINAL';
    const unsafeMaskedValue = {
      state: 'masked' as const,
      reason: 'password-input' as const,
      originalValue: canary
    };
    const store = new EngineDebugStore();
    store.appendEvents(
      [
        {
          seq: '1',
          kind: 'input.edit.draft',
          monotonicTimeMs: 1,
          payload: {
            type: 'input-edit-draft',
            name: 'password',
            value: unsafeMaskedValue
          }
        }
      ],
      0
    );
    const dispatch = vi.fn();
    const binding = bindEngineDebugInspector(root, { dispatch });
    binding.render(buildEngineDebugInspectorViewModel(store.getState()));

    expect(root.textContent).toContain('[masked: password-input]');
    expect(root.textContent).not.toContain(canary);
    expect(root.querySelector('[data-engine-debug-events] script')).toBeNull();

    root.querySelector<HTMLButtonElement>('#btn-engine-debug-start')?.click();
    const query = root.querySelector<HTMLInputElement>('#engine-debug-query');
    if (query) {
      query.value = 'input';
      query.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(dispatch).toHaveBeenCalledWith({ type: 'start' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'filter', group: 'all', query: 'input' });
    binding.dispose();
  });
});
