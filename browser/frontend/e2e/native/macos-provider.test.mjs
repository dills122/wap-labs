import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { createMacDriver } from './macos/provider.mjs';

function fixture({
  active = true,
  key = true,
  target = 'viewport',
  address = 'wap://localhost/'
} = {}) {
  const commands = [];
  const elements = [{ id: 'one' }, { id: 'two' }];
  const field = { value: address, selectionStart: 0, selectionEnd: 0 };
  const button = {
    contains: (element) => element === button,
    getBoundingClientRect: () => ({ x: 12, y: 36, width: 100, height: 48 })
  };
  const page = {
    document: {
      activeElement: target === 'fetch-url' ? field : { id: target },
      hasFocus: () => true,
      querySelector: () => field,
      querySelectorAll: (css) => (css === 'button' ? [button] : elements),
      elementFromPoint: () => button
    },
    window: {},
    innerHeight: 720,
    requestAnimationFrame: (callback) => callback()
  };
  const send = async (op, args) => {
    if (op === 'js') {
      return { active, key, first: true, height: 752, value: runInNewContext(args.script, page) };
    }
    commands.push([op, args]);
    if (op === 'activate') active = key = true;
  };
  return { driver: createMacDriver(send, undefined, () => {}), commands, page };
}

test('an inactive window is verified before a single pointer gesture', async () => {
  const { driver, commands } = fixture({ active: false, key: false });
  await (await driver.findElement('button')).click();
  assert.deepEqual(commands, [
    ['activate', { inactive: true }],
    ['click', { x: 62, y: 92 }]
  ]);
});

test('focused keyboard actions keep the actual error control as the target', async () => {
  const { driver, commands, page } = fixture({ target: 'btn-navigation-retry' });
  for (const key of ['Q', 'ArrowDown', 'Escape']) await driver.actions().sendKeys(key).perform();
  assert.equal(page.document.activeElement.id, 'btn-navigation-retry');
  assert.deepEqual(
    commands.map(([op, args]) => [op, args.code]),
    [
      ['key', 12],
      ['key', 125],
      ['key', 53]
    ]
  );
  assert.equal(commands[0][1].mods, 1 << 17);
});

test('Enter cannot submit a replacement after focus moved away or the address vanished', async () => {
  for (const options of [{ target: 'viewport' }, { target: 'fetch-url', address: '' }]) {
    const { driver, commands } = fixture(options);
    const input = await driver.findElement('#fetch-url');
    await assert.rejects(input.sendKeys('Enter'), /Address lost/);
    assert.deepEqual(commands, []);
  }
  const { driver, commands } = fixture({ target: 'fetch-url' });
  await (await driver.findElement('#fetch-url')).sendKeys('Enter');
  assert.deepEqual(commands, [['key', { ch: '\r', code: 36, mods: 0 }]]);
});

test('status banner matches stay distinct and script arguments preserve text', async () => {
  const { driver } = fixture();
  const matches = await driver.findElements('.message');
  assert.equal(matches.length, 2);
  assert.equal(await driver.executeScript((element) => element.id, matches[0]), 'one');
  assert.equal(
    await driver.executeScript('return arguments[0].id + arguments[1];', matches[1], "'é"),
    "two'é"
  );
});
