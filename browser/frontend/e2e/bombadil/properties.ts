import { always, eventually } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { selectors, shell } from './common.ts';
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
