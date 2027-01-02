// The only file that knows how the web tests and gate scripts find and work the Waves host
// controls. It imports nothing, because the visual container runs it without @playwright/test.

// Accessible names, for tests that look a control up by role or check its name.
export const NAMES = Object.freeze({
  library: 'Library',
  preferences: 'Preferences',
  tools: 'Tools',
  go: 'Go',
  bundled: 'Bundled',
  network: 'Network',
  events: 'Events'
});

// The fixed part of each status message that a test waits for.
export const STATUS_TEXT = Object.freeze({
  gatewayReady: 'WAP gateway answered at',
  gatewayUnverified: 'gateway not verified',
  loadedNetwork: 'Opened ',
  loadedBundled: 'Opened bundled deck:',
  stopped: 'The load was stopped.',
  backEngine: 'Back to the previous card.',
  deckFailed: 'Deck parse failed',
  health: 'Health:',
  rendered: 'Rendered the current card.',
  rawLoaded: 'Opened the pasted WML.',
  preferencesSaved: 'Preferences saved.',
  error: 'Error:'
});

const CONTROLS = Object.freeze({
  back: '#btn-back',
  reload: '#btn-reload',
  address: '#fetch-url',
  go: '#btn-fetch-url',
  routeBundled: '#btn-mode-local',
  routeNetwork: '#btn-mode-network',
  example: '#local-example',
  loadExample: '#btn-load-local',
  library: '#btn-library',
  preferences: '#btn-preferences',
  tools: '#btn-inspector',
  toolsWindow: '#btn-open-devtools-window',
  toolsView: '#developer-tools-workspace',
  // The line for the result of a Tools command that the strip cannot show.
  toolsResult: '#developer-tools-result',
  toolsTab: '#developer-tools-workspace [role="tab"][aria-selected="true"]',
  help: '#btn-welcome-toggle',
  startTour: '#btn-start-tour',
  deck: '#viewport',
  deckCanvas: '.viewport-canvas',
  deckInput: '#viewport-text-input',
  pan: '.viewport-horizontal-pan',
  up: '#btn-up',
  ok: '#btn-enter',
  down: '#btn-down',
  status: '#status',
  statusWord: '#status-state',
  statusIcon: '.status-strip-icon',
  statusMessage: '#status-root',
  announcer: '#live-announcer',
  failure: '#navigation-phase-bar',
  recovery: '#navigation-recovery',
  failureTitle: '#navigation-error-title',
  failureMessage: '#navigation-error-message',
  failureRequest: '#navigation-correlation-id',
  retry: '#btn-navigation-retry',
  editAddress: '#btn-navigation-change-route',
  details: '#btn-navigation-details',
  dismiss: '#btn-navigation-return',
  libraryView: '#library-surface',
  libraryClose: '#btn-library-close',
  addFavorite: '#btn-add-favorite',
  exportFavorites: '#btn-export-favorites',
  favorites: '#library-favorite-list',
  preferencesView: '#preferences-surface',
  preferencesClose: '#btn-preferences-close',
  preferencesSave: '#btn-save-preferences',
  preferencesReset: '#btn-reset-preferences',
  scale: '#handset-scale-select',
  columns: '#viewport-cols'
});

// The tabs of the Tools panel by the names on screen, in the docked panel or in the Tools window's page.
const toolTabId = (name) => (name === 'events' ? 'inspector' : name);
export const toolTab = (surface, name) => surface.locator(`#devtools-tab-${toolTabId(name)}`);

const ROUTES = Object.freeze({ bundled: 'routeBundled', network: 'routeNetwork' });

// scale is the saved percentage (75 to 200), not the multiplier that the scale control shows.
const PREFERENCES = Object.freeze({
  scale: ['#preference-display-scale', (field, value) => field.selectOption(String(value))],
  theme: ['#preference-theme', (field, value) => field.selectOption(value)],
  highContrast: ['#preference-high-contrast', (field, value) => field.setChecked(value)],
  reducedMotion: ['#preference-reduced-motion', (field, value) => field.setChecked(value)],
  retention: ['#preference-retention', (field, value) => field.fill(String(value))]
});

const exampleUrl = (key) => `http://local.test/examples/${key}.wml`;

export function createWavesPage(page) {
  const control = (name) => {
    if (!Object.hasOwn(CONTROLS, name)) throw new Error(`unknown Waves control: ${name}`);
    return page.locator(CONTROLS[name]);
  };
  const evidence = () => page.evaluate(() => window.__WAVENAV_STORY_EVIDENCE__.collect());

  // A click or key press marks the engine queue busy before Playwright returns from it. Once the
  // queue is idle again the action is over, and the session status is its outcome.
  const waitForOutcome = async (...wanted) => {
    const outcome = await page.waitForFunction((statuses) => {
      if (document.body.dataset.engineActionState === 'busy') return false;
      const status = window.__WAVENAV_STORY_EVIDENCE__?.collect().session.navigationStatus;
      return statuses.includes(status) && status;
    }, wanted);
    return outcome.jsonValue();
  };
  const waitForLoaded = async () => {
    await waitForOutcome('loaded');
  };

  const waitForIdle = () => page.locator('body:not([data-engine-action-state="busy"])').waitFor();

  const switchRoute = async (route) => {
    const button = control(ROUTES[route]);
    if ((await button.getAttribute('aria-pressed')) === 'true') return;
    await button.click();
    await waitForIdle();
  };

  // Choosing another example loads it. Pressing Load as well would start a second load, which
  // lands in the middle of the test's next step.
  //
  // A failed load keeps the last deck and its "loaded" session status. The status message reports it, and is
  // never left over: a load that succeeds writes its own. The deck's address shows that the example is the
  // one on the display, also when nothing reported a failure.
  const openExample = async (key) => {
    await switchRoute('bundled');
    if ((await control('example').inputValue()) === key) await control('loadExample').click();
    else await control('example').selectOption(key);
    await waitForIdle();
    const { status, snapshot } = await evidence();
    if (status.startsWith(STATUS_TEXT.error) || snapshot?.baseUrl !== exampleUrl(key)) {
      throw new Error(`example ${key} did not load: ${status}`);
    }
  };

  // Milliseconds from choosing an example to its deck being on screen. The clock runs inside the
  // page, so the time Playwright takes is not counted.
  const timeExampleLoad = (key) =>
    control('example').evaluate(
      (select, { key, baseUrl }) => {
        if (![...select.options].some((option) => option.value === key)) {
          throw new Error(`missing example: ${key}`);
        }
        select.value = key;
        const startedAt = performance.now();
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error(`navigation timeout: ${key}`)), 5000);
          const check = () => {
            const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
            if (
              evidence?.activeExampleKey === key &&
              evidence.snapshot?.baseUrl === baseUrl &&
              evidence.session?.navigationStatus === 'loaded'
            ) {
              clearTimeout(timeout);
              resolve(performance.now() - startedAt);
              return;
            }
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        });
      },
      { key, baseUrl: exampleUrl(key) }
    );

  const openAddress = async (url, { submit = 'go', wait = true } = {}) => {
    await switchRoute('network');
    await control('address').fill(url);
    if (submit === 'enter') await control('address').press('Enter');
    else await control('go').click();
    return wait ? waitForOutcome('loaded', 'error') : undefined;
  };

  const openView = async (opener, view) => {
    await control(opener).click();
    await control(view).waitFor();
  };
  const closeView = async (closer, view) => {
    await control(closer).click();
    await control(view).waitFor({ state: 'hidden' });
  };
  const openLibrary = () => openView('library', 'libraryView');
  const closeLibrary = () => closeView('libraryClose', 'libraryView');
  const openPreferences = () => openView('preferences', 'preferencesView');
  const closePreferences = () => closeView('preferencesClose', 'preferencesView');

  const savePreferences = async (values) => {
    await openPreferences();
    for (const [name, value] of Object.entries(values)) {
      const [selector, set] = PREFERENCES[name];
      await set(page.locator(selector), value);
    }
    await control('preferencesSave').click();
    await control('statusMessage').filter({ hasText: STATUS_TEXT.preferencesSaved }).waitFor();
    await closePreferences();
  };

  const toolsAreOpen = async () =>
    (await control('tools').getAttribute('aria-expanded')) === 'true';
  const openTools = async (tab) => {
    if (!(await toolsAreOpen())) await openView('tools', 'toolsView');
    if (tab === undefined) return;
    await toolTab(page, tab).click();
    await page.locator(`#devtools-panel-${toolTabId(tab)}`).waitFor();
  };
  // The panel tells the app that it has closed in an event that comes some time after it is hidden. The app looks
  // after the focus then, so a test that moves the focus before that can find it on the Tools button.
  const closeTools = async () => {
    if (!(await toolsAreOpen())) return;
    await closeView('tools', 'toolsView');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
  };

  // Whether this browser gives a button the focus when the pointer clicks it. Chromium does, and so does WebKit on
  // Linux. WebKit on macOS does not, and the desktop app there is a WebKit view. This asks on a page of its own,
  // because the app looks after the focus on every click.
  const pointerFocusesButtons = async () => {
    const probe = await page.context().browser().newPage();
    try {
      await probe.setContent('<button>Probe</button>');
      await probe.locator('button').click();
      return await probe.evaluate(() => document.activeElement?.tagName === 'BUTTON');
    } finally {
      await probe.close();
    }
  };

  // Shows the failure bar as the app would, but without a request, and waits for the new layout.
  const forceFailure = ({ title = '', message = '' } = {}) =>
    control('failure').evaluate(
      async (bar, { recovery, texts }) => {
        for (const [selector, text] of texts) bar.querySelector(selector).textContent = text;
        bar.querySelector(recovery).hidden = false;
        bar.dataset.navigationState = 'error';
        bar.hidden = false;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        // Reduced motion gives every change a 0.01 ms transition, and that can outlast the two frames.
        const transitions = document.getAnimations().filter((it) => it instanceof CSSTransition);
        const unfinished = () =>
          transitions
            .filter(({ playState }) => playState === 'running')
            .map((it) => `${it.transitionProperty} on ${it.effect.target.className}`);
        await Promise.race([
          Promise.all(transitions.map(({ finished }) => finished.catch(() => undefined))),
          new Promise((resolve) => setTimeout(resolve, 3000))
        ]);
        const late = unfinished();
        if (late.length) throw new Error(`transitions did not finish: ${late.join(', ')}`);
      },
      {
        recovery: CONTROLS.recovery,
        texts: [
          [CONTROLS.failureTitle, title],
          [CONTROLS.failureMessage, message]
        ]
      }
    );
  const clearForcedFailure = () =>
    control('failure').evaluate((bar, recovery) => {
      bar.querySelector(recovery).hidden = true;
      bar.dataset.navigationState = 'idle';
      bar.hidden = true;
    }, CONTROLS.recovery);

  // Posts a message as the app would. Without a level, the app takes one from the words.
  const postStatus = (message, level) =>
    page.evaluate(
      ([text, as]) => window.__WAVENAV_STORY_EVIDENCE__.postStatus(text, as ?? undefined),
      [message, level]
    );

  const readStatus = () => control('statusMessage').textContent();
  const readAnnouncement = () => control('announcer').textContent();

  return {
    control,
    evidence,
    waitForLoaded,
    openExample,
    timeExampleLoad,
    openAddress,
    switchRoute,
    openLibrary,
    closeLibrary,
    openPreferences,
    closePreferences,
    savePreferences,
    openTools,
    closeTools,
    pointerFocusesButtons,
    forceFailure,
    clearForcedFailure,
    postStatus,
    readStatus,
    readAnnouncement
  };
}
