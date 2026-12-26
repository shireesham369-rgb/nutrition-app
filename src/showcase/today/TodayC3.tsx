// Option C3, a calmer C2 (product owner's review, 24 Dec 2026): a sage gradient that fades into the page,
// wider spacing, and meal cards that show only calories until they are opened. Exploration only.
import { useId, useState } from 'react';
import { BottomNavTabs, BottomSheet, Button, Card, FoodRow, Icon, IconButton, MealValues, NutrientRow, outcomeText } from '../../components/index.ts';
import { isIncompleteZero, valueWords } from '../../components/shared/nutrientText.ts';
import { VisuallyHidden } from '../../components/VisuallyHidden/VisuallyHidden.tsx';
import { goalFor, NUTRIENT_GROUPS, NUTRIENT_META, nutrientPart, statusRow } from '../../app/nutrients.ts';
import { useToastOffset } from '../../app/Layout.tsx';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { displayValue, evaluateTarget, type Nutrition, type Target } from '../../nutrition/index.ts';
import { colourStyle, type Macro } from './colours.ts';
import { totalOf, type DemoDay, type DemoMeal } from './days.ts';
import { MealIcon } from './mealIcons.tsx';
import { insightFor, TABS } from './parts.tsx';
import { ADDITIONAL, GOAL_NAME, goalNumbers, known, remaining, type PartProps } from './TodayC2.tsx';
import styles from './c3.module.css';

export type Page = 'warm' | 'neutral';

interface TodayC3Props {
  day: DemoDay;
  openMeal: string | null;
  nutrientsOpen: boolean;
  onNutrientsOpen: (open: boolean) => void;
  showCalories: boolean;
  targets: Partial<Record<NutrientKey, Target>>;
  page: Page;
  say: (message: string) => void;
  onDay: (past: boolean) => void;
}

/** Today's summary leaves out the estimate mark (24 Dec 2026). Details, open meals and foods keep it. */
const withoutEstimates = (total: Nutrition | null): Nutrition | null =>
  total && (Object.fromEntries(Object.entries(total).map(([k, v]) => [k, { ...v, estimated: false }])) as unknown as Nutrition);

/** "about 60%" already says it is an estimate, so the reason is left to the details (26 Dec 2026). */
const plainInsight = (insight: ReturnType<typeof insightFor>) => ({
  ...insight,
  support: insight.support?.replace(', based on estimated amounts', '').replace(/% of your daily (.+) target/, '% of your $1 target'),
});

const foods = (n: number) => `${n} ${n === 1 ? 'food' : 'foods'}`;

export function TodayC3({ day, openMeal, nutrientsOpen, onNutrientsOpen, showCalories, targets, page, say, onDay }: TodayC3Props) {
  const bar = useToastOffset();
  const entries = day.meals.flatMap((m) => m.entries);
  const total = withoutEstimates(totalOf(entries));
  const openNutrient = (key: NutrientKey) => say(`Opens ${NUTRIENT_META[key].name}: the day's amount, your target and the foods it came from.`);
  const part = (key: NutrientKey) => ({
    value: total ? displayValue(key, total[key]) : null,
    goal: goalFor(key, targets[key]).goal,
    outcome: evaluateTarget(total?.[key] ?? null, targets[key] ?? { type: 'none' }).outcome,
    onSelect: () => openNutrient(key),
  });
  const core = (['energy', 'carbs', 'protein', 'fat'] as const).filter((k) => showCalories || k !== 'energy');
  const incomplete = entries.filter((e) => core.some((k) => e.nutrition[k].value === null)).length;
  const insight = plainInsight(insightFor({ day, total: totalOf(entries), targets, showCalories }));
  const logLabel = day.isToday ? 'Log food' : `Log food for ${day.title}`;

  return (
    <div className={`${styles.screen} ${page === 'neutral' ? styles.neutral : ''}`} data-layout="c3" style={colourStyle('adjusted')}>
      <main className={styles.content}>
        <section className={styles.nutrition} aria-label={day.isToday ? "Today's nutrition" : 'Nutrition'}>
          <div className={styles.top}>
            <div className={styles.date}>
              <h1 className={styles.title}>{day.title}</h1>
              <button type="button" className={styles.choose} onClick={() => say('Opens the calendar to choose a date.')}>
                {day.dateLabel}
                <VisuallyHidden>, choose a date</VisuallyHidden>
              </button>
            </div>
            <div className={styles.topActions}>
              <IconButton icon="chevron-left" label="Previous day" surface="none" tone="emphasis" onClick={() => (day.isToday ? onDay(true) : say('This preview has one past day.'))} />
              <IconButton icon="chevron-right" label="Next day" surface="none" tone="emphasis" disabled={day.isToday} onClick={() => onDay(false)} />
              <IconButton icon="user" label="Profile" surface="card" onClick={() => say('Opens Settings.')} />
            </div>
          </div>
          <div className={styles.summary}>
            {showCalories && <Calories {...part('energy')} />}
            <div className={styles.macros}>
              {(['carbs', 'protein', 'fat'] as const).map((k) => (
                <MacroCard key={k} nutrient={k} {...part(k)} />
              ))}
            </div>
            {incomplete > 0 && <p className={styles.incomplete}>{`${foods(incomplete)} ${incomplete === 1 ? 'has' : 'have'} unknown values, so totals marked “at least” may be higher.`}</p>}
          </div>
          <Additional open={nutrientsOpen} onOpen={onNutrientsOpen} total={total} targets={targets} onNutrient={openNutrient} say={say} />
        </section>

        <section className={styles.meals} aria-label="Meals">
          <div className={styles.mealsHeading}>
            <h2 className={styles.sectionTitle}>Meals</h2>
            <Button styleVariant="tertiary" label="Manage meals" className={styles.flushEnd} onClick={() => say('Opens meal categories: add, rename, reorder, hide or delete.')} />
          </div>
          {day.meals.map((m) => (
            <MealCard key={m.id} meal={m} startOpen={m.id === openMeal} showCalories={showCalories} say={say} />
          ))}
        </section>

        <section className={styles.insight} aria-label="Insight">
          <p className={styles.insightEyebrow}>{insight.eyebrow}</p>
          <p className={styles.insightText}>{insight.observation}</p>
          {insight.support && <p className={styles.insightSupport}>{insight.support}</p>}
          {insight.action && (
            <button type="button" className={styles.insightAction} onClick={() => openNutrient('protein')}>
              {insight.action.label}
            </button>
          )}
        </section>
      </main>
      <div ref={bar} className={styles.nav}>
        <BottomNavTabs tabs={TABS} active="Today" onNavigate={(t) => t.label !== 'Today' && say(`Opens ${t.label}.`)} />
        <div className={styles.dock}>
          <button type="button" className={styles.add} aria-label={logLabel} onClick={() => say(`Opens search with the date set${day.isToday ? ' and the likely meal chosen' : ''}.`)}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
    </div>
  );
}

// Three quarters of a circle, open at the bottom, on a 160 × 142 view.
const R = 74;
const SWEEP = 270;
const LENGTH = (2 * Math.PI * R * SWEEP) / 360;

function Calories({ value, goal, outcome, onSelect }: PartProps) {
  const eaten = known(value);
  const words = valueWords(value);
  // Nothing logged is a real zero. A value that is not available says "unknown" instead.
  const number = value ? words.number : '0';
  const spoken = value ? words.spoken('kcal', 'food') : '0 kcal, nothing logged';
  const atLeast = value?.kind === 'at-least';
  const details = <button type="button" className={styles.select} aria-label="Calories details" onClick={onSelect} />;
  if (!goal) {
    return (
      <div className={styles.noTarget}>
        <span className={styles.small} aria-hidden="true">
          {atLeast ? 'Consumed, at least' : 'Consumed'}
        </span>
        <span className={styles.focal} aria-hidden="true">
          {number}
          {value?.kind !== 'unknown' && <span className={styles.small}> kcal</span>}
        </span>
        <VisuallyHidden>{`Calories: ${spoken}. No target set.`}</VisuallyHidden>
        {details}
      </div>
    );
  }
  const share = eaten === null ? 0 : Math.min(1, eaten / (goal.type === 'range' ? goal.max : goal.value));
  const middle = remaining(value, goal);
  const at = ((135 + share * SWEEP) * Math.PI) / 180;
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.calories}>
      <div className={styles.side} aria-hidden="true">
        <span className={styles.small}>Consumed</span>
        {atLeast && <span className={styles.small}>at least</span>}
        <span className={styles.sideNumber}>{number}</span>
      </div>
      <div className={styles.gauge} aria-hidden="true">
        <svg viewBox="0 0 160 142" focusable="false">
          <g transform="rotate(135 80 80)">
            <circle className={styles.arcTrack} cx={80} cy={80} r={R} strokeDasharray={`${LENGTH} 999`} />
            {share > 0 && <circle className={styles.arcFill} cx={80} cy={80} r={R} strokeDasharray={`${share * LENGTH} 999`} />}
            {goal.type === 'range' && <line className={styles.arcMark} x1={R - 8} x2={R + 6} transform={`translate(80 80) rotate(${(goal.min / goal.max) * SWEEP})`} />}
          </g>
          {atLeast && share > 0 && share < 1 && <circle className={styles.arcHollow} cx={80 + R * Math.cos(at)} cy={80 + R * Math.sin(at)} r={5} />}
        </svg>
        <div className={styles.middle}>
          <span className={styles.small}>{[middle.label, middle.prefix].filter(Boolean).join(', ')}</span>
          <span className={middle.number === 'Unknown' ? styles.sideNumber : styles.focal}>{middle.number}</span>
          <span className={styles.small}>{middle.unit}</span>
        </div>
      </div>
      <div className={styles.side} aria-hidden="true">
        <span className={styles.small}>{GOAL_NAME[goal.type]}</span>
        <span className={styles.sideNumber}>{goalNumbers(goal)}</span>
      </div>
      <VisuallyHidden>
        {`Calories: consumed ${spoken}. ${GOAL_NAME[goal.type]} ${goalNumbers(goal)} kcal. ${middle.label}: ${[middle.prefix, middle.number, middle.unit].filter(Boolean).join(' ')}.${status && status !== middle.label ? ` ${status}.` : ''}`}
      </VisuallyHidden>
      {details}
    </div>
  );
}

/**
 * Name, consumed/target on one line, and the bar. Beside the name, one word where the numbers alone would
 * mislead: "at least" for a partial total, "limit" for an upper limit. Passing a goal adds "Above …".
 */
function MacroCard({ nutrient, value, goal, outcome, onSelect }: PartProps & { nutrient: Macro }) {
  const { name, unit } = NUTRIENT_META[nutrient];
  const words = valueWords(value);
  const amount = known(value);
  const atLeast = value?.kind === 'at-least';
  const status = outcomeText(outcome, goal);
  const upper = goal && (goal.type === 'range' ? goal.max : goal.value);
  const above = outcome === 'above' ? status : null;
  const note = atLeast ? 'at least' : goal?.type === 'limit' && !above ? 'limit' : null;
  const spoken = value ? words.spoken(unit, 'food') : `0 ${unit}, nothing logged`;
  return (
    <div className={styles.macro}>
      <span className={styles.macroHead}>
        <span className={styles.macroName}>{name}</span>
        {note && (
          <span className={styles.small} aria-hidden="true">
            {note}
          </span>
        )}
      </span>
      <span className={styles.macroValue} aria-hidden="true">
        <span className={!value || words.hasUnit ? styles.macroNumber : styles.small}>{!value ? '0' : isIncompleteZero(value) ? 'incomplete' : words.number}</span>
        {(goal || !value || words.hasUnit) && <span className={styles.small}>{`${goal ? `/${goalNumbers(goal)}` : ''}\u202f${unit}`}</span>}
      </span>
      {above && (
        <span className={styles.above} aria-hidden="true">
          {above}
        </span>
      )}
      {goal && upper && (
        <span className={`${styles.bar} ${styles[nutrient]}`} aria-hidden="true">
          {amount !== null && amount > 0 && <span className={`${styles.barFill} ${atLeast ? styles.barPartial : ''}`} style={{ width: `${Math.min(1, amount / upper) * 100}%` }} />}
          {goal.type === 'range' && <span className={styles.barMark} style={{ left: `${(goal.min / goal.max) * 100}%` }} />}
        </span>
      )}
      <VisuallyHidden>{`: ${spoken}. ${goal ? `${GOAL_NAME[goal.type]} ${goalNumbers(goal)} ${unit}.` : ''}${status ? ` ${status}.` : ''}`}</VisuallyHidden>
      <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} />
    </div>
  );
}

/** Left: open the section here. Right: leave for the full list. The two never sit side by side. */
function Additional({ open, onOpen, total, targets, onNutrient, say }: { open: boolean; onOpen: (open: boolean) => void; total: Nutrition | null; targets: Partial<Record<NutrientKey, Target>>; onNutrient: (key: NutrientKey) => void; say: (message: string) => void }) {
  const panel = useId();
  const hint = useId();
  return (
    <div>
      <div className={styles.additional}>
        <div className={styles.additionalToggle}>
          <h2 className={styles.additionalName}>
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panel} aria-describedby={hint} onClick={() => onOpen(!open)}>
              Additional nutrients
            </button>
            <Icon name="chevron-down" size="md" className={open ? styles.chevronOpen : styles.chevron} />
          </h2>
          <p id={hint} className={styles.detail}>
            Fiber, vitamins &amp; minerals
          </p>
        </div>
        <button type="button" className={styles.viewAll} onClick={() => say('Opens the complete list: energy and macros, fats and sugars, vitamins and minerals.')}>
          View all
          <VisuallyHidden> nutrients for the day</VisuallyHidden>
        </button>
      </div>
      <div id={panel} hidden={!open}>
        <div className={styles.additionalPanel}>
          {ADDITIONAL.map((k) => (
            <NutrientRow key={k} {...statusRow(k, total, targets[k])} onSelect={() => onNutrient(k)} />
          ))}
          <Button styleVariant="tertiary" className={styles.flushStart} label="Choose nutrients" onClick={() => say('Opens the list to choose which nutrients appear here.')} />
        </div>
      </div>
    </div>
  );
}

function MealCard({ meal, startOpen, showCalories, say }: { meal: DemoMeal; startOpen: boolean; showCalories: boolean; say: (message: string) => void }) {
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const panel = useId();
  const total = totalOf(meal.entries);
  const energy = total && valueWords(displayValue('energy', withoutEstimates(total)!.energy));
  const detail = !energy ? 'Nothing logged yet' : !showCalories ? foods(meal.entries.length) : energy.hasUnit ? `${energy.prefix === 'at least' ? 'at least ' : ''}${energy.number} kcal` : 'Calories unknown';
  return (
    <Card gap={0} className={styles.meal} aria-label={meal.name}>
      <div className={styles.mealHead}>
        <span className={styles.icon}>
          <MealIcon meal={meal.id} />
        </span>
        <div className={styles.mealText}>
          <h3 className={styles.mealName}>
            {total ? (
              <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
                {meal.name}
              </button>
            ) : (
              meal.name
            )}
          </h3>
          <p className={styles.detail}>{detail}</p>
        </div>
        {total && <Icon name="chevron-down" size="md" className={open ? styles.chevronOpen : styles.chevron} />}
        {!total && meal.repeat && <Button styleVariant="tertiary" label="Repeat" aria-label={meal.repeat} className={styles.repeat} onClick={() => say('Shows that meal so its portions can be reviewed before adding.')} />}
        <IconButton icon="plus" label={`Add food to ${meal.name}`} className={styles.mealAdd} onClick={() => say(`Opens search to add food to ${meal.name}.`)} />
      </div>
      {total && (
        <div id={panel} hidden={!open}>
          <div className={styles.mealBody}>
            <MealValues values={(['carbs', 'protein', 'fat', 'fiber'] as const).map((k) => nutrientPart(k, total[k]))} />
            <Button styleVariant="tertiary" className={styles.flushStart} label="View all nutrients" aria-label={`View all nutrients in ${meal.name}`} onClick={() => setAll(true)} />
            <div className={styles.foods}>
              {meal.entries.map((e) => (
                <FoodRow
                  key={e.name}
                  name={e.name}
                  amount={e.amount}
                  estimated={e.estimated}
                  values={[nutrientPart(showCalories ? 'energy' : 'protein', e.nutrition[showCalories ? 'energy' : 'protein'])]}
                  showCalories={showCalories}
                  onSelect={() => say(`Opens ${e.name}: its nutrition, amount, meal and date, and Delete with Undo.`)}
                />
              ))}
            </div>
            <div className={styles.actions}>
              <Button styleVariant="tertiary" label="Save meal" onClick={() => say(`Lists the foods in ${meal.name} to save to My Menu.`)} />
              <Button styleVariant="tertiary" label="Repeat meal" onClick={() => say(`Shows the foods in ${meal.name} to add to another day or meal.`)} />
            </div>
          </div>
          <BottomSheet open={all} onClose={() => setAll(false)} title={`${meal.name} nutrients`}>
            <div className={styles.sheet}>
              <p className={styles.detail}>{`All nutrients from ${foods(meal.entries.length)}. ≈ marks an estimate.`}</p>
              {NUTRIENT_GROUPS.map((g) => (
                <section key={g.name} className={styles.group} aria-label={g.name}>
                  <h3 className={styles.mealName}>{g.name}</h3>
                  {g.keys
                    .filter((k) => showCalories || k !== 'energy')
                    .map((k) => (
                      <NutrientRow
                        key={k}
                        {...statusRow(k, total, undefined)}
                        onSelect={() => {
                          setAll(false);
                          say(`Opens ${NUTRIENT_META[k].name}: which foods in ${meal.name} it came from.`);
                        }}
                      />
                    ))}
                </section>
              ))}
            </div>
          </BottomSheet>
        </div>
      )}
    </Card>
  );
}
