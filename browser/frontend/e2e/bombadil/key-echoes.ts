// What the app tells screen readers about a key. Like retired-names.ts, it imports nothing, so that the
// copy test (src/app/waves-copy.test.ts) can hold it to the catalog and the Bombadil suites can use it.
const handled = 'Handset key: ';
export const handledKey = (key: string) => handled + key;
export const KEY_ECHO = new RegExp(`^${handled}|^Editing private input\\.$|^Keyboard: `);
