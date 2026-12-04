var e=Object.defineProperty,t=(t,n)=>{let r={};for(var i in t)e(r,i,{get:t[i],enumerable:!0});return n||e(r,Symbol.toStringTag,{value:`Module`}),r};(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var n={appName:`Waves Browser`,appTagline:`WAP/WML based browser 1.x`,appDescription:`Waves is a WAP/WML based browser 1.x.`,defaultStartUrl:``,networkAddressSuggestions:[{label:`Local WAP Lab`,url:`wap://localhost/`},{label:`Hosted Home`,url:`wap://home.wap.shrimpworks.dev/`},{label:`Hosted Forms`,url:`wap://forms.wap.shrimpworks.dev/`},{label:`Hosted Interop`,url:`wap://interop.wap.shrimpworks.dev/`}],defaultDebugBaseUrl:`http://local.test/start.wml`,defaultViewportCols:20,maxTimelineEvents:200,timelineSchemaVersion:2,timelineExportFilename:`waves-event-timeline.json`,timelineExportJsonIndent:2,maxExternalIntentHops:3,transportFetchTimeoutMs:5e3,transportFetchRetries:1,transportUaCapabilityProfile:`wap-baseline`,networkProbeMaxAttempts:3,networkProbeDelayMs:1200,networkProbeTimeoutMs:1800,engineTimerTickMs:100,navigationProgressDelayMs:180,toastTtlMs:6e3,scriptTimerAnonymousIdPadLength:6},r={app:{brand:`Waves`,tagline:n.appTagline,description:n.appDescription},shell:{back:`Back`,reload:`Reload`,go:`Load`,stop:`Stop`,address:`Address`,addressPlaceholder:`Enter a WAP or WML URL`,historyControls:`History controls`,deckView:`Deck View`,deckViewport:`Deck viewport`,simulatorStage:`WAP simulator stage`,classC:`Class C`,idle:`idle`,up:`Up`,select:`Select`,down:`Down`,viewportCols:`Viewport Cols`,displayScale:`Display Scale`,utilityRail:`Close Developer Tools`,inspector:`Developer Tools`,applicationStatus:`Application status`,applicationControls:`Library and preferences`,document:`Document`,source:`Source`,diagnostics:`Diagnostics`,status:`Status`,developerTools:`Developer Tools`,developerToolsActions:`Developer tools actions`,developerToolsPanels:`Developer tools panels`,openInWindow:`Open in Window`,overview:`Overview`,transport:`Transport`,runtime:`Runtime`,timeline:`Timeline`,navigation:`Navigation`,activeCard:`Active Card`,focusedLink:`Focused Link`,nextTimer:`Next Timer`,events:`Events`,elapsed:`Elapsed`,contentType:`Content Type`,finalAddress:`Final Address`,noActiveDeck:`No active deck`,noCoverage:`No fixture coverage`,currentSessionSummary:`Current session summary`,transportSummary:`Transport summary`,runtimeSummary:`Runtime summary`,timelineExportReason:`Export is available when the timeline contains both action and state events.`,timelineDescription:`Ordered host and engine events for the current session.`,sourceDescription:`Load a raw WML deck into the current browser session.`,health:`Health`,render:`Render`,snapshot:`Snapshot`,clearExternalIntent:`Clear External Intent`,exportTimeline:`Export Timeline`,clearTimeline:`Clear Timeline`,rawWmlPaste:`Raw WML Paste`,baseUrl:`Base URL`,loadRawWml:`Load Raw WML`,sessionState:`Session State`,transportResponse:`Transport Response`,runtimeSnapshot:`Runtime Snapshot`,eventTimeline:`Event Timeline`,firstRenderPending:`Waiting for first deck render...`,navigationPending:`Loading next page...`,mode:`Mode`,localMode:`Examples`,networkMode:`Network`,localExample:`Local Example`,loadLocal:`Load`,route:`Route`,profile:`Profile`,classCReferenceProfile:`Class C Reference`,routeLocalFixtures:`Local fixtures`,routeNetwork:e=>`Network — ${e}`,localExampleNotes:`Local Example Notes`,localExampleCoverage:`Coverage:`,localExampleDescription:`Description:`,localExampleGoal:`Goal:`,localExampleTestingAc:`Testing AC`,welcomeHelpTitle:`Browse a WAP deck`,welcome:`Welcome`,showWelcomeOnLaunch:`Show this welcome screen on launch`,welcomeIntro:`Waves emulates a WAP 1.2.1 / WML 1.3 handset — decks and cards, not modern web pages.`,welcomeModes:`Local mode browses bundled example decks with no network required. Network mode fetches real WML through a WAP gateway.`,takeTheTour:`Take the Tour`,tryLocalExamples:`Try Local Examples`,connectToServer:`Connect to a WAP Server`,controlsReferenceTitle:`Controls`,controlsReferenceBody:`Up and Down move focus between links. Select activates the focused link. Back returns through card history.`,applicationShortcutsTitle:`Application shortcuts`,commandUnavailable:`Unavailable`,troubleshootingTitle:`Troubleshooting`,troubleshootingBody:`No network available? Switch Mode to Local to keep browsing bundled examples without a WAP gateway.`},library:{eyebrow:`Browse`,title:`Library`,description:`Open bundled WML examples and manage safe, reusable favorites.`,close:`Close Library`,actions:`Favorite actions`,addFavorite:`Add Current Favorite`,importFavorites:`Import Favorites…`,exportFavorites:`Export Favorites…`,examples:`Bundled Examples`,examplesDescription:`These decks run locally and do not require a gateway.`,favorites:`Favorites`,noFavorites:`No favorites yet.`,favoriteCount:e=>`${e} favorite${e===1?``:`s`}.`,open:`Open`,remove:`Remove`,services:`Services`,servicesUnavailable:`No public service has completed publication and owner-availability review. Services remain disabled until that evidence is available.`,noPublishedServices:`No published services available`},preferences:{eyebrow:`Application`,title:`Preferences`,description:`Host presentation and launch choices. Protocol behavior is unchanged.`,close:`Close Preferences`,basic:`Basic`,defaultMode:`Default run mode`,startBehavior:`Launch behavior`,startHome:`Open Home`,startSafeSession:`Offer safe session restore`,displayScale:`Handset display scale`,accessibility:`Accessibility`,highContrast:`Use high contrast host chrome`,reducedMotion:`Reduce host motion`,safety:`Safety`,safeRestore:`Allow safe session restore`,safeRestoreDetail:`Only sanitized GET locations or bundled examples may be restored.`,developer:`Developer`,developerMode:`Enable developer mode on a future launch`,retention:`Timeline retention`,noProtocolChanges:`These choices do not change engine semantics, transport routing, or compatibility profiles.`,save:`Save Preferences`,resetPreferences:`Reset Preferences`,resetAll:`Reset All Application Data…`,resetAllConfirmation:`Reset preferences, favorites, onboarding, window state, and safe session data?`,confirmResetAll:`Confirm Reset All`,cancel:`Cancel`},recovery:{title:`Recover your safe session`,crashLocal:`Waves closed unexpectedly. Restoring the last bundled example locally.`,crashNetwork:`Waves closed unexpectedly. Restore the last sanitized GET location? This will make a network request.`,launchLocal:`Restoring the saved bundled example locally.`,launchNetwork:`Restore the saved sanitized GET location? This will make a network request.`,restore:`Restore GET`,dismiss:`Not Now`,restored:`Safe session restored.`,dismissed:`Safe session recovery dismissed.`,failed:`Safe session recovery failed; the current deck remains available.`,stateReset:`Saved application state was unavailable. Waves started with safe defaults.`,futureState:`Saved application state is from a newer Waves version. It remains untouched until reset.`},sampleDeck:{intro:n.appTagline,next:`Go to next card`,external:`External link`,nextCard:`You are on the next card.`,home:`Go home`},inspector:{tab:`Inspector`,title:`Engine Inspector`,description:`Bounded, local, read-only engine events and snapshots.`,start:`Start Inspector`,stop:`Stop`,hostPolicy:`Host policy`,disabledByDefault:`Disabled by default`,session:`Session`,off:`Off`,defaultDisabledDetail:`Read-only and disabled by default. Starting requires the local host policy at launch.`,captureControls:`Inspector capture controls`,eventGroup:`Event group`,filter:`Filter retained events`,filterPlaceholder:`Sequence, kind, card, or value`,refreshSnapshot:`Refresh Snapshot`,exportCapture:`Export Capture`,inspectorOff:`Inspector off.`,accounting:`Inspector capacity and gap accounting`,matching:`matching`,producerGaps:`producer gaps`,frontendDrops:`frontend drops`,eventStream:`Event stream`,eventDescription:`Ordered only by the engine sequence cursor; newest bounded rows remain visible.`,noEvents:`No retained events.`,noMatchingEvents:`No retained events match the current filter.`,engineDebugEvents:`Engine debug events`,boundedSnapshot:`Bounded snapshot`,noSnapshot:`No snapshot captured`},navigation:{lifecycle:`Navigation lifecycle`,recoveryActions:`Navigation recovery actions`,retry:`Retry`,changeRoute:`Change route`,details:`Details`,returnToDeck:`Return`,failed:`Navigation failed`,correlation:e=>`Request ${e}`,phase:{preparing:`Preparing request`,connecting:`Connecting`,gateway:`Gateway exchange`,decode:`Decoding response`,deck:`Loading deck`,card:`Preparing card`},failureTitle:(e,t)=>`${e} · ${t}`,returnedToDeck:`Returned to the last committed deck.`,chooseAnotherRoute:`Choose another address or route, then press Go.`},statusPrefix:{error:`Error:`,fetchFailed:`Fetch failed:`,deckParseFailed:`Deck parse failed:`,scriptExecutionFailed:`Script error (`,loading:`Loading `,followingExternalIntent:`Following external intent:`,checkingGateway:`Checking WAP gateway`,ready:`Ready`,fetchedAndLoaded:`Fetched and loaded`},errors:{urlRequired:`URL is required`,unknownTransportFailure:`unknown transport failure`,uncertainPostOutcome:`The form may already have been submitted. Retrying may submit it again.`,missingWmlPayload:`Fetch succeeded but returned no WML payload.`,deckAccessDenied:`Deck access denied for referring URI`,invalidDeck:`The requested page could not be opened.`,runtimeTaskFailed:`The requested page action could not be completed.`,runtimeContextReset:`Browser memory was exhausted. The page context was reset.`,viewportColsRange:(e,t)=>`viewport cols must be an integer from ${e} through ${t}`,timelineRequiresEvent:`Timeline export requires at least one event.`,timelineRequiresChronology:`Timeline export must contain both action and state chronology.`},status:{starting:`Starting ${n.appTagline}...`,ready:`Ready.`,readyNetwork:e=>`Ready. WAP gateway responded at ${e}.`,bootShellReady:`Shell ready.`,bootEngineReady:`Engine ready.`,bootDeckReady:`Deck ready.`,localModeEnabled:`Local mode enabled. Network fetches are disabled.`,networkModeEnabled:e=>e?`Checking WAP gateway at ${e}...`:`Network mode ready. Enter or choose an address.`,loadedLocalDeck:e=>`Loaded local example: ${e}`,localExternalIntentCaptured:e=>`Local mode captured external intent: ${e} (not fetched).`,health:e=>`Health: ${e}`,rawWmlLoaded:`Raw WML loaded and rendered (debug mode).`,renderedCurrentCard:`Rendered current card.`,navigateBackEngine:`navigateBack invoked (engine history).`,navigateBackBrowser:`Opened the previous page.`,navigateBackNone:`No back history available.`,snapshotRefreshed:`Snapshot refreshed.`,clearedExternalIntent:`Cleared external navigation intent.`,noTimelineToExport:`No timeline events to export yet.`,timelineExportCancelled:`Timeline export cancelled.`,exportedTimeline:`Exported timeline JSON.`,clearedTimeline:`Cleared event timeline.`,developerToolsOpened:`Developer tools opened.`,developerToolsHidden:`Developer tools hidden.`,developerToolsWindowFailed:e=>`Developer tools window could not open. ${e}`,developerToolsSessionEnded:`This Developer Tools session ended. Open Developer Tools again from the browser tab.`,developerToolsInspectorStateFailed:`Inspector state could not be sent to the detached window.`,keyboard:e=>`Keyboard: ${e}`,privateInputEdit:`Editing private input.`,keyboardBackEngine:`Keyboard: back (engine history)`,keyboardBackBrowser:`Keyboard: back (browser history)`,keyboardBackNone:`Keyboard: no back history`,handledKey:e=>`Handled key: ${e}`,loading:e=>`Loading ${e}...`,followingExternalIntent:e=>`Following external intent: ${e}`,loadingPreviousPage:e=>`Loading previous page: ${e}`,navigationStopped:`Navigation stopped.`,fetchFailed:e=>`Fetch failed: ${e}`,deckParseFailed:e=>`Deck parse failed: ${e}`,scriptExecutionFailed:(e,t)=>`Script error (${e}): ${t}`,fetchedAndLoadedDeck:e=>`Fetched and loaded deck from ${e}`,networkUnavailableToast:`Could not reach the WAP server or gateway. Check that Kannel is running and the address is reachable.`,networkUnavailable:`Could not reach the WAP server or gateway. Network mode remains available.`,gatewayCheckFailed:(e,t)=>`Error: WAP gateway not verified at ${e}. ${t}`,error:e=>`Error: ${e}`,scriptDialogAlert:e=>`Script alert("${e}") shown.`,scriptDialogConfirm:e=>`Script confirm("${e}") - Waves answered: Cancel (deterministic default).`,scriptDialogPrompt:(e,t)=>`Script prompt("${e}") - Waves answered: "${t}" (deterministic default).`}},i=[`access_token`,`apikey`,`api_key`,`auth`,`key`,`password`,`passwd`,`pin`,`secret`,`session`,`sessionid`,`token`],a={urlLength:2048,requestIdLength:128},o=`[redacted]`,s=`[invalid-url]`,c=new Set(i.map(e=>e.replace(/[_-]/g,``).toLowerCase())),l=Math.max(...Array.from(c,e=>e.length));r.status.rawWmlLoaded;var u=(e,t)=>e.length<=t?e:`${e.slice(0,Math.max(0,t-1))}…`,d=e=>{let t=e.replace(/([a-z0-9])([A-Z])/g,`$1_$2`).split(/[_-]/),n=``;for(let e of t.reverse()){if(n=e.toLowerCase()+n,n.length>l)break;if(c.has(n))return!0}return!1},f=e=>{let t=e.trim();if(d(t))return!0;let n=Array.from(t.matchAll(/\[([^\]]+)\]/g),e=>e[1]);if(n.length>0)return d(n.at(-1)??``);let r=t.split(`.`);return r.length>1&&d(r.at(-1)??``)},p=e=>{if(e===void 0)return;let t=e.trim();if(!t)return``;try{let e=/^[A-Za-z][A-Za-z\d+.-]*:/.test(t),n=new URL(t,`http://waves.invalid`);n.username=``,n.password=``,n.hash=``;let r=new URLSearchParams;for(let[e,t]of n.searchParams)r.append(e,f(e)?o:t);return n.search=r.toString(),u(e?n.toString():`${n.pathname}${n.search}`,a.urlLength)}catch{return s}},m=t({wavenavCatchEngineTrap:()=>h});function h(e){try{return e(),!1}catch{return!0}}var g=class{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,y.unregister(this),e}free(){let e=this.__destroy_into_raw();F.__wbg_wmlengine_free(e,0)}activeCardId(){let e,t;try{let i=F.wmlengine_activeCardId(this.__wbg_ptr);var n=i[0],r=i[1];if(i[3])throw n=0,r=0,A(i[2]);return e=n,t=r,w(n,r)}finally{F.__wbindgen_free(e,t,1)}}activeCardLanguage(){let e=F.wmlengine_activeCardLanguage(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}advanceTimeMs(e){let t=F.wmlengine_advanceTimeMs(this.__wbg_ptr,e);if(t[1])throw A(t[0])}baseUrl(){let e,t;try{let n=F.wmlengine_baseUrl(this.__wbg_ptr);return e=n[0],t=n[1],w(n[0],n[1])}finally{F.__wbindgen_free(e,t,1)}}beginFocusedInputEdit(){let e=F.wmlengine_beginFocusedInputEdit(this.__wbg_ptr);if(e[2])throw A(e[1]);return e[0]!==0}beginFocusedSelectEdit(){let e=F.wmlengine_beginFocusedSelectEdit(this.__wbg_ptr);if(e[2])throw A(e[1]);return e[0]!==0}browserContextEpoch(){return F.wmlengine_browserContextEpoch(this.__wbg_ptr)>>>0}cancelFocusedInputEdit(){return F.wmlengine_cancelFocusedInputEdit(this.__wbg_ptr)!==0}cancelFocusedSelectEdit(){return F.wmlengine_cancelFocusedSelectEdit(this.__wbg_ptr)!==0}clearExternalNavigationIntent(){F.wmlengine_clearExternalNavigationIntent(this.__wbg_ptr)}clearScriptEntryPoints(){F.wmlengine_clearScriptEntryPoints(this.__wbg_ptr)}clearScriptUnits(){F.wmlengine_clearScriptUnits(this.__wbg_ptr)}clearTraceEntries(){F.wmlengine_clearTraceEntries(this.__wbg_ptr)}commitFocusedInputEdit(){let e=F.wmlengine_commitFocusedInputEdit(this.__wbg_ptr);if(e[2])throw A(e[1]);return e[0]!==0}commitFocusedSelectEdit(){let e=F.wmlengine_commitFocusedSelectEdit(this.__wbg_ptr);if(e[2])throw A(e[1]);return e[0]!==0}contentType(){let e,t;try{let n=F.wmlengine_contentType(this.__wbg_ptr);return e=n[0],t=n[1],w(n[0],n[1])}finally{F.__wbindgen_free(e,t,1)}}deckLanguage(){let e=F.wmlengine_deckLanguage(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}executeScriptRefCall(e,t,n){let r,i,a,o;try{r=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),i=P,a=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),o=P}catch(e){throw a&&F.__wbindgen_free(a,o*1,1),r&&F.__wbindgen_free(r,i*1,1),e}let s=F.wmlengine_executeScriptRefCall(this.__wbg_ptr,r,i,a,o,n);if(s[2])throw A(s[1]);return A(s[0])}executeScriptRefFunction(e,t){let n,r,i,a;try{n=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),r=P,i=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),a=P}catch(e){throw i&&F.__wbindgen_free(i,a*1,1),n&&F.__wbindgen_free(n,r*1,1),e}let o=F.wmlengine_executeScriptRefFunction(this.__wbg_ptr,n,r,i,a);if(o[2])throw A(o[1]);return A(o[0])}executeScriptRef(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_executeScriptRef(this.__wbg_ptr,t,n);if(r[2])throw A(r[1]);return A(r[0])}executeScriptUnit(e){let t=re(e,F.__wbindgen_malloc),n=P,r=F.wmlengine_executeScriptUnit(this.__wbg_ptr,t,n);if(r[2])throw A(r[1]);return A(r[0])}externalNavigationIntent(){let e=F.wmlengine_externalNavigationIntent(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}externalNavigationRequestPolicy(){let e=F.wmlengine_externalNavigationRequestPolicy(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}focusedInputEditName(){let e=F.wmlengine_focusedInputEditName(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}focusedInputEditValue(){let e=F.wmlengine_focusedInputEditValue(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}focusedLinkIndex(){return F.wmlengine_focusedLinkIndex(this.__wbg_ptr)>>>0}focusedSelectEditName(){let e=F.wmlengine_focusedSelectEditName(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}focusedSelectEditValue(){let e=F.wmlengine_focusedSelectEditValue(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}getVar(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_getVar(this.__wbg_ptr,t,n),i;return r[0]!==0&&(i=w(r[0],r[1]),F.__wbindgen_free(r[0],r[1]*1,1)),i}handleInput(e){let t=F.wmlengine_handleInput(this.__wbg_ptr,e);if(t[1])throw A(t[0])}handleKey(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_handleKey(this.__wbg_ptr,t,n);if(r[1])throw A(r[0])}historyPushSequence(){return F.wmlengine_historyPushSequence(this.__wbg_ptr)>>>0}invokeScriptRefCall(e,t,n){let r,i,a,o;try{r=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),i=P,a=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),o=P}catch(e){throw a&&F.__wbindgen_free(a,o*1,1),r&&F.__wbindgen_free(r,i*1,1),e}let s=F.wmlengine_invokeScriptRefCall(this.__wbg_ptr,r,i,a,o,n);if(s[2])throw A(s[1]);return A(s[0])}invokeScriptRefFunction(e,t){let n,r,i,a;try{n=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),r=P,i=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),a=P}catch(e){throw i&&F.__wbindgen_free(i,a*1,1),n&&F.__wbindgen_free(n,r*1,1),e}let o=F.wmlengine_invokeScriptRefFunction(this.__wbg_ptr,n,r,i,a);if(o[2])throw A(o[1]);return A(o[0])}invokeScriptRef(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_invokeScriptRef(this.__wbg_ptr,t,n);if(r[2])throw A(r[1]);return A(r[0])}lastBackNavigationHandled(){return F.wmlengine_lastBackNavigationHandled(this.__wbg_ptr)!==0}lastRuntimeFailureCode(){let e=F.wmlengine_lastRuntimeFailureCode(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}lastRuntimeFailureMessage(){let e=F.wmlengine_lastRuntimeFailureMessage(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}lastScriptDialogRequests(){let e=F.wmlengine_lastScriptDialogRequests(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}lastScriptExecutionErrorCategory(){let e=F.wmlengine_lastScriptExecutionErrorCategory(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}lastScriptExecutionErrorClass(){let e=F.wmlengine_lastScriptExecutionErrorClass(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}lastScriptExecutionOk(){let e=F.wmlengine_lastScriptExecutionOk(this.__wbg_ptr);return e===16777215?void 0:e!==0}lastScriptExecutionTrap(){let e=F.wmlengine_lastScriptExecutionTrap(this.__wbg_ptr),t;return e[0]!==0&&(t=w(e[0],e[1]),F.__wbindgen_free(e[0],e[1]*1,1)),t}lastScriptRequiresRefresh(){let e=F.wmlengine_lastScriptRequiresRefresh(this.__wbg_ptr);return e===16777215?void 0:e!==0}lastScriptTimerRequests(){let e=F.wmlengine_lastScriptTimerRequests(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}lastWmlLoadDiagnostics(){let e=F.wmlengine_lastWmlLoadDiagnostics(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}loadDeckContextForNavigation(e,t,n,r,i,a,o){let s,c,l,u,d,f,p,m,h,g,_,v,y,b;try{s=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),c=P,l=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),u=P,d=k(n,F.__wbindgen_malloc,F.__wbindgen_realloc),f=P,p=O(r)?0:k(r,F.__wbindgen_malloc,F.__wbindgen_realloc),m=P,h=O(i)?0:k(i,F.__wbindgen_malloc,F.__wbindgen_realloc),g=P,_=O(a)?0:k(a,F.__wbindgen_malloc,F.__wbindgen_realloc),v=P,y=O(o)?0:k(o,F.__wbindgen_malloc,F.__wbindgen_realloc),b=P}catch(e){throw y&&F.__wbindgen_free(y,b*1,1),_&&F.__wbindgen_free(_,v*1,1),h&&F.__wbindgen_free(h,g*1,1),p&&F.__wbindgen_free(p,m*1,1),d&&F.__wbindgen_free(d,f*1,1),l&&F.__wbindgen_free(l,u*1,1),s&&F.__wbindgen_free(s,c*1,1),e}let x=F.wmlengine_loadDeckContextForNavigation(this.__wbg_ptr,s,c,l,u,d,f,p,m,h,g,_,v,y,b);if(x[1])throw A(x[0])}loadDeckContext(e,t,n,r,i){let a,o,s,c,l,u,d,f,p,m;try{a=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),o=P,s=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),c=P,l=k(n,F.__wbindgen_malloc,F.__wbindgen_realloc),u=P,d=O(r)?0:k(r,F.__wbindgen_malloc,F.__wbindgen_realloc),f=P,p=O(i)?0:k(i,F.__wbindgen_malloc,F.__wbindgen_realloc),m=P}catch(e){throw p&&F.__wbindgen_free(p,m*1,1),d&&F.__wbindgen_free(d,f*1,1),l&&F.__wbindgen_free(l,u*1,1),s&&F.__wbindgen_free(s,c*1,1),a&&F.__wbindgen_free(a,o*1,1),e}let h=F.wmlengine_loadDeckContext(this.__wbg_ptr,a,o,s,c,l,u,d,f,p,m);if(h[1])throw A(h[0])}loadDeck(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_loadDeck(this.__wbg_ptr,t,n);if(r[1])throw A(r[0])}moveFocusedSelectEdit(e){return F.wmlengine_moveFocusedSelectEdit(this.__wbg_ptr,e)!==0}navigateBackToCard(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_navigateBackToCard(this.__wbg_ptr,t,n);if(r[2])throw A(r[1]);return r[0]!==0}navigateBack(){return F.wmlengine_navigateBack(this.__wbg_ptr)!==0}navigateToCard(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P,r=F.wmlengine_navigateToCard(this.__wbg_ptr,t,n);if(r[1])throw A(r[0])}nextTimerWakeupMs(){let e=F.wmlengine_nextTimerWakeupMs(this.__wbg_ptr);return e===2**53-1?void 0:e}registerScriptEntryPoint(e,t,n){let r=+n,i,a,o,s;try{i=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),a=P,o=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),s=P}catch(e){throw o&&F.__wbindgen_free(o,s*1,1),i&&F.__wbindgen_free(i,a*1,1),e}F.wmlengine_registerScriptEntryPoint(this.__wbg_ptr,i,a,o,s,r)}registerScriptUnit(e,t){let n,r,i,a;try{n=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),r=P,i=re(t,F.__wbindgen_malloc),a=P}catch(e){throw i&&F.__wbindgen_free(i,a*1,1),n&&F.__wbindgen_free(n,r*1,1),e}F.wmlengine_registerScriptUnit(this.__wbg_ptr,n,r,i,a)}renderFrame(){let e=F.wmlengine_renderFrame(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}render(){let e=F.wmlengine_render(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}setFocusedInputEditDraft(e){let t=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),n=P;return F.wmlengine_setFocusedInputEditDraft(this.__wbg_ptr,t,n)!==0}setVar(e,t){let n,r,i,a;try{n=k(e,F.__wbindgen_malloc,F.__wbindgen_realloc),r=P,i=k(t,F.__wbindgen_malloc,F.__wbindgen_realloc),a=P}catch(e){throw i&&F.__wbindgen_free(i,a*1,1),n&&F.__wbindgen_free(n,r*1,1),e}return F.wmlengine_setVar(this.__wbg_ptr,n,r,i,a)!==0}setViewportCols(e){let t=F.wmlengine_setViewportCols(this.__wbg_ptr,e);if(t[1])throw A(t[0])}traceEntries(){let e=F.wmlengine_traceEntries(this.__wbg_ptr);if(e[2])throw A(e[1]);return A(e[0])}constructor(){let e=F.wmlengine_wasm_new();return this.__wbg_ptr=e,y.register(this,this.__wbg_ptr,this),this}};Symbol.dispose&&(g.prototype[Symbol.dispose]=g.prototype.free);function _(){return{__proto__:null,"./wavenav_engine_bg.js":{__proto__:null,__wbg_Error_208446807d0d1e30:function(e,t){return Error(w(e,t))},__wbg_String_8564e559799eccda:function(e,t){let n=k(String(t),F.__wbindgen_malloc,F.__wbindgen_realloc),r=P;C().setInt32((e>>>0)+4,r,!0),C().setInt32((e>>>0)+0,n,!0)},__wbg___wbindgen_bigint_get_as_i64_11da4b52cd0aedef:function(e,t){let n=t,r=typeof n==`bigint`?n:void 0;C().setBigInt64((e>>>0)+8,O(r)?BigInt(0):r,!0),C().setInt32((e>>>0)+0,!O(r),!0)},__wbg___wbindgen_boolean_get_4f1baf9a00be3c74:function(e){let t=e,n=typeof t==`boolean`?t:void 0;return O(n)?16777215:+!!n},__wbg___wbindgen_debug_string_f249a2a76caa9a55:function(e,t){let n=k(ee(t),F.__wbindgen_malloc,F.__wbindgen_realloc),r=P;C().setInt32((e>>>0)+4,r,!0),C().setInt32((e>>>0)+0,n,!0)},__wbg___wbindgen_in_3f58a9d3b3a7eed2:function(e,t){return e in t},__wbg___wbindgen_is_bigint_5fa10641e039d3ef:function(e){return typeof e==`bigint`},__wbg___wbindgen_is_function_741ff2bb612836f5:function(e){return typeof e==`function`},__wbg___wbindgen_is_object_8b968c3ab8e96595:function(e){let t=e;return typeof t==`object`&&!!t},__wbg___wbindgen_jsval_eq_38d7bfbe4cc84039:function(e,t){return e===t},__wbg___wbindgen_jsval_loose_eq_b2f214e2e4b30e36:function(e,t){return e==t},__wbg___wbindgen_number_get_934b640d0889af78:function(e,t){let n=t,r=typeof n==`number`?n:void 0;C().setFloat64((e>>>0)+8,O(r)?0:r,!0),C().setInt32((e>>>0)+0,!O(r),!0)},__wbg___wbindgen_string_get_7ce8eee7fd327545:function(e,t){let n=t,r=typeof n==`string`?n:void 0;var i=O(r)?0:k(r,F.__wbindgen_malloc,F.__wbindgen_realloc),a=P;C().setInt32((e>>>0)+4,a,!0),C().setInt32((e>>>0)+0,i,!0)},__wbg___wbindgen_throw_4c88d8bf264fd984:function(e,t){throw Error(w(e,t))},__wbg__wbg_cb_unref_09736879a3f67559:function(e){e._wbg_cb_unref()},__wbg_call_40b008ba32f73991:function(){return D(function(e,t){return e.call(t)},arguments)},__wbg_done_57e08d0be6e30c02:function(e){return e.done},__wbg_entries_7bb1459bd9b5c2b9:function(e){return Object.entries(e)},__wbg_get_635eea311fa1a291:function(){return D(function(e,t){return Reflect.get(e,t)},arguments)},__wbg_get_d7176cfb76d71114:function(e,t){return e[t>>>0]},__wbg_get_unchecked_e6325ad374eff861:function(e,t){return e[t>>>0]},__wbg_instanceof_ArrayBuffer_12cdaa4161423e6b:function(e){let t;try{t=e instanceof ArrayBuffer}catch{t=!1}return t},__wbg_instanceof_Map_0b4fc8b62e73f163:function(e){let t;try{t=e instanceof Map}catch{t=!1}return t},__wbg_instanceof_Uint8Array_d7aeb0dcb3108fea:function(e){let t;try{t=e instanceof Uint8Array}catch{t=!1}return t},__wbg_isArray_bcf1376d0d732d08:function(e){return Array.isArray(e)},__wbg_isSafeInteger_1a35ba4d31e71d38:function(e){return Number.isSafeInteger(e)},__wbg_iterator_e4c5e8f68ada7b58:function(){return Symbol.iterator},__wbg_length_186163212ffe79c3:function(e){return e.length},__wbg_length_b03a0fabb109b1e9:function(e){return e.length},__wbg_new_13de428334042d26:function(e){return new Uint8Array(e)},__wbg_new_37eb45aaf5eeb820:function(){return[]},__wbg_new_cd4348290afae586:function(){return{}},__wbg_next_178c1651c11432b3:function(e){return e.next},__wbg_next_af5ac6a08bb0a717:function(){return D(function(e){return e.next()},arguments)},__wbg_prototypesetcall_13162965d1fe7aa3:function(e,t,n){Uint8Array.prototype.set.call(te(e,t),n)},__wbg_set_d2d33b52458e984a:function(e,t,n){e[t>>>0]=n},__wbg_set_e4b9a833d288759a:function(e,t,n){e[t]=n},__wbg_value_e0f328965e184931:function(e){return e.value},__wbindgen_generic_0000000000000001:function(e,t){return ne(e,t,v)},__wbindgen_generic_0000000000000002:function(e){return e},__wbindgen_generic_0000000000000003:function(e){return e},__wbindgen_generic_0000000000000004:function(e,t){return w(e,t)},__wbindgen_generic_0000000000000005:function(e){return BigInt.asUintN(64,e)},__wbindgen_init_externref_table:function(){let e=F.__wbindgen_externrefs;e.set(0,void 0),e.set(1024,void 0),e.set(1025,null),e.set(1026,!0),e.set(1027,!1)}},"./snippets/wavenav_engine-d922c8e1bc417ffc/inline0.js":m}}function v(e,t){F.wasm_bindgen_8478443f58976af9___convert__closures_____invoke_______true_(e,t)}var y=typeof FinalizationRegistry>`u`?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>F.__wbg_wmlengine_free(e,1));function b(e){let t=F.__externref_table_alloc();return F.__wbindgen_externrefs.set(t,e),t}var x=typeof FinalizationRegistry>`u`?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>F.__wbindgen_destroy_closure(e.a,e.b));function ee(e){switch(typeof e){case`number`:case`boolean`:case`undefined`:return`${e}`;case`string`:return JSON.stringify(e);case`bigint`:return`${e}n`;case`symbol`:return e.description===void 0?`Symbol`:`Symbol(${e.description})`;case`function`:return typeof e.name==`string`&&e.name!==``?`Function(${e.name})`:`Function`;case`object`:{if(e===null)return`null`;if(Array.isArray(e))return`[`+Array.from(e,ee).join(`, `)+`]`;if(e instanceof Error)return`${e.name}: ${e.message}\n${e.stack}`;let t=toString.call(e),n=/\[object ([^\]]+)\]/.exec(t)?.[1];if(n===void 0)return t;if(n===`Object`)try{return`Object(`+JSON.stringify(e)+`)`}catch{return`Object`}return n}}}function te(e,t){return e>>>=0,E().subarray(e/1,e/1+t)}var S=null;function C(){return(S===null||S.buffer.detached===!0||S.buffer.detached===void 0&&S.buffer!==F.memory.buffer)&&(S=new DataView(F.memory.buffer)),S}function w(e,t){return e>>>=0,M(E().subarray(e,e+t))}var T=null;function E(){return(T===null||T.byteLength===0)&&(T=new Uint8Array(F.memory.buffer)),T}function D(e,t){try{return e.apply(this,t)}catch(e){let t=b(e);F.__wbindgen_exn_store(t)}}function O(e){return e==null}function ne(e,t,n){let r={a:e,b:t,cnt:1},i=(...e)=>{r.cnt++;let t=r.a;r.a=0;try{return n(t,r.b,...e)}finally{r.a=t,i._wbg_cb_unref()}};return i._wbg_cb_unref=()=>{--r.cnt===0&&(F.__wbindgen_destroy_closure(r.a,r.b),r.a=0,x.unregister(r))},x.register(i,r,r),i}function re(e,t){let n=t(e.length*1,1)>>>0;return E().set(e,n/1),P=e.length,n}function k(e,t,n){if(n===void 0){let n=N.encode(e),r=t(n.length,1)>>>0;return E().subarray(r,r+n.length).set(n),P=n.length,r}let r=e.length,i=t(r,1)>>>0,a=E(),o=0;for(;o<r;o++){let t=e.charCodeAt(o);if(t>127)break;a[i+o]=t}if(o!==r){o!==0&&(e=e.slice(o)),i=n(i,r,r=o+e.length*3,1)>>>0;let t=E().subarray(i+o,i+r),a=N.encodeInto(e,t);o+=a.written,i=n(i,r,o,1)>>>0}return P=o,i}function A(e){let t=F.__wbindgen_externrefs.get(e);return F.__externref_table_dealloc(e),t}var j=new TextDecoder(`utf-8`,{ignoreBOM:!0});j.decode();var ie=2146435072,ae=0;function M(e){return ae+=e.length,ae>=ie&&(j=new TextDecoder(`utf-8`,{ignoreBOM:!0}),j.decode(),ae=e.length),j.decode(e)}var N=new TextEncoder;`encodeInto`in N||(N.encodeInto=function(e,t){let n=N.encode(e);return t.set(n),{read:e.length,written:n.length}});var P=0,F;function oe(e,t){return F=e.exports,S=null,T=null,F.__wbindgen_start(),F}async function se(e,t){if(typeof Response==`function`&&e instanceof Response){if(!e.ok)throw Error(`failed to fetch Wasm: ${e.status} ${e.statusText} fetching '${e.url}'`);if(typeof WebAssembly.instantiateStreaming==`function`)try{return await WebAssembly.instantiateStreaming(e,t)}catch(t){if(n(e.type)&&e.headers.get(`Content-Type`)!==`application/wasm`)console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n",t);else throw t}let r=await e.arrayBuffer();return await WebAssembly.instantiate(r,t)}{let n=await WebAssembly.instantiate(e,t);return n instanceof WebAssembly.Instance?{instance:n,module:e}:n}function n(e){switch(e){case`basic`:case`cors`:case`default`:return!0}return!1}}var I;async function ce(e){return F===void 0?(I===void 0&&(I=L(e),I.catch(()=>{I=void 0})),I):F}async function L(e){e!==void 0&&(Object.getPrototypeOf(e)===Object.prototype?{module_or_path:e}=e:console.warn(`using deprecated parameters for the initialization function; pass a single object instead`)),e===void 0&&(e=new URL(new URL(`wavenav_engine_bg-C2A5BMia.wasm`,import.meta.url).href,``+import.meta.url));let t=_();(typeof e==`string`||typeof Request==`function`&&e instanceof Request||typeof URL==`function`&&e instanceof URL)&&(e=fetch(e));let{instance:n,module:r}=await se(await e,t);return oe(n,r)}var R=`01 59
05 6a 04 00 00 fd 00 2d 03 42 34 00 00 04 01 7c
00 04 04
00 03 61 62 73
01 03 6d 69 6e
02 03 6d 61 78
03 04 6d 61 69 6e
01 00 04 e0 68 00 3a
02 00 06 e0 e1 0a 01 00 3a
02 00 07 e0 e1 0b 02 00 00 3a
00 00 14 50 51 68 00 20 54 20 52 53 69 00 20 54 20 53 52 6a 00 20 3a
`,z=`01 0F 00 6A 00 01 01 00 04 6D 61 69 6E 00 00 01 3B
`,le=`01 2c 02 6a 02 00 00 00 2a 04 02 31 32 00 02 01 00 04 6d 61 69 6e 00 00 04 14 15 61 3a 02 01 0e e0 e1 21 42 e2 16 2d c4 51 50 20 3a 18 3a
`,ue=`01 0f 00 6a 00 01 01 00 04 6d 61 69 6e 00 00 01 37
`,B=16,V=8,H=`http://local.test/deck.wml`,U=`text/vnd.wap.wml`,de=(e,t,n,r)=>{let i=e.getBoundingClientRect();if(!Number.isFinite(n)||!Number.isFinite(r)||i.width<=0||i.height<=0)return null;let a=n-i.left,o=r-i.top;if(a<0||o<0||a>=i.width||o>=i.height)return null;let s=a*e.width/i.width,c=o*e.height/i.height;return{type:`click`,frameId:t.frameId,x:Math.floor(s/V),y:Math.floor(c/B)}},fe=(e,t)=>!Number.isFinite(t)||t===0?null:{type:`scroll`,frameId:e.frameId,deltaRows:t>0?1:-1};async function pe(e,t){await ce();let n=new g,r=n;r.setViewportCols(20),W(r),r.loadDeckContext(t,H,U);function i(){let t=e.getContext(`2d`);if(!t)return;t.clearRect(0,0,e.width,e.height),t.font=`14px "IBM Plex Mono", monospace`,t.textBaseline=`top`;let n=r.renderFrame();for(let r of n.rows){let n=r.index*B;for(let i of r.segments){let r=i.x*V;i.type===`text`?(t.fillStyle=`#171914`,t.fillText(i.text,r,n)):(i.focused&&(t.fillStyle=`#d8dcef`,t.fillRect(0,n-1,e.width,18)),t.fillStyle=i.focused?`#171914`:`#1538a1`,t.fillText(i.text,r,n))}}}return i(),{loadDeck(e){r.loadDeckContext(e,H,U),W(r),i()},pressKey(e){r.handleKey(e),i()},advanceTimeMs(e){r.advanceTimeMs(e),i()},navigateBack(){let e=r.navigateBack();return i(),e},snapshot(){let e=r;return{activeCardId:r.activeCardId(),focusedLinkIndex:r.focusedLinkIndex(),baseUrl:r.baseUrl(),contentType:r.contentType(),nextTimerWakeupMs:r.nextTimerWakeupMs(),nextCardVar:r.getVar(`nextCard`),externalNavigationIntent:r.externalNavigationIntent(),externalNavigationRequestPolicy:e.externalNavigationRequestPolicy?.()??void 0,lastRuntimeFailureCode:e.lastRuntimeFailureCode?.()??void 0,lastRuntimeFailureMessage:e.lastRuntimeFailureMessage?.()??void 0,lastScriptDialogRequests:r.lastScriptDialogRequests(),lastScriptExecutionOk:r.lastScriptExecutionOk(),lastScriptExecutionTrap:r.lastScriptExecutionTrap(),lastScriptExecutionErrorClass:e.lastScriptExecutionErrorClass?.()??void 0,lastScriptExecutionErrorCategory:e.lastScriptExecutionErrorCategory?.()??void 0,lastScriptRequiresRefresh:r.lastScriptRequiresRefresh()}},renderFrame(){return r.renderFrame()},handleInput(e){r.handleInput(e),i()},clearExternalNavigationIntent(){r.clearExternalNavigationIntent()},getVar(e){return r.getVar(e)},setVar(e,t){return r.setVar(e,t)},executeScriptUnit(e){return r.executeScriptUnit(e)},registerScriptUnit(e,t){r.registerScriptUnit(e,t)},clearScriptUnits(){r.clearScriptUnits()},registerScriptEntryPoint(e,t,n){r.registerScriptEntryPoint(e,t,n)},clearScriptEntryPoints(){r.clearScriptEntryPoints()},invokeScriptRef(e){let t=r.invokeScriptRef(e);return(t.requiresRefresh||t.navigationIntent.type!==`none`)&&i(),t},invokeScriptRefFunction(e,t){let n=r.invokeScriptRefFunction(e,t);return(n.requiresRefresh||n.navigationIntent.type!==`none`)&&i(),n},invokeScriptRefCall(e,t,n){let a=r.invokeScriptRefCall(e,t,n);return(a.requiresRefresh||a.navigationIntent.type!==`none`)&&i(),a},executeScriptRef(e){return r.executeScriptRef(e)},executeScriptRefFunction(e,t){return r.executeScriptRefFunction(e,t)},executeScriptRefCall(e,t,n){return r.executeScriptRefCall(e,t,n)},lastScriptExecutionTrap(){return r.lastScriptExecutionTrap()},lastScriptExecutionOk(){return r.lastScriptExecutionOk()},lastScriptExecutionErrorClass(){return r.lastScriptExecutionErrorClass?.()},lastScriptExecutionErrorCategory(){return r.lastScriptExecutionErrorCategory?.()},lastScriptRequiresRefresh(){return r.lastScriptRequiresRefresh()},traceEntries(){return r.traceEntries().map(e=>({...e,detail:e.kind===`ACTION_EXTERNAL`?p(e.detail):e.detail,external_navigation_intent:p(e.external_navigation_intent)}))},clearTraceEntries(){r.clearTraceEntries()},getEngine(){return n}}}function W(e){e.clearScriptUnits(),e.clearScriptEntryPoints(),e.registerScriptUnit(`wap-193-minimal-return-es.wmlsc`,G(z)),e.registerScriptUnit(`wap-193-operator-conversions.wmlsc`,G(le)),e.registerScriptUnit(`wap-193-lang-numeric.wmlsc`,G(R)),e.registerScriptUnit(`wap-193-stack-underflow.wmlsc`,G(ue)),e.registerScriptUnit(`wmlbrowser-demo.wmlsc`,new Uint8Array([3,8,110,101,120,116,67,97,114,100,3,5,35,110,101,120,116,32,2,2,3,5,35,110,101,120,116,32,3,1,0,32,4,0,0,3,8,110,101,120,116,67,97,114,100,32,1,1,0,3,8,110,101,120,116,67,97,114,100,32,11,0,32,2,2,0,3,8,110,101,120,116,67,97,114,100,3,11,98,101,102,111,114,101,82,101,115,101,116,32,2,2,32,10,0,32,4,0,0])),e.registerScriptEntryPoint(`wmlbrowser-demo.wmlsc`,`main`,0),e.registerScriptEntryPoint(`wmlbrowser-demo.wmlsc`,`back`,31),e.registerScriptEntryPoint(`wmlbrowser-demo.wmlsc`,`readNext`,35),e.registerScriptEntryPoint(`wmlbrowser-demo.wmlsc`,`readCurrentCard`,49),e.registerScriptEntryPoint(`wmlbrowser-demo.wmlsc`,`newContextPrev`,66),e.registerScriptUnit(`timer-dialog.wmlsc`,new Uint8Array([3,13,84,105,109,101,114,32,101,120,112,105,114,101,100,32,5,1,0])),e.registerScriptEntryPoint(`timer-dialog.wmlsc`,`showExpiryAlert`,0),e.registerScriptUnit(`wavescript-fixtures.wmlsc`,new Uint8Array([3,8,110,101,120,116,67,97,114,100,3,7,117,112,100,97,116,101,100,32,2,2,0,3,5,35,110,101,120,116,32,3,1,3,0,32,3,1,0,3,20,110,101,120,116,46,119,109,108,63,102,114,111,109,61,115,99,114,105,112,116,32,3,1,0,3,5,35,110,101,120,116,32,3,1,32,4,0,0,32,4,0,3,5,35,110,101,120,116,32,3,1,0])),e.registerScriptEntryPoint(`wavescript-fixtures.wmlsc`,`refreshOnly`,0),e.registerScriptEntryPoint(`wavescript-fixtures.wmlsc`,`goCancel`,23),e.registerScriptEntryPoint(`wavescript-fixtures.wmlsc`,`externalGo`,39),e.registerScriptEntryPoint(`wavescript-fixtures.wmlsc`,`goThenPrev`,65),e.registerScriptEntryPoint(`wavescript-fixtures.wmlsc`,`prevThenGo`,79)}function G(e){return new Uint8Array(e.trim().split(/\s+/u).map(e=>Number.parseInt(e,16)))}var me=[{key:`acceptErrorRollback`,label:`Accept Error Rollback`,description:`Demonstrates deterministic rollback when accept-task navigation targets are invalid.`,goal:`Verify failed accept go action does not partially mutate runtime state.`,workItems:[`R0-02`],specItems:[`WML-18`,`WML-R-017`],testingAc:[`Enter "To broken accept" then Enter again.`,`Confirm action fails and activeCardId remains accept-broken.`,`Press Back and confirm activeCardId returns to home.`],flows:[{id:`failed-accept-go-rolls-back`,title:`Failed accept go action does not partially mutate runtime state`,target:`host-sample`,workItems:[`R0-02`],specItems:[`WML-18`,`WML-R-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-broken`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-broken`,focusedLinkIndex:0},statusIncludes:`The requested page action could not be completed.`}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>Rollback demo. <a href="#accept-broken">To broken accept</a></p>
  </card>

  <card id="accept-broken">
    <do type="accept"><go href="#missing"/></do>
    <p>Accept action should fail and keep this card active.</p>
  </card>
</wml>
`},{key:`acceptNoopOrdering`,label:`Accept Noop Ordering`,description:`Exercises accept-task ordering with an inactive noop binding alongside go/prev/refresh flows.`,goal:`Verify noop remains inactive without mutating navigation/history while other accept actions retain expected behavior.`,workItems:[`R0-02`],specItems:[`WML-18`,`WML-R-012`,`WML-R-015`,`WML-R-017`],testingAc:[`Enter "Accept go" then Enter again; activeCardId should become target.`,`Return home, enter "Accept prev" then Enter again; activeCardId should become home.`,`Enter "Accept refresh" then Enter; activeCardId should stay accept-refresh.`,`Enter "Accept noop" then Enter; activeCardId should stay accept-noop, history depth should not change, and no task action should activate.`],flows:[{id:`accept-noop-preserves-navigation-state`,title:`Accept noop leaves the active card and history deterministic`,target:`host-sample`,workItems:[`R0-02`],specItems:[`WML-18`,`WML-R-012`,`WML-R-015`,`WML-R-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:3}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-noop`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-noop`,focusedLinkIndex:0},traceKinds:[`KEY`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_BACK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      <a href="#accept-go">Accept go</a>
      <a href="#accept-prev">Accept prev</a>
      <a href="#accept-refresh">Accept refresh</a>
      <a href="#accept-noop">Accept noop</a>
    </p>
  </card>

  <card id="accept-go">
    <do type="accept"><go href="#target"/></do>
    <p>Enter should run accept go.</p>
  </card>

  <card id="accept-prev">
    <do type="accept"><prev/></do>
    <p>Enter should run accept prev.</p>
  </card>

  <card id="accept-refresh">
    <do type="accept"><refresh/></do>
    <p>Enter should run accept refresh.</p>
  </card>

  <card id="accept-noop">
    <do type="accept"><noop/></do>
    <p>Enter should leave the inactive accept noop binding masked.</p>
  </card>

  <card id="target">
    <p>Reached via accept go.</p>
  </card>
</wml>
`},{key:`actionsDoOnevent`,label:`Do + Onevent Actions`,description:`Demonstrates accept softkey action and onenterforward event chaining through runtime action handling.`,goal:`Verify runtime executes card-level action/event href intents without host-side semantics.`,workItems:[`W0-01`],specItems:[`RQ-WMLS-018`],testingAc:[`Load the example and press Enter on the first card; activeCardId should move from home to trigger.`,`Confirm onenterforward on trigger executes immediately and activeCardId becomes final.`,`Confirm externalNavigationIntent remains (none) through the flow.`],flows:[{id:`accept-then-onenterforward-chain`,title:`Accept action then onenterforward chain to the final card`,target:`host-sample`,workItems:[`W0-01`],specItems:[`RQ-WMLS-018`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`final`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <do type="accept">
      <go href="#trigger"/>
    </do>
    <p>Press Enter to run the accept action.</p>
  </card>
  <card id="trigger">
    <onevent type="onenterforward">
      <go href="#final"/>
    </onevent>
    <p>This card should auto-forward to final.</p>
  </card>
  <card id="final">
    <p>Final card reached via onenterforward. <a href="#home">Back home</a></p>
  </card>
</wml>
`},{key:`actionsPrevTaskModel`,label:`Prev Task Model`,description:"Demonstrates deterministic `<prev/>` handling for accept and intrinsic card-entry events.",goal:"Verify task-model `prev` actions are executed consistently in runtime-owned action/event plumbing.",workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`],testingAc:[`Press Enter on "To middle" and then Enter again; activeCardId should return to home (accept prev).`,`From home, Enter "To middle", then Enter "To next".`,`Press Back once; activeCardId should become home because middle runs onenterbackward prev.`],flows:[{id:`accept-and-onenterbackward-prev`,title:`Both accept-prev and onenterbackward-prev navigate deterministically`,target:`host-sample`,workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`mid-accept`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_PREV`,`ACTION_BACK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`mid-back`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_PREV`,`ACTION_BACK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      Prev task demo.
      <a href="#mid-accept">To middle (accept prev)</a>
      <a href="#mid-back">To middle (onenterbackward prev)</a>
    </p>
  </card>

  <card id="mid-accept">
    <do type="accept"><prev/></do>
    <p>No links on this card; Enter should invoke accept prev.</p>
  </card>

  <card id="mid-back">
    <onevent type="onenterbackward"><prev/></onevent>
    <p><a href="#next">To next</a></p>
  </card>

  <card id="next">
    <p>Use host Back to trigger onenterbackward prev in mid-back.</p>
  </card>
</wml>
`},{key:`actionsRefreshRollback`,label:`Refresh + Rollback`,description:"Demonstrates task-model `<refresh/>` execution and rollback behavior when entry-task actions fail.",goal:`Verify refresh does not mutate navigation state and failed onenterforward actions leave invoking card current.`,workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`,`WML-R-017`],testingAc:[`Press Enter on "To refresh card", then Enter again; activeCardId should stay refresh-card.`,`Press Back; activeCardId should return to home.`,`Press Down then Enter on "Broken forward entry"; load should fail and activeCardId should remain home.`],flows:[{id:`refresh-stays-and-failed-entry-rolls-back`,title:`Refresh stays on the current card and a failed entry task rolls back`,target:`host-sample`,workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`,`WML-R-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-card`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-card`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_REFRESH`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1},statusIncludes:`The requested page action could not be completed.`}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      Refresh + rollback demo.
      <a href="#refresh-card">To refresh card</a>
      <a href="#broken-forward">Broken forward entry</a>
    </p>
  </card>

  <card id="refresh-card">
    <do type="accept"><refresh/></do>
    <p>Enter invokes refresh and stays on this card.</p>
  </card>

  <card id="broken-forward">
    <onevent type="onenterforward"><go href="#missing"/></onevent>
    <p>This card should never become active because entry action fails.</p>
  </card>
</wml>
`},{key:`actionsTaskOrderRollback`,label:`Task Order + Rollback`,description:`Exercises accept-task ordering for go/prev/refresh and failure rollback when task navigation targets are invalid.`,goal:`Validate deterministic action trace ordering and no partial state mutation on failed task actions.`,workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`,`WML-R-017`],testingAc:[`Enter "Accept go" then Enter again; activeCardId should become target.`,`Back to home, enter "Accept prev" then Enter again; activeCardId should become home.`,`Enter "Accept refresh" then Enter; activeCardId should stay accept-refresh.`,`Enter "Accept broken" then Enter; action should error and activeCardId should remain accept-broken.`],flows:[{id:`accept-go-prev-refresh-and-rollback`,title:`Accept tasks preserve go, prev, refresh, and rollback ordering`,target:`host-sample`,workItems:[`A5-02`],specItems:[`WML-R-012`,`WML-R-015`,`WML-R-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-go`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`target`,focusedLinkIndex:0},traceKinds:[`ACTION_ACCEPT`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`accept-go`,focusedLinkIndex:0}}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-prev`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_ACCEPT`,`ACTION_PREV`,`ACTION_BACK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-refresh`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-refresh`,focusedLinkIndex:0},traceKinds:[`ACTION_ACCEPT`,`ACTION_REFRESH`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:3}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-broken`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`accept-broken`,focusedLinkIndex:0},traceKinds:[`ACTION_ACCEPT`,`ACTION_FRAGMENT`],statusIncludes:`Key error (enter):`}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`,`ACTION_BACK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      <a href="#accept-go">Accept go</a>
      <a href="#accept-prev">Accept prev</a>
      <a href="#accept-refresh">Accept refresh</a>
      <a href="#accept-broken">Accept broken</a>
    </p>
  </card>

  <card id="accept-go">
    <do type="accept"><go href="#target"/></do>
    <p>Enter should run accept go.</p>
  </card>

  <card id="accept-prev">
    <do type="accept"><prev/></do>
    <p>Enter should run accept prev.</p>
  </card>

  <card id="accept-refresh">
    <do type="accept"><refresh/></do>
    <p>Enter should run accept refresh.</p>
  </card>

  <card id="accept-broken">
    <do type="accept"><go href="#missing"/></do>
    <p>Enter should fail and keep this card active.</p>
  </card>

  <card id="target">
    <p>Reached via accept go.</p>
  </card>
</wml>
`},{key:`basic`,label:`Basic Navigation`,description:`Baseline navigation deck with one fragment link and one external link.`,goal:`Verify fragment transitions mutate active card while external links only emit host intent.`,workItems:[`A2-01`,`A2-02`,`F2-03`],specItems:[`WML-R-006`,`WML-R-007`],testingAc:[`Load the example and press Enter on "Go to next card"; activeCardId should become next.`,`Press Enter on "Return home"; activeCardId should become home.`,`Move focus to "External link" and press Enter; activeCardId should remain home.`,`Confirm runtime-state shows externalNavigationIntent as http://example.com/other.wml.`],flows:[{id:`fragment-and-external-intent`,title:`Fragment navigation and external intent stay separate`,target:`host-sample`,workItems:[`A2-01`,`A2-02`,`F2-03`],specItems:[`WML-R-006`,`WML-R-007`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:null}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:`http://example.com/other.wml`},traceKinds:[`ACTION_EXTERNAL`]}}]},{id:`waves-fragment-and-external-intent`,title:`Waves UI drives fragment navigation and captures external intent`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`A2-01`,`A2-02`,`F2-03`],specItems:[`WML-R-006`,`WML-R-007`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null},session:{runMode:`local`,navigationStatus:`loaded`},render:{textIncludes:[`WaveNav Host Harness`,`Go to next card`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Second card loaded.`,`Return home`]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:`http://example.com/other.wml`},traceKinds:[`ACTION_EXTERNAL`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>WaveNav Host Harness</p>
    <p>
      Use ArrowUp / ArrowDown / Enter.<br/>
      <a href="#next">Go to next card</a><br/>
      <a href="http://example.com/other.wml">External link (emits host intent)</a>
    </p>
  </card>
  <card id="next">
    <p>Second card loaded. <a href="#home">Return home</a></p>
  </card>
</wml>
`},{key:`cardEntryForwardBackward`,label:`Card Entry Forward+Backward`,description:`Demonstrates deterministic re-entry behavior when a card defines both onenterforward and onenterbackward handlers.`,goal:`Confirm forward entry and backward re-entry actions trigger at the expected navigation boundaries.`,workItems:[`A2-03`],specItems:[`WML-R-008`],testingAc:[`Press Enter on "Enter transit"; activeCardId should become next because transit runs onenterforward.`,`Press Back once; activeCardId should become rewind because transit runs onenterbackward on re-entry.`,`Confirm runtime trace shows ACTION_BACK and subsequent ACTION_FRAGMENT for rewind.`],flows:[{id:`forward-entry-and-backward-reentry`,title:`Forward entry and backward re-entry dispatch at card boundaries`,target:`host-sample`,workItems:[`A2-03`],specItems:[`WML-R-008`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`rewind`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>Start card. <a href="#transit">Enter transit</a></p>
  </card>
  <card id="transit">
    <onevent type="onenterforward">
      <go href="#next"/>
    </onevent>
    <onevent type="onenterbackward">
      <go href="#rewind"/>
    </onevent>
    <p>Transit card should not remain active after either entry event.</p>
  </card>
  <card id="next">
    <p>Reached from onenterforward.</p>
  </card>
  <card id="rewind">
    <p>Reached from onenterbackward. <a href="#home">Return home</a></p>
  </card>
</wml>
`},{key:`externalNavigationIntent`,label:`External Navigation Intent`,description:`Focused demo of external intent emission for relative and absolute links.`,goal:`Validate URL intent resolution and confirm fragment behavior remains separate.`,workItems:[`A2-02`],specItems:[`WML-R-007`],testingAc:[`Press Enter on "Relative external link" and confirm activeCardId stays home.`,`Confirm externalNavigationIntent resolves to the base directory plus next.wml?from=home.`,`Press Down then Enter on "Absolute external link" and confirm intent is exactly https://example.org/absolute.`,`Press Down then Enter on "Internal fragment link" and confirm activeCardId becomes details.`],flows:[{id:`relative-absolute-and-fragment-links`,title:`Relative and absolute external links emit intent while fragment nav stays separate`,target:`host-sample`,workItems:[`A2-02`],specItems:[`WML-R-007`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:`http://local.test/next.wml?from=home`},traceKinds:[`KEY`,`ACTION_EXTERNAL`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:`https://example.org/absolute`},traceKinds:[`KEY`,`ACTION_EXTERNAL`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`details`,focusedLinkIndex:0,externalNavigationIntent:`https://example.org/absolute`},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>External intent demo</p>
    <p>Enter on first link emits host intent only.</p>
    <p>
      <a href="next.wml?from=home">Relative external link</a>
      <br/>
      <a href="https://example.org/absolute">Absolute external link</a>
      <br/>
      <a href="#details">Internal fragment link</a>
    </p>
  </card>
  <card id="details">
    <p>Fragment navigation still changes active card. <a href="#home">Back home</a></p>
  </card>
</wml>
`},{key:`f201DeterministicClickInput`,label:`Deterministic Click Input`,description:`Exercises frame-bound pointer activation through engine-owned logical hit regions.`,goal:`Verify that a host-provided logical click coordinate activates the same link action as keyboard Enter without host-side WML lookup.`,workItems:[`F2-01`],specItems:[`WBP-08`],testingAc:[`The initial frame exposes one link hit region in engine column/row coordinates.`,`Clicking inside that region navigates to the second card.`,`The host sends only frame identity and logical coordinates to the engine.`],flows:[{id:`frame-bound-click-activates-link`,title:`Engine-owned hit region resolves pointer activation`,target:`host-sample`,workItems:[`F2-01`],specItems:[`WBP-08`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`home`,hitRegions:[{x:0,y:0,width:4,height:1,actionId:`focus:0`,targetKind:`link`}],affordances:[{actionId:`focus:0`,label:`Open`,source:`focused-link`,control:`primary`,enabled:!0}]}},steps:[{action:{type:`click`,x:0,y:0},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p><a href="#next">Open</a></p>
  </card>
  <card id="next">
    <p>Pointer activation reached the next card.</p>
  </card>
</wml>
`},{key:`f202DeterministicScroll`,label:`Deterministic Viewport Scroll`,description:`Exercises engine-owned row windows and frame-bound scrolling across content longer than the Class C reference viewport.`,goal:`Verify that signed row deltas clamp deterministically and publish viewport-relative rows without host-side content interpretation.`,workItems:[`F2-02`],specItems:[`WBP-08`],testingAc:[`The initial frame exposes a 20-row viewport over 25 content rows.`,`Scrolling by three rows publishes offsetRow 3 with the same fixed visible-row window.`,`A large negative delta clamps the viewport back to offsetRow 0.`],flows:[{id:`scroll-window-clamps-and-replays`,title:`Engine-owned visible row window follows frame-bound scroll input`,target:`host-sample`,workItems:[`F2-02`],specItems:[`WBP-08`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`home`,viewport:{cols:20,rows:20,offsetRow:0,contentRows:25},affordances:[]}},steps:[{action:{type:`scroll`,deltaRows:3},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`home`,viewport:{cols:20,rows:20,offsetRow:3,contentRows:25},affordances:[]}}},{action:{type:`scroll`,deltaRows:-99},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`home`,viewport:{cols:20,rows:20,offsetRow:0,contentRows:25},affordances:[]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>Row 00</p>
    <p>Row 01</p>
    <p>Row 02</p>
    <p>Row 03</p>
    <p>Row 04</p>
    <p>Row 05</p>
    <p>Row 06</p>
    <p>Row 07</p>
    <p>Row 08</p>
    <p>Row 09</p>
    <p>Row 10</p>
    <p>Row 11</p>
    <p>Row 12</p>
    <p>Row 13</p>
    <p>Row 14</p>
    <p>Row 15</p>
    <p>Row 16</p>
    <p>Row 17</p>
    <p>Row 18</p>
    <p>Row 19</p>
    <p>Row 20</p>
    <p>Row 21</p>
    <p>Row 22</p>
    <p>Row 23</p>
    <p>Row 24</p>
  </card>
</wml>
`},{key:`fieldOpenwave2011Navigation`,label:`Field Example (Openwave 2011)`,description:`Real-world style multi-card sample used to exercise parser ordering and fragment navigation.`,goal:`Ensure source ordering, inline link parsing, and card transitions stay deterministic on legacy-like content.`,workItems:[`A1-03`,`A2-01`],specItems:[`WML-R-002`,`WML-R-006`],testingAc:[`Load the deck and verify activeCardId starts at main.`,`Press Enter on "Here" and confirm activeCardId transitions to content.`,`Use Down and Enter on one of the external service links and verify activeCardId remains content.`,`Confirm runtime-state externalNavigationIntent updates when entering an external service link.`],flows:[{id:`legacy-content-fragment-and-external-links`,title:`Legacy-style source ordering keeps fragment and external navigation deterministic`,target:`host-sample`,workItems:[`A1-03`,`A2-01`],specItems:[`WML-R-002`,`WML-R-006`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`content`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`content`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`content`,focusedLinkIndex:1,externalNavigationIntent:`http://local.test/Lectures.wml`},traceKinds:[`KEY`,`ACTION_EXTERNAL`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//OPENWAVE.COM//DTD WML 1.3//EN"
"http://www.openwave.com/dtd/wml13.dtd">
<wml>
  <card id="main" title="Wireless Programming">
    <p align="center" mode="wrap">
      Welcome to our <em>Online Mobile Course</em><br/>
      <big><strong>Wireless Programming</strong></big>
    </p>
    <p>To Continue Click <a href="#content">Here</a></p>
  </card>
  <card id="content" title="Services">
    <p>
      List of our services<br/>
      <a href="dictionary.wml">WAP Dictionary</a><br/>
      <a href="Lectures.wml">WAP Lectures</a><br/>
      <a href="Quizes.wml">WAP Quizes</a><br/>
      <a href="Assignments.wml">WAP Assignments</a><br/>
      <a href="FAQ.wml">WAP FAQ</a><br/>
    </p>
  </card>
</wml>
`},{key:`formHomeTask`,label:`Form Home task`,description:`A form binds its Back action to the Home deck.`,goal:`Reach Home with one Back press in Network mode.`,workItems:[`UI-742`],specItems:[`WML-R-015`],testingAc:[`Press Back on Login and verify the Basic Navigation home card opens.`],flows:[{id:`back-fetches-authored-home`,title:`One Back press opens the authored Home deck`,target:`waves-browser`,setup:{runMode:`network`},workItems:[`UI-742`],specItems:[`WML-R-015`],initial:{state:{activeCardId:`login`}},steps:[{action:{type:`back`},expect:{state:{activeCardId:`home`,externalNavigationIntent:null},session:{navigationStatus:`loaded`,finalUrl:`http://fixtures.test/examples/basic.wml`},render:{textIncludes:[`WaveNav Host Harness`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="login" title="Login">
    <do type="prev" label="Home"><go href="basic.wml"/></do>
    <p>Login</p>
  </card>
</wml>
`},{key:`formsSelectLocal`,label:`Forms Select (Local)`,description:`Local-mode form example for single-select option cycling, commit, cancel, and captured submit intent.`,goal:`Verify engine-owned select state cycles deterministically, survives commit/cancel, and feeds a local-only submit intent.`,workItems:[`A5-05`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-003`,`RQ-RMK-008`],testingAc:[`Load the example in Waves local mode and verify the default selected country is rendered.`,`Focus the Country select, press Enter, then ArrowDown to cycle through options.`,`Press Escape once and confirm the select returns to the original committed option.`,`Re-enter select edit, cycle to a new option, and press Enter to commit.`,`Move focus to the Notes field and press Enter to submit; confirm local mode captures the external intent with the committed Country value.`],flows:[{id:`select-cycle-cancel-commit-and-submit`,title:`Select edit cycles deterministically, survives cancel, and feeds a local submit intent`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`A5-05`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-003`,`RQ-RMK-008`],initial:{state:{activeCardId:`profile`,focusedLinkIndex:0,focusedSelectEditName:null},render:{textIncludes:[`Jordan`]}},steps:[{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedSelectEditName:`Country`,focusedSelectEditValue:`Jordan`}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedSelectEditName:`Country`,focusedSelectEditValue:`France`},render:{textIncludes:[`France`]}}},{action:{type:`keyboard`,key:`Escape`},expect:{state:{focusedSelectEditName:null,focusedSelectEditValue:null},render:{textIncludes:[`Jordan`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedSelectEditName:`Country`,focusedSelectEditValue:`Jordan`}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedSelectEditName:`Country`,focusedSelectEditValue:`France`}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedSelectEditName:null,focusedSelectEditValue:null,focusedLinkIndex:0},traceKinds:[`SELECT_EDIT_COMMIT`],render:{textIncludes:[`France`]}}},{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{externalNavigationIntent:`http://local.test/profile`,externalNavigationRequestPolicy:{refererUrl:`http://local.test/examples/formsSelectLocal.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`Country=France&notes=`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,sameDeck:!1,postFields:[{name:`Country`,value:`France`},{name:`notes`,value:``}]}}},traceKinds:[`ACTION_ACCEPT`,`ACTION_EXTERNAL`],session:{runMode:`local`,navigationStatus:`loaded`,externalNavigationIntent:`http://local.test/profile`},statusIncludes:`Local mode captured external intent`}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="profile" title="Local Select">
    <do type="accept">
      <go method="post" href="/profile" sendreferer="true">
        <postfield name="Country" value="$(Country)"/>
        <postfield name="notes" value="$(notes)"/>
      </go>
    </do>
    <p>
      Country:
      <select name="Country" title="Country">
        <option value="Jordan">Jordan</option>
        <option value="France">France</option>
        <option value="Germany">Germany</option>
      </select>
    </p>
    <p>Notes: <input name="notes" value=""/></p>
  </card>
</wml>
`},{key:`formsSelectNavigationLocal`,label:`Forms Select + Navigation (Local)`,description:`Local-mode select example with surrounding links and inputs to verify entering, exiting, and moving focus away from select edit mode.`,goal:`Verify select edit can be engaged, committed or canceled, and then cleanly disengaged so focus navigation resumes across other page items.`,workItems:[`A5-05`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-003`,`RQ-RMK-008`],testingAc:[`Load the example in Waves local mode and confirm the first focus target is the "Help" link.`,`Move focus to the Country select, press Enter to begin edit, then ArrowDown to change the draft option.`,`Press Enter to commit and confirm a subsequent ArrowDown moves focus to the PIN input instead of changing Country again.`,`Re-enter Country edit, change the draft option, then press Escape and confirm the original committed option remains visible.`,`Submit the card and confirm Waves captures the local-mode external intent without fetching.`],flows:[{id:`waves-merged-select-and-input-edit`,title:`Waves combines softkey focus with keyboard select and input editing`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`A5-05`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-003`,`RQ-RMK-008`],initial:{state:{activeCardId:`profile`,focusedLinkIndex:0,focusedInputEditName:null,focusedSelectEditName:null},render:{textIncludes:[`Help`,`Jordan`,`PIN:`,`Review`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedLinkIndex:1,focusedSelectEditName:`Country`,focusedSelectEditValue:`Jordan`}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedSelectEditName:`Country`,focusedSelectEditValue:`France`},render:{textIncludes:[`France`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedLinkIndex:1,focusedSelectEditName:null,focusedSelectEditValue:null},render:{textIncludes:[`France`]}}},{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:2}}},{action:{type:`type-text`,text:`12`},expect:{state:{focusedInputEditName:`pin`,focusedInputEditValue:`12`},render:{textIncludes:[`**`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:null,focusedInputEditValue:null,externalNavigationIntent:`http://local.test/profile`,externalNavigationRequestPolicy:{refererUrl:`http://local.test/examples/formsSelectNavigationLocal.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`Country=France&pin=12`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,sameDeck:!1,postFields:[{name:`Country`,value:`France`},{name:`pin`,value:`12`}]}}},traceKinds:[`INPUT_EDIT_COMMIT`,`ACTION_ACCEPT`,`ACTION_EXTERNAL`],session:{runMode:`local`,navigationStatus:`loaded`,externalNavigationIntent:`http://local.test/profile`},statusIncludes:`Local mode captured external intent`,render:{textIncludes:[`**`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="profile" title="Select Navigation">
    <do type="accept">
      <go method="post" href="/profile" sendreferer="true">
        <postfield name="Country" value="$(Country)"/>
        <postfield name="pin" value="$(pin)"/>
      </go>
    </do>
    <p><a href="#help">Help</a></p>
    <p>
      Country:
      <select name="Country" title="Country">
        <option value="Jordan">Jordan</option>
        <option value="France">France</option>
        <option value="Germany">Germany</option>
        <option value="Japan">Japan</option>
      </select>
    </p>
    <p>PIN: <input name="pin" value="" type="password"/></p>
    <p><a href="#review">Review</a></p>
  </card>
  <card id="help" title="Help">
    <p>Use Enter to begin or commit select edit.</p>
    <p>Use Escape to cancel select edit.</p>
    <p><a href="#profile">Back</a></p>
  </card>
  <card id="review" title="Review">
    <p>Review card reached through normal focus navigation.</p>
    <p><a href="#profile">Back</a></p>
  </card>
</wml>
`},{key:`formsTextSubmitLocal`,label:`Forms Text Submit (Local)`,description:`Local-mode form example for text and password input editing with captured POST intent.`,goal:`Verify engine-owned text form state commits deterministically and local mode captures submit intent without fetching.`,workItems:[`A5-04`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-008`],testingAc:[`Load the example in Waves local mode and confirm activeCardId starts at login.`,`Press Enter on the username field, type a new value, and press Enter to commit.`,`Click handset Down to select PIN, then type four digits without refocusing the LCD and confirm four masked characters appear.`,`Submit the card and confirm Waves reports a captured external intent instead of performing a fetch.`,`With delayed host draft updates, submit immediately after typing and confirm both keyboard Enter and the Select softkey preserve the exact username and PIN payload.`],flows:[{id:`waves-type-pin-after-handset-down`,title:`Typing after clicking Down edits the selected PIN`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`local`},workItems:[`A5-04`],specItems:[`WML-R-019`],initial:{state:{activeCardId:`login`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null}}},{action:{type:`type-at-focus`,text:`8376`},expect:{state:{focusedInputEditName:`pin`,focusedInputEditValue:`8376`},liveAnnouncement:`Editing private input.`,render:{textIncludes:[`[pin: ****]`,`AHMED`]}}}]},{id:`waves-text-edit-and-local-submit-intent`,title:`Waves commits text and password edits into a captured local POST intent`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`local`},workItems:[`A5-04`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-008`],initial:{state:{activeCardId:`login`,focusedLinkIndex:0,focusedInputEditName:null,externalNavigationIntent:null},session:{runMode:`local`,navigationStatus:`loaded`},render:{textIncludes:[`AHMED`,`PIN:`]}},steps:[{action:{type:`type-text`,text:`BOB`},expect:{state:{focusedLinkIndex:0,focusedInputEditName:`username`,focusedInputEditValue:`AHMEDBOB`},liveAnnouncement:`Keyboard: B`,render:{textIncludes:[`AHMEDBOB`]}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null,focusedInputEditValue:null},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_COMMIT`]}},{action:{type:`type-text`,text:`8`},expect:{state:{focusedInputEditValue:`8`},liveAnnouncement:`Editing private input.`}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditValue:``},liveAnnouncement:`Editing private input.`}},{action:{type:`type-text`,text:`42`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:`pin`,focusedInputEditValue:`42`},liveAnnouncement:`Editing private input.`,render:{textIncludes:[`**`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`login`,focusedInputEditName:null,focusedInputEditValue:null,externalNavigationIntent:`http://local.test/login`,externalNavigationRequestPolicy:{refererUrl:`http://local.test/examples/formsTextSubmitLocal.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`username=AHMEDBOB&pin=42`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,sameDeck:!1,postFields:[{name:`username`,value:`AHMEDBOB`},{name:`pin`,value:`42`}]}}},traceKinds:[`INPUT_EDIT_COMMIT`,`ACTION_ACCEPT`,`ACTION_EXTERNAL`],session:{runMode:`local`,navigationStatus:`loaded`,externalNavigationIntent:`http://local.test/login`},statusIncludes:`Local mode captured external intent`,render:{textIncludes:[`AHMEDBOB`,`**`]}}}]},{id:`waves-delayed-draft-softkey-submit`,title:`Waves preserves the final delayed PIN draft before an immediate Select softkey submit`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`local`,commandDelaysMs:{engineSetFocusedInputEditDraftFrame:200}},workItems:[`A5-04`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-008`],initial:{state:{activeCardId:`login`,focusedLinkIndex:0,focusedInputEditName:null,externalNavigationIntent:null},session:{runMode:`local`,navigationStatus:`loaded`},render:{textIncludes:[`AHMED`,`PIN:`]}},steps:[{action:{type:`type-text`,text:`BOB`},expect:{state:{focusedLinkIndex:0,focusedInputEditName:`username`,focusedInputEditValue:`AHMEDBOB`},liveAnnouncement:`Keyboard: B`,render:{textIncludes:[`AHMEDBOB`]}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null,focusedInputEditValue:null},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_COMMIT`]}},{action:{type:`type-text`,text:`8`},expect:{state:{focusedInputEditValue:`8`},liveAnnouncement:`Editing private input.`}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditValue:``},liveAnnouncement:`Editing private input.`}},{action:{type:`type-text`,text:`4`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:`pin`,focusedInputEditValue:`4`},liveAnnouncement:`Editing private input.`,render:{textIncludes:[`*`]}}},{action:{type:`sequence`,actions:[{type:`type-text`,text:`2`},{type:`key`,key:`enter`}]},expect:{state:{activeCardId:`login`,focusedInputEditName:null,focusedInputEditValue:null,externalNavigationIntent:`http://local.test/login`,externalNavigationRequestPolicy:{refererUrl:`http://local.test/examples/formsTextSubmitLocal.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`username=AHMEDBOB&pin=42`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,sameDeck:!1,postFields:[{name:`username`,value:`AHMEDBOB`},{name:`pin`,value:`42`}]}}},traceKinds:[`INPUT_EDIT_COMMIT`,`ACTION_ACCEPT`,`ACTION_EXTERNAL`],session:{runMode:`local`,navigationStatus:`loaded`,externalNavigationIntent:`http://local.test/login`},statusIncludes:`Local mode captured external intent`,render:{textIncludes:[`AHMEDBOB`,`**`]}}}]},{id:`waves-delayed-draft-keyboard-submit`,title:`Waves serializes rapid keyboard editing, focus movement, and form submission`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`local`,commandDelaysMs:{engineSetFocusedInputEditDraftFrame:200}},workItems:[`A5-04`,`A5-06`],specItems:[`WML-R-019`,`RQ-RMK-008`],initial:{state:{activeCardId:`login`,focusedLinkIndex:0,focusedInputEditName:null,externalNavigationIntent:null},session:{runMode:`local`,navigationStatus:`loaded`},render:{textIncludes:[`AHMED`,`PIN:`]}},steps:[{action:{type:`sequence`,actions:[{type:`type-text`,text:`BOB`},{type:`keyboard`,key:`ArrowDown`}]},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null,focusedInputEditValue:null},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_COMMIT`],render:{textIncludes:[`AHMEDBOB`,`PIN:`]}}},{action:{type:`sequence`,actions:[{type:`type-text`,text:`42`},{type:`keyboard`,key:`Enter`}]},expect:{state:{activeCardId:`login`,focusedInputEditName:null,focusedInputEditValue:null,externalNavigationIntent:`http://local.test/login`,externalNavigationRequestPolicy:{refererUrl:`http://local.test/examples/formsTextSubmitLocal.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`username=AHMEDBOB&pin=42`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,sameDeck:!1,postFields:[{name:`username`,value:`AHMEDBOB`},{name:`pin`,value:`42`}]}}},traceKinds:[`INPUT_EDIT_COMMIT`,`ACTION_ACCEPT`,`ACTION_EXTERNAL`],session:{runMode:`local`,navigationStatus:`loaded`,externalNavigationIntent:`http://local.test/login`},statusIncludes:`Local mode captured external intent`,render:{textIncludes:[`AHMEDBOB`,`**`]}}}]},{id:`default-mask-retains-unicode-draft`,title:`Default mask keeps a rejected Unicode draft available for correction`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`local`},workItems:[`A5-04`],specItems:[`WML-R-019`],initial:{state:{activeCardId:`login`}},steps:[{action:{type:`type-text`,text:`xéz😀😀`},expect:{state:{focusedInputEditValue:`AHMEDxéz😀😀`},render:{textIncludes:[`AHMEDxéz😀😀`]}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditValue:`AHMEDxéz😀`},render:{textIncludes:[`AHMEDxéz😀`]}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedLinkIndex:0,focusedInputEditValue:`AHMEDxéz😀`,externalNavigationIntent:null},statusIncludes:`username: Characters not allowed in this field.`}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="login" title="Local Login">
    <do type="accept">
      <go method="post" href="/login" sendreferer="true">
        <postfield name="username" value="$(username)"/>
        <postfield name="pin" value="$(pin)"/>
      </go>
    </do>
    <p>User: <input name="username" value="AHMED" type="text"/></p>
    <p>PIN: <input name="pin" value="" type="password"/></p>
  </card>
</wml>
`},{key:`formsUnicodePost`,label:`Unicode form submission`,description:`A non-secret field accepts an accented letter and an emoji as literal mask characters.`,goal:`Preserve platform text commits through the rendered draft and encoded POST intent.`,workItems:[`A5-04`],specItems:[`WML-R-019`],testingAc:[`Enter xé😀, append another emoji, then press Backspace and submit.`,`Confirm the displayed value and the captured form payload.`],flows:[{id:`unicode-post`,title:`Submit composed and supplementary text as UTF-8`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`A5-04`],specItems:[`WML-R-019`],initial:{state:{activeCardId:`form`}},steps:[{action:{type:`type-text`,text:`x`},expect:{state:{focusedInputEditValue:`x`},render:{textIncludes:[`x`]}}},{action:{type:`compose-text`,text:`é😀`},expect:{state:{focusedInputEditValue:`xé😀`},render:{textIncludes:[`xé😀`]}}},{action:{type:`type-text`,text:`😀`},expect:{state:{focusedInputEditValue:`xé😀😀`},render:{textIncludes:[`xé😀😀`]}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditValue:`xé😀`},render:{textIncludes:[`xé😀`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{externalNavigationIntent:`http://local.test/echo`,externalNavigationRequestPolicy:{postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`sample=x%C3%A9%F0%9F%98%80`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!1,sameDeck:!1,postFields:[{name:`sample`,value:`xé😀`}]}}},render:{textIncludes:[`xé😀`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml><card id="form" title="Unicode form">
  <do type="accept"><go method="post" href="/echo"><postfield name="sample" value="$(sample)"/></go></do>
  <p>Sample: <input name="sample" format="x\\é\\😀"/></p>
</card></wml>
`},{key:`formsUsernameValidation`,label:`Username validation`,description:`Register and Login require a username in the Basic Latin repertoire.`,goal:`Explain a rejected username while the field remains editable.`,workItems:[`A5-04`],specItems:[`WML-R-019`],testingAc:[`Type café and move down or submit. Verify the username stays focused and the rejection is announced.`,`Remove the accent and move down to the PIN.`],flows:[{id:`untouched-required-username`,title:`Reject an untouched username and submit after correction`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`network`},workItems:[`A5-04`],specItems:[`WML-R-019`],initial:{state:{activeCardId:`register`,focusedLinkIndex:0}},steps:[{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`register`,focusedLinkIndex:0,externalNavigationIntent:null},postCount:0,statusIncludes:`empty value is not allowed`}},{action:{type:`type-text`,text:`alice`},expect:{state:{focusedInputEditValue:`alice`},postCount:0}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:null},postCount:1}}]},{id:`explain-rejected-username`,title:`Reject an accented username before leaving the field or sending a POST`,target:`waves-browser`,secretBearing:!0,setup:{runMode:`network`},workItems:[`A5-04`],specItems:[`WML-R-019`],initial:{state:{activeCardId:`register`,focusedLinkIndex:0}},steps:[{action:{type:`type-text`,text:`café`},expect:{state:{focusedInputEditName:`username`},render:{textIncludes:[`café`]}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedLinkIndex:0,focusedInputEditName:`username`,focusedInputEditValue:`café`,externalNavigationIntent:null},session:{navigationStatus:`loaded`},postCount:0,liveAnnouncement:`Error: username: Characters not allowed in this field.`,statusIncludes:`username: Characters not allowed in this field.`}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`register`,focusedLinkIndex:0,externalNavigationIntent:null},postCount:0,liveAnnouncement:`Error: username: Characters not allowed in this field.`}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditValue:`caf`}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null},postCount:0}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml><card id="register" title="Register">
  <do type="accept"><go method="post" href="/register"><postfield name="username" value="$(username)"/></go></do>
  <p>User: <input name="username" title="User" format="*M" emptyok="false"/></p>
  <p>PIN: <input name="pin" type="password" format="4N"/></p>
</card></wml>
`},{key:`historyBackProcessOrder`,label:`History Back Process Order`,description:`Exercises multi-step fragment navigation and deterministic back traversal order.`,goal:`Verify back traversal replays prior card order without skipping or mutating unrelated state.`,workItems:[`R0-02`,`R0-03`],specItems:[`WML-18`,`WML-07`,`WML-R-008`],testingAc:[`Navigate home -> level-1 -> level-2 using Enter.`,`Press Back once and confirm activeCardId is level-1.`,`Press Back again and confirm activeCardId is home.`,`Press Back on home and confirm no-op behavior with activeCardId still home.`],flows:[{id:`multi-card-back-process-order`,title:`Multi-card history unwinds in order and stops when empty`,target:`host-sample`,workItems:[`R0-02`,`R0-03`],specItems:[`WML-18`,`WML-07`,`WML-R-008`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`level-1`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`level-2`,focusedLinkIndex:0}}},{action:{type:`back`},expect:{state:{activeCardId:`level-1`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_BACK`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_BACK_EMPTY`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>History process-order demo. <a href="#level-1">To level 1</a></p>
  </card>

  <card id="level-1">
    <p>Level 1 card. <a href="#level-2">To level 2</a></p>
  </card>

  <card id="level-2">
    <p>Level 2 card. <a href="#home">Return home via link</a></p>
  </card>
</wml>
`},{key:`historyBackStack`,label:`History Back Stack`,description:`Exercises fragment navigation history and host-triggered back navigation.`,goal:`Verify runtime pushes history on fragment transitions and pops deterministically through navigateBack.`,workItems:[`A2-03`],specItems:[`WML-R-008`],testingAc:[`Load the deck and press Enter on "Go to next"; activeCardId should become next.`,`Press Back; activeCardId should return to home.`,`Press Back again and confirm status reports history empty with activeCardId still home.`],flows:[{id:`fragment-back-and-empty-history`,title:`Fragment history pops once and then reports empty`,target:`host-sample`,workItems:[`A2-03`],specItems:[`WML-R-008`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_BACK_EMPTY`]}}]},{id:`waves-fragment-back-and-empty-history`,title:`Waves keyboard back pops fragment history and reports empty history`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`A2-03`],specItems:[`WML-R-008`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},render:{textIncludes:[`History baseline demo.`,`Go to next`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},render:{textIncludes:[`Second card reached by fragment navigation.`]}}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`],statusIncludes:`engine history`}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_BACK_EMPTY`],statusIncludes:`no back history`}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>History baseline demo. <a href="#next">Go to next</a></p>
  </card>
  <card id="next">
    <p>Second card reached by fragment navigation. <a href="#home">Return home via link</a></p>
  </card>
</wml>
`},{key:`missingFragment`,label:`Missing Fragment Error`,description:`Negative navigation case where a fragment target is absent.`,goal:`Verify missing fragment transitions fail deterministically without mutating runtime state.`,workItems:[`A2-01`],specItems:[`WML-R-006`],testingAc:[`Load the deck and confirm activeCardId is home.`,`Press Enter on "Broken target".`,`Confirm status shows a key error and activeCardId remains home.`,`Confirm focusedLinkIndex remains stable after the failed navigation.`],flows:[{id:`waves-network-missing-fragment-error`,title:`Waves fixture fetch preserves state when fragment navigation fails`,target:`waves-browser`,setup:{runMode:`network`},workItems:[`A2-01`],specItems:[`WML-R-006`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},session:{runMode:`network`,navigationStatus:`loaded`,finalUrl:`http://fixtures.test/examples/missingFragment.wml`},render:{textIncludes:[`Missing fragment test`,`Broken target`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`KEY`],session:{navigationStatus:`error`},statusIncludes:`Error:`,render:{textIncludes:[`Broken target`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>Missing fragment test <a href="#missing">Broken target</a></p>
  </card>
</wml>
`},{key:`onenterbackwardReentry`,label:`OnEnterBackward Reentry`,description:`Demonstrates card re-entry behavior when navigateBack lands on a card with onenterbackward.`,goal:`Verify backward navigation triggers onenterbackward deterministically before the user resumes input.`,workItems:[`A2-03`],specItems:[`WML-R-008`],testingAc:[`Press Enter on "To middle", then Enter on "To next"; activeCardId should become next.`,`Press Back once; activeCardId should become rewind (not middle) because mid defines onenterbackward.`,`Confirm runtime trace includes ACTION_BACK followed by ACTION_FRAGMENT for rewind.`],flows:[{id:`backward-entry-redirects-past-middle`,title:`Backward navigation triggers onenterbackward before the user resumes input`,target:`host-sample`,workItems:[`A2-03`],specItems:[`WML-R-008`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`mid`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`rewind`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>Start card. <a href="#mid">To middle</a></p>
  </card>
  <card id="mid">
    <onevent type="onenterbackward">
      <go href="#rewind"/>
    </onevent>
    <p>Middle card runs backward-entry action. <a href="#next">To next</a></p>
  </card>
  <card id="next">
    <p>Reached from middle.</p>
  </card>
  <card id="rewind">
    <p>Reached via onenterbackward. <a href="#home">Return home</a></p>
  </card>
</wml>
`},{key:`parserRobustness`,label:`Parser Robustness`,description:`Includes unsupported tags and valid card content to assert parser resilience.`,goal:`Confirm unsupported tags are ignored while valid nodes remain functional and navigable.`,workItems:[`A1-01`,`A1-03`],specItems:[`WML-R-001`,`WML-R-020`],testingAc:[`Load the deck and verify it renders without load errors.`,`Confirm activeCardId starts at home despite the unsupported <cardinal> node.`,`Press Enter on "Next" and confirm transition to next works.`,`Press Enter on "Back" and confirm transition to home works.`],flows:[{id:`unsupported-tag-ignored-and-navigable`,title:`Unsupported node is ignored while valid cards remain navigable`,target:`host-sample`,workItems:[`A1-01`,`A1-03`],specItems:[`WML-R-001`,`WML-R-020`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//VENDOR//DTD WML 1.3 PLUS//EN"
  "http://vendor.test/wml13-plus.dtd">
<wml>
  <cardinal id="noise">Ignore me</cardinal>
  <card id="home">
    <p>Hello <a href="#next">Next</a></p>
  </card>
  <card id="next">
    <p>Still works. <a href="#home">Back</a></p>
  </card>
</wml>
`},{key:`scriptLinkExecution`,label:`Script Link Execution`,description:`Runs a registered, verified WAP-193 operator/conversion unit through a script href and exposes execution outcome in runtime state.`,goal:`Validate runtime routes a named WAP-193 function through verification and bounded language execution.`,workItems:[`W0-01`,`W0-03`,`W1-02`,`W1-04`,`WMLS-501`,`WMLS-502`],specItems:[`RQ-WMLS-001`,`RQ-WMLS-004`,`RQ-WMLS-005`,`RQ-WMLS-006`,`RQ-WMLS-008`,`RQ-WMLS-009`,`RQ-WMLS-010`],testingAc:[`Load the example and press Enter on "Run WAP-193 operators"; activeCardId should stay home.`,`Confirm runtime-state lastScriptExecutionOk becomes true.`,`Confirm runtime-state lastScriptExecutionTrap remains (none).`,`Select "Reject invalid WAP-193 script", confirm the fatal/integrity stack-underflow outcome, then run the valid script again to prove host recovery.`],flows:[{id:`script-link-success-and-navigation-continuity`,title:`A verified operator/conversion script succeeds without disrupting navigation`,target:`host-sample`,workItems:[`W0-01`,`W0-03`,`W1-04`,`WMLS-501`,`WMLS-502`],specItems:[`RQ-WMLS-001`,`RQ-WMLS-004`,`RQ-WMLS-005`,`RQ-WMLS-006`,`RQ-WMLS-008`,`RQ-WMLS-009`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,lastScriptExecutionOk:null,lastScriptExecutionTrap:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,lastScriptExecutionOk:!0,lastScriptExecutionTrap:null},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`done`,focusedLinkIndex:0},traceKinds:[`SCRIPT_OK`,`ACTION_FRAGMENT`]}}]},{id:`verifier-failure-and-recovery`,title:`A fatal verifier failure is stable and a replacement invocation recovers`,target:`host-sample`,workItems:[`WMLS-501`,`W1-02`],specItems:[`RQ-WMLS-008`,`RQ-WMLS-009`,`RQ-WMLS-010`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,lastScriptExecutionOk:null,lastScriptExecutionTrap:null}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2,lastScriptExecutionOk:!1,lastScriptExecutionTrap:`wap decode: stack underflow in function 0 at pc=0 (required=1, available=0)`},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_TRAP`],statusIncludes:`stack underflow`}},{action:{type:`key`,key:`up`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`up`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,lastScriptExecutionOk:!0,lastScriptExecutionTrap:null},traceKinds:[`SCRIPT_TRAP`,`ACTION_SCRIPT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      Script action execution demo.
      <a href="script:wap-193-operator-conversions.wmlsc#main">Run WAP-193 operators</a>
      <br/>
      <a href="#done">Continue</a>
      <br/>
      <a href="script:wap-193-stack-underflow.wmlsc#main">Reject invalid WAP-193 script</a>
    </p>
  </card>
  <card id="done">
    <p>Script executed in previous card. <a href="#home">Back</a></p>
  </card>
</wml>
`},{key:`timerHostClockLifecycle`,label:`Timer Host Clock Lifecycle`,description:"Demonstrates host-driven deterministic timer ticking for non-zero `<timer value>` expiry.",goal:`Verify auto tick advances runtime clock and ontimer dispatch transitions cards without manual key input.`,workItems:[`A5-03`],specItems:[`WML-R-014`],testingAc:[`Select this example and press Enter on "Start timed card".`,`Enable Auto Tick with 100ms step and wait until the card transitions.`,`Confirm activeCardId transitions from timed to done and trace contains TIMER_TICK, TIMER_EXPIRE, and ACTION_ONTIMER.`],flows:[{id:`nonzero-timer-host-clock-expiry`,title:`A nonzero timer advances through host ticks and expires once`,target:`host-sample`,workItems:[`A5-03`],specItems:[`WML-R-014`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`,`TIMER_START`]}},{action:{type:`tick`,ms:1e3},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0},traceKinds:[`TIMER_START`,`TIMER_TICK`]}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0}}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0}}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0}}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0}}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`done`,focusedLinkIndex:0},traceKinds:[`TIMER_TICK`,`TIMER_EXPIRE`,`ACTION_ONTIMER`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p><a href="#timed">Start timed card</a></p>
  </card>
  <card id="timed">
    <onevent type="ontimer"><go href="#done"/></onevent>
    <timer value="15"/>
    <p>Auto tick should move this card after 1.5 seconds.</p>
  </card>
  <card id="done">
    <p>Timer completed through host clock lifecycle.</p>
  </card>
</wml>
`},{key:`timerOntimerImmediate`,label:`Timer Zero Disabled`,description:'Demonstrates that `<timer value="0"/>` disables ontimer dispatch at card-entry boundaries.',goal:`Verify a zero timer remains inactive and publishes no host wakeup.`,workItems:[`WML-305`],specItems:[`WML-CL-TIMER-INVALID-VALUE`],testingAc:[`Press Enter on "To timed" from home.`,`Confirm activeCardId remains timed after a deterministic one-second tick.`,`Confirm trace includes TIMER_IGNORE and does not include ACTION_ONTIMER.`],flows:[{id:`zero-timer-disabled`,title:`Zero-value timer disables ontimer dispatch`,target:`host-sample`,workItems:[`WML-305`],specItems:[`WML-CL-TIMER-INVALID-VALUE`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`ACTION_FRAGMENT`,`TIMER_IGNORE`]}},{action:{type:`tick`,ms:1e3},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0,externalNavigationIntent:null}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p><a href="#timed">To timed</a></p>
  </card>
  <card id="timed">
    <onevent type="ontimer"><go href="#next"/></onevent>
    <timer value="0"/>
    <p>Zero timer remains disabled.</p>
  </card>
  <card id="next">
    <p>Reached via ontimer dispatch.</p>
  </card>
</wml>
`},{key:`timerScriptDialog`,label:`Timer Script Dialog`,description:`Demonstrates a runtime-owned WML timer invoking a WaveScript alert host capability at expiry.`,goal:`Verify timer expiry dispatches ontimer, invokes the script, and publishes the dialog request in deterministic order.`,workItems:[`W0-05`],specItems:[`RQ-WMLS-022`],testingAc:[`Press Enter on "Start timer" to enter the timed card.`,`Advance the deterministic runtime clock by 1000ms.`,`Confirm the trace orders TIMER_EXPIRE, ACTION_ONTIMER, ACTION_SCRIPT, DIALOG_ALERT, and SCRIPT_OK.`,`Confirm the dialog request is published only after the script invocation boundary.`],flows:[{id:`timer-expiry-script-dialog-order`,title:`Timer expiry invokes script and publishes dialog capability in order`,target:`host-sample`,workItems:[`W0-05`],specItems:[`RQ-WMLS-022`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptDialogRequests:[]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptDialogRequests:[]},traceKinds:[`ACTION_FRAGMENT`,`TIMER_START`]}},{action:{type:`tick`,ms:1e3},expect:{state:{activeCardId:`timed`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptDialogRequests:[{type:`alert`,message:`Timer expired`}]},traceKinds:[`TIMER_TICK`,`TIMER_EXPIRE`,`ACTION_ONTIMER`,`ACTION_SCRIPT`,`DIALOG_ALERT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p><a href="#timed">Start timer</a></p>
  </card>
  <card id="timed">
    <onevent type="ontimer">
      <go href="script:timer-dialog.wmlsc#showExpiryAlert"/>
    </onevent>
    <timer value="10"/>
    <p>Waiting for the runtime timer.</p>
  </card>
</wml>
`},{key:`wavescriptGoCancel`,label:`WaveScript Go Cancel`,description:`Exercises go-cancel behavior where go("") clears pending navigation intent in the same invocation.`,goal:`Verify deferred navigation cancellation semantics are deterministic.`,workItems:[`W0-04`],specItems:[`RQ-WMLS-018`],testingAc:[`On home card, press Enter on "Script go then cancel".`,`Confirm activeCardId remains home after invocation.`,`Confirm runtime-state externalNavigationIntent remains (none).`],flows:[{id:`script-go-cancel-clears-pending-navigation`,title:`Script go followed by cancel leaves navigation unchanged`,target:`host-sample`,workItems:[`W0-04`],specItems:[`RQ-WMLS-018`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptExecutionOk:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptExecutionOk:!0,lastScriptExecutionTrap:null},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      go("#next") then go("") in one script invocation.
      <a href="script:wavescript-fixtures.wmlsc#goCancel">Script go then cancel</a>
    </p>
  </card>
  <card id="next">
    <p>If you can read this from the script link, cancellation regressed. <a href="#home">Back</a></p>
  </card>
</wml>
`},{key:`wavescriptNavOrder`,label:`WaveScript Navigation Order`,description:`Demonstrates last-call-wins behavior for go/prev ordering inside a single script invocation.`,goal:`Confirm ordering rules stay deterministic as compatibility fixtures evolve.`,workItems:[`W0-04`],specItems:[`RQ-WMLS-018`],testingAc:[`Press Enter on "go then prev" and confirm activeCardId stays home.`,`Press Down then Enter on "prev then go" and confirm activeCardId becomes next.`,`On next card, press Enter on "Script external go" and confirm externalNavigationIntent is populated.`],flows:[{id:`script-navigation-order-and-external-outcome`,title:`Script navigation is last-call-wins for cancel, fragment, and external outcomes`,target:`host-sample`,workItems:[`W0-04`],specItems:[`RQ-WMLS-018`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,externalNavigationIntent:null,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,externalNavigationIntent:`http://local.test/next.wml?from=script`,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      Navigation ordering matrix.
      <a href="script:wavescript-fixtures.wmlsc#goThenPrev">go then prev</a>
      <br/>
      <a href="script:wavescript-fixtures.wmlsc#prevThenGo">prev then go</a>
    </p>
  </card>
  <card id="next">
    <p>
      Reached via prev-then-go ordering.
      <a href="script:wavescript-fixtures.wmlsc#externalGo">Script external go</a>
      <br/>
      <a href="#home">Back home</a>
    </p>
  </card>
</wml>
`},{key:`wavescriptRefreshPolicy`,label:`WaveScript Refresh Policy`,description:`Verifies setVar-driven refresh signaling without navigation side effects.`,goal:`Confirm requiresRefresh policy is surfaced while active card remains stable.`,workItems:[`W0-04`],specItems:[`RQ-WMLS-017`,`RQ-WMLS-021`],testingAc:[`On home card, press Enter on "Script setVar only".`,`Confirm activeCardId remains home and focusedLinkIndex remains stable.`,`Confirm runtime-state nextCardVar becomes updated and lastScriptRequiresRefresh becomes true.`],flows:[{id:`script-refresh-without-navigation`,title:`Script variable mutation requests refresh without navigation`,target:`host-sample`,workItems:[`W0-04`],specItems:[`RQ-WMLS-017`,`RQ-WMLS-021`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:null,externalNavigationIntent:null,lastScriptRequiresRefresh:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:`updated`,externalNavigationIntent:null,lastScriptExecutionOk:!0,lastScriptRequiresRefresh:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      Refresh policy demo (no navigation).
      <a href="script:wavescript-fixtures.wmlsc#refreshOnly">Script setVar only</a>
    </p>
  </card>
</wml>
`},{key:`wml201AnchorTasks`,label:`WML-201 Anchor Tasks`,description:`Explicit anchors activate WML tasks through the same focus path as shorthand links.`,goal:`Follow an explicit go, refresh the card variables, return with prev, then follow the shorthand link.`,workItems:[`WML-201`],specItems:[`WML-CL-ANCHOR-ACTIVATION`,`WML-CL-A-GO-EQUIVALENCE`],testingAc:[`Activate Go and arrive at tasks.`,`Activate Refresh and see Stage refreshed on the same card.`,`Activate Return and then follow Shorthand to the same destination.`],flows:[{id:`waves-explicit-anchor-task-activation`,title:`Waves local mode activates explicit anchor tasks and shorthand navigation`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-ANCHOR-ACTIVATION`,`WML-CL-A-GO-EQUIVALENCE`],initial:{state:{activeCardId:`start`,focusedLinkIndex:0},render:{textIncludes:[`Go`,`Shorthand`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`tasks`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`tasks`,focusedLinkIndex:0},traceKinds:[`ACTION_REFRESH`],render:{textIncludes:[`Stage: refreshed`]}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`tasks`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`start`,focusedLinkIndex:0},traceKinds:[`ACTION_PREV`,`ACTION_BACK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`start`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`tasks`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="start">
    <p>
      <anchor>Go<go href="#tasks"/></anchor>
      <a href="#tasks">Shorthand</a>
    </p>
  </card>
  <card id="tasks">
    <p>
      Stage: $(stage)
      <anchor>Refresh<refresh><setvar name="stage" value="refreshed"/></refresh></anchor>
      <anchor>Return<prev/></anchor>
    </p>
  </card>
</wml>
`},{key:`wml201InlineNonbreakingSpace`,label:`WML-201 Inline Nonbreaking Space`,description:`A nonbreaking space keeps paragraph text together with a link across an inline boundary. An indivisible group wider than the viewport stays on one row, and a link beyond the visible columns can still be selected with the keyboard.`,goal:`Compare the ordinary-space control with the same text followed by a nonbreaking space.`,workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-NONBREAKING-SPACE`],testingAc:[`At 20 columns, see Keep these words Red on the first row of the ordinary-space card.`,`Select Fox to see Keep these words on the first row and Red Fox together on the second row.`,`Select Fox again to reach the destination.`],flows:[{id:`waves-inline-nonbreaking-space`,title:`Waves keeps the linked word with the preceding text at a nonbreaking space`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-NONBREAKING-SPACE`],initial:{state:{activeCardId:`plain`},render:{textAtRows:[{row:0,text:`Keep these words Red`},{row:1,text:`Fox`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`joined`},render:{textAtRows:[{row:0,text:`Keep these words`},{row:1,text:`Red\xA0Fox`}]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`},render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="plain">
    <p>Keep these words Red <a href="#joined">Fox</a></p>
  </card>
  <card id="joined">
    <p>Keep these words Red&nbsp;<a href="#next">Fox</a></p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml201NowrapPanning`,label:`WML-201 Nowrap Panning`,description:`The second visible paragraph inherits nowrap across a whitespace-only paragraph. An explicit wrap paragraph and the destination use normal wrapping.`,goal:`Reveal and activate the Tail link beyond the right edge of the LCD.`,workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-WRAP-MODE`,`WML-CL-PARAGRAPH-MODE-INHERITANCE`,`WML-CL-PARAGRAPH-EMPTY-IGNORED`],testingAc:[`With Near focused, tab to Horizontal pan and use End to reveal Tail.`,`Return focus to the viewport. Down focuses and reveals Tail, and Select opens Destination.`,`On Destination, the horizontal control is hidden.`],flows:[{id:`waves-nowrap-panning`,title:`Waves navigates to a link in an inherited nowrap paragraph`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-WRAP-MODE`,`WML-CL-PARAGRAPH-MODE-INHERITANCE`,`WML-CL-PARAGRAPH-EMPTY-IGNORED`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Near`},{row:1,text:`012345678901234567890123456789012345678901234567890123456789Tail`},{row:2,text:`Alpha Beta Gamma`},{row:3,text:`Delta Epsilon`}]}},steps:[{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`next`},render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p mode="nowrap"><a href="#main">Near</a></p>
    <p mode="wrap"> </p>
    <p>012345678901234567890123456789012345678901234567890123456789<a href="#next">Tail</a></p>
    <p mode="wrap">Alpha Beta Gamma Delta Epsilon</p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml201ParagraphEmptyIgnored`,label:`WML-201 Insignificant Paragraphs`,description:`Empty elements, whitespace-only paragraphs, and paragraphs that expand to empty text take up no rows.`,goal:`Follow the link immediately below the first line of text.`,workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-EMPTY-IGNORED`],testingAc:[`See Before and Continue on consecutive rows.`,`Select Continue to reach Destination.`],flows:[{id:`waves-paragraph-empty-ignored`,title:`Waves ignores insignificant paragraphs before a link`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-EMPTY-IGNORED`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Before`},{row:1,text:`Continue`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`},render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p>Before</p>
    <p/>
    <p></p>
    <p>
    </p>
    <p>$(empty)</p>
    <p>$(message)</p>
    <p><a href="#next">Continue</a></p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml201ParagraphSoftHyphen`,label:`WML-201 Paragraph Soft Hyphen`,description:`A discretionary hyphen is invisible inside a word and visible at a selected line break.`,goal:`Compare a word that fits on one line with a longer word that wraps at a soft hyphen.`,workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-SOFT-HYPHEN`],testingAc:[`At 20 columns, see internationalization on one line with no hyphen.`,`Select Wrap and see electroencephalo- followed by graphically on the next line.`],flows:[{id:`waves-paragraph-soft-hyphen`,title:`Waves renders a soft hyphen only at a line break`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-PARAGRAPH-SOFT-HYPHEN`],initial:{state:{activeCardId:`fit`},render:{textAtRows:[{row:0,text:`internationalization`},{row:1,text:`Wrap`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`wrap`},render:{textAtRows:[{row:0,text:`electroencephalo-`},{row:1,text:`graphically`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="fit">
    <p>international&shy;ization</p>
    <p><a href="#wrap">Wrap</a></p>
  </card>
  <card id="wrap">
    <p>electroencephalo&shy;graphically</p>
  </card>
</wml>
`},{key:`wml201TableCombinedVerification`,label:`WML-201 Table Combined Verification`,description:`Displays exact, short, and long rows together in a three-column table.`,goal:`Verify shared column starts, invisible padding, and independent links in the final column.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-EXACT-COLUMNS`,`WML-CL-TABLE-SHORT-ROW-PADDING`,`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Activate Open table to initialize the substitutions and display the table.`,`Confirm that Before and After surround the rows and that the short row displays only Short.`,`Confirm that the final cell of the long row reads Fox Go End with one space at each merged boundary.`,`Move focus from Short to Go to End and activate each of the merged links to reach its own destination.`],flows:[{id:`mixed-table-rows-and-merged-link-activation`,title:`Exact, padded, and aggregated rows share a grid and preserve link order`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-EXACT-COLUMNS`,`WML-CL-TABLE-SHORT-ROW-PADDING`,`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`start`,focusedLinkIndex:0}},steps:[{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Before`},{row:2,text:`AMidBase`},{row:3,text:`Short`},{row:4,text:`WideXFox Go End`},{row:6,text:`After`}]}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`first`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`First destination`}]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`main`,focusedLinkIndex:0}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`keyboard`,key:`ArrowDown`},expect:{state:{activeCardId:`main`,focusedLinkIndex:2}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{activeCardId:`second`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Second destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="start">
    <p><anchor>Open table
      <go href="#main">
        <setvar name="word" value="Fox"/>
        <setvar name="first" value="Go"/>
        <setvar name="second" value="End"/>
      </go>
    </anchor></p>
  </card>
  <card id="main">
    <p>Before<table columns="3">
      <tr><td>A</td><td>Mid</td><td>Base</td></tr>
      <tr><td><a href="#main">Short</a></td></tr>
      <tr><td>Wide</td><td>X</td><td>$(word)</td><td><a href="#first">$(first)</a></td><td><a href="#second">$(second)</a></td></tr>
    </table>After</p>
  </card>
  <card id="first"><p><a href="#main">First destination</a></p></card>
  <card id="second"><p>Second destination</p></card>
</wml>
`},{key:`wml201TableExactColumns`,label:`WML-201 Table Exact Columns`,description:`Displays balanced one- and two-column tables with an inline link.`,goal:`Verify shared column starts, authored row order, and activation from a table cell.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-EXACT-COLUMNS`],testingAc:[`Confirm the single cell stays between the surrounding content and the two authored rows occupy separate lines.`,`Move focus to Open and confirm that activating it displays the destination card.`],flows:[{id:`balanced-table-rows-and-link-activation`,title:`Balanced tables preserve authored rows and link activation`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-EXACT-COLUMNS`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Before`},{row:2,text:`Single`},{row:4,text:`Between`},{row:6,text:`AOpen`},{row:7,text:`LongZ`},{row:9,text:`After`}]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p><a href="#main">Before</a><table columns="1"><tr><td>Single</td></tr></table>Between<table columns="002"><tr><td>A</td><td><a href="#next">Open</a></td></tr><tr><td>Long</td><td>Z</td></tr></table><a href="#main">After</a></p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml201TableLegacyLinkedTextSeparators`,label:`WML-201 Table Legacy Linked Text Separators`,description:`Wraps a one-column table with an interior card link at the Waves 20-column viewport.`,goal:`Verify that the fallback separates adjacent text cells on both sides of the link and preserves the link destination.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Confirm that Red Fox, End, and Up Skyline occupy three successive rows.`,`Activate End to display the destination card.`],flows:[{id:`legacy-table-fallback-separates-text-beside-a-link`,title:`An overwide table separates text cells on both sides of a card link`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Red Fox`},{row:1,text:`End`},{row:2,text:`Up Skyline`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p mode="wrap"><table columns="1"><tr><td>Red</td><td>Fox</td><td><a href="#next">End</a></td><td>Up</td><td>Skyline</td></tr></table></p>
  </card>
  <card id="next"><p>Destination</p></card>
</wml>
`},{key:`wml201TableLegacyMergeSeparators`,label:`WML-201 Table Legacy Merge Separators`,description:`Wraps a single row of surplus literal cells at the Waves 20-column viewport.`,goal:`Verify that the legacy table fallback keeps spaces between merged words.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Confirm that Red Fox End Silver occupies the first row and Moon occupies the second row.`,`Activate Continue to display the destination card.`],flows:[{id:`legacy-table-fallback-wraps-merged-words`,title:`An overwide table wraps with spaces between merged words`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Red Fox End Silver`},{row:1,text:`Moon`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p mode="wrap"><table columns="1"><tr><td>Red</td><td>Fox</td><td>End</td><td>Silver</td><td>Moon</td></tr></table></p>
    <p><a href="#next">Continue</a></p>
  </card>
  <card id="next"><p>Destination</p></card>
</wml>
`},{key:`wml201TableLegacyMultiwordSeparators`,label:`WML-201 Table Legacy Multiword Separators`,description:`Wraps a one-column table with a multiword cell at the Waves 20-column viewport.`,goal:`Verify that the legacy fallback preserves the space inside a cell and inserts a space at each merged cell boundary.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Confirm that Red Fox End Up occupies the first row and Sunset occupies the second row.`,`Activate Continue to display the destination card.`],flows:[{id:`legacy-table-fallback-wraps-merged-multiword-cells`,title:`An overwide table preserves spaces within and between merged cells`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Red Fox End Up`},{row:1,text:`Sunset`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p mode="wrap"><table columns="1"><tr><td>Red Fox</td><td>End</td><td>Up</td><td>Sunset</td></tr></table></p>
    <p><a href="#next">Continue</a></p>
  </card>
  <card id="next"><p>Destination</p></card>
</wml>
`},{key:`wml201TableLegacyVdataSeparators`,label:`WML-201 Table Legacy Variable Separators`,description:`Sets a variable before entering a card with an overwide one-column table.`,goal:`Verify that the Waves 20-column viewport wraps the resolved cell with a space between each merged cell.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Activate Show table to set tone to Red Fox and enter the table card.`,`Confirm that Red Fox End Up occupies the first row and Sunset occupies the second row.`],flows:[{id:`legacy-table-fallback-wraps-resolved-variable-cell`,title:`An overwide table wraps a resolved variable with the merged cell separators`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Show table`}]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`table`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Red Fox End Up`},{row:1,text:`Sunset`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p><anchor>Show table<go href="#table"><setvar name="tone" value="Red Fox"/></go></anchor></p>
  </card>
  <card id="table">
    <p mode="wrap"><table columns="1"><tr><td>$(tone)</td><td>End</td><td>Up</td><td>Sunset</td></tr></table></p>
  </card>
</wml>
`},{key:`wml201TableLongRowAggregation`,label:`WML-201 Table Long Row Aggregation`,description:`Displays balanced, short, and long rows in a two-column table, followed by a one-column table.`,goal:`Verify spacing between merged cells and independent link activation.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],testingAc:[`Confirm that Fox Go End appears in the final column and Up Go End occupies one row in the one-column table.`,`Move focus from Before to the first Go link and activate it to display the destination card.`],flows:[{id:`long-table-rows-and-link-activation`,title:`Long rows keep spaces and independent links in the final column`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-LONG-ROW-AGGREGATION`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Before`},{row:2,text:`WideBase`},{row:3,text:`S`},{row:4,text:`AFox Go End`},{row:6,text:`Between`},{row:8,text:`Up Go End`},{row:10,text:`After`}]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p><a href="#main">Before</a><table columns="2">
      <tr><td>Wide</td><td>Base</td></tr>
      <tr><td>S</td></tr>
      <tr><td>A</td><td>Fox</td><td><a href="#next">Go</a></td><td>End</td></tr>
    </table>Between<table columns="1">
      <tr><td><a href="#main">Up</a></td><td><a href="#next">Go</a></td><td>End</td></tr>
    </table><a href="#main">After</a></p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml201TableShortRowPadding`,label:`WML-201 Table Short Row Padding`,description:`Displays a short first row and a complete second row in a three-column table.`,goal:`Verify that the short row stays in place and keyboard focus crosses the row boundary.`,workItems:[`WML-201`],specItems:[`WML-CL-TABLE-SHORT-ROW-PADDING`],testingAc:[`Confirm the short row displays only Short and the next row displays Wide, Mid, and Open.`,`Move focus from Short to Open and activate it to display the destination card.`],flows:[{id:`short-table-row-and-link-activation`,title:`A padded row preserves table layout and link order`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-201`],specItems:[`WML-CL-TABLE-SHORT-ROW-PADDING`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0},render:{textAtRows:[{row:0,text:`Before`},{row:2,text:`Short`},{row:3,text:`WideMidOpen`},{row:5,text:`After`}]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textAtRows:[{row:0,text:`Destination`}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main">
    <p>Before<table columns="003"><tr><td><a href="#main">Short</a></td></tr><tr><td>Wide</td><td>Mid</td><td><a href="#next">Open</a></td></tr></table>After</p>
  </card>
  <card id="next">
    <p>Destination</p>
  </card>
</wml>
`},{key:`wml202TemplateShadowing`,label:`WML Deck Metadata, Card Context, and Template Task Shadowing`,description:`Root language plus ordered deck access/meta data coexist with a deck-level accept binding that is inherited, overridden, and then masked by a newcontext card binding with the same effective name.`,goal:`Verify a stable deck/head/access/meta/language parse path plus deterministic template inheritance, card precedence, inactive noop masking, and go-only newcontext history clearing.`,workItems:[`R0-04`,`R0-12`,`C5-03`,`WML-202`],specItems:[`WML-C-08`,`WML-C-21`,`WML-C-30`,`WML-C-34`,`WML-C-47`,`WML-C-53`],testingAc:[`Load the example; its ordered head access/meta model is accepted without changing the first-card render.`,`Load the example and activate Enter on inherited; the unshadowed template binding navigates to override.`,`Activate Enter on override; the same-named card binding replaces the template task and navigates to masked.`,`Activate Enter on masked; the card-level noop masks both bindings and produces no task action.`,`Navigate Back from masked; newcontext has cleared the prior card history, so masked remains active.`],flows:[{id:`template-inherit-override-and-noop-mask`,title:`Template accept inheritance yields to card override and noop mask`,target:`host-sample`,workItems:[`R0-04`,`R0-12`,`C5-03`,`WML-202`],specItems:[`WML-C-08`,`WML-C-21`,`WML-C-30`,`WML-C-34`,`WML-C-47`,`WML-C-53`],initial:{state:{activeCardId:`inherited`,focusedLinkIndex:0,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`override`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`masked`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`,`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`masked`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`,`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`,`KEY`]}},{action:{type:`back`},expect:{state:{activeCardId:`masked`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`NEWCONTEXT`,`ACTION_BACK_EMPTY`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml xml:lang="en">
  <head>
    <meta name="scenario" content="wml-202" scheme="work-item"/>
    <access domain="example.test" path="/examples"/>
    <meta http-equiv="Cache-Control" content="max-age=60" forua="true"/>
  </head>
  <template>
    <do type="accept" name="primary" label="Deck next">
      <go href="#override"/>
    </do>
  </template>
  <card id="inherited">
    <p>The template accept task is active on this card.</p>
  </card>
  <card id="override" xml:lang="fr" ordered="false">
    <do type="accept" name="primary" label="Card next">
      <go href="#masked"/>
    </do>
    <p>The card accept task shadows the template task.</p>
  </card>
  <card id="masked" newcontext="true">
    <do type="accept" name="primary">
      <noop/>
    </do>
    <p>The same-named noop masks both accept tasks.</p>
  </card>
</wml>
`},{key:`wml203DtdFamily`,label:`WML 1.3 Selected DTD Family`,description:`Canonical WML 1.3 text exercising every selected DTD element family through the strict engine boundary.`,goal:`Verify mandatory prologue handling and deterministic parsing/rendering across the selected WML 1.3 document family.`,workItems:[`WML-203`],specItems:[`WML-CL-PROLOGUE-REQUIRED`,`WML-CL-WML-ROOT-STRUCTURE`,`WML-CL-CARD-STRUCTURE`,`WML-CL-CARD-CONTENT-ORDER`,`WML-CL-DO-STRUCTURE`,`WML-CL-ONEVENT-SINGLE-TASK`,`WML-CL-GO-STRUCTURE`,`WML-CL-SELECT-STRUCTURE`,`WML-CL-TABLE-STRUCTURE`],testingAc:[`Load the example and confirm the main card renders representative text, table, and option content without a parser error.`,`Move focus once and confirm the active card and rendered family content remain deterministic.`],flows:[{id:`strict-selected-dtd-family-render`,title:`A declaration with encoding and standalone loads the selected WML 1.3 DTD family`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-203`],specItems:[`WML-CL-PROLOGUE-REQUIRED`,`WML-CL-WML-ROOT-STRUCTURE`,`WML-CL-CARD-STRUCTURE`,`WML-CL-CARD-CONTENT-ORDER`,`WML-CL-DO-STRUCTURE`,`WML-CL-ONEVENT-SINGLE-TASK`,`WML-CL-GO-STRUCTURE`,`WML-CL-SELECT-STRUCTURE`,`WML-CL-TABLE-STRUCTURE`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0,externalNavigationIntent:null},render:{textIncludes:[`Family`,`Cell`,`One`,`Pre`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`main`,focusedLinkIndex:1,externalNavigationIntent:null},traceKinds:[`KEY`],render:{textIncludes:[`Family`,`Cell`,`One`,`Pre`]}}}]}],wml:`<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml id="family" xml:lang="en">
  <head>
    <access domain="example.test" path="/apps"/>
    <meta name="scenario" content="wml-203"/>
  </head>
  <template>
    <do type="options" name="template-options"><noop/></do>
    <onevent type="onenterbackward"><noop/></onevent>
  </template>
  <card id="main" title="WML family" newcontext="false" ordered="true">
    <onevent type="onenterforward"><noop/></onevent>
    <timer name="clock" value="10"/>
    <do type="accept" name="submit">
      <go href="#next" method="post">
        <postfield name="q" value="x"/>
        <setvar name="q" value="x"/>
      </go>
    </do>
    <p align="left" mode="wrap">
      Family <em>em <strong>strong <b>bold <i>italic <u>under
      <big>big <small>small</small></big></u></i></b></strong></em><br/>
      <img alt="diagram" src="diagram.png" align="bottom"/>
      <anchor title="refresh">Refresh<refresh><setvar name="q" value="y"/></refresh></anchor>
      <a href="#next">Next</a>
      <table columns="1"><tr><td>Cell</td></tr></table>
      <input name="field" type="text"/>
      <select name="choice">
        <optgroup title="Group">
          <option value="1">One<onevent type="onpick"><noop/></onevent></option>
        </optgroup>
      </select>
      <fieldset title="More"><input name="extra"/></fieldset>
    </p>
    <pre xml:space="preserve">Pre <anchor>Back<prev/></anchor><do type="reset" name="reset"><noop/></do></pre>
  </card>
  <card id="next"><p>Done</p></card>
</wml>
`},{key:`wml203WbxmlParity`,label:`WML 1.3 WBXML Structural Parity`,description:`Canonical WML 1.3 text matching the transport decoder's binary-basic-deck output.`,goal:`Verify the text-only engine ingests and renders the same canonical deck model as the reconstructed binary WBXML transport path.`,workItems:[`WML-203`],specItems:[`WBXML-C-001`,`WBXML-C-010`,`WBXML-C-011`,`WML-C-17`],testingAc:[`Load the example and confirm the main card renders Hello without a parser error.`],flows:[{id:`canonical-doctype-deck-render`,title:`Canonical WML 1.3 text matches reconstructed WBXML engine rendering`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-203`],specItems:[`WBXML-C-001`,`WBXML-C-010`,`WBXML-C-011`,`WML-C-17`],initial:{state:{activeCardId:`main`,focusedLinkIndex:0,externalNavigationIntent:null},render:{textIncludes:[`Hello`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`main`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`],render:{textIncludes:[`Hello`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="main" newcontext="false" ordered="true">
    <p align="left">Hello</p>
  </card>
</wml>
`},{key:`wml204ControlValidation`,label:`WML 1.3 Control Validation`,description:`Source-valid WML fieldset, input, select, and option controls with declared attributes exercised by the strict parser.`,goal:`Verify the simulator accepts the declared grouped-control grammar, processes fieldset children, and renders deterministic text, password, and single-select controls.`,workItems:[`B5-01`,`R0-04`,`WML-204`],specItems:[`WML-C-33`,`WML-C-41`,`WML-C-43`],testingAc:[`Load the example and confirm the fieldset's User, PIN, and Country controls render without a parser error.`,`Focus the PIN field, clear it, enter alphabetic text, and confirm the mask rejects the commit while preserving the retry draft.`,`Correct the PIN to one through four digits, commit it, and confirm its rendered value remains visually masked.`,`Follow Verify PIN variable and confirm the committed password value initializes the proof field through vdata without being lost.`,`Confirm escaped literal dollars and undefined variables are evaluated deterministically in the proof controls.`,`Focus Country, move to France, press Enter, and confirm the committed option is rendered.`],flows:[{id:`waves-input-rejection-retry-and-password-state`,title:`Waves rejects invalid input atomically and preserves committed password state`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`B5-01`,`R0-04`,`WML-204`],specItems:[`WML-C-33`,`WML-C-41`,`WML-C-43`],initial:{state:{activeCardId:`controls`,focusedLinkIndex:0,focusedInputEditName:null},render:{textIncludes:[`AHMED`,`****`,`Verify PIN variable`,`Jordan`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:null}}},{action:{type:`type-text`,text:`x`},expect:{state:{focusedLinkIndex:1,focusedInputEditName:`Pin`,focusedInputEditValue:`1234`},traceKinds:[`INPUT_EDIT_START`]}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`123`}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`12`}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`1`}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:``}}},{action:{type:`type-text`,text:`ab`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`ab`},render:{textIncludes:[`**`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`ab`},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_REJECT`],statusIncludes:`Pin: Characters not allowed in this field.`}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`a`}}},{action:{type:`keyboard`,key:`Backspace`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:``}}},{action:{type:`type-text`,text:`987`},expect:{state:{focusedInputEditName:`Pin`,focusedInputEditValue:`987`},render:{textIncludes:[`***`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:null,focusedInputEditValue:null},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_REJECT`,`INPUT_EDIT_COMMIT`],render:{textIncludes:[`***`]}}},{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:2}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`proof`,focusedLinkIndex:0},render:{textIncludes:[`Committed PIN:`,`PinProof: 987`,`DollarProof: $987`,`MissingProof: prepost`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="controls" title="WML Controls">
    <do type="accept"><noop/></do>
    <p>
      <fieldset title="Account controls">
        User:
        <input
          name="UserName"
          title="User name"
          type="text"
          value="AHMED"
          size="12"
          maxlength="24"
          tabindex="1"
          accesskey="1"
        />
        <br/>
        PIN:
        <input
          name="Pin"
          title="Numeric PIN"
          type="password"
          value="1234"
          format="4N"
          emptyok="false"
          size="4"
          maxlength="4"
          tabindex="2"
          accesskey="2"
        />
        <br/>
        <a href="#proof">Verify PIN variable</a>
        <br/>
        Country:
        <select
          name="Country"
          title="Country"
          multiple="false"
          iname="CountryIndex"
          ivalue="1"
          tabindex="3"
        >
          <option value="Jordan" title="Jordan">Jordan</option>
          <option value="France" title="France">France</option>
          <option value="Germany" title="Germany">Germany</option>
        </select>
      </fieldset>
    </p>
  </card>
  <card id="proof" title="PIN Variable Proof">
    <p>Committed PIN:</p>
    <p><input name="PinProof" value="$(Pin)" format="4N"/></p>
    <p><input name="DollarProof" value="$$$(Pin)"/></p>
    <p><input name="MissingProof" value="pre$(Missing)post"/></p>
  </card>
</wml>
`},{key:`wml204SelectSemantics`,label:`WML 1.3 Select Semantics`,description:`Source-derived nested optgroup traversal, single-select initialization, and user-commit behavior with name and iname variables.`,goal:`Verify that ignored optgroup hierarchy still processes options in document order, ivalue preselection initializes both result variables, and a committed user choice updates them deterministically.`,workItems:[`R0-04`,`C5-05`,`WML-204`],specItems:[`WML-C-41`,`WML-C-43`],testingAc:[`Load the example and confirm nested optgroup children are processed and France is initially selected from ivalue 2.`,`Confirm nextCard is initialized to France and nextCardIndex is initialized to 2.`,`Confirm the following input initializes from nextCard, proving select-before-input document order.`,`Begin select editing, move once to Germany, and confirm the draft does not change the committed variable.`,`Commit Germany and confirm its vdata value remains raw while its onpick HREF escapes reserved characters.`],flows:[{id:`initialization-and-user-commit`,title:`Select initialization and committed user state stay deterministic`,target:`host-sample`,workItems:[`R0-04`,`C5-05`,`WML-204`],specItems:[`WML-C-41`,`WML-C-43`],initial:{state:{activeCardId:`select-semantics`,focusedLinkIndex:0,nextCardVar:`France`,externalNavigationIntent:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`select-semantics`,focusedLinkIndex:0,nextCardVar:`France`},traceKinds:[`SELECT_EDIT_START`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`select-semantics`,focusedLinkIndex:0,nextCardVar:`France`}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`select-semantics`,focusedLinkIndex:0,nextCardVar:`A B/C?D=E&F`,externalNavigationIntent:`http://local.test/choose/A%20B%2FC%3FD%3DE%26F`},traceKinds:[`SELECT_EDIT_START`,`SELECT_EDIT_COMMIT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="select-semantics" title="Select Semantics">
    <p>
      Destination:
      <select
        name="nextCard"
        iname="nextCardIndex"
        ivalue="2"
        title="Destination"
      >
        <optgroup title="Destinations">
          <option value="Jordan">Jordan</option>
          <optgroup title="Europe">
            <option value="France">France</option>
            <option value="$(route)" onpick="/choose/$(route)">Germany</option>
          </optgroup>
        </optgroup>
      </select>
      <input name="selectionProof" value="$(nextCard)"/>
      <input name="route" value="A B/C?D=E&amp;F"/>
    </p>
  </card>
</wml>
`},{key:`wml205ErrorRecovery`,label:`WML 1.3 Deterministic Error Recovery`,description:`Alternate-DTD extensions recover deterministically, while failed external fetch and access-control tasks preserve the invoking card and pending intent.`,goal:`Verify recoverable content remains navigable and host task failures are visible without partially committing a deck transition.`,workItems:[`WML-205`],specItems:[`WML-C-16`,`WML-C-17`,`WML-C-18`,`WML-C-29`],testingAc:[`Load the example and confirm recognized content nested in the vendor wrapper remains visible.`,`Confirm supported metadata coexists with the recovered vendor extension.`,`Activate Recovery proof and confirm deterministic navigation reaches the proof card.`,`Activate Missing target in network mode and confirm the fetch failure is reported while the invoking card, render, and pending intent remain unchanged.`,`Activate Restricted target in network mode and confirm access denial is reported while the invoking card, render, and pending intent remain unchanged.`],flows:[{id:`alternate-dtd-content-recovery`,title:`Alternate-DTD extension content recovers without losing navigation`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-205`],specItems:[`WML-C-16`,`WML-C-17`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null},render:{textIncludes:[`Before extension.`,`Recovered extension content.`,`After extension.`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`proof`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Recovered content stayed deterministic and navigable.`]}}}]},{id:`fetch-failure-preserves-invoking-task-state`,title:`A failed external fetch notifies the user without committing task state`,target:`waves-browser`,setup:{runMode:`network`},workItems:[`WML-205`],specItems:[`WML-C-16`,`WML-C-18`,`WML-C-29`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null},session:{runMode:`network`,navigationStatus:`loaded`,finalUrl:`http://fixtures.test/examples/wml205ErrorRecovery.wml`},render:{textIncludes:[`Recovered extension content.`,`Missing target`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:null},traceKinds:[`KEY`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:`http://fixtures.test/examples/wml205MissingTarget.wml`},traceKinds:[`KEY`,`ACTION_EXTERNAL`],session:{navigationStatus:`error`,finalUrl:`http://fixtures.test/examples/wml205ErrorRecovery.wml`},statusIncludes:`Fetch failed:`,render:{textIncludes:[`Recovered extension content.`,`Missing target`]}}}]},{id:`access-denial-preserves-invoking-task-state`,title:`Destination access denial notifies the user without committing task state`,target:`waves-browser`,setup:{runMode:`network`},workItems:[`WML-205`],specItems:[`WML-C-16`,`WML-C-18`,`WML-C-29`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null},session:{runMode:`network`,navigationStatus:`loaded`,finalUrl:`http://fixtures.test/examples/wml205ErrorRecovery.wml`},render:{textIncludes:[`Recovered extension content.`,`Restricted target`]}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1,externalNavigationIntent:null}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2,externalNavigationIntent:null},traceKinds:[`KEY`,`KEY`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:2,externalNavigationIntent:`http://fixtures.test/examples/wml202TemplateShadowing.wml`},traceKinds:[`KEY`,`ACTION_EXTERNAL`],session:{navigationStatus:`error`,finalUrl:`http://fixtures.test/examples/wml205ErrorRecovery.wml`},statusIncludes:`Deck parse failed: Deck access denied for referring URI`,render:{textIncludes:[`Recovered extension content.`,`Restricted target`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//VENDOR//DTD WML 1.3 PLUS//EN"
  "http://vendor.test/wml13-plus.dtd">
<wml>
  <head>
    <meta name="vendor-mode" content="training"/>
  </head>
  <card id="home">
    <p>
      Before extension.
      <vendor:panel data-mode="compact">
        Recovered extension content.
        <a href="#proof">Recovery proof</a>
        <a href="http://fixtures.test/examples/wml205MissingTarget.wml">Missing target</a>
        <a href="http://fixtures.test/examples/wml202TemplateShadowing.wml">Restricted target</a>
      </vendor:panel>
      After extension.
    </p>
  </card>
  <card id="proof">
    <p>Recovered content stayed deterministic and navigable.</p>
  </card>
</wml>
`},{key:`wml301CardTableBoundaries`,label:`WML-301 Card and Table Boundaries`,description:`Exercises leading, middle, trailing, and adjacent tables across fragment navigation and BACK.`,goal:`Verify WML 1.3 source-required card/table line boundaries without disturbing card order or history.`,workItems:[`WML-301`],specItems:[`WML-CL-CARD-TABLE-BOUNDARIES`,`WML-CL-CARD-CONTENT-ORDER`,`WML-CL-CARD-ID-FRAGMENT`,`WML-CL-NAVIGATION-REFERENCE-MODEL`],testingAc:[`Confirm a middle table has distinct content lines before and after it.`,`Confirm leading and trailing tables do not receive an extra outer boundary at the card edge.`,`Navigate through the table cards and use BACK to confirm the prior card is restored.`],flows:[{id:`card-table-boundaries-and-cross-card-navigation`,title:`Card table boundaries remain stable across fragment navigation`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-301`],specItems:[`WML-CL-CARD-TABLE-BOUNDARIES`,`WML-CL-CARD-CONTENT-ORDER`,`WML-CL-CARD-ID-FRAGMENT`,`WML-CL-NAVIGATION-REFERENCE-MODEL`],initial:{state:{activeCardId:`middle`,focusedLinkIndex:0,externalNavigationIntent:null},render:{textIncludes:[`Before`,`Middle table`,`After`,`Leading case`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`leading`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Leading table`,`After leading`,`Trailing case`]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`trailing`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Before trailing`,`Trailing table`]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`adjacent`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`First table`,`Second table`]}}},{action:{type:`back`},expect:{state:{activeCardId:`trailing`,focusedLinkIndex:0},render:{textIncludes:[`Before trailing`,`Trailing table`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="middle">
    <p>
      Before
      <table columns="1"><tr><td>Middle table</td></tr></table>
      After
      <a href="#leading">Leading case</a>
    </p>
  </card>
  <card id="leading">
    <p>
      <table columns="1"><tr><td>Leading table</td></tr></table>
      After leading
      <a href="#trailing">Trailing case</a>
    </p>
  </card>
  <card id="trailing">
    <do type="accept" label="Adjacent"><go href="#adjacent"/></do>
    <p>
      Before trailing
      <table columns="1"><tr><td>Trailing table</td></tr></table>
    </p>
  </card>
  <card id="adjacent">
    <p>
      <table columns="1"><tr><td>First table</td></tr></table>
      <table columns="1"><tr><td>Second table</td></tr></table>
    </p>
  </card>
</wml>
`},{key:`wml301ContextHistoryFresh`,label:`WML-301 Fresh Context Target`,description:`Supporting newcontext destination for the WML-301 executable network story.`,goal:`Demonstrate that destination newcontext clears variables and prior navigation history.`,workItems:[`WML-301`],specItems:[`WML-CL-CARD-CONTEXT-ATTRIBUTE`,`WML-CL-CONTEXT-SINGLE-SCOPE`,`WML-CL-CONTEXT-STATE-MEMBERS`,`WML-CL-GO-HISTORY-PUSH`],testingAc:[`Loaded by the WML-301 context/history story as a deterministic supporting resource.`],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="fresh" newcontext="true">
    <p>Fresh context value: $(contextValue).</p>
  </card>
</wml>
`},{key:`wml301ContextHistoryTarget`,label:`WML-301 Context and History Target`,description:`Supporting destination deck for the WML-301 executable network story.`,goal:`Expose preserved context after forward entry across a deck boundary.`,workItems:[`WML-301`],specItems:[`WML-CL-CONTEXT-STATE-MEMBERS`,`WML-CL-GO-HISTORY-PUSH`,`WML-CL-HISTORY-DUPLICATE-PUSH`,`WML-CL-NAVIGATION-REFERENCE-MODEL`],testingAc:[`Loaded by the WML-301 context/history story as a deterministic supporting resource.`],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="fallback">
    <p>Fragment fallback card.</p>
  </card>
  <card id="target">
    <onevent type="onenterforward">
      <refresh><setvar name="entryDirection" value="forward"/></refresh>
    </onevent>
    <p>
      Target context: $(contextValue). Entry: $(entryDirection).
    </p>
  </card>
</wml>
`},{key:`wml301ContextHistory`,label:`WML-301 Context and History`,description:`Repeats the active card, crosses a deck boundary, restores both duplicate entries, and enters a newcontext destination.`,goal:`Verify browser-context preservation/reset, fragment selection, duplicate history pushes, and forward/back process order.`,workItems:[`WML-301`],specItems:[`WML-CL-CARD-CONTEXT-ATTRIBUTE`,`WML-CL-CARD-ID-FRAGMENT`,`WML-CL-CONTEXT-SINGLE-SCOPE`,`WML-CL-CONTEXT-STATE-MEMBERS`,`WML-CL-EXTERNAL-NAVIGATION-NEW-CONTEXT`,`WML-CL-GO-FRAGMENT-FALLBACK`,`WML-CL-GO-HISTORY-PUSH`,`WML-CL-HISTORY-DUPLICATE-PUSH`,`WML-CL-HISTORY-STACK-MODEL`,`WML-CL-NAVIGATION-REFERENCE-MODEL`],testingAc:[`Follow the same-card link, then enter a second deck and confirm the source context variable is visible after onenterforward processing.`,`Press Back twice and confirm both request-shaped source entries are restored in order across the deck boundary.`,`Follow the newcontext link and confirm the variable and previous history are cleared.`],flows:[{id:`cross-deck-context-duplicate-history-and-reset`,title:`Cross-deck context survives forward/back traversal and newcontext resets history`,target:`waves-browser`,setup:{runMode:`network`},workItems:[`WML-301`],specItems:[`WML-CL-CARD-CONTEXT-ATTRIBUTE`,`WML-CL-CARD-ID-FRAGMENT`,`WML-CL-CONTEXT-SINGLE-SCOPE`,`WML-CL-CONTEXT-STATE-MEMBERS`,`WML-CL-EXTERNAL-NAVIGATION-NEW-CONTEXT`,`WML-CL-GO-FRAGMENT-FALLBACK`,`WML-CL-GO-HISTORY-PUSH`,`WML-CL-HISTORY-DUPLICATE-PUSH`,`WML-CL-HISTORY-STACK-MODEL`,`WML-CL-NAVIGATION-REFERENCE-MODEL`],initial:{state:{activeCardId:`source`,focusedLinkIndex:0,externalNavigationIntent:null},session:{runMode:`network`,navigationStatus:`loaded`,finalUrl:`http://fixtures.test/examples/wml301ContextHistory.wml`}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`source`,focusedLinkIndex:0},traceKinds:[`ACTION_FRAGMENT`],session:{finalUrl:`http://fixtures.test/examples/wml301ContextHistory.wml`}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`source`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`target`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`ACTION_EXTERNAL`,`LOAD_DECK`,`ACTION_REFRESH`],session:{finalUrl:`http://fixtures.test/examples/wml301ContextHistoryTarget.wml`},render:{textIncludes:[`Target context: kept. Entry: forward.`]}}},{action:{type:`back`},expect:{state:{activeCardId:`source`,focusedLinkIndex:0},session:{finalUrl:`http://fixtures.test/examples/wml301ContextHistory.wml`}}},{action:{type:`back`},expect:{state:{activeCardId:`source`,focusedLinkIndex:0},session:{finalUrl:`http://fixtures.test/examples/wml301ContextHistory.wml`}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`source`,focusedLinkIndex:1}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`source`,focusedLinkIndex:2}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`fresh`,focusedLinkIndex:0},session:{finalUrl:`http://fixtures.test/examples/wml301ContextHistoryFresh.wml`},render:{textIncludes:[`Fresh context value: .`]}}},{action:{type:`back`},expect:{state:{activeCardId:`fresh`,focusedLinkIndex:0},statusIncludes:`no back history`}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="source">
    <onevent type="onenterforward">
      <refresh><setvar name="contextValue" value="kept"/></refresh>
    </onevent>
    <p>
      <a href="#source">Repeat source card</a>
      <a href="wml301ContextHistoryTarget.wml#target">Open target</a>
      <a href="wml301ContextHistoryFresh.wml#fresh">Reset context</a>
    </p>
  </card>
</wml>
`},{key:`wml302VariableSubstitution`,label:`WML-302 Variable Store and Substitution`,description:`Exercises task-snapshot setvars, literal-dollar handling, text and HREF substitution, context persistence, and prev assignment order.`,goal:`Verify that WML variables are resolved from stable task snapshots and remain engine-owned across render and navigation.`,workItems:[`WML-302`],specItems:[`WML-C-07`,`WML-C-12`,`WML-C-18`,`WML-C-29`,`WML-C-38`,`WML-C-52`,`RQ-RMK-002`,`RQ-RMK-003`,`RQ-RMK-005`],testingAc:[`Press Enter on home; the go task snapshots all setvars, reaches display, and renders the substituted greeting plus literal and undefined-dollar cases.`,`Follow the substituted link target to final; the same browser context preserves the greeting.`,`Press Back on final; the WML prev task applies Return before restoring display.`],flows:[{id:`host-variable-snapshot-substitution-and-prev`,title:`Host sample preserves WML variable snapshot and prev ordering`,target:`host-sample`,workItems:[`WML-302`],specItems:[`WML-C-07`,`WML-C-12`,`WML-C-18`,`WML-C-29`,`WML-C-38`,`WML-C-52`,`RQ-RMK-002`,`RQ-RMK-003`,`RQ-RMK-005`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`display`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`final`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`display`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK_OVERRIDE`,`ACTION_PREV`,`ACTION_BACK`]}}]},{id:`waves-variable-snapshot-substitution-and-prev`,title:`Waves preserves WML variable snapshot and prev ordering`,target:`waves-browser`,workItems:[`WML-302`],specItems:[`WML-C-07`,`WML-C-12`,`WML-C-18`,`WML-C-29`,`WML-C-38`,`WML-C-52`,`RQ-RMK-002`,`RQ-RMK-003`,`RQ-RMK-005`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},render:{textIncludes:[`Press Enter to snapshot variables.`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`display`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_FRAGMENT`],render:{textIncludes:[`Greeting: A B.`,`Dollar: $.`,`Undefined: prepost.`,`Open final`]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`final`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Variables persisted: A B.`]}}},{action:{type:`back`},expect:{state:{activeCardId:`display`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK_OVERRIDE`,`ACTION_PREV`,`ACTION_BACK`],render:{textIncludes:[`Return: back.`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <do type="accept">
      <go href="#display">
        <setvar name="Greeting" value="A B"/>
        <setvar name="Route" value="final"/>
        <setvar name="First" value="new"/>
        <setvar name="Copied" value="$(First)"/>
      </go>
    </do>
    <p>Press Enter to snapshot variables.</p>
  </card>

  <card id="display">
    <p>
      Greeting: $(Greeting:noesc).
      Dollar: $$.
      Undefined: pre$(Missing)post.
      Snapshot: pre$(Copied)post.
      Return: $(Return).
      <a href="#$(Route)">Open $(Route:noesc)</a>
    </p>
  </card>

  <card id="final">
    <do type="prev">
      <prev><setvar name="Return" value="back"/></prev>
    </do>
    <p>Variables persisted: $(Greeting:noesc).</p>
  </card>
</wml>
`},{key:`wml303ActionsSoftkeys`,label:`WML-303 Actions and Softkey Precedence`,description:`Exercises deterministic BACK activation across optional, card, template, and noop-masked do bindings.`,goal:`Verify WML-owned action identity and precedence before the host falls back to intrinsic history.`,workItems:[`WML-303`],specItems:[`WML-C-08`,`WML-C-18`,`WML-C-26`,`WML-C-35`,`WML-C-38`,`WML-C-47`,`RQ-WAE-017`],testingAc:[`Follow First precedence and press Back; the first active card do type prev reaches card-wins.`,`Follow Noop mask and press Back; the card noop masks the matching template do and intrinsic history returns home.`,`Run both paths through the host sample and Waves browser story targets.`],flows:[{id:`host-card-first-prev-precedence`,title:`Host sample BACK uses the first active card prev binding`,target:`host-sample`,workItems:[`WML-303`],specItems:[`WML-C-08`,`WML-C-18`,`WML-C-26`,`WML-C-38`,`WML-C-47`,`RQ-WAE-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`ordered`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`card-wins`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK_OVERRIDE`,`ACTION_FRAGMENT`]}}]},{id:`host-noop-mask-falls-back-to-history`,title:`Host sample noop mask suppresses template prev before intrinsic BACK`,target:`host-sample`,workItems:[`WML-303`],specItems:[`WML-C-08`,`WML-C-18`,`WML-C-35`,`WML-C-38`,`WML-C-47`,`RQ-WAE-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`masked`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}}]},{id:`waves-card-first-prev-precedence`,title:`Waves BACK uses the engine-selected first active card prev binding`,target:`waves-browser`,workItems:[`WML-303`],specItems:[`WML-C-08`,`WML-C-18`,`WML-C-26`,`WML-C-38`,`WML-C-47`,`RQ-WAE-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`ordered`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`card-wins`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK_OVERRIDE`,`ACTION_FRAGMENT`]}}]},{id:`waves-noop-mask-falls-back-to-history`,title:`Waves BACK honors noop masking before intrinsic history`,target:`waves-browser`,workItems:[`WML-303`],specItems:[`WML-C-08`,`WML-C-18`,`WML-C-35`,`WML-C-38`,`WML-C-47`,`RQ-WAE-017`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`masked`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <template>
    <do name="back" type="prev" label="Template back">
      <go href="#template-wins"/>
    </do>
  </template>

  <card id="home">
    <p>
      WML action precedence.
      <a href="#ordered">First precedence</a>
      <a href="#masked">Noop mask</a>
    </p>
  </card>

  <card id="ordered">
    <do name="optional-prev" type="prev" label="Optional" optional="true">
      <go href="#optional-wins"/>
    </do>
    <do name="card-first" type="prev" label="Card back">
      <go href="#card-wins"/>
    </do>
    <do name="card-second" type="prev" label="Second card back">
      <go href="#second-wins"/>
    </do>
    <p>Back resolves the first active card binding.</p>
  </card>

  <card id="masked">
    <do name="back" type="prev"><noop/></do>
    <p>Back ignores the masked template action and pops history.</p>
  </card>

  <card id="card-wins"><p>First card BACK binding won.</p></card>
  <card id="second-wins"><p>The second card binding must not win.</p></card>
  <card id="template-wins"><p>The template binding must not win.</p></card>
  <card id="optional-wins"><p>The optional binding must not be presented.</p></card>
</wml>
`},{key:`wml304RequestIntent`,label:`WML-304 Request Intent Contract`,description:`Captures the bounded WML go request intent without performing network fetch or transport serialization.`,goal:`Verify method, ordered postfields, referer opt-in, no-cache, enctype, charset, and same-deck classification at the engine boundary.`,workItems:[`WML-304`],specItems:[`WML-CL-HISTORY-POST-REPLAY`,`WML-CL-POSTFIELD-STRUCTURE`,`WML-CL-POSTFIELD-REQUEST-PAIR`,`WML-CL-GO-STRUCTURE`,`WML-CL-GO-INTERNAL-POSTFIELD-SUPPRESSION`,`WML-CL-GO-REFERER`,`WML-CL-GO-METHOD`,`WML-CL-GO-NO-CACHE`,`WML-CL-GO-ENCTYPE-SUPPORT`,`WML-CL-GO-PART-CONTENT-TYPE`,`WML-CL-GO-ACCEPT-CHARSET`,`WML-CL-GO-SUBMISSION-ORDER`,`WML-CL-GO-GET-QUERY-MERGE`,`WML-CL-GO-POST-CONTENT-TYPE-CHARSET`,`WML-CL-GO-FORM-URLENCODING`],testingAc:[`Activate Submit and inspect the ordered POST request intent emitted by the engine.`,`Confirm sendreferer, no-cache, enctype, accept-charset, and same-deck values are serialized identically for native and WASM hosts.`,`Confirm the transport fixture independently covers GET query merge, both POST encodings, and typed POST history replay without moving serialization into the engine.`],flows:[{id:`host-wml-304-request-intent`,title:`Host sample captures the bounded ordered WML go request intent`,target:`host-sample`,workItems:[`WML-304`],specItems:[`WML-CL-HISTORY-POST-REPLAY`,`WML-CL-POSTFIELD-STRUCTURE`,`WML-CL-POSTFIELD-REQUEST-PAIR`,`WML-CL-GO-STRUCTURE`,`WML-CL-GO-INTERNAL-POSTFIELD-SUPPRESSION`,`WML-CL-GO-REFERER`,`WML-CL-GO-METHOD`,`WML-CL-GO-NO-CACHE`,`WML-CL-GO-ENCTYPE-SUPPORT`,`WML-CL-GO-PART-CONTENT-TYPE`,`WML-CL-GO-ACCEPT-CHARSET`,`WML-CL-GO-SUBMISSION-ORDER`,`WML-CL-GO-GET-QUERY-MERGE`,`WML-CL-GO-POST-CONTENT-TYPE-CHARSET`,`WML-CL-GO-FORM-URLENCODING`],initial:{state:{activeCardId:`home`,externalNavigationIntent:null,externalNavigationRequestPolicy:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,externalNavigationIntent:`http://local.test/submit`,externalNavigationRequestPolicy:{cacheControl:`no-cache`,refererUrl:`http://local.test/deck.wml`,postContext:{sameDeck:!1,contentType:`application/x-www-form-urlencoded`,payload:`first=one&second=two`},requestIntent:{method:`post`,enctype:`application/x-www-form-urlencoded`,sendReferer:!0,acceptCharset:`utf-8`,sameDeck:!1,postFields:[{name:`first`,value:`one`},{name:`second`,value:`two`}]}}},traceKinds:[`KEY`,`ACTION_ACCEPT`,`ACTION_EXTERNAL`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <do type="accept" label="Submit">
      <go href="/submit" method="post" sendreferer="true"
          cache-control="no-cache" accept-charset="utf-8">
        <postfield name="first" value="one"/>
        <postfield name="second" value="two"/>
      </go>
    </do>
    <p>Activate Submit to capture the WML request intent.</p>
  </card>
</wml>
`},{key:`wml305TimerLifecycle`,label:`WML-305 Native Timer Lifecycle`,description:`Exercises named WML timer initialization, refresh resume, exit persistence, expiry, and host wakeup boundaries.`,goal:`Verify native timer semantics stay deterministic through the production WASM host and Waves browser adapters.`,workItems:[`WML-305`],specItems:[`WML-CL-GO-TIMER-THEN-DISPLAY`,`WML-CL-REFRESH-TIMER-RESTART`,`WML-CL-TIMER-EVENT-TRANSITION`,`WML-CL-TIMER-INITIAL-VALUE-PRECEDENCE`,`WML-CL-TIMER-NAME-PERSISTENCE`,`WML-CL-TIMER-REFRESH-RESUME`,`WML-CL-TIMER-START-STOP`,`WML-CL-TIMER-UNITS`],testingAc:[`Run the refresh path and confirm the timer restarts from the refresh assignment before expiring at zero.`,`Run the exit path and confirm the current timer value is persisted in tenths on the destination card.`,`Confirm host snapshots expose the exact remaining native-timer wakeup delay.`],flows:[{id:`host-refresh-resume-and-expire`,title:`Host sample refreshes a named timer and dispatches at one-to-zero`,target:`host-sample`,workItems:[`WML-305`],specItems:[`WML-CL-GO-TIMER-THEN-DISPLAY`,`WML-CL-REFRESH-TIMER-RESTART`,`WML-CL-TIMER-EVENT-TRANSITION`,`WML-CL-TIMER-INITIAL-VALUE-PRECEDENCE`,`WML-CL-TIMER-NAME-PERSISTENCE`,`WML-CL-TIMER-REFRESH-RESUME`,`WML-CL-TIMER-START-STOP`,`WML-CL-TIMER-UNITS`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-timer`,focusedLinkIndex:0,nextTimerWakeupMs:500},traceKinds:[`ACTION_FRAGMENT`,`TIMER_START`]}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`refresh-timer`,nextTimerWakeupMs:400},traceKinds:[`TIMER_TICK`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-timer`,nextTimerWakeupMs:200},traceKinds:[`ACTION_REFRESH`,`TIMER_PERSIST`,`TIMER_STOP`,`TIMER_START`]}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`refresh-timer`,nextTimerWakeupMs:100}}},{action:{type:`tick`,ms:100},expect:{state:{activeCardId:`expired`},traceKinds:[`TIMER_TICK`,`TIMER_PERSIST`,`TIMER_EXPIRE`,`ACTION_ONTIMER`,`ACTION_FRAGMENT`]}}]},{id:`waves-refresh-resume-and-expire`,title:`Waves refreshes a named timer through deterministic host wakeups`,target:`waves-browser`,workItems:[`WML-305`],specItems:[`WML-CL-GO-TIMER-THEN-DISPLAY`,`WML-CL-REFRESH-TIMER-RESTART`,`WML-CL-TIMER-EVENT-TRANSITION`,`WML-CL-TIMER-INITIAL-VALUE-PRECEDENCE`,`WML-CL-TIMER-NAME-PERSISTENCE`,`WML-CL-TIMER-REFRESH-RESUME`,`WML-CL-TIMER-START-STOP`,`WML-CL-TIMER-UNITS`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-timer`,nextTimerWakeupMs:500},traceKinds:[`ACTION_FRAGMENT`,`TIMER_START`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`refresh-timer`,nextTimerWakeupMs:200},traceKinds:[`ACTION_REFRESH`,`TIMER_PERSIST`,`TIMER_STOP`,`TIMER_START`]}},{action:{type:`key`,key:`up`},expect:{state:{activeCardId:`expired`},traceKinds:[`TIMER_EXPIRE`,`ACTION_ONTIMER`,`ACTION_FRAGMENT`],render:{textIncludes:[`Expired at 0.`]}}}]},{id:`waves-exit-persists-current-value`,title:`Waves persists a named timer when its card exits`,target:`waves-browser`,workItems:[`WML-305`],specItems:[`WML-CL-GO-TIMER-THEN-DISPLAY`,`WML-CL-TIMER-INITIAL-VALUE-PRECEDENCE`,`WML-CL-TIMER-NAME-PERSISTENCE`,`WML-CL-TIMER-START-STOP`,`WML-CL-TIMER-UNITS`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`exit-timer`,nextTimerWakeupMs:500},traceKinds:[`ACTION_FRAGMENT`,`TIMER_START`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`persisted`},traceKinds:[`ACTION_FRAGMENT`,`TIMER_PERSIST`,`TIMER_STOP`],render:{textIncludes:[`Persisted timer value: 5.`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      WML timer lifecycle.
      <a href="#refresh-timer">Refresh lifecycle</a>
      <a href="#exit-timer">Exit persistence</a>
    </p>
  </card>

  <card id="refresh-timer">
    <onevent type="ontimer"><go href="#expired"/></onevent>
    <timer name="remaining" value="5"/>
    <do type="accept" label="Refresh timer">
      <refresh><setvar name="remaining" value="2"/></refresh>
    </do>
    <p>Press Enter after one tick to refresh the timer.</p>
  </card>

  <card id="exit-timer">
    <timer name="saved" value="5"/>
    <p><a href="#persisted">Leave timer card</a></p>
  </card>

  <card id="expired"><p>Expired at $(remaining).</p></card>
  <card id="persisted"><p>Persisted timer value: $(saved).</p></card>
</wml>
`},{key:`wml306PolicyRecovery`,label:`WML 1.3 Access and Failure Policy`,description:`Exercises alternate-DTD recovery and a failed task that must remain atomic while the host presents bounded error copy.`,goal:`Verify recognized content remains usable and a missing fragment cannot partially mutate or navigate the invoking card.`,workItems:[`WML-306`],specItems:[`WML-C-14`,`WML-C-16`,`WML-C-17`,`WML-C-21`],testingAc:[`Load the example and confirm the recognized text nested in the vendor wrapper remains visible.`,`Activate Failure policy and confirm the failure-policy card becomes active.`,`Press Select again and confirm the card remains active while the host reports only the safe task-failure message.`],flows:[{id:`unknown-dtd-and-atomic-task-failure`,title:`Unknown DTD content recovers and failed tasks expose bounded host copy`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-306`],specItems:[`WML-C-14`,`WML-C-16`,`WML-C-17`,`WML-C-21`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,externalNavigationIntent:null},render:{textIncludes:[`Before vendor policy.`,`Recognized content remains available.`,`After vendor policy.`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`failure`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Failed actions keep this card active.`]}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`failure`,focusedLinkIndex:0,externalNavigationIntent:null},traceKinds:[`ACTION_ACCEPT`,`ACTION_FRAGMENT`],statusIncludes:`The requested page action could not be completed.`,render:{textIncludes:[`Failed actions keep this card active.`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//VENDOR//DTD WML 1.3 POLICY//EN"
  "http://vendor.test/wml13-policy.dtd">
<wml>
  <card id="home">
    <p>
      Before vendor policy.
      <vendor:policy mode="constrained">
        Recognized content remains available.
        <a href="#failure">Failure policy</a>
      </vendor:policy>
      After vendor policy.
    </p>
  </card>
  <card id="failure">
    <do type="accept">
      <go href="#missing">
        <setvar name="PrivateState" value="must-roll-back"/>
      </go>
    </do>
    <p>Failed actions keep this card active.</p>
  </card>
</wml>
`},{key:`wml307TextEntities`,label:`WML Text Encoding and Entities`,description:`Load UTF-8 WML containing named and numeric references and a conflicting in-deck charset hint.`,goal:`Verify that character references resolve to Unicode and escaped text remains literal.`,workItems:[`WML-307`],specItems:[`WML-CL-ENTITY-FORMS`,`WML-CL-ENTITY-UNICODE-IDENTITY`],testingAc:[`Confirm the deck displays Café, Į, and the literal text &quot;.`,`Follow Next and confirm the destination card displays Done.`],flows:[{id:`textual-wml-entity-render`,title:`WML character references resolve once and preserve Unicode`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-307`],specItems:[`WML-CL-ENTITY-FORMS`,`WML-CL-ENTITY-UNICODE-IDENTITY`],initial:{state:{activeCardId:`main`},render:{textIncludes:[`Café ĮĮ &quot;`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`},render:{textIncludes:[`Done`]}}}]}],wml:`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <head><meta http-equiv="Content-Type" content="text/vnd.wap.wml; charset=US-ASCII"/></head>
  <card id="main">
    <p>Café &#302;&#x12E; &amp;quot;</p>
    <p><a href="#next">Next</a></p>
  </card>
  <card id="next">
    <onevent type="onenterforward">
      <refresh><setvar name="entityProbe" value="&quot;&amp;&apos;&lt;&gt;A&nbsp;B&shy;C&#302;&#x12E;&amp;quot;"/></refresh>
    </onevent>
    <p>Done</p>
  </card>
</wml>
`},{key:`wml308InputTitle`,label:`WML 1.3 Input Titles`,description:`A field title evaluates WML variables while input edits still update the named variable.`,goal:`Verify the presented input title follows runtime state and the password field stays masked.`,workItems:[`WML-308`],specItems:[`WML-C-33`,`WML-CL-INPUT-TITLE-PRESENTATION`],testingAc:[`View the City field and the masked Access code field.`,`Append X to Caption and commit; verify CityX is now the second field's label.`,`Edit the second field and verify its label remains CityX.`],flows:[{id:`waves-input-title-follows-committed-variable`,title:`Waves displays evaluated input titles and edits the named variable`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WML-308`],specItems:[`WML-C-33`,`WML-CL-INPUT-TITLE-PRESENTATION`],initial:{state:{activeCardId:`form`,focusedLinkIndex:0},render:{textIncludes:[`[Caption: City]`,`[City: Oslo]`,`[Access code: ****]`]}},steps:[{action:{type:`type-text`,text:`X`},expect:{state:{focusedInputEditName:`Caption`,focusedInputEditValue:`CityX`},render:{textIncludes:[`[Caption: CityX]`,`[City: Oslo]`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:null},traceKinds:[`INPUT_EDIT_START`,`INPUT_EDIT_COMMIT`],render:{textIncludes:[`[CityX: Oslo]`]}}},{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1}}},{action:{type:`type-text`,text:`Y`},expect:{state:{focusedInputEditName:`Place`,focusedInputEditValue:`OsloY`},render:{textIncludes:[`[CityX: OsloY]`]}}},{action:{type:`keyboard`,key:`Enter`},expect:{state:{focusedInputEditName:null},render:{textIncludes:[`[CityX: OsloY]`,`[Access code: ****]`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="form" title="Input titles">
    <p><input name="Caption" value="City"/></p>
    <p><input name="Place" title="$(Caption)" value="Oslo"/></p>
    <p><input name="Pin" title="Access code" type="password" value="1234" format="4N"/></p>
    <p><input name="Fallback" title="$(Missing)"/></p>
    <p><input name="Plain"/></p>
  </card>
</wml>
`},{key:`wml309FrameAffordances`,label:`WML-309 Frame Affordances`,description:`Exercises the canonical engine presentation frame for ordered active do affordances and frame-bound action dispatch.`,goal:`Verify that active do elements are exposed once with stable action identifiers and best-effort labels while optional and noop-masked actions stay absent.`,workItems:[`WML-309`,`WBP-06`,`F0-01`],specItems:[`WML-C-26`,`RQ-RMK-002`,`WML-CL-DO-ACTIVE-VISIBILITY`,`WML-CL-DO-LABEL-BEST-EFFORT`,`WML-CL-DO-UNIQUE-WIDGET`],testingAc:[`The initial frame exposes Open Ada, the accept fallback label, and template Help Ada in deterministic order.`,`The first accept action is the logical primary control and later actions remain task affordances.`,`Activating do:alternate through the current frame identifier reaches the second card.`,`Optional and noop-masked do elements never appear as affordances.`],flows:[{id:`host-frame-affordance-contract`,title:`Host sample consumes ordered frame affordances and activates one by stable id`,target:`host-sample`,workItems:[`WML-309`,`WBP-06`,`F0-01`],specItems:[`WML-C-26`,`RQ-RMK-002`,`WML-CL-DO-ACTIVE-VISIBILITY`,`WML-CL-DO-LABEL-BEST-EFFORT`,`WML-CL-DO-UNIQUE-WIDGET`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0},frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`home`,affordances:[{actionId:`do:open`,label:`Open Ada`,source:`card-do`,control:`primary`,enabled:!0},{actionId:`do:alternate`,label:`accept`,source:`card-do`,control:`task`,enabled:!0},{actionId:`do:template-help`,label:`Help Ada`,source:`template-do`,control:`task`,enabled:!0}]}},steps:[{action:{type:`activate-action`,actionId:`do:alternate`},expect:{state:{activeCardId:`second`,focusedLinkIndex:0},traceKinds:[`ACTION_AFFORDANCE`,`ACTION_FRAGMENT`],frame:{contractVersion:3,profileId:`class-c-reference`,cardId:`second`,affordances:[{actionId:`do:template-help`,label:`Help Ada`,source:`template-do`,control:`task`,enabled:!0},{actionId:`do:masked`,label:`options`,source:`template-do`,control:`task`,enabled:!0},{actionId:`history:back`,label:`Back`,source:`history`,control:`back`,enabled:!0}]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <template>
    <do name="template-help" type="help" label="Help Ada"><go href="#help"/></do>
    <do name="masked" type="options"><go href="#masked"/></do>
  </template>

  <card id="home">
    <do name="open" type="accept" label="Open Ada"><go href="#first"/></do>
    <do name="alternate" type="accept"><go href="#second"/></do>
    <do name="masked" type="options"><noop/></do>
    <do name="optional" type="x-vendor" optional="true"><go href="#optional"/></do>
    <p>Choose an action.</p>
  </card>

  <card id="first"><p>First action.</p></card>
  <card id="second"><p>Second action.</p></card>
  <card id="help"><p>Help action.</p></card>
  <card id="masked"><p>Masked action.</p></card>
  <card id="optional"><p>Optional action.</p></card>
</wml>
`},{key:`wmlbrowserContextFidelity`,label:`WMLBrowser Context Fidelity`,description:`Exercises getCurrentCard and newContext semantics, including context reset side effects and prev suppression.`,goal:`Validate that current-card lookup and newContext resets align with WMLScript context semantics in host-visible flows.`,workItems:[`R0-03`,`W0-07`],specItems:[`RQ-WMLS-019`,`RQ-WMLS-020`],testingAc:[`On home card, press Enter on "Read current card into nextCard" and confirm runtime-state nextCardVar becomes #home.`,`Follow "Go to next card" then activate "Run newContext + prev"; activeCardId should remain next and nextCardVar should clear.`,`Press browser Back after newContext and verify history is cleared for prior card context (no return to home via engine history).`],flows:[{id:`current-card-and-context-reset`,title:`Current-card lookup and newContext clear variables and history`,target:`host-sample`,workItems:[`R0-03`,`W0-07`],specItems:[`RQ-WMLS-019`,`RQ-WMLS-020`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:`#home`,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`home`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,nextCardVar:null,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`back`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,nextCardVar:null},traceKinds:[`ACTION_BACK_EMPTY`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1,nextCardVar:`#next`,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      WMLBrowser context semantics demo.
      <a href="script:wmlbrowser-demo.wmlsc#readCurrentCard">Read current card into nextCard</a>
      <a href="#next">Go to next card</a>
    </p>
  </card>
  <card id="next">
    <p>
      newContext should clear vars/history and ignore prev in same script.
      <a href="script:wmlbrowser-demo.wmlsc#newContextPrev">Run newContext + prev</a>
      <a href="script:wmlbrowser-demo.wmlsc#readCurrentCard">Read current card into nextCard</a>
    </p>
  </card>
</wml>
`},{key:`wmlbrowserVarNav`,label:`WMLBrowser Var + Nav`,description:`Exercises script-host bindings for setVar/getVar and deferred go/prev navigation effects.`,goal:`Validate WMLBrowser subset semantics at the engine-owned post-invocation boundary.`,workItems:[`W0-04`],specItems:[`RQ-WMLS-017`,`RQ-WMLS-018`],testingAc:[`On home card, press Enter on "Script setVar + go"; activeCardId should become next.`,`Confirm runtime-state nextCardVar becomes #next after the script runs.`,`On next card, press Enter on "Script prev"; activeCardId should return to home.`],flows:[{id:`variable-fragment-and-prev-effects`,title:`WMLBrowser variable, go, and prev effects apply after script invocation`,target:`host-sample`,workItems:[`W0-04`],specItems:[`RQ-WMLS-017`,`RQ-WMLS-018`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0,nextCardVar:`#next`,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0,nextCardVar:`#next`,lastScriptExecutionOk:!0},traceKinds:[`ACTION_SCRIPT`,`ACTION_BACK`,`SCRIPT_OK`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>WMLBrowser var/nav subset demo. <a href="script:wmlbrowser-demo.wmlsc#main">Script setVar + go</a></p>
  </card>
  <card id="next">
    <p>Navigation came from script go(). <a href="script:wmlbrowser-demo.wmlsc#back">Script prev</a></p>
  </card>
</wml>
`},{key:`wmls504LangNumeric`,label:`WMLScript Lang Numeric Calls`,description:`Runs a verified WAP-193 unit that calls Lang.abs, Lang.min, and Lang.max.`,goal:`Execute a numeric Lang library fixture from a deck and continue navigating.`,workItems:[`WMLS-504`],specItems:[`RQ-WMLS-013`],testingAc:[`Activate Run Lang numeric calls. The runtime reports successful execution and stays on the home card.`,`Activate Continue. The active card becomes done.`],flows:[{id:`lang-numeric-script-and-navigation`,title:`A verified numeric Lang script runs and navigation continues`,target:`host-sample`,workItems:[`WMLS-504`],specItems:[`RQ-WMLS-013`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0,lastScriptExecutionOk:null,lastScriptExecutionTrap:null}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,lastScriptExecutionOk:!0,lastScriptExecutionTrap:null},traceKinds:[`ACTION_SCRIPT`,`SCRIPT_OK`]}},{action:{type:`key`,key:`down`},expect:{state:{focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`done`},traceKinds:[`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      <a href="script:wap-193-lang-numeric.wmlsc#main">Run Lang numeric calls</a>
      <br/>
      <a href="#done">Continue</a>
    </p>
  </card>
  <card id="done">
    <p>Navigation continued.</p>
  </card>
</wml>
`},{key:`wrapStress`,label:`Long Token Wrap`,description:`Long unbroken token fixture for deterministic wrapping checks.`,goal:`Detect layout regressions in char-width wrapping and ensure navigation remains usable.`,workItems:[`A3-01`,`RSL-04`],specItems:[`WML-R-004`],testingAc:[`Load the deck and confirm the long token wraps consistently in the canvas viewport.`,`Confirm bounded legacy and presentation output render together without duplicate layout work.`,`Reload the same deck multiple times and verify visual wrapping does not drift.`,`Press Enter on "Continue" and confirm activeCardId transitions to next.`,`Press Enter on "Back" and confirm return to home.`],flows:[{id:`long-token-navigation-stays-usable`,title:`Long unbroken token wraps and navigation remains usable`,target:`host-sample`,workItems:[`A3-01`,`RSL-04`],specItems:[`WML-R-004`],initial:{state:{activeCardId:`home`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`home`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home">
    <p>
      supercalifragilisticpseudopneumonoultramicroscopicsilicovolcanoconiosis
      <a href="#next">Continue</a>
    </p>
  </card>
  <card id="next">
    <p>Wrap test complete. <a href="#home">Back</a></p>
  </card>
</wml>
`},{key:`yourFirstDeck`,label:`Your First Deck`,description:`Guided first-run tutorial deck teaching the Up/Down/Select/Back softkey controls.`,goal:`Verify a newcomer can move focus, select a link, and use Back to return through engine card history using only the four softkey controls.`,workItems:[`WBP-04`],specItems:[`WBP-04`],testingAc:[`Press Select on "Select this link to continue"; activeCardId should become next.`,`Press Down then Up; focus should move to the second link then back to the first.`,`Press Down then Select; activeCardId should become detail-two.`,`Press Back; activeCardId should return to next.`,`Press Select on "First option"; activeCardId should become detail-one.`],flows:[{id:`keypad-softkey-tour`,title:`Up/Down/Select/Back softkeys move focus, navigate, and pop history`,target:`host-sample`,workItems:[`WBP-04`],specItems:[`WBP-04`],initial:{state:{activeCardId:`start`,focusedLinkIndex:0}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1}}},{action:{type:`key`,key:`up`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`detail-two`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}},{action:{type:`back`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`detail-one`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`]}}]},{id:`waves-keypad-softkey-tour`,title:`Waves UI drives the softkey tour through the ordinary engine path`,target:`waves-browser`,setup:{runMode:`local`},workItems:[`WBP-04`],specItems:[`WBP-04`],initial:{state:{activeCardId:`start`,focusedLinkIndex:0},session:{runMode:`local`,navigationStatus:`loaded`},render:{textIncludes:[`Welcome to Waves.`,`Select this link to continue`]}},steps:[{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Nice work. You selected a link.`,`First option`,`Second option`]}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1}}},{action:{type:`key`,key:`up`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0}}},{action:{type:`key`,key:`down`},expect:{state:{activeCardId:`next`,focusedLinkIndex:1}}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`detail-two`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`Now try Back to return through history.`]}}},{action:{type:`back`},expect:{state:{activeCardId:`next`,focusedLinkIndex:0},traceKinds:[`ACTION_BACK`]}},{action:{type:`key`,key:`enter`},expect:{state:{activeCardId:`detail-one`,focusedLinkIndex:0},traceKinds:[`KEY`,`ACTION_FRAGMENT`],render:{textIncludes:[`You selected the first option.`]}}}]}],wml:`<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN"
  "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="start">
    <p>Welcome to Waves.</p>
    <p>Up and Down move focus between links. Select activates the focused link.</p>
    <p><a href="#next">Select this link to continue</a></p>
  </card>
  <card id="next">
    <p>Nice work. You selected a link.</p>
    <p>Try Down, then Select, to open the second option.</p>
    <p>
      <a href="#detail-one">First option</a>
      <a href="#detail-two">Second option</a>
    </p>
  </card>
  <card id="detail-one">
    <p>You selected the first option. <a href="#next">Back to options</a></p>
  </card>
  <card id="detail-two">
    <p>You moved focus with Down, then selected the second option.</p>
    <p>Now try Back to return through history.</p>
    <p><a href="#next">Back to options</a></p>
  </card>
</wml>
`}];function he(e){return e===`ArrowUp`?`up`:e===`ArrowDown`?`down`:e===`Enter`?`enter`:null}function ge(e){let t=!1,n=()=>{e.container.classList.toggle(e.collapsedClass,t),e.toggleButton.textContent=t?`Expand`:`Collapse`,e.toggleButton.setAttribute(`aria-expanded`,String(!t))};return{apply:n,toggle:()=>{t=!t,n()}}}function _e(e,t){e.textContent=[`activeCardId: ${t.activeCardId}`,`focusedLinkIndex: ${t.focusedLinkIndex}`,`baseUrl: ${t.baseUrl}`,`contentType: ${t.contentType}`,`nextCardVar: ${t.nextCardVar??`(none)`}`,`externalNavigationIntent: ${t.externalNavigationIntent??`(none)`}`,`lastScriptExecutionOk: ${t.lastScriptExecutionOk??`(none)`}`,`lastScriptExecutionTrap: ${t.lastScriptExecutionTrap??`(none)`}`,`lastScriptExecutionErrorClass: ${t.lastScriptExecutionErrorClass??`(none)`}`,`lastScriptExecutionErrorCategory: ${t.lastScriptExecutionErrorCategory??`(none)`}`,`lastScriptRequiresRefresh: ${t.lastScriptRequiresRefresh??`(none)`}`].join(`
`)}var ve=2e3;function ye({lines:e,droppedCount:t}){let n=t%ve;return n===0?e:e.slice(n).concat(e.slice(0,n))}var be=class{logs=new Map;lossMarker=document.createTextNode(``);sequence=1;activeExampleKey;output;constructor(e,t){this.output=e,this.activeExampleKey=t}setActiveExample(e){this.activeExampleKey=e,this.renderActive()}append(e,t){let n=new Date().toLocaleTimeString(`en-CA`,{hour12:!1}),r=t?`activeCardId=${t.activeCardId} focus=${t.focusedLinkIndex} intent=${p(t.externalNavigationIntent)??`(none)`}`:``,i=`${String(this.sequence).padStart(4,`0`)} ${n} | ${e}${r?` | ${r}`:``}`;this.sequence+=1;let a=this.logs.get(this.activeExampleKey);a||(a={lines:[],droppedCount:0},this.logs.set(this.activeExampleKey,a),this.output.replaceChildren(this.lossMarker)),a.lines.length===ve?(a.lines[a.droppedCount%ve]=i,a.droppedCount++,this.lossMarker.nextSibling?.remove(),this.updateLossMarker(a.droppedCount)):a.lines.push(i),this.output.append(i+`
`)}clearActive(){this.logs.delete(this.activeExampleKey),this.renderActive()}updateLossMarker(e){this.lossMarker.data=e?`Dropped entries: ${e}\n`:``}renderActive(){let e=this.logs.get(this.activeExampleKey);this.updateLossMarker(e?.droppedCount??0),e?this.output.replaceChildren(this.lossMarker,...ye(e).map(e=>e+`
`)):this.output.textContent=`No events yet for this example.`}exportActive(e){let t=this.logs.get(this.activeExampleKey);if(!t)return null;let n=ye(t),r=new Date().toISOString();return e===`json`?{filename:`wavenav-event-log-${this.activeExampleKey}.json`,mimeType:`application/json;charset=utf-8`,payload:JSON.stringify({exampleKey:this.activeExampleKey,exportedAt:r,droppedCount:t.droppedCount,events:n},null,2)}:{filename:`wavenav-event-log-${this.activeExampleKey}.txt`,mimeType:`text/plain;charset=utf-8`,payload:[`exampleKey: ${this.activeExampleKey}`,`exportedAt: ${r}`,`droppedCount: ${t.droppedCount}`,``,...n].join(`
`)}}};function xe(e,t){let n=[...t.workItems,...t.specItems];e.title.textContent=`${t.label} (${t.key})`,e.coverage.textContent=`Coverage: ${n.join(`, `)}`,e.description.textContent=`Description: ${t.description}`,e.goal.textContent=`Goal: ${t.goal}`,e.testingAc.replaceChildren();for(let n of t.testingAc){let t=document.createElement(`li`);t.textContent=n,e.testingAc.appendChild(t)}}function Se(e){let t=new Blob([e.payload],{type:e.mimeType}),n=URL.createObjectURL(t),r=document.createElement(`a`);r.href=n,r.download=e.filename,document.body.appendChild(r),r.click(),r.remove(),URL.revokeObjectURL(n)}var Ce=globalThis,we=Ce.ShadowRoot&&(Ce.ShadyCSS===void 0||Ce.ShadyCSS.nativeShadow)&&`adoptedStyleSheets`in Document.prototype&&`replace`in CSSStyleSheet.prototype,Te=Symbol(),Ee=new WeakMap,De=class{constructor(e,t,n){if(this._$cssResult$=!0,n!==Te)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,t=this.t;if(we&&e===void 0){let n=t!==void 0&&t.length===1;n&&(e=Ee.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),n&&Ee.set(t,e))}return e}toString(){return this.cssText}},Oe=e=>new De(typeof e==`string`?e:e+``,void 0,Te),ke=(e,...t)=>new De(e.length===1?e[0]:t.reduce((t,n,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if(typeof e==`number`)return e;throw Error(`Value passed to 'css' function must be a 'css' function result: `+e+`. Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.`)})(n)+e[r+1],e[0]),e,Te),Ae=(e,t)=>{if(we)e.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let n of t){let t=document.createElement(`style`),r=Ce.litNonce;r!==void 0&&t.setAttribute(`nonce`,r),t.textContent=n.cssText,e.appendChild(t)}},je=we?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t=``;for(let n of e.cssRules)t+=n.cssText;return Oe(t)})(e):e,{is:Me,defineProperty:Ne,getOwnPropertyDescriptor:Pe,getOwnPropertyNames:Fe,getOwnPropertySymbols:Ie,getPrototypeOf:Le}=Object,Re=globalThis,ze=Re.trustedTypes,Be=ze?ze.emptyScript:``,Ve=Re.reactiveElementPolyfillSupport,He=(e,t)=>e,Ue={toAttribute(e,t){switch(t){case Boolean:e=e?Be:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,t){let n=e;switch(t){case Boolean:n=e!==null;break;case Number:n=e===null?null:Number(e);break;case Object:case Array:try{n=JSON.parse(e)}catch{n=null}}return n}},We=(e,t)=>!Me(e,t),Ge={attribute:!0,type:String,converter:Ue,reflect:!1,useDefault:!1,hasChanged:We};Symbol.metadata??=Symbol(`metadata`),Re.litPropertyMetadata??=new WeakMap;var K=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=Ge){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let n=Symbol(),r=this.getPropertyDescriptor(e,n,t);r!==void 0&&Ne(this.prototype,e,r)}}static getPropertyDescriptor(e,t,n){let{get:r,set:i}=Pe(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){let a=r?.call(this);i?.call(this,t),this.requestUpdate(e,a,n)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??Ge}static _$Ei(){if(this.hasOwnProperty(He(`elementProperties`)))return;let e=Le(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(He(`finalized`)))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(He(`properties`))){let e=this.properties,t=[...Fe(e),...Ie(e)];for(let n of t)this.createProperty(n,e[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[e,n]of t)this.elementProperties.set(e,n)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let n=this._$Eu(e,t);n!==void 0&&this._$Eh.set(n,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let n=new Set(e.flat(1/0).reverse());for(let e of n)t.unshift(je(e))}else e!==void 0&&t.push(je(e));return t}static _$Eu(e,t){let n=t.attribute;return!1===n?void 0:typeof n==`string`?n:typeof e==`string`?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let n of t.keys())this.hasOwnProperty(n)&&(e.set(n,this[n]),delete this[n]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return Ae(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,n){this._$AK(e,n)}_$ET(e,t){let n=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,n);if(r!==void 0&&!0===n.reflect){let i=(n.converter?.toAttribute===void 0?Ue:n.converter).toAttribute(t,n.type);this._$Em=e,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(e,t){let n=this.constructor,r=n._$Eh.get(e);if(r!==void 0&&this._$Em!==r){let e=n.getPropertyOptions(r),i=typeof e.converter==`function`?{fromAttribute:e.converter}:e.converter?.fromAttribute===void 0?Ue:e.converter;this._$Em=r;let a=i.fromAttribute(t,e.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(e,t,n,r=!1,i){if(e!==void 0){let a=this.constructor;if(!1===r&&(i=this[e]),n??=a.getPropertyOptions(e),!((n.hasChanged??We)(i,t)||n.useDefault&&n.reflect&&i===this._$Ej?.get(e)&&!this.hasAttribute(a._$Eu(e,n))))return;this.C(e,t,n)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:n,reflect:r,wrapped:i},a){n&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,a??t??this[e]),!0!==i||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||n||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}let e=this.constructor.elementProperties;if(e.size>0)for(let[t,n]of e){let{wrapped:e}=n,r=this[t];!0!==e||this._$AL.has(t)||r===void 0||this.C(t,void 0,n,r)}}let e=!1,t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}};K.elementStyles=[],K.shadowRootOptions={mode:`open`},K[He(`elementProperties`)]=new Map,K[He(`finalized`)]=new Map,Ve?.({ReactiveElement:K}),(Re.reactiveElementVersions??=[]).push(`2.1.2`);var Ke=globalThis,qe=e=>e,Je=Ke.trustedTypes,Ye=Je?Je.createPolicy(`lit-html`,{createHTML:e=>e}):void 0,Xe=`$lit$`,q=`lit$${Math.random().toFixed(9).slice(2)}$`,Ze=`?`+q,Qe=`<${Ze}>`,J=document,$e=()=>J.createComment(``),et=e=>e===null||typeof e!=`object`&&typeof e!=`function`,tt=Array.isArray,nt=e=>tt(e)||typeof e?.[Symbol.iterator]==`function`,rt=`[ 	
\f\r]`,it=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,at=/-->/g,ot=/>/g,Y=RegExp(`>|${rt}(?:([^\\s"'>=/]+)(${rt}*=${rt}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,`g`),st=/'/g,ct=/"/g,lt=/^(?:script|style|textarea|title)$/i,ut=(e=>(t,...n)=>({_$litType$:e,strings:t,values:n}))(1),X=Symbol.for(`lit-noChange`),Z=Symbol.for(`lit-nothing`),dt=new WeakMap,Q=J.createTreeWalker(J,129);function ft(e,t){if(!tt(e)||!e.hasOwnProperty(`raw`))throw Error(`invalid template strings array`);return Ye===void 0?t:Ye.createHTML(t)}var pt=(e,t)=>{let n=e.length-1,r=[],i,a=t===2?`<svg>`:t===3?`<math>`:``,o=it;for(let t=0;t<n;t++){let n=e[t],s,c,l=-1,u=0;for(;u<n.length&&(o.lastIndex=u,c=o.exec(n),c!==null);)u=o.lastIndex,o===it?c[1]===`!--`?o=at:c[1]===void 0?c[2]===void 0?c[3]!==void 0&&(o=Y):(lt.test(c[2])&&(i=RegExp(`</`+c[2],`g`)),o=Y):o=ot:o===Y?c[0]===`>`?(o=i??it,l=-1):c[1]===void 0?l=-2:(l=o.lastIndex-c[2].length,s=c[1],o=c[3]===void 0?Y:c[3]===`"`?ct:st):o===ct||o===st?o=Y:o===at||o===ot?o=it:(o=Y,i=void 0);let d=o===Y&&e[t+1].startsWith(`/>`)?` `:``;a+=o===it?n+Qe:l>=0?(r.push(s),n.slice(0,l)+Xe+n.slice(l)+q+d):n+q+(l===-2?t:d)}return[ft(e,a+(e[n]||`<?>`)+(t===2?`</svg>`:t===3?`</math>`:``)),r]},mt=class e{constructor({strings:t,_$litType$:n},r){let i;this.parts=[];let a=0,o=0,s=t.length-1,c=this.parts,[l,u]=pt(t,n);if(this.el=e.createElement(l,r),Q.currentNode=this.el.content,n===2||n===3){let e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;(i=Q.nextNode())!==null&&c.length<s;){if(i.nodeType===1){if(i.hasAttributes())for(let e of i.getAttributeNames())if(e.endsWith(Xe)){let t=u[o++],n=i.getAttribute(e).split(q),r=/([.?@])?(.*)/.exec(t);c.push({type:1,index:a,name:r[2],strings:n,ctor:r[1]===`.`?vt:r[1]===`?`?yt:r[1]===`@`?bt:_t}),i.removeAttribute(e)}else e.startsWith(q)&&(c.push({type:6,index:a}),i.removeAttribute(e));if(lt.test(i.tagName)){let e=i.textContent.split(q),t=e.length-1;if(t>0){i.textContent=Je?Je.emptyScript:``;for(let n=0;n<t;n++)i.append(e[n],$e()),Q.nextNode(),c.push({type:2,index:++a});i.append(e[t],$e())}}}else if(i.nodeType===8){if(i.data===Ze)c.push({type:2,index:a});else{let e=-1;for(;(e=i.data.indexOf(q,e+1))!==-1;)c.push({type:7,index:a}),e+=q.length-1}}a++}}static createElement(e,t){let n=J.createElement(`template`);return n.innerHTML=e,n}};function $(e,t,n=e,r){if(t===X)return t;let i=r===void 0?n._$Cl:n._$Co?.[r],a=et(t)?void 0:t._$litDirective$;return i?.constructor!==a&&(i?._$AO?.(!1),a===void 0?i=void 0:(i=new a(e),i._$AT(e,n,r)),r===void 0?n._$Cl=i:(n._$Co??=[])[r]=i),i!==void 0&&(t=$(e,i._$AS(e,t.values),i,r)),t}var ht=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:n}=this._$AD,r=(e?.creationScope??J).importNode(t,!0);Q.currentNode=r;let i=Q.nextNode(),a=0,o=0,s=n[0];for(;s!==void 0;){if(a===s.index){let t;s.type===2?t=new gt(i,i.nextSibling,this,e):s.type===1?t=new s.ctor(i,s.name,s.strings,this,e):s.type===6&&(t=new xt(i,this,e)),this._$AV.push(t),s=n[++o]}a!==s?.index&&(i=Q.nextNode(),a++)}return Q.currentNode=J,r}p(e){let t=0;for(let n of this._$AV)n!==void 0&&(n.strings===void 0?n._$AI(e[t]):(n._$AI(e,n,t),t+=n.strings.length-2)),t++}},gt=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,n,r){this.type=2,this._$AH=Z,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=n,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=$(this,e,t),et(e)?e===Z||e==null||e===``?(this._$AH!==Z&&this._$AR(),this._$AH=Z):e!==this._$AH&&e!==X&&this._(e):e._$litType$===void 0?e.nodeType===void 0?nt(e)?this.k(e):this._(e):this.T(e):this.$(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==Z&&et(this._$AH)?this._$AA.nextSibling.data=e:this.T(J.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:n}=e,r=typeof n==`number`?this._$AC(e):(n.el===void 0&&(n.el=mt.createElement(ft(n.h,n.h[0]),this.options)),n);if(this._$AH?._$AD===r)this._$AH.p(t);else{let e=new ht(r,this),n=e.u(this.options);e.p(t),this.T(n),this._$AH=e}}_$AC(e){let t=dt.get(e.strings);return t===void 0&&dt.set(e.strings,t=new mt(e)),t}k(t){tt(this._$AH)||(this._$AH=[],this._$AR());let n=this._$AH,r,i=0;for(let a of t)i===n.length?n.push(r=new e(this.O($e()),this.O($e()),this,this.options)):r=n[i],r._$AI(a),i++;i<n.length&&(this._$AR(r&&r._$AB.nextSibling,i),n.length=i)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let t=qe(e).nextSibling;qe(e).remove(),e=t}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},_t=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,n,r,i){this.type=1,this._$AH=Z,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=i,n.length>2||n[0]!==``||n[1]!==``?(this._$AH=Array(n.length-1).fill(new String),this.strings=n):this._$AH=Z}_$AI(e,t=this,n,r){let i=this.strings,a=!1;if(i===void 0)e=$(this,e,t,0),a=!et(e)||e!==this._$AH&&e!==X,a&&(this._$AH=e);else{let r=e,o,s;for(e=i[0],o=0;o<i.length-1;o++)s=$(this,r[n+o],t,o),s===X&&(s=this._$AH[o]),a||=!et(s)||s!==this._$AH[o],s===Z?e=Z:e!==Z&&(e+=(s??``)+i[o+1]),this._$AH[o]=s}a&&!r&&this.j(e)}j(e){e===Z?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??``)}},vt=class extends _t{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===Z?void 0:e}},yt=class extends _t{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==Z)}},bt=class extends _t{constructor(e,t,n,r,i){super(e,t,n,r,i),this.type=5}_$AI(e,t=this){if((e=$(this,e,t,0)??Z)===X)return;let n=this._$AH,r=e===Z&&n!==Z||e.capture!==n.capture||e.once!==n.once||e.passive!==n.passive,i=e!==Z&&(n===Z||r);r&&this.element.removeEventListener(this.name,this,n),i&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH==`function`?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},xt=class{constructor(e,t,n){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=n}get _$AU(){return this._$AM._$AU}_$AI(e){$(this,e)}},St=Ke.litHtmlPolyfillSupport;St?.(mt,gt),(Ke.litHtmlVersions??=[]).push(`3.3.3`);var Ct=(e,t,n)=>{let r=n?.renderBefore??t,i=r._$litPart$;if(i===void 0){let e=n?.renderBefore??null;r._$litPart$=i=new gt(t.insertBefore($e(),e),e,void 0,n??{})}return i._$AI(e),i},wt=globalThis,Tt=class extends K{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=Ct(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return X}};Tt._$litElement$=!0,Tt.finalized=!0,wt.litElementHydrateSupport?.({LitElement:Tt});var Et=wt.litElementPolyfillSupport;Et?.({LitElement:Tt}),(wt.litElementVersions??=[]).push(`4.2.2`);var Dt=class extends Tt{static properties={entries:{attribute:!1},exportFormat:{state:!0},kindFilter:{state:!0},cardFilter:{state:!0},trapsOnly:{state:!0}};static styles=ke`
    .trace-actions {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
      flex-wrap: wrap;
    }

    .trace-actions button {
      font-size: 0.75rem;
      padding: 6px 10px;
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 3px;
      cursor: pointer;
    }

    .trace-export-label {
      font-size: 0.78rem;
      align-self: center;
    }

    #trace-export-format {
      border: 1px solid var(--edge);
      border-radius: 4px;
      background: var(--surface);
      font-size: 0.78rem;
      padding: 6px 8px;
    }

    .trace-filters {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .trace-filters label,
    .trace-presets-label {
      font-size: 0.78rem;
    }

    .trace-filters button {
      font-size: 0.72rem;
      padding: 5px 8px;
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 3px;
      cursor: pointer;
    }

    .trace-filters input[type='text'] {
      border: 1px solid var(--edge);
      border-radius: 4px;
      background: var(--surface);
      font-size: 0.78rem;
      padding: 6px 8px;
      min-width: 120px;
    }

    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .trace-traps-only {
      min-width: 0;
    }

    .engine-trace {
      margin: 0;
      min-height: 120px;
      max-height: 220px;
      overflow: auto;
      border: 1px solid var(--edge);
      border-radius: 4px;
      padding: 10px;
      background: var(--surface-soft);
      font-size: 0.74rem;
      line-height: 1.45;
      font-family: 'IBM Plex Mono', Consolas, monospace;
      white-space: pre-wrap;
    }
  `;constructor(){super(),this.entries=[],this.exportFormat=`txt`,this.kindFilter=``,this.cardFilter=``,this.trapsOnly=!1}render(){let e=this.getFilteredEntries(),t=e.length===0?`No engine trace entries yet.`:e.map(e=>{let t=e.active_card_id??`(none)`,n=e.external_navigation_intent??`(none)`,r=typeof e.script_ok==`boolean`?String(e.script_ok):`(none)`,i=e.script_trap??`(none)`;return`${e.seq.toString().padStart(4,`0`)} ${e.kind} detail="${e.detail}" card=${t} focus=${e.focused_link_index} intent=${n} scriptOk=${r} trap=${i}`}).join(`
`);return ut`
      <div class="trace-actions">
        <button type="button" @click=${this.onClearClicked}>Clear Engine Trace</button>
        <label class="trace-export-label" for="trace-export-format">Export as</label>
        <select
          id="trace-export-format"
          .value=${this.exportFormat}
          @change=${this.onExportFormatChanged}
        >
          <option value="txt">Text (.txt)</option>
          <option value="json">JSON (.json)</option>
        </select>
        <button type="button" @click=${this.onExportClicked}>Export Engine Trace</button>
      </div>
      <div class="trace-filters">
        <span class="trace-presets-label">Presets</span>
        <button type="button" @click=${()=>this.applyPreset(`all`)}>All</button>
        <button type="button" @click=${()=>this.applyPreset(`scripts`)}>Scripts</button>
        <button type="button" @click=${()=>this.applyPreset(`navigation`)}>Navigation</button>
        <button type="button" @click=${()=>this.applyPreset(`traps`)}>Traps</button>
        <label for="trace-filter-kind">Kind</label>
        <input
          id="trace-filter-kind"
          type="text"
          placeholder="e.g. ACTION_SCRIPT"
          .value=${this.kindFilter}
          @input=${this.onKindFilterChanged}
        />
        <label for="trace-filter-card">Card</label>
        <input
          id="trace-filter-card"
          type="text"
          placeholder="e.g. home"
          .value=${this.cardFilter}
          @input=${this.onCardFilterChanged}
        />
        <label class="checkbox-row trace-traps-only" for="trace-filter-traps">
          <input
            id="trace-filter-traps"
            type="checkbox"
            .checked=${this.trapsOnly}
            @change=${this.onTrapsOnlyChanged}
          />
          Traps only
        </label>
      </div>
      <pre class="engine-trace">${t}</pre>
    `}getFilteredEntries(){let e=this.kindFilter.trim().toLowerCase(),t=this.cardFilter.trim().toLowerCase();return this.entries.filter(n=>{if(this.trapsOnly&&!n.script_trap||e&&!n.kind.toLowerCase().includes(e))return!1;let r=n.active_card_id??``;return!(t&&!r.toLowerCase().includes(t))})}onClearClicked=()=>{this.dispatchEvent(new CustomEvent(`trace-clear-requested`))};onExportFormatChanged=e=>{let t=e.target;this.exportFormat=t.value===`json`?`json`:`txt`};onExportClicked=()=>{let e=this.getFilteredEntries(),t=this.exportFormat;if(e.length===0){this.dispatchEvent(new CustomEvent(`trace-exported`,{detail:{outcome:`empty`,format:t,count:0}}));return}let n=new Date().toISOString();Se(t===`json`?{filename:`wavenav-engine-trace.json`,mimeType:`application/json`,payload:JSON.stringify({exportedAt:n,entries:e},null,2)}:{filename:`wavenav-engine-trace.txt`,mimeType:`text/plain`,payload:[`exportedAt: ${n}`,`entryCount: ${e.length}`,``,...e.map(e=>{let t=e.active_card_id??`(none)`,n=e.external_navigation_intent??`(none)`,r=typeof e.script_ok==`boolean`?String(e.script_ok):`(none)`,i=e.script_trap??`(none)`;return`${e.seq.toString().padStart(4,`0`)} ${e.kind} detail="${e.detail}" card=${t} focus=${e.focused_link_index} intent=${n} scriptOk=${r} trap=${i}`})].join(`
`)}),this.dispatchEvent(new CustomEvent(`trace-exported`,{detail:{outcome:`exported`,format:t,count:e.length}}))};applyPreset(e){e===`all`?(this.kindFilter=``,this.cardFilter=``,this.trapsOnly=!1):e===`scripts`?(this.kindFilter=`ACTION_SCRIPT`,this.cardFilter=``,this.trapsOnly=!1):e===`navigation`?(this.kindFilter=`ACTION_`,this.cardFilter=``,this.trapsOnly=!1):(this.kindFilter=``,this.cardFilter=``,this.trapsOnly=!0),this.dispatchEvent(new CustomEvent(`trace-preset-applied`,{detail:{preset:e}}))}onKindFilterChanged=e=>{let t=e.target;this.kindFilter=t.value};onCardFilterChanged=e=>{let t=e.target;this.cardFilter=t.value};onTrapsOnlyChanged=e=>{let t=e.target;this.trapsOnly=t.checked}};customElements.define(`runtime-inspector-panel`,Dt);var Ot=250,kt=100,At=new Set([100,250,500,1e3]);async function jt(){let e=document.querySelector(`#wap-screen`),t=document.querySelector(`#deck-input`),n=document.querySelector(`#reload-deck`),r=document.querySelector(`#example-select`),i=document.querySelector(`.editor-wrap`),a=document.querySelector(`#toggle-editor`),o=document.querySelector(`#live-reload`),s=document.querySelector(`#press-back`),c=document.querySelector(`#press-up`),l=document.querySelector(`#press-down`),u=document.querySelector(`#press-enter`),d=document.querySelector(`#tick-100ms`),f=document.querySelector(`#tick-1s`),p=document.querySelector(`#auto-tick-step`),m=document.querySelector(`#toggle-auto-tick`),h=document.querySelector(`#clear-intent`),g=document.querySelector(`#copy-intent`),_=document.querySelector(`#probe-execute-script`),v=document.querySelector(`#probe-invoke-script`),y=document.querySelector(`.event-log-wrap`),b=document.querySelector(`#toggle-event-log`),x=document.querySelector(`#clear-event-log`),ee=document.querySelector(`#event-log-export-format`),te=document.querySelector(`#export-event-log`),S=document.querySelector(`.trace-wrap`),C=document.querySelector(`#toggle-trace`),w=document.querySelector(`#runtime-inspector`),T=document.querySelector(`#status`),E=document.querySelector(`#runtime-state`),D=document.querySelector(`#event-log`),O=document.querySelector(`.example-meta`),ne=document.querySelector(`#toggle-example-meta`),re=document.querySelector(`#example-title`),k=document.querySelector(`#example-coverage`),A=document.querySelector(`#example-description`),j=document.querySelector(`#example-goal`),ie=document.querySelector(`#example-testing-ac`);if(!e||!t||!n||!r||!i||!a||!o||!s||!c||!l||!u||!d||!f||!p||!m||!h||!g||!_||!v||!y||!b||!x||!ee||!te||!S||!C||!w||!T||!E||!D||!O||!ne||!re||!k||!A||!j||!ie)throw Error(`Host sample DOM not found`);r.replaceChildren();for(let e of me){let t=document.createElement(`option`);t.value=e.key,t.textContent=e.label,r.appendChild(t)}if(me.length===0)throw Error(`No examples available. Run: pnpm run examples:generate`);let ae=new Map(me.map(e=>[e.key,e])),M=me[0];r.value=M.key,t.value=M.wml;let N=await pe(e,t.value);T.textContent=`Loaded example: ${M.key}`;let P=M.key,F={title:re,coverage:k,description:A,goal:j,testingAc:ie},oe=ge({container:O,toggleButton:ne,collapsedClass:`is-collapsed`}),se=ge({container:i,toggleButton:a,collapsedClass:`is-collapsed`}),I=ge({container:y,toggleButton:b,collapsedClass:`is-collapsed`}),ce=ge({container:S,toggleButton:C,collapsedClass:`is-collapsed`}),L=new be(D,M.key);w.addEventListener(`trace-clear-requested`,()=>{N.clearTraceEntries(),w.entries=N.traceEntries(),T.textContent=`Cleared engine trace.`,z(`TRACE_CLEARED`)}),w.addEventListener(`trace-exported`,e=>{let t=e.detail;t.outcome===`empty`?(T.textContent=`No engine trace entries to export.`,z(`TRACE_EXPORT_SKIPPED (empty)`)):(T.textContent=`Exported ${t.count} engine trace entr${t.count===1?`y`:`ies`} as ${t.format}.`,z(`TRACE_EXPORTED (${t.format})`))}),w.addEventListener(`trace-preset-applied`,e=>{let t=e.detail;T.textContent=`Applied trace preset: ${t.preset}`,z(`TRACE_PRESET (${t.preset})`)});let R=()=>{let e=N.snapshot();return _e(E,e),w.entries=N.traceEntries(),e},z=(e,t)=>L.append(e,t);window.__WAVENAV_STORY_EVIDENCE__={collect:()=>({activeExampleKey:P,snapshot:N.snapshot(),traceEntries:N.traceEntries(),status:T.textContent??``,eventLog:D.textContent??``,frame:N.renderFrame()}),activateAction:e=>{let t=N.renderFrame();N.handleInput({type:`activate-action`,frameId:t.frameId,actionId:e});let n=R();T.textContent=`Activated ${e}. Active card: ${n.activeCardId}`,z(`ACTIVATE_ACTION (${e})`,n)},click:(e,t)=>{let n=N.renderFrame();N.handleInput({type:`click`,frameId:n.frameId,x:e,y:t});let r=R();T.textContent=`Clicked (${e}, ${t}). Active card: ${r.activeCardId}`,z(`CLICK (${e},${t})`,r)},scroll:e=>{let t=N.renderFrame();N.handleInput({type:`scroll`,frameId:t.frameId,deltaRows:e});let n=R();T.textContent=`Scrolled ${e} row(s).`,z(`SCROLL (${e})`,n)}};let le=(e,n)=>{try{N.loadDeck(t.value);let r=R();T.textContent=`${e} Active card: ${r.activeCardId}`,z(`LOAD (${n})`,r)}catch(e){T.textContent=`Load error: ${String(e)}`;let t=R();z(`LOAD_ERROR (${n}) ${String(e)}`,t)}},ue=e=>{try{N.pressKey(e);let t=R();if(t.lastRuntimeFailureCode){let n=t.lastRuntimeFailureCode===`WML_CONTEXT_RESET`?`Browser memory was exhausted. The page context was reset.`:`The requested page action could not be completed.`;T.textContent=`Key error (${e}): ${n}`,z(`KEY_ERROR ${e} ${t.lastRuntimeFailureCode}`,t)}else T.textContent=`Key "${e}" applied. Active card: ${t.activeCardId}`,z(`KEY ${e}`,t)}catch(t){let n=R();if(n.lastRuntimeFailureCode){let t=n.lastRuntimeFailureCode===`WML_CONTEXT_RESET`?`Browser memory was exhausted. The page context was reset.`:`The requested page action could not be completed.`;T.textContent=`Key error (${e}): ${t}`,z(`KEY_ERROR ${e} ${n.lastRuntimeFailureCode}`,n)}else T.textContent=`Key error (${e}): ${String(t)}`,z(`KEY_ERROR ${e} ${String(t)}`,n)}},B=kt;p.value=String(B);let V=null,H=()=>{let e=V!==null;m.setAttribute(`aria-pressed`,e?`true`:`false`),m.textContent=e?`Auto Tick: On (${B}ms)`:`Auto Tick: Off`},U=e=>{if(V&&(clearInterval(V),V=null,H(),e)){let t=R();T.textContent=e,z(`AUTO_TICK_STOP`,t)}},W=null;r.addEventListener(`change`,()=>{let e=r.value,n=ae.get(e);n&&(P=e,L.setActiveExample(e),t.value=n.wml,xe(F,n),z(`EXAMPLE_SELECTED`),le(`Loaded example: ${e}.`,`example-select`))}),ne.addEventListener(`click`,()=>oe.toggle()),a.addEventListener(`click`,()=>se.toggle()),b.addEventListener(`click`,()=>I.toggle()),C.addEventListener(`click`,()=>ce.toggle()),n.addEventListener(`click`,()=>{le(`Deck reloaded.`,`manual-reload`)}),t.addEventListener(`input`,()=>{o.checked&&(W&&clearTimeout(W),W=setTimeout(()=>{le(`Live reload complete.`,`live-reload`),W=null},Ot))}),c.addEventListener(`click`,()=>ue(`up`)),l.addEventListener(`click`,()=>ue(`down`)),u.addEventListener(`click`,()=>ue(`enter`)),e.addEventListener(`click`,t=>{try{let n=de(e,N.renderFrame(),t.clientX,t.clientY);if(!n)return;N.handleInput(n);let r=R();T.textContent=`Pointer activation applied. Active card: ${r.activeCardId}`,z(`POINTER CLICK (${n.x},${n.y})`,r)}catch(e){let t=R();T.textContent=`Pointer error: ${String(e)}`,z(`POINTER_ERROR ${String(e)}`,t)}}),e.addEventListener(`wheel`,e=>{try{let t=fe(N.renderFrame(),e.deltaY);if(!t)return;e.preventDefault(),N.handleInput(t);let n=R();T.textContent=`Scrolled ${t.deltaRows} row(s).`,z(`SCROLL (${t.deltaRows})`,n)}catch(e){let t=R();T.textContent=`Scroll error: ${String(e)}`,z(`SCROLL_ERROR ${String(e)}`,t)}},{passive:!1});let G=(e,t=`manual`)=>{try{let n=N.snapshot().activeCardId;N.advanceTimeMs(e);let r=R();if(t===`manual`){T.textContent=`Advanced timer clock by ${e}ms. Active card: ${r.activeCardId}`,z(`TICK ${e}ms`,r);return}r.activeCardId!==n&&(T.textContent=`Auto tick advanced card: ${n} -> ${r.activeCardId}`,z(`AUTO_TICK_NAV ${n}->${r.activeCardId}`,r))}catch(n){let r=R();if(t===`auto`){U(),T.textContent=`Auto tick error (${e}ms): ${String(n)}`,z(`AUTO_TICK_ERROR ${e}ms ${String(n)}`,r);return}T.textContent=`Tick error (${e}ms): ${String(n)}`,z(`TICK_ERROR ${e}ms ${String(n)}`,r)}},ve=()=>{if(V)return;V=setInterval(()=>G(B,`auto`),B),H();let e=R();T.textContent=`Auto tick started (${B}ms).`,z(`AUTO_TICK_START`,e)};d.addEventListener(`click`,()=>G(100)),f.addEventListener(`click`,()=>G(1e3)),p.addEventListener(`change`,()=>{let e=Number.parseInt(p.value,10);At.has(e)?(B=e,V?(U(),ve()):H()):p.value=String(B)}),m.addEventListener(`click`,()=>{V?U(`Auto tick stopped (${B}ms).`):ve()}),s.addEventListener(`click`,()=>{let e=N.navigateBack(),t=R();T.textContent=e?`Back applied. Active card: ${t.activeCardId}`:`Back ignored (history empty).`,z(e?`BACK`:`BACK_EMPTY`,t)}),h.addEventListener(`click`,()=>{N.clearExternalNavigationIntent();let e=R();T.textContent=`External navigation intent cleared.`,z(`INTENT_CLEARED`,e)}),g.addEventListener(`click`,async()=>{let e=N.snapshot(),t=e.externalNavigationIntent;if(!t)T.textContent=`No external intent to copy.`,z(`INTENT_COPY_SKIPPED (none)`,e);else try{await navigator.clipboard.writeText(t),T.textContent=`External intent URL copied.`,z(`INTENT_COPIED`,e)}catch(t){T.textContent=`Copy intent failed: ${String(t)}`,z(`INTENT_COPY_ERROR ${String(t)}`,e)}}),_.addEventListener(`click`,()=>{try{let e=N.executeScriptRefFunction(`wavescript-fixtures.wmlsc`,`externalGo`),t=R();T.textContent=`executeScriptRefFunction externalGo => ok=${e.ok}; intent=${t.externalNavigationIntent??`(none)`}`,z(`SCRIPT_PROBE_EXECUTE externalGo`,t)}catch(e){let t=R();T.textContent=`executeScriptRefFunction error: ${String(e)}`,z(`SCRIPT_PROBE_EXECUTE_ERROR ${String(e)}`,t)}}),v.addEventListener(`click`,()=>{try{let e=N.invokeScriptRefFunction(`wavescript-fixtures.wmlsc`,`externalGo`),t=R();T.textContent=`invokeScriptRefFunction externalGo => nav=${e.navigationIntent.type}; intent=${t.externalNavigationIntent??`(none)`}`,z(`SCRIPT_PROBE_INVOKE externalGo`,t)}catch(e){let t=R();T.textContent=`invokeScriptRefFunction error: ${String(e)}`,z(`SCRIPT_PROBE_INVOKE_ERROR ${String(e)}`,t)}}),x.addEventListener(`click`,()=>{L.clearActive(),T.textContent=`Cleared event log for example: ${P}`}),te.addEventListener(`click`,()=>{let e=ee.value===`json`?`json`:`txt`,t=L.exportActive(e);t?(Se(t),T.textContent=`Exported event log for example: ${P}`,z(`EVENT_LOG_EXPORTED`)):(T.textContent=`No events to export for example: ${P}`,z(`EVENT_LOG_EXPORT_SKIPPED (empty)`))}),window.addEventListener(`keydown`,e=>{if(e.target===t)return;let n=he(e.key);n&&(e.preventDefault(),ue(n))}),window.addEventListener(`beforeunload`,()=>{U()}),xe(F,M),oe.apply(),se.apply(),I.apply(),ce.apply(),H();let ye=R();z(`BOOT`),z(`INITIAL_LOAD`,ye),L.renderActive()}jt().catch(e=>{let t=document.querySelector(`#status`);t&&(t.textContent=`Boot error: ${String(e)}`)});