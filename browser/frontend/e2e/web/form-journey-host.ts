import '../../src/styles.css';
import {
  composeBrowserApplication,
  initializeBrowserApplication
} from '../../src/app/browser-application';
import { createWasmBrowserTestHost } from '../../src/test-support/wasm-browser-test-host';

async function boot() {
  const { client } = await createWasmBrowserTestHost();
  client.fetchDeck = async ({ url, method, requestPolicy }) => {
    const logical = new URL(url);
    if (logical.hostname !== 'localhost') throw new Error('Unexpected form journey destination');
    const post = requestPolicy?.postContext;
    const response = await fetch('/deck' + logical.pathname + logical.search, {
      method,
      headers: post?.contentType ? { 'Content-Type': post.contentType } : {},
      body: post?.payload,
      redirect: 'error'
    });
    const wml = await response.text();
    const contentType = response.headers.get('Content-Type') ?? '';
    return {
      ok: response.ok,
      status: response.status,
      finalUrl: url,
      contentType,
      wml,
      engineDeckInput: { wmlXml: wml, baseUrl: url, contentType },
      timingMs: { encode: 0, udpRtt: 0, decode: 0 }
    };
  };
  await initializeBrowserApplication(
    composeBrowserApplication(client, {
      runMode: 'network',
      startUrl: 'http://localhost/'
    })
  );
  document.querySelector<HTMLButtonElement>('#btn-welcome-toggle')?.click();
  document.body.dataset.formJourney = 'ready';
}
void boot();
