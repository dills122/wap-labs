// What the app tells screen readers about a key. Like retired-names.ts, it imports nothing, so that the
// copy test (src/app/waves-copy.test.ts) can hold it to the catalog and the Bombadil suites can use it.
const handled = 'Handled key: ';
export const handledKey = (key: string) => handled + key;
// What the keyboard's Back did is an outcome, though those three messages start like an echo.
export const KEY_ECHO = new RegExp(
  `^${handled}|^Editing private input\\.$|^Keyboard: (?!back \\((?:engine|browser) history\\)$|no back history$)`
);
