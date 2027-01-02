import { always, eventually, next } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { ids, selectors, shell } from './common.ts';
import { RETIRED } from './retired-names.ts';
export * from '@antithesishq/bombadil/browser/defaults/properties';

export const boots = always(eventually(() => shell.current.ready).within(5, 'seconds'));
export const noBootError = always(() => shell.current.phase !== 'boot-error');
export const oneMainView = always(() => {
  const { ready, visible, view } = shell.current;
  return !ready || (visible.length === 1 && visible[0] === view);
});
export const controlsMatchMode = always(() => !shell.current.ready || shell.current.controlsMatch);

// The colours as the page resolves them. A canvas gives every CSS colour the same spelling, so that a
// surface can be compared with a role.
const paint = extract(({ document, window }) => {
  const root = window.getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas').getContext('2d')!;
  const spell = (colour: string) => {
    canvas.fillStyle = colour;
    return String(canvas.fillStyle);
  };
  const role = (name: string) => spell(root.getPropertyValue(`--waves-${name}`).trim());
  const brightness = (colour: string) =>
    [1, 3, 5].reduce((sum, at) => sum + parseInt(colour.slice(at, at + 2), 16), 0);
  const grounds = ['stage', 'surface', 'failure-surface'].map(role);
  const theme = document.documentElement.dataset.hostTheme;
  const night =
    theme === 'dark' ||
    (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return {
    night,
    scheme: root.colorScheme,
    lightOnDark: brightness(role('text')) > brightness(grounds[0]),
    strays: selectors.surfaces.flatMap((selector) =>
      Array.from(document.querySelectorAll(selector))
        .filter((surface) => surface.checkVisibility())
        .map((surface) => spell(window.getComputedStyle(surface).backgroundColor))
        .filter((colour) => !grounds.includes(colour))
        .map((colour) => `${selector} ${colour}`)
    )
  };
});
// Whatever was done before, every surface on screen takes its background from the theme in use.
export const surfacesUseThemeRoles = always(
  () => !shell.current.ready || paint.current.strays.length === 0
);
// Night is light text on dark, and browsers draw selects and scroll bars to match. Day is the reverse.
export const coloursMatchTheme = always(() => {
  if (!shell.current.ready) return true;
  const { night, scheme, lightOnDark } = paint.current;
  return scheme === (night ? 'dark' : 'light') && lightOnDark === night;
});

// The words on screen: each visible text node, and each visible element's label, tooltip and
// placeholder. Status messages are left out until their wording is rewritten.
const retiredNames = extract(({ document }) => {
  const statusAreas = [ids.status, ids.toast, ids.announcer].map((id) =>
    document.getElementById(id)
  );
  const shown = (element: Element) =>
    !statusAreas.some((area) => area?.contains(element)) &&
    // An option has no box of its own: it shows where its select shows.
    (element.closest('select') ?? element).checkVisibility({ visibilityProperty: true });
  const found: string[] = [];
  const check = (element: Element, text: string | null) => {
    const words = text?.replace(/\s+/g, ' ').trim() ?? '';
    if (RETIRED.test(words) && shown(element)) found.push(words);
  };
  if (!document.body) return found;
  const nodes = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (node.parentElement) check(node.parentElement, node.textContent);
  }
  for (const element of Array.from(
    document.querySelectorAll('[aria-label], [title], [placeholder]')
  ))
    for (const name of ['aria-label', 'title', 'placeholder'])
      check(element, element.getAttribute(name));
  return found;
});
export const noRetiredNameShown = always(
  () => !shell.current.ready || retiredNames.current.length === 0
);

const messages = extract(({ document, window }) => ({
  status:
    document
      .getElementById(ids.status)
      ?.shadowRoot?.querySelector(selectors.statusMessage)
      ?.textContent?.trim() ?? '',
  announcement: document.getElementById(ids.announcer)?.textContent ?? '',
  linkWaiting: !!window.__WAVENAV_STORY_EVIDENCE__?.collect().snapshot?.externalNavigationIntent
}));
// Bombadil cannot load the copy catalog, which imports another module without a file extension. These
// repeat WAVES_COPY.status: handledKey, keyboard and privateInputEdit. What the keyboard's Back did is
// an outcome, though keyboardBackEngine, keyboardBackBrowser and keyboardBackNone start like an echo.
const handledKey = (key: string) => `Handled key: ${key}`;
const keyEcho =
  /^Handled key: |^Editing private input\.$|^Keyboard: (?!back \((?:engine|browser) history\)$|no back history$)/;
// Key echoes are for screen readers. The status message is for outcomes.
export const statusNeverHoldsKeyEcho = always(() => !keyEcho.test(messages.current.status));
// An outcome that follows a key replaces its echo. Up and Down have one only when they fail, which
// changes the status, or while a link out of a bundled deck waits: every key reports that link again.
export const handsetKeyIsAnnounced = always(() => {
  const before = messages.current.status;
  return next(() => {
    const { click } = shell.current;
    if (click !== ids.up && click !== ids.down) return true;
    const { status, announcement, linkWaiting } = messages.current;
    if (status !== before || linkWaiting) return true;
    return announcement === handledKey(click === ids.up ? 'up' : 'down');
  });
});
