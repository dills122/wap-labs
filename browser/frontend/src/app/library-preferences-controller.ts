import type {
  ApplicationSettingsV1,
  ApplicationStateV1,
  PersistedFavoriteV1
} from '../../../contracts/application-state';
import type { ApplicationCommandId } from '../../../contracts/generated/application-commands';
import { getApplicationStateStore, type ApplicationStateStore } from './application-state-store';
import {
  applyFavorite,
  createFavorite,
  findFavoriteDuplicates,
  parseLocalExampleFavoriteTarget,
  parseNetworkFavoriteTarget,
  type DuplicateDecision,
  type Favorite,
  type FavoriteTarget
} from './favorites/favorite-model';
import { exportFavoritesJson, importFavoritesJson } from './favorites/favorite-import-export';
import { applyHostAccessibility, type HostAccessibility } from './host-accessibility';
import { DEFAULT_HANDSET_SCALE, isHandsetScaleStep } from './handset-scale-control';
import { LOCAL_DECK_EXAMPLES } from './local-examples';
import { WAVES_COPY } from './waves-copy';
import { moveLostFocus, SHOW_VIEWPORT_EVENT } from './host-view';
import type { StripCause, StripLevel, UserAction } from './strip/strip-state';

export interface LibraryPreferencesControllerOptions {
  store?: ApplicationStateStore;
  document?: Document;
  openTarget: (by: UserAction, target: FavoriteTarget) => Promise<void>;
  currentTarget: () => { title: string; target: FavoriteTarget } | undefined;
  notify: (cause: StripCause, message: string, level?: StripLevel, source?: string) => void;
  // For messages that are already on screen: tells screen readers only.
  announce: (message: string) => void;
  // For a command that takes back no failure, such as opening a view.
  startAction: () => UserAction;
  // Takes back the last failure, and draws that when the command ends.
  runCommand: (source: string, run: (by: UserAction) => Promise<void>) => Promise<void>;
  onTimelineRetentionChange?: (retention: number) => void;
  onAccessibilityChange?: (settings: HostAccessibility) => void;
  download?: (filename: string, contents: string) => void;
  now?: () => Date;
  idFactory?: () => string;
}

const MESSAGE_SOURCE = 'application-data';
const REMOVE_SELECTOR = '[data-action="remove"]';

const required = <T extends Element>(document: Document, selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing application surface element: ${selector}`);
  return element;
};

const preventRepeatedEnter = (event: KeyboardEvent): void => {
  if (event.key === 'Enter' && event.repeat) event.preventDefault();
};

const toFavorite = (entry: PersistedFavoriteV1): Favorite | undefined => {
  const target =
    entry.target.kind === 'network'
      ? parseNetworkFavoriteTarget(entry.target.url)
      : parseLocalExampleFavoriteTarget(entry.target.exampleId, entry.target.fragment);
  if (!target.ok) return undefined;
  const result = createFavorite({
    id: entry.id,
    title: entry.title,
    target: target.value,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    ...(entry.profileId === undefined ? {} : { profileId: entry.profileId })
  });
  return result.ok ? result.favorite : undefined;
};

const toPersistedFavorite = (favorite: Favorite): PersistedFavoriteV1 => ({
  id: favorite.id,
  title: favorite.title,
  target:
    favorite.target.kind === 'network'
      ? {
          kind: 'network',
          url: favorite.target.url,
          canonicalUrl: favorite.target.canonicalUrl
        }
      : {
          kind: 'local-example',
          exampleId: favorite.target.exampleId,
          ...(favorite.target.fragment === undefined ? {} : { fragment: favorite.target.fragment })
        },
  createdAt: favorite.createdAt,
  updatedAt: favorite.updatedAt,
  ...(favorite.profileId === undefined ? {} : { profileId: favorite.profileId })
});

const defaultDownload = (document: Document, filename: string, contents: string): void => {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export class LibraryPreferencesController {
  private readonly document: Document;
  private readonly store: ApplicationStateStore;
  private readonly download: (filename: string, contents: string) => void;
  private readonly now: () => Date;
  private readonly idFactory: () => string;
  private state: ApplicationStateV1 | undefined;
  private favorites: Favorite[] = [];
  private writeAllowed = false;
  private opener: HTMLElement | undefined;
  private bound = false;
  private importing = false;

  constructor(private readonly options: LibraryPreferencesControllerOptions) {
    this.document = options.document ?? document;
    this.store = options.store ?? getApplicationStateStore();
    this.download =
      options.download ??
      ((filename, contents) => defaultDownload(this.document, filename, contents));
    this.now = options.now ?? (() => new Date());
    this.idFactory =
      options.idFactory ??
      (() => `favorite-${this.now().getTime()}-${Math.random().toString(16).slice(2)}`);
  }

  async init(): Promise<void> {
    const loaded = await this.store.load();
    this.state = loaded.state;
    this.writeAllowed = loaded.writeAllowed;
    this.favorites = loaded.state.favorites.entries.flatMap((entry) => {
      const favorite = toFavorite(entry);
      return favorite ? [favorite] : [];
    });
    this.bind();
    this.renderExamples();
    this.renderFavorites();
    this.renderPreferences();
    this.applyPresentationPreferences();
    this.syncMutationAvailability();
  }

  dispose(): void {
    if (!this.bound) return;
    this.bound = false;
    this.document
      .querySelector('#utility-rail-panel')
      ?.removeEventListener('click', this.revealToolsTab, true);
    this.document.removeEventListener('keydown', this.handleKeydown, true);
    this.document.removeEventListener(SHOW_VIEWPORT_EVENT, this.showViewport);
    this.document.querySelector('#btn-inspector')?.removeEventListener('click', this.showViewport);
  }

  commandHandlers(): Partial<Record<ApplicationCommandId, () => void>> {
    return {
      'app.add-favorite': () => void this.run(this.addCurrentFavorite),
      'app.library': () => this.openLibrary(),
      'app.preferences': () => this.openPreferences(),
      'app.import-favorites': () => void this.run(this.requestImport),
      'app.export-favorites': () => void this.run(this.exportFavorites)
    };
  }

  private bind(): void {
    if (this.bound) return;
    this.bound = true;
    required<HTMLButtonElement>(this.document, '#btn-library').addEventListener('click', () =>
      this.openLibrary()
    );
    required<HTMLButtonElement>(this.document, '#btn-preferences').addEventListener('click', () =>
      this.openPreferences()
    );
    required<HTMLButtonElement>(this.document, '#btn-library-close').addEventListener('click', () =>
      this.closeSurfaces()
    );
    required<HTMLButtonElement>(this.document, '#btn-preferences-close').addEventListener(
      'click',
      () => this.closeSurfaces()
    );
    required<HTMLButtonElement>(this.document, '#btn-add-favorite').addEventListener(
      'click',
      () => void this.run(this.addCurrentFavorite)
    );
    required<HTMLButtonElement>(this.document, '#btn-import-favorites').addEventListener(
      'click',
      () => void this.run(this.requestImport)
    );
    required<HTMLButtonElement>(this.document, '#btn-export-favorites').addEventListener(
      'click',
      () => void this.run(this.exportFavorites)
    );
    required<HTMLInputElement>(this.document, '#favorites-import-file').addEventListener(
      'change',
      this.handleImportFile
    );
    required<HTMLFormElement>(this.document, '#preferences-form').addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        void this.run(this.savePreferences);
      }
    );
    for (const type of ['input', 'change']) {
      required<HTMLFormElement>(this.document, '#preferences-form').addEventListener(type, () =>
        this.setSaveStatus('')
      );
    }
    required<HTMLButtonElement>(this.document, '#btn-reset-preferences').addEventListener(
      'click',
      () => void this.run(this.resetPreferences)
    );
    required<HTMLButtonElement>(this.document, '#btn-request-reset-all').addEventListener(
      'click',
      () => this.showResetConfirmation()
    );
    required<HTMLButtonElement>(this.document, '#btn-cancel-reset-all').addEventListener(
      'click',
      () => this.hideResetConfirmation()
    );
    const confirm = required<HTMLButtonElement>(this.document, '#btn-confirm-reset-all');
    confirm.addEventListener('keydown', preventRepeatedEnter);
    confirm.addEventListener('click', () => void this.run(this.resetAll));
    this.document
      .querySelector('#utility-rail-panel')
      ?.addEventListener('click', this.revealToolsTab, true);
    this.document.addEventListener('keydown', this.handleKeydown, true);
    this.document.addEventListener(SHOW_VIEWPORT_EVENT, this.showViewport);
    this.document.querySelector('#btn-inspector')?.addEventListener('click', this.showViewport);
  }

  private readonly run = (
    action: (by: UserAction) => void | Promise<void>,
    failed: (message: string) => string = WAVES_COPY.status.applicationDataFailed
  ): Promise<void> =>
    this.options.runCommand(MESSAGE_SOURCE, async (by) => {
      try {
        await action(by);
      } catch (error) {
        this.options.notify(
          by,
          failed(error instanceof Error ? error.message : String(error)),
          'error',
          MESSAGE_SOURCE
        );
      }
    });

  private openLibrary(announce = true): void {
    this.openSurface('#library-surface', '#btn-library', announce);
  }

  private openPreferences(): void {
    this.renderPreferences();
    this.openSurface('#preferences-surface', '#btn-preferences', true);
  }

  private openSurface(surfaceSelector: string, buttonSelector: string, announce: boolean): void {
    const surface = required<HTMLElement>(this.document, surfaceSelector);
    if (!surface.hidden && !announce) return;
    if (surface.hidden) this.opener = this.document.activeElement as HTMLElement | undefined;
    const library = required<HTMLElement>(this.document, '#library-surface');
    const preferences = required<HTMLElement>(this.document, '#preferences-surface');
    library.hidden = surfaceSelector !== '#library-surface';
    preferences.hidden = surfaceSelector !== '#preferences-surface';
    required<HTMLButtonElement>(this.document, '#btn-library').setAttribute(
      'aria-expanded',
      String(!library.hidden)
    );
    required<HTMLButtonElement>(this.document, '#btn-preferences').setAttribute(
      'aria-expanded',
      String(!preferences.hidden)
    );
    required<HTMLButtonElement>(this.document, buttonSelector).setAttribute(
      'aria-expanded',
      'true'
    );
    const labelId = surface.getAttribute('aria-labelledby');
    if (labelId) surface.closest('main')?.setAttribute('aria-labelledby', labelId);
    surface.focus();
    if (announce) {
      this.options.notify(
        this.options.startAction(),
        surfaceSelector === '#library-surface'
          ? WAVES_COPY.status.libraryOpened
          : WAVES_COPY.status.preferencesOpened
      );
    }
  }

  // Opening the viewport (or Tools) from Library/Preferences
  // leaves those surfaces; focus stays with the control that was used.
  private readonly showViewport = (): void => this.closeSurfaces(false);

  private readonly revealToolsTab = (event: Event): void => {
    if (!(event.target instanceof Element) || !event.target.closest('[role="tab"]')) return;
    if (
      this.document.querySelector(
        '#library-surface:not([hidden]), #preferences-surface:not([hidden])'
      )
    ) {
      this.closeSurfaces(false);
    }
  };

  private closeSurfaces(restoreFocus = true): void {
    const library = required<HTMLElement>(this.document, '#library-surface');
    const button = library.hidden ? '#btn-preferences' : '#btn-library';
    const focused = this.document.activeElement;
    library.hidden = true;
    library.closest('main')?.removeAttribute('aria-labelledby');
    required<HTMLElement>(this.document, '#preferences-surface').hidden = true;
    required<HTMLButtonElement>(this.document, '#btn-library').setAttribute(
      'aria-expanded',
      'false'
    );
    required<HTMLButtonElement>(this.document, '#btn-preferences').setAttribute(
      'aria-expanded',
      'false'
    );
    this.hideResetConfirmation();
    this.setSaveStatus('');
    if (!restoreFocus) return;
    this.opener?.focus();
    // The opener can have gone, and there is none if nothing had the focus.
    moveLostFocus(focused, this.document.querySelector<HTMLElement>(button));
  }

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.document.querySelector('#favorite-import-conflict[open]'))
      return;
    const library = required<HTMLElement>(this.document, '#library-surface');
    const preferences = required<HTMLElement>(this.document, '#preferences-surface');
    if (library.hidden && preferences.hidden) return;
    event.preventDefault();
    const confirmation = required<HTMLElement>(this.document, '#reset-all-confirmation');
    if (!confirmation.hidden) {
      // First Escape only dismisses the destructive confirmation.
      this.hideResetConfirmation();
      required<HTMLButtonElement>(this.document, '#btn-request-reset-all').focus();
      return;
    }
    this.closeSurfaces();
  };

  private renderExamples(): void {
    const list = required<HTMLElement>(this.document, '#library-example-list');
    list.replaceChildren();
    for (const example of LOCAL_DECK_EXAMPLES) {
      const row = this.document.createElement('div');
      row.className = 'library-row';
      const summary = this.document.createElement('div');
      const title = this.document.createElement('strong');
      title.textContent = example.label;
      const description = this.document.createElement('span');
      description.textContent = example.description;
      summary.append(title, description);
      const open = this.document.createElement('button');
      open.className = 'btn';
      open.type = 'button';
      open.textContent = WAVES_COPY.library.open;
      open.setAttribute('aria-label', `${WAVES_COPY.library.open} ${title.textContent}`);
      open.addEventListener('click', () => {
        const target = parseLocalExampleFavoriteTarget(example.key);
        if (target.ok) this.openFromLibrary(target.value);
      });
      row.append(summary, open);
      list.append(row);
    }
  }

  // Draws every row afresh. A focus in the list stays on the same button of the same favorite. If that is the one
  // that was removed, it goes to the favorite that takes its place, or to the one before if it was the last.
  private renderFavorites(): void {
    const list = required<HTMLElement>(this.document, '#library-favorite-list');
    const rows = [...list.children] as HTMLElement[];
    const had = this.document.activeElement;
    const place = rows.findIndex((row) => row.contains(had));
    const favoriteId = rows[place]?.dataset.favoriteId;
    const isRemove = had?.matches(REMOVE_SELECTOR);
    const summary = required<HTMLElement>(this.document, '#library-favorites-summary');
    list.replaceChildren();
    summary.textContent =
      this.favorites.length === 0
        ? WAVES_COPY.library.noFavorites
        : WAVES_COPY.library.favoriteCount(this.favorites.length);
    for (const favorite of this.favorites) {
      const row = this.document.createElement('div');
      row.className = 'library-row';
      row.dataset.favoriteId = favorite.id;
      const text = this.document.createElement('div');
      const title = this.document.createElement('strong');
      title.textContent = favorite.title;
      const target = this.document.createElement('span');
      target.textContent =
        favorite.target.kind === 'network'
          ? favorite.target.url
          : `Bundled example: ${favorite.target.exampleId}${favorite.target.fragment ?? ''}`;
      text.append(title, target);
      const actions = this.document.createElement('div');
      actions.className = 'library-row-actions';
      const open = this.document.createElement('button');
      open.className = 'btn';
      open.type = 'button';
      open.textContent = WAVES_COPY.library.open;
      open.setAttribute('aria-label', `${WAVES_COPY.library.open} ${title.textContent}`);
      open.addEventListener('click', () => this.openFromLibrary(favorite.target));
      const remove = this.document.createElement('button');
      remove.className = 'btn';
      remove.type = 'button';
      remove.dataset.action = 'remove';
      remove.textContent = WAVES_COPY.library.remove;
      remove.disabled = !this.writeAllowed;
      remove.addEventListener('keydown', preventRepeatedEnter);
      remove.addEventListener('click', () => {
        // WebKit does not focus a button that the pointer clicks.
        remove.focus();
        void this.run((by) => this.removeFavorite(by, favorite));
      });
      actions.append(open, remove);
      row.append(text, actions);
      list.append(row);
    }
    if (place < 0) return;
    const drawn = [...list.children] as HTMLElement[];
    const next =
      drawn.find((row) => row.dataset.favoriteId === favoriteId) ??
      drawn[Math.min(place, drawn.length - 1)];
    moveLostFocus(
      had,
      next?.querySelector<HTMLElement>(isRemove ? REMOVE_SELECTOR : 'button') ??
        required<HTMLButtonElement>(this.document, '#btn-add-favorite')
    );
  }

  private readonly addCurrentFavorite = async (by: UserAction): Promise<void> => {
    if (!this.state || !this.writeAllowed) throw new Error(WAVES_COPY.errors.stateReadOnly);
    if (this.importing) throw new Error(WAVES_COPY.errors.importInProgress);
    const candidate = this.options.currentTarget();
    if (!candidate) throw new Error(WAVES_COPY.errors.unsafeFavorite);
    const timestamp = this.now().toISOString();
    const created = createFavorite({
      id: this.idFactory(),
      title: candidate.title,
      target: candidate.target,
      createdAt: timestamp,
      updatedAt: timestamp
    });
    if (!created.ok) throw new Error(created.issues.map((issue) => issue.message).join(' '));
    if (findFavoriteDuplicates(this.favorites, created.favorite).length > 0) {
      this.openLibrary(false);
      this.options.notify(by, WAVES_COPY.status.favoriteExists);
      return;
    }
    this.favorites.push(created.favorite);
    await this.persistFavorites();
    this.renderFavorites();
    this.openLibrary(false);
    this.options.notify(by, WAVES_COPY.status.favoriteAdded(created.favorite.title));
  };

  private async removeFavorite(by: UserAction, favorite: Favorite): Promise<void> {
    this.favorites = this.favorites.filter((entry) => entry.id !== favorite.id);
    await this.persistFavorites();
    this.renderFavorites();
    this.options.notify(by, WAVES_COPY.status.favoriteRemoved(favorite.title));
  }

  // Opening writes no saved data, so a failure does not speak of it.
  private openFromLibrary(target: FavoriteTarget): void {
    void this.run(async (by) => {
      this.closeSurfaces();
      const opener = this.document.activeElement;
      try {
        await this.options.openTarget(by, target);
      } finally {
        // The deck can be on the other route, which hides the address or the example picker.
        moveLostFocus(opener);
      }
    }, WAVES_COPY.status.libraryOpenFailed);
  }

  private async persistFavorites(entries = this.favorites): Promise<void> {
    if (!this.state) throw new Error(WAVES_COPY.errors.stateNotLoaded);
    this.state = await this.store.update((current) => ({
      ...current,
      favorites: { entries: entries.map(toPersistedFavorite) }
    }));
  }

  private readonly requestImport = (by: UserAction): void => {
    if (!this.writeAllowed) {
      this.options.notify(by, WAVES_COPY.status.importReadOnly);
      return;
    }
    required<HTMLInputElement>(this.document, '#favorites-import-file').click();
  };

  private readonly handleImportFile = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.writeAllowed || this.importing) return;
    this.importing = true;
    void this.run(async (by) => {
      const imported = importFavoritesJson(await file.text(), this.favorites);
      if (imported.status === 'rejected') throw new Error(imported.message);
      let entries = [...this.favorites];
      const conflicts = new Map(
        imported.duplicates.map((conflict) => [
          conflict.incomingFavoriteId,
          conflict.matchingFavoriteIds
        ])
      );
      for (const incoming of imported.favorites) {
        const matchingIds = conflicts.get(incoming.id);
        if (!matchingIds) {
          entries.push(incoming);
          continue;
        }
        // Earlier decisions in this file may already have replaced one of the matches.
        const match = entries.find((entry) => matchingIds.includes(entry.id));
        if (!match) throw new Error(WAVES_COPY.errors.favoriteMissing);
        this.openLibrary(false);
        const decision = await this.resolveImportConflict(incoming, match);
        if (decision.outcome === 'cancel') {
          this.options.notify(by, WAVES_COPY.status.importCancelled);
          return;
        }
        const result = applyFavorite(entries, incoming, decision);
        if (result.status !== 'replaced' && result.status !== 'kept-both') {
          throw new Error(WAVES_COPY.errors.favoriteUnresolved);
        }
        entries = [...result.favorites];
      }
      await this.persistFavorites(entries);
      this.favorites = entries;
      this.renderFavorites();
      this.openLibrary(false);
      this.options.notify(
        by,
        WAVES_COPY.status.favoritesImported(imported.favorites.length, imported.quarantined.length)
      );
    }).finally(() => {
      this.importing = false;
    });
  };

  private async resolveImportConflict(
    incoming: Favorite,
    match: Favorite
  ): Promise<DuplicateDecision> {
    const dialog = required<HTMLDialogElement>(this.document, '#favorite-import-conflict');
    const summary = required<HTMLElement>(this.document, '#import-conflict-summary');
    summary.textContent = `Imported “${incoming.title}” has the same location as “${match.title}” (${match.id}). Replace this favorite, keep both, or cancel the import.`;
    dialog.returnValue = 'cancel';
    dialog.showModal();
    await new Promise<void>((resolve) =>
      dialog.addEventListener('close', () => resolve(), { once: true })
    );
    if (dialog.returnValue === 'replace') return { outcome: 'replace', favoriteId: match.id };
    return { outcome: dialog.returnValue === 'keep' ? 'keep-both' : 'cancel' };
  }

  private readonly exportFavorites = (by: UserAction): void => {
    this.download('waves-favorites.json', exportFavoritesJson(this.favorites));
    this.options.notify(by, WAVES_COPY.status.favoritesExported(this.favorites.length));
  };

  private renderPreferences(): void {
    if (!this.state) return;
    const settings = this.state.settings;
    required<HTMLSelectElement>(this.document, '#preference-default-mode').value =
      settings.defaultRunMode;
    required<HTMLSelectElement>(this.document, '#preference-start-behavior').value =
      settings.startBehavior;
    required<HTMLSelectElement>(this.document, '#preference-display-scale').value = String(
      settings.displayScalePercent
    );
    required<HTMLSelectElement>(this.document, '#preference-theme').value = settings.theme;
    required<HTMLInputElement>(this.document, '#preference-high-contrast').checked =
      settings.highContrast;
    required<HTMLInputElement>(this.document, '#preference-reduced-motion').checked =
      settings.reducedMotion;
    required<HTMLInputElement>(this.document, '#preference-safe-restore').checked =
      settings.safeSessionRestore;
    required<HTMLInputElement>(this.document, '#preference-developer-mode').checked =
      settings.developerMode;
    required<HTMLInputElement>(this.document, '#preference-retention').value = String(
      settings.timelineRetention
    );
  }

  private readPreferences(): ApplicationSettingsV1 {
    const retention = Number.parseInt(
      required<HTMLInputElement>(this.document, '#preference-retention').value,
      10
    );
    return {
      displayScalePercent: Number.parseInt(
        required<HTMLSelectElement>(this.document, '#preference-display-scale').value,
        10
      ),
      theme: required<HTMLSelectElement>(this.document, '#preference-theme')
        .value as ApplicationSettingsV1['theme'],
      highContrast: required<HTMLInputElement>(this.document, '#preference-high-contrast').checked,
      reducedMotion: required<HTMLInputElement>(this.document, '#preference-reduced-motion')
        .checked,
      defaultRunMode: required<HTMLSelectElement>(this.document, '#preference-default-mode')
        .value as ApplicationSettingsV1['defaultRunMode'],
      startBehavior: required<HTMLSelectElement>(this.document, '#preference-start-behavior')
        .value as ApplicationSettingsV1['startBehavior'],
      developerMode: required<HTMLInputElement>(this.document, '#preference-developer-mode')
        .checked,
      timelineRetention: Math.min(2000, Math.max(25, Number.isFinite(retention) ? retention : 200)),
      safeSessionRestore: required<HTMLInputElement>(this.document, '#preference-safe-restore')
        .checked
    };
  }

  private readonly savePreferences = async (): Promise<void> => {
    if (!this.state || !this.writeAllowed) throw new Error(WAVES_COPY.errors.stateReadOnly);
    const settings = this.readPreferences();
    this.state = await this.store.update((current) => ({ ...current, settings }));
    this.renderPreferences();
    this.applyPresentationPreferences();
    this.options.announce(WAVES_COPY.status.preferencesSaved);
    this.setSaveStatus(WAVES_COPY.status.preferencesSaved);
  };

  private readonly resetPreferences = async (by: UserAction): Promise<void> => {
    if (!this.writeAllowed) throw new Error(WAVES_COPY.errors.stateReadOnly);
    this.state = await this.store.clear('settings');
    this.renderPreferences();
    this.applyPresentationPreferences();
    this.options.notify(by, WAVES_COPY.status.preferencesReset);
  };

  // Visible confirmation next to Save. The strip does not repeat it.
  private setSaveStatus(message: string): void {
    required<HTMLElement>(this.document, '#preferences-save-status').textContent = message;
  }

  private showResetConfirmation(): void {
    const confirmation = required<HTMLElement>(this.document, '#reset-all-confirmation');
    confirmation.hidden = false;
    required<HTMLButtonElement>(this.document, '#btn-confirm-reset-all').focus();
  }

  private hideResetConfirmation(): void {
    const confirmation = required<HTMLElement>(this.document, '#reset-all-confirmation');
    if (confirmation.contains(this.document.activeElement)) {
      required<HTMLSelectElement>(this.document, '#preference-default-mode').focus();
    }
    confirmation.hidden = true;
  }

  // Starts from nothing, so it works on saved data that Waves could not read or that a newer Waves wrote. It is
  // the one way to save anything again then.
  private readonly resetAll = async (by: UserAction): Promise<void> => {
    this.state = await this.store.reset();
    this.writeAllowed = true;
    this.syncMutationAvailability();
    this.favorites = [];
    this.renderFavorites();
    this.renderPreferences();
    this.applyPresentationPreferences();
    this.hideResetConfirmation();
    this.options.notify(by, WAVES_COPY.status.allDataReset);
  };

  private applyPresentationPreferences(): void {
    if (!this.state) return;
    const settings = this.state.settings;
    this.options.onTimelineRetentionChange?.(settings.timelineRetention);
    const accessibility = {
      theme: settings.theme,
      highContrast: settings.highContrast,
      reducedMotion: settings.reducedMotion
    };
    applyHostAccessibility(this.document.documentElement, accessibility);
    this.options.onAccessibilityChange?.(accessibility);
    const scale = this.document.querySelector<HTMLSelectElement>('#handset-scale-select');
    if (scale) {
      const multiplier = settings.displayScalePercent / 100;
      scale.value = String(isHandsetScaleStep(multiplier) ? multiplier : DEFAULT_HANDSET_SCALE);
      scale.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Reset All is left out, because it is always there.
  private syncMutationAvailability(): void {
    for (const selector of [
      '#btn-add-favorite',
      '#btn-import-favorites',
      '#btn-save-preferences',
      '#btn-reset-preferences'
    ]) {
      required<HTMLButtonElement>(this.document, selector).disabled = !this.writeAllowed;
    }
  }
}
