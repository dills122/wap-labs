import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import {
  buttonClicks,
  drawnStrip,
  ids,
  lateEvent,
  pressKeys,
  selectors,
  shell,
  tabIdPrefix,
  whenReady,
  wml
} from './common.ts';
import { TASK_FAILED } from './error-texts.ts';
export * from './properties.ts';

// Fill only fixture URLs. The browser then submits with Go or Enter.
const fill = registerCustomAction('address', async (document, _window, url: string) => {
  const address = document.getElementById(ids.address) as HTMLInputElement;
  address.focus();
  address.value = url;
  address.dispatchEvent(new Event('input', { bubbles: true }));
});
const addresses = actions(() => [
  fill('http://fixtures.test/examples/basic.wml#next'),
  fill('http://fixtures.test/examples/yourFirstDeck.wml'),
  fill('http://fixtures.test/missing'),
  fill('http://fixtures.test/missing#missing')
]);

const navigation = extract(({ window, document, lastAction }) => {
  const evidence = window.__WAVENAV_STORY_EVIDENCE__?.collect();
  const custom =
    lastAction && typeof lastAction === 'object' && 'Custom' in lastAction
      ? lastAction.Custom.name
      : null;
  return {
    staged: custom === 'address',
    healthIsLate: custom === 'lateHealth',
    status: evidence?.session.navigationStatus ?? null,
    address: (document.getElementById(ids.address) as HTMLInputElement | null)?.value ?? '',
    // Before the first successful network load, the displayed deck is still local.
    committed: evidence?.snapshot?.baseUrl ?? null,
    recovery: !!document.getElementById(ids.recovery)?.checkVisibility(),
    detailsFocused: document.activeElement?.matches(selectors.navigationStatus) ?? false,
    toolsOpen: !!document.getElementById(ids.health)?.checkVisibility()
  };
});

// Pastes WML on the Source tab. The button that opens it is below the fold, and the next click can reach it then.
// The second is no deck, so it opens nothing and the failure stands.
const pasted = [
  wml('<card id="pasted"><p><a href="#more">More</a></p></card><card id="more"><p>More</p></card>'),
  '<html></html>'
];
const paste = registerCustomAction('paste', async (document, _window, text: string) => {
  document.getElementById(`${tabIdPrefix}source`)!.click();
  (document.getElementById(ids.rawWml) as HTMLTextAreaElement).value = text;
  document.getElementById(ids.loadRaw)!.scrollIntoView({ block: 'center' });
});
const pastes = actions(() => pasted.map((text) => paste(text)));

// Presses Health, and then Edit address, which is answered first. Then a timer's task fails. So what Health
// comes to is late, and the failure matters more.
const lateHealth = registerCustomAction('lateHealth', async (document, window) => {
  document.getElementById(ids.health)!.click();
  document.getElementById(ids.editAddress)!.click();
  window.__WAVENAV_STORY_EVIDENCE__?.postStatus(TASK_FAILED);
});
// The failure keeps the strip, and the docked Tools panel has the result.
export const lateResultGivesWay = always(() => {
  const { rules, posted, toolsResult, commandRunning } = drawnStrip.current;
  if (!navigation.current.healthIsLate) return true;
  if (!posted.startsWith('Health:')) return commandRunning; // Health has no answer yet.
  return rules?.text === TASK_FAILED && toolsResult === posted;
});

export const recoveryMatchesFailure = always(() => {
  const { status, recovery } = navigation.current;
  return shell.current.mode !== 'network' || recovery === (status === 'error');
});
export const recoveryControlsReachTheirTarget = always(() => {
  const { click, focus, view } = shell.current;
  if (click === ids.editAddress) return focus === ids.address;
  if (click === ids.retry && navigation.current.recovery) return focus === click;
  if (click === ids.details) return navigation.current.detailsFocused;
  if (click === ids.dismiss) {
    return view === 'viewport' && focus === ids.deck && !navigation.current.recovery;
  }
  return true;
});
export const submissionLoadsOrPreservesDeck = always(() => {
  const { staged, address, committed } = navigation.current;
  const { card, index } = shell.current;
  if (!staged) return true;
  return next(() => {
    if (shell.current.click !== ids.go && shell.current.key !== 13) return true;
    const after = navigation.current;
    if (address.includes('/missing')) {
      return (
        after.recovery &&
        [ids.address, ids.go, ids.retry].includes(shell.current.focus ?? '') &&
        after.committed === committed &&
        shell.current.card === card &&
        shell.current.index === index
      );
    }
    return (
      after.status === 'loaded' &&
      after.address === address &&
      shell.current.card === (address.endsWith('#next') ? 'next' : 'start')
    );
  });
});

// Runs the link out of the basic deck, which has no answer. Its card has one other link, which leads to a card.
const runLinkOut = registerCustomAction('runLinkOut', async (document) => {
  document.getElementById(ids.down)!.click();
  document.getElementById(ids.ok)!.click();
});
const onLinkToCard = () =>
  network() &&
  shell.current.view === 'viewport' &&
  shell.current.fragment === 'next' &&
  shell.current.links === 2;

const network = () => shell.current.mode === 'network';
const enterAddress = () => network() && !navigation.current.staged;
const recovering = () => enterAddress() && navigation.current.recovery;
const withTools = () => recovering() && navigation.current.toolsOpen;
const linkHasFailed = () => recovering() && shell.current.waiting !== null;
export const explore = whenReady(
  weighted([
    [1, buttonClicks(ids.routeNetwork).when(() => !network())],
    [1, buttonClicks(ids.go).when(() => navigation.current.staged)],
    [1, pressKeys(13).when(() => navigation.current.staged)],
    [4, addresses.when(enterAddress)],
    [3, buttonClicks(ids.back, ids.reload, ids.ok).when(enterAddress)],
    [7, buttonClicks(ids.dismiss, ids.retry, ids.editAddress, ids.details).when(recovering)],
    [4, buttonClicks(ids.library, ids.preferences, ids.help).when(recovering)],
    // Details opens the Tools panel. What these come to has to be seen although the failure stands.
    [3, buttonClicks(ids.health, ids.render, ids.snapshot).when(recovering)],
    [1, actions(() => [lateHealth()]).when(withTools)],
    // Pasted WML is a load too, and ends the failure. Its button is seldom in reach, so then it is pressed.
    [3, pastes.when(withTools)],
    [8, buttonClicks(ids.loadRaw).when(recovering)],
    [1, lateEvent.when(recovering)],
    [3, pressKeys(27).when(() => recovering() && shell.current.focus === ids.address)],
    // The engine repeats a link that failed in every frame, and no key may send it again.
    [4, actions(() => [runLinkOut()]).when(onLinkToCard)],
    [8, buttonClicks(ids.up, ids.ok, ids.down).when(linkHasFailed)]
  ])
);
