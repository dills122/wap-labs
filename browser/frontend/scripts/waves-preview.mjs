import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startVitePreview } from '../../../engine-wasm/host-sample/scripts/vite-preview-harness.mjs';

export async function startWavesPreview() {
  const root = path.resolve(import.meta.dirname, '..');
  const outDir = await mkdtemp(path.join(tmpdir(), 'waves-preview-'));
  let server;
  async function close() {
    await server?.close();
    await rm(outDir, { recursive: true, force: true });
  }
  try {
    const preview = await startVitePreview({
      root,
      configFile: path.join(root, 'vite.config.ts'),
      entry: path.join(root, 'browser-story.html'),
      outDir
    });
    server = preview.server;
    return { baseUrl: preview.baseUrl, close };
  } catch (error) {
    await close();
    throw error;
  }
}
