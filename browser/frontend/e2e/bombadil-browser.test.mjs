import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseBrowser } from '../scripts/bombadil-browser.mjs';

const playwright = '/playwright/chromium';
const chrome = '/usr/bin/google-chrome';
const choose = (env, ...files) =>
  chooseBrowser(env, playwright, (file) => files.includes(file));

test("takes CHROME, then Playwright's Chromium, then the installed Chrome, and says which", () => {
  assert.deepEqual(choose({ CHROME: '/my/chrome' }, '/my/chrome', playwright), {
    path: '/my/chrome',
    why: 'set in CHROME'
  });
  assert.deepEqual(choose({}, playwright, chrome), {
    path: playwright,
    why: "Playwright's Chromium"
  });
  const fallback = choose({}, chrome);
  assert.equal(fallback.path, chrome);
  assert.match(fallback.why, /installed Chrome, because Playwright's Chromium is not installed/);
  assert.equal(choose({}).path, undefined);
});

test('fails when CHROME names no file', () => {
  assert.throws(() => choose({ CHROME: '/gone' }, playwright), /CHROME names no file: \/gone/);
});
