import '../../../src/styles.css';
import {
  composeBrowserApplication,
  initializeBrowserApplication
} from '../../../src/app/browser-application';
import { createWasmBrowserTestHost } from '../../../src/test-support/wasm-browser-test-host';
import { installWavesStoryObservationBridge } from '../../../src/test-support/waves-story-observation';

const host = await createWasmBrowserTestHost();
const startUrl = new URL('/origin/', location.href).href;
host.client.fetchDeck = async ({ url, method, requestPolicy }) => {
  if (!url.startsWith(startUrl)) throw new Error('Expected a loopback address');
  const fields = requestPolicy?.requestIntent?.postFields.map(({ name, value }) => [name, value]);
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    ...(method === 'POST' ? { body: new URLSearchParams(fields) } : {})
  });
  if (!response.ok) throw new Error(`Origin returned ${response.status}`);
  const wml = await response.text();
  if (new URL(url).searchParams.has('held')) document.body.dataset.heldDeckRead = url;
  const contentType = response.headers.get('content-type') ?? '';
  return {
    ok: true,
    status: response.status,
    finalUrl: url,
    contentType,
    wml,
    timingMs: { encode: 0, udpRtt: 0, decode: 0 },
    engineDeckInput: { wmlXml: wml, baseUrl: url, contentType }
  };
};
// The story client's cancelFetch returns false, so held responses still reach
// navigation-state after Stop and exercise its stale-completion guard.
const application = composeBrowserApplication(host.client, { startUrl, runMode: 'network' });
await initializeBrowserApplication(application);
document.querySelector<HTMLButtonElement>('#btn-welcome-toggle')?.click();
installWavesStoryObservationBridge(application, host.diagnostics);
