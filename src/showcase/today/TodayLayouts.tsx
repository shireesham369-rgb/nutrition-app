import { Fragment, useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import {
  ActionBar,
  BottomNavTabs,
  Button,
  CalorieSummary,
  Card,
  FoodRow,
  HomeHeader,
  MacroColumns,
  MealCardHeader,
  MealValues,
  NutrientRow,
  NutritionValueRow,
  SegmentedControl,
  ToastRegion,
  TodaysNutrition,
  type ToastMessage,
} from '../../components/index.ts';
import { NUTRIENT_META, nutrientPart, nutrientRow } from '../../app/nutrients.ts';
import { useToastOffset } from '../../app/Layout.tsx';
import { SAMPLE_TARGETS } from '../../app/sampleData.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { displayValue, evaluateTarget, type Nutrition, type Target } from '../../nutrition/index.ts';
import { DAYS, totalOf, type DemoDay, type DemoMeal } from './days.ts';
import { ColourProposal } from './ColourProposal.tsx';
import type { Colours } from './colours.ts';
import { Insight, TABS } from './parts.tsx';
import { CalorieRing } from './summary.tsx';
import { TodayC3, type Page as PageColour } from './TodayC3.tsx';
import { TodayC2, type AddStyle, type MealSummary } from './TodayC2.tsx';
import styles from './today.module.css';

const LAYOUTS = ['a', 'b', 'c', 'c2', 'c3', 'd1', 'd2'] as const;
const STATES = ['populated', 'empty', 'meal', 'past', 'partial', 'custom'] as const;
type Layout = Exclude<(typeof LAYOUTS)[number], 'c2' | 'c3'>;
type State = (typeof STATES)[number];

const STATE_LABELS: Record<State, string> = { populated: 'Full', empty: 'Empty', meal: 'Meal', past: 'Past', partial: 'Partial', custom: 'Own' };

/** Options A, B, C and D1, kept as they were reviewed. D2 shows calories, protein, carbs and fat only (A4). */
const CORE = ['protein', 'carbs', 'fat', 'fiber'] as const satisfies readonly NutrientKey[];
/** The default selection approved on 23 Dec 2026. People will be able to change it. */
const ADDITIONAL = ['vitaminC', 'vitaminD', 'calcium', 'iron', 'magnesium', 'potassium'] as const satisfies readonly NutrientKey[];

/** Made-up targets that show each kind and outcome. */
const TARGETS = {
  set: { ...SAMPLE_TARGETS, fiber: { type: 'minimum', min: 28 } },
  none: {},
  range: { energy: { type: 'range', min: 900, max: 1200 }, protein: { type: 'minimum', min: 80 }, carbs: { type: 'range', min: 100, max: 150 }, fat: { type: 'range', min: 20, max: 40 }, fiber: { type: 'minimum', min: 10 } },
  over: { energy: { type: 'maximum', max: 1000 }, protein: { type: 'maximum', max: 80 }, carbs: { type: 'range', min: 80, max: 110 }, fat: { type: 'maximum', max: 20 }, fiber: { type: 'minimum', min: 28 } },
} as const satisfies Record<string, Partial<Record<NutrientKey, Target>>>;
type Targets = keyof typeof TARGETS;
const TARGET_KINDS = ['set', 'none', 'range', 'over'] as const satisfies readonly Targets[];

function oneOf<T extends string>(value: string | null, options: readonly T[], otherwise: T): T {
  return options.find((o) => o === value) ?? otherwise;
}

/** The review page: a strip of controls that is not part of the design, then the chosen layout. */
export function TodayLayouts() {
  const params = new URLSearchParams(window.location.search);
  const [layout, setLayout] = useState<(typeof LAYOUTS)[number]>(oneOf(params.get('layout'), LAYOUTS, 'c3'));
  const [state, setState] = useState<State>(oneOf(params.get('state'), STATES, 'populated'));
  const [calories, setCalories] = useState(params.get('calories') === 'off' ? 'off' : 'on');
  const [nutrients, setNutrients] = useState(params.get('nutrients') === 'open' ? 'open' : 'closed');
  const [targets, setTargets] = useState<Targets>(oneOf(params.get('targets'), TARGET_KINDS, 'set'));
  const [cards, setCards] = useState<MealSummary>(oneOf(params.get('cards'), ['both', 'fiber', 'fat'], 'both'));
  const [colours, setColours] = useState<Colours>(oneOf(params.get('colours'), ['proposed', 'adjusted', 'existing'], 'proposed'));
  const [add, setAdd] = useState<AddStyle>(oneOf(params.get('add'), ['docked', 'floating'], 'docked'));
  const [page, setPage] = useState<PageColour>(oneOf(params.get('page'), ['warm', 'neutral'], 'warm'));
  const [text, setText] = useState<'normal' | 'large'>(oneOf(params.get('text'), ['normal', 'large'], 'normal'));
  const [view] = useState(params.get('view'));
  const controls = params.get('controls') !== 'off';
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const say = useCallback((message: string) => setToasts([{ id: crypto.randomUUID(), message }]), []);

  // The address always opens the view that is showing, so it can be shared.
  useEffect(() => {
    const next = new URLSearchParams({ layout, state, ...(nutrients === 'open' && { nutrients }), ...(calories === 'off' && { calories }), ...(targets !== 'set' && { targets }), ...(cards !== 'both' && { cards }), ...(colours !== 'proposed' && { colours }), ...(add !== 'docked' && { add }), ...(page === 'neutral' && { page }), ...(text === 'large' && { text }), ...(!controls && { controls: 'off' }), ...(view && { view }) });
    window.history.replaceState(null, '', `?${next}`);
  }, [layout, state, nutrients, calories, targets, cards, colours, add, page, text, controls, view]);
  useEffect(() => setToasts([]), [layout, state]);
  // As a phone set to large text: every size is in rem, so the whole page grows.
  useEffect(() => {
    document.documentElement.style.fontSize = text === 'large' ? '150%' : '';
  }, [text]);

  if (view === 'colours') return <ColourProposal />;

  const today = {
    day: state === 'meal' ? DAYS.populated : DAYS[state],
    openMeal: state === 'meal' ? 'lunch' : null,
    nutrientsOpen: nutrients === 'open',
    onNutrientsOpen: (open: boolean) => setNutrients(open ? 'open' : 'closed'),
    showCalories: calories === 'on',
    targets: TARGETS[targets],
    say,
    onDay: (past: boolean) => setState(past ? 'past' : 'populated'),
  };
  return (
    <div className={styles.page}>
      {controls && (
        <aside className={styles.controls} aria-label="Review controls">
          <p className={styles.note}>Layout preview with demo data. Buttons say what they will do; nothing is saved. C3 is the calmer C2.</p>
          <SegmentedControl label="Layout" options={LAYOUTS.map((value) => ({ value, label: value.toUpperCase() }))} value={layout} onChange={setLayout} />
          <SegmentedControl label="State" options={STATES.map((value) => ({ value, label: STATE_LABELS[value] }))} value={state} onChange={setState} />
          <details className={styles.more}>
            <summary className={styles.moreLabel}>Targets, calories, text size, colors and more</summary>
            <SegmentedControl label="Targets" options={[{ value: 'set', label: 'Targets' }, { value: 'none', label: 'None' }, { value: 'range', label: 'In range' }, { value: 'over', label: 'Over' }]} value={targets} onChange={setTargets} />
            <SegmentedControl label="Calories" options={[{ value: 'on', label: 'Calories shown' }, { value: 'off', label: 'Calories hidden' }]} value={calories} onChange={setCalories} />
            <SegmentedControl label="Additional nutrients" options={[{ value: 'closed', label: 'Nutrients closed' }, { value: 'open', label: 'Nutrients open' }]} value={nutrients} onChange={setNutrients} />
            <SegmentedControl label="Text size" options={[{ value: 'normal', label: 'Normal text' }, { value: 'large', label: 'Larger text' }]} value={text} onChange={setText} />
            <SegmentedControl label="Meal cards (D1 and D2 show fiber or fat)" options={[{ value: 'both', label: 'Fat and fiber' }, { value: 'fiber', label: 'Fiber' }, { value: 'fat', label: 'Fat' }]} value={cards} onChange={setCards} />
            <SegmentedControl label="C2 nutrient colors" options={[{ value: 'proposed', label: 'Proposed' }, { value: 'adjusted', label: 'Darker' }, { value: 'existing', label: 'Olive only' }]} value={colours} onChange={setColours} />
            <SegmentedControl label="C2 Add button" options={[{ value: 'docked', label: 'Beside the tabs' }, { value: 'floating', label: 'Floating' }]} value={add} onChange={setAdd} />
            <SegmentedControl label="C3 page background" options={[{ value: 'warm', label: 'Warm white' }, { value: 'neutral', label: 'Neutral' }]} value={page} onChange={setPage} />
            <a className={styles.moreLabel} href="?view=colours">
              See the nutrient color proposal
            </a>
          </details>
        </aside>
      )}
      {/* A new state starts from its own open and closed cards; switching layouts keeps them. */}
      {layout === 'c2' ? (
        <TodayC2 key={state} {...today} mealSummary={cards} colours={colours} add={add} />
      ) : layout === 'c3' ? (
        <TodayC3 key={state} {...today} page={page} />
      ) : (
        <Today key={state} {...today} layout={layout} cardsShow={cards === 'fat' ? 'fat' : 'fiber'} />
      )}
      <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}

interface TodayProps {
  layout: Layout;
  day: DemoDay;
  openMeal: string | null;
  nutrientsOpen: boolean;
  onNutrientsOpen: (open: boolean) => void;
  showCalories: boolean;
  targets: Partial<Record<NutrientKey, Target>>;
  /** D1 and D2: the last value on each meal card. */
  cardsShow: 'fiber' | 'fat';
  say: (message: string) => void;
  onDay: (past: boolean) => void;
}

function Today({ layout, day, openMeal, nutrientsOpen, onNutrientsOpen, showCalories, targets, cardsShow, say, onDay }: TodayProps) {
  const bar = useToastOffset();
  const entries = day.meals.flatMap((m) => m.entries);
  const total = totalOf(entries);
  const openNutrient = (key: NutrientKey) => say(`Opens ${NUTRIENT_META[key].name}: the day's amount, your target and the foods it came from.`);
  const row = (key: NutrientKey) => ({ ...nutrientRow(key, total, targets[key]), onSelect: () => openNutrient(key) });

  const outcome = (key: NutrientKey) => evaluateTarget(total?.[key] ?? null, targets[key] ?? { type: 'none' }).outcome;
  const summary = layout === 'd1' || layout === 'd2';
  const Calories = layout === 'd1' ? CalorieRing : CalorieSummary;
  const extra: readonly NutrientKey[] = layout === 'd2' ? ['fiber', ...ADDITIONAL] : ADDITIONAL;

  const core = (
    <TodaysNutrition
      title={day.isToday ? "Today's nutrition" : 'Nutrition'}
      details={{ label: 'All nutrients', onClick: () => say('Opens the complete list: energy and macros, fats and sugars, vitamins and minerals.') }}
      emptyNote={total ? undefined : 'Nothing recorded yet. Log food to see amounts.'}
      calories={row('energy')}
      showCalories={showCalories}
      rows={CORE.map(row)}
      more={
        (layout === 'c' || summary) && (
          <MoreNutrients keys={extra} open={nutrientsOpen} onOpen={onNutrientsOpen} say={say}>
            {extra.map((k) => (
              <NutrientRow key={k} {...row(k)} />
            ))}
          </MoreNutrients>
        )
      }
    >
      {summary && (
        <>
          {showCalories && <Calories {...row('energy')} outcome={outcome('energy')} />}
          <MacroColumns rows={(['protein', 'carbs', 'fat'] as const).map((k) => ({ ...row(k), outcome: outcome(k) }))} />
          {layout === 'd1' && <NutrientRow {...row('fiber')} />}
        </>
      )}
    </TodaysNutrition>
  );
  const additional = <AdditionalNutrients open={nutrientsOpen} onOpen={onNutrientsOpen} total={total} onNutrient={openNutrient} say={say} />;
  const meals = (
    <section className={styles.meals} aria-label="Meals">
      {day.meals.map((m) => (
        <MealCard key={m.id} meal={m} columns={summary ? cardsShow : null} startOpen={m.id === openMeal} showCalories={showCalories} say={say} />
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
        {/* Keyed, so switching layouts moves the meal cards without closing them. */}
        {(layout === 'a' ? ['additional', 'meals'] : layout === 'b' ? ['meals', 'additional'] : ['meals']).map((part) => (
          <Fragment key={part}>{part === 'meals' ? meals : additional}</Fragment>
        ))}
        {day.isToday && <Insight day={day} total={total} targets={targets} showCalories={showCalories} onNutrient={openNutrient} />}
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

/** A meal card's values. With calories hidden, the values that remain always include fat. */
function cardKeys(last: 'fiber' | 'fat', showCalories: boolean): readonly NutrientKey[] {
  if (showCalories) return ['energy', 'protein', 'carbs', last];
  return last === 'fat' ? ['protein', 'carbs', 'fat'] : ['protein', 'carbs', 'fat', 'fiber'];
}

function MealCard({ meal, columns, startOpen, showCalories, say }: { meal: DemoMeal; columns: 'fiber' | 'fat' | null; startOpen: boolean; showCalories: boolean; say: (message: string) => void }) {
  const [open, setOpen] = useState(startOpen);
  const panel = useId();
  const total = totalOf(meal.entries);
  const count = meal.entries.length;
  const foods = `${count} ${count === 1 ? 'food' : 'foods'}`;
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
        summary={columns ? foods : [foods, ...(['energy', 'protein', 'carbs', 'fiber'] as const).map((k) => nutrientPart(k, total[k]))]}
        showCalories={showCalories}
        values={columns && <MealValues values={cardKeys(columns, showCalories).map((k) => nutrientPart(k, total[k]))} />}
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

interface NutrientsSection {
  open: boolean;
  onOpen: (open: boolean) => void;
  say: (message: string) => void;
}

/** Options C, D1 and D2: Additional nutrients inside the Today's nutrition card, in the same rows as the core nutrients. */
function MoreNutrients({ keys, open, onOpen, say, children }: NutrientsSection & { keys: readonly NutrientKey[]; children: ReactNode }) {
  const panel = useId();
  const names = keys.slice(0, 3).map((k, i) => (i === 0 ? NUTRIENT_META[k].name : NUTRIENT_META[k].short));
  return (
    <>
      <MealCardHeader
        title="Additional nutrients"
        headingLevel={3}
        summary={open ? undefined : `${names.join(', ')} and ${keys.length - 3} more`}
        toggle={{ expanded: open, controls: panel, onToggle: () => onOpen(!open) }}
      />
      <div id={panel} hidden={!open}>
        <div className={styles.rows}>{children}</div>
        <Button styleVariant="tertiary" className={styles.start} label="Choose nutrients" onClick={() => say('Opens the list to choose which nutrients appear here.')} />
      </div>
    </>
  );
}

/** Options A and B: Additional nutrients as a card of its own. */
function AdditionalNutrients({ open, onOpen, total, onNutrient, say }: NutrientsSection & { total: Nutrition | null; onNutrient: (key: NutrientKey) => void }) {
  const panel = useId();
  const names = ADDITIONAL.map((k, i) => (i === 0 ? NUTRIENT_META[k].name : NUTRIENT_META[k].short));
  return (
    <Card padding={open ? 'meal' : 'panel'} gap={0} className={open ? undefined : styles.headerOnly} aria-label="Additional nutrients">
      <MealCardHeader title="Additional nutrients" summary={`${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} toggle={{ expanded: open, controls: panel, onToggle: () => onOpen(!open) }} />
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
