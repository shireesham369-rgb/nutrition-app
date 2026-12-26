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

interface InsightProps {
  day: DemoDay;
  total: Nutrition | null;
  targets: Partial<Record<NutrientKey, Target>>;
  showCalories: boolean;
}

/** The V1 focus sentences for the day shown. A past day speaks in the past tense. */
export function insightFor({ day, total, targets, showCalories }: InsightProps) {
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
  if (day.isToday) return focus;
  const past = (text: string) => text.replace('has been', 'was').replace(' so far today', '').replace(/ so far(?=[.,])/, ' that day').replace("You've reached", 'You reached');
  return { ...focus, observation: past(focus.observation), support: focus.support && past(focus.support) };
}

/** The V1 focus card, moved below the day's log (V2 plan, Today). */
export function Insight({ onNutrient, ...props }: InsightProps & { onNutrient: (key: NutrientKey) => void }) {
  const focus = insightFor(props);
  return <FocusCard eyebrow={focus.eyebrow} observation={focus.observation} support={focus.support} action={focus.action ? { label: focus.action.label, onClick: () => onNutrient('protein') } : undefined} />;
}
