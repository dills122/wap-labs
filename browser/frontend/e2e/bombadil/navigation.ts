import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, ids, pressKeys, selectors, shell, whenReady } from './common.ts';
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
  return {
    staged: !!lastAction && typeof lastAction === 'object' && 'Custom' in lastAction,
    status: evidence?.session.navigationStatus ?? null,
    address: (document.getElementById(ids.address) as HTMLInputElement | null)?.value ?? '',
    // Before the first successful network load, the displayed deck is still local.
    committed: evidence?.snapshot?.baseUrl ?? null,
    recovery: !!document.getElementById(ids.recovery)?.checkVisibility(),
    detailsFocused: document.activeElement?.matches(selectors.navigationStatus) ?? false
  };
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

const network = () => shell.current.mode === 'network';
const enterAddress = () => network() && !navigation.current.staged;
const recovering = () => enterAddress() && navigation.current.recovery;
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
    [3, pressKeys(27).when(() => recovering() && shell.current.focus === ids.address)]
  ])
);
