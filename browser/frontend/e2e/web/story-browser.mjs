import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '@playwright/test';

// The browser that openStory starts. WAVES_WEB_BROWSER=webkit takes WebKit, the engine of the desktop app on
// macOS. There a click of the pointer does not focus a button.
const name = process.env.WAVES_WEB_BROWSER ?? 'chromium';
if (!['chromium', 'webkit'].includes(name)) throw new Error(`unknown WAVES_WEB_BROWSER: ${name}`);
export const inWebKit = name === 'webkit';

// Playwright's own WebKit, or the newest one that an older Playwright has left in the same place.
const findWebKit = () => {
  const wanted = webkit.executablePath();
  if (existsSync(wanted)) return wanted;
  const store = path.dirname(path.dirname(wanted));
  const builds = existsSync(store)
    ? readdirSync(store).filter((dir) => /^webkit-\d+$/.test(dir))
    : [];
  const found = builds
    .sort((a, b) => Number(b.slice(7)) - Number(a.slice(7)))
    .map((dir) => path.join(store, dir, path.basename(wanted)))
    .find((file) => existsSync(file));
  if (!found) throw new Error('WebKit is missing. Run `playwright install webkit`.');
  return found;
};

let said = false;
export const launchStoryBrowser = async () => {
  if (!inWebKit) return chromium.launch();
  const executablePath = findWebKit();
  const browser = await webkit.launch({ executablePath });
  if (!said) console.log(`WebKit ${browser.version()}, ${executablePath}`);
  said = true;
  return browser;
};
