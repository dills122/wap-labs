const SELECTORS = Object.freeze({
  body: 'body',
  runMode: '#run-mode',
  welcome: '#welcome-help-panel',
  connectNetwork: '#btn-connect-network',
  address: '#fetch-url',
  go: '#btn-fetch-url',
  back: '#btn-back',
  reload: '#btn-reload',
  retry: '#btn-navigation-retry',
  returnToDeck: '#btn-navigation-return',
  viewport: '#viewport',
  toast: '#toast',
  status: '#status',
  announcer: '#live-announcer',
  softkeys: Object.freeze({ up: '#btn-up', select: '#btn-enter', down: '#btn-down' })
});

const SAME_TASK_SUBMIT_SCRIPT = `
const finalCharacter = arguments[0];
const submission = arguments[1];
const viewport = document.querySelector('#viewport');
if (!(viewport instanceof HTMLElement)) {
  throw new Error('Waves viewport is unavailable');
}
viewport.focus();
const characterEvent = new KeyboardEvent('keydown', {
  key: finalCharacter,
  bubbles: true,
  cancelable: true,
  composed: true
});
viewport.dispatchEvent(characterEvent);
if (submission === 'enter') {
  const submitEvent = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    composed: true
  });
  viewport.dispatchEvent(submitEvent);
} else {
  const selectButton = document.querySelector('#btn-enter');
  if (!(selectButton instanceof HTMLButtonElement)) {
    throw new Error('Waves Select button is unavailable');
  }
  selectButton.click();
}
`;

// The click is still issued through WebDriver. Measure inside the document so
// driver IPC and polling time do not inflate the browser's acknowledgement.
const INSTALL_STOP_TIMING_SCRIPT = `
const button = arguments[0];
const status = document.querySelector('#status')?.shadowRoot?.querySelector('#status-root');
if (!(button instanceof HTMLButtonElement) || !status) throw new Error('Stop timing controls unavailable');
const probe = { startedAt: null, elapsedMs: null, observer: null, onClick: null };
probe.onClick = () => { probe.startedAt = performance.now(); };
probe.observer = new MutationObserver(() => {
  if (probe.startedAt !== null && probe.elapsedMs === null && status.textContent?.includes('Navigation stopped.')) {
    probe.elapsedMs = performance.now() - probe.startedAt;
  }
});
probe.observer.observe(status, { childList: true, subtree: true, characterData: true });
button.addEventListener('click', probe.onClick, { capture: true, once: true });
window.__wavesNativeStopTiming = probe;
`;
const READ_STOP_TIMING_SCRIPT = 'return window.__wavesNativeStopTiming?.elapsedMs ?? null;';
const CLEAR_STOP_TIMING_SCRIPT = `
const probe = window.__wavesNativeStopTiming;
if (probe) {
  probe.observer.disconnect();
  arguments[0].removeEventListener('click', probe.onClick, true);
  delete window.__wavesNativeStopTiming;
}
`;

function stripSensitiveAddress(rawAddress) {
  const address = new URL(rawAddress);
  address.search = '';
  address.hash = '';
  return address.href;
}

export function createWavesDriver({ driver, selector, waitUntil, keys = { Enter: 'Enter' }, controlledHttpBase }) {
  if (!driver || typeof driver.findElement !== 'function') {
    throw new Error('Waves driver requires a WebDriver session');
  }
  if (typeof selector !== 'function' || typeof waitUntil !== 'function') {
    throw new Error('Waves driver requires selector and wait dependencies');
  }

  const find = (name) => driver.findElement(selector(name));
  const sendViewportKeys = async (value) => {
    const viewport = await find(SELECTORS.viewport);
    const target = await driver.executeScript(
      'arguments[0].focus(); return document.activeElement;', viewport
    );
    await target.sendKeys(value);
  };
  const readText = async (element) =>
    driver.executeScript('return arguments[0].textContent ?? "";', element);
  const isVisibleError = async (toast) =>
    (await toast.isDisplayed()) && (await toast.getAttribute('class')).split(/\s+/).includes('toast-error');
  const compactVisibleText = (value) => value.replace(/\s+/g, '');
  const readStatusText = async (element) =>
    driver.executeScript(
      'return arguments[0].shadowRoot?.querySelector("#status-root")?.textContent ?? "";',
      element
    );
  const isBrowserInteractionIdle = async (navigationButton, body) => {
    const navigationAction = await navigationButton.getAttribute('data-navigation-action');
    if (navigationAction !== 'go') return false;
    return (await body.getAttribute('data-engine-action-state')) === 'idle';
  };
  const waitForMessage = async (name, read, expected, description) => {
    const source = await find(name);
    const navigationButton = await find(SELECTORS.go);
    const body = await find(SELECTORS.body);
    return waitUntil(async () => {
      const text = await read(source);
      if (!text.includes(expected)) return false;
      return (await isBrowserInteractionIdle(navigationButton, body)) ? text : false;
    }, { description: `${description} ${JSON.stringify(expected)}` });
  };
  const waitForStatusText = (expected) =>
    waitForMessage(SELECTORS.status, readStatusText, expected, 'status text');
  const waitForNavigationAction = async (expected) => {
    if (expected !== 'go' && expected !== 'stop') {
      throw new Error('navigation action must be go or stop');
    }
    const button = await find(SELECTORS.go);
    const body = expected === 'go' ? await find(SELECTORS.body) : undefined;
    return waitUntil(async () => {
      const action = await button.getAttribute('data-navigation-action');
      if (action !== expected) return false;
      if (expected === 'go' && !(await isBrowserInteractionIdle(button, body))) return false;
      return action;
    }, { description: `navigation action ${JSON.stringify(expected)}` });
  };
  const submitAddress = async (address) => {
    if (typeof address !== 'string' || address.length === 0 || address.length > 2_048) {
      throw new Error('Waves address must be a bounded non-empty string');
    }
    const input = await find(SELECTORS.address);
    await input.click();
    await input.clear();
    await input.sendKeys(address);
    await (await find(SELECTORS.go)).click();
  };
  const requireWapAddress = (address) => {
    const parsed = new URL(address);
    if (parsed.protocol !== 'wap:' && parsed.protocol !== 'waps:') {
      throw new Error('Waves E2E accepts only wap:// or waps:// addresses');
    }
  };
  const requireControlledHttpAddress = (address) => {
    if (!controlledHttpBase) throw new Error('controlled HTTP origin is not configured');
    const base = new URL(controlledHttpBase);
    const parsed = new URL(address);
    const validPath =
      parsed.pathname === '/e2e/recovery.wml' ||
      /^\/e2e\/navigation\/[a-z0-9][a-z0-9-]{0,55}-a(?:[1-9][0-9]{0,3})\/(?:interrupted|oversized|malformed|unsupported)\.wmlc$/.test(parsed.pathname) ||
      /^\/e2e\/navigation\/[a-z0-9][a-z0-9-]{0,55}-a(?:[1-9][0-9]{0,3})\/slow(?:-body)?\.wml$/.test(
        parsed.pathname
      );
    if (
      base.protocol !== 'http:' ||
      base.hostname !== '127.0.0.1' ||
      !base.port ||
      base.pathname !== '/' ||
      base.search ||
      base.hash ||
      base.username ||
      base.password ||
      parsed.origin !== base.origin ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !validPath
    ) {
      throw new Error('Waves E2E accepts only approved paths on the controlled HTTP origin');
    }
  };
  const startWapUrl = async (address) => {
    requireWapAddress(address);
    await waitForNavigationAction('go');
    await submitAddress(address);
    await waitForNavigationAction('stop');
  };
  const openWapUrl = async (address) => {
    requireWapAddress(address);
    await waitForNavigationAction('go');
    await submitAddress(address);
  };
  const readSanitizedAddress = async () => {
    const rawAddress = await (await find(SELECTORS.address)).getAttribute('value');
    return stripSensitiveAddress(rawAddress);
  };

  return Object.freeze({
    async launchWaves() {
      const body = await find(SELECTORS.body);
      await waitUntil(async () => {
        const phase = await body.getAttribute('data-boot-phase');
        return phase === 'engine-ready' || phase === 'deck-ready' ? phase : false;
      }, { description: 'Waves engine-ready or deck-ready boot phase' });
      const mode = await (await find(SELECTORS.runMode)).getAttribute('value');
      if (mode !== 'network') {
        throw new Error(`Waves launched in unexpected run mode: ${mode}`);
      }
      await waitForStatusText('Ready. WAP gateway responded at ');
    },

    async dismissWelcome() {
      const welcome = await find(SELECTORS.welcome);
      if (await welcome.isDisplayed()) {
        await (await find(SELECTORS.connectNetwork)).click();
        await waitUntil(async () => !(await welcome.isDisplayed()), {
          description: 'network welcome panel to close'
        });
      }
    },

    async openWapUrl(address) {
      await openWapUrl(address);
    },

    async startWapUrl(address) {
      await startWapUrl(address);
    },

    async startControlledHttpUrl(address) {
      requireControlledHttpAddress(address);
      await waitForNavigationAction('go');
      await submitAddress(address);
      await waitForNavigationAction('stop');
    },

    async openControlledHttpUrl(address) {
      requireControlledHttpAddress(address);
      await waitForNavigationAction('go');
      await submitAddress(address);
    },

    async replaceControlledHttpUrl(address) {
      requireControlledHttpAddress(address);
      await waitForNavigationAction('stop');
      const input = await find(SELECTORS.address);
      await input.click();
      await input.clear();
      await input.sendKeys(address);
      await input.sendKeys(keys.Enter);
    },

    async replaceWapUrl(address) {
      requireWapAddress(address);
      await waitForNavigationAction('stop');
      const input = await find(SELECTORS.address);
      await input.click();
      await input.clear();
      await input.sendKeys(address);
      await input.sendKeys(keys.Enter);
    },

    async submitAddress(address) {
      await submitAddress(address);
    },

    async focusViewport() {
      await (await find(SELECTORS.viewport)).click();
    },

    async pressSoftkey(softkey) {
      const target = SELECTORS.softkeys[softkey];
      if (!target) {
        throw new Error(`unknown Waves softkey: ${softkey}`);
      }
      await (await find(target)).click();
    },

    async pressKeyboardKey(key) {
      const value = keys[key] ?? key;
      await sendViewportKeys(value);
    },

    // Use the actual keyboard target. Refocusing the viewport here can hide
    // lost focus after a softkey or a navigation recovery action.
    async pressFocusedKey(key) {
      await driver.actions({ async: true }).sendKeys(keys[key] ?? key).perform();
    },

    async retryNavigation() {
      await (await find(SELECTORS.retry)).click();
    },

    async clickNavigationErrorTitle() {
      await (await find('#navigation-error-title')).click();
    },

    async returnToDeck() {
      await (await find(SELECTORS.returnToDeck)).click();
    },

    async goBack() {
      await (await find(SELECTORS.back)).click();
    },

    async reload() {
      await (await find(SELECTORS.reload)).click();
    },

    async stopNavigation() {
      await waitForNavigationAction('stop');
      await (await find(SELECTORS.go)).click();
      await waitForNavigationAction('go');
      return waitForStatusText('Navigation stopped.');
    },

    async stopNavigationMeasured() {
      await waitForNavigationAction('stop');
      const button = await find(SELECTORS.go);
      await driver.executeScript(INSTALL_STOP_TIMING_SCRIPT, button);
      try {
        await button.click();
        await waitForNavigationAction('go');
        const status = await waitForStatusText('Navigation stopped.');
        const acknowledgementMs = await waitUntil(async () => {
          const value = await driver.executeScript(READ_STOP_TIMING_SCRIPT);
          return typeof value === 'number' && Number.isFinite(value) && value >= 0
            ? { value }
            : false;
        }, { description: 'in-browser Stop acknowledgement timing' });
        return { status, acknowledgementMs: acknowledgementMs.value };
      } finally {
        await driver.executeScript(CLEAR_STOP_TIMING_SCRIPT, button);
      }
    },

    async typeText(value) {
      if (typeof value !== 'string') {
        throw new Error('Waves text input must be a string');
      }
      await sendViewportKeys(value);
    },

    async typeFinalCharacterAndSubmitInOneTask(finalCharacter, submission) {
      if (typeof finalCharacter !== 'string' || [...finalCharacter].length !== 1) {
        throw new Error('same-task submission requires one final character');
      }
      if (submission !== 'enter' && submission !== 'select') {
        throw new Error('same-task submission must be enter or select');
      }
      await driver.executeScript(SAME_TASK_SUBMIT_SCRIPT, finalCharacter, submission);
    },

    async waitForDeckText(expected) {
      const viewport = await find(SELECTORS.viewport);
      const navigationButton = await find(SELECTORS.go);
      const body = await find(SELECTORS.body);
      return waitUntil(async () => {
        const text = await readText(viewport);
        if (!compactVisibleText(text).includes(compactVisibleText(expected))) return false;
        return (await isBrowserInteractionIdle(navigationButton, body)) ? text : false;
      }, { description: `deck text ${JSON.stringify(expected)}` });
    },

    async waitForCanvasPaint() {
      const canvas = await find('#viewport canvas.viewport-canvas');
      await waitUntil(() => driver.executeScript((surface) => {
        const width = Math.min(surface.width, 256);
        const height = Math.min(surface.height, 128);
        const context = surface.getContext('2d');
        if (!context || !width || !height) return false;
        // The renderer clears the backing to transparent before drawing text.
        // Require both ink and background, allowing for antialiased glyphs.
        const { data } = context.getImageData(0, 0, width, height);
        let ink = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] >= 32) ink++;
        }
        const fraction = ink / (width * height);
        return fraction >= 0.001 && fraction < 1;
      }, canvas), { description: 'gateway home canvas paint' });
    },

    async liveAnnouncementMatches(expected) {
      return driver.executeScript(
        'return document.querySelector("#live-announcer")?.textContent === arguments[0];',
        expected
      );
    },

    async waitForAnnouncement(expected) {
      return waitForMessage(SELECTORS.announcer, readText, expected, 'announcement');
    },

    async waitForStatus(expected) {
      const status = await find(SELECTORS.status);
      const text = await waitForStatusText(expected);
      const tone = await status.getAttribute('tone');
      let displayed = await status.isDisplayed();
      if (!displayed && tone === 'error') {
        const messages = await driver.findElements(selector(
          '#navigation-phase-bar[data-navigation-state="error"] .phase-bar-error-copy > :is(#navigation-error-message, #toast.toast-error)'
        ));
        for (const message of messages) {
          if (await message.isDisplayed() && (await readText(message)) === text) {
            displayed = true;
            break;
          }
        }
      }
      return { text, tone, displayed };
    },

    async isErrorToastVisible() {
      return isVisibleError(await find(SELECTORS.toast));
    },

    async waitForScriptFailure() {
      const toast = await find(SELECTORS.toast);
      return waitUntil(async () => {
        const text = await readText(toast);
        if (!text.includes('Script error (host binding error):')) return false;
        return (await isVisibleError(toast)) ? text : false;
      }, { description: 'visible fatal script error' });
    },

    async waitForScriptFailureDismissed() {
      const toast = await find(SELECTORS.toast);
      return waitUntil(async () => !(await toast.isDisplayed()), {
        description: 'script error notification to dismiss'
      });
    },

    async readNavigationFailure() {
      const title = await find('#navigation-error-title');
      const correlation = await find('#navigation-correlation-id');
      return {
        title: await readText(title),
        correlation: await readText(correlation),
        displayed: (await title.isDisplayed()) && (await correlation.isDisplayed())
      };
    },

    async readSanitizedAddress() {
      return readSanitizedAddress();
    },

    async withEphemeralAddress(callback) {
      if (typeof callback !== 'function') {
        throw new Error('ephemeral address access requires a callback');
      }
      const rawAddress = await (await find(SELECTORS.address)).getAttribute('value');
      return callback(rawAddress);
    },

    async waitForAddress(expected) {
      const sanitizedExpected = stripSensitiveAddress(expected);
      return waitUntil(async () => {
        const observed = await readSanitizedAddress();
        return observed === sanitizedExpected ? observed : false;
      }, { description: `address ${JSON.stringify(sanitizedExpected)}` });
    }
  });
}
