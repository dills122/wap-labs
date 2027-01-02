import type { EngineTraceEntry } from '../../../../engine-wasm/contracts/wml-engine';
import type { EngineViewport } from '../../../contracts/engine';
import type { BrowserApplication } from '../app/browser-application';
import type { StripLevel, StripView } from '../app/strip/strip-state';
import { uiEvents } from '../ui-helpers';
import type { BrowserTestHostDiagnostics } from './wasm-browser-test-host';

export interface WavesStoryEvidence {
  activeExampleKey: string;
  snapshot: ReturnType<BrowserApplication['presenter']['getSnapshot']>;
  traceEntries: EngineTraceEntry[];
  // The last message posted, and what the strip shows. They differ while the strip holds a more
  // important message.
  status: string;
  // How many messages have been posted since the evidence was there to collect. The same message can come twice.
  posts: number;
  strip: StripView;
  // The strip is drawn without the error that a command takes back only when no command is running.
  commandRunning: boolean;
  session: ReturnType<BrowserApplication['presenter']['getSessionState']>;
  // The whole card. What is on the display is in the next field.
  render: ReturnType<BrowserApplication['presenter']['getRenderList']>;
  // The rows on the display, and whether one of them shows the focused item: null on a card with nothing
  // to focus. Null before the first frame.
  display: (EngineViewport & { focusedItemShown: boolean | null }) | null;
  testHost: {
    postCount: number;
    delayedCommandCounts: ReturnType<BrowserTestHostDiagnostics['delayedCommandCounts']>;
  };
}

declare global {
  interface Window {
    __WAVENAV_STORY_EVIDENCE__?: {
      collect(): WavesStoryEvidence;
      // Posts a message that nobody asked for, as a timer or a background check would.
      postStatus(message: string, level?: StripLevel): void;
    };
  }
}

// The frame that the host drew last, and that it checks clicks against. It is private to the controller,
// because only these tests read it from outside.
const displayEvidence = (application: BrowserApplication): WavesStoryEvidence['display'] => {
  const frame = application.controller['committedFrame']?.presentation;
  if (!frame) return null;
  const { viewport, focus, hitRegions } = frame;
  return {
    ...viewport,
    // The engine lists a hit region for each item that has a row on the display.
    focusedItemShown: focus ? hitRegions.some(({ actionId }) => actionId === focus.focusId) : null
  };
};

export const installWavesStoryObservationBridge = (
  application: BrowserApplication,
  diagnostics: BrowserTestHostDiagnostics
): void => {
  let posts = 0;
  uiEvents.on('status', () => (posts += 1));
  window.__WAVENAV_STORY_EVIDENCE__ = {
    collect: () => ({
      activeExampleKey: application.refs.localExampleSelectEl.value,
      snapshot: application.presenter.getSnapshot(),
      traceEntries: diagnostics.traceEntries(),
      status: application.presenter.getStatus(),
      posts,
      strip: application.presenter.getStrip(),
      commandRunning: application.presenter.isCommandRunning(),
      session: application.presenter.getSessionState(),
      render: application.presenter.getRenderList(),
      display: displayEvidence(application),
      testHost: {
        postCount: diagnostics.postCount(),
        delayedCommandCounts: diagnostics.delayedCommandCounts()
      }
    }),
    postStatus: (message, level) => application.presenter.setStatus('event', message, level)
  };
};
