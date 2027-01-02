import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPLICATION_STATE_V1 } from '../../../contracts/application-state';
import { MemoryApplicationStateStore } from './application-state-store';
import {
  LibraryPreferencesController,
  type LibraryPreferencesControllerOptions
} from './library-preferences-controller';
import { applicationSurfacesTemplate } from './shell/application-surfaces-template';
import { statusBarTemplate } from './shell/status-bar-template';
import { clearStripMessage, postStripMessage, type StripMessage } from './strip/strip-state';
import { WAVES_COPY } from './waves-copy';

const mount = (): void => {
  document.body.innerHTML = `
    <button id="btn-library">Library</button>
    <button id="btn-preferences">Preferences</button>
    ${statusBarTemplate()}
    ${applicationSurfacesTemplate()}
  `;
};

const flush = async (): Promise<void> => {
  await vi.waitFor(() => expect(document.querySelector('#library-favorite-list')).toBeTruthy());
  await Promise.resolve();
};

// The number of the user action that a message answers.
const ACTION = 3;

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-host-theme');
  document.documentElement.removeAttribute('data-high-contrast');
  document.documentElement.removeAttribute('data-reduced-motion');
});

describe('integrated Library and Preferences', () => {
  it('adds, opens, and removes the current favorite with one announcement per action', async () => {
    mount();
    const store = new MemoryApplicationStateStore();
    const openTarget = vi.fn(async () => undefined);
    const notify = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget,
      currentTarget: () => ({
        title: 'Basic navigation',
        target: {
          kind: 'local-example',
          exampleId: 'basic' as never,
          fragment: '#home' as never
        }
      }),
      notify,
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION),
      now: () => new Date('2026-08-02T12:00:00.000Z'),
      idFactory: () => 'favorite-basic'
    });
    await controller.init();

    document.querySelector<HTMLButtonElement>('#btn-add-favorite')?.click();
    await vi.waitFor(() => {
      expect(store.snapshot()?.favorites.entries).toHaveLength(1);
      expect(notify).toHaveBeenCalledTimes(1);
    });
    expect(notify).toHaveBeenLastCalledWith(ACTION, 'Added favorite: Basic navigation');
    expect(notify).toHaveBeenCalledTimes(1);

    const favoriteActions = Array.from(
      document.querySelectorAll<HTMLButtonElement>('#library-favorite-list button')
    );
    favoriteActions.find((button) => button.textContent === 'Open')?.click();
    await vi.waitFor(() => expect(openTarget).toHaveBeenCalledTimes(1));
    expect(openTarget).toHaveBeenCalledWith(ACTION, {
      kind: 'local-example',
      exampleId: 'basic',
      fragment: '#home'
    });

    document.querySelector<HTMLButtonElement>('#btn-library')?.click();
    const remove = Array.from(
      document.querySelectorAll<HTMLButtonElement>('#library-favorite-list button')
    ).find((button) => button.textContent === 'Remove');
    remove?.click();
    await vi.waitFor(() => {
      expect(store.snapshot()?.favorites.entries).toHaveLength(0);
      expect(notify).toHaveBeenLastCalledWith(ACTION, 'Removed favorite: Basic navigation');
    });
    expect(notify).toHaveBeenLastCalledWith(ACTION, 'Removed favorite: Basic navigation');
    controller.dispose();
  });

  it('imports safe records, quarantines unsafe records, and exports the sanitized collection', async () => {
    mount();
    const store = new MemoryApplicationStateStore();
    const notify = vi.fn();
    const download = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify,
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION),
      download
    });
    await controller.init();

    const input = document.querySelector<HTMLInputElement>('#favorites-import-file');
    const documentJson = JSON.stringify({
      schemaVersion: 1,
      favorites: [
        {
          id: 'safe',
          title: 'Safe service',
          target: { kind: 'network', url: 'https://example.test/deck.wml' },
          createdAt: '2026-08-02T12:00:00.000Z',
          updatedAt: '2026-08-02T12:00:00.000Z'
        },
        {
          id: 'unsafe',
          title: 'Unsafe service',
          target: { kind: 'network', url: 'https://user:secret@example.test/deck.wml' },
          createdAt: '2026-08-02T12:00:00.000Z',
          updatedAt: '2026-08-02T12:00:00.000Z'
        }
      ]
    });
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [{ text: async () => documentJson }]
    });
    input?.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(store.snapshot()?.favorites.entries).toHaveLength(1));
    expect(notify).toHaveBeenLastCalledWith(
      ACTION,
      'Imported 1 favorites. Left out 1 unsafe or invalid records.'
    );

    controller.commandHandlers()['app.export-favorites']?.();
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0]?.[1]).toContain('https://example.test/deck.wml');
    expect(download.mock.calls[0]?.[1]).not.toContain('secret');
    controller.dispose();
  });

  it.each([75, 100, 125, 150, 200])('restores the saved %i%% scale on startup', async (percent) => {
    const store = new MemoryApplicationStateStore();
    const start = async () => {
      mount();
      const controller = new LibraryPreferencesController({
        store,
        openTarget: async () => undefined,
        currentTarget: () => undefined,
        notify: vi.fn(),
        announce: vi.fn(),
        startAction: () => ACTION,
        runCommand: (_source, run) => run(ACTION)
      });
      await controller.init();
      return controller;
    };
    const first = await start();
    document.querySelector<HTMLSelectElement>('#preference-display-scale')!.value = String(percent);
    document.querySelector<HTMLButtonElement>('#btn-save-preferences')!.click();
    await vi.waitFor(() => expect(store.snapshot()?.settings.displayScalePercent).toBe(percent));
    first.dispose();

    const restored = await start();
    expect(document.querySelector<HTMLSelectElement>('#handset-scale-select')!.value).toBe(
      String(percent / 100)
    );
    restored.dispose();
  });

  it('persists host-only preferences and performs an explicit safe reset', async () => {
    mount();
    const store = new MemoryApplicationStateStore();
    const notify = vi.fn();
    const announce = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify,
      announce,
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();

    document.querySelector<HTMLButtonElement>('#btn-preferences')?.click();
    const scale = document.querySelector<HTMLSelectElement>('#preference-display-scale');
    const contrast = document.querySelector<HTMLInputElement>('#preference-high-contrast');
    const retention = document.querySelector<HTMLInputElement>('#preference-retention');
    if (scale) scale.value = '200';
    if (contrast) contrast.checked = true;
    if (retention) retention.value = '500';
    document
      .querySelector<HTMLFormElement>('#preferences-form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));

    await vi.waitFor(() =>
      expect(store.snapshot()?.settings).toMatchObject({
        displayScalePercent: 200,
        highContrast: true,
        timelineRetention: 500
      })
    );
    expect(document.documentElement.dataset.highContrast).toBe('true');
    // The words beside the Save button already say it on screen.
    expect(announce).toHaveBeenCalledExactlyOnceWith(WAVES_COPY.status.preferencesSaved);
    expect(notify.mock.calls.flat()).not.toContain(WAVES_COPY.status.preferencesSaved);

    document.querySelector<HTMLButtonElement>('#btn-request-reset-all')?.click();
    expect(document.querySelector<HTMLElement>('#reset-all-confirmation')?.hidden).toBe(false);
    document.querySelector<HTMLButtonElement>('#btn-confirm-reset-all')?.click();
    await vi.waitFor(() =>
      expect(store.snapshot()?.settings).toEqual(DEFAULT_APPLICATION_STATE_V1.settings)
    );
    expect(notify).toHaveBeenLastCalledWith(
      ACTION,
      'All saved data was reset. The current deck is still open.'
    );
    controller.dispose();
  });

  it('shows a success after a failure, whichever application-data action succeeds', async () => {
    mount();
    let shown: StripMessage | null = null;
    let target: ReturnType<LibraryPreferencesControllerOptions['currentTarget']> = undefined;
    const controller = new LibraryPreferencesController({
      store: new MemoryApplicationStateStore(),
      openTarget: async () => undefined,
      currentTarget: () => target,
      notify: (cause, text, level = 'routine', source) => {
        const state = { message: shown, lastAnswered: 0 };
        shown = postStripMessage(state, { text, level, source, cause }).message;
      },
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (source, run) => {
        shown = clearStripMessage(shown, source);
        return run(ACTION);
      },
      download: vi.fn()
    });
    await controller.init();
    const { applicationDataFailed, favoriteAdded, favoritesExported } = WAVES_COPY.status;
    const failure = {
      text: applicationDataFailed(WAVES_COPY.errors.unsafeFavorite),
      level: 'error'
    };
    const add = () => controller.commandHandlers()['app.add-favorite']?.();

    add();
    await vi.waitFor(() => expect(shown).toMatchObject(failure));
    controller.commandHandlers()['app.export-favorites']?.();
    expect(shown).toMatchObject({ text: favoritesExported(0), level: 'routine' });

    add();
    await vi.waitFor(() => expect(shown).toMatchObject(failure));
    target = { title: 'Basic', target: { kind: 'local-example', exampleId: 'basic' as never } };
    add();
    await vi.waitFor(() => expect(shown).toMatchObject({ text: favoriteAdded('Basic') }));

    // Save speaks beside its button and not on the strip, so there the failure only goes.
    target = undefined;
    add();
    await vi.waitFor(() => expect(shown).toMatchObject(failure));
    document
      .querySelector<HTMLFormElement>('#preferences-form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(shown).toBeNull();
    controller.dispose();
  });

  it('says that a deck could not be opened, and that saved data was not changed only if it writes', async () => {
    mount();
    const store = new MemoryApplicationStateStore();
    const notify = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget: async () => {
        throw new Error('bad deck');
      },
      currentTarget: () => ({
        title: 'Basic',
        target: { kind: 'local-example', exampleId: 'basic' as never }
      }),
      notify,
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    const { libraryOpenFailed, applicationDataFailed } = WAVES_COPY.status;
    const click = async (selector: string) => {
      notify.mockClear();
      document.querySelector<HTMLButtonElement>(selector)!.click();
      await vi.waitFor(() => expect(notify).toHaveBeenCalled());
    };
    const failure = (text: string) => [ACTION, text, 'error', 'application-data'];

    await click('#btn-add-favorite');
    await click('#library-example-list .btn');
    expect(notify.mock.calls).toEqual([failure(libraryOpenFailed('bad deck'))]);
    await click('#library-favorite-list .btn');
    expect(notify.mock.calls).toEqual([failure(libraryOpenFailed('bad deck'))]);

    vi.spyOn(store, 'update').mockRejectedValue(new Error('disk full'));
    await click('#library-favorite-list .btn:last-child');
    expect(notify.mock.calls).toEqual([failure(applicationDataFailed('disk full'))]);
    controller.dispose();
  });

  it('saves the chosen theme and applies it at once', async () => {
    mount();
    const store = new MemoryApplicationStateStore();
    const onAccessibilityChange = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify: vi.fn(),
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION),
      onAccessibilityChange
    });
    await controller.init();

    document.querySelector<HTMLButtonElement>('#btn-preferences')!.click();
    const theme = document.querySelector<HTMLSelectElement>('#preference-theme')!;
    expect(theme.value).toBe('system');
    theme.value = 'dark';
    document.querySelector<HTMLButtonElement>('#btn-save-preferences')!.click();
    await vi.waitFor(() => expect(store.snapshot()?.settings.theme).toBe('dark'));
    expect(document.documentElement.dataset.hostTheme).toBe('dark');
    expect(onAccessibilityChange).toHaveBeenLastCalledWith({
      theme: 'dark',
      highContrast: false,
      reducedMotion: false
    });
    controller.dispose();
  });

  it('Escape dismisses only the Reset All confirmation and keeps Preferences open', async () => {
    mount();
    const controller = new LibraryPreferencesController({
      store: new MemoryApplicationStateStore(),
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify: vi.fn(),
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    document.querySelector<HTMLButtonElement>('#btn-preferences')?.click();
    document.querySelector<HTMLButtonElement>('#btn-request-reset-all')?.click();
    const confirmation = document.querySelector<HTMLElement>('#reset-all-confirmation');
    await vi.waitFor(() => expect(confirmation?.hidden).toBe(false));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(confirmation?.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('#preferences-surface')?.hidden).toBe(false);
    expect(document.activeElement?.id).toBe('btn-request-reset-all');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector<HTMLElement>('#preferences-surface')?.hidden).toBe(true);
    controller.dispose();
    await flush();
  });

  it('shows visible Save confirmation in Preferences and clears it on the next edit', async () => {
    mount();
    const controller = new LibraryPreferencesController({
      store: new MemoryApplicationStateStore(),
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify: vi.fn(),
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    document.querySelector<HTMLButtonElement>('#btn-preferences')?.click();
    const status = document.querySelector<HTMLElement>('#preferences-save-status');
    expect(status?.textContent).toBe('');

    document.querySelector<HTMLButtonElement>('#btn-save-preferences')?.click();
    await vi.waitFor(() => expect(status?.textContent).toBe('Preferences saved.'));

    const retention = document.querySelector<HTMLInputElement>('#preference-retention');
    retention?.dispatchEvent(new Event('input', { bubbles: true }));
    expect(status?.textContent).toBe('');
    controller.dispose();
    await flush();
  });

  it('disables all mutation paths when native state loading is read-only', async () => {
    mount();
    const controller = new LibraryPreferencesController({
      store: new MemoryApplicationStateStore({ failReads: true }),
      openTarget: async () => undefined,
      currentTarget: () => undefined,
      notify: vi.fn(),
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    for (const selector of [
      '#btn-add-favorite',
      '#btn-import-favorites',
      '#btn-save-preferences',
      '#btn-reset-preferences'
    ]) {
      expect(document.querySelector<HTMLButtonElement>(selector)?.disabled).toBe(true);
    }
    expect(document.querySelector<HTMLButtonElement>('#btn-request-reset-all')?.disabled).toBe(
      false
    );
    controller.dispose();
    await flush();
  });

  // Saving can take a while, and the user can go on. Then the redraw must not put the focus on another favorite's
  // Remove, because Enter would remove that one.
  it.each([
    ['C', 'C'],
    ['A', 'B']
  ])(
    'with the focus on %s when the save of a removal ends, leaves it on %s',
    async (on, expected) => {
      mount();
      const store = new MemoryApplicationStateStore();
      let title = '';
      const controller = new LibraryPreferencesController({
        store,
        openTarget: async () => undefined,
        currentTarget: () => ({
          title,
          target: { kind: 'local-example', exampleId: `example-${title}` as never }
        }),
        notify: vi.fn(),
        announce: vi.fn(),
        startAction: () => ACTION,
        runCommand: (_source, run) => run(ACTION)
      });
      await controller.init();
      const rows = () => [...document.querySelectorAll<HTMLElement>('#library-favorite-list > *')];
      const row = (name: string) =>
        rows().find((it) => it.querySelector('strong')?.textContent === name)!;
      const remove = (name: string) => row(name).querySelectorAll('button')[1]!;
      document.querySelector<HTMLButtonElement>('#btn-library')?.click();
      for (title of ['A', 'B', 'C', 'D']) {
        document.querySelector<HTMLButtonElement>('#btn-add-favorite')?.click();
        await vi.waitFor(() => expect(row(title)).toBeDefined());
      }
      let save = (): void => undefined;
      const update = store.update.bind(store);
      vi.spyOn(store, 'update').mockImplementationOnce(async (project) => {
        await new Promise<void>((resolve) => (save = resolve));
        return update(project);
      });
      remove('A').focus();
      remove('A').click();
      remove(on).focus();
      save();
      await vi.waitFor(() => expect(rows()).toHaveLength(3));
      expect(document.activeElement).toBe(remove(expected));
      controller.dispose();
    }
  );

  // Only a menu command can leave the focus on one of these, because the toolbar's button takes it.
  it.each([
    [
      'hidden while the Library was open',
      (opener: HTMLElement) => (opener.hidden = true),
      'btn-library'
    ],
    ['hidden by the deck that it opened', () => undefined, 'viewport']
  ])('does not lose the focus when the opener is %s', async (_name, whileOpen, expected) => {
    mount();
    document.body.insertAdjacentHTML(
      'beforeend',
      '<input id="opener" /><div id="viewport" tabindex="0"></div>'
    );
    const opener = document.querySelector<HTMLElement>('#opener')!;
    const controller = new LibraryPreferencesController({
      store: new MemoryApplicationStateStore(),
      openTarget: async () => {
        opener.hidden = true;
      },
      currentTarget: () => undefined,
      notify: vi.fn(),
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    opener.focus();
    document.querySelector<HTMLButtonElement>('#btn-library')?.click();
    whileOpen(opener);
    if (expected === 'viewport')
      document.querySelector<HTMLButtonElement>('#library-example-list button')?.click();
    else document.querySelector<HTMLButtonElement>('#btn-library-close')?.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe(expected));
    controller.dispose();
  });

  // Waves tells the user that data from a newer version is left untouched until they reset it. Nothing else
  // can be saved until then, and the same goes for a file that it cannot read.
  it.each(['defaulted-future-version', 'defaulted-read-failed', 'defaulted-corrupt'] as const)(
    'can reset saved data that loads as %s, and save again after that',
    async (status) => {
      mount();
      const store = new MemoryApplicationStateStore();
      vi.spyOn(store, 'load').mockResolvedValue({
        state: structuredClone(DEFAULT_APPLICATION_STATE_V1) as never,
        status,
        writeAllowed: false,
        removedMonitorWindowState: false
      });
      const notify = vi.fn();
      const controller = new LibraryPreferencesController({
        store,
        openTarget: vi.fn(),
        currentTarget: () => undefined,
        notify,
        announce: vi.fn(),
        startAction: () => ACTION,
        runCommand: (_source, run) => run(ACTION)
      });
      await controller.init();
      const button = (id: string) => document.querySelector<HTMLButtonElement>(id)!;
      const disabled = () =>
        [
          '#btn-add-favorite',
          '#btn-import-favorites',
          '#btn-save-preferences',
          '#btn-reset-preferences',
          '#btn-request-reset-all'
        ].filter((id) => button(id).disabled);
      expect(disabled()).toHaveLength(4);
      expect(disabled()).not.toContain('#btn-request-reset-all');

      const reset = vi.spyOn(store, 'reset');
      button('#btn-request-reset-all').click();
      expect(document.querySelector<HTMLElement>('#reset-all-confirmation')?.hidden).toBe(false);
      expect(reset).not.toHaveBeenCalled();
      button('#btn-confirm-reset-all').click();
      await vi.waitFor(() =>
        expect(notify).toHaveBeenLastCalledWith(ACTION, WAVES_COPY.status.allDataReset)
      );
      expect(reset).toHaveBeenCalledOnce();
      expect(disabled()).toEqual([]);
      button('#btn-save-preferences').click();
      await vi.waitFor(() =>
        expect(document.querySelector('#preferences-save-status')?.textContent).toBe(
          WAVES_COPY.status.preferencesSaved
        )
      );
      controller.dispose();
    }
  );

  it('keeps saved data read-only when the reset fails', async () => {
    mount();
    const store = new MemoryApplicationStateStore({ failReads: true });
    vi.spyOn(store, 'reset').mockRejectedValue(new Error('application-state-reset-failed'));
    const notify = vi.fn();
    const controller = new LibraryPreferencesController({
      store,
      openTarget: vi.fn(),
      currentTarget: () => undefined,
      notify,
      announce: vi.fn(),
      startAction: () => ACTION,
      runCommand: (_source, run) => run(ACTION)
    });
    await controller.init();
    document.querySelector<HTMLButtonElement>('#btn-request-reset-all')?.click();
    document.querySelector<HTMLButtonElement>('#btn-confirm-reset-all')?.click();
    await vi.waitFor(() => expect(notify.mock.lastCall?.[2]).toBe('error'));
    expect(document.querySelector<HTMLButtonElement>('#btn-save-preferences')?.disabled).toBe(true);
    controller.dispose();
  });
});
