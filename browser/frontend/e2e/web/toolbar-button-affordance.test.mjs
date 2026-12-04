import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const css = readFileSync(
  new URL('../../src/styles/soundings-toolbar-feedback.css', import.meta.url),
  'utf8'
);

describe('toolbar button affordance', () => {
  for (const [name, pattern] of [
    [
      'resting fill',
      /\.nav-toolbar \.btn\.chrome-btn,\s*\.nav-toolbar \.mode-segment \{[^}]*--waves-key-fill[^}]*background: var\(--waves-key-fill\)/
    ],
    ['hover', /\.chrome-btn:hover:not\(:disabled\)/],
    ['pressed', /\.chrome-btn:active:not\(:disabled\)[^}]*translateY\(1px\)/],
    ['disabled', /\.chrome-btn:disabled,[^}]*cursor: not-allowed/],
    ['selected', /\[aria-expanded='true'\][^}]*active-tab-indicator/],
    ['focus-visible', /\.nav-toolbar :is\(button, input, select\):focus-visible/],
    ['forced colors', /forced-colors: active\)[\s\S]*ButtonFace/]
  ]) {
    it(`defines ${name} state`, () => {
      assert.match(css, pattern);
    });
  }

  it('does not leave toolbar buttons transparent at rest', () => {
    assert.doesNotMatch(
      css,
      /\.nav-toolbar \.chrome-btn,\s*\.nav-toolbar \.mode-segment \{[^}]*background: transparent/
    );
  });
});
