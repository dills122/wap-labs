import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { chooseBrowser } from './bombadil-browser.mjs';
import { createReach } from './bombadil-reach.mjs';
import { sandboxArgs } from './bombadil-sandbox.mjs';
import { startWavesPreview } from './waves-preview.mjs';

// What a run has to reach for its suite to mean something. In the log of a passing run, a count near zero
// shows that the suite has stopped reaching it.
const reached = {
  waves: ({ scrolls, firstOks, secondOks }) =>
    `${scrolls} scrolls, ${firstOks} first OKs on a link off the display, ${secondOks} second OKs`,
  refusals: ({ refusals, heldBack }) =>
    `${refusals} refused fields, ${heldBack} events held back by an error`,
  recovery: ({ takenBack, heldBack }) =>
    `${takenBack} errors that the next OK took back, ${heldBack} events held back by one`,
  navigation: ({ toolsResults, heldBack, pasted, afterFailedLink }) =>
    `${toolsResults} late results in the docked Tools panel, ${heldBack} events held back by a failure, ` +
    `${pasted} failures ended by pasted WML, ${afterFailedLink} keys after a link that failed`
};

// The CLI can hit its time limit during startup and still exit successfully.
// Read completed actions from the trace, not the progress log of attempted ones.
async function summarize(trace, suite) {
  const reader = spawn('bombadil', ['trace', trace, '--json', '--drop-excluded'], {
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const closed = once(reader, 'close');
  let actions = 0;
  const views = new Set();
  const cards = new Set();
  const reach = createReach();
  for await (const line of createInterface({ input: reader.stdout })) {
    const { metadata } = JSON.parse(line);
    const find = (name) => metadata?.snapshots?.find((snapshot) => snapshot.name === name)?.value;
    const shell = find('shell');
    if (!shell?.ready) continue;
    reach.add(shell, find('strip'), find('drawnStrip'));
    views.add(shell.view);
    cards.add(shell.card);
    const action = metadata.action;
    if (action?.Click || action?.PressKey || action?.TypeText) actions++;
  }
  const [code] = await closed;
  if (code !== 0) throw new Error('Could not read the Bombadil trace');
  if (!actions)
    throw new Error('No Waves interaction completed. Check startup or increase --time-limit.');
  console.log(
    `${suite} completed ${actions} interactions across ${views.size} views and ${cards.size} card IDs.`
  );
  if (reached[suite]) console.log(`${suite} reached ${reached[suite](reach.counts)}.`);
}

const { values } = parseArgs({
  options: {
    'time-limit': { type: 'string' },
    reproduce: { type: 'string' },
    suite: { type: 'string', default: 'waves' }
  }
});
const suites = ['waves', 'forms', 'refusals', 'recovery', 'navigation', 'devtools'];
if (!suites.includes(values.suite) && values.suite !== 'all') {
  throw new Error('Choose --suite waves, forms, refusals, recovery, navigation, devtools or all');
}
if (values.reproduce && values.suite === 'all') {
  throw new Error('Replay a trace with the individual suite that recorded it');
}
if (values.reproduce && values['time-limit']) {
  throw new Error('Choose either --time-limit or --reproduce');
}

const root = path.resolve(import.meta.dirname, '..');
const results = path.join(root, 'test-results/bombadil');
await mkdir(results, { recursive: true });
const browser = chooseBrowser(process.env, chromium.executablePath());
const version = browser.path && execFileSync(browser.path, ['--version'], { encoding: 'utf8' });
console.log('Browser:', [version?.trim(), browser.path].filter(Boolean).join(', '), `(${browser.why})`);
const preview = await startWavesPreview();
try {
  const mode = values.reproduce
    ? ['--reproduce', values.reproduce]
    : ['--exit-on-violation', '--time-limit', values['time-limit'] ?? '30s'];
  for (const suite of values.suite === 'all' ? suites : [values.suite]) {
    const trace = path.join(results, `${suite}-${Date.now()}.bin`);
    console.log('Waves trace:', trace);
    const child = spawn(
      'bombadil',
      [
        'browser',
        'test',
        '--headless',
        ...sandboxArgs(process.env),
        '--output-path',
        trace,
        ...mode,
        preview.baseUrl,
        path.join(root, `e2e/bombadil/${suite}.ts`)
      ],
      {
        stdio: 'inherit',
        env: { ...process.env, ...(browser.path ? { CHROME: browser.path } : {}) }
      }
    );
    const [code] = await once(child, 'close');
    if (code !== 0) {
      process.exitCode = code ?? 1;
      if (code === 2)
        console.error(
          `Replay with pnpm --dir browser/frontend test:bombadil --suite ${suite} --reproduce "${trace}"`
        );
      break;
    }
    await summarize(trace, suite);
  }
} finally {
  await preview.close();
}
