import { createDeterministicFixtureFetch as createLocalFixtureFetch } from '../../src/test-support/deterministic-fixture-fetch.ts';

const localFixture = createLocalFixtureFetch();

// Only the input-equivalence story build resolves the fixture adapter to this module.
export const createDeterministicFixtureFetch =
  () =>
  async (request) => {
    const { url } = request;
    if (url === 'http://local.test/examples/basic.wml') return localFixture(request);
    if (url !== new URL('/input-equivalence.wml', location.origin).href) {
      throw new Error('Unexpected input-equivalence fixture URL');
    }
    const response = await fetch(url, { redirect: 'error' });
    const contentType = response.headers.get('Content-Type');
    if (!response.ok || !contentType?.startsWith('text/vnd.wap.wml')) {
      throw new Error('Expected WML from the loopback Go origin');
    }
    const wml = await response.text();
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
