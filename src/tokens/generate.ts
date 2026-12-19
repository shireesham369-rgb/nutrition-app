// Turns the Figma snapshot (figma-variables.json) into the token CSS files.
// Pure functions: used by scripts/generate-tokens.ts to write the files, and by
// tokens.test.ts to check that the committed CSS still matches the snapshot.

export type FigmaValue = string | number | { alias: string };

export interface FigmaVariable {
  name: string;
  type: 'COLOR' | 'FLOAT' | 'STRING';
  value: FigmaValue;
}

export interface FigmaCollection {
  name: 'Brand' | 'Alias' | 'Mapped';
  mode: string;
  variables: FigmaVariable[];
}

export interface FigmaTextStyle {
  name: string;
  fontFamily: string;
  fontStyle: string;
  fontWeight: number;
  fontSize: number;
  lineHeightPx: number;
  letterSpacingPercent: number;
  textCase: 'ORIGINAL' | 'UPPER';
  boundVariables: { fontFamily: string; fontSize: string; fontWeight: string; lineHeight: string };
}

export interface FigmaEffectStyle {
  name: string;
  type: 'DROP_SHADOW';
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  alpha: number;
}

export interface FigmaSnapshot {
  source: { fileKey: string; capturedAt: string };
  collections: FigmaCollection[];
  textStyles: FigmaTextStyle[];
  effectStyles: FigmaEffectStyle[];
}

const PREFIX: Record<FigmaCollection['name'], string> = { Brand: 'brand-', Alias: 'alias-', Mapped: '' };

/** The Figma path lower-cased, with slashes and spaces turned into hyphens. */
export function slug(name: string): string {
  return name.toLowerCase().replace(/[/\s]+/g, '-');
}

/** The CSS custom property for a variable of a collection, e.g. Brand "Color/Olive/700" → --brand-color-olive-700. */
export function cssVar(collection: FigmaCollection['name'], name: string): string {
  return `--${PREFIX[collection]}${slug(name)}`;
}

const FONT_FALLBACK: Record<string, string> = {
  Figtree: 'system-ui, sans-serif',
  Newsreader: 'Georgia, serif',
};

// Type sizes become rem so they follow the reader's browser text size. At the
// default 16 px root they equal Figma's px values exactly.
function rem(px: number): string {
  return `${+(px / 16).toFixed(4)}rem`;
}

function brandValue(v: FigmaVariable): string {
  if (typeof v.value === 'object') throw new Error(`Brand variable ${v.name} is an alias`);
  if (v.type === 'COLOR') return String(v.value);
  if (v.type === 'STRING') return `"${v.value}"`;
  const n = Number(v.value);
  if (v.name.startsWith('Typography/Font Size/') || v.name.startsWith('Typography/Line Height/')) return rem(n);
  if (v.name.startsWith('Typography/Font Weight/')) return String(n);
  return n === 0 ? '0' : `${n}px`;
}

function aliasValue(v: FigmaVariable): string {
  if (typeof v.value !== 'object') throw new Error(`${v.name} is not an alias`);
  const [collection, target] = v.value.alias.split(':') as [FigmaCollection['name'], string];
  return `var(${cssVar(collection, target)})`;
}

const HEADER = (what: string, snap: FigmaSnapshot) =>
  `/* Generated from src/tokens/figma-variables.json (Figma ${snap.source.fileKey}, captured ${snap.source.capturedAt}).\n` +
  `   ${what}\n   Do not edit by hand: run \`npm run tokens\`. tokens.test.ts fails if this file and the snapshot differ. */\n`;

function collectionCss(snap: FigmaSnapshot, name: FigmaCollection['name'], what: string): string {
  const c = snap.collections.find((x) => x.name === name);
  if (!c) throw new Error(`Missing collection ${name}`);
  const lines = c.variables.map(
    (v) => `  ${cssVar(name, v.name)}: ${name === 'Brand' ? brandValue(v) : aliasValue(v)};`,
  );
  return `${HEADER(what, snap)}\n:root {\n${lines.join('\n')}\n}\n`;
}

export function textStyleSlug(name: string): string {
  return slug(name);
}

function textStyleCss(s: FigmaTextStyle): string[] {
  const b = (n: string) => `var(${cssVar('Brand', n)})`;
  const id = textStyleSlug(s.name);
  const family = `${b(s.boundVariables.fontFamily)}, ${FONT_FALLBACK[s.fontFamily] ?? 'sans-serif'}`;
  return [
    `  --font-${id}: ${b(s.boundVariables.fontWeight)} ${b(s.boundVariables.fontSize)} / ${b(s.boundVariables.lineHeight)} ${family};`,
    `  --letter-spacing-${id}: ${s.letterSpacingPercent === 0 ? '0' : `${s.letterSpacingPercent / 100}em`};`,
    `  --text-case-${id}: ${s.textCase === 'UPPER' ? 'uppercase' : 'none'};`,
  ];
}

function effectCss(e: FigmaEffectStyle): string {
  const hex = e.color.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const px = (n: number) => (n === 0 ? '0' : `${n}px`);
  return `  --${slug(e.name)}: ${px(e.x)} ${px(e.y)} ${px(e.blur)} ${px(e.spread)} rgb(${r} ${g} ${b} / ${e.alpha});`;
}

export function generateBrandCss(snap: FigmaSnapshot): string {
  return collectionCss(snap, 'Brand', 'Brand collection: raw colours, type, spacing and radius scales.');
}

export function generateAliasCss(snap: FigmaSnapshot): string {
  return collectionCss(snap, 'Alias', 'Alias collection: colour roles. Every value is a Brand reference.');
}

export function generateMappedCss(snap: FigmaSnapshot): string {
  const base = collectionCss(snap, 'Mapped', 'Mapped collection (semantic colours, every value an Alias reference), text styles and effect styles.');
  const styles = [
    '',
    '/* Text styles: weight, size / line height and family are the Brand variables the Figma style binds.',
    '   Figma has no letter-spacing variables, so letter spacing and case come from the style itself. */',
    ':root {',
    ...snap.textStyles.flatMap(textStyleCss),
    '}',
    '',
    '/* Effect styles. */',
    ':root {',
    ...snap.effectStyles.map(effectCss),
    '}',
    '',
  ];
  return base + styles.join('\n');
}

const camel = (id: string) => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** One class per Figma text style, for `composes:` in component CSS Modules. */
export function generateTypographyModule(snap: FigmaSnapshot): string {
  const rules = snap.textStyles.map((s) => {
    const id = textStyleSlug(s.name);
    return `/* ${s.name}: ${s.fontFamily} ${s.fontStyle} ${s.fontSize}/${s.lineHeightPx} */\n.${camel(id)} {\n  font: var(--font-${id});\n  letter-spacing: var(--letter-spacing-${id});\n  text-transform: var(--text-case-${id});\n}`;
  });
  return `${HEADER('One class per Figma text style, for `composes:` in component CSS Modules.', snap)}\n${rules.join('\n\n')}\n`;
}

export function textStyleClassName(name: string): string {
  return camel(textStyleSlug(name));
}

export const GENERATED_FILES = {
  'brand.css': generateBrandCss,
  'alias.css': generateAliasCss,
  'mapped.css': generateMappedCss,
  'typography.module.css': generateTypographyModule,
} as const;
