// Checks the committed token CSS against the saved Figma snapshot (figma-variables.json).
// This verifies the code against the SNAPSHOT only. It cannot see changes made in Figma after
// the capture date: finding live drift needs a new read-only capture of the Figma file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GENERATED_FILES, cssVar, type FigmaSnapshot } from './generate.ts';
import { parseCustomProperties, resolveVar } from './resolve.ts';

const dir = import.meta.dirname;
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const snap = JSON.parse(read('figma-variables.json')) as FigmaSnapshot;
const all = parseCustomProperties(['brand.css', 'alias.css', 'mapped.css', 'extensions.css', 'nutrients.css', 'sizes.css'].map(read).join('\n'));
const collection = (name: string) => snap.collections.find((c) => c.name === name)!;

describe('generated token files', () => {
  for (const [file, generate] of Object.entries(GENERATED_FILES)) {
    it(`${file} matches what the snapshot generates`, () => {
      expect(read(file)).toBe(generate(snap));
    });
  }
});

describe('snapshot coverage', () => {
  it('has the captured variable counts', () => {
    expect(snap.collections.map((c) => [c.name, c.variables.length])).toEqual([
      ['Brand', 125],
      ['Alias', 51],
      ['Mapped', 44],
    ]);
    expect(snap.textStyles).toHaveLength(13);
    expect(snap.effectStyles).toHaveLength(3);
  });

  it('defines every Brand variable with its Figma value', () => {
    for (const v of collection('Brand').variables) {
      const css = all.get(cssVar('Brand', v.name));
      expect(css, v.name).toBeDefined();
      if (v.type === 'COLOR') expect(css).toBe(v.value);
      else if (/^Typography\/(Font Size|Line Height)\//.test(v.name)) expect(parseFloat(css!) * 16, v.name).toBeCloseTo(Number(v.value), 6);
      else if (v.type === 'FLOAT' && !v.name.startsWith('Typography/Font Weight/')) expect(parseFloat(css!), v.name).toBe(Number(v.value));
    }
  });

  it('points every Alias and Mapped variable at the variable Figma aliases', () => {
    for (const name of ['Alias', 'Mapped'] as const) {
      for (const v of collection(name).variables) {
        const [target, path] = (v.value as { alias: string }).alias.split(':') as ['Brand' | 'Alias', string];
        expect(all.get(cssVar(name, v.name)), v.name).toBe(`var(${cssVar(target, path)})`);
      }
    }
  });

  it('keeps Brand → Alias → Mapped layering for colours', () => {
    for (const v of collection('Alias').variables) expect((v.value as { alias: string }).alias).toMatch(/^Brand:/);
    for (const v of collection('Mapped').variables) expect((v.value as { alias: string }).alias).toMatch(/^Alias:/);
  });

  it('resolves every token without missing or circular references', () => {
    for (const name of all.keys()) expect(() => resolveVar(all, name), name).not.toThrow();
  });
});

describe('code-only extensions', () => {
  const ext = parseCustomProperties(read('extensions.css'));
  const mapped = new Set(collection('Mapped').variables.map((v) => cssVar('Mapped', v.name)));

  it('adds no new colour value: each points to an existing Alias or Mapped token', () => {
    for (const [name, value] of ext) {
      const refs = [...value.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
      expect(refs.length, name).toBeGreaterThan(0);
      expect(value.replace(/var\(--[\w-]+\)/g, ''), name).not.toMatch(/#|\b(rgb|hsl)a?\(/);
      for (const r of refs) expect(r.startsWith('--alias-color-') || mapped.has(r), `${name} → ${r}`).toBe(true);
    }
  });

  it('does not redefine a Figma variable', () => {
    for (const name of ext.keys()) expect(mapped.has(name), name).toBe(false);
  });

  it('uses 40% Base Black for the scrim', () => {
    expect(ext.get('--surface-scrim')).toBe('color-mix(in srgb, var(--alias-color-base-black) 40%, transparent)');
  });
});
