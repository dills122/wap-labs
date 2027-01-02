import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { waitForCondition } from '../waits.mjs';
import { createWavesDriver } from '../waves-driver.mjs';
import { createAddressGestures } from './address.mjs';

// ANSI virtual key codes for the controlled UI fixtures.
const codes = 'asdfhgzxcv bqweryt123465=97-80]ou[ip lj k;  /nm.';
const specialKeys = new Map([
  ['Enter', ['\r', 36]],
  ['Escape', ['\x1b', 53]],
  ['Backspace', ['\x7f', 51]],
  ['ArrowDown', ['\uf701', 125, 0xa00000]]
]);
const shifted = { ':': ';', '?': '/', _: '-', '#': '3', '&': '7' };
const quote = JSON.stringify;

export function createMacDriver(send, signal, trace) {
  const evaluate = async (script) => (await send('js', { script })).value;
  const click = async (ref, address = false) => {
    const point = () =>
      send('js', {
        script: `(() => {
      const e = ${ref};
      if (!e || e.disabled) return null;
      const r = e.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return document.hasFocus() && e.contains(document.elementFromPoint(x, y)) ? { x, y, innerHeight } : null;
    })()`
      });
    let state = await point();
    // A long wait can leave the window inactive between user gestures. The
    // address field already handles this in createAddressGestures.
    trace('before pointer', { active: state.active, key: state.key, hit: !!state.value });
    if (!address && (!state.active || !state.key))
      await send('activate', { inactive: !state.active });
    if (!state.active || !state.key || !state.value) {
      state = await waitForCondition({
        description: 'key window with a visible click target',
        observe: point,
        accept: (next) => next.active && next.key && !!next.value,
        timeoutMs: 2500,
        pollIntervalMs: 25,
        signal
      });
      trace('pointer ready', { active: state.active, key: state.key, hit: !!state.value });
    }
    const { height, value } = state;
    await send('click', { x: value.x, y: value.y + height - value.innerHeight });
  };
  const read = async (expected) => {
    const { active, key, first, value } = await send('js', {
      script: `(() => {
      const field = document.querySelector('#fetch-url');
      return {
        doc: document.hasFocus(), focused: document.activeElement === field,
        length: field.value.length, selected: field.selectionEnd - field.selectionStart,
        matches: field.value === ${quote(expected ?? null)}
      };
    })()`
    });
    return { active, key, first: Boolean(first), ...value };
  };
  const key = (ch, code, mods = 0) => send('key', { ch, code, mods });
  const type = async (text) => {
    if (specialKeys.has(text)) {
      await key(...specialKeys.get(text));
      return;
    }
    for (const ch of text) {
      const base = shifted[ch] ?? ch.toLowerCase();
      const code = ch === ' ' ? 49 : ch === 'é' ? 14 : codes.indexOf(base);
      if (code < 0) throw new Error('Unsupported fixture character');
      await key(ch, code, base === ch ? 0 : 1 << 17);
    }
  };
  // Let the WebView deliver the input and paint before checking unchanged
  // text or sending another softkey. Do not move focus to make the test pass.
  const afterPaint = async () => {
    await evaluate(
      'window.__wavesPainted = false; requestAnimationFrame(() => requestAnimationFrame(() => { window.__wavesPainted = true })); true'
    );
    await waitForCondition({
      description: 'WKWebView paint after input',
      observe: () => evaluate('window.__wavesPainted'),
      timeoutMs: 2500,
      pollIntervalMs: 20,
      signal
    });
  };
  const press = async (value) => {
    await type(value);
    await afterPaint();
  };
  const gestures = createAddressGestures(
    {
      read,
      trace,
      activate: (state) => send('activate', { inactive: !state.active }),
      click: () => click('document.querySelector("#fetch-url")', true),
      selectAll: () => key('a', 0, 1 << 20),
      erase: () => key('\x7f', 51),
      type
    },
    { signal }
  );

  return {
    async switchWindow() {
      const result = await send('switchWindow');
      if (!result.value || result.key) throw new Error('Could not move key window for test');
    },
    read,
    actions: () => ({ sendKeys: (value) => ({ perform: () => press(value) }) }),
    async findElements(css) {
      const length = await evaluate(`document.querySelectorAll(${quote(css)}).length`);
      return Promise.all(Array.from({ length }, (_, index) => this.findElement(css, index)));
    },
    async findElement(css, index = 0) {
      const ref = `document.querySelectorAll(${quote(css)})[${index}]`;
      return {
        ref,
        getAttribute: (name) =>
          evaluate(name === 'value' ? `${ref}.value` : `${ref}.getAttribute(${quote(name)})`),
        isDisplayed: () =>
          evaluate(`((e) => !!(e && e.getClientRects().length &&
          getComputedStyle(e).visibility === "visible" && +getComputedStyle(e).opacity > 0))(${ref})`),
        ...(css === '#fetch-url'
          ? {
              ...gestures,
              async sendKeys(value) {
                if (value !== 'Enter') return gestures.sendKeys(value);
                const state = await read();
                if (!state.focused || !state.doc || !state.length)
                  throw new Error('Address lost before Enter');
                await press(value);
              }
            }
          : {
              async click() {
                await click(ref);
                await afterPaint();
              }
            })
      };
    },
    async executeScript(body, ...args) {
      const fn = typeof body === 'function' ? body.toString() : `function(){${body}}`;
      const expr = `(${fn})(${args.map((arg) => arg?.ref ?? quote(arg)).join(',')})`;
      if (typeof body === 'string' && body.includes('return document.activeElement;')) {
        const target = await evaluate(`(${expr}).id`);
        if (!['viewport', 'viewport-text-input'].includes(target))
          throw new Error('Missing handset focus');
        return { sendKeys: press };
      }
      return evaluate(`${expr} ?? null`);
    }
  };
}

async function startSession({
  application,
  environment,
  signal,
  onProcessStarted,
  startupTimeoutMs
}) {
  const home = environment.XDG_RUNTIME_DIR;
  const bundle = 'com.wavenav.' + environment.NATIVE_E2E_RUN_ID;
  const trace = (stage, state) =>
    appendFileSync(path.join(home, 'macos-address.jsonl'), quote({ stage, ...state }) + '\n', {
      mode: 0o600
    });
  const child = spawn(application, [], {
    stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
    cwd: home,
    env: {
      PATH: environment.PATH,
      TMPDIR: home + '/',
      HOME: home,
      CFFIXED_USER_HOME: home,
      WAVES_ADDRESS_TEST: '1',
      WAVES_FETCH_ROUTING_MANIFEST: environment.WAVES_FETCH_ROUTING_MANIFEST,
      WAVES_FETCH_DESTINATION_POLICY: environment.WAVES_FETCH_DESTINATION_POLICY,
      WAVES_FETCH_TRANSPORT_PROFILE: environment.WAVES_FETCH_TRANSPORT_PROFILE,
      WAVES_FETCH_TRANSPORT_FALLBACK: environment.WAVES_FETCH_TRANSPORT_FALLBACK,
      LOWBAND_TRANSPORT_PROFILE: environment.LOWBAND_TRANSPORT_PROFILE
    }
  });
  const closed = once(child, 'close').catch(() => [null]);
  const replies = createInterface({ input: child.stdio[3] })[Symbol.asyncIterator]();
  const terminate = () => child.kill('SIGKILL');
  let stopping;
  const stop = () =>
    (stopping ??= (async () => {
      child.stdin.end();
      const timer = setTimeout(terminate, 3000);
      try {
        const [code] = await closed;
        if (code !== 0) throw new Error('Waves did not exit cleanly');
        return { webdriverSession: 'closed', processGroup: 'terminated' };
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', terminate);
      }
    })());
  const send = async (op, args) => {
    signal.throwIfAborted();
    if (op === 'activate' && args?.inactive) {
      const helper = path.resolve(application, '../../../../activate');
      execFileSync(helper, [String(child.pid), bundle, application], { timeout: 1500 });
    }
    if (op) child.stdin.write(quote({ op, ...args }) + '\n');
    const { value, done } = await replies.next();
    if (done) throw new Error('Waves closed during test');
    const reply = JSON.parse(value);
    if (reply.error != null) {
      trace('command rejected', { op, active: reply.active, key: reply.key, first: !!reply.first });
      throw new Error(`WKWebView test command failed: ${op}`);
    }
    return reply;
  };
  signal.addEventListener('abort', terminate, { once: true });
  child.stdin.on('error', terminate);
  const startupTimer = setTimeout(terminate, startupTimeoutMs);
  try {
    onProcessStarted(child);
    const info = await send();
    if (!info.private || info.value !== bundle) {
      throw new Error('Expected the private Waves test bundle');
    }
    trace('launch', { active: info.active, key: info.key });
    if (!info.key || !info.active) await send('activate', { inactive: !info.active });
    await waitForCondition({
      description: 'active Waves window',
      observe: () => send('js', { script: 'document.hasFocus()' }),
      accept: (s) => s.active && s.key && s.value,
      timeoutMs: startupTimeoutMs,
      signal
    });
    return { driver: createMacDriver(send, signal, trace), stop };
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(startupTimer);
  }
}

export function macUiOptions(mode) {
  const switchWindow = mode === '--macos-address';
  return {
    provider: { startSession },
    selector: (css) => css,
    createWaves(options) {
      const waves = createWavesDriver(options);
      if (mode === '--macos-ui') return waves;
      const { driver } = options;
      let recovery = false;
      const beforeWait = (action) => async () => {
        const result = await action();
        if (switchWindow) await driver.switchWindow();
        recovery = true;
        return result;
      };
      return {
        ...waves,
        stopNavigationMeasured: beforeWait(waves.stopNavigationMeasured),
        waitForScriptFailure: beforeWait(waves.waitForScriptFailure),
        async openWapUrl(address) {
          if (recovery) {
            const before = await driver.read();
            console.log('WKWebView before recovery', before);
            if (before.key === switchWindow || !before.length) {
              throw new Error('Unexpected recovery focus or empty address');
            }
          }
          await waves.openWapUrl(address);
        }
      };
    }
  };
}
