import { describe, expect, it } from 'vitest';
import { RETIRED } from '../../e2e/bombadil/retired-names';
import { defaultLocalDeckExample, LOCAL_DECK_EXAMPLES } from './local-examples';

describe('local-examples', () => {
  it('provides a default example present in the local manifest', () => {
    const fallback = defaultLocalDeckExample();
    expect(LOCAL_DECK_EXAMPLES.some((example) => example.key === fallback.key)).toBe(true);
  });

  it('uses unique keys for local examples', () => {
    const keys = LOCAL_DECK_EXAMPLES.map((example) => example.key);
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });

  // The picker, the Library and the notes show all of these.
  it('uses no retired name in any example', () => {
    const shown = LOCAL_DECK_EXAMPLES.flatMap(({ label, description, goal, testingAc }) => [
      label,
      description,
      goal,
      ...testingAc
    ]);
    expect(shown.filter((text) => RETIRED.test(text))).toEqual([]);
  });
});
