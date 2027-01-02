import { describe, expect, it } from 'vitest';
import table from '../../../../docs/waves/BENCH_STATUS_COPY.md?raw';
import engineSource from '../../../../engine-wasm/engine/src/engine_runtime_internal.rs?raw';
import {
  EMPTY_REFUSED,
  FIELD_REFUSED,
  RUNTIME_FAILED,
  TASK_FAILED
} from '../../e2e/bombadil/error-texts';
import { EVENT, gatewayAnswered } from '../../e2e/bombadil/event-texts';
import { handledKey, KEY_ECHO } from '../../e2e/bombadil/key-echoes';
import { CALLS_A_DECK_AN_EXAMPLE, RETIRED } from '../../e2e/bombadil/retired-names';
import { inferStatusTone } from '../ui-helpers';
import { isFieldRejection } from './strip/strip-state';
import { runtimeFailureCopy, WAVES_COPY } from './waves-copy';

const collectCopy = (catalog: object): string[] =>
  Object.entries(catalog).flatMap(([key, value]) => {
    if (typeof value === 'string') return [value];
    if (typeof value === 'function') {
      const text: unknown = value('x', 'x');
      // Anything else would be tested as "[object Object]", and pass.
      expect(text, `${key} returns text`).toBeTypeOf('string');
      return [text as string];
    }
    return collectCopy(value as object);
  });

const reviewRows = (markdown: string): { key: string; final: string }[] =>
  markdown
    .split('\n')
    .map((line) => line.split(/\s*\|\s*/).slice(1, -1))
    .filter((cells) => cells.length === 6 && /^(?:\w+\.)?`/.test(cells[0]))
    .map((cells) => ({ key: cells[0].replaceAll('`', ''), final: cells[5] }));
const parseReviewTable = (markdown: string): { key: string; final: string }[] =>
  reviewRows(markdown).filter(({ final }) => final !== 'delete');

// What the catalog holds for a row. A function gets the placeholders of the row's final wording.
const copyAt = (key: string): unknown => {
  const [path, variant] = key.split(', ');
  const final = reviewRows(table).find((row) => row.key === key)?.final ?? '';
  const names = variant?.startsWith('no ') ? [''] : (final.match(/\{\w+\}/g) ?? []);
  if (path === 'runtimeFailureCopy')
    return runtimeFailureCopy('WML_INPUT_FORMAT_REJECTED', names[0]);
  const [section, name] = path.split('.');
  const entry = (WAVES_COPY as unknown as Record<string, Record<string, unknown>>)[section][name];
  return typeof entry === 'function' ? entry(...names) : entry;
};

describe('Waves copy', () => {
  it('uses no retired name anywhere', () => {
    expect(collectCopy(WAVES_COPY).filter((text) => RETIRED.test(text))).toEqual([]);
  });
  it('calls a bundled deck a deck, not an example, in every status message', () => {
    const { status, statusPrefix, recovery, errors } = WAVES_COPY;
    const messages = collectCopy({ status, statusPrefix, recovery, errors });
    expect(messages.filter((text) => /\bexamples?\b/i.test(text))).toEqual([]);
  });
  // What the Bombadil suites look for in a message, which can hold an address.
  it.each([
    ['Opened example: x', true],
    ['Loaded 2 examples.', true],
    ['Opened http://local.test/examples/basic.wml', false],
    ['Link to http://example.test/ captured, not fetched.', false]
  ])('says whether "%s" calls a deck an example', (text, expected) => {
    expect(CALLS_A_DECK_AN_EXAMPLE.test(text)).toBe(expected);
  });
  it.each([
    'Unknown local example key: x',
    'Loaded Local example: x',
    'Try Local Examples',
    'Local mode enabled.',
    'Developer tools opened.',
    'Local-mode form example',
    'Waves local mode',
    'Forms Select (Local)'
  ])('knows that "%s" uses a retired name', (text) => {
    expect(text).toMatch(RETIRED);
  });
  it.each([
    '"action": "load-local-example"',
    'Try Bundled Examples',
    '/examples/basic.wml',
    'These decks run locally and do not require a gateway.'
  ])('knows that "%s" uses none', (text) => {
    expect(text).not.toMatch(RETIRED);
  });
  it('words each message as the review table does', () => {
    const rows = parseReviewTable(table);
    expect(rows).toHaveLength(99);
    for (const { key, final } of rows) expect(copyAt(key), key).toBe(final);
  });
  it('has none of the messages that the review table deletes', () => {
    const deleted = reviewRows(table).filter(({ final }) => final === 'delete');
    expect(deleted).toHaveLength(7);
    for (const { key } of deleted) expect(copyAt(key), key).toBeUndefined();
  });
  it.each(['error', 'fetchFailed', 'deckParseFailed'] as const)(
    'still reads %s as an error',
    (key) => {
      expect(inferStatusTone(WAVES_COPY.status[key]('x'))).toBe('error');
    }
  );
  it('has the key echoes that the Bombadil suites look for', () => {
    const { status } = WAVES_COPY;
    for (const key of ['up', 'down', 'enter', 'b', ' ']) {
      expect(status.handledKey(key)).toBe(handledKey(key));
      expect(status.handledKey(key)).toMatch(KEY_ECHO);
      expect(status.keyboard(key)).toMatch(KEY_ECHO);
    }
    expect(status.privateInputEdit).toMatch(KEY_ECHO);
    // What the keyboard's Back did is an outcome.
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
    expect(shown(runtimeFailureCopy('WML_TASK_FAILED'))).toBe(TASK_FAILED);
    for (const code of ['WML_TASK_FAILED', 'WML_CONTEXT_RESET']) {
      expect(shown(runtimeFailureCopy(code))).toMatch(RUNTIME_FAILED);
      expect(shown(runtimeFailureCopy(code))).not.toMatch(FIELD_REFUSED);
    }
  });
  it('has the gateway check that the Bombadil suites take for an event, and nothing else like it', () => {
    const { readyNetwork, gatewayCheckFailed } = WAVES_COPY.status;
    expect(readyNetwork('http://a.test/')).toBe(gatewayAnswered('http://a.test/'));
    const events = [readyNetwork('x'), gatewayCheckFailed('x', 'x')];
    expect(collectCopy(WAVES_COPY).filter((text) => EVENT.test(text))).toEqual(events);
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
