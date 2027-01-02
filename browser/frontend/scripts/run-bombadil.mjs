import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { startWavesPreview } from './waves-preview.mjs';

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
  for await (const line of createInterface({ input: reader.stdout })) {
    const { metadata } = JSON.parse(line);
    const shell = metadata?.snapshots?.find((snapshot) => snapshot.name === 'shell')?.value;
    if (!shell?.ready) continue;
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
}

const { values } = parseArgs({
  options: {
    'time-limit': { type: 'string' },
    reproduce: { type: 'string' },
    suite: { type: 'string', default: 'waves' }
  }
});
const suites = ['waves', 'forms', 'navigation', 'devtools'];
if (!suites.includes(values.suite) && values.suite !== 'all') {
  throw new Error('Choose --suite waves, forms, navigation, devtools or all');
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
// Ubuntu CI runners block the user namespaces that Chromium's sandbox needs, so Chromium exits at
// startup there. Playwright turns the sandbox off by default. Local runs keep it on.
const sandbox = process.env.CI && process.platform === 'linux' ? ['--no-sandbox'] : [];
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
        ...sandbox,
        '--output-path',
        trace,
        ...mode,
        preview.baseUrl,
        path.join(root, `e2e/bombadil/${suite}.ts`)
      ],
      {
        stdio: 'inherit',
        env: { ...process.env, CHROME: process.env.CHROME || chromium.executablePath() }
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
