import { describe, expect, it } from 'vitest';
import { handledKey, KEY_ECHO } from '../../e2e/bombadil/key-echoes';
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
  it('has the key echoes that the Bombadil suites look for', () => {
    const { status } = WAVES_COPY;
    for (const key of ['up', 'down', 'enter', 'b', ' ']) {
      expect(status.handledKey(key)).toBe(handledKey(key));
      expect(status.handledKey(key)).toMatch(KEY_ECHO);
      expect(status.keyboard(key)).toMatch(KEY_ECHO);
    }
    expect(status.privateInputEdit).toMatch(KEY_ECHO);
    // What the keyboard's Back did is an outcome, though it starts like an echo.
    for (const outcome of [
      status.keyboardBackEngine,
      status.keyboardBackBrowser,
      status.keyboardBackNone
    ]) {
      expect(outcome).not.toMatch(KEY_ECHO);
    }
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
