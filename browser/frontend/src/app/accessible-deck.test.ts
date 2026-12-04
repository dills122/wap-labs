import { expect, it, vi } from 'vitest';
import { renderAccessibleDeck } from './accessible-deck';
import { presentationStub } from './navigation-state.test-helpers';

it('keeps card traversal order when the first target has scrolled off the LCD', () => {
  const targets = ['Login', 'Register', 'About'].map((accessibleName, index) => ({
    index,
    focusId: `focus:${index}`,
    accessibleName,
    targetKind: 'link' as const
  }));
  const container = document.createElement('div');
  const activate = vi.fn();
  renderAccessibleDeck(
    container,
    {
      ...presentationStub,
      focusTargets: targets,
      focus: targets[1],
      rows: [
        {
          index: 0,
          segments: [
            {
              type: 'focusable',
              x: 0,
              text: 'Reg',
              focusId: 'focus:1',
              focused: true,
              targetKind: 'link'
            }
          ]
        }
      ]
    },
    activate
  );
  const links = Array.from(container.querySelectorAll('a'));
  expect(links.map((link) => link.ariaLabel)).toEqual(['Login', 'Register', 'About']);
  expect(links[1].ariaCurrent).toBe('true');
  links[0].click();
  expect(activate).toHaveBeenCalledWith(presentationStub.frameId, 'focus:0');
});
