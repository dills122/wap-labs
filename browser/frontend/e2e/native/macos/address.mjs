import { waitForCondition } from '../waits.mjs';

// WebKit can still report document focus when AppKit has stopped routing clicks
// to this window. Reacquire the window only before the click. From that point
// on, a focus change must fail the test, never trigger a retry or a DOM focus().
export function createAddressGestures(
  { read, activate, click, selectAll, erase, type, trace = () => {} },
  waitOptions = {}
) {
  const ready = (s) => s.active && s.key && s.doc;
  const focused = (s) => ready(s) && s.first && s.focused;
  const sample = async (stage, expected) => {
    const state = await read(expected);
    trace(stage, state);
    return state;
  };
  const wait = (description, accept, expected) =>
    waitForCondition({
      timeoutMs: 2500,
      pollIntervalMs: 25,
      ...waitOptions,
      description,
      observe: () => sample(description, expected),
      accept
    });
  const requireKey = (s) => {
    if (!s.active || !s.key) throw new Error('Lost Mac key window during address edit');
  };
  const requireFocus = (s) => {
    requireKey(s);
    if (!focused(s)) throw new Error('Lost WKWebView address focus during edit');
    return true;
  };
  return {
    async click() {
      const before = await sample('before activation');
      if (!before.key || !before.active) await activate(before);
      await wait('Mac key window and focused document', ready);
      await click();
      await wait('WKWebView address focus after click', (s) => {
        requireKey(s);
        if (s.length !== before.length) throw new Error('Address changed on click');
        return focused(s);
      });
    },
    async clear() {
      const before = await sample('before selection');
      requireFocus(before);
      if (before.length === 0) return;
      await selectAll();
      await wait(
        'full address selection',
        (s) => requireFocus(s) && s.length === before.length && s.selected === before.length
      );
      await erase();
      await wait('empty address after Backspace', (s) => requireFocus(s) && s.length === 0);
    },
    async sendKeys(address) {
      const before = await sample('before typing');
      requireFocus(before);
      if (before.length) throw new Error('Address no longer empty before typing');
      await type(address);
      await wait('exact address replacement', (s) => requireFocus(s) && s.matches, address);
    }
  };
}
