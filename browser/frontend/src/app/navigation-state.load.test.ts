import { describe, expect, it } from 'vitest';
import { createNavigationStateMachine, type NavigationFailureContext } from './navigation-state';
import { createHostClientMock, fetchOk, frame, snapshot } from './navigation-state.test-helpers';
import { WAVES_COPY } from './waves-copy';

describe('navigation-state load behavior', () => {
  it('identifies an oversized payload as a response failure', async () => {
    const failures: NavigationFailureContext[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async () =>
          fetchOk({
            ok: false,
            status: 200,
            error: { code: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds limit' },
            engineDeckInput: undefined,
            wml: undefined
          })
      }),
      'http://seed.test',
      {
        onNavigationError: (_message, _kind, context) => failures.push(context)
      }
    );
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/large',
      source: 'user',
      followExternalIntent: false
    });
    expect(failures[0]).toMatchObject({ layer: 'response', category: 'PAYLOAD_TOO_LARGE' });
  });
  it('warns that a timed-out POST may already have been processed', async () => {
    const errors: string[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async () =>
          fetchOk({
            ok: false,
            status: 0,
            error: { code: 'GATEWAY_TIMEOUT', message: 'gateway timed out' },
            engineDeckInput: undefined,
            wml: undefined
          })
      }),
      'http://seed.test',
      { onNavigationError: (message) => errors.push(message) }
    );
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/submit',
      method: 'POST',
      source: 'user',
      followExternalIntent: false,
      requestPolicy: { postContext: { payload: 'x=1' } }
    });
    expect(errors[0]).toMatch(/may already have been submitted/i);
    expect(errors[0]).toMatch(/retrying may submit it again/i);
    expect(machine.getSessionState().lastError).toBe(errors[0]);
  });

  it('warns about resubmission when a POST response cannot be loaded', async () => {
    const errors: string[] = [];
    const host = createHostClientMock({
      engineLoadDeckContextFrame: async () => Promise.reject(new Error('malformed deck'))
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message) => errors.push(message)
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/submit',
      method: 'POST',
      source: 'user',
      followExternalIntent: false,
      requestPolicy: { postContext: { payload: 'x=1' } }
    });
    expect(errors[0]).toContain(WAVES_COPY.errors.invalidDeck);
    expect(errors[0]).toContain(WAVES_COPY.errors.uncertainPostOutcome);
  });

  it('transitions idle -> loading -> loaded on successful user load', async () => {
    const sessions: string[] = [];
    const machine = createNavigationStateMachine(createHostClientMock(), 'http://seed.test', {
      onSessionState: (session) => sessions.push(session.navigationStatus)
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(sessions).toContain('loading');
    expect(machine.getSessionState().navigationStatus).toBe('loaded');
    expect(machine.getSessionState().finalUrl).toBe('http://example.test/start.wml');
    expect(machine.getHistoryState().index).toBe(0);
    expect(machine.getHistoryState().entries[0]).toMatchObject({
      url: 'http://example.test/start.wml',
      requestedUrl: 'http://example.test/start.wml',
      method: 'GET',
      source: 'user'
    });
  });

  it('transitions to error on transport failure and emits network unavailable hook', async () => {
    let networkUnavailable = 0;
    const failures: NavigationFailureContext[] = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: false,
          status: 0,
          contentType: 'text/plain',
          error: { code: 'TRANSPORT_UNAVAILABLE', message: 'offline' },
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNetworkUnavailable: () => {
        networkUnavailable += 1;
      },
      onNavigationError: (_message, _kind, context) => failures.push(context)
    });

    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(result).toBeNull();
    expect(machine.getSessionState().navigationStatus).toBe('error');
    expect(machine.getSessionState().lastError).toBe('offline');
    expect(networkUnavailable).toBe(1);
    expect(failures).toEqual([
      {
        layer: 'connection',
        category: 'TRANSPORT_UNAVAILABLE',
        requestId: 'waves-navigation-1-1',
        requestedUrl: 'http://example.test/start.wml'
      }
    ]);
  });

  it('turns a rejected host transport command into a correlated recovery failure', async () => {
    const failures: NavigationFailureContext[] = [];
    const hostFailure = Object.assign(new Error('host fetch task unavailable'), {
      code: 'HOST_FAILURE'
    });
    const machine = createNavigationStateMachine(
      createHostClientMock({ fetchDeck: async () => Promise.reject(hostFailure) }),
      'http://seed.test',
      {
        onNavigationError: (_message, _kind, context) => failures.push(context)
      }
    );

    await expect(
      machine.loadTransportUrl({
        cause: 'event',
        url: 'http://example.test/start.wml',
        source: 'user',
        followExternalIntent: false
      })
    ).resolves.toBeNull();

    expect(machine.getSessionState()).toMatchObject({
      navigationStatus: 'error',
      lastError: 'host fetch task unavailable'
    });
    expect(failures).toEqual([
      {
        layer: 'connection',
        category: 'HOST_FAILURE',
        requestId: 'waves-navigation-1-1',
        requestedUrl: 'http://example.test/start.wml'
      }
    ]);
  });

  it('keeps the committed deck session and history atomic when a later fetch fails', async () => {
    let fetchCount = 0;
    let loadCount = 0;
    const navigationErrors: string[] = [];
    const host = createHostClientMock({
      fetchDeck: async (request) => {
        fetchCount += 1;
        if (fetchCount === 1) {
          return fetchOk({ finalUrl: request.url });
        }
        return fetchOk({
          ok: false,
          status: 503,
          finalUrl: request.url,
          contentType: 'text/plain',
          error: { code: 'TRANSPORT_UNAVAILABLE', message: 'destination unavailable' },
          engineDeckInput: undefined,
          wml: undefined
        });
      },
      engineLoadDeckContext: async (request) => {
        loadCount += 1;
        return snapshot({
          activeCardId: 'stable',
          focusedLinkIndex: 2,
          baseUrl: request.baseUrl
        });
      }
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message) => navigationErrors.push(message)
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/stable.wml',
      source: 'user',
      followExternalIntent: false
    });
    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/unavailable.wml',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(result).toBeNull();
    expect(loadCount).toBe(1);
    expect(machine.getSessionState()).toMatchObject({
      navigationStatus: 'error',
      requestedUrl: 'http://example.test/unavailable.wml',
      finalUrl: 'http://example.test/stable.wml',
      contentType: 'text/vnd.wap.wml',
      activeCardId: 'stable',
      focusedLinkIndex: 2,
      lastError: 'destination unavailable'
    });
    expect(machine.getHistoryState().entries).toHaveLength(1);
    expect(machine.getHistoryState().entries[0]?.url).toBe('http://example.test/stable.wml');
    expect(navigationErrors).toEqual(['destination unavailable']);

    machine.recoverToCommittedState();
    expect(machine.getSessionState()).toMatchObject({
      navigationStatus: 'loaded',
      requestedUrl: 'http://example.test/stable.wml',
      finalUrl: 'http://example.test/stable.wml',
      activeCardId: 'stable'
    });
    expect(machine.getSessionState().lastError).toBeUndefined();
  });

  it('fires onNavigationError for transport failures, alongside onNetworkUnavailable', async () => {
    let networkUnavailable = 0;
    const navigationErrors: string[] = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: false,
          status: 0,
          contentType: 'text/plain',
          error: { code: 'TRANSPORT_UNAVAILABLE', message: 'offline' },
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNetworkUnavailable: () => {
        networkUnavailable += 1;
      },
      onNavigationError: (message) => {
        navigationErrors.push(message);
      }
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(networkUnavailable).toBe(1);
    expect(navigationErrors).toEqual(['offline']);
  });

  it('fires onNavigationError (but not onNetworkUnavailable) for non-transport-unavailable failure kinds', async () => {
    let networkUnavailable = 0;
    const navigationErrors: string[] = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: false,
          status: 504,
          contentType: 'text/plain',
          error: { code: 'GATEWAY_TIMEOUT', message: 'gateway timed out' },
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNetworkUnavailable: () => {
        networkUnavailable += 1;
      },
      onNavigationError: (message) => {
        navigationErrors.push(message);
      }
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(networkUnavailable).toBe(0);
    expect(navigationErrors).toEqual(['gateway timed out']);
  });

  it('reports a network-layer transport failure as the "network" error kind', async () => {
    const navigationErrors: Array<{ message: string; kind: string }> = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: false,
          status: 504,
          contentType: 'text/plain',
          error: { code: 'GATEWAY_TIMEOUT', message: 'gateway timed out' },
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message, kind) => {
        navigationErrors.push({ message, kind });
      }
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(navigationErrors).toEqual([{ message: 'gateway timed out', kind: 'network' }]);
  });

  it.each([
    ['WBXML_DECODE_FAILED', 'application/vnd.wap.wmlc', 'WML public ID mismatch'],
    ['UNSUPPORTED_CONTENT_TYPE', 'image/png', 'unsupported deck content type']
  ] as const)(
    'reports %s transport failures as the "parse" error kind',
    async (code, contentType, message) => {
      let engineLoads = 0;
      const publishedCards: string[] = [];
      const navigationErrors: Array<{ message: string; kind: string }> = [];
      const host = createHostClientMock({
        fetchDeck: async () =>
          fetchOk({
            ok: false,
            status: 502,
            contentType,
            error: { code, message },
            engineDeckInput: undefined,
            wml: undefined
          }),
        engineLoadDeckContextFrame: async () => {
          engineLoads += 1;
          return frame({ activeCardId: 'unexpected' });
        }
      });
      const machine = createNavigationStateMachine(host, 'http://seed.test', {
        onFrame: (committedFrame) =>
          publishedCards.push(committedFrame.snapshot.activeCardId ?? ''),
        onNavigationError: (errorMessage, kind) => {
          navigationErrors.push({ message: errorMessage, kind });
        }
      });

      const result = await machine.loadTransportUrl({
        cause: 'event',
        url: 'http://example.test/deck.wmlc',
        source: 'user',
        followExternalIntent: true
      });

      expect(result).toBeNull();
      expect(machine.getSessionState()).toMatchObject({
        navigationStatus: 'error',
        lastError: message
      });
      expect(navigationErrors).toEqual([{ message, kind: 'parse' }]);
      expect(engineLoads).toBe(0);
      expect(publishedCards).toEqual([]);
    }
  );

  it('fires onNavigationError when the fetch succeeds but returns no WML payload', async () => {
    const navigationErrors: string[] = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: true,
          status: 200,
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message) => {
        navigationErrors.push(message);
      }
    });

    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(result).toBeNull();
    expect(machine.getSessionState().navigationStatus).toBe('error');
    expect(navigationErrors).toHaveLength(1);
  });

  it('reports a fetch that succeeded with no WML payload as the "parse" error kind', async () => {
    // U2: distinguishes a deck that fetched fine but didn't parse from a
    // network-layer failure, so the frontend can word them differently.
    const navigationErrors: Array<{ message: string; kind: string }> = [];
    const host = createHostClientMock({
      fetchDeck: async () =>
        fetchOk({
          ok: true,
          status: 200,
          engineDeckInput: undefined,
          wml: undefined
        })
    });
    const machine = createNavigationStateMachine(host, 'http://seed.test', {
      onNavigationError: (message, kind) => {
        navigationErrors.push({ message, kind });
      }
    });

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true
    });

    expect(navigationErrors).toEqual([{ message: 'The reply was empty.', kind: 'parse' }]);
  });

  it('does not push duplicate history entry when reload uses pushHistory=false', async () => {
    const machine = createNavigationStateMachine(createHostClientMock(), 'http://seed.test');

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: true,
      pushHistory: true
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'reload',
      followExternalIntent: false,
      pushHistory: false
    });

    expect(machine.getHistoryState().entries).toHaveLength(1);
    expect(machine.getHistoryState().entries[0]?.source).toBe('user');
  });

  it('maps reload source to no-cache request policy', async () => {
    const requestPolicies: unknown[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          requestPolicies.push(request.requestPolicy);
          return fetchOk({ finalUrl: request.url });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'reload',
      followExternalIntent: false,
      pushHistory: false
    });

    expect(requestPolicies).toHaveLength(1);
    expect(requestPolicies[0]).toEqual({
      cacheControl: 'no-cache',
      uaCapabilityProfile: 'wap-baseline'
    });
  });

  it('maps external-intent source to referer request policy', async () => {
    const requestPolicies: unknown[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          requestPolicies.push(request.requestPolicy);
          return fetchOk({ finalUrl: request.url });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/next.wml',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(requestPolicies).toHaveLength(2);
    expect(requestPolicies[0]).toEqual({ uaCapabilityProfile: 'wap-baseline' });
    expect(requestPolicies[1]).toEqual({
      refererUrl: 'http://example.test/start.wml',
      uaCapabilityProfile: 'wap-baseline'
    });
  });

  it('hands typed request intent and referring deck content type to transport', async () => {
    const fetchRequests: Array<{ method?: string; requestPolicy: unknown }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          fetchRequests.push({ method: request.method, requestPolicy: request.requestPolicy });
          return fetchOk({
            finalUrl: request.url,
            contentType: 'text/vnd.wap.wml; charset=iso-8859-1',
            engineDeckInput: {
              wmlXml: '<wml><card id="home"><p>ok</p></card></wml>',
              baseUrl: request.url,
              contentType: 'text/vnd.wap.wml; charset=iso-8859-1'
            }
          });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/submit',
      method: 'GET',
      source: 'external-intent',
      followExternalIntent: false,
      requestPolicy: {
        requestIntent: {
          method: 'post',
          enctype: 'application/x-www-form-urlencoded',
          sendReferer: true,
          acceptCharset: 'unknown',
          sameDeck: false,
          postFields: [{ name: 'city', value: 'Montréal' }]
        }
      }
    });

    expect(fetchRequests[1]).toEqual({
      method: 'POST',
      requestPolicy: {
        refererUrl: 'http://example.test/start.wml',
        uaCapabilityProfile: 'wap-baseline',
        requestIntent: {
          method: 'post',
          enctype: 'application/x-www-form-urlencoded',
          sendReferer: true,
          acceptCharset: 'unknown',
          sameDeck: false,
          postFields: [{ name: 'city', value: 'Montréal' }],
          sourceContentType: 'text/vnd.wap.wml; charset=iso-8859-1'
        }
      }
    });
  });

  it('passes the current deck URI only to external-intent access checks', async () => {
    const loadRequests: Array<{ referringUrl?: string }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        engineLoadDeckContext: async (request) => {
          loadRequests.push(request);
          return snapshot({ activeCardId: 'home', baseUrl: request.baseUrl });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/next.wml',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(loadRequests).toHaveLength(2);
    expect(loadRequests[0]?.referringUrl).toBeUndefined();
    expect(loadRequests[1]?.referringUrl).toBe('http://example.test/start.wml');
  });

  it('keeps host history atomic when the engine rejects destination access', async () => {
    let loadCount = 0;
    const navigationErrors: Array<{ message: string; kind: string; category: string }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        engineLoadDeckContext: async () => {
          loadCount += 1;
          if (loadCount === 2) {
            throw new Error('Deck access denied for referring URI');
          }
          return snapshot({ activeCardId: 'home' });
        }
      }),
      'http://seed.test',
      {
        onNavigationError: (message, kind, context) =>
          navigationErrors.push({ message, kind, category: context.category })
      }
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: false
    });
    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://blocked.test/next.wml',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(result).toBeNull();
    expect(machine.getSessionState()).toMatchObject({
      navigationStatus: 'error',
      finalUrl: 'http://example.test/start.wml',
      lastError: WAVES_COPY.errors.deckAccessDenied
    });
    expect(machine.getHistoryState().entries).toHaveLength(1);
    expect(machine.getHistoryState().entries[0]?.url).toBe('http://example.test/start.wml');
    expect(navigationErrors).toEqual([
      {
        message: WAVES_COPY.errors.deckAccessDenied,
        kind: 'parse',
        category: 'WML_ACCESS_DENIED'
      }
    ]);
  });

  it('does not expose technical deck-load failures through user-visible navigation state', async () => {
    const technical = 'parser offset 42 contained credential=secret-token';
    const navigationErrors: string[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        engineLoadDeckContextFrame: async () => {
          throw new Error(technical);
        }
      }),
      'http://seed.test',
      { onNavigationError: (message) => navigationErrors.push(message) }
    );

    const result = await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/invalid.wml',
      source: 'user',
      followExternalIntent: false
    });

    expect(result).toBeNull();
    expect(machine.getSessionState().lastError).toBe(WAVES_COPY.errors.invalidDeck);
    expect(machine.getSessionState().lastError).not.toContain('secret-token');
    expect(navigationErrors).toEqual([WAVES_COPY.errors.invalidDeck]);
    expect(machine.getHistoryState().entries).toEqual([]);
  });

  it('does not let renderer navigation weaken the host destination policy', async () => {
    const requestPolicies: unknown[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          requestPolicies.push(request.requestPolicy);
          return fetchOk({ finalUrl: request.url });
        }
      }),
      'wap://localhost/'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'wap://localhost/',
      source: 'user',
      followExternalIntent: false
    });

    expect(requestPolicies[0]).toEqual({ uaCapabilityProfile: 'wap-baseline' });
  });

  it('replays host back using stored request method and request policy', async () => {
    const fetchRequests: Array<{
      url: string;
      method: string | undefined;
      headers: Record<string, string | undefined> | undefined;
      requestPolicy: unknown;
    }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          fetchRequests.push({
            url: request.url,
            method: request.method,
            headers: request.headers,
            requestPolicy: request.requestPolicy
          });
          return fetchOk({ finalUrl: request.url });
        },
        engineSnapshot: async () => snapshot({ activeCardId: 'home', focusedLinkIndex: 0 }),
        engineNavigateBack: async () => snapshot({ activeCardId: 'home', focusedLinkIndex: 0 })
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      headers: {
        Accept: 'text/vnd.wap.wml'
      },
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/post-target.wml',
      method: 'POST',
      source: 'user',
      followExternalIntent: false,
      requestPolicy: {
        postContext: {
          payload: 'x=1'
        }
      }
    });

    const mode = await machine.navigateBackWithFallback('event');
    expect(mode).toBe('host');
    expect(fetchRequests.at(-1)).toEqual({
      url: 'http://example.test/start.wml',
      method: 'GET',
      headers: {
        accept: 'text/vnd.wap.wml'
      },
      requestPolicy: { uaCapabilityProfile: 'wap-baseline' }
    });
  });

  it('replays host back using stored POST payload identity when previous entry was a submit', async () => {
    const fetchRequests: Array<{
      url: string;
      method: string | undefined;
      requestPolicy: unknown;
    }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => {
          fetchRequests.push({
            url: request.url,
            method: request.method,
            requestPolicy: request.requestPolicy
          });
          return fetchOk({ finalUrl: request.url });
        },
        engineSnapshot: async () => snapshot({ activeCardId: 'done', focusedLinkIndex: 0 }),
        engineNavigateBack: async () => snapshot({ activeCardId: 'done', focusedLinkIndex: 0 })
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/login.wml',
      method: 'POST',
      source: 'user',
      followExternalIntent: false,
      requestPolicy: {
        refererUrl: 'http://example.test/home.wml',
        postContext: {
          contentType: 'application/x-www-form-urlencoded',
          payload: 'username=alice&pin=1234'
        }
      }
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/done.wml',
      source: 'user',
      followExternalIntent: false
    });

    const mode = await machine.navigateBackWithFallback('event');

    expect(mode).toBe('host');
    expect(fetchRequests.at(-1)).toEqual({
      url: 'http://example.test/login.wml',
      method: 'POST',
      requestPolicy: {
        refererUrl: 'http://example.test/home.wml',
        uaCapabilityProfile: 'wap-baseline',
        postContext: {
          contentType: 'application/x-www-form-urlencoded',
          payload: 'username=alice&pin=1234'
        }
      }
    });
  });

  it('applies timer tick via host advanceTimeMs and renders snapshot', async () => {
    const machine = createNavigationStateMachine(
      createHostClientMock({
        engineAdvanceTimeMs: async ({ deltaMs }) =>
          snapshot({ activeCardId: deltaMs >= 100 ? 'done' : 'timed' })
      }),
      'http://seed.test'
    );

    const timed = await machine.applyEngineTimerTick(50);
    expect(timed).not.toBeNull();
    if (!timed) {
      throw new Error('expected a timer snapshot');
    }
    expect(timed.activeCardId).toBe('timed');

    const done = await machine.applyEngineTimerTick(100);
    expect(done).not.toBeNull();
    if (!done) {
      throw new Error('expected a timer snapshot');
    }
    expect(done.activeCardId).toBe('done');
  });

  it('skips render and session-state churn for no-op timer ticks', async () => {
    let publishedFrameCount = 0;
    const stateEvents: string[] = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        engineAdvanceTimeMsFrame: async () => frame({ activeCardId: 'home', focusedLinkIndex: 0 })
      }),
      'http://seed.test',
      {
        onFrame: () => {
          publishedFrameCount += 1;
        },
        onStateEvent: (action) => stateEvents.push(action)
      }
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/start.wml',
      source: 'user',
      followExternalIntent: false
    });
    const publishedFramesAfterLoad = publishedFrameCount;
    const stateEventsAfterLoad = stateEvents.length;

    await machine.applyEngineTimerTick(50);

    expect(publishedFrameCount).toBe(publishedFramesAfterLoad);
    expect(stateEvents.length).toBe(stateEventsAfterLoad);
  });

  it('passes navigation relationship and fragment URL to the engine boundary', async () => {
    const loads: Array<{ navigationKind?: string; navigationUrl?: string }> = [];
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => fetchOk({ finalUrl: request.url.split('#')[0] }),
        engineLoadDeckContextFrame: async (request) => {
          loads.push(request);
          return frame({ activeCardId: 'target', browserContextEpoch: 1 });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/source.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/destination.wml#target',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(
      loads.map(({ navigationKind, navigationUrl }) => ({ navigationKind, navigationUrl }))
    ).toEqual([
      {
        navigationKind: 'independent',
        navigationUrl: 'http://example.test/source.wml'
      },
      {
        navigationKind: 'forward',
        navigationUrl: 'http://example.test/destination.wml#target'
      }
    ]);
  });

  it('retains host history across independent typed URL browser contexts', async () => {
    let epoch = 0;
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) => fetchOk({ finalUrl: request.url }),
        engineLoadDeckContextFrame: async (request) => {
          if (request.navigationKind === 'independent') epoch += 1;
          return frame({
            activeCardId: request.baseUrl.endsWith('/a.wml') ? 'a' : 'b',
            browserContextEpoch: epoch,
            lastBackNavigationHandled: false
          });
        },
        engineNavigateBackFrame: async () =>
          frame({
            activeCardId: 'b',
            browserContextEpoch: epoch,
            lastBackNavigationHandled: false
          })
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/a.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/b.wml',
      source: 'user',
      followExternalIntent: false
    });

    expect(machine.getHistoryState().entries.map(({ url }) => url)).toEqual([
      'http://example.test/a.wml',
      'http://example.test/b.wml'
    ]);
    await expect(machine.navigateBackWithFallback('event')).resolves.toBe('host');
    expect(machine.getSessionState().finalUrl).toBe('http://example.test/a.wml');
  });

  it('clears prior host history when the engine establishes a new browser context', async () => {
    let epoch = 1;
    const machine = createNavigationStateMachine(
      createHostClientMock({
        fetchDeck: async (request) =>
          fetchOk({
            finalUrl: request.url,
            engineDeckInput: {
              wmlXml: '<wml><card id="home"><p>ok</p></card></wml>',
              baseUrl: request.url,
              contentType: 'text/vnd.wap.wml'
            }
          }),
        engineLoadDeckContextFrame: async (request) => {
          if (request.baseUrl.endsWith('/fresh.wml')) {
            epoch += 1;
          }
          return frame({ activeCardId: 'home', browserContextEpoch: epoch });
        }
      }),
      'http://seed.test'
    );

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/source.wml',
      source: 'user',
      followExternalIntent: false
    });
    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/next.wml',
      source: 'external-intent',
      followExternalIntent: false
    });
    expect(machine.getHistoryState().entries).toHaveLength(2);

    await machine.loadTransportUrl({
      cause: 'event',
      url: 'http://example.test/fresh.wml',
      source: 'external-intent',
      followExternalIntent: false
    });

    expect(machine.getHistoryState()).toEqual({
      entries: [expect.objectContaining({ url: 'http://example.test/fresh.wml' })],
      index: 0
    });
  });
});
