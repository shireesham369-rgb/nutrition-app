// Shown once, before data saved by V1 is upgraded (no Figma frame; built from the message screen). The
// data is still exactly as V1 saved it. The backup is offered, not forced: the person may update without it.
import { useEffect, useState } from 'react';
import { Button, Card, DataNote } from '../../components/index.ts';
import type { WaitingUpgrade } from '../../app/AppData.tsx';
import { countsText, megabytes, plural } from '../../app/backupText.ts';
import { databaseNameFor } from '../../app/dbName.ts';
import { dateSpan } from '../../app/dates.ts';
import { MessageScreen } from '../../app/Layout.tsx';
import { saveBackupFile, type UpgradeUnsafe } from '../../storage/index.ts';
import shared from '../screens.module.css';

declare const __PREVIEW_BUILD__: boolean;

/** Previews only: leaves the damaged test data behind. Clearing the site's data would delete the live app's too. */
async function startPreviewOver() {
  const { deletePreviewData } = await import('../../app/tryUpdate.ts');
  await deletePreviewData(databaseNameFor(import.meta.env.BASE_URL));
  window.location.reload();
}

type Saved = { kind: 'none' } | { kind: 'saved'; at: Date } | { kind: 'download-started' } | { kind: 'failed'; message: string };

const UNAVAILABLE = {
  'too-large': 'Your data is too large for a backup file that can be restored. The update still keeps everything on this device.',
  'future-dates': 'A backup can’t be made because some entries are dated later than today, perhaps because this device’s clock was wrong when you logged them. The update still keeps everything on this device.',
};

export function UpgradeScreen({ upgrade, save = saveBackupFile, now = () => new Date() }: { upgrade: WaitingUpgrade; save?: typeof saveBackupFile; now?: () => Date }) {
  const { check, changed, update } = upgrade;
  const { backup, dateRange } = check;
  const [saved, setSaved] = useState<Saved>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(false);
  const canSave = 'text' in backup;
  // Previews only: the update stops halfway when that was chosen in Profile (tryUpdate.ts).
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!__PREVIEW_BUILD__) return;
    const onHeld = () => setHeld(true);
    window.addEventListener('nutrition-app:preview-update-held', onHeld);
    void import('../../app/tryUpdate.ts').then((m) => m.holdUpdateIfAsked());
    return () => window.removeEventListener('nutrition-app:preview-update-held', onHeld);
  }, []);

  const saveBackup = async () => {
    if (!canSave) return;
    setBusy(true);
    const outcome = await save(backup.text, backup.fileName);
    if (outcome.status === 'saved') setSaved({ kind: 'saved', at: now() });
    else if (outcome.status === 'download-started') setSaved({ kind: 'download-started' });
    else if (outcome.status === 'failed') setSaved({ kind: 'failed', message: outcome.message });
    setBusy(false);
  };
  const start = async () => {
    setBusy(true);
    setUpdating(true);
    await update(saved.kind === 'saved' ? saved.at : null);
    // Still here only when the data changed in another tab: a backup saved before is out of date.
    setSaved({ kind: 'none' });
    setBusy(false);
    setUpdating(false);
  };
  const done = saved.kind === 'saved' || saved.kind === 'download-started';

  return (
    <MessageScreen title="Update your saved data">
      <p className={shared.cardMeta}>This version saves more nutrients with each food, so it needs to update the data on this device. Your entries, amounts and totals stay the same.</p>
      <Card padding="panel" gap={4} aria-label="Data on this device">
        <p className={shared.cardTitle}>{countsText(check.counts)}</p>
        {dateRange && (
          <p className={shared.cardMeta}>{dateSpan(dateRange.from, dateRange.to)}</p>
        )}
      </Card>
      <DataNote tone="info">We checked a copy of your data. All your existing entries can be safely updated.{canSave && ' Save a backup as well, in case you ever need it.'}</DataNote>
      {/* One live region, so each result is announced. */}
      <div role="status" className={shared.stackTight}>
        {changed && <DataNote tone="warning">Your data changed in another tab. Close the app’s other tabs, then save a new backup.</DataNote>}
        {!canSave && <DataNote tone="warning">{UNAVAILABLE[backup.unavailable]}</DataNote>}
        {saved.kind === 'saved' && <DataNote tone="success">Backup saved: {canSave ? backup.fileName : ''}</DataNote>}
        {saved.kind === 'download-started' && <DataNote tone="info">Download started: {canSave ? backup.fileName : ''}. Check that it finished before you update.</DataNote>}
        {saved.kind === 'failed' && <DataNote tone="warning">The backup was not saved: {saved.message} Your data is unchanged.</DataNote>}
        {__PREVIEW_BUILD__ && held && <DataNote tone="warning">Preview only: the update is stopped halfway. Close the app now, then open it again.</DataNote>}
        {updating && <DataNote tone="info">Updating your data. If the app closes before it finishes, nothing is lost: open it again to start over.</DataNote>}
      </div>
      {updating ? (
        <Button styleVariant="primary" label="Updating" busy />
      ) : done || !canSave ? (
        <Button styleVariant="primary" label="Update now" busy={busy} onClick={() => void start()} />
      ) : (
        <>
          <Button styleVariant="primary" label={`Save backup (${megabytes(canSave ? backup.bytes : 0)})`} busy={busy} onClick={() => void saveBackup()} />
          <Button styleVariant="tertiary" label="Update without a backup" disabled={busy} onClick={() => void start()} />
        </>
      )}
      {done && !updating && <Button styleVariant="tertiary" label="Save backup again" disabled={busy} onClick={() => void saveBackup()} />}
    </MessageScreen>
  );
}

/**
 * V1 data with something damaged in it: updating would change or guess a value, so it does not run. The
 * person can keep a copy of everything, and a later version may be able to open the data.
 */
export function DamagedDataScreen({ check, save = saveBackupFile, reload = () => window.location.reload() }: { check: UpgradeUnsafe; save?: typeof saveBackupFile; reload?: () => void }) {
  const { copy, counts } = check;
  const [saved, setSaved] = useState<Saved>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const saveCopy = async () => {
    setBusy(true);
    const outcome = await save(copy.text, copy.fileName);
    if (outcome.status === 'saved') setSaved({ kind: 'saved', at: new Date() });
    else if (outcome.status === 'download-started') setSaved({ kind: 'download-started' });
    else if (outcome.status === 'failed') setSaved({ kind: 'failed', message: outcome.message });
    setBusy(false);
  };
  return (
    <MessageScreen title="Your data was not updated">
      <p className={shared.cardMeta}>Some of the data saved on this device is damaged, so this version can’t open it without guessing values. Nothing was changed or deleted.</p>
      <Card padding="panel" gap={4} aria-label="Data on this device">
        <p className={shared.cardTitle}>Still on this device</p>
        <p className={shared.cardMeta}>
          {plural(counts.entries, 'entry', 'entries')}, {plural(counts.menuItems, 'My Menu item')}
        </p>
      </Card>
      <DataNote tone="info">Save a copy to keep it safe. The copy includes the damaged part, so it can’t be restored until that is repaired. Don’t clear this site’s data or remove the app: that would delete what is here.</DataNote>
      <div role="status" className={shared.stackTight}>
        {saved.kind === 'saved' && <DataNote tone="success">Copy saved: {copy.fileName}</DataNote>}
        {saved.kind === 'download-started' && <DataNote tone="info">Download started: {copy.fileName}. Check that it finished.</DataNote>}
        {saved.kind === 'failed' && <DataNote tone="warning">The copy was not saved: {saved.message} Your data is unchanged.</DataNote>}
      </div>
      <Button styleVariant="primary" label={`Save a copy (${megabytes(copy.bytes)})`} busy={busy} onClick={() => void saveCopy()} />
      <Button styleVariant="tertiary" label="Check for a fix and try again" disabled={busy} onClick={reload} />
      {__PREVIEW_BUILD__ && <Button styleVariant="outline" label="Preview only: start over" disabled={busy} onClick={() => void startPreviewOver()} />}
    </MessageScreen>
  );
}
