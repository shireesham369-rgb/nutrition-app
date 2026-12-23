// Profile and settings (flow K, no Figma frame; built from the Create meal form pattern): goal,
// nutrients and order, optional targets, calorie visibility, meal names and times, and the data on this
// device (storage limits, export, restore, delete all). Restore and Delete all are the only
// confirmations in V1; everything else saves at once or uses Undo.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ActionBar, BottomSheet, Button, Card, ConfirmSheet, DataNote, ScreenHeader, Switch, TextField } from '../../components/index.ts';
import { localDateKey, type Target } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import {
  currentStamp,
  deleteAllData,
  generateBackup,
  markBackupSaved,
  readState,
  requestPersistence,
  restoreBackup,
  saveBackupFile,
  storageStatus,
  updateGoals,
  updateSettings,
  validateBackup,
  type DataStamp,
  type Goal,
  type SettingsRecord,
  type StorageStatus,
  type ValidatedBackup,
} from '../../storage/index.ts';
import { useBack } from '../../app/params.ts';
import { useAppData } from '../../app/AppData.tsx';
import type { FiveYearsReport, V1Source } from '../../app/tryUpdate.ts';
import { databaseNameFor, isPreviewBuild } from '../../app/dbName.ts';
import { longDate, longDateWithYear, dateSpan } from '../../app/dates.ts';
import { useFoodData, catalogOf } from '../../app/FoodData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { loadSampleData } from '../../app/sampleData.ts';
import { countsText, megabytes } from '../../app/backupText.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useOfflineStatus } from '../../app/OfflineStatus.tsx';
import type { OfflineStatus } from '../../app/offline.ts';
import { currentPlatform, hasInstallPrompt, installKind, isApple, promptInstall, subscribeInstall, usesSafariStorageRules } from '../../app/install.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { APP_VERSION } from '../../app/version.ts';
import shared from '../screens.module.css';
import { draftOf, GoalChooser, NutrientChooser, TargetEditor, targetOf, type TargetDraft } from './GoalParts.tsx';
import styles from './GoalParts.module.css';

const BASE = import.meta.env.BASE_URL;

export function Profile() {
  const back = useBack('/');
  const title = 'Profile';
  return (
    <TaskScreen title={title} header={<ScreenHeader title={title} leading={{ kind: 'back', onClick: () => back() }} />}>
      <h1 className={shared.sectionHeading}>Your goals and settings</h1>
      <GoalSection />
      <NutrientSection />
      <TargetSection />
      <CalorieSection />
      <MealSlotSection />
      <DataSection />
      {__PREVIEW_BUILD__ && isPreviewBuild(BASE) && <SampleSection />}
    </TaskScreen>
  );
}

/** Saves goals at once; a failed write shows an error and leaves the screen as stored. */
function useSaveGoals() {
  const { db, goals, writeContext } = useAppData();
  const toasts = useToasts();
  return async (changes: { goal?: Goal | null; nutrients?: NutrientKey[]; targets?: Partial<Record<NutrientKey, Target>> }) => {
    try {
      await updateGoals(db, writeContext(), goals.rev, changes);
      return true;
    } catch (e) {
      toasts.showError(e);
      return false;
    }
  };
}

function GoalSection() {
  const { goals } = useAppData();
  const save = useSaveGoals();
  return (
    <section className={shared.stackTight} aria-labelledby="profile-goal">
      <h2 id="profile-goal" className={shared.cardTitle}>
        Goal
      </h2>
      <p className={shared.cardMeta}>Your goal only suggested nutrients when you started. Changing it here keeps the nutrients you follow.</p>
      <Card padding="list" gap={0}>
        <GoalChooser value={goals.goal} onChange={(goal) => void save({ goal })} />
      </Card>
    </section>
  );
}

function NutrientSection() {
  const { goals, showCalories } = useAppData();
  const save = useSaveGoals();
  return (
    <section className={shared.stackTight} aria-labelledby="profile-nutrients">
      <h2 id="profile-nutrients" className={shared.cardTitle}>
        Nutrients you follow
      </h2>
      <p className={shared.cardMeta}>Every nutrient is still recorded. These appear on Home, food rows and Progress.</p>
      <Card padding="panel" gap={8}>
        <NutrientChooser value={goals.nutrients} onChange={(nutrients) => void save({ nutrients })} showCalories={showCalories} />
      </Card>
    </section>
  );
}

function TargetSection() {
  const { goals } = useAppData();
  const toasts = useToasts();
  const save = useSaveGoals();
  const [drafts, setDrafts] = useState<Partial<Record<NutrientKey, TargetDraft>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const draft = (k: NutrientKey) => drafts[k] ?? draftOf(goals.targets[k]);
  const changed = goals.nutrients.some((k) => drafts[k] !== undefined);

  const submit = async () => {
    // Targets of nutrients no longer followed are kept, so following one again brings its target back.
    const targets: Partial<Record<NutrientKey, Target>> = { ...goals.targets };
    for (const k of goals.nutrients) {
      const r = targetOf(draft(k));
      if ('error' in r) return setShowErrors(true);
      if (r.target.type === 'none') delete targets[k];
      else targets[k] = r.target;
    }
    setBusy(true);
    if (await save({ targets })) {
      setDrafts({});
      setShowErrors(false);
      toasts.show({ message: 'Targets saved' });
    }
    setBusy(false);
  };

  return (
    <section className={shared.stackTight} aria-labelledby="profile-targets">
      <h2 id="profile-targets" className={shared.cardTitle}>
        Targets
      </h2>
      <p className={shared.cardMeta}>Optional. Add one only if you have one in mind; the app never sets one for you. Past days are checked against your current targets.</p>
      {goals.nutrients.length === 0 ? (
        <p className={shared.cardMeta}>Choose nutrients above to add targets for them.</p>
      ) : (
        <>
          {goals.nutrients.map((k) => (
            <Card key={k} padding="panel" gap={8}>
              <TargetEditor nutrient={k} draft={draft(k)} onChange={(d) => setDrafts({ ...drafts, [k]: d })} showError={showErrors} />
            </Card>
          ))}
          <div>
            <Button styleVariant="outline" label="Save targets" onClick={() => void submit()} busy={busy} disabled={!changed} />
          </div>
        </>
      )}
    </section>
  );
}

function CalorieSection() {
  const { db, settings, writeContext } = useAppData();
  const toasts = useToasts();
  return (
    <section className={shared.stackTight} aria-labelledby="profile-calories">
      <h2 id="profile-calories" className={shared.cardTitle}>
        Calories
      </h2>
      <Card padding="panel" gap={8}>
        <Switch
          label="Show calories"
          hint="Off hides calories in every view, including totals, charts and messages. Calorie data is still stored."
          checked={settings.calorieVisibility}
          onChange={(calorieVisibility) => updateSettings(db, writeContext(), settings.rev, { calorieVisibility }).catch(toasts.showError)}
        />
      </Card>
    </section>
  );
}

type SlotDraft = SettingsRecord['categories'];

function MealSlotSection() {
  const { db, settings, writeContext } = useAppData();
  const toasts = useToasts();
  const [draft, setDraft] = useState<SlotDraft | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const slots = draft ?? settings.categories;
  const set = (i: number, change: Partial<SlotDraft[number]>) => setDraft(slots.map((s, j) => (j === i ? { ...s, ...change } : s)));
  const nameError = (n: string) => (n.trim() ? undefined : 'Enter a name.');

  const submit = async () => {
    if (slots.some((s) => nameError(s.name))) return setShowErrors(true);
    setBusy(true);
    try {
      await updateSettings(db, writeContext(), settings.rev, { categories: slots.map((s) => ({ ...s, name: s.name.trim(), time: s.time || null })) });
      setDraft(null);
      setShowErrors(false);
      toasts.show({ message: 'Meals saved' });
    } catch (e) {
      toasts.showError(e);
    }
    setBusy(false);
  };

  return (
    <section className={shared.stackTight} aria-labelledby="profile-meals">
      <h2 id="profile-meals" className={shared.cardTitle}>
        Meals
      </h2>
      <p className={shared.cardMeta}>Names appear across the app. The start time picks the meal when you tap Log food; you can always choose another.</p>
      <Card padding="panel" gap={12}>
        {slots.map((s, i) => (
          <div key={s.id} className={shared.row}>
            <div className={shared.half}>
              <TextField label="Name" value={s.name} maxLength={40} onChange={(name) => set(i, { name })} error={showErrors ? nameError(s.name) : undefined} />
            </div>
            <div className={shared.half}>
              <TextField label={`${s.name.trim() || 'Meal'} starts at`} type="time" value={s.time ?? ''} onChange={(time) => set(i, { time: time || null })} />
            </div>
          </div>
        ))}
      </Card>
      <div>
        <Button styleVariant="outline" label="Save meals" onClick={() => void submit()} busy={busy} disabled={!draft} />
      </div>
    </section>
  );
}

const OFFLINE_TEXT: Record<OfflineStatus, { tone: 'success' | 'info' | 'warning'; text: string }> = {
  checking: { tone: 'info', text: 'Checking offline use…' },
  preparing: { tone: 'info', text: 'Preparing offline use… The app and food database are being saved on this device.' },
  ready: { tone: 'success', text: 'Ready offline. The app and the food database are saved on this device, so it works without a connection.' },
  'not-ready': {
    tone: 'warning',
    text: "Offline use isn't ready yet. The app still works while you're online, and it tries again when you're connected. This can happen if the connection dropped or the device is low on space.",
  },
  unavailable: { tone: 'info', text: "Offline use isn't available in this browser or mode, for example a private window. The app works while you're online." },
};

/** Offline status (decision D2): said "ready" only once every file is confirmed cached. */
function OfflineNote() {
  const status = useOfflineStatus();
  const { tone, text } = OFFLINE_TEXT[status];
  return (
    <div className={shared.stackTight} data-testid="offline-note">
      <h3 className={shared.fieldLabel}>Offline</h3>
      <DataNote tone={tone}>{text}</DataNote>
    </div>
  );
}

function usePlatform() {
  const [, setTick] = useState(0);
  useEffect(() => subscribeInstall(() => setTick((t) => t + 1)), []);
  const platform = currentPlatform();
  return { platform, kind: installKind(platform, hasInstallPrompt()) };
}

/** Install help, worded for this browser. On iPhone the Home Screen app has its own storage. */
function InstallHelp() {
  const { platform, kind } = usePlatform();
  const ios = isApple(platform) === 'ios';
  let body: ReactNode;
  if (kind === 'installed') {
    if (!ios) return null;
    body = <DataNote tone="info">This Home Screen app keeps its own data, separate from Safari. To bring data over from Safari, export a backup there and restore it here.</DataNote>;
  } else if (kind === 'prompt') {
    body = (
      <>
        <p className={shared.cardMeta}>Install the app to open it from your home screen, full screen. It uses the same data as this browser.</p>
        <div>
          <Button styleVariant="outline" label="Install app" onClick={() => void promptInstall()} />
        </div>
      </>
    );
  } else if (kind === 'ios') {
    body = (
      <>
        <p className={shared.cardMeta}>To install, tap Share, then Add to Home Screen. Installing makes it less likely that Safari removes your data.</p>
        <DataNote tone="info">The Home Screen app keeps its own data, separate from Safari. Export a backup here first, then restore it in the installed app.</DataNote>
      </>
    );
  } else if (kind === 'mac-safari') {
    body = <p className={shared.cardMeta}>To install, choose File, then Add to Dock. The Dock app keeps its own data, separate from Safari: export a backup here first, then restore it there.</p>;
  } else {
    return null;
  }
  return (
    <div className={shared.stackTight} data-testid="install-help">
      <h3 className={shared.fieldLabel}>Install</h3>
      {body}
    </div>
  );
}

function StorageNote() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let live = true;
    void storageStatus().then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, [asked]);
  if (!status) return null;
  const platform = currentPlatform();
  const safari = usesSafariStorageRules(platform);
  const usage =
    status.usageBytes !== null && status.quotaBytes !== null
      ? `This app uses ${megabytes(status.usageBytes)} of about ${megabytes(status.quotaBytes)} the browser allows this site.`
      : 'The browser does not say how much space this site may use.';
  return (
    <div className={shared.stackTight} data-testid="storage-note">
      <h3 className={shared.fieldLabel}>Storage</h3>
      <p className={shared.cardMeta}>Your food log, My Menu and settings are stored only on this device, in this browser. {usage}</p>
      {status.persisted ? (
        <DataNote tone="success">The browser has agreed to keep this data. Clearing site data, or removing the browser or the app, still removes it, so keep a backup.</DataNote>
      ) : (
        <>
          <DataNote tone="warning">
            {safari && platform.standalone
              ? "Safari may remove this data when the device is low on space. Being on the Home Screen makes this less likely, but nothing guarantees it. Keep a backup."
              : safari
              ? "Safari may remove this data when the device is low on space, or if the site isn't used for a while. Adding the app to your Home Screen makes this less likely, but nothing guarantees it. Keep a backup."
              : 'The browser may clear this data if the device runs low on space or the site is not used for a long time. Keep a backup.'}
          </DataNote>
          <p className={shared.cardMeta}>Asking the browser to keep data makes it much less likely to clear it when space runs low. The browser decides, and some ask you first.</p>
          <div>
            <Button
              styleVariant="tertiary"
              label={asked ? 'The browser did not agree. Try again' : 'Ask the browser to keep data'}
              onClick={() => void requestPersistence().then(() => setAsked(true))}
            />
          </div>
        </>
      )}
    </div>
  );
}

type RestoreState =
  | { step: 'closed' }
  | { step: 'invalid'; errors: string[] }
  | { step: 'preview'; validated: Extract<ValidatedBackup, { ok: true }>; stamp: DataStamp; backedUp: boolean };

function DataSection() {
  const { db, now } = useAppData();
  const toasts = useToasts();
  const navigate = useNavigate();
  const state = useLiveQuery(() => readState(db), [db]);
  const file = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [restore, setRestore] = useState<RestoreState>({ step: 'closed' });
  const [deleteStamp, setDeleteStamp] = useState<DataStamp | null>(null);
  const [busy, setBusy] = useState(false);

  /** Generates and saves a backup. Recorded as saved only when the browser confirmed the write. */
  const exportBackup = async (): Promise<DataStamp | null> => {
    const backup = await generateBackup(db, now(), APP_VERSION);
    const outcome = await saveBackupFile(backup.text, backup.fileName);
    if (outcome.status === 'saved') {
      await markBackupSaved(db, now());
      toasts.show({ message: `Backup saved: ${backup.fileName}` });
      // Marking the backup raises no change counter for personal data, so the stamp still holds.
      return currentStamp(db);
    }
    if (outcome.status === 'download-started') {
      toasts.show({ message: `Download started: ${backup.fileName}. Check that it finished before relying on it.` });
      return backup.stamp;
    }
    if (outcome.status === 'failed') toasts.showError(null, `The backup was not saved: ${outcome.message}`);
    return null;
  };

  const onExport = async () => {
    setExporting(true);
    try {
      await exportBackup();
    } catch (e) {
      toasts.showError(e, 'The backup could not be made. Nothing was changed.');
    }
    setExporting(false);
  };

  const onFile = async (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f) return;
    try {
      const validated = validateBackup(await f.text(), now());
      if (!validated.ok) return setRestore({ step: 'invalid', errors: validated.errors });
      setRestore({ step: 'preview', validated, stamp: await currentStamp(db), backedUp: false });
    } catch (e) {
      setRestore({ step: 'invalid', errors: [e instanceof Error ? e.message : String(e)] });
    }
  };

  const backupFirst = async () => {
    if (restore.step !== 'preview') return;
    setBusy(true);
    try {
      const stamp = await exportBackup();
      if (stamp) setRestore({ ...restore, stamp, backedUp: true });
    } catch (e) {
      toasts.showError(e, 'The backup could not be made. Nothing was changed.');
    }
    setBusy(false);
  };

  const confirmRestore = async () => {
    if (restore.step !== 'preview') return;
    setBusy(true);
    try {
      await restoreBackup(db, restore.validated, { confirmed: true, expectedStamp: restore.stamp, now: now() });
      setRestore({ step: 'closed' });
      toasts.show({ message: 'Backup restored' });
      navigate('/', { replace: true });
    } catch (e) {
      toasts.showError(e);
    }
    setBusy(false);
  };

  const confirmDelete = async () => {
    if (!deleteStamp) return;
    setBusy(true);
    try {
      await deleteAllData(db, { confirmed: true, expectedStamp: deleteStamp, now: now() });
      setDeleteStamp(null);
      navigate('/welcome', { replace: true });
    } catch (e) {
      toasts.showError(e);
    }
    setBusy(false);
  };

  const lastSaved = state.status === 'ready' ? state.value.lastBackupSavedAt : null;
  const preview = restore.step === 'preview' ? restore.validated.preview : null;

  return (
    <section className={shared.stackTight} aria-labelledby="profile-data">
      <h2 id="profile-data" className={shared.cardTitle}>
        Data on this device
      </h2>
      <Card padding="panel" gap={12}>
        <OfflineNote />
        <InstallHelp />
        <StorageNote />
        <div className={shared.stackTight}>
          <p className={shared.cardMeta}>{lastSaved ? `Last backup saved ${longDate(localDateKey(new Date(lastSaved)))}.` : 'No backup saved yet.'}</p>
          <div className={shared.inline}>
            <Button styleVariant="outline" label="Export backup" onClick={() => void onExport()} busy={exporting} />
            <Button styleVariant="outline" label="Restore from backup" onClick={() => file.current?.click()} />
          </div>
          <input ref={file} type="file" accept="application/json,.json" hidden aria-hidden="true" tabIndex={-1} onChange={(e) => void onFile(e.target.files?.[0])} data-testid="restore-file" />
        </div>
        <div>
          <Button styleVariant="tertiary" label="Delete all data" onClick={() => void currentStamp(db).then(setDeleteStamp)} />
        </div>
      </Card>

      <BottomSheet open={restore.step === 'invalid'} onClose={() => setRestore({ step: 'closed' })} title="This file can't be restored" footer={<ActionBar action={{ label: 'Close', onClick: () => setRestore({ step: 'closed' }) }} />}>
        <p className={shared.cardMeta}>Nothing was changed. The file is not a backup from this app, or it is damaged.</p>
        {restore.step === 'invalid' && (
          <ul className={styles.errors}>
            {restore.errors.slice(0, 5).map((e) => (
              <li key={e} className={shared.caption}>
                {e}
              </li>
            ))}
            {restore.errors.length > 5 && <li className={shared.caption}>and {restore.errors.length - 5} more</li>}
          </ul>
        )}
      </BottomSheet>

      <ConfirmSheet open={restore.step === 'preview'} title="Replace all data with this backup?" confirmLabel="Replace all data" onConfirm={() => void confirmRestore()} busy={busy} onCancel={() => setRestore({ step: 'closed' })}>
        {preview && (
          <div className={shared.stackTight}>
            <p className={shared.cardMeta}>
              Backup from {longDateWithYear(localDateKey(new Date(preview.exportedAt)))}: {countsText(preview.counts)}
              {preview.dateRange ? `, logged ${dateSpan(preview.dateRange.from, preview.dateRange.to)}` : ''}.
            </p>
            {preview.warnings.map((w) => (
              <DataNote key={w} tone="warning">
                {w}
              </DataNote>
            ))}
            <p className={shared.cardMeta}>Everything now on this device is replaced, including goals and settings. This can't be undone.</p>
            {restore.step === 'preview' && restore.backedUp ? (
              <DataNote tone="success">A backup of your current data was made.</DataNote>
            ) : (
              <div>
                <Button styleVariant="tertiary" label="Back up current data first" onClick={() => void backupFirst()} busy={busy} />
              </div>
            )}
          </div>
        )}
      </ConfirmSheet>

      <ConfirmSheet open={deleteStamp !== null} title="Delete all data?" confirmLabel="Delete all data" onConfirm={() => void confirmDelete()} busy={busy} onCancel={() => setDeleteStamp(null)}>
        <p className={shared.cardMeta}>Your food log, My Menu, goals and settings are removed from this device. The food database stays. This can't be undone, so export a backup first if you may want it.</p>
      </ConfirmSheet>
    </section>
  );
}

declare const __PREVIEW_BUILD__: boolean;

/** Preview builds only: put V1 data in this preview's own database, to try the update from V1 on a real device. */
function TryUpdate() {
  const { db, now } = useAppData();
  const toasts = useToasts();
  const file = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<V1Source | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<FiveYearsReport | null>(null);
  const [checking, setChecking] = useState(false);
  const sameAsV1 = report !== null && report.differences.length === 0 && report.entries.found === report.entries.expected && report.days.sameTotals === report.days.expected;
  const check = async () => {
    if (!__PREVIEW_BUILD__) return;
    setChecking(true);
    try {
      setReport(await (await import('../../app/tryUpdate.ts')).checkFiveYears(db));
    } catch (e) {
      toasts.showError(null, e instanceof Error ? e.message : 'The data could not be checked.');
    }
    setChecking(false);
  };
  /** Asks to replace the data, once the chosen file is known to be a V1 backup. */
  const choose = async (next: V1Source) => {
    if (!__PREVIEW_BUILD__) return;
    try {
      await (await import('../../app/tryUpdate.ts')).v1Data(next);
      setSource(next);
    } catch (e) {
      toasts.showError(null, e instanceof Error ? e.message : 'The V1 data could not be loaded.');
    }
  };
  const run = async () => {
    if (!__PREVIEW_BUILD__ || !source) return;
    setBusy(true);
    try {
      const { holdNextUpdate, putV1Data, v1Data } = await import('../../app/tryUpdate.ts');
      const data = await v1Data(source);
      db.close();
      await putV1Data(databaseNameFor(BASE), data, now());
      if (source.interrupt) holdNextUpdate(data.entries.length);
      window.location.assign(BASE);
    } catch (e) {
      setSource(null);
      setBusy(false);
      toasts.showError(null, e instanceof Error ? e.message : 'The V1 data could not be loaded.');
    }
  };
  return (
    <div className={shared.stackTight} data-testid="try-update">
      <p className={shared.cardMeta}>Try the update from V1. This puts V1 data in this preview, then opens the app as if it had just been updated.</p>
      <div className={shared.stackTight}>
        <Button styleVariant="outline" label="Try with sample V1 data" onClick={() => setSource({ kind: 'sample' })} />
        <Button styleVariant="outline" label="Try with my V1 backup" onClick={() => file.current?.click()} />
        <Button styleVariant="outline" label="Try with damaged V1 data" onClick={() => setSource({ kind: 'damaged' })} />
        <Button styleVariant="outline" label="Try an interrupted update" onClick={() => setSource({ kind: 'sample', interrupt: true })} />
        <Button styleVariant="outline" label="Try with five years of data" onClick={() => setSource({ kind: 'five-years' })} />
        <Button styleVariant="outline" label="Interrupt five years of data" onClick={() => setSource({ kind: 'five-years', interrupt: true })} />
        <Button styleVariant="outline" label="Check the five years of data" onClick={() => void check()} busy={checking} />
      </div>
      {report && (
        <DataNote tone={sameAsV1 ? 'info' : 'warning'}>
          {sameAsV1 ? 'Everything matches the V1 data. ' : 'Something differs from the V1 data. '}
          {`${report.entries.found.toLocaleString('en')} of ${report.entries.expected.toLocaleString('en')} entries, ${report.days.sameTotals.toLocaleString('en')} of ${report.days.expected.toLocaleString('en')} days with the same totals, ${report.meals} saved meals, ${report.recipes} recipes, ${report.customFoods} custom foods.`}
        </DataNote>
      )}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        data-testid="v1-file"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          void chosen?.text().then((text) => choose({ kind: 'file', text }));
        }}
      />
      <ConfirmSheet open={source !== null} title="Replace this preview's data?" confirmLabel="Replace with V1 data" onConfirm={() => void run()} busy={busy} onCancel={() => setSource(null)}>
        <p className={shared.cardMeta}>Everything in this preview is replaced. The real app's data is never touched.</p>
        {source?.kind === 'five-years' && <p className={shared.cardMeta}>Made-up data: about 29,000 entries from December 2021 to December 2026. It is a 4 MB download, and putting it in place can take a minute.</p>}
        {source?.interrupt && <p className={shared.cardMeta}>Start the update on the next screen. It stops halfway and waits, so you can close the app in the middle and open it again.</p>}
      </ConfirmSheet>
    </div>
  );
}

/** Preview builds only: load the sample week into this preview's own database. */
function SampleSection() {
  const { db, now, today } = useAppData();
  const toasts = useToasts();
  const navigate = useNavigate();
  const food = useFoodData();
  const menu = useLiveQuery(() => db.menuItems.toArray(), [db]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (confirmed: boolean) => {
    if (food.status !== 'ready' || menu.status !== 'ready') return;
    setBusy(true);
    try {
      const r = await loadSampleData(db, catalogOf(food.data, menu.value), now, today, confirmed);
      if (r.status === 'needs-confirmation') setConfirm(true);
      else {
        setConfirm(false);
        toasts.show({ message: `Sample week loaded: ${r.entries} entries` });
        navigate('/', { replace: true });
      }
    } catch (e) {
      toasts.showError(e, 'The sample data could not be loaded.');
    }
    setBusy(false);
  };

  return (
    <section className={shared.stackTight} aria-labelledby="profile-sample">
      <h2 id="profile-sample" className={shared.cardTitle}>
        Preview only
      </h2>
      <Card padding="panel" gap={8}>
        <p className={shared.cardMeta}>
          This review preview keeps its own data ({databaseNameFor(BASE)}), separate from the real app. Load a sample week to try every screen.
        </p>
        <div>
          <Button styleVariant="outline" label="Load sample data" onClick={() => void run(false)} busy={busy || food.status === 'loading' || food.status === 'idle'} disabled={food.status === 'failed'} />
        </div>
        <TryUpdate />
      </Card>
      <ConfirmSheet open={confirm} title="Replace this preview's data?" confirmLabel="Replace with sample" onConfirm={() => void run(true)} busy={busy} onCancel={() => setConfirm(false)}>
        <p className={shared.cardMeta}>This preview already has entries or My Menu items. They are replaced by the sample week. The real app's data is never touched.</p>
      </ConfirmSheet>
    </section>
  );
}
