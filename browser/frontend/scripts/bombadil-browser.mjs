import { existsSync } from 'node:fs';

// Where Chrome is when it is installed for everyone, on macOS and on Linux.
const INSTALLED = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/opt/google/chrome/chrome',
  '/usr/bin/google-chrome'
];

// The browser for the suites: the one in CHROME, or else Playwright's full Chromium, or else the installed
// Chrome. Bombadil takes an installed one by itself if CHROME names no file, and says nothing, so the runner
// chooses and says why. Without any of them, Bombadil still gets to look.
export function chooseBrowser(env, playwright, exists = existsSync) {
  if (env.CHROME) {
    if (!exists(env.CHROME)) throw new Error(`CHROME names no file: ${env.CHROME}`);
    return { path: env.CHROME, why: 'set in CHROME' };
  }
  if (exists(playwright)) return { path: playwright, why: "Playwright's Chromium" };
  const installed = INSTALLED.find((path) => exists(path));
  const missing = "because Playwright's Chromium is not installed";
  return installed
    ? { path: installed, why: `the installed Chrome, ${missing}` }
    : { path: undefined, why: `left to Bombadil, ${missing}` };
}
