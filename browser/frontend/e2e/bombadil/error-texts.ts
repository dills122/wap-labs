// How the suites tell two kinds of error apart. Like retired-names.ts, it imports nothing. The copy test
// (src/app/waves-copy.test.ts) holds it to the catalog and to the engine's own words.
export const EMPTY_REFUSED = /^Error: Input '.*' rejected: empty value is not allowed$/;
export const FIELD_REFUSED = new RegExp(
  `${EMPTY_REFUSED.source}|^Error: (?:.*: )?Characters not allowed in this field\\.$`
);
export const RUNTIME_FAILED =
  /^Error: (?:The requested page action could not be completed|Browser memory was exhausted\. The page context was reset)\.$/;
