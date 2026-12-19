import { useState } from 'react';
import {
  ActionBar,
  BottomNavTabs,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfirmSheet,
  ContributionRow,
  DataNote,
  DayCell,
  EmptyState,
  FocusCard,
  FoodLogSummary,
  FoodRow,
  HomeHeader,
  IconButton,
  MealCardHeader,
  MealCount,
  NutrientRow,
  NutritionValueRow,
  PortionStepper,
  RangeNavigation,
  SavedMealCard,
  ScreenHeader,
  SearchField,
  SegmentedControl,
  SelectPill,
  TabHeader,
  TabItem,
  Tag,
  TextField,
  ToastRegion,
  TodaysNutrition,
  type ButtonStyle,
  type ToastMessage,
} from '../components/index.ts';
import { atLeast, noop, part, unknownValue, v } from './sample.ts';
import { Specimen, Variant } from './Specimen.tsx';
import styles from './showcase.module.css';

const STYLES: ButtonStyle[] = ['primary', 'outline', 'tonal', 'tertiary'];

export function Gallery({ showCalories }: { showCalories: boolean }) {
  const [segment, setSegment] = useState<'recent' | 'menu'>('recent');
  const [segment3, setSegment3] = useState<'meals' | 'recipes' | 'custom'>('meals');
  const [chips, setChips] = useState<Record<string, boolean>>({ All: true });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('Salmon & rice dinner');
  const [grams, setGrams] = useState('');
  const [portion, setPortion] = useState(1);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [selectedDay, setSelectedDay] = useState('14');
  const addToast = (t: Omit<ToastMessage, 'id'>) => setToasts((all) => [...all, { ...t, id: String(Date.now()) }]);

  return (
    <>
      <Specimen id="button" name="Button" figma="Button · Style=Primary, Outline, Tonal, Tertiary" note="Hover (pointer devices only), press, and Tab to see the focus ring. Disabled and busy are shown below.">
        {STYLES.map((s) => (
          <Variant key={s} label={`Style=${s[0].toUpperCase() + s.slice(1)}`}>
            <div className={styles.row} data-state-row={s}>
              <Button styleVariant={s} label="Button" icon={s === 'tonal' || s === 'tertiary' ? 'plus' : undefined} data-state="default" />
              <Button styleVariant={s} label="Disabled" icon={s === 'tonal' || s === 'tertiary' ? 'plus' : undefined} disabled data-state="disabled" />
              <Button styleVariant={s} label="Adding" busy data-state="busy" />
            </div>
          </Variant>
        ))}
      </Specimen>

      <Specimen id="icon-button" name="IconButton" figma="Icon Button (fills from the screens' instances)">
        <div className={styles.row}>
          <IconButton icon="plus" label="Add (brand-muted)" />
          <IconButton icon="chevron-left" label="Back (card)" surface="card" />
          <IconButton icon="chevron-left" label="Previous day (card, emphasis)" surface="card" tone="emphasis" />
          <IconButton icon="user" label="Profile (accent-muted)" surface="accent-muted" />
          <IconButton icon="chevron-right" label="Next day (disabled)" surface="card" tone="emphasis" disabled />
        </div>
      </Specimen>

      <Specimen id="food-row" name="FoodRow" figma="Food Row" surface="card" note="Values are the person's top two chosen nutrients (any nutrient, any unit). Long names wrap to two lines then truncate; the full name stays in the page for screen readers and as a tooltip.">
        <FoodRow name="Rolled oats" amount="1 bowl (60 g)" values={[part('protein', v(8)), part('energy', v(228))]} showCalories={showCalories} onSelect={noop} />
        <FoodRow name="Salmon, baked" amount="Last: 1 fillet (150 g)" values={[part('protein', v(32)), part('energy', v(290))]} showCalories={showCalories} quickAdd={{ label: 'Quick add Salmon, baked', onClick: noop }} onSelect={noop} />
        <FoodRow name="Garden salad with olive oil" amount="1 bowl" estimated values={[part('protein', v(3, true)), part('energy', v(241, true))]} showCalories={showCalories} onSelect={noop} />
        <FoodRow name="Chicken, broilers or fryers, breast, meat only, cooked, roasted, with skin removed after cooking" amount="150 g" note="Already logged today" values={[part('fiber', v(0, false, 1)), part('sodium', v(111))]} showCalories={showCalories} quickAdd={{ label: 'Add again Chicken breast', onClick: noop }} onSelect={noop} />
        <FoodRow name="Homemade granola (recipe)" amount="1 serving" values={[part('fiber', atLeast(4, 1)), part('addedSugar', unknownValue(3))]} showCalories={showCalories} />
        <FoodRow name="Black coffee" amount="1 cup (240 g)" values={[]} />
      </Specimen>

      <Specimen id="meal-card-header" name="MealCardHeader" figma="Meal Card Header" surface="card">
        <MealCardHeader title="Breakfast" summary={['2 foods', part('protein', v(25)), part('energy', v(412))]} showCalories={showCalories} add={{ label: 'Add food to Breakfast', onClick: noop }} />
        <MealCardHeader title="Lunch" summary={['3 foods', part('protein', atLeast(51, 1)), part('energy', v(688, true))]} showCalories={showCalories} add={{ label: 'Add food to Lunch', onClick: noop }} />
        <MealCardHeader title="Dinner" summary="Nothing logged yet" add={{ label: 'Add food to Dinner', onClick: noop }} />
      </Specimen>

      <Specimen id="tab-item" name="TabItem and BottomNavTabs" figma="Tab Item · Active=True/False; Bottom Nav · Tabs">
        <div className={styles.row}>
          <TabItem label="Home" icon="house" href="#tab" active onClick={(e) => e.preventDefault()} />
          <TabItem label="My Menu" icon="notebook" href="#tab" onClick={(e) => e.preventDefault()} />
        </div>
        <BottomNavTabs active="Home" onNavigate={noop} />
      </Specimen>

      <Specimen id="meal-count" name="MealCount and Tag" figma="Meal Count; Tag">
        <div className={styles.row}>
          <MealCount meal="Breakfast" count={2} />
          <Tag label="Breakfast" />
          <Tag label="Dinner" />
        </div>
      </Specimen>

      <Specimen id="focus-card" name="FocusCard" figma="Focus Card · Show action true/false">
        <FocusCard eyebrow="Your focus · Build muscle" observation="Lunch has been your biggest source of protein so far." support="You've reached 61% of your daily protein target." action={{ label: 'See protein by food', onClick: noop }} />
        <FocusCard eyebrow="Your focus · Build muscle" observation="Log your first meal to see where your protein comes from." support="Your daily protein target is 140 g." />
      </Specimen>

      <Specimen id="food-log-summary" name="FoodLogSummary" figma="Food Log Summary · State=Logged, Empty">
        <FoodLogSummary state="logged" title="7 foods logged" meals={[{ meal: 'Breakfast', count: 2 }, { meal: 'Lunch', count: 3 }, { meal: 'Snacks', count: 2 }]} onLogFood={noop} />
        <FoodLogSummary state="empty" onLogFood={noop} />
      </Specimen>

      <Specimen id="nutrient-row" name="NutrientRow" figma="Nutrient Row · Goal=Target, Range, Limit × Data=Complete, Incomplete" surface="card" note="Incomplete uses a hollow marker and reads “at least” with the missing-data count. Unknown draws no bar and never 0. A partial sum whose known part is 0 reads “Incomplete data” with the missing-food count; the 0 lower bound is kept internally.">
        <Variant label="Goal=Target, Data=Complete">
          <NutrientRow name="Calories" goalText="Target 2,400 kcal" goal={{ type: 'target', value: 2400 }} value={v(1420)} unit="kcal" tone="calories" />
        </Variant>
        <Variant label="Goal=Target, Data=Incomplete">
          <NutrientRow name="Protein" goalText="Target 140 g" goal={{ type: 'target', value: 140 }} value={atLeast(86, 2)} unit="g" tone="protein" />
        </Variant>
        <Variant label="Goal=Range, Data=Complete">
          <NutrientRow name="Carbs" goalText="Range 250–320 g" goal={{ type: 'range', min: 250, max: 320 }} value={v(152)} unit="g" tone="carbs" />
        </Variant>
        <Variant label="Goal=Range, Data=Incomplete">
          <NutrientRow name="Carbs" goalText="Range 250–320 g" goal={{ type: 'range', min: 250, max: 320 }} value={atLeast(152, 1)} unit="g" tone="carbs" />
        </Variant>
        <Variant label="Goal=Limit, Data=Complete">
          <NutrientRow name="Fat" goalText="Limit 80 g" goal={{ type: 'limit', value: 80 }} value={v(52)} unit="g" tone="fat" />
        </Variant>
        <Variant label="Goal=Limit, Data=Incomplete">
          <NutrientRow name="Sodium" goalText="Limit 2,300 mg" goal={{ type: 'limit', value: 2300 }} value={atLeast(1840, 3)} unit="mg" tone="default" />
        </Variant>
        <Variant label="Unknown (every item missing data)">
          <NutrientRow name="Added sugars" goalText="Limit 25 g" goal={{ type: 'limit', value: 25 }} value={unknownValue(6)} unit="g" />
        </Variant>
        <Variant label="Partial with a known part of 0">
          <NutrientRow name="Fiber" goalText="Target 30 g" goal={{ type: 'target', value: 30 }} value={atLeast(0, 2)} unit="g" />
        </Variant>
        <Variant label="Estimated (complete)">
          <NutrientRow name="Protein" goalText="Target 140 g" goal={{ type: 'target', value: 140 }} value={v(118, true)} unit="g" tone="protein" />
        </Variant>
        <Variant label="No target set">
          <NutrientRow name="Fiber" value={v(16)} unit="g" />
        </Variant>
        <Variant label="No entries (nothing logged)">
          <NutrientRow name="Calories" goalText="Target 2,400 kcal" goal={{ type: 'target', value: 2400 }} value={null} unit="kcal" />
        </Variant>
      </Specimen>

      <Specimen id="todays-nutrition" name="TodaysNutrition" figma="Today's Nutrition · Show calories, Show empty note" note="Use the calorie switch at the top to hide calories everywhere.">
        <TodaysNutrition
          details={{ onClick: noop }}
          showCalories={showCalories}
          calories={{ name: 'Calories', goalText: 'Target 2,400 kcal', goal: { type: 'target', value: 2400 }, value: v(1420), unit: 'kcal', tone: 'calories' }}
          rowsLabel="Macros"
          rows={[
            { name: 'Protein', goalText: 'Target 140 g', goal: { type: 'target', value: 140 }, value: v(86), unit: 'g', tone: 'protein' },
            { name: 'Carbs', goalText: 'Range 250–320 g', goal: { type: 'range', min: 250, max: 320 }, value: v(152), unit: 'g', tone: 'carbs' },
            { name: 'Fat', goalText: 'Limit 80 g', goal: { type: 'limit', value: 80 }, value: v(52), unit: 'g', tone: 'fat' },
          ]}
        />
      </Specimen>

      <Specimen id="home-header" name="HomeHeader" figma="Home Header (next day disabled on today)">
        <HomeHeader dateLabel="Wed, 16 December" title="Today" onPreviousDay={noop} onNextDay={noop} nextDisabled onProfile={noop} />
        <HomeHeader dateLabel="Mon, 14 December" title="Log" onPreviousDay={noop} onNextDay={noop} onProfile={noop} />
      </Specimen>

      <Specimen id="search-field" name="SearchField" figma="Search Field" note="Type to see the clear (x) button. The outline is the decision 4 contrasting border.">
        <SearchField value={search} onChange={setSearch} placeholder="Search foods, meals and recipes" />
        <SearchField value="salmon" onChange={noop} placeholder="Search foods" />
      </Specimen>

      <Specimen id="segment" name="SegmentedControl (Segment)" figma="Segment · Selected=True/False, in its Segmented control" note="A radio group: Tab to it, then use the arrow keys. The selected segment has the accessible border/brand outline (approved in the PR 5 review).">
        <SegmentedControl label="Show" options={[{ value: 'recent', label: 'Recent' }, { value: 'menu', label: 'My Menu' }]} value={segment} onChange={setSegment} />
        <SegmentedControl label="My Menu section" options={[{ value: 'meals', label: 'Meals' }, { value: 'recipes', label: 'Recipes' }, { value: 'custom', label: 'Custom foods' }]} value={segment3} onChange={setSegment3} />
      </Specimen>

      <Specimen id="chip" name="Chip" figma="Chip · Selected=True/False" note="Toggle buttons: selected shows a check mark as well as the fill.">
        <div className={styles.chips}>
          {['All', 'Breakfast', 'Lunch', 'Dinner', 'Snacks'].map((c) => (
            <Chip key={c} label={c} selected={!!chips[c]} onClick={() => setChips((s) => ({ ...s, [c]: !s[c] }))} />
          ))}
          <Chip label="Disabled" disabled />
        </div>
      </Specimen>

      <Specimen id="select-pill" name="SelectPill" figma="Select Pill · Show icon true/false">
        <div className={styles.row}>
          <SelectPill name="Meal" label="Dinner" />
          <SelectPill name="Date" label="Today, 16 Dec" icon="calendar" />
          <SelectPill name="Date" label="Open" icon="calendar" open />
          <SelectPill name="Unit" label="fillet (150 g)" disabled />
        </div>
      </Specimen>

      <Specimen id="text-field" name="TextField" figma="Text Field" note="Error shows an icon, words and a thicker outline (not colour alone), and is announced.">
        <TextField label="Meal name" value={name} onChange={setName} />
        <TextField label="Grams" value={grams} onChange={setGrams} inputMode="decimal" suffix="g" hint="Leave blank if unknown. Blank is never 0." />
        <TextField label="Serving amount" value="0" onChange={noop} error="Enter an amount above 0." />
        <TextField label="Source" value="USDA FoodData Central" onChange={noop} disabled />
      </Specimen>

      <Specimen id="portion-stepper" name="PortionStepper" figma="Portion Stepper" note="Minus is disabled at the minimum. The value can be typed.">
        <PortionStepper value={portion} onChange={setPortion} />
        <PortionStepper value={0.25} onChange={noop} />
      </Specimen>

      <Specimen id="screen-header" name="ScreenHeader" figma="Screen Header (back or close)">
        <ScreenHeader title="Add to Dinner" leading={{ kind: 'back', onClick: noop }} headingLevel={2} />
        <ScreenHeader title="Log food" leading={{ kind: 'close', onClick: noop }} headingLevel={2} />
      </Specimen>

      <Specimen id="saved-meal-card" name="SavedMealCard" figma="Saved Meal Card · Show tags, Show tag 2" note="Calories show on their own when calorie visibility is on, plus up to two of the person's priority nutrients. Protein is not built in. Values wrap between values on narrow screens. Toggle calories at the top.">
        <Variant label="Calories and one priority, protein (Figma sample)">
          <SavedMealCard name="Usual breakfast" foods="Rolled oats, Greek yogurt with honey" calories={part('energy', v(412))} nutrients={[part('protein', v(25))]} showCalories={showCalories} tags={['Breakfast']} onLog={noop} onOpen={noop} />
        </Variant>
        <Variant label="Calories and two priorities: fiber and sodium">
          <SavedMealCard name="Chicken rice bowl" foods="Chicken breast, brown rice, garden salad" calories={part('energy', v(688))} nutrients={[part('fiber', v(6.5, false, 1)), part('sodium', v(410))]} showCalories={showCalories} tags={['Lunch', 'Dinner']} onLog={noop} />
        </Variant>
        <Variant label="Three priorities chosen: only the first two show">
          <SavedMealCard name="Apple & peanut butter" foods="Apple, peanut butter" calories={part('energy', v(320))} nutrients={[part('protein', v(7)), part('carbs', v(38)), part('fat', v(16))]} showCalories={showCalories} tags={['Snacks']} onLog={noop} />
        </Variant>
        <Variant label="No priorities chosen: calories only (no values line when calories are hidden)">
          <SavedMealCard name="Toast & jam" foods="Wholemeal toast, strawberry jam" calories={part('energy', v(265))} nutrients={[]} showCalories={showCalories} onLog={noop} />
        </Variant>
        <Variant label="Unknown, incomplete and estimated">
          <SavedMealCard name="Homemade lentil soup" foods="Lentil soup (recipe)" calories={part('energy', atLeast(310, 1))} nutrients={[part('addedSugar', unknownValue(4)), part('fiber', atLeast(9, 1))]} showCalories={showCalories} onLog={noop} />
          <SavedMealCard name="Plain tea with lemon" foods="Black tea, lemon wedge" calories={part('energy', v(4))} nutrients={[part('addedSugar', atLeast(0, 1))]} showCalories={showCalories} onLog={noop} />
          <SavedMealCard name="Restaurant salad" foods="Garden salad with olive oil" calories={part('energy', v(241, true))} nutrients={[part('protein', v(3, true)), part('fiber', v(4, true))]} showCalories={showCalories} onLog={noop} />
        </Variant>
      </Specimen>

      <Specimen id="contribution-row" name="ContributionRow" figma="Contribution Row · Show bar" surface="card">
        <ContributionRow name="Lunch" detail="63% · 3 foods" value="54 g" share={0.63} />
        <ContributionRow name="Chicken breast, grilled" detail="Lunch · 150 g · 53%" value="46 g" share={0.53} />
        <ContributionRow name="Garden salad with olive oil" detail="Lunch · estimated · 3%" value="≈3 g" share={0.03} />
        <ContributionRow name="Dinner" detail="Nothing logged" value="—" />
      </Specimen>

      <Specimen id="day-cell" name="DayCell" figma="Day Cell · State=Logged, Not logged" note="Today, selected and future have no Figma design; they use existing tokens only. Logged carries a check badge (decision 4).">
        <div className={styles.daysRow}>
          <DayCell day="Thu" date="10" fullDate="Thursday 10 December" state="logged" />
          <DayCell day="Sat" date="12" fullDate="Saturday 12 December" state="not-logged" />
          <DayCell day="Today" date="16" fullDate="Wednesday 16 December, today" state="logged" />
          <DayCell day="Thu" date="17" fullDate="Thursday 17 December" state="not-logged" future onSelect={noop} />
        </div>
        <Variant label="Selectable (month view, date picker)">
          <div className={styles.daysRow}>
            {[
              ['Mon', '14', 'logged'],
              ['Tue', '15', 'not-logged'],
              ['Wed', '16', 'logged'],
            ].map(([d, n, s]) => (
              <DayCell key={n} day={d} date={n} fullDate={`${d} ${n} December`} state={s as 'logged'} selected={selectedDay === n} onSelect={() => setSelectedDay(n)} />
            ))}
          </div>
        </Variant>
      </Specimen>

      <Specimen id="action-bar" name="ActionBar" figma="Action Bar · Show summary">
        <ActionBar summary="Adds 290 kcal · 32 g protein to Dinner" action={{ label: 'Add to Dinner', onClick: noop }} />
        <ActionBar summary="Adding…" action={{ label: 'Add to Dinner', onClick: noop, busy: true }} />
        <ActionBar action={{ label: 'Save meal', onClick: noop, disabled: true }} />
      </Specimen>

      <Specimen id="card" name="Card" figma="Frames: Meal · Breakfast, Portion, Nutrition and similar">
        <Card padding="panel">
          <p className={styles.cardTitle}>Portion</p>
          <p className={styles.textBlock}>Card padding “panel”: 16 20 16 20.</p>
        </Card>
        <Card tone="focus" padding="panel">
          <p className={styles.textBlock}>Card tone “focus”, as in “Today after adding”.</p>
        </Card>
      </Specimen>

      <Specimen id="nutrition-value-row" name="NutritionValueRow" figma="Frames: Row · Protein (compact) and More nutrients rows (detailed)" surface="card">
        <NutritionValueRow nutrient="protein" name="Protein" value={v(32)} unit="g" />
        <NutritionValueRow nutrient="energy" name="Calories" value={v(290)} unit="kcal" showCalories={showCalories} />
        <NutritionValueRow nutrient="carbs" name="Carbs" value={v(0)} unit="g" />
        <NutritionValueRow nutrient="fiber" name="Fiber" value={atLeast(16, 1)} unit="g" size="detailed" />
        <NutritionValueRow nutrient="sodium" name="Sodium" value={atLeast(0, 2)} unit="mg" size="detailed" />
        <NutritionValueRow nutrient="addedSugar" name="Added sugars" value={unknownValue(6)} unit="g" size="detailed" completeness="Not available for 6 foods" />
        <NutritionValueRow nutrient="protein" name="Protein" value={v(3, true)} unit="g" size="detailed" completeness="Estimated portion" />
      </Specimen>

      <Specimen id="data-note" name="DataNote" figma="Frame: Data note (accent); status tones from decision 3">
        <DataNote>Totals include 1 estimated portion (garden salad). Fiber, sugars and sodium are unknown for that food, so those totals are incomplete, not zero.</DataNote>
        <DataNote tone="info">Data stays on this device. Your browser may limit how much it can store.</DataNote>
        <DataNote tone="success">Ready offline.</DataNote>
        <DataNote tone="warning">Storage is almost full. Export a backup.</DataNote>
        <DataNote tone="error">Couldn't save. Nothing was changed.</DataNote>
      </Specimen>

      <Specimen id="tab-header" name="TabHeader and RangeNavigation" figma="Frames: Tab Header; Range navigation">
        <TabHeader title="Progress" onProfile={noop} />
        <RangeNavigation label="Thu 10 – Wed 16 December" onPrevious={noop} onNext={noop} nextDisabled />
      </Specimen>

      <Specimen id="bottom-sheet" name="BottomSheet and ConfirmSheet" note="Opens over a 40% Base Black scrim. Focus stays inside; Escape, Close or a tap on the scrim closes it, and focus returns to the button. Long content scrolls.">
        <div className={styles.row}>
          <Button styleVariant="tonal" label="Open bottom sheet" onClick={() => setSheet(true)} data-testid="open-sheet" />
          <Button styleVariant="tertiary" label="Open confirmation" onClick={() => setConfirm(true)} />
        </div>
        <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Review Usual breakfast" footer={<ActionBar summary={showCalories ? 'Adds 412 kcal · 25 g protein to Breakfast' : 'Adds 25 g protein to Breakfast'} action={{ label: 'Add to Breakfast', onClick: () => setSheet(false) }} />}>
          <Card padding="list" gap={0}>
            {['Rolled oats', 'Greek yogurt with honey', 'Blueberries', 'Almonds', 'Banana', 'Honey', 'Milk, 2%', 'Chia seeds'].map((f) => (
              <FoodRow key={f} name={f} amount="1 serving" values={[part('protein', v(4)), part('energy', v(120))]} showCalories={showCalories} />
            ))}
          </Card>
          <TextField label="Note (example field)" value="" onChange={noop} />
        </BottomSheet>
        <ConfirmSheet open={confirm} title="Delete all data?" confirmLabel="Delete all data" onConfirm={() => setConfirm(false)} onCancel={() => setConfirm(false)}>
          <p>Every entry, saved meal, recipe and goal on this device will be removed. This cannot be undone.</p>
        </ConfirmSheet>
      </Specimen>

      <Specimen id="toast" name="Toast" note="Confirmations are announced politely and stay 10 seconds, paused while hovered or focused; errors are announced at once and stay until dismissed.">
        <div className={styles.row}>
          <Button styleVariant="tonal" label="Show Undo toast" onClick={() => addToast({ message: 'Added Salmon, baked · 1 fillet (150 g)', action: { label: 'Undo', onClick: noop } })} />
          <Button styleVariant="tertiary" label="Show error toast" onClick={() => addToast({ message: "Couldn't save. Nothing was changed.", tone: 'error' })} />
        </div>
        <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((all) => all.filter((t) => t.id !== id))} />
      </Specimen>

      <Specimen id="empty-state" name="EmptyState" note="Spec texts. Never a dead end.">
        <EmptyState message="Foods you often eat together. Log them in one tap." actions={[{ label: 'Create meal', icon: 'plus', onClick: noop }]} />
        <EmptyState title="No match for “quinoa salad”" message="Create it once and reuse it." actions={[{ label: 'Create custom food', icon: 'plus', onClick: noop }, { label: 'Create recipe', icon: 'plus', onClick: noop }]} />
      </Specimen>
    </>
  );
}
