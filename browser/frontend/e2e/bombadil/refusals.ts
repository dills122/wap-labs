import { always, eventually, next } from '@antithesishq/bombadil';
import { actions, extract, weighted } from '@antithesishq/bombadil/browser';
import {
  buttonClicks,
  ids,
  lateEvent,
  pick,
  pressKeys,
  selectors,
  shell,
  strip,
  whenReady
} from './common.ts';
import { EMPTY_REFUSED, FIELD_REFUSED } from './error-texts.ts';
export * from './properties.ts';

// Decks that refuse things. Username validation: the username must not be empty or hold an accent, and
// the PIN takes four digits. Failure Policy: OK on its second card always fails. The shared properties say
// what each does to the strip. This is kept apart from the forms suite, whose properties expect a draft to
// take every character typed.
const decks = ['formsUsernameValidation', 'wml306PolicyRecovery'];
const choose = actions(() => decks.map((key) => pick(key)));
const editing = () => decks.includes(shell.current.example ?? '');
const inField = () => editing() && shell.current.focus === ids.deckInput;
// A run that never gets here checks nothing that this suite is for.
export const aFieldIsRefused = eventually(() => FIELD_REFUSED.test(strip.current.text)).within(
  20,
  'seconds'
);

// A refused press goes nowhere: the card, the field and what was typed stay, and the field stays open. So
// the next press is refused as well, whichever it is. From a closed field an arrow would move on.
//
// An empty field that OK refuses before anyone opened it is open too, but the host does not know: the engine
// answers an empty refusal with an error and no frame. That waits for engine lane item 5, ticket `C5-13`: a
// failure code for an empty refusal. Once the engine returns a frame there, `stillOpen` becomes
// `after.editing`. "known gap" in ../web/status-strip.test.mjs fails first when that happens.
export const refusedFieldStaysOpen = always(() => {
  const before = strip.current;
  return next(() => {
    const { click, key } = shell.current;
    const pressed =
      [ids.ok, ids.up, ids.down].includes(click ?? '') || [13, 38, 40].includes(key ?? 0);
    if (!pressed) return true;
    const after = strip.current;
    if (!FIELD_REFUSED.test(after.text)) return !FIELD_REFUSED.test(before.text);
    const sameField = after.card === before.card && after.item === before.item;
    const stillOpen = after.editing || (!before.editing && EMPTY_REFUSED.test(after.text));
    return sameField && after.draft === before.draft && stillOpen;
  });
});

const text = (pattern: string) => actions(() => [{ TypeText: { text: { Regexp: pattern } } }]);
const display = extract(({ document }) => {
  const box = document.querySelector(selectors.deckCanvas)?.getBoundingClientRect();
  return box && box.width > 0 ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
});
const wheel = actions(() =>
  display.current ? [{ Scroll: { origin: display.current, delta: { x: 0, y: 40 } } }] : []
);
export const explore = whenReady(
  weighted([
    [4, choose.when(() => !editing())],
    [1, choose],
    [5, buttonClicks(ids.up, ids.down, ids.ok).when(editing)],
    [5, pressKeys(8, 13, 27, 38, 40).when(editing)],
    // Letters alone make a username that can be sent, which captures a link out of the deck.
    [4, text('[a-z]{1,2}|[1-9]{1,2}').when(inField)],
    [1, text('é').when(inField)],
    [2, pressKeys(8).when(inField)],
    [1, wheel.when(editing)],
    // Has an answer of its own while a refusal stands.
    [1, buttonClicks(ids.library, ids.libraryClose).when(editing)],
    [1, lateEvent.when(editing)]
  ])
);
