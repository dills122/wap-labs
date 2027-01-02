import { actions, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, ids, pick, pressKeys, shell, whenReady } from './common.ts';
export * from './properties.ts';

// The only deck here whose fields can refuse what is in them: the username must not be empty or hold an
// accent, and the PIN takes four digits. The shared properties say what a refusal does to the strip. It
// is kept apart from the forms suite, whose properties expect a draft to take every character typed.
const deck = 'formsUsernameValidation';
const choose = actions(() => [pick(deck)]);
const editing = () => shell.current.example === deck;
const inField = () => editing() && shell.current.focus === ids.deckInput;
const text = (pattern: string) => actions(() => [{ TypeText: { text: { Regexp: pattern } } }]);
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
    // Posts a routine message while a refusal stands.
    [1, buttonClicks(ids.library, ids.libraryClose).when(editing)]
  ])
);
