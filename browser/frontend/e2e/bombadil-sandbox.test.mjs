import assert from 'node:assert/strict';
import test from 'node:test';
import { sandboxArgs } from '../scripts/bombadil-sandbox.mjs';

test('CI alone keeps the Chromium sandbox on', () => {
  assert.deepEqual(sandboxArgs({ CI: 'true' }), []);
});

test('WAVES_BOMBADIL_NO_SANDBOX=1 turns the Chromium sandbox off', () => {
  assert.deepEqual(sandboxArgs({ WAVES_BOMBADIL_NO_SANDBOX: '1' }), ['--no-sandbox']);
});

test('the Chromium sandbox stays on for any other setting', () => {
  assert.deepEqual(sandboxArgs({ WAVES_BOMBADIL_NO_SANDBOX: '0' }), []);
  assert.deepEqual(sandboxArgs({}), []);
});
