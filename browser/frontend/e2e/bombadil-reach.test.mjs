import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReach } from '../scripts/bombadil-reach.mjs';
import { loadRaw } from './bombadil/deck-press.ts';

// States of a run, each given as what changed since the one before. The display is on a long card.
const reach = (...changes) => {
  const counter = createReach();
  let shell = {
    view: 'viewport',
    focus: 'viewport',
    epoch: 1,
    card: 'home',
    offset: 0,
    offDisplay: false
  };
  let text = '';
  let posts = 0;
  for (const { says = text, toolsResult = null, bar = null, posted, ...change } of [
    {},
    ...changes
  ]) {
    shell = { ...shell, click: null, key: null, ...change };
    text = says;
    if (posted) posts++;
    counter.add(shell, { text }, { toolsResult, bar, posts, posted, rules: { text } });
  }
  return counter.counts;
};
const down = { click: 'btn-down' };
const ok = { click: 'btn-enter' };
const none = {
  scrolls: 0,
  firstOks: 0,
  secondOks: 0,
  refusals: 0,
  takenBack: 0,
  toolsResults: 0,
  heldBack: 0,
  pasted: 0,
  afterFailedLink: 0
};

test('a scroll is a press that moves the display by one row', () => {
  const counts = reach(
    { ...down, offset: 1, offDisplay: true },
    { key: 38, offset: 0, offDisplay: false },
    { click: 'btn-up', offset: 5 }, // The wrap to the card's end.
    { ...down, offset: 0 },
    { offset: 1, offDisplay: true }, // No press.
    { focus: 'another-button' },
    { key: 40, offset: 2 } // The deck did not have the focus.
  );
  assert.deepEqual(counts, { ...none, scrolls: 2 });
});
test('the second OK is the next press after the first, whatever else happens between them', () => {
  const hide = { ...down, offset: 1, offDisplay: true };
  const show = { offset: 0, offDisplay: false };
  const counted = (...rest) => {
    const { firstOks, secondOks } = reach(hide, { ...ok, ...show }, ...rest);
    return [firstOks, secondOks];
  };
  assert.deepEqual(counted(), [1, 0]);
  assert.deepEqual(counted({ key: 13, card: 'first' }), [1, 1]);
  assert.deepEqual(counted({ click: 'another-button' }, { ...ok, card: 'first' }), [1, 1]);
  assert.deepEqual(counted(hide, { ...ok, ...show }), [2, 0]);
  assert.deepEqual(counted({ click: 'another-button', epoch: 2 }, ok), [1, 0]);
});
test('a refusal counts once while the strip shows it', () => {
  const refused = { ...ok, says: "Error: Input 'username' rejected: empty value is not allowed" };
  const { refusals } = reach(refused, ok, { ...ok, says: '' }, refused);
  assert.equal(refusals, 2);
});
test('a Tools result counts once while the panel shows it', () => {
  const health = { toolsResult: 'Health: ok' };
  const { toolsResults } = reach(
    health,
    health,
    { toolsResult: 'Snapshot refreshed.' },
    {},
    health
  );
  assert.equal(toolsResults, 3);
});
test('an event is held back when the strip goes on saying something else', () => {
  const check = { posted: 'WAP gateway answered at http://late.test/.' };
  const { heldBack } = reach(
    { ...check, says: check.posted }, // Shown.
    { posted: 'Error: x', says: 'Error: x' },
    check,
    {}, // The same message as before, and not a new one.
    check,
    { posted: 'Library opened.' } // Not an event.
  );
  assert.equal(heldBack, 2);
});
test('pasted WML counts when it ends a failure', () => {
  const load = { click: loadRaw };
  const failed = { bar: 'Fetch failed: x' };
  const { pasted } = reach(failed, load, load, failed, { ...load, ...failed }, {});
  assert.equal(pasted, 1);
});
test('a key counts after a link that failed, while it waits', () => {
  const failed = { bar: 'Fetch failed: x', waiting: 'http://example.test/' };
  const { afterFailedLink } = reach(
    { ...ok, ...failed }, // The OK that ran it.
    { ...down, ...failed },
    { click: 'another-button', ...failed },
    { ...down, ...failed, waiting: null }, // The address failed, and not a link.
    { ...down, bar: failed.bar },
    { ...down, ...failed, bar: null }
  );
  assert.equal(afterFailedLink, 2);
});
test('an error is taken back by an OK that leaves the strip without a message, on the same card', () => {
  const failed = { ...ok, says: 'Error: That action could not be completed.' };
  const counted = (...after) => reach(failed, ...after).takenBack;
  assert.equal(counted({ ...ok, says: '' }), 1);
  assert.equal(counted(failed), 0);
  assert.equal(counted({ ...down, says: '' }), 0);
  assert.equal(counted({ ...ok, says: '', card: 'first' }), 0);
  assert.equal(counted({ ...down }, { ...ok, says: '' }), 1);
});
