// Design-system rule: components use only Mapped (semantic) colour tokens and the named
// Brand scales for spacing, radius and type. No hard-coded colour, size or timing value.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCustomProperties } from '../tokens/resolve.ts';

const root = import.meta.dirname;
const tokens = join(root, '..', 'tokens');
const defined = parseCustomProperties(
  ['brand.css', 'alias.css', 'mapped.css', 'extensions.css', 'nutrients.css', 'sizes.css'].map((f) => readFileSync(join(tokens, f), 'utf8')).join('\n'),
);

// Components, and the screens and app shell built from them (Milestone 5), follow the same rule.
const sheets = (dir: string, prefix: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.module.css'))
    .map((f) => ({ name: `${prefix}${f}`, css: readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
const files = [...sheets(root, ''), ...sheets(join(root, '..', 'screens'), 'screens/'), ...sheets(join(root, '..', 'app'), 'app/')];

// Values inside url(), composes: lines and selectors are not style values.
const declarations = (css: string) =>
  [...css.matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)].filter(([, prop]) => prop !== 'composes').map(([, prop, value]) => ({ prop, value }));

describe('component CSS uses tokens only', () => {
  it('found the component style sheets', () => {
    expect(files.length).toBeGreaterThanOrEqual(30);
  });

  for (const { name, css } of files) {
    describe(name, () => {
      const decls = declarations(css);
      const locals = new Set(decls.filter((d) => d.prop.startsWith('--')).map((d) => `--${d.prop.replace(/^--/, '')}`));

      it('has no hard-coded colour', () => {
        for (const { prop, value } of decls) expect(value, prop).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|color-mix)\(/i);
      });

      it('has no raw length or time (other than 0 and percentages)', () => {
        for (const { prop, value } of decls) {
          const stripped = value.replace(/var\([^)]*\)/g, '');
          expect(stripped, `${prop}: ${value}`).not.toMatch(/(^|[^\w-])-?\d*\.?\d+(px|rem|em|pt|ms|s|vh|dvh|svh|vw)\b/);
        }
      });

      it('uses no Brand colour or Alias token directly', () => {
        expect(css).not.toMatch(/var\(--(brand-color|alias)-/);
      });

      // A var() with a fallback is a hook a screen may set (e.g. --toast-offset above the tab bar).
      it('refers only to defined tokens', () => {
        for (const m of css.matchAll(/var\((--[\w-]+)\s*\)/g)) {
          expect(defined.has(m[1]) || locals.has(m[1]), m[1]).toBe(true);
        }
      });
    });
  }
});
