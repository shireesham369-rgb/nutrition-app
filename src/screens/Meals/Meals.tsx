// Manage meals (V2 plan F05 and A11): add, rename, reorder, hide, archive, restore and delete the
// person's meals. Every change saves at once with Undo, and none of them touches past entries. Delete asks
// first, because it is permanent once Undo is gone; Hide is the reversible alternative.
import { useState } from 'react';
import { ActionBar, BottomSheet, Button, Card, ConfirmSheet, IconButton, ScreenHeader, TextField } from '../../components/index.ts';
import { activeCategories, addCategory, moveCategory, renameCategory, setCategoryStatus, StorageError, updateSettings, type CategoryRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { useBack } from '../../app/params.ts';
import { useToasts } from '../../app/Toasts.tsx';
import shared from '../screens.module.css';
import styles from './Meals.module.css';

type List = CategoryRecord[];

/** Saves a new list at once and offers Undo, which puts the list back unless it changed again since. */
function useSaveMeals() {
  const { db, settings, writeContext } = useAppData();
  const toasts = useToasts();
  return async (next: List, message: string): Promise<boolean> => {
    const before = settings.categories;
    try {
      const saved = await updateSettings(db, writeContext(), settings.rev, { categories: next });
      toasts.show({
        message,
        action: { label: 'Undo', onClick: () => void updateSettings(db, writeContext(), saved.rev, { categories: before }).catch((e) => toasts.showError(e)) },
      });
      return true;
    } catch (e) {
      toasts.showError(e);
      return false;
    }
  };
}

export function Meals() {
  const { settings } = useAppData();
  const back = useBack('/');
  const save = useSaveMeals();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const all = settings.categories;
  const listed = all.filter((c) => c.status === 'active' || c.status === 'hidden');
  const archived = all.filter((c) => c.status === 'archived');
  const current = all.find((c) => c.id === editing && c.status !== 'deleted');
  // To the place of its neighbour in the full list, which also holds archived and deleted meals.
  const move = (c: CategoryRecord, neighbour: CategoryRecord) => void save(moveCategory(all, c.id, all.indexOf(neighbour)), `Moved ${c.name}`);

  return (
    <TaskScreen title="Manage meals" header={<ScreenHeader title="Manage meals" leading={{ kind: 'back', onClick: () => back() }} />} footer={<ActionBar action={{ label: 'Add meal', onClick: () => setEditing('new') }} />}>
      <h1 className={shared.sectionHeading}>Your meals</h1>
      <p className={shared.cardMeta}>These are the meals on Today, in this order. Changing them never changes or removes food you already logged.</p>
      <Card padding="list" gap={0} aria-label="Meals">
        <ol className={shared.list}>
          {listed.map((c, i) => (
            <li key={c.id} className={styles.row}>
              <MealButton meal={c} onClick={() => setEditing(c.id)} />
              <IconButton icon="chevron-left" className={styles.turn} label={`Move ${c.name} up`} surface="none" disabled={i === 0} onClick={() => move(c, listed[i - 1])} />
              <IconButton icon="chevron-right" className={styles.turn} label={`Move ${c.name} down`} surface="none" disabled={i === listed.length - 1} onClick={() => move(c, listed[i + 1])} />
            </li>
          ))}
        </ol>
      </Card>
      {archived.length > 0 && (
        <section className={shared.stackTight} aria-labelledby="archived-meals">
          <h2 id="archived-meals" className={shared.cardTitle}>
            Archived
          </h2>
          <Card padding="list" gap={0} as="div">
            <ul className={shared.list}>
              {archived.map((c) => (
                <li key={c.id} className={styles.row}>
                  <MealButton meal={c} onClick={() => setEditing(c.id)} />
                  <Button styleVariant="tertiary" label="Restore" aria-label={`Restore ${c.name}`} onClick={() => void save(setCategoryStatus(all, c.id, 'active'), `Restored ${c.name}`)} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
      {editing === 'new' && <MealSheet onClose={() => setEditing(null)} />}
      {current && <MealSheet key={current.id} meal={current} onClose={() => setEditing(null)} />}
    </TaskScreen>
  );
}

function MealButton({ meal, onClick }: { meal: CategoryRecord; onClick: () => void }) {
  const detail = [meal.time ? `Starts at ${meal.time}` : null, meal.status === 'hidden' ? 'Hidden' : null].filter(Boolean).join(' · ');
  return (
    <button type="button" className={styles.name} aria-label={`Edit ${meal.name}${detail ? `, ${detail}` : ''}`} onClick={onClick}>
      <span className={styles.label}>{meal.name}</span>
      {detail && <span className={styles.detail}>{detail}</span>}
    </button>
  );
}

function MealSheet({ meal, onClose }: { meal?: CategoryRecord; onClose: () => void }) {
  const { settings } = useAppData();
  const save = useSaveMeals();
  const all = settings.categories;
  const [name, setName] = useState(meal?.name ?? '');
  const [time, setTime] = useState(meal?.time ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // There is always one meal to log to.
  const only = meal?.status === 'active' && activeCategories(all).length === 1;

  const apply = async (change: () => List, message: string) => {
    let next: List;
    try {
      next = change();
    } catch (e) {
      return setError(e instanceof StorageError ? e.message : 'This change could not be made.');
    }
    setBusy(true);
    if (await save(next, message)) onClose();
    setBusy(false);
  };
  const submit = () =>
    apply(
      () => {
        const next = meal ? renameCategory(all, meal.id, name) : addCategory(all, name);
        const id = meal?.id ?? next[next.length - 1].id;
        return next.map((c) => (c.id === id ? { ...c, time: time || null } : c));
      },
      meal ? `Saved ${name.trim()}` : `Added ${name.trim()}`,
    );
  const setStatus = (status: CategoryRecord['status'], message: string) => apply(() => setCategoryStatus(all, meal!.id, status), message);
  const hide = () => void setStatus('hidden', `Hid ${meal!.name}`);

  return (
    <BottomSheet open onClose={onClose} title={meal ? 'Edit meal' : 'Add meal'} footer={<ActionBar action={{ label: meal ? 'Save' : 'Add', onClick: () => void submit(), busy }} />}>
      <div className={shared.stack}>
        <TextField label="Name" value={name} maxLength={40} onChange={(v) => { setName(v); setError(undefined); }} error={error} />
        <TextField label="Starts at" type="time" value={time} onChange={setTime} hint="Optional. Log food picks the meal by this time. You can always choose another." />
        {only && <p className={shared.cardMeta}>{meal.name} is the only meal on Today, so it can't be hidden, archived or deleted. Add or show another meal first.</p>}
        {meal && !only && (
          <div className={styles.changes}>
            {meal.status === 'active' && <Change label="Hide" text="Leaves Today until you show it again." onClick={hide} busy={busy} />}
            {meal.status === 'hidden' && <Change label="Show" text="Puts it back on Today." onClick={() => void setStatus('active', `Showing ${meal.name}`)} busy={busy} />}
            {meal.status === 'archived' ? (
              <Change label="Restore" text="Puts it back on Today." onClick={() => void setStatus('active', `Restored ${meal.name}`)} busy={busy} />
            ) : (
              <Change label="Archive" text="Leaves this list too. Restore it whenever you like." onClick={() => void setStatus('archived', `Archived ${meal.name}`)} busy={busy} />
            )}
            <Change label="Delete meal" text="Removes it for good. Past days keep its name and food." onClick={() => setConfirming(true)} busy={busy} />
          </div>
        )}
      </div>
      {meal && (
        <ConfirmSheet open={confirming} title={`Delete ${meal.name}?`} confirmLabel="Delete meal" onConfirm={() => void setStatus('deleted', `Deleted ${meal.name}`)} busy={busy} onCancel={() => setConfirming(false)}>
          <p>{meal.name} will be removed from your meals. You can undo this right after, but once the Undo message is gone, it can't be brought back.</p>
          <p>Past days keep the {meal.name} name with every food, portion and total. Your saved meals stay in My Menu.</p>
          {meal.status === 'active' && (
            <>
              <p>Want it back later? Hide it instead, and show it again whenever you like.</p>
              <Button styleVariant="outline" label="Hide instead" onClick={hide} disabled={busy} />
            </>
          )}
          {meal.status !== 'active' && <p>{meal.status === 'hidden' ? 'It is already hidden, and you can show it again whenever you like.' : 'It is already archived, and you can restore it whenever you like.'} Deleting is only for a meal you never want back.</p>}
        </ConfirmSheet>
      )}
    </BottomSheet>
  );
}

function Change({ label, text, onClick, busy }: { label: string; text: string; onClick: () => void; busy: boolean }) {
  return (
    <div>
      <Button styleVariant="tertiary" className={styles.start} label={label} onClick={onClick} disabled={busy} />
      <p className={shared.cardMeta}>{text}</p>
    </div>
  );
}
