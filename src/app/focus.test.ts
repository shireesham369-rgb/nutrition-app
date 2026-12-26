import { describe, expect, it } from 'vitest';
import { known, nutritionFrom, unknown, type NutrientAmount, type Nutrition } from '../nutrition/index.ts';
import type { NutrientKey } from '../nutrition/foodRecord.ts';
import { focusContent, type FocusInput } from './focus.ts';

const partial = (value: number, missing: number): NutrientAmount => ({ value, status: 'partial', missing, estimated: false });
const day = (over: Partial<Record<NutrientKey, NutrientAmount>>): Nutrition => nutritionFrom((k) => over[k] ?? known(0));
const base: FocusInput = { goal: 'build-muscle', priorities: ['protein', 'energy'], targets: {}, showCalories: true, day: null, meals: [] };

describe('Focus card', () => {
  it('without priorities, asks to choose nutrients and shows no numbers', () => {
    const f = focusContent({ ...base, goal: null, priorities: [] });
    expect(f).toEqual({ eyebrow: 'Your focus', observation: "Choose nutrients to see how today's food adds up.", action: { kind: 'profile', label: 'Choose nutrients' } });
  });

  it('with nothing logged, uses the Empty frame wording and states the target', () => {
    const f = focusContent({ ...base, targets: { protein: { type: 'minimum', min: 140 } } });
    expect(f.eyebrow).toBe('Your focus · Build muscle');
    expect(f.observation).toBe('Log your first meal to see where your protein comes from.');
    expect(f.support).toBe('Your daily protein target is 140 g.');
    expect(f.action).toBeUndefined();
  });

  it('with nothing logged and no target, has no support line', () => {
    expect(focusContent(base).support).toBeUndefined();
    expect(focusContent({ ...base, targets: { sodium: { type: 'maximum', max: 2300 } }, priorities: ['sodium'] }).support).toBe('Your daily sodium limit is 2,300 mg.');
    expect(focusContent({ ...base, priorities: ['carbs'], targets: { carbs: { type: 'range', min: 250, max: 320 } } }).support).toBe('Your daily carbs range is 250–320 g.');
  });

  it('skips calories when they are hidden', () => {
    const f = focusContent({ ...base, priorities: ['energy', 'fiber'], showCalories: false });
    expect(f.observation).toBe('Log your first meal to see where your fiber comes from.');
    const none = focusContent({ ...base, priorities: ['energy'], showCalories: false });
    expect(none.observation).toBe("Choose nutrients to see how today's food adds up.");
    expect(JSON.stringify(none)).not.toMatch(/kcal|calorie/i);
  });

  it('a percentage of estimated amounts is approximate', () => {
    const f = focusContent({ ...base, day: day({ protein: known(80, true) }), meals: [], targets: { protein: { type: 'minimum', min: 140 } } });
    expect(f.support).toBe("You've reached about 57% of your protein target.");
  });

  it('names the biggest meal only when every value is known and one meal leads', () => {
    const meals = [
      { slot: 'breakfast' as const, name: 'Breakfast', nutrition: day({ protein: known(25) }) },
      { slot: 'lunch' as const, name: 'Lunch', nutrition: day({ protein: known(54) }) },
    ];
    const f = focusContent({ ...base, day: day({ protein: known(79) }), meals, targets: { protein: { type: 'minimum', min: 140 } } });
    expect(f.observation).toBe('Lunch has been your biggest source of protein so far.');
    expect(f.support).toBe("You've reached 56% of your protein target.");
    expect(f.action).toEqual({ kind: 'details', nutrient: 'protein', label: 'See protein by food' });

    const tie = focusContent({ ...base, day: day({ protein: known(50) }), meals: meals.map((m) => ({ ...m, nutrition: day({ protein: known(25) }) })) });
    expect(tie.observation).toBe('50 g protein so far today.');

    const one = focusContent({ ...base, day: day({ protein: known(25) }), meals: meals.slice(0, 1) });
    expect(one.observation).toBe('25 g protein so far today.');
  });

  it('with incomplete data: no meal comparison and no percentage', () => {
    const meals = [
      { slot: 'breakfast' as const, name: 'Breakfast', nutrition: day({ protein: known(25) }) },
      { slot: 'lunch' as const, name: 'Lunch', nutrition: day({ protein: partial(54, 1) }) },
    ];
    const f = focusContent({ ...base, day: day({ protein: partial(79, 1) }), meals, targets: { protein: { type: 'minimum', min: 140 } } });
    expect(f.observation).toBe('At least 79 g protein so far today.');
    expect(f.support).toBe("Your 140 g target can't be confirmed while 1 food is unknown.");
    expect(f.support).not.toMatch(/%/);

    const met = focusContent({ ...base, day: day({ protein: partial(145.6, 2) }), targets: { protein: { type: 'minimum', min: 140 } } });
    expect(met.support).toBe("You've reached your daily protein target of 140 g (at least 145 g).");

    const noTarget = focusContent({ ...base, day: day({ protein: partial(79, 2) }) });
    expect(noTarget.support).toBe('Unknown for 2 foods, so this is a lower bound.');
  });

  it('when every food is unknown for the nutrient, says so and judges nothing', () => {
    const f = focusContent({ ...base, priorities: ['addedSugar'], day: day({ addedSugar: unknown() }), targets: { addedSugar: { type: 'maximum', max: 25 } } });
    expect(f).toEqual({ eyebrow: 'Your focus · Build muscle', observation: 'Added sugars are unknown for the foods logged today.' });
  });

  it('a minimum reached shows no percentage', () => {
    const f = focusContent({ ...base, day: day({ protein: known(150) }), targets: { protein: { type: 'minimum', min: 140 } } });
    expect(f.support).toBe("You've reached your daily protein target of 140 g.");
  });

  it('limits: within, above, and not checked while data is missing', () => {
    const t = { fat: { type: 'maximum' as const, max: 80 } };
    const p = { ...base, priorities: ['fat'] as NutrientKey[], targets: t };
    expect(focusContent({ ...p, day: day({ fat: known(52) }) }).support).toBe('52 g so far of your 80 g daily limit.');
    expect(focusContent({ ...p, day: day({ fat: known(92) }) }).support).toBe('92 g so far, above your 80 g daily limit.');
    expect(focusContent({ ...p, day: day({ fat: partial(52, 1) }) }).support).toBe("Your 80 g daily limit can't be checked while 1 food is unknown.");
    expect(focusContent({ ...p, day: day({ fat: partial(92, 1) }) }).support).toBe('At least 92 g so far, above your 80 g daily limit.');
  });

  it('ranges: below, within, above, and not checked while data is missing', () => {
    const p = { ...base, priorities: ['carbs'] as NutrientKey[], targets: { carbs: { type: 'range' as const, min: 250, max: 320 } } };
    expect(focusContent({ ...p, day: day({ carbs: known(180) }) }).support).toBe('180 g so far. Your daily range is 250–320 g.');
    expect(focusContent({ ...p, day: day({ carbs: known(300) }) }).support).toBe('Within your daily range of 250–320 g.');
    expect(focusContent({ ...p, day: day({ carbs: known(340) }) }).support).toBe('340 g so far, above your daily range of 250–320 g.');
    expect(focusContent({ ...p, day: day({ carbs: partial(300, 3) }) }).support).toBe("Your 250–320 g daily range can't be checked while 3 foods are unknown.");
  });

  it('calories read naturally', () => {
    const f = focusContent({ ...base, priorities: ['energy'], day: day({ energy: known(1420) }), targets: { energy: { type: 'maximum', max: 2400 } } });
    expect(f.observation).toBe('1,420 kcal so far today.');
    expect(f.support).toBe('1,420 kcal so far of your 2,400 kcal daily limit.');
    expect(focusContent({ ...base, priorities: ['energy'] }).observation).toBe('Log your first meal to see where your calories come from.');
  });

  it('speaks of a past day in the past tense', () => {
    const past = { ...base, past: true, day: day({ protein: known(79) }) };
    const target = { protein: { type: 'minimum' as const, min: 140 } };
    const meals = [
      { slot: 'breakfast' as const, name: 'Breakfast', nutrition: day({ protein: known(25) }) },
      { slot: 'lunch' as const, name: 'Lunch', nutrition: day({ protein: known(54) }) },
    ];
    expect(focusContent({ ...past, meals, targets: target })).toMatchObject({ observation: 'Lunch was your biggest source of protein.', support: 'You reached 56% of your protein target.' });
    expect(focusContent(past).observation).toBe('79 g protein that day.');
    expect(focusContent({ ...past, targets: { protein: { type: 'maximum', max: 60 } } }).support).toBe('79 g, above your 60 g daily limit.');
    expect(focusContent({ ...past, day: day({ protein: unknown() }) }).observation).toBe('Protein is unknown for the foods logged that day.');
    for (const type of ['minimum', 'maximum', 'range'] as const) {
      const t = { type, min: 70, max: 90 } as never;
      expect(JSON.stringify(focusContent({ ...past, meals, targets: { protein: t } }))).not.toMatch(/so far|today|You've|has been/);
    }
  });
});
