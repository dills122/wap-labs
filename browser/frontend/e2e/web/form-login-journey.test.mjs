import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { before, after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';
import { createOriginObserver } from '../native/origin-observer.mjs';

import { parseExampleMetadata } from '../../../../engine-wasm/host-sample/scripts/generate-example-manifest.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const entry = 'e2e/web/form-journey.html';
let temp, browser, origin, web, observer;

before(async () => {
  temp = await mkdtemp(path.join(tmpdir(), 'waves-form-'));
  const dist = path.join(temp, 'dist');
  await build({
    root,
    configFile: false,
    logLevel: 'error',
    build: {
      outDir: dist,
      rollupOptions: { input: path.join(root, entry) }
    }
  });
  const binary = path.join(temp, 'origin');
  execFileSync('go', ['build', '-o', binary, './testdata/form_journey_origin.go'], {
    cwd: path.resolve(root, '../../wml-server')
  });
  const source = path.resolve(root, '../../engine-wasm/examples/source/forms-unicode-post.wml');
  const fixture = path.join(temp, 'unicode.wml');
  await writeFile(fixture, parseExampleMetadata(await readFile(source, 'utf8'), source).wml);
  origin = spawn(binary, [dist, fixture]);
  const lines = createInterface({ input: origin.stdout });
  const [line] = await Promise.race([
    once(lines, 'line'),
    once(origin, 'exit').then(() => {
      throw new Error('Form journey fixture exited before startup');
    })
  ]);
  lines.close();
  const [base, internal] = line.split(' ');
  web = base;
  observer = createOriginObserver({
    metricsUrl: internal + '/metrics',
    expectedOriginInstanceId: 'form-journey',
    quiescenceMs: 250,
    timeoutMs: 5000
  });
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (origin && origin.exitCode === null) {
    const closed = once(origin, 'exit');
    origin.stdin.end();
    await closed;
  }
  if (temp) await rm(temp, { recursive: true, force: true });
});

async function handset(t) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  t.after(() => page.close());
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === web ? route.continue() : route.abort()
  );
  await page.goto(web + '/' + entry);
  await expect(page.locator('body')).toHaveAttribute('data-form-journey', 'ready');
  return page;
}

async function open(page, route) {
  await page.locator('#fetch-url').fill('http://localhost' + route);
  await page.locator('#btn-fetch-url').click();
}

async function deck(page, expected, label) {
  // Boolean-only failures: an auth deck can contain a username or session handle.
  await expect
    .poll(
      () =>
        page
          .locator('#viewport')
          .evaluate(
            (node, value) => node.textContent.replace(/\s/g, '').includes(value.replace(/\s/g, '')),
            expected
          ),
      { message: label }
    )
    .toBe(true);
}

async function privatePin(page, pin) {
  for (let i = 0; i < pin.length; i++) {
    await page.keyboard.press(pin[i]);
    await expect
      .poll(
        () =>
          page.evaluate(
            ({ count, digit }) => {
              const mirror = document.querySelector('#viewport').textContent;
              const status = document
                .querySelector('#status')
                .shadowRoot.querySelector('#status-root').textContent;
              return (
                (mirror.match(/\*+/) ?? [''])[0].length === count &&
                !mirror.includes(digit) &&
                status.includes('Editing private input.') &&
                document.querySelector('#live-announcer').textContent === 'Editing private input.'
              );
            },
            { count: i + 1, digit: pin[i] }
          ),
        { message: 'Masked draft and neutral status' }
      )
      .toBe(true);
  }
  await page.keyboard.press('Enter');
}

test('same account registers, retries a rejected PIN, opens portal and logs out', async (t) => {
  const page = await handset(t);
  const username = 'journeyuser';
  const pin = '8376';
  await open(page, '/register?e2e_action=form-register-a1');
  await deck(page, 'Create account', 'Registration form');
  const viewport = page.locator('#viewport');
  await viewport.focus();
  await page.keyboard.type(username);
  await page.keyboard.press('ArrowDown');
  await privatePin(page, pin);
  await deck(page, 'User ' + username + ' created.', 'Registration accepted');
  await observer.waitForActionExactlyOnce('form-register-a1', { kind: 'register' });

  await open(page, '/login?e2e_action=form-login-a1');
  await deck(page, 'Enter username', 'Login form');
  await viewport.focus();
  await page.keyboard.type(username);
  await page.keyboard.press('ArrowDown');
  await privatePin(page, '4925');
  await deck(page, 'Invalid username or PIN.', 'Incorrect PIN rejected');
  await observer.waitForActionExactlyOnce('form-login-a1', { kind: 'login', phase: 'validation' });
  await viewport.focus();
  await page.keyboard.press('ArrowDown');
  const retainedLength = await viewport.evaluate(
    (node) => (node.textContent.match(/\*+/) ?? [''])[0].length
  );
  for (let i = 0; i < retainedLength; i++) await page.keyboard.press('Backspace');
  await privatePin(page, pin);
  await deck(page, 'Authenticated as ' + username, 'Corrected PIN accepted');
  await observer.waitForActionExactlyOnce('form-login-a2', { kind: 'login' });
  await page.locator('#btn-enter').click();
  await deck(page, 'Welcome, ' + username, 'Same account in protected portal');
  const portal = await page.locator('#fetch-url').inputValue();
  await page.locator('#btn-down').click();
  await page.locator('#btn-down').click();
  await page.locator('#btn-enter').click();
  await deck(page, 'Your session has ended.', 'Logged out');
  const response = await fetch(web + '/deck/portal' + new URL(portal).search);
  assert.ok(
    response.status === 401 && (await response.text()).includes('invalid or expired'),
    'Logged-out session rejected by origin'
  );
});

test('composition and supplementary characters survive Backspace immediately followed by submit', async (t) => {
  const page = await handset(t);
  await open(page, '/unicode');
  await deck(page, 'Sample:', 'Unicode form');
  await page.locator('#viewport').focus();
  await page.keyboard.type('x');
  const ime = await page.context().newCDPSession(page);
  try {
    await ime.send('Input.imeSetComposition', { text: 'é😀', selectionStart: 3, selectionEnd: 3 });
    await ime.send('Input.insertText', { text: 'é😀' });
  } finally {
    await ime.detach();
  }
  await page.keyboard.insertText('😀');
  await deck(page, 'xé😀😀', 'Draft before deletion');
  await page.evaluate(() => {
    for (const key of ['Backspace', 'Enter']) {
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
    }
  });
  await deck(page, 'Exact UTF-8 submission received', 'Origin received exact encoded bytes');
  await expect(page.locator('#status #status-root')).toContainText('Fetched and loaded');
});

test('origin menu announces Register and activates the selected destination', async (t) => {
  const page = await handset(t);
  await open(page, '/');
  await deck(page, 'Open Menu', 'Origin home');
  const viewport = page.locator('#viewport');
  await viewport.press('Enter');
  const names = [
    '1. Login',
    '2. Register',
    '3. About Stack',
    '4. Example Directory',
    '5. Pocket Portal'
  ];
  await expect(viewport.getByRole('link')).toHaveCount(names.length);
  for (const name of names) {
    await expect(viewport.getByRole('link', { name, exact: true })).toHaveCount(1);
  }
  await expect(
    viewport.getByRole('link').and(viewport.locator('[aria-current="true"]'))
  ).toHaveAccessibleName(names[0]);
  await viewport.press('ArrowDown');
  await expect(
    viewport.getByRole('link').and(viewport.locator('[aria-current="true"]'))
  ).toHaveAccessibleName(names[1]);
  await expect(page.locator('#live-announcer')).toContainText(names[1]);
  await viewport.press('Enter');
  await deck(page, 'Create account', 'Announced registration form opened');
});
