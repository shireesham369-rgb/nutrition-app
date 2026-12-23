// @vitest-environment node
// Goals, dated targets, personal details and units (storage format 2).
import { describe, expect, it } from 'vitest';
import { getGoals, getSettings, targetsOn, updateGoals, updateSettings } from './profile.ts';
import type { GoalsRecord } from './records.ts';
import { freshDb } from './testing/helpers.ts';

const min = (n: number) => ({ protein: { type: 'minimum' as const, min: n } });
const on = (date: string) => new Date(`${date}T12:00:00.000Z`);

describe('target history', () => {
  async function save(...steps: [string, GoalsRecord['targets']][]) {
    const { db, ctx } = await freshDb();
    for (const [date, targets] of steps) await updateGoals(db, { ...ctx, now: on(date) }, (await getGoals(db)).rev, { targets });
    return getGoals(db);
  }

  it('keeps which targets applied on which date', async () => {
    const g = await save(['2026-12-01', min(60)], ['2026-12-10', min(90)], ['2026-12-15', {}]);
    expect(g.targetHistory).toEqual([{ from: '2026-12-01', targets: min(60) }, { from: '2026-12-10', targets: min(90) }, { from: '2026-12-15', targets: {} }]);
    expect(targetsOn(g, '2026-11-30')).toBeNull(); // none recorded, which is not the same as "no targets"
    expect(targetsOn(g, '2026-12-09')).toEqual(min(60));
    expect(targetsOn(g, '2026-12-10')).toEqual(min(90));
    expect(targetsOn(g, '2026-12-20')).toEqual({});
  });

  it('records one version a day, and none when nothing changed or a change was reverted', async () => {
    expect((await save(['2026-12-01', min(60)], ['2026-12-01', min(70)])).targetHistory).toEqual([{ from: '2026-12-01', targets: min(70) }]);
    expect((await save(['2026-12-01', min(60)], ['2026-12-05', min(60)])).targetHistory).toHaveLength(1);
    expect((await save(['2026-12-01', min(60)], ['2026-12-05', min(70)], ['2026-12-05', min(60)])).targetHistory).toEqual([{ from: '2026-12-01', targets: min(60) }]);
    expect((await save(['2026-12-01', {}])).targetHistory).toEqual([]);
  });

  it('stays in date order when the device clock is set back', async () => {
    const g = await save(['2026-12-10', min(60)], ['2026-12-05', min(70)]);
    expect(g.targetHistory).toEqual([{ from: '2026-12-05', targets: min(70) }]);
  });

  it('changing only the goal keeps targets and their history', async () => {
    const { db, ctx } = await freshDb();
    const a = await updateGoals(db, ctx, 1, { targets: min(60) });
    const b = await updateGoals(db, ctx, a.rev, { goal: 'eat-healthier', additionalGoal: 'more-energy', customText: null });
    expect(b).toMatchObject({ targets: min(60), targetHistory: a.targetHistory, additionalGoal: 'more-energy' });
  });
});

describe('goals and personal details', () => {
  it('needs two different goals and refuses a second one alone', async () => {
    const { db, ctx } = await freshDb();
    await expect(updateGoals(db, ctx, 1, { goal: 'custom', additionalGoal: 'custom' })).rejects.toMatchObject({ code: 'InvalidRecord' });
    await expect(updateGoals(db, ctx, 1, { additionalGoal: 'custom' })).rejects.toMatchObject({ code: 'InvalidRecord' });
    await expect(updateGoals(db, ctx, 1, { goal: 'custom', customText: ' ' })).rejects.toMatchObject({ code: 'InvalidRecord' });
    expect((await updateGoals(db, ctx, 1, { goal: 'custom', customText: 'Cook more at home' })).customText).toBe('Cook more at home');
  });

  it('starts with no personal details, and keeps every field optional', async () => {
    const { db, ctx } = await freshDb();
    expect(await getSettings(db)).toMatchObject({ units: 'metric', personal: null });
    const empty = { ageYears: null, sex: null, heightCm: null, weightKg: null, activity: null, updatedAt: ctx.now.toISOString() };
    let s = await updateSettings(db, ctx, 1, { units: 'imperial', personal: { ...empty, heightCm: 167.64 } });
    expect(s.personal?.heightCm).toBe(167.64);
    for (const bad of [{ ageYears: 0 }, { ageYears: 30.5 }, { ageYears: 200 }, { heightCm: -1 }, { weightKg: NaN }, { sex: 'x' }, { activity: 'lazy' }]) {
      await expect(updateSettings(db, ctx, s.rev, { personal: { ...empty, ...bad } as never }), JSON.stringify(bad)).rejects.toMatchObject({ code: 'InvalidRecord' });
    }
    s = await updateSettings(db, ctx, s.rev, { personal: null });
    expect(s.personal).toBeNull(); // everything given can be removed again
  });
});
