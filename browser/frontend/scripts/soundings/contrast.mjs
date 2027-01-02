import assert from 'node:assert/strict';

const pairs = [
  ['text', 'stage', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'failure-surface', 4.5],
  ['muted-text', 'stage', 4.5],
  ['muted-text', 'surface', 4.5],
  ['on-signal', 'signal', 4.5],
  ['signal', 'stage', 4.5],
  ['signal', 'surface', 4.5],
  ['failure', 'stage', 4.5],
  ['failure', 'surface', 4.5],
  ['failure', 'failure-surface', 4.5],
  ['warning', 'stage', 4.5],
  ['warning', 'surface', 4.5],
  ['line', 'stage', 3],
  ['line', 'surface', 3],
  ['focus-ring', 'stage', 3],
  ['focus-ring', 'surface', 3],
  ['focus-ring', 'failure-surface', 3]
];

function luminance(rgb) {
  const linear = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

// WCAG contrast ratio of two colours, each given as 0 to 255 [red, green, blue].
export function contrastRatio(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

export async function checkSoundingsContrast(browser, stylesheet) {
  const page = await browser.newPage();
  const rows = pairs.map(([ink, surface, minimum]) => ({ pair: ink + ' / ' + surface, minimum }));
  const failures = [];
  try {
    await page.setContent('<span></span>');
    await page.addStyleTag({ path: stylesheet });
    for (const scheme of ['light', 'dark']) {
      for (const theme of [null, 'system', 'light', 'dark']) {
        for (const hc of [false, true]) {
          for (const forced of [false, true]) {
            await page.emulateMedia({
              colorScheme: scheme,
              forcedColors: forced ? 'active' : 'none'
            });
            const ratios = await page.evaluate(
              ({ scheme, theme, hc, pairs }) => {
                const root = document.documentElement;
                root.style.colorScheme = scheme;
                if (theme) root.dataset.hostTheme = theme;
                else delete root.dataset.hostTheme;
                root.dataset.highContrast = String(hc);
                const probe = document.querySelector('span');
                probe.style.forcedColorAdjust = 'none';
                const canvas = document.createElement('canvas').getContext('2d');
                function color(role) {
                  const raw = getComputedStyle(root)
                    .getPropertyValue('--waves-' + role)
                    .trim();
                  if (!raw || !CSS.supports('color', raw)) throw Error('Invalid color for ' + role);
                  probe.style.color = raw;
                  return getComputedStyle(probe).color;
                }
                return pairs.map(([fg, bg]) => {
                  canvas.fillStyle = color(bg);
                  canvas.fillRect(0, 0, 1, 1);
                  const background = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
                  canvas.fillStyle = color(fg);
                  canvas.fillRect(0, 0, 1, 1);
                  return [background, [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3)];
                });
              },
              { scheme, theme, hc, pairs }
            );
            const label = [scheme, theme ?? 'unset', hc && 'HC', forced && 'forced']
              .filter(Boolean)
              .join('/');
            ratios.forEach(([bg, fg], index) => {
              const ratio = contrastRatio(bg, fg);
              const row = rows[index];
              row[label] = ratio.toFixed(2);
              if (ratio < row.minimum)
                failures.push(label + ' ' + row.pair + ' = ' + ratio.toFixed(2));
            });
          }
        }
      }
    }
    // System/unset must follow the OS. Explicit choices must survive the opposite OS.
    for (const row of rows) {
      for (const scheme of ['light', 'dark']) {
        for (const suffix of ['', '/HC']) {
          const expected = row[scheme + '/' + scheme + suffix];
          for (const key of [
            scheme + '/system',
            scheme + '/unset',
            (scheme === 'dark' ? 'light' : 'dark') + '/' + scheme
          ]) {
            assert.equal(row[key + suffix], expected, key + suffix + ': ' + row.pair);
          }
        }
      }
    }
    console.table(rows, [
      'pair',
      'minimum',
      'light/light',
      'dark/dark',
      'light/light/HC',
      'dark/dark/HC',
      'light/system/forced',
      'dark/system/forced'
    ]);
    assert.equal(failures.length, 0, failures.join('\n'));
  } finally {
    await page.close();
  }
}
