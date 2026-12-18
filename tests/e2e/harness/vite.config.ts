// Test-only bundle for the Playwright storage tests. It is built into dist-harness/ (gitignored), served
// only by the local test server, and never part of the app build or of any deployment.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  base: '/nutrition-app/__storage-harness__/',
  publicDir: false,
  build: { outDir: fileURLToPath(new URL('../../../dist-harness', import.meta.url)), emptyOutDir: true },
});
