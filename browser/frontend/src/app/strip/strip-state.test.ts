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
  type StripCause,
  type StripLevel,
  type StripMessage,
  type StripState
} from './strip-state';

describe('strip rules', () => {
  const LEVELS = ['routine', 'notice', 'error'] as const;
  // Action 7 was answered last, and `stands` is what led to the message on the strip.
  const shownAfter = (
    first: StripLevel,
    second: StripLevel,
    cause: StripCause,
    stands: StripCause
  ) =>
    postStripMessage(
      { message: { text: 'current', level: first, cause: stands }, lastAnswered: 7 },
      { text: 'next', level: second, cause }
    );
  it.each(LEVELS.flatMap((first) => LEVELS.map((second) => [first, second] as const)))(
    'with a message of level %s standing, an answer of level %s is shown',
    (first, second) => {
      // Action 8 is new. Action 7 has more to say, over what an event or action 6 has left since.
      for (const [cause, stands] of [
        [8, 7],
        [8, 'event'],
        [7, 6],
        [7, 'event']
      ] as const) {
        const { message, lastAnswered } = shownAfter(first, second, cause, stands);
        expect(message).toMatchObject({ text: 'next', level: second });
        expect(lastAnswered).toBe(cause);
      }
    }
  );
  // Each row holds for an event, for what action 6 comes to now that action 7 has been answered, and for the
  // second thing that one action has to say.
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
  ] as const)(
    '%s, then a message of level %s that is not a new answer, shows the %s one',
    (first, second, shown) => {
      for (const [cause, stands] of [
        ['event', 7],
        ['event', 6],
        ['event', 'event'],
        [6, 7],
        [6, 'event'],
        [7, 7]
      ] as const) {
        const { message, lastAnswered } = shownAfter(first, second, cause, stands);
        expect(message?.text).toBe(shown);
        expect(lastAnswered).toBe(7);
      }
    }
  );
  it('clears by source only when the source matches', () => {
    const message = {
      text: 'Error: x',
      level: 'error',
      source: 'export-timeline',
      cause: 1
    } as const;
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
// The longest takes a second. A busy machine that also measures coverage takes several.
const LIMIT = 30_000;
const RANK = { routine: 0, notice: 1, error: 2 };

// The facts below are checked after each step. They are written from the design, not from the code: the
// test keeps its own record of what was posted, what was cleared, and whether a load has started since
// the last stop.
describe('strip state machine', () => {
  type Operation =
    // An answer: the user does something, and this is what comes of it.
    | { post: StripLevel; as: 'answer' | 'event'; source?: string }
    | { clear: string | null }
    | { navigation: NavigationStatus }
    | { boot: BootPhase };
  const WORDS = ['starting', 'ready', 'loading', 'loaded', 'stopped', 'failed'];
  const OPERATIONS: readonly Operation[] = [
    ...(['routine', 'notice', 'error'] as const).flatMap((post): Operation[] => [
      { post, as: 'answer' },
      { post, as: 'answer', source: 'a' },
      { post, as: 'event', source: 'a' }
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
    state: {
      bootPhase: 'booting',
      navigation: 'none',
      message: null,
      latestAction: 1,
      lastAnswered: 0
    },
    status: 'idle',
    live: [],
    stopped: false
  };

  const apply = (world: World, operation: Operation, text: string): World => {
    const { state, status, live } = world;
    if ('post' in operation) {
      const isAnswer = operation.as === 'answer';
      const latestAction = state.latestAction + (isAnswer ? 1 : 0);
      const cause: StripCause = isAnswer ? latestAction : 'event';
      const next = { text, level: operation.post, source: operation.source, cause };
      const posted = postStripMessage(state, next);
      return { ...world, state: { ...state, latestAction, ...posted }, live: [...live, next] };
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
      const isShown = message.text === text && message.level === operation.post;
      if (operation.as === 'answer') {
        if (!isShown) return 'an answer is always shown, at its own level';
      } else {
        const important = shown === null || RANK[operation.post] >= RANK[shown.level];
        if (isShown !== important) {
          return 'an event is shown exactly when its level is at least the level that stood';
        }
        if (!isShown && message !== shown) return 'an event that is not shown changes nothing';
      }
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

  it(
    `keeps its promises through every sequence of up to ${LENGTH} operations`,
    { timeout: LIMIT },
    () => {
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
    }
  );
});

// A result is late once something that the user did after it has been answered. Until then it is an answer, however
// much the user has done. One action can say two things, such as a script's alert and that the deck opened. The
// test keeps its own record: what each message is about, and which actions have posted one.
describe('answers, late results, and events', () => {
  type About = 'the last action' | 'the action before' | 'no action';
  type Operation = 'the user does something' | { post: StripLevel; about: About } | 'clear';
  const OPERATIONS: readonly Operation[] = [
    'the user does something',
    ...(['routine', 'notice', 'error'] as const).flatMap((post) =>
      (['the last action', 'the action before', 'no action'] as const).map((about) => ({
        post,
        about
      }))
    ),
    'clear'
  ];
  interface World {
    state: Pick<StripState, 'message' | 'latestAction' | 'lastAnswered'>;
    done: number;
    posted: readonly number[];
    about: Readonly<Record<string, number | null>>;
  }
  // The user has done two things, and the app has answered neither.
  const start: World = {
    state: { message: null, latestAction: 2, lastAnswered: 0 },
    done: 2,
    posted: [],
    about: {}
  };
  const actionFor = (about: About, done: number): number | null =>
    about === 'no action' ? null : about === 'the last action' ? done : done - 1;

  const apply = (world: World, operation: Operation, text: string): World => {
    const { state, done, posted, about } = world;
    if (operation === 'clear') return { ...world, state: { ...state, message: null } };
    if (operation === 'the user does something') {
      return { ...world, state: { ...state, latestAction: done + 1 }, done: done + 1 };
    }
    const action = actionFor(operation.about, done);
    const next = { text, level: operation.post, cause: action ?? ('event' as const) };
    return {
      state: { ...state, ...postStripMessage(state, next) },
      done,
      posted: action === null ? posted : [...posted, action],
      about: { ...about, [text]: action }
    };
  };

  it(`holds back only events and overtaken results, in every sequence of up to ${LENGTH + 1}`, () => {
    const sequences = explore(
      LENGTH + 1,
      OPERATIONS,
      start,
      apply,
      (before, operation, text, after) => {
        if (typeof operation === 'string') return null;
        const stood = before.state.message;
        const isShown = after.state.message?.text === text;
        const important = !stood || RANK[operation.post] >= RANK[stood.level];
        const action = actionFor(operation.about, before.done);
        if (action === null || before.posted.some((other) => other > action)) {
          return isShown === important
            ? null
            : 'an event, or a result that a later answer overtook, is shown exactly when nothing more important stands';
        }
        if (important || before.about[stood.text] !== action) {
          return isShown ? null : 'a result is shown if no later action has been answered yet';
        }
        return after.state.message === stood
          ? null
          : 'an action does not hide the more important thing that it said';
      }
    );
    expect(sequences).toBe(countOf(OPERATIONS, LENGTH + 1));
  }, 30_000);
});

// The design gives an error five ways to leave, and no others: a navigation, an answer to something the user
// did, an event of the same level, the command that left it running again, and, for a refused field, a change
// to the field. A failed command here is a runtime failure, which the engine reports in one frame only.
describe('messages and engine frames', () => {
  type Operation =
    | { post: StripLevel; as: 'answer' | 'event'; source?: string }
    | { clear: null }
    | { run: 'activate' | 'down'; fails: boolean }
    // `nothing` is a key, a click or a scroll that the user notices nothing of.
    | { frame: 'nothing' | 'edit' | 'move' | 'card' };
  const OPERATIONS: readonly Operation[] = [
    { post: 'routine', as: 'answer' },
    { post: 'routine', as: 'event' },
    { post: 'notice', as: 'answer', source: 'script' },
    { post: 'notice', as: 'event', source: 'script' },
    { post: 'error', as: 'answer' },
    { post: 'error', as: 'event', source: 'runtime-failure' },
    { post: 'error', as: 'answer', source: FIELD_REJECTION },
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
    // Each step is a new action.
    steps: number;
  }

  const apply = (world: World, operation: Operation, text: string): World => ({
    ...step(world, operation, text),
    steps: world.steps + 1
  });
  const step = (
    { message, frame, leftBy, steps }: World,
    operation: Operation,
    text: string
  ): Omit<World, 'steps'> => {
    const world = { message, frame, leftBy };
    if ('post' in operation) {
      const { post: level, as, source } = operation;
      const lastRuntimeFailureCode = source === 'runtime-failure' ? 'WML_CONTEXT_RESET' : undefined;
      return {
        ...world,
        message: postStripMessage(
          { message, lastAnswered: steps - 1 },
          { text, level, source, cause: as === 'answer' ? steps : as }
        ).message,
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
      const failure = { text, level: 'error', source, cause: steps } as const;
      return {
        message: fails
          ? postStripMessage({ message: left, lastAnswered: steps - 1 }, failure).message
          : left,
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
    if ('clear' in operation) return null;
    if (operation.as === 'answer') return message?.text === text ? null : 'an answer is shown';
    if (shown?.level !== 'error' || operation.post === 'error') return null;
    return message === shown ? null : 'an event does not take an error away';
  };

  it(`keeps an error until it is dealt with, in every sequence of up to ${LENGTH}`, () => {
    const sequences = explore(
      LENGTH,
      OPERATIONS,
      { message: null, frame: first, leftBy: {}, steps: 1 },
      apply,
      brokenFact
    );
    expect(sequences).toBe(countOf(OPERATIONS, LENGTH));
  });
  it('clears nothing at the first frame, and any message at another deck', () => {
    const message = { text: 'x', level: 'notice', cause: 'event' } as const;
    expect(messageAfterFrame(message, null, first)).toBe(message);
    expect(messageAfterFrame(message, first, { ...first, baseUrl: 'http://b.test/' })).toBeNull();
  });
});
