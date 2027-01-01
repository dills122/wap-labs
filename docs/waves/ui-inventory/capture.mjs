// One-off UI inventory capture for the Waves browser story harness.
// Usage: node capture-inventory.mjs <frontend-dir> <output-dir>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const frontend = path.resolve(process.argv[2]);
const out = path.resolve(process.argv[3]);
mkdirSync(out, { recursive: true });

const require = createRequire(path.join(frontend, 'package.json'));
const { chromium } = require('@playwright/test');
const vite = await import(pathToFileURL(require.resolve('vite')).href);

const server = await vite.createServer({
  root: frontend,
  configFile: path.join(frontend, 'vite.config.ts'),
  server: { port: 4417, strictPort: false, host: '127.0.0.1' },
  logLevel: 'error'
});
await server.listen();
const base = `http://127.0.0.1:${server.config.server.port}`;
const browser = await chromium.launch();
const log = [];

const ready = (page) =>
  page.waitForFunction(
    () =>
      document.body.dataset.bootPhase === 'deck-ready' &&
      window.__WAVENAV_STORY_EVIDENCE__?.collect().session.navigationStatus === 'loaded',
    undefined,
    { timeout: 20000 }
  );

async function open({ width = 1280, height = 800, query = '', scheme = 'light', wait = true, init } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme: scheme,
    reducedMotion: 'reduce',
    locale: 'en-US'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  if (init) await page.addInitScript(init);
  await page.goto(`${base}/browser-story.html${query}`);
  if (wait) await ready(page);
  return page;
}

async function shot(page, name, note = '') {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  );
  await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const status = await page
    .evaluate(() => ({
      view: document.querySelector('.browser-shell')?.getAttribute('data-host-view'),
      mode: document.querySelector('.browser-shell')?.getAttribute('data-run-mode'),
      heading: document.querySelector('#active-deck-title')?.textContent?.trim(),
      status: document.querySelector('#status')?.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim() ??
        document.querySelector('#status')?.textContent?.replace(/\s+/g, ' ').trim(),
      toast: document.querySelector('#toast')?.textContent?.trim()
    }))
    .catch(() => ({}));
  log.push({ name, note, ...status });
  console.log('captured', name, JSON.stringify(status));
}

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
async function scene(name, fn) {
  if (only && /^[A-H]-/.test(name) && !only.test(name)) return;
  try {
    await fn();
  } catch (error) {
    log.push({ name, failed: String(error.message ?? error).split('\n')[0] });
    console.log('FAILED', name, String(error.message ?? error).split('\n')[0]);
  }
}

const exampleKey = async (page, pattern) =>
  page.evaluate((source) => {
    const re = new RegExp(source, 'i');
    const option = [...document.querySelectorAll('#local-example option')].find(
      (o) => re.test(o.value) || re.test(o.textContent ?? '')
    );
    return option?.value ?? null;
  }, pattern);

async function loadExample(page, pattern) {
  const key = await exampleKey(page, pattern);
  if (!key) throw new Error('no example matches ' + pattern);
  await page.locator('#local-example').selectOption(key);
  await page.locator('#btn-load-local').click();
  await page.waitForTimeout(400);
  return key;
}

// ---------- A. First run / Welcome ----------
await scene('A-welcome', async () => {
  const page = await open({ query: '?welcome=1' });
  await shot(page, 'a01-welcome-first-run', 'Welcome/Help view on first launch');
  await page.locator('.handset-stage').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await shot(page, 'a02-welcome-shortcuts-scrolled', 'Welcome view lower half: controls, shortcuts, troubleshooting');
  await page.locator('#btn-start-tour').scrollIntoViewIfNeeded();
  await page.locator('#btn-start-tour').click();
  await page.waitForTimeout(500);
  await shot(page, 'a03-tour-your-first-deck', 'Take the Tour loads Your First Deck');
  await page.locator('#btn-welcome-toggle').click();
  await page.locator('#btn-connect-network').click();
  await page.waitForTimeout(500);
  await shot(page, 'a04-welcome-connect-network', 'Connect to a WAP Server: network mode, address focused');
  await page.context().close();
});

await scene('A-boot', async () => {
  const page = await open({
    query: '?host-delay=engineLoadDeckContextFrame:4500',
    wait: false,
    init: () => localStorage.setItem('waves.showWelcomeOnLaunch', 'false')
  });
  await page.waitForSelector('.browser-shell');
  await page.waitForTimeout(700);
  await shot(page, 'a00a-boot-welcome-pending', 'Startup: Welcome shown while engine still loading');
  await page.locator('#btn-welcome-toggle').click();
  await shot(page, 'a00-boot-skeleton', 'Startup before first deck render');
  await page.context().close();
});

// ---------- B. Viewport / Examples mode ----------
await scene('B-viewport', async () => {
  const page = await open();
  await page.locator('#viewport').focus();
  await shot(page, 'b01-viewport-examples-basic', 'Default browser view, Examples mode, Basic Navigation');
  await page.locator('#viewport').press('ArrowDown');
  await shot(page, 'b02-viewport-focus-moved', 'Down moves focus to second link');
  await page.locator('#viewport').press('ArrowUp');
  await page.locator('#viewport').press('Enter');
  await page.waitForTimeout(300);
  await shot(page, 'b03-viewport-next-card', 'Select follows link to next card');
  await page.locator('#btn-back').click();
  await page.waitForTimeout(300);
  await shot(page, 'b04-viewport-back', 'Back returns through card history');
  await page.locator('#btn-back').click();
  await page.waitForTimeout(300);
  await shot(page, 'b05-back-no-history', 'Back with no history');
  await page.locator('#handset-scale-select').selectOption({ index: 2 }).catch(() => {});
  await page.waitForTimeout(200);
  await shot(page, 'b06-handset-scale-larger', 'Footer display scale increased');
  await page.locator('#handset-scale-select').selectOption({ index: 0 }).catch(() => {});
  await page.locator('#viewport-cols').fill('12');
  await page.locator('#viewport-cols').press('Tab');
  await page.waitForTimeout(300);
  await shot(page, 'b07-viewport-cols-12', 'Viewport columns reduced to 12');
  await page.locator('#viewport-cols').fill('0');
  await page.locator('#viewport-cols').press('Tab');
  await page.waitForTimeout(300);
  await shot(page, 'b08-viewport-cols-invalid', 'Invalid viewport columns');
  await page.context().close();
});

await scene('B-examples', async () => {
  const page = await open();
  const decks = [
    ['yourFirstDeck', 'b10-example-your-first-deck', 'Tutorial deck'],
    ['formsSelect(Local)?$|forms-select-local|Forms Select \\(Local\\)', 'b11-example-forms-select', 'Select control deck'],
    ['formsTextSubmit|Forms Text Submit', 'b13-example-forms-text', 'Text input deck'],
    ['wml303|Actions.*Softkeys', 'b16-example-actions-softkeys', 'do-element actions / softkeys'],
    ['wml309|Frame Affordances', 'b17-example-frame-affordances', 'Frame affordances'],
    ['TableCombined|Table Combined', 'b18-example-table', 'Table rendering'],
    ['wrapStress|Wrap Stress', 'b19-example-wrap-stress', 'Wrap stress'],
    ['f202|Deterministic Scroll', 'b20-example-long-scroll', 'Long deck scroll'],
    ['NowrapPanning|Nowrap', 'b21-example-nowrap-pan', 'Horizontal panning'],
    ['timerScriptDialog|Timer.*Dialog', 'b22-example-script-dialog', 'WMLScript dialog + timer'],
    ['externalNavigationIntent|External Navigation', 'b23-example-external-intent', 'External intent in local mode'],
    ['missingFragment|Missing Fragment', 'b24-example-missing-fragment', 'Missing fragment'],
    ['parserRobustness|Parser Robustness', 'b25-example-parser-robustness', 'Parser robustness'],
    ['wml205|Error Recovery', 'b26-example-error-recovery', 'Error recovery deck'],
    ['wml308|Input Title', 'b27-example-input-title', 'Input title']
  ];
  for (const [pattern, name, note] of decks) {
    await scene(name, async () => {
      const key = await loadExample(page, pattern);
      await page.locator('#viewport').focus();
      await shot(page, name, `${note} (${key})`);
      if (name === 'b11-example-forms-select') {
        await page.locator('#viewport').press('Enter');
        await page.waitForTimeout(300);
        await shot(page, 'b12-select-edit-open', 'Select control in edit mode');
        await page.locator('#viewport').press('Escape');
      }
      if (name === 'b13-example-forms-text') {
        await page.locator('#viewport').press('Enter');
        await page.waitForTimeout(300);
        await page.keyboard.type('wave');
        await page.waitForTimeout(200);
        await shot(page, 'b14-text-edit-open', 'Text input in edit mode with draft');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(300);
        await shot(page, 'b15-text-edit-committed', 'Text input committed');
      }
      if (name === 'b23-example-external-intent') {
        for (let i = 0; i < 4; i++) {
          await page.locator('#viewport').press('Enter');
          await page.waitForTimeout(250);
        }
        await shot(page, 'b23b-external-intent-captured', 'External intent captured, not fetched');
      }
      if (name === 'b22-example-script-dialog') {
        await page.locator('#viewport').press('Enter');
        await page.waitForTimeout(600);
        await shot(page, 'b22b-script-dialog-after-select', 'After activating script link');
      }
    });
  }
  await page.context().close();
});

// ---------- C. Network mode ----------
await scene('C-network', async () => {
  const page = await open();
  await page.locator('#btn-mode-network').click();
  await page.waitForTimeout(600);
  await shot(page, 'c01-network-idle', 'Network mode, address field');
  await page.locator('#fetch-url').fill('');
  await page.locator('#btn-fetch-url').click();
  await page.waitForTimeout(400);
  await shot(page, 'c02-network-empty-url', 'Go with empty address');
  await page.locator('#fetch-url').fill('http://fixtures.test/examples/yourFirstDeck.wml');
  await page.locator('#btn-fetch-url').click();
  await page.waitForTimeout(900);
  await shot(page, 'c03-network-loaded', 'Network fetch loaded');
  await page.locator('#fetch-url').fill('http://fixtures.test/examples/unregistered-long-recovery-location.wml');
  await page.locator('#btn-fetch-url').click();
  await page.locator('#btn-navigation-retry').waitFor();
  await page.waitForTimeout(300);
  await shot(page, 'c04-network-error-recovery', 'Failed navigation: recovery bar + toast');
  await page.locator('#btn-navigation-details').click();
  await page.waitForTimeout(400);
  await shot(page, 'c05-network-error-details', 'Details opens Developer Tools');
  await page.locator('#btn-navigation-change-route').click();
  await page.waitForTimeout(400);
  await shot(page, 'c06-network-error-change-route', 'Change route');
  await page.locator('#btn-navigation-return').click().catch(() => {});
  await page.waitForTimeout(400);
  await shot(page, 'c07-network-error-returned', 'Return to last committed deck');
  await page.context().close();
});

await scene('C-loading', async () => {
  const page = await open({ query: '?host-delay=engineLoadDeckContextFrame:4500' });
  await page.locator('#btn-mode-network').click();
  await page.locator('#fetch-url').fill('http://fixtures.test/examples/yourFirstDeck.wml');
  await page.locator('#btn-fetch-url').click();
  await page.waitForFunction(
    () => document.querySelector('#btn-fetch-url').dataset.navigationAction === 'stop'
  );
  await page.waitForTimeout(500);
  await shot(page, 'c08-network-loading', 'Pending navigation: phase bar, Stop');
  await page.locator('#btn-fetch-url').click();
  await page.waitForFunction(
    () => document.querySelector('#btn-fetch-url').dataset.navigationAction === 'go'
  );
  await shot(page, 'c09-network-stopped', 'Navigation stopped');
  await page.context().close();
});

// ---------- D. Library ----------
await scene('D-library', async () => {
  const page = await open();
  await page.locator('#btn-library').click();
  await shot(page, 'd01-library-empty', 'Library, no favorites');
  await page.locator('#library-services-title').scrollIntoViewIfNeeded();
  await shot(page, 'd02-library-services', 'Library scrolled to Services');
  await page.locator('#btn-add-favorite').scrollIntoViewIfNeeded();
  await page.locator('#btn-add-favorite').click();
  await page.locator('#library-favorite-list').getByRole('button').first().waitFor();
  await shot(page, 'd03-library-favorite-added', 'Favorite added');
  const fixture = {
    schemaVersion: 1,
    favorites: [
      {
        id: 'inv-1',
        title: 'Inventory Import',
        target: { kind: 'network', url: 'http://service-01.example.test/deck.wml#card-01' },
        createdAt: '2026-07-30T12:00:00.000Z',
        updatedAt: '2026-07-30T12:00:00.000Z'
      }
    ]
  };
  const file = { name: 'favorites.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)) };
  await page.locator('#favorites-import-file').setInputFiles(file);
  await page.waitForTimeout(500);
  await shot(page, 'd04-library-imported', 'Favorites imported');
  fixture.favorites[0].id = 'inv-2';
  fixture.favorites[0].title = 'Inventory Import (again)';
  await page.locator('#favorites-import-file').setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify(fixture)) });
  await page.locator('#favorite-import-conflict[open]').waitFor();
  await shot(page, 'd05-library-import-conflict', 'Import conflict dialog');
  await page.locator('#favorite-import-conflict button[value="cancel"]').click().catch(() => {});
  await page.locator('#btn-export-favorites').click();
  await page.waitForTimeout(400);
  await shot(page, 'd06-library-export', 'Export favorites result');
  await page.locator('#library-example-list').getByRole('button').nth(2).click();
  await page.waitForTimeout(500);
  await shot(page, 'd07-library-open-example', 'Open example from Library returns to viewport');
  await page.context().close();
});

// ---------- E. Preferences ----------
await scene('E-preferences', async () => {
  const page = await open();
  await page.locator('#btn-preferences').click();
  await shot(page, 'e01-preferences', 'Preferences');
  await page.locator('#btn-save-preferences').scrollIntoViewIfNeeded();
  await shot(page, 'e02-preferences-lower', 'Preferences lower half');
  await page.locator('#preference-high-contrast').check();
  await page.locator('#btn-save-preferences').click();
  await page.waitForTimeout(400);
  await shot(page, 'e03-preferences-saved-high-contrast', 'Saved with high contrast');
  await page.locator('#btn-preferences-close').click();
  await shot(page, 'e04-viewport-high-contrast', 'Browser view, high contrast chrome');
  await page.locator('#btn-preferences').click();
  await page.locator('#btn-request-reset-all').scrollIntoViewIfNeeded();
  await page.locator('#btn-request-reset-all').click();
  await page.locator('#reset-all-confirmation').waitFor();
  await page.locator('#reset-all-confirmation').scrollIntoViewIfNeeded();
  await shot(page, 'e05-preferences-reset-confirmation', 'Reset all confirmation');
  await page.locator('#btn-confirm-reset-all').click();
  await page.waitForTimeout(500);
  await shot(page, 'e06-preferences-after-reset', 'After reset all');
  await page.context().close();
});

// ---------- F. Developer Tools ----------
await scene('F-devtools', async () => {
  const page = await open();
  await page.locator('#viewport').focus();
  await page.locator('#viewport').press('Enter');
  await page.waitForTimeout(200);
  await page.locator('#btn-inspector').click();
  await shot(page, 'f01-devtools-overview', 'Developer Tools docked, Overview');
  await page.locator('#local-example-notes summary').click();
  await page.locator('#devtools-panel-overview .developer-tools-disclosure summary').click();
  await page.waitForTimeout(200);
  await shot(page, 'f02-devtools-overview-expanded', 'Overview with Document and Session State open');
  for (const [tab, n] of [
    ['transport', 'f03'],
    ['runtime', 'f04'],
    ['inspector', 'f05'],
    ['timeline', 'f07'],
    ['source', 'f08']
  ]) {
    await page.locator('#devtools-tab-' + tab).click();
    await page.locator('#devtools-panel-' + tab).waitFor();
    if (tab === 'runtime') {
      await page.locator('#btn-snapshot').click();
      await page.waitForTimeout(300);
    }
    await shot(page, `${n}-devtools-${tab}`, 'Developer Tools ' + tab);
    if (tab === 'inspector') {
      await page.locator('#btn-engine-debug-start').click().catch(() => {});
      await page.waitForTimeout(500);
      await page.locator('#devtools-panel-inspector').evaluate((el) => (el.scrollTop = 99999));
      await shot(page, 'f06-devtools-inspector-start', 'Inspector after Start, scrolled');
    }
    if (tab === 'source') {
      await page
        .locator('#wml-input')
        .fill('<?xml version="1.0"?>\n<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">\n<wml><card id="a" title="Pasted"><p>Pasted deck. <a href="#b">Next</a></p></card><card id="b"><p>Second</p></card></wml>');
      await page.locator('#btn-load-context').click();
      await page.waitForTimeout(500);
      await shot(page, 'f09-devtools-source-loaded', 'Raw WML loaded');
      await page.locator('#wml-input').fill('<wml><card><p>broken');
      await page.locator('#btn-load-context').click();
      await page.waitForTimeout(500);
      await shot(page, 'f10-devtools-source-invalid', 'Invalid raw WML');
    }
  }
  await page.locator('#btn-health').click();
  await page.waitForTimeout(300);
  await shot(page, 'f11-devtools-health', 'Health action');
  await page.locator('#btn-open-devtools-window').click();
  await page.waitForTimeout(600);
  await shot(page, 'f12-devtools-open-window-attempt', 'Open in Window outside native host');
  await page.context().close();
});

await scene('F-devtools-window', async () => {
  const context = await browser.newContext({ viewport: { width: 720, height: 800 } });
  const page = await context.newPage();
  await page.goto(`${base}/devtools.html`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(out, 'f13-devtools-detached-window.png') });
  log.push({ name: 'f13-devtools-detached-window', note: 'Detached Developer Tools page without a live session' });
  await context.close();
});

// ---------- G. Session recovery ----------
await scene('G-recovery', async () => {
  const page = await open({
    query: '?recover-session-url=' + encodeURIComponent('http://fixtures.test/examples/yourFirstDeck.wml')
  });
  await page.waitForTimeout(500);
  await shot(page, 'g01-session-recovery-offer', 'Safe session recovery banner');
  await page.locator('#btn-session-recovery-restore').click();
  await page.waitForTimeout(900);
  await shot(page, 'g02-session-recovery-restored', 'After Restore GET');
  await page.context().close();
});

// ---------- H. Dark + narrow ----------
await scene('H-dark', async () => {
  const page = await open({ scheme: 'dark' });
  await page.locator('#viewport').focus();
  await shot(page, 'h01-dark-viewport', 'OS dark scheme, browser view');
  await page.locator('#btn-inspector').click();
  await shot(page, 'h02-dark-devtools', 'OS dark scheme, Developer Tools');
  await page.locator('#btn-inspector').click();
  await page.locator('#btn-library').click();
  await shot(page, 'h03-dark-library', 'OS dark scheme, Library');
  await page.locator('#btn-preferences').click();
  await shot(page, 'h04-dark-preferences', 'OS dark scheme, Preferences');
  await page.context().close();
  const welcome = await open({ scheme: 'dark', query: '?welcome=1' });
  await shot(welcome, 'h05-dark-welcome', 'OS dark scheme, Welcome');
  await welcome.context().close();
});

for (const [width, height, tag] of [
  [880, 640, 'min'],
  [375, 780, 'narrow']
]) {
  await scene('H-' + tag, async () => {
    const page = await open({ width, height });
    await page.locator('#viewport').focus();
    await shot(page, `h10-${tag}-viewport`, `${width}x${height} browser view`);
    await page.locator('#btn-inspector').click();
    await shot(page, `h11-${tag}-devtools`, `${width}x${height} Developer Tools`);
    await page.locator('#btn-inspector').click().catch(() => {});
    await page.locator('#btn-library').click();
    await shot(page, `h12-${tag}-library`, `${width}x${height} Library`);
    await page.locator('#btn-preferences').click();
    await shot(page, `h13-${tag}-preferences`, `${width}x${height} Preferences`);
    await page.context().close();
    const welcome = await open({ width, height, query: '?welcome=1' });
    await shot(welcome, `h14-${tag}-welcome`, `${width}x${height} Welcome`);
    await welcome.context().close();
  });
}

let merged = log;
if (only) {
  const { readFileSync } = await import('node:fs');
  const prior = JSON.parse(readFileSync(path.join(out, 'capture-log.json'), 'utf8'));
  const names = new Set(log.map((e) => e.name));
  merged = [...prior.filter((e) => !names.has(e.name)), ...log].sort((a, b) => a.name.localeCompare(b.name));
}
writeFileSync(path.join(out, 'capture-log.json'), JSON.stringify(merged, null, 2));
await browser.close();
await server.close();
console.log('done', log.length, 'entries;', log.filter((e) => e.failed).length, 'failed');
