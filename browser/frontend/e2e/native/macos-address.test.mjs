import assert from 'node:assert/strict';
import test from 'node:test';

import { createAddressGestures } from './macos/address.mjs';

function fixture(overrides = {}) {
  const state = {
    active: true,
    key: true,
    first: true,
    doc: true,
    focused: false,
    length: 16,
    selected: 0,
    matches: false
  };
  const calls = [];
  let time = 0;
  const gestures = createAddressGestures(
    {
      read: () => ({ ...state }),
      activate: () => {
        calls.push('activate');
        state.key = true;
      },
      click: () => {
        calls.push('click');
        state.focused = true;
      },
      selectAll: () => {
        calls.push('select');
        state.selected = state.length;
      },
      erase: () => {
        calls.push('erase');
        state.length = state.selected = 0;
      },
      type: () => {
        calls.push('type');
        state.matches = true;
      },
      ...overrides
    },
    {
      now: () => time,
      sleep: async (ms) => {
        time += ms;
      },
      timeoutMs: 100,
      pollIntervalMs: 10
    }
  );
  const edit = async () => {
    await gestures.click();
    await gestures.clear();
    await gestures.sendKeys('wap://localhost/');
  };
  return { calls, state, edit };
}

test('a focused document and web responder can belong to a non-key window', async () => {
  const { calls, state, edit } = fixture();
  state.key = false;
  await edit();
  assert.deepEqual(calls, ['activate', 'click', 'select', 'erase', 'type']);
});

test('waits for native readiness and WebKit acknowledgements without repeating input', async () => {
  const pending = ['key', 'focused', 'selected', 'length', 'matches'];
  const { calls, state, edit } = fixture({
    read() {
      const result = { ...state };
      const next = pending[0];
      if (next && (next === 'length' ? !state.length : state[next])) {
        result[pending.shift()] = next === 'length' ? 16 : 0;
      }
      return result;
    }
  });
  state.key = false;
  await edit();
  assert.deepEqual(pending, []);
  assert.deepEqual(calls, ['activate', 'click', 'select', 'erase', 'type']);
});

test('an empty address needs no selection or Backspace', async () => {
  const { calls, state, edit } = fixture();
  state.length = 0;
  await edit();
  assert.deepEqual(calls, ['click', 'type']);
});

for (const [name, action, change, expected, error] of [
  ['non-key despite activation', 'activate', { key: false }, ['activate'], /key window/],
  ['click misses the field', 'click', {}, ['click'], /address focus/],
  ['click changes text', 'click', { focused: true, length: 0 }, ['click'], /changed/],
  ['inactive after click', 'click', { active: false, focused: true }, ['click'], /window/],
  ['document blurs', 'selectAll', { doc: false, selected: 16 }, ['click', 'selectAll'], /focus/],
  ['partial selection', 'selectAll', { selected: 5 }, ['click', 'selectAll'], /selection/],
  [
    'window lost after Cmd+A',
    'selectAll',
    { key: false, selected: 16 },
    ['click', 'selectAll'],
    /window/
  ],
  ['responder lost', 'selectAll', { first: false, selected: 16 }, ['click', 'selectAll'], /focus/],
  [
    'focus moves to handset',
    'selectAll',
    { focused: false, selected: 16 },
    ['click', 'selectAll'],
    /focus/
  ],
  ['no deletion', 'erase', {}, ['click', 'select', 'erase'], /empty/],
  ['incorrect replacement', 'type', {}, ['click', 'select', 'erase', 'type'], /replacement/]
]) {
  test(`halts before the next gesture on ${name}`, async () => {
    const { calls, state, edit } = fixture({
      [action]() {
        calls.push(action);
        Object.assign(state, change);
      }
    });
    if (action === 'activate') state.key = false;
    await assert.rejects(edit, error);
    assert.deepEqual(calls, expected);
  });
}
