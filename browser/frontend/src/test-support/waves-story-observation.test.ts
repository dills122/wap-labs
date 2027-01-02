import { afterEach, describe, expect, it } from 'vitest';
import {
  composeBrowserApplication,
  disposeBrowserApplication,
  initializeBrowserApplication,
  type BrowserApplication
} from '../app/browser-application';
import {
  createHostClientMock,
  frame,
  presentationStub
} from '../app/navigation-state.test-helpers';
import type { EnginePresentationFrame } from '../../../contracts/engine';
import { installWavesStoryObservationBridge } from './waves-story-observation';

// A card of 25 rows with a link on its first row, as the engine frames it when the display has been
// scrolled by this many rows.
const longCard = (offsetRow: number): EnginePresentationFrame => ({
  ...presentationStub,
  viewport: { cols: 20, rows: 20, offsetRow, contentRows: 25 },
  focus: { index: 0, focusId: 'focus:0', targetKind: 'link' },
  hitRegions:
    offsetRow === 0
      ? [{ x: 0, y: 0, width: 10, height: 1, actionId: 'focus:0', targetKind: 'link' }]
      : [{ x: 0, y: 19, width: 9, height: 1, actionId: 'focus:1', targetKind: 'link' }]
});

describe('the story evidence', () => {
  let application: BrowserApplication;
  const display = () => window.__WAVENAV_STORY_EVIDENCE__?.collect().display;
  const install = (...frames: EnginePresentationFrame[]) => {
    document.body.innerHTML = '<div id="app"></div>';
    const next = async () => ({
      ...frame({ activeCardId: 'home' }),
      presentation: frames.shift() ?? presentationStub
    });
    const host = Object.assign(
      createHostClientMock({ engineLoadDeckContextFrame: next, engineHandleInputFrame: next }),
      { engineSetViewportCols: async () => undefined }
    );
    application = composeBrowserApplication(host as never, { runMode: 'local' });
    installWavesStoryObservationBridge(application, {
      postCount: () => 0,
      delayedCommandCounts: () => ({}),
      traceEntries: () => []
    });
  };
  afterEach(() => {
    disposeBrowserApplication(application);
    delete window.__WAVENAV_STORY_EVIDENCE__;
    document.body.innerHTML = '';
  });

  it('follows the frame that the host committed last', async () => {
    install(longCard(0), longCard(4));
    expect(display()).toBeNull();

    await initializeBrowserApplication(application);
    const rows = { cols: 20, rows: 20, contentRows: 25 };
    expect(display()).toEqual({ ...rows, offsetRow: 0, focusedItemShown: true });

    document.querySelector<HTMLButtonElement>('#btn-down')?.click();
    await expect.poll(display).toEqual({ ...rows, offsetRow: 4, focusedItemShown: false });
  });

  it('counts every message, and posts its own as one that nobody asked for', async () => {
    install(presentationStub);
    await initializeBrowserApplication(application);
    const evidence = window.__WAVENAV_STORY_EVIDENCE__!;
    const { posts } = evidence.collect();
    evidence.postStatus('Error: boom');
    evidence.postStatus('Library opened.');
    evidence.postStatus('Library opened.');
    expect(evidence.collect()).toMatchObject({
      posts: posts + 3,
      status: 'Library opened.',
      strip: { text: 'Error: boom' }
    });
  });

  it('has no answer about the focused item on a card with nothing to focus', async () => {
    install(presentationStub);
    await initializeBrowserApplication(application);
    expect(display()).toEqual({ ...presentationStub.viewport, focusedItemShown: null });
  });
});
