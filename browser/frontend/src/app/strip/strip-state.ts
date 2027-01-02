import type { EngineRuntimeSnapshot } from '../../../../contracts/engine';
import type { HostSessionState } from '../../../../contracts/transport';

export type BootPhase = 'booting' | 'shell-ready' | 'engine-ready' | 'deck-ready';
export type NavigationStatus = HostSessionState['navigationStatus'];

export type StripLevel = 'routine' | 'notice' | 'error';
export type StripNavigation = 'none' | 'loading' | 'loaded' | 'stopped' | 'failed';
export type StripWord = 'starting' | 'ready' | 'loading' | 'loaded' | 'stopped' | 'failed';

export interface StripMessage {
  text: string;
  level: StripLevel;
  // What the message is about, so that whoever posted it can take it back.
  source?: string;
}
export interface StripState {
  bootPhase: BootPhase;
  navigation: StripNavigation;
  message: StripMessage | null;
}
export interface StripView {
  word: StripWord;
  text: string;
  level: StripLevel;
}

const RANK: Record<StripLevel, number> = { routine: 0, notice: 1, error: 2 };

export const postStripMessage = (current: StripMessage | null, next: StripMessage): StripMessage =>
  current && RANK[next.level] < RANK[current.level] ? current : next;

// Without a source, clears any message.
export const clearStripMessage = (
  current: StripMessage | null,
  source?: string
): StripMessage | null => (source === undefined || current?.source === source ? null : current);

export const nextStripNavigation = (
  current: StripNavigation,
  previous: NavigationStatus,
  next: NavigationStatus
): StripNavigation => {
  if (next === 'loading') return 'loading';
  // Stopping puts the last deck's status back. That is not a load that finished.
  if (current === 'stopped') return 'stopped';
  if (next === 'idle') return previous === 'loading' ? 'stopped' : 'none';
  return next === 'error' ? 'failed' : 'loaded';
};

export const stripView = ({ bootPhase, navigation, message }: StripState): StripView => {
  const engineReady = bootPhase === 'engine-ready' || bootPhase === 'deck-ready';
  return {
    word: !engineReady ? 'starting' : navigation === 'none' ? 'ready' : navigation,
    text: message?.text ?? '',
    level: message?.level ?? 'routine'
  };
};

// The source of every message about a refused field, whichever key, click, or softkey was refused. It
// stands until the field is edited or left (fieldEditedOrLeft).
export const FIELD_REJECTION = 'field-rejection';

// The engine returns this text, without a frame, when it refuses an empty value, which has no failure
// code yet (BENCH_DELIVERY_PLAN.md, engine item 5).
export const isFieldRejection = (message: string): boolean =>
  /^Input '.*' rejected: /.test(message);

type FocusedField = Pick<
  EngineRuntimeSnapshot,
  'focusedLinkIndex' | 'focusedInputEditName' | 'focusedInputEditValue'
>;

// A refused character has a failure code and leaves its field open. The engine keeps a code for one call
// only, so the next key, click, or scroll drops it, even if the field is still refused.
export const runtimeFailureSource = (
  snapshot: Pick<EngineRuntimeSnapshot, 'lastRuntimeFailureCode' | 'focusedInputEditName'>
): string =>
  snapshot.lastRuntimeFailureCode === 'WML_INPUT_FORMAT_REJECTED' && snapshot.focusedInputEditName
    ? FIELD_REJECTION
    : 'runtime-failure';

// Whether the user edited the refused field, cancelled the edit, or moved off it between two frames. A
// refusal of an empty value sends no frame, and it can open the field: a later frame then shows it open
// and still empty. That corrects nothing.
export const fieldEditedOrLeft = (previous: FocusedField, next: FocusedField): boolean =>
  previous.focusedLinkIndex !== next.focusedLinkIndex ||
  (previous.focusedInputEditValue ?? '') !== (next.focusedInputEditValue ?? '') ||
  (!!previous.focusedInputEditName && !next.focusedInputEditName);
