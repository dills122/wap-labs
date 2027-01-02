import { html, nothing, render } from 'lit';
import { WAVES_COPY } from '../waves-copy';
import type { StripView } from './strip-state';

// Draws the strip inside its host element. Drawing the same view again changes nothing in the page.
export const renderStatusStrip = (host: HTMLElement, { word, text, level }: StripView): void => {
  if (host.dataset.state !== word) host.dataset.state = word;
  if (host.dataset.level !== level) host.dataset.level = level;
  render(
    html`
      <strong id="status-state">${WAVES_COPY.strip[word]}</strong>
      ${
        level === 'routine'
          ? nothing
          : html`<span class="status-strip-icon" aria-hidden="true"></span>`
      }
      <span id="status-root" title=${text}>${text}</span>
    `,
    host
  );
};
