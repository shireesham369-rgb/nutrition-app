// Food picker for the meal and recipe editors: search foods (and recipes, for meals) or pick a recent
// food. Picking adds it to the editor; nothing is logged.
import { useMemo, useState } from 'react';
import { BottomSheet, Card, FoodRow, SearchField } from '../../components/index.ts';
import { recentFoods, resolveFoodKey, type Catalog, type MenuItemRecord } from '../../storage/index.ts';
import { searchFoods } from '../../search/searchIndex.ts';
import { useAppData } from '../../app/AppData.tsx';
import { initialOf } from '../../app/entries.ts';
import type { FoodData } from '../../app/FoodData.tsx';
import { SectionLabel } from '../../app/Layout.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import shared from '../screens.module.css';

export function FoodPickerSheet({
  open,
  data,
  catalog,
  menu,
  allowRecipes,
  onPick,
  onClose,
}: {
  open: boolean;
  data: FoodData;
  catalog: Catalog;
  menu: readonly MenuItemRecord[];
  /** Saved meals may hold recipes; recipes hold only database and custom foods (nested recipes are out of V1). */
  allowRecipes: boolean;
  onPick: (ref: string) => void;
  onClose: () => void;
}) {
  const { db, today } = useAppData();
  const [text, setText] = useState('');
  const q = text.trim().toLowerCase();
  const recent = useLiveQuery(() => recentFoods(db, today).then((r) => r.map((x) => x.foodKey)), [db, today]);
  const allowed = (ref: string) => {
    if (ref.startsWith('recipe:')) return allowRecipes;
    const m = catalog.menu.get(ref);
    if (m) return m.kind === 'custom-food' || (allowRecipes && m.kind === 'recipe');
    return true;
  };
  const refs = useMemo(() => {
    if (!q) return (recent.status === 'ready' ? recent.value : []).filter(allowed).slice(0, 15);
    const own = menu.filter((m) => m.kind !== 'meal' && m.name.toLowerCase().includes(q)).map((m) => m.id);
    return [...own, ...searchFoods(data.index, q).map((r) => r.id)].filter(allowed).slice(0, 30);
    // allowed depends only on catalog and allowRecipes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, recent, menu, data, catalog, allowRecipes]);
  const rows = refs.flatMap((ref) => {
    const r = resolveFoodKey(ref, catalog);
    return r.ok ? [{ ref, name: r.item.name, kind: r.item.kind }] : [];
  });
  const kind = (k: string) => (k === 'recipe' ? 'Recipe' : k === 'custom-food' ? 'Your custom food' : 'Food database');

  return (
    <BottomSheet open={open} onClose={onClose} title={allowRecipes ? 'Add food or recipe' : 'Add ingredient'}>
      <div className={shared.stack}>
        <SearchField value={text} onChange={setText} placeholder={allowRecipes ? 'Search foods and recipes' : 'Search foods'} />
        <SectionLabel>{q ? 'Results' : 'Recent foods'}</SectionLabel>
        {rows.length === 0 ? (
          <p className={shared.cardMeta}>{q ? `No match for “${text.trim()}”. Try another word, or create a custom food from My Menu.` : 'Search to find a food.'}</p>
        ) : (
          <Card padding="list" gap={0}>
            {rows.map((r) => (
              <FoodRow
                key={r.ref}
                name={r.name}
                initial={initialOf(r.name)}
                amount={kind(r.kind)}
                onSelect={() => {
                  onPick(r.ref);
                  setText('');
                  onClose();
                }}
              />
            ))}
          </Card>
        )}
      </div>
    </BottomSheet>
  );
}
