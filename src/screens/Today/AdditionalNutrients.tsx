// Additional nutrients (V2 plan A8): inside the day's nutrition card, closed at first. It holds the
// nutrients the person chose; the complete list is always behind All nutrients.
import { useId, useState } from 'react';
import { ActionBar, BottomSheet, Button, Chip, MealCardHeader, NutrientRow } from '../../components/index.ts';
import type { Nutrition } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { updateSettings } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { CORE_NUTRIENTS, DEFAULT_ADDITIONAL, NUTRIENT_GROUPS, NUTRIENT_META, nutrientRow } from '../../app/nutrients.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useKept } from '../../app/useKept.ts';
import shared from '../screens.module.css';
import styles from './Today.module.css';

const isCore = (k: NutrientKey) => (CORE_NUTRIENTS as readonly NutrientKey[]).includes(k);
/** The starting selection first, then the rest as the complete list has them. */
const ORDER: readonly NutrientKey[] = [...new Set<NutrientKey>([...DEFAULT_ADDITIONAL, ...NUTRIENT_GROUPS.flatMap((g) => g.keys)])];

function summaryOf(keys: readonly NutrientKey[]): string {
  if (!keys.length) return 'None chosen';
  const names = keys.map((k, i) => (i === 0 ? NUTRIENT_META[k].name : NUTRIENT_META[k].short));
  if (names.length > 4) return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function AdditionalNutrients({ total, onNutrient }: { total: Nutrition | null; onNutrient: (key: NutrientKey) => void }) {
  const { goals, settings } = useAppData();
  const [open, setOpen] = useKept('additional-nutrients', false);
  const [choosing, setChoosing] = useState(false);
  const panel = useId();
  const keys = (settings.additionalNutrients ?? DEFAULT_ADDITIONAL).filter((k) => !isCore(k));
  return (
    <>
      <MealCardHeader title="Additional nutrients" headingLevel={3} summary={open ? undefined : summaryOf(keys)} toggle={{ expanded: open, controls: panel, onToggle: () => setOpen(!open) }} />
      <div id={panel} hidden={!open}>
        {keys.length ? (
          <div className={styles.rows}>
            {keys.map((k) => (
              <NutrientRow key={k} {...nutrientRow(k, total, goals.targets[k])} onSelect={() => onNutrient(k)} />
            ))}
          </div>
        ) : (
          <p className={shared.cardMeta}>No nutrients are chosen for this section. All nutrients still shows every one.</p>
        )}
        <Button styleVariant="tertiary" className={styles.start} label="Choose nutrients" onClick={() => setChoosing(true)} />
      </div>
      {choosing && <ChooseNutrients chosen={keys} onClose={() => setChoosing(false)} />}
    </>
  );
}

function ChooseNutrients({ chosen, onClose }: { chosen: readonly NutrientKey[]; onClose: () => void }) {
  const { db, settings, writeContext } = useAppData();
  const toasts = useToasts();
  const [draft, setDraft] = useState<readonly NutrientKey[]>(chosen);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await updateSettings(db, writeContext(), settings.rev, { additionalNutrients: ORDER.filter((k) => draft.includes(k)) });
      onClose();
    } catch (e) {
      toasts.showError(e);
      setBusy(false);
    }
  };
  return (
    <BottomSheet open onClose={onClose} title="Additional nutrients" footer={<ActionBar action={{ label: 'Save', onClick: () => void save(), busy }} />}>
      <div className={shared.stack}>
        <p className={shared.cardMeta}>Choose what appears in this section on Today. Every nutrient is still recorded, and All nutrients always shows the complete list.</p>
        {NUTRIENT_GROUPS.map((g) => (
          <div key={g.name} className={shared.stackTight}>
            <p className={shared.fieldLabel}>{g.name === 'Energy and macros' ? 'Macros' : g.name}</p>
            <div className={styles.chips} role="group" aria-label={g.name === 'Energy and macros' ? 'Macros' : g.name}>
              {g.keys
                .filter((k) => !isCore(k))
                .map((k) => (
                  <Chip key={k} label={NUTRIENT_META[k].name} selected={draft.includes(k)} onClick={() => setDraft(draft.includes(k) ? draft.filter((x) => x !== k) : [...draft, k])} />
                ))}
            </div>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}
