import { describe, expect, it } from 'vitest';
import engineSource from '../../../../engine-wasm/engine/src/engine_runtime_internal.rs?raw';
import { EMPTY_REFUSED, FIELD_REFUSED, RUNTIME_FAILED } from '../../e2e/bombadil/error-texts';
import { handledKey, KEY_ECHO } from '../../e2e/bombadil/key-echoes';
import { RETIRED } from '../../e2e/bombadil/retired-names';
import { isFieldRejection } from './strip/strip-state';
import { runtimeFailureCopy, WAVES_COPY } from './waves-copy';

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
  it('has the refusals and failures that the strip and the Bombadil suites look for', () => {
    // The engine gives the refusal of an empty value no code, so the host goes by these words.
    const text = engineSource.match(/format!\("(Input '\{\}' rejected: \{reason\})"/)?.[1];
    const reason = engineSource.match(/InputRejection::Empty => "([^"]+)"/)?.[1];
    const empty = text?.replace('{}', 'username').replace('{reason}', reason ?? '') ?? '';
    expect(empty).toBe("Input 'username' rejected: empty value is not allowed");
    expect(isFieldRejection(empty)).toBe(true);

    const shown = (message: string | undefined) => WAVES_COPY.status.error(message ?? '');
    for (const refusal of [
      empty,
      runtimeFailureCopy('WML_INPUT_FORMAT_REJECTED', 'username'),
      runtimeFailureCopy('WML_INPUT_FORMAT_REJECTED')
    ]) {
      expect(shown(refusal)).toMatch(FIELD_REFUSED);
      expect(shown(refusal)).not.toMatch(RUNTIME_FAILED);
      expect(EMPTY_REFUSED.test(shown(refusal))).toBe(refusal === empty);
    }
    for (const code of ['WML_TASK_FAILED', 'WML_CONTEXT_RESET']) {
      expect(shown(runtimeFailureCopy(code))).toMatch(RUNTIME_FAILED);
      expect(shown(runtimeFailureCopy(code))).not.toMatch(FIELD_REFUSED);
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
