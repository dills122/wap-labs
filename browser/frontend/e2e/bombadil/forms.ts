import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, pressKeys, shell, whenReady } from './common.ts';
export * from './properties.ts';

// Select an existing example through the same change event as the story runner.
// Subsequent typing and softkeys use the browser's actual focus.
const pick = registerCustomAction('pickForm', async (document, _window, key: string) => {
  const picker = document.querySelector<HTMLSelectElement>('#local-example')!;
  picker.value = key;
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('viewport')!.focus();
});
const examples = ['formsSelectLocal', 'formsTextSubmitLocal'];
const choose = actions(() => examples.map((key) => pick(key)));
const form = extract(({ document, window, lastAction }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const snapshot = evidence?.snapshot;
  const text = document.querySelector('[data-canvas-text-fallback]')?.textContent ?? '';
  const input = document.querySelector<HTMLInputElement>('#viewport-text-input');
  const draft = snapshot?.focusedInputEditValue;
  const privateInput = snapshot?.focusedInputEditName === 'pin';
  // The 20-column LCD can wrap inside the mask and before its closing bracket.
  const mask = text.match(/\[pin:([*\s]*)\]/)?.[1].replace(/\s/g, '');
  const option = snapshot?.focusedSelectEditValue;
  return {
    input: snapshot?.focusedInputEditName ?? null,
    length: draft?.length ?? null,
    option: option ?? null,
    optionVisible: !option || text.includes(option),
    masked:
      (snapshot?.activeCardId !== 'login' || mask !== undefined) &&
      (!privateInput || (input?.type === 'password' && mask?.length === draft?.length)),
    typed:
      lastAction && typeof lastAction === 'object' && 'TypeText' in lastAction
        ? lastAction.TypeText.text.length
        : 0,
    posts: evidence?.testHost.postCount ?? 0
  };
});

export const localEditsStayLocal = always(() => form.current.posts === 0);
export const pinIsMasked = always(() => form.current.masked);
export const selectedValueIsVisible = always(() => form.current.optionVisible);
export const softkeysKeepDeckFocus = always(() => {
  const { click, focus } = shell.current;
  return !click || ['viewport', 'viewport-text-input'].includes(focus ?? '');
});
export const typingReachesField = always(() => !form.current.typed || !!form.current.input);
export const draftTracksTyping = always(() => {
  const { length } = form.current;
  if (length === null) return true;
  return next(() => {
    const { key } = shell.current;
    const after = form.current;
    if (key === 27) return after.input === null;
    if (key === 8) return after.length === Math.max(0, length - 1);
    return !after.typed || after.length === length + after.typed;
  });
});
export const selectEditStaysOnField = always(() => {
  if (shell.current.card !== 'profile' || shell.current.index !== 0) return true;
  const before = form.current.option;
  return next(() => {
    const { click, key, index } = shell.current;
    if (key === 13 || click === 'btn-enter') return !!form.current.option !== !!before;
    if (!before) return true;
    if (key === 27) return form.current.option === null;
    if (key === 38 || key === 40 || click === 'btn-up' || click === 'btn-down') {
      return index === 0 && !!form.current.option;
    }
    return true;
  });
});

const editing = () => examples.includes(shell.current.example ?? '');
const text = actions(() => [{ TypeText: { text: { Regexp: '[1-9]{1,3}' } } }]);
export const explore = whenReady(
  weighted([
    [1, choose],
    [5, buttonClicks('btn-up', 'btn-down', 'btn-enter').when(editing)],
    [5, pressKeys(8, 13, 27, 38, 40).when(editing)],
    [4, text.when(() => editing() && shell.current.focus === 'viewport-text-input')]
  ])
);
