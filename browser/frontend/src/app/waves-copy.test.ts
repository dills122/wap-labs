import { describe, expect, it } from 'vitest';
import { RETIRED } from '../../e2e/bombadil/retired-names';
import { WAVES_COPY } from './waves-copy';

const collectCopy = (catalog: object, skip: readonly string[] = []): string[] =>
  Object.entries(catalog)
    .filter(([key]) => !skip.includes(key))
    .flatMap(([, value]) => {
      if (typeof value === 'string') return [value];
      if (typeof value === 'function') return [(value as (...args: string[]) => string)('x', 'x')];
      return collectCopy(value as object);
    });

describe('Waves copy', () => {
  it('uses no retired name outside status copy', () => {
    const later = ['status', 'statusPrefix', 'recovery']; // Task 14 covers these
    expect(collectCopy(WAVES_COPY, later).filter((text) => RETIRED.test(text))).toEqual([]);
  });
  it('uses the Bench names', () => {
    expect(WAVES_COPY.shell).toMatchObject({
      go: 'Go',
      loadLocal: 'Go',
      localMode: 'Bundled',
      inspector: 'Tools',
      developerTools: 'Tools'
    });
    expect(WAVES_COPY.inspector.tab).toBe('Events');
    expect(WAVES_COPY.navigation).toMatchObject({
      changeRoute: 'Edit address',
      returnToDeck: 'Dismiss'
    });
  });
});
