import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const read = (file) => readFileSync(src + file, 'utf8');

const RAW =
  /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(?:black|white)(?![\w-])/i;
// The LCD and the handset keep their colours in every theme, and shadows are not themed.
const CONSTANT = /^\s*--color-(lcd|device|bezel|shadow|highlight-faint)[\w-]*:/;

// Blanks out comments but keeps their line breaks, so that the line numbers stay right.
const withoutComments = (css) =>
  css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''));

const rawLines = (css, allowed = () => false) =>
  withoutComments(css)
    .split('\n')
    .flatMap((line, index) =>
      RAW.test(line) && !allowed(line) ? [`${index + 1}: ${line.trim()}`] : []
    );

test('the check sees raw colours, and not ids, roles, mixes or comments', () => {
  for (const css of [
    'color: #fff;',
    'color:#14191B',
    'color: rgb(0 0 0);',
    'color: rgba(0, 0, 0, 0.5);',
    'color: hsl(0 0% 0%);',
    'color: oklch(50% 0 0 / 0.5);',
    'color: color(srgb 0 0 0);',
    'border: 1px solid white;'
  ]) {
    assert.equal(rawLines(css).length, 1, css);
  }
  for (const css of [
    '#btn-enter { color: var(--waves-text); }',
    '#add-deck { color: currentColor; }',
    'background: color-mix(in srgb, var(--p-black) 22%, transparent);',
    'white-space: nowrap;',
    'color: ButtonText;',
    '/* was #fff\n   and rgb(0 0 0) */'
  ]) {
    assert.deepEqual(rawLines(css), [], css);
  }
});

test('only the palette, and the constants in tokens.css, name a raw colour', () => {
  const files = globSync('**/*.css', { cwd: src }).filter(
    (file) => file !== 'styles/waves-palette.css'
  );
  assert.ok(files.includes('tokens.css') && files.includes('styles.css'));
  const found = files.flatMap((file) =>
    rawLines(read(file), (line) => file === 'tokens.css' && CONSTANT.test(line)).map(
      (line) => `${file}:${line}`
    )
  );
  assert.deepEqual(found, []);
});
