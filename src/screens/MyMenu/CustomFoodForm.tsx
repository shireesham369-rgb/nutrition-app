// Custom food form (flow G, no Figma frame; built from the Create meal form). Name, serving and its
// gram weight when known, and the nutrients on the label. Blank means unknown, never zero. Save, or
// Save and log when opened from search ("Can't find it?").
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ActionBar, Button, Card, DataNote, EmptyState, ScreenHeader, TextField } from '../../components/index.ts';
import { NUTRIENTS } from '../../nutrition/foodRecord.ts';
import { createMenuItem, listMenuItems, updateMenuItem, type CustomFoodData, type MenuItemRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { NUTRIENT_META, SHOWN_NUTRIENTS } from '../../app/nutrients.ts';
import { query, useQueryParam, useBack } from '../../app/params.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useArchive } from './editorParts.tsx';
import shared from '../screens.module.css';
import styles from './MyMenu.module.css';

const toNumber = (s: string): number | null | 'invalid' => {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
};
const text = (n: number | null) => (n === null ? '' : String(n));

export function CustomFoodForm() {
  const { id } = useParams();
  const { db } = useAppData();
  const navigate = useNavigate();
  const back = useBack('/menu?tab=custom');
  const items = useLiveQuery(() => Promise.all([listMenuItems(db, 'custom-food'), listMenuItems(db, 'custom-food', 'archived')]).then((x) => x.flat()), [db]);
  const title = id ? 'Edit custom food' : 'Create custom food';
  const header = <ScreenHeader title={title} leading={{ kind: 'close', onClick: () => back() }} />;
  if (items.status !== 'ready') return <TaskScreen title={title} header={header}>{null}</TaskScreen>;
  const existing = id ? items.value.find((m) => m.id === id) : undefined;
  if (id && !existing) {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="This food isn't available" message="It may have been deleted in another tab." actions={[{ label: 'Back to My Menu', onClick: () => navigate('/menu?tab=custom') }]} />
      </TaskScreen>
    );
  }
  return <Form key={existing ? `${existing.id}:${existing.version}` : 'new'} existing={existing} title={title} header={header} />;
}

function Form({ existing, title, header }: { existing?: MenuItemRecord; title: string; header: React.ReactNode }) {
  const { db, showCalories, writeContext } = useAppData();
  const navigate = useNavigate();
  const back = useBack('/menu?tab=custom');
  const toasts = useToasts();
  const archive = useArchive();
  const [log] = useQueryParam('log');
  const [meal] = useQueryParam('meal');
  const [date] = useQueryParam('date');
  const [sid] = useQueryParam('s');
  const [prefill] = useQueryParam('name');
  const data = existing?.kind === 'custom-food' ? existing.data : null;
  const [name, setName] = useState(existing?.name ?? prefill ?? '');
  const [serving, setServing] = useState(data?.serving.label ?? '1 serving');
  const [grams, setGrams] = useState(text(data?.serving.grams ?? null));
  const [values, setValues] = useState<string[]>(data ? data.nutrients.map(text) : NUTRIENTS.map(() => ''));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newId] = useState(() => `menu:${crypto.randomUUID()}`);

  const gramValue = toNumber(grams);
  const parsed = values.map(toNumber);
  const errors = {
    name: !name.trim() ? 'Give the food a name.' : undefined,
    serving: !serving.trim() ? 'Describe one serving, for example "1 bar" or "1 cup".' : undefined,
    grams: gramValue === 'invalid' || gramValue === 0 ? 'Enter a weight above 0, or leave it blank.' : undefined,
    nutrients: parsed.map((v) => (v === 'invalid' ? 'Enter a number, or leave it blank if the label does not say.' : undefined)),
  };
  const valid = !errors.name && !errors.serving && !errors.grams && errors.nutrients.every((e) => !e);

  const save = async (andLog: boolean) => {
    if (!valid) return setShowErrors(true);
    setBusy(true);
    const draft: CustomFoodData = {
      ...data, // keeps what this form does not show
      serving: { label: serving.trim(), grams: gramValue === null || gramValue === 'invalid' ? null : gramValue },
      nutrients: parsed.map((v) => (v === 'invalid' ? null : v)),
      estimated: data?.estimated ?? [],
      labelMeasures: data && gramValue !== null ? data.labelMeasures : [],
      personalUnits: data && gramValue !== null ? data.personalUnits : [],
    };
    try {
      const id = existing?.id ?? newId;
      if (existing) await updateMenuItem(db, writeContext(), existing.id, existing.version, { name: name.trim(), data: draft });
      else await createMenuItem(db, writeContext(), newId, { kind: 'custom-food', name: name.trim(), data: draft });
      toasts.show({ message: `Saved ${name.trim()} to My Menu` });
      if (andLog) navigate(`/log-food/food/${encodeURIComponent(id)}${query({ meal, date, s: sid })}`, { replace: true });
      else back();
    } catch (e) {
      toasts.showError(e);
      setBusy(false);
    }
  };

  return (
    <TaskScreen
      title={title}
      header={header}
      footer={<ActionBar action={log ? { label: 'Save and log', onClick: () => void save(true), busy } : { label: 'Save', onClick: () => void save(false), busy }} secondary={log ? { label: 'Save only', onClick: () => void save(false) } : undefined} />}
    >
      <TextField label="Food name" value={name} onChange={setName} error={showErrors ? errors.name : undefined} autoComplete="off" />
      <Card padding="form" gap={12} aria-labelledby="serving-title">
        <h2 id="serving-title" className={shared.cardTitle}>
          Serving
        </h2>
        <div className={styles.fields}>
          <TextField label="One serving is" value={serving} onChange={setServing} error={showErrors ? errors.serving : undefined} />
          <TextField label="Weight" hint="Optional. Needed to log in grams." inputMode="decimal" suffix="g" value={grams} onChange={setGrams} error={showErrors ? errors.grams : undefined} />
        </div>
        {grams.trim() === '' && <p className={shared.caption}>Without a weight, this food is logged by servings only.</p>}
      </Card>
      <Card padding="form" gap={12} aria-labelledby="label-title">
        <h2 id="label-title" className={shared.cardTitle}>
          Nutrition per serving
        </h2>
        <DataNote tone="info">Leave a field blank if the label doesn't say. Blank is saved as unknown, never as zero.</DataNote>
        <div className={styles.fields}>
          {NUTRIENTS.map((n, i) =>
            !SHOWN_NUTRIENTS.includes(n.key) || (n.key === 'energy' && !showCalories) ? null : (
              <TextField
                key={n.key}
                label={NUTRIENT_META[n.key].name}
                inputMode="decimal"
                suffix={n.unit}
                value={values[i]}
                placeholder="Unknown"
                onChange={(v) => setValues(values.map((x, j) => (j === i ? v : x)))}
                error={showErrors ? errors.nutrients[i] : undefined}
              />
            ),
          )}
        </div>
        {!showCalories && <p className={shared.caption}>Calories are hidden in your settings. Any calorie value already saved is kept.</p>}
      </Card>
      {existing && (
        <div>
          <Button styleVariant="tertiary" label="Archive custom food" onClick={() => void archive(existing, () => navigate('/menu?tab=custom', { replace: true }))} />
        </div>
      )}
    </TaskScreen>
  );
}
