import assert from 'node:assert/strict';
import test from 'node:test';

import { AUTHENTICATION_SCENARIOS } from './authentication.mjs';

function fixture() {
  const calls = [];
  const username = 'e2e_auth_case';
  const pin = '4927';
  const waves = {
    async launchWaves() {
      calls.push(['launch']);
    },
    async dismissWelcome() {
      calls.push(['dismiss']);
    },
    async openWapUrl(value) {
      calls.push(['open', value]);
    },
    async waitForDeckText(value) {
      calls.push(['deck', value]);
      if (value === `User ${username} created.`) return value;
      if (value === `Authenticated as ${username}.`) return `${value} Open Portal`;
      if (value.startsWith('Welcome')) return `${value} Session: ephemeral`;
      if (/^\*+$/.test(value)) return `PIN: ${value}`;
      return value;
    },
    async focusViewport() {
      calls.push(['focus']);
    },
    async typeText(value) {
      calls.push(['type', value]);
    },
    async pressKeyboardKey(value) {
      calls.push(['key', value]);
    },
    async liveAnnouncementMatches(expected) {
      calls.push(['announcement', expected]);
      return ['Editing private input.', 'Error: username: Characters not allowed in this field.'].includes(expected);
    },
    async waitForStatus(value) {
      calls.push(['status', value]);
      return { text: value, tone: 'neutral', displayed: true };
    },
    async waitForAnnouncement(value) {
      calls.push(['echo', value]);
      return value;
    },
    async pressSoftkey(value) {
      calls.push(['softkey', value]);
    },
    async typeFinalCharacterAndSubmitInOneTask(value, mode) {
      calls.push(['burst', value, mode]);
    },
    async readSanitizedAddress() {
      return 'wap://localhost/register';
    },
    async waitForAddress(value) {
      return value;
    },
    async withEphemeralAddress(callback) {
      return callback('wap://localhost/portal?sid=ephemeral-secret');
    }
  };
  const assertions = [];
  return {
    calls,
    assertions,
    context: {
      waves,
      signal: new AbortController().signal,
      testData: {
        username,
        pin,
        actionID: 'auth-case-a1',
        seedActionID: 'seed-case-a1'
      },
      origin: {
        async readCounter(name) {
          calls.push(['counter', name]);
          return name === 'login_failure_total' ? 2 : 5;
        },
        async seedAccount(value) {
          calls.push(['seed', value.actionID]);
        },
        async waitForActionExactlyOnce(id, value) {
          calls.push(['receipt', id, value.kind]);
          return { quiescenceMs: 500 };
        },
        async waitForExactlyOne(name, before) {
          calls.push(['increment', name, before]);
          return { quiescenceMs: 500 };
        },
        async waitForUnchanged(name, before) {
          calls.push(['unchanged', name, before]);
          return { quiescenceMs: 500 };
        },
        async verifySessionInvalidated(value) {
          calls.push(['invalidated', value]);
        }
      },
      recordAssertion(name, details) {
        assertions.push({ name, details });
      },
      observe(value) {
        calls.push(['observe', value]);
      }
    }
  };
}

test('authentication success assertions tolerate visual hard wraps but reject error decks', async () => {
  const { context } = fixture();
  const originalWait = context.waves.waitForDeckText;
  context.waves.waitForDeckText = async (value) => {
    if (value === 'User e2e_auth_case created.') {
      return 'User e2e_auth_\ncase created.';
    }
    return originalWait(value);
  };
  await AUTHENTICATION_SCENARIOS[0].run(context);
});

test('authentication registry contains the four independent P0 regressions', () => {
  assert.deepEqual(
    AUTHENTICATION_SCENARIOS.map(({ id }) => id),
    ['AUTH-NATIVE-001A', 'AUTH-NATIVE-001B', 'AUTH-NATIVE-002A', 'AUTH-NATIVE-002B']
  );
  assert.ok(AUTHENTICATION_SCENARIOS.every(({ secretBearing }) => secretBearing));
});

test('deterministic registration submits the final PIN digit and Enter in one task', async () => {
  const { calls, context } = fixture();
  await AUTHENTICATION_SCENARIOS[0].run(context);
  assert.ok(
    calls.some((entry) => entry[0] === 'burst' && entry[1] === '7' && entry[2] === 'enter')
  );
  assert.ok(
    calls.some((entry) => entry[0] === 'echo' && entry[1] === 'Keyboard: down')
  );
  const focusMove = calls.findIndex(
    (entry) => entry[0] === 'key' && entry[1] === 'ArrowDown'
  );
  const focusSettled = calls.findIndex(
    (entry) => entry[0] === 'echo' && entry[1] === 'Keyboard: down'
  );
  const pinPrefix = calls.findIndex((entry) => entry[0] === 'type' && entry[1] === '492');
  assert.ok(focusMove < focusSettled && focusSettled < pinPrefix);
  assert.ok(calls.some((entry) => entry[0] === 'receipt' && entry[2] === 'register'));
  assert.ok(
    calls.some((entry) => entry[0] === 'deck' && entry[1] === 'User e2e_auth_case created.')
  );
  assert.ok(
    calls.some((entry) => entry[0] === 'increment' && entry[1] === 'register_success_total')
  );
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'observe').map(([, value]) => value.phase),
    [
      'engine-ready',
      'deck-ready',
      'form-ready',
      'ui-dispatched',
      'response-rendered',
      'origin-confirmed'
    ]
  );
});

test('ordinary registration uses WebDriver Enter after the full masked PIN', async () => {
  const { calls, context } = fixture();
  await AUTHENTICATION_SCENARIOS[1].run(context);
  const edits = calls.filter(([kind]) => kind === 'type').slice(1);
  assert.ok(edits.map(([, value]) => value).join('') === context.testData.pin);
  assert.ok(calls.filter(([kind, value]) => kind === 'announcement' && value === 'Editing private input.').length === edits.length);
  assert.ok(calls.some((entry) => entry[0] === 'key' && entry[1] === 'Enter'));
  assert.ok(!calls.some((entry) => entry[0] === 'burst'));
});

test('ordinary registration rejects a non-neutral live announcement before submission', async () => {
  const { calls, context } = fixture();
  context.waves.liveAnnouncementMatches = async (message) => message.startsWith('Error: username:');
  await assert.rejects(AUTHENTICATION_SCENARIOS[1].run(context), /neutral live announcement/);
  assert.ok(!calls.some(([kind, value]) => kind === 'key' && value === 'Enter'));
});

test('deterministic login seeds independently and submits final PIN digit with Select', async () => {
  const { calls, context } = fixture();
  await AUTHENTICATION_SCENARIOS[2].run(context);
  assert.ok(calls.some((entry) => entry[0] === 'seed' && entry[1] === 'seed-case-a1'));
  assert.ok(calls.some((entry) => entry[0] === 'burst' && entry[2] === 'select'));
  assert.ok(
    calls.some(
      (entry) => entry[0] === 'deck' && entry[1] === 'Authenticated as e2e_auth_case.'
    )
  );
  assert.ok(calls.some((entry) => entry[0] === 'increment' && entry[1] === 'login_success_total'));
  assert.ok(calls.some((entry) => entry[0] === 'unchanged' && entry[1] === 'login_failure_total'));
  assert.ok(calls.some((entry) => entry[0] === 'invalidated'));
});

test('ordinary login submits with physical Select and invalidates its live session', async () => {
  const { calls, context, assertions } = fixture();
  await AUTHENTICATION_SCENARIOS[3].run(context);
  assert.ok(calls.some((entry) => entry[0] === 'softkey' && entry[1] === 'select'));
  assert.ok(assertions.some(({ name }) => name === 'session invalidation'));
  assert.ok(assertions.some(({ name }) => name === 'login aggregate metrics'));
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'observe').map(([, value]) => value.phase),
    [
      'engine-ready',
      'deck-ready',
      'form-ready',
      'ui-dispatched',
      'response-rendered',
      'origin-confirmed',
      'session-invalidated'
    ]
  );
});
