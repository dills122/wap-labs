import { deckPress, loadRaw } from '../e2e/bombadil/deck-press.ts';
import { FIELD_REFUSED, RUNTIME_FAILED } from '../e2e/bombadil/error-texts.ts';
import { EVENT } from '../e2e/bombadil/event-texts.ts';

// Counts how often a Bombadil run reached what its suite is for. Takes the `shell`, `strip` and `drawnStrip`
// of each state in the trace, in order, and compares it with the one before.
export function createReach() {
  const counts = {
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
  let toolsResult = null;
  let posts = 0;
  let bar = null;
  let before;
  let refused = false;
  let failed = false;
  let linkHasFailed = false;
  // OK has shown a link that was off the display, and the deck has had no press since.
  let linkShown = false;
  const add = (shell, strip, drawnStrip) => {
    const shown = drawnStrip?.toolsResult ?? null;
    if (shown !== null && shown !== toolsResult) counts.toolsResults++;
    toolsResult = shown;
    // An event that what stood on the strip kept off it.
    const { posted = '', rules } = drawnStrip ?? {};
    const isNew = drawnStrip?.posts > posts;
    if (isNew && EVENT.test(posted) && rules?.text !== posted) counts.heldBack++;
    if (isNew) posts = drawnStrip.posts;
    // Pasted WML that took the place of a failed load.
    if (shell.click === loadRaw && bar !== null && !drawnStrip?.bar) counts.pasted++;
    bar = drawnStrip?.bar ?? null;
    const wasRefused = refused;
    refused = FIELD_REFUSED.test(strip?.text ?? '');
    if (refused && !wasRefused) counts.refusals++;
    const hadFailed = failed;
    failed = RUNTIME_FAILED.test(strip?.text ?? '');
    const last = before;
    before = shell;
    const linkHadFailed = linkHasFailed;
    linkHasFailed = bar !== null && Boolean(shell.waiting);
    if (!last) return;
    const press = last.view === 'viewport' ? deckPress(last.focus, shell) : null;
    // A key while the link that failed still waits, which could send it again.
    if (press && linkHadFailed) counts.afterFailedLink++;
    const first = press === 'ok' && last.offDisplay;
    const sameCard = shell.epoch === last.epoch && shell.card === last.card;
    if (press === 'ok' && sameCard && hadFailed && !strip?.text) counts.takenBack++;
    if (first) counts.firstOks++;
    else if (press === 'ok' && linkShown) counts.secondOks++;
    else if (press && sameCard && Math.abs(shell.offset - last.offset) === 1) counts.scrolls++;
    if (press || !sameCard) linkShown = first;
  };
  return { counts, add };
}
