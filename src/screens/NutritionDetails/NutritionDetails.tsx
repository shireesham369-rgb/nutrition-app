// Nutrition Details (Figma: Home / Nutrition details — protein selected). Estimated-data note, tracked
// nutrients, where a nutrient came from by meal and by food, and the complete list (V2 plan A5). "See [nutrient] by
// food" opens here with ?nutrient=, on that nutrient's section.
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import {
  Button,
  Card,
  Chip,
  ContributionRow,
  DataNote,
  EmptyState,
  NutritionValueRow,
  ScreenHeader,
  TodaysNutrition,
  type NutrientRowProps,
  type NutrientTone,
} from '../../components/index.ts';
import { valueText } from '../../components/shared/nutrientText.ts';
import { displayValue, NUTRIENT_KEYS, type NutrientAmount } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesForDate, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { dayWords } from '../../app/dates.ts';
import { amountText, byMeal, dayNutrition, mealNutrition, nutritionOf } from '../../app/entries.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { dayMealIds, mealIds, mealName } from '../../app/meals.ts';
import { NUTRIENT_GROUPS, NUTRIENT_META, SHOWN_NUTRIENTS, statusRow, visiblePriorities } from '../../app/nutrients.ts';
import { useDateParam, useQueryParam, useBack } from '../../app/params.ts';
import { useOpenSearch } from '../../app/useSession.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import shared from '../screens.module.css';
import styles from './NutritionDetails.module.css';

const MACROS: ReadonlySet<NutrientKey> = new Set(['protein', 'carbs', 'fat']);
const PLURAL: ReadonlySet<NutrientKey> = new Set(['energy', 'carbs', 'sugar', 'addedSugar']);
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const foods = (n: number) => `${n} ${n === 1 ? 'food' : 'foods'}`;

/** Whole-number share, shown only when the total is complete (a share of a lower bound would mislead). */
function share(part: NutrientAmount, total: NutrientAmount): number | undefined {
  if (total.status !== 'complete' || part.status !== 'complete' || !total.value || part.value === null) return undefined;
  return part.value / total.value;
}
const pct = (s: number | undefined) => (s === undefined ? null : `${Math.round(s * 100)}%`);

/** The data note: estimated portions and the nutrients whose totals are incomplete, never zero. */
function dataNote(entries: EntryRecord[], shown: NutrientKey[], total: Record<NutrientKey, NutrientAmount>): string | null {
  const estimated = entries.filter((e) => e.amount.estimated);
  const incomplete = shown.filter((k) => total[k].status !== 'complete');
  const parts: string[] = [];
  if (estimated.length) {
    const names = estimated.slice(0, 2).map((e) => e.snapshot.source.name.toLowerCase());
    parts.push(`Totals include ${estimated.length} estimated ${estimated.length === 1 ? 'portion' : 'portions'} (${list(names)}${estimated.length > 2 ? ' and others' : ''}).`);
  }
  if (incomplete.length) {
    const counts = new Set(incomplete.map((k) => total[k].missing));
    const missing = Math.max(...counts);
    const plural = incomplete.length > 1 || PLURAL.has(incomplete[0]);
    parts.push(
      `${list(incomplete.map((k) => NUTRIENT_META[k].name.toLowerCase())).replace(/^./, (c) => c.toUpperCase())} ${plural ? 'are' : 'is'} unknown for ${counts.size === 1 ? foods(missing) : `up to ${foods(missing)}`}, so ${incomplete.length === 1 ? 'that total is' : 'those totals are'} incomplete, not zero.`,
    );
  }
  return parts.length ? parts.join(' ') : null;
}

export function NutritionDetails() {
  const { db, goals, settings, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const back = useBack('/');
  const openSearch = useOpenSearch('today');
  const [date] = useDateParam(today);
  const [nutrientParam, setNutrient] = useQueryParam('nutrient');
  const entries = useLiveQuery(() => entriesForDate(db, date), [db, date]);
  const section = useRef<HTMLDivElement>(null);

  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const listed = SHOWN_NUTRIENTS.filter((k) => showCalories || k !== 'energy');
  const followed = priorities.length ? priorities : listed;
  // Any nutrient can be opened from Today or from the list below, whether it is followed or not.
  const opened = NUTRIENT_KEYS.find((k) => k === nutrientParam && (showCalories || k !== 'energy'));
  const choices = opened && !followed.includes(opened) ? [opened, ...followed] : followed;
  const selected = opened ?? choices[0];

  // "See protein by food", or a nutrient chosen in the list, lands on that nutrient's section.
  useEffect(() => {
    if (nutrientParam && entries.status === 'ready') section.current?.scrollIntoView({ block: 'start' });
  }, [entries.status, nutrientParam]);

  const title = `Nutrition · ${dayWords(date, today)}`;
  const header = <ScreenHeader title={title} leading={{ kind: 'back', onClick: () => back() }} />;
  // The Add button logs to the day these details are for.
  const add = date === today ? undefined : { label: `Log food for ${dayWords(date, today)}`, onClick: () => openSearch({ meal: mealIds(settings)[0], date }, `Log food for ${dayWords(date, today)}`) };
  if (entries.status !== 'ready') {
    return (
      <TabScreen tab="Today" title={title} add={add}>
        {header}
      </TabScreen>
    );
  }

  const all = entries.value;
  const day = dayNutrition(all, date).nutrition;
  const meals = byMeal(all);
  const mealValue = (m: MealSlot) => (meals(m).length && selected ? (mealNutrition(all, date, m).nutrition?.[selected].value ?? 0) : -1);
  const mealOrder = dayMealIds(settings, all).sort((a, b) => mealValue(b) - mealValue(a));
  const rows: NutrientRowProps[] = priorities.filter((k) => k !== 'energy').map((k) => statusRow(k, day, goals.targets[k]));
  const calories = priorities.includes('energy') ? statusRow('energy', day, goals.targets.energy) : undefined;
  const allMacros = rows.length > 0 && priorities.filter((k) => k !== 'energy').every((k) => MACROS.has(k));
  const note = day ? dataNote(all, [...new Set([...choices, ...listed])], day) : null;
  const meta = NUTRIENT_META[selected];
  const total = day?.[selected];

  const foodRows = all
    .map((e) => ({ e, n: nutritionOf(e)[selected] }))
    .sort((a, b) => (b.n.value ?? -1) - (a.n.value ?? -1));

  return (
    <TabScreen tab="Today" title={title} add={add}>
      {header}
      {note && <DataNote>{note}</DataNote>}
      <TodaysNutrition
        title="Your nutrients"
        emptyNote={priorities.length === 0 ? "You haven't chosen nutrients to follow. Every nutrient you logged is below." : !day ? 'Nothing recorded yet. Log food to see amounts.' : undefined}
        calories={calories}
        showCalories={showCalories}
        rows={rows}
        rowsLabel={calories && allMacros ? 'Macros' : undefined}
      />
      <div className={styles.end}>
        <Button styleVariant="tertiary" icon="notebook-pen" label={priorities.length ? 'Edit tracked nutrients' : 'Choose nutrients'} onClick={() => navigate('/profile')} />
      </div>

      <div ref={section} className={styles.anchor}>
        {!day ? (
          <EmptyState title="Where it came from" message="Nothing logged on this day yet. Contributions by meal and by food appear once food is logged." />
        ) : (
          <Card padding="panel" gap={8} aria-labelledby="where-title">
            <h2 id="where-title" className={shared.sectionHeading}>
              Where it came from
            </h2>
            <div className={styles.chips} role="group" aria-label="Nutrient">
              {choices.map((k) => (
                <Chip key={k} label={NUTRIENT_META[k].name} selected={k === selected} onClick={() => setNutrient(k)} />
              ))}
            </div>
            <h3 className={styles.groupLabel}>By meal · {valueText(displayValue(selected, total!), meta.unit)} total</h3>
            {/* Frame: meals ranked by what they gave, the same order in the bar; meals with nothing logged last. */}
            <MealShares
              tone={meta.tone}
              shares={mealOrder.map((m) => {
                const t = meals(m).length ? mealNutrition(all, date, m).nutrition![selected] : null;
                return t ? share(t, total!) : undefined;
              })}
            />
            {mealOrder.map((m) => {
              const count = meals(m).length;
              const t = count ? mealNutrition(all, date, m).nutrition![selected] : null;
              const s = t ? share(t, total!) : undefined;
              return (
                <ContributionRow
                  key={m}
                  name={mealName(settings, m)}
                  detail={count ? [pct(s), foods(count)].filter(Boolean).join(' · ') : 'Nothing logged'}
                  value={t ? valueText(displayValue(selected, t), meta.unit) : '—'}
                  tone={meta.tone}
                />
              );
            })}
            <h3 className={styles.groupLabel}>By food</h3>
            {foodRows.map(({ e, n }) => {
              const s = share(n, total!);
              const detail = [mealName(settings, e.meal), e.amount.estimated ? 'estimated' : amountText(e.amount), pct(s)].filter(Boolean).join(' · ');
              return <ContributionRow key={e.id} name={e.snapshot.source.name} detail={detail} value={valueText(displayValue(selected, n), meta.unit)} tone={meta.tone} />;
            })}
          </Card>
        )}
      </div>

      <Card padding="rows" gap={0} aria-labelledby="more-title">
        <h2 id="more-title" className={shared.cardTitle}>
          All nutrients
        </h2>
        <p className={shared.cardMeta}>Every nutrient, shown as recorded. Choose one to see where it came from.</p>
        {NUTRIENT_GROUPS.map((g) => (
          <section key={g.name} className={styles.group} aria-label={g.name}>
            <h3 className={styles.groupLabel}>{g.name}</h3>
            {g.keys.map((k) => {
              const a = day?.[k];
              return (
                <NutritionValueRow
                  key={k}
                  nutrient={k}
                  name={NUTRIENT_META[k].name}
                  value={a ? displayValue(k, a) : null}
                  unit={NUTRIENT_META[k].unit}
                  size="detailed"
                  showCalories={showCalories}
                  completeness={k === 'addedSugar' && a && a.missing > 0 ? `Not available for ${foods(a.missing)}` : undefined}
                  onSelect={() => setNutrient(k)}
                />
              );
            })}
          </section>
        ))}
      </Card>
    </TabScreen>
  );
}

/** The By meal share bar from the frame: one segment per meal, in meal order. Decorative; the rows carry the values. */
function MealShares({ shares, tone }: { shares: (number | undefined)[]; tone: NutrientTone }) {
  if (shares.every((s) => s === undefined)) return null;
  return (
    <div className={`${styles.shares} ${styles[`tone-${tone}`]}`} aria-hidden="true">
      {shares
        .filter((s): s is number => !!s)
        .map((s, i) => (
          <span key={i} className={styles[`share${Math.min(i, 3)}`]} style={{ flexGrow: s }} />
        ))}
    </div>
  );
}
