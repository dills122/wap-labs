import { always, eventually, next } from '@antithesishq/bombadil';
import { actions, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, ids, pressKeys, shell, strip, whenReady } from './common.ts';
import { deckPress } from './deck-press.ts';
import { RUNTIME_FAILED } from './error-texts.ts';
export * from './properties.ts';

// A command that fails, and succeeds without a word when it is run again. OK on the second card copies 60 kB
// into 20 variables, which is more than the engine's 1 MB holds. That empties the variables, so the next OK
// has nothing to copy. In the decks of the other suites a command either fails every time or says what it did.
const copies = Array.from({ length: 20 }, (_, n) => `<setvar name="V${n}" value="$(F)"/>`).join('');
const deck = `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
<card id="start"><do type="accept"><go href="#full"><setvar name="F" value="${'x'.repeat(60_000)}"/></go></do><p>Start</p></card>
<card id="full"><do type="accept"><refresh>${copies}</refresh></do><p>Full</p></card>
</wml>`;
// The action does not take the deck as its value, because the log prints that each time.
const openDeck = registerCustomAction('openMemoryDeck', async (document) => {
  (document.getElementById(ids.rawWml) as HTMLTextAreaElement).value = deck;
  document.getElementById(ids.loadRaw)!.click();
  document.getElementById(ids.deck)!.focus();
});
const open = actions(() => [openDeck()]);
const onDeck = () => ['start', 'full'].includes(shell.current.card ?? '');

const pressed = (focusBefore: string | null) => deckPress(focusBefore, shell.current);

// The error goes when OK succeeds, and with nothing else: no other key, scroll or view takes it back.
export const errorStaysUntilOkSucceeds = always(() => {
  const before = strip.current;
  const { focus } = shell.current;
  if (!RUNTIME_FAILED.test(before.text)) return true;
  return next(() => {
    const after = strip.current;
    if (after.card !== before.card) return true;
    return pressed(focus) === 'ok' ? after.text === '' : after.text === before.text;
  });
});
// The shared property of this name holds that a failed action stays on its card, because in the other suites
// its command can only fail again. Here it can succeed, so this suite has its own rule in that place.
export const errorOutlivesRoutineMessages = errorStaysUntilOkSucceeds;

// A run that never gets here checks nothing that this suite is for.
export const anErrorIsTakenBack = eventually(() => {
  const { text, card } = strip.current;
  const { focus } = shell.current;
  if (!RUNTIME_FAILED.test(text)) return false;
  return next(() => strip.current.card === card && pressed(focus) === 'ok');
}).within(20, 'seconds');

export const explore = whenReady(
  weighted([
    [6, open.when(() => !onDeck())],
    [1, open],
    [6, buttonClicks(ids.ok).when(onDeck)],
    [3, pressKeys(13).when(() => onDeck() && shell.current.focus === ids.deck)],
    [3, buttonClicks(ids.up, ids.down).when(onDeck)],
    // Posts a routine message while the error stands, and hides the deck.
    [2, buttonClicks(ids.library, ids.libraryClose)]
  ])
);
