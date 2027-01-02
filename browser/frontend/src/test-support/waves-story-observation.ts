import type { EngineTraceEntry } from '../../../../engine-wasm/contracts/wml-engine';
import type { BrowserApplication } from '../app/browser-application';
import type { StripLevel, StripView } from '../app/strip/strip-state';
import type { BrowserTestHostDiagnostics } from './wasm-browser-test-host';

export interface WavesStoryEvidence {
  activeExampleKey: string;
  snapshot: ReturnType<BrowserApplication['presenter']['getSnapshot']>;
  traceEntries: EngineTraceEntry[];
  // The last message posted, and what the strip shows. They differ while the strip holds a more
  // important message.
  status: string;
  strip: StripView;
  session: ReturnType<BrowserApplication['presenter']['getSessionState']>;
  render: ReturnType<BrowserApplication['presenter']['getRenderList']>;
  testHost: {
    postCount: number;
    delayedCommandCounts: ReturnType<BrowserTestHostDiagnostics['delayedCommandCounts']>;
  };
}

declare global {
  interface Window {
    __WAVENAV_STORY_EVIDENCE__?: {
      collect(): WavesStoryEvidence;
      postStatus(message: string, level?: StripLevel): void;
    };
  }
}

export const installWavesStoryObservationBridge = (
  application: BrowserApplication,
  diagnostics: BrowserTestHostDiagnostics
): void => {
  window.__WAVENAV_STORY_EVIDENCE__ = {
    collect: () => ({
      activeExampleKey: application.refs.localExampleSelectEl.value,
      snapshot: application.presenter.getSnapshot(),
      traceEntries: diagnostics.traceEntries(),
      status: application.presenter.getStatus(),
      strip: application.presenter.getStrip(),
      session: application.presenter.getSessionState(),
      render: application.presenter.getRenderList(),
      testHost: {
        postCount: diagnostics.postCount(),
        delayedCommandCounts: diagnostics.delayedCommandCounts()
      }
    }),
    postStatus: (message, level) => application.presenter.setStatus(message, level)
  };
};
