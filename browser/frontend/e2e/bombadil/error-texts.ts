// How the suites tell two kinds of error apart. Like retired-names.ts, it imports nothing. The copy test
// (src/app/waves-copy.test.ts) holds it to the catalog and to the engine's own words.
export const EMPTY_REFUSED = /^Error: Input '.*' rejected: empty value is not allowed$/;
export const FIELD_REFUSED = new RegExp(
  `${EMPTY_REFUSED.source}|^Error: (?:.*: )?That character is not allowed here\\.$`
);
export const TASK_FAILED = 'Error: That action could not be completed.';
export const RUNTIME_FAILED =
  /^Error: (?:That action could not be completed|The deck ran out of memory\. Its variables and history were cleared)\.$/;
