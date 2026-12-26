// Option C2, the refined Option C (product owner's review, 24 Dec 2026): one soft olive header holds the date,
// the calorie gauge, three macro cards and Additional nutrients; compact meal cards follow. Exploration only.
import { useEffect, useId, useRef, useState } from 'react';
import { BottomNavTabs, Button, Card, FoodRow, Icon, IconButton, MealCardHeader, MealValues, NutrientRow, outcomeText, type NutrientGoal } from '../../components/index.ts';
import { isIncompleteZero, missingText, valueWords } from '../../components/shared/nutrientText.ts';
import { VisuallyHidden } from '../../components/VisuallyHidden/VisuallyHidden.tsx';
import { formatTargetNumber, goalFor, NUTRIENT_META, nutrientPart, statusRow } from '../../app/nutrients.ts';
import { useToastOffset } from '../../app/Layout.tsx';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { displayValue, evaluateTarget, type DisplayValue, type Nutrition, type Target, type TargetOutcome } from '../../nutrition/index.ts';
import { colourStyle, type Colours, type Macro } from './colours.ts';
import { totalOf, type DemoDay, type DemoMeal } from './days.ts';
import { MealIcon } from './mealIcons.tsx';
import { Insight, TABS } from './parts.tsx';
import styles from './c2.module.css';

export const ADDITIONAL = ['fiber', 'vitaminC', 'vitaminD', 'calcium', 'iron', 'magnesium', 'potassium'] as const satisfies readonly NutrientKey[];
export type MealSummary = 'both' | 'fiber' | 'fat';
export type AddStyle = 'docked' | 'floating';

interface TodayC2Props {
  day: DemoDay;
  openMeal: string | null;
  nutrientsOpen: boolean;
  onNutrientsOpen: (open: boolean) => void;
  showCalories: boolean;
  targets: Partial<Record<NutrientKey, Target>>;
  mealSummary: MealSummary;
  colours: Colours;
  add: AddStyle;
  say: (message: string) => void;
  onDay: (past: boolean) => void;
}

export function TodayC2({ day, openMeal, nutrientsOpen, onNutrientsOpen, showCalories, targets, mealSummary, colours, add, say, onDay }: TodayC2Props) {
  const bar = useToastOffset();
  const total = totalOf(day.meals.flatMap((m) => m.entries));
  const openNutrient = (key: NutrientKey) => say(`Opens ${NUTRIENT_META[key].name}: the day's amount, your target and the foods it came from.`);
  const part = (key: NutrientKey) => ({
    value: total ? displayValue(key, total[key]) : null,
    goal: goalFor(key, targets[key]).goal,
    outcome: evaluateTarget(total?.[key] ?? null, targets[key] ?? { type: 'none' }).outcome,
    onSelect: () => openNutrient(key),
  });
  const logLabel = day.isToday ? 'Log food' : `Log food for ${day.title}`;
  const log = () => say(`Opens search with the date set${day.isToday ? ' and the likely meal chosen' : ''}.`);

  return (
    <div className={styles.screen} data-layout="c2" style={colourStyle(colours)}>
      <main className={styles.content}>
        <section className={styles.header} aria-label={day.isToday ? "Today's nutrition" : 'Nutrition'}>
          <div className={styles.dateRow}>
            <IconButton icon="chevron-left" label="Previous day" surface="none" tone="emphasis" onClick={() => (day.isToday ? onDay(true) : say('This preview has one past day.'))} />
            <div className={styles.date}>
              <h1 className={styles.title}>{day.title}</h1>
              <button type="button" className={styles.choose} onClick={() => say('Opens the calendar to choose a date.')}>
                {day.dateLabel}
                <VisuallyHidden>, choose a date</VisuallyHidden>
              </button>
            </div>
            <IconButton icon="chevron-right" label="Next day" surface="none" tone="emphasis" disabled={day.isToday} onClick={() => onDay(false)} />
            <IconButton icon="user" label="Profile" surface="card" className={styles.profile} onClick={() => say('Opens Settings.')} />
          </div>
          <div className={styles.summary}>
            {showCalories && <CalorieGauge {...part('energy')} />}
            <div className={styles.macros}>
              {(['carbs', 'protein', 'fat'] as const).map((k) => (
                <MacroCard key={k} nutrient={k} {...part(k)} />
              ))}
            </div>
          </div>
          <Additional open={nutrientsOpen} onOpen={onNutrientsOpen} total={total} targets={targets} onNutrient={openNutrient} say={say} />
        </section>

        <section className={styles.meals} aria-label="Meals">
          <div className={styles.mealsHeading}>
            <h2 className={styles.sectionTitle}>Meals</h2>
            <Button styleVariant="tertiary" label="Manage meals" onClick={() => say('Opens meal categories: add, rename, reorder, hide or delete.')} />
          </div>
          {day.meals.map((m) => (
            <MealCard key={m.id} meal={m} startOpen={m.id === openMeal} showCalories={showCalories} summary={mealSummary} say={say} />
          ))}
        </section>
        {day.isToday && (
          <div className={styles.insight}>
            <Insight day={day} total={total} targets={targets} showCalories={showCalories} onNutrient={openNutrient} />
          </div>
        )}
      </main>
      <div ref={bar} className={styles.bottom}>
        {add === 'floating' && <FloatingAdd label={logLabel} onClick={log} />}
        <div className={styles.nav}>
          <BottomNavTabs tabs={TABS} active="Today" onNavigate={(t) => t.label !== 'Today' && say(`Opens ${t.label}.`)} />
          {add === 'docked' && (
            <div className={styles.dock}>
              <button type="button" className={styles.add} aria-label={logLabel} onClick={log}>
                <Icon name="plus" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface PartProps {
  value: DisplayValue | null;
  goal: NutrientGoal | undefined;
  outcome: TargetOutcome;
  onSelect: () => void;
}

export const known = (value: DisplayValue | null) => (value && value.kind !== 'unknown' ? value.value : null);
export const goalNumbers = (goal: NutrientGoal) => (goal.type === 'range' ? `${formatTargetNumber(goal.min)}–${formatTargetNumber(goal.max)}` : formatTargetNumber(goal.value));
export const GOAL_NAME = { target: 'Target', limit: 'Limit', range: 'Range' } as const;

/** What the gauge says in the middle. A partial total leaves at most this much; an estimate stays an estimate. */
export function remaining(value: DisplayValue | null, goal: NutrientGoal): { label: string; prefix: string; number: string; unit: string } {
  if (value?.kind === 'unknown') return { label: 'Remaining', prefix: '', number: 'Unknown', unit: '' };
  const eaten = value?.value ?? 0;
  const partial = value?.kind === 'at-least';
  const about = value?.estimated ? '≈' : '';
  const text = (n: number) => `${about}${formatTargetNumber(n)}`;
  const upper = goal.type === 'range' ? goal.max : goal.value;
  if (eaten > upper) return { label: `Above ${goal.type}`, prefix: partial ? 'at least' : '', number: text(eaten - upper), unit: 'kcal' };
  if (goal.type === 'target' && eaten === upper) return { label: 'Target reached', prefix: '', number: text(0), unit: 'kcal left' };
  if (goal.type === 'range' && eaten >= goal.min && !partial) return { label: 'In range', prefix: '', number: text(goal.max - eaten), unit: 'kcal left' };
  // Below a range, what remains is the way to its start.
  const to = goal.type === 'range' && eaten < goal.min ? goal.min : upper;
  return { label: goal.type === 'range' && eaten < goal.min ? 'To reach range' : 'Remaining', prefix: partial ? 'up to' : '', number: text(to - eaten), unit: 'kcal' };
}

// Gauge geometry: three quarters of a circle, open at the bottom, on a 136 × 120 view.
const R = 62;
const SWEEP = 270;
const LENGTH = (2 * Math.PI * R * SWEEP) / 360;

function CalorieGauge({ value, goal, outcome, onSelect }: PartProps) {
  const eaten = known(value);
  const words = valueWords(value);
  const spoken = words.spoken('kcal', 'food');
  const details = <button type="button" className={styles.select} aria-label="Calories details" onClick={onSelect} />;
  const consumed = (
    <div className={styles.side} aria-hidden="true">
      <span className={styles.small}>Consumed</span>
      {words.prefix === 'at least' && <span className={styles.small}>at least</span>}
      <span className={styles.sideNumber}>
        {words.prefix === '≈' && '≈'}
        {words.number}
      </span>
      {words.hasUnit && <span className={styles.small}>kcal</span>}
      {value?.kind === 'at-least' && <span className={styles.note}>{`${value.missing} ${value.missing === 1 ? 'food' : 'foods'} unknown`}</span>}
    </div>
  );
  if (!goal) {
    // Without a target nothing remains and there is nothing to be a share of: the amount alone, no gauge.
    return (
      <div className={styles.noTarget}>
        <span className={styles.small} aria-hidden="true">
          Consumed
        </span>
        <span className={styles.focal} aria-hidden="true">
          {words.prefix === 'at least' && <span className={styles.small}>at least </span>}
          {words.prefix === '≈' && '≈'}
          {words.number}
          {words.hasUnit && <span className={styles.small}> kcal</span>}
        </span>
        {value?.kind === 'at-least' && <span className={styles.note}>{missingText(value.missing, 'food').replace(/^u/, 'U')}</span>}
        <VisuallyHidden>{`Calories: ${spoken}. No target set.`}</VisuallyHidden>
        {details}
      </div>
    );
  }
  const upper = goal.type === 'range' ? goal.max : goal.value;
  const share = eaten === null ? 0 : Math.min(1, eaten / upper);
  const middle = remaining(value, goal);
  const at = ((135 + share * SWEEP) * Math.PI) / 180;
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.calories}>
      {consumed}
      <div className={styles.gauge} aria-hidden="true">
        <svg viewBox="0 0 136 120" focusable="false">
          <g transform="rotate(135 68 68)">
            <circle className={styles.arcTrack} cx={68} cy={68} r={R} strokeDasharray={`${LENGTH} 999`} />
            {share > 0 && <circle className={styles.arcFill} cx={68} cy={68} r={R} strokeDasharray={`${share * LENGTH} 999`} />}
            {goal.type === 'range' && <line className={styles.arcMark} x1={R - 8} x2={R + 8} transform={`translate(68 68) rotate(${(goal.min / goal.max) * SWEEP})`} />}
          </g>
          {share > 0 && share < 1 && value?.kind === 'at-least' && <circle className={styles.arcHollow} cx={68 + R * Math.cos(at)} cy={68 + R * Math.sin(at)} r={5} />}
        </svg>
        <div className={styles.middle}>
          <span className={styles.small}>{middle.label}</span>
          {middle.prefix && <span className={styles.small}>{middle.prefix}</span>}
          <span className={middle.number === 'Unknown' ? styles.sideNumber : styles.focal}>
            {middle.number.startsWith('≈') && <span className={styles.about}>≈</span>}
            {middle.number.replace('≈', '')}
          </span>
          <span className={styles.small}>{middle.unit}</span>
        </div>
      </div>
      <div className={styles.side} aria-hidden="true">
        <span className={styles.small}>{GOAL_NAME[goal.type]}</span>
        <span className={styles.sideNumber}>{goalNumbers(goal)}</span>
        <span className={styles.small}>kcal</span>
      </div>
      <VisuallyHidden>
        {`Calories: consumed ${spoken}. ${GOAL_NAME[goal.type]} ${goalNumbers(goal)} kcal. ${middle.label}: ${[middle.prefix, middle.number.replace('≈', 'about '), middle.unit].filter(Boolean).join(' ')}.${status && status !== middle.label ? ` ${status}.` : ''}`}
      </VisuallyHidden>
      {details}
    </div>
  );
}

/** Name, consumed/target on one line, and a thin bar. A line is added only for a missing-data count or an exceeded goal. */
function MacroCard({ nutrient, value, goal, outcome, onSelect }: PartProps & { nutrient: Macro }) {
  const { name, unit } = NUTRIENT_META[nutrient];
  const words = valueWords(value);
  const amount = known(value);
  const status = outcomeText(outcome, goal);
  const upper = goal && (goal.type === 'range' ? goal.max : goal.value);
  const partial = value?.kind === 'at-least';
  return (
    <div className={styles.macro}>
      <span className={styles.macroName}>{name}</span>
      {words.prefix === 'at least' && (
        <span className={styles.small} aria-hidden="true">
          at least
        </span>
      )}
      <span className={styles.macroValue} aria-hidden="true">
        <span className={words.hasUnit || !value ? styles.macroNumber : styles.small}>
          {words.prefix === '≈' && <span className={styles.small}>≈</span>}
          {isIncompleteZero(value) ? 'incomplete' : words.number}
        </span>
        {(goal || words.hasUnit) && <span className={styles.small}>{goal ? `/${goalNumbers(goal)}\u202f${unit}` : `\u202f${unit}`}</span>}
      </span>
      {outcome === 'above' && status && (
        <span className={styles.note} aria-hidden="true">
          {status}
        </span>
      )}
      {partial && (
        <span className={styles.note} aria-hidden="true">
          {`${value.missing} ${value.missing === 1 ? 'food' : 'foods'} unknown`}
        </span>
      )}
      {goal && upper && (
        <span className={`${styles.bar} ${styles[nutrient]}`} aria-hidden="true">
          {amount !== null && amount > 0 && <span className={`${styles.barFill} ${partial ? styles.barPartial : ''}`} style={{ width: `${Math.min(1, amount / upper) * 100}%` }} />}
          {goal.type === 'range' && <span className={styles.barMark} style={{ left: `${(goal.min / goal.max) * 100}%` }} />}
        </span>
      )}
      <VisuallyHidden>{`${words.spoken(unit, 'food')}. ${goal ? `${GOAL_NAME[goal.type]} ${goalNumbers(goal)} ${unit}.` : ''}${status ? ` ${status}.` : ''}`}</VisuallyHidden>
      <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} />
    </div>
  );
}

function Additional({ open, onOpen, total, targets, onNutrient, say }: { open: boolean; onOpen: (open: boolean) => void; total: Nutrition | null; targets: Partial<Record<NutrientKey, Target>>; onNutrient: (key: NutrientKey) => void; say: (message: string) => void }) {
  const panel = useId();
  return (
    <div>
      <div className={styles.additional}>
        <div className={styles.additionalToggle}>
          <MealCardHeader title="Additional nutrients" summary="Fiber, vitamins & minerals" toggle={{ expanded: open, controls: panel, onToggle: () => onOpen(!open) }} />
        </div>
        <Button styleVariant="tertiary" label="All nutrients" onClick={() => say('Opens the complete list: energy and macros, fats and sugars, vitamins and minerals.')} />
      </div>
      <div id={panel} hidden={!open}>
        <div className={styles.additionalPanel}>
          {ADDITIONAL.map((k) => (
            <NutrientRow key={k} {...statusRow(k, total, targets[k])} onSelect={() => onNutrient(k)} />
          ))}
          <Button styleVariant="tertiary" className={styles.start} label="Choose nutrients" onClick={() => say('Opens the list to choose which nutrients appear here.')} />
        </div>
      </div>
    </div>
  );
}

const SUMMARY: Record<MealSummary, readonly NutrientKey[]> = {
  both: ['energy', 'carbs', 'protein', 'fat', 'fiber'],
  fiber: ['energy', 'carbs', 'protein', 'fiber'],
  fat: ['energy', 'carbs', 'protein', 'fat'],
};

function MealCard({ meal, startOpen, showCalories, summary, say }: { meal: DemoMeal; startOpen: boolean; showCalories: boolean; summary: MealSummary; say: (message: string) => void }) {
  const [open, setOpen] = useState(startOpen);
  const panel = useId();
  const total = totalOf(meal.entries);
  const count = meal.entries.length;
  const add = <IconButton icon="plus" label={`Add food to ${meal.name}`} className={styles.above} onClick={() => say(`Opens search to add food to ${meal.name}.`)} />;
  const icon = (
    <span className={styles.icon}>
      <MealIcon meal={meal.id} />
    </span>
  );
  if (!total) {
    return (
      <Card gap={0} className={styles.meal} aria-label={meal.name}>
        <div className={styles.mealHead}>
          {icon}
          <div className={styles.mealText}>
            <h3 className={styles.mealName}>{meal.name}</h3>
            <p className={styles.mealDetail}>Nothing logged yet</p>
          </div>
          {meal.repeat && <Button styleVariant="tertiary" label="Repeat" aria-label={meal.repeat} className={styles.repeat} onClick={() => say('Shows that meal so its portions can be reviewed before adding.')} />}
          {add}
        </div>
      </Card>
    );
  }
  return (
    <Card gap={0} className={styles.meal} aria-label={meal.name}>
      <div className={`${styles.mealHead} ${styles.pressable}`}>
        {icon}
        <div className={styles.mealText}>
          <h3 className={styles.mealName}>
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
              {meal.name}
            </button>
          </h3>
          <p className={styles.mealDetail}>{`${count} ${count === 1 ? 'food' : 'foods'}`}</p>
        </div>
        <Icon name="chevron-down" size="md" className={open ? styles.chevronOpen : styles.chevron} />
        {add}
        <div className={styles.mealValues}>
          <MealValues values={SUMMARY[summary].filter((k) => showCalories || k !== 'energy').map((k) => nutrientPart(k, total[k]))} />
        </div>
      </div>
      <div id={panel} hidden={!open} className={styles.foods}>
        {meal.entries.map((e) => (
          <FoodRow
            key={e.name}
            name={e.name}
            amount={e.amount}
            estimated={e.estimated}
            values={[nutrientPart('protein', e.nutrition.protein), nutrientPart('energy', e.nutrition.energy)]}
            showCalories={showCalories}
            onSelect={() => say(`Opens ${e.name}: its nutrition, amount, meal and date, and Delete with Undo.`)}
          />
        ))}
        <div className={styles.actions}>
          <Button styleVariant="tertiary" icon="bookmark" label="Save as meal" onClick={() => say(`Lists the foods in ${meal.name} to save to My Menu.`)} />
          <Button styleVariant="tertiary" label="Repeat a meal" onClick={() => say(`Shows earlier meals to add to ${meal.name}.`)} />
        </div>
      </div>
    </Card>
  );
}

/** Floats above the tabs. It steps aside while the person scrolls down and comes back when they scroll up. */
function FloatingAdd({ label, onClick }: { label: string; onClick: () => void }) {
  const [away, setAway] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const end = y + window.innerHeight >= document.documentElement.scrollHeight - 1;
      if (Math.abs(y - last.current) < 4 && !end) return;
      setAway(y > last.current && !end);
      last.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button type="button" className={`${styles.add} ${styles.floating} ${away ? styles.away : ''}`} aria-label={label} onClick={onClick}>
      <Icon name="plus" />
    </button>
  );
}
