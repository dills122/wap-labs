// What an action does to the deck. Like retired-names.ts, it imports nothing, so that the runner can read a
// trace with it, as the suites read the page. common.ts takes these ids from here.
export const loadRaw = 'btn-load-context'; // Opens the pasted WML.
export const deckIds = { deck: 'viewport', up: 'btn-up', ok: 'btn-enter', down: 'btn-down' };

// A handset button, or its key if the deck had the focus before.
export const deckPress = (
  focusBefore: string | null,
  { click, key }: { click: string | null; key: number | null }
) => {
  const sent = focusBefore === deckIds.deck ? key : null;
  if (click === deckIds.ok || sent === 13) return 'ok';
  if (click === deckIds.up || sent === 38) return 'up';
  return click === deckIds.down || sent === 40 ? 'down' : null;
};
