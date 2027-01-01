import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NoExecutableCoverageError,
  assertConfiguredCommandDelaysExercised,
  assertStoryExpectation,
  isExpectedHostFailureStatus,
  selectExecutableStories,
  storyEntryUrl,
  traceContainsSubsequence
} from '../story-runner-lib.mjs';

const records = [
  {
    key: 'covered',
    workItems: ['R0-10'],
    specItems: ['WML-R-007'],
    flows: [
      {
        id: 'smoke',
        target: 'host-sample',
        workItems: ['R0-10'],
        specItems: ['WML-R-007']
      },
      {
        id: 'waves-smoke',
        target: 'waves-browser',
        workItems: ['R0-10'],
        specItems: ['WML-R-007']
      }
    ]
  },
  {
    key: 'metadataOnly',
    workItems: ['R0-11'],
    specItems: ['WML-R-008']
  }
];

test('selects executable stories by work item or spec item, case-insensitively', () => {
  assert.equal(selectExecutableStories(records, 'r0-10').length, 2);
  assert.equal(selectExecutableStories(records, 'WML-R-007').length, 2);
});

test('selects fast target-specific story lanes', () => {
  assert.equal(selectExecutableStories(records, 'host-sample').length, 1);
  assert.equal(selectExecutableStories(records, 'waves').length, 1);
});

test('adds configured host-command delays only to Waves story entry URLs', () => {
  const wavesStory = {
    flow: {
      target: 'waves-browser',
      setup: {
        commandDelaysMs: {
          engineSetFocusedInputEditDraftFrame: 40,
          engineHandleInputFrame: 25
        }
      }
    }
  };
  const url = new URL(storyEntryUrl('http://127.0.0.1:4173/browser-story.html', wavesStory));

  assert.deepEqual(url.searchParams.getAll('host-delay'), [
    'engineSetFocusedInputEditDraftFrame:40',
    'engineHandleInputFrame:25'
  ]);
  assert.equal(
    storyEntryUrl('http://127.0.0.1:4173/', { flow: { target: 'host-sample' } }),
    'http://127.0.0.1:4173/'
  );
});

test('requires every configured host-command delay to be exercised by the flow', () => {
  const setup = { commandDelaysMs: { engineSetFocusedInputEditDraftFrame: 40 } };
  assert.doesNotThrow(() =>
    assertConfiguredCommandDelaysExercised(
      { testHost: { delayedCommandCounts: { engineSetFocusedInputEditDraftFrame: 2 } } },
      setup,
      'race flow'
    )
  );
  assert.throws(
    () => assertConfiguredCommandDelaysExercised({ testHost: {} }, setup, 'race flow'),
    /was never exercised/
  );
});

test('reports an explicit metadata-only coverage gap', () => {
  assert.throws(
    () => selectExecutableStories(records, 'R0-11'),
    (error) =>
      error instanceof NoExecutableCoverageError &&
      error.message.includes('exists in example metadata')
  );
});

test('checks ordered trace subsequences without requiring adjacent entries', () => {
  assert.equal(
    traceContainsSubsequence(
      ['LOAD', 'ACTION_FRAGMENT', 'TIMER_START', 'KEY', 'ACTION_ONTIMER'],
      ['ACTION_FRAGMENT', 'TIMER_START', 'ACTION_ONTIMER']
    ),
    true
  );
});

test('accepts host failure status only when the flow expects its text', () => {
  assert.equal(
    isExpectedHostFailureStatus('Key error (enter): Card id not found', {
      statusIncludes: 'Key error (enter):'
    }),
    true
  );
  assert.equal(
    isExpectedHostFailureStatus('Key error (enter): Card id not found', {
      statusIncludes: 'Loaded'
    }),
    false
  );
  assert.equal(isExpectedHostFailureStatus('Key error', {}), false);
});

test('asserts structured runtime state and trace evidence', () => {
  const evidence = {
    snapshot: {
      activeCardId: 'next',
      focusedLinkIndex: 0,
      externalNavigationIntent: undefined
    },
    traceEntries: [{ kind: 'KEY' }, { kind: 'ACTION_FRAGMENT' }]
  };
  assert.doesNotThrow(() =>
    assertStoryExpectation(
      evidence,
      {
        state: {
          activeCardId: 'next',
          externalNavigationIntent: null
        },
        traceKinds: ['KEY', 'ACTION_FRAGMENT']
      },
      'test'
    )
  );
  assert.throws(
    () => assertStoryExpectation(evidence, { state: { activeCardId: 'home' } }, 'test'),
    /snapshot.activeCardId/
  );
});

test('asserts Waves host session, status, and semantic render evidence', () => {
  const evidence = {
    snapshot: {
      activeCardId: 'home',
      focusedLinkIndex: 0
    },
    traceEntries: [],
    session: {
      runMode: 'network',
      navigationStatus: 'error'
    },
    status: 'Error: card not found',
    render: {
      draw: [{ type: 'link', x: 0, y: 0, text: 'Broken target', focused: true, href: '#missing' }]
    }
  };

  assert.doesNotThrow(() =>
    assertStoryExpectation(
      evidence,
      {
        state: { activeCardId: 'home' },
        session: { navigationStatus: 'error' },
        statusIncludes: 'card not found',
        render: { textIncludes: ['Broken target'] }
      },
      'waves'
    )
  );
});

test('checks display command order and exact text on each requested render row', () => {
  const evidence = {
    snapshot: { activeCardId: 'home' },
    render: {
      draw: [
        { type: 'text', x: 0, y: 0, text: 'Keep these words' },
        { type: 'text', x: 0, y: 1, text: 'Red\u00a0' },
        { type: 'link', x: 4, y: 1, text: 'Fox', href: '#next', focused: true }
      ]
    }
  };
  const expectation = {
    state: { activeCardId: 'home' },
    render: {
      textAtRows: [
        { row: 0, text: 'Keep these words' },
        { row: 1, text: 'Red\u00a0Fox' }
      ]
    }
  };
  assert.doesNotThrow(() => assertStoryExpectation(evidence, expectation, 'waves'));

  const [, text, link] = evidence.render.draw;
  link.y = 2;
  assert.doesNotThrow(() =>
    assertStoryExpectation(
      evidence,
      { state: expectation.state, render: { textIncludes: ['Keep these words Red Fox'] } },
      'waves'
    )
  );
  assert.throws(() => assertStoryExpectation(evidence, expectation, 'waves'), /render row 1/);

  link.y = 1;
  text.text = 'Red ';
  assert.throws(() => assertStoryExpectation(evidence, expectation, 'waves'), /render row 1/);
});

test('asserts the canonical frame contract and ordered affordances', () => {
  const frame = {
    contractVersion: 3,
    frameId: 'cafef00d',
    profileId: 'class-c-reference',
    card: { id: 'home' },
    affordances: [
      {
        actionId: 'do:open',
        label: 'Open',
        source: 'card-do',
        control: 'primary',
        enabled: true,
        doName: 'open',
        doType: 'accept'
      }
    ]
  };
  const expectation = {
    state: { activeCardId: 'home' },
    frame: {
      contractVersion: 3,
      profileId: 'class-c-reference',
      cardId: 'home',
      affordances: [
        {
          actionId: 'do:open',
          label: 'Open',
          source: 'card-do',
          control: 'primary',
          enabled: true
        }
      ]
    }
  };
  const evidence = {
    snapshot: { activeCardId: 'home' },
    traceEntries: [],
    frame
  };

  assert.doesNotThrow(() => assertStoryExpectation(evidence, expectation, 'frame'));
  frame.affordances[0].label = 'Different';
  assert.throws(() => assertStoryExpectation(evidence, expectation, 'frame'), /frame.affordances/);
});

test('asserts the reported card title only when a story asks for it', () => {
  const check = (title, cardTitle) =>
    assertStoryExpectation(
      {
        snapshot: { activeCardId: 'home' },
        traceEntries: [],
        frame: {
          contractVersion: 3,
          profileId: 'class-c-reference',
          card: { id: 'home', ...title },
          affordances: []
        }
      },
      {
        state: { activeCardId: 'home' },
        frame: {
          contractVersion: 3,
          profileId: 'class-c-reference',
          cardId: 'home',
          affordances: [],
          ...cardTitle
        }
      },
      'frame'
    );

  assert.doesNotThrow(() => check({ title: 'Inbox (Ada)' }, { cardTitle: 'Inbox (Ada)' }));
  for (const title of [{}, { title: undefined }, { title: null }]) {
    assert.doesNotThrow(() => check(title, { cardTitle: null }));
    assert.throws(() => check(title, { cardTitle: 'Inbox' }), /frame\.card\.title/);
  }
  assert.throws(
    () => check({ title: 'Inbox ()' }, { cardTitle: 'Inbox (Ada)' }),
    /frame\.card\.title/
  );
  assert.throws(() => check({ title: 'Inbox' }, { cardTitle: null }), /frame\.card\.title/);
  assert.doesNotThrow(() => check({ title: 'Inbox' }, {}));
});

test('normalizes undefined optional fields in structured snapshot expectations', () => {
  const evidence = {
    snapshot: {
      activeCardId: 'home',
      externalNavigationRequestPolicy: {
        cacheControl: undefined,
        refererUrl: 'http://local.test/form.wml',
        postContext: {
          sameDeck: false,
          contentType: 'application/x-www-form-urlencoded',
          payload: 'username=BOB'
        }
      }
    },
    traceEntries: []
  };

  assert.doesNotThrow(() =>
    assertStoryExpectation(
      evidence,
      {
        state: {
          externalNavigationRequestPolicy: {
            refererUrl: 'http://local.test/form.wml',
            postContext: {
              sameDeck: false,
              contentType: 'application/x-www-form-urlencoded',
              payload: 'username=BOB'
            }
          }
        }
      },
      'request-policy'
    )
  );
});
