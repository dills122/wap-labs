import { deckPress } from '../e2e/bombadil/deck-press.ts';
import { FIELD_REFUSED } from '../e2e/bombadil/error-texts.ts';

// Counts how often a Bombadil run reached what its suite is for. Takes the `shell` and `strip` of each state
// in the trace, in order, and compares it with the one before.
export function createReach() {
  const counts = { scrolls: 0, firstOks: 0, secondOks: 0, refusals: 0 };
  let before;
  let refused = false;
  // OK has shown a link that was off the display, and the deck has had no press since.
  let linkShown = false;
  const add = (shell, strip) => {
    const wasRefused = refused;
    refused = FIELD_REFUSED.test(strip?.text ?? '');
    if (refused && !wasRefused) counts.refusals++;
    const last = before;
    before = shell;
    if (!last) return;
    const press = last.view === 'viewport' ? deckPress(last.focus, shell) : null;
    const first = press === 'ok' && last.offDisplay;
    const sameCard = shell.epoch === last.epoch && shell.card === last.card;
    if (first) counts.firstOks++;
    else if (press === 'ok' && linkShown) counts.secondOks++;
    else if (press && sameCard && Math.abs(shell.offset - last.offset) === 1) counts.scrolls++;
    if (press || !sameCard) linkShown = first;
  };
  return { counts, add };
}
