import { beforeEach, describe, expect, it } from 'vitest';
import { WAVES_COPY } from '../waves-copy';
import { renderStatusStrip } from './status-strip-view';
import type { StripLevel, StripView, StripWord } from './strip-state';

describe('renderStatusStrip', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.replaceChildren(host);
  });

  // Review Focus 4
  it('writes the state word, the level, and the message as text', () => {
    renderStatusStrip(host, {
      word: 'loaded',
      text: 'Script alert("<b>Hi</b>\nyou") shown.',
      level: 'notice'
    });
    expect(host.dataset).toMatchObject({ state: 'loaded', level: 'notice' });
    expect(host.querySelector('#status-state')?.textContent).toBe('Loaded');
    expect(host.querySelector('b')).toBeNull();
    expect(host.querySelector('#status-root')?.getAttribute('title')).toContain('<b>Hi</b>');
    expect(host.querySelector('.status-strip-icon')).not.toBeNull();
  });
  it('is never empty, and carries no live region', () => {
    renderStatusStrip(host, { word: 'ready', text: '', level: 'routine' });
    expect(host.textContent?.trim()).toBe('Ready');
    expect(host.querySelector('.status-strip-icon')).toBeNull();
    expect(
      host.closest('[aria-live], [role]') ?? host.querySelector('[aria-live], [role]')
    ).toBeNull();
  });
  it('keeps the whole of a 5,000-character message in reach', () => {
    const text = 'x'.repeat(5000);
    renderStatusStrip(host, { word: 'loaded', text, level: 'notice' });
    expect(host.querySelector('#status-root')?.getAttribute('title')).toBe(text);
  });

  // Every word and level, with a few messages, in every order of two: what the last view says is all that
  // is left, and drawing it again touches nothing.
  it('shows the last view alone, whichever was drawn before, and redraws it without a change', () => {
    const words = Object.keys(WAVES_COPY.strip) as StripWord[];
    const levels: StripLevel[] = ['routine', 'notice', 'error'];
    const texts = ['', 'Snapshot refreshed.', '<i>&amp;</i>\n"quoted"'];
    const views: StripView[] = words.flatMap((word) =>
      levels.flatMap((level) => texts.map((text) => ({ word, level, text })))
    );
    const read = (): StripView & { icons: number } => ({
      word: host.dataset.state as StripWord,
      level: host.dataset.level as StripLevel,
      text: host.querySelector('#status-root')?.textContent ?? 'missing',
      icons: host.querySelectorAll('.status-strip-icon').length
    });
    const observer = new MutationObserver(() => undefined);
    observer.observe(host, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true
    });
    for (const first of views) {
      for (const view of views) {
        renderStatusStrip(host, first);
        renderStatusStrip(host, view);
        const icons = view.level === 'routine' ? 0 : 1;
        expect(read()).toEqual({ ...view, icons });
        expect(host.querySelector('#status-state')?.textContent).toBe(WAVES_COPY.strip[view.word]);
        observer.takeRecords();
        renderStatusStrip(host, view);
        expect(observer.takeRecords()).toEqual([]);
      }
    }
    observer.disconnect();
  });
});
