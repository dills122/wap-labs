import { describe, expect, it } from 'vitest';
import {
  clearStripMessage,
  fieldEditedOrLeft,
  isFieldRejection,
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
    ['deck-ready', 'stopped', 'stopped']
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
    ['WML_INPUT_FORMAT_REJECTED', 'username', 'field-rejection'],
    ['WML_INPUT_FORMAT_REJECTED', undefined, 'runtime-failure'],
    ['WML_TASK_FAILED', 'username', 'runtime-failure']
  ])('a failure %s with %s open comes from %s', (code, name, source) => {
    expect(runtimeFailureSource({ lastRuntimeFailureCode: code, focusedInputEditName: name })).toBe(
      source
    );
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

// Every sequence of operations is run through the rules, and the facts below are checked after each
// step. They are written from the design, not from the code: the test keeps its own record of what was
// posted, what was cleared, and whether a load has started since the last stop.
type Operation =
  | { post: StripLevel; source?: string }
  | { clear: string | null }
  | { navigation: NavigationStatus }
  | { boot: BootPhase };

const LENGTH = 5; // about 1.5 million sequences
const RANK = { routine: 0, notice: 1, error: 2 };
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
}
interface History {
  // Posted and not cleared since, whether or not the strip showed them.
  live: readonly StripMessage[];
  stopped: boolean;
}

const apply = ({ state, status }: World, operation: Operation, text: string): World => {
  if ('post' in operation) {
    const next = { text, level: operation.post, source: operation.source };
    return { state: { ...state, message: postStripMessage(state.message, next) }, status };
  }
  if ('clear' in operation) {
    const message = clearStripMessage(state.message, operation.clear ?? undefined);
    return { state: { ...state, message }, status };
  }
  if ('navigation' in operation) {
    const next = operation.navigation;
    const navigation = nextStripNavigation(state.navigation, status, next);
    return { state: { ...state, navigation }, status: next };
  }
  return { state: { ...state, bootPhase: operation.boot }, status };
};

const record = (
  history: History,
  operation: Operation,
  text: string,
  status: NavigationStatus
): History => {
  if ('post' in operation) {
    const posted = { text, level: operation.post, source: operation.source };
    return { ...history, live: [...history.live, posted] };
  }
  if ('clear' in operation) {
    const { clear } = operation;
    return {
      ...history,
      live: clear === null ? [] : history.live.filter((message) => message.source !== clear)
    };
  }
  if ('navigation' in operation) {
    if (operation.navigation === 'loading') return { ...history, stopped: false };
    if (operation.navigation === 'idle' && status === 'loading') {
      return { ...history, stopped: true };
    }
  }
  return history;
};

// Names the first fact that a step breaks.
const brokenFact = (
  before: World,
  operation: Operation,
  text: string,
  after: World,
  history: History
): string | null => {
  const shown = before.state.message;
  const { message, navigation, bootPhase } = after.state;
  const view = stripView(after.state);
  const starting = bootPhase === 'booting' || bootPhase === 'shell-ready';
  if (message && !history.live.some((posted) => posted.text === message.text)) {
    return 'the shown message was posted and not cleared';
  }
  if (!WORDS.includes(view.word)) return 'the word is one of six';
  if (view.word !== stripView({ ...after.state, message: null }).word) {
    return 'the word does not depend on the message';
  }
  if (view.text !== (message?.text ?? '') || view.level !== (message?.level ?? 'routine')) {
    return 'the view says what the message says';
  }
  if (starting !== (view.word === 'starting'))
    return 'the word is Starting until the engine is ready';
  if (history.stopped && navigation !== 'stopped') {
    return 'a stopped load reads as stopped until another load starts';
  }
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
  return null;
};

const same = (a: World, b: World): boolean =>
  a.status === b.status &&
  a.state.bootPhase === b.state.bootPhase &&
  a.state.navigation === b.state.navigation &&
  a.state.message?.text === b.state.message?.text &&
  a.state.message?.level === b.state.message?.level &&
  a.state.message?.source === b.state.message?.source;

describe('strip state machine', () => {
  const start: World = {
    state: { bootPhase: 'booting', navigation: 'none', message: null },
    status: 'idle'
  };

  it(`keeps its promises through every sequence of up to ${LENGTH} operations`, () => {
    const seen = new Set<string>();
    let sequences = 0;
    const path: Operation[] = [];
    const fail = (fact: string): never => {
      const steps = path.map((operation) => JSON.stringify(operation)).join(', ');
      throw new Error(`broken after ${path.length} steps: ${fact}\n  ${steps}`);
    };
    // Only the last step is checked, because the shorter sequences were checked before. So the first
    // failure reported is also a shortest one.
    const explore = (world: World, history: History, remaining: number): void => {
      for (const operation of OPERATIONS) {
        path.push(operation);
        const text = `message ${path.length}`;
        const after = apply(world, operation, text);
        const next = record(history, operation, text, world.status);
        if (remaining > 1) {
          explore(after, next, remaining - 1);
        } else {
          sequences += 1;
          const fact = brokenFact(world, operation, text, after, next);
          if (fact) fail(fact);
          if (!same(after, apply(world, operation, text))) fail('a step has one outcome');
          const { word, level } = stripView(after.state);
          seen.add(word).add(level);
        }
        path.pop();
      }
    };
    for (let length = 1; length <= LENGTH; length += 1) {
      explore(start, { live: [], stopped: false }, length);
    }
    expect(sequences).toBe([1, 2, 3, 4, 5].reduce((sum, n) => sum + OPERATIONS.length ** n, 0));
    // The facts would hold for a strip that never changed. Every word and level was reached.
    expect([...seen].sort()).toEqual([...WORDS, 'error', 'notice', 'routine'].sort());
  });
});
