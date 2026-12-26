// Measured contrast of the token pairs components use (WCAG 2.2: 4.5:1 for text,
// 3:1 for icons, control boundaries, focus indicators and meaningful graphics).
// Automated ratios are supporting evidence only, not proof of full WCAG conformance.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast, luminance, ratioText } from './contrast.ts';
import { parseCustomProperties, resolveVar } from './resolve.ts';

const all = parseCustomProperties(
  ['brand.css', 'alias.css', 'mapped.css', 'extensions.css', 'nutrients.css', 'sizes.css'].map((f) => readFileSync(join(import.meta.dirname, f), 'utf8')).join('\n'),
);
const hex = (name: string) => resolveVar(all, name);
const ratio = (fg: string, bg: string) => contrast(hex(fg), hex(bg));

const LIGHT_SURFACES = ['--surface-card', '--surface-page', '--surface-brand-muted', '--surface-accent-muted', '--surface-focus', '--surface-card-hover', '--surface-card-pressed'];

describe('contrast helpers', () => {
  it('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(luminance('#ffffff')).toBe(1);
    expect(ratioText('#000000', '#ffffff')).toBe('21.00:1');
    expect(() => luminance('rgb(0 0 0)')).toThrow();
  });
});

describe('text on surfaces (4.5:1)', () => {
  const pairs: [string, string[]][] = [
    ['--text-primary', LIGHT_SURFACES],
    ['--text-secondary', LIGHT_SURFACES],
    ['--text-emphasis', LIGHT_SURFACES],
    ['--text-brand', LIGHT_SURFACES],
    ['--action-tonal-content', ['--surface-brand-muted', '--surface-brand-muted-hover']],
    ['--nav-active-content', ['--surface-brand-muted', '--surface-card']],
    ['--text-on-brand', ['--action-primary', '--action-primary-hover', '--action-primary-pressed']],
    ['--text-on-focus', ['--surface-focus', '--surface-accent-muted']],
    ['--text-on-focus-secondary', ['--surface-focus', '--surface-accent-muted']],
    ['--text-tertiary', ['--surface-card']],
    ['--text-error', ['--surface-error', '--surface-card']],
    ['--text-warning', ['--surface-warning', '--surface-card']],
    ['--text-success', ['--surface-success', '--surface-card']],
    ['--text-info', ['--surface-info', '--surface-card']],
  ];
  for (const [fg, bgs] of pairs) for (const bg of bgs) it(`${fg} on ${bg}`, () => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5));
});

describe('nutrient colours and the nutrition gradient (V2 Today)', () => {
  const NUTRIENTS = ['calories', 'carbs', 'protein', 'fat'];
  it('each fill is 3:1 on its own track and on a card', () => {
    for (const n of NUTRIENTS) for (const bg of [`--nutrient-${n}-track`, '--surface-card']) expect(ratio(`--nutrient-${n}`, bg), `${n} on ${bg}`).toBeGreaterThanOrEqual(3);
  });

  // The start is a color-mix: halfway between its two palette colours.
  const mixed = (a: string, b: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex(a).slice(i, i + 2), 16) + parseInt(hex(b).slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`;
  const start = mixed('--alias-color-primary-soft', '--alias-color-primary-muted');
  it('text is 4.5:1, and icons and the ring 3:1, at the strongest point of the gradient', () => {
    expect(all.get('--surface-nutrition-start')).toBe('color-mix(in srgb, var(--alias-color-primary-soft), var(--alias-color-primary-muted))');
    for (const t of ['--text-primary', '--text-secondary', '--text-emphasis']) expect(contrast(hex(t), start), t).toBeGreaterThanOrEqual(4.5);
    for (const t of ['--icon-emphasis', '--icon-default', '--border-focus', '--nutrient-calories']) expect(contrast(hex(t), start), t).toBeGreaterThanOrEqual(3);
  });
});

describe('non-text (3:1)', () => {
  it('focus ring is visible on every light surface', () => {
    for (const bg of LIGHT_SURFACES) expect(ratio('--border-focus', bg), bg).toBeGreaterThanOrEqual(3);
  });

  it('status icons and borders meet 3:1 on their own surface and on the card', () => {
    for (const t of ['error', 'warning', 'success', 'info']) {
      for (const bg of [`--surface-${t}`, '--surface-card']) {
        expect(ratio(`--icon-${t}`, bg), `icon ${t} on ${bg}`).toBeGreaterThanOrEqual(3);
        expect(ratio(`--border-${t}`, bg), `border ${t} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('decision 4: the field outline identifies the control', () => {
    for (const bg of ['--surface-card', '--surface-page']) expect(ratio('--border-control', bg)).toBeGreaterThanOrEqual(3);
  });

  it('decision 4: the Day Cell check badge marks Logged on the card', () => {
    expect(ratio('--action-primary', '--surface-card')).toBeGreaterThanOrEqual(3);
    expect(ratio('--icon-on-brand', '--action-primary')).toBeGreaterThanOrEqual(3);
  });

  it('decision 4: goal marks and value markers carry the nutrient-zone meaning', () => {
    expect(ratio('--progress-goal-mark', '--surface-card')).toBeGreaterThanOrEqual(3);
    expect(ratio('--progress-marker', '--surface-card')).toBeGreaterThanOrEqual(3);
    for (const t of ['calories', 'protein', 'carbs', 'fat', 'fill']) expect(ratio(`--progress-${t}`, '--surface-card'), t).toBeGreaterThanOrEqual(3);
  });

  it('icons meet 3:1 on light surfaces', () => {
    for (const fg of ['--icon-default', '--icon-brand', '--icon-emphasis', '--icon-on-accent-muted']) {
      for (const bg of LIGHT_SURFACES) expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });
});

// Known low-contrast items. Each is listed so a change is noticed; none carries meaning alone.
describe('documented low-contrast items (see docs/design-system.md)', () => {
  const known: [string, string, string][] = [
    ['--border-subtle', '--surface-card', 'Figma field outline, replaced by --border-control (decision 4)'],
    ['--surface-brand-muted', '--surface-card', 'Day Cell logged fill; the check badge carries the state'],
    ['--progress-range', '--surface-card', 'Range zone fill; goal marks and goal text carry it'],
    ['--progress-limit-zone', '--surface-card', 'Limit zone fill; goal mark and goal text carry it'],
    ['--progress-track', '--surface-card', 'Ruler track; decorative'],
    ['--text-disabled', '--surface-card', 'Disabled text; WCAG exempts inactive controls'],
  ];
  for (const [fg, bg, why] of known) {
    it(`${fg} on ${bg} stays below 3:1 (${why})`, () => expect(ratio(fg, bg)).toBeLessThan(3));
  }
});
