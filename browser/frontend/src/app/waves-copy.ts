import { WAVES_CONFIG } from './waves-config';

const locale = {
  app: {
    brand: 'Waves',
    tagline: WAVES_CONFIG.appTagline,
    description: WAVES_CONFIG.appDescription
  },
  shell: {
    back: 'Back',
    reload: 'Reload',
    go: 'Go',
    stop: 'Stop',
    address: 'Address',
    addressPlaceholder: 'Enter a WAP or WML URL',
    historyControls: 'History controls',
    deckView: 'Deck View',
    deckViewport: 'Deck viewport',
    simulatorStage: 'WAP simulator stage',
    classC: 'Class C',
    idle: 'idle',
    up: 'Up',
    select: 'Select',
    down: 'Down',
    viewportCols: 'Viewport Cols',
    displayScale: 'Display Scale',
    utilityRail: 'Close Tools',
    inspector: 'Tools',
    applicationStatus: 'Application status',
    applicationControls: 'Library and preferences',
    document: 'Document',
    source: 'Source',
    diagnostics: 'Diagnostics',
    status: 'Status',
    developerTools: 'Tools',
    developerToolsActions: 'Tools actions',
    developerToolsPanels: 'Tools panels',
    openInWindow: 'Open in Window',
    overview: 'Overview',
    transport: 'Transport',
    runtime: 'Runtime',
    timeline: 'Timeline',
    navigation: 'Navigation',
    activeCard: 'Active Card',
    focusedLink: 'Focused Link',
    nextTimer: 'Next Timer',
    events: 'Events',
    elapsed: 'Elapsed',
    contentType: 'Content Type',
    finalAddress: 'Final Address',
    noActiveDeck: 'No active deck',
    noCoverage: 'No fixture coverage',
    currentSessionSummary: 'Current session summary',
    transportSummary: 'Transport summary',
    runtimeSummary: 'Runtime summary',
    timelineExportReason:
      'Export is available when the timeline contains both action and state events.',
    timelineDescription: 'Ordered host and engine events for the current session.',
    sourceDescription: 'Load a raw WML deck into the current browser session.',
    health: 'Health',
    render: 'Render',
    snapshot: 'Snapshot',
    clearExternalIntent: 'Clear External Intent',
    exportTimeline: 'Export Timeline',
    clearTimeline: 'Clear Timeline',
    rawWmlPaste: 'Raw WML Paste',
    baseUrl: 'Base URL',
    loadRawWml: 'Load Raw WML',
    sessionState: 'Session State',
    transportResponse: 'Transport Response',
    runtimeSnapshot: 'Runtime Snapshot',
    eventTimeline: 'Event Timeline',
    firstRenderPending: 'Waiting for first deck render...',
    navigationPending: 'Loading next page...',
    mode: 'Mode',
    localMode: 'Bundled',
    networkMode: 'Network',
    localExample: 'Bundled example',
    loadLocal: 'Go',
    route: 'Route',
    profile: 'Profile',
    classCReferenceProfile: 'Class C Reference',
    routeLocalFixtures: 'Bundled decks',
    routeNetwork: (host: string) => `Network — ${host}`,
    localExampleNotes: 'Bundled example notes',
    localExampleCoverage: 'Coverage:',
    localExampleDescription: 'Description:',
    localExampleGoal: 'Goal:',
    localExampleTestingAc: 'Testing AC',
    welcomeHelpTitle: 'Browse a WAP deck',
    welcome: 'Welcome',
    welcomeView: 'Welcome',
    helpToggle: 'Help',
    showWelcomeOnLaunch: 'Show this welcome screen on launch',
    welcomeIntro:
      'Waves emulates a WAP 1.2.1 / WML 1.3 handset — decks and cards, not modern web pages.',
    welcomeModes:
      'Bundled browses example decks with no network required. Network fetches real WML through a WAP gateway.',
    takeTheTour: 'Take the Tour',
    tryLocalExamples: 'Try Bundled Examples',
    connectToServer: 'Connect to a WAP Server',
    controlsReferenceTitle: 'Controls',
    controlsReferenceBody:
      'Up and Down move focus between links. Select activates the focused link. Back returns through card history.',
    applicationShortcutsTitle: 'Application shortcuts',
    commandUnavailable: 'Unavailable',
    troubleshootingTitle: 'Troubleshooting',
    troubleshootingBody:
      'No network available? Switch Mode to Bundled to keep browsing example decks without a WAP gateway.'
  },
  library: {
    eyebrow: 'Browse',
    title: 'Library',
    description: 'Open bundled WML examples and manage safe, reusable favorites.',
    close: 'Close Library',
    actions: 'Favorite actions',
    addFavorite: 'Add Current Favorite',
    importFavorites: 'Import Favorites…',
    exportFavorites: 'Export Favorites…',
    examples: 'Bundled Examples',
    examplesDescription: 'These decks run locally and do not require a gateway.',
    favorites: 'Favorites',
    noFavorites: 'No favorites yet.',
    favoriteCount: (count: number) => `${count} favorite${count === 1 ? '' : 's'}.`,
    open: 'Open',
    remove: 'Remove',
    services: 'Services',
    servicesUnavailable:
      'No public service has completed publication and owner-availability review. Services remain disabled until that evidence is available.',
    noPublishedServices: 'No published services available'
  },
  preferences: {
    eyebrow: 'Application',
    title: 'Preferences',
    description: 'Host presentation and launch choices. Protocol behavior is unchanged.',
    close: 'Close Preferences',
    basic: 'Basic',
    defaultMode: 'Default run mode',
    startBehavior: 'Launch behavior',
    startHome: 'Open Home',
    startSafeSession: 'Offer safe session restore',
    displayScale: 'Handset display scale',
    theme: 'Theme',
    themeSystem: 'Match the system',
    themeNight: 'Night',
    themeDay: 'Day',
    accessibility: 'Accessibility',
    highContrast: 'Use high contrast host chrome',
    reducedMotion: 'Reduce host motion',
    safety: 'Safety',
    safeRestore: 'Allow safe session restore',
    safeRestoreDetail: 'Only sanitized GET locations or bundled examples may be restored.',
    developer: 'Developer',
    developerMode: 'Enable developer mode on a future launch',
    retention: 'Timeline retention',
    noProtocolChanges:
      'These choices do not change engine semantics, transport routing, or compatibility profiles.',
    save: 'Save Preferences',
    resetPreferences: 'Reset Preferences',
    resetAll: 'Reset All Application Data…',
    resetAllConfirmation:
      'Reset preferences, favorites, onboarding, window state, and safe session data?',
    confirmResetAll: 'Confirm Reset All',
    cancel: 'Cancel'
  },
  recovery: {
    title: 'Restore your last session',
    crashLocal: 'Waves closed unexpectedly. Reopening the last bundled deck.',
    crashNetwork:
      'Waves closed unexpectedly. Reopen the last address? This makes a network request.',
    launchLocal: 'Reopening the last bundled deck.',
    launchNetwork: 'Reopen the last address? This makes a network request.',
    restore: 'Reopen',
    dismiss: 'Not Now',
    restored: 'Last session restored.',
    dismissed: 'Session restore skipped.',
    failed: 'The last session could not be restored. The current deck is still open.',
    stateReset: 'Saved data could not be read. Waves started with defaults.',
    futureState: 'Saved data is from a newer Waves. It is left untouched until you reset it.'
  },
  sampleDeck: {
    intro: WAVES_CONFIG.appTagline,
    next: 'Go to next card',
    external: 'External link',
    nextCard: 'You are on the next card.',
    home: 'Go home'
  },
  inspector: {
    tab: 'Events',
    title: 'Engine Events',
    description: 'Bounded, local, read-only engine events and snapshots.',
    start: 'Start',
    stop: 'Stop',
    hostPolicy: 'Host policy',
    disabledByDefault: 'Disabled by default',
    session: 'Session',
    off: 'Off',
    defaultDisabledDetail:
      'Read-only and disabled by default. Starting requires the local host policy at launch.',
    captureControls: 'Event capture controls',
    eventGroup: 'Event group',
    filter: 'Filter retained events',
    filterPlaceholder: 'Sequence, kind, card, or value',
    refreshSnapshot: 'Refresh Snapshot',
    exportCapture: 'Export Capture',
    inspectorOff: 'Event capture off.',
    accounting: 'Event capacity and gap accounting',
    matching: 'matching',
    producerGaps: 'producer gaps',
    frontendDrops: 'frontend drops',
    eventStream: 'Event stream',
    eventDescription:
      'Ordered only by the engine sequence cursor; newest bounded rows remain visible.',
    noEvents: 'No retained events.',
    noMatchingEvents: 'No retained events match the current filter.',
    engineDebugEvents: 'Engine debug events',
    boundedSnapshot: 'Bounded snapshot',
    noSnapshot: 'No snapshot captured'
  },
  navigation: {
    lifecycle: 'Navigation lifecycle',
    recoveryActions: 'Navigation recovery actions',
    retry: 'Retry',
    changeRoute: 'Edit address',
    details: 'Details',
    returnToDeck: 'Dismiss',
    failed: 'Navigation failed',
    correlation: (requestId: string) => `Request ${requestId}`,
    phase: {
      preparing: 'Preparing request',
      connecting: 'Connecting',
      gateway: 'Gateway exchange',
      decode: 'Decoding response',
      deck: 'Loading deck',
      card: 'Preparing card'
    },
    failureTitle: (layer: string, category: string) => `${layer} · ${category}`,
    returnedToDeck: 'Back on the last deck that loaded.',
    chooseAnotherRoute: 'Edit the address, then press Go.'
  },
  statusPrefix: {
    error: 'Error:',
    fetchFailed: 'Fetch failed:',
    deckParseFailed: 'Deck parse failed:',
    scriptExecutionFailed: 'Script error (',
    checkingGateway: 'Checking the WAP gateway',
    ready: 'Ready',
    gatewayAnswered: 'WAP gateway answered',
    fetchedAndLoaded: 'Opened ',
    health: 'Health:'
  },
  errors: {
    urlRequired: 'Enter an address first.',
    unknownTransportFailure: 'no reason was given',
    uncertainPostOutcome: 'The form may already have been submitted. Retrying may submit it again.',
    missingWmlPayload: 'The reply was empty.',
    deckAccessDenied: 'This deck does not accept links from the previous page.',
    invalidDeck: 'The deck could not be opened.',
    runtimeTaskFailed: 'That action could not be completed.',
    runtimeContextReset: 'The deck ran out of memory. Its variables and history were cleared.',
    viewportColsRange: (minCols: number, maxCols: number) =>
      `Columns must be a whole number from ${minCols} through ${maxCols}.`,
    timelineRequiresEvent: 'The timeline needs at least one event to export.',
    timelineRequiresChronology: 'The timeline needs both actions and state changes to export.',
    stateReadOnly: 'Saved data is read-only.',
    stateNotLoaded: 'Saved data has not loaded yet.',
    importInProgress: 'Finish the current favorites import first.',
    unsafeFavorite: 'This location cannot be saved as a favorite.',
    favoriteMissing: 'The matching favorite no longer exists.',
    favoriteUnresolved: 'The matching favorite could not be updated.'
  },
  strip: {
    starting: 'Starting',
    ready: 'Ready',
    loading: 'Loading',
    loaded: 'Loaded',
    stopped: 'Stopped',
    failed: 'Failed'
  },
  status: {
    ready: 'Ready.',
    readyNetwork: (url: string) => `WAP gateway answered at ${url}.`,
    bootShellReady: 'Starting the engine.',
    bootDeckReady: 'Deck ready.',
    localModeEnabled: 'Bundled decks only. Network addresses are not fetched.',
    networkModeEnabled: (url: string) =>
      url
        ? `Checking the WAP gateway at ${url}...`
        : 'Network route on. Enter or choose an address.',
    loadedLocalDeck: (label: string) => `Opened bundled deck: ${label}`,
    localExternalIntentCaptured: (url: string) =>
      `Link to ${url} captured, not fetched. The route is Bundled.`,
    health: (message: string) => `Health: ${message}`,
    rawWmlLoaded: 'Opened the pasted WML.',
    renderedCurrentCard: 'Rendered the current card.',
    navigateBackEngine: 'Back to the previous card.',
    navigateBackBrowser: 'Back to the previous page.',
    navigateBackNone: 'Nothing to go back to.',
    snapshotRefreshed: 'Snapshot refreshed.',
    clearedExternalIntent: 'Cleared the captured link.',
    noTimelineToExport: 'Nothing in the timeline to export yet.',
    timelineExportCancelled: 'Timeline export cancelled.',
    exportedTimeline: 'Timeline exported.',
    clearedTimeline: 'Timeline cleared.',
    developerToolsWindowFailed: (message: string) => `The Tools window could not open. ${message}`,
    developerToolsSessionEnded: 'This Tools session ended. Open Tools again from the Waves window.',
    // The window is open, and an update did not reach it.
    developerToolsStateFailed: 'Session data could not be sent to the Tools window.',
    developerToolsInspectorStateFailed: 'Events data could not be sent to the Tools window.',
    keyboard: (key: string) => `Keyboard: ${key}`,
    privateInputEdit: 'Editing private input.',
    keyboardBackEngine: 'Back to the previous card.',
    keyboardBackBrowser: 'Back to the previous page.',
    keyboardBackNone: 'Nothing to go back to.',
    handledKey: (key: string) => `Handset key: ${key}`,
    navigationStopped: 'The load was stopped.',
    fetchFailed: (message: string) => `Fetch failed: ${message}`,
    // Distinct from fetchFailed: the transport request itself succeeded, but the
    // payload it returned could not be parsed/used as a WML deck. Kept as
    // separate wording so users (and anyone debugging a deck) don't confuse a
    // malformed-content failure with a network-layer one (see U2).
    deckParseFailed: (message: string) => `Deck parse failed: ${message}`,
    // Distinct wording for a WMLScript fatal trap, using the engine's own
    // error-category taxonomy so it reads differently from both a network
    // failure and a deck-parse failure (see U2).
    scriptExecutionFailed: (categoryLabel: string, message: string) =>
      `Script error (${categoryLabel}): ${message}`,
    fetchedAndLoadedDeck: (url: string) => `Opened ${url}`,
    unreachableAdvice: 'Check that Kannel is running and that the address can be reached.',
    networkUnavailable: 'Could not reach the WAP server or gateway. The Network route is still on.',
    gatewayCheckFailed: (url: string, reason: string) =>
      `WAP gateway not verified at ${url}. ${reason}`,
    error: (message: string) => `Error: ${message}`,
    scriptDialogAlert: (message: string) => `Script alert: "${message}"`,
    scriptDialogConfirm: (message: string) =>
      `Script confirm: "${message}". Waves answered Cancel, as it always does.`,
    scriptDialogPrompt: (message: string, value: string) =>
      `Script prompt: "${message}". Waves answered "${value}", the script's default.`,
    applicationDataFailed: (message: string) => `Saved data was not changed: ${message}`,
    libraryOpenFailed: (message: string) => `Could not open: ${message}`,
    libraryOpened: 'Library opened.',
    preferencesOpened: 'Preferences opened.',
    favoriteExists: 'That location is already a favorite.',
    favoriteAdded: (title: string) => `Added favorite: ${title}`,
    favoriteRemoved: (title: string) => `Removed favorite: ${title}`,
    importReadOnly: 'Favorites cannot be imported while saved data is read-only.',
    importCancelled: 'Favorites import cancelled.',
    favoritesImported: (imported: number, quarantined: number) =>
      `Imported ${imported} favorites. Left out ${quarantined} unsafe or invalid records.`,
    favoritesExported: (count: number) => `Exported ${count} favorites.`,
    preferencesSaved: 'Preferences saved.',
    preferencesReset: 'Preferences reset to defaults.',
    allDataReset: 'All saved data was reset. The current deck is still open.',
    captureSaved: 'Events capture saved.',
    captureCancelled: 'Events capture export cancelled.',
    captureFailed: 'The Events capture could not be saved.'
  }
} as const;

export const WAVES_COPY = locale;

export const runtimeFailureCopy = (
  code: string | undefined,
  field?: string
): string | undefined => {
  if (code === 'WML_INPUT_FORMAT_REJECTED') {
    return field
      ? `${field}: That character is not allowed here.`
      : 'That character is not allowed here.';
  }
  return code === 'WML_CONTEXT_RESET'
    ? WAVES_COPY.errors.runtimeContextReset
    : code === 'WML_TASK_FAILED'
      ? WAVES_COPY.errors.runtimeTaskFailed
      : undefined;
};
