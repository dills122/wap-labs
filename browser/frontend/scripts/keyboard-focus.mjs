import assert from 'node:assert/strict';

// Expectations describe the fixture, independently of the DOM's current tabindex or visibility.
const welcome = [
  '#btn-start-tour',
  '#btn-try-local-examples',
  '#btn-connect-network',
  '#show-welcome-on-launch'
];
const handset = ['#viewport', '#btn-up', '#btn-enter', '#btn-down'];
const panels = {
  overview: [
    '#local-example-notes-toggle',
    '#devtools-panel-overview .developer-tools-disclosure > summary',
    '#session-state'
  ],
  transport: ['#transport-response'],
  runtime: ['#snapshot', '#btn-clear-intent'],
  inspector: [
    '#btn-engine-debug-start',
    '#engine-debug-group',
    '#engine-debug-query',
    '.engine-debug-snapshot > summary',
    '[data-engine-debug-snapshot]'
  ],
  timeline: ['#btn-export-timeline', '#btn-clear-timeline', '#timeline'],
  source: ['#base-url', '#wml-input', '#btn-load-context']
};
export const panelNames = Object.keys(panels);

export function toolsOrder(panel, detached = false) {
  return [
    '#btn-health',
    '#btn-render',
    '#btn-snapshot',
    ...(detached ? [] : ['#btn-open-devtools-window']),
    `#devtools-tab-${panel}`,
    `#devtools-panel-${panel}`,
    // The standalone detached fixture has no host chronology.
    ...panels[panel].filter((selector) => !detached || selector !== '#btn-export-timeline')
  ];
}

export function shellOrder({
  stage = 'welcome',
  panel,
  stageCovered = false,
  network = false,
  recovery = false
} = {}) {
  return [
    '#btn-back',
    '#btn-reload',
    ...(network ? ['#fetch-url', '#btn-fetch-url'] : ['#local-example', '#btn-load-local']),
    '#btn-mode-local',
    '#btn-mode-network',
    '#btn-library',
    '#btn-preferences',
    '#btn-inspector',
    ...(stageCovered ? [] : ['#btn-welcome-toggle', ...(stage === 'welcome' ? welcome : handset)]),
    ...(panel ? ['#utility-rail-toggle', ...toolsOrder(panel)] : []),
    ...(recovery
      ? [
          '#btn-navigation-retry',
          '#btn-navigation-change-route',
          '#btn-navigation-details',
          '#btn-navigation-return'
        ]
      : []),
    '#viewport-cols',
    '#handset-scale-select'
  ];
}

// Canvas converts computed CSS colors (including OKLCH) into sRGB channels.
function measureFocus(element) {
  const style = getComputedStyle(element);
  function token(name) {
    const value = style.getPropertyValue(name).trim();
    if (!value || !CSS.supports('color', value)) return null;
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }
  const ctx = document.createElement('canvas').getContext('2d');
  function luminance(color) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
    if (alpha !== 255) throw new Error('Expected opaque focus indicator color: ' + color);
    const linear = [r, g, b].map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }
  // Chromium serializes each shadow with its resolved color first. The first
  // shadow is painted on top, forming the separation band inside the outline.
  const band = style.boxShadow.match(/^(.+?\)) 0px 0px 0px ([\d.]+)px(?:,|$)/);
  const outlineOffset = parseFloat(style.outlineOffset);
  const adjacentColor = band?.[1];
  let contrast = null;
  if (adjacentColor && Number(band[2]) >= outlineOffset) {
    const a = luminance(style.outlineColor);
    const b = luminance(adjacentColor);
    contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  return {
    focusVisible: element.matches(':focus-visible'),
    outlineStyle: style.outlineStyle,
    outlineWidth: parseFloat(style.outlineWidth),
    outlineOffset,
    outlineColor: style.outlineColor,
    boxShadow: style.boxShadow,
    adjacentColor,
    contrast,
    ringToken: token('--focus-ring-color'),
    separationToken: token('--focus-ring-outer-color')
  };
}

export async function checkKeyboard(page, name, order) {
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.body.focus();
  });
  const stops = [];
  const treatments = new Map();
  for (const selector of order) {
    await page.keyboard.press('Tab');
    const active = page.locator(':focus');
    const actual = await page.evaluate(() => document.activeElement?.outerHTML.split('>')[0]);
    assert.equal(
      await active.and(page.locator(selector)).count(),
      1,
      `${name}: expected ${selector}, focused ${actual}`
    );
    const focus = await active.evaluate(measureFocus);
    const label = `${name}: ${selector}`;
    assert.ok(focus.focusVisible, label + ' matches :focus-visible');
    assert.ok(focus.ringToken && focus.separationToken, label + ' defines both focus tokens');
    assert.ok(
      !['none', 'hidden'].includes(focus.outlineStyle) && focus.outlineWidth >= 2,
      label + ' has a visible outline at least 2px wide'
    );
    assert.ok(focus.outlineOffset > 0, label + ' has a positive outline offset');
    assert.equal(focus.outlineColor, focus.ringToken, label + ' uses the focus ring color');
    assert.equal(focus.adjacentColor, focus.separationToken, label + ' paints the separation band');
    assert.ok(
      focus.contrast >= 3,
      label + ' outline-to-band contrast must reach 3:1, got ' + focus.contrast
    );
    const key = JSON.stringify(focus);
    if (!treatments.has(key)) treatments.set(key, treatments.size);
    stops.push({ selector, treatment: treatments.get(key) });
  }
  await page.keyboard.press('Tab');
  // Chromium can hand focus to browser chrome between the last and first page controls.
  if (await page.evaluate(() => document.activeElement === document.body && !document.hasFocus())) {
    await page.keyboard.press('Tab');
  }
  assert.equal(
    await page.locator(order[0]).evaluate((el) => el === document.activeElement),
    true,
    name + ': Tab wraps to ' + order[0]
  );
  return {
    stops,
    treatments: Array.from(treatments.keys(), (key) => JSON.parse(key)),
    returnedTo: order[0]
  };
}
