// Goal, nutrient and target editors shared by Onboarding and Profile (flow K). Targets are optional
// and always typed by the person; the app never fills one in.
import { useId } from 'react';
import { Button, Chip, DataNote, IconButton, OptionRow, SegmentedControl, TextField } from '../../components/index.ts';
import { validateTarget, type Target } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { GOALS, type Goal } from '../../storage/index.ts';
import { GOAL_NAMES } from '../../app/focus.ts';
import { ADDED_SUGAR_NOTE, NUTRIENT_META, SHOWN_NUTRIENTS } from '../../app/nutrients.ts';
import shared from '../screens.module.css';
import styles from './GoalParts.module.css';

/** Goal suggestions (spec table). They only pre-select nutrients, and are hypotheses to test. */
export const GOAL_NUTRIENTS: Record<Goal, NutrientKey[]> = {
  'lose-weight': ['energy', 'protein'],
  'build-muscle': ['protein', 'energy', 'carbs'],
  'maintain-weight': ['energy', 'protein', 'fiber'],
  'eat-healthier': ['fiber', 'sodium'],
  'more-energy': [],
  custom: [],
};

export function GoalChooser({ value, onChange }: { value: Goal | null; onChange: (g: Goal) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Goal" className={shared.list}>
      {GOALS.map((g) => (
        <OptionRow key={g} name={name} label={GOAL_NAMES[g]} detail={GOAL_NUTRIENTS[g].length ? `Suggests ${GOAL_NUTRIENTS[g].map((k) => NUTRIENT_META[k].name.toLowerCase()).join(', ')}` : 'You choose the nutrients'} selected={value === g} onSelect={() => onChange(g)} />
      ))}
    </div>
  );
}

/** Choose nutrients and their order. The first two appear on compact rows. */
export function NutrientChooser({ value, onChange, showCalories }: { value: NutrientKey[]; onChange: (v: NutrientKey[]) => void; showCalories: boolean }) {
  const toggle = (k: NutrientKey) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className={shared.stack}>
      <div className={styles.chips} role="group" aria-label="Nutrients">
        {SHOWN_NUTRIENTS.map((k) => (
          <Chip key={k} label={NUTRIENT_META[k].name} selected={value.includes(k)} onClick={() => toggle(k)} />
        ))}
      </div>
      {value.includes('addedSugar') && <DataNote tone="info">{ADDED_SUGAR_NOTE}</DataNote>}
      {value.includes('energy') && !showCalories && <p className={shared.cardMeta}>Calories are hidden in your settings, so they are not shown anywhere.</p>}
      {value.length > 0 && (
        <div className={shared.stackTight}>
          <p className={shared.fieldLabel}>Order · the first two appear on food rows</p>
          <ol className={styles.order}>
            {value.map((k, i) => (
              <li key={k} className={styles.orderRow}>
                <span className={styles.orderName}>
                  {i + 1}. {NUTRIENT_META[k].name}
                </span>
                <IconButton icon="chevron-left" className={styles.up} label={`Move ${NUTRIENT_META[k].name} up`} surface="none" disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="chevron-right" className={styles.down} label={`Move ${NUTRIENT_META[k].name} down`} surface="none" disabled={i === value.length - 1} onClick={() => move(i, 1)} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export type TargetDraft = { type: Target['type']; min: string; max: string };

export const draftOf = (t: Target | undefined): TargetDraft =>
  !t || t.type === 'none'
    ? { type: 'none', min: '', max: '' }
    : t.type === 'minimum'
      ? { type: 'minimum', min: String(t.min), max: '' }
      : t.type === 'maximum'
        ? { type: 'maximum', min: '', max: String(t.max) }
        : { type: 'range', min: String(t.min), max: String(t.max) };

const num = (s: string) => Number(s.replace(',', '.'));

/** The target a draft describes, or an error message. A blank draft is "no target". */
export function targetOf(d: TargetDraft): { target: Target } | { error: string } {
  try {
    if (d.type === 'none') return { target: { type: 'none' } };
    if (d.type === 'minimum') return { target: validateTarget({ type: 'minimum', min: num(d.min) }) };
    if (d.type === 'maximum') return { target: validateTarget({ type: 'maximum', max: num(d.max) }) };
    return { target: validateTarget({ type: 'range', min: num(d.min), max: num(d.max) }) };
  } catch {
    if (d.type === 'range') return { error: 'Enter a minimum and a higher maximum, both above 0.' };
    return { error: 'Enter a number above 0.' };
  }
}

export function TargetEditor({ nutrient, draft, onChange, showError }: { nutrient: NutrientKey; draft: TargetDraft; onChange: (d: TargetDraft) => void; showError: boolean }) {
  const m = NUTRIENT_META[nutrient];
  const result = targetOf(draft);
  const error = showError && 'error' in result ? result.error : undefined;
  return (
    <fieldset className={styles.target}>
      <legend className={shared.cardTitle}>{m.name}</legend>
      <SegmentedControl
        label={`${m.name} target type`}
        options={[
          { value: 'none', label: 'None' },
          { value: 'minimum', label: 'Minimum' },
          { value: 'maximum', label: 'Limit' },
          { value: 'range', label: 'Range' },
        ]}
        value={draft.type}
        onChange={(type) => onChange({ ...draft, type })}
      />
      {(draft.type === 'minimum' || draft.type === 'range') && (
        <TextField label={draft.type === 'range' ? 'From' : 'At least'} inputMode="decimal" suffix={m.unit} value={draft.min} onChange={(min) => onChange({ ...draft, min })} error={draft.type === 'minimum' ? error : undefined} />
      )}
      {(draft.type === 'maximum' || draft.type === 'range') && (
        <TextField label={draft.type === 'range' ? 'To' : 'At most'} inputMode="decimal" suffix={m.unit} value={draft.max} onChange={(max) => onChange({ ...draft, max })} error={error} />
      )}
    </fieldset>
  );
}

export function SkipButton({ onClick, label = 'Skip' }: { onClick: () => void; label?: string }) {
  return <Button styleVariant="tertiary" label={label} onClick={onClick} />;
}
