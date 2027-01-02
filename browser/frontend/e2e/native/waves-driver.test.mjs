import assert from 'node:assert/strict';
import test from 'node:test';

import { createWavesDriver } from './waves-driver.mjs';

function element(overrides = {}) {
  const defaults = {
    async click() {},
    async clear() {},
    async sendKeys() {},
    async getAttribute() {
      return '';
    },
    async isDisplayed() {
      return true;
    }
  };
  // Keeps a getter a getter, so that a test can change what an element says.
  return Object.defineProperties(defaults, Object.getOwnPropertyDescriptors(overrides));
}

function fixture({ initialNavigationAction = 'go', controlledHttpBase, recoveryMessages } = {}) {
  const calls = [];
  const waits = [];
  let navigationAction = initialNavigationAction;
  let navigationReadsUntilIdle = 0;
  let engineActionState = 'idle';
  let engineActionReadsUntilIdle = 0;
  let statusText = recoveryMessages ? 'Fetch failed: invalid address' : 'Ready. WAP gateway responded at wap://localhost/';
  const elements = new Map([
    ['body', element({
      getAttribute: async (name) => {
        calls.push(['getAttribute', 'body', name]);
        if (name === 'data-boot-phase') return 'engine-ready';
        if (name !== 'data-engine-action-state') return '';
        const observed = engineActionState;
        if (engineActionState === 'busy' && engineActionReadsUntilIdle > 0) {
          engineActionReadsUntilIdle -= 1;
          if (engineActionReadsUntilIdle === 0) engineActionState = 'idle';
        }
        return observed;
      }
    })],
    ['#run-mode', element({ getAttribute: async () => 'network' })],
    ['#welcome-help-panel', element({ isDisplayed: async () => false })],
    ['#btn-connect-network', element({ click: async () => calls.push(['click', 'connect']) })],
    ['#fetch-url', element({
      click: async () => calls.push(['click', 'address']),
      clear: async () => calls.push(['clear', 'address']),
      sendKeys: async (value) => calls.push(['sendKeys', 'address', value]),
      getAttribute: async () => 'wap://localhost/path?token=secret#card'
    })],
    ['#btn-fetch-url', element({
      click: async () => {
        calls.push(['click', navigationAction]);
        if (navigationAction === 'stop') {
          navigationAction = 'go';
          engineActionState = 'idle';
          statusText = 'Navigation stopped.';
        } else {
          navigationAction = 'stop';
          navigationReadsUntilIdle = 1;
          engineActionState = 'busy';
        }
      },
      getAttribute: async (name) => {
        calls.push(['getAttribute', '#btn-fetch-url', name]);
        if (name !== 'data-navigation-action') return '';
        const observed = navigationAction;
        if (navigationAction === 'stop' && navigationReadsUntilIdle > 0) {
          navigationReadsUntilIdle -= 1;
          if (navigationReadsUntilIdle === 0) {
            navigationAction = 'go';
            engineActionState = 'idle';
          }
        }
        return observed;
      }
    })],
    ['#btn-back', element({ click: async () => {
      calls.push(['click', 'back']);
      engineActionState = 'busy';
      engineActionReadsUntilIdle = 1;
    } })],
    ['#btn-reload', element({ click: async () => {
      calls.push(['click', 'reload']);
      engineActionState = 'busy';
      engineActionReadsUntilIdle = 1;
    } })],
    ['#viewport', element({
      click: async () => calls.push(['click', 'viewport']),
      sendKeys: async (value) => calls.push(['sendKeys', 'viewport', value])
    })],
    ['#btn-up', element({ click: async () => calls.push(['click', 'up']) })],
    ['#btn-enter', element({ click: async () => calls.push(['click', 'select']) })],
    ['#btn-down', element({ click: async () => calls.push(['click', 'down']) })],
    ['#live-announcer', element({ text: 'Keyboard: down' })],
    ['#status', element({
      getAttribute: async (name) =>
        name === 'data-level' ? (recoveryMessages ? 'error' : 'routine') : null
    })],
    ['#status #status-root', element({
      get text() { return statusText; },
      isDisplayed: async () => !recoveryMessages
    })],
    ['#navigation-error-message', element({
      text: recoveryMessages?.text,
      isDisplayed: async () => recoveryMessages?.visible ?? false
    })]
  ]);
  const driver = {
    async findElement(selector) {
      calls.push(['find', selector]);
      const found = elements.get(selector);
      if (!found) throw new Error(`missing ${selector}`);
      return found;
    },
    async executeScript(script, ...arguments_) {
      calls.push(['script', script, ...arguments_]);
      if (script.includes('return window.__wavesNativeStopTiming?.elapsedMs')) return 42;
      if (script.includes('return document.activeElement')) return arguments_[0];
      if (script.includes('textContent')) return arguments_[0].text ?? 'Rendered deck text';
      return '';
    }
  };
  const page = createWavesDriver({
    driver,
    controlledHttpBase,
    selector: (value) => value,
    waitUntil: async (condition, options) => {
      waits.push(options?.description);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const observed = await condition();
        if (observed) return observed;
      }
      throw new Error('condition did not pass');
    }
  });
  return { calls, page, waits };
}

test('focused keys use WebDriver actions without looking up or refocusing the deck', async () => {
  const sent = [];
  const driver = {
    findElement: assert.fail,
    executeScript: assert.fail,
    actions: () => ({
      sendKeys: (key) => ({ perform: async () => sent.push(key) })
    })
  };
  const page = createWavesDriver({
    driver,
    selector: (value) => value,
    waitUntil: assert.fail,
    keys: { ArrowDown: 'down', Escape: 'cancel' }
  });
  for (const key of ['X', 'ArrowDown', 'Escape']) await page.pressFocusedKey(key);
  assert.deepEqual(sent, ['X', 'down', 'cancel']);
});

test('controlled HTTP navigation accepts only approved paths at the configured loopback origin', async () => {
  const { page, calls } = fixture({ controlledHttpBase: 'http://127.0.0.1:1234/' });
  await page.openControlledHttpUrl('http://127.0.0.1:1234/e2e/recovery.wml');
  await page.openControlledHttpUrl('http://127.0.0.1:1234/e2e/navigation/fail-native-001-a1/interrupted.wmlc');
  await page.openControlledHttpUrl('http://127.0.0.1:1234/e2e/navigation/fail-native-002-a1/oversized.wmlc');
  assert.ok(
    calls.some(
      ([kind, target, value]) =>
        kind === 'sendKeys' &&
        target === 'address' &&
        value === 'http://127.0.0.1:1234/e2e/recovery.wml'
    )
  );
  for (const bad of [
    'http://127.0.0.1:9999/e2e/recovery.wml',
    'http://localhost:1234/e2e/recovery.wml',
    'http://user@127.0.0.1:1234/e2e/recovery.wml',
    'http://127.0.0.1:1234/e2e/recovery.wml?secret=1',
    'http://127.0.0.1:1234/register',
    'http://127.0.0.1:1234/e2e/navigation/fail-native-001-a1/interrupted.wmlc?x=1',
    'https://127.0.0.1:1234/e2e/recovery.wml',
    'http://127.0.0.1:1234/examples/interop-check.wml'
  ])
    await assert.rejects(page.openControlledHttpUrl(bad), /controlled HTTP origin/);
});

test('Stop timing measures in the document while clicking through WebDriver', async () => {
  const { page, calls } = fixture({ initialNavigationAction: 'stop' });
  assert.deepEqual(await page.stopNavigationMeasured(), {
    status: 'Navigation stopped.', acknowledgementMs: 42
  });
  const scripts = calls.filter(([kind]) => kind === 'script').map(([, script]) => script);
  assert.ok(scripts.some((script) => script.includes('MutationObserver')));
  assert.ok(scripts.some((script) => script.includes('return window.__wavesNativeStopTiming?.elapsedMs')));
  assert.ok(scripts.some((script) => script.includes('probe.observer.disconnect()')));
  assert.ok(calls.some(([kind, value]) => kind === 'click' && value === 'stop'));
});

test('controlled HTTP navigation rejects an untrusted configured base', async () => {
  const { page } = fixture({ controlledHttpBase: 'http://localhost:1234/' });
  await assert.rejects(
    page.openControlledHttpUrl('http://localhost:1234/e2e/recovery.wml'),
    /controlled HTTP origin/
  );
});

test('controlled HTTP navigation permits the bounded slow-body fixture', async () => {
  const { page, calls } = fixture({ controlledHttpBase: 'http://127.0.0.1:1234/' });
  await page.startControlledHttpUrl('http://127.0.0.1:1234/e2e/navigation/http-native-004-a1/slow-body.wml');
  assert.ok(calls.some(([kind, target, value]) => kind === 'sendKeys' && target === 'address' && value.endsWith('/slow-body.wml')));
  await assert.rejects(page.openControlledHttpUrl('http://127.0.0.1:1234/e2e/navigation/http-native-004-a1/slow-body.wml?x=1'), /controlled HTTP origin/);
});

function wrappedDeckFixture(value) {
  const driver = {
    async findElement(selector) {
      if (selector === '#btn-fetch-url') return element({ getAttribute: async () => 'go' });
      if (selector === 'body') return element({ getAttribute: async () => 'idle' });
      return element();
    },
    async executeScript(script) {
      return script.includes('textContent') ? value : '';
    }
  };
  return createWavesDriver({
    driver,
    selector: (selector) => selector,
    waitUntil: async (condition) => {
      const observed = await condition();
      if (!observed) throw new Error('condition did not pass');
      return observed;
    }
  });
}

test('a status is read from the strip, and is displayed there or, word for word, on the failure bar', async () => {
  const { page: ready } = fixture();
  assert.deepEqual(await ready.waitForStatus('Ready. '), {
    text: 'Ready. WAP gateway responded at wap://localhost/', tone: 'neutral', displayed: true
  });
  assert.equal(await ready.isErrorDisplayed(), false);
  const text = 'Fetch failed: invalid address';
  for (const [bar, displayed] of [
    [{ text, visible: false }, false],
    [{ text: 'Another error', visible: true }, false],
    [{ text, visible: true }, true]
  ]) {
    const { page } = fixture({ recoveryMessages: bar });
    assert.deepEqual(await page.waitForStatus('Fetch failed:'), { text, tone: 'error', displayed });
    assert.equal(await page.isErrorDisplayed(), displayed);
  }
});

test('native launch waits for the startup gateway probe before scenarios may navigate', async () => {
  const { page, waits } = fixture();

  await page.launchWaves();

  assert.deepEqual(waits, [
    'Waves engine-ready or deck-ready boot phase',
    'status text "Ready. WAP gateway responded at "'
  ]);
});

test('Waves interaction API drives address, viewport, keyboard, and softkeys by intent', async () => {
  const { calls, page } = fixture();

  await page.launchWaves();
  await page.dismissWelcome();
  await page.openWapUrl('wap://localhost/login');
  await page.waitForDeckText('Rendered deck text');
  await page.submitAddress('not a url');
  await page.focusViewport();
  await page.pressSoftkey('select');
  await page.pressKeyboardKey('Enter');
  await page.typeText('user1');
  await page.goBack();
  await page.reload();
  assert.equal(await page.readSanitizedAddress(), 'wap://localhost/path');

  assert.deepEqual(
    calls.filter(([kind]) => kind === 'click' || kind === 'sendKeys' || kind === 'clear'),
    [
      ['click', 'address'],
      ['clear', 'address'],
      ['sendKeys', 'address', 'wap://localhost/login'],
      ['click', 'go'],
      ['click', 'address'],
      ['clear', 'address'],
      ['sendKeys', 'address', 'not a url'],
      ['click', 'go'],
      ['click', 'viewport'],
      ['click', 'select'],
      ['sendKeys', 'viewport', 'Enter'],
      ['sendKeys', 'viewport', 'user1'],
      ['click', 'back'],
      ['click', 'reload']
    ]
  );
});

test('semantic deck waits require both expected content and a settled navigation', async () => {
  const { calls, page, waits } = fixture();

  await page.openWapUrl('wap://localhost/login');
  await page.waitForDeckText('Rendered deck text');

  assert.deepEqual(waits, [
    'navigation action "go"',
    'deck text "Rendered deck text"'
  ]);
  const clickIndex = calls.findIndex(([kind, target]) => kind === 'click' && target === 'go');
  const navigationReadIndexes = calls
    .map(([kind, , attribute], index) =>
      kind === 'getAttribute' && attribute === 'data-navigation-action' ? index : -1
    )
    .filter((index) => index >= 0);
  assert.ok(clickIndex >= 0);
  assert.equal(
    calls.some(([kind, script]) => kind === 'script' && script.includes('MutationObserver')),
    false
  );
  assert.ok(navigationReadIndexes.some((index) => index < clickIndex));
  assert.ok(navigationReadIndexes.filter((index) => index > clickIndex).length >= 2);
});

test('semantic status waits do not accept an in-flight navigation', async () => {
  const { calls, page, waits } = fixture();

  await page.submitAddress('wap://localhost/login');
  await page.waitForStatus('Ready. WAP gateway responded at ');

  assert.deepEqual(waits, ['status text "Ready. WAP gateway responded at "']);
  const clickIndex = calls.findIndex(([kind, target]) => kind === 'click' && target === 'go');
  const navigationReadsAfterClick = calls.filter(
    ([kind, , attribute], index) =>
      index > clickIndex && kind === 'getAttribute' && attribute === 'data-navigation-action'
  );
  assert.ok(navigationReadsAfterClick.length >= 2);
});

test('announcement waits read the live region, not the status, once a key has settled', async () => {
  const { calls, page, waits } = fixture();

  await page.goBack();
  assert.equal(await page.waitForAnnouncement('Keyboard: down'), 'Keyboard: down');
  await assert.rejects(page.waitForAnnouncement('Ready. WAP gateway responded at '), /did not pass/);

  assert.equal(waits[0], 'announcement "Keyboard: down"');
  const engineStateReads = calls.filter(
    ([kind, target, attribute]) =>
      kind === 'getAttribute' && target === 'body' && attribute === 'data-engine-action-state'
  );
  assert.ok(engineStateReads.length >= 2);
});

test('semantic deck waits do not accept content while a queued engine action is busy', async () => {
  const { calls, page } = fixture();

  await page.goBack();
  await page.waitForDeckText('Rendered deck text');

  const engineStateReads = calls.filter(
    ([kind, target, attribute]) =>
      kind === 'getAttribute' &&
      target === 'body' &&
      attribute === 'data-engine-action-state'
  );
  assert.ok(engineStateReads.length >= 2);
});

test('in-flight URL starts stop after dispatch so race scenarios can cancel it', async () => {
  const { page, waits } = fixture();

  await page.startWapUrl('wap://localhost/e2e/navigation/race/slow.wml');

  assert.deepEqual(waits, [
    'navigation action "go"',
    'navigation action "stop"'
  ]);
});

test('a replacement address is submitted with Enter while navigation is active', async () => {
  const { calls, page } = fixture({ initialNavigationAction: 'stop' });
  await page.replaceWapUrl('wap://localhost/examples/interop-check.wml');
  assert.deepEqual(calls.filter(([kind]) => kind === 'sendKeys'), [
    ['sendKeys', 'address', 'wap://localhost/examples/interop-check.wml'],
    ['sendKeys', 'address', 'Enter']
  ]);
});

test('Stop waits for an active navigation, cancels it, and waits for the idle state', async () => {
  const { calls, page, waits } = fixture({ initialNavigationAction: 'stop' });

  assert.equal(await page.stopNavigation(), 'Navigation stopped.');
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'click'),
    [['click', 'stop']]
  );
  assert.deepEqual(waits, [
    'navigation action "stop"',
    'navigation action "go"',
    'status text "Navigation stopped."'
  ]);
});

for (const submitWith of ['enter', 'select']) {
  test(`same-task input burst dispatches final key before ${submitWith}`, async () => {
    const { calls, page } = fixture();
    await page.typeFinalCharacterAndSubmitInOneTask('4', submitWith);

    const [, script, finalCharacter, submission] = calls.find(([kind]) => kind === 'script');
    assert.equal(finalCharacter, '4');
    assert.equal(submission, submitWith);
    assert.ok(script.indexOf('dispatchEvent(characterEvent)') < script.indexOf("submission === 'enter'"));
    assert.match(script, /viewport\.dispatchEvent\(submitEvent\)/);
    assert.match(script, /selectButton\.click\(\)/);
    assert.doesNotMatch(script, /await|setTimeout|Promise/);
  });
}

test('Waves interaction API validates intent values before WebDriver interaction', async () => {
  const { page } = fixture();
  await assert.rejects(page.pressSoftkey('middle'), /unknown Waves softkey/);
  await assert.rejects(
    page.typeFinalCharacterAndSubmitInOneTask('12', 'enter'),
    /one final character/
  );
  await assert.rejects(
    page.typeFinalCharacterAndSubmitInOneTask('4', 'click'),
    /submission must be enter or select/
  );
});

test('deck waits report the expected text through the semantic viewport text', async () => {
  const { page } = fixture();
  const text = await page.waitForDeckText('Rendered deck');
  assert.equal(text, 'Rendered deck text');
});

test('deck waits normalize visual row boundaries without joining words', async () => {
  const page = wrappedDeckFixture('Local WAP training\nenvironment.');
  assert.equal(
    await page.waitForDeckText('Local WAP training environment.'),
    'Local WAP training\nenvironment.'
  );
});

test('deck waits recognize identifiers hard-wrapped across visual rows', async () => {
  const page = wrappedDeckFixture('User: e2e_auth_native_\n001a_nonce');
  assert.equal(
    await page.waitForDeckText('e2e_auth_native_001a_nonce'),
    'User: e2e_auth_native_\n001a_nonce'
  );
});

test('waitForAddress compares only sanitized origin and path', async () => {
  const { page } = fixture();
  assert.equal(await page.waitForAddress('wap://localhost/path'), 'wap://localhost/path');
});

test('raw query-bearing addresses are scoped to an ephemeral callback', async () => {
  const { page } = fixture();
  const observed = await page.withEphemeralAddress(async (address) => address.includes('?token='));
  assert.equal(observed, true);
  await assert.rejects(page.withEphemeralAddress(null), /requires a callback/);
});

test('navigation failure exposes the displayed category and correlation', async () => {
  const values = new Map([
    ['#navigation-error-title', { text: 'gateway · GATEWAY_TIMEOUT', visible: true }],
    ['#navigation-correlation-id', { text: 'Request req-123', visible: true }]
  ]);
  const driver = {
    async findElement(selector) {
      const value = values.get(selector);
      return element({ value, isDisplayed: async () => value.visible });
    },
    async executeScript(_script, target) { return target.value.text; }
  };
  const page = createWavesDriver({ driver, selector: (value) => value, waitUntil: async () => {} });
  assert.deepEqual(await page.readNavigationFailure(), {
    title: 'gateway · GATEWAY_TIMEOUT', correlation: 'Request req-123', displayed: true
  });
  values.get('#navigation-error-title').visible = false;
  assert.equal((await page.readNavigationFailure()).displayed, false);
});

test('a script failure is an error that the strip shows, until another message takes its place', async () => {
  let level = 'error';
  let text = 'Script error (host binding error): script unit not registered';
  let visible = true;
  const elements = {
    '#status': element({ getAttribute: async (name) => name === 'data-level' ? level : null }),
    '#status #status-root': element({ get text() { return text; }, isDisplayed: async () => visible }),
    '#navigation-error-message': element({ text: '', isDisplayed: async () => false })
  };
  const page = createWavesDriver({
    driver: {
      findElement: async (selector) => elements[selector],
      executeScript: async (_script, target) => target.text
    },
    selector: (value) => value,
    waitUntil: async (condition) => {
      const value = await condition();
      if (!value) throw new Error('condition did not pass');
      return value;
    }
  });
  assert.match(await page.waitForScriptFailure(), /host binding error/);
  await assert.rejects(page.waitForScriptFailureCleared(), /condition did not pass/);
  visible = false;
  await assert.rejects(page.waitForScriptFailure(), /condition did not pass/);
  visible = true;
  level = 'notice';
  await assert.rejects(page.waitForScriptFailure(), /condition did not pass/);
  level = 'error';
  text = 'Error: something else';
  await assert.rejects(page.waitForScriptFailure(), /condition did not pass/);
  await page.waitForScriptFailureCleared();
});
