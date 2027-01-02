// Names the interface no longer uses. It imports nothing, so that the copy test
// (src/app/waves-copy.test.ts) and the Bombadil suites can share it. "Bundled example" is still a name on
// the shell, so only the copy test, which knows the status messages, can forbid "example" in those.
export const RETIRED =
  /Developer [Tt]ools|Inspector|[Ll]ocal[- ]mode|\(Local\)$|Local fixtures|[Ll]ocal [Ee]xample|LOCAL EXAMPLE|Mode to Local|^Examples$|^Load$|^Return$|Change route/;
