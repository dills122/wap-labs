import './styles.css';
import { composeBrowserApplication, initializeBrowserApplication } from './app/browser-application';
import {
  MemoryApplicationStateStore,
  configureApplicationStateStore,
  defaultApplicationStateV1
} from './app/application-state-store';
import { createWasmBrowserTestHost } from './test-support/wasm-browser-test-host';
import { parseBrowserTestHostOptions } from './test-support/browser-test-host-options';
import { installWavesStoryObservationBridge } from './test-support/waves-story-observation';

// Test-only: `?recover-session-url=<url>` simulates an unclean exit with that safe GET
// location so rendered tests can drive the recovery banner.
const seedCrashedSession = (params: URLSearchParams): void => {
  const url = params.get('recover-session-url');
  if (!url) return;
  const initialState = defaultApplicationStateV1();
  initialState.safeSession = { recoveryPending: true, session: { kind: 'network-get', url } };
  configureApplicationStateStore(new MemoryApplicationStateStore({ initialState }));
};

const main = async (): Promise<void> => {
  seedCrashedSession(new URLSearchParams(window.location.search));
  const host = await createWasmBrowserTestHost(
    parseBrowserTestHostOptions(new URLSearchParams(window.location.search))
  );
  const application = composeBrowserApplication(host.client, {
    startUrl: 'http://local.test/examples/basic.wml',
    runMode: 'local'
  });
  await initializeBrowserApplication(application);
  const retainWelcome = new URLSearchParams(window.location.search).get('welcome') === '1';
  if (!retainWelcome) {
    document.querySelector<HTMLButtonElement>('#btn-welcome-toggle')?.click();
  }
  installWavesStoryObservationBridge(application, host.diagnostics);
  document.body.setAttribute('data-story-target', 'waves-browser');
};

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  document.body.setAttribute('data-boot-phase', 'boot-error');
  const banner = document.createElement('div');
  banner.setAttribute('data-boot-error', 'true');
  banner.setAttribute('role', 'alert');
  banner.textContent = `Waves browser-test boot error: ${message}`;
  (document.querySelector('#app') ?? document.body).prepend(banner);
});
