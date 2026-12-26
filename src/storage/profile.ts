// Goals, nutrient choices, targets and settings. Targets are only ever what the person entered.
import { localDateKey } from '../nutrition/dates.ts';
import { writeTransaction, type NutritionDb, type WriteContext } from './db.ts';
import { StorageError } from './errors.ts';
import { sameTargets, validateGoals, validateSettings, type GoalsRecord, type SettingsRecord } from './records.ts';

export async function getGoals(db: NutritionDb): Promise<GoalsRecord> {
  const g = await db.goals.get('current');
  if (!g) throw new StorageError('NotFound', 'Goals are missing');
  return g;
}

export async function getSettings(db: NutritionDb): Promise<SettingsRecord> {
  const s = await db.settings.get('current');
  if (!s) throw new StorageError('NotFound', 'Settings are missing');
  return s;
}

type GoalsChanges = Partial<Pick<GoalsRecord, 'goal' | 'additionalGoal' | 'customText' | 'nutrients' | 'targets'>>;
type SettingsChanges = Partial<Pick<SettingsRecord, 'calorieVisibility' | 'categories' | 'additionalNutrients' | 'units' | 'personal' | 'onboardingComplete'>>;

/** The history after saving `targets` on `today`: a change on the same day replaces that day's targets. */
function historyWith(current: GoalsRecord, targets: GoalsRecord['targets'], today: string): GoalsRecord['targetHistory'] {
  if (sameTargets(current.targets, targets)) return current.targetHistory;
  // If the device clock was set back, a later date cannot stay after today's change.
  const earlier = current.targetHistory.filter((h) => h.from < today);
  if (sameTargets(earlier.at(-1)?.targets ?? {}, targets)) return earlier; // changed back the same day
  return [...earlier, { from: today, targets }];
}

/** The targets that applied on a date, or null when none were recorded for it (never today's in their place). */
export function targetsOn(goals: Pick<GoalsRecord, 'targetHistory'>, date: string): GoalsRecord['targets'] | null {
  return goals.targetHistory.findLast((h) => h.from <= date)?.targets ?? null;
}

/** Saves goals, nutrients or targets, and records when targets change. Refused if another tab saved a newer version (`expectedRev`). */
export async function updateGoals(db: NutritionDb, ctx: WriteContext, expectedRev: number, changes: GoalsChanges): Promise<GoalsRecord> {
  return writeTransaction(db, ctx, 'Saving your goals', [db.goals], async () => {
    const current = await getGoals(db);
    if (current.rev !== expectedRev) throw new StorageError('StaleEdit', 'Your goals were changed in another tab. Reload to see the latest.');
    const targetHistory = changes.targets ? historyWith(current, changes.targets, localDateKey(ctx.now)) : current.targetHistory;
    const next: GoalsRecord = { ...current, ...changes, targetHistory, id: 'current', updatedAt: ctx.now.toISOString(), rev: current.rev + 1 };
    const problems = validateGoals(next).list;
    if (problems.length) throw new StorageError('InvalidRecord', 'Your goals could not be saved', problems);
    await db.goals.put(next);
    return next;
  });
}

/** Saves settings. Calorie visibility off only hides calories on screen; no calorie data is removed. */
export async function updateSettings(db: NutritionDb, ctx: WriteContext, expectedRev: number, changes: SettingsChanges): Promise<SettingsRecord> {
  return writeTransaction(db, ctx, 'Saving your settings', [db.settings], async () => {
    const current = await getSettings(db);
    if (current.rev !== expectedRev) throw new StorageError('StaleEdit', 'Your settings were changed in another tab. Reload to see the latest.');
    const next: SettingsRecord = { ...current, ...changes, id: 'current', updatedAt: ctx.now.toISOString(), rev: current.rev + 1 };
    const problems = validateSettings(next).list;
    if (problems.length) throw new StorageError('InvalidRecord', 'Your settings could not be saved', problems);
    await db.settings.put(next);
    return next;
  });
}
