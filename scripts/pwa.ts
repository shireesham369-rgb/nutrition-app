// The web app manifest and the list of bundled food data files, shared by vite.config.ts and tests.
// Colours come from the Mapped tokens (src/tokens), never typed here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCustomProperties, resolveVar } from '../src/tokens/resolve.ts';

/** The bundled food data in public/data, loaded by the app and cached for offline use. */
export const DATA_FILES = ['foods.json', 'recipes.json', 'search-index.json', 'search-notes.json'] as const;

const TOKEN_FILES = ['brand.css', 'alias.css', 'mapped.css'];

/** A Mapped token's final value, for places that cannot read CSS variables (the manifest, meta tags). */
export function tokenValue(name: string): string {
  const css = TOKEN_FILES.map((f) => readFileSync(join(import.meta.dirname, '..', 'src', 'tokens', f), 'utf8')).join('\n');
  return resolveVar(parseCustomProperties(css), name);
}

/** The pull request number in a preview base path ("/nutrition-app/pr-preview/pr-12/"), or null. */
export function previewOf(base: string): number | null {
  const m = /\/pr-preview\/pr-(\d+)\/?$/.exec(base);
  return m ? Number(m[1]) : null;
}

/** The splash and status bar colours: the page surface and the olive brand surface. */
export const MANIFEST_COLOURS = { background: '--surface-page', theme: '--surface-hero' } as const;

export function appManifest(base: string) {
  const pr = previewOf(base);
  return {
    // Production and each preview are separate apps, so a preview can be installed without touching production.
    id: base,
    name: pr === null ? 'Nutrition app' : `Nutrition app (PR ${pr})`,
    short_name: pr === null ? 'Nutrition' : `Nutrition PR ${pr}`,
    description: 'See how everyday food choices relate to your own nutrition goals. Works offline; your data stays on this device.',
    lang: 'en',
    start_url: base,
    scope: base,
    display: 'standalone' as const,
    orientation: 'portrait' as const,
    background_color: tokenValue(MANIFEST_COLOURS.background),
    theme_color: tokenValue(MANIFEST_COLOURS.theme),
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
