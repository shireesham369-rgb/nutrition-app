// Progress: average logged intake (spec "Progress", with the approved clarification for missing data).
import type { NutrientKey } from './foodRecord.ts';
import { NUTRIENT_KEYS, type NutrientAmount } from './nutrientValue.ts';
import type { DayTotal } from './totals.ts';
import { assertFinite } from './validate.ts';

export interface AverageLoggedIntake {
  /** Logged days in the range: the denominator, shown with the average. */
  readonly loggedDays: number;
  /** Per nutrient. `missing` counts logged days that are partial or unknown for that nutrient. */
  readonly nutrients: Readonly<Record<NutrientKey, NutrientAmount>>;
}

/**
 * "Average logged intake": over logged days only. Days with no entries are left out. Every logged day
 * is in the denominator, including days whose value for a nutrient is unknown.
 * - Every logged day known: the average, complete.
 * - Some known, some partial or unknown: a partial lower bound (known amounts ÷ logged days), with the
 *   number of days missing data.
 * - Every logged day unknown: unknown.
 * Returns null when no day in the range has entries.
 */
export function averageLoggedIntake(days: readonly DayTotal[]): AverageLoggedIntake | null {
  const logged = days.filter((d) => d.state === 'logged' && d.nutrition !== null);
  if (logged.length === 0) return null;
  const n = logged.length;
  const nutrients = {} as Record<NutrientKey, NutrientAmount>;
  for (const key of NUTRIENT_KEYS) {
    let sum = 0;
    let knownDays = 0;
    let missing = 0;
    let estimated = false;
    for (const d of logged) {
      const a = d.nutrition![key];
      if (a.status !== 'complete') missing++;
      if (a.value === null) continue;
      knownDays++;
      sum += a.value;
      estimated ||= a.estimated;
    }
    nutrients[key] =
      knownDays === 0
        ? Object.freeze({ value: null, status: 'unknown', missing, estimated: false })
        : Object.freeze({ value: assertFinite('average', sum / n), status: missing > 0 ? 'partial' : 'complete', missing, estimated });
  }
  return Object.freeze({ loggedDays: n, nutrients: Object.freeze(nutrients) });
}
