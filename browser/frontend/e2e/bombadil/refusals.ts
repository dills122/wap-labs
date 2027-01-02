import { eventually } from '@antithesishq/bombadil';
import { actions, extract, weighted } from '@antithesishq/bombadil/browser';
import {
  buttonClicks,
  ids,
  pick,
  pressKeys,
  selectors,
  shell,
  strip,
  whenReady
} from './common.ts';
import { FIELD_REFUSED } from './error-texts.ts';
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
    // Posts a routine message while a refusal stands.
    [1, buttonClicks(ids.library, ids.libraryClose).when(editing)]
  ])
);
