import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Use relative asset paths so dist can be hosted under /simulator on GitHub Pages.
  base: './',
  server: {
    fs: {
      // The harness uses the engine package and the browser diagnostic URL policy.
      allow: [
        path.resolve(dirname, '..'),
        path.resolve(dirname, '../../browser/contracts'),
        path.resolve(dirname, '../../browser/frontend/src/app/diagnostic-projection.ts')
      ]
    }
  }
});
