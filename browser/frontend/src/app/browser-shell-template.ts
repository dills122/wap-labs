import { bindHandsetScaleControl } from './handset-scale-control';
import { bindRouteIndicator, deriveRouteLabel } from './route-indicator';
import { bindHostView, inspectorVisible, moveLostFocus } from './host-view';
import { bindWelcomeHelpControls } from './welcome-help-control';
import { WAVES_CONFIG } from './waves-config';
import { bindDeveloperToolsWorkspace } from './developer-tools-workspace';
import { handsetStageTemplate } from './shell/handset-stage-template';
import { navigationToolbarTemplate } from './shell/navigation-toolbar-template';
import { statusBarTemplate } from './shell/status-bar-template';
import { utilityRailTemplate } from './shell/utility-rail-template';
import { ensureCanvasViewportElements } from './canvas-viewport-renderer';
import { applicationSurfacesTemplate } from './shell/application-surfaces-template';
import { sessionRecoveryTemplate } from './shell/session-recovery-template';

export function syncRunModePresentation(select: HTMLSelectElement): void {
  const mode = select.value === 'network' ? 'network' : 'local';
  const shell = select.closest('.browser-shell');
  shell?.setAttribute('data-run-mode', mode);
  shell?.querySelector('#btn-mode-local')?.setAttribute('aria-pressed', String(mode === 'local'));
  shell
    ?.querySelector('#btn-mode-network')
    ?.setAttribute('aria-pressed', String(mode === 'network'));
  const route = shell?.querySelector<HTMLElement>('#route-label');
  const address = shell?.querySelector<HTMLInputElement>('#fetch-url');
  if (route && address) route.textContent = deriveRouteLabel(mode, address.value);
}

const browserShellTemplate = () => `
  <div class="browser-shell" data-host-presentation="native">
    <header class="browser-chrome">
      ${navigationToolbarTemplate()}
    </header>

    <main class="shell-content">
      <div class="browser-main">
        ${handsetStageTemplate()}
        ${utilityRailTemplate()}
      </div>
      ${applicationSurfacesTemplate()}
    </main>

    ${sessionRecoveryTemplate()}

    ${statusBarTemplate()}

    <div
      id="live-announcer"
      class="visually-hidden"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    ></div>
  </div>
`;

export interface BrowserShellRefs {
  wmlInput: HTMLTextAreaElement;
  baseUrlInput: HTMLInputElement;
  viewportColsInput: HTMLInputElement;
  viewportEl: HTMLDivElement;
  viewportCanvasEl?: HTMLCanvasElement;
  viewportAccessibleTextEl?: HTMLSpanElement;
  activeDeckTitleEl?: HTMLElement;
  snapshotEl: HTMLPreElement;
  statusEl: HTMLElement;
  fetchUrlInput: HTMLInputElement;
  transportResponseEl: HTMLPreElement;
  sessionStateEl: HTMLPreElement;
  timelineEl: HTMLPreElement;
  activeUrlLabelEl: HTMLSpanElement;
  devDrawerEl: HTMLDetailsElement;
  developerToolsRootEl?: HTMLElement;
  toolsResultEl?: HTMLElement;
  utilityRailPanelEl?: HTMLDetailsElement;
  liveAnnouncerEl: HTMLDivElement;
  runModeSelectEl: HTMLSelectElement;
  localExampleSelectEl: HTMLSelectElement;
  loadLocalBtnEl: HTMLButtonElement;
  localExampleWrapEl: HTMLLabelElement;
  localExampleNotesEl: HTMLDetailsElement;
  localExampleCoverageEl: HTMLParagraphElement;
  localExampleDescriptionEl: HTMLParagraphElement;
  localExampleGoalEl: HTMLParagraphElement;
  localExampleTestingAcEl: HTMLUListElement;
  navigationPhaseBarEl?: HTMLElement;
}

export const mountBrowserShell = (
  defaultUrl: string,
  defaultRunMode: 'local' | 'network'
): BrowserShellRefs => {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) {
    throw new Error('missing #app root');
  }
  app.innerHTML = browserShellTemplate();

  const wmlInput = document.querySelector<HTMLTextAreaElement>('#wml-input');
  const baseUrlInput = document.querySelector<HTMLInputElement>('#base-url');
  const viewportColsInput = document.querySelector<HTMLInputElement>('#viewport-cols');
  const viewportEl = document.querySelector<HTMLDivElement>('#viewport');
  const snapshotEl = document.querySelector<HTMLPreElement>('#snapshot');
  const statusEl = document.querySelector<HTMLElement>('#status');
  const fetchUrlInput = document.querySelector<HTMLInputElement>('#fetch-url');
  const transportResponseEl = document.querySelector<HTMLPreElement>('#transport-response');
  const sessionStateEl = document.querySelector<HTMLPreElement>('#session-state');
  const timelineEl = document.querySelector<HTMLPreElement>('#timeline');
  const activeUrlLabelEl = document.querySelector<HTMLSpanElement>('#active-url-label');
  const devDrawerEl = document.querySelector<HTMLDetailsElement>('#dev-drawer');
  const developerToolsRootEl = document.querySelector<HTMLElement>('#developer-tools-workspace');
  const liveAnnouncerEl = document.querySelector<HTMLDivElement>('#live-announcer');
  const runModeSelectEl = document.querySelector<HTMLSelectElement>('#run-mode');
  const localExampleSelectEl = document.querySelector<HTMLSelectElement>('#local-example');
  const loadLocalBtnEl = document.querySelector<HTMLButtonElement>('#btn-load-local');
  const localExampleWrapEl = document.querySelector<HTMLLabelElement>('#local-example-wrap');
  const localExampleNotesEl = document.querySelector<HTMLDetailsElement>('#local-example-notes');
  const localExampleCoverageEl =
    document.querySelector<HTMLParagraphElement>('#local-example-coverage');
  const localExampleDescriptionEl = document.querySelector<HTMLParagraphElement>(
    '#local-example-description'
  );
  const localExampleGoalEl = document.querySelector<HTMLParagraphElement>('#local-example-goal');
  const localExampleTestingAcEl = document.querySelector<HTMLUListElement>(
    '#local-example-testing-ac'
  );
  const navigationPhaseBarEl = document.querySelector<HTMLElement>('#navigation-phase-bar');

  if (
    !wmlInput ||
    !baseUrlInput ||
    !viewportColsInput ||
    !viewportEl ||
    !snapshotEl ||
    !statusEl ||
    !fetchUrlInput ||
    !transportResponseEl ||
    !sessionStateEl ||
    !timelineEl ||
    !activeUrlLabelEl ||
    !devDrawerEl ||
    !developerToolsRootEl ||
    !liveAnnouncerEl ||
    !runModeSelectEl ||
    !localExampleSelectEl ||
    !loadLocalBtnEl ||
    !localExampleWrapEl ||
    !localExampleNotesEl ||
    !localExampleCoverageEl ||
    !localExampleDescriptionEl ||
    !localExampleGoalEl ||
    !localExampleTestingAcEl
  ) {
    throw new Error('missing expected UI element');
  }

  // Assign URL values as properties to avoid template interpolation of runtime-provided strings.
  fetchUrlInput.value = defaultUrl;
  runModeSelectEl.value = defaultRunMode;
  baseUrlInput.value = WAVES_CONFIG.defaultDebugBaseUrl;

  const viewportSurface = ensureCanvasViewportElements(viewportEl);

  const utilityRailPanelEl = document.querySelector<HTMLDetailsElement>('#utility-rail-panel');
  const inspectorButtonEl = document.querySelector<HTMLButtonElement>('#btn-inspector');
  const localModeButtonEl = document.querySelector<HTMLButtonElement>('#btn-mode-local');
  const networkModeButtonEl = document.querySelector<HTMLButtonElement>('#btn-mode-network');
  const browserShellEl = document.querySelector<HTMLElement>('.browser-shell');
  const syncMode = (): void => syncRunModePresentation(runModeSelectEl);

  const requestRunMode = (mode: 'local' | 'network'): void => {
    if (runModeSelectEl.value === mode) {
      syncMode();
      return;
    }
    runModeSelectEl.value = mode;
    syncMode();
    runModeSelectEl.dispatchEvent(new Event('change', { bubbles: true }));
  };

  localModeButtonEl?.addEventListener('click', () => requestRunMode('local'));
  networkModeButtonEl?.addEventListener('click', () => requestRunMode('network'));
  runModeSelectEl.addEventListener('change', syncMode);
  syncMode();

  if (utilityRailPanelEl && inspectorButtonEl) {
    const syncInspectorPresentation = (): void => {
      inspectorButtonEl.setAttribute('aria-expanded', String(inspectorVisible(document)));
      devDrawerEl.open = utilityRailPanelEl.open;
    };
    inspectorButtonEl.addEventListener('click', () => {
      utilityRailPanelEl.open = !inspectorVisible(document);
      syncInspectorPresentation();
    });
    const inspectorTab =
      developerToolsRootEl.querySelector<HTMLButtonElement>('#devtools-tab-inspector');
    inspectorTab?.addEventListener('click', () => {
      utilityRailPanelEl.open = true;
      syncInspectorPresentation();
      inspectorTab.focus();
    });
    utilityRailPanelEl.addEventListener('toggle', () => {
      syncInspectorPresentation();
      // The panel's own Close Tools button goes with it. That closes only after its click, so the focus can be on
      // it, on whatever had it in the panel, or already on the body.
      if (!utilityRailPanelEl.open) {
        const focused = document.activeElement;
        const isInPanel = utilityRailPanelEl.contains(focused);
        moveLostFocus(
          isInPanel ? focused : utilityRailPanelEl.querySelector('summary'),
          inspectorButtonEl
        );
      }
    });
    // Escape closes the drawer like Library and Preferences, but only from the toggle
    // or inside the drawer, never while a select/text control or another handler owns it.
    app.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !utilityRailPanelEl.open) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest('#utility-rail-panel, #dev-drawer, #btn-inspector')) return;
      if (target.closest('select, textarea, input')) return;
      event.preventDefault();
      utilityRailPanelEl.open = false;
      syncInspectorPresentation();
      inspectorButtonEl.focus();
    });
    syncInspectorPresentation();
  }

  bindDeveloperToolsWorkspace(developerToolsRootEl);

  const handsetScaleSelectEl = document.querySelector<HTMLSelectElement>('#handset-scale-select');
  if (handsetScaleSelectEl) {
    bindHandsetScaleControl(handsetScaleSelectEl, document.documentElement);
  }

  const routeLabelEl = document.querySelector<HTMLSpanElement>('#route-label');
  if (routeLabelEl) {
    bindRouteIndicator(routeLabelEl, runModeSelectEl, fetchUrlInput);
  }

  const startTourBtn = document.querySelector<HTMLButtonElement>('#btn-start-tour');
  const tryLocalBtn = document.querySelector<HTMLButtonElement>('#btn-try-local-examples');
  const connectNetworkBtn = document.querySelector<HTMLButtonElement>('#btn-connect-network');
  const welcomeToggleBtn = document.querySelector<HTMLButtonElement>('#btn-welcome-toggle');
  const welcomePanelEl = document.querySelector<HTMLElement>('#welcome-help-panel');
  const showWelcomeOnLaunchEl = document.querySelector<HTMLInputElement>('#show-welcome-on-launch');
  if (
    startTourBtn &&
    tryLocalBtn &&
    connectNetworkBtn &&
    welcomeToggleBtn &&
    welcomePanelEl &&
    showWelcomeOnLaunchEl &&
    browserShellEl &&
    localModeButtonEl &&
    networkModeButtonEl
  ) {
    bindWelcomeHelpControls({
      startTourBtn,
      tryLocalBtn,
      connectNetworkBtn,
      localModeButtonEl,
      networkModeButtonEl,
      welcomeToggleBtn,
      welcomePanelEl,
      showWelcomeOnLaunchEl,
      browserShellEl,
      runModeSelectEl,
      localExampleSelectEl,
      loadLocalBtnEl,
      fetchUrlInputEl: fetchUrlInput
    });
  }

  bindHostView(document);

  return {
    wmlInput,
    baseUrlInput,
    viewportColsInput,
    viewportEl,
    viewportCanvasEl: viewportSurface.canvas,
    viewportAccessibleTextEl: viewportSurface.accessibleText,
    activeDeckTitleEl: app.querySelector<HTMLElement>('#active-deck-title') ?? undefined,
    snapshotEl,
    statusEl,
    fetchUrlInput,
    transportResponseEl,
    sessionStateEl,
    timelineEl,
    activeUrlLabelEl,
    devDrawerEl,
    developerToolsRootEl,
    toolsResultEl:
      developerToolsRootEl.querySelector<HTMLElement>('#developer-tools-result') ?? undefined,
    utilityRailPanelEl: utilityRailPanelEl ?? undefined,
    liveAnnouncerEl,
    runModeSelectEl,
    localExampleSelectEl,
    loadLocalBtnEl,
    localExampleWrapEl,
    localExampleNotesEl,
    localExampleCoverageEl,
    localExampleDescriptionEl,
    localExampleGoalEl,
    localExampleTestingAcEl,
    navigationPhaseBarEl: navigationPhaseBarEl ?? undefined
  };
};
