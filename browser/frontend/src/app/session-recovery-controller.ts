import type {
  ApplicationStateLoadStatus,
  ApplicationStateV1,
  SafeSessionV1
} from '../../../contracts/application-state';
import { getApplicationStateStore, type ApplicationStateStore } from './application-state-store';
import { moveLostFocus } from './host-view';
import type { StripCause, StripLevel, UserAction } from './strip/strip-state';
import { WAVES_COPY } from './waves-copy';

export const RECOVERY_OFFER_DEADLINE_MS = 2_000;

type RecoveryReason = 'crash' | 'launch';
type LatestCommit = { kind: 'safe'; session: SafeSessionV1 } | { kind: 'unsafe' };

interface RecoveryCandidate {
  reason: RecoveryReason;
  session: SafeSessionV1;
}

export interface SessionRecoveryControllerOptions {
  store?: ApplicationStateStore;
  document?: Document;
  shellAppearedAt: number;
  now?: () => number;
  restoreSession: (cause: StripCause, session: SafeSessionV1) => Promise<void>;
  notify: (cause: StripCause, message: string, level?: StripLevel, source?: string) => void;
  // For messages that are already on screen: tells screen readers only.
  announce: (message: string) => void;
  // Takes back the last failure, and draws that when the command ends.
  runCommand: (source: string, run: (by: UserAction) => Promise<void>) => Promise<void>;
}

const MESSAGE_SOURCE = 'recovery';

const required = <T extends Element>(document: Document, selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing session recovery element: ${selector}`);
  return element;
};

const persistedKey = (commit: LatestCommit): string =>
  JSON.stringify(
    commit.kind === 'safe'
      ? { recoveryPending: true, session: commit.session }
      : { recoveryPending: false }
  );

const loadStatusNeedsNotice = (status: ApplicationStateLoadStatus): boolean =>
  status === 'defaulted-corrupt' || status === 'defaulted-read-failed';

export class SessionRecoveryController {
  private readonly store: ApplicationStateStore;
  private readonly document: Document;
  private readonly now: () => number;
  private readonly panel: HTMLElement;
  private readonly message: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly restoreButton: HTMLButtonElement;
  private readonly dismissButton: HTMLButtonElement;
  private candidate: RecoveryCandidate | undefined;
  private latestCommit: LatestCommit | undefined;
  private lastPersistedKey: string | undefined;
  private persistence: Promise<void> = Promise.resolve();
  private prepared = false;
  private disposed = false;

  constructor(private readonly options: SessionRecoveryControllerOptions) {
    this.store = options.store ?? getApplicationStateStore();
    this.document = options.document ?? document;
    this.now = options.now ?? (() => performance.now());
    this.panel = required(this.document, '#session-recovery');
    this.message = required(this.document, '#session-recovery-message');
    this.actions = required(this.document, '#session-recovery-actions');
    this.restoreButton = required(this.document, '#btn-session-recovery-restore');
    this.dismissButton = required(this.document, '#btn-session-recovery-dismiss');
    this.restoreButton.addEventListener('click', this.handleRestore);
    this.dismissButton.addEventListener('click', this.handleDismiss);
  }

  async prepare(): Promise<void> {
    const loaded = await this.store.load();
    if (this.disposed) return;
    this.prepared = true;
    const storedSession = loaded.state.safeSession.session;
    if (storedSession) {
      this.lastPersistedKey = JSON.stringify(loaded.state.safeSession);
    }

    if (loadStatusNeedsNotice(loaded.status)) {
      this.options.notify('event', WAVES_COPY.recovery.stateReset, 'notice');
    } else if (loaded.status === 'defaulted-future-version') {
      this.options.notify('event', WAVES_COPY.recovery.futureState, 'notice');
    }

    const reason: RecoveryReason | undefined = loaded.state.safeSession.recoveryPending
      ? 'crash'
      : shouldRestoreOnOrdinaryLaunch(loaded.state)
        ? 'launch'
        : undefined;
    if (reason && storedSession) {
      this.candidate = { reason, session: storedSession };
      this.showCandidate(this.candidate);
      return;
    }
    await this.persistLatest();
  }

  async activate(): Promise<void> {
    if (this.candidate?.session.kind === 'local-example') {
      await this.restoreCandidate('event');
    }
  }

  commitSafeSession(session: SafeSessionV1): Promise<void> {
    this.latestCommit = { kind: 'safe', session };
    return this.candidate || !this.prepared ? Promise.resolve() : this.persistLatest();
  }

  commitUnsafeSession(): Promise<void> {
    this.latestCommit = { kind: 'unsafe' };
    return this.candidate || !this.prepared ? Promise.resolve() : this.persistLatest();
  }

  settled(): Promise<void> {
    return this.persistence;
  }

  dispose(): void {
    this.disposed = true;
    this.restoreButton.removeEventListener('click', this.handleRestore);
    this.dismissButton.removeEventListener('click', this.handleDismiss);
  }

  private showCandidate(candidate: RecoveryCandidate): void {
    const local = candidate.session.kind === 'local-example';
    this.panel.hidden = false;
    this.panel.dataset.recoveryState = local ? 'restoring' : 'offered';
    this.panel.dataset.recoveryReason = candidate.reason;
    this.panel.dataset.offerWithinDeadline = String(
      this.now() - this.options.shellAppearedAt <= RECOVERY_OFFER_DEADLINE_MS
    );
    this.actions.hidden = local;
    this.message.textContent =
      candidate.reason === 'crash'
        ? local
          ? WAVES_COPY.recovery.crashLocal
          : WAVES_COPY.recovery.crashNetwork
        : local
          ? WAVES_COPY.recovery.launchLocal
          : WAVES_COPY.recovery.launchNetwork;
    this.options.announce(this.message.textContent);
  }

  private readonly handleRestore = (): void => {
    void this.options.runCommand(MESSAGE_SOURCE, (by) => this.restoreCandidate(by));
  };

  private readonly handleDismiss = (): void => {
    void this.options.runCommand(MESSAGE_SOURCE, (by) => this.dismissCandidate(by));
  };

  // A bundled deck is restored at start-up without asking, which is an event. Restore is the user's answer to
  // the offer of a network one.
  private async restoreCandidate(cause: StripCause): Promise<void> {
    const candidate = this.candidate;
    if (!candidate || this.disposed) return;
    this.panel.dataset.recoveryState = 'restoring';
    this.restoreButton.disabled = true;
    this.dismissButton.disabled = true;
    const returnFocus = cause === 'event' ? undefined : moveLostFocus(this.restoreButton);
    try {
      this.latestCommit = undefined;
      await this.options.restoreSession(cause, candidate.session);
      this.latestCommit ??= { kind: 'safe', session: candidate.session };
      this.candidate = undefined;
      await this.persistLatest();
      this.hide();
      this.options.notify(cause, WAVES_COPY.recovery.restored, 'routine', MESSAGE_SOURCE);
    } catch {
      if (cause === 'event') {
        this.candidate = undefined;
        await this.persistLatest();
        this.hide();
      } else {
        this.panel.dataset.recoveryState = 'offered';
        this.restoreButton.disabled = false;
        this.dismissButton.disabled = false;
        returnFocus?.();
      }
      this.options.notify(cause, WAVES_COPY.recovery.failed, 'error', MESSAGE_SOURCE);
    }
  }

  private async dismissCandidate(by: UserAction): Promise<void> {
    if (!this.candidate || this.disposed) return;
    this.candidate = undefined;
    await this.persistLatest();
    this.hide();
    moveLostFocus(this.dismissButton);
    this.options.notify(by, WAVES_COPY.recovery.dismissed, 'routine', MESSAGE_SOURCE);
  }

  private hide(): void {
    this.panel.hidden = true;
    this.panel.dataset.recoveryState = 'idle';
    this.actions.hidden = false;
    this.restoreButton.disabled = false;
    this.dismissButton.disabled = false;
  }

  private persistLatest(): Promise<void> {
    const commit = this.latestCommit;
    if (!commit || this.disposed) return this.persistence;
    const key = persistedKey(commit);
    if (key === this.lastPersistedKey) return this.persistence;
    this.persistence = this.persistence.then(async () => {
      if (this.disposed || key === this.lastPersistedKey) return;
      try {
        const saved = await this.store.update((current) => ({
          ...current,
          safeSession:
            commit.kind === 'safe'
              ? { recoveryPending: true, session: commit.session }
              : { recoveryPending: false }
        }));
        this.lastPersistedKey = JSON.stringify(saved.safeSession);
        if (commit.kind === 'safe' && !saved.safeSession.session) {
          this.latestCommit = { kind: 'unsafe' };
        }
      } catch {
        // A failed atomic write leaves the previous committed artifact intact. Browsing continues.
      }
    });
    return this.persistence;
  }
}

const shouldRestoreOnOrdinaryLaunch = (state: ApplicationStateV1): boolean =>
  state.settings.safeSessionRestore && state.settings.startBehavior === 'safe-session';
