// jsdom has no layout and no checkVisibility. This stands in for it, by what the markup says: an element is
// shown unless it, or something around it, is hidden or in a closed <details>. CSS is not looked at.
const isHiddenByMarkup = (el: HTMLElement): boolean => {
  if (el.hasAttribute('hidden')) return true;
  const box = el.parentElement;
  if (!box) return false;
  const isFolded =
    box instanceof HTMLDetailsElement && !box.open && el !== box.querySelector(':scope > summary');
  return isFolded || isHiddenByMarkup(box);
};

HTMLElement.prototype.checkVisibility = function (): boolean {
  return this.isConnected && !isHiddenByMarkup(this);
};
