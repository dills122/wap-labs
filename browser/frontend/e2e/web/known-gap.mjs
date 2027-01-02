import assert from 'node:assert/strict';

// Marks a step that cannot work yet, and names what it waits for. Every other step of such a test holds now
// and will hold then, so when the work lands the test fails on this step: make it a plain assertion.
export const notYet = (step, waitsFor) =>
  assert.rejects(step, undefined, `this works now, so the gap is closed: ${waitsFor}`);
