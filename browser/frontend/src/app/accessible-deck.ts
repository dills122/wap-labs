import type { EnginePresentationFrame } from '../../../contracts/engine';

// The LCD retains one keyboard stop. Assistive technology can also activate a
// named target directly. Only the engine interprets its frame-bound identity.
export function renderAccessibleDeck(
  container: HTMLElement,
  frame: EnginePresentationFrame,
  activate: (frameId: string, focusId: string) => void
): void {
  const targets = new Map(frame.focusTargets.map((target) => [target.focusId, target]));
  const content = document.createDocumentFragment();
  const appendTarget = (focusId: string, text: string) => {
    const target = targets.get(focusId);
    if (!target) {
      const continuation = document.createElement('span');
      continuation.ariaHidden = 'true';
      continuation.textContent = text;
      content.append(continuation);
      return;
    }
    targets.delete(focusId);
    const control =
      target.targetKind === 'link' ? document.createElement('a') : document.createElement('button');
    if (control instanceof HTMLAnchorElement) control.href = '#';
    else control.type = 'button';
    control.tabIndex = -1;
    control.textContent = text;
    control.ariaLabel = target.accessibleName;
    if (frame.focus?.focusId === focusId) control.ariaCurrent = 'true';
    control.addEventListener('click', (event) => {
      event.preventDefault();
      activate(frame.frameId, focusId);
    });
    content.append(control);
  };

  for (const [index, row] of frame.rows.entries()) {
    if (index) content.append('\n');
    for (const segment of row.segments) {
      if (segment.type === 'focusable') appendTarget(segment.focusId, segment.text);
      else content.append(segment.text);
    }
  }
  for (const id of targets.keys()) appendTarget(id, '');
  container.replaceChildren(content);
}
