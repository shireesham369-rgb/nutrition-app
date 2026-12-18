// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readAliases } from './aliases.ts';

const HEAD = 'food_id,display_name,match,aliases_en,aliases_hi,aliases_te,note,evidence\n';

describe('readAliases', () => {
  it('reads exact names and approximate (closest) names separately, with the note', () => {
    const rows = readAliases(
      HEAD +
        'sr:172436,"Pigeon peas (toor), whole, dry",exact,pigeon peas|red gram,arhar,kandulu,,USDA description\n' +
        'sr:172436,"Pigeon peas (toor), whole, dry",closest,toor dal,toor dal,kandi pappu,Whole seeds; toor dal is split and hulled.,USDA description\n',
    );
    expect(rows).toEqual([
      {
        foodId: 'sr:172436',
        alias: {
          displayName: 'Pigeon peas (toor), whole, dry',
          terms: ['pigeon peas', 'red gram', 'arhar', 'kandulu'],
          closest: { terms: ['toor dal', 'kandi pappu'], note: 'Whole seeds; toor dal is split and hulled.' },
        },
      },
    ]);
  });

  it('requires a note for every approximate match, so it is never shown as exact', () => {
    expect(() => readAliases(HEAD + 'sr:1,A,closest,b,,,,USDA\n')).toThrow(/needs a note/);
  });

  it('rejects a name that is both exact and closest, a missing evidence or an unknown match type', () => {
    expect(() => readAliases(HEAD + 'sr:1,A,exact,b,,,,USDA\nsr:1,A,closest,b,,,differs,USDA\n')).toThrow(/both exact and closest/);
    expect(() => readAliases(HEAD + 'sr:1,A,exact,b,,,,\n')).toThrow(/evidence/);
    expect(() => readAliases(HEAD + 'sr:1,A,similar,b,,,,USDA\n')).toThrow(/exact or closest/);
    expect(() => readAliases(HEAD + 'sr:1,A,exact,b,,,,USDA\nsr:1,B,closest,c,,,n,USDA\n')).toThrow(/two display names/);
  });
});
