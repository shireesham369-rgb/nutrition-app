import { describe, expect, it } from 'vitest';
import { joinParts, partText, valueText, valueWords, visibleNutrients } from './nutrientText.ts';
import { atLeast, part, unknown, value } from './testing.ts';

describe('value wording keeps the states distinct', () => {
  it('complete, estimated, at least, unknown and no entries', () => {
    expect(valueText(value(86), 'g')).toBe('86 g');
    expect(valueText(value(86, true), 'g')).toBe('≈86 g');
    expect(valueText(atLeast(86, 2), 'g')).toBe('at least 86 g');
    expect(valueText(unknown(), 'g')).toBe('unknown');
    expect(valueText(null, 'g')).toBe('—');
  });

  it('never shows unknown as zero', () => {
    for (const text of [valueText(unknown(3), 'g'), partText(part('fiber', unknown(3)))]) expect(text).not.toMatch(/\b0\b/);
  });

  it('a partial sum whose known part is zero reads "Incomplete data", with its missing count', () => {
    const d = atLeast(0, 1);
    expect(valueText(d, 'g')).toBe('Incomplete data');
    expect(partText(part('fiber', d))).toBe('fiber: incomplete data (1 missing)');
    expect(partText(part('energy', atLeast(0, 2)))).toBe('calories: incomplete data (2 missing)');
    expect(valueWords(d).spoken('g', 'food')).toBe('incomplete data, unknown for 1 food');
    // The lower bound is kept, not turned into unknown.
    expect(d).toMatchObject({ kind: 'at-least', value: 0, missing: 1 });
  });

  it('a non-zero partial sum still reads "at least"', () => {
    expect(valueText(atLeast(0.4, 1), 'g')).toBe('at least 0.4 g');
  });

  it('estimated is spoken as estimated, and an estimated partial stays a partial', () => {
    expect(valueWords(value(3, true)).spoken('g')).toBe('about 3 g, estimated');
    expect(valueWords(atLeast(3, 2, true)).spoken('g', 'food')).toBe('at least 3 g, estimated, unknown for 2 foods');
  });

  it('formats thousands', () => {
    expect(valueText(value(1420), 'kcal')).toBe('1,420 kcal');
  });
});

describe('compact summaries', () => {
  const parts = [part('energy', value(412)), part('protein', value(25)), part('fiber', value(4))];

  it('shows at most two nutrients', () => {
    expect(visibleNutrients(parts, true).map((p) => p.nutrient)).toEqual(['energy', 'protein']);
  });

  it('leaves calories out when hidden, and does not count them toward the two', () => {
    expect(visibleNutrients(parts, false).map((p) => p.nutrient)).toEqual(['protein', 'fiber']);
    expect(joinParts(['2 foods', ...parts.slice(0, 2)], false)).toBe('2 foods · 25 g protein');
  });

  it('words each part', () => {
    expect(partText(parts[0])).toBe('412 kcal');
    expect(partText(part('protein', unknown()))).toBe('protein unknown');
    expect(partText(part('protein', null))).toBe('protein —');
  });
});
