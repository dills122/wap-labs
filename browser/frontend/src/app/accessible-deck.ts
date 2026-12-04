import type { EnginePresentationFrame } from '../../../contracts/engine';

// The LCD retains one keyboard stop. Assistive technology can also activate a
// named target directly. Only the engine interprets its frame-bound identity.
export function renderAccessibleDeck(
  container: HTMLElement,
  frame: EnginePresentationFrame,
  activate: (frameId: string, focusId: string) => void
): void {
  const targets = frame.focusTargets;
  const indexById = new Map(targets.map((target, index) => [target.focusId, index]));
  const content = document.createDocumentFragment();
  let next = 0;
  const appendTarget = (target: (typeof targets)[number], text: string) => {
    const { focusId } = target;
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
      if (segment.type === 'text') {
        content.append(segment.text);
        continue;
      }
      const targetIndex = indexById.get(segment.focusId);
      if (targetIndex !== undefined && next <= targetIndex) {
        while (next < targetIndex) appendTarget(targets[next++], '');
        appendTarget(targets[next++], segment.text);
      } else {
        // Wrapped continuations preserve the LCD text without announcing the link twice.
        const continuation = document.createElement('span');
        continuation.ariaHidden = 'true';
        continuation.textContent = segment.text;
        content.append(continuation);
      }
    }
  }
  while (next < targets.length) appendTarget(targets[next++], '');
  container.replaceChildren(content);
}
