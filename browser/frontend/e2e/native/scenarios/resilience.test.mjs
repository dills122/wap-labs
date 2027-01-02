import assert from 'node:assert/strict';
import test from 'node:test';

import { isSafeAssertionName } from '../evidence-publisher.mjs';
import { RESILIENCE_SCENARIOS } from './resilience.mjs';

function fixture() {
  const calls = [];
  const assertions = [];
  return {
    calls,
    assertions,
    context: {
      signal: new AbortController().signal,
      waves: {
        async launchWaves() { calls.push(['launch']); },
        async dismissWelcome() { calls.push(['dismiss']); },
        async openWapUrl(address) { calls.push(['open', address]); },
        async startWapUrl(address) { calls.push(['start', address]); },
        async startControlledHttpUrl(address) { calls.push(['http-start', address]); },
        async openControlledHttpUrl(address) { calls.push(['http-open', address]); },
        async replaceControlledHttpUrl(address) { calls.push(['http-replace', address]); },
        async goBack() { calls.push(['back']); },
        async pressSoftkey(key) { calls.push(['softkey', key]); },
        async waitForDeckText(text) { calls.push(['deck', text]); return `deck: ${text}`; },
        async waitForAddress(address) { calls.push(['address', address]); return address; },
        async readSanitizedAddress() { return 'wap://localhost/'; },
        async stopNavigation() { calls.push(['stop']); return 'The load was stopped.'; },
        async stopNavigationMeasured() { calls.push(['stop']); return { status: 'The load was stopped.', acknowledgementMs: 42 }; }
      },
      origin: {
        controlledNavigationUrl(actionID, mode = 'headers') { return `http://127.0.0.1:1234/e2e/navigation/${actionID}/${mode === 'body' ? 'slow-body' : 'slow'}.wml`; },
        controlledRecoveryUrl() { return 'http://127.0.0.1:1234/e2e/recovery.wml'; },
        controlledFailureUrl(actionID, mode) { return `http://127.0.0.1:1234/e2e/navigation/${actionID}/${mode}.wmlc`; },
        async waitForActionPhase(actionID, options) {
          calls.push(['action-phase', actionID, options.kind, options.phase]);
          return { actionID, kind: options.kind, count: 1, phase: options.phase };
        },
        async waitForActionSettledWithinBound(actionID, options) {
          calls.push(['action-settled-bounded', actionID, options.kind, options.maxCount]);
          return { actionID, kind: options.kind, count: 2, phase: 'success', quiescenceMs: 10_500 };
        },
        async waitForActionSettledExactlyOnce(actionID, options) {
          calls.push(['action-settled', actionID, options.kind, options.phases]);
          return {
            actionID,
            kind: options.kind,
            count: 1,
            phase: 'cancelled',
            quiescenceMs: 10_500
          };
        }
      },
      infrastructure: {
        async withGatewayStopped(callback) {
          calls.push(['gateway', 'stopped']);
          try {
            return await callback();
          } finally {
            calls.push(['gateway', 'restored']);
          }
        }
      },
      observe(value) { calls.push(['observe', value]); },
      recordAssertion(name, details) {
        assert.equal(
          isSafeAssertionName(name),
          true,
          `resilience scenario assertion is missing from the safe evidence catalog: ${name}`
        );
        assertions.push({ name, details });
      }
    }
  };
}

test('navigation resilience scenarios have stable unique P0 identities', () => {
  assert.deepEqual(
    RESILIENCE_SCENARIOS.map(({ id }) => id),
    ['RACE-NATIVE-001', 'RACE-NATIVE-002', 'RACE-NATIVE-003', 'RACE-NATIVE-004', 'HTTP-NATIVE-001', 'HTTP-NATIVE-002', 'HTTP-NATIVE-003', 'HTTP-NATIVE-004', 'FAIL-NATIVE-001', 'FAIL-NATIVE-002', 'FAIL-NATIVE-003', 'FAIL-NATIVE-004', 'WIRE-NATIVE-001', 'WIRE-NATIVE-002', 'ERR-NATIVE-002', 'ERR-NATIVE-003', 'ERR-NATIVE-004', 'ERR-NATIVE-005']
  );
  assert.ok(
    RESILIENCE_SCENARIOS.every(({ suite, secretBearing }) => suite === 'smoke' && !secretBearing)
  );
});

test('direct HTTP recovery scenarios interrupt and reject late responses', async () => {
  for (const [id, expected] of [
    ['HTTP-NATIVE-001', 'direct HTTP Stop recovery'],
    ['HTTP-NATIVE-002', 'direct HTTP Back recovery'],
    ['HTTP-NATIVE-003', 'direct HTTP replacement recovery'],
    ['HTTP-NATIVE-004', 'direct HTTP body Stop recovery']
  ]) {
    const { calls, assertions, context } = fixture();
    await RESILIENCE_SCENARIOS.find((scenario) => scenario.id === id).run(context);
    assert.equal(assertions.at(-1).name, expected);
    assert.equal(
      calls.filter(([kind]) => kind === 'action-settled').length,
      id === 'HTTP-NATIVE-003' ? 2 : 1
    );
    for (const phase of ['ui-dispatched', 'origin-confirmed', 'recovery-dispatched']) {
      assert.ok(calls.some(([kind, value]) => kind === 'observe' && value.phase === phase));
    }
    if (id === 'HTTP-NATIVE-001') assert.ok(calls.some(([kind]) => kind === 'stop'));
    if (id === 'HTTP-NATIVE-002') assert.ok(calls.some(([kind]) => kind === 'back'));
    if (id === 'HTTP-NATIVE-003')
      assert.equal(calls.filter(([kind]) => kind === 'http-replace').length, 2);
    if (id === 'HTTP-NATIVE-001' || id === 'HTTP-NATIVE-004') {
      const cancelled = calls.findIndex(([kind, , , phase]) => kind === 'action-phase' && phase === 'cancelled');
      const recovered = calls.findIndex(([kind]) => kind === 'http-open');
      assert.ok(cancelled >= 0 && cancelled < recovered, 'origin cancellation must precede recovery');
    }
    if (id === 'HTTP-NATIVE-004') {
      assert.ok(calls.some(([kind, action, type, phase]) => kind === 'action-phase' && action === 'http-native-004-a1' && type === 'navigation' && phase === 'body_started'));
      assert.ok(calls.some(([kind, address]) => kind === 'http-start' && address.endsWith('/slow-body.wml')));
      assert.ok(calls.some(([kind]) => kind === 'stop'));
    }
  }
});

test('direct HTTP Stop refuses recovery when the origin has not observed cancellation', async () => {
  for (const id of ['HTTP-NATIVE-001', 'HTTP-NATIVE-004']) {
    const { calls, context } = fixture();
    context.origin.waitForActionPhase = async (_actionID, { phase }) => {
      if (phase === 'cancelled') throw new Error('origin did not observe cancellation');
      return { count: 1, phase };
    };
    await assert.rejects(RESILIENCE_SCENARIOS.find((scenario) => scenario.id === id).run(context), /origin did not observe cancellation/);
    assert.equal(calls.some(([kind]) => kind === 'http-open'), false);
  }
});

test('real gateway outage is visible and the restarted gateway recovers', async () => {
  const { calls, assertions, context } = fixture();
  context.waves.waitForStatus = async (text) => {
    calls.push(['status', text]);
    return { text: 'Fetch failed: gateway unavailable', tone: 'error', displayed: true };
  };

  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-002').run(context);

  assert.deepEqual(calls.filter(([kind]) => kind === 'gateway'), [
    ['gateway', 'stopped'],
    ['gateway', 'restored']
  ]);
  assert.ok(calls.some((entry) => entry[0] === 'status' && entry[1] === 'Fetch failed:'));
  assert.equal(
    calls.filter(
      ([kind, text]) => kind === 'deck' && text === 'Local WAP training environment.'
    ).length,
    2,
    'the prior deck must be checked again after the outage error'
  );
  assert.equal(assertions.at(-1).name, 'gateway restart recovery');
});

test('superseded slow navigation cannot overwrite a newer successful deck', async () => {
  const { calls, assertions, context } = fixture();
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'RACE-NATIVE-001').run(context);

  assert.deepEqual(
    calls.filter(([kind]) => kind === 'open' || kind === 'start'),
    [
      ['open', 'wap://localhost/'],
      ['start', 'wap://localhost/e2e/navigation/race-native-001-a1/slow.wml'],
      ['open', 'wap://localhost/examples/interop-check.wml']
    ]
  );
  assert.deepEqual(calls.filter(([kind]) => kind === 'stop'), [['stop']]);
  assert.equal(calls.filter(([kind, , text]) => kind === 'action-phase' && text === 'navigation').length, 1);
  assert.equal(assertions.at(-1).name, 'stale navigation exclusion');
});

test('explicit Stop preserves the prior deck and permits a later recovery navigation', async () => {
  const { calls, assertions, context } = fixture();
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'RACE-NATIVE-002').run(context);

  assert.deepEqual(calls.filter(([kind]) => kind === 'stop'), [['stop']]);
  assert.ok(calls.some((entry) => entry[0] === 'deck' && entry[1] === 'Local WAP training environment.'));
  assert.ok(calls.some((entry) => entry[0] === 'deck' && entry[1] === 'W13-A'));
  assert.deepEqual(
    assertions.map(({ name }) => name),
    ['Stop acknowledgement', 'Stop preserves deck', 'Stop recovery']
  );
});

test('Stop acknowledgement enforces the 500ms in-browser budget', async () => {
  const { context } = fixture();
  context.waves.stopNavigationMeasured = async () => ({
    status: 'The load was stopped.', acknowledgementMs: 500
  });
  await assert.rejects(
    RESILIENCE_SCENARIOS.find(({ id }) => id === 'RACE-NATIVE-002').run(context),
    /Stop acknowledgement took 500ms/
  );
});

test('invalid WMLC is rejected with the previous deck retained and a later deck recovers', async () => {
  const { calls, assertions, context } = fixture();
  context.waves.waitForStatus = async (text) => {
    calls.push(['status', text]);
    return { text: 'Deck parse failed: invalid WML', tone: 'error', displayed: true };
  };
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-003').run(context);
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'open'),
    [
      ['open', 'wap://localhost/'],
      ['open', 'wap://localhost/e2e/navigation/invalid-deck-a1/invalid.wmlc'],
      ['open', 'wap://localhost/examples/interop-check.wml']
    ]
  );
  assert.ok(calls.some(([kind, text]) => kind === 'status' && text === 'Deck parse failed:'));
  assert.equal(
    calls.filter(([kind, text]) => kind === 'deck' && text === 'Local WAP training environment.')
      .length,
    4
  );
  assert.ok(
    calls.some(
      ([kind, id, type]) =>
        kind === 'action-settled' && id === 'invalid-deck-a1' && type === 'navigation'
    )
  );
  assert.deepEqual(
    assertions.map(({ name }) => name),
    ['invalid deck rejection', 'invalid deck recovery']
  );
});

test('invalid deck scenario rejects a non-error presentation', async () => {
  const { context } = fixture();
  context.waves.waitForStatus = async () => ({
    text: 'Deck parse failed: invalid',
    tone: 'success',
    displayed: true
  });
  await assert.rejects(
    RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-003').run(context),
    /error tone/
  );
});

test('invalid deck scenario rejects a changed viewport before recovery', async () => {
  const { calls, context } = fixture();
  let reads = 0;
  context.waves.waitForDeckText = async () => (++reads < 3 ? 'prior deck' : 'changed deck');
  context.waves.waitForStatus = async () => ({
    text: 'Deck parse failed: invalid',
    tone: 'error',
    displayed: true
  });
  await assert.rejects(
    RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-003').run(context),
    /preserve the committed viewport/
  );
  assert.equal(calls.filter(([kind]) => kind === 'open').length, 2);
});

test('native timeout preserves the prior deck, reports its category, and recovers', async () => {
  const { calls, assertions, context } = fixture();
  context.waves.waitForStatus = async () => ({ text: 'Fetch failed: gateway timed out', tone: 'error', displayed: true });
  context.waves.readNavigationFailure = async () => ({ title: 'gateway · GATEWAY_TIMEOUT', correlation: 'Request req-123', displayed: true });
  context.origin.readAction = async (id) => ({ actionID: id, kind: 'navigation', count: 2, phase: 'received' });
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-004').run(context);
  assert.ok(calls.some(([kind, id, type, phase]) => kind === 'action-phase' && id === 'timeout-native-004-a1' && type === 'navigation' && phase === 'received'));
  assert.ok(calls.some(([kind, url]) => kind === 'open' && url === 'wap://localhost/examples/interop-check.wml'));
  assert.deepEqual(assertions.map(({ name }) => name), ['native timeout status', 'native timeout category', 'native timeout frame', 'native timeout rejection', 'native timeout recovery']);
});

test('native timeout scenario rejects the wrong error category', async () => {
  const { context } = fixture();
  context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
  context.waves.readNavigationFailure = async () => ({ title: 'connection · TRANSPORT_UNAVAILABLE', correlation: 'Request req-123', displayed: true });
  await assert.rejects(RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-004').run(context), /GATEWAY_TIMEOUT/);
});

test('native timeout scenario rejects requests beyond the attempt bound', async () => {
  const { context } = fixture();
  context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
  context.waves.readNavigationFailure = async () => ({ title: 'gateway · GATEWAY_TIMEOUT', correlation: 'Request req-123', displayed: true });
  context.origin.readAction = async (id) => ({ actionID: id, kind: 'navigation', count: 3, phase: 'received' });
  await assert.rejects(RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-004').run(context), /attempt bound/);
});

test('Back interrupts a slow request and retains the previous committed deck', async () => {
  const { calls, assertions, context } = fixture();
  context.waves.goBack = async () => calls.push(['back']);
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'RACE-NATIVE-003').run(context);
  assert.ok(calls.some(([kind]) => kind === 'back'));
  assert.deepEqual(assertions.map(({ name }) => name), ['Back interrupts slow navigation']);
});

test('new addresses replace two slow navigations and remain after both settle', async () => {
  const { calls, assertions, context } = fixture();
  context.waves.replaceWapUrl = async (address) => calls.push(['replace', address]);
  await RESILIENCE_SCENARIOS.find(({ id }) => id === 'RACE-NATIVE-004').run(context);
  assert.equal(calls.filter(([kind]) => kind === 'replace').length, 2);
  assert.equal(calls.filter(([kind]) => kind === 'action-settled').length, 2);
  assert.deepEqual(assertions.map(({ name }) => name), ['new address supersedes slow navigations']);
});

test('response failures retain the prior deck and recover on both transports', async () => {
  for (const [id, title] of [
    ['FAIL-NATIVE-001', 'connection · TRANSPORT_UNAVAILABLE'],
    ['FAIL-NATIVE-002', 'response · PAYLOAD_TOO_LARGE'],
    ['FAIL-NATIVE-003', 'gateway · PROTOCOL_ERROR'],
    ['FAIL-NATIVE-004', 'gateway · GATEWAY_TIMEOUT']
  ]) {
    const { calls, context } = fixture();
    context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
    context.waves.readNavigationFailure = async () => ({ title, correlation: 'Request req-123', displayed: true });
    const scenario = RESILIENCE_SCENARIOS.find((item) => item.id === id);
    assert.ok(scenario, `missing ${id}`);
    await scenario.run(context);
    assert.ok(calls.some(([kind]) => kind === 'action-settled-bounded'));
    assert.ok(calls.some(([kind, text]) => kind === 'deck' && text === 'W13-A'));
  }
});

test('response failure scenario rejects wrong category and changed frame', async () => {
  const scenario = RESILIENCE_SCENARIOS.find(({ id }) => id === 'FAIL-NATIVE-002');
  {
    const { context } = fixture();
    context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
    context.waves.readNavigationFailure = async () => ({ title: 'gateway · GATEWAY_TIMEOUT', correlation: 'Request req-123', displayed: true });
    await assert.rejects(scenario.run(context), /unexpected failure category/);
  }
  {
    const { context } = fixture();
    context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
    context.waves.readNavigationFailure = async () => ({ title: 'response · PAYLOAD_TOO_LARGE', correlation: 'Request req-123', displayed: true });
    let reads = 0;
    context.waves.waitForDeckText = async () => (++reads < 3 ? 'prior deck' : 'changed deck');
    await assert.rejects(scenario.run(context), /preserve the committed viewport/);
  }
});

test('interrupted Kannel response accepts the two observed transport failures', async () => {
  const scenario = RESILIENCE_SCENARIOS.find(({ id }) => id === 'FAIL-NATIVE-003');
  for (const title of ['gateway · PROTOCOL_ERROR', 'connection · TRANSPORT_UNAVAILABLE']) {
    const { context } = fixture();
    context.waves.waitForStatus = async () => ({ tone: 'error', displayed: true });
    context.waves.readNavigationFailure = async () => ({ title, correlation: 'Request req-123', displayed: true });
    await scenario.run(context);
  }
});

test('native script failure stays visible and a later navigation recovers', async () => {
  const { context, calls, assertions } = fixture();
  context.waves.waitForScriptFailure = async () => { calls.push(['script-failure']); return 'Script error (host binding error): loader: script unit not registered'; };
  context.waves.waitForScriptFailureCleared = async () => { calls.push(['script-cleared']); };
  const scenario = RESILIENCE_SCENARIOS.find(({ id }) => id === 'ERR-NATIVE-005');
  assert.ok(scenario, 'missing native script failure scenario');
  await scenario.run(context);
  assert.ok(calls.some(([kind]) => kind === 'script-failure'));
  const recovery = calls.findIndex(([kind, address]) => kind === 'open' && address === 'wap://localhost/examples/interop-check.wml');
  assert.ok(recovery >= 0);
  // The error stays on the strip until the next deck loads.
  assert.ok(calls.findIndex(([kind]) => kind === 'script-cleared') > recovery);
  assert.equal(assertions.at(-1).name, 'native script failure recovery');
});

for (const [id, mode, expected, swapped] of [
  ['WIRE-NATIVE-001', 'malformed', 'WBXML_DECODE_FAILED', 'UNSUPPORTED_CONTENT_TYPE'],
  ['WIRE-NATIVE-002', 'unsupported', 'UNSUPPORTED_CONTENT_TYPE', 'WBXML_DECODE_FAILED']
]) {
  test(`${id} checks the wire category, retained viewport, recovery and Back`, async () => {
    const { context, calls } = fixture();
    const scenario = RESILIENCE_SCENARIOS.find((item) => item.id === id);
    context.waves.waitForStatus = async (prefix) => {
      assert.equal(prefix, 'Deck parse failed:');
      return { displayed: true, tone: 'error' };
    };
    const failure = (code) => ({ displayed: true, title: `decode · ${code}`, correlation: 'Request req-123' });
    context.waves.readNavigationFailure = async () => failure(expected);
    await scenario.run(context);
    const home = 'Local WAP training environment.';
    assert.deepEqual(calls.filter(([kind]) => ['http-open', 'deck', 'back'].includes(kind)), [
      ['deck', home], ['deck', home],
      ['http-open', context.origin.controlledFailureUrl(`${id.toLowerCase()}-a1`, mode)],
      ['deck', home], ['http-open', context.origin.controlledRecoveryUrl()],
      ['deck', 'W13-A'], ['back'], ['deck', home]
    ]);
    context.waves.readNavigationFailure = async () => failure(swapped);
    await assert.rejects(scenario.run(context), /unexpected failure category/);
  });
}
