import { describe, expect, it } from 'vitest';
import { createNavigationStateMachine } from './navigation-state';
import { createHostClientMock, fetchOk, snapshot } from './navigation-state.test-helpers';
import { WAVES_COPY } from './waves-copy';

describe('navigation-state external intent behavior', () => {
  it('follows external intent loop and applies hop cap', async () => {
    let loadCount = 0;
    let clearCount = 0;
    const host = createHostClientMock({
      fetchDeck: async (request) =>
        fetchOk({
          finalUrl: request.url
        }),
      engineLoadDeckContext: async () => {
        loadCount += 1;
        if (loadCount === 1) {
          return snapshot({
            activeCardId: 'home',
            externalNavigationIntent: 'http://example.test/step-1.wml'
          });
        }
        if (loadCount === 2) {
          return snapshot({
            activeCardId: 'step-1',
            externalNavigationIntent: 'http://example.test/step-2.wml'
          });
        }
        return snapshot({
          activeCardId: 'step-2',
          externalNavigationIntent: 'http://example.test/step-3.wml'
        });
      },
      engineClearExternalNavigationIntent: async () => {
        clearCount += 1;
        return snapshot({ activeCardId: 'clear' });
      }
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {}, 2);

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(clearCount).toBe(0);
    expect(machine.getSessionState().navigationStatus).toBe('error');
    expect(machine.getSessionState().lastError).toContain('hop limit');
  });

  it('preserves the invoking engine state and pending intent when the target fetch fails', async () => {
    let fetchCount = 0;
    let clearCount = 0;
    const navigationErrors: string[] = [];
    const targetUrl = 'http://example.test/target.wml';
    const requestPolicy = {
      requestIntent: {
        method: 'post' as const,
        enctype: 'application/x-www-form-urlencoded',
        sendReferer: true,
        sameDeck: false,
        postFields: [{ name: 'token', value: 'preserved' }]
      }
    };
    const host = createHostClientMock({
      fetchDeck: async (request) => {
        fetchCount += 1;
        if (fetchCount === 1) {
          return fetchOk({ finalUrl: request.url });
        }
        return fetchOk({
          ok: false,
          status: 502,
          finalUrl: request.url,
          contentType: 'application/vnd.wap.wmlc',
          error: { code: 'WBXML_DECODE_FAILED', message: 'target fetch failed' },
          engineDeckInput: undefined,
          wml: undefined
        });
      },
      engineLoadDeckContext: async () =>
        snapshot({
          activeCardId: 'invoking-card',
          focusedLinkIndex: 1,
          baseUrl: 'http://example.test/start.wml',
          externalNavigationIntent: targetUrl,
          externalNavigationRequestPolicy: requestPolicy
        }),
      engineClearExternalNavigationIntent: async () => {
        clearCount += 1;
        return snapshot({ activeCardId: 'cleared' });
      }
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message) => navigationErrors.push(message)
    });

    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(result).toMatchObject({
      activeCardId: 'invoking-card',
      focusedLinkIndex: 1,
      externalNavigationIntent: targetUrl,
      externalNavigationRequestPolicy: requestPolicy
    });
    expect(clearCount).toBe(0);
    expect(machine.getSessionState()).toMatchObject({
      navigationStatus: 'error',
      requestedUrl: targetUrl,
      finalUrl: 'http://example.test/start.wml',
      contentType: 'text/vnd.wap.wml',
      activeCardId: 'invoking-card',
      focusedLinkIndex: 1,
      externalNavigationIntent: targetUrl,
      lastError: `target fetch failed ${WAVES_COPY.errors.uncertainPostOutcome}`
    });
    expect(machine.getHistoryState().entries).toHaveLength(1);
    expect(navigationErrors).toEqual([
      `target fetch failed ${WAVES_COPY.errors.uncertainPostOutcome}`
    ]);
    expect(machine.isExternalIntentQuarantined(targetUrl, requestPolicy)).toBe(true);
    expect(
      machine.isExternalIntentQuarantined(targetUrl, {
        requestIntent: {
          ...requestPolicy.requestIntent,
          postFields: [{ name: 'token', value: 'changed' }]
        }
      })
    ).toBe(false);

    const nextGeneration = machine.beginNavigationOperation();
    expect(machine.isExternalIntentQuarantined(targetUrl, requestPolicy)).toBe(false);
    machine.finishNavigationOperation(nextGeneration);
  });

  it('uses runtime-provided external intent request policy when following intents', async () => {
    const capturedPolicies: unknown[] = [];
    let loadCount = 0;
    const host = createHostClientMock({
      fetchDeck: async (request) => {
        capturedPolicies.push(request.requestPolicy);
        return fetchOk({ finalUrl: request.url });
      },
      engineLoadDeckContext: async () => {
        loadCount += 1;
        if (loadCount === 1) {
          return snapshot({
            activeCardId: 'home',
            externalNavigationIntent: 'http://example.test/step-1.wml',
            externalNavigationRequestPolicy: {
              refererUrl: 'http://example.test/start.wml'
            }
          });
        }
        return snapshot({
          activeCardId: 'step-1'
        });
      }
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test');

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(capturedPolicies).toHaveLength(2);
    expect(capturedPolicies[0]).toEqual({ uaCapabilityProfile: 'wap-baseline' });
    expect(capturedPolicies[1]).toEqual({
      refererUrl: 'http://example.test/start.wml',
      uaCapabilityProfile: 'wap-baseline'
    });
  });

  it('uses POST when external intent policy includes post context', async () => {
    const fetchRequests: Array<{ method: string | undefined; requestPolicy: unknown }> = [];
    let loadCount = 0;
    const host = createHostClientMock({
      fetchDeck: async (request) => {
        fetchRequests.push({ method: request.method, requestPolicy: request.requestPolicy });
        return fetchOk({ finalUrl: request.url });
      },
      engineLoadDeckContext: async () => {
        loadCount += 1;
        if (loadCount === 1) {
          return snapshot({
            activeCardId: 'login',
            externalNavigationIntent: 'http://example.test/login',
            externalNavigationRequestPolicy: {
              refererUrl: 'http://example.test/start.wml',
              postContext: {
                sameDeck: true,
                contentType: 'application/x-www-form-urlencoded',
                payload: 'username=dylan&pin=1234'
              }
            }
          });
        }
        return snapshot({
          activeCardId: 'portal'
        });
      }
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test');

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(fetchRequests).toHaveLength(2);
    expect(fetchRequests[0]).toMatchObject({ method: 'GET' });
    expect(fetchRequests[1]).toMatchObject({
      method: 'POST',
      requestPolicy: {
        refererUrl: 'http://example.test/start.wml',
        postContext: {
          sameDeck: true,
          contentType: 'application/x-www-form-urlencoded',
          payload: 'username=dylan&pin=1234'
        },
        uaCapabilityProfile: 'wap-baseline'
      }
    });
  });
});
