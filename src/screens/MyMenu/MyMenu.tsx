// My Menu (Figma: My Menu / Saved meals library). Meals, Recipes and Custom foods, search, tag filters
// that only filter the list, saved meal cards with +, and Archived. My Menu is optional.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card, Chip, EmptyState, FoodRow, SavedMealCard, SearchField, SegmentedControl, TabHeader } from '../../components/index.ts';
import { listMenuItems, MEAL_SLOTS, setMenuItemStatus, type Catalog, type MealSlot, type MenuItemRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { initialOf } from '../../app/entries.ts';
import { catalogOf, useFoodData } from '../../app/FoodData.tsx';
import { TabScreen } from '../../app/Layout.tsx';
import { mealName } from '../../app/meals.ts';
import { query, useQueryParam } from '../../app/params.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { SavedMealReviewSheet } from '../sheets/SavedMealReviewSheet.tsx';
import { mealSummary } from './menuSummary.ts';
import shared from '../screens.module.css';
import styles from './MyMenu.module.css';

type Section = 'meals' | 'recipes' | 'custom';
const KIND: Record<Section, MenuItemRecord['kind']> = { meals: 'meal', recipes: 'recipe', custom: 'custom-food' };
export const EMPTY: Record<Section, string> = {
  meals: 'Foods you often eat together. Log them in one tap.',
  recipes: 'Dishes you make from ingredients, logged per serving.',
  custom: 'Foods not in the database, entered from a label or package.',
};
const NOUN: Record<Section, [string, string]> = { meals: ['meal', 'meals'], recipes: ['recipe', 'recipes'], custom: ['custom food', 'custom foods'] };
const CREATE: Record<Section, [string, string]> = { meals: ['Create meal', '/menu/meals/new'], recipes: ['Create recipe', '/menu/recipes/new'], custom: ['Create custom food', '/menu/custom/new'] };
export const EDIT: Record<MenuItemRecord['kind'], string> = { meal: '/menu/meals/', recipe: '/menu/recipes/', 'custom-food': '/menu/custom/' };

const isSection = (v: string | null): v is Section => v === 'meals' || v === 'recipes' || v === 'custom';

export function MyMenu() {
  const { db, settings } = useAppData();
  const navigate = useNavigate();
  const [tabRaw, setTab] = useQueryParam('tab');
  const tab: Section = isSection(tabRaw) ? tabRaw : 'meals';
  const [text, setText] = useState('');
  const [tag, setTag] = useState<MealSlot | null>(null);
  const [review, setReview] = useState<MenuItemRecord | null>(null);
  const items = useLiveQuery(() => listMenuItems(db, KIND[tab]), [db, tab]);
  const food = useFoodData();
  const allMenu = useLiveQuery(() => Promise.all([listMenuItems(db, 'recipe'), listMenuItems(db, 'custom-food'), listMenuItems(db, 'recipe', 'archived'), listMenuItems(db, 'custom-food', 'archived')]).then((x) => x.flat()), [db]);
  const catalog = useMemo<Catalog | null>(() => (food.status === 'ready' && allMenu.status === 'ready' ? catalogOf(food.data, allMenu.value) : null), [food.status, allMenu]);

  const q = text.trim().toLowerCase();
  const list = (items.status === 'ready' ? items.value : [])
    .filter((m) => !q || m.name.toLowerCase().includes(q))
    .filter((m) => !tag || (m.kind === 'meal' && m.data.tags.includes(tag)))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const [one, many] = NOUN[tab];
  const [createLabel, createPath] = CREATE[tab];
  const total = items.status === 'ready' ? items.value.length : 0;

  return (
    <TabScreen tab="My Menu" title="My Menu">
      <TabHeader title="My Menu" onProfile={() => navigate('/profile')} />
      <SegmentedControl
        label="My Menu section"
        options={[
          { value: 'meals', label: 'Meals' },
          { value: 'recipes', label: 'Recipes' },
          { value: 'custom', label: 'Custom foods' },
        ]}
        value={tab}
        onChange={(v) => {
          setTab(v === 'meals' ? null : v);
          setTag(null);
        }}
      />
      <SearchField value={text} onChange={setText} placeholder={`Search ${tab === 'meals' ? 'saved meals' : many}`} />
      {tab === 'meals' && total > 0 && (
        <div className={styles.filters} role="group" aria-label="Filter by meal type">
          <Chip label="All" selected={tag === null} onClick={() => setTag(null)} />
          {MEAL_SLOTS.map((t) => (
            <Chip key={t} label={mealName(settings, t)} selected={tag === t} onClick={() => setTag(tag === t ? null : t)} />
          ))}
        </div>
      )}
      <div className={styles.listHeader}>
        <h2 className={styles.listLabel}>
          {list.length} {list.length === 1 ? one : many} · Recently updated
        </h2>
        <Button styleVariant="tonal" icon="plus" label={createLabel} onClick={() => navigate(createPath)} />
      </div>
      {items.status === 'ready' && total === 0 && <EmptyState message={EMPTY[tab]} />}
      {items.status === 'ready' && total > 0 && list.length === 0 && (
        <EmptyState message={q ? `No ${many} match “${text.trim()}”.` : `No ${many} have this tag.`} actions={[{ label: 'Show all', onClick: () => (setText(''), setTag(null)) }]} />
      )}
      {tab === 'meals'
        ? list.map((m) => <MealCard key={m.id} meal={m} catalog={catalog} onLog={() => setReview(m)} onOpen={() => navigate(`${EDIT.meal}${encodeURIComponent(m.id)}`)} />)
        : list.length > 0 && (
            <Card padding="list" gap={0}>
              {list.map((m) => (
                <FoodRow
                  key={m.id}
                  name={m.name}
                  initial={initialOf(m.name)}
                  amount={m.kind === 'recipe' ? `${m.data.servings} ${m.data.servings === 1 ? 'serving' : 'servings'} · Estimated` : m.kind === 'custom-food' ? m.data.serving.label : ''}
                  onSelect={() => navigate(`${EDIT[m.kind]}${encodeURIComponent(m.id)}`)}
                  quickAdd={{ label: `Log ${m.name}`, onClick: () => navigate(`/log-food/food/${encodeURIComponent(m.id)}${query({ from: 'menu' })}`) }}
                />
              ))}
            </Card>
          )}
      <div>
        <Button styleVariant="tertiary" label="Archived items" onClick={() => navigate(`/menu/archived${query({ tab: tab === 'meals' ? null : tab })}`)} />
      </div>
      {catalog && <SavedMealReviewSheet meal={review} catalog={catalog} onClose={() => setReview(null)} />}
    </TabScreen>
  );
}

function MealCard({ meal, catalog, onLog, onOpen }: { meal: MenuItemRecord; catalog: Catalog | null; onLog: () => void; onOpen: () => void }) {
  const { goals, settings, showCalories } = useAppData();
  if (!catalog) {
    return <SavedMealCard name={meal.name} foods={meal.kind === 'meal' ? `${meal.data.items.length} foods` : ''} showCalories={showCalories} onLog={onLog} onOpen={onOpen} />;
  }
  const s = mealSummary(meal, catalog, goals.nutrients, settings);
  return <SavedMealCard name={meal.name} foods={s.foods} calories={s.calories} nutrients={s.nutrients} showCalories={showCalories} tags={s.tags} onLog={onLog} onOpen={onOpen} />;
}

/** Archived meals, recipes and custom foods, with Restore. Their history is kept. */
export function Archived() {
  const { db, writeContext } = useAppData();
  const navigate = useNavigate();
  const [tabRaw, setTab] = useQueryParam('tab');
  const tab: Section = isSection(tabRaw) ? tabRaw : 'meals';
  const items = useLiveQuery(() => listMenuItems(db, KIND[tab], 'archived'), [db, tab]);
  const [error, setError] = useState<string | null>(null);
  const [, many] = NOUN[tab];
  return (
    <TabScreen tab="My Menu" title="Archived">
      <TabHeader title="Archived" onProfile={() => navigate('/profile')} />
      <SegmentedControl
        label="Archived section"
        options={[
          { value: 'meals', label: 'Meals' },
          { value: 'recipes', label: 'Recipes' },
          { value: 'custom', label: 'Custom foods' },
        ]}
        value={tab}
        onChange={(v) => setTab(v === 'meals' ? null : v)}
      />
      <p className={shared.cardMeta}>Archived items are hidden from search and My Menu. Past entries keep their values.</p>
      {error && <p className={styles.error}>{error}</p>}
      {items.status === 'ready' && items.value.length === 0 && <EmptyState message={`No archived ${many}.`} />}
      {items.status === 'ready' && items.value.length > 0 && (
        <Card padding="list" gap={0}>
          {items.value.map((m) => (
            <div key={m.id} className={shared.headingRow}>
              <FoodRow name={m.name} initial={initialOf(m.name)} amount="Archived" />
              <Button
                styleVariant="tertiary"
                label="Restore"
                aria-label={`Restore ${m.name}`}
                onClick={() => void setMenuItemStatus(db, writeContext(), m.id, m.version, 'active').catch((e: Error) => setError(e.message))}
              />
            </div>
          ))}
        </Card>
      )}
      <div>
        <Button styleVariant="tertiary" icon="chevron-left" label="Back to My Menu" onClick={() => navigate(`/menu${query({ tab: tab === 'meals' ? null : tab })}`)} />
      </div>
    </TabScreen>
  );
}
