/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production is served from /nutrition-app/ on GitHub Pages. Pull request
// previews set BASE_PATH to /nutrition-app/pr-preview/pr-<n>/.
const base = process.env.BASE_PATH ?? '/nutrition-app/';

// The design system showcase (showcase/index.html) is a review tool. It is built only when
// SHOWCASE=1 (pull request previews and the simulated preview in end-to-end tests), never for
// production. `npm run dev` serves it locally at /nutrition-app/showcase/.
const input: Record<string, string> = { index: fileURLToPath(new URL('./index.html', import.meta.url)) };
if (process.env.SHOWCASE === '1') input.showcase = fileURLToPath(new URL('./showcase/index.html', import.meta.url));

// The app version written into backups.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react()],
  build: { rollupOptions: { input } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'data/scripts/**/*.test.ts', 'scripts/**/*.test.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
});
