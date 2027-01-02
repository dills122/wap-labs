import { describe, expect, it } from 'vitest';
import {
  clearStripMessage,
  FIELD_REJECTION,
  fieldEditedOrLeft,
  isFieldRejection,
  messageAfterFrame,
  nextStripNavigation,
  postStripMessage,
  runtimeFailureSource,
  stripView,
  type BootPhase,
  type NavigationStatus,
  type StripLevel,
  type StripMessage,
  type StripState
} from './strip-state';

describe('strip rules', () => {
  it.each([
    ['routine', 'routine', 'next'],
    ['routine', 'notice', 'next'],
    ['routine', 'error', 'next'],
    ['notice', 'routine', 'current'],
    ['notice', 'notice', 'next'],
    ['notice', 'error', 'next'],
    ['error', 'routine', 'current'],
    ['error', 'notice', 'current'],
    ['error', 'error', 'next']
  ] as const)('%s then %s shows the %s message', (first, second, shown) => {
    const result = postStripMessage(
      { text: 'current', level: first },
      { text: 'next', level: second }
    );
    expect(result.text).toBe(shown);
  });
  it('clears by source only when the source matches', () => {
    const message = { text: 'Error: x', level: 'error', source: 'export-timeline' } as const;
    expect(clearStripMessage(message, 'snapshot')).toBe(message);
    expect(clearStripMessage(message, 'export-timeline')).toBeNull();
    expect(clearStripMessage(message)).toBeNull();
  });
  it.each([
    ['none', 'idle', 'loading', 'loading'],
    ['loading', 'loading', 'loaded', 'loaded'],
    ['loading', 'loading', 'error', 'failed'],
    ['loading', 'loading', 'idle', 'stopped'],
    ['stopped', 'loaded', 'loaded', 'stopped'],
    ['failed', 'error', 'loaded', 'loaded'],
    ['none', 'idle', 'idle', 'none'],
    // Dismiss, when nothing had loaded before the failure.
    ['failed', 'error', 'idle', 'none'],
    // Dismiss or a route switch after a stop puts the last deck's status back.
    ['stopped', 'idle', 'loaded', 'stopped'],
    ['stopped', 'idle', 'loading', 'loading']
  ] as const)('%s, %s to %s becomes %s', (current, previous, next, expected) => {
    expect(nextStripNavigation(current, previous, next)).toBe(expected);
  });
  it.each([
    ['booting', 'none', 'starting'],
    ['shell-ready', 'none', 'starting'],
    ['engine-ready', 'none', 'ready'],
    ['engine-ready', 'loading', 'loading'],
    ['deck-ready', 'stopped', 'stopped'],
    ['shell-ready', 'loading', 'starting'],
    ['booting', 'failed', 'failed'],
    ['shell-ready', 'failed', 'failed']
  ] as const)('boot %s with navigation %s reads %s', (bootPhase, navigation, word) => {
    expect(stripView({ bootPhase, navigation, message: null })).toEqual({
      word,
      text: '',
      level: 'routine'
    });
  });

  it.each([
    ["Input 'username' rejected: empty value is not allowed", true],
    ["Input 'Pin' rejected: value does not conform to format mask", true],
    ['Unable to save timeline.', false],
    ["The gateway said: Input 'x' rejected: y", false]
  ])('tells whether %j is the engine refusing a field', (message, refused) => {
    expect(isFieldRejection(message)).toBe(refused);
  });
  it.each([
    ['WML_INPUT_FORMAT_REJECTED', 'down', 'field-rejection'],
    ['WML_TASK_FAILED', 'activate', 'activate'],
    ['WML_CONTEXT_RESET', 'back', 'back'],
    ['WML_CONTEXT_RESET', undefined, 'runtime-failure']
  ])('a failure %s raised by %s comes from %s', (code, command, source) => {
    expect(runtimeFailureSource(code, command)).toBe(source);
  });
  const open = (focusedInputEditValue: string) => ({
    focusedLinkIndex: 0,
    focusedInputEditName: 'username',
    focusedInputEditValue
  });
  const closed = { focusedLinkIndex: 0 };
  it.each([
    ['typing in it corrects it', open(''), open('b'), true],
    ['typing in a field that was closed corrects it', closed, open('b'), true],
    ['Escape corrects it', open(''), closed, true],
    ['an accepted move corrects it', open('bob'), { focusedLinkIndex: 1 }, true],
    ['an accepted move off a closed field corrects it', closed, { focusedLinkIndex: 1 }, true],
    ['a frame with no change corrects nothing', open(''), open(''), false],
    ['showing the field that the refusal opened corrects nothing', closed, open(''), false],
    ['a frame while the field stays closed corrects nothing', closed, closed, false]
  ])('refused field: %s', (_name, previous, next, corrected) => {
    expect(fieldEditedOrLeft(previous, next)).toBe(corrected);
  });
});

// Runs every sequence of up to `length` operations through the rules, and returns how many there were.
// Shorter sequences come first and only the last step is checked, so the first failure is a shortest one.
const explore = <World, Operation>(
  length: number,
  operations: readonly Operation[],
  start: World,
  apply: (world: World, operation: Operation, text: string) => World,
  brokenFact: (before: World, operation: Operation, text: string, after: World) => string | null
): number => {
  let sequences = 0;
  const path: Operation[] = [];
  const visit = (world: World, remaining: number): void => {
    for (const operation of operations) {
      path.push(operation);
      const text = `message ${path.length}`;
      const after = apply(world, operation, text);
      if (remaining > 1) {
        visit(after, remaining - 1);
      } else {
        sequences += 1;
        const fact = brokenFact(world, operation, text, after);
        if (fact) {
          const steps = path.map((step) => JSON.stringify(step)).join(', ');
          throw new Error(`broken after ${path.length} steps: ${fact}\n  ${steps}`);
        }
      }
      path.pop();
    }
  };
  for (let steps = 1; steps <= length; steps += 1) visit(start, steps);
  return sequences;
};
const countOf = (operations: readonly unknown[], length: number): number =>
  Array.from({ length }, (_, n) => operations.length ** (n + 1)).reduce((sum, n) => sum + n, 0);
const LENGTH = 5;
const RANK = { routine: 0, notice: 1, error: 2 };

// The facts below are checked after each step. They are written from the design, not from the code: the
// test keeps its own record of what was posted, what was cleared, and whether a load has started since
// the last stop.
describe('strip state machine', () => {
  type Operation =
    | { post: StripLevel; source?: string }
    | { clear: string | null }
    | { navigation: NavigationStatus }
    | { boot: BootPhase };
  const WORDS = ['starting', 'ready', 'loading', 'loaded', 'stopped', 'failed'];
  const OPERATIONS: readonly Operation[] = [
    ...(['routine', 'notice', 'error'] as const).flatMap((post): Operation[] => [
      { post },
      { post, source: 'a' }
    ]),
    { clear: null },
    { clear: 'a' },
    { clear: 'b' },
    ...(['idle', 'loading', 'loaded', 'error'] as const).map((navigation) => ({ navigation })),
    ...(['booting', 'shell-ready', 'engine-ready', 'deck-ready'] as const).map((boot) => ({ boot }))
  ];
  interface World {
    state: StripState;
    status: NavigationStatus;
    // Posted and not cleared since, whether or not the strip showed them.
    live: readonly StripMessage[];
    stopped: boolean;
  }
  const start: World = {
    state: { bootPhase: 'booting', navigation: 'none', message: null },
    status: 'idle',
    live: [],
    stopped: false
  };

  const apply = (world: World, operation: Operation, text: string): World => {
    const { state, status, live } = world;
    if ('post' in operation) {
      const next = { text, level: operation.post, source: operation.source };
      const message = postStripMessage(state.message, next);
      return { ...world, state: { ...state, message }, live: [...live, next] };
    }
    if ('clear' in operation) {
      const { clear } = operation;
      return {
        ...world,
        state: { ...state, message: clearStripMessage(state.message, clear ?? undefined) },
        live: clear === null ? [] : live.filter((message) => message.source !== clear)
      };
    }
    if ('navigation' in operation) {
      const next = operation.navigation;
      const stops = next === 'idle' && status === 'loading';
      return {
        ...world,
        state: { ...state, navigation: nextStripNavigation(state.navigation, status, next) },
        status: next,
        stopped: next !== 'loading' && (world.stopped || stops)
      };
    }
    return { ...world, state: { ...state, bootPhase: operation.boot } };
  };

  const same = (a: World, b: World): boolean =>
    a.status === b.status &&
    a.state.bootPhase === b.state.bootPhase &&
    a.state.navigation === b.state.navigation &&
    a.state.message?.text === b.state.message?.text &&
    a.state.message?.level === b.state.message?.level &&
    a.state.message?.source === b.state.message?.source;

  const brokenFact = (
    before: World,
    operation: Operation,
    text: string,
    after: World
  ): string | null => {
    const shown = before.state.message;
    const { message, navigation, bootPhase } = after.state;
    const view = stripView(after.state);
    const booting = bootPhase === 'booting' || bootPhase === 'shell-ready';
    if (message && !after.live.some((posted) => posted.text === message.text)) {
      return 'the shown message was posted and not cleared';
    }
    if (!WORDS.includes(view.word)) return 'the word is one of six';
    if (view.word !== stripView({ ...after.state, message: null }).word) {
      return 'the word does not depend on the message';
    }
    if (view.text !== (message?.text ?? '') || view.level !== (message?.level ?? 'routine')) {
      return 'the view says what the message says';
    }
    if (booting && view.word !== (navigation === 'failed' ? 'failed' : 'starting')) {
      return 'the word is Starting until the engine is ready, or Failed if start-up failed';
    }
    if (!booting && view.word === 'starting')
      return 'the word is not Starting once the engine is ready';
    if (after.stopped && navigation !== 'stopped') {
      return 'a stopped load reads as stopped until another load starts';
    }
    if (navigation === 'stopped' && !after.stopped) return 'Stopped needs a stop';
    if ((after.status === 'loading') !== (navigation === 'loading')) {
      return 'the strip is loading exactly while a load is in flight';
    }
    if (navigation === 'failed' && after.status !== 'error') return 'Failed needs a failure';
    if (navigation === 'loaded' && after.status !== 'loaded') return 'Loaded needs a loaded deck';
    if ('post' in operation) {
      if (!message) return 'a post leaves a message';
      if (shown && RANK[message.level] < RANK[shown.level]) return 'a post never lowers the level';
      const outranked = shown !== null && RANK[operation.post] < RANK[shown.level];
      if (!outranked && message.text !== text) return 'the same or a higher level always shows';
      if (outranked && message !== shown) return 'a lower level changes nothing';
    } else if ('clear' in operation) {
      if (operation.clear === null && message) return 'a clear with no source leaves no message';
      if (operation.clear !== null && shown?.source === operation.clear && message) {
        return 'a clear with the matching source leaves no message';
      }
      if (operation.clear !== null && shown?.source !== operation.clear && message !== shown) {
        return 'a clear with another source changes nothing';
      }
    } else if (message !== shown) {
      return 'only a post or a clear changes the message';
    }
    return same(after, apply(before, operation, text)) ? null : 'a step has one outcome';
  };

  it(`keeps its promises through every sequence of up to ${LENGTH} operations`, () => {
    const seen = new Set<string>();
    const sequences = explore(
      LENGTH,
      OPERATIONS,
      start,
      apply,
      (before, operation, text, after) => {
        const { word, level } = stripView(after.state);
        seen.add(word).add(level);
        return brokenFact(before, operation, text, after);
      }
    );
    expect(sequences).toBe(countOf(OPERATIONS, LENGTH));
    // The facts would hold for a strip that never changed. Every word and level was reached.
    expect([...seen].sort()).toEqual([...WORDS, 'error', 'notice', 'routine'].sort());
  });
});

// The design gives an error four ways to leave, and no others: a navigation, a message of the same or a
// higher level, the command that left it running again, and, for a refused field, a change to the field.
// A failed command here is a runtime failure, which the engine reports in one frame only.
describe('messages and engine frames', () => {
  type Operation =
    | { post: StripLevel; source?: string }
    | { clear: null }
    | { run: 'activate' | 'down'; fails: boolean }
    // `nothing` is a key, a click or a scroll that the user notices nothing of.
    | { frame: 'nothing' | 'edit' | 'move' | 'card' };
  const OPERATIONS: readonly Operation[] = [
    { post: 'routine' },
    { post: 'notice', source: 'script' },
    { post: 'error' },
    { post: 'error', source: 'runtime-failure' },
    { post: 'error', source: FIELD_REJECTION },
    { run: 'activate', fails: true },
    { run: 'activate', fails: false },
    { run: 'down', fails: false },
    { clear: null },
    { frame: 'nothing' },
    { frame: 'edit' },
    { frame: 'move' },
    { frame: 'card' }
  ];
  const first = {
    activeCardId: 'card 0',
    baseUrl: 'http://a.test/',
    focusedLinkIndex: 0,
    focusedInputEditName: 'name' as string | undefined,
    focusedInputEditValue: '' as string | undefined,
    lastRuntimeFailureCode: undefined as string | undefined
  };
  interface World {
    message: StripMessage | null;
    frame: typeof first;
    // Which command left each failure, by the failure's text.
    leftBy: Readonly<Record<string, string>>;
  }

  const apply = (world: World, operation: Operation, text: string): World => {
    const { message, frame, leftBy } = world;
    if ('post' in operation) {
      const { post, source } = operation;
      const lastRuntimeFailureCode = source === 'runtime-failure' ? 'WML_CONTEXT_RESET' : undefined;
      return {
        ...world,
        message: postStripMessage(message, { text, level: post, source }),
        frame: { ...frame, lastRuntimeFailureCode }
      };
    }
    if ('clear' in operation) return { ...world, message: clearStripMessage(message) };
    if ('run' in operation) {
      const { run, fails } = operation;
      const lastRuntimeFailureCode = fails ? 'WML_TASK_FAILED' : undefined;
      const after = { ...frame, lastRuntimeFailureCode };
      const left = messageAfterFrame(clearStripMessage(message, run), frame, after);
      const source = runtimeFailureSource(lastRuntimeFailureCode, run);
      const failure = { text, level: 'error', source } as const;
      return {
        message: fails ? postStripMessage(left, failure) : left,
        frame: after,
        leftBy: fails ? { ...leftBy, [text]: run } : leftBy
      };
    }
    const next = { ...frame, lastRuntimeFailureCode: undefined };
    if (operation.frame === 'edit') {
      next.focusedInputEditName = 'name';
      next.focusedInputEditValue = `${frame.focusedInputEditValue ?? ''}x`;
    } else if (operation.frame !== 'nothing') {
      next.focusedInputEditName = undefined;
      next.focusedInputEditValue = undefined;
      if (operation.frame === 'move') next.focusedLinkIndex += 1;
      else next.activeCardId += '+';
    }
    return { ...world, message: messageAfterFrame(message, frame, next), frame: next };
  };

  const brokenFact = (before: World, operation: Operation, text: string, after: World) => {
    const shown = before.message;
    const { message } = after;
    if ('frame' in operation) {
      if (message && message !== shown) return 'a frame posts nothing';
      if (operation.frame === 'card') return message ? 'another card clears any message' : null;
      const corrected = shown?.source === FIELD_REJECTION && operation.frame !== 'nothing';
      if (corrected) return message ? 'a corrected field is not an error' : null;
      return message === shown ? null : 'a frame on the same card keeps the message';
    }
    if ('run' in operation) {
      if (operation.fails) return message?.text === text ? null : 'a command that fails says so';
      if (shown && before.leftBy[shown.text] === operation.run) {
        return message ? 'a command that succeeds clears what it left' : null;
      }
      return message === shown ? null : 'another command clears nothing';
    }
    if (shown?.level !== 'error' || message === shown || 'clear' in operation) return null;
    return operation.post === 'error' ? null : 'an error stays until it is dealt with';
  };

  it(`keeps an error until it is dealt with, in every sequence of up to ${LENGTH}`, () => {
    const sequences = explore(
      LENGTH,
      OPERATIONS,
      { message: null, frame: first, leftBy: {} },
      apply,
      brokenFact
    );
    expect(sequences).toBe(countOf(OPERATIONS, LENGTH));
  });
  it('clears nothing at the first frame, and any message at another deck', () => {
    const message = { text: 'x', level: 'notice' } as const;
    expect(messageAfterFrame(message, null, first)).toBe(message);
    expect(messageAfterFrame(message, first, { ...first, baseUrl: 'http://b.test/' })).toBeNull();
  });
});
