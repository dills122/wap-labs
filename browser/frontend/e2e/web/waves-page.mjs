// The only file that knows how the web tests find and work the Waves host controls.
// It imports nothing, because the visual container runs it without @playwright/test.

// Accessible names, for tests that look a control up by role or check its name.
export const NAMES = Object.freeze({
  library: 'Library',
  preferences: 'Preferences',
  tools: 'Developer Tools',
  go: 'Load',
  bundled: 'Examples',
  network: 'Network',
  events: 'Inspector'
});

// The fixed part of each status message that a test waits for.
export const STATUS_TEXT = Object.freeze({
  gatewayReady: 'Ready. WAP gateway responded at',
  gatewayUnverified: 'gateway not verified',
  loadedNetwork: 'Fetched and loaded',
  loadedBundled: 'Loaded local example',
  stopped: 'Navigation stopped.',
  backEngine: 'navigateBack invoked (engine history).',
  deckFailed: 'Deck parse failed',
  health: 'Health:',
  rendered: 'Rendered current card.',
  rawLoaded: 'Raw WML loaded'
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
  help: '#btn-welcome-toggle',
  deck: '#viewport',
  deckCanvas: '.viewport-canvas',
  deckInput: '#viewport-text-input',
  up: '#btn-up',
  ok: '#btn-enter',
  down: '#btn-down',
  status: '#status',
  statusMessage: '#status-root',
  announcer: '#live-announcer',
  failure: '#navigation-phase-bar',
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
  scale: '#handset-scale-select',
  columns: '#viewport-cols'
});

const ROUTES = Object.freeze({ bundled: 'routeBundled', network: 'routeNetwork' });

// scale is the saved percentage (75 to 200), not the multiplier that the scale control shows.
const PREFERENCES = Object.freeze({
  scale: ['#preference-display-scale', (field, value) => field.selectOption(String(value))],
  highContrast: ['#preference-high-contrast', (field, value) => field.setChecked(value)],
  reducedMotion: ['#preference-reduced-motion', (field, value) => field.setChecked(value)],
  retention: ['#preference-retention', (field, value) => field.fill(String(value))]
});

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

  const switchRoute = async (route) => {
    const button = control(ROUTES[route]);
    if ((await button.getAttribute('aria-pressed')) === 'true') return;
    await button.click();
    await page.locator('body:not([data-engine-action-state="busy"])').waitFor();
  };

  // Choosing another example loads it. Pressing Load as well would start a second load, which
  // lands in the middle of the test's next step.
  const openExample = async (key) => {
    await switchRoute('bundled');
    if ((await control('example').inputValue()) === key) await control('loadExample').click();
    else await control('example').selectOption(key);
    await waitForLoaded();
  };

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
    await page.locator('#preferences-save-status:not(:empty)').waitFor();
    await closePreferences();
  };

  const toolsAreOpen = async () =>
    (await control('tools').getAttribute('aria-expanded')) === 'true';
  const openTools = async (tab) => {
    if (!(await toolsAreOpen())) await control('tools').click();
    if (tab === undefined) return;
    const id = tab === 'events' ? 'inspector' : tab;
    await page.locator(`#devtools-tab-${id}`).click();
    await page.locator(`#devtools-panel-${id}`).waitFor();
  };
  const closeTools = async () => {
    if (await toolsAreOpen()) await control('tools').click();
  };

  const readStatus = () => control('statusMessage').textContent();
  const readAnnouncement = () => control('announcer').textContent();

  return {
    control,
    evidence,
    waitForLoaded,
    openExample,
    openAddress,
    switchRoute,
    openLibrary,
    closeLibrary,
    openPreferences,
    closePreferences,
    savePreferences,
    openTools,
    closeTools,
    readStatus,
    readAnnouncement
  };
}
