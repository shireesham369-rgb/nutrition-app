// Static frame checks: the nine approved Figma frames composed from the components with fixed demo
// data, for side-by-side review only. They are not working screens (those come in Milestone 5).
// The iOS status bar and home indicator drawn in Figma are device chrome and are not reproduced.
import type { ReactNode } from 'react';
import {
  ActionBar,
  BottomNavTabs,
  Button,
  Card,
  Chip,
  ContributionRow,
  DataNote,
  DayCell,
  FocusCard,
  FoodLogSummary,
  FoodRow,
  HomeHeader,
  MealCardHeader,
  NutritionValueRow,
  PortionStepper,
  RangeNavigation,
  SavedMealCard,
  ScreenHeader,
  SearchField,
  SegmentedControl,
  SelectPill,
  TabHeader,
  TextField,
  TodaysNutrition,
  type NutrientRowProps,
} from '../components/index.ts';
import { atLeast, noop, part, unknownValue, v } from './sample.ts';
import styles from './showcase.module.css';

export const FRAMES = [
  { id: 'home-default', figma: 'Home / Default — partially logged · Approved V1', node: '2039:345' },
  { id: 'home-empty', figma: 'Home / Empty — no foods logged · Approved V1', node: '2039:509' },
  { id: 'log', figma: 'Log / Daily diary — populated · V1 reference', node: '2061:613' },
  { id: 'food-search', figma: 'Log food / Search and select — recent · V1 reference', node: '2061:971' },
  { id: 'food-details', figma: 'Log food / Food details and portion · V1 reference', node: '2061:1261' },
  { id: 'my-menu', figma: 'My Menu / Saved meals library · V1 reference', node: '2062:947' },
  { id: 'create-meal', figma: 'My Menu / Create meal · V1 reference', node: '2062:1258' },
  { id: 'nutrition-details', figma: 'Home / Nutrition details — protein selected · V1 reference', node: '2063:1131' },
  { id: 'progress', figma: 'Progress / Week — partial history · V1 reference', node: '2063:1550' },
] as const;

function Frame({ id, children, footer }: { id: (typeof FRAMES)[number]['id']; children: ReactNode; footer?: ReactNode }) {
  const f = FRAMES.find((x) => x.id === id)!;
  return (
    <section aria-label={`Frame check: ${f.figma}`}>
      <p className={styles.frameLabel}>Figma frame: {f.figma}</p>
      <div className={styles.frame} data-frame={id}>
        <div className={styles.frameContent}>{children}</div>
        {footer}
      </div>
    </section>
  );
}

const nutrientRows = (empty: boolean): { calories: NutrientRowProps; rows: NutrientRowProps[] } => ({
  calories: { name: 'Calories', goalText: 'Target 2,400 kcal', goal: { type: 'target', value: 2400 }, value: empty ? null : v(1420), unit: 'kcal', tone: 'calories' },
  rows: [
    { name: 'Protein', goalText: 'Target 140 g', goal: { type: 'target', value: 140 }, value: empty ? null : v(86), unit: 'g', tone: 'protein' },
    { name: 'Carbs', goalText: 'Range 250–320 g', goal: { type: 'range', min: 250, max: 320 }, value: empty ? null : v(152), unit: 'g', tone: 'carbs' },
    { name: 'Fat', goalText: 'Limit 80 g', goal: { type: 'limit', value: 80 }, value: empty ? null : v(52), unit: 'g', tone: 'fat' },
  ],
});

const nav = (active: string) => <BottomNavTabs active={active} onNavigate={noop} />;
const pv = (protein: number, kcal: number, est = false) => [part('protein', v(protein, est)), part('energy', v(kcal, est))];

function MealCard({ title, summary, foods }: { title: string; summary: string | Parameters<typeof MealCardHeader>[0]['summary']; foods: [string, string, number, number, boolean?][] }) {
  return (
    <Card padding={foods.length ? 'meal' : 'panel'} gap={0} style={foods.length ? undefined : { padding: 'var(--brand-spacing-spacing-scale-12) var(--brand-spacing-spacing-scale-12) var(--brand-spacing-spacing-scale-12) var(--brand-spacing-spacing-scale-20)' }}>
      <MealCardHeader title={title} summary={summary} add={{ label: `Add food to ${title}`, onClick: noop }} />
      {foods.map(([name, amount, p, k, est]) => (
        <FoodRow key={name} name={name} amount={amount} estimated={est} values={pv(p, k)} onSelect={noop} />
      ))}
      {foods.length > 0 && (
        <div className={styles.footerRow}>
          <Button styleVariant="tertiary" icon="bookmark" label="Save as meal" />
        </div>
      )}
    </Card>
  );
}

export function Frames() {
  const filled = nutrientRows(false);
  const empty = nutrientRows(true);
  return (
    <>
      <Frame id="home-default" footer={nav('Home')}>
        <HomeHeader dateLabel="Wed, 16 December" title="Today" onPreviousDay={noop} onNextDay={noop} nextDisabled onProfile={noop} />
        <FocusCard eyebrow="Your focus · Build muscle" observation="Lunch has been your biggest source of protein so far." support="You've reached 61% of your daily protein target." action={{ label: 'See protein by food', onClick: noop }} />
        <FoodLogSummary state="logged" title="7 foods logged" meals={[{ meal: 'Breakfast', count: 2 }, { meal: 'Lunch', count: 3 }, { meal: 'Snacks', count: 2 }]} onLogFood={noop} />
        <TodaysNutrition details={{ onClick: noop }} calories={filled.calories} rows={filled.rows} rowsLabel="Macros" />
      </Frame>

      <Frame id="home-empty" footer={nav('Home')}>
        <HomeHeader dateLabel="Wed, 16 December" title="Today" onPreviousDay={noop} onNextDay={noop} nextDisabled onProfile={noop} />
        <FocusCard eyebrow="Your focus · Build muscle" observation="Log your first meal to see where your protein comes from." support="Your daily protein target is 140 g." />
        <FoodLogSummary state="empty" onLogFood={noop} />
        <TodaysNutrition details={{ onClick: noop }} emptyNote="Nothing recorded yet. Log food to see amounts." calories={empty.calories} rows={empty.rows} rowsLabel="Macros" />
      </Frame>

      <Frame id="log" footer={nav('Log')}>
        <HomeHeader dateLabel="Wed, 16 December" title="Log" onPreviousDay={noop} onNextDay={noop} nextDisabled onProfile={noop} />
        <Card padding="summary" gap={4}>
          <p className={styles.cardTitle}>86 g protein · 1,420 kcal</p>
          <p className={styles.cardMeta}>7 foods in 3 meals · 1 estimated portion</p>
        </Card>
        <MealCard title="Breakfast" summary={['2 foods', part('protein', v(25)), part('energy', v(412))]} foods={[['Rolled oats', '1 bowl (60 g)', 8, 228], ['Greek yogurt with honey', '1 cup (170 g)', 17, 184]]} />
        <MealCard title="Lunch" summary={['3 foods', part('protein', v(54)), part('energy', v(688))]} foods={[['Chicken breast, grilled', '150 g', 46, 229], ['Brown rice, cooked', '1 cup (195 g)', 5, 218], ['Garden salad with olive oil', '1 bowl', 3, 241, true]]} />
        <MealCard title="Dinner" summary="Nothing logged yet" foods={[]} />
        <MealCard title="Snacks" summary={['2 foods', part('protein', v(7)), part('energy', v(320))]} foods={[['Apple', '1 large (223 g)', 0, 124], ['Peanut butter', '2 tbsp (32 g)', 7, 196]]} />
      </Frame>

      <Frame id="food-search">
        <ScreenHeader title="Log food" leading={{ kind: 'close', onClick: noop }} headingLevel={2} />
        <div className={styles.inline}>
          <SelectPill name="Meal" label="Dinner" />
          <SelectPill name="Date" label="Today, 16 Dec" icon="calendar" />
        </div>
        <SearchField value="" onChange={noop} placeholder="Search foods, meals and recipes" />
        <SegmentedControl label="Show" options={[{ value: 'recent', label: 'Recent' }, { value: 'menu', label: 'My Menu' }]} value="recent" onChange={noop} />
        <p className={styles.sectionLabel}>Recent and frequent foods</p>
        <Card padding="list" gap={0}>
          {(
            [
              ['Salmon, baked', 'Last: 1 fillet (150 g)', 32, 290],
              ['Chicken breast, grilled', 'Last: 150 g', 46, 229],
              ['Brown rice, cooked', 'Last: 1 cup (195 g)', 5, 218],
              ['Greek yogurt with honey', 'Last: 1 cup (170 g)', 17, 184],
              ['Rolled oats', 'Last: 1 bowl (60 g)', 8, 228],
            ] as const
          ).map(([n, a, p, k]) => (
            <FoodRow key={n} name={n} amount={a} values={pv(p, k)} quickAdd={{ label: `Quick add ${n}`, onClick: noop }} onSelect={noop} />
          ))}
        </Card>
        <div className={styles.inline} style={{ paddingLeft: 'var(--brand-spacing-spacing-scale-4)' }}>
          <p className={styles.cardMeta}>Can't find a food?</p>
          <Button styleVariant="tertiary" icon="plus" label="Create custom food" />
        </div>
      </Frame>

      <Frame id="food-details" footer={<ActionBar summary="Adds 290 kcal · 32 g protein to Dinner" action={{ label: 'Add to Dinner', onClick: noop }} />}>
        <ScreenHeader title="Add to Dinner" leading={{ kind: 'back', onClick: noop }} headingLevel={2} />
        <div className={styles.variant} style={{ paddingLeft: 'var(--brand-spacing-spacing-scale-4)' }}>
          <p className={styles.sectionHeading}>Salmon, baked</p>
          <p className={styles.cardMeta}>Atlantic salmon, dry heat · USDA FoodData Central</p>
        </div>
        <Card padding="panel" gap={8}>
          <p className={styles.cardTitle}>Portion</p>
          <div className={styles.inline} style={{ gap: 'var(--brand-spacing-spacing-scale-12)' }}>
            <PortionStepper value={1} onChange={noop} />
            <SelectPill name="Unit" label="fillet (150 g)" />
          </div>
          <p className={styles.measure}>150 g total. Grams are offered because this food has a verified weight.</p>
        </Card>
        <Card padding="panel" gap={12} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <div className={styles.variant} style={{ flex: 1 }}>
            <p className={styles.fieldLabel}>Meal</p>
            <SelectPill name="Meal" label="Dinner" />
          </div>
          <div className={styles.variant} style={{ flex: 1 }}>
            <p className={styles.fieldLabel}>Date</p>
            <SelectPill name="Date" label="Today, 16 Dec" icon="calendar" />
          </div>
        </Card>
        <Card padding="rows" gap={0}>
          <p className={styles.cardTitle}>Nutrition for 1 fillet</p>
          <NutritionValueRow nutrient="protein" name="Protein" value={v(32)} unit="g" />
          <NutritionValueRow nutrient="energy" name="Calories" value={v(290)} unit="kcal" />
          <NutritionValueRow nutrient="carbs" name="Carbs" value={v(0)} unit="g" />
          <NutritionValueRow nutrient="fat" name="Fat" value={v(18)} unit="g" />
          <div>
            <Button styleVariant="tertiary" icon="chevron-down" label="More nutrients" />
          </div>
        </Card>
        <Card padding="panel" gap={8} tone="focus">
          <p className={styles.sectionLabel} style={{ color: 'var(--text-on-focus-secondary)' }}>
            Today after adding
          </p>
          {[
            ['Protein', '86 → 118 g · target 140 g'],
            ['Calories', '1,420 → 1,710 · target 2,400 kcal'],
            ['Fat', '52 → 70 g · limit 80 g'],
          ].map(([n, t]) => (
            <div key={n} className={styles.headingRow} style={{ color: 'var(--text-on-focus)' }}>
              <strong className={styles.cardTitle} style={{ fontWeight: 'var(--brand-typography-font-weight-600)' }}>
                {n}
              </strong>
              <span className={styles.cardMeta} style={{ color: 'var(--text-on-focus)' }}>
                {t}
              </span>
            </div>
          ))}
        </Card>
      </Frame>

      <Frame id="my-menu" footer={nav('My Menu')}>
        <TabHeader title="My Menu" onProfile={noop} />
        <SegmentedControl label="My Menu section" options={[{ value: 'meals', label: 'Meals' }, { value: 'recipes', label: 'Recipes' }, { value: 'custom', label: 'Custom foods' }]} value="meals" onChange={noop} />
        <SearchField value="" onChange={noop} placeholder="Search saved meals" />
        <div className={styles.scrollRow}>
          {['All', 'Breakfast', 'Lunch', 'Dinner', 'Snacks'].map((c, i) => (
            <Chip key={c} label={c} selected={i === 0} />
          ))}
        </div>
        <div className={styles.listHeader}>
          <p className={styles.sectionLabel}>4 meals · Recently used</p>
          <Button styleVariant="tonal" icon="plus" label="Create meal" />
        </div>
        <SavedMealCard name="Chicken rice bowl" foods="Chicken breast, brown rice, garden salad" calories={part('energy', v(688))} nutrients={[part('protein', v(54))]} tags={['Lunch', 'Dinner']} onLog={noop} />
        <SavedMealCard name="Usual breakfast" foods="Rolled oats, Greek yogurt with honey" calories={part('energy', v(412))} nutrients={[part('protein', v(25))]} tags={['Breakfast']} onLog={noop} />
        <SavedMealCard name="Apple & peanut butter" foods="Apple, peanut butter" calories={part('energy', v(320))} nutrients={[part('protein', v(7))]} tags={['Snacks']} onLog={noop} />
        <SavedMealCard name="Yogurt & apple" foods="Greek yogurt with honey, apple" calories={part('energy', v(308))} nutrients={[part('protein', v(17))]} onLog={noop} />
      </Frame>

      <Frame id="create-meal" footer={<ActionBar summary="Saves to My Menu. Nothing is logged yet." action={{ label: 'Save meal', onClick: noop }} />}>
        <ScreenHeader title="Create meal" leading={{ kind: 'close', onClick: noop }} headingLevel={2} />
        <TextField label="Meal name" value="Salmon & rice dinner" onChange={noop} />
        <Card padding="form" gap={4}>
          <div className={styles.headingRow}>
            <p className={styles.cardTitle}>Foods</p>
            <p className={styles.cardMeta}>2 items</p>
          </div>
          {[
            ['Salmon, baked', 'fillet (150 g) · 32 g protein'],
            ['Brown rice, cooked', 'cup (195 g) · 5 g protein'],
          ].map(([n, d]) => (
            <div key={n} className={styles.inline} style={{ gap: 'var(--brand-spacing-spacing-scale-12)', padding: 'var(--brand-spacing-spacing-scale-8) 0' }}>
              <div className={styles.variant} style={{ flex: 1, minWidth: 0, gap: 0 }}>
                <p className={styles.cardTitle} style={{ fontWeight: 'var(--brand-typography-font-weight-600)' }}>
                  {n}
                </p>
                <p className={styles.measure}>{d}</p>
              </div>
              <PortionStepper value={1} onChange={noop} label={`portion of ${n}`} />
            </div>
          ))}
          <div>
            <Button styleVariant="tonal" icon="plus" label="Add food or recipe" />
          </div>
        </Card>
        <Card padding="panel" gap={8}>
          <div className={styles.inline}>
            <p className={styles.cardTitle}>Meal type</p>
            <p className={styles.cardMeta}>Optional</p>
          </div>
          <p className={styles.cardMeta}>Tags help you find meals. You can log any meal at any time.</p>
          <div className={styles.chips}>
            {['Breakfast', 'Lunch', 'Dinner', 'Snacks'].map((c) => (
              <Chip key={c} label={c} selected={c === 'Dinner'} />
            ))}
          </div>
        </Card>
        <Card padding="rows" gap={0}>
          <p className={styles.cardTitle}>Meal total</p>
          <NutritionValueRow nutrient="protein" name="Protein" value={v(37)} unit="g" />
          <NutritionValueRow nutrient="energy" name="Calories" value={v(508)} unit="kcal" />
          <NutritionValueRow nutrient="carbs" name="Carbs" value={v(45)} unit="g" />
          <NutritionValueRow nutrient="fat" name="Fat" value={v(20)} unit="g" />
        </Card>
      </Frame>

      <Frame id="nutrition-details" footer={nav('Home')}>
        <ScreenHeader title="Nutrition · Today" leading={{ kind: 'back', onClick: noop }} headingLevel={2} />
        <DataNote>Totals include 1 estimated portion (garden salad). Fiber, sugars and sodium are unknown for that food, so those totals are incomplete, not zero.</DataNote>
        <TodaysNutrition title="Your nutrients" calories={filled.calories} rows={filled.rows} rowsLabel="Macros" />
        <div className={styles.endAligned}>
          <Button styleVariant="tertiary" icon="notebook-pen" label="Edit tracked nutrients" />
        </div>
        <Card padding="panel" gap={8}>
          <p className={styles.sectionHeading}>Where it came from</p>
          <div className={styles.scrollRow}>
            {['Protein', 'Calories', 'Carbs', 'Fat'].map((c, i) => (
              <Chip key={c} label={c} selected={i === 0} />
            ))}
          </div>
          <p className={styles.captionLabel}>By meal · 86 g total</p>
          <div style={{ display: 'flex', height: 'var(--size-contribution-bar-height)', borderRadius: 'var(--brand-corner-radius-radius-scale-4)', overflow: 'hidden', background: 'var(--border-subtle)' }} aria-hidden="true">
            <span style={{ width: '63%', background: 'var(--progress-protein)' }} />
            <span style={{ width: '29%', background: 'var(--progress-protein)', opacity: 0.7 }} />
            <span style={{ width: '8%', background: 'var(--progress-protein)', opacity: 0.45 }} />
          </div>
          <ContributionRow name="Lunch" detail="63% · 3 foods" value="54 g" />
          <ContributionRow name="Breakfast" detail="29% · 2 foods" value="25 g" />
          <ContributionRow name="Snacks" detail="8% · 2 foods" value="7 g" />
          <ContributionRow name="Dinner" detail="Nothing logged" value="—" />
          <p className={styles.captionLabel}>By food</p>
          <ContributionRow name="Chicken breast, grilled" detail="Lunch · 150 g · 53%" value="46 g" />
          <ContributionRow name="Greek yogurt with honey" detail="Breakfast · 1 cup · 20%" value="17 g" />
          <ContributionRow name="Rolled oats" detail="Breakfast · 1 bowl · 9%" value="8 g" />
          <ContributionRow name="Peanut butter" detail="Snacks · 2 tbsp · 8%" value="7 g" />
          <ContributionRow name="Brown rice, cooked" detail="Lunch · 1 cup · 6%" value="5 g" />
          <ContributionRow name="Garden salad with olive oil" detail="Lunch · estimated · 3%" value="≈3 g" />
          <ContributionRow name="Apple" detail="Snacks · 1 large · 0%" value="0 g" />
        </Card>
        <Card padding="rows" gap={0}>
          <p className={styles.cardTitle}>More nutrients</p>
          <p className={styles.cardMeta}>Not part of your goal. Shown as recorded.</p>
          <NutritionValueRow nutrient="fiber" name="Fiber" value={atLeast(16, 1)} unit="g" size="detailed" />
          <NutritionValueRow nutrient="sugar" name="Total sugars" value={atLeast(47, 1)} unit="g" size="detailed" />
          <NutritionValueRow nutrient="addedSugar" name="Added sugars" value={unknownValue(6)} unit="g" size="detailed" completeness="Not available for 6 foods" />
          <NutritionValueRow nutrient="sodium" name="Sodium" value={atLeast(335, 1)} unit="mg" size="detailed" />
        </Card>
      </Frame>

      <Frame id="progress" footer={nav('Progress')}>
        <TabHeader title="Progress" onProfile={noop} />
        <SegmentedControl label="Range" options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} value="week" onChange={noop} />
        <RangeNavigation label="Thu 10 – Wed 16 December" onPrevious={noop} onNext={noop} nextDisabled />
        <Card padding="panel" gap={8}>
          <div className={styles.headingRow}>
            <p className={styles.cardTitle}>Logging</p>
            <p className={styles.cardMeta}>5 of 7 days have entries</p>
          </div>
          <div className={styles.daysRow}>
            {(
              [
                ['Thu', '10', 1],
                ['Fri', '11', 1],
                ['Sat', '12', 0],
                ['Sun', '13', 1],
                ['Mon', '14', 1],
                ['Tue', '15', 0],
                ['Today', '16', 1],
              ] as const
            ).map(([d, n, l]) => (
              <DayCell key={n} day={d} date={n} fullDate={`${d} ${n} December`} state={l ? 'logged' : 'not-logged'} />
            ))}
          </div>
          <p className={styles.measure}>Legend and the protein trend chart are screen parts, built in Milestone 5.</p>
        </Card>
        <Card padding="rows" gap={0}>
          <p className={styles.cardTitle}>Your other nutrients</p>
          <NutritionValueRow nutrient="energy" name="Calories" value={v(2034)} unit="kcal" size="detailed" detail="Target 2,400 kcal" completeness="avg logged" />
          <NutritionValueRow nutrient="carbs" name="Carbs" value={v(239)} unit="g" size="detailed" detail="In range (250–320 g) on 3 of 5 days" completeness="avg logged" />
          <NutritionValueRow nutrient="fat" name="Fat" value={v(68)} unit="g" size="detailed" detail="Under 80 g limit on 4 of 5 days" completeness="avg logged" />
        </Card>
        <DataNote>Averages use logged intake from the 5 days with entries. If some meals weren't logged, these averages may be lower than what you actually ate.</DataNote>
      </Frame>
    </>
  );
}
