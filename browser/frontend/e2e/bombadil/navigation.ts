import { always, next } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser';
import { buttonClicks, pressKeys, shell, whenReady } from './common.ts';
export * from './properties.ts';

// Fill only fixture URLs. The browser then submits with Go or Enter.
const fill = registerCustomAction('address', async (document, _window, url: string) => {
  const address = document.querySelector<HTMLInputElement>('#fetch-url')!;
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
    address: document.querySelector<HTMLInputElement>('#fetch-url')?.value ?? '',
    // Before the first successful network load, the displayed deck is still local.
    committed: evidence?.snapshot?.baseUrl ?? null,
    recovery: !!document.getElementById('navigation-recovery')?.checkVisibility(),
    detailsFocused:
      document.activeElement?.matches('[data-devtools-value="navigation-status"]') ?? false
  };
});

export const recoveryMatchesFailure = always(() => {
  const { status, recovery } = navigation.current;
  return shell.current.mode !== 'network' || recovery === (status === 'error');
});
export const recoveryControlsReachTheirTarget = always(() => {
  const { click, focus, view } = shell.current;
  if (click === 'btn-navigation-change-route') return focus === 'fetch-url';
  if (click === 'btn-navigation-retry' && navigation.current.recovery) return focus === click;
  if (click === 'btn-navigation-details') return navigation.current.detailsFocused;
  if (click === 'btn-navigation-return') {
    return view === 'viewport' && focus === 'viewport' && !navigation.current.recovery;
  }
  return true;
});
export const submissionLoadsOrPreservesDeck = always(() => {
  const { staged, address, committed } = navigation.current;
  const { card, index } = shell.current;
  if (!staged) return true;
  return next(() => {
    if (shell.current.click !== 'btn-fetch-url' && shell.current.key !== 13) return true;
    const after = navigation.current;
    if (address.includes('/missing')) {
      return (
        after.recovery &&
        ['fetch-url', 'btn-fetch-url', 'btn-navigation-retry'].includes(
          shell.current.focus ?? ''
        ) &&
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
    [1, buttonClicks('btn-mode-network').when(() => !network())],
    [1, buttonClicks('btn-fetch-url').when(() => navigation.current.staged)],
    [1, pressKeys(13).when(() => navigation.current.staged)],
    [4, addresses.when(enterAddress)],
    [3, buttonClicks('btn-back', 'btn-reload', 'btn-enter').when(enterAddress)],
    [
      7,
      buttonClicks(
        'btn-navigation-return',
        'btn-navigation-retry',
        'btn-navigation-change-route',
        'btn-navigation-details'
      ).when(recovering)
    ],
    [4, buttonClicks('btn-library', 'btn-preferences', 'btn-welcome-toggle').when(recovering)],
    [3, pressKeys(27).when(() => recovering() && shell.current.focus === 'fetch-url')]
  ])
);
