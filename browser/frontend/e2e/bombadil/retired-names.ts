// Names the interface no longer uses. It imports nothing, so that the copy test
// (src/app/waves-copy.test.ts) and the Bombadil suites can share it. "Bundled example" is still a name on
// the shell, so "example" is not among these.
export const RETIRED =
  /Developer [Tt]ools|Inspector|[Ll]ocal[- ]mode|\(Local\)$|Local fixtures|[Ll]ocal [Ee]xample|LOCAL EXAMPLE|Mode to Local|^Examples$|^Load$|^Return$|Change route/;
// A status message calls a bundled deck a deck. An address in it can still hold the word.
export const CALLS_A_DECK_AN_EXAMPLE = /(?<![/\w.-])examples?\b(?!\/|\.\w)/i;
