/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { appManifest, DATA_FILES, MANIFEST_COLOURS, tokenValue } from './scripts/pwa.ts';

// Production is served from /nutrition-app/ on GitHub Pages. Pull request
// previews set BASE_PATH to /nutrition-app/pr-preview/pr-<n>/.
const base = process.env.BASE_PATH ?? '/nutrition-app/';

// The design system showcase (showcase/index.html) is a review tool. It is built only when
// SHOWCASE=1 (pull request previews and the simulated preview in end-to-end tests), never for
// production. `npm run dev` serves it locally at /nutrition-app/showcase/.
const input: Record<string, string> = { index: fileURLToPath(new URL('./index.html', import.meta.url)) };
if (process.env.SHOWCASE === '1') {
  input.showcase = fileURLToPath(new URL('./showcase/index.html', import.meta.url));
  // V2 milestone 2a: the two Today layouts under review.
  input.showcaseToday = fileURLToPath(new URL('./showcase/today/index.html', import.meta.url));
}

// The app version written into backups.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// A content hash of each bundled food data file. The app asks for exactly this version and checks it on
// arrival, so app code and food data from different releases are never used together.
const dataVersions = Object.fromEntries(
  DATA_FILES.map((name) => [name, createHash('sha256').update(readFileSync(new URL(`./public/data/${name}`, import.meta.url))).digest('hex')]),
);

// Tests only: a second build (BUILD_VARIANT=b) differs from the first by this string alone, to test updates.
const buildVariant = process.env.BUILD_VARIANT ?? 'a';

// Every precached file carries its SHA-256 integrity, so a file that changed mid-deploy fails the
// install (which is retried later) instead of mixing two releases in the offline cache.
let outDir = 'dist';
const captureOutDir: Plugin = {
  name: 'capture-out-dir',
  configResolved(config) {
    outDir = resolve(config.root, config.build.outDir);
  },
};

// Head tags for installing: the theme colour (from the Mapped tokens) and the iPhone home screen tags.
const pwaHead: Plugin = {
  name: 'pwa-head',
  transformIndexHtml: {
    order: 'post',
    handler: (html, ctx) =>
      /showcase\/(today\/)?index\.html$/.test(ctx.filename)
        ? html
        : html.replace(
            '</head>',
            [
              `<meta name="theme-color" content="${tokenValue(MANIFEST_COLOURS.theme)}" />`,
              `<meta name="description" content="${appManifest(base).description}" />`,
              `<link rel="icon" type="image/png" href="${base}icons/icon-192.png" />`,
              `<link rel="apple-touch-icon" href="${base}icons/apple-touch-icon-180.png" />`,
              '<meta name="apple-mobile-web-app-capable" content="yes" />',
              '<meta name="mobile-web-app-capable" content="yes" />',
              `<meta name="apple-mobile-web-app-title" content="${appManifest(base).short_name}" />`,
              '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
              '</head>',
            ].join('\n    '),
          ),
  },
};

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __DATA_VERSIONS__: JSON.stringify(dataVersions),
    // Review tools that production builds leave out entirely.
    __PREVIEW_BUILD__: JSON.stringify(/\/pr-preview\/pr-\d+\/$/.test(base)),
    __BUILD_VARIANT__: JSON.stringify(buildVariant),
  },
  plugins: [
    captureOutDir,
    pwaHead,
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      // The app registers the worker itself (src/app/offline.ts), to report "ready offline" honestly.
      injectRegister: false,
      manifest: appManifest(base),
      includeManifestIcons: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,json,webmanifest}'],
        globIgnores: ['404.html', 'showcase/**'],
        // A classic script: every engine can run it.
        rollupFormat: 'iife',
        // The food database (3.6 MB) and search index (2.8 MB) must be cached for offline search.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((e) => ({
              ...e,
              integrity: `sha256-${createHash('sha256').update(readFileSync(join(outDir, e.url))).digest('base64')}`,
            })),
            warnings: [],
          }),
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: { rollupOptions: { input } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'data/scripts/**/*.test.ts', 'scripts/**/*.test.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
});
