import { always, eventually } from '@antithesishq/bombadil';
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
