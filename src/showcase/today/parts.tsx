// Parts the Today layouts share.
import { FocusCard, type NavTab } from '../../components/index.ts';
import { focusContent } from '../../app/focus.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import type { Nutrition, Target } from '../../nutrition/index.ts';
import { totalOf, type DemoDay } from './days.ts';

export const TABS: readonly NavTab[] = [
  { label: 'Today', icon: 'house', href: '#today' },
  { label: 'My Menu', icon: 'notebook', href: '#my-menu' },
  { label: 'Progress', icon: 'chart-column', href: '#progress' },
];

/** The V1 focus card, moved below the day's log (V2 plan, Today). */
export function Insight({ day, total, targets, showCalories, onNutrient }: { day: DemoDay; total: Nutrition | null; targets: Partial<Record<NutrientKey, Target>>; showCalories: boolean; onNutrient: (key: NutrientKey) => void }) {
  const focus = focusContent({
    goal: 'build-muscle',
    priorities: ['protein'],
    targets,
    showCalories,
    day: total,
    meals: day.meals.flatMap((m) => {
      const nutrition = totalOf(m.entries);
      return nutrition ? [{ slot: m.id, name: m.name, nutrition }] : [];
    }),
  });
  return <FocusCard eyebrow={focus.eyebrow} observation={focus.observation} support={focus.support} action={focus.action ? { label: focus.action.label, onClick: () => onNutrient('protein') } : undefined} />;
}
