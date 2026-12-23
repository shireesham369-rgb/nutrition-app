import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import {
  ActionBar,
  BottomNavTabs,
  Button,
  Card,
  FocusCard,
  FoodRow,
  HomeHeader,
  MealCardHeader,
  NutritionValueRow,
  SegmentedControl,
  ToastRegion,
  TodaysNutrition,
  type NavTab,
  type ToastMessage,
} from '../../components/index.ts';
import { NUTRIENT_META, nutrientPart, nutrientRow } from '../../app/nutrients.ts';
import { useToastOffset } from '../../app/Layout.tsx';
import { focusContent } from '../../app/focus.ts';
import { SAMPLE_TARGETS } from '../../app/sampleData.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { displayValue, type Nutrition } from '../../nutrition/index.ts';
import { DAYS, totalOf, type DemoDay, type DemoMeal } from './days.ts';
import styles from './today.module.css';

const LAYOUTS = ['a', 'b'] as const;
const STATES = ['populated', 'empty', 'meal', 'past'] as const;
type Layout = (typeof LAYOUTS)[number];
type State = (typeof STATES)[number];

const STATE_LABELS: Record<State, string> = { populated: 'Logged', empty: 'Empty', meal: 'Meal open', past: 'Past day' };

/** Always shown, whatever the person's goals or priorities (A4). */
const CORE = ['protein', 'carbs', 'fat', 'fiber'] as const satisfies readonly NutrientKey[];
/** The default selection approved on 23 Dec 2026. People will be able to change it. */
const ADDITIONAL = ['vitaminC', 'vitaminD', 'calcium', 'iron', 'magnesium', 'potassium'] as const satisfies readonly NutrientKey[];

const TABS: readonly NavTab[] = [
  { label: 'Today', icon: 'house', href: '#today' },
  { label: 'My Menu', icon: 'notebook', href: '#my-menu' },
  { label: 'Progress', icon: 'chart-column', href: '#progress' },
];

function oneOf<T extends string>(value: string | null, options: readonly T[]): T {
  return options.find((o) => o === value) ?? options[0];
}

/** The review page: a strip of controls that is not part of the design, then the chosen layout. */
export function TodayLayouts() {
  const params = new URLSearchParams(window.location.search);
  const [layout, setLayout] = useState<Layout>(oneOf(params.get('layout'), LAYOUTS));
  const [state, setState] = useState<State>(oneOf(params.get('state'), STATES));
  const [calories, setCalories] = useState(params.get('calories') === 'off' ? 'off' : 'on');
  const controls = params.get('controls') !== 'off';
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const say = useCallback((message: string) => setToasts([{ id: crypto.randomUUID(), message }]), []);

  // The address always opens the view that is showing, so it can be shared.
  useEffect(() => {
    const next = new URLSearchParams({ layout, state, ...(calories === 'off' && { calories }), ...(!controls && { controls: 'off' }) });
    window.history.replaceState(null, '', `?${next}`);
    setToasts([]);
  }, [layout, state, calories, controls]);

  return (
    <div className={styles.page}>
      {controls && (
        <aside className={styles.controls} aria-label="Review controls">
          <p className={styles.note}>Layout preview with demo data. Buttons say what they will do; nothing is saved.</p>
          <SegmentedControl label="Layout" options={[{ value: 'a', label: 'Option A' }, { value: 'b', label: 'Option B' }]} value={layout} onChange={setLayout} />
          <SegmentedControl label="State" options={STATES.map((value) => ({ value, label: STATE_LABELS[value] }))} value={state} onChange={setState} />
          <SegmentedControl label="Calories" options={[{ value: 'on', label: 'Calories shown' }, { value: 'off', label: 'Calories hidden' }]} value={calories} onChange={setCalories} />
        </aside>
      )}
      {/* A new state starts from its own open and closed cards; switching layouts keeps them. */}
      <Today key={state} layout={layout} day={state === 'past' ? DAYS.past : state === 'empty' ? DAYS.empty : DAYS.populated} openMeal={state === 'meal' ? 'lunch' : null} showCalories={calories === 'on'} say={say} onDay={(past) => setState(past ? 'past' : 'populated')} />
      <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}

interface TodayProps {
  layout: Layout;
  day: DemoDay;
  openMeal: string | null;
  showCalories: boolean;
  say: (message: string) => void;
  onDay: (past: boolean) => void;
}

function Today({ layout, day, openMeal, showCalories, say, onDay }: TodayProps) {
  const bar = useToastOffset();
  const entries = day.meals.flatMap((m) => m.entries);
  const total = totalOf(entries);
  const openNutrient = (key: NutrientKey) => say(`Opens ${NUTRIENT_META[key].name}: the day's amount, your target and the foods it came from.`);
  const row = (key: NutrientKey) => ({ ...nutrientRow(key, total, SAMPLE_TARGETS[key]), onSelect: () => openNutrient(key) });

  const core = (
    <TodaysNutrition
      title={day.isToday ? "Today's nutrition" : 'Nutrition'}
      details={{ label: 'All nutrients', onClick: () => say('Opens the complete list: energy and macros, fats and sugars, vitamins and minerals.') }}
      emptyNote={total ? undefined : 'Nothing recorded yet. Log food to see amounts.'}
      calories={row('energy')}
      showCalories={showCalories}
      rows={CORE.map(row)}
    />
  );
  const additional = <AdditionalNutrients total={total} onNutrient={openNutrient} say={say} />;
  const meals = (
    <section className={styles.meals} aria-label="Meals">
      {day.meals.map((m) => (
        <MealCard key={m.id} meal={m} startOpen={m.id === openMeal} showCalories={showCalories} say={say} />
      ))}
      <div className={styles.manage}>
        <Button styleVariant="tertiary" label="Manage meals" onClick={() => say('Opens meal categories: add, rename, reorder, hide or delete.')} />
      </div>
    </section>
  );

  return (
    <div className={styles.screen} data-layout={layout}>
      <main className={styles.content}>
        <HomeHeader
          dateLabel={day.dateLabel}
          title={day.title}
          onPreviousDay={() => (day.isToday ? onDay(true) : say('This preview has one past day.'))}
          onNextDay={() => onDay(false)}
          nextDisabled={day.isToday}
          onProfile={() => say('Opens Settings.')}
        />
        {core}
        {layout === 'a' ? (
          <>
            {additional}
            {meals}
          </>
        ) : (
          <>
            {meals}
            {additional}
          </>
        )}
        {day.isToday && <Insight day={day} total={total} showCalories={showCalories} onNutrient={openNutrient} />}
      </main>
      <div ref={bar} className={styles.bottom}>
        <ActionBar
          action={{
            label: day.isToday ? 'Log food' : `Log food for ${day.title}`,
            onClick: () => say(`Opens search with the date set${day.isToday ? ' and the likely meal chosen' : ''}.`),
          }}
        />
        <BottomNavTabs tabs={TABS} active="Today" onNavigate={(t) => t.label !== 'Today' && say(`Opens ${t.label}.`)} />
      </div>
    </div>
  );
}

function MealCard({ meal, startOpen, showCalories, say }: { meal: DemoMeal; startOpen: boolean; showCalories: boolean; say: (message: string) => void }) {
  const [open, setOpen] = useState(startOpen);
  const panel = useId();
  const total = totalOf(meal.entries);
  const count = meal.entries.length;
  const add = { label: `Add food to ${meal.name}`, onClick: () => say(`Opens search to add food to ${meal.name}.`) };
  if (!total) {
    return (
      <Card gap={0} className={styles.headerOnly} aria-label={meal.name}>
        <MealCardHeader title={meal.name} summary="Nothing logged yet" add={add} />
        {meal.repeat && <Button styleVariant="tertiary" className={styles.start} label={meal.repeat} onClick={() => say('Shows that meal so its portions can be reviewed before adding.')} />}
      </Card>
    );
  }
  return (
    <Card padding={open ? 'meal' : 'panel'} gap={0} className={open ? undefined : styles.headerOnly} aria-label={meal.name}>
      <MealCardHeader
        title={meal.name}
        summary={[`${count} ${count === 1 ? 'food' : 'foods'}`, ...(['energy', 'protein', 'carbs', 'fiber'] as const).map((k) => nutrientPart(k, total[k]))]}
        showCalories={showCalories}
        toggle={{ expanded: open, controls: panel, onToggle: () => setOpen(!open) }}
        add={add}
      />
      <div id={panel} hidden={!open}>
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

function AdditionalNutrients({ total, onNutrient, say }: { total: Nutrition | null; onNutrient: (key: NutrientKey) => void; say: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const names = ADDITIONAL.map((k, i) => (i === 0 ? NUTRIENT_META[k].name : NUTRIENT_META[k].short));
  return (
    <Card padding={open ? 'meal' : 'panel'} gap={0} className={open ? undefined : styles.headerOnly} aria-label="Additional nutrients">
      <MealCardHeader title="Additional nutrients" summary={`${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} toggle={{ expanded: open, controls: panel, onToggle: () => setOpen(!open) }} />
      <div id={panel} hidden={!open}>
        <NutrientList>
          {ADDITIONAL.map((k) => (
            <NutritionValueRow key={k} nutrient={k} name={NUTRIENT_META[k].name} unit={NUTRIENT_META[k].unit} value={total ? displayValue(k, total[k]) : null} onSelect={() => onNutrient(k)} />
          ))}
        </NutrientList>
        <div className={styles.actions}>
          <Button styleVariant="tertiary" label="Choose nutrients" onClick={() => say('Opens the list to choose which nutrients appear here.')} />
          <Button styleVariant="tertiary" label="All nutrients" onClick={() => say('Opens the complete list of nutrients.')} />
        </div>
      </div>
    </Card>
  );
}

/** Room on the right, so the values line up with the meal cards' text and not their + buttons. */
function NutrientList({ children }: { children: ReactNode }) {
  return <div className={styles.nutrients}>{children}</div>;
}

/** The V1 focus card, moved below the day's log (V2 plan, Today). */
function Insight({ day, total, showCalories, onNutrient }: { day: DemoDay; total: Nutrition | null; showCalories: boolean; onNutrient: (key: NutrientKey) => void }) {
  const focus = focusContent({
    goal: 'build-muscle',
    priorities: ['protein'],
    targets: SAMPLE_TARGETS,
    showCalories,
    day: total,
    meals: day.meals.flatMap((m) => {
      const nutrition = totalOf(m.entries);
      return nutrition ? [{ slot: m.id, name: m.name, nutrition }] : [];
    }),
  });
  return <FocusCard eyebrow={focus.eyebrow} observation={focus.observation} support={focus.support} action={focus.action ? { label: focus.action.label, onClick: () => onNutrient('protein') } : undefined} />;
}
