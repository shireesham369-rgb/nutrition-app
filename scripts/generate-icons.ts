// Writes the app icons in public/icons/ (approved decision D1, 19 Dec 2026): a capital N in the bundled
// Newsreader font on the olive brand surface, from existing tokens only. No new artwork.
// Run with `node scripts/generate-icons.ts`; it renders with the preinstalled Chromium through Playwright.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { tokenValue } from './pwa.ts';

export const ICONS = [
  // "any" icons fill the square; platforms round the corners themselves.
  { file: 'icon-192.png', size: 192, letter: 0.62 },
  { file: 'icon-512.png', size: 512, letter: 0.62 },
  { file: 'apple-touch-icon-180.png', size: 180, letter: 0.62 },
  // Maskable: the letter stays inside the 80% safe circle.
  { file: 'icon-maskable-512.png', size: 512, letter: 0.46 },
] as const;

const root = join(import.meta.dirname, '..');
const font = readFileSync(join(root, 'src/assets/fonts/newsreader/newsreader-latin-opsz-normal.woff2')).toString('base64');
const background = tokenValue('--surface-hero');
const ink = tokenValue('--text-on-brand');
const out = join(root, 'public/icons');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const icon of ICONS) {
  await page.setViewportSize({ width: icon.size, height: icon.size });
  await page.setContent(`<!doctype html><style>
    @font-face { font-family: Newsreader; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 200 800; }
    html, body { margin: 0; }
    div { width: ${icon.size}px; height: ${icon.size}px; background: ${background}; color: ${ink}; display: grid; place-items: center;
      font: 500 ${Math.round(icon.size * icon.letter)}px/1 Newsreader; font-optical-sizing: auto; }
    span { transform: translateY(13%); }
  </style><div><span>N</span></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, icon.file), omitBackground: false });
  console.log(`wrote public/icons/${icon.file}`);
}
await browser.close();
