import type { EngineRuntimeSnapshot } from '../../../../contracts/engine';
import type { HostSessionState } from '../../../../contracts/transport';

export type BootPhase = 'booting' | 'shell-ready' | 'engine-ready' | 'deck-ready';
export type NavigationStatus = HostSessionState['navigationStatus'];

export type StripLevel = 'routine' | 'notice' | 'error';
export type StripNavigation = 'none' | 'loading' | 'loaded' | 'stopped' | 'failed';
export type StripWord = 'starting' | 'ready' | 'loading' | 'loaded' | 'stopped' | 'failed';

// One thing that the user did: a key, a click, a menu command. Each gets the next number.
export type UserAction = number;
// What led to a message. An answer carries the number of the action that it answers. A message that came of
// nothing the user did, such as a timer's or a background check's, is an event.
export type StripCause = UserAction | 'event';

export interface StripMessage {
  text: string;
  level: StripLevel;
  // What the message is about, so that whoever posted it can take it back.
  source?: string;
  cause: StripCause;
}
export interface StripState {
  bootPhase: BootPhase;
  navigation: StripNavigation;
  message: StripMessage | null;
  // The number that the last action got, and the highest number that a message has come with. An action that says
  // nothing is never answered.
  latestAction: UserAction;
  lastAnswered: UserAction;
}
export interface StripView {
  word: StripWord;
  text: string;
  level: StripLevel;
}

const RANK: Record<StripLevel, number> = { routine: 0, notice: 1, error: 2 };

// The answer to what the user did is shown, whatever stood, until something that they did later has been answered.
// Any other message gives way to a more important one: an event, a result that a later answer has overtaken, and
// the second thing that one action says, so that "Opened" does not hide the alert that the deck raised.
export const postStripMessage = (
  { message: current, lastAnswered }: Pick<StripState, 'message' | 'lastAnswered'>,
  next: StripMessage
): Pick<StripState, 'message' | 'lastAnswered'> => {
  const answered = next.cause !== 'event' && next.cause >= lastAnswered ? next.cause : null;
  const isNewAnswer = answered !== null && current?.cause !== answered;
  const isShown = !current || isNewAnswer || RANK[next.level] >= RANK[current.level];
  return { message: isShown ? next : current, lastAnswered: answered ?? lastAnswered };
};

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

const stripWord = (bootPhase: BootPhase, navigation: StripNavigation): StripWord => {
  const engineReady = bootPhase === 'engine-ready' || bootPhase === 'deck-ready';
  // Nothing can load before the engine is ready, so a failure by then is start-up's own.
  if (!engineReady) return navigation === 'failed' ? 'failed' : 'starting';
  return navigation === 'none' ? 'ready' : navigation;
};
export const stripView = ({
  bootPhase,
  navigation,
  message
}: Pick<StripState, 'bootPhase' | 'navigation' | 'message'>): StripView => ({
  word: stripWord(bootPhase, navigation),
  text: message?.text ?? '',
  level: message?.level ?? 'routine'
});

// The source of every message about a refused field, whichever key, click, or softkey was refused.
export const FIELD_REJECTION = 'field-rejection';

// The engine returns this text, without a frame, when it refuses an empty value. Engine lane item 5 in
// docs/waves/BENCH_DELIVERY_PLAN.md gives that refusal a failure code. Remove this match when it lands.
export const isFieldRejection = (message: string): boolean =>
  /^Input '.*' rejected: /.test(message);

// A runtime failure belongs to the command that raised it. A timer raises one that no command can answer.
export const runtimeFailureSource = (
  code: string | undefined,
  command = 'runtime-failure'
): string => (code === 'WML_INPUT_FORMAT_REJECTED' ? FIELD_REJECTION : command);

type FocusedField = Pick<
  EngineRuntimeSnapshot,
  'focusedLinkIndex' | 'focusedInputEditName' | 'focusedInputEditValue'
>;
type FrameFacts = FocusedField & Pick<EngineRuntimeSnapshot, 'activeCardId' | 'baseUrl'>;

// Whether the user edited the refused field, cancelled the edit, or moved off it between two frames. A
// refusal of an empty value sends no frame, and it can open the field: a later frame then shows it open
// and still empty. That corrects nothing.
export const fieldEditedOrLeft = (previous: FocusedField, next: FocusedField): boolean =>
  previous.focusedLinkIndex !== next.focusedLinkIndex ||
  (previous.focusedInputEditValue ?? '') !== (next.focusedInputEditValue ?? '') ||
  (!!previous.focusedInputEditName && !next.focusedInputEditName);

// What is left of the message when a frame arrives. Another card clears any message, and a field that was
// edited or left clears its refusal. That the engine has stopped reporting a failure clears nothing: it
// reports one only until its next call, so any key, click, or scroll ends the report.
export const messageAfterFrame = (
  current: StripMessage | null,
  previous: FrameFacts | null,
  next: FrameFacts
): StripMessage | null => {
  if (!previous) return current;
  if (previous.activeCardId !== next.activeCardId || previous.baseUrl !== next.baseUrl) return null;
  return fieldEditedOrLeft(previous, next) ? clearStripMessage(current, FIELD_REJECTION) : current;
};
