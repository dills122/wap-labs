import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const read = (file) => readFileSync(src + file, 'utf8');

// The colours that CSS has names for. `transparent`, `currentColor` and the system colours, such as
// `ButtonText`, are not raw colours.
const NAMED = `
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet
  brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan
  darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen
  darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey
  darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
  forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue
  lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon
  lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
  limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple
  mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue
  mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
  powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen
  seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal
  thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen
`
  .trim()
  .split(/\s+/)
  .join('|');
const RAW = new RegExp(
  [
    String.raw`#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})(?![\w-])`,
    String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(`,
    // A name counts in a value, which follows a colon, and not in a longer name, a class or a string.
    String.raw`(?<=:[^;{}]*)(?<![\w.#'"-])(?:${NAMED})(?![\w(-])`
  ].join('|'),
  'gi'
);
// The LCD and the handset keep their colours in every theme, and shadows are not themed.
const CONSTANT = /^\s*--color-(lcd|device|bezel|shadow|highlight-faint)[\w-]*:/;

// Blanks out comments but keeps their line breaks, so that the line numbers stay right.
const withoutComments = (css) =>
  css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''));

// Searches the whole sheet, not each line, because a value can run over several lines.
const rawLines = (css, allowed = () => false) => {
  const text = withoutComments(css);
  const lines = text.split('\n');
  const found = [...text.matchAll(RAW)].map(({ index }) => text.slice(0, index).split('\n').length);
  return [...new Set(found)]
    .filter((line) => !allowed(lines[line - 1]))
    .map((line) => `${line}: ${lines[line - 1].trim()}`);
};

test('the check sees raw colours, and not ids, roles, mixes or comments', () => {
  for (const css of [
    'color: #fff;',
    'color:#14191B',
    'color: rgb(0 0 0);',
    'color: rgba(0, 0, 0, 0.5);',
    'color: hsl(0 0% 0%);',
    'color: oklch(50% 0 0 / 0.5);',
    'color: color(srgb 0 0 0);',
    'border: 1px solid white;',
    'color: red;',
    '--panel-bg: RebeccaPurple;',
    'box-shadow:\n  0 1px var(--waves-line),\n  0 2px tomato;'
  ]) {
    assert.equal(rawLines(css).length, 1, css);
  }
  for (const css of [
    '#btn-enter { color: var(--waves-text); }',
    '#add-deck { color: currentColor; }',
    'background: color-mix(in srgb, var(--p-black) 22%, transparent);',
    'white-space: nowrap;',
    'color: ButtonText;',
    'color: inherit; background: transparent; border-color: currentColor;',
    '--p-red: var(--waves-red);',
    '.btn:hover .red { color: var(--waves-text); }',
    "grid-template-areas: 'tan';",
    'width: tan(45deg);',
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
