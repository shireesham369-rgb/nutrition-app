// Additional nutrients (V2 plan A8): under the core nutrients, closed at first. It holds the nutrients the
// person chose, then the way to change them and the complete list.
import { useId, useState } from 'react';
import { ActionBar, BottomSheet, Button, Chip, Icon, NutrientRow } from '../../components/index.ts';
import type { Nutrition } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { updateSettings } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { CORE_NUTRIENTS, DEFAULT_ADDITIONAL, NUTRIENT_GROUPS, NUTRIENT_META, statusRow } from '../../app/nutrients.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useKept } from '../../app/useKept.ts';
import shared from '../screens.module.css';
import styles from './Today.module.css';

const isCore = (k: NutrientKey) => (CORE_NUTRIENTS as readonly NutrientKey[]).includes(k);
/** The starting selection first, then the rest as the complete list has them. */
const ORDER: readonly NutrientKey[] = [...new Set<NutrientKey>([...DEFAULT_ADDITIONAL, ...NUTRIENT_GROUPS.flatMap((g) => g.keys)])];

/** What the section holds, in a few words: "Fiber, vitamins & minerals" with the starting selection. */
function summaryOf(keys: readonly NutrientKey[]): string {
  const [, fatsAndSugars, vitamins, minerals] = NUTRIENT_GROUPS.map((g) => g.keys.some((k) => keys.includes(k)));
  const parts = [keys.includes('fiber') && 'fiber', fatsAndSugars && 'fats and sugars', vitamins && 'vitamins', minerals && 'minerals'].filter((p) => typeof p === 'string');
  if (!parts.length) return 'None chosen';
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} & ${parts.at(-1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface AdditionalNutrientsProps {
  total: Nutrition | null;
  onNutrient: (key: NutrientKey) => void;
  /** Opens the complete list for the day. */
  onViewAll: () => void;
}

export function AdditionalNutrients({ total, onNutrient, onViewAll }: AdditionalNutrientsProps) {
  const { goals, settings } = useAppData();
  const [open, setOpen] = useKept('additional-nutrients', false);
  const [choosing, setChoosing] = useState(false);
  const panel = useId();
  const hint = useId();
  const keys = (settings.additionalNutrients ?? DEFAULT_ADDITIONAL).filter((k) => !isCore(k));
  return (
    <div>
      {/* One control: the button's ::after covers the row, so the whole row opens the section. */}
      <div className={styles.additional}>
        <div className={styles.additionalText}>
          <h2 className={styles.cardName}>
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panel} aria-describedby={hint} onClick={() => setOpen(!open)}>
              Additional nutrients
            </button>
          </h2>
          <p id={hint} className={shared.cardMeta}>
            {summaryOf(keys)}
          </p>
        </div>
        <Icon name="chevron-down" size="md" className={open ? styles.chevronOpen : styles.chevron} />
      </div>
      <div id={panel} hidden={!open}>
        <div className={styles.additionalPanel}>
          {keys.length ? (
            keys.map((k) => <NutrientRow key={k} {...statusRow(k, total, goals.targets[k])} onSelect={() => onNutrient(k)} />)
          ) : (
            <p className={shared.cardMeta}>No nutrients are chosen for this section. View all nutrients still shows every one.</p>
          )}
          <div className={styles.additionalActions}>
            <Button styleVariant="tertiary" label="Choose nutrients" onClick={() => setChoosing(true)} />
            <Button styleVariant="tertiary" label="View all nutrients" onClick={onViewAll} />
          </div>
        </div>
      </div>
      {choosing && <ChooseNutrients chosen={keys} onClose={() => setChoosing(false)} />}
    </div>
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
        <p className={shared.cardMeta}>Choose what appears in this section on Today. Every nutrient is still recorded, and View all nutrients always shows the complete list.</p>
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
