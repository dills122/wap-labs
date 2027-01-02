import assert from 'node:assert/strict';
import test from 'node:test';

import { isSafeAssertionName } from '../evidence-publisher.mjs';
import { createWavesDriver } from '../waves-driver.mjs';
import { CORE_SCENARIOS } from './core.mjs';

function fixture(overrides = {}) {
  const calls = [];
  const waves = {
    async launchWaves() {
      calls.push(['launch']);
    },
    async dismissWelcome() {
      calls.push(['dismiss']);
    },
    async openWapUrl(address) {
      calls.push(['open', address]);
    },
    async submitAddress(address) {
      calls.push(['submit-address', address]);
    },
    async waitForDeckText(text) {
      calls.push(['deck', text]);
      if (text.includes('Local WAP')) return `viewport: ${text} Open Menu`;
      if (text === '1. Login') return '1. Login 2. Register';
      if (text.includes('static WML')) return 'This is a static WML sample deck.';
      return `viewport: ${text}`;
    },
    async waitForStatus(text) {
      calls.push(['status', text]);
      return { text: 'Fetch failed: INVALID_REQUEST', tone: 'error', displayed: true };
    },
    async waitForAddress(address) {
      calls.push(['address', address]);
      return address;
    },
    async readSanitizedAddress() {
      return 'wap://localhost/';
    },
    async pressSoftkey(key) {
      calls.push(['softkey', key]);
    },
    async goBack() {
      calls.push(['back']);
    },
    async reload() {
      calls.push(['reload']);
    },
    ...overrides
  };
  const assertions = [];
  return {
    calls,
    context: {
      waves,
      signal: new AbortController().signal,
      observe(value) {
        calls.push(['observe', value]);
      },
      recordAssertion(name, details) {
        assert.equal(
          isSafeAssertionName(name),
          true,
          `core scenario assertion is missing from the safe evidence catalog: ${name}`
        );
        assertions.push({ name, details });
      },
      origin: {
        async readCounter(name) {
          calls.push(['counter', name]);
          return 10;
        },
        async waitForExactlyOne(name, baseline) {
          calls.push(['exactly-one', name, baseline]);
          return { before: baseline, after: baseline + 1, quiescenceMs: 500 };
        }
      }
    },
    assertions
  };
}

test('core native scenarios have stable unique P0 identities', () => {
  assert.deepEqual(
    CORE_SCENARIOS.map(({ id }) => id),
    [
      'BOOT-NATIVE-001',
      'TRN-NATIVE-001',
      'NAV-NATIVE-001',
      'NAV-NATIVE-002',
      'NAV-NATIVE-003',
      'NAV-NATIVE-004',
      'FORM-NATIVE-001',
      'ERR-NATIVE-001',
      'REQ-NATIVE-001'
    ]
  );
  assert.ok(
    CORE_SCENARIOS.every(({ suite, secretBearing }) => suite === 'smoke' && !secretBearing)
  );
});

test('boot scenario proves the production native shell reaches network mode', async () => {
  const { calls, context, assertions } = fixture();
  await CORE_SCENARIOS[0].run(context);
  assert.deepEqual(calls.slice(0, 2), [['launch'], ['dismiss']]);
  assert.equal(assertions[0].name, 'native startup');
});

// Execute the WebDriver pixel probe against a synthetic backing buffer. All
// other gateway observations, including the accessibility mirror, are healthy.
function gatewayCanvasFixture(data) {
  const canvas = {
    width: 100,
    height: 100,
    getContext: () => ({ getImageData: () => ({ data }) })
  };
  const driver = {
    findElement: async (selector) => {
      assert.equal(selector, '#viewport canvas.viewport-canvas');
      return canvas;
    },
    executeScript: async (probe, element) => probe(element)
  };
  const { waitForCanvasPaint } = createWavesDriver({
    driver,
    selector: (value) => value,
    waitUntil: async (condition) => {
      if (!(await condition())) throw new Error('canvas stayed blank');
    }
  });
  return fixture({ waitForCanvasPaint });
}

test('gateway smoke rejects a blank canvas even when the deck text and address match', async () => {
  const { context, assertions } = gatewayCanvasFixture(new Uint8ClampedArray(100 * 100 * 4));
  await assert.rejects(CORE_SCENARIOS[1].run(context), /canvas stayed blank/);
  assert.deepEqual(assertions, []);
});

test('transport scenario loads the canonical logical WAP address and visible deck', async () => {
  const pixels = new Uint8ClampedArray(100 * 100 * 4);
  // One row of partially opaque ink on the transparent backing.
  for (let i = 100; i < 200; i++) pixels[i * 4 + 3] = 128;
  const { calls, context, assertions } = gatewayCanvasFixture(pixels);
  await CORE_SCENARIOS[1].run(context);
  assert.deepEqual(
    calls.filter(([kind]) => ['open', 'deck', 'address'].includes(kind)),
    [
      ['open', 'wap://localhost/'],
      ['deck', 'Local WAP training environment.'],
      ['address', 'wap://localhost/']
    ]
  );
  assert.equal(assertions.at(-1).name, 'gateway deck render');
});

test('navigation scenario crosses card and external deck boundaries with real softkeys', async () => {
  const { calls, context } = fixture();
  await CORE_SCENARIOS[2].run(context);
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'softkey'),
    [
      ['softkey', 'select'],
      ['softkey', 'down'],
      ['softkey', 'down'],
      ['softkey', 'down'],
      ['softkey', 'select']
    ]
  );
  assert.ok(calls.some((entry) => entry[0] === 'deck' && entry[1] === 'This is a static WML'));
});

test('hybrid Back restores the prior deck before consuming same-deck card history', async () => {
  const { calls, context, assertions } = fixture();
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'NAV-NATIVE-002');

  await scenario.run(context);

  assert.deepEqual(
    calls.filter(([kind]) => kind === 'back'),
    [['back'], ['back']]
  );
  assert.ok(calls.some((entry) => entry[0] === 'deck' && entry[1] === '1. Login'));
  assert.ok(
    calls.some(
      (entry) => entry[0] === 'deck' && entry[1] === 'Local WAP training environment.'
    )
  );
  assert.ok(calls.some((entry) => entry[0] === 'exactly-one' && entry[1] === 'requests_total'));
  assert.equal(assertions.at(-1).name, 'hybrid Back request bound');
});

test('Reload fetches exactly once and does not add a duplicate history entry', async () => {
  const { calls, context, assertions } = fixture();
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'NAV-NATIVE-003');

  await scenario.run(context);

  assert.deepEqual(calls.filter(([kind]) => kind === 'reload'), [['reload']]);
  assert.deepEqual(calls.filter(([kind]) => kind === 'back'), [['back']]);
  assert.ok(calls.some((entry) => entry[0] === 'exactly-one' && entry[1] === 'requests_total'));
  assert.equal(assertions.at(-1).name, 'Reload history integrity');
});

test('error scenario proves invalid input is visible and a later gateway load recovers', async () => {
  const { calls, context, assertions } = fixture();
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-001');
  await scenario.run(context);
  assert.ok(calls.some((entry) => entry[0] === 'submit-address' && entry[1] === 'not a url'));
  assert.deepEqual(
    assertions.map(({ name }) => name),
    ['deterministic failure', 'failure recovery']
  );
});

test('request-bound scenario delegates exactly-once quiescence to the correlated observer', async () => {
  const { calls, context, assertions } = fixture();
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'REQ-NATIVE-001');
  await scenario.run(context);
  assert.ok(calls.some((entry) => entry[0] === 'exactly-one' && entry[1] === 'requests_total'));
  assert.match(assertions.at(-1).details, /500ms derived retry-horizon quiescence/);
});

test('request-bound failure retains every completed core boundary checkpoint', async () => {
  const { calls, context } = fixture();
  context.origin.waitForExactlyOne = async () => {
    throw new Error('injected origin failure');
  };
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'REQ-NATIVE-001');
  await assert.rejects(scenario.run(context), /injected origin failure/);
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'observe').map(([, value]) => value.phase),
    ['engine-ready', 'deck-ready', 'ui-dispatched', 'response-rendered']
  );
});

test('error scenario fails if visible status is not an error', async () => {
  const { context } = fixture({
    async waitForStatus() {
      return { text: 'Loaded', tone: 'success', displayed: true };
    }
  });
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-001');
  await assert.rejects(scenario.run(context), /visible error tone/);
});

test('error scenario distinguishes failed recovery dispatch from a failed recovery deck load', async () => {
  let opens = 0;
  const { calls, context } = fixture({
    async openWapUrl() {
      opens += 1;
      if (opens === 2) throw new Error('injected recovery deck failure');
    }
  });
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-001');
  await assert.rejects(scenario.run(context), /injected recovery deck failure/);
  const checkpoints = calls
    .filter(([kind]) => kind === 'observe')
    .map(([, observation]) => observation.phase);
  assert.equal(checkpoints.at(-1), 'recovery-ready');

  let localDeckWaits = 0;
  const deckFailure = fixture({
    async waitForDeckText(text) {
      if (text.includes('Local WAP')) localDeckWaits += 1;
      if (localDeckWaits === 2) {
        throw new Error('injected recovery response failure');
      }
    }
  });
  await assert.rejects(scenario.run(deckFailure.context), /injected recovery response failure/);
  const deckFailureCheckpoints = deckFailure.calls
    .filter(([kind]) => kind === 'observe')
    .map(([, observation]) => observation.phase);
  assert.equal(deckFailureCheckpoints.at(-1), 'recovery-dispatched');
});

function formFixture({ leak, staleError = false } = {}) {
  let retried = false;
  let clickedTitle = false;
  let returned = false;
  const { calls, context, assertions } = fixture({
    async pressFocusedKey(key) {
      calls.push(['focused', key]);
    },
    async retryNavigation() {
      retried = true;
      calls.push(['retry']);
    },
    async clickNavigationErrorTitle() {
      clickedTitle = true;
      calls.push(['title']);
    },
    async readNavigationFailure() {
      return { displayed: true, correlation: retried ? 'Request 2' : 'Request 1' };
    },
    async isErrorToastVisible() {
      return retried && (!returned || staleError);
    },
    async returnToDeck() {
      returned = true;
      calls.push(['return']);
    },
    async waitForDeckText(expected) {
      calls.push(['deck', expected]);
      if (expected === 'Layout: Compact') {
        if (!retried && leak === 'load') return 'GUESTXQ';
        if (retried && leak === 'retry') return 'GUESTXY';
        if (clickedTitle && leak === 'title') return 'GUESTXK';
        return 'GUESTX';
      }
      if (expected === '[Alias: GUESTX]') return 'GUESTX';
      return expected;
    }
  });
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'FORM-NATIVE-001');
  return { calls, assertions, run: () => scenario.run(context) };
}

test('form recovery exercises focus, cancellation, selection and a local round trip', async () => {
  const { calls, assertions, run } = formFixture();
  await run();
  assert.deepEqual(
    calls.filter(([step]) => ['focused', 'retry', 'title', 'return', 'back', 'exactly-one'].includes(step)),
    [
      ['focused', 'X'], ['focused', 'Q'], ['retry'], ['focused', 'Y'],
      ['title'], ['focused', 'K'], ['return'], ['focused', 'Z'],
      ['focused', 'ArrowDown'], ['focused', 'Escape'], ['focused', 'ArrowDown'],
      ['back'], ['exactly-one', 'requests_total', 10]
    ]
  );
  assert.equal(assertions[0].name, 'form recovery and selection');
});

test('form recovery rejects an error still visible after Return', async () => {
  const { run } = formFixture({ staleError: true });
  await assert.rejects(run(), /Return left the retry error on the form/);
});

test('form recovery rejects a draft changed by typing after the first failed Load', async () => {
  const { run, assertions } = formFixture({ leak: 'load' });
  await assert.rejects(run, /Failed Load leaked typing/);
  assert.deepEqual(assertions, []);
});

test('form recovery rejects a draft changed by typing after a failed Retry', async () => {
  const { run, assertions } = formFixture({ leak: 'retry' });
  await assert.rejects(run, /Retry leaked typing/);
  assert.deepEqual(assertions, []);
});

test('form recovery rejects a draft changed after clicking on the error heading', async () => {
  const { run, assertions } = formFixture({ leak: 'title' });
  await assert.rejects(run, /Error heading leaked typing/);
  assert.deepEqual(assertions, []);
});

test('native POST history replays once after a failed navigation and returns to the form', async () => {
  const { context, calls } = fixture();
  context.origin.waitForActionExactlyOnce = async (id, options) => { calls.push(['receipt-one', id, options.kind]); return { count: 1 }; };
  context.origin.waitForActionSettledExactlyOnce = async (id, options) => { calls.push(['failure-one', id, options.kind]); return { count: 1 }; };
  context.origin.readAction = async (id) => ({ actionID: id, kind: 'navigation', count: 2, phase: 'success' });
  context.origin.waitForActionSettledWithinBound = async (id, options) => { calls.push(['receipt-bound', id, options.maxCount]); return { count: 2 }; };
  const scenario = CORE_SCENARIOS.find(({ id }) => id === 'NAV-NATIVE-004');
  assert.ok(scenario, 'missing native POST history scenario');
  await scenario.run(context);
  assert.equal(calls.filter(([kind]) => kind === 'back').length, 2);
  assert.ok(calls.some(([kind]) => kind === 'receipt-one'));
  assert.ok(calls.some(([kind]) => kind === 'failure-one'));
  assert.ok(calls.some(([kind, , max]) => kind === 'receipt-bound' && max === 2));
});

test('native POST history rejects missing replay or changed fields', async () => {
  for (const action of [
    { kind: 'navigation', count: 1, phase: 'success' },
    { kind: 'navigation', count: 2, phase: 'validation' }
  ]) {
    const { context } = fixture();
    context.origin.waitForActionExactlyOnce = async () => ({ count: 1 });
    context.origin.waitForActionSettledExactlyOnce = async () => ({ count: 1 });
    context.origin.readAction = async () => action;
    context.waves.waitForStatus = async () => ({ displayed: true, tone: 'error' });
    await assert.rejects(CORE_SCENARIOS.find(({ id }) => id === 'NAV-NATIVE-004').run(context));
  }
});
