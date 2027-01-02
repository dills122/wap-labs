import assert from 'node:assert/strict';

async function prepare(context) {
  await context.waves.launchWaves();
  await context.waves.dismissWelcome();
  context.observe({ phase: 'engine-ready' });
}

function pass(context, name, details) {
  context.recordAssertion(name, details);
}

const boot = Object.freeze({
  id: 'BOOT-NATIVE-001',
  suite: 'smoke',
  name: 'Cold native launch reaches network-ready state',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    pass(
      context,
      'native startup',
      'production frontend reached a ready boot phase in Network mode'
    );
  }
});

const transport = Object.freeze({
  id: 'TRN-NATIVE-001',
  suite: 'smoke',
  name: 'Gateway home deck renders through the native transport',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/');
    const text = await context.waves.waitForDeckText('Local WAP training environment.');
    context.observe({ phase: 'deck-ready', address: await context.waves.readSanitizedAddress() });
    assert.match(text, /Open Menu/);
    await context.waves.waitForAddress('wap://localhost/');
    await context.waves.waitForCanvasPaint();
    pass(
      context,
      'gateway deck render',
      'canonical gateway home rendered through native WSP/WBXML'
    );
  }
});

const navigation = Object.freeze({
  id: 'NAV-NATIVE-001',
  suite: 'smoke',
  name: 'Card and external-deck navigation use production softkeys',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/');
    await context.waves.waitForDeckText('Open Menu');
    context.observe({ phase: 'deck-ready', address: await context.waves.readSanitizedAddress() });
    await context.waves.pressSoftkey('select');
    context.observe({ phase: 'ui-dispatched' });
    const menu = await context.waves.waitForDeckText('1. Login');
    assert.match(menu, /2\. Register/);
    for (let index = 0; index < 3; index += 1) {
      await context.waves.pressSoftkey('down');
    }
    await context.waves.pressSoftkey('select');
    const example = await context.waves.waitForDeckText('This is a static WML');
    assert.match(example, /sample deck\./);
    const address = await context.waves.waitForAddress('wap://localhost/examples/index.wml');
    context.observe({ phase: 'response-rendered', address });
    pass(
      context,
      'visible navigation',
      'card navigation and external deck load completed through softkeys'
    );
  }
});

const hybridBack = Object.freeze({
  id: 'NAV-NATIVE-002',
  suite: 'smoke',
  name: 'Back restores host deck history before same-deck card history',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/');
    await context.waves.waitForDeckText('Open Menu');
    await context.waves.pressSoftkey('select');
    await context.waves.waitForDeckText('1. Login');
    for (let index = 0; index < 3; index += 1) {
      await context.waves.pressSoftkey('down');
    }
    await context.waves.pressSoftkey('select');
    await context.waves.waitForDeckText('This is a static WML');
    await context.waves.waitForAddress('wap://localhost/examples/index.wml');
    const before = await context.origin.readCounter('requests_total', {
      signal: context.signal
    });

    await context.waves.goBack();
    await context.waves.waitForDeckText('1. Login');
    await context.waves.waitForAddress('wap://localhost/');
    pass(context, 'host Back restore', 'Back restored the prior gateway deck and menu card');

    await context.waves.goBack();
    await context.waves.waitForDeckText('Local WAP training environment.');
    await context.waves.waitForAddress('wap://localhost/');
    const result = await context.origin.waitForExactlyOne('requests_total', before, {
      signal: context.signal
    });
    pass(
      context,
      'hybrid Back request bound',
      `host Back fetched once while same-deck Back stayed local through ${result.quiescenceMs}ms quiescence`
    );
  }
});

const reload = Object.freeze({
  id: 'NAV-NATIVE-003',
  suite: 'smoke',
  name: 'Reload fetches once without duplicating host history',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/');
    await context.waves.waitForDeckText('Local WAP training environment.');
    await context.waves.openWapUrl('wap://localhost/examples/interop-check.wml');
    await context.waves.waitForDeckText('W13-A');
    const before = await context.origin.readCounter('requests_total', {
      signal: context.signal
    });

    await context.waves.reload();
    await context.waves.waitForDeckText('W13-A');
    await context.waves.waitForAddress('wap://localhost/examples/interop-check.wml');
    const result = await context.origin.waitForExactlyOne('requests_total', before, {
      signal: context.signal
    });
    pass(
      context,
      'Reload request bound',
      `Reload produced one origin request through ${result.quiescenceMs}ms quiescence`
    );

    await context.waves.goBack();
    await context.waves.waitForDeckText('Local WAP training environment.');
    await context.waves.waitForAddress('wap://localhost/');
    pass(
      context,
      'Reload history integrity',
      'one Back returned to the prior deck instead of a duplicate reloaded entry'
    );
  }
});

const errorRecovery = Object.freeze({
  id: 'ERR-NATIVE-001',
  suite: 'smoke',
  name: 'Invalid address failure is visible and recoverable',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/');
    await context.waves.waitForDeckText('Local WAP training environment.');
    context.observe({ phase: 'deck-ready', address: await context.waves.readSanitizedAddress() });
    await context.waves.submitAddress('not a url');
    context.observe({ phase: 'ui-dispatched' });
    const status = await context.waves.waitForStatus('Fetch failed:');
    assert.equal(status.displayed, true, 'invalid request status must be visible');
    assert.equal(status.tone, 'error', 'invalid request status must use the visible error tone');
    assert.match(status.text, /INVALID_REQUEST|invalid|URL/i);
    context.observe({ phase: 'response-rendered' });
    pass(context, 'deterministic failure', 'invalid address surfaced a bounded visible error');
    context.observe({ phase: 'recovery-ready' });
    await context.waves.openWapUrl('wap://localhost/');
    context.observe({ phase: 'recovery-dispatched' });
    await context.waves.waitForDeckText('Local WAP training environment.');
    const address = await context.waves.waitForAddress('wap://localhost/');
    context.observe({ phase: 'recovered', address });
    pass(
      context,
      'failure recovery',
      'a later native gateway load restored the canonical home deck'
    );
  }
});

const requestBound = Object.freeze({
  id: 'REQ-NATIVE-001',
  suite: 'smoke',
  name: 'One navigation action produces one origin request',
  secretBearing: false,
  async run(context) {
    await prepare(context);
    await context.waves.openWapUrl('wap://localhost/examples/interop-check.wml');
    await context.waves.waitForDeckText('W13-A');
    context.observe({ phase: 'deck-ready', address: await context.waves.readSanitizedAddress() });
    const before = await context.origin.readCounter('requests_total', { signal: context.signal });
    await context.waves.pressSoftkey('select');
    context.observe({ phase: 'ui-dispatched' });
    await context.waves.waitForAddress('wap://localhost/examples/interop-check.wml');
    await context.waves.waitForDeckText('W13-A');
    context.observe({
      phase: 'response-rendered',
      address: await context.waves.readSanitizedAddress()
    });
    const result = await context.origin.waitForExactlyOne('requests_total', before, {
      signal: context.signal
    });
    context.observe({
      phase: 'origin-confirmed',
      address: await context.waves.readSanitizedAddress()
    });
    pass(
      context,
      'successful navigation request bound',
      `one navigation produced one origin request through ${result.quiescenceMs}ms derived retry-horizon quiescence`
    );
  }
});

const postHistory = Object.freeze({
  id: 'NAV-NATIVE-004',
  suite: 'smoke',
  name: 'Back replays a POST after a failed navigation',
  secretBearing: false,
  async run(context) {
    const actionID = 'history-native-001-a1';
    const base = `wap://localhost/e2e/history/${actionID}/`;
    await prepare(context);
    await context.waves.openWapUrl(`${base}form.wml`);
    await context.waves.waitForDeckText('History form ready');
    context.observe({ phase: 'deck-ready' });
    await context.waves.pressSoftkey('select');
    await context.waves.waitForDeckText('History POST accepted');
    await context.waves.waitForAddress(`${base}posted.wml`);
    await context.origin.waitForActionExactlyOnce(actionID, { kind: 'navigation', signal: context.signal });
    context.observe({ phase: 'origin-confirmed' });
    await context.waves.pressSoftkey('select');
    const prior = await context.waves.waitForDeckText('History next deck');
    await context.waves.waitForAddress(`${base}next.wml`);
    await context.waves.pressSoftkey('select');
    const status = await context.waves.waitForStatus('Deck parse failed:');
    assert.equal(status.displayed, true, 'invalid deck failure must be visible');
    assert.equal(status.tone, 'error', 'invalid deck failure must use the error tone');
    assert.equal(await context.waves.waitForDeckText('History next deck'), prior, 'failure must preserve the next deck');
    await context.origin.waitForActionSettledExactlyOnce('post-history-failure-a1', {
      kind: 'navigation', phases: ['success'], signal: context.signal
    });
    context.observe({ phase: 'recovery-ready' });
    await context.waves.goBack();
    await context.waves.waitForDeckText('History POST accepted');
    await context.waves.waitForAddress(`${base}posted.wml`);
    const replay = await context.origin.readAction(actionID, { signal: context.signal });
    assert.equal(replay.kind, 'navigation');
    assert.equal(replay.phase, 'success', 'replayed POST must contain the original field values');
    assert.equal(replay.count, 2, 'Back must send exactly one replayed POST');
    context.observe({ phase: 'response-rendered' });
    await context.waves.goBack();
    await context.waves.waitForDeckText('History form ready');
    await context.waves.waitForAddress(`${base}form.wml`);
    const settled = await context.origin.waitForActionSettledWithinBound(actionID, {
      kind: 'navigation', phases: ['success'], maxCount: 2, signal: context.signal
    });
    assert.equal(settled.count, 2, 'no further POST may follow Back to the form');
    context.observe({ phase: 'recovered' });
    pass(context, 'POST history recovery', 'one original POST and one exact-field Back replay remained bounded after a failed navigation');
  }
});

const formRecovery = Object.freeze({
  id: 'FORM-NATIVE-001',
  suite: 'smoke',
  name: 'Failed Load and Retry protect the draft until Return restores form editing',
  secretBearing: false,
  async run(context) {
    const { waves, origin, signal } = context;
    const form = 'wap://localhost/examples/preferences.wml';
    await prepare(context);
    await waves.openWapUrl(form);
    await waves.waitForDeckText('[Alias: GUEST]');
    await waves.pressFocusedKey('X');
    const draft = await waves.waitForDeckText('[Alias: GUESTX]');
    context.observe({ phase: 'form-ready' });

    await waves.openWapUrl('wap://localhost/e2e/navigation/form-recovery-a1/invalid.wmlc');
    await waves.waitForStatus('Deck parse failed:');
    const first = await waves.readNavigationFailure();
    assert.ok(first.displayed && first.correlation);
    const before = await origin.readCounter('requests_total', { signal });
    context.observe({ phase: 'recovery-ready' });
    await waves.pressFocusedKey('Q');
    assert.equal(await waves.waitForDeckText('Layout: Compact'), draft, 'Failed Load leaked typing into the form');
    await waves.retryNavigation();
    await waves.waitForStatus('Deck parse failed:');
    const retry = await waves.readNavigationFailure();
    assert.ok(retry.displayed && retry.correlation !== first.correlation);
    await waves.pressFocusedKey('Y');
    assert.equal(await waves.waitForDeckText('Layout: Compact'), draft, 'Retry leaked typing into the form');
    await waves.clickNavigationErrorTitle();
    await waves.pressFocusedKey('K');
    assert.equal(await waves.waitForDeckText('Layout: Compact'), draft, 'Error heading leaked typing into the form');

    assert.ok(await waves.isErrorToastVisible(), 'Exercise Return while the retry error is visible');
    await waves.returnToDeck();
    await waves.waitForAddress(form);
    // Sample immediately. Waiting for dismissal would let the error expire on its own.
    assert.equal(await waves.isErrorToastVisible(), false, 'Return left the retry error on the form');
    await waves.pressFocusedKey('Z');
    await waves.waitForDeckText('[Alias: GUESTXZ]');
    await waves.pressSoftkey('down');
    await waves.pressSoftkey('select');
    await waves.pressFocusedKey('ArrowDown');
    await waves.waitForDeckText('[Layout: Roomy]');
    await waves.pressFocusedKey('Escape');
    await waves.waitForDeckText('[Layout: Compact]');
    await waves.pressSoftkey('select');
    await waves.pressFocusedKey('ArrowDown');
    await waves.waitForDeckText('[Layout: Roomy]');
    await waves.pressSoftkey('select');
    await waves.pressSoftkey('down');
    await waves.pressSoftkey('select');
    await waves.waitForDeckText('Alias: GUESTXZ Layout: roomy');
    await waves.goBack();
    await waves.waitForDeckText('[Alias: GUESTXZ] Layout: [Layout: Roomy]');
    context.observe({ phase: 'recovered' });
    await origin.waitForExactlyOne('requests_total', before, { signal });
    context.observe({ phase: 'origin-confirmed' });
    pass(context, 'form recovery and selection', 'Only Retry fetched while Return, edit, review and Back stayed local');
  }
});

export const CORE_SCENARIOS = Object.freeze([
  boot,
  transport,
  navigation,
  hybridBack,
  reload,
  postHistory,
  formRecovery,
  errorRecovery,
  requestBound
]);
