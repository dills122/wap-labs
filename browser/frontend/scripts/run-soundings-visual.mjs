import os from 'node:os';
import { build } from 'vite';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';

const image =
  'mcr.microsoft.com/playwright@sha256:766137e2d9caad4744187e53cdc89320ba6f2eb57cff097374020944b44dd0a9';

export function runSoundingsVisual(frontend, dist, output, update, progress = false) {
  const require = createRequire(import.meta.url);
  const playwright = createRequire(require.resolve('@playwright/test/package.json'));
  const core = createRequire(playwright.resolve('playwright/package.json'));
  const baseline = path.join(frontend, 'visual-baselines');
  mkdirSync(output, { recursive: true });
  execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '--platform',
      'linux/amd64',
      '--network',
      'none',
      '--shm-size',
      '512m',
      '--label',
      'ao.session=' + (process.env.AO_SESSION_ID ?? 'local'),
      '-v',
      path.join(frontend, 'src/styles/waves-palette.css') + ':/palette.css:ro',
      '-v',
      dist + ':/story:ro',
      '-v',
      path.dirname(core.resolve('playwright-core/package.json')) +
        ':/runner/node_modules/playwright-core:ro',
      '-v',
      path.join(frontend, 'scripts') + ':/runner/scripts:ro',
      '-v',
      baseline + ':/baseline:' + (update ? 'rw' : 'ro'),
      '-v',
      output + ':/results:rw',
      image,
      'node',
      '/runner/scripts/soundings/capture.mjs',
      ...(update ? ['--update'] : []),
      ...(progress ? ['--progress'] : [])
    ],
    { stdio: 'inherit' }
  );
}

export async function buildRenderedStory(frontend, outDir) {
  await build({
    root: frontend,
    configFile: path.join(frontend, 'vite.config.ts'),
    build: {
      outDir: outDir,
      emptyOutDir: true,
      rollupOptions: {
        input: {
          story: path.join(frontend, 'browser-story.html'),
          devtools: path.join(frontend, 'devtools.html')
        }
      }
    }
  });
}

if (import.meta.main) {
  const frontend = path.resolve(import.meta.dirname, '..');
  const dist = mkdtempSync(path.join(os.tmpdir(), 'waves-visual-'));
  try {
    await buildRenderedStory(frontend, dist);
    runSoundingsVisual(
      frontend,
      dist,
      process.env.WAVES_VISUAL_OUTPUT_DIR ?? path.join(frontend, 'test-results/soundings'),
      process.argv.includes('--update-visual'),
      process.argv.includes('--progress')
    );
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
}
