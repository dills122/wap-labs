import { afterEach, describe, expect, it } from 'vitest';
import type { HostSessionState } from '../../../contracts/transport';
import { mountBrowserShell } from './browser-shell-template';
import { BrowserPresenter } from './browser-presenter';
import { WAVES_COPY } from './waves-copy';

const initialSession: HostSessionState = {
  runMode: 'network',
  navigationStatus: 'idle',
  requestedUrl: 'http://example.test/start.wml'
};

const observeAnnouncements = (element: HTMLElement) => {
  const records: MutationRecord[] = [];
  const observer = new MutationObserver((mutations) => records.push(...mutations));
  observer.observe(element, { childList: true });
  return { records, observer };
};

describe('navigation accessibility announcements', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts exactly one live-announcement channel outside the status strip', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('http://example.test/start.wml', 'network');

    const liveChannels = document.querySelectorAll('[aria-live], [role="status"], [role="alert"]');
    expect(liveChannels).toHaveLength(1);
    expect(liveChannels[0]).toBe(refs.liveAnnouncerEl);
    expect(refs.liveAnnouncerEl.getAttribute('role')).toBe('status');
    expect(refs.liveAnnouncerEl.getAttribute('aria-live')).toBe('polite');
    expect(refs.liveAnnouncerEl.getAttribute('aria-atomic')).toBe('true');
    expect(refs.liveAnnouncerEl.contains(refs.statusEl)).toBe(false);
  });

  it('announces a private edit without touching status', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('http://example.test/start.wml', 'network');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    presenter.announce(WAVES_COPY.status.privateInputEdit);
    expect(refs.liveAnnouncerEl.textContent).toBe('Editing private input.');
    expect(presenter.getStatus()).toBe('');
    presenter.dispose();
  });

  it('announces a repeated key each time, but a repeated status once', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('http://example.test/start.wml', 'network');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const announcements = observeAnnouncements(refs.liveAnnouncerEl);
    const echo = WAVES_COPY.status.handledKey('down');

    presenter.announce(echo);
    presenter.announce(echo);
    await Promise.resolve();
    expect(announcements.records).toHaveLength(2);
    expect(refs.liveAnnouncerEl.textContent).toBe(echo);

    presenter.setStatus('event', WAVES_COPY.status.exportedTimeline);
    presenter.setStatus('event', WAVES_COPY.status.exportedTimeline);
    await Promise.resolve();
    expect(announcements.records).toHaveLength(3);
    announcements.observer.disconnect();
    presenter.dispose();
  });

  it('writes one routine announcement while retaining the visual status state', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('http://example.test/start.wml', 'network');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const announcements = observeAnnouncements(refs.liveAnnouncerEl);
    const message = WAVES_COPY.status.networkModeEnabled('http://example.test/start.wml');

    presenter.setStatus('event', message);
    await Promise.resolve();

    expect(announcements.records).toHaveLength(1);
    expect(refs.liveAnnouncerEl.textContent).toBe(message);
    expect(refs.statusEl.querySelector('#status-root')?.textContent).toBe(message);
    announcements.observer.disconnect();
    presenter.dispose();
  });

  it('writes one failure announcement while retaining the visual status', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const refs = mountBrowserShell('http://example.test/start.wml', 'network');
    const presenter = new BrowserPresenter(refs, initialSession, 20);
    const announcements = observeAnnouncements(refs.liveAnnouncerEl);
    const message = WAVES_COPY.status.fetchFailed('gateway timed out');

    presenter.setStatus('event', message);
    await Promise.resolve();

    expect(announcements.records).toHaveLength(1);
    expect(refs.liveAnnouncerEl.textContent).toBe(message);
    expect(refs.statusEl.querySelector('#status-root')?.textContent).toBe(message);
    expect(refs.statusEl.dataset.level).toBe('error');
    announcements.observer.disconnect();
    presenter.dispose();
  });
});
